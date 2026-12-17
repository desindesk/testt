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
  classifyReminderOccurrence,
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
import { ZodValidationPipe } from '../../common/validation/zod-validation.pipe';
import { AuditJobsModule, AuditJobsService } from '../audit-jobs/audit-jobs.module';
import { PolicyModule, PolicyService } from '../policy/policy.module';

@Injectable()
export class RemindersService {
  constructor(
    private readonly db: DatabaseService,
    private readonly policy: PolicyService,
    private readonly auditJobs: AuditJobsService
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
    }>(
      `SELECT ro.id AS occurrence_id, ro.reminder_id, ro.occurrence_key,
              r.description, r.source_kind, r.source_id, r.project_id,
              ro.scheduled_at::text, r.timezone, r.recurrence_rule,
              r.owner_account_id, ro.dismissed_at::text, ro.cancelled_at::text,
              ro.delivery_status, ro.delivered_at::text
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
        bucket
      });
    }

    return partitionRemindersChronologically(views, nowIso);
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

      const eligible = await this.resolveEligibleRecipients(
        tx,
        actor.orgId,
        directRecipients,
        teamRecipients
      );
      const occKey = `${reminderId}:${resolved.utcIso}`;

      const occurrenceIds: string[] = [];
      for (const rec of eligible) {
        const occId = crypto.randomUUID();
        const dedupeKey = `rem:${reminderId}:${occKey}:${rec.membershipId}:in_app`;
        await tx.query(
          `INSERT INTO reminder_occurrences (
             id, org_id, reminder_id, occurrence_key, scheduled_at,
             recipient_membership_id, recipient_account_id, delivery_status, dedupe_key
           ) VALUES ($1, $2, $3, $4, $5::timestamptz, $6, $7, 'pending', $8)
           ON CONFLICT (reminder_id, occurrence_key, recipient_membership_id) DO NOTHING`,
          [occId, actor.orgId, reminderId, occKey, resolved.utcIso, rec.membershipId, rec.accountId, dedupeKey]
        );
        occurrenceIds.push(occId);
      }

      return {
        reminderId,
        scheduledAt: resolved.utcIso,
        dstKind: resolved.dstKind,
        recipientCount: eligible.length,
        occurrenceIds
      };
    });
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
      }>(
        `SELECT owner_account_id, description, local_date::text, local_time, timezone, dst_resolution, row_revision::text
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

      await tx.query(
        `UPDATE reminders
            SET description = $1, local_date = $2::date, local_time = $3, timezone = $4,
                dst_resolution = $5, scheduled_at = $6::timestamptz,
                row_revision = row_revision + 1, updated_at = now()
          WHERE id = $7 AND org_id = $8`,
        [
          input.description?.trim() ?? cur.description,
          nextDate,
          nextTime,
          nextTz,
          nextDst,
          resolved.utcIso,
          reminderId,
          actor.orgId
        ]
      );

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
    if (!res.rows[0]) throw new DomainError('NOT_FOUND', 'Reminder not found');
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
          WHERE ro.delivery_status = 'pending'
            AND ro.dismissed_at IS NULL
            AND ro.cancelled_at IS NULL
            AND r.lifecycle = 'active'
            AND ro.scheduled_at <= $1::timestamptz
          FOR UPDATE OF ro`,
        [nowIso]
      );

      for (const occ of dueRes.rows) {
        let shouldSuppress = false;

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

        await tx.query(
          `INSERT INTO in_app_notifications (
             org_id, recipient_membership_id, recipient_account_id, category, dedupe_key,
             title, body, target_kind, target_id, project_id, metadata
           ) VALUES ($1, $2, $3, 'reminder_due', $4, $5, $6, 'reminder', $7, $8, $9::jsonb)
           ON CONFLICT (org_id, recipient_membership_id, dedupe_key) DO NOTHING`,
          [
            occ.org_id,
            occ.recipient_membership_id,
            occ.recipient_account_id,
            occ.dedupe_key,
            `Reminder: ${occ.description}`,
            `Scheduled for ${occ.scheduled_at}`,
            occ.reminder_id,
            occ.project_id,
            JSON.stringify({ scheduledAt: occ.scheduled_at, deliveredAt: nowIso, deliveryStatus })
          ]
        );

        await this.auditJobs.enqueueOutbox(tx, {
          orgId: occ.org_id,
          topic: 'reminder.due',
          idempotencyKey: occ.dedupe_key,
          payload: {
            occurrenceId: occ.id,
            reminderId: occ.reminder_id,
            scheduledAt: occ.scheduled_at,
            deliveredAt: nowIso,
            deliveryStatus
          }
        });

        await tx.query(
          `UPDATE reminder_occurrences
              SET delivery_status = $1, delivered_at = $2::timestamptz, updated_at = now()
            WHERE id = $3`,
          [deliveryStatus, nowIso, occ.id]
        );
        dispatched += 1;
      }

      return { dispatched, suppressed };
    });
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
  imports: [PolicyModule, AuditJobsModule],
  controllers: [RemindersController],
  providers: [RemindersService],
  exports: [RemindersService]
})
export class RemindersNotificationsModule {}
