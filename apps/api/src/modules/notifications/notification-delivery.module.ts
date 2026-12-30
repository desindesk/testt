import { Controller, Get, Injectable, Module, Param, Post, Query, UseGuards } from '@nestjs/common';
import {
  DomainError,
  redactNotificationForRevokedSource
} from '@cwos/domain';
import {
  AuthContextGuard,
  AuthenticatedRequestContext,
  CurrentAuth
} from '../../common/auth/auth-context.guard';
import { DatabaseService } from '../../common/database/database.service';
import { PolicyModule, PolicyService } from '../policy/policy.module';

@Injectable()
export class NotificationDeliveryService {
  constructor(
    private readonly db: DatabaseService,
    private readonly policy: PolicyService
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
      if (sourceAccessible && r.target_kind === 'board' && r.target_id) {
        const boardAccess = await this.db.query<{ id: string }>(
          `SELECT b.id
             FROM private_boards b
            WHERE b.id = $1
              AND b.org_id = $2
              AND b.lifecycle = 'active'
              AND (
                b.owner_account_id = $3
                OR EXISTS (
                  SELECT 1 FROM board_shares bs
                   WHERE bs.board_id = b.id AND bs.org_id = $2 AND bs.shared_with_account_id = $3
                )
              )`,
          [r.target_id, actor.orgId, actor.accountId]
        );
        if (!boardAccess.rows[0]) {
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
  imports: [PolicyModule],
  controllers: [NotificationCenterController],
  providers: [NotificationDeliveryService],
  exports: [NotificationDeliveryService]
})
export class NotificationDeliveryModule {}
