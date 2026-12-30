import { INestApplication } from '@nestjs/common';
import crypto from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { DatabaseService, TestHmacIdentityAdapter, createConfiguredNestApp } from '@cwos/api';
import { invokeNestHttp } from './http-harness';

describe('Multi-Account Collaboration & Notification Delivery (Boards, Comments, Revocation)', () => {
  let app: INestApplication;
  let db: DatabaseService;
  const authAdapter = new TestHmacIdentityAdapter('collab-notifications-secret-32chars!!');

  const req = (
    urlPath: string,
    init?: { method?: string; headers?: Record<string, string>; body?: string }
  ) => invokeNestHttp(app, urlPath, init);

  beforeAll(async () => {
    db = new DatabaseService();
    await db.init();
    app = await createConfiguredNestApp({ identityAdapter: authAdapter, databaseService: db });
    await app.init();
  });

  afterAll(async () => {
    await app.close();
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
        body: JSON.stringify({ displayName: 'Collab Studio' })
      });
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

  async function seedStudioWithThreeUsers() {
    const owner = await seedActor({ email: 'owner@collab.test', sub: 'auth0|collab-owner' });
    const userB = await seedActor({ email: 'userb@collab.test', sub: 'auth0|collab-userb', orgId: owner.orgId });
    const userC = await seedActor({ email: 'userc@collab.test', sub: 'auth0|collab-userc', orgId: owner.orgId });
    return { owner, userB, userC };
  }

  it('delivers Board share & comment notifications to User B, isolates User C, and redacts after revocation', async () => {
    const { owner, userB, userC } = await seedStudioWithThreeUsers();

    // User A creates a Board
    const createRes = await req('/v1/boards', {
      method: 'POST',
      headers: owner.headers,
      body: JSON.stringify({ name: 'Concept Board', layout: 'stacked' })
    });
    expect(createRes.status).toBe(201);
    const { board } = await createRes.json<{ board: { id: string } }>();

    // User A shares Board with User B (edit access)
    const shareRes = await req(`/v1/visual-boards/${board.id}/shares`, {
      method: 'POST',
      headers: owner.headers,
      body: JSON.stringify({ accountId: userB.accountId, accessLevel: 'edit' })
    });
    expect(shareRes.status).toBe(201);

    // User B receives board_share notification; User C does NOT
    const bNotifs = await (await req('/v1/notifications/center', { headers: userB.headers })).json<{
      notifications: Array<{ category: string; title: string; targetId: string | null }>;
      unreadCount: number;
    }>();
    expect(bNotifs.unreadCount).toBeGreaterThanOrEqual(1);
    const shareNotice = bNotifs.notifications.find((n) => n.category === 'board_share');
    expect(shareNotice).toBeTruthy();
    expect(shareNotice!.targetId).toBe(board.id);

    const cNotifs = await (await req('/v1/notifications/center', { headers: userC.headers })).json<{
      notifications: Array<{ category: string }>;
    }>();
    expect(cNotifs.notifications.some((n) => n.category === 'board_share')).toBe(false);

    // User A posts a comment -> User B receives board_comment notification
    const commentRes = await req(`/v1/visual-boards/${board.id}/comments`, {
      method: 'POST',
      headers: owner.headers,
      body: JSON.stringify({ body: 'Please review the facade palette.' })
    });
    expect(commentRes.status).toBe(201);

    const bAfterComment = await (await req('/v1/notifications/center', { headers: userB.headers })).json<{
      notifications: Array<{ category: string; body: string }>;
    }>();
    expect(bAfterComment.notifications.some((n) => n.category === 'board_comment')).toBe(true);

    // User A revokes User B's share -> User B loses API access AND notification is redacted
    const revokeRes = await req(`/v1/visual-boards/${board.id}/shares/${userB.accountId}`, {
      method: 'DELETE',
      headers: owner.headers
    });
    expect(revokeRes.status).toBe(200);

    const deniedBoard = await req(`/v1/visual-boards/${board.id}/workspace`, { headers: userB.headers });
    expect(deniedBoard.status).toBe(403);

    const bAfterRevoke = await (await req('/v1/notifications/center', { headers: userB.headers })).json<{
      notifications: Array<{ category: string; targetId: string | null }>;
    }>();
    const redactedShare = bAfterRevoke.notifications.find((n) => n.category === 'board_share');
    expect(redactedShare?.targetId).toBeNull();
  });
});
