import { INestApplication } from '@nestjs/common';
import crypto from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { DatabaseService, TestHmacIdentityAdapter, createConfiguredNestApp } from '@cwos/api';
import { invokeNestHttp } from './http-harness';

describe('Phase 17 Integration — Project Dashboard API', () => {
  let app: INestApplication;
  let db: DatabaseService;
  const authAdapter = new TestHmacIdentityAdapter('phase17-integration-secret-min-32c!!');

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
        continuity_schedule_participants,
        continuity_schedule_items,
        continuity_task_team_assignees,
        continuity_task_assignees,
        continuity_task_records,
        project_team_members,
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
        body: JSON.stringify({ displayName: 'Phase 17 Studio' })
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

  it('aggregates Up Next, Tasks, Responsibility, and residual Needs Attention while enforcing Project View access and denying unauthorised users', async () => {
    const owner = await seedActor({ email: 'owner@p17.test', sub: 'auth0|p17-owner' });
    const viewer = await seedActor({ email: 'viewer@p17.test', sub: 'auth0|p17-viewer', orgId: owner.orgId });
    const outsider = await seedActor({ email: 'out@p17.test', sub: 'auth0|p17-out', orgId: owner.orgId });

    const projectId = await createProject(owner.headers, 'Civic Library');
    await req(`/v1/projects/${projectId}/direct-grants/${viewer.membershipId}`, {
      method: 'PUT',
      headers: owner.headers,
      body: JSON.stringify({ level: 'view' })
    });

    // Outsider cannot access Dashboard (403)
    expect((await req(`/v1/projects/${projectId}/dashboard`, { headers: outsider.headers })).status).toBe(403);

    // Seed 1 active overdue high-priority Task + 1 upcoming Meeting with unsent invite
    await req('/v1/tasks', {
      method: 'POST',
      headers: owner.headers,
      body: JSON.stringify({
        title: 'Submit permit',
        projectId,
        priority: 'high',
        dueDate: '2026-12-10',
        assigneeMembershipIds: [viewer.membershipId]
      })
    });

    await req('/v1/schedule', {
      method: 'POST',
      headers: owner.headers,
      body: JSON.stringify({
        itemKind: 'meeting',
        title: 'Client Review',
        startsAt: '2026-12-12T11:00:00.000Z',
        endsAt: '2026-12-12T12:00:00.000Z',
        projectId,
        participants: [{ kind: 'member', membershipId: viewer.membershipId, role: 'required' }]
      })
    });

    const dashRes = await req(
      `/v1/projects/${projectId}/dashboard?nowIso=2026-12-11T10:00:00.000Z`,
      { headers: viewer.headers }
    );
    expect(dashRes.status).toBe(200);
    const dash = (await dashRes.json()) as {
      upNext: Array<{ title: string }>;
      tasks: { activeCount: number; overdueCount: number; highPriorityCount: number };
      needsAttention: Array<{ kind: string; title: string }>;
      workSpace: { chartType: string; totalFiles: number };
    };

    expect(dash.upNext.map((u) => u.title)).toEqual(['Client Review']);
    expect(dash.tasks.activeCount).toBe(1);
    expect(dash.tasks.overdueCount).toBe(1);
    expect(dash.tasks.highPriorityCount).toBe(1);
    expect(dash.needsAttention).toHaveLength(1);
    expect(dash.needsAttention[0]?.kind).toBe('unsent_invitation');
    expect(dash.workSpace.chartType).toBe('pie');
  });

  it('counts Work Space files inside connected folders and individually added files, excluding folders, with stored Progress values', async () => {
    const owner = await seedActor({ email: 'ws-owner@p17.test', sub: 'auth0|p17-ws-owner' });
    const projectId = await createProject(owner.headers, 'Harbour Pavilion');
    const post = async (path: string, body: Record<string, unknown>) =>
      (await (await req(path, { method: 'POST', headers: owner.headers, body: JSON.stringify(body) })).json()) as Record<string, string>;

    const { connectionId } = await post('/v1/sources', {
      providerKind: 'nas_smb',
      displayName: 'Studio NAS',
      providerAccountRef: 'smb://nas/p17',
      deviceId: crypto.randomUUID()
    });
    const identity = async (name: string, objectId: string, isDirectory: boolean) => {
      const b = await post('/v1/sources/identities', { providerKind: 'nas_smb', providerObjectId: objectId, lastVerifiedName: name, isDirectory });
      return b.physicalIdentityId ?? b.identityId ?? b.id!;
    };
    const include = async (physicalIdentityId: string, isFolderRoot: boolean, relativePath: string, parentRelativePath: string, isDirectory: boolean) =>
      (await post('/v1/sources/inclusions', { connectionId, projectId, sectionScope: 'work_space', physicalIdentityId, isFolderRoot, relativePath, parentRelativePath, isDirectory })).inclusionId!;

    await include(await identity('01 Drawings', 'nas:p17-dir', true), true, '01 Drawings', '', true);
    const incPlan = await include(await identity('Plan-A01.dwg', 'nas:p17-plan', false), true, '01 Drawings/Plan-A01.dwg', '01 Drawings', false);
    await include(await identity('Brief.pdf', 'nas:p17-brief', false), false, '', '', false);

    const patch = await req(`/v1/sources/inclusions/${incPlan}/metadata`, {
      method: 'PATCH',
      headers: owner.headers,
      body: JSON.stringify({ progress: 'In Progress' })
    });
    expect(patch.status).toBeLessThan(300);

    const dash = (await (await req(`/v1/projects/${projectId}/dashboard`, { headers: owner.headers })).json()) as {
      workSpace: { totalFiles: number; progressBuckets: Array<{ label: string; count: number }>; stageBuckets: Array<{ label: string; count: number }> };
    };
    const count = (label: string) => dash.workSpace.progressBuckets.find((b) => b.label === label)?.count;
    expect(dash.workSpace.totalFiles).toBe(2);
    expect(count('In Progress')).toBe(1);
    expect(count('Not set')).toBe(1);
    expect(dash.workSpace.stageBuckets).toEqual([{ label: 'Not set', count: 2, position: 0 }]);

    // Stages stand in the studio's order whichever file comes first, and a renamed one stays one Stage.
    await post('/v1/sources/orgs/stages', { stages: ['Concept', 'Design', 'Tender'].map((label, sortOrder) => ({ label, sortOrder, isActive: true })) });
    const give = async (name: string, stage?: string) => {
      const id = await include(await identity(name, `nas:p17-${name}`, false), false, '', '', false);
      if (stage) expect((await req(`/v1/sources/inclusions/${id}/metadata`, { method: 'PATCH', headers: owner.headers, body: JSON.stringify({ stage }) })).status).toBeLessThan(300);
    };
    await give('t.pdf', 'Tender'); await give('c.pdf', 'Concept'); await give('t2.pdf', 'Tender');
    await db.query(`UPDATE org_work_space_stages SET label = 'Bidding', previous_labels = ARRAY['Tender'] WHERE org_id = $1 AND label = 'Tender'`, [owner.orgId]);
    const again = (await (await req(`/v1/projects/${projectId}/dashboard`, { headers: owner.headers })).json()) as typeof dash;
    expect(again.workSpace.stageBuckets).toEqual([{ label: 'Concept', count: 1, position: 0 }, { label: 'Bidding', count: 2, position: 2 }, { label: 'Not set', count: 2, position: 3 }]);
  });
});
