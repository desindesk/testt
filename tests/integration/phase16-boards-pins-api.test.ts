import { INestApplication } from '@nestjs/common';
import crypto from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { DatabaseService, TestHmacIdentityAdapter, createConfiguredNestApp } from '@cwos/api';
import { invokeNestHttp } from './http-harness';

describe('Phase 16 Integration — Personal Boards & Pinned API', () => {
  let app: INestApplication;
  let db: DatabaseService;
  const authAdapter = new TestHmacIdentityAdapter('phase16-integration-secret-min-32c!!');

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
        board_placements,
        board_sections,
        private_boards,
        user_pins,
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
        body: JSON.stringify({ displayName: 'Phase 16 Studio' })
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

  it('enforces strict Board privacy from Owner, per-destination uniqueness, duplication of references only, redacted Board placement vs permanent Pin removal on revocation', async () => {
    const owner = await seedActor({ email: 'owner@p16.test', sub: 'auth0|p16-owner' });
    const member = await seedActor({ email: 'member@p16.test', sub: 'auth0|p16-member', orgId: owner.orgId });

    const projectId = await createProject(owner.headers, 'Secret Bridge');
    await req(`/v1/projects/${projectId}/direct-grants/${member.membershipId}`, {
      method: 'PUT',
      headers: owner.headers,
      body: JSON.stringify({ level: 'view' })
    });

    // Member creates a private Board -> Owner CANNOT access it (403)!
    const bRes = await req('/v1/boards', {
      method: 'POST',
      headers: member.headers,
      body: JSON.stringify({ name: 'My References', layout: 'stacked' })
    });
    expect(bRes.status).toBe(201);
    const boardId = ((await bRes.json()) as { board: { id: string } }).board.id;
    expect((await req(`/v1/boards/${boardId}`, { headers: owner.headers })).status).toBe(403);

    // Create a Section
    const secRes = await req(`/v1/boards/${boardId}/sections`, {
      method: 'POST',
      headers: member.headers,
      body: JSON.stringify({ name: 'Key Projects' })
    });
    const sectionId = ((await secRes.json()) as { id: string }).id;

    // Same source allowed in unsectioned AND in a Section, but duplicate in same destination rejected (409)
    expect(
      (
        await req(`/v1/boards/${boardId}/placements`, {
          method: 'POST',
          headers: member.headers,
          body: JSON.stringify({
            sectionId: null,
            targetKind: 'project',
            targetId: projectId,
            projectId,
            labelSnapshot: 'Secret Bridge'
          })
        })
      ).status
    ).toBe(201);

    expect(
      (
        await req(`/v1/boards/${boardId}/placements`, {
          method: 'POST',
          headers: member.headers,
          body: JSON.stringify({
            sectionId,
            targetKind: 'project',
            targetId: projectId,
            projectId,
            labelSnapshot: 'Secret Bridge'
          })
        })
      ).status
    ).toBe(201);

    const dupInSec = await req(`/v1/boards/${boardId}/placements`, {
      method: 'POST',
      headers: member.headers,
      body: JSON.stringify({
        sectionId,
        targetKind: 'project',
        targetId: projectId,
        projectId,
        labelSnapshot: 'Secret Bridge'
      })
    });
    expect(dupInSec.status).toBe(409);

    // Duplicate Board clones layout/sections/references only (with Copy suffix)
    const dupBoardRes = await req(`/v1/boards/${boardId}/duplicate`, {
      method: 'POST',
      headers: member.headers,
      body: '{}'
    });
    expect(dupBoardRes.status).toBe(201);
    const dupBoard = (await dupBoardRes.json()) as { board: { name: string }; sections: unknown[]; placements: unknown[] };
    expect(dupBoard.board.name).toBe('My References (Copy)');
    expect(dupBoard.sections).toHaveLength(1);
    expect(dupBoard.placements).toHaveLength(2);

    // Pin: rejects a kind it does not take, and a Task this person cannot open. Accepts a Project.
    expect(
      (
        await req('/v1/pins', {
          method: 'POST',
          headers: member.headers,
          body: JSON.stringify({ targetKind: 'member', targetId: crypto.randomUUID(), labelSnapshot: 'No' })
        })
      ).status
    ).toBe(400);
    expect(
      (
        await req('/v1/pins', {
          method: 'POST',
          headers: member.headers,
          body: JSON.stringify({ targetKind: 'task', targetId: crypto.randomUUID(), labelSnapshot: 'No' })
        })
      ).status
    ).toBe(403);

    expect(
      (
        await req('/v1/pins', {
          method: 'POST',
          headers: member.headers,
          body: JSON.stringify({
            targetKind: 'project',
            targetId: projectId,
            projectId,
            labelSnapshot: 'Secret Bridge'
          })
        })
      ).status
    ).toBe(201);

    // Revoke member's access to Secret Bridge:
    // 1. Board retains placement with REDACTED neutral label ('Unavailable item', NO 'Secret Bridge' leak!)
    // 2. Pin is PERMANENTLY REMOVED!
    await db.query(
      `UPDATE project_direct_grants SET is_active = false WHERE project_id = $1 AND membership_id = $2`,
      [projectId, member.membershipId]
    );

    const boardAfterRevoke = (await (await req(`/v1/boards/${boardId}`, { headers: member.headers })).json()) as {
      placements: Array<{ label: string; status: string }>;
    };
    expect(boardAfterRevoke.placements).toHaveLength(2);
    expect(boardAfterRevoke.placements.every((p) => p.status === 'unavailable' && p.label === 'Unavailable item')).toBe(true);
    expect(JSON.stringify(boardAfterRevoke)).not.toContain('Secret Bridge');

    const pinsAfterRevoke = (await (await req('/v1/pins', { headers: member.headers })).json()) as {
      pins: Array<unknown>;
    };
    expect(pinsAfterRevoke.pins).toHaveLength(0);
  });

  it('changes the Progress of a file and the status of a Task from a Board card in the record itself, and only with the right to', async () => {
    const owner = await seedActor({ email: 'owner@prog.test', sub: 'auth0|prog-owner' });
    const editor = await seedActor({ email: 'editor@prog.test', sub: 'auth0|prog-editor', orgId: owner.orgId });
    const viewer = await seedActor({ email: 'viewer@prog.test', sub: 'auth0|prog-viewer', orgId: owner.orgId });
    const projectId = await createProject(owner.headers, 'Harbour House');
    const send = (who: typeof owner, method: string, route: string, body?: unknown) => req(route, { method, headers: who.headers, ...(body ? { body: JSON.stringify(body) } : {}) });
    for (const [who, level] of [[editor, 'edit'], [viewer, 'view']] as const) {
      expect((await send(owner, 'PUT', `/v1/projects/${projectId}/direct-grants/${who.membershipId}`, { level })).status).toBe(200);
    }
    const { connectionId } = await (await send(owner, 'POST', '/v1/sources', { providerKind: 'local_fs', displayName: 'Drawings', providerAccountRef: 'project-folder', deviceId: crypto.randomUUID(), scopeOwnership: 'organisation' })).json<{ connectionId: string }>();
    const { physicalIdentityId } = await (await send(owner, 'POST', '/v1/sources/identities', { providerKind: 'local_fs', lastVerifiedName: 'Plan.dwg' })).json<{ physicalIdentityId: string }>();
    const { inclusionId } = await (await send(owner, 'POST', '/v1/sources/inclusions', { connectionId, projectId, sectionScope: 'work_space', physicalIdentityId, isFolderRoot: false, relativePath: 'Plan.dwg' })).json<{ inclusionId: string }>();
    // Several earlier edits, so the revision of the row and those of its fields differ.
    for (const description of ['Ground', 'Floor', 'Ground floor']) expect((await send(owner, 'PATCH', `/v1/sources/inclusions/${inclusionId}/metadata`, { description })).status).toBe(200);
    const made = await send(owner, 'POST', '/v1/tasks', { title: 'Send plan', projectId, idempotencyKey: crypto.randomUUID() });
    expect(made.status).toBe(201);
    const taskId = (await made.json<{ task: { id: string } }>()).task.id;

    const cards = async (who: typeof owner) => {
      const { board } = await (await send(who, 'POST', '/v1/boards', { name: 'Review', layout: 'stacked' })).json<{ board: { id: string } }>();
      const place = async (targetKind: string, targetId: string) => {
        const placed = await send(who, 'POST', `/v1/boards/${board.id}/placements`, { sectionId: null, targetKind, targetId, projectId, labelSnapshot: 'Card' });
        expect(placed.status).toBe(201);
        return `/v1/boards/${board.id}/placements/${(await placed.json<{ id: string }>()).id}/progress`;
      };
      return { file: await place('work_space_file', inclusionId), task: await place('task', taskId) };
    };
    const now = async () => {
      const { entries } = await (await send(owner, 'GET', `/v1/sources/projects/${projectId}/work-space`)).json<{ entries: Array<{ contextMetadata: { progress: string | null; description: string | null; fieldRevisions: Record<string, number> } }> }>();
      const { task } = await (await send(owner, 'GET', `/v1/tasks/${taskId}`)).json<{ task: { status: string } }>();
      return { ...entries[0]!.contextMetadata, task: task.status };
    };
    const editing = await cards(editor), viewing = await cards(viewer);
    const before = await now();

    const saved = await send(editor, 'PATCH', editing.file, { value: 'Nearly Complete' });
    expect(saved.status).toBe(200);
    expect(await saved.json()).toMatchObject({ targetKind: 'work_space_file', targetId: inclusionId, projectId, progress: 'Nearly Complete' });
    expect((await send(editor, 'PATCH', editing.task, { value: 'in_progress' })).status).toBe(200);
    const after = await now();
    expect(after).toMatchObject({ progress: 'Nearly Complete', description: 'Ground floor', task: 'in_progress' });
    // The revision moves on, so someone who still has the old value open gets a conflict and overwrites nothing.
    expect(after.fieldRevisions.progress).toBeGreaterThan(before.fieldRevisions.progress!);
    expect((await send(owner, 'PATCH', `/v1/sources/inclusions/${inclusionId}/metadata`, { progress: 'Complete', baseFieldRevisions: before.fieldRevisions })).status).toBe(409);
    expect((await send(editor, 'PATCH', editing.task, { value: 'to_do' })).status).toBe(200);
    expect((await now()).task).toBe('open');

    // Refused: a person who may only view, a value that does not exist, someone else's Board, an archived Project.
    expect((await send(viewer, 'PATCH', viewing.file, { value: 'Complete' })).status).toBe(403);
    expect((await send(viewer, 'PATCH', viewing.task, { value: 'completed' })).status).toBe(403);
    expect((await send(editor, 'PATCH', editing.file, { value: 'Done' })).status).toBe(422);
    expect((await send(viewer, 'PATCH', editing.file, { value: 'Complete' })).status).toBe(404);
    await db.query(`UPDATE projects SET lifecycle = 'archived' WHERE id = $1`, [projectId]);
    expect((await send(editor, 'PATCH', editing.file, { value: 'Complete' })).status).toBe(403);
    expect((await send(editor, 'PATCH', editing.task, { value: 'completed' })).status).toBe(403);
    expect(await now()).toMatchObject({ progress: 'Nearly Complete', task: 'open' });
  });

  it('supports Quick Access pin ordering, duplicate prevention, live rename sync, trash/restore non-restoration, legacy pin migration, account isolation, and restricted read-only enforcement', async () => {
    const owner = await seedActor({ email: 'qa-owner@p16.test', sub: 'auth0|qa-owner' });
    const member = await seedActor({ email: 'qa-member@p16.test', sub: 'auth0|qa-member', orgId: owner.orgId });

    const projA = await createProject(owner.headers, 'Pavilion Alpha');
    const projB = await createProject(owner.headers, 'Tower Beta');
    await req(`/v1/projects/${projA}/direct-grants/${member.membershipId}`, {
      method: 'PUT',
      headers: owner.headers,
      body: JSON.stringify({ level: 'view' })
    });

    // Pin projA then projB -> newest (projB) appears at top
    const pinARes = await req('/v1/pins', {
      method: 'POST',
      headers: owner.headers,
      body: JSON.stringify({ targetKind: 'project', targetId: projA, projectId: projA, labelSnapshot: 'Pavilion Alpha' })
    });
    expect(pinARes.status).toBe(201);
    const pinAId = ((await pinARes.json()) as { id: string }).id;

    const pinBRes = await req('/v1/pins', {
      method: 'POST',
      headers: owner.headers,
      body: JSON.stringify({ targetKind: 'project', targetId: projB, projectId: projB, labelSnapshot: 'Tower Beta' })
    });
    expect(pinBRes.status).toBe(201);
    const pinBId = ((await pinBRes.json()) as { id: string }).id;

    // Duplicate pin prevention
    const dupPin = await req('/v1/pins', {
      method: 'POST',
      headers: owner.headers,
      body: JSON.stringify({ targetKind: 'project', targetId: projA, projectId: projA, labelSnapshot: 'Pavilion Alpha' })
    });
    expect(dupPin.status).toBe(201);
    expect(((await dupPin.json()) as { duplicate?: boolean }).duplicate).toBe(true);

    // Verify order: projB first, projA second
    const list1 = (await (await req('/v1/pins', { headers: owner.headers })).json()) as {
      pins: Array<{ id: string; targetId: string; label: string }>;
    };
    expect(list1.pins.map((p) => p.targetId)).toEqual([projB, projA]);

    // Account isolation: member has empty Quick Access
    const memberList = (await (await req('/v1/pins', { headers: member.headers })).json()) as {
      pins: Array<unknown>;
    };
    expect(memberList.pins).toHaveLength(0);

    // Reorder: move projA above projB and verify persistence
    const reorderRes = await req('/v1/pins/reorder', {
      method: 'POST',
      headers: owner.headers,
      body: JSON.stringify({ pinIds: [pinAId, pinBId] })
    });
    expect(reorderRes.status).toBe(201);
    const list2 = (await (await req('/v1/pins', { headers: owner.headers })).json()) as {
      pins: Array<{ id: string; targetId: string; label: string }>;
    };
    expect(list2.pins.map((p) => p.targetId)).toEqual([projA, projB]);

    // Live rename sync: renaming Pavilion Alpha updates Quick Access label automatically
    await db.query(`UPDATE projects SET name = 'Pavilion Alpha Renamed' WHERE id = $1`, [projA]);
    const listRenamed = (await (await req('/v1/pins', { headers: owner.headers })).json()) as {
      pins: Array<{ id: string; targetId: string; label: string }>;
    };
    expect(listRenamed.pins[0]?.label).toBe('Pavilion Alpha Renamed');

    // Legacy source_inclusion pin migrates seamlessly into Quick Access list
    const legacyTargetId = crypto.randomUUID();
    await db.query(
      `INSERT INTO user_pins (id, org_id, owner_account_id, target_kind, target_id, project_id, label_snapshot, sort_order)
       VALUES ($1, $2, $3, 'source_inclusion', $4, $5, 'Legacy Plan.dwg', 99)`,
      [crypto.randomUUID(), owner.orgId, owner.accountId, legacyTargetId, projA]
    );
    const listWithLegacy = (await (await req('/v1/pins', { headers: owner.headers })).json()) as {
      pins: Array<{ targetId: string; label: string }>;
    };
    expect(listWithLegacy.pins.some((p) => p.targetId === legacyTargetId && p.label === 'Legacy Plan.dwg')).toBe(true);

    // Trash & restore projB -> pin permanently removed and NOT restored when project is restored
    await db.query(`UPDATE projects SET lifecycle = 'trashed' WHERE id = $1`, [projB]);
    const listAfterTrash = (await (await req('/v1/pins', { headers: owner.headers })).json()) as {
      pins: Array<{ targetId: string }>;
    };
    expect(listAfterTrash.pins.some((p) => p.targetId === projB)).toBe(false);

    await db.query(`UPDATE projects SET lifecycle = 'active' WHERE id = $1`, [projB]);
    const listAfterRestore = (await (await req('/v1/pins', { headers: owner.headers })).json()) as {
      pins: Array<{ targetId: string }>;
    };
    expect(listAfterRestore.pins.some((p) => p.targetId === projB)).toBe(false);

    // Access control: rejects ineligible kinds, nonexistent source inclusions, and ungranted cross-project pin attempts
    expect(
      (
        await req('/v1/pins', {
          method: 'POST',
          headers: owner.headers,
          body: JSON.stringify({ targetKind: 'board', targetId: crypto.randomUUID(), labelSnapshot: 'No' })
        })
      ).status
    ).toBe(403);
    expect(
      (
        await req('/v1/pins', {
          method: 'POST',
          headers: member.headers,
          body: JSON.stringify({ targetKind: 'project', targetId: projB, projectId: projB, labelSnapshot: 'No Access' })
        })
      ).status
    ).toBe(403);
    expect(
      (
        await req('/v1/pins', {
          method: 'POST',
          headers: member.headers,
          body: JSON.stringify({ targetKind: 'work_space_file', targetId: projB, projectId: null, labelSnapshot: 'Spoof' })
        })
      ).status
    ).toBe(403);
    expect(
      (
        await req('/v1/pins', {
          method: 'POST',
          headers: owner.headers,
          body: JSON.stringify({
            targetKind: 'work_space_file',
            targetId: crypto.randomUUID(),
            projectId: projA,
            labelSnapshot: 'Missing'
          })
        })
      ).status
    ).toBe(403);

    // Restricted mode: allows reading existing pins, blocks pin / unpin / reorder writes (403)
    await db.query(`UPDATE organisations SET lifecycle = 'restricted' WHERE id = $1`, [owner.orgId]);
    expect((await req('/v1/pins', { headers: owner.headers })).status).toBe(200);
    expect(
      (
        await req('/v1/pins', {
          method: 'POST',
          headers: owner.headers,
          body: JSON.stringify({ targetKind: 'project', targetId: projB, projectId: projB, labelSnapshot: 'Tower Beta' })
        })
      ).status
    ).toBe(403);
    expect(
      (
        await req('/v1/pins/reorder', {
          method: 'POST',
          headers: owner.headers,
          body: JSON.stringify({ pinIds: [pinAId] })
        })
      ).status
    ).toBe(403);
    expect((await req(`/v1/pins/${pinAId}`, { method: 'DELETE', headers: owner.headers })).status).toBe(403);
  });
});
