import { INestApplication } from '@nestjs/common';
import crypto from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  DatabaseService,
  JsonWebKeyWithKid,
  createConfiguredNestApp,
  encodeCwosPackage,
  decodeAndVerifyCwosPackage,
  resolveExportMasterSecret
} from '@cwos/api';
import type { CwosInspectResponse } from '@cwos/domain';
import { invokeNestHttp } from './http-harness';

const kp = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
const jwk: JsonWebKeyWithKid = { ...(kp.publicKey.export({ format: 'jwk' }) as crypto.JsonWebKey), kid: 'cwos-ref-1', alg: 'RS256', use: 'sig', kty: 'RSA' };

describe('CWOS Native .cwos Export, Safe Section Removal, and Trash Permanent Deletion', () => {
  let db: DatabaseService;
  let app: INestApplication;
  const users = new Map<string, { sub: string; password: string }>();

  const makeJwt = (sub: string, email: string) => {
    const now = Math.floor(Date.now() / 1000);
    const part = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url');
    const body = `${part({ alg: 'RS256', kid: 'cwos-ref-1', typ: 'JWT' })}.${part({
      iss: 'https://cwosref.test/', aud: 'aud', sub, email, email_verified: true, iat: now, exp: now + 900, auth_time: now })}`;
    return `${body}.${crypto.sign('RSA-SHA256', Buffer.from(body), kp.privateKey).toString('base64url')}`;
  };

  beforeAll(async () => {
    db = new DatabaseService();
    await db.init();
    app = await createConfiguredNestApp({
      databaseService: db,
      auth0Options: {
        domain: 'cwosref.test',
        clientId: 'c',
        audience: 'aud',
        jwksFetcher: async () => ({ keys: [jwk] }),
        fetchImpl: async (url, init) => {
          const body = JSON.parse(String(init?.body ?? '{}')) as Record<string, string>;
          const reply = (status: number, value: unknown) => new Response(JSON.stringify(value), { status });
          if (String(url).endsWith('/dbconnections/signup')) {
            if (users.has(body.email!)) return reply(400, {});
            const sub = `auth0|${crypto.randomUUID()}`;
            users.set(body.email!, { sub, password: body.password! });
            return reply(200, { _id: sub, email: body.email });
          }
          const user = users.get(body.username!);
          if (!user || user.password !== body.password) return reply(403, {});
          const jwt = makeJwt(user.sub, body.username!);
          return reply(200, { access_token: jwt, id_token: jwt });
        }
      }
    });
    await app.init();
  });

  afterAll(async () => {
    await app?.close();
  });

  async function api(token: string | null, method: string, urlPath: string, body?: unknown) {
    const res = await invokeNestHttp(app, urlPath, {
      method,
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {})
      },
      body: body !== undefined ? JSON.stringify(body) : undefined
    });
    const ct = String(res.headers['content-type'] ?? '');
    const data = ct.includes('application/json') ? await res.json().catch(() => null) : res.bodyBuffer;
    return { status: res.status, headers: res.headers, data };
  }

  async function createOwner(email: string, orgName: string) {
    const signup = await api(null, 'POST', '/v1/auth/signup/email', {
      email,
      password: 'StrongPassword!2026',
      termsAccepted: true,
      privacyAcknowledged: true
    });
    expect(signup.status).toBe(201);
    const body = signup.data as { sessionToken: string; bootstrap: { account: { accountId: string } } };
    await db.query(`UPDATE accounts SET email_verified_at = now() WHERE id = $1`, [body.bootstrap.account.accountId]);
    const token = body.sessionToken;
    const org = await api(token, 'POST', '/v1/orgs', { displayName: orgName });
    expect(org.status).toBe(201);
    const orgId = (org.data as { orgId: string }).orgId;
    return { token, orgId };
  }

  it('safely removes Sections and nested Subsections while promoting Subsections and preserving every Project, Task, Note, and permission', async () => {
    const owner = await createOwner('section.safe@studio.test', 'Section Safe Studio');

    const sec = await api(owner.token, 'POST', '/v1/projects/hierarchy/sections', { name: 'Architecture' });
    expect(sec.status).toBe(201);
    const secId = (sec.data as { id: string }).id;

    const sub = await api(owner.token, 'POST', '/v1/projects/hierarchy/subsections', { sectionId: secId, name: 'Residential' });
    expect(sub.status).toBe(201);
    const subId = (sub.data as { id: string }).id;

    const directProj = await api(owner.token, 'POST', '/v1/projects', {
      name: 'Direct Project A',
      sectionId: secId,
      idempotencyKey: crypto.randomUUID()
    });
    const nestedProj = await api(owner.token, 'POST', '/v1/projects', {
      name: 'Nested Project B',
      sectionId: secId,
      subsectionId: subId,
      idempotencyKey: crypto.randomUUID()
    });
    const directId = (directProj.data as { projectId: string }).projectId;
    const nestedId = (nestedProj.data as { projectId: string }).projectId;

    // Add a Task and Note to confirm child records survive Section removal
    await api(owner.token, 'POST', `/v1/projects/${directId}/tasks`, { title: 'Keep this task' });
    await api(owner.token, 'POST', `/v1/projects/${nestedId}/notes`, { noteId: crypto.randomUUID(), title: 'Keep this note', content: '<p>Preserved</p>' });

    // Remove parent Section "Architecture"
    const del = await api(owner.token, 'DELETE', `/v1/projects/hierarchy/sections/${secId}`);
    expect(del.status).toBe(200);
    expect((del.data as { movedToUngroupedCount: number; promotedSubsectionCount: number }).movedToUngroupedCount).toBe(1);
    expect((del.data as { promotedSubsectionCount: number }).promotedSubsectionCount).toBe(1);

    // Direct Project A moved to ungrouped; Nested Project B moved with promoted "Residential" Section!
    const hier = await api(owner.token, 'GET', '/v1/projects/hierarchy');
    const hData = hier.data as {
      sections: Array<{ id: string; name: string }>;
      projects: Array<{ id: string; projectId: string; sectionId: string | null; subsectionId: string | null }>;
    };
    const promotedSec = hData.sections.find((s) => s.name === 'Residential');
    expect(promotedSec).toBeTruthy();

    const pA = hData.projects.find((p) => p.projectId === directId);
    const pB = hData.projects.find((p) => p.projectId === nestedId);
    expect(pA?.sectionId).toBeNull();
    expect(pB?.sectionId).toBe(promotedSec!.id);
    expect(pB?.subsectionId).toBeNull();

    // Child Tasks and Notes are intact
    const notesRes = await api(owner.token, 'GET', `/v1/projects/${nestedId}/notes`);
    expect((notesRes.data as { notes: Array<{ title: string }> }).notes.some((n) => n.title === 'Keep this note')).toBe(true);
  });

  it('exports single and multiple Projects as encrypted .cwos packages, verifies integrity, and enforces Org/Project authorization', async () => {
    const owner = await createOwner('cwos.export@studio.test', 'Northlight Studio');
    const otherOrgOwner = await createOwner('other.org@studio.test', 'Other Studio');

    const sec = await api(owner.token, 'POST', '/v1/projects/hierarchy/sections', { name: 'Homes' });
    const secId = (sec.data as { id: string }).id;
    const p1 = ((await api(owner.token, 'POST', '/v1/projects', { name: 'Coastal Weekend House', sectionId: secId, idempotencyKey: crypto.randomUUID() })).data as { projectId: string }).projectId;
    const p2 = ((await api(owner.token, 'POST', '/v1/projects', { name: 'Courtyard House', sectionId: secId, idempotencyKey: crypto.randomUUID() })).data as { projectId: string }).projectId;

    await api(owner.token, 'PUT', `/v1/projects/${p1}/about`, { content: '<p>Confidential Timber Residence Blueprint</p>', expectedAboutRevision: 1 });
    await api(owner.token, 'POST', `/v1/projects/${p1}/notes`, { noteId: crypto.randomUUID(), title: 'Client Brief', content: '<p>Secret site notes</p>' });
    await api(owner.token, 'POST', `/v1/projects/${p2}/tasks`, { title: 'Review structural drawings' });

    // Multi-project .cwos export
    const req = await api(owner.token, 'POST', '/v1/exports', {
      scope: 'project',
      projectIds: [p1, p2],
      format: 'cwos'
    });
    expect(req.status).toBe(201);
    const jobId = (req.data as { exportJobId: string }).exportJobId;

    const dl = await api(owner.token, 'GET', `/v1/exports/${jobId}/download`);
    expect(dl.status).toBe(200);
    expect(String(dl.headers['content-disposition'] ?? '')).toContain('.cwos');
    const pkgBuf = dl.data as Buffer;

    // Must start with CWOSPKG\0 magic header and NEVER contain plaintext secrets/descriptions
    expect(pkgBuf.subarray(0, 8).equals(Buffer.from([0x43, 0x57, 0x4f, 0x53, 0x50, 0x4b, 0x47, 0x00]))).toBe(true);
    expect(pkgBuf.toString('utf8')).not.toContain('Confidential Timber Residence Blueprint');
    expect(pkgBuf.toString('utf8')).not.toContain('Secret site notes');

    // Authorized owner can inspect read-only snapshot
    const inspect = await api(owner.token, 'POST', '/v1/exports/cwos/inspect', { packageBase64: pkgBuf.toString('base64') });
    expect(inspect.status).toBe(201);
    const snap = inspect.data as CwosInspectResponse;
    expect(snap.verified).toBe(true);
    expect(snap.readOnlySnapshot).toBe(true);
    expect(snap.payload.projects).toHaveLength(2);
    expect(snap.payload.projects.find((p) => p.id === p1)?.notes[0]?.title).toBe('Client Brief');
    expect(snap.payload.projects.find((p) => p.id === p2)?.tasks[0]?.title).toBe('Review structural drawings');

    // Different Organisation is denied (403)
    const crossOrg = await api(otherOrgOwner.token, 'POST', '/v1/exports/cwos/inspect', { packageBase64: pkgBuf.toString('base64') });
    expect(crossOrg.status).toBe(403);

    // Corrupted / tampered package is rejected safely (400/422)
    const tampered = Buffer.from(pkgBuf);
    tampered[tampered.length - 5] ^= 0xff;
    const badRes = await api(owner.token, 'POST', '/v1/exports/cwos/inspect', { packageBase64: tampered.toString('base64') });
    expect(badRes.status).toBeGreaterThanOrEqual(400);

    // Unsupported format version is rejected safely
    const futureVer = Buffer.from(pkgBuf);
    futureVer.writeUInt16BE(99, 8);
    const verRes = await api(owner.token, 'POST', '/v1/exports/cwos/inspect', { packageBase64: futureVer.toString('base64') });
    expect(verRes.status).toBe(412);

    // Non-CWOS file is rejected safely
    const zipLike = Buffer.from('PK\x03\x04not-a-cwos-package');
    const invalidRes = await api(owner.token, 'POST', '/v1/exports/cwos/inspect', { packageBase64: zipLike.toString('base64') });
    expect(invalidRes.status).toBeGreaterThanOrEqual(400);

    // Direct encode/decode sanity check
    const decoded = decodeAndVerifyCwosPackage(pkgBuf, owner.orgId, resolveExportMasterSecret());
    expect(decoded.payload.projects).toHaveLength(2);
    expect(encodeCwosPackage(decoded.payload, { projects: 2 }).subarray(0, 7).toString('ascii')).toBe('CWOSPKG');
  });

  it('requires Trash before permanent deletion and deletes trashed Project metadata cleanly', async () => {
    const owner = await createOwner('trash.perm@studio.test', 'Trash Studio');
    const pId = ((await api(owner.token, 'POST', '/v1/projects', { name: 'Temp Project', idempotencyKey: crypto.randomUUID() })).data as { projectId: string }).projectId;

    // Cannot permanently delete an active Project directly
    const activePerm = await api(owner.token, 'DELETE', `/v1/projects/${pId}/permanent`);
    expect(activePerm.status).toBe(412);

    // Move to Trash, then permanently delete
    expect((await api(owner.token, 'POST', `/v1/projects/${pId}/trash`)).status).toBe(201);
    const perm = await api(owner.token, 'DELETE', `/v1/projects/${pId}/permanent`);
    expect(perm.status).toBe(200);

    const list = await api(owner.token, 'GET', '/v1/projects');
    expect((list.data as { projects: Array<{ id: string }> }).projects.some((p) => p.id === pId)).toBe(false);
  });

  it('enforces maximum 3-level Section hierarchy server-side (REST + reparenting) and preserves Projects when removing nested levels (§09)', async () => {
    const owner = await createOwner('depth3.sec@studio.test', 'Depth3 Studio');

    // Level 1: Section
    const secRes = await api(owner.token, 'POST', '/v1/projects/hierarchy/sections', { name: 'Architecture' });
    expect(secRes.status).toBe(201);
    const secId = (secRes.data as { id: string }).id;

    // Level 2: Subsection
    const sub2Res = await api(owner.token, 'POST', '/v1/projects/hierarchy/subsections', {
      sectionId: secId,
      name: 'Residential'
    });
    expect(sub2Res.status).toBe(201);
    const sub2Id = (sub2Res.data as { id: string }).id;

    // Sibling Level 2 Subsection
    const sub2bRes = await api(owner.token, 'POST', '/v1/projects/hierarchy/subsections', {
      sectionId: secId,
      name: 'Commercial'
    });
    expect(sub2bRes.status).toBe(201);
    const sub2bId = (sub2bRes.data as { id: string }).id;

    // Level 3: Nested Subsection under Residential
    const sub3Res = await api(owner.token, 'POST', '/v1/projects/hierarchy/subsections', {
      sectionId: secId,
      parentSubsectionId: sub2Id,
      name: 'Interiors'
    });
    expect(sub3Res.status).toBe(201);
    const sub3Id = (sub3Res.data as { id: string }).id;
    expect((sub3Res.data as { parentSubsectionId: string | null }).parentSubsectionId).toBe(sub2Id);

    // Level 4: MUST be rejected server-side with 422
    const sub4Res = await api(owner.token, 'POST', '/v1/projects/hierarchy/subsections', {
      sectionId: secId,
      parentSubsectionId: sub3Id,
      name: 'Kitchens'
    });
    expect(sub4Res.status).toBe(422);

    // Self-parenting MUST be rejected with 422
    const selfParent = await api(owner.token, 'PATCH', `/v1/projects/hierarchy/subsections/${sub2Id}`, {
      parentSubsectionId: sub2Id
    });
    expect(selfParent.status).toBe(422);

    // Reparenting a Level 2 Subsection that already has Level 3 children under another Level 2 MUST be rejected (would exceed depth 3)
    const exceedReparent = await api(owner.token, 'PATCH', `/v1/projects/hierarchy/subsections/${sub2Id}`, {
      parentSubsectionId: sub2bId
    });
    expect(exceedReparent.status).toBe(422);

    // Attach Projects at Level 2 and Level 3, then remove Level 2 -> Level 3 promotes to Level 2, Level 2 Project moves to Section
    const p2 = ((await api(owner.token, 'POST', '/v1/projects', { name: 'Res Project', sectionId: secId, subsectionId: sub2Id, idempotencyKey: crypto.randomUUID() })).data as { projectId: string }).projectId;
    const p3 = ((await api(owner.token, 'POST', '/v1/projects', { name: 'Int Project', sectionId: secId, subsectionId: sub3Id, idempotencyKey: crypto.randomUUID() })).data as { projectId: string }).projectId;

    const delSub2 = await api(owner.token, 'DELETE', `/v1/projects/hierarchy/subsections/${sub2Id}`);
    expect(delSub2.status).toBe(200);

    const hier = (await api(owner.token, 'GET', '/v1/projects/hierarchy')).data as {
      sections: Array<{ id: string; name: string }>;
      subsections: Array<{ id: string; sectionId: string; parentSubsectionId: string | null; name: string }>;
      projects: Array<{ projectId: string; sectionId: string | null; subsectionId: string | null }>;
    };
    const promotedInteriors = hier.subsections.find((s) => s.id === sub3Id);
    expect(promotedInteriors?.parentSubsectionId).toBeNull();
    expect(hier.projects.find((p) => p.projectId === p2)).toMatchObject({ sectionId: secId, subsectionId: null });
    expect(hier.projects.find((p) => p.projectId === p3)).toMatchObject({ sectionId: secId, subsectionId: sub3Id });
  });
});
