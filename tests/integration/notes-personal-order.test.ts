import { INestApplication } from '@nestjs/common';
import crypto from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { DatabaseService, TestHmacIdentityAdapter, createConfiguredNestApp } from '@cwos/api';
import { invokeNestHttp } from './http-harness';

describe('Personal Notes order', () => {
  let app: INestApplication;
  let db: DatabaseService;
  const authAdapter = new TestHmacIdentityAdapter('notes-order-integration-secret-32c!!');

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
        project_note_attachment_defaults,
        project_note_attachments,
        project_note_revisions,
        project_notes,
        project_note_categories,
        project_about_revisions,
        user_workspace_preferences,
        section_file_contexts,
        source_inclusions,
        physical_source_identities,
        storage_connections,
        sync_conflicts,
        sync_change_log,
        sync_operations,
        projects,
        org_invitations,
        memberships,
        organisations,
        auth_identities,
        accounts
      RESTART IDENTITY CASCADE;
    `);
  });

  async function seedActor(params: {
    email: string;
    sub: string;
    name: string;
    orgId?: string;
    role?: 'owner' | 'admin' | 'member';
  }) {
    const accountId = crypto.randomUUID();
    await db.query(
      `INSERT INTO accounts (id, canonical_email, email_verified_at, display_name)
       VALUES ($1, $2, now(), $3)`,
      [accountId, params.email, params.name]
    );
    await db.query(
      `INSERT INTO auth_identities (account_id, issuer, provider_subject)
       VALUES ($1, 'auth0', $2)`,
      [accountId, params.sub]
    );

    const token = authAdapter.signToken({
      issuer: 'auth0',
      providerSubject: params.sub,
      email: params.email,
      emailVerified: true
    });
    const headers = {
      authorization: `Bearer ${token}`,
      'content-type': 'application/json'
    };

    let orgId = params.orgId;
    let membershipId = '';
    if (!orgId) {
      const orgRes = await req('/v1/orgs', {
        method: 'POST',
        headers,
        body: JSON.stringify({ displayName: 'Phase 08 Studio' })
      });
      expect(orgRes.status).toBe(201);
      const orgBody = (await orgRes.json()) as { orgId: string; membershipId: string };
      orgId = orgBody.orgId;
      membershipId = orgBody.membershipId;
    } else {
      membershipId = crypto.randomUUID();
      const role = params.role ?? 'member';
      await db.query(
        `INSERT INTO memberships (id, org_id, account_id, role, state, activation_generation)
         VALUES ($1, $2, $3, $4, 'active', 1)`,
        [membershipId, orgId, accountId, role]
      );
    }

    return { accountId, orgId, membershipId, headers };
  }

  async function createProject(headers: Record<string, string>, name = 'Civic Pavilion') {
    const res = await req('/v1/projects', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        name,
        idempotencyKey: crypto.randomUUID()
      })
    });
    expect(res.status).toBe(201);
    const body = (await res.json()) as { id?: string; projectId?: string; name?: string };
    return { id: body.projectId ?? body.id!, name };
  }

  async function createNote(headers: Record<string, string>, projectId: string, title: string) {
    const res = await req(`/v1/projects/${projectId}/notes`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ title, content: '<p>Body</p>' })
    });
    expect(res.status).toBe(201);
    return ((await res.json()) as { id: string }).id;
  }

  const putOrder = (headers: Record<string, string>, projectId: string, noteIds: string[]) =>
    req(`/v1/projects/${projectId}/notes-order`, { method: 'PUT', headers, body: JSON.stringify({ noteIds }) });
  const getOrder = async (headers: Record<string, string>, projectId: string) =>
    ((await (await req(`/v1/projects/${projectId}/notes-order`, { headers })).json()) as { noteIds: string[] }).noteIds;

  it('keeps each person their own Notes order, drops foreign Notes and refuses people without access', async () => {
    const owner = await seedActor({ email: 'order-owner@notes.test', sub: 'order-o', name: 'Owner' });
    const viewer = await seedActor({ email: 'order-viewer@notes.test', sub: 'order-v', name: 'Viewer', orgId: owner.orgId });
    const outsider = await seedActor({ email: 'order-out@notes.test', sub: 'order-x', name: 'Outsider', orgId: owner.orgId });
    const project = await createProject(owner.headers, 'Harbour Library');
    const other = await createProject(owner.headers, 'Other Project');
    const a = await createNote(owner.headers, project.id, 'Brief');
    const b = await createNote(owner.headers, project.id, 'Site visit');
    const c = await createNote(owner.headers, project.id, 'Budget');
    const foreign = await createNote(owner.headers, other.id, 'Elsewhere');
    expect((await req(`/v1/projects/${project.id}/direct-grants/${viewer.membershipId}`, {
      method: 'PUT', headers: owner.headers, body: JSON.stringify({ level: 'view' })
    })).status).toBe(200);

    // Unknown ids and another Project's Note are dropped, and the result is what was stored.
    const saved = await putOrder(owner.headers, project.id, [c, foreign, a, crypto.randomUUID(), b, a]);
    expect(saved.status).toBe(200);
    expect(((await saved.json()) as { noteIds: string[] }).noteIds).toEqual([c, a, b]);
    expect(await getOrder(owner.headers, project.id)).toEqual([c, a, b]);
    expect(await getOrder(owner.headers, other.id)).toEqual([]);

    // View access is enough to arrange Notes for yourself, and it never changes anyone else's order.
    expect((await putOrder(viewer.headers, project.id, [b, c, a])).status).toBe(200);
    expect(await getOrder(viewer.headers, project.id)).toEqual([b, c, a]);
    expect(await getOrder(owner.headers, project.id)).toEqual([c, a, b]);

    // Other personal Notes preferences survive.
    expect((await req('/v1/preferences/notes-view', { method: 'PATCH', headers: owner.headers, body: JSON.stringify({ sortBy: 'manual' }) })).status).toBe(200);
    expect(await getOrder(owner.headers, project.id)).toEqual([c, a, b]);
    const prefs = (await (await req('/v1/preferences/notes-view', { headers: owner.headers })).json()) as { sortBy: string };
    expect(prefs.sortBy).toBe('manual');

    // No Project access: refused, and nothing is stored.
    expect((await req(`/v1/projects/${project.id}/notes-order`, { headers: outsider.headers })).status).toBe(403);
    expect((await putOrder(outsider.headers, project.id, [a])).status).toBe(403);
    const stored = await db.query<{ count: string }>(
      `SELECT count(*)::text AS count FROM user_workspace_preferences WHERE account_id = $1`, [outsider.accountId]);
    expect(stored.rows[0]!.count).toBe('0');
  });
});
