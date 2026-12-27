import { INestApplication } from '@nestjs/common';
import crypto from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { DatabaseService, TestHmacIdentityAdapter, createConfiguredNestApp } from '@cwos/api';
import { invokeNestHttp } from './http-harness';

describe('Visual Boards (Milanote-style Infinite Canvas) API Integration', () => {
  let app: INestApplication;
  let db: DatabaseService;
  const authAdapter = new TestHmacIdentityAdapter('visual-boards-integration-secret-32c!!');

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
        board_templates,
        board_comments,
        board_shares,
        board_connectors,
        board_canvas_items,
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
        body: JSON.stringify({ displayName: 'Visual Studio' })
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

  it('migrates legacy Phase 16 Boards to canvas Columns, supports nested boards & cycle guard, synced notes, connectors, explicit sharing, source redaction, comments, templates, and search', async () => {
    const owner = await seedActor({ email: 'lead@vstudio.test', sub: 'auth0|vb-owner' });
    const colleague = await seedActor({ email: 'arch@vstudio.test', sub: 'auth0|vb-colleague', orgId: owner.orgId });

    // Create a project that only owner has access to
    const pRes = await req('/v1/projects', {
      method: 'POST',
      headers: owner.headers,
      body: JSON.stringify({ name: 'Confidential Villa', idempotencyKey: crypto.randomUUID() })
    });
    const secretProjectId = ((await pRes.json()) as { projectId?: string; id?: string }).projectId!;

    // 1. Legacy Phase 16 Board with Section + Placement -> auto-migrates on workspace load!
    const bRes = await req('/v1/boards', {
      method: 'POST',
      headers: owner.headers,
      body: JSON.stringify({ name: 'Legacy Moodboard', layout: 'stacked' })
    });
    const legacyBoardId = ((await bRes.json()) as { board: { id: string } }).board.id;
    const secRes = await req(`/v1/boards/${legacyBoardId}/sections`, {
      method: 'POST',
      headers: owner.headers,
      body: JSON.stringify({ name: 'Site Studies' })
    });
    const secId = ((await secRes.json()) as { id: string }).id;
    await req(`/v1/boards/${legacyBoardId}/placements`, {
      method: 'POST',
      headers: owner.headers,
      body: JSON.stringify({
        sectionId: secId,
        targetKind: 'project',
        targetId: secretProjectId,
        projectId: secretProjectId,
        labelSnapshot: 'Confidential Villa'
      })
    });

    const migratedWs = (await (await req(`/v1/visual-boards/${legacyBoardId}/workspace`, { headers: owner.headers })).json()) as {
      items: Array<{ id: string; kind: string; parentColumnId: string | null; payload: Record<string, unknown> }>;
    };
    expect(migratedWs.items.some((i) => i.kind === 'column' && i.payload.title === 'Site Studies')).toBe(true);
    expect(migratedWs.items.some((i) => i.kind === 'cwos_record' && i.parentColumnId !== null)).toBe(true);

    // 2. Private-by-default: colleague gets 403 before explicit sharing!
    expect((await req(`/v1/visual-boards/${legacyBoardId}/workspace`, { headers: colleague.headers })).status).toBe(403);

    // 3. Nested Board + Breadcrumbs + Cycle prevention
    const nestedRes = await req(`/v1/visual-boards/${legacyBoardId}/items`, {
      method: 'POST',
      headers: owner.headers,
      body: JSON.stringify({ kind: 'nested_board', x: 500, y: 80, width: 240, payload: { title: 'Interior Finishes' } })
    });
    expect(nestedRes.status).toBe(201);
    const childBoardId = ((await nestedRes.json()) as { linkedBoardId: string }).linkedBoardId;
    expect(childBoardId).toBeTruthy();

    const childWs = (await (await req(`/v1/visual-boards/${childBoardId}/workspace`, { headers: owner.headers })).json()) as {
      breadcrumbs: Array<{ id: string; name: string }>;
    };
    expect(childWs.breadcrumbs.map((b) => b.name)).toEqual(['Legacy Moodboard', 'Interior Finishes']);

    // Attempting to nest parent inside child must fail with 409!
    const cycleRes = await req(`/v1/visual-boards/${legacyBoardId}/meta`, {
      method: 'PATCH',
      headers: owner.headers,
      body: JSON.stringify({ parentBoardId: childBoardId })
    });
    expect(cycleRes.status).toBe(409);

    // 4. Synced Notes propagation
    const syncGroupId = crypto.randomUUID();
    const noteA = (await (
      await req(`/v1/visual-boards/${legacyBoardId}/items`, {
        method: 'POST',
        headers: owner.headers,
        body: JSON.stringify({ kind: 'note', x: 80, y: 360, syncedNoteGroupId: syncGroupId, payload: { title: 'Sync', content: 'v1' } })
      })
    ).json()) as { id: string };
    const noteB = (await (
      await req(`/v1/visual-boards/${childBoardId}/items`, {
        method: 'POST',
        headers: owner.headers,
        body: JSON.stringify({ kind: 'note', x: 80, y: 120, syncedNoteGroupId: syncGroupId, payload: { title: 'Sync', content: 'v1' } })
      })
    ).json()) as { id: string };
    await req(`/v1/visual-boards/${legacyBoardId}/items/${noteA.id}`, {
      method: 'PATCH',
      headers: owner.headers,
      body: JSON.stringify({ payload: { content: 'v2 updated everywhere' } })
    });
    const childAfterSync = (await (await req(`/v1/visual-boards/${childBoardId}/workspace`, { headers: owner.headers })).json()) as {
      items: Array<{ id: string; payload: { content?: string } }>;
    };
    expect(childAfterSync.items.find((i) => i.id === noteB.id)?.payload.content).toBe('v2 updated everywhere');

    // The list says whose Board it is, to those it is shared with and to nobody else.
    await db.query(`UPDATE accounts SET display_name = 'Lena Lead' WHERE id = $1`, [owner.accountId]);
    const listOf = async (actor: typeof owner) => ((await (await req('/v1/visual-boards', { headers: actor.headers })).json()) as { boards: Array<{ id: string; sharedBy: string | null }> }).boards;
    expect(await listOf(colleague)).toEqual([]);

    // 5. Explicit Sharing (comment access): colleague can view + comment, CANNOT edit, and Confidential Villa is REDACTED!
    await req(`/v1/visual-boards/${legacyBoardId}/shares`, {
      method: 'POST',
      headers: owner.headers,
      body: JSON.stringify({ accountId: colleague.accountId, accessLevel: 'comment' })
    });
    const sharedWs = (await (await req(`/v1/visual-boards/${legacyBoardId}/workspace`, { headers: colleague.headers })).json()) as {
      board: { accessLevel: string };
      items: Array<{ kind: string; sourceStatus?: string; payload: { label?: string } }>;
    };
    expect(sharedWs.board.accessLevel).toBe('comment');
    expect((await listOf(colleague)).map((b) => [b.id, b.sharedBy])).toEqual([[legacyBoardId, 'Lena Lead']]);
    expect((await listOf(owner)).every((b) => b.sharedBy === null)).toBe(true);
    const redactedCard = sharedWs.items.find((i) => i.kind === 'cwos_record');
    expect(redactedCard?.sourceStatus).toBe('unavailable');
    expect(redactedCard?.payload.label).toBe('Unavailable item');
    expect(JSON.stringify(sharedWs)).not.toContain('Confidential Villa');

    // Commenter cannot edit canvas items (403), CAN post comment & reaction (201)
    expect(
      (
        await req(`/v1/visual-boards/${legacyBoardId}/items`, {
          method: 'POST',
          headers: colleague.headers,
          body: JSON.stringify({ kind: 'sticky_note', x: 10, y: 10, payload: { text: 'Blocked' } })
        })
      ).status
    ).toBe(403);
    const commentRes = await req(`/v1/visual-boards/${legacyBoardId}/comments`, {
      method: 'POST',
      headers: colleague.headers,
      body: JSON.stringify({ body: 'Love the daylight study!' })
    });
    expect(commentRes.status).toBe(201);

    // 6. Templates (12 built-in + instantiate + save custom template stripping protected refs)
    const tplRes = (await (await req('/v1/visual-boards/templates', { headers: owner.headers })).json()) as {
      templates: Array<{ id: string }>;
    };
    expect(tplRes.templates.length).toBeGreaterThanOrEqual(12);

    const instRes = await req('/v1/visual-boards/templates/instantiate', {
      method: 'POST',
      headers: owner.headers,
      body: JSON.stringify({ templateId: 'tpl-arch-concept', name: 'Harbor Concept' })
    });
    expect(instRes.status).toBe(201);
    const instWs = (await instRes.json()) as { board: { id: string; name: string }; items: unknown[]; connectors: unknown[] };
    expect(instWs.board.name).toBe('Harbor Concept');
    expect(instWs.items.length).toBeGreaterThanOrEqual(5);
    expect(instWs.connectors.length).toBe(1);

    // 7. Board search finds owner's board, remains private from colleague
    const ownerSearch = (await (await req('/v1/visual-boards/search?q=Travertine', { headers: owner.headers })).json()) as {
      results: Array<{ boardName: string }>;
    };
    expect(ownerSearch.results.some((r) => r.boardName === 'Harbor Concept')).toBe(true);
    const colSearch = (await (await req('/v1/visual-boards/search?q=Travertine', { headers: colleague.headers })).json()) as {
      results: Array<unknown>;
    };
    expect(colSearch.results).toHaveLength(0);
  });

  it('gives a small picture of each Board: every item is a box, and what points elsewhere is a plain one without kind or name (UX-130)', async () => {
    const owner = await seedActor({ email: 'picture@vstudio.test', sub: 'auth0|vb-picture' });
    const send = (url: string, body: unknown) => req(url, { method: 'POST', headers: owner.headers, body: JSON.stringify(body) });
    const { board } = (await (await send('/v1/boards', { name: 'Study' })).json()) as { board: { id: string } };
    const add = async (item: Record<string, unknown>) => expect((await send(`/v1/visual-boards/${board.id}/items`, { x: 10, y: 20, width: 200, ...item })).status).toBeLessThan(300);
    await add({ kind: 'sticky_note', payload: { text: 'secret fee', color: '#FFF4C4' } });
    await add({ kind: 'shape', x: 300, height: 90, payload: { label: 'Zone', fillColor: 'url(https://evil.test)' } });
    await add({ kind: 'file_ref', payload: { fileName: 'Confidential.dwg', sourcePath: 'x' } });
    await add({ kind: 'nested_board', payload: { title: 'Hidden board' } });
    const res = await req('/v1/visual-boards', { headers: owner.headers });
    const list = await res.json();
    const text = JSON.stringify(list);
    const { boards } = list as { boards: Array<{ id: string; preview: Array<Record<string, unknown>> }> };
    const preview = boards.find((b) => b.id === board.id)!.preview;
    expect(preview).toEqual([
      { kind: 'sticky_note', x: 10, y: 20, width: 200, height: expect.any(Number), color: '#FFF4C4' },
      { kind: 'shape', x: 300, y: 20, width: 200, height: 90, color: null },
      { kind: 'shape', x: 10, y: 20, width: 200, height: expect.any(Number), color: null },
      { kind: 'shape', x: 10, y: 20, width: 200, height: expect.any(Number), color: null }
    ]);
    expect(text).not.toMatch(/secret fee|Confidential|evil/);
    // The Board inside is this person's own, so it is in the list. The picture still does not say what it is.
    expect(JSON.stringify(preview)).not.toMatch(/Hidden board|file_ref|nested_board/);
  });

  it('shows the Progress of files and the status of Tasks on a shared Board to each reader by their own access', async () => {
    const owner = await seedActor({ email: 'owner@prog.test', sub: 'auth0|vp-owner' });
    const viewer = await seedActor({ email: 'viewer@prog.test', sub: 'auth0|vp-viewer', orgId: owner.orgId });
    const outsider = await seedActor({ email: 'outsider@prog.test', sub: 'auth0|vp-outsider', orgId: owner.orgId });
    const send = async <T = Record<string, never>>(who: typeof owner, method: string, route: string, body?: unknown, status = method === 'POST' ? 201 : 200) => {
      const res = await req(route, { method, headers: who.headers, ...(body ? { body: JSON.stringify(body) } : {}) });
      expect(res.status, `${method} ${route}`).toBe(status);
      return res.json<T>();
    };
    const { projectId } = await send<{ projectId: string }>(owner, 'POST', '/v1/projects', { name: 'Harbour House', idempotencyKey: crypto.randomUUID() });
    await send(owner, 'PUT', `/v1/projects/${projectId}/direct-grants/${viewer.membershipId}`, { level: 'view' });
    const file = async (scope: 'work_space' | 'personal_workspace', name: string) => {
      const { connectionId } = await send<{ connectionId: string }>(owner, 'POST', '/v1/sources', { providerKind: 'local_fs', displayName: name, providerAccountRef: 'project-folder', deviceId: crypto.randomUUID(), scopeOwnership: scope === 'work_space' ? 'organisation' : 'personal' });
      const { physicalIdentityId } = await send<{ physicalIdentityId: string }>(owner, 'POST', '/v1/sources/identities', { providerKind: 'local_fs', lastVerifiedName: name });
      const { inclusionId } = await send<{ inclusionId: string }>(owner, 'POST', '/v1/sources/inclusions', { connectionId, ...(scope === 'work_space' ? { projectId } : {}), sectionScope: scope, physicalIdentityId, isFolderRoot: false, relativePath: name });
      await send(owner, 'PATCH', `/v1/sources/inclusions/${inclusionId}/metadata`, { progress: 'In Progress' });
      return inclusionId;
    };
    const plan = await file('work_space', 'Plan.dwg'), mine = await file('personal_workspace', 'My notes.txt');
    const { task } = await send<{ task: { id: string } }>(owner, 'POST', '/v1/tasks', { title: 'Send plan', projectId, idempotencyKey: crypto.randomUUID() });
    const { task: own } = await send<{ task: { id: string } }>(owner, 'POST', '/v1/tasks', { title: 'Call home', idempotencyKey: crypto.randomUUID() });
    const { board } = await send<{ board: { id: string } }>(owner, 'POST', '/v1/boards', { name: 'Review', layout: 'stacked' });
    type Card = { sourceTargetId: string; sourceStatus: string; recordProgress?: { value: string | null; options: string[]; fieldRevisions: Record<string, number> } };
    for (const [sourceTargetKind, sourceTargetId, sourceProjectId] of [['work_space_file', plan, projectId], ['work_space_file', mine, null], ['task', task.id, projectId], ['task', own.id, null], ['project', projectId, projectId]] as const) {
      const made = await send<Card>(owner, 'POST', `/v1/visual-boards/${board.id}/items`, { kind: 'cwos_record', x: 0, y: 0, width: 260, sourceTargetKind, sourceTargetId, sourceProjectId, payload: { label: 'Card' } });
      expect(Boolean(made.recordProgress)).toBe(sourceTargetKind !== 'project');
    }
    for (const who of [viewer, outsider]) await send(owner, 'POST', `/v1/visual-boards/${board.id}/shares`, { accountId: who.accountId, accessLevel: 'edit' });
    const cards = async (who: typeof owner) => new Map((await send<{ items: Card[] }>(who, 'GET', `/v1/visual-boards/${board.id}/workspace`)).items.map((one) => [one.sourceTargetId, one]));

    const all = await cards(owner);
    expect(all.get(plan)!.recordProgress).toMatchObject({ value: 'In Progress', options: ['Not Started', 'In Progress', 'Nearly Complete', 'Complete'] });
    expect(all.get(mine)!.recordProgress).toMatchObject({ value: 'In Progress' });
    expect(all.get(task.id)!.recordProgress).toMatchObject({ value: 'open', options: ['open', 'in_progress', 'completed', 'cancelled'] });
    expect(all.get(projectId)!.recordProgress).toBeUndefined();

    // Edit access to the Board gives no right to change a record, and nothing personal shows.
    const seen = await cards(viewer);
    expect(seen.get(plan)!.recordProgress).toMatchObject({ value: 'In Progress', options: [] });
    expect(seen.get(task.id)!.recordProgress).toMatchObject({ value: 'open', options: [] });
    expect(seen.get(mine)!.recordProgress).toBeUndefined();
    expect(seen.get(own.id)!.recordProgress).toBeUndefined();
    const hidden = await cards(outsider);
    for (const id of [plan, mine, task.id, own.id]) expect(hidden.get(id)!.recordProgress).toBeUndefined();

    // The card reads the record, so a change made anywhere shows here, and a removed file shows none.
    await send(owner, 'PATCH', `/v1/sources/inclusions/${plan}/metadata`, { progress: 'Complete' });
    expect((await cards(viewer)).get(plan)!.recordProgress!.value).toBe('Complete');
    await send(owner, 'DELETE', `/v1/sources/inclusions/${plan}`);
    expect((await cards(owner)).get(plan)!.recordProgress).toBeUndefined();
  });
});
