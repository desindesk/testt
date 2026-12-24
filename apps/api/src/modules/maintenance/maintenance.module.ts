import { Injectable, Logger, Module, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { DatabaseService, SqlExecutor } from '../../common/database/database.service';
import { AuditJobsModule, AuditJobsService } from '../audit-jobs/audit-jobs.module';
import { NotifyModule, NotifyService } from '../notifications/notify.module';
import { RemindersNotificationsModule, RemindersService } from '../reminders/reminders.module';
import { ScheduleMeetingsModule, ScheduleService } from '../schedule/schedule.module';

const FREQUENT_MS = 20_000;
const HOURLY_MS = 60 * 60_000;
/** Payment and security records are kept for legal and safety reasons. They hold no work content. */
const KEPT_AFTER_DELETION = new Set(['memberships', 'org_billing_subscriptions', 'billing_events', 'audit_events']);

/**
 * Work that happens because time passes, not because someone pressed a button: due reminders, trial and deletion deadlines,
 * later occurrences of a series, and the end of the 30 days in Trash. Every step locks what it changes, so several
 * servers can run it at once and a restart repeats nothing.
 */
@Injectable()
export class MaintenanceService implements OnModuleInit, OnModuleDestroy {
  private readonly log = new Logger('Maintenance');
  private timer: NodeJS.Timeout | null = null;
  private running: Promise<void> | null = null;
  private lastHourly = 0;

  constructor(
    private readonly db: DatabaseService,
    private readonly reminders: RemindersService,
    private readonly schedule: ScheduleService,
    private readonly notify: NotifyService,
    private readonly auditJobs: AuditJobsService
  ) {}

  onModuleInit() {
    if (process.env.CWOS_MAINTENANCE === 'off') return;
    this.timer = setInterval(() => { this.running ??= this.tick().finally(() => { this.running = null; }); }, FREQUENT_MS);
    this.timer.unref();
  }

  async onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
    await this.running;
  }

  private async tick() {
    await this.step('reminders', () => this.reminders.dispatchDueReminders(new Date().toISOString()));
    if (Date.now() - this.lastHourly < HOURLY_MS) return;
    this.lastHourly = Date.now();
    await this.runHourly();
  }

  async runHourly(nowIso = new Date().toISOString()) {
    await this.step('trial notices', () => this.sendExpiryNotices(nowIso));
    await this.step('expiry', () => this.restrictExpired(nowIso));
    await this.step('organisation deletion', () => this.finishDeletions(nowIso));
    await this.step('series', () => this.schedule.extendSeries());
    await this.step('trash', () => this.emptyTrash(nowIso));
  }

  /** One failing step must not stop the others, and never the server. */
  private async step(name: string, work: () => Promise<unknown>) {
    try {
      await work();
    } catch (error) {
      this.log.error(`${name} failed and will run again: ${error instanceof Error ? error.message : 'unknown error'}`);
    }
  }

  private async tellAdmins(tx: SqlExecutor, orgId: string, notice: { key: string; title: string; body: string }) {
    const admins = await tx.query<{ id: string; account_id: string }>(
      `SELECT id, account_id FROM memberships WHERE org_id = $1 AND state = 'active' AND role IN ('admin', 'owner')`, [orgId]);
    for (const admin of admins.rows) {
      await this.notify.send(tx, {
        orgId, membershipId: admin.id, accountId: admin.account_id, category: 'billing_expiry', dedupeKey: notice.key,
        title: notice.title, body: notice.body, targetKind: 'subscription'
      });
    }
  }

  /** 14, 7, 3 and 1 day before the end, to Owners and Admins, in the app and by email (Product §3A.4). */
  private sendExpiryNotices(nowIso: string) {
    return this.db.withTransaction(async (tx) => {
      const due = await tx.query<{ id: string; org_id: string; days: number; ends_on: string; still_ends: boolean }>(
        `SELECT n.id, n.org_id, n.days_before_expiry AS days, to_char(o.entitlement_verified_through AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS ends_on,
                -- A subscription bought meanwhile moved the end, so this notice is no longer true.
                o.lifecycle = 'active' AND o.entitlement_verified_through > $1::timestamptz
                  AND o.entitlement_verified_through <= n.scheduled_for + make_interval(days => n.days_before_expiry + 1) AS still_ends
           FROM org_trial_notice_schedules n JOIN organisations o ON o.id = n.org_id
          WHERE n.sent_at IS NULL AND n.cancelled_at IS NULL AND n.scheduled_for <= $1::timestamptz AND n.days_before_expiry > 0
          ORDER BY n.org_id, n.days_before_expiry FOR UPDATE OF n SKIP LOCKED`, [nowIso]);
      const told = new Set<string>();
      for (const row of due.rows) {
        // After downtime several may be due at once. Only the closest one still says something true.
        const send = row.still_ends && !told.has(row.org_id);
        if (send) {
          told.add(row.org_id);
          await this.tellAdmins(tx, row.org_id, {
            key: `expiry:${row.org_id}:${row.ends_on}:${row.days}`,
            title: `Your Organisation becomes read-only in ${row.days} ${row.days === 1 ? 'day' : 'days'}`,
            body: `The current period ends on ${row.ends_on}. Subscribe before then to keep working. Nothing is deleted.`
          });
        }
        await tx.query(`UPDATE org_trial_notice_schedules SET ${send ? 'sent_at' : 'cancelled_at'} = $1::timestamptz WHERE id = $2`, [nowIso, row.id]);
      }
    });
  }

  /** There is no grace period. The Organisation becomes read-only, and nothing is deleted. */
  private restrictExpired(nowIso: string) {
    return this.db.withTransaction(async (tx) => {
      const expired = await tx.query<{ id: string }>(
        `UPDATE organisations SET lifecycle = 'restricted', authorization_epoch = authorization_epoch + 1, updated_at = now()
          WHERE lifecycle = 'active' AND entitlement_verified_through <= $1::timestamptz RETURNING id`, [nowIso]);
      for (const { id } of expired.rows) {
        await this.tellAdmins(tx, id, {
          key: `expired:${id}:${nowIso.slice(0, 10)}`, title: 'Your Organisation is now read-only',
          body: 'The trial or paid period ended. Everyone can still view, search and export. Subscribe to continue working.'
        });
      }
    });
  }

  /** The 30 days to recover an Organisation are over. Access ends for good, and people can join another Organisation. */
  private finishDeletions(nowIso: string) {
    return this.db.withTransaction(async (tx) => {
      const due = await tx.query<{ id: string; deletion_requested_by_account_id: string }>(
        `UPDATE organisations SET lifecycle = 'deleted', authorization_epoch = authorization_epoch + 1, updated_at = now()
          WHERE lifecycle = 'pending_deletion' AND deletion_recovery_deadline <= $1::timestamptz RETURNING id, deletion_requested_by_account_id`, [nowIso]);
      for (const org of due.rows) {
        await tx.query(`UPDATE memberships SET state = 'former', ended_at = now(), updated_at = now() WHERE org_id = $1 AND state = 'active'`, [org.id]);
        await this.deleteOrganisationData(tx, org.id);
        await this.auditJobs.appendAudit(tx, {
          orgId: org.id, actorAccountId: org.deletion_requested_by_account_id, targetKind: 'organisation', targetId: org.id, action: 'organisation_deleted'
        });
      }
    });
  }

  /**
   * Deletes everything that belongs to the Organisation. What stays is the empty Organisation row, the ended memberships,
   * payment records and the security log. Tables that depend on each other are retried until none is left; anything that
   * still refuses undoes the whole deletion, so it is never half done and never reported as done.
   */
  private async deleteOrganisationData(tx: SqlExecutor, orgId: string) {
    let tables = (await tx.query<{ name: string }>(
      `SELECT c.table_name AS name FROM information_schema.columns c JOIN information_schema.tables t USING (table_schema, table_name)
        WHERE c.table_schema = 'public' AND c.column_name = 'org_id' AND t.table_type = 'BASE TABLE'`)).rows.map((r) => r.name).filter((name) => !KEPT_AFTER_DELETION.has(name));
    while (tables.length) {
      const blocked: string[] = [];
      for (const table of tables) {
        await tx.query('SAVEPOINT purge');
        try {
          await tx.query(`DELETE FROM "${table}" WHERE org_id = $1`, [orgId]);
          await tx.query('RELEASE SAVEPOINT purge');
        } catch (error) {
          await tx.query('ROLLBACK TO SAVEPOINT purge');
          if ((error as { code?: string }).code !== '23503') throw error;
          blocked.push(table);
        }
      }
      if (blocked.length === tables.length) throw new Error(`Could not delete ${blocked.join(', ')}`);
      tables = blocked;
    }
    await tx.query(`UPDATE organisations SET display_name = 'Deleted Organisation', updated_at = now() WHERE id = $1`, [orgId]);
  }

  /**
   * Removes native records 30 days after they were deleted. Files in customer storage are never touched.
   * Restore refuses these records from the same moment, whether or not this has run yet.
   */
  private emptyTrash(nowIso: string) {
    return this.db.withTransaction(async (tx) => {
      const old = `lifecycle = 'trashed' AND trashed_at <= $1::timestamptz - interval '30 days'`;
      const removed = async (table: string, children: Array<[string, string]>) => {
        const ids = (await tx.query<{ id: string }>(`SELECT id FROM ${table} WHERE ${old} ORDER BY trashed_at LIMIT 200 FOR UPDATE SKIP LOCKED`, [nowIso])).rows.map((r) => r.id);
        if (!ids.length) return;
        for (const [child, column] of children) await tx.query(`DELETE FROM ${child} WHERE ${column} = ANY($1::uuid[])`, [ids]);
        await tx.query(`DELETE FROM ${table} WHERE id = ANY($1::uuid[])`, [ids]);
      };
      await removed('project_notes', [['project_note_attachments', 'note_id'], ['project_note_revisions', 'note_id']]);
      await removed('continuity_task_records', [['continuity_task_assignees', 'task_id']]);
      await removed('continuity_schedule_items', [['continuity_schedule_participants', 'schedule_item_id']]);
      await removed('private_boards', [['board_placements', 'board_id']]);
    });
  }
}

@Module({
  imports: [RemindersNotificationsModule, ScheduleMeetingsModule, NotifyModule, AuditJobsModule],
  providers: [MaintenanceService],
  exports: [MaintenanceService]
})
export class MaintenanceModule {}
