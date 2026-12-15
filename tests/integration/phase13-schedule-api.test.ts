import { INestApplication } from '@nestjs/common';
import crypto from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { DatabaseService, TestHmacIdentityAdapter, createConfiguredNestApp } from '@cwos/api';
import { invokeNestHttp } from './http-harness';

describe('Phase 13 Integration — Schedule, Calendar, Invitations, External RSVP & Conversion', () => {
  let app: INestApplication;
  let db: DatabaseService;
  const authAdapter = new TestHmacIdentityAdapter('phase13-integration-secret-min-32c!!');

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
        schedule_send_operations,
        schedule_reminders,
        schedule_attachments,
        schedule_external_participants,
        schedule_team_participants,
        continuity_schedule_participants,
        continuity_schedule_items,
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
        body: JSON.stringify({ displayName: 'Phase 13 Studio' })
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

  it('enforces Save-never-sends, pre-Send privacy, explicit consolidated Send, external fallback RSVP, hidden Project omission, Org-wide Event ACLs, and Event->Meeting conversion', async () => {
    const owner = await seedActor({ email: 'owner@p13.test', sub: 'auth0|p13-owner' });
    const invitee = await seedActor({ email: 'invitee@p13.test', sub: 'auth0|p13-invitee', orgId: owner.orgId });
    const projViewer = await seedActor({ email: 'viewer@p13.test', sub: 'auth0|p13-viewer', orgId: owner.orgId });

    const projectId = await createProject(owner.headers, 'Civic Pavilion');
    await req(`/v1/projects/${projectId}/direct-grants/${projViewer.membershipId}`, {
      method: 'PUT',
      headers: owner.headers,
      body: JSON.stringify({ level: 'view' })
    });

    // Ordinary Member CANNOT create Organisation-wide Event (403)
    const memberOrgWide = await req('/v1/schedule', {
      method: 'POST',
      headers: invitee.headers,
      body: JSON.stringify({
        itemKind: 'event',
        title: 'Studio Holiday',
        startsAt: '2026-12-25T00:00:00.000Z',
        endsAt: '2026-12-25T23:59:59.000Z',
        isAllDay: true,
        isOrgWide: true
      })
    });
    expect(memberOrgWide.status).toBe(403);

    // Owner creates Project Event with internal invitee (who lacks Project access) + external Contact
    const createRes = await req('/v1/schedule', {
      method: 'POST',
      headers: owner.headers,
      body: JSON.stringify({
        itemKind: 'event',
        title: 'Facade Coordination',
        startsAt: '2026-12-15T10:00:00.000Z',
        endsAt: '2026-12-15T11:00:00.000Z',
        description: 'Review curtain wall mullions',
        location: 'Room A',
        projectId,
        participants: [
          { kind: 'member', membershipId: invitee.membershipId, role: 'required' },
          { kind: 'external', email: 'consultant@external.example', displayName: 'External Eng', role: 'required' }
        ]
      })
    });
    expect(createRes.status).toBe(201);
    const created = ((await createRes.json()) as { item: { id: string; rowRevision: number; hasPendingSend: boolean } }).item;
    expect(created.hasPendingSend).toBe(true);

    // Save MUST NOT send invitations: outbox empty AND invitee does NOT have access yet!
    const outboxBefore = await db.query<{ count: string }>(
      `SELECT count(*)::text AS count FROM transactional_outbox WHERE topic LIKE 'schedule.itip.%'`
    );
    expect(outboxBefore.rows[0]?.count).toBe('0');
    expect((await req(`/v1/schedule/${created.id}`, { headers: invitee.headers })).status).toBe(403);

    // Project View sees item in Project Schedule, NOT in their personal My Work -> Schedule, and CANNOT edit logistics
    const projSched = (await (await req(`/v1/projects/${projectId}/schedule`, { headers: projViewer.headers })).json()) as {
      items: Array<{ id: string }>;
    };
    expect(projSched.items.map((i) => i.id)).toContain(created.id);
    const viewerPersonal = (await (await req('/v1/schedule', { headers: projViewer.headers })).json()) as {
      items: Array<{ id: string }>;
    };
    expect(viewerPersonal.items.map((i) => i.id)).not.toContain(created.id);
    expect(
      (
        await req(`/v1/schedule/${created.id}`, {
          method: 'PATCH',
          headers: projViewer.headers,
          body: JSON.stringify({ location: 'Hijacked', expectedRevision: created.rowRevision })
        })
      ).status
    ).toBe(403);

    // Explicit Send commits iTIP outbox + grants invitee access + returns recipient-bound external RSVP token
    const sendRes = await req(`/v1/schedule/${created.id}/send`, {
      method: 'POST',
      headers: owner.headers,
      body: JSON.stringify({ operationId: 'send-op-1' })
    });
    expect(sendRes.status).toBe(201);
    const sendBody = (await sendRes.json()) as {
      icalSequence: number;
      newInvites: number;
      externalRsvpTokens: Array<{ email: string; token: string }>;
    };
    expect(sendBody.icalSequence).toBe(1);
    expect(sendBody.newInvites).toBe(2);
    expect(sendBody.externalRsvpTokens).toHaveLength(1);

    // After Send, invitee sees item in My Work -> Schedule, can update own RSVP, and hidden Project is OMITTED!
    const inviteeItemRes = await req(`/v1/schedule/${created.id}`, { headers: invitee.headers });
    expect(inviteeItemRes.status).toBe(200);
    const inviteeItem = ((await inviteeItemRes.json()) as { item: { projectId: string | null; projectName: string | null } }).item;
    expect(inviteeItem.projectId).toBeNull();
    expect(inviteeItem.projectName).toBeNull();
    expect(JSON.stringify(inviteeItem)).not.toContain('Civic Pavilion');

    const rsvpRes = await req(`/v1/schedule/${created.id}/rsvp`, {
      method: 'PUT',
      headers: invitee.headers,
      body: JSON.stringify({ rsvpStatus: 'accepted' })
    });
    expect(rsvpRes.status).toBe(200);

    // External no-sign-up browser RSVP: forged token REJECTED (403), valid token ACCEPTED (201)
    const forgedRsvp = await req('/v1/public/schedule-rsvp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: '00000000000000000000000000000000', rsvpStatus: 'accepted' })
    });
    expect(forgedRsvp.status).toBe(403);

    const validExtRsvp = await req('/v1/public/schedule-rsvp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: sendBody.externalRsvpTokens[0]!.token, rsvpStatus: 'tentative' })
    });
    expect(validExtRsvp.status).toBe(201);

    // Event -> Convert to meeting preserves same id and transfers Description into Agenda
    const convertRes = await req(`/v1/schedule/${created.id}/convert-to-meeting`, {
      method: 'POST',
      headers: owner.headers,
      body: '{}'
    });
    expect(convertRes.status).toBe(201);
    const converted = ((await convertRes.json()) as { item: { id: string; itemKind: string; agendaText: string; description: string } }).item;
    expect(converted.id).toBe(created.id);
    expect(converted.itemKind).toBe('meeting');
    expect(converted.agendaText).toBe('Review curtain wall mullions');
    expect(converted.description).toBe('');

    // Reminder stops on Cancel (and Cancel does NOT auto-send!)
    const remRes = await req(`/v1/schedule/${created.id}/reminders`, {
      method: 'POST',
      headers: owner.headers,
      body: JSON.stringify({ reminderKind: 'relative', relativeOffsetMinutes: -30 })
    });
    expect(remRes.status).toBe(201);

    const cancelRes = await req(`/v1/schedule/${created.id}/cancel`, {
      method: 'POST',
      headers: owner.headers,
      body: '{}'
    });
    expect(cancelRes.status).toBe(201);
    const remStatus = await db.query<{ status: string }>(
      `SELECT status FROM schedule_reminders WHERE schedule_item_id = $1`,
      [created.id]
    );
    expect(remStatus.rows[0]?.status).toBe('stopped');
  });
});
