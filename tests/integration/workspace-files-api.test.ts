import { INestApplication } from '@nestjs/common';
import crypto from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { DatabaseService, TestHmacIdentityAdapter, createConfiguredNestApp } from '@cwos/api';
import { invokeNestHttp } from './http-harness';

type Call = (method: string, route: string, body?: unknown) => ReturnType<typeof invokeNestHttp>;
interface Listed { entries: Array<{ primaryInclusionId: string; displayName: string; relativePath: string; connectionDisplayName: string; storageLocationLabel: string | null; pinned: boolean; contextMetadata: { description: string | null; stage: string | null } }> }

describe('Workspace files outside Projects and Add to Projects', () => {
  let app: INestApplication;
  let db: DatabaseService;
  const adapter = new TestHmacIdentityAdapter('workspace-files-secret-min-32-chars!!');
  let owner: { call: Call; accountId: string }, writer: typeof owner, reader: typeof owner;
  let orgId = '', projectId = '', closedId = '';

  const person = async (name: string, role?: 'member') => {
    const accountId = crypto.randomUUID(), email = `${name}.ws@studio.test`, providerSubject = `auth0|${name}-ws`;
    await db.query(`INSERT INTO accounts (id, canonical_email, email_verified_at, display_name) VALUES ($1, $2, now(), $3)`, [accountId, email, name]);
    await db.query(`INSERT INTO auth_identities (account_id, issuer, provider_subject) VALUES ($1, 'auth0', $2)`, [accountId, providerSubject]);
    if (role) await db.query(`INSERT INTO memberships (org_id, account_id, role, state, activation_generation) VALUES ($1, $2, $3, 'active', 1)`, [orgId, accountId, role]);
    const token = adapter.signToken({ issuer: 'auth0', providerSubject, email, emailVerified: true });
    const call: Call = (method, route, body) => invokeNestHttp(app, route, { method, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, ...(body ? { body: JSON.stringify(body) } : {}) });
    return { call, accountId };
  };
  /** A registered folder "Private Clients" with a sub folder and files, in one person's Workspace. */
  const workspaceOf = async ({ call }: { call: Call }) => {
    const { connectionId } = await (await call('POST', '/v1/sources', { providerKind: 'local_fs', displayName: 'Private Clients', providerAccountRef: 'project-folder', deviceId: crypto.randomUUID(), scopeOwnership: 'personal' })).json<{ connectionId: string }>();
    const ids: Record<string, string> = {};
    for (const [path, isDirectory] of [['', true], ['Villa', true], ['Villa/Plan.dwg', false], ['Villa/Old', true], ['Villa/Old/Sketch.pdf', false], ['Budget.xlsx', false]] as const) {
      const name = path.split('/').at(-1) || 'Private Clients';
      const { physicalIdentityId } = await (await call('POST', '/v1/sources/identities', { providerKind: 'local_fs', lastVerifiedName: name, isDirectory })).json<{ physicalIdentityId: string }>();
      const made = await call('POST', '/v1/sources/inclusions', { connectionId, sectionScope: 'personal_workspace', physicalIdentityId, isFolderRoot: !path, isDirectory, relativePath: path, parentRelativePath: path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : '', displayNameSnapshot: name });
      expect(made.status).toBe(201);
      ids[path] = (await made.json<{ inclusionId: string }>()).inclusionId;
    }
    return { connectionId, ids };
  };
  const files = async (call: Call, route: string) => (await (await call('GET', route)).json<Listed>()).entries;

  beforeAll(async () => {
    db = new DatabaseService();
    await db.init();
    app = await createConfiguredNestApp({ identityAdapter: adapter, databaseService: db });
    await app.init();
    owner = await person('owner');
    orgId = (await (await owner.call('POST', '/v1/orgs', { displayName: 'Workspace Studio' })).json<{ orgId: string }>()).orgId;
    writer = await person('writer', 'member');
    reader = await person('reader', 'member');
    const make = async (name: string) => (await (await owner.call('POST', '/v1/projects', { idempotencyKey: crypto.randomUUID(), name })).json<{ projectId: string }>()).projectId;
    projectId = await make('Hill View Villa');
    closedId = await make('Closed Project');
    for (const [who, access] of [[writer, 'edit'], [reader, 'view']] as const) {
      await db.query(`INSERT INTO project_direct_grants (org_id, project_id, membership_id, member_generation, level)
        SELECT $1, $2, m.id, m.activation_generation, $4 FROM memberships m WHERE m.org_id = $1 AND m.account_id = $3`, [orgId, projectId, who.accountId, access]);
    }
  });
  afterAll(async () => { await app.close(); });

  it('shows Workspace files to nobody but the person who registered them, not even an Owner', async () => {
    const { connectionId, ids } = await workspaceOf(writer);
    expect((await files(writer.call, '/v1/sources/personal')).map((e) => e.displayName).sort()).toEqual(['Budget.xlsx', 'Old', 'Plan.dwg', 'Private Clients', 'Sketch.pdf', 'Villa']);
    for (const other of [owner, reader]) {
      expect(await files(other.call, '/v1/sources/personal')).toEqual([]);
      expect((await other.call('PATCH', `/v1/sources/inclusions/${ids['Budget.xlsx']}/metadata`, { description: 'x' })).status).toBe(404);
      expect((await other.call('PATCH', `/v1/sources/inclusions/${ids['Budget.xlsx']}/visibility`, { hiddenFromSection: true })).status).toBe(404);
      expect((await other.call('DELETE', `/v1/sources/inclusions/${ids['Budget.xlsx']}`)).status).toBe(404);
      expect((await other.call('POST', `/v1/sources/connections/${connectionId}/disconnect`, { confirmDisconnect: true })).status).toBe(404);
      expect((await other.call('POST', `/v1/sources/inclusions/${ids['Budget.xlsx']}/add-to-project`, { projectId })).status).toBe(404);
      // A Pin must not tell that the file exists, nor its name.
      const pin = await other.call('POST', '/v1/pins', { targetKind: 'work_space_file', targetId: ids['Budget.xlsx'], labelSnapshot: 'guess' });
      expect(pin.status).toBe(403);
      expect(JSON.stringify(await pin.json())).not.toContain('Budget');
    }
    const found = JSON.stringify(await (await owner.call('POST', '/v1/search', { query: 'Budget' })).json());
    expect(found).not.toContain('Budget.xlsx');
    expect((await files(writer.call, '/v1/sources/personal')).length).toBe(6);
  });

  it('pins a Workspace file for its owner and drops the Pin once it is removed', async () => {
    const { ids } = await workspaceOf(writer);
    expect((await writer.call('POST', '/v1/pins', { targetKind: 'work_space_folder', targetId: ids['Villa'], labelSnapshot: 'Villa' })).status).toBe(201);
    const { pins } = await (await writer.call('GET', '/v1/pins')).json<{ pins: Array<Record<string, unknown>> }>();
    expect(pins).toMatchObject([{ label: 'Villa', targetKind: 'work_space_folder', sectionScope: 'personal_workspace', isFolder: true, projectId: null }]);
    expect((await (await owner.call('GET', '/v1/pins')).json<{ pins: unknown[] }>()).pins).toEqual([]);
  });

  it('adds a folder to a Project once, with its hierarchy, and keeps the personal place and notes private', async () => {
    const { ids } = await workspaceOf(writer);
    expect((await writer.call('PATCH', `/v1/sources/inclusions/${ids['Villa/Plan.dwg']}/metadata`, { description: 'private remark' })).status).toBe(200);
    expect((await writer.call('PATCH', `/v1/sources/inclusions/${ids['Villa/Old/Sketch.pdf']}/visibility`, { hiddenFromSection: true })).status).toBe(200);
    const first = await writer.call('POST', `/v1/sources/inclusions/${ids['Villa']}/add-to-project`, { projectId });
    expect(first.status).toBe(201);
    const added = await first.json<{ status: string; inclusionId: string; connectionId: string }>();
    expect(added.status).toBe('added');
    expect(await (await writer.call('POST', `/v1/sources/inclusions/${ids['Villa']}/add-to-project`, { projectId })).json()).toMatchObject({ status: 'already', inclusionId: added.inclusionId });

    const shown = await files(reader.call, `/v1/sources/projects/${projectId}/work-space?includeHidden=true`);
    expect(shown.map((e) => e.relativePath).sort()).toEqual(['', 'Old', 'Plan.dwg']);
    const everything = JSON.stringify(shown);
    expect(everything).not.toContain('Private Clients');
    expect(everything).not.toContain('private remark');
    expect(everything).not.toContain('Sketch');
    // The original registration is untouched, and taking the folder out of the Project never touches it either.
    expect((await writer.call('POST', `/v1/sources/connections/${added.connectionId}/disconnect`, { confirmDisconnect: true })).status).toBe(201);
    expect(await files(reader.call, `/v1/sources/projects/${projectId}/work-space`)).toEqual([]);
    expect((await files(writer.call, '/v1/sources/personal')).some((e) => e.primaryInclusionId === ids['Villa'])).toBe(true);
  });

  it('refuses a Project the person cannot add to, and a file they may only see', async () => {
    const mine = await workspaceOf(reader);
    const refused = await reader.call('POST', `/v1/sources/inclusions/${mine.ids['Budget.xlsx']}/add-to-project`, { projectId });
    expect(refused.status).toBe(403);
    expect(JSON.stringify(await refused.json())).toContain('You do not have permission to add files here.');
    expect((await reader.call('POST', `/v1/sources/inclusions/${mine.ids['Budget.xlsx']}/add-to-project`, { projectId: closedId })).status).toBeGreaterThanOrEqual(403);

    const { ids } = await workspaceOf(writer);
    const inProject = await (await writer.call('POST', `/v1/sources/inclusions/${ids['Budget.xlsx']}/add-to-project`, { projectId })).json<{ inclusionId: string; connectionId: string }>();
    // The reader sees the file in the Project, and still cannot pass it on.
    await db.query(`INSERT INTO project_direct_grants (org_id, project_id, membership_id, member_generation, level)
      SELECT $1, $2, m.id, m.activation_generation, 'edit' FROM memberships m WHERE m.org_id = $1 AND m.account_id = $3`, [orgId, closedId, reader.accountId]);
    expect((await reader.call('POST', `/v1/sources/inclusions/${inProject.inclusionId}/add-to-project`, { projectId: closedId })).status).toBe(403);
    expect((await reader.call('POST', `/v1/sources/connections/${inProject.connectionId}/disconnect`, { confirmDisconnect: true })).status).toBe(403);
    expect(await files(owner.call, `/v1/sources/projects/${closedId}/work-space`)).toEqual([]);
  });

  it('pins Tasks, Notes, Boards and Meetings only while the person can open them', async () => {
    const boardId = crypto.randomUUID();
    await db.query(`INSERT INTO private_boards (id, org_id, owner_account_id, name) VALUES ($1, $2, $3, 'Owner board')`, [boardId, orgId, owner.accountId]);
    expect((await owner.call('POST', '/v1/pins', { targetKind: 'board', targetId: boardId, labelSnapshot: 'x' })).status).toBe(201);
    expect((await writer.call('POST', '/v1/pins', { targetKind: 'board', targetId: boardId, labelSnapshot: 'x' })).status).toBe(403);
    const { pins } = await (await owner.call('GET', '/v1/pins')).json<{ pins: Array<Record<string, unknown>> }>();
    expect(pins).toMatchObject([{ targetKind: 'board', label: 'Owner board' }]);
    const noteId = crypto.randomUUID();
    await db.query(`INSERT INTO project_notes (id, org_id, project_id, title, content_revision_id, updated_by_account_id) VALUES ($1, $2, $3, 'Site brief', $1, $4)`, [noteId, orgId, projectId, owner.accountId]);
    expect((await reader.call('POST', '/v1/pins', { targetKind: 'project_note', targetId: noteId, projectId, labelSnapshot: 'x' })).status).toBe(201);
    await db.query(`DELETE FROM project_direct_grants WHERE project_id = $1 AND membership_id IN (SELECT id FROM memberships WHERE account_id = $2)`, [projectId, reader.accountId]);
    expect((await (await reader.call('GET', '/v1/pins')).json<{ pins: unknown[] }>()).pins).toEqual([]);
  });
});
