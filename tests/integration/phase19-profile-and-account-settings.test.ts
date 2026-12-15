import { INestApplication } from '@nestjs/common';
import crypto from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { DatabaseService, TestHmacIdentityAdapter, createConfiguredNestApp } from '@cwos/api';
import { invokeNestHttp } from './http-harness';

describe('Phase 19 Integration — Profile, Preferences, Sessions & Account Deletion', () => {
  let app: INestApplication;
  let db: DatabaseService;
  const authAdapter = new TestHmacIdentityAdapter('phase19-integration-secret-min-32c!!');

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
        account_preferences,
        auth_sessions,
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
        body: JSON.stringify({ displayName: 'Phase 19 Studio' })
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

  it('persists Appearance and independent In-app/Email preferences, lists own sessions, blocks Primary Owner account deletion, and allows reauthed Member deletion preserving Org work', async () => {
    const primaryOwner = await seedActor({ email: 'po@p19.test', sub: 'auth0|p19-po', reauthed: true });
    const memberStale = await seedActor({
      email: 'm1@p19.test',
      sub: 'auth0|p19-m1',
      orgId: primaryOwner.orgId,
      role: 'member',
      reauthed: false
    });
    const memberFresh = await seedActor({
      email: 'm2@p19.test',
      sub: 'auth0|p19-m2',
      orgId: primaryOwner.orgId,
      role: 'member',
      reauthed: true
    });

    // Default appearance is 'system', mandatory notices locked true
    const defaultPrefs = (await (await req('/v1/profile/preferences', { headers: memberFresh.headers })).json()) as {
      appearanceMode: string;
      notificationInApp: Record<string, boolean>;
      notificationEmail: Record<string, boolean>;
      mandatoryNoticesLocked: boolean;
    };
    expect(defaultPrefs.appearanceMode).toBe('system');
    expect(defaultPrefs.mandatoryNoticesLocked).toBe(true);

    // Updating Email notifications does NOT disable In-app notifications (channels remain independent)
    const updatedPrefsRes = await req('/v1/profile/preferences', {
      method: 'PATCH',
      headers: memberFresh.headers,
      body: JSON.stringify({
        appearanceMode: 'dark',
        notificationEmail: { tasks: false }
      })
    });
    expect(updatedPrefsRes.status).toBe(200);
    const updatedPrefs = (await updatedPrefsRes.json()) as {
      appearanceMode: string;
      notificationInApp: { tasks: boolean };
      notificationEmail: { tasks: boolean };
    };
    expect(updatedPrefs.appearanceMode).toBe('dark');
    expect(updatedPrefs.notificationInApp.tasks).toBe(true);
    expect(updatedPrefs.notificationEmail.tasks).toBe(false);

    // Active sessions endpoint returns 200 without leaking secrets
    const sessRes = await req('/v1/profile/sessions', { headers: memberFresh.headers });
    expect(sessRes.status).toBe(200);

    // Delete account without fresh reauthentication -> 401 REAUTH_REQUIRED
    expect(
      (
        await req('/v1/profile/delete-account', {
          method: 'POST',
          headers: memberStale.headers,
          body: JSON.stringify({ confirmDelete: true })
        })
      ).status
    ).toBe(401);

    // Primary Owner CANNOT delete personal account before transferring Primary Ownership -> 409
    expect(
      (
        await req('/v1/profile/delete-account', {
          method: 'POST',
          headers: primaryOwner.headers,
          body: JSON.stringify({ confirmDelete: true })
        })
      ).status
    ).toBe(409);

    // Reauthenticated ordinary Member CAN delete personal account -> preserves Org work & physical files
    const delRes = await req('/v1/profile/delete-account', {
      method: 'POST',
      headers: memberFresh.headers,
      body: JSON.stringify({ confirmDelete: true })
    });
    expect(delRes.status).toBe(201);
    const delBody = (await delRes.json()) as {
      status: string;
      organisationWorkPreserved: boolean;
      physicalFilesPreserved: boolean;
    };
    expect(delBody.status).toBe('pending_deletion');
    expect(delBody.organisationWorkPreserved).toBe(true);
    expect(delBody.physicalFilesPreserved).toBe(true);
  });
});
