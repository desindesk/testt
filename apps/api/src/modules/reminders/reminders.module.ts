import crypto from 'node:crypto';
import {
  Body,
  Controller,
  Delete,
  Get,
  Injectable,
  Module,
  Param,
  Patch,
  Post,
  Query,
  UseGuards
} from '@nestjs/common';
import {
  ConfirmAskReminderRequest,
  ConfirmAskReminderRequestSchema,
  CreateReminderRequest,
  CreateReminderRequestSchema,
  UpdateReminderRequest,
  UpdateReminderRequestSchema
} from '@cwos/api-contracts';
import {
  DomainError,
  RecurrenceRule,
  ReminderDeliveryStatus,
  ReminderOccurrenceView,
  ReminderSourceKind,
  SERIES_HORIZON_DAYS,
  classifyReminderOccurrence,
  isRepeating,
  recurrenceDates,
  partitionRemindersChronologically,
  resolveZonedLocalDateTimeToUtc,
  validateAskReminderConfirmation
} from '@cwos/domain';
import {
  AuthContextGuard,
  AuthenticatedRequestContext,
  CurrentAuth
} from '../../common/auth/auth-context.guard';
import { DatabaseService, SqlExecutor } from '../../common/database/database.service';
import { groupBy } from '../../common/group-by';
import { ZodValidationPipe } from '../../common/validation/zod-validation.pipe';
import { NotifyModule, NotifyService } from '../notifications/notify.module';
import { PolicyModule, PolicyService } from '../policy/policy.module';
import { ScheduleMeetingsModule, ScheduleService } from '../schedule/schedule.module';
import { TaskCoreModule, TaskCoreService } from '../tasks/task-core.service';

const SOURCE_NAMES: Record<ReminderSourceKind, string> = { standalone: 'Reminder', task: 'Task', event: 'Event', meeting: 'Meeting', project: 'Project' };
const toIso = (value: string) => new Date(value).toISOString();

@Injectable()
export class RemindersService {
  constructor(
    private readonly db: DatabaseService,
    private readonly policy: PolicyService,
    private readonly notify: NotifyService,
    private readonly schedule: ScheduleService,
    private readonly tasks: TaskCoreService
  ) {}

  private assertActiveOrgMember(auth: AuthenticatedRequestContext) {
    const actor = this.policy.toActorContext(auth);
    this.policy.assertOrgAction(auth, actor.orgId, 'view_workspace');
    return {
      orgId: actor.orgId,
      membershipId: actor.membershipId,
      role: actor.role,
      orgLifecycle: auth.activeMembership!.orgLifecycle,
      activationGeneration: actor.activationGeneration,
      accountId: actor.accountId
    };
  }

  private async resolveEligibleRecipients(
    tx: SqlExecutor,
    orgId: string,
    directMembershipIds: readonly string[],
    teamIds: readonly string[]
  ): Promise<Array<{ membershipId: string; accountId: string }>> {
    const byMembership = new Map<string, string>();

    if (directMembershipIds.length > 0) {
      const mRes = await tx.query<{ id: string; account_id: string }>(
        `SELECT id, account_id FROM memberships
          WHERE org_id = $1 AND state = 'active' AND id = ANY($2::uuid[])`,
        [orgId, Array.from(new Set(directMembershipIds))]
      );
      for (const m of mRes.rows) byMembership.set(m.id, m.account_id);
    }

    if (teamIds.length > 0) {
      const tmRes = await tx.query<{ membership_id: string; account_id: string }>(
        `SELECT DISTINCT m.id AS membership_id, m.account_id
           FROM team_memberships tm
           JOIN org_teams ot ON ot.id = tm.team_id AND ot.org_id = tm.org_id AND ot.archived_at IS NULL
           JOIN memberships m
             ON m.id = tm.membership_id AND m.org_id = tm.org_id
            AND m.state = 'active' AND m.activation_generation = tm.member_generation
          WHERE tm.org_id = $1 AND tm.team_id = ANY($2::uuid[]) AND tm.is_active = true`,
        [orgId, Array.from(new Set(teamIds))]
      );
      for (const tm of tmRes.rows) byMembership.set(tm.membership_id, tm.account_id);
    }

    return Array.from(byMembership.entries()).map(([membershipId, accountId]) => ({
      membershipId,
      accountId
    }));
  }

  async listReminders(
    auth: AuthenticatedRequestContext,
    opts?: { projectId?: string; nowIso?: string }
  ) {
    const actor = this.assertActiveOrgMember(auth);
    const nowIso = opts?.nowIso ?? new Date().toISOString();

    if (opts?.projectId) {
      await this.policy.assertProjectAction(null, auth, opts.projectId, 'view_project');
    }

    // Strictly scoped to occurrences addressed to the current user (private Reminders never leak!)
    const rows = await this.db.query<{
      occurrence_id: string;
      reminder_id: string;
      occurrence_key: string;
      description: string;
      source_kind: ReminderSourceKind;
      source_id: string | null;
      project_id: string | null;
      scheduled_at: string;
      timezone: string;
      recurrence_rule: RecurrenceRule | null;
      owner_account_id: string;
      dismissed_at: string | null;
      cancelled_at: string | null;
      delivery_status: ReminderDeliveryStatus;
      delivered_at: string | null;
      local_date: string | null;
      local_time: string | null;
      row_revision: string;
      recipient_membership_ids: string[];
      recipient_team_ids: string[];
    }>(
      `SELECT ro.id AS occurrence_id, ro.reminder_id, ro.occurrence_key,
              r.description, r.source_kind, r.source_id, r.project_id,
              ro.scheduled_at::text, r.timezone, r.recurrence_rule,
              r.owner_account_id, ro.dismissed_at::text, ro.cancelled_at::text,
              ro.delivery_status, ro.delivered_at::text, r.local_date::text, r.local_time, r.row_revision::text,
              r.recipient_membership_ids, r.recipient_team_ids
         FROM reminder_occurrences ro
         JOIN reminders r ON r.id = ro.reminder_id AND r.org_id = ro.org_id
        WHERE ro.org_id = $1
          AND ro.recipient_membership_id = $2
          AND r.lifecycle <> 'deleted'
          AND ($3::uuid IS NULL OR r.project_id = $3)
        ORDER BY ro.scheduled_at ASC`,
      [actor.orgId, actor.membershipId, opts?.projectId ?? null]
    );

    const views: ReminderOccurrenceView[] = [];
    for (const r of rows.rows) {
      // Independent source authorization check: never disclose inaccessible source details!
      let sourceAccessible = r.source_kind === 'standalone';
      let sourceTitle: string | null = null;

      if (r.project_id) {
        try {
          const { effective, projectLifecycle } = await this.policy.resolveEffectiveProjectAccess(
            null,
            auth,
            r.project_id
          );
          if (effective.level !== 'none' && projectLifecycle !== 'trashed') {
            sourceAccessible = true;
          }
        } catch {
          sourceAccessible = false;
        }
      } else if (r.source_kind !== 'standalone' && r.owner_account_id === actor.accountId) {
        sourceAccessible = true;
      }

      if (sourceAccessible && r.source_id) {
        if (r.source_kind === 'task') {
          const tRes = await this.db.query<{ title: string }>(
            `SELECT title FROM continuity_task_records WHERE id = $1 AND org_id = $2 AND lifecycle = 'active'`,
            [r.source_id, actor.orgId]
          );
          sourceTitle = tRes.rows[0]?.title ?? null;
          if (!sourceTitle) sourceAccessible = false;
        } else if (r.source_kind === 'event' || r.source_kind === 'meeting') {
          const sRes = await this.db.query<{ title: string }>(
            `SELECT title FROM continuity_schedule_items WHERE id = $1 AND org_id = $2 AND lifecycle = 'active'`,
            [r.source_id, actor.orgId]
          );
          sourceTitle = sRes.rows[0]?.title ?? null;
          if (!sourceTitle) sourceAccessible = false;
        } else if (r.source_kind === 'project') {
          const pRes = await this.db.query<{ name: string }>(
            `SELECT name FROM projects WHERE id = $1 AND org_id = $2 AND lifecycle = 'active'`,
            [r.source_id, actor.orgId]
          );
          sourceTitle = pRes.rows[0]?.name ?? null;
          if (!sourceTitle) sourceAccessible = false;
        }
      }

      const bucket = classifyReminderOccurrence(
        { scheduledAt: r.scheduled_at, dismissedAt: r.dismissed_at, cancelledAt: r.cancelled_at },
        nowIso
      );

      views.push({
        occurrenceId: r.occurrence_id,
        reminderId: r.reminder_id,
        occurrenceKey: r.occurrence_key,
        description: sourceAccessible ? r.description : 'Reminder (source unavailable)',
        sourceKind: r.source_kind,
        sourceId: sourceAccessible ? r.source_id : null,
        sourceTitle,
        sourceAccessible,
        projectId: sourceAccessible ? r.project_id : null,
        scheduledAt: r.scheduled_at,
        timezone: r.timezone,
        isRecurring: Boolean(r.recurrence_rule && r.recurrence_rule.frequency !== 'never'),
        recurrenceRule: r.recurrence_rule,
        ownerAccountId: r.owner_account_id,
        isAddressedByOther: r.owner_account_id !== actor.accountId,
        dismissedAt: r.dismissed_at,
        cancelledAt: r.cancelled_at,
        deliveryStatus: r.delivery_status,
        deliveredAt: r.delivered_at,
        bucket,
        edit: r.owner_account_id === actor.accountId && r.local_date && r.local_time ? {
          localDate: r.local_date, localTime: r.local_time, revision: Number(r.row_revision),
          recipientMembershipIds: r.recipient_membership_ids, recipientTeamIds: r.recipient_team_ids
        } : null
      });
    }
    views.push(...(await this.attachedReminders(auth, opts?.projectId ?? null, nowIso)));

    return partitionRemindersChronologically(views, nowIso);
  }

  /** The person's own reminders on Tasks, Events and Meetings. The same records, shown here as well (UX §25.8). */
  private async attachedReminders(auth: AuthenticatedRequestContext, projectId: string | null, nowIso: string): Promise<ReminderOccurrenceView[]> {
    const actor = this.assertActiveOrgMember(auth);
    const rows = await this.db.query<{
      id: string; source_kind: 'task' | 'event' | 'meeting'; source_id: string; title: string; project_id: string | null; at: string; tz: string;
      status: 'active' | 'dismissed' | 'stopped'; dismissed_at: string | null; delivered_at: string | null; late: boolean; by_other: boolean;
    }>(
      `SELECT r.id, s.item_kind AS source_kind, s.id AS source_id, s.title, s.project_id, r.remind_at::text AS at, s.timezone AS tz, r.status, r.dismissed_at::text, r.delivered_at::text,
              r.delivered_at > r.remind_at + interval '5 minutes' AS late, COALESCE(r.created_by_account_id <> $2, false) AS by_other
         FROM schedule_reminders r JOIN continuity_schedule_items s ON s.id = r.schedule_item_id
        WHERE r.org_id = $1 AND r.owner_account_id = $2 AND r.remind_at IS NOT NULL AND s.lifecycle = 'active' AND ($3::uuid IS NULL OR s.project_id = $3)
          AND (r.status <> 'stopped' OR r.delivered_at IS NOT NULL)
       UNION ALL
       SELECT r.id, 'task', t.id, t.title, t.project_id, r.remind_at::text, COALESCE(r.time_zone, 'UTC'), r.status, r.dismissed_at::text, r.delivered_at::text,
              r.delivered_at > r.remind_at + interval '5 minutes', COALESCE(r.created_by_account_id <> $2, false)
         FROM task_reminders r JOIN continuity_task_records t ON t.id = r.task_id
        WHERE r.org_id = $1 AND r.owner_account_id = $2 AND r.remind_at IS NOT NULL AND t.lifecycle = 'active' AND ($3::uuid IS NULL OR t.project_id = $3)
          AND (r.status <> 'stopped' OR r.delivered_at IS NOT NULL)`,
      [actor.orgId, actor.accountId, projectId]
    );
    const open = new Map<string, boolean>();
    for (const row of rows.rows) {
      if (!open.has(row.source_id)) open.set(row.source_id, await this.mayOpen(auth, row.source_kind, row.source_id));
    }
    return rows.rows.map((row) => {
      const sourceAccessible = open.get(row.source_id)!;
      const scheduledAt = toIso(row.at);
      const cancelledAt = row.status === 'stopped' ? row.delivered_at : null;
      return {
        occurrenceId: row.id, reminderId: row.id, occurrenceKey: row.id, sourceKind: row.source_kind,
        description: sourceAccessible ? row.title : 'Reminder (source unavailable)',
        sourceId: sourceAccessible ? row.source_id : null, sourceTitle: sourceAccessible ? row.title : null, sourceAccessible,
        projectId: sourceAccessible ? row.project_id : null, scheduledAt, timezone: row.tz, isRecurring: false, recurrenceRule: null,
        ownerAccountId: actor.accountId, isAddressedByOther: row.by_other, dismissedAt: row.dismissed_at, cancelledAt,
        deliveryStatus: row.delivered_at ? (row.late ? 'delivered_late' : 'delivered') : 'pending', deliveredAt: row.delivered_at ? toIso(row.delivered_at) : null,
        bucket: classifyReminderOccurrence({ scheduledAt, dismissedAt: row.dismissed_at, cancelledAt }, nowIso), edit: null
      };
    });
  }

  private async mayOpen(auth: AuthenticatedRequestContext, kind: 'task' | 'event' | 'meeting', id: string): Promise<boolean> {
    try {
      if (kind === 'task') return Boolean(await this.tasks.getVisible(this.db.db, auth, id));
      else await this.schedule.getItem(auth, id);
      return true;
    } catch {
      return false;
    }
  }

  async createReminder(auth: AuthenticatedRequestContext, input: CreateReminderRequest) {
    const actor = this.assertActiveOrgMember(auth);
    if (actor.orgLifecycle === 'restricted') {
      throw new DomainError('RESTRICTED_READ_ONLY', 'Cannot create Reminders while organisation is read-only');
    }

    let resolved: { utcIso: string; dstKind: string };
    try {
      resolved = resolveZonedLocalDateTimeToUtc(
        input.localDate,
        input.localTime,
        input.timezone,
        input.dstResolution
      );
    } catch {
      throw new DomainError('VALIDATION_ERROR', `Invalid timezone or date/time: ${input.timezone}`);
    }

    return this.db.withTransaction(async (tx) => {
      if (input.projectId) {
        await this.policy.assertProjectAction(tx, auth, input.projectId, 'view_project');
      }

      // Default recipient is Me ONLY (never auto-selects assignees/participants/Project Team/Org)
      const directRecipients =
        input.recipientMembershipIds && input.recipientMembershipIds.length > 0
          ? input.recipientMembershipIds
          : !input.recipientTeamIds || input.recipientTeamIds.length === 0
            ? [actor.membershipId]
            : [];
      const teamRecipients = input.recipientTeamIds ?? [];

      const reminderId = crypto.randomUUID();
      await tx.query(
        `INSERT INTO reminders (
           id, org_id, owner_account_id, owner_membership_id, source_kind, source_id, project_id,
           description, timing_kind, scheduled_at, local_date, local_time, timezone, dst_resolution,
           relative_field, relative_offset_minutes, recurrence_rule,
           recipient_membership_ids, recipient_team_ids, lifecycle, row_revision
         ) VALUES (
           $1, $2, $3, $4, $5, $6, $7,
           $8, $9, $10::timestamptz, $11::date, $12, $13, $14,
           $15, $16, $17::jsonb,
           $18::jsonb, $19::jsonb, 'active', 1
         )`,
        [
          reminderId,
          actor.orgId,
          actor.accountId,
          actor.membershipId,
          input.sourceKind,
          input.sourceId ?? null,
          input.projectId ?? null,
          input.description.trim(),
          input.timingKind,
          resolved.utcIso,
          input.localDate,
          input.localTime,
          input.timezone,
          input.dstResolution,
          input.relativeField ?? null,
          input.relativeOffsetMinutes ?? null,
          input.recurrenceRule ? JSON.stringify(input.recurrenceRule) : null,
          JSON.stringify(directRecipients),
          JSON.stringify(teamRecipients)
        ]
      );

      const { recipientCount, occurrenceIds, scheduledAt } = await this.addNextOccurrence(tx, reminderId, null);
      return { reminderId, scheduledAt, dstKind: resolved.dstKind, recipientCount, occurrenceIds };
    });
  }

  /**
   * Creates the reminder's next occurrence after `after`, or its first one. Only one is open at a time, so time that passed
   * while a Project was archived or the service was down never turns into a pile of reminders.
   */
  private async addNextOccurrence(tx: SqlExecutor, reminderId: string, after: string | null) {
    const r = (await tx.query<{
      org_id: string; local_date: string; local_time: string; timezone: string; dst_resolution: 'shift_forward' | 'earlier' | 'later';
      recurrence_rule: RecurrenceRule | null; recipient_membership_ids: string[]; recipient_team_ids: string[];
    }>(
      `SELECT org_id, local_date::text, local_time, timezone, dst_resolution, recurrence_rule, recipient_membership_ids, recipient_team_ids FROM reminders WHERE id = $1`,
      [reminderId])).rows[0]!;
    const instant = (date: string) => resolveZonedLocalDateTimeToUtc(date, r.local_time, r.timezone, r.dst_resolution).utcIso;
    let scheduledAt: string | null = null;
    if (isRepeating(r.recurrence_rule)) {
      const horizon = new Date(Date.now() + (SERIES_HORIZON_DAYS + 5 * 366) * 86_400_000).toISOString().slice(0, 10);
      for (const date of recurrenceDates(r.recurrence_rule, r.local_date, horizon)) {
        const candidate = instant(date);
        if (!after || candidate > after) { scheduledAt = candidate; break; }
      }
    } else if (!after) {
      scheduledAt = instant(r.local_date);
    }
    const occurrenceIds: string[] = [];
    if (!scheduledAt) return { scheduledAt, recipientCount: 0, occurrenceIds };
    const eligible = await this.resolveEligibleRecipients(tx, r.org_id, r.recipient_membership_ids, r.recipient_team_ids);
    for (const rec of eligible) occurrenceIds.push(...(await this.insertOccurrence(tx, r.org_id, reminderId, scheduledAt, rec)));
    return { scheduledAt, recipientCount: eligible.length, occurrenceIds };
  }

  private async insertOccurrence(tx: SqlExecutor, orgId: string, reminderId: string, scheduledAt: string, rec: { membershipId: string; accountId: string }) {
    const key = `${reminderId}:${scheduledAt}`;
    const res = await tx.query<{ id: string }>(
      `INSERT INTO reminder_occurrences (id, org_id, reminder_id, occurrence_key, scheduled_at, recipient_membership_id, recipient_account_id, delivery_status, dedupe_key)
       VALUES ($1, $2, $3, $4, $5::timestamptz, $6, $7, 'pending', $8)
       ON CONFLICT (reminder_id, occurrence_key, recipient_membership_id) DO NOTHING RETURNING id`,
      [crypto.randomUUID(), orgId, reminderId, key, scheduledAt, rec.membershipId, rec.accountId, `rem:${reminderId}:${key}:${rec.membershipId}:in_app`]
    );
    return res.rows.map((row) => row.id);
  }

  async confirmAskReminder(auth: AuthenticatedRequestContext, input: ConfirmAskReminderRequest) {
    const check = validateAskReminderConfirmation({
      description: input.description,
      localDate: input.localDate,
      localTime: input.localTime,
      timezone: input.timezone,
      confirmed: input.confirmed
    });
    if (!check.readyToCreate) {
      throw new DomainError('VALIDATION_ERROR', check.reason ?? 'Explicit confirmation required');
    }
    return this.createReminder(auth, input);
  }

  async updateReminder(
    auth: AuthenticatedRequestContext,
    reminderId: string,
    input: UpdateReminderRequest
  ) {
    const actor = this.assertActiveOrgMember(auth);
    if (actor.orgLifecycle === 'restricted') {
      throw new DomainError('RESTRICTED_READ_ONLY', 'Cannot edit Reminders while organisation is read-only');
    }
    return this.db.withTransaction(async (tx) => {
      const curRes = await tx.query<{
        owner_account_id: string;
        description: string;
        local_date: string;
        local_time: string;
        timezone: string;
        dst_resolution: 'shift_forward' | 'earlier' | 'later';
        row_revision: string;
        recurrence_rule: RecurrenceRule | null;
        recipient_membership_ids: string[];
        recipient_team_ids: string[];
      }>(
        `SELECT owner_account_id, description, local_date::text, local_time, timezone, dst_resolution, row_revision::text,
                recurrence_rule, recipient_membership_ids, recipient_team_ids
           FROM reminders WHERE id = $1 AND org_id = $2 FOR UPDATE`,
        [reminderId, actor.orgId]
      );
      const cur = curRes.rows[0];
      if (!cur) throw new DomainError('NOT_FOUND', 'Reminder not found');
      // Recipients CANNOT modify another user's Reminder series!
      if (cur.owner_account_id !== actor.accountId) {
        throw new DomainError('FORBIDDEN', 'Only the Reminder owner may edit this Reminder');
      }
      if (Number(cur.row_revision) !== input.expectedRevision) {
        throw new DomainError('CONFLICT', 'Reminder was updated concurrently');
      }

      const nextDate = input.localDate ?? cur.local_date;
      const nextTime = input.localTime ?? cur.local_time;
      const nextTz = input.timezone ?? cur.timezone;
      const nextDst = input.dstResolution ?? cur.dst_resolution;
      const resolved = resolveZonedLocalDateTimeToUtc(nextDate, nextTime, nextTz, nextDst);

      const nextRule = input.recurrenceRule === undefined ? cur.recurrence_rule : input.recurrenceRule;
      let members = input.recipientMembershipIds ?? cur.recipient_membership_ids;
      const teams = input.recipientTeamIds ?? cur.recipient_team_ids;
      if (members.length === 0 && teams.length === 0) members = [actor.membershipId];

      await tx.query(
        `UPDATE reminders
            SET description = $1, local_date = $2::date, local_time = $3, timezone = $4,
                dst_resolution = $5, scheduled_at = $6::timestamptz, recurrence_rule = $7::jsonb,
                recipient_membership_ids = $8::jsonb, recipient_team_ids = $9::jsonb,
                row_revision = row_revision + 1, updated_at = now()
          WHERE id = $10 AND org_id = $11`,
        [
          input.description?.trim() ?? cur.description,
          nextDate,
          nextTime,
          nextTz,
          nextDst,
          resolved.utcIso,
          isRepeating(nextRule) ? JSON.stringify(nextRule) : null,
          JSON.stringify(members),
          JSON.stringify(teams),
          reminderId,
          actor.orgId
        ]
      );
      const rescheduled = nextDate !== cur.local_date || nextTime !== cur.local_time || nextTz !== cur.timezone || nextDst !== cur.dst_resolution ||
        input.recurrenceRule !== undefined || input.recipientMembershipIds !== undefined || input.recipientTeamIds !== undefined;
      if (rescheduled) {
        // Open occurrences move with the reminder. Dismissed ones stay as history.
        await tx.query(`DELETE FROM reminder_occurrences WHERE reminder_id = $1 AND org_id = $2 AND dismissed_at IS NULL AND cancelled_at IS NULL`, [reminderId, actor.orgId]);
        await this.addNextOccurrence(tx, reminderId, null);
      }

      return { reminderId, scheduledAt: resolved.utcIso, rowRevision: input.expectedRevision + 1 };
    });
  }

  async deleteReminder(auth: AuthenticatedRequestContext, reminderId: string) {
    const actor = this.assertActiveOrgMember(auth);
    if (actor.orgLifecycle === 'restricted') {
      throw new DomainError('RESTRICTED_READ_ONLY', 'Cannot delete Reminders in read-only mode');
    }
    const res = await this.db.query<{ owner_account_id: string }>(
      `SELECT owner_account_id FROM reminders WHERE id = $1 AND org_id = $2`,
      [reminderId, actor.orgId]
    );
    if (!res.rows[0]) {
      for (const table of ['schedule_reminders', 'task_reminders'] as const) {
        const gone = await this.db.query(`DELETE FROM ${table} WHERE id = $1 AND org_id = $2 AND owner_account_id = $3 RETURNING id`, [reminderId, actor.orgId, actor.accountId]);
        if (gone.rows.length) return { reminderId, deleted: true, parentPreserved: true };
      }
      throw new DomainError('NOT_FOUND', 'Reminder not found');
    }
    if (res.rows[0].owner_account_id !== actor.accountId) {
      throw new DomainError('FORBIDDEN', 'Only the Reminder owner may delete this Reminder');
    }
    await this.db.query(
      `UPDATE reminders SET lifecycle = 'deleted', updated_at = now() WHERE id = $1 AND org_id = $2`,
      [reminderId, actor.orgId]
    );
    await this.db.query(
      `UPDATE reminder_occurrences SET cancelled_at = now(), updated_at = now()
        WHERE reminder_id = $1 AND org_id = $2 AND dismissed_at IS NULL`,
      [reminderId, actor.orgId]
    );
    return { reminderId, deleted: true, parentPreserved: true };
  }

  async dismissOccurrence(auth: AuthenticatedRequestContext, occurrenceId: string) {
    const actor = this.assertActiveOrgMember(auth);
    const res = await this.db.query<{ id: string; reminder_id: string }>(
      `UPDATE reminder_occurrences
          SET dismissed_at = now(), updated_at = now()
        WHERE id = $1 AND org_id = $2 AND recipient_membership_id = $3
        RETURNING id, reminder_id`,
      [occurrenceId, actor.orgId, actor.membershipId]
    );
    if (res.rows.length === 0) {
      for (const table of ['schedule_reminders', 'task_reminders'] as const) {
        const done = await this.db.query(
          `UPDATE ${table} SET status = 'dismissed', dismissed_at = now(), updated_at = now() WHERE id = $1 AND org_id = $2 AND owner_account_id = $3 AND status <> 'dismissed' RETURNING id`,
          [occurrenceId, actor.orgId, actor.accountId]);
        if (done.rows.length) return { occurrenceId, dismissed: true };
      }
      throw new DomainError('NOT_FOUND', 'Reminder occurrence not found for current user');
    }
    return { occurrenceId, dismissed: true };
  }

  /**
   * Durable idempotent Reminder worker dispatch (Tech §25.4; T-REM-01..12):
   * - Deterministic `nowIso` clock for testing and worker runs.
   * - Revalidates parent Project archive/trash, Task Done/Cancelled/Trash, Event/Meeting Cancel/Trash.
   * - Never creates duplicate Notification intents on worker retry/restart.
   * - Keeps scheduled_at separate from actual delivered_at and flags delayed delivery honestly.
   */
  async dispatchDueReminders(nowIso: string) {
    const nowMs = Date.parse(nowIso);
    let dispatched = 0;
    let suppressed = 0;

    return this.db.withTransaction(async (tx) => {
      const dueRes = await tx.query<{
        id: string;
        org_id: string;
        reminder_id: string;
        scheduled_at: string;
        recipient_membership_id: string;
        recipient_account_id: string;
        dedupe_key: string;
        description: string;
        source_kind: ReminderSourceKind;
        source_id: string | null;
        project_id: string | null;
      }>(
        `SELECT ro.id, ro.org_id, ro.reminder_id, ro.scheduled_at::text,
                ro.recipient_membership_id, ro.recipient_account_id, ro.dedupe_key,
                r.description, r.source_kind, r.source_id, r.project_id
           FROM reminder_occurrences ro
           JOIN reminders r ON r.id = ro.reminder_id AND r.org_id = ro.org_id
           JOIN memberships m ON m.id = ro.recipient_membership_id AND m.org_id = ro.org_id AND m.state = 'active'
          WHERE ro.delivery_status = 'pending' AND EXISTS (SELECT 1 FROM organisations o WHERE o.id = ro.org_id AND o.lifecycle IN ('active', 'restricted'))
            AND ro.dismissed_at IS NULL
            AND ro.cancelled_at IS NULL
            AND r.lifecycle = 'active'
            AND ro.scheduled_at <= $1::timestamptz
          ORDER BY ro.scheduled_at LIMIT 500
          FOR UPDATE OF ro SKIP LOCKED`,
        [nowIso]
      );

      // Teams are read when the reminder is due: people who left get nothing, people who joined do.
      const occurrences = groupBy(dueRes.rows, (row) => `${row.reminder_id}|${row.scheduled_at}`);
      const eligibleFor = new Map<string, Set<string>>();
      const joined: typeof dueRes.rows = [];
      for (const [key, group] of occurrences) {
        const first = group[0]!;
        const target = (await tx.query<{ recipient_membership_ids: string[]; recipient_team_ids: string[] }>(
          `SELECT recipient_membership_ids, recipient_team_ids FROM reminders WHERE id = $1`, [first.reminder_id])).rows[0]!;
        const eligible = await this.resolveEligibleRecipients(tx, first.org_id, target.recipient_membership_ids, target.recipient_team_ids);
        eligibleFor.set(key, new Set(eligible.map((e) => e.membershipId)));
        for (const rec of eligible) {
          const [id] = await this.insertOccurrence(tx, first.org_id, first.reminder_id, toIso(first.scheduled_at), rec);
          if (id) joined.push({ ...first, id, recipient_membership_id: rec.membershipId, recipient_account_id: rec.accountId, dedupe_key: `rem:${first.reminder_id}:${toIso(first.scheduled_at)}:${rec.membershipId}:in_app` });
        }
      }

      for (const occ of [...dueRes.rows, ...joined]) {
        let shouldSuppress = !eligibleFor.get(`${occ.reminder_id}|${occ.scheduled_at}`)!.has(occ.recipient_membership_id);

        if (occ.project_id) {
          const pRes = await tx.query<{ lifecycle: string }>(
            `SELECT lifecycle FROM projects WHERE id = $1 AND org_id = $2`,
            [occ.project_id, occ.org_id]
          );
          if (!pRes.rows[0] || pRes.rows[0].lifecycle !== 'active') {
            shouldSuppress = true;
          }
        }

        if (!shouldSuppress && occ.source_id && occ.source_kind === 'task') {
          const tRes = await tx.query<{ status: string; lifecycle: string }>(
            `SELECT status, lifecycle FROM continuity_task_records WHERE id = $1 AND org_id = $2`,
            [occ.source_id, occ.org_id]
          );
          if (
            !tRes.rows[0] ||
            tRes.rows[0].lifecycle !== 'active' ||
            tRes.rows[0].status === 'completed' ||
            tRes.rows[0].status === 'cancelled'
          ) {
            shouldSuppress = true;
          }
        }

        if (!shouldSuppress && occ.source_id && (occ.source_kind === 'event' || occ.source_kind === 'meeting')) {
          const sRes = await tx.query<{ status: string; lifecycle: string }>(
            `SELECT status, lifecycle FROM continuity_schedule_items WHERE id = $1 AND org_id = $2`,
            [occ.source_id, occ.org_id]
          );
          if (!sRes.rows[0] || sRes.rows[0].lifecycle !== 'active' || sRes.rows[0].status === 'cancelled') {
            shouldSuppress = true;
          }
        }

        if (shouldSuppress) {
          await tx.query(
            `UPDATE reminder_occurrences SET delivery_status = 'suppressed', updated_at = now() WHERE id = $1`,
            [occ.id]
          );
          suppressed += 1;
          continue;
        }

        const delayMs = nowMs - Date.parse(occ.scheduled_at);
        const deliveryStatus = delayMs > 5 * 60_000 ? 'delivered_late' : 'delivered';

        // A Project's reminder may reach someone without that Project, so its text goes only to people who can open it.
        const mayRead = !occ.project_id || (await this.policy.evaluateMembershipProjectAccess(tx, occ.org_id, occ.recipient_membership_id, occ.project_id)) !== 'none';
        await this.notify.send(tx, {
          orgId: occ.org_id, membershipId: occ.recipient_membership_id, accountId: occ.recipient_account_id,
          category: 'reminder_due', dedupeKey: occ.dedupe_key,
          title: mayRead ? `Reminder: ${occ.description}` : 'You have a reminder',
          body: deliveryStatus === 'delivered_late' ? 'Delivered late' : '',
          targetKind: 'reminder', targetId: occ.reminder_id, projectId: mayRead ? occ.project_id : null,
          metadata: { scheduledAt: toIso(occ.scheduled_at), deliveredAt: nowIso, deliveryStatus }
        });

        await tx.query(
          `UPDATE reminder_occurrences
              SET delivery_status = $1, delivered_at = $2::timestamptz, updated_at = now()
            WHERE id = $3`,
          [deliveryStatus, nowIso, occ.id]
        );
        dispatched += 1;
      }

      for (const group of occurrences.values()) await this.addNextOccurrence(tx, group[0]!.reminder_id, nowIso);
      const attached = await this.dispatchAttached(tx, nowIso);
      return { dispatched: dispatched + attached, suppressed };
    });
  }

  /** Reminders people set on a Task, Event or Meeting. */
  private async dispatchAttached(tx: SqlExecutor, nowIso: string): Promise<number> {
    let sent = 0;
    for (const source of [
      {
        table: 'schedule_reminders', kind: 'item_kind', target: 'schedule_item',
        join: `JOIN continuity_schedule_items s ON s.id = r.schedule_item_id AND s.lifecycle = 'active' AND s.status = 'scheduled'`
      },
      {
        table: 'task_reminders', kind: `'task'`, target: 'task',
        join: `JOIN continuity_task_records s ON s.id = r.task_id AND s.lifecycle = 'active' AND s.status NOT IN ('completed', 'cancelled')`
      }
    ] as const) {
      const due = await tx.query<{
        id: string; org_id: string; source_id: string; title: string; kind: ReminderSourceKind; project_id: string | null; at: string; account_id: string; membership_id: string; set_by: string | null;
      }>(
        `SELECT r.id, r.org_id, s.id AS source_id, s.title, ${source.kind === 'item_kind' ? 's.item_kind' : source.kind} AS kind, s.project_id, r.remind_at::text AS at, r.owner_account_id AS account_id, m.id AS membership_id,
                CASE WHEN r.created_by_account_id <> r.owner_account_id THEN COALESCE(NULLIF(btrim(c.display_name), ''), c.canonical_email) END AS set_by
           FROM ${source.table} r ${source.join}
           JOIN memberships m ON m.org_id = r.org_id AND m.account_id = r.owner_account_id AND m.state = 'active'
           JOIN organisations o ON o.id = r.org_id AND o.lifecycle IN ('active', 'restricted')
           LEFT JOIN projects p ON p.id = s.project_id LEFT JOIN accounts c ON c.id = r.created_by_account_id
          WHERE r.status = 'active' AND r.delivered_at IS NULL AND r.remind_at <= $1::timestamptz AND (p.id IS NULL OR p.lifecycle = 'active')
          ORDER BY r.remind_at LIMIT 500 FOR UPDATE OF r SKIP LOCKED`,
        [nowIso]
      );
      for (const row of due.rows) {
        const late = Date.parse(nowIso) - Date.parse(row.at) > 5 * 60_000;
        const mayRead = !row.project_id || (await this.policy.evaluateMembershipProjectAccess(tx, row.org_id, row.membership_id, row.project_id)) !== 'none' ||
          (await this.participates(tx, source.target, row.source_id, row.membership_id));
        await this.notify.send(tx, {
          orgId: row.org_id, membershipId: row.membership_id, accountId: row.account_id, category: 'reminder_due', dedupeKey: `rem:${row.id}:${toIso(row.at)}`,
          title: mayRead ? `Reminder: ${row.title}` : 'You have a reminder', body: [late ? 'Delivered late' : SOURCE_NAMES[row.kind], row.set_by && `Set by ${row.set_by}`].filter(Boolean).join('. '),
          targetKind: mayRead ? source.target : null, targetId: mayRead ? row.source_id : null, projectId: null,
          metadata: { scheduledAt: toIso(row.at), deliveredAt: nowIso, deliveryStatus: late ? 'delivered_late' : 'delivered' }
        });
        await tx.query(`UPDATE ${source.table} SET delivered_at = $1::timestamptz, updated_at = now() WHERE id = $2`, [nowIso, row.id]);
        sent += 1;
      }
    }
    return sent;
  }

  /** Assigned to the Task, or invited to the item, without general access to its Project. */
  private async participates(tx: SqlExecutor, target: 'schedule_item' | 'task', id: string, membershipId: string): Promise<boolean> {
    const [direct, viaTeam] = target === 'task'
      ? [`continuity_task_assignees WHERE task_id = $1`, `continuity_task_team_assignees t JOIN team_memberships tm ON tm.team_id = t.team_id AND tm.is_active WHERE t.task_id = $1 AND t.is_active`]
      : [`continuity_schedule_participants WHERE schedule_item_id = $1 AND invitation_state = 'sent'`,
         `schedule_team_participants t JOIN team_memberships tm ON tm.team_id = t.team_id AND tm.is_active WHERE t.schedule_item_id = $1 AND t.is_active AND t.invitation_state = 'sent'`];
    const res = await tx.query(
      `SELECT 1 FROM ${direct} AND membership_id = $2 AND is_active UNION ALL SELECT 1 FROM ${viaTeam} AND tm.membership_id = $2 LIMIT 1`, [id, membershipId]);
    return res.rows.length > 0;
  }
}

@Controller('v1/reminders')
@UseGuards(AuthContextGuard)
export class RemindersController {
  constructor(private readonly remindersService: RemindersService) {}

  @Get()
  listMyWork(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Query('projectId') projectId?: string,
    @Query('nowIso') nowIso?: string
  ) {
    return this.remindersService.listReminders(auth, { projectId, nowIso });
  }

  @Post()
  create(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Body(new ZodValidationPipe(CreateReminderRequestSchema)) body: CreateReminderRequest
  ) {
    return this.remindersService.createReminder(auth, body);
  }

  @Post('confirm-ask')
  confirmAsk(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Body(new ZodValidationPipe(ConfirmAskReminderRequestSchema)) body: ConfirmAskReminderRequest
  ) {
    return this.remindersService.confirmAskReminder(auth, body);
  }

  @Patch(':reminderId')
  update(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Param('reminderId') reminderId: string,
    @Body(new ZodValidationPipe(UpdateReminderRequestSchema)) body: UpdateReminderRequest
  ) {
    return this.remindersService.updateReminder(auth, reminderId, body);
  }

  @Delete(':reminderId')
  remove(@CurrentAuth() auth: AuthenticatedRequestContext, @Param('reminderId') reminderId: string) {
    return this.remindersService.deleteReminder(auth, reminderId);
  }

  @Post('occurrences/:occurrenceId/dismiss')
  dismiss(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Param('occurrenceId') occurrenceId: string
  ) {
    return this.remindersService.dismissOccurrence(auth, occurrenceId);
  }
}

@Module({
  imports: [PolicyModule, NotifyModule, ScheduleMeetingsModule, TaskCoreModule],
  controllers: [RemindersController],
  providers: [RemindersService],
  exports: [RemindersService]
})
export class RemindersNotificationsModule {}
