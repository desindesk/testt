import crypto from 'node:crypto';
import { Injectable, Module } from '@nestjs/common';
import { CreateWorkTaskRequest } from '@cwos/api-contracts';
import {
  AccountId,
  DomainError,
  MembershipId,
  OrganisationId,
  OrganisationLifecycle,
  OrganisationRole,
  TASK_SCALAR_FIELDS,
  TASK_STATUS_LABELS,
  TaskLifecycle,
  TaskPermissionMatrix,
  TaskProjectAccess,
  TaskScalarPatch,
  TaskStatus,
  TaskSummaryRecord,
  asBrand,
  changedTaskScalarFields,
  computeTaskNotificationRecipients,
  evaluateTaskPermissions,
  normalizeTaskPriority,
  resolveEffectiveAssignees,
  resolveTaskReminderInstant,
  validateTaskDates
} from '@cwos/domain';
import { AuthenticatedRequestContext } from '../../common/auth/auth-context.guard';
import { DatabaseService, SqlExecutor } from '../../common/database/database.service';
import { AuditJobsModule, AuditJobsService } from '../audit-jobs/audit-jobs.module';
import { NotifyModule, NotifyService } from '../notifications/notify.module';
import { PolicyModule, PolicyService } from '../policy/policy.module';

export interface TaskRow {
  id: string;
  org_id: string;
  project_id: string | null;
  project_name: string | null;
  project_lifecycle: 'active' | 'archived' | 'trashed' | null;
  title: string;
  description: string;
  status: TaskStatus;
  priority: string;
  start_date: string | null;
  due_date: string | null;
  is_private: boolean;
  owner_account_id: string;
  lifecycle: TaskLifecycle;
  trashed_at: string | null;
  row_revision: string;
  field_revisions: Record<string, number>;
  updated_at: string;
}

export interface TaskPatch extends TaskScalarPatch {
  projectId?: string | null;
  assigneeMembershipIds?: string[];
  assigneeTeamIds?: string[];
}

export type TaskNotificationCategory =
  | 'task_activity'
  | 'task_assignment'
  | 'task_mention'
  | 'task_reassignment_request';

const ISO = `'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'`;

const TASK_SELECT = `
  SELECT t.id, t.org_id, t.project_id, p.name AS project_name, p.lifecycle AS project_lifecycle,
         t.title, t.description, t.status, t.priority,
         t.start_date::text, t.due_date::text, t.is_private,
         t.owner_account_id, t.lifecycle,
         to_char(t.trashed_at AT TIME ZONE 'UTC', ${ISO}) AS trashed_at,
         t.row_revision::text, t.field_revisions,
         to_char(t.updated_at AT TIME ZONE 'UTC', ${ISO}) AS updated_at
    FROM continuity_task_records t
    LEFT JOIN projects p ON p.id = t.project_id AND p.org_id = t.org_id`;

/** Live effective assignment for one membership generation; `m` and `g` are parameter placeholders. */
const isEffectiveAssigneeSql = (m: string, g: string) => `(
  EXISTS (
    SELECT 1 FROM continuity_task_assignees cta
     WHERE cta.org_id = t.org_id AND cta.task_id = t.id AND cta.is_active = true
       AND cta.membership_id = ${m} AND cta.member_generation = ${g}
  )
  OR EXISTS (
    SELECT 1 FROM continuity_task_team_assignees tta
    JOIN org_teams ot ON ot.id = tta.team_id AND ot.org_id = tta.org_id AND ot.archived_at IS NULL
    JOIN team_memberships tm
      ON tm.team_id = ot.id AND tm.org_id = ot.org_id AND tm.is_active = true
     AND tm.membership_id = ${m} AND tm.member_generation = ${g}
   WHERE tta.org_id = t.org_id AND tta.task_id = t.id AND tta.is_active = true
  )
)`;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * The single authority for reading and changing Tasks. REST, sync admission, Search, notifications and
 * Team/offboarding reconciliation all go through it, so permissions, field revisions, the change log,
 * reminders and alerts cannot diverge between entry points.
 *
 * Every method takes the caller's executor: work inside a transaction must never touch the pool.
 */
interface TaskNotice {
  orgId: string;
  membershipId: string;
  accountId: string;
  category: TaskNotificationCategory;
  dedupeKey: string;
  title: string;
  body: string;
  targetKind: string;
  targetId: string | null;
  metadata: Record<string, unknown>;
}

/** Notices held back, by account, while several Tasks change together. */
export type TaskNoticeDigest = Map<string, TaskNotice[]>;

@Injectable()
export class TaskCoreService {
  constructor(
    private readonly db: DatabaseService,
    private readonly policy: PolicyService,
    private readonly auditJobs: AuditJobsService,
    private readonly personalNotify: NotifyService
  ) {}

  requireMember(auth: AuthenticatedRequestContext) {
    const actor = this.policy.toActorContext(auth);
    this.policy.assertOrgAction(auth, actor.orgId, 'view_workspace');
    return { ...actor, orgLifecycle: auth.activeMembership!.orgLifecycle };
  }

  requireWritableMember(auth: AuthenticatedRequestContext) {
    const actor = this.requireMember(auth);
    if (actor.orgLifecycle === 'restricted') {
      throw new DomainError('RESTRICTED_READ_ONLY', 'The Organisation is read-only');
    }
    return actor;
  }

  // ---------------------------------------------------------------- reading

  async loadRow(
    tx: SqlExecutor,
    orgId: string,
    taskId: string,
    options?: { lock?: boolean }
  ): Promise<TaskRow | null> {
    if (!UUID_RE.test(taskId)) return null;
    const res = await tx.query<TaskRow>(
      `${TASK_SELECT} WHERE t.id = $1 AND t.org_id = $2 ${options?.lock ? 'FOR UPDATE OF t' : ''}`,
      [taskId, orgId]
    );
    return res.rows[0] ?? null;
  }

  /** Returns only Tasks the caller may see, with inaccessible Project relationships omitted. */
  async hydrate(
    executor: SqlExecutor | null,
    auth: AuthenticatedRequestContext,
    rows: readonly TaskRow[]
  ): Promise<TaskSummaryRecord[]> {
    if (rows.length === 0) return [];
    const actor = this.requireMember(auth);
    const q = executor ?? this.db.db;
    const taskIds = rows.map((r) => r.id);

    const direct = await q.query<{
      task_id: string;
      membership_id: string;
      account_id: string;
      display_name: string;
      is_current: boolean;
    }>(
      `SELECT cta.task_id, cta.membership_id, m.account_id,
              COALESCE(NULLIF(btrim(a.display_name), ''), a.canonical_email) AS display_name,
              (m.state = 'active' AND m.activation_generation = cta.member_generation) AS is_current
         FROM continuity_task_assignees cta
         JOIN memberships m ON m.id = cta.membership_id AND m.org_id = cta.org_id
         JOIN accounts a ON a.id = m.account_id
        WHERE cta.org_id = $1 AND cta.task_id = ANY($2::uuid[]) AND cta.is_active = true
        ORDER BY display_name ASC`,
      [actor.orgId, taskIds]
    );
    const teams = await q.query<{
      task_id: string;
      team_id: string;
      team_name: string;
      is_current: boolean;
    }>(
      `SELECT tta.task_id, tta.team_id, ot.name AS team_name,
              (tta.is_active AND ot.archived_at IS NULL) AS is_current
         FROM continuity_task_team_assignees tta
         JOIN org_teams ot ON ot.id = tta.team_id AND ot.org_id = tta.org_id
        WHERE tta.org_id = $1 AND tta.task_id = ANY($2::uuid[])
          AND (tta.is_active = true OR tta.removal_reason = 'team_archived')
        ORDER BY ot.name ASC`,
      [actor.orgId, taskIds]
    );
    const liveTeamIds = Array.from(
      new Set(teams.rows.filter((t) => t.is_current).map((t) => t.team_id))
    );
    const teamMembers = await this.loadTeamMembers(q, actor.orgId, liveTeamIds);
    const follows = await q.query<{ task_id: string; is_following: boolean }>(
      `SELECT task_id, is_following FROM task_followers
        WHERE org_id = $1 AND membership_id = $2 AND task_id = ANY($3::uuid[])`,
      [actor.orgId, actor.membershipId, taskIds]
    );

    const groupByTask = <T extends { task_id: string }>(items: readonly T[]) => {
      const map = new Map<string, T[]>();
      for (const item of items) {
        const list = map.get(item.task_id);
        if (list) list.push(item);
        else map.set(item.task_id, [item]);
      }
      return map;
    };
    const directByTask = groupByTask(direct.rows);
    const teamsByTask = groupByTask(teams.rows);
    const followByTask = new Map(follows.rows.map((f) => [f.task_id, f.is_following]));

    const accessByProject = new Map<string, TaskProjectAccess>();
    for (const projectId of new Set(rows.map((r) => r.project_id))) {
      if (!projectId) continue;
      const { effective } = await this.policy.resolveEffectiveProjectAccess(q, auth, projectId);
      accessByProject.set(projectId, effective.level);
    }

    const result: TaskSummaryRecord[] = [];
    for (const r of rows) {
      const directRows = directByTask.get(r.id) ?? [];
      const teamRows = teamsByTask.get(r.id) ?? [];
      const directAssignees = directRows
        .filter((d) => d.is_current)
        .map((d) => ({
          membershipId: d.membership_id,
          accountId: d.account_id,
          displayName: d.display_name
        }));
      const assignedTeams = teamRows
        .filter((t) => t.is_current)
        .map((t) => ({ teamId: t.team_id, teamName: t.team_name }));
      const effectiveAssignees = resolveEffectiveAssignees({
        directMembers: directAssignees,
        teamMembers: assignedTeams.flatMap((t) => teamMembers.get(t.teamId) ?? [])
      });
      const isEffectiveAssignee = effectiveAssignees.some(
        (a) => a.membershipId === actor.membershipId
      );
      const permissions = evaluateTaskPermissions({
        orgLifecycle: actor.orgLifecycle,
        actorAccountId: actor.accountId,
        taskOwnerAccountId: r.owner_account_id,
        taskProjectId: r.project_id,
        projectAccess: r.project_id ? (accessByProject.get(r.project_id) ?? 'none') : 'none',
        isEffectiveAssignee,
        projectLifecycle: r.project_lifecycle,
        taskStatus: r.status,
        taskLifecycle: r.lifecycle
      });
      if (!permissions.canView) continue;

      const finished = r.status === 'completed' || r.status === 'cancelled';
      result.push({
        id: r.id,
        title: r.title,
        status: r.status,
        priority: normalizeTaskPriority(r.priority),
        description: r.description,
        projectId: permissions.canSeeProjectRelationship ? r.project_id : null,
        projectName: permissions.canSeeProjectRelationship ? r.project_name : null,
        startDate: r.start_date,
        dueDate: r.due_date,
        isPrivate: r.is_private,
        ownerAccountId: r.owner_account_id,
        lifecycle: r.lifecycle,
        trashedAt: r.trashed_at,
        rowRevision: Number(r.row_revision),
        fieldRevisions: { startDate: 1, ...r.field_revisions },
        updatedAt: r.updated_at,
        directAssignees,
        assignedTeams,
        effectiveAssignees,
        historicalAssigneeNames: finished
          ? [
              ...directRows.filter((d) => !d.is_current).map((d) => d.display_name),
              ...teamRows.filter((t) => !t.is_current).map((t) => t.team_name)
            ]
          : [],
        isFollowing:
          followByTask.get(r.id) ??
          (r.owner_account_id === actor.accountId || isEffectiveAssignee),
        permissions
      });
    }
    return result;
  }

  async getVisible(
    executor: SqlExecutor | null,
    auth: AuthenticatedRequestContext,
    taskId: string
  ): Promise<TaskSummaryRecord | null> {
    const actor = this.requireMember(auth);
    const row = await this.loadRow(executor ?? this.db.db, actor.orgId, taskId);
    return row ? ((await this.hydrate(executor, auth, [row]))[0] ?? null) : null;
  }

  /** The active Tasks among these that the caller may see. */
  async listVisibleByIds(auth: AuthenticatedRequestContext, taskIds: readonly string[]): Promise<TaskSummaryRecord[]> {
    if (!taskIds.length) return [];
    const actor = this.requireMember(auth);
    const res = await this.db.query<TaskRow>(`${TASK_SELECT} WHERE t.org_id = $1 AND t.id = ANY($2::uuid[]) AND t.lifecycle = 'active'`, [actor.orgId, taskIds]);
    return this.hydrate(null, auth, res.rows);
  }

  async listMyWork(auth: AuthenticatedRequestContext, lifecycle: 'active' | 'trashed') {
    const actor = this.requireMember(auth);
    const rows = await this.db.query<TaskRow>(
      `${TASK_SELECT}
        WHERE t.org_id = $1 AND t.lifecycle = $5
          AND ((t.project_id IS NULL AND t.owner_account_id = $2) OR ${isEffectiveAssigneeSql('$3', '$4')})
        ORDER BY t.due_date ASC NULLS LAST, t.updated_at DESC`,
      [actor.orgId, actor.accountId, actor.membershipId, actor.activationGeneration, lifecycle]
    );
    return this.hydrate(null, auth, rows.rows);
  }

  async listForProject(
    auth: AuthenticatedRequestContext,
    projectId: string,
    lifecycle: 'active' | 'trashed'
  ) {
    const actor = this.requireMember(auth);
    await this.policy.assertProjectAction(null, auth, projectId, 'view_project');
    const rows = await this.db.query<TaskRow>(
      `${TASK_SELECT}
        WHERE t.org_id = $1 AND t.project_id = $2 AND t.lifecycle = $3
        ORDER BY t.due_date ASC NULLS LAST, t.updated_at DESC`,
      [actor.orgId, projectId, lifecycle]
    );
    return this.hydrate(null, auth, rows.rows);
  }

  /** Every active Task this device may cache: accessible Projects plus narrow personal involvement. */
  async listForSync(auth: AuthenticatedRequestContext, accessibleProjectIds: readonly string[]) {
    const actor = this.requireMember(auth);
    const rows = await this.db.query<TaskRow>(
      `${TASK_SELECT}
        WHERE t.org_id = $1 AND t.lifecycle = 'active'
          AND (
            t.project_id = ANY($5::uuid[])
            OR (t.project_id IS NULL AND t.owner_account_id = $2)
            OR ${isEffectiveAssigneeSql('$3', '$4')}
          )`,
      [
        actor.orgId,
        actor.accountId,
        actor.membershipId,
        actor.activationGeneration,
        [...accessibleProjectIds]
      ]
    );
    return (await this.hydrate(null, auth, rows.rows)).map((t) => this.toSyncTask(actor.orgId, t));
  }

  toSyncTask(orgId: string, task: TaskSummaryRecord) {
    return {
      id: task.id,
      orgId,
      projectId: task.projectId,
      title: task.title,
      description: task.description,
      status: task.status,
      startDate: task.startDate,
      dueDate: task.dueDate,
      priority: task.priority,
      lifecycle: task.lifecycle,
      rowRevision: task.rowRevision,
      fieldRevisions: task.fieldRevisions,
      summary: task
    };
  }

  /**
   * Authorised Search over Title, Description and Comments. Authority is part of the candidate query, so
   * a page of inaccessible matches can never crowd out the caller's own. Project-scoped Search needs real
   * Project access: otherwise a narrow assignee could confirm which Project a Task belongs to.
   */
  async search(
    auth: AuthenticatedRequestContext,
    input: { query: string; projectId?: string | null; limit: number }
  ): Promise<Array<{ task: TaskSummaryRecord; matchedComment: string | null }>> {
    const actor = this.requireMember(auth);
    const matches = `(
      strpos(lower(t.title), lower($2)) > 0
      OR strpos(lower(t.description), lower($2)) > 0
      OR EXISTS (
        SELECT 1 FROM task_comments tc
         WHERE tc.org_id = t.org_id AND tc.task_id = t.id AND tc.deleted_at IS NULL
           AND strpos(lower(tc.body), lower($2)) > 0
      )
    )`;
    const projects = await this.db.query<{ project_id: string }>(
      `SELECT DISTINCT t.project_id FROM continuity_task_records t
        WHERE t.org_id = $1 AND t.lifecycle = 'active' AND t.project_id IS NOT NULL
          AND ($3::uuid IS NULL OR t.project_id = $3) AND ${matches}`,
      [actor.orgId, input.query, input.projectId ?? null]
    );
    const allowed: string[] = [];
    for (const { project_id } of projects.rows) {
      const access = await this.policy.resolveEffectiveProjectAccess(null, auth, project_id);
      if (access.effective.level !== 'none' && access.projectLifecycle !== 'trashed') {
        allowed.push(project_id);
      }
    }
    const rows = await this.db.query<TaskRow>(
      `${TASK_SELECT}
        WHERE t.org_id = $1 AND t.lifecycle = 'active'
          AND (p.id IS NULL OR p.lifecycle <> 'trashed')
          AND ${matches}
          AND (
            t.project_id = ANY($3::uuid[])
            OR (
              $4::boolean
              AND ((t.project_id IS NULL AND t.owner_account_id = $5) OR ${isEffectiveAssigneeSql('$6', '$7')})
            )
          )
        ORDER BY t.updated_at DESC
        LIMIT $8`,
      [
        actor.orgId,
        input.query,
        allowed,
        !input.projectId,
        actor.accountId,
        actor.membershipId,
        actor.activationGeneration,
        input.limit
      ]
    );
    const tasks = await this.hydrate(null, auth, rows.rows);
    const needle = input.query.toLowerCase();
    const results = [];
    for (const task of tasks) {
      let matchedComment: string | null = null;
      if (!`${task.title}\n${task.description}`.toLowerCase().includes(needle)) {
        const comment = await this.db.query<{ body: string }>(
          `SELECT body FROM task_comments
            WHERE org_id = $1 AND task_id = $2 AND deleted_at IS NULL
              AND strpos(lower(body), lower($3)) > 0
            ORDER BY created_at DESC LIMIT 1`,
          [actor.orgId, task.id, input.query]
        );
        matchedComment = comment.rows[0]?.body ?? null;
      }
      results.push({ task, matchedComment });
    }
    return results;
  }

  // ---------------------------------------------------------------- writing

  /**
   * Creates a Task exactly once per creation key. A UUID key doubles as the Task id, so a create saved on
   * the device and the same create sent online converge on one record.
   */
  async create(
    tx: SqlExecutor,
    auth: AuthenticatedRequestContext,
    input: CreateWorkTaskRequest
  ): Promise<{ task: TaskSummaryRecord; idempotentReplay: boolean }> {
    const actor = this.requireWritableMember(auth);
    const key = input.idempotencyKey ?? null;

    const replay = async () => {
      const existing = await tx.query<{ id: string }>(
        `SELECT id FROM continuity_task_records
          WHERE org_id = $1 AND owner_account_id = $2 AND creation_key = $3`,
        [actor.orgId, actor.accountId, key]
      );
      if (!existing.rows[0]) return null;
      const task = await this.getVisible(tx, auth, existing.rows[0].id);
      if (!task) throw new DomainError('FORBIDDEN', 'This Task is unavailable');
      return { task, idempotentReplay: true };
    };
    if (key) {
      const prior = await replay();
      if (prior) return prior;
    }

    const projectId = input.projectId ?? null;
    if (projectId) await this.policy.assertProjectAction(tx, auth, projectId, 'edit_content');
    const dates = validateTaskDates(input.startDate, input.dueDate);
    if (!dates.valid) throw new DomainError('VALIDATION_ERROR', dates.reason ?? 'Invalid dates');

    const members = await this.requireActiveMembers(tx, actor.orgId, input.assigneeMembershipIds);
    const teamIds = await this.requireActiveTeams(tx, actor.orgId, input.assigneeTeamIds);
    const assigned = members.length > 0 || teamIds.length > 0;
    const taskId = key && UUID_RE.test(key) ? key.toLowerCase() : crypto.randomUUID();

    const inserted = await tx.query<{ id: string }>(
      `INSERT INTO continuity_task_records (
         id, org_id, project_id, title, description, status, priority, start_date, due_date,
         is_private, owner_account_id, assigned_team_id, assignment_state, lifecycle,
         completed_at, cancelled_at, updated_by_account_id, creation_key
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, 'active',
                 CASE WHEN $6 = 'completed' THEN now() END,
                 CASE WHEN $6 = 'cancelled' THEN now() END, $11, $14)
       ON CONFLICT DO NOTHING
       RETURNING id`,
      [
        taskId,
        actor.orgId,
        projectId,
        input.title.trim(),
        input.description,
        input.status,
        input.priority,
        input.startDate ?? null,
        input.dueDate ?? null,
        projectId === null && !assigned,
        actor.accountId,
        teamIds[0] ?? null,
        assigned ? 'assigned' : 'unassigned',
        key
      ]
    );
    if (!inserted.rows[0]) {
      const prior = key ? await replay() : null;
      if (prior) return prior;
      throw new DomainError('CONFLICT', 'This Task could not be created; try again');
    }

    await this.replaceDirectAssignees(tx, actor.orgId, taskId, members);
    await this.replaceTeamAssignees(tx, actor.orgId, taskId, teamIds);
    await tx.query(
      `INSERT INTO task_followers (org_id, task_id, membership_id, account_id, is_following)
       VALUES ($1, $2, $3, $4, true)
       ON CONFLICT (task_id, membership_id) DO NOTHING`,
      [actor.orgId, taskId, actor.membershipId, actor.accountId]
    );

    const row = (await this.loadRow(tx, actor.orgId, taskId))!;
    await this.recordChange(tx, row, null);
    await this.auditJobs.appendAudit(tx, {
      orgId: actor.orgId,
      actorAccountId: actor.accountId,
      targetKind: 'task',
      targetId: taskId,
      action: 'task_created',
      metadata: { projectId }
    });
    const task = (await this.hydrate(tx, auth, [row]))[0]!;
    await this.notify(tx, row, {
      actorAccountId: actor.accountId,
      category: 'task_assignment',
      event: 'assigned',
      title: `Assigned to Task: ${row.title}`,
      body: 'You were assigned to this Task.',
      dedupeSuffix: 'create',
      directAccountIds: task.effectiveAssignees.map((a) => a.accountId)
    });
    return { task, idempotentReplay: false };
  }

  /** Checks the fields whose value really changes against the caller's authority and returns them. */
  assertScalarAuthority(before: TaskSummaryRecord, patch: TaskScalarPatch) {
    const perms = before.permissions;
    const changed = changedTaskScalarFields(before, {
      ...patch,
      ...(patch.title !== undefined ? { title: patch.title.trim() } : {})
    });
    const attemptsEdit = TASK_SCALAR_FIELDS.some((f) => patch[f] !== undefined);
    if (attemptsEdit && !perms.canEditCoreFields && !perms.canProgressStatus) {
      throw new DomainError('FORBIDDEN', 'This Task is read-only for you');
    }
    if (changed.some((f) => f !== 'status') && !perms.canEditCoreFields) {
      throw new DomainError('FORBIDDEN', 'You can update progress on this Task, not its details');
    }
    if (changed.includes('status') && !perms.allowedStatuses.includes(patch.status!)) {
      throw new DomainError('FORBIDDEN', 'You do not have permission to make this Status change');
    }
    return changed;
  }

  /**
   * Authorises and applies a change to a row the caller has locked. Only fields whose value really changes
   * need authority, so an assigned View participant may resend unchanged fields beside a Status change.
   * Returns null when the change itself ends the caller's access (e.g. detaching someone else's Task).
   */
  async applyPatch(
    tx: SqlExecutor,
    auth: AuthenticatedRequestContext,
    row: TaskRow,
    patch: TaskPatch,
    digest?: TaskNoticeDigest
  ): Promise<TaskSummaryRecord | null> {
    const actor = this.requireWritableMember(auth);
    const before = (await this.hydrate(tx, auth, [row]))[0];
    if (!before) throw new DomainError('FORBIDDEN', 'You do not have access to this Task');
    if (row.lifecycle === 'trashed') {
      throw new DomainError('CONFLICT', 'Restore this Task from Recently deleted before editing it');
    }
    const perms = before.permissions;

    const changed = this.assertScalarAuthority(before, patch);
    const sameSet = (a: readonly string[], b: readonly string[]) =>
      a.length === b.length && a.every((id) => b.includes(id));
    const nextMemberIds = patch.assigneeMembershipIds && Array.from(new Set(patch.assigneeMembershipIds));
    const nextTeamIds = patch.assigneeTeamIds && Array.from(new Set(patch.assigneeTeamIds));
    const membersChange =
      nextMemberIds !== undefined &&
      !sameSet(nextMemberIds, before.directAssignees.map((a) => a.membershipId));
    const teamsChange =
      nextTeamIds !== undefined && !sameSet(nextTeamIds, before.assignedTeams.map((t) => t.teamId));
    if ((membersChange || teamsChange) && !perms.canEditAssignees) {
      throw new DomainError('FORBIDDEN', 'Use Request reassignment to ask an editor to reassign this Task');
    }

    // Compare with what the caller can see: a hidden Project must not be detectable through this check.
    const projectChange = patch.projectId !== undefined && patch.projectId !== before.projectId;
    const nextProjectId = projectChange ? patch.projectId! : row.project_id;
    if (projectChange) {
      if (!perms.canEditProject) {
        throw new DomainError('FORBIDDEN', 'You do not have permission to change this Task’s Project');
      }
      for (const affected of [row.project_id, nextProjectId]) {
        if (affected) await this.policy.assertProjectAction(tx, auth, affected, 'edit_content');
      }
    }
    if (changed.length === 0 && !membersChange && !teamsChange && !projectChange) return before;

    const next = {
      title: patch.title?.trim() ?? before.title,
      description: patch.description ?? before.description,
      status: patch.status ?? before.status,
      priority: patch.priority ?? before.priority,
      startDate: patch.startDate === undefined ? before.startDate : patch.startDate,
      dueDate: patch.dueDate === undefined ? before.dueDate : patch.dueDate
    };
    const dates = validateTaskDates(next.startDate, next.dueDate);
    if (!dates.valid) throw new DomainError('VALIDATION_ERROR', dates.reason ?? 'Invalid dates');

    const previousAudience = await this.standaloneAudience(tx, row);
    if (membersChange) {
      const members = await this.requireActiveMembers(tx, actor.orgId, nextMemberIds!);
      await this.replaceDirectAssignees(tx, actor.orgId, row.id, members);
    }
    if (teamsChange) {
      const teamIds = await this.requireActiveTeams(tx, actor.orgId, nextTeamIds!);
      await this.replaceTeamAssignees(tx, actor.orgId, row.id, teamIds);
    }
    if (membersChange || teamsChange) {
      await tx.query(
        `UPDATE task_reassignment_requests SET status = 'resolved'
          WHERE org_id = $1 AND task_id = $2 AND status = 'open'`,
        [actor.orgId, row.id]
      );
    }

    const fieldRevisions = { ...before.fieldRevisions };
    for (const f of changed) fieldRevisions[f] = (fieldRevisions[f] ?? 1) + 1;
    await tx.query(
      `UPDATE continuity_task_records
          SET title = $3, description = $4, status = $5, priority = $6, start_date = $7, due_date = $8,
              project_id = $9, field_revisions = $10::jsonb,
              completed_at = CASE WHEN $5 <> 'completed' THEN NULL ELSE COALESCE(completed_at, now()) END,
              cancelled_at = CASE WHEN $5 <> 'cancelled' THEN NULL ELSE COALESCE(cancelled_at, now()) END,
              row_revision = row_revision + 1, updated_by_account_id = $11, updated_at = now()
        WHERE id = $1 AND org_id = $2`,
      [
        row.id,
        actor.orgId,
        next.title,
        next.description,
        next.status,
        next.priority,
        next.startDate,
        next.dueDate,
        nextProjectId,
        JSON.stringify(fieldRevisions),
        actor.accountId
      ]
    );
    await this.refreshAssignmentState(tx, actor.orgId, row.id);

    const after = (await this.loadRow(tx, actor.orgId, row.id))!;
    const afterAudience = await this.effectiveAccounts(tx, after);
    if (nextProjectId === null && row.project_id !== null && afterAudience.size === 0) {
      const owner = await this.memberPermissions(tx, after, [after.owner_account_id]);
      if (owner.size === 0) {
        throw new DomainError(
          'CONFLICT',
          'Assign this Task before removing its Project; its creator is no longer a Member'
        );
      }
    }

    await this.syncReminders(tx, row, after);
    await this.recordChange(tx, after, { projectId: row.project_id, audience: previousAudience });
    await this.auditJobs.appendAudit(tx, {
      orgId: actor.orgId,
      actorAccountId: actor.accountId,
      targetKind: 'task',
      targetId: row.id,
      action: 'task_updated',
      metadata: {
        changedFields: [
          ...changed,
          ...(membersChange || teamsChange ? ['assignees'] : []),
          ...(projectChange ? ['project'] : [])
        ],
        ...(projectChange ? { fromProjectId: row.project_id, toProjectId: nextProjectId } : {})
      }
    });
    await this.notifyChange(tx, actor.accountId, row, after, {
      before: new Set(before.effectiveAssignees.map((a) => a.accountId)),
      after: afterAudience,
      assigneesChanged: membersChange || teamsChange
    }, digest);
    return (await this.hydrate(tx, auth, [after]))[0] ?? null;
  }

  async trash(tx: SqlExecutor, auth: AuthenticatedRequestContext, taskId: string) {
    const actor = this.requireWritableMember(auth);
    const row = await this.loadRow(tx, actor.orgId, taskId, { lock: true });
    const task = row ? (await this.hydrate(tx, auth, [row]))[0] : undefined;
    if (!row) throw new DomainError('NOT_FOUND', 'Task not found');
    if (task && row.lifecycle === 'trashed') return;
    if (!task?.permissions.canDelete) {
      throw new DomainError('FORBIDDEN', 'You do not have permission to delete this Task');
    }
    const audience = await this.standaloneAudience(tx, row);
    await tx.query(
      `UPDATE continuity_task_records
          SET lifecycle = 'trashed', trashed_at = now(), row_revision = row_revision + 1,
              updated_by_account_id = $3, updated_at = now()
        WHERE id = $1 AND org_id = $2`,
      [taskId, actor.orgId, actor.accountId]
    );
    await tx.query(
      `UPDATE task_reminders SET status = 'stopped', stop_reason = 'trashed', updated_at = now()
        WHERE org_id = $1 AND task_id = $2 AND status IN ('active', 'stopped')`,
      [actor.orgId, taskId]
    );
    await this.finishLifecycle(tx, actor, row, audience, 'task_trashed');
  }

  /** Restore keeps the Task's identity and surviving relationships; stopped reminders stay stopped (UX §20C). */
  async restore(tx: SqlExecutor, auth: AuthenticatedRequestContext, taskId: string) {
    const actor = this.requireWritableMember(auth);
    const row = await this.loadRow(tx, actor.orgId, taskId, { lock: true });
    if (!row) throw new DomainError('NOT_FOUND', 'Task not found');
    if (row.project_id && row.project_lifecycle !== 'active') {
      const { effective } = await this.policy.resolveEffectiveProjectAccess(tx, auth, row.project_id);
      if (effective.level === 'edit' || effective.level === 'full') {
        throw new DomainError('CONFLICT', 'Restore the Project before restoring this Task');
      }
    }
    const task = (await this.hydrate(tx, auth, [row]))[0];
    if (task && row.lifecycle === 'active') return;
    if (!task?.permissions.canRestore) {
      throw new DomainError('FORBIDDEN', 'You do not have permission to restore this Task');
    }
    await tx.query(
      `UPDATE continuity_task_records
          SET lifecycle = 'active', trashed_at = NULL, row_revision = row_revision + 1,
              updated_by_account_id = $3, updated_at = now()
        WHERE id = $1 AND org_id = $2`,
      [taskId, actor.orgId, actor.accountId]
    );
    await this.refreshAssignmentState(tx, actor.orgId, taskId);
    await this.finishLifecycle(tx, actor, row, await this.standaloneAudience(tx, row), 'task_restored');
  }

  private async finishLifecycle(
    tx: SqlExecutor,
    actor: { orgId: string; accountId: string },
    previous: TaskRow,
    audience: ReadonlySet<string>,
    action: 'task_trashed' | 'task_restored'
  ) {
    const row = (await this.loadRow(tx, actor.orgId, previous.id))!;
    await this.recordChange(tx, row, { projectId: previous.project_id, audience });
    await this.auditJobs.appendAudit(tx, {
      orgId: actor.orgId,
      actorAccountId: actor.accountId,
      targetKind: 'task',
      targetId: row.id,
      action,
      metadata: { projectId: row.project_id }
    });
  }

  // ---------------------------------------------------------------- Team and Membership reconciliation

  /**
   * Re-derives assignment after an offboarding or Team archive and tells other devices. Unassigned means no
   * assignment entity remains; a Team that is merely empty still holds the Task (Tech §23).
   */
  async reconcileAssignments(tx: SqlExecutor, orgId: string, taskIds: readonly string[]) {
    const unassigned: string[] = [];
    for (const taskId of new Set(taskIds)) {
      const assigned = await this.refreshAssignmentState(tx, orgId, taskId);
      if (!assigned) unassigned.push(taskId);
      await tx.query(
        `UPDATE continuity_task_records SET row_revision = row_revision + 1, updated_at = now()
          WHERE id = $1 AND org_id = $2`,
        [taskId, orgId]
      );
      const row = await this.loadRow(tx, orgId, taskId);
      if (row) {
        await this.recordChange(tx, row, {
          projectId: row.project_id,
          audience: await this.standaloneAudience(tx, row)
        });
      }
    }
    return { unassigned };
  }

  /** Re-sends the current Task to devices, e.g. one still showing a local version that was just discarded. */
  async announce(tx: SqlExecutor, orgId: string, taskId: string) {
    const row = await this.loadRow(tx, orgId, taskId);
    if (!row) return;
    await this.recordChange(tx, row, {
      projectId: row.project_id,
      audience: await this.standaloneAudience(tx, row)
    });
  }

  /** Ends every assignment held by an archived Team, so restoring the Team cannot revive one. */
  async endTeamAssignments(tx: SqlExecutor, orgId: string, teamId: string) {
    const ended = await tx.query<{ task_id: string }>(
      `UPDATE continuity_task_team_assignees
          SET is_active = false, removed_at = now(), removal_reason = 'team_archived'
        WHERE org_id = $1 AND team_id = $2 AND is_active = true
        RETURNING task_id`,
      [orgId, teamId]
    );
    const legacy = await tx.query<{ id: string }>(
      `SELECT id FROM continuity_task_records WHERE org_id = $1 AND assigned_team_id = $2`,
      [orgId, teamId]
    );
    return this.reconcileAssignments(tx, orgId, [
      ...ended.rows.map((r) => r.task_id),
      ...legacy.rows.map((r) => r.id)
    ]);
  }

  async countActiveTeamTasks(tx: SqlExecutor, orgId: string, teamId: string): Promise<number> {
    const res = await tx.query<{ count: string }>(
      `SELECT count(*)::text AS count FROM continuity_task_records t
        WHERE t.org_id = $1 AND t.lifecycle = 'active' AND t.status IN ('open', 'in_progress')
          AND (
            t.assigned_team_id = $2
            OR EXISTS (
              SELECT 1 FROM continuity_task_team_assignees tta
               WHERE tta.org_id = t.org_id AND tta.task_id = t.id AND tta.team_id = $2 AND tta.is_active = true
            )
          )`,
      [orgId, teamId]
    );
    return Number(res.rows[0]?.count ?? '0');
  }

  /**
   * Tells each affected Member once about a Team change, however many Tasks it touches (Product §16.3).
   * Tasks the person also holds through another path are unaffected and not counted. Call it while the
   * Team assignment is still live: after a join, before a removal or archive.
   */
  async notifyTeamResponsibilityChange(
    tx: SqlExecutor,
    params: {
      orgId: string;
      teamId: string;
      teamName: string;
      membershipIds: readonly string[];
      change: 'joined' | 'left' | 'archived';
      actorAccountId: string;
    }
  ) {
    const eventId = crypto.randomUUID();
    for (const membershipId of new Set(params.membershipIds)) {
      const affected = await tx.query<{ account_id: string; count: string }>(
        `SELECT m.account_id, count(t.id)::text AS count
           FROM memberships m
           JOIN continuity_task_team_assignees tta
             ON tta.org_id = m.org_id AND tta.team_id = $3 AND tta.is_active = true
           JOIN continuity_task_records t
             ON t.id = tta.task_id AND t.org_id = tta.org_id
            AND t.lifecycle = 'active' AND t.status IN ('open', 'in_progress')
           LEFT JOIN projects p ON p.id = t.project_id AND p.org_id = t.org_id
          WHERE m.org_id = $1 AND m.id = $2 AND m.state = 'active'
            AND (p.id IS NULL OR p.lifecycle = 'active')
            AND NOT EXISTS (
              SELECT 1 FROM continuity_task_assignees cta
               WHERE cta.task_id = t.id AND cta.is_active = true
                 AND cta.membership_id = m.id AND cta.member_generation = m.activation_generation
            )
            AND NOT EXISTS (
              SELECT 1 FROM continuity_task_team_assignees other
              JOIN org_teams ot ON ot.id = other.team_id AND ot.archived_at IS NULL
              JOIN team_memberships tm
                ON tm.team_id = other.team_id AND tm.is_active = true
               AND tm.membership_id = m.id AND tm.member_generation = m.activation_generation
               WHERE other.task_id = t.id AND other.is_active = true AND other.team_id <> $3
            )
          GROUP BY m.account_id`,
        [params.orgId, membershipId, params.teamId]
      );
      const hit = affected.rows[0];
      if (!hit || hit.account_id === params.actorAccountId) continue;
      const count = Number(hit.count);
      const tasks = `${count} active ${count === 1 ? 'Task' : 'Tasks'}`;
      await this.insertNotification(tx, {
        orgId: params.orgId,
        membershipId,
        accountId: hit.account_id,
        category: 'task_assignment',
        dedupeKey: `team-tasks:${params.teamId}:${eventId}`,
        title: `Team responsibilities changed: ${params.teamName}`,
        body:
          params.change === 'joined'
            ? `You joined this Team and now share responsibility for ${tasks}.`
            : params.change === 'left'
              ? `You left this Team and no longer share responsibility for ${tasks}.`
              : `This Team was archived. You no longer share responsibility for ${tasks}.`,
        targetKind: 'my_work_tasks',
        targetId: null,
        metadata: { event: `team_${params.change}` }
      });
    }
  }

  // ---------------------------------------------------------------- notifications

  /** Current Task permissions of other active Members, evaluated by the same engine as the caller's own. */
  async memberPermissions(
    tx: SqlExecutor,
    row: TaskRow,
    accountIds: readonly string[] | 'all'
  ): Promise<Map<string, { membershipId: string; permissions: TaskPermissionMatrix }>> {
    const result = new Map<string, { membershipId: string; permissions: TaskPermissionMatrix }>();
    if (accountIds !== 'all' && accountIds.length === 0) return result;
    const members = await tx.query<{
      id: string;
      account_id: string;
      role: OrganisationRole;
      activation_generation: string;
      is_primary_owner: boolean;
      org_lifecycle: OrganisationLifecycle;
    }>(
      `SELECT m.id, m.account_id, m.role, m.activation_generation::text,
              COALESCE(o.primary_owner_membership_id = m.id, false) AS is_primary_owner,
              o.lifecycle AS org_lifecycle
         FROM memberships m
         JOIN organisations o ON o.id = m.org_id
        WHERE m.org_id = $1 AND m.state = 'active' AND ($2::uuid[] IS NULL OR m.account_id = ANY($2::uuid[]))`,
      [row.org_id, accountIds === 'all' ? null : [...accountIds]]
    );
    const effective = await this.effectiveAccounts(tx, row);
    for (const m of members.rows) {
      let projectAccess: TaskProjectAccess = 'none';
      if (row.project_id) {
        const access = await this.policy.evaluateProjectAccessForActor(
          tx,
          {
            accountId: asBrand<AccountId>(m.account_id),
            orgId: asBrand<OrganisationId>(row.org_id),
            membershipId: asBrand<MembershipId>(m.id),
            role: m.role,
            membershipState: 'active',
            activationGeneration: Number(m.activation_generation),
            isPrimaryOwner: m.is_primary_owner,
            recentlyReauthenticated: false
          },
          m.org_lifecycle,
          row.project_id,
          row.org_id,
          row.project_lifecycle ?? 'active'
        );
        projectAccess = access.level;
      }
      const permissions = evaluateTaskPermissions({
        orgLifecycle: m.org_lifecycle,
        actorAccountId: m.account_id,
        taskOwnerAccountId: row.owner_account_id,
        taskProjectId: row.project_id,
        projectAccess,
        isEffectiveAssignee: effective.has(m.account_id),
        projectLifecycle: row.project_lifecycle,
        taskStatus: row.status,
        taskLifecycle: row.lifecycle
      });
      if (permissions.canView) result.set(m.account_id, { membershipId: m.id, permissions });
    }
    return result;
  }

  /**
   * Sends one Task event and returns the accounts alerted. Without `directAccountIds` it goes to followers.
   * Recipients must currently be able to see the Task; only a person just unassigned is told without access,
   * and their copy names nothing (see `presentNotification`).
   */
  async notify(
    tx: SqlExecutor,
    row: TaskRow,
    event: {
      actorAccountId: string;
      category: TaskNotificationCategory;
      event: string;
      title: string;
      body: string;
      dedupeSuffix: string;
      directAccountIds?: readonly string[];
      alreadyNotified?: ReadonlySet<string>;
    },
    digest?: TaskNoticeDigest
  ): Promise<Set<string>> {
    const followers = new Set<string>();
    const unfollowed: string[] = [];
    if (!event.directAccountIds) {
      followers.add(row.owner_account_id);
      for (const id of await this.effectiveAccounts(tx, row)) followers.add(id);
      const explicit = await tx.query<{ account_id: string; is_following: boolean }>(
        `SELECT account_id, is_following FROM task_followers WHERE org_id = $1 AND task_id = $2`,
        [row.org_id, row.id]
      );
      for (const f of explicit.rows) {
        if (f.is_following) followers.add(f.account_id);
        else unfollowed.push(f.account_id);
      }
    }
    const recipients = computeTaskNotificationRecipients({
      actorAccountId: event.actorAccountId,
      eventKind: event.directAccountIds ? 'assignment' : 'activity',
      followerAccountIds: Array.from(followers),
      explicitlyUnfollowedAccountIds: unfollowed,
      directTargetAccountIds: event.directAccountIds,
      alreadyNotifiedAccountIds: Array.from(event.alreadyNotified ?? [])
    });
    if (recipients.length === 0) return new Set();

    const permitted =
      event.event === 'unassigned'
        ? await this.activeMemberships(tx, row.org_id, recipients)
        : new Map(
            Array.from(await this.memberPermissions(tx, row, recipients), ([id, m]) => [id, m.membershipId])
          );
    for (const [accountId, membershipId] of permitted) {
      const notice: TaskNotice = {
        orgId: row.org_id,
        membershipId,
        accountId,
        category: event.category,
        dedupeKey: `task:${row.id}:${event.category}:${event.dedupeSuffix}`,
        title: event.title,
        body: event.body,
        targetKind: 'task',
        targetId: row.id,
        metadata: { event: event.event }
      };
      if (digest) digest.set(accountId, [...(digest.get(accountId) ?? []), notice]);
      else await this.insertNotification(tx, notice);
    }
    return new Set(permitted.keys());
  }

  /**
   * Rechecks a stored Task notification against current authority. Null hides it; an ended assignment the
   * person can no longer open stays as a neutral notice without the Task's name.
   */
  async presentNotification(
    auth: AuthenticatedRequestContext,
    notice: { targetId: string | null; metadata: Record<string, unknown>; title: string; body: string }
  ): Promise<{ title: string; body: string; targetId: string | null; projectId: string | null } | null> {
    const task = notice.targetId ? await this.getVisible(null, auth, notice.targetId) : null;
    if (task && task.lifecycle === 'active') {
      return {
        title: notice.title,
        body: notice.body,
        targetId: task.id,
        projectId: task.projectId
      };
    }
    if (notice.metadata.event === 'unassigned') {
      return {
        title: 'Task assignment ended',
        body: 'You are no longer assigned to a Task.',
        targetId: null,
        projectId: null
      };
    }
    return null;
  }

  private async notifyChange(
    tx: SqlExecutor,
    actorAccountId: string,
    before: TaskRow,
    after: TaskRow,
    assignees: { before: ReadonlySet<string>; after: ReadonlySet<string>; assigneesChanged: boolean },
    digest?: TaskNoticeDigest
  ) {
    const rev = after.row_revision;
    const added = await this.notify(tx, after, {
      actorAccountId,
      category: 'task_assignment',
      event: 'assigned',
      title: `Assigned to Task: ${after.title}`,
      body: 'You were assigned to this Task.',
      dedupeSuffix: `assigned:${rev}`,
      directAccountIds: Array.from(assignees.after).filter((id) => !assignees.before.has(id))
    }, digest);
    const removed = await this.notify(tx, after, {
      actorAccountId,
      category: 'task_assignment',
      event: 'unassigned',
      title: `Unassigned from Task: ${after.title}`,
      body: 'You are no longer assigned to this Task.',
      dedupeSuffix: `unassigned:${rev}`,
      directAccountIds: Array.from(assignees.before).filter((id) => !assignees.after.has(id))
    }, digest);

    const changes: string[] = [];
    if (after.status !== before.status) {
      const wasFinished = before.status === 'completed' || before.status === 'cancelled';
      const isFinished = after.status === 'completed' || after.status === 'cancelled';
      changes.push(
        wasFinished && !isFinished
          ? `Reopened as ${TASK_STATUS_LABELS[after.status]}.`
          : after.status === 'cancelled'
            ? 'Task cancelled.'
            : `Status changed to ${TASK_STATUS_LABELS[after.status]}.`
      );
    }
    if (after.due_date !== before.due_date) {
      changes.push(after.due_date ? `Due date changed to ${after.due_date}.` : 'Due date removed.');
    }
    if (assignees.assigneesChanged) changes.push('Assignees changed.');
    if (changes.length === 0) return;
    await this.notify(tx, after, {
      actorAccountId,
      category: 'task_activity',
      event: 'changed',
      title: `Task updated: ${after.title}`,
      body: changes.join(' '),
      dedupeSuffix: `changed:${rev}`,
      alreadyNotified: new Set([...added, ...removed])
    }, digest);
  }

  /** Tells each person once about Tasks changed together. The summary counts Tasks and names none. */
  async sendDigest(tx: SqlExecutor, digest: TaskNoticeDigest, key: string) {
    for (const notices of digest.values()) {
      const first = notices[0]!;
      if (notices.length === 1) {
        await this.insertNotification(tx, first);
        continue;
      }
      const assigned = notices.filter((n) => n.metadata.event === 'assigned').length;
      await this.personalNotify.send(tx, {
        orgId: first.orgId, membershipId: first.membershipId, accountId: first.accountId,
        category: assigned ? 'task_assignment' : 'task_activity',
        dedupeKey: `tasks:${key}`,
        title: assigned === notices.length ? `${assigned} Tasks assigned to you` : `${notices.length} Tasks updated`,
        body: assigned && assigned !== notices.length ? `${assigned} of them are now assigned to you.` : 'Open Tasks to see them.',
        targetKind: 'my_work_tasks'
      });
    }
  }

  private async insertNotification(tx: SqlExecutor, n: TaskNotice) {
    // project_id stays null: Task alerts follow Task authority, which can exist without Project access.
    const { notificationId } = await this.personalNotify.send(tx, n);
    if (!notificationId) return;
    // Identifiers only: delivery (Phase 20) must re-read and re-authorise before composing a message.
    await this.auditJobs.enqueueOutbox(tx, {
      orgId: n.orgId,
      topic: 'task_notification',
      idempotencyKey: `task_notification:${notificationId}`,
      payload: {
        notificationId,
        category: n.category,
        taskId: n.targetId,
        recipientMembershipId: n.membershipId
      }
    });
  }

  // ---------------------------------------------------------------- internals

  private async loadTeamMembers(q: SqlExecutor, orgId: string, teamIds: readonly string[]) {
    const byTeam = new Map<
      string,
      Array<{ teamId: string; membershipId: string; accountId: string; displayName: string }>
    >();
    if (teamIds.length === 0) return byTeam;
    const res = await q.query<{
      team_id: string;
      membership_id: string;
      account_id: string;
      display_name: string;
    }>(
      `SELECT tm.team_id, tm.membership_id, m.account_id,
              COALESCE(NULLIF(btrim(a.display_name), ''), a.canonical_email) AS display_name
         FROM team_memberships tm
         JOIN memberships m
           ON m.id = tm.membership_id AND m.org_id = tm.org_id
          AND m.state = 'active' AND m.activation_generation = tm.member_generation
         JOIN accounts a ON a.id = m.account_id
        WHERE tm.org_id = $1 AND tm.team_id = ANY($2::uuid[]) AND tm.is_active = true`,
      [orgId, [...teamIds]]
    );
    for (const r of res.rows) {
      const list = byTeam.get(r.team_id) ?? [];
      list.push({
        teamId: r.team_id,
        membershipId: r.membership_id,
        accountId: r.account_id,
        displayName: r.display_name
      });
      byTeam.set(r.team_id, list);
    }
    return byTeam;
  }

  async effectiveAccounts(tx: SqlExecutor, row: Pick<TaskRow, 'id' | 'org_id'>): Promise<Set<string>> {
    const res = await tx.query<{ account_id: string }>(
      `SELECT m.account_id
         FROM continuity_task_records t
         JOIN memberships m ON m.org_id = t.org_id AND m.state = 'active'
        WHERE t.id = $1 AND t.org_id = $2
          AND ${isEffectiveAssigneeSql('m.id', 'm.activation_generation')}`,
      [row.id, row.org_id]
    );
    return new Set(res.rows.map((r) => r.account_id));
  }

  async activeMemberships(tx: SqlExecutor, orgId: string, accountIds: readonly string[]) {
    const res = await tx.query<{ id: string; account_id: string }>(
      `SELECT id, account_id FROM memberships
        WHERE org_id = $1 AND state = 'active' AND account_id = ANY($2::uuid[])`,
      [orgId, [...accountIds]]
    );
    return new Map(res.rows.map((r) => [r.account_id, r.id]));
  }

  private async standaloneAudience(tx: SqlExecutor, row: TaskRow): Promise<Set<string>> {
    if (row.project_id) return new Set();
    const audience = await this.effectiveAccounts(tx, row);
    audience.add(row.owner_account_id);
    return audience;
  }

  /**
   * Appends the change other devices pull. Entries carry no content: the pull re-reads the Task with the
   * puller's current authority. A standalone Task is announced only to people who can or could open it.
   */
  private async recordChange(
    tx: SqlExecutor,
    row: TaskRow,
    previous: { projectId: string | null; audience: ReadonlySet<string> } | null
  ) {
    const changeKind = row.lifecycle === 'trashed' ? 'tombstone' : 'upsert';
    const payload = JSON.stringify({ id: row.id });
    if (row.project_id || previous?.projectId) {
      await tx.query(
        `INSERT INTO sync_change_log (org_id, stream_scope, record_kind, record_id, row_revision, change_kind, delta_payload)
         VALUES ($1, 'org_shared', 'task', $2, $3, $4, $5::jsonb)`,
        [row.org_id, row.id, Number(row.row_revision), changeKind, payload]
      );
      return;
    }
    const audience = await this.standaloneAudience(tx, row);
    for (const id of previous?.audience ?? []) audience.add(id);
    for (const accountId of audience) {
      await tx.query(
        `INSERT INTO sync_change_log (org_id, owner_account_id, stream_scope, record_kind, record_id, row_revision, change_kind, delta_payload)
         VALUES ($1, $2, 'account_private', 'task', $3, $4, $5, $6::jsonb)`,
        [row.org_id, accountId, row.id, Number(row.row_revision), changeKind, payload]
      );
    }
  }

  /** Done/Cancelled stop reminders; reopening resumes only those still in the future; date moves re-time relative ones. */
  private async syncReminders(tx: SqlExecutor, before: TaskRow, after: TaskRow) {
    if (after.status === 'completed' || after.status === 'cancelled') {
      await tx.query(
        `UPDATE task_reminders SET status = 'stopped', stop_reason = 'finished', updated_at = now()
          WHERE org_id = $1 AND task_id = $2 AND status = 'active'`,
        [after.org_id, after.id]
      );
    }
    if (before.start_date !== after.start_date || before.due_date !== after.due_date) {
      const relative = await tx.query<{
        id: string;
        relative_field: 'start_date' | 'due_date';
        relative_offset_minutes: number;
        wall_time: string | null;
        time_zone: string | null;
      }>(
        `SELECT id, relative_field, relative_offset_minutes, wall_time, time_zone FROM task_reminders
          WHERE org_id = $1 AND task_id = $2 AND reminder_kind = 'relative'
            AND (status = 'active' OR (status = 'stopped' AND stop_reason = 'finished'))`,
        [after.org_id, after.id]
      );
      for (const r of relative.rows) {
        await tx.query(`UPDATE task_reminders SET remind_at = $1, updated_at = now() WHERE id = $2`, [
          resolveTaskReminderInstant({
            baseDate: r.relative_field === 'start_date' ? after.start_date : after.due_date,
            offsetDays: Math.round(r.relative_offset_minutes / 1440),
            wallTime: r.wall_time ?? '09:00',
            timeZone: r.time_zone ?? 'UTC'
          }),
          r.id
        ]);
      }
    }
    if (after.status === 'open' || after.status === 'in_progress') {
      await tx.query(
        `UPDATE task_reminders SET status = 'active', stop_reason = NULL, updated_at = now()
          WHERE org_id = $1 AND task_id = $2 AND status = 'stopped' AND stop_reason = 'finished'
            AND (remind_at IS NULL OR remind_at > now())`,
        [after.org_id, after.id]
      );
    }
  }

  private async refreshAssignmentState(tx: SqlExecutor, orgId: string, taskId: string): Promise<boolean> {
    const res = await tx.query<{ assigned: boolean }>(
      `WITH live_team AS (
         SELECT tta.team_id
           FROM continuity_task_team_assignees tta
           JOIN org_teams ot ON ot.id = tta.team_id AND ot.org_id = tta.org_id AND ot.archived_at IS NULL
          WHERE tta.org_id = $1 AND tta.task_id = $2 AND tta.is_active = true
          ORDER BY tta.assigned_at ASC, tta.team_id ASC
          LIMIT 1
       ), state AS (
         SELECT EXISTS (SELECT 1 FROM live_team)
             OR EXISTS (
               SELECT 1 FROM continuity_task_assignees cta
               JOIN memberships m
                 ON m.id = cta.membership_id AND m.org_id = cta.org_id
                AND m.state = 'active' AND m.activation_generation = cta.member_generation
                WHERE cta.org_id = $1 AND cta.task_id = $2 AND cta.is_active = true
             ) AS assigned
       )
       UPDATE continuity_task_records t
          SET assigned_team_id = (SELECT team_id FROM live_team),
              assignment_state = CASE WHEN state.assigned THEN 'assigned' ELSE 'unassigned' END,
              is_private = (t.project_id IS NULL AND NOT state.assigned)
         FROM state
        WHERE t.id = $2 AND t.org_id = $1
        RETURNING state.assigned`,
      [orgId, taskId]
    );
    return Boolean(res.rows[0]?.assigned);
  }

  private async requireActiveMembers(tx: SqlExecutor, orgId: string, ids: readonly string[]) {
    const unique = Array.from(new Set(ids));
    if (unique.length === 0) return [];
    const res = await tx.query<{ id: string; activation_generation: string }>(
      `SELECT id, activation_generation::text FROM memberships
        WHERE org_id = $1 AND state = 'active' AND id = ANY($2::uuid[])
        FOR SHARE`,
      [orgId, unique]
    );
    if (res.rows.length !== unique.length) {
      throw new DomainError('VALIDATION_ERROR', 'Only active Organisation Members can be assigned');
    }
    return res.rows;
  }

  private async requireActiveTeams(tx: SqlExecutor, orgId: string, ids: readonly string[]) {
    const unique = Array.from(new Set(ids));
    if (unique.length === 0) return [];
    const res = await tx.query<{ id: string }>(
      `SELECT id FROM org_teams
        WHERE org_id = $1 AND archived_at IS NULL AND id = ANY($2::uuid[])
        FOR SHARE`,
      [orgId, unique]
    );
    if (res.rows.length !== unique.length) {
      throw new DomainError('VALIDATION_ERROR', 'Only active Organisation Teams can be assigned');
    }
    return unique;
  }

  private async replaceDirectAssignees(
    tx: SqlExecutor,
    orgId: string,
    taskId: string,
    members: ReadonlyArray<{ id: string; activation_generation: string }>
  ) {
    await tx.query(
      // Rows of departed Members survive only on finished Tasks, as attribution; leave them alone.
      `UPDATE continuity_task_assignees cta SET is_active = false, removed_at = now()
         FROM memberships m
        WHERE m.id = cta.membership_id AND m.org_id = cta.org_id
          AND m.state = 'active' AND m.activation_generation = cta.member_generation
          AND cta.org_id = $1 AND cta.task_id = $2 AND cta.is_active = true
          AND NOT (cta.membership_id = ANY($3::uuid[]))`,
      [orgId, taskId, members.map((m) => m.id)]
    );
    for (const m of members) {
      await tx.query(
        `INSERT INTO continuity_task_assignees (org_id, task_id, membership_id, member_generation, is_active)
         VALUES ($1, $2, $3, $4, true)
         ON CONFLICT (task_id, membership_id, member_generation)
         DO UPDATE SET is_active = true, removed_at = NULL`,
        [orgId, taskId, m.id, Number(m.activation_generation)]
      );
    }
  }

  private async replaceTeamAssignees(
    tx: SqlExecutor,
    orgId: string,
    taskId: string,
    teamIds: readonly string[]
  ) {
    await tx.query(
      `UPDATE continuity_task_team_assignees SET is_active = false, removed_at = now(), removal_reason = NULL
        WHERE org_id = $1 AND task_id = $2 AND is_active = true AND NOT (team_id = ANY($3::uuid[]))`,
      [orgId, taskId, [...teamIds]]
    );
    for (const teamId of teamIds) {
      await tx.query(
        `INSERT INTO continuity_task_team_assignees (org_id, task_id, team_id, is_active)
         VALUES ($1, $2, $3, true)
         ON CONFLICT (task_id, team_id)
         DO UPDATE SET is_active = true, removed_at = NULL, removal_reason = NULL`,
        [orgId, taskId, teamId]
      );
    }
  }
}

@Module({
  imports: [PolicyModule, AuditJobsModule, NotifyModule],
  providers: [TaskCoreService],
  exports: [TaskCoreService]
})
export class TaskCoreModule {}
