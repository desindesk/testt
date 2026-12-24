import { INestApplication } from '@nestjs/common';
import crypto from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { DatabaseService, TestHmacIdentityAdapter, createConfiguredNestApp } from '@cwos/api';
import { invokeNestHttp } from './http-harness';

describe('Phase 14 Integration — Meetings Workspace, Agenda/Minutes Conflicts, Related Tasks & Permissions', () => {
  let app: INestApplication;
  let db: DatabaseService;
  const authAdapter = new TestHmacIdentityAdapter('phase14-integration-secret-min-32c!!');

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
        meeting_related_items,
        meeting_related_tasks,
        meeting_document_revisions,
        schedule_send_operations,
        schedule_reminders,
        schedule_attachments,
        schedule_external_participants,
        schedule_team_participants,
        continuity_schedule_participants,
        continuity_schedule_items,
        continuity_task_team_assignees,
        continuity_task_assignees,
        continuity_task_records,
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
        body: JSON.stringify({ displayName: 'Phase 14 Studio' })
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

  it('shares one Meeting identity with Schedule, preserves Agenda/Minutes conflicts without sending invitations, links/unlinks normal Tasks without mutating them, and enforces View/Related restrictions', async () => {
    const owner = await seedActor({ email: 'owner@p14.test', sub: 'auth0|p14-owner' });
    const viewer = await seedActor({ email: 'viewer@p14.test', sub: 'auth0|p14-viewer', orgId: owner.orgId });

    const projectId = await createProject(owner.headers, 'River Gallery');
    await req(`/v1/projects/${projectId}/direct-grants/${viewer.membershipId}`, {
      method: 'PUT',
      headers: owner.headers,
      body: JSON.stringify({ level: 'view' })
    });

    // Create Meeting via shared Schedule API (always 7 days in the future so it stays upcoming)
    const futureStart = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    const futureEnd = new Date(futureStart.getTime() + 60 * 60 * 1000);
    const createRes = await req('/v1/schedule', {
      method: 'POST',
      headers: owner.headers,
      body: JSON.stringify({
        itemKind: 'meeting',
        title: 'Design Review',
        startsAt: futureStart.toISOString(),
        endsAt: futureEnd.toISOString(),
        projectId
      })
    });
    expect(createRes.status).toBe(201);
    const meetingId = ((await createRes.json()) as { item: { id: string } }).item.id;

    // Appears in Project Meetings with same identity
    const projMeetings = (await (await req(`/v1/projects/${projectId}/meetings`, { headers: viewer.headers })).json()) as {
      upcoming: Array<{ id: string }>;
      orientation: string;
    };
    expect(projMeetings.upcoming.map((m) => m.id)).toContain(meetingId);
    expect(projMeetings.orientation).toContain('1 upcoming · Next: Design Review');

    // Project View CANNOT edit Agenda or Minutes (403)
    const viewerEdit = await req(`/v1/meetings/${meetingId}/content`, {
      method: 'PATCH',
      headers: viewer.headers,
      body: JSON.stringify({ docKind: 'agenda', contentHtml: '<p>Unauthorized</p>', expectedRevision: 1 })
    });
    expect(viewerEdit.status).toBe(403);

    // Owner updates Agenda (sanitized, revision 1 -> 2)
    const agenda1 = await req(`/v1/meetings/${meetingId}/content`, {
      method: 'PATCH',
      headers: owner.headers,
      body: JSON.stringify({
        docKind: 'agenda',
        contentHtml: '<p>Review glazing</p><script>alert(1)</script>',
        expectedRevision: 1
      })
    });
    expect(agenda1.status).toBe(200);
    const agendaBody = (await agenda1.json()) as { contentHtml: string; revision: number };
    expect(agendaBody.revision).toBe(2);
    expect(agendaBody.contentHtml).not.toContain('<script>');

    // Concurrent stale Agenda edit returns 409 AND preserves recoverable conflict copy!
    const staleAgenda = await req(`/v1/meetings/${meetingId}/content`, {
      method: 'PATCH',
      headers: owner.headers,
      body: JSON.stringify({ docKind: 'agenda', contentHtml: '<p>Stale edit</p>', expectedRevision: 1 })
    });
    expect(staleAgenda.status).toBe(409);

    const wsAfterConflict = (await (await req(`/v1/meetings/${meetingId}`, { headers: owner.headers })).json()) as {
      agendaHtml: string;
      minutesHtml: string;
      conflictRevisions: Array<{ docKind: string; contentHtml: string }>;
    };
    expect(wsAfterConflict.agendaHtml).toContain('Review glazing');
    expect(wsAfterConflict.minutesHtml).toBe(''); // Agenda NEVER auto-copies into Minutes
    expect(wsAfterConflict.conflictRevisions).toHaveLength(1);
    expect(wsAfterConflict.conflictRevisions[0]?.contentHtml).toContain('Stale edit');

    // Create normal Task and link it as Related Task
    const taskRes = await req('/v1/tasks', {
      method: 'POST',
      headers: owner.headers,
      body: JSON.stringify({ title: 'Issue glazing spec', projectId, meetingId })
    });
    expect(taskRes.status).toBe(201);
    const taskId = ((await taskRes.json()) as { task: { id: string } }).task.id;

    expect(
      (
        await req(`/v1/meetings/${meetingId}/related-tasks`, {
          method: 'POST',
          headers: owner.headers,
          body: JSON.stringify({ taskId })
        })
      ).status
    ).toBe(201);

    // Unlinking Related Task preserves underlying Task
    expect(
      (
        await req(`/v1/meetings/${meetingId}/related-tasks/${taskId}`, {
          method: 'DELETE',
          headers: owner.headers
        })
      ).status
    ).toBe(200);
    expect((await req(`/v1/tasks/${taskId}`, { headers: owner.headers })).status).toBe(200);

    // Generic Related strictly rejects 'task' and 'meeting' (400 validation error)
    const badRelated = await req(`/v1/meetings/${meetingId}/related-items`, {
      method: 'POST',
      headers: owner.headers,
      body: JSON.stringify({ targetKind: 'task', targetId: taskId, displayLabelSnapshot: 'Not allowed' })
    });
    expect(badRelated.status).toBe(400);

    // Related accepts an Event the person can open, and refuses an id that names nothing.
    const related = (targetId: string) => req(`/v1/meetings/${meetingId}/related-items`, {
      method: 'POST', headers: owner.headers, body: JSON.stringify({ targetKind: 'schedule_event', targetId })
    });
    expect((await related(crypto.randomUUID())).status).toBe(404);
    const walk = await req('/v1/schedule', {
      method: 'POST', headers: owner.headers,
      body: JSON.stringify({ itemKind: 'event', title: 'Site Walkthrough', startsAt: '2027-01-05T09:00:00.000Z', endsAt: '2027-01-05T10:00:00.000Z' })
    });
    const goodRelated = await related(((await walk.json()) as { item: { id: string } }).item.id);
    expect(goodRelated.status).toBe(201);
    const workspace = (await (await req(`/v1/meetings/${meetingId}`, { headers: owner.headers })).json()) as { relatedItems: Array<{ displayLabel: string }> };
    expect(workspace.relatedItems.map((r) => r.displayLabel)).toEqual(['Site Walkthrough']);
  });
});
