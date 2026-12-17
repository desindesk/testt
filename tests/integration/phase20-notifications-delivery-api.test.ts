import { INestApplication } from '@nestjs/common';
import crypto from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { DatabaseService, TestHmacIdentityAdapter, createConfiguredNestApp } from '@cwos/api';
import { NotificationDeliveryService } from '../../apps/api/src/modules/notifications/notification-delivery.module';
import { invokeNestHttp } from './http-harness';

describe('Phase 20 Integration — Notification Centre, Unread/Read/Clear, Mandatory Override & Revocation Redaction', () => {
  let app: INestApplication;
  let db: DatabaseService;
  let deliveryService: NotificationDeliveryService;
  const authAdapter = new TestHmacIdentityAdapter('phase20-integration-secret-min-32c!!');

  const req = (
    urlPath: string,
    init?: { method?: string; headers?: Record<string, string>; body?: string }
  ) => invokeNestHttp(app, urlPath, init);

  beforeAll(async () => {
    db = new DatabaseService();
    await db.init();
    app = await createConfiguredNestApp({ identityAdapter: authAdapter, databaseService: db });
    await app.init();
    deliveryService = app.get(NotificationDeliveryService);
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    await db.db.exec(`
      TRUNCATE TABLE
        in_app_notifications,
        transactional_outbox,
        account_preferences,
        project_direct_grants,
        projects,
        memberships,
        organisations,
        auth_identities,
        accounts
      RESTART IDENTITY CASCADE;
    `);
  });

  async function seedActor(params: { email: string; sub: string; orgId?: string; role?: 'member' | 'admin' }) {
    const accountId = crypto.randomUUID();
    await db.query(
      `INSERT INTO accounts (id, canonical_email, email_verified_at, display_name) VALUES ($1, $2, now(), $3)`,
      [accountId, params.email, params.sub]
    );
    await db.query(`INSERT INTO auth_identities (account_id, issuer, provider_subject) VALUES ($1, 'auth0', $2)`, [
      accountId,
      params.sub
    ]);
    const token = authAdapter.signToken({
      issuer: 'auth0',
      providerSubject: params.sub,
      email: params.email,
      emailVerified: true
    });
    const headers = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };
    let orgId = params.orgId;
    let membershipId = '';
    if (!orgId) {
      const orgRes = await req('/v1/orgs', {
        method: 'POST',
        headers,
        body: JSON.stringify({ displayName: 'Phase 20 Studio' })
      });
      expect(orgRes.status).toBe(201);
      const body = (await orgRes.json()) as { orgId: string; membershipId: string };
      orgId = body.orgId;
      membershipId = body.membershipId;
    } else {
      membershipId = crypto.randomUUID();
      await db.query(
        `INSERT INTO memberships (id, org_id, account_id, role, state, activation_generation)
         VALUES ($1, $2, $3, $4, 'active', 1)`,
        [membershipId, orgId, accountId, params.role ?? 'member']
      );
    }
    return { accountId, orgId, membershipId, headers };
  }

  async function createProject(headers: Record<string, string>, name: string) {
    const res = await req('/v1/projects', {
      method: 'POST',
      headers,
      body: JSON.stringify({ name, idempotencyKey: crypto.randomUUID() })
    });
    expect(res.status).toBe(201);
    const body = (await res.json()) as { projectId?: string; id?: string };
    return body.projectId ?? body.id!;
  }

  it('enforces All/Unread, Mark read, Clear read preserving unread, idempotent dispatch, mandatory channel override, and source revocation redaction', async () => {
    const owner = await seedActor({ email: 'owner@p20.test', sub: 'auth0|p20-owner' });
    const member = await seedActor({ email: 'member@p20.test', sub: 'auth0|p20-member', orgId: owner.orgId });

    const projectId = await createProject(owner.headers, 'Classified Tower');
    await req(`/v1/projects/${projectId}/direct-grants/${member.membershipId}`, {
      method: 'PUT',
      headers: owner.headers,
      body: JSON.stringify({ level: 'view' })
    });

    // Disable optional email for tasks, keep in-app enabled
    await req('/v1/profile/preferences', {
      method: 'PATCH',
      headers: member.headers,
      body: JSON.stringify({ notificationInApp: { tasks: true }, notificationEmail: { tasks: false } })
    });

    // Dispatch 1 optional task notice + 1 mandatory security notice (with retry deduplication)
    await db.withTransaction(async (tx) => {
      const opt = await deliveryService.dispatchNotificationWithPreferences(tx, {
        orgId: owner.orgId,
        recipientMembershipId: member.membershipId,
        recipientAccountId: member.accountId,
        category: 'task_assignment',
        dedupeKey: 'dedupe-task-1',
        title: 'Assigned on Classified Tower',
        body: 'Review tower drawings',
        projectId
      });
      expect(opt).toEqual({ sendInApp: true, sendEmail: false, isMandatory: false });

      // Retry with same dedupeKey produces NO duplicate
      await deliveryService.dispatchNotificationWithPreferences(tx, {
        orgId: owner.orgId,
        recipientMembershipId: member.membershipId,
        recipientAccountId: member.accountId,
        category: 'task_assignment',
        dedupeKey: 'dedupe-task-1',
        title: 'Assigned on Classified Tower',
        body: 'Review tower drawings',
        projectId
      });

      const mand = await deliveryService.dispatchNotificationWithPreferences(tx, {
        orgId: owner.orgId,
        recipientMembershipId: member.membershipId,
        recipientAccountId: member.accountId,
        category: 'mandatory_security',
        dedupeKey: 'dedupe-sec-1',
        title: 'Security alert',
        body: 'New sign-in detected'
      });
      expect(mand).toEqual({ sendInApp: true, sendEmail: true, isMandatory: true });
    });

    // List All -> 2 unread notifications
    const allRes = (await (await req('/v1/notifications/center', { headers: member.headers })).json()) as {
      notifications: Array<{ id: string; title: string; projectId: string | null }>;
      unreadCount: number;
    };
    expect(allRes.unreadCount).toBe(2);
    expect(allRes.notifications).toHaveLength(2);

    // Mark 1 read -> Clear read removes ONLY the read one, leaving 1 unread!
    const secNotif = allRes.notifications.find((n) => n.title === 'Security alert')!;
    expect((await req(`/v1/notifications/center/${secNotif.id}/read`, { method: 'POST', headers: member.headers, body: '{}' })).status).toBe(201);
    expect((await req('/v1/notifications/center/clear-read', { method: 'POST', headers: member.headers, body: '{}' })).status).toBe(201);

    // Revoke member's access to Classified Tower -> remaining notification MUST be redacted!
    await db.query(
      `UPDATE project_direct_grants SET is_active = false WHERE project_id = $1 AND membership_id = $2`,
      [projectId, member.membershipId]
    );

    const afterRevoke = (await (await req('/v1/notifications/center?filter=unread', { headers: member.headers })).json()) as {
      notifications: Array<{ title: string; sourceAccessible: boolean; projectId: string | null }>;
      unreadCount: number;
    };
    expect(afterRevoke.unreadCount).toBe(1);
    expect(afterRevoke.notifications).toHaveLength(1);
    expect(afterRevoke.notifications[0]?.sourceAccessible).toBe(false);
    expect(afterRevoke.notifications[0]?.projectId).toBeNull();
    expect(JSON.stringify(afterRevoke)).not.toContain('Classified Tower');
  });
});
