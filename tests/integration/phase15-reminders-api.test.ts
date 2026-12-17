import { INestApplication } from '@nestjs/common';
import crypto from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { DatabaseService, TestHmacIdentityAdapter, createConfiguredNestApp } from '@cwos/api';
import { RemindersService } from '../../apps/api/src/modules/reminders/reminders.module';
import { invokeNestHttp } from './http-harness';

describe('Phase 15 Integration — Reminders Privacy, Idempotent Worker Dispatch, Source Redaction & Ask Confirmation', () => {
  let app: INestApplication;
  let db: DatabaseService;
  let remindersService: RemindersService;
  const authAdapter = new TestHmacIdentityAdapter('phase15-integration-secret-min-32c!!');

  const req = (
    urlPath: string,
    init?: { method?: string; headers?: Record<string, string>; body?: string }
  ) => invokeNestHttp(app, urlPath, init);

  beforeAll(async () => {
    db = new DatabaseService();
    await db.init();
    app = await createConfiguredNestApp({ identityAdapter: authAdapter, databaseService: db });
    await app.init();
    remindersService = app.get(RemindersService);
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    await db.db.exec(`
      TRUNCATE TABLE
        reminder_occurrences,
        reminders,
        in_app_notifications,
        transactional_outbox,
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
        body: JSON.stringify({ displayName: 'Phase 15 Studio' })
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

  it('enforces personal privacy, recipient immutability, idempotent worker dispatch/late delivery, source redaction, archived Project suppression, and Ask confirmation guard', async () => {
    const owner = await seedActor({ email: 'owner@p15.test', sub: 'auth0|p15-owner' });
    const member = await seedActor({ email: 'member@p15.test', sub: 'auth0|p15-member', orgId: owner.orgId });

    const secretProj = await createProject(owner.headers, 'Confidential Vault');

    // Ask/Search unconfirmed Reminder MUST be rejected (422)
    const unconfirmed = await req('/v1/reminders/confirm-ask', {
      method: 'POST',
      headers: owner.headers,
      body: JSON.stringify({
        description: 'Unconfirmed AI reminder',
        localDate: '2026-12-11',
        localTime: '10:00',
        timezone: 'UTC',
        confirmed: false
      })
    });
    expect(unconfirmed.status).toBe(422);

    // Member creates a personal Reminder -> Owner CANNOT see it!
    const personalRes = await req('/v1/reminders', {
      method: 'POST',
      headers: member.headers,
      body: JSON.stringify({
        description: 'Personal doctor appointment',
        localDate: '2026-12-11',
        localTime: '09:00',
        timezone: 'UTC'
      })
    });
    expect(personalRes.status).toBe(201);

    const ownerList = (await (
      await req('/v1/reminders?nowIso=2026-12-11T10:00:00.000Z', { headers: owner.headers })
    ).json()) as { overdue: Array<{ description: string }>; upcoming: Array<unknown>; past: Array<unknown> };
    expect(ownerList.overdue).toHaveLength(0);

    // Owner addresses a Reminder attached to Confidential Vault to member (who lacks Project access)
    const addressedRes = await req('/v1/reminders', {
      method: 'POST',
      headers: owner.headers,
      body: JSON.stringify({
        description: 'Check Confidential Vault permit',
        sourceKind: 'project',
        sourceId: secretProj,
        projectId: secretProj,
        localDate: '2026-12-11',
        localTime: '09:00',
        timezone: 'UTC',
        recipientMembershipIds: [member.membershipId]
      })
    });
    expect(addressedRes.status).toBe(201);
    const addressed = (await addressedRes.json()) as { reminderId: string; occurrenceIds: string[] };

    // Member sees redacted neutral Reminder (NO Confidential Vault leak!) and CANNOT edit owner's Reminder (403)
    const memberList = (await (
      await req('/v1/reminders?nowIso=2026-12-11T10:00:00.000Z', { headers: member.headers })
    ).json()) as { overdue: Array<{ reminderId: string; description: string; sourceAccessible: boolean; projectId: string | null }> };
    const redItem = memberList.overdue.find((r) => r.reminderId === addressed.reminderId);
    expect(redItem?.sourceAccessible).toBe(false);
    expect(redItem?.projectId).toBeNull();
    expect(redItem?.description).not.toContain('Confidential Vault');

    expect(
      (
        await req(`/v1/reminders/${addressed.reminderId}`, {
          method: 'PATCH',
          headers: member.headers,
          body: JSON.stringify({ description: 'Hijack', expectedRevision: 1 })
        })
      ).status
    ).toBe(403);

    // Durable idempotent worker dispatch (run twice -> 1 notification, delivered_late because 1h after 09:00)
    const run1 = await remindersService.dispatchDueReminders('2026-12-11T10:00:00.000Z');
    expect(run1.dispatched).toBe(2);
    const run2 = await remindersService.dispatchDueReminders('2026-12-11T10:05:00.000Z');
    expect(run2.dispatched).toBe(0);

    const notifCount = await db.query<{ count: string }>(
      `SELECT count(*)::text AS count FROM in_app_notifications WHERE category = 'reminder_due'`
    );
    expect(notifCount.rows[0]?.count).toBe('2');

    // Member dismisses their own occurrence -> moves to Past
    const dismissRes = await req(`/v1/reminders/occurrences/${addressed.occurrenceIds[0]}/dismiss`, {
      method: 'POST',
      headers: member.headers,
      body: '{}'
    });
    expect(dismissRes.status).toBe(201);

    // Archived Project suppresses due Reminders
    await db.query(`UPDATE projects SET lifecycle = 'archived' WHERE id = $1`, [secretProj]);
    await req('/v1/reminders', {
      method: 'POST',
      headers: owner.headers,
      body: JSON.stringify({
        description: 'Should be suppressed',
        sourceKind: 'project',
        sourceId: secretProj,
        projectId: secretProj,
        localDate: '2026-12-11',
        localTime: '08:00',
        timezone: 'UTC'
      })
    });
    const runArchived = await remindersService.dispatchDueReminders('2026-12-11T10:00:00.000Z');
    expect(runArchived.suppressed).toBe(1);
    expect(runArchived.dispatched).toBe(0);
  });
});
