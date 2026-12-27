import { INestApplication } from '@nestjs/common';
import crypto from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { DatabaseService, TestHmacIdentityAdapter, createConfiguredNestApp } from '@cwos/api';
import { invokeNestHttp } from './http-harness';

type Call = (method: string, route: string, body?: unknown) => ReturnType<typeof invokeNestHttp>;
interface Someone { call: Call; accountId: string; membershipId: string }
const mark = (connectionId: string, path: string) => crypto.createHash('sha256').update(`${connectionId}/${path.toLowerCase()}`).digest('hex');

/** The studio's folder "Villa" with a folder "Fees" that only some may open. `inside` may, `outside` may not; both have Edit. */
describe('A folder of a Project that is open to chosen people only', () => {
  let app: INestApplication, db: DatabaseService;
  const adapter = new TestHmacIdentityAdapter('folder-access-secret-min-32-chars!!!');
  let owner: Someone, inside: Someone, outside: Someone, viewer: Someone, lead: Someone;
  let orgId = '', projectId = '', otherId = '', connectionId = '', teamId = '';
  const ids: Record<string, string> = {}, identities: Record<string, string> = {};

  const person = async (name: string, access?: 'view' | 'edit' | 'full'): Promise<Someone> => {
    const accountId = crypto.randomUUID(), email = `${name}.folders@studio.test`, providerSubject = `auth0|${name}-folders`;
    await db.query(`INSERT INTO accounts (id, canonical_email, email_verified_at, display_name) VALUES ($1, $2, now(), $3)`, [accountId, email, name]);
    await db.query(`INSERT INTO auth_identities (account_id, issuer, provider_subject) VALUES ($1, 'auth0', $2)`, [accountId, providerSubject]);
    let membershipId = '';
    if (orgId) {
      membershipId = (await db.query<{ id: string }>(`INSERT INTO memberships (org_id, account_id, role, state, activation_generation) VALUES ($1, $2, 'member', 'active', 1) RETURNING id`, [orgId, accountId])).rows[0]!.id;
      if (access) await db.query(`INSERT INTO project_direct_grants (org_id, project_id, membership_id, member_generation, level) VALUES ($1, $2, $3, 1, $4)`, [orgId, projectId, membershipId, access]);
    }
    const token = adapter.signToken({ issuer: 'auth0', providerSubject, email, emailVerified: true });
    const call: Call = (method, route, body) => invokeNestHttp(app, route, { method, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, ...(body ? { body: JSON.stringify(body) } : {}) });
    return { call, accountId, membershipId };
  };
  const ok = async <T>(answer: ReturnType<Call>): Promise<T> => { const res = await answer; const text = JSON.stringify(await res.json<T>()); expect(res.status, text).toBeLessThan(300); return JSON.parse(text) as T; };
  const listed = async (who: Someone, project = projectId) => (await ok<{ entries: Array<{ displayName: string; locked: boolean }> }>(who.call('GET', `/v1/sources/projects/${project}/work-space`))).entries;
  const names = async (who: Someone, project = projectId) => (await listed(who, project)).map((e) => e.displayName).sort();
  const items = (paths: Array<[string, boolean]>) => paths.map(([relativePath, isDirectory]) => ({ id: (ids[relativePath] ??= crypto.randomUUID()), identityId: (identities[relativePath] ??= crypto.randomUUID()), relativePath, isDirectory, modifiedAt: '2026-12-01T10:00:00.000Z' })).sort((a, b) => (a.id < b.id ? -1 : 1));
  const ALL: Array<[string, boolean]> = [['Plans', true], ['Plans/Ground floor.dwg', false], ['Fees', true], ['Fees/Fee proposal.pdf', false], ['Fees/Old', true], ['Fees/Old/Fee 2025.pdf', false], ['Fees and more.txt', false]];
  const limit = (body: object) => owner.call('PUT', `/v1/sources/inclusions/${ids.Fees}/access`, body);

  beforeAll(async () => {
    db = new DatabaseService();
    await db.init();
    app = await createConfiguredNestApp({ identityAdapter: adapter, databaseService: db });
    await app.init();
    owner = await person('owner');
    orgId = (await ok<{ orgId: string }>(owner.call('POST', '/v1/orgs', { displayName: 'Folder Studio' }))).orgId;
    owner.membershipId = (await db.query<{ id: string }>('SELECT id FROM memberships WHERE account_id = $1', [owner.accountId])).rows[0]!.id;
    projectId = (await ok<{ projectId: string }>(owner.call('POST', '/v1/projects', { idempotencyKey: crypto.randomUUID(), name: 'Villa' }))).projectId;
    otherId = (await ok<{ projectId: string }>(owner.call('POST', '/v1/projects', { idempotencyKey: crypto.randomUUID(), name: 'Other' }))).projectId;
    [inside, outside, viewer, lead] = [await person('inside', 'edit'), await person('outside', 'edit'), await person('viewer', 'view'), await person('lead', 'full')];
    connectionId = (await ok<{ connectionId: string }>(owner.call('POST', '/v1/sources', { providerKind: 'local_fs', displayName: 'Villa', providerAccountRef: 'project-folder', deviceId: crypto.randomUUID(), scopeOwnership: 'organisation' }))).connectionId;
    await ok(owner.call('POST', '/v1/sources/inclusions', { connectionId, projectId, sectionScope: 'work_space', id: crypto.randomUUID(), localIdentityId: crypto.randomUUID(), isFolderRoot: true, isDirectory: true, displayNameSnapshot: 'Villa' }));
    await ok(owner.call('POST', `/v1/sources/connections/${connectionId}/contents`, { items: items(ALL), after: null, upTo: null }));
  });
  afterAll(async () => { await app.close(); });

  it('is open to everybody in the Project until someone with Full Access limits it', async () => {
    expect(await names(outside)).toContain('Fee proposal.pdf');
    for (const who of [inside, outside, viewer]) expect((await who.call('PUT', `/v1/sources/inclusions/${ids.Fees}/access`, { everyone: false })).status).toBe(403);
    const before = await ok<{ everyone: boolean; always: string[]; people: Array<{ name: string }> }>(owner.call('GET', `/v1/sources/inclusions/${ids.Fees}/access`));
    expect(before).toMatchObject({ everyone: true, always: ['lead', 'owner'], people: [{ name: 'inside' }, { name: 'outside' }, { name: 'viewer' }] });
    // A file has no list of its own, and nobody outside the Project can be put on one.
    expect((await owner.call('PUT', `/v1/sources/inclusions/${ids['Fees/Fee proposal.pdf']}/access`, { everyone: false })).status).toBe(404);
    const stranger = await person('stranger');
    expect((await limit({ everyone: false, membershipIds: [stranger.membershipId] })).status).toBe(412);
  });

  it('is then not there for the others, whichever way they look, and the folder beside it with a similar name stays', async () => {
    // Everything that will point to the file is made while all may still open it.
    const file = ids['Fees/Fee proposal.pdf']!;
    await ok(outside.call('POST', '/v1/pins', { targetKind: 'work_space_file', targetId: file, projectId, labelSnapshot: 'Fee proposal.pdf' }));
    const { id: noteId } = await ok<{ id: string }>(owner.call('POST', `/v1/projects/${projectId}/notes`, { title: 'Costs', content: '<p>x</p>', idempotencyKey: crypto.randomUUID() }));
    await ok(owner.call('POST', `/v1/projects/${projectId}/notes/${noteId}/attachments/file`, { inclusionId: file }));
    await ok(owner.call('POST', `/v1/sources/inclusions/${ids.Fees}/add-to-project`, { projectId: otherId }));
    await db.query(`INSERT INTO project_direct_grants (org_id, project_id, membership_id, member_generation, level) VALUES ($1, $2, $3, 1, 'edit')`, [orgId, otherId, outside.membershipId]);
    const find = async (who: Someone) => JSON.stringify(await ok(who.call('POST', '/v1/search', { query: 'Fee proposal' })));
    const pins = async (who: Someone) => JSON.stringify(await ok(who.call('GET', '/v1/pins')));
    const note = async (who: Someone) => JSON.stringify(await ok(who.call('GET', `/v1/projects/${projectId}/notes/${noteId}/attachments`)));
    expect(await find(outside)).toContain('Fee proposal.pdf');
    expect(await pins(outside)).toContain('Fee proposal.pdf');
    expect(await note(outside)).toContain('Fee proposal.pdf');
    expect(await names(outside, otherId)).toContain('Fee proposal.pdf');

    await ok(limit({ everyone: false, membershipIds: [inside.membershipId] }));
    for (const who of [owner, lead, inside]) {
      expect(await names(who)).toEqual(['Fee 2025.pdf', 'Fee proposal.pdf', 'Fees', 'Fees and more.txt', 'Ground floor.dwg', 'Old', 'Plans', 'Villa']);
      expect(await note(who)).toContain('Fee proposal.pdf');
    }
    expect((await listed(owner)).filter((e) => e.locked).map((e) => e.displayName)).toEqual(['Fees']);
    for (const who of [outside, viewer]) {
      expect(await names(who)).toEqual(['Fees and more.txt', 'Ground floor.dwg', 'Plans', 'Villa']);
      expect(await find(who)).not.toMatch(/Fee (proposal|2025)/);
      expect(await note(who)).not.toContain('Fee proposal');
      expect(JSON.stringify(await ok(who.call('GET', '/v1/sync/bootstrap')))).not.toContain('Fee proposal');
    }
    expect(await pins(outside)).not.toContain('Fee proposal');
    // The same registered file is closed in the other Project too.
    expect(await names(outside, otherId)).toEqual([]);

    // Counts, pickers, Meetings, Chat and AI know nothing of it either.
    const total = async (who: Someone) => (await ok<{ files?: { total: number } }>(who.call('GET', `/v1/projects/${projectId}/dashboard`))) as unknown;
    expect(JSON.stringify(await total(inside))).not.toEqual(JSON.stringify(await total(outside)));
    expect(JSON.stringify(await ok(outside.call('GET', '/v1/boards/picker-browse?q=Fee')))).not.toContain('Fee proposal');
    expect(JSON.stringify(await ok(inside.call('GET', '/v1/boards/picker-browse?q=Fee')))).toContain('Fee proposal');
    const { item } = await ok<{ item: { id: string } }>(outside.call('POST', '/v1/schedule', { itemKind: 'meeting', title: 'Talk', startsAt: '2031-01-01T10:00:00.000Z', endsAt: '2031-01-01T11:00:00.000Z', isAllDay: false, timezone: 'UTC', description: '', location: '', linkUrl: '', isOrgWide: false, participants: [] }));
    expect(JSON.stringify(await ok(outside.call('GET', `/v1/schedule/${item.id}/reference-candidates?q=fee`)))).not.toContain('Fee proposal');
    expect((await outside.call('POST', `/v1/schedule/${item.id}/attachments`, { inclusionId: file })).status).toBe(404);
    expect((await outside.call('POST', '/v1/search/related', { kind: 'file', id: file })).status).toBe(404);

    // Nor can it be changed, passed on, attached, pinned or taken out by its id.
    expect((await outside.call('PATCH', `/v1/sources/inclusions/${file}/metadata`, { description: 'x' })).status).toBe(404);
    expect((await outside.call('DELETE', `/v1/sources/inclusions/${file}`)).status).toBe(404);
    expect((await outside.call('POST', `/v1/sources/inclusions/${file}/add-to-project`, { projectId: otherId })).status).toBe(404);
    expect((await outside.call('POST', `/v1/projects/${projectId}/notes/${noteId}/attachments/file`, { inclusionId: file })).status).toBe(404);
    expect((await outside.call('POST', '/v1/pins', { targetKind: 'work_space_file', targetId: ids['Fees/Old/Fee 2025.pdf'], projectId, labelSnapshot: 'x' })).status).toBeGreaterThanOrEqual(400);
    expect((await outside.call('GET', `/v1/sources/inclusions/${ids.Fees}/access`)).status).toBe(404);
    for (const operation of ['open', 'rename', 'delete_from_storage']) {
      expect((await outside.call('POST', '/v1/sources/operations/authorise', { sourceInclusionId: file, projectId, operation, ...(operation === 'rename' ? { targetName: 'x.pdf' } : {}) })).status, operation).toBeGreaterThanOrEqual(400);
    }
    // The folder around it cannot be taken out either, because that would take the closed one along.
    const { entries } = await ok<{ entries: Array<{ primaryInclusionId: string; displayName: string }> }>(outside.call('GET', `/v1/sources/projects/${projectId}/work-space`));
    expect((await outside.call('DELETE', `/v1/sources/inclusions/${entries.find((e) => e.displayName === 'Villa')!.primaryInclusionId}`)).status).toBe(403);
  });

  it('tells a desktop app which folder is closed without its name, and follows Teams, renames and new files', async () => {
    expect((await ok<{ closed: string[] }>(outside.call('GET', '/v1/sources/closed-folders'))).closed).toContain(mark(connectionId, 'Fees'));
    // In the other Project the same folder is registered once more, with a connection of its own. A computer has to hide it there too.
    expect((await ok<{ closed: string[] }>(outside.call('GET', '/v1/sources/closed-folders'))).closed.length).toBeGreaterThan(1);
    for (const who of [owner, inside]) expect((await ok<{ closed: string[] }>(who.call('GET', '/v1/sources/closed-folders'))).closed).toEqual([]);

    teamId = (await ok<{ teamId: string }>(owner.call('POST', '/v1/teams', { name: 'Accounts' }))).teamId;
    await ok(owner.call('POST', `/v1/teams/${teamId}/members`, { membershipIds: [viewer.membershipId] }));
    await ok(owner.call('PUT', `/v1/projects/${projectId}/linked-teams/${teamId}`, { level: 'view' }));
    await ok(limit({ everyone: false, membershipIds: [], teamIds: [teamId] }));
    expect(await names(viewer)).toContain('Fee proposal.pdf');
    expect(await names(inside)).not.toContain('Fee proposal.pdf');

    // The folder gets another name on disk and one more file. It stays closed.
    const moved = ALL.map(([path, dir]): [string, boolean] => [path, dir]);
    const renamed = items(moved).map((item) => ({ ...item, relativePath: item.relativePath.replace(/^Fees(?=\/|$)/, 'Money') }));
    const fresh = { id: crypto.randomUUID(), identityId: crypto.randomUUID(), relativePath: 'Money/Invoice.pdf', isDirectory: false, modifiedAt: '2026-12-02T10:00:00.000Z' };
    await ok(owner.call('POST', `/v1/sources/connections/${connectionId}/contents`, { items: [...renamed, fresh].sort((a, b) => (a.id < b.id ? -1 : 1)), after: null, upTo: null }));
    expect(await names(inside)).toEqual(['Fees and more.txt', 'Ground floor.dwg', 'Plans', 'Villa']);
    expect(await names(viewer)).toContain('Invoice.pdf');

    // Leaving the Team takes the folder away at once.
    await ok(owner.call('POST', `/v1/teams/${teamId}/members/${viewer.membershipId}/remove`, {}));
    expect(await names(viewer)).not.toContain('Invoice.pdf');
  });

  it('keeps what is in a closed folder when the computer of someone who cannot see it reports the folder', async () => {
    const own = (await ok<{ connectionId: string }>(outside.call('POST', '/v1/sources', { providerKind: 'local_fs', displayName: 'Site', providerAccountRef: 'project-folder', deviceId: crypto.randomUUID(), scopeOwnership: 'organisation' }))).connectionId;
    await ok(outside.call('POST', '/v1/sources/inclusions', { connectionId: own, projectId, sectionScope: 'work_space', id: crypto.randomUUID(), localIdentityId: crypto.randomUUID(), isFolderRoot: true, isDirectory: true, displayNameSnapshot: 'Site' }));
    const item = (path: string, isDirectory: boolean) => ({ id: crypto.randomUUID(), identityId: crypto.randomUUID(), relativePath: path, isDirectory, modifiedAt: '2026-12-01T10:00:00.000Z' });
    const [photos, claims, claim] = [item('Photos', true), item('Claims', true), item('Claims/Claim 1.pdf', false)];
    const report = (list: Array<typeof photos>) => ok(outside.call('POST', `/v1/sources/connections/${own}/contents`, { items: [...list].sort((a, b) => (a.id < b.id ? -1 : 1)), after: null, upTo: null }));
    await report([photos, claims, claim]);
    await ok(owner.call('PUT', `/v1/sources/inclusions/${claims.id}/access`, { everyone: false }));
    await report([photos]);
    expect(await names(owner)).toContain('Claim 1.pdf');
    expect(await names(outside)).not.toContain('Claim 1.pdf');
  });

  it('gives the same access as Windows accounts, only to someone who manages it', async () => {
    for (const [who, account] of [[inside, 'STUDIO\\inside'], [outside, 'STUDIO\\outside'], [lead, 'lead@studio.local']] as const) await ok(owner.call('PUT', `/v1/sources/windows-accounts/${who.membershipId}`, { account }));
    expect((await outside.call('PUT', `/v1/sources/windows-accounts/${outside.membershipId}`, { account: 'STUDIO\\lead' })).status).toBe(403);
    expect((await owner.call('PUT', `/v1/sources/windows-accounts/${viewer.membershipId}`, { account: 'studio\\INSIDE' })).status).toBe(409);
    for (const account of ['a"b', 'x;y', 'S\\T\\u', '*S-1-1-0', '']) expect((await owner.call('PUT', `/v1/sources/windows-accounts/${viewer.membershipId}`, { account })).status, account).toBeGreaterThanOrEqual(400);

    await ok(limit({ everyone: false, membershipIds: [inside.membershipId] }));
    const { plans } = await ok<{ plans: unknown[] }>(lead.call('POST', '/v1/sources/windows-plans', { connectionIds: [connectionId] }));
    expect(plans).toEqual([{
      connectionId, change: expect.arrayContaining(['STUDIO\\inside', 'STUDIO\\outside', 'lead@studio.local']), read: [], missing: ['owner', 'viewer'],
      folders: [{ path: 'Money', change: ['STUDIO\\inside', 'lead@studio.local'], read: [] }]
    }]);
    expect((await ok<{ plans: unknown[] }>(inside.call('POST', '/v1/sources/windows-plans', { connectionIds: [connectionId] }))).plans).toEqual([]);

    // Open to the Project again: everything is back.
    await ok(limit({ everyone: true }));
    expect(await names(outside)).toContain('Fee proposal.pdf');
  });
});
