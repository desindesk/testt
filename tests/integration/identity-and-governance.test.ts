import { INestApplication } from '@nestjs/common';
import crypto from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { DatabaseService, TestHmacIdentityAdapter, createConfiguredNestApp } from '@cwos/api';
import { invokeNestHttp } from './http-harness';

async function seedAccountWithCredential(
  db: DatabaseService,
  params: { email: string; issuer: string; subject: string; displayName: string }
): Promise<string> {
  const accountId = crypto.randomUUID();
  await db.query(
    `INSERT INTO accounts (id, canonical_email, email_verified_at, display_name)
     VALUES ($1, $2, now(), $3)`,
    [accountId, params.email, params.displayName]
  );
  await db.query(
    `INSERT INTO auth_identities (account_id, issuer, provider_subject)
     VALUES ($1, $2, $3)`,
    [accountId, params.issuer, params.subject]
  );
  return accountId;
}

describe('PostgreSQL Invariants, Governance, Cross-Org Isolation & Policy Precedence', () => {
  let app: INestApplication;
  let db: DatabaseService;
  const authAdapter = new TestHmacIdentityAdapter('phase00-test-secret-key-min-32-chars!!');

  const request = (urlPath: string, init?: { method?: string; headers?: Record<string, string>; body?: string }) =>
    invokeNestHttp(app, urlPath, init);

  beforeAll(async () => {
    db = new DatabaseService();
    await db.init();
    app = await createConfiguredNestApp({ identityAdapter: authAdapter, databaseService: db });
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('enforces Primary Owner deferred constraint trigger at PostgreSQL transaction level', async () => {
    const orgId = crypto.randomUUID();
    const accId = await seedAccountWithCredential(db, {
      email: 'db-trigger@studio.example',
      issuer: 'auth0',
      subject: 'sub-trigger-1',
      displayName: 'Trigger Owner'
    });
    const memId = crypto.randomUUID();

    // 1. Attempting to create a live Organisation with NULL primary_owner_membership_id MUST fail on COMMIT
    await expect(
      db.withTransaction(async (tx) => {
        await tx.query(
          `INSERT INTO organisations (id, display_name, lifecycle, primary_owner_membership_id)
           VALUES ($1, 'Invalid No Owner Studio', 'active', NULL)`,
          [orgId]
        );
      })
    ).rejects.toThrow();

    // 2. Valid atomic creation succeeds, then attempting to demote Primary Owner directly MUST fail
    await db.withTransaction(async (tx) => {
      await tx.query(
        `INSERT INTO organisations (id, display_name, lifecycle, primary_owner_membership_id)
         VALUES ($1, 'Valid Studio', 'active', $2)`,
        [orgId, memId]
      );
      await tx.query(
        `INSERT INTO memberships (id, org_id, account_id, role, state, activation_generation)
         VALUES ($1, $2, $3, 'owner', 'active', 1)`,
        [memId, orgId, accId]
      );
    });

    await expect(
      db.withTransaction(async (tx) => {
        await tx.query(`UPDATE memberships SET role = 'member' WHERE id = $1`, [memId]);
      })
    ).rejects.toThrow(/Primary Owner/);
  });

  it('blocks silent same-email account merging and requires fresh reauthentication for deliberate linking', async () => {
    const acc1 = await seedAccountWithCredential(db, {
      email: 'alice@studio.example',
      issuer: 'auth0|email',
      subject: 'alice-pwd-1',
      displayName: 'Alice'
    });
    await seedAccountWithCredential(db, {
      email: 'bob@studio.example',
      issuer: 'auth0|google',
      subject: 'bob-google-1',
      displayName: 'Bob'
    });

    // Attempting login with unlinked Google identity even if email matches Alice is rejected
    const unlinkedToken = authAdapter.signToken({
      issuer: 'auth0|google',
      providerSubject: 'alice-unlinked-google',
      email: 'alice@studio.example',
      emailVerified: true
    });
    const unlinkedRes = await request(`/v1/auth/session`, {
      headers: { Authorization: `Bearer ${unlinkedToken}` }
    });
    expect(unlinkedRes.status).toBe(401);

    // Linking without fresh reauthentication fails
    const staleAliceToken = authAdapter.signToken({
      issuer: 'auth0|email',
      providerSubject: 'alice-pwd-1',
      email: 'alice@studio.example',
      emailVerified: true
    });
    const noReauthRes = await request(`/v1/auth/link-method`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${staleAliceToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        issuer: 'auth0|google',
        providerSubject: 'alice-unlinked-google',
        reauthAssertion: 'reauth-ok',
        explicitUserConfirmation: true
      })
    });
    expect(noReauthRes.status).toBe(401);

    // Linking with fresh reauth succeeds for new credential, and rejects Bob's already-owned credential!
    const freshAliceToken = authAdapter.signToken({
      issuer: 'auth0|email',
      providerSubject: 'alice-pwd-1',
      email: 'alice@studio.example',
      emailVerified: true,
      reauthenticatedAt: new Date().toISOString()
    });
    // A bare issuer and subject prove nothing, so they can never be linked.
    const unproven = await request(`/v1/auth/link-method`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${freshAliceToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        issuer: 'auth0|google', providerSubject: 'someone-elses-google', reauthAssertion: 'reauth-ok', explicitUserConfirmation: true
      })
    });
    expect(unproven.status).toBe(422);

    const linkOk = await request(`/v1/auth/link-method`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${freshAliceToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        newProviderToken: authAdapter.signToken({
          issuer: 'auth0|google', providerSubject: 'alice-unlinked-google', email: 'alice.g@studio.example', emailVerified: true
        }),
        reauthAssertion: 'reauth-ok',
        explicitUserConfirmation: true
      })
    });
    expect(linkOk.status).toBe(201);
    const linkJson = (await linkOk.json()) as { accountId: string };
    expect(linkJson.accountId).toBe(acc1);

    const collisionRes = await request(`/v1/auth/link-method`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${freshAliceToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        newProviderToken: authAdapter.signToken({
          issuer: 'auth0|google', providerSubject: 'bob-google-1', email: 'bob@studio.example', emailVerified: true
        }),
        reauthAssertion: 'reauth-ok',
        explicitUserConfirmation: true
      })
    });
    expect(collisionRes.status).toBe(409);
  });

  it('enforces single-active-Org, Primary Owner transfer, offboarding generation bump, cross-Org isolation, and private Board isolation', async () => {
    const ownerAcc = await seedAccountWithCredential(db, {
      email: 'owner-org1@studio.example',
      issuer: 'auth0',
      subject: 'owner-org1',
      displayName: 'Owner 1'
    });
    const memberAcc = await seedAccountWithCredential(db, {
      email: 'member-org1@studio.example',
      issuer: 'auth0',
      subject: 'member-org1',
      displayName: 'Member 1'
    });
    const org2OwnerAcc = await seedAccountWithCredential(db, {
      email: 'owner-org2@studio.example',
      issuer: 'auth0',
      subject: 'owner-org2',
      displayName: 'Owner 2'
    });

    const ownerToken = authAdapter.signToken({
      issuer: 'auth0',
      providerSubject: 'owner-org1',
      email: 'owner-org1@studio.example',
      emailVerified: true,
      reauthenticatedAt: new Date().toISOString()
    });
    const memberToken = authAdapter.signToken({
      issuer: 'auth0',
      providerSubject: 'member-org1',
      email: 'member-org1@studio.example',
      emailVerified: true
    });
    const org2Token = authAdapter.signToken({
      issuer: 'auth0',
      providerSubject: 'owner-org2',
      email: 'owner-org2@studio.example',
      emailVerified: true
    });

    // Create Org 1 & Org 2
    const org1Res = await request(`/v1/orgs`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${ownerToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ displayName: 'Studio Alpha' })
    });
    expect(org1Res.status).toBe(201);
    const org1 = (await org1Res.json()) as { orgId: string; membershipId: string };

    // Same owner cannot create a second active Org in MVP
    const secondOrgRes = await request(`/v1/orgs`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${ownerToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ displayName: 'Studio Second' })
    });
    expect(secondOrgRes.status).toBe(409);

    const org2Res = await request(`/v1/orgs`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${org2Token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ displayName: 'Studio Beta' })
    });
    expect(org2Res.status).toBe(201);

    // Invite & accept Member 1 into Org 1
    const inviteRes = await request(`/v1/orgs/${org1.orgId}/invite`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${ownerToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'member-org1@studio.example' })
    });
    expect(inviteRes.status).toBe(201);
    const { invitationId } = (await inviteRes.json()) as { invitationId: string };

    const acceptRes = await request(`/v1/orgs/${org1.orgId}/invitations/${invitationId}/accept`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${memberToken}` }
    });
    expect(acceptRes.status).toBe(201);
    const memberJoin = (await acceptRes.json()) as { membershipId: string; role: string };
    expect(memberJoin.role).toBe('member');

    // Member creates private Board; Org 1 Primary Owner MUST get 403 trying to read it!
    const boardRes = await request(`/v1/my-work/boards`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${memberToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Private Moodboard', description: 'Personal only' })
    });
    expect(boardRes.status).toBe(201);
    const { boardId } = (await boardRes.json()) as { boardId: string };

    const ownerReadBoard = await request(`/v1/my-work/boards/${boardId}`, {
      headers: { Authorization: `Bearer ${ownerToken}` }
    });
    expect(ownerReadBoard.status).toBe(403);

    // Create Project in Org 1 with idempotency key; repeated retry returns SAME projectId
    const idempKey = crypto.randomUUID();
    const projRes1 = await request(`/v1/projects`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${ownerToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ idempotencyKey: idempKey, name: 'Civic Library' })
    });
    const projRes2 = await request(`/v1/projects`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${ownerToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ idempotencyKey: idempKey, name: 'Civic Library' })
    });
    const p1 = (await projRes1.json()) as { projectId: string };
    const p2 = (await projRes2.json()) as { projectId: string };
    expect(p1.projectId).toBe(p2.projectId);

    // Org 2 Owner gets 404 (neutral cross-org denial) on Org 1 Project
    const crossOrgProj = await request(`/v1/projects/${p1.projectId}`, {
      headers: { Authorization: `Bearer ${org2Token}` }
    });
    expect(crossOrgProj.status).toBe(404);

    // Team grants Edit, then explicit direct View grant overrides Team Edit down to View!
    const teamRes = await request(`/v1/teams`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${ownerToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Architecture' })
    });
    const { teamId } = (await teamRes.json()) as { teamId: string };
    await request(`/v1/teams/${teamId}/members`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${ownerToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ membershipId: memberJoin.membershipId })
    });
    await request(`/v1/projects/${p1.projectId}/linked-teams/${teamId}`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${ownerToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ level: 'edit' })
    });
    const memberViaTeam = (await (
      await request(`/v1/projects/${p1.projectId}`, {
        headers: { Authorization: `Bearer ${memberToken}` }
      })
    ).json()) as { effectiveAccess: string };
    expect(memberViaTeam.effectiveAccess).toBe('edit');

    await request(`/v1/projects/${p1.projectId}/direct-grants/${memberJoin.membershipId}`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${ownerToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ level: 'view' })
    });
    const memberAfterOverride = (await (
      await request(`/v1/projects/${p1.projectId}`, {
        headers: { Authorization: `Bearer ${memberToken}` }
      })
    ).json()) as { effectiveAccess: string };
    expect(memberAfterOverride.effectiveAccess).toBe('view');

    // Primary Owner cannot be directly offboarded before transfer
    const blockOffboardPo = await request(
      `/v1/orgs/${org1.orgId}/members/${org1.membershipId}/offboard`,
      { method: 'POST', headers: { Authorization: `Bearer ${ownerToken}` } }
    );
    expect(blockOffboardPo.status).toBe(403);

    // Offboard Member 1 -> generation increments to 2; then reinvite & reactivate => role 'member', NO old grants!
    const offRes = await request(
      `/v1/orgs/${org1.orgId}/members/${memberJoin.membershipId}/offboard`,
      { method: 'POST', headers: { Authorization: `Bearer ${ownerToken}` } }
    );
    expect(offRes.status).toBe(201);
    const offBody = (await offRes.json()) as { nextGeneration: number };
    expect(offBody.nextGeneration).toBe(2);

    const reinvRes = await request(`/v1/orgs/${org1.orgId}/invite`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${ownerToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'member-org1@studio.example' })
    });
    const { invitationId: reinvId } = (await reinvRes.json()) as { invitationId: string };
    const reAcceptRes = await request(
      `/v1/orgs/${org1.orgId}/invitations/${reinvId}/accept`,
      { method: 'POST', headers: { Authorization: `Bearer ${memberToken}` } }
    );
    const reAccepted = (await reAcceptRes.json()) as { activationGeneration: number; role: string };
    expect(reAccepted.activationGeneration).toBe(3);
    expect(reAccepted.role).toBe('member');

    // Old generation=1 Project direct grant & Team link do NOT resurrect!
    const afterRejoin = await request(`/v1/projects/${p1.projectId}`, {
      headers: { Authorization: `Bearer ${memberToken}` }
    });
    expect(afterRejoin.status).toBe(403);

    // Atomic Primary Ownership transfer to reactivated Member -> succeeds with zero intermediate invalid state
    const xferRes = await request(`/v1/orgs/${org1.orgId}/primary-owner/transfer`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${ownerToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        targetMembershipId: memberJoin.membershipId,
        reauthAssertion: 'reauth-ok'
      })
    });
    expect(xferRes.status).toBe(201);
    const poRow = await db.query<{ primary_owner_membership_id: string }>(
      'SELECT primary_owner_membership_id FROM organisations WHERE id = $1',
      [org1.orgId]
    );
    expect(poRow.rows[0]!.primary_owner_membership_id).toBe(memberJoin.membershipId);
    expect(ownerAcc).toBeTruthy();
    expect(memberAcc).toBeTruthy();
    expect(org2OwnerAcc).toBeTruthy();
  });
});
