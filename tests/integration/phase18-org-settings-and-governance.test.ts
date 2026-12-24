import { INestApplication } from '@nestjs/common';
import crypto from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { DatabaseService, TestHmacIdentityAdapter, createConfiguredNestApp } from '@cwos/api';
import { invokeNestHttp } from './http-harness';

describe('Phase 18 Integration — Organisation Settings, Billing Authority & 30-Day Deletion Recovery', () => {
  let app: INestApplication;
  let db: DatabaseService;
  const authAdapter = new TestHmacIdentityAdapter('phase18-integration-secret-min-32c!!');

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

  beforeEach(async () => {
    await db.db.exec(`
      TRUNCATE TABLE
        memberships,
        organisations,
        auth_identities,
        accounts
      RESTART IDENTITY CASCADE;
    `);
  });

  async function seedActor(params: {
    email: string;
    sub: string;
    orgId?: string;
    role?: 'member' | 'admin' | 'owner';
    reauthed?: boolean;
  }) {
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
      emailVerified: true,
      reauthenticatedAt: params.reauthed ? new Date().toISOString() : undefined
    });
    const headers = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };
    let orgId = params.orgId;
    let membershipId = '';
    if (!orgId) {
      const orgRes = await req('/v1/orgs', {
        method: 'POST',
        headers,
        body: JSON.stringify({ displayName: 'North Architecture' })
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

  it('enforces Member denial, Admin General/Billing vs Owner-only Cancel Subscription, and Primary-Owner-only Delete & Recover Organisation', async () => {
    const primaryOwner = await seedActor({ email: 'po@p18.test', sub: 'auth0|p18-po', reauthed: true });
    const secondOwner = await seedActor({
      email: 'o2@p18.test',
      sub: 'auth0|p18-o2',
      orgId: primaryOwner.orgId,
      role: 'owner',
      reauthed: true
    });
    const admin = await seedActor({
      email: 'admin@p18.test',
      sub: 'auth0|p18-admin',
      orgId: primaryOwner.orgId,
      role: 'admin',
      reauthed: true
    });
    const member = await seedActor({
      email: 'member@p18.test',
      sub: 'auth0|p18-member',
      orgId: primaryOwner.orgId,
      role: 'member'
    });

    // Member cannot access Organisation Settings (403)
    expect((await req(`/v1/orgs/${primaryOwner.orgId}/settings`, { headers: member.headers })).status).toBe(403);

    // Admin can read Settings and rename Organisation (preserving orgId)
    const renameRes = await req(`/v1/orgs/${primaryOwner.orgId}/settings/general`, {
      method: 'PATCH',
      headers: admin.headers,
      body: JSON.stringify({
        displayName: '  North Studio  ',
        website: 'https://north.example'
      })
    });
    expect(renameRes.status).toBe(200);
    const renamed = (await renameRes.json()) as { general: { orgId: string; displayName: string } };
    expect(renamed.general.orgId).toBe(primaryOwner.orgId);
    expect(renamed.general.displayName).toBe('North Studio');

    // Admin CANNOT cancel subscription (403)
    expect(
      (
        await req(`/v1/orgs/${primaryOwner.orgId}/settings/cancel-subscription`, {
          method: 'POST',
          headers: admin.headers,
          body: '{}'
        })
      ).status
    ).toBe(403);

    // Second (non-primary) Owner CAN cancel subscription with fresh reauth (201), but CANNOT delete Organisation (403)
    const cancelRes = await req(`/v1/orgs/${primaryOwner.orgId}/settings/cancel-subscription`, {
      method: 'POST',
      headers: secondOwner.headers,
      body: '{}'
    });
    expect(cancelRes.status).toBe(201);
    expect(
      (
        await req(`/v1/orgs/${primaryOwner.orgId}/settings/delete-organisation`, {
          method: 'POST',
          headers: secondOwner.headers,
          body: JSON.stringify({ confirmOrganisationName: 'North Studio' })
        })
      ).status
    ).toBe(403);

    // Primary Owner delete with mismatched name -> 422
    expect(
      (
        await req(`/v1/orgs/${primaryOwner.orgId}/settings/delete-organisation`, {
          method: 'POST',
          headers: primaryOwner.headers,
          body: JSON.stringify({ confirmOrganisationName: 'Wrong Name' })
        })
      ).status
    ).toBe(422);

    // Primary Owner delete with exact name + fresh reauth -> pending_deletion with 30-day deadline
    const delRes = await req(`/v1/orgs/${primaryOwner.orgId}/settings/delete-organisation`, {
      method: 'POST',
      headers: primaryOwner.headers,
      body: JSON.stringify({ confirmOrganisationName: 'North Studio' })
    });
    expect(delRes.status).toBe(201);
    const delBody = (await delRes.json()) as { lifecycle: string; recoveryDeadline: string; physicalFilesPreserved: boolean };
    expect(delBody.lifecycle).toBe('pending_deletion');
    expect(delBody.recoveryDeadline).toBeTruthy();
    expect(delBody.physicalFilesPreserved).toBe(true);

    // Primary Owner recovers Organisation within 30-day window -> active
    const recRes = await req(`/v1/orgs/${primaryOwner.orgId}/settings/recover-organisation`, {
      method: 'POST',
      headers: primaryOwner.headers,
      body: '{}'
    });
    expect(recRes.status).toBe(201);
    expect(((await recRes.json()) as { lifecycle: string }).lifecycle).toBe('active');
  });
});
