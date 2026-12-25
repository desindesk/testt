import { INestApplication } from '@nestjs/common';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { DatabaseService, TestHmacIdentityAdapter, createConfiguredNestApp } from '@cwos/api';
import { SourceCapabilityRegistry } from '../../apps/desktop/main/source-registry/capability-registry';
import { ProjectStorage } from '../../apps/desktop/main/storage/project-storage';
import { invokeNestHttp } from './http-harness';

describe('Project folders on the server (UX-101)', () => {
  let app: INestApplication;
  let db: DatabaseService;
  let folder: string;
  const adapter = new TestHmacIdentityAdapter('ux101-integration-secret-min-32chars!');

  beforeAll(async () => {
    folder = await fs.mkdtemp(path.join(os.tmpdir(), 'cwos-ux101-api-'));
    db = new DatabaseService();
    await db.init();
    app = await createConfiguredNestApp({ identityAdapter: adapter, databaseService: db });
    await app.init();
  });
  afterAll(async () => {
    await app.close();
    await fs.rm(folder, { recursive: true, force: true });
  });

  const person = async (name: string) => {
    const accountId = crypto.randomUUID(), email = `${name}.ux101@studio.test`, providerSubject = `auth0|${name}-ux101`;
    await db.query(`INSERT INTO accounts (id, canonical_email, email_verified_at, display_name) VALUES ($1, $2, now(), $3)`, [accountId, email, name]);
    await db.query(`INSERT INTO auth_identities (account_id, issuer, provider_subject) VALUES ($1, 'auth0', $2)`, [accountId, providerSubject]);
    const token = adapter.signToken({ issuer: 'auth0', providerSubject, email, emailVerified: true });
    return (method: string, route: string, body?: unknown) =>
      invokeNestHttp(app, route, { method, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, ...(body ? { body: JSON.stringify(body) } : {}) });
  };

  it('lets another computer see that the Project has a folder, by name only', async () => {
    const owner = await person('owner');
    const { orgId } = await (await owner('POST', '/v1/orgs', { displayName: 'UX-101 Studio' })).json<{ orgId: string }>();
    const { projectId } = await (await owner('POST', '/v1/projects', { idempotencyKey: crypto.randomUUID(), name: 'Harbour House' })).json<{ projectId: string }>();

    // The desktop service itself sends the requests, with the local database replaced by what it needs here.
    const projectFolder = path.join(folder, 'Harbour House');
    await fs.mkdir(projectFolder);
    const registry = new SourceCapabilityRegistry();
    const store = {
      onSessionLocked: () => undefined, isLocked: () => false,
      getActiveSession: () => ({ accountId: 'a', orgId, deviceId: crypto.randomUUID() }),
      saveStorageRecord: () => undefined, deleteStorageRecord: () => undefined, listStorageRecords: () => [], listForgotten: () => [],
      listRecords: () => [{ recordKind: 'project', recordId: projectId, syncState: 'server_accepted' }]
    };
    const storage = new ProjectStorage(store as never, registry, async () => null);
    storage.restore();
    await registry.connectFolder({ contextId: projectId, folderPath: projectFolder, providerKind: 'local_fs', sectionScope: 'work_space', needsPublishing: true });
    const statuses: number[] = [];
    await storage.publish(async (route, body) => {
      const response = await owner('POST', route, body);
      statuses.push(response.status);
      if (response.status !== 201) throw new Error(String(response.status));
      return response.json<Record<string, unknown>>();
    });
    expect(statuses).toEqual([201, 201, 201]);

    const seen = await (await owner('GET', `/v1/sources/projects/${projectId}/work-space`)).json<{ connections: unknown[] }>();
    expect(seen.connections).toMatchObject([{ providerKind: 'local_fs', displayName: 'Harbour House', isFolderRoot: true, disconnectedAt: null }]);
    const mappings = await db.query('SELECT 1 FROM device_source_mappings');
    expect(mappings.rows).toHaveLength(0);
    const everything = JSON.stringify((await db.query('SELECT * FROM storage_connections')).rows) + JSON.stringify((await db.query('SELECT * FROM source_inclusions')).rows);
    expect(everything).not.toContain(path.basename(folder));
  });

  it('shows what is in a folder in a browser, and follows every change on the computer', async () => {
    const owner = await person('mira'), viewer = await person('dev'), outsider = await person('noor');
    const { orgId } = await (await owner('POST', '/v1/orgs', { displayName: 'Contents Studio' })).json<{ orgId: string }>();
    const project = async (name: string) => (await (await owner('POST', '/v1/projects', { idempotencyKey: crypto.randomUUID(), name })).json<{ projectId: string }>()).projectId;
    const projectId = await project('Lake House'), otherId = await project('Second House');
    for (const name of ['dev', 'noor']) await db.query(`INSERT INTO memberships (org_id, account_id, role, state, activation_generation) SELECT $1, id, 'member', 'active', 1 FROM accounts WHERE display_name = $2`, [orgId, name]);
    await db.query(`INSERT INTO project_direct_grants (org_id, project_id, membership_id, member_generation, level)
      SELECT $1, $2, m.id, 1, 'view' FROM memberships m JOIN accounts a ON a.id = m.account_id WHERE m.org_id = $1 AND a.display_name = 'dev'`, [orgId, projectId]);

    const place = path.join(folder, 'Lake House'), own = path.join(folder, 'References');
    await fs.mkdir(path.join(place, 'Drawings', 'Old'), { recursive: true });
    await fs.mkdir(path.join(own, 'Stone'), { recursive: true });
    await fs.writeFile(path.join(place, 'Drawings', 'Plan முதல்.dwg'), 'plan');
    await fs.writeFile(path.join(place, 'Drawings', 'Old', 'Sketch.pdf'), 'sketch');
    await fs.writeFile(path.join(place, 'Brief.txt'), 'brief');
    await fs.writeFile(path.join(own, 'Stone', 'Granite.pdf'), 'granite');
    const registry = new SourceCapabilityRegistry();
    const deviceId = crypto.randomUUID();
    const store = {
      onSessionLocked: () => undefined, isLocked: () => false, getActiveSession: () => ({ accountId: 'a', orgId, deviceId }),
      saveStorageRecord: () => undefined, deleteStorageRecord: () => undefined, listStorageRecords: () => [], listForgotten: () => [],
      listRecords: () => [projectId, otherId].map((recordId) => ({ recordKind: 'project', recordId, syncState: 'server_accepted' }))
    };
    const storage = new ProjectStorage(store as never, registry, async () => null);
    storage.restore();
    let sent: string[] = [];
    const publish = async () => {
      sent = [];
      await storage.publish(async (route, body) => {
        sent.push(route.split('/').at(-1)!);
        const response = await owner('POST', route, body);
        if (response.status !== 201) throw new Error(`${route} ${response.status} ${await response.text()}`);
        return response.json<Record<string, unknown>>();
      });
    };
    type Row = { primaryInclusionId: string; relativePath: string; displayName: string; parentRelativePath: string; fileSizeBytes: number | null; contextMetadata: { stage: string | null; description: string | null } };
    const rows = async (call: typeof owner, route = `/v1/sources/projects/${projectId}/work-space`) => (await (await call('GET', route)).json<{ entries: Row[] }>()).entries;
    const paths = async (call: typeof owner, route?: string) => (await rows(call, route)).map((row) => row.relativePath).sort();
    const conn = await registry.connectFolder({ contextId: projectId, folderPath: place, providerKind: 'local_fs', sectionScope: 'work_space', needsPublishing: true });
    const all = ['', 'Brief.txt', 'Drawings', 'Drawings/Old', 'Drawings/Old/Sketch.pdf', 'Drawings/Plan முதல்.dwg'];

    await publish();
    expect(await paths(viewer)).toEqual(all);
    expect((await rows(viewer)).find((row) => row.displayName === 'Plan முதல்.dwg')).toMatchObject({ parentRelativePath: 'Drawings', fileSizeBytes: 4 });
    expect((await outsider('GET', `/v1/sources/projects/${projectId}/work-space`)).status).toBe(403);
    await publish();
    expect(sent).toEqual([]);

    // The same id here and there, so details written in the browser stay with the file after a rename and a pause.
    const plan = (await rows(owner)).find((row) => row.relativePath.endsWith('.dwg'))!.primaryInclusionId;
    expect(registry.getInclusion(plan).displayName).toBe('Plan முதல்.dwg');
    expect((await owner('PATCH', `/v1/sources/inclusions/${plan}/metadata`, { description: 'Agreed' })).status).toBe(200);
    await fs.rename(path.join(place, 'Drawings', 'Plan முதல்.dwg'), path.join(place, 'Plan 2.dwg'));
    await fs.rm(path.join(place, 'Drawings', 'Old'), { recursive: true });
    await registry.observeConnection(conn.connectionId);
    await publish();
    expect(await paths(viewer)).toEqual(['', 'Brief.txt', 'Drawings', 'Plan 2.dwg']);
    expect((await rows(viewer)).find((row) => row.primaryInclusionId === plan)).toMatchObject({ relativePath: 'Plan 2.dwg', contextMetadata: { description: 'Agreed' } });

    // Taken out on the computer and brought back with Undo.
    registry.removeInclusion(plan, projectId);
    await registry.observeConnection(conn.connectionId);
    await publish();
    expect(await paths(viewer)).toEqual(['', 'Brief.txt', 'Drawings']);
    expect(registry.restoreInclusion(plan, projectId)).toEqual({ restored: true });
    await publish();
    expect((await rows(viewer)).find((row) => row.primaryInclusionId === plan)?.contextMetadata.description).toBe('Agreed');

    // Taken out in the browser: the next reading of the folder does not bring it back, Undo does.
    expect((await viewer('DELETE', `/v1/sources/inclusions/${plan}`)).status).toBe(403);
    expect((await owner('DELETE', `/v1/sources/inclusions/${plan}`)).status).toBe(200);
    await fs.writeFile(path.join(place, 'New.txt'), 'new');
    await registry.observeConnection(conn.connectionId);
    await publish();
    expect(await paths(viewer)).toEqual(['', 'Brief.txt', 'Drawings', 'New.txt']);
    expect((await viewer('POST', `/v1/sources/inclusions/${plan}/restore`)).status).toBe(403);
    expect(await (await owner('POST', `/v1/sources/inclusions/${plan}/restore`)).json()).toEqual({ restored: true });
    expect(await paths(viewer)).toEqual(['', 'Brief.txt', 'Drawings', 'New.txt', 'Plan 2.dwg']);

    // A Workspace folder stays private with everything in it, and a Project it was added to in the browser follows it.
    const mine = await registry.connectFromSelectionToken({ selectionToken: registry.issueSelectionTicket('owner-place', own, 'folder', 'local_fs').selectionToken, contextId: 'owner-place', sectionScope: 'personal_workspace' });
    await publish();
    expect(await paths(owner, '/v1/sources/personal')).toEqual(['', 'Stone', 'Stone/Granite.pdf']);
    expect(await paths(viewer, '/v1/sources/personal')).toEqual([]);
    const stone = (await rows(owner, '/v1/sources/personal')).find((row) => row.displayName === 'Stone')!.primaryInclusionId;
    expect((await owner('POST', `/v1/sources/inclusions/${stone}/add-to-project`, { projectId: otherId })).status).toBe(201);
    const second = `/v1/sources/projects/${otherId}/work-space`;
    expect(await paths(owner, second)).toEqual(['', 'Granite.pdf']);
    await fs.rename(path.join(own, 'Stone', 'Granite.pdf'), path.join(own, 'Stone', 'Granite 2.pdf'));
    await fs.writeFile(path.join(own, 'Stone', 'Slate.pdf'), 'slate');
    await registry.observeConnection(mine.connectionId);
    await publish();
    expect(await paths(owner, second)).toEqual(['', 'Granite 2.pdf', 'Slate.pdf']);

    // A large folder goes in parts, and a file that is deleted later goes from the right one.
    const many = path.join(folder, 'Many');
    await fs.mkdir(many);
    await Promise.all(Array.from({ length: 2300 }, (_, i) => fs.writeFile(path.join(many, `${i}.txt`), String(i))));
    const big = await registry.connectFolder({ contextId: otherId, folderPath: many, providerKind: 'local_fs', sectionScope: 'work_space', needsPublishing: true });
    await publish();
    expect(sent.filter((route) => route === 'contents')).toHaveLength(3);
    expect(await paths(owner, second)).toHaveLength(2300 + 4);
    await fs.rm(path.join(many, '1234.txt'));
    await registry.observeConnection(big.connectionId);
    await publish();
    const left = await paths(owner, second);
    expect(left).toHaveLength(2299 + 4);
    expect(left).not.toContain('1234.txt');

    // Documents and both Libraries go the same way, each to the people who may see it.
    const studio = path.join(folder, 'Masters');
    await fs.mkdir(studio);
    await fs.writeFile(path.join(studio, 'Door.dwg'), 'door');
    const pick = (contextId: string, sectionScope: 'project_documents' | 'project_library' | 'organisation_library', target: string, kind: 'folder' | 'files') =>
      registry.connectFromSelectionToken({ selectionToken: registry.issueSelectionTicket(contextId, target, kind, 'local_fs').selectionToken, contextId, sectionScope });
    await pick(projectId, 'project_documents', studio, 'folder');
    const single = await pick(projectId, 'project_library', path.join(studio, 'Door.dwg'), 'files');
    await pick(orgId, 'organisation_library', studio, 'folder');
    await publish();
    expect(await paths(viewer, `/v1/sources/projects/${projectId}/documents`)).toEqual(['', 'Door.dwg']);
    // The file has one id on the computer and on the server, so a second try adds nothing.
    expect((await rows(viewer, `/v1/sources/projects/${projectId}/library`)).map((row) => row.primaryInclusionId)).toEqual([single.rootInclusionId]);
    expect(await paths(viewer, '/v1/sources/organisation-library')).toEqual(['', 'Door.dwg']);
    // A Note points to a registered file by its id. Everything else about the file comes from the server.
    const note = await (await owner('POST', `/v1/projects/${projectId}/notes`, { title: 'Doors', content: '<p>x</p>' })).json<{ id: string }>();
    const attach = (call: typeof owner, inclusionId: string) => call('POST', `/v1/projects/${projectId}/notes/${note.id}/attachments/file`, { inclusionId });
    expect((await attach(viewer, single.rootInclusionId)).status).toBe(403);
    expect((await attach(owner, crypto.randomUUID())).status).toBe(404);
    for (let twice = 0; twice < 2; twice++) {
      const { attachments } = await (await attach(owner, single.rootInclusionId)).json<{ attachments: Array<{ displayName: string; attachmentMode: string; fileInclusionId: string; fileScope: string }> }>();
      expect(attachments).toEqual([expect.objectContaining({ displayName: 'Door.dwg', attachmentMode: 'linked', fileInclusionId: single.rootInclusionId, fileScope: 'project_library' })]);
    }
    // A file only for the Notes: it is in no list of the Project.
    const quote = path.join(folder, 'Quote.pdf');
    await fs.writeFile(quote, 'quote');
    const forNotes = await registry.connectFromSelectionToken({ selectionToken: registry.issueSelectionTicket(projectId, quote, 'files', 'local_fs').selectionToken, contextId: projectId, sectionScope: 'note_attachment' });
    await publish();
    expect(await (await attach(owner, forNotes.rootInclusionId)).json()).toMatchObject({ attachments: [{ displayName: 'Door.dwg' }, { displayName: 'Quote.pdf', fileScope: 'note_attachment' }] });
    expect(await paths(owner, `/v1/sources/projects/${projectId}/documents`)).toEqual(['', 'Door.dwg']);

    // Taken out in a browser: only the person whose computer holds the file is told, so their list can follow.
    expect((await owner('DELETE', `/v1/sources/inclusions/${single.rootInclusionId}`)).status).toBe(200);
    const told = async (call: typeof owner) => (await (await call('GET', `/v1/sources/projects/${projectId}/library`)).json<{ removedIds: string[] }>()).removedIds;
    expect(await told(owner)).toEqual([single.rootInclusionId]);
    expect(await told(viewer)).toEqual([]);

    // Disconnected on the computer, so the browser no longer lists it. Connected again, it is back with its details.
    registry.disconnectConnection(conn.connectionId, true);
    await publish();
    expect(sent).toEqual(['disconnect']);
    expect(await paths(viewer)).toEqual([]);
    await registry.reconnectConnection(conn.connectionId, registry.issueSelectionTicket(projectId, place, 'folder', 'local_fs').selectionToken);
    await publish();
    expect(sent).toEqual(['reconnect', 'contents']);
    expect((await rows(viewer)).find((row) => row.primaryInclusionId === plan)?.contextMetadata.description).toBe('Agreed');

    const everything = JSON.stringify((await db.query('SELECT * FROM storage_connections')).rows) + JSON.stringify((await db.query('SELECT * FROM source_inclusions')).rows);
    expect(everything).not.toContain(path.basename(folder));
  });

  it('brings a disconnected folder back without choosing it, and forgets one completely when asked', async () => {
    const owner = await person('nila'), writer = await person('omar');
    const { orgId } = await (await owner('POST', '/v1/orgs', { displayName: 'Source Studio' })).json<{ orgId: string }>();
    const { projectId } = await (await owner('POST', '/v1/projects', { idempotencyKey: crypto.randomUUID(), name: 'Source House' })).json<{ projectId: string }>();
    await db.query(`INSERT INTO memberships (org_id, account_id, role, state, activation_generation) SELECT $1, id, 'member', 'active', 1 FROM accounts WHERE display_name = 'omar'`, [orgId]);
    await db.query(`INSERT INTO project_direct_grants (org_id, project_id, membership_id, member_generation, level)
      SELECT $1, $2, m.id, 1, 'edit' FROM memberships m JOIN accounts a ON a.id = m.account_id WHERE m.org_id = $1 AND a.display_name = 'omar'`, [orgId, projectId]);
    const [shots, papers] = [path.join(folder, 'Screenshots'), path.join(folder, 'Papers')];
    for (const dir of [shots, papers]) { await fs.mkdir(dir); await fs.writeFile(path.join(dir, 'One.png'), dir); }
    const kept = new Map<string, unknown>(), waiting = new Set<string>();
    const store = {
      onSessionLocked: () => undefined, isLocked: () => false, getActiveSession: () => ({ accountId: 'n', orgId, deviceId: crypto.randomUUID() }),
      saveStorageRecord: (kind: string, id: string, value: unknown) => kept.set(`${kind}:${id}`, value), deleteStorageRecord: (kind: string, id: string) => kept.delete(`${kind}:${id}`),
      listStorageRecords: (kind: string) => [...kept].filter(([key]) => key.startsWith(`${kind}:`)).map(([, value]) => value),
      rememberForgotten: (id: string) => waiting.add(id), listForgotten: () => [...waiting], serverForgot: (id: string) => waiting.delete(id),
      listRecords: () => [{ recordKind: 'project', recordId: projectId, syncState: 'server_accepted' }]
    };
    const registry = new SourceCapabilityRegistry();
    const storage = new ProjectStorage(store as never, registry, async () => null);
    storage.restore();
    const publish = () => storage.publish(async (route, body) => {
      const response = await owner('POST', route, body);
      if (response.status >= 300) throw Object.assign(new Error(await response.text()), { status: response.status });
      return response.json<Record<string, unknown>>();
    });
    const add = (dir: string) => registry.connectFromSelectionToken({ selectionToken: registry.issueSelectionTicket(projectId, dir, 'folder', 'local_fs').selectionToken, contextId: projectId, sectionScope: 'work_space' });
    const listed = async () => (await (await owner('GET', `/v1/sources/projects/${projectId}/work-space`)).json<{ entries: Array<{ primaryInclusionId: string; relativePath: string; contextMetadata: { description: string | null } }>; connections: Array<{ connectionId: string; displayName: string }> }>());
    const { connectionId } = await add(shots);
    await publish();
    const one = (await listed()).entries.find((entry) => entry.relativePath === 'One.png')!.primaryInclusionId;
    expect((await owner('PATCH', `/v1/sources/inclusions/${one}/metadata`, { description: 'The first view' })).status).toBe(200);
    const serverId = (await listed()).connections[0]!.connectionId;

    // Connect, disconnect, reconnect: the same folder under the same id, without another choice and without a second record.
    registry.disconnectConnection(connectionId, true);
    await publish();
    expect(await registry.reconnectConnection(connectionId)).toMatchObject({ reconnected: true });
    await publish();
    expect((await listed()).entries.find((entry) => entry.primaryInclusionId === one)?.contextMetadata.description).toBe('The first view');
    // Added by hand instead, it is still the same one.
    registry.disconnectConnection(connectionId, true);
    expect((await add(shots)).connectionId).toBe(connectionId);
    expect(registry.listConnections({ contextId: projectId, sectionScope: 'work_space' })).toHaveLength(1);
    // A folder that is gone asks to be chosen, and stays disconnected until then.
    registry.disconnectConnection(connectionId, true);
    await fs.rename(shots, `${shots} old`);
    expect(await registry.reconnectConnection(connectionId)).toMatchObject({ reconnected: false });
    expect(registry.listConnections({ contextId: projectId, sectionScope: 'work_space' })[0]!.state).toBe('disconnected');
    await fs.rename(`${shots} old`, shots);
    expect(await registry.reconnectConnection(connectionId)).toMatchObject({ reconnected: true });
    await publish();

    // Its details go only after it was disconnected, and only with Full access.
    expect((await owner('POST', `/v1/sources/connections/${serverId}/forget`)).status).toBe(412);
    expect(() => registry.forgetSource(connectionId)).toThrow(/Disconnect the folder first/);
    registry.disconnectConnection(connectionId, true);
    await publish();
    expect((await writer('POST', `/v1/sources/connections/${serverId}/forget`)).status).toBe(403);
    storage.forgetSource(connectionId);
    await publish();
    expect([...kept.keys(), ...waiting]).toEqual([]);
    const left = async (table: string, column: string, id: string) => (await db.query(`SELECT 1 FROM ${table} WHERE ${column} = $1`, [id])).rows.length;
    expect(await Promise.all([left('storage_connections', 'id', serverId), left('source_inclusions', 'connection_id', serverId), left('section_file_contexts', 'inclusion_id', one)])).toEqual([0, 0, 0]);
    expect((await listed()).connections).toEqual([]);
    expect(await fs.readFile(path.join(shots, 'One.png'), 'utf8')).toBe(shots);

    // Another folder, and the same one once more, both start afresh.
    await add(papers); await add(shots);
    await publish();
    const now = await listed();
    expect(now.connections.map((conn) => conn.displayName).sort()).toEqual(['Papers', 'Screenshots']);
    expect(now.connections.map((conn) => conn.connectionId)).not.toContain(serverId);
    expect(now.entries.filter((entry) => entry.contextMetadata?.description)).toEqual([]);
  });

  it('takes folder contents only from the person who added the folder, and only from inside it', async () => {
    const owner = await person('rhea'), writer = await person('tom');
    const { orgId } = await (await owner('POST', '/v1/orgs', { displayName: 'Guard Studio' })).json<{ orgId: string }>();
    const { projectId } = await (await owner('POST', '/v1/projects', { idempotencyKey: crypto.randomUUID(), name: 'Guard House' })).json<{ projectId: string }>();
    await db.query(`INSERT INTO memberships (org_id, account_id, role, state, activation_generation) SELECT $1, id, 'member', 'active', 1 FROM accounts WHERE display_name = 'tom'`, [orgId]);
    await db.query(`INSERT INTO project_direct_grants (org_id, project_id, membership_id, member_generation, level)
      SELECT $1, $2, m.id, 1, 'edit' FROM memberships m JOIN accounts a ON a.id = m.account_id WHERE m.org_id = $1 AND a.display_name = 'tom'`, [orgId, projectId]);
    const register = async (call: typeof owner, name: string) => {
      const { connectionId } = await (await call('POST', '/v1/sources', { providerKind: 'local_fs', displayName: name, providerAccountRef: 'project-folder', deviceId: crypto.randomUUID(), scopeOwnership: 'organisation' })).json<{ connectionId: string }>();
      const { physicalIdentityId } = await (await call('POST', '/v1/sources/identities', { providerKind: 'local_fs', lastVerifiedName: name, isDirectory: true })).json<{ physicalIdentityId: string }>();
      expect((await call('POST', '/v1/sources/inclusions', { connectionId, projectId, sectionScope: 'work_space', physicalIdentityId, isFolderRoot: true, displayNameSnapshot: name })).status).toBe(201);
      return `/v1/sources/connections/${connectionId}/contents`;
    };
    const ownerFolder = await register(owner, 'One'), writerFolder = await register(writer, 'Two');
    const item = (relativePath: string, id: string = crypto.randomUUID()) => ({ id, identityId: crypto.randomUUID(), relativePath, isDirectory: false });
    const send = (call: typeof owner, route: string, items: unknown[]) => call('POST', route, { items, after: null, upTo: null });
    const first = item('Plan.dwg');
    expect((await send(owner, ownerFolder, [first])).status).toBe(201);
    expect((await send(writer, ownerFolder, [])).status).toBe(403);
    for (const bad of ['../Secret.txt', '/etc/passwd', 'C:\\Users\\a.txt', 'a//b.txt', './a.txt']) expect((await send(owner, ownerFolder, [item(bad)])).status, bad).toBe(400);
    // An id of another folder cannot be taken over.
    expect((await send(writer, writerFolder, [item('Taken.dwg', first.id)])).status).toBe(409);
    // Without Edit access the folder no longer changes the Project.
    await db.query(`UPDATE project_direct_grants SET level = 'view' WHERE project_id = $1`, [projectId]);
    expect((await send(writer, writerFolder, [item('Late.dwg')])).status).toBe(403);
    const { entries } = await (await owner('GET', `/v1/sources/projects/${projectId}/work-space`)).json<{ entries: Array<{ relativePath: string }> }>();
    expect(entries.map((entry) => entry.relativePath).sort()).toEqual(['', '', 'Plan.dwg']);
  });

  it('no longer lets a signed-in person read or create folders on the server', async () => {
    const guest = await person('guest');
    for (const route of ['verify', 'browse', 'create-project-dir']) {
      const response = await guest('POST', `/v1/sources/storage/${route}`, { kind: 'local', location: folder, rootPath: folder, projectName: 'Intruder' });
      expect(response.status, route).toBe(404);
    }
    expect(await fs.readdir(folder)).not.toContain('Intruder');
  });
});
