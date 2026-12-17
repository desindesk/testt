import { Controller, Get, Injectable, Module, Param, Post, Query, UseGuards } from '@nestjs/common';
import {
  DomainError,
  evaluateNotificationDeliveryChannels,
  redactNotificationForRevokedSource
} from '@cwos/domain';
import {
  AuthContextGuard,
  AuthenticatedRequestContext,
  CurrentAuth
} from '../../common/auth/auth-context.guard';
import { DatabaseService, SqlExecutor } from '../../common/database/database.service';
import { AuditJobsModule, AuditJobsService } from '../audit-jobs/audit-jobs.module';
import { PolicyModule, PolicyService } from '../policy/policy.module';

@Injectable()
export class NotificationDeliveryService {
  constructor(
    private readonly db: DatabaseService,
    private readonly policy: PolicyService,
    private readonly auditJobs: AuditJobsService
  ) {}

  async listPersonalNotifications(
    auth: AuthenticatedRequestContext,
    filter: 'all' | 'unread' = 'all'
  ) {
    const actor = this.policy.toActorContext(auth);
    const unreadClause = filter === 'unread' ? 'AND read_at IS NULL' : '';

    const [rowsRes, unreadRes] = await Promise.all([
      this.db.query<{
        id: string;
        category: string;
        title: string;
        body: string;
        target_kind: string | null;
        target_id: string | null;
        project_id: string | null;
        read_at: string | null;
        created_at: string;
      }>(
        `SELECT id, category, title, body, target_kind, target_id, project_id, read_at::text, created_at::text
           FROM in_app_notifications
          WHERE org_id = $1
            AND recipient_membership_id = $2
            AND cleared_at IS NULL
            ${unreadClause}
          ORDER BY created_at DESC
          LIMIT 100`,
        [actor.orgId, actor.membershipId]
      ),
      this.db.query<{ count: string }>(
        `SELECT count(*)::text AS count
           FROM in_app_notifications
          WHERE org_id = $1 AND recipient_membership_id = $2
            AND read_at IS NULL AND cleared_at IS NULL`,
        [actor.orgId, actor.membershipId]
      )
    ]);

    const notifications = [];
    for (const r of rowsRes.rows) {
      let sourceAccessible = true;
      if (r.project_id) {
        try {
          const { effective, projectLifecycle } = await this.policy.resolveEffectiveProjectAccess(
            null,
            auth,
            r.project_id
          );
          if (effective.level === 'none' || projectLifecycle === 'trashed') {
            sourceAccessible = false;
          }
        } catch {
          sourceAccessible = false;
        }
      }
      const safe = redactNotificationForRevokedSource(
        {
          id: r.id,
          category: r.category,
          title: r.title,
          body: r.body,
          targetKind: r.target_kind,
          targetId: sourceAccessible ? r.target_id : null,
          projectId: r.project_id,
          readAt: r.read_at,
          createdAt: r.created_at
        },
        sourceAccessible
      );
      notifications.push(safe);
    }

    return {
      notifications,
      unreadCount: Number(unreadRes.rows[0]?.count ?? '0')
    };
  }

  /**
   * Authoritative preference-aware & mandatory-enforced delivery helper.
   * Idempotent via dedupeKey (ON CONFLICT DO NOTHING).
   */
  async dispatchNotificationWithPreferences(
    tx: SqlExecutor,
    params: {
      orgId: string;
      recipientMembershipId: string;
      recipientAccountId: string;
      category: string;
      dedupeKey: string;
      title: string;
      body: string;
      targetKind?: string | null;
      targetId?: string | null;
      projectId?: string | null;
    }
  ) {
    const prefRes = await tx.query<{
      notification_in_app: Record<string, boolean>;
      notification_email: Record<string, boolean>;
    }>(
      `SELECT notification_in_app, notification_email FROM account_preferences WHERE account_id = $1`,
      [params.recipientAccountId]
    );
    const decision = evaluateNotificationDeliveryChannels({
      category: params.category,
      inAppPrefs: prefRes.rows[0]?.notification_in_app ?? {},
      emailPrefs: prefRes.rows[0]?.notification_email ?? {}
    });

    if (decision.sendInApp) {
      await tx.query(
        `INSERT INTO in_app_notifications (
           org_id, recipient_membership_id, recipient_account_id, category, dedupe_key,
           title, body, target_kind, target_id, project_id, metadata
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, '{}'::jsonb)
         ON CONFLICT (org_id, recipient_membership_id, dedupe_key) DO NOTHING`,
        [
          params.orgId,
          params.recipientMembershipId,
          params.recipientAccountId,
          params.category,
          params.dedupeKey,
          params.title,
          params.body,
          params.targetKind ?? null,
          params.targetId ?? null,
          params.projectId ?? null
        ]
      );
    }

    if (decision.sendEmail) {
      await this.auditJobs.enqueueOutbox(tx, {
        orgId: params.orgId,
        topic: `email.notification.${params.category}`,
        idempotencyKey: `${params.dedupeKey}:email`,
        payload: {
          recipientAccountId: params.recipientAccountId,
          category: params.category,
          title: params.title,
          body: params.body,
          deliveryState: 'queued',
          isMandatory: decision.isMandatory
        }
      });
    }

    return decision;
  }

  async markRead(auth: AuthenticatedRequestContext, notificationId: string) {
    const actor = this.policy.toActorContext(auth);
    const res = await this.db.query<{ id: string }>(
      `UPDATE in_app_notifications SET read_at = COALESCE(read_at, now())
        WHERE id = $1 AND org_id = $2 AND recipient_membership_id = $3
        RETURNING id`,
      [notificationId, actor.orgId, actor.membershipId]
    );
    if (res.rows.length === 0) throw new DomainError('NOT_FOUND', 'Notification not found');
    return { id: notificationId, read: true };
  }

  async markAllRead(auth: AuthenticatedRequestContext) {
    const actor = this.policy.toActorContext(auth);
    await this.db.query(
      `UPDATE in_app_notifications SET read_at = now()
        WHERE org_id = $1 AND recipient_membership_id = $2 AND read_at IS NULL AND cleared_at IS NULL`,
      [actor.orgId, actor.membershipId]
    );
    return { markedAllRead: true };
  }

  async clearRead(auth: AuthenticatedRequestContext) {
    const actor = this.policy.toActorContext(auth);
    // Clears ONLY read alerts; unread alerts remain; NEVER deletes source records or Reminders!
    await this.db.query(
      `UPDATE in_app_notifications SET cleared_at = now()
        WHERE org_id = $1 AND recipient_membership_id = $2 AND read_at IS NOT NULL AND cleared_at IS NULL`,
      [actor.orgId, actor.membershipId]
    );
    return { clearedRead: true };
  }
}

@Controller('v1/notifications/center')
@UseGuards(AuthContextGuard)
export class NotificationCenterController {
  constructor(private readonly service: NotificationDeliveryService) {}

  @Get()
  list(@CurrentAuth() auth: AuthenticatedRequestContext, @Query('filter') filter?: string) {
    return this.service.listPersonalNotifications(auth, filter === 'unread' ? 'unread' : 'all');
  }

  @Post(':id/read')
  markRead(@CurrentAuth() auth: AuthenticatedRequestContext, @Param('id') id: string) {
    return this.service.markRead(auth, id);
  }

  @Post('read-all')
  markAllRead(@CurrentAuth() auth: AuthenticatedRequestContext) {
    return this.service.markAllRead(auth);
  }

  @Post('clear-read')
  clearRead(@CurrentAuth() auth: AuthenticatedRequestContext) {
    return this.service.clearRead(auth);
  }
}

@Module({
  imports: [PolicyModule, AuditJobsModule],
  controllers: [NotificationCenterController],
  providers: [NotificationDeliveryService],
  exports: [NotificationDeliveryService]
})
export class NotificationDeliveryModule {}
