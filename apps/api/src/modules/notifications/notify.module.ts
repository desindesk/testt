import { Injectable, Module } from '@nestjs/common';
import { evaluateNotificationDeliveryChannels, isMandatoryNotificationCategory } from '@cwos/domain';
import { SqlExecutor } from '../../common/database/database.service';
import { AuditJobsModule, AuditJobsService } from '../audit-jobs/audit-jobs.module';

export interface PersonalNotice {
  orgId: string;
  membershipId: string;
  accountId: string;
  category: string;
  /** Sending the same key again does nothing, in the app and by email. */
  dedupeKey: string;
  title: string;
  body: string;
  targetKind?: string | null;
  targetId?: string | null;
  projectId?: string | null;
  metadata?: Record<string, unknown>;
}

/**
 * The one way to tell a person something. It follows their In-app and Email choices separately (Product §20.1).
 * Security, ownership and billing notices are always sent.
 */
@Injectable()
export class NotifyService {
  constructor(private readonly auditJobs: AuditJobsService) {}

  async send(tx: Pick<SqlExecutor, 'query'>, notice: PersonalNotice): Promise<{ notificationId: string | null }> {
    const prefs = (await tx.query<{ notification_in_app: Record<string, boolean>; notification_email: Record<string, boolean> }>(
      `SELECT notification_in_app, notification_email FROM account_preferences WHERE account_id = $1`, [notice.accountId])).rows[0];
    const { sendInApp, sendEmail } = evaluateNotificationDeliveryChannels({
      category: notice.category, inAppPrefs: prefs?.notification_in_app ?? {}, emailPrefs: { ...DEFAULT_EMAIL_CHOICES, ...prefs?.notification_email }
    });
    let notificationId: string | null = null;
    if (sendInApp) {
      const inserted = await tx.query<{ id: string }>(
        `INSERT INTO in_app_notifications (org_id, recipient_membership_id, recipient_account_id, category, dedupe_key, title, body, target_kind, target_id, project_id, metadata)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11::jsonb)
         ON CONFLICT (org_id, recipient_membership_id, dedupe_key) DO NOTHING RETURNING id`,
        [notice.orgId, notice.membershipId, notice.accountId, notice.category, notice.dedupeKey, notice.title, notice.body,
          notice.targetKind ?? null, notice.targetId ?? null, notice.projectId ?? null, JSON.stringify(notice.metadata ?? {})]
      );
      notificationId = inserted.rows[0]?.id ?? null;
      if (!notificationId) return { notificationId };
    }
    if (sendEmail) {
      // The email says what kind of notice waits, never whose Project or Task it is about: access may end before it is read.
      await this.auditJobs.enqueueOutbox(tx, {
        orgId: notice.orgId,
        topic: 'send_notification_email',
        idempotencyKey: `${notice.dedupeKey}:${notice.membershipId}:email`,
        payload: { accountId: notice.accountId, membershipId: notice.membershipId, category: notice.category, ...(isMandatoryNotificationCategory(notice.category) ? { title: notice.title, body: notice.body } : {}) }
      });
    }
    return { notificationId };
  }
}

/** The same defaults the preferences page shows before anyone changes them. */
export const DEFAULT_IN_APP_CHOICES = { tasks: true, comments: true, mentions: true, schedule: true, reminders: true };
export const DEFAULT_EMAIL_CHOICES = { tasks: false, comments: false, mentions: true, schedule: true, reminders: true };

@Module({ imports: [AuditJobsModule], providers: [NotifyService], exports: [NotifyService] })
export class NotifyModule {}
