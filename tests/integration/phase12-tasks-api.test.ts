import { INestApplication } from '@nestjs/common';
import crypto from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { DatabaseService, TestHmacIdentityAdapter, createConfiguredNestApp } from '@cwos/api';
import { computePayloadDigest } from '@cwos/sync-contracts';
import { OutboxWorkerProcessor } from '@cwos/worker';
import { invokeNestHttp } from './http-harness';

describe('Phase 12 Integration — Tasks API (identity, privacy, participation, comments, lifecycle)', () => {
  let app: INestApplication;
  let db: DatabaseService;
  const authAdapter = new TestHmacIdentityAdapter('phase12-integration-secret-min-32c!!');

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
        task_reassignment_requests,
        task_reminders,
        task_followers,
        task_comments,
        continuity_task_team_assignees,
        continuity_task_assignees,
        continuity_task_records,
        in_app_notifications,
        sync_conflicts,
        sync_operations,
        sync_change_log,
        transactional_outbox,
        team_memberships,
        org_teams,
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
        body: JSON.stringify({ displayName: 'Phase 12 Studio' })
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

  const grant = (owner: { headers: Record<string, string> }, projectId: string, membershipId: string, level: string) =>
    req(`/v1/projects/${projectId}/direct-grants/${membershipId}`, {
      method: 'PUT',
      headers: owner.headers,
      body: JSON.stringify({ level })
    });

  type Actor = Awaited<ReturnType<typeof seedActor>>;
  interface Task {
    id: string;
    title: string;
    status: string;
    priority: string;
    projectId: string | null;
    projectName: string | null;
    isPrivate: boolean;
    rowRevision: number;
    fieldRevisions: Record<string, number>;
    startDate: string | null;
    dueDate: string | null;
    effectiveAssignees: Array<{ membershipId: string }>;
    directAssignees: Array<{ membershipId: string }>;
    assignedTeams: Array<{ teamId: string }>;
    historicalAssigneeNames: string[];
    permissions: Record<string, boolean>;
  }

  async function call<T = Record<string, unknown>>(
    actor: Actor,
    method: string,
    url: string,
    body?: unknown
  ): Promise<{ status: number; body: T }> {
    const res = await req(url, {
      method,
      headers: actor.headers,
      ...(body === undefined ? {} : { body: JSON.stringify(body) })
    });
    return { status: res.status, body: (await res.json()) as T };
  }

  const create = async (actor: Actor, body: Record<string, unknown>): Promise<Task> => {
    const res = await call<{ task: Task }>(actor, 'POST', '/v1/tasks', body);
    expect(res.status, JSON.stringify(res.body)).toBe(201);
    return res.body.task;
  };
  const patch = (actor: Actor, task: { id: string }, body: Record<string, unknown>) =>
    call<{ task: Task | null; accessEnded: boolean }>(actor, 'PATCH', `/v1/tasks/${task.id}`, body);
  const get = async (actor: Actor, id: string) =>
    (await call<{ task: Task }>(actor, 'GET', `/v1/tasks/${id}`)).body.task;
  const myWork = async (actor: Actor, trashed = false) =>
    (
      await call<{ tasks: Task[] }>(actor, 'GET', `/v1/tasks${trashed ? '?includeTrashed=true' : ''}`)
    ).body.tasks.map((t) => t.id);
  const notices = async (actor: Actor) =>
    (
      await call<{
        notifications: Array<{ category: string; title: string; body: string; targetId: string | null }>;
      }>(actor, 'GET', '/v1/notifications/consolidated')
    ).body.notifications;

  async function createTeam(owner: Actor, name: string, members: Actor[]) {
    const id = crypto.randomUUID();
    await db.query(`INSERT INTO org_teams (id, org_id, name) VALUES ($1, $2, $3)`, [id, owner.orgId, name]);
    for (const m of members) {
      await db.query(
        `INSERT INTO team_memberships (org_id, team_id, membership_id, member_generation, is_active)
         VALUES ($1, $2, $3, 1, true)`,
        [owner.orgId, id, m.membershipId]
      );
    }
    return id;
  }

  async function studio() {
    const owner = await seedActor({ email: 'owner@p12.test', sub: 'auth0|p12-owner' });
    const member = (name: string, role?: 'admin') =>
      seedActor({ email: `${name}@p12.test`, sub: `auth0|p12-${name}`, orgId: owner.orgId, role });
    const admin = await member('admin', 'admin');
    const editor = await member('editor');
    const viewer = await member('viewer');
    const viewer2 = await member('viewer2');
    const outsider = await member('outsider');
    const projectId = await createProject(owner.headers, 'Harbour Museum');
    expect((await grant(owner, projectId, editor.membershipId, 'edit')).status).toBe(200);
    await grant(owner, projectId, viewer.membershipId, 'view');
    await grant(owner, projectId, viewer2.membershipId, 'view');
    return { owner, admin, editor, viewer, viewer2, outsider, projectId };
  }

  const push = async (
    actor: Actor,
    op: {
      recordId: string;
      operationType: 'task_create' | 'task_update';
      payload: Record<string, unknown>;
      baseRevision?: number;
      baseFieldRevisions?: Record<string, number>;
      opId?: string;
      deviceId?: string;
    }
  ) => {
    const deviceId = op.deviceId ?? crypto.randomUUID();
    const res = await call<{
      results: Array<{
        status: string;
        rejectionCode?: string;
        resolvedContent?: Record<string, unknown>;
        conflict?: { conflictId: string; conflictingFields: string[] };
      }>;
    }>(actor, 'POST', '/v1/sync/push', {
      deviceId,
      orgId: actor.orgId,
      operations: [
        {
          opId: op.opId ?? crypto.randomUUID(),
          deviceId,
          actorAccountId: actor.accountId,
          orgId: actor.orgId,
          activationGeneration: 1,
          recordKind: 'task',
          recordId: op.recordId,
          baseRevision: op.baseRevision ?? 0,
          ...(op.baseFieldRevisions ? { baseFieldRevisions: op.baseFieldRevisions } : {}),
          operationType: op.operationType,
          payload: op.payload,
          payloadDigest: computePayloadDigest(op.payload),
          dependsOn: [],
          schemaVersion: 1,
          clientCreatedAt: new Date().toISOString()
        }
      ]
    });
    expect(res.status, JSON.stringify(res.body)).toBeLessThan(300);
    return res.body.results[0]!;
  };

  it('creates from a Title alone with the accepted defaults, exactly once per retry', async () => {
    const { owner, admin, editor } = await studio();
    const key = crypto.randomUUID();
    const [a, b] = await Promise.all([
      create(editor, { title: '  Private reminder ', idempotencyKey: key }),
      create(editor, { title: 'Private reminder', idempotencyKey: key })
    ]);
    expect(a.id).toBe(b.id);
    expect((await create(editor, { title: 'Private reminder', idempotencyKey: key })).id).toBe(a.id);
    expect(a).toMatchObject({
      title: 'Private reminder',
      status: 'open',
      priority: 'none',
      projectId: null,
      startDate: null,
      dueDate: null,
      isPrivate: true,
      directAssignees: [],
      assignedTeams: []
    });
    expect((await db.query(`SELECT id FROM continuity_task_records`)).rows).toHaveLength(1);

    // A private standalone Task is invisible to the Organisation's Owner and Admin on every path.
    for (const other of [owner, admin]) {
      expect((await call(other, 'GET', `/v1/tasks/${a.id}`)).status).toBe(403);
      expect(await myWork(other)).toEqual([]);
      for (const res of [
        await call(other, 'GET', '/v1/sync/bootstrap'),
        await call(other, 'GET', '/v1/sync/pull'),
        await call(other, 'POST', '/v1/search', { query: 'reminder' })
      ]) {
        expect(res.status).toBeLessThan(300);
        expect(JSON.stringify(res.body)).not.toContain(a.id);
      }
    }
    // Reusing someone else's Task id cannot read, replace or announce it.
    expect((await call(owner, 'POST', '/v1/tasks', { title: 'Squat', idempotencyKey: key })).status).toBe(409);
    expect((await get(editor, a.id)).title).toBe('Private reminder');

    for (const bad of [
      { title: 'Bad', startDate: '2026-12-10', dueDate: '2026-12-01' },
      { title: 'Bad', dueDate: '2026-02-31' },
      { title: '   ' }
    ]) {
      const res = await call(editor, 'POST', '/v1/tasks', bad);
      expect(res.status, JSON.stringify(bad)).toBeGreaterThanOrEqual(400);
      expect(res.status).toBeLessThan(500);
    }
    expect((await create(editor, { title: 'Start only', startDate: '2026-12-10' })).dueDate).toBeNull();
  });

  it('shares one Task between My Work and Project Tasks with deduplicated live Team responsibility', async () => {
    const { owner, editor, viewer, viewer2, outsider, projectId } = await studio();
    const teamId = await createTeam(owner, 'Facade Team', [viewer, viewer2]);
    const task = await create(editor, {
      title: 'Facade mock-up',
      projectId,
      assigneeMembershipIds: [viewer.membershipId],
      assigneeTeamIds: [teamId],
      dueDate: '2026-12-09'
    });
    expect(task.effectiveAssignees.map((a) => a.membershipId).sort()).toEqual(
      [viewer.membershipId, viewer2.membershipId].sort()
    );
    expect(await myWork(viewer)).toEqual([task.id]);
    expect(await myWork(viewer2)).toEqual([task.id]);
    // Project access, creation and Organisation role alone do not put a Project Task in My Work.
    expect(await myWork(editor)).toEqual([]);
    expect(await myWork(owner)).toEqual([]);

    // Orientation uses the viewer's date, not the server's, and counts the Task once.
    const listing = (today: string) =>
      call<{ tasks: Task[]; orientation: { summaryText: string } }>(
        viewer,
        'GET',
        `/v1/projects/${projectId}/tasks?today=${today}`
      );
    expect((await listing('2026-12-09')).body.orientation.summaryText).toBe('1 active · 1 due today');
    const late = await listing('2026-12-10');
    expect(late.body.orientation.summaryText).toBe('1 active · 1 overdue');
    expect(late.body.tasks.map((t) => t.id)).toEqual([task.id]);

    // One alert although the person is reached directly and through the Team; none for the actor.
    expect((await notices(viewer)).filter((n) => n.category === 'task_assignment')).toHaveLength(1);
    expect(await notices(editor)).toEqual([]);

    // Joining a Team adds responsibility without new Tasks and tells the person once for all of them.
    await create(editor, { title: 'Second', projectId, assigneeTeamIds: [teamId] });
    await create(editor, { title: 'Third', assigneeTeamIds: [teamId] });
    const joined = await call(owner, 'POST', `/v1/teams/${teamId}/members`, {
      membershipIds: [outsider.membershipId]
    });
    expect(joined.status, JSON.stringify(joined.body)).toBeLessThan(300);
    expect(await myWork(outsider)).toHaveLength(3);
    const summary = await notices(outsider);
    expect(summary).toHaveLength(1);
    expect(summary[0]!.body).toContain('3 active Tasks');
    expect((await db.query(`SELECT id FROM continuity_task_records`)).rows).toHaveLength(3);

    const left = await call(owner, 'DELETE', `/v1/teams/${teamId}/members/${outsider.membershipId}`, {});
    expect(left.status, JSON.stringify(left.body)).toBeLessThan(300);
    expect(await myWork(outsider)).toEqual([]);
    expect(await notices(outsider)).toHaveLength(2);
    expect((await call(outsider, 'GET', `/v1/tasks/${task.id}`)).status).toBe(403);

    const unknown = await call(editor, 'POST', '/v1/tasks', {
      title: 'x',
      assigneeMembershipIds: [crypto.randomUUID()]
    });
    expect(unknown.status).toBe(422);
  });

  it('enforces the participation matrix in REST and sync admission', async () => {
    const { owner, editor, viewer, viewer2, projectId } = await studio();
    const task = await create(editor, {
      title: 'Permit set',
      projectId,
      assigneeMembershipIds: [viewer.membershipId]
    });
    const rev = async () => (await get(editor, task.id)).rowRevision;

    const denied: Array<Record<string, unknown>> = [
      { title: 'Hijack' },
      { priority: 'high' },
      { dueDate: '2026-12-31' },
      { startDate: '2026-12-01' },
      { description: 'x' },
      { status: 'cancelled' },
      { assigneeMembershipIds: [viewer2.membershipId] },
      { assigneeMembershipIds: [] },
      { projectId: null }
    ];
    for (const body of denied) {
      const res = await patch(viewer, task, { ...body, expectedRevision: await rev() });
      expect(res.status, JSON.stringify(body)).toBe(403);
    }
    expect((await call(viewer, 'DELETE', `/v1/tasks/${task.id}`)).status).toBe(403);
    for (const payload of [{ title: 'Hijack' }, { status: 'cancelled' }, { priority: 'high' }]) {
      const res = await push(viewer, {
        recordId: task.id,
        operationType: 'task_update',
        payload,
        baseRevision: 1,
        baseFieldRevisions: { title: 1, status: 1, priority: 1 }
      });
      expect(res.status).toBe('held_revoked');
    }
    expect(await get(editor, task.id)).toMatchObject({ title: 'Permit set', status: 'open', rowRevision: 1 });

    for (const status of ['in_progress', 'completed', 'in_progress', 'open']) {
      expect((await patch(viewer, task, { status, expectedRevision: await rev() })).status).toBe(200);
    }
    const synced = await push(viewer, {
      recordId: task.id,
      operationType: 'task_update',
      payload: { status: 'completed' },
      baseRevision: await rev(),
      baseFieldRevisions: { status: (await get(viewer, task.id)).fieldRevisions.status! }
    });
    expect(synced.status).toBe('server_accepted');

    // Unassigned View is read-only, including a write that would change nothing.
    expect((await patch(viewer2, task, { status: 'completed', expectedRevision: await rev() })).status).toBe(403);
    expect((await call(viewer2, 'POST', `/v1/tasks/${task.id}/comments`, { body: 'hi' })).status).toBe(403);
    expect((await get(viewer2, task.id)).permissions).toMatchObject({ canView: true, canProgressStatus: false });

    // Only an editor cancels, so only an editor reopens a Cancelled Task.
    expect((await patch(editor, task, { status: 'cancelled', expectedRevision: await rev() })).status).toBe(200);
    expect((await patch(viewer, task, { status: 'in_progress', expectedRevision: await rev() })).status).toBe(403);
    expect((await patch(editor, task, { status: 'in_progress', expectedRevision: await rev() })).status).toBe(200);

    // A reassignment request asks; it does not reassign. It reaches someone who can act, once.
    const request = (actor: Actor) =>
      call(actor, 'POST', `/v1/tasks/${task.id}/request-reassignment`, { note: 'Overloaded' });
    expect((await request(viewer2)).status).toBe(403);
    expect((await request(viewer)).status).toBe(201);
    expect((await request(viewer)).status).toBe(409);
    expect((await get(editor, task.id)).directAssignees.map((a) => a.membershipId)).toEqual([
      viewer.membershipId
    ]);
    const requests = async (actor: Actor) =>
      (await notices(actor)).filter((n) => n.category === 'task_reassignment_request').length;
    expect(await requests(editor)).toBe(1);
    expect(await requests(owner)).toBe(0);
  });

  it('never trusts a Project named by the sync client', async () => {
    const { owner, editor, outsider, projectId } = await studio();
    // outsider has Full Access to an unrelated Project and tries to use that authority elsewhere.
    const ownProject = await createProject(outsider.headers, 'Outsider Project');
    const projectTask = await create(editor, { title: 'Project Task', projectId });
    const privateTask = await create(editor, { title: 'Private Task' });
    for (const task of [projectTask, privateTask]) {
      for (const attacker of task === privateTask ? [outsider, owner] : [outsider]) {
        const res = await push(attacker, {
          recordId: task.id,
          operationType: 'task_update',
          payload: { projectId: ownProject, title: 'Taken over' },
          baseRevision: 1,
          baseFieldRevisions: { title: 1 }
        });
        expect(res.status).toBe('held_revoked');
        expect(JSON.stringify(res)).not.toContain(task.title);
      }
      const squat = await push(outsider, {
        recordId: task.id,
        operationType: 'task_create',
        payload: { projectId: ownProject, title: 'Squat' }
      });
      expect(squat.status).toBe('held_revoked');
      expect((await get(editor, task.id)).title).toBe(task.title);
    }
  });

  it('keeps assignment separate from Project access and omits the hidden Project everywhere', async () => {
    const { owner, editor, outsider, projectId } = await studio();
    const task = await create(editor, {
      title: 'Survey the quay',
      projectId,
      assigneeMembershipIds: [outsider.membershipId]
    });
    const pull = await call<{ entries: Array<{ recordId: string; payload: unknown }> }>(
      outsider,
      'GET',
      '/v1/sync/pull'
    );
    const seen: unknown[] = [
      pull.body.entries.filter((e) => e.recordId === task.id),
      (await call(outsider, 'GET', `/v1/tasks/${task.id}`)).body,
      (await call(outsider, 'GET', '/v1/tasks')).body,
      (await call(outsider, 'GET', '/v1/notifications/consolidated')).body,
      (await call(outsider, 'GET', '/v1/sync/bootstrap')).body,
      (await call(outsider, 'POST', '/v1/search', { query: 'quay' })).body
    ];
    for (const body of seen) {
      expect(JSON.stringify(body)).toContain(task.id);
      expect(JSON.stringify(body)).not.toContain('Harbour Museum');
      expect(JSON.stringify(body)).not.toContain(projectId);
    }
    expect((await call(outsider, 'GET', `/v1/projects/${projectId}/tasks`)).status).toBe(403);
    expect((await call(outsider, 'GET', `/v1/projects/${projectId}`)).status).toBe(403);
    const scoped = await call(outsider, 'POST', '/v1/search', { query: 'quay', projectId });
    expect(JSON.stringify(scoped.body)).not.toContain(task.id);

    // The client only ever saw "no Project"; echoing that beside a Status change must not detach it.
    const progressed = await patch(outsider, task, {
      status: 'in_progress',
      projectId: null,
      expectedRevision: 1
    });
    expect(progressed.status).toBe(200);
    expect((await get(owner, task.id)).projectId).toBe(projectId);

    // Losing the assignment ends access; the old alert goes, and the new one names nothing.
    expect((await patch(editor, task, { assigneeMembershipIds: [], expectedRevision: 2 })).status).toBe(200);
    expect((await call(outsider, 'GET', `/v1/tasks/${task.id}`)).status).toBe(403);
    expect((await notices(outsider)).map((n) => [n.title, n.targetId])).toEqual([['Task assignment ended', null]]);
    const delta = await call<{ entries: Array<{ recordId: string; changeKind: string; payload: unknown }> }>(
      outsider,
      'GET',
      '/v1/sync/pull'
    );
    expect(delta.body.entries.filter((e) => e.recordId === task.id).at(-1)).toMatchObject({
      changeKind: 'redaction_directive',
      payload: null
    });
  });

  it('checks every affected Project when attaching, moving and detaching', async () => {
    const { owner, editor, viewer, projectId } = await studio();
    const closed = await createProject(owner.headers, 'Closed Project');
    await grant(owner, closed, editor.membershipId, 'view');
    const open = await createProject(owner.headers, 'Open Project');
    await grant(owner, open, editor.membershipId, 'edit');

    const task = await create(editor, { title: 'Movable', assigneeMembershipIds: [viewer.membershipId] });
    expect((await patch(editor, task, { projectId: closed, expectedRevision: 1 })).status).toBe(403);
    expect((await patch(viewer, task, { projectId, expectedRevision: 1 })).status).toBe(403);
    const attached = await patch(editor, task, { projectId, expectedRevision: 1 });
    expect(attached.body.task).toMatchObject({ id: task.id, projectId });
    const moved = await patch(editor, task, { projectId: open, expectedRevision: 2 });
    expect(moved.body.task).toMatchObject({ id: task.id, projectId: open });

    const inClosed = await create(owner, { title: 'Locked in', projectId: closed });
    expect((await patch(editor, inClosed, { projectId: open, expectedRevision: 1 })).status).toBe(403);

    // Detaching someone else's Task returns it to its creator and ends the editor's own access cleanly.
    const ownersTask = await create(owner, { title: 'Owner made', projectId });
    const detached = await patch(editor, ownersTask, { projectId: null, expectedRevision: 1 });
    expect(detached).toMatchObject({ status: 200, body: { task: null, accessEnded: true } });
    expect((await call(editor, 'GET', `/v1/tasks/${ownersTask.id}`)).status).toBe(403);
    expect((await get(owner, ownersTask.id)).isPrivate).toBe(true);
    expect((await db.query(`SELECT id FROM continuity_task_records`)).rows).toHaveLength(3);
  });

  it('keeps comments one level deep, permission-aware and free of duplicate or leaking alerts', async () => {
    const { owner, editor, viewer, viewer2, outsider, projectId } = await studio();
    const teamId = await createTeam(owner, 'Mixed Team', [viewer2, outsider]);
    const task = await create(editor, {
      title: 'Thread',
      projectId,
      assigneeMembershipIds: [viewer.membershipId]
    });
    const commentsUrl = `/v1/tasks/${task.id}/comments`;
    const comment = (actor: Actor, body: Record<string, unknown>) =>
      call<{ id: string; parentCommentId: string | null }>(actor, 'POST', commentsUrl, body);

    const { body: mentionable } = await call<{
      members: Array<{ membershipId: string }>;
      teams: Array<{ teamId: string }>;
    }>(viewer, 'GET', `/v1/tasks/${task.id}/mentionable`);
    expect(mentionable.members.map((m) => m.membershipId)).toContain(viewer2.membershipId);
    expect(mentionable.members.map((m) => m.membershipId)).not.toContain(outsider.membershipId);
    expect(mentionable.teams.map((t) => t.teamId)).toEqual([teamId]);

    const blocked = await comment(viewer, { body: 'Hi', mentionMembershipIds: [outsider.membershipId] });
    expect(blocked.status).toBe(422);
    const first = { body: 'Secret root', mentionTeamIds: [teamId], idempotencyKey: crypto.randomUUID() };
    const root = await comment(viewer, first);
    expect((await comment(viewer, first)).body.id).toBe(root.body.id);

    // The Team member with access is told; the one without hears nothing and gains nothing.
    expect((await notices(viewer2)).map((n) => n.category)).toEqual(['task_mention']);
    expect(await notices(outsider)).toEqual([]);
    expect((await call(outsider, 'GET', `/v1/tasks/${task.id}`)).status).toBe(403);
    expect(await myWork(viewer2)).toEqual([]);

    const reply = await comment(editor, {
      body: 'Reply',
      parentCommentId: root.body.id,
      mentionMembershipIds: [viewer.membershipId]
    });
    const nested = await comment(viewer, { body: 'Nested', parentCommentId: reply.body.id });
    expect(nested.body.parentCommentId).toBe(root.body.id);
    // A mentioned follower gets the mention only, not a second alert for the same comment.
    expect((await notices(viewer)).map((n) => n.category)).toEqual(['task_mention', 'task_assignment']);
    expect(JSON.stringify(await notices(editor))).not.toContain('Secret');

    expect((await call(editor, 'PATCH', `${commentsUrl}/${root.body.id}`, { body: 'x' })).status).toBe(403);
    expect((await call(viewer, 'PATCH', `${commentsUrl}/${root.body.id}`, { body: 'Edited' })).status).toBe(200);
    expect((await call(viewer, 'DELETE', `${commentsUrl}/${root.body.id}`)).status).toBe(200);
    const details = await call<{
      commentThreads: Array<{ root: { body: string }; replies: Array<{ body: string }> }>;
    }>(editor, 'GET', `/v1/tasks/${task.id}`);
    expect(details.body.commentThreads).toHaveLength(1);
    expect(details.body.commentThreads[0]!.root.body).toBe('Comment deleted');
    expect(details.body.commentThreads[0]!.replies.map((r) => r.body)).toEqual(['Reply', 'Nested']);

    // Comments are searchable for those who can open the Task. Authorship does not outlive participation.
    const search = async (actor: Actor) =>
      JSON.stringify((await call(actor, 'POST', '/v1/search', { query: 'nested' })).body);
    expect(await search(viewer)).toContain(task.id);
    expect(await search(outsider)).not.toContain(task.id);
    await patch(editor, task, { assigneeMembershipIds: [], expectedRevision: 1 });
    expect((await call(viewer, 'DELETE', `${commentsUrl}/${nested.body.id}`)).status).toBe(403);
  });

  it('lets unfollowing silence activity but not assignment or mentions', async () => {
    const { editor, viewer, viewer2, projectId } = await studio();
    const task = await create(editor, {
      title: 'Follow me',
      projectId,
      assigneeMembershipIds: [viewer.membershipId]
    });
    const follow = (actor: Actor, isFollowing: boolean) =>
      call(actor, 'PUT', `/v1/tasks/${task.id}/follow`, { isFollowing });
    expect((await follow(viewer, false)).status).toBe(200);
    expect((await follow(viewer2, true)).status).toBe(200);

    await patch(editor, task, { dueDate: '2026-12-31', expectedRevision: 1 });
    await patch(editor, task, { title: 'Renamed', expectedRevision: 2 }); // trivial edit: no alert
    await call(editor, 'POST', `/v1/tasks/${task.id}/comments`, { body: 'Update' });
    expect((await notices(viewer)).map((n) => n.category)).toEqual(['task_assignment']);
    expect((await notices(viewer2)).map((n) => n.body)).toEqual([
      'auth0|p12-editor added a comment.',
      'Due date changed to 2026-12-31.'
    ]);

    await call(editor, 'POST', `/v1/tasks/${task.id}/comments`, {
      body: 'You',
      mentionMembershipIds: [viewer.membershipId]
    });
    await patch(editor, task, { assigneeMembershipIds: [], expectedRevision: 3 });
    expect((await notices(viewer)).map((n) => n.category)).toEqual([
      'task_assignment',
      'task_mention',
      'task_assignment'
    ]);
    await patch(editor, task, { status: 'cancelled', expectedRevision: 4 });
    await patch(editor, task, { status: 'in_progress', expectedRevision: 5 });
    expect((await notices(viewer2)).map((n) => n.body)).toEqual(
      expect.arrayContaining(['Assignees changed.', 'Task cancelled.', 'Reopened as In Progress.'])
    );
    expect(await notices(editor)).toEqual([]);

    const outbox = await db.query<{ payload: unknown }>(
      `SELECT payload FROM transactional_outbox WHERE topic = 'task_notification'`
    );
    expect(outbox.rows.length).toBeGreaterThan(0);
    expect(JSON.stringify(outbox.rows)).not.toContain('Renamed');
    await new OutboxWorkerProcessor().processNextBatch(db, 100);
    const unfinished = await db.query(
      `SELECT id FROM transactional_outbox WHERE topic = 'task_notification' AND status <> 'completed'`
    );
    expect(unfinished.rows).toEqual([]);
  });

  it('stops reminders on Done and Trash, follows date changes and scopes recovery to managers', async () => {
    const { owner, editor, viewer, projectId } = await studio();
    const task = await create(editor, {
      title: 'Remind me',
      projectId,
      dueDate: '2030-07-10',
      assigneeMembershipIds: [viewer.membershipId]
    });
    const remind = (body: Record<string, unknown>) =>
      call(editor, 'POST', `/v1/tasks/${task.id}/reminders`, {
        reminderKind: 'relative',
        relativeField: 'due_date',
        relativeOffsetDays: -1,
        ...body
      });
    const at = { wallTime: '08:30', timeZone: 'Europe/London' };
    expect((await remind({})).status).toBe(422); // never invents a clock time
    expect((await remind({ ...at, relativeField: 'start_date' })).status).toBe(422);
    expect((await remind({ ...at, timeZone: 'Mars/Base' })).status).toBe(422);
    const made = await remind(at);
    expect(made.status).toBe(201);
    expect(made.body.remindAt).toBe('2030-07-09T07:30:00.000Z');
    const state = async () =>
      (
        await db.query<{ status: string; at: string }>(
          `SELECT status, to_char(remind_at AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI') AS at FROM task_reminders`
        )
      ).rows[0];

    await patch(editor, task, { dueDate: '2030-12-10', expectedRevision: 1 });
    expect(await state()).toEqual({ status: 'active', at: '2030-12-09 08:30' }); // winter offset
    await patch(editor, task, { status: 'completed', expectedRevision: 2 });
    expect((await state())?.status).toBe('stopped');
    await patch(editor, task, { status: 'in_progress', expectedRevision: 3 });
    expect((await state())?.status).toBe('active');
    const asViewer = await call<{ reminders: unknown[] }>(viewer, 'GET', `/v1/tasks/${task.id}`);
    expect(asViewer.body.reminders).toEqual([]); // personal to their owner

    expect((await call(editor, 'DELETE', `/v1/tasks/${task.id}`)).status).toBe(200);
    expect((await state())?.status).toBe('stopped');
    expect(await myWork(viewer)).toEqual([]);
    expect(await myWork(viewer, true)).toEqual([]);
    expect((await call(viewer, 'GET', `/v1/tasks/${task.id}`)).status).toBe(403);
    expect((await call(viewer, 'POST', `/v1/tasks/${task.id}/restore`, {})).status).toBe(403);
    const found = await call(editor, 'POST', '/v1/search', { query: 'Remind' });
    expect(JSON.stringify(found.body)).not.toContain(task.id);
    const bin = await call<{ tasks: Task[]; orientation: { summaryText: string } }>(
      editor,
      'GET',
      `/v1/projects/${projectId}/tasks?includeTrashed=true&today=2031-01-01`
    );
    expect(bin.body.tasks.map((t) => t.id)).toEqual([task.id]);
    expect(bin.body.orientation.summaryText).toBe('0 active');
    expect((await patch(editor, task, { title: 'x', expectedRevision: 5 })).status).toBe(409);

    // A trashed Project blocks restoring its child, and its Tasks leave every assignee's My Work.
    const sibling = await create(editor, {
      title: 'Sibling',
      projectId,
      assigneeMembershipIds: [viewer.membershipId]
    });
    await db.query(`UPDATE projects SET lifecycle = 'trashed' WHERE id = $1`, [projectId]);
    expect((await call(owner, 'POST', `/v1/tasks/${task.id}/restore`, {})).status).toBe(409);
    expect(await myWork(viewer)).toEqual([]);
    expect((await call(viewer, 'GET', `/v1/tasks/${sibling.id}`)).status).toBe(403);
    await db.query(`UPDATE projects SET lifecycle = 'active' WHERE id = $1`, [projectId]);

    expect((await call(editor, 'POST', `/v1/tasks/${task.id}/restore`, {})).status).toBe(201);
    expect((await state())?.status).toBe('stopped');
    expect(await myWork(viewer)).toHaveLength(2);
  });

  it('reconciles responsibility after offboarding and Team archive without reviving it', async () => {
    const { owner, editor, viewer, viewer2, outsider, projectId } = await studio();
    const teamA = await createTeam(owner, 'Team A', [viewer]);
    const teamB = await createTeam(owner, 'Team B', [viewer2]);
    const assign = (title: string, body: Record<string, unknown>) => create(editor, { title, projectId, ...body });
    const sole = await assign('Sole', { assigneeMembershipIds: [viewer.membershipId] });
    const multi = await assign('Multi', { assigneeMembershipIds: [viewer.membershipId, viewer2.membershipId] });
    const done = await assign('Done', { assigneeMembershipIds: [viewer.membershipId], status: 'completed' });
    const viaTeams = await assign('Teams', { assigneeTeamIds: [teamA, teamB] });
    const doneTeam = await assign('Done Team', { assigneeTeamIds: [teamB], status: 'completed' });
    const shared = await create(viewer, {
      title: 'Shared standalone',
      assigneeMembershipIds: [outsider.membershipId]
    });
    const secret = await create(viewer, { title: 'Private standalone' });

    const off = await call(
      owner,
      'POST',
      `/v1/orgs/${owner.orgId}/members/${viewer.membershipId}/offboard`,
      {}
    );
    expect(off.status, JSON.stringify(off.body)).toBeLessThan(300);

    expect(await get(editor, sole.id)).toMatchObject({ directAssignees: [], status: 'open' });
    expect((await get(editor, multi.id)).directAssignees.map((a) => a.membershipId)).toEqual([
      viewer2.membershipId
    ]);
    expect((await get(editor, done.id)).historicalAssigneeNames).toEqual(['auth0|p12-viewer']);
    expect((await get(editor, viaTeams.id)).effectiveAssignees.map((a) => a.membershipId)).toEqual([
      viewer2.membershipId
    ]);
    expect((await get(outsider, shared.id)).title).toBe('Shared standalone');
    for (const other of [owner, editor]) {
      expect((await call(other, 'GET', `/v1/tasks/${secret.id}`)).status).toBe(403);
    }
    // Reopening finished work does not bring a departed person back.
    const reopen = async (task: Task) =>
      (
        await patch(editor, task, {
          status: 'in_progress',
          expectedRevision: (await get(editor, task.id)).rowRevision
        })
      ).body.task;
    expect(await reopen(done)).toMatchObject({
      directAssignees: [],
      effectiveAssignees: [],
      historicalAssigneeNames: []
    });

    // Both Teams are live assignments; archiving either must end it, whichever was stored first.
    expect((await call(owner, 'POST', `/v1/teams/${teamB}/archive`, {})).status).toBeLessThan(300);
    const teamsOf = async (task: Task) => (await get(editor, task.id)).assignedTeams.map((t) => t.teamId);
    expect(await teamsOf(viaTeams)).toEqual([teamA]);
    expect((await get(editor, doneTeam.id)).historicalAssigneeNames).toEqual(['Team B']);
    expect((await call(owner, 'POST', `/v1/teams/${teamB}/restore`, {})).status).toBeLessThan(300);
    expect(await teamsOf(viaTeams)).toEqual([teamA]);
    expect(await reopen(doneTeam)).toMatchObject({ assignedTeams: [], effectiveAssignees: [] });
    expect(await myWork(viewer2)).toEqual([multi.id]);
  });

  it('merges separate offline edits, preserves incompatible ones and stays consistent with online edits', async () => {
    const { owner, editor, viewer, projectId } = await studio();
    const recordId = crypto.randomUUID();
    const payload = { title: 'Offline', priority: 'high', startDate: '2026-12-01', dueDate: '2026-12-20' };
    const deviceId = crypto.randomUUID();
    const op = {
      recordId,
      operationType: 'task_create' as const,
      payload,
      opId: crypto.randomUUID(),
      deviceId
    };
    expect((await push(editor, op)).status).toBe('server_accepted');
    expect((await push(editor, op)).status).toBe('server_accepted'); // lost response, same op
    // The same create arriving online as well is still one Task.
    expect(await create(editor, { ...payload, idempotencyKey: recordId })).toMatchObject({
      id: recordId,
      isPrivate: true
    });
    expect((await call(owner, 'GET', `/v1/tasks/${recordId}`)).status).toBe(403);

    // An online edit must be visible to the field-level merge, or a stale device would overwrite it.
    const task = { id: recordId };
    const online = await patch(editor, task, { title: 'Online title', expectedRevision: 1 });
    expect(online.body.task?.fieldRevisions.title).toBe(2);
    const edit = (body: Record<string, unknown>, base: Record<string, number>) =>
      push(editor, {
        recordId,
        operationType: 'task_update',
        payload: body,
        baseRevision: 1,
        baseFieldRevisions: base
      });
    expect((await edit({ description: 'Merged' }, { description: 1 })).status).toBe('server_accepted');
    const clash = await edit({ title: 'Stale device' }, { title: 1 });
    expect(clash.conflict?.conflictingFields).toEqual(['title']);
    expect(await get(editor, recordId)).toMatchObject({ title: 'Online title', description: 'Merged' });

    // Each edit is valid alone, but Start would pass Due: keep both for a decision.
    await patch(editor, task, { dueDate: '2026-12-05', expectedRevision: 3 });
    const dates = await edit({ startDate: '2026-12-10' }, { startDate: 1 });
    expect(dates.conflict?.conflictingFields).toEqual(['startDate', 'dueDate']);

    const resolve = (conflictId: string, resolution: string) =>
      call<{ resolved: boolean }>(editor, 'POST', `/v1/sync/conflicts/${conflictId}/resolve`, {
        resolution,
        newOpId: crypto.randomUUID(),
        deviceId
      });
    const open = await call<{ conflicts: unknown[] }>(editor, 'GET', '/v1/sync/conflicts');
    expect(open.body.conflicts).toHaveLength(2);
    expect((await resolve(dates.conflict!.conflictId, 'keep_authoritative')).body.resolved).toBe(true);
    expect((await resolve(clash.conflict!.conflictId, 'apply_local')).body.resolved).toBe(true);
    expect((await get(editor, recordId)).title).toBe('Stale device');

    // Online edits merge by field as well, and reject a stale same-field or relational change.
    const t = await create(editor, { title: 'Two editors', projectId });
    await patch(owner, t, { priority: 'low', expectedRevision: 1 });
    const base = { expectedRevision: 1, baseFieldRevisions: t.fieldRevisions };
    expect((await patch(editor, t, { dueDate: '2026-12-31', ...base })).status).toBe(200);
    expect((await patch(editor, t, { priority: 'high', ...base })).status).toBe(409);
    const reassign = await patch(editor, t, { assigneeMembershipIds: [viewer.membershipId], ...base });
    expect(reassign.status).toBe(409);
    expect((await get(editor, t.id)).priority).toBe('low');
  });

  it('keeps Tasks readable and blocks every write while Restricted', async () => {
    const { owner, editor, projectId } = await studio();
    const task = await create(editor, { title: 'Readable', projectId });
    const url = `/v1/tasks/${task.id}`;
    const comment = await call<{ id: string }>(editor, 'POST', `${url}/comments`, { body: 'Before' });
    await db.query(`UPDATE organisations SET lifecycle = 'restricted' WHERE id = $1`, [owner.orgId]);

    expect((await get(editor, task.id)).title).toBe('Readable');
    const found = await call(editor, 'POST', '/v1/search', { query: 'Readable' });
    expect(JSON.stringify(found.body)).toContain(task.id);
    const writes = [
      await call(editor, 'POST', '/v1/tasks', { title: 'No' }),
      await call(editor, 'POST', `/v1/projects/${projectId}/tasks`, { title: 'No' }),
      await patch(editor, task, { status: 'completed', expectedRevision: 1 }),
      await call(editor, 'DELETE', url),
      await call(editor, 'POST', `${url}/comments`, { body: 'No' }),
      await call(editor, 'PATCH', `${url}/comments/${comment.body.id}`, { body: 'No' }),
      await call(editor, 'DELETE', `${url}/comments/${comment.body.id}`),
      await call(editor, 'PUT', `${url}/follow`, { isFollowing: false }),
      await call(editor, 'POST', `${url}/reminders`, {
        reminderKind: 'fixed',
        remindAt: '2099-01-01T00:00:00.000Z'
      })
    ];
    expect(writes.map((w) => w.status >= 400 && w.status < 500)).toEqual(writes.map(() => true));
    const synced = await push(editor, {
      recordId: crypto.randomUUID(),
      operationType: 'task_create',
      payload: { title: 'No' }
    });
    expect(synced.status).toBe('held_restricted');
    expect(await get(editor, task.id)).toMatchObject({ status: 'open', rowRevision: 1 });
    expect((await db.query(`SELECT id FROM continuity_task_records`)).rows).toHaveLength(1);
  });

  it('remembers view preferences per scope without clobbering the other scope', async () => {
    const { editor } = await studio();
    const filters = {
      assigneeIds: ['__unassigned__'],
      projectIds: [],
      priorities: ['high'],
      due: 'overdue',
      statuses: []
    };
    await call(editor, 'PATCH', '/v1/tasks/preferences', { scope: 'my_work', groupBy: 'project', filters });
    await call(editor, 'PATCH', '/v1/tasks/preferences', {
      scope: 'project',
      groupBy: 'project',
      sortBy: 'title'
    });
    const prefs = async (scope: string) => (await call(editor, 'GET', `/v1/tasks/preferences/${scope}`)).body;
    expect(await prefs('my_work')).toMatchObject({ groupBy: 'project', filters });
    expect(await prefs('project')).toMatchObject({ groupBy: 'status', sortBy: 'title' });
  });

  it('changes several Tasks in one request, tells each person once, and refuses only what is not theirs to change (UX-121)', async () => {
    const { owner, editor, viewer, projectId } = await studio();
    const made = [];
    for (const title of ['One', 'Two', 'Three']) made.push(await create(owner, { title, projectId }));
    const before = (await notices(editor)).length;
    const bulk = (actor: Actor, changes: unknown[]) =>
      call<{ results: Array<{ taskId: string; task: Task | null; error: string | null }> }>(actor, 'POST', '/v1/tasks/bulk', { changes });
    const change = (t: Task, patchOf: Record<string, unknown>) => ({ taskId: t.id, expectedRevision: t.rowRevision, baseFieldRevisions: t.fieldRevisions, ...patchOf });

    const given = await bulk(owner, made.map((t) => change(t, { assigneeMembershipIds: [editor.membershipId], priority: 'high' })));
    expect(given.status).toBeLessThan(300);
    expect(given.body.results.map((r) => r.error)).toEqual([null, null, null]);
    expect(given.body.results.every((r) => r.task!.priority === 'high')).toBe(true);
    const told = await notices(editor);
    expect(told).toHaveLength(before + 1);
    expect(told[0]).toMatchObject({ title: '3 Tasks assigned to you', category: 'task_assignment' });

    // A viewer changes none of them, and nothing is half done.
    const refused = await bulk(viewer, given.body.results.map((r) => change(r.task!, { status: 'completed' })));
    expect(refused.body.results.every((r) => r.task === null && r.error)).toBe(true);
    for (const t of made) expect(await get(owner, t.id)).toMatchObject({ status: 'open' });

    // One stale Task fails by itself. The other is saved.
    const [first, second] = given.body.results.map((r) => r.task!);
    await patch(owner, first!, { expectedRevision: first!.rowRevision, dueDate: '2027-01-05' });
    const mixed = await bulk(owner, [change(first!, { dueDate: '2027-02-01' }), change(second!, { dueDate: '2027-02-01' })]);
    expect(mixed.body.results[0]!.error).toBeTruthy();
    expect(mixed.body.results[1]!.error).toBeNull();
    expect((await get(owner, first!.id)).dueDate).toBe('2027-01-05');
    expect((await get(owner, second!.id)).dueDate).toBe('2027-02-01');

    expect((await bulk(owner, [])).status).toBe(400);
    expect((await bulk(owner, [change(first!, {}), change(first!, {})])).status).toBe(400);
  });

  it('keeps a Note at the top for the whole Project, and only for people who may edit it (UX-116)', async () => {
    const { owner, editor, viewer, outsider, projectId } = await studio();
    const note = (await call<{ id: string }>(owner, 'POST', `/v1/projects/${projectId}/notes`, { title: 'Brief', content: '<p>x</p>' })).body.id;
    const url = `/v1/projects/${projectId}/kept`;
    const kept = async (actor: Actor) => (await call<{ items: unknown[] }>(actor, 'GET', url)).body.items;

    expect((await call(viewer, 'PUT', `${url}/note/${note}`)).status).toBe(403);
    expect(await kept(owner)).toEqual([]);
    expect((await call(editor, 'PUT', `${url}/note/${note}`)).status).toBe(200);
    expect((await call(editor, 'PUT', `${url}/note/${note}`)).status).toBe(200);
    expect(await kept(viewer)).toEqual([{ kind: 'note', id: note }]);
    expect((await call(outsider, 'GET', url)).status).toBe(403);

    // Something that is not in this Project, and a kind that cannot be kept.
    expect((await call(editor, 'PUT', `${url}/note/${crypto.randomUUID()}`)).status).toBe(404);
    expect((await call(editor, 'PUT', `${url}/task/${note}`)).status).toBe(422);
    expect((await call(viewer, 'DELETE', `${url}/note/${note}`)).status).toBe(403);
    expect((await call(editor, 'DELETE', `${url}/note/${note}`)).status).toBe(200);
    expect(await kept(viewer)).toEqual([]);
  });
});
