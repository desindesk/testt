import crypto from 'node:crypto';
import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Injectable,
  Module,
  Param,
  Patch,
  Post,
  Put,
  Query,
  UseGuards
} from '@nestjs/common';
import {
  BulkUpdateTasksRequest,
  BulkUpdateTasksRequestSchema,
  CreateTaskCommentRequest,
  CreateTaskCommentRequestSchema,
  CreateTaskReminderRequest,
  CreateTaskReminderRequestSchema,
  CreateWorkTaskRequest,
  CreateWorkTaskRequestSchema,
  RequestTaskReassignmentRequest,
  RequestTaskReassignmentSchema,
  ToggleTaskFollowRequest,
  ToggleTaskFollowRequestSchema,
  UpdateTaskCommentRequest,
  UpdateTaskCommentRequestSchema,
  UpdateTaskRequest,
  UpdateTaskRequestSchema,
  UpdateTaskViewPreferencesRequest,
  UpdateTaskViewPreferencesSchema
} from '@cwos/api-contracts';
import {
  defaultTaskView,
  DomainError,
  TaskCommentRecord,
  TaskViewPreferences,
  buildOneLevelCommentThreads,
  changedTaskScalarFields,
  computeProjectTasksOrientation,
  isValidTimeZone,
  resolveTaskReminderInstant,
  validateTaskDates,
  viewerCalendarDate
} from '@cwos/domain';
import {
  AuthContextGuard,
  AuthenticatedRequestContext,
  CurrentAuth
} from '../../common/auth/auth-context.guard';
import { DatabaseService, SqlExecutor } from '../../common/database/database.service';
import { ZodValidationPipe } from '../../common/validation/zod-validation.pipe';
import { PolicyModule } from '../policy/policy.module';
import { TaskCoreModule, TaskCoreService, type TaskNoticeDigest } from './task-core.service';

const ISO = `'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'`;

@Injectable()
export class TasksService {
  constructor(
    private readonly db: DatabaseService,
    private readonly core: TaskCoreService
  ) {}

  async listMyWorkTasks(auth: AuthenticatedRequestContext, trashed: boolean) {
    return { tasks: await this.core.listMyWork(auth, trashed ? 'trashed' : 'active') };
  }

  /** `today` is the viewer's calendar date: Due is date-only and never compared in the server's zone. */
  async listProjectTasks(
    auth: AuthenticatedRequestContext,
    projectId: string,
    trashed: boolean,
    today?: string
  ) {
    const tasks = await this.core.listForProject(auth, projectId, trashed ? 'trashed' : 'active');
    const viewerToday = today && validateTaskDates(today, null).valid ? today : viewerCalendarDate();
    return { tasks, orientation: computeProjectTasksOrientation(tasks, viewerToday) };
  }

  private async requireTask(
    executor: SqlExecutor | null,
    auth: AuthenticatedRequestContext,
    taskId: string
  ) {
    const actor = this.core.requireMember(auth);
    const row = await this.core.loadRow(executor ?? this.db.db, actor.orgId, taskId);
    if (!row) throw new DomainError('NOT_FOUND', 'Task not found');
    const task = (await this.core.hydrate(executor, auth, [row]))[0];
    if (!task) throw new DomainError('FORBIDDEN', 'You do not have access to this Task');
    return { actor, row, task };
  }

  async getTaskDetails(auth: AuthenticatedRequestContext, taskId: string) {
    const { actor, task } = await this.requireTask(null, auth, taskId);

    const commentRows = await this.db.query<{
      id: string;
      parent_comment_id: string | null;
      author_account_id: string;
      author_membership_id: string;
      author_display_name: string;
      body: string;
      mention_membership_ids: string[];
      mention_team_ids: string[];
      deleted_at: string | null;
      created_at: string;
      updated_at: string;
    }>(
      `SELECT tc.id, tc.parent_comment_id, tc.author_account_id, tc.author_membership_id,
              COALESCE(NULLIF(btrim(a.display_name), ''), a.canonical_email) AS author_display_name,
              tc.body, tc.mention_membership_ids, tc.mention_team_ids,
              to_char(tc.deleted_at AT TIME ZONE 'UTC', ${ISO}) AS deleted_at,
              to_char(tc.created_at AT TIME ZONE 'UTC', ${ISO}) AS created_at,
              to_char(tc.updated_at AT TIME ZONE 'UTC', ${ISO}) AS updated_at
         FROM task_comments tc
         JOIN accounts a ON a.id = tc.author_account_id
        WHERE tc.org_id = $1 AND tc.task_id = $2
        ORDER BY tc.created_at ASC`,
      [actor.orgId, taskId]
    );
    const comments: TaskCommentRecord[] = commentRows.rows.map((c) => ({
      id: c.id,
      taskId,
      parentCommentId: c.parent_comment_id,
      authorAccountId: c.author_account_id,
      authorMembershipId: c.author_membership_id,
      authorDisplayName: c.author_display_name,
      body: c.deleted_at ? 'Comment deleted' : c.body,
      mentionMembershipIds: c.deleted_at ? [] : c.mention_membership_ids,
      mentionTeamIds: c.deleted_at ? [] : c.mention_team_ids,
      deletedAt: c.deleted_at,
      createdAt: c.created_at,
      updatedAt: c.updated_at
    }));

    const reminders = await this.db.query<{
      id: string;
      reminderKind: 'fixed' | 'relative';
      remindAt: string | null;
      relativeField: 'start_date' | 'due_date' | null;
      relativeOffsetDays: number | null;
      wallTime: string | null;
      timeZone: string | null;
      status: 'active' | 'dismissed' | 'stopped';
      forName: string | null;
      setByName: string | null;
    }>(
      `SELECT r.id, reminder_kind AS "reminderKind",
              to_char(remind_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS "remindAt",
              relative_field AS "relativeField", relative_offset_minutes / 1440 AS "relativeOffsetDays",
              wall_time AS "wallTime", time_zone AS "timeZone", status,
              CASE WHEN r.owner_account_id <> $3 THEN COALESCE(NULLIF(btrim(a.display_name), ''), a.canonical_email) END AS "forName",
              CASE WHEN r.owner_account_id = $3 AND r.created_by_account_id <> $3 THEN COALESCE(NULLIF(btrim(c.display_name), ''), c.canonical_email) END AS "setByName"
         FROM task_reminders r JOIN accounts a ON a.id = r.owner_account_id LEFT JOIN accounts c ON c.id = r.created_by_account_id
        WHERE r.org_id = $1 AND r.task_id = $2 AND (r.owner_account_id = $3 OR r.created_by_account_id = $3)
        ORDER BY r.created_at ASC`,
      [actor.orgId, taskId, actor.accountId]
    );

    // A request is between its author and the people who can act on it.
    const requests = await this.db.query<{
      id: string;
      requesterMembershipId: string;
      requesterDisplayName: string;
      note: string;
      createdAt: string;
    }>(
      `SELECT r.id, r.requester_membership_id AS "requesterMembershipId",
              COALESCE(NULLIF(btrim(a.display_name), ''), a.canonical_email) AS "requesterDisplayName",
              r.note, to_char(r.created_at AT TIME ZONE 'UTC', ${ISO}) AS "createdAt"
         FROM task_reassignment_requests r
         JOIN accounts a ON a.id = r.requester_account_id
        WHERE r.org_id = $1 AND r.task_id = $2 AND r.status = 'open'
          AND ($3::boolean OR r.requester_account_id = $4)
        ORDER BY r.created_at DESC`,
      [actor.orgId, taskId, task.permissions.canEditAssignees, actor.accountId]
    );

    return {
      task,
      commentThreads: buildOneLevelCommentThreads(comments),
      reminders: reminders.rows,
      reassignmentRequests: requests.rows
    };
  }

  createTask(auth: AuthenticatedRequestContext, input: CreateWorkTaskRequest) {
    return this.db.withTransaction((tx) => this.core.create(tx, auth, input));
  }

  /** Each Task is checked and saved on its own, so one refusal leaves the others changed and is reported by name. */
  async updateTasks(auth: AuthenticatedRequestContext, input: BulkUpdateTasksRequest) {
    const digest: TaskNoticeDigest = new Map();
    const results: Array<{ taskId: string; task: Awaited<ReturnType<TasksService['updateTask']>>['task']; error: string | null }> = [];
    for (const { taskId, ...change } of input.changes) {
      const notices: TaskNoticeDigest = new Map();
      try {
        const { task } = await this.updateTask(auth, taskId, change, notices);
        for (const [account, held] of notices) digest.set(account, [...(digest.get(account) ?? []), ...held]);
        results.push({ taskId, task, error: null });
      } catch (err) {
        if (!(err instanceof DomainError)) throw err;
        results.push({ taskId, task: null, error: err.message });
      }
    }
    await this.db.withTransaction((tx) => this.core.sendDigest(tx, digest, crypto.randomUUID()));
    return { results };
  }

  async updateTask(auth: AuthenticatedRequestContext, taskId: string, input: UpdateTaskRequest, digest?: TaskNoticeDigest) {
    const actor = this.core.requireWritableMember(auth);
    const { expectedRevision, baseFieldRevisions, ...patch } = input;
    return this.db.withTransaction(async (tx) => {
      const row = await this.core.loadRow(tx, actor.orgId, taskId, { lock: true });
      if (!row) throw new DomainError('NOT_FOUND', 'Task not found');
      const current = (await this.core.hydrate(tx, auth, [row]))[0];
      if (!current) throw new DomainError('FORBIDDEN', 'You do not have access to this Task');

      if (current.rowRevision !== expectedRevision) {
        const relational =
          patch.projectId !== undefined ||
          patch.assigneeMembershipIds !== undefined ||
          patch.assigneeTeamIds !== undefined;
        const stale = changedTaskScalarFields(current, patch).some(
          (f) => baseFieldRevisions?.[f] !== current.fieldRevisions[f]
        );
        if (relational || stale || !baseFieldRevisions) {
          throw new DomainError(
            'CONFLICT',
            'Someone else changed this Task. Review the latest version, then apply your change again.'
          );
        }
      }
      const task = await this.core.applyPatch(tx, auth, row, patch, digest);
      return { task, accessEnded: task === null };
    });
  }

  async trashTask(auth: AuthenticatedRequestContext, taskId: string) {
    await this.db.withTransaction((tx) => this.core.trash(tx, auth, taskId));
    return { id: taskId, lifecycle: 'trashed' as const };
  }

  async restoreTask(auth: AuthenticatedRequestContext, taskId: string) {
    await this.db.withTransaction((tx) => this.core.restore(tx, auth, taskId));
    return { id: taskId, lifecycle: 'active' as const };
  }

  /** People and Teams who can already open the Task; a mention communicates and never grants access. */
  async listMentionable(auth: AuthenticatedRequestContext, taskId: string) {
    const { actor, row, task } = await this.requireTask(null, auth, taskId);
    if (!task.permissions.canComment) return { members: [], teams: [] };
    const permitted = await this.core.memberPermissions(this.db.db, row, 'all');
    const membershipIds = Array.from(permitted.values(), (m) => m.membershipId);
    const members = await this.db.query<{ membershipId: string; displayName: string }>(
      `SELECT m.id AS "membershipId",
              COALESCE(NULLIF(btrim(a.display_name), ''), a.canonical_email) AS "displayName"
         FROM memberships m JOIN accounts a ON a.id = m.account_id
        WHERE m.org_id = $1 AND m.id = ANY($2::uuid[]) AND m.id <> $3
        ORDER BY "displayName" ASC`,
      [actor.orgId, membershipIds, actor.membershipId]
    );
    const teams = await this.mentionableTeams(this.db.db, actor.orgId, membershipIds, null);
    return { members: members.rows, teams };
  }

  private async mentionableTeams(
    tx: SqlExecutor,
    orgId: string,
    permittedMembershipIds: readonly string[],
    onlyTeamIds: readonly string[] | null
  ) {
    const res = await tx.query<{ teamId: string; name: string; membershipIds: string[] }>(
      `SELECT ot.id AS "teamId", ot.name, ARRAY(SELECT m.id::text FROM team_memberships tm JOIN memberships m ON m.id = tm.membership_id AND m.activation_generation = tm.member_generation
                WHERE tm.team_id = ot.id AND tm.is_active AND m.id = ANY($2::uuid[])) AS "membershipIds" FROM org_teams ot
        WHERE ot.org_id = $1 AND ot.archived_at IS NULL
          AND ($3::uuid[] IS NULL OR ot.id = ANY($3::uuid[]))
          AND EXISTS (
            SELECT 1 FROM team_memberships tm
            JOIN memberships m ON m.id = tm.membership_id AND m.activation_generation = tm.member_generation
             WHERE tm.team_id = ot.id AND tm.is_active = true AND m.id = ANY($2::uuid[])
          )
        ORDER BY ot.name ASC`,
      [orgId, [...permittedMembershipIds], onlyTeamIds ? [...onlyTeamIds] : null]
    );
    return res.rows;
  }

  async addComment(
    auth: AuthenticatedRequestContext,
    taskId: string,
    input: CreateTaskCommentRequest
  ) {
    this.core.requireWritableMember(auth);
    return this.db.withTransaction(async (tx) => {
      const { actor, row, task } = await this.requireTask(tx, auth, taskId);
      if (!task.permissions.canComment) {
        throw new DomainError('FORBIDDEN', 'You do not have permission to comment on this Task');
      }

      // Replies stay one level deep: a reply to a reply joins the original thread.
      let parentId = input.parentCommentId ?? null;
      if (parentId) {
        const parent = await tx.query<{ id: string; parent_comment_id: string | null }>(
          `SELECT id, parent_comment_id FROM task_comments WHERE id = $1 AND task_id = $2 AND org_id = $3`,
          [parentId, taskId, actor.orgId]
        );
        if (!parent.rows[0]) throw new DomainError('NOT_FOUND', 'Comment not found');
        parentId = parent.rows[0].parent_comment_id ?? parent.rows[0].id;
      }

      const mentionMemberIds = Array.from(new Set(input.mentionMembershipIds));
      const mentionTeamIds = Array.from(new Set(input.mentionTeamIds));
      const mentioned = new Set<string>();
      if (mentionMemberIds.length > 0 || mentionTeamIds.length > 0) {
        const permitted = await this.core.memberPermissions(tx, row, 'all');
        const accountByMembership = new Map(
          Array.from(permitted, ([accountId, m]) => [m.membershipId, accountId])
        );
        const teams = await this.mentionableTeams(
          tx,
          actor.orgId,
          Array.from(accountByMembership.keys()),
          mentionTeamIds
        );
        if (
          mentionMemberIds.some((id) => !accountByMembership.has(id)) ||
          teams.length !== mentionTeamIds.length
        ) {
          throw new DomainError(
            'VALIDATION_ERROR',
            'You can only mention people who already have access to this Task'
          );
        }
        for (const id of mentionMemberIds) mentioned.add(accountByMembership.get(id)!);
        const teamMembers = await tx.query<{ membership_id: string }>(
          `SELECT DISTINCT tm.membership_id FROM team_memberships tm
            JOIN memberships m ON m.id = tm.membership_id AND m.activation_generation = tm.member_generation
            WHERE tm.org_id = $1 AND tm.team_id = ANY($2::uuid[]) AND tm.is_active = true`,
          [actor.orgId, mentionTeamIds]
        );
        for (const m of teamMembers.rows) {
          const accountId = accountByMembership.get(m.membership_id);
          if (accountId) mentioned.add(accountId);
        }
      }

      const commentId = input.idempotencyKey ?? crypto.randomUUID();
      const inserted = await tx.query<{ id: string }>(
        `INSERT INTO task_comments (
           id, org_id, task_id, parent_comment_id, author_account_id, author_membership_id,
           body, mention_membership_ids, mention_team_ids
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9::jsonb)
         ON CONFLICT (id) DO NOTHING
         RETURNING id`,
        [
          commentId,
          actor.orgId,
          taskId,
          parentId,
          actor.accountId,
          actor.membershipId,
          input.body,
          JSON.stringify(mentionMemberIds),
          JSON.stringify(mentionTeamIds)
        ]
      );
      if (!inserted.rows[0]) {
        const prior = await tx.query<{ parent_comment_id: string | null }>(
          `SELECT parent_comment_id FROM task_comments
            WHERE id = $1 AND org_id = $2 AND task_id = $3 AND author_account_id = $4`,
          [commentId, actor.orgId, taskId, actor.accountId]
        );
        if (!prior.rows[0]) throw new DomainError('CONFLICT', 'This comment could not be added; try again');
        return { id: commentId, parentCommentId: prior.rows[0].parent_comment_id };
      }

      await this.saveFollowing(tx, actor, taskId, true);

      const author = await tx.query<{ name: string }>(
        `SELECT COALESCE(NULLIF(btrim(display_name), ''), canonical_email) AS name FROM accounts WHERE id = $1`,
        [actor.accountId]
      );
      const name = author.rows[0]?.name ?? 'A Member';
      // Alerts never quote the comment: it can be edited, deleted or lose its audience afterwards.
      const alerted = await this.core.notify(tx, row, {
        actorAccountId: actor.accountId,
        category: 'task_mention',
        event: 'mentioned',
        title: `Mentioned on Task: ${task.title}`,
        body: `${name} mentioned you in a comment.`,
        dedupeSuffix: `comment:${commentId}`,
        directAccountIds: Array.from(mentioned)
      });
      await this.core.notify(tx, row, {
        actorAccountId: actor.accountId,
        category: 'task_activity',
        event: 'commented',
        title: `New comment on Task: ${task.title}`,
        body: parentId ? `${name} replied to a comment.` : `${name} added a comment.`,
        dedupeSuffix: `comment:${commentId}`,
        alreadyNotified: alerted
      });
      return { id: commentId, parentCommentId: parentId };
    });
  }

  /** Authorship alone is not enough: the author must still be allowed to comment on the Task. */
  private async requireOwnComment(
    tx: SqlExecutor,
    auth: AuthenticatedRequestContext,
    taskId: string,
    commentId: string
  ) {
    const { actor, task } = await this.requireTask(tx, auth, taskId);
    if (!task.permissions.canComment) {
      throw new DomainError('FORBIDDEN', 'You do not have permission to change comments on this Task');
    }
    const res = await tx.query<{ author_account_id: string }>(
      `SELECT author_account_id FROM task_comments
        WHERE id = $1 AND task_id = $2 AND org_id = $3 AND deleted_at IS NULL
        FOR UPDATE`,
      [commentId, taskId, actor.orgId]
    );
    if (!res.rows[0]) throw new DomainError('NOT_FOUND', 'Comment not found');
    if (res.rows[0].author_account_id !== actor.accountId) {
      throw new DomainError('FORBIDDEN', 'You can only change your own comments');
    }
    return actor;
  }

  async updateComment(
    auth: AuthenticatedRequestContext,
    taskId: string,
    commentId: string,
    input: UpdateTaskCommentRequest
  ) {
    this.core.requireWritableMember(auth);
    return this.db.withTransaction(async (tx) => {
      const actor = await this.requireOwnComment(tx, auth, taskId, commentId);
      await tx.query(
        `UPDATE task_comments SET body = $1, updated_at = now() WHERE id = $2 AND org_id = $3`,
        [input.body, commentId, actor.orgId]
      );
      return { id: commentId, body: input.body };
    });
  }

  async deleteComment(auth: AuthenticatedRequestContext, taskId: string, commentId: string) {
    this.core.requireWritableMember(auth);
    return this.db.withTransaction(async (tx) => {
      const actor = await this.requireOwnComment(tx, auth, taskId, commentId);
      // The row stays as a placeholder so replies keep their thread.
      await tx.query(
        `UPDATE task_comments SET deleted_at = now(), updated_at = now() WHERE id = $1 AND org_id = $2`,
        [commentId, actor.orgId]
      );
      return { id: commentId, deleted: true };
    });
  }

  private async saveFollowing(
    tx: SqlExecutor,
    actor: { orgId: string; membershipId: string; accountId: string },
    taskId: string,
    isFollowing: boolean
  ) {
    await tx.query(
      `INSERT INTO task_followers (org_id, task_id, membership_id, account_id, is_following, updated_at)
       VALUES ($1, $2, $3, $4, $5, now())
       ON CONFLICT (task_id, membership_id)
       DO UPDATE SET is_following = EXCLUDED.is_following, updated_at = now()`,
      [actor.orgId, taskId, actor.membershipId, actor.accountId, isFollowing]
    );
  }

  async setFollowing(
    auth: AuthenticatedRequestContext,
    taskId: string,
    input: ToggleTaskFollowRequest
  ) {
    const { actor, task } = await this.requireTask(null, auth, taskId);
    if (!task.permissions.canFollow) {
      throw new DomainError('FORBIDDEN', 'You cannot change following on this Task');
    }
    await this.saveFollowing(this.db.db, actor, taskId, input.isFollowing);
    return { taskId, isFollowing: input.isFollowing };
  }

  /** Asks people who can reassign the Task to do so. It never changes the assignment itself. */
  async requestReassignment(
    auth: AuthenticatedRequestContext,
    taskId: string,
    input: RequestTaskReassignmentRequest
  ) {
    this.core.requireWritableMember(auth);
    return this.db.withTransaction(async (tx) => {
      const { actor, row, task } = await this.requireTask(tx, auth, taskId);
      if (!task.permissions.canRequestReassignment) {
        throw new DomainError('FORBIDDEN', 'Only a current assignee can request reassignment');
      }
      const editors = Array.from(await this.core.memberPermissions(tx, row, 'all'))
        .filter(([, m]) => m.permissions.canEditAssignees)
        .map(([accountId]) => accountId);
      if (editors.length === 0) {
        throw new DomainError('CONFLICT', 'No one can currently reassign this Task');
      }
      const followers = await tx.query<{ account_id: string }>(
        `SELECT account_id FROM task_followers WHERE org_id = $1 AND task_id = $2 AND is_following = true`,
        [actor.orgId, taskId]
      );
      const involved = new Set([
        row.owner_account_id,
        ...followers.rows.map((f) => f.account_id),
        ...task.effectiveAssignees.map((a) => a.accountId)
      ]);
      const closest = editors.filter((id) => involved.has(id));

      const id = crypto.randomUUID();
      const inserted = await tx.query<{ id: string }>(
        `INSERT INTO task_reassignment_requests (id, org_id, task_id, requester_membership_id, requester_account_id, note)
         VALUES ($1, $2, $3, $4, $5, $6)
         ON CONFLICT (task_id, requester_membership_id) WHERE status = 'open' DO NOTHING
         RETURNING id`,
        [id, actor.orgId, taskId, actor.membershipId, actor.accountId, input.note]
      );
      if (!inserted.rows[0]) {
        throw new DomainError('CONFLICT', 'You already have an open reassignment request on this Task');
      }
      await this.core.notify(tx, row, {
        actorAccountId: actor.accountId,
        category: 'task_reassignment_request',
        event: 'reassignment_requested',
        title: `Reassignment requested: ${task.title}`,
        body: 'An assignee asked for this Task to be reassigned.',
        dedupeSuffix: `request:${id}`,
        directAccountIds: closest.length > 0 ? closest : editors
      });
      return { id, status: 'open' as const };
    });
  }

  async addReminder(
    auth: AuthenticatedRequestContext,
    taskId: string,
    input: CreateTaskReminderRequest
  ) {
    this.core.requireWritableMember(auth);
    const { actor, row, task } = await this.requireTask(null, auth, taskId);
    if (!task.permissions.canManageReminders) {
      throw new DomainError('FORBIDDEN', 'You cannot add a reminder to this Task');
    }
    if (task.status === 'completed' || task.status === 'cancelled') {
      throw new DomainError('CONFLICT', 'Reopen this Task before adding a reminder');
    }

    const timeZone = input.timeZone ?? null;
    if (timeZone && !isValidTimeZone(timeZone)) {
      throw new DomainError('VALIDATION_ERROR', 'Unknown time zone');
    }
    let remindAt = input.remindAt ?? null;
    const relative = input.reminderKind === 'relative';
    const field = input.relativeField ?? 'due_date';
    if (relative) {
      const baseDate = field === 'start_date' ? task.startDate : task.dueDate;
      if (!baseDate) {
        throw new DomainError(
          'VALIDATION_ERROR',
          `Set a ${field === 'start_date' ? 'Start' : 'Due'} date before adding this reminder`
        );
      }
      if (!input.wallTime || !timeZone) {
        throw new DomainError('VALIDATION_ERROR', 'Choose a time for this reminder');
      }
      remindAt = resolveTaskReminderInstant({
        baseDate,
        offsetDays: input.relativeOffsetDays ?? 0,
        wallTime: input.wallTime,
        timeZone
      });
    } else if (!remindAt) {
      throw new DomainError('VALIDATION_ERROR', 'Choose a date and time for this reminder');
    }

    // Each person gets a reminder of their own, which they can dismiss without changing anyone else's.
    let accounts: string[] = [actor.accountId];
    if (input.forMembershipIds) {
      const wanted = new Set(input.forMembershipIds.map((id) => (id === 'me' ? actor.membershipId : id)));
      if (!task.permissions.canEditCoreFields && [...wanted].some((id) => id !== actor.membershipId)) throw new DomainError('FORBIDDEN', 'You can only remind yourself of this Task');
      const permitted = new Map(Array.from(await this.core.memberPermissions(this.db.db, row, 'all'), ([accountId, m]) => [m.membershipId, accountId]));
      accounts = Array.from(wanted, (id) => permitted.get(id) ?? '');
      if (accounts.includes('')) throw new DomainError('VALIDATION_ERROR', 'You can only remind people who can open this Task');
    }
    const id = crypto.randomUUID();
    await this.db.query(
      `INSERT INTO task_reminders (
         id, org_id, task_id, owner_account_id, reminder_kind, remind_at,
         relative_field, relative_offset_minutes, wall_time, time_zone, created_by_account_id
       ) SELECT CASE WHEN who.n = 1 THEN $1::uuid ELSE gen_random_uuid() END, $2, $3, who.account_id, $5, $6::timestamptz, $7, $8, $9, $10, $11 FROM unnest($4::uuid[]) WITH ORDINALITY AS who(account_id, n)`,
      [
        id,
        actor.orgId,
        taskId,
        accounts,
        input.reminderKind,
        remindAt,
        relative ? field : null,
        relative ? (input.relativeOffsetDays ?? 0) * 1440 : null,
        relative ? input.wallTime : null,
        timeZone,
        actor.accountId
      ]
    );
    return { id, remindAt, status: 'active' as const };
  }

  async dismissReminder(auth: AuthenticatedRequestContext, taskId: string, reminderId: string) {
    const { actor } = await this.requireTask(null, auth, taskId);
    const res = await this.db.query<{ id: string }>(
      `UPDATE task_reminders SET status = 'dismissed', dismissed_at = now(), updated_at = now()
        WHERE id = $1 AND task_id = $2 AND org_id = $3 AND (owner_account_id = $4 OR created_by_account_id = $4) AND status = 'active'
        RETURNING id`,
      [reminderId, taskId, actor.orgId, actor.accountId]
    );
    if (res.rows.length === 0) throw new DomainError('NOT_FOUND', 'Reminder not found');
    return { id: reminderId, status: 'dismissed' as const };
  }

  async getTaskViewPreferences(
    auth: AuthenticatedRequestContext,
    scope: 'my_work' | 'project'
  ): Promise<TaskViewPreferences> {
    const actor = this.core.requireMember(auth);
    const key = scope === 'my_work' ? 'tasks_my_work' : 'tasks_project';
    const res = await this.db.query<{ preferences_json: Record<string, unknown> }>(
      `SELECT preferences_json FROM user_workspace_preferences WHERE org_id = $1 AND account_id = $2`,
      [actor.orgId, actor.accountId]
    );
    const saved = (res.rows[0]?.preferences_json?.[key] ?? null) as Partial<TaskViewPreferences> | null;
    const standard = defaultTaskView(scope);
    return {
      ...standard,
      ...(saved ?? {}),
      visibleColumns: {
        ...standard.visibleColumns,
        ...(saved?.visibleColumns ?? {})
      },
      filters: { ...standard.filters, ...(saved?.filters ?? {}) }
    };
  }

  async updateTaskViewPreferences(
    auth: AuthenticatedRequestContext,
    input: UpdateTaskViewPreferencesRequest
  ): Promise<TaskViewPreferences> {
    const actor = this.core.requireMember(auth);
    const key = input.scope === 'my_work' ? 'tasks_my_work' : 'tasks_project';
    const current = await this.getTaskViewPreferences(auth, input.scope);
    const next: TaskViewPreferences = {
      groupBy:
        input.scope === 'project' && input.groupBy === 'project'
          ? 'status'
          : (input.groupBy ?? current.groupBy),
      sortBy: input.sortBy ?? current.sortBy,
      showCompleted: input.showCompleted ?? current.showCompleted,
      visibleColumns: input.visibleColumns ?? current.visibleColumns,
      filters: input.filters ?? current.filters
    };

    const patchObj = { [key]: next };
    await this.db.query(
      `INSERT INTO user_workspace_preferences (org_id, account_id, preferences_json, updated_at)
       VALUES ($1, $2, $3::jsonb, now())
       ON CONFLICT (org_id, account_id)
       DO UPDATE SET preferences_json = user_workspace_preferences.preferences_json || $3::jsonb, updated_at = now()`,
      [actor.orgId, actor.accountId, JSON.stringify(patchObj)]
    );
    return next;
  }
}

@Controller('v1/tasks')
@UseGuards(AuthContextGuard)
export class TasksController {
  constructor(private readonly tasksService: TasksService) {}

  @Get()
  listMyWork(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Query('includeTrashed') includeTrashed?: string
  ) {
    return this.tasksService.listMyWorkTasks(auth, includeTrashed === 'true');
  }

  @Get('preferences/:scope')
  getPreferences(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Param('scope') scope: string
  ) {
    return this.tasksService.getTaskViewPreferences(
      auth,
      scope === 'project' ? 'project' : 'my_work'
    );
  }

  @Patch('preferences')
  updatePreferences(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Body(new ZodValidationPipe(UpdateTaskViewPreferencesSchema))
    body: UpdateTaskViewPreferencesRequest
  ) {
    return this.tasksService.updateTaskViewPreferences(auth, body);
  }

  @Post()
  create(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Body(new ZodValidationPipe(CreateWorkTaskRequestSchema)) body: CreateWorkTaskRequest
  ) {
    return this.tasksService.createTask(auth, body);
  }

  @Post('bulk')
  @HttpCode(200)
  updateMany(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Body(new ZodValidationPipe(BulkUpdateTasksRequestSchema)) body: BulkUpdateTasksRequest
  ) {
    return this.tasksService.updateTasks(auth, body);
  }

  @Get(':taskId')
  getDetails(@CurrentAuth() auth: AuthenticatedRequestContext, @Param('taskId') taskId: string) {
    return this.tasksService.getTaskDetails(auth, taskId);
  }

  @Patch(':taskId')
  update(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Param('taskId') taskId: string,
    @Body(new ZodValidationPipe(UpdateTaskRequestSchema)) body: UpdateTaskRequest
  ) {
    return this.tasksService.updateTask(auth, taskId, body);
  }

  @Delete(':taskId')
  trash(@CurrentAuth() auth: AuthenticatedRequestContext, @Param('taskId') taskId: string) {
    return this.tasksService.trashTask(auth, taskId);
  }

  @Post(':taskId/restore')
  restore(@CurrentAuth() auth: AuthenticatedRequestContext, @Param('taskId') taskId: string) {
    return this.tasksService.restoreTask(auth, taskId);
  }

  @Get(':taskId/mentionable')
  mentionable(@CurrentAuth() auth: AuthenticatedRequestContext, @Param('taskId') taskId: string) {
    return this.tasksService.listMentionable(auth, taskId);
  }

  @Post(':taskId/comments')
  addComment(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Param('taskId') taskId: string,
    @Body(new ZodValidationPipe(CreateTaskCommentRequestSchema)) body: CreateTaskCommentRequest
  ) {
    return this.tasksService.addComment(auth, taskId, body);
  }

  @Patch(':taskId/comments/:commentId')
  updateComment(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Param('taskId') taskId: string,
    @Param('commentId') commentId: string,
    @Body(new ZodValidationPipe(UpdateTaskCommentRequestSchema)) body: UpdateTaskCommentRequest
  ) {
    return this.tasksService.updateComment(auth, taskId, commentId, body);
  }

  @Delete(':taskId/comments/:commentId')
  deleteComment(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Param('taskId') taskId: string,
    @Param('commentId') commentId: string
  ) {
    return this.tasksService.deleteComment(auth, taskId, commentId);
  }

  @Put(':taskId/follow')
  setFollowing(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Param('taskId') taskId: string,
    @Body(new ZodValidationPipe(ToggleTaskFollowRequestSchema)) body: ToggleTaskFollowRequest
  ) {
    return this.tasksService.setFollowing(auth, taskId, body);
  }

  @Post(':taskId/request-reassignment')
  requestReassignment(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Param('taskId') taskId: string,
    @Body(new ZodValidationPipe(RequestTaskReassignmentSchema)) body: RequestTaskReassignmentRequest
  ) {
    return this.tasksService.requestReassignment(auth, taskId, body);
  }

  @Post(':taskId/reminders')
  addReminder(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Param('taskId') taskId: string,
    @Body(new ZodValidationPipe(CreateTaskReminderRequestSchema)) body: CreateTaskReminderRequest
  ) {
    return this.tasksService.addReminder(auth, taskId, body);
  }

  @Post(':taskId/reminders/:reminderId/dismiss')
  dismissReminder(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Param('taskId') taskId: string,
    @Param('reminderId') reminderId: string
  ) {
    return this.tasksService.dismissReminder(auth, taskId, reminderId);
  }
}

@Controller('v1/projects/:projectId/tasks')
@UseGuards(AuthContextGuard)
export class ProjectTasksController {
  constructor(private readonly tasksService: TasksService) {}

  @Get()
  list(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Param('projectId') projectId: string,
    @Query('includeTrashed') includeTrashed?: string,
    @Query('today') today?: string
  ) {
    return this.tasksService.listProjectTasks(auth, projectId, includeTrashed === 'true', today);
  }

  /** Same Task, same rules as `POST /v1/tasks`, with the Project fixed by the route. */
  @Post()
  async create(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Param('projectId') projectId: string,
    @Body(new ZodValidationPipe(CreateWorkTaskRequestSchema)) body: CreateWorkTaskRequest
  ) {
    const { task } = await this.tasksService.createTask(auth, { ...body, projectId });
    return task;
  }
}

@Module({
  imports: [PolicyModule, TaskCoreModule],
  controllers: [TasksController, ProjectTasksController],
  providers: [TasksService],
  exports: [TasksService]
})
export class TasksModule {}
