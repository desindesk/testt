import { INestApplication } from '@nestjs/common';
import crypto from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { DatabaseService, TestHmacIdentityAdapter, createConfiguredNestApp } from '@cwos/api';
import { invokeNestHttp } from './http-harness';

describe('Phase 22 Integration — Unified Search Runtime, DEF-005 Regression & Isolation', () => {
  let app: INestApplication;
  let db: DatabaseService;
  const authAdapter = new TestHmacIdentityAdapter('phase22-search-integration-secret!!');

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
        continuity_schedule_items,
        continuity_task_records,
        project_notes,
        person_contacts,
        company_contacts,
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

  function bearer(token: string) {
    return { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };
  }

  async function seedActor(params: {
    email: string;
    sub: string;
    displayName: string;
    orgId?: string;
    role?: 'member' | 'admin';
  }) {
    const accountId = crypto.randomUUID();
    await db.query(
      `INSERT INTO accounts (id, canonical_email, email_verified_at, display_name) VALUES ($1, $2, now(), $3)`,
      [accountId, params.email, params.displayName]
    );
    await db.query(
      `INSERT INTO auth_identities (account_id, issuer, provider_subject) VALUES ($1, 'auth0', $2)`,
      [accountId, params.sub]
    );
    const token = authAdapter.signToken({
      issuer: 'auth0',
      providerSubject: params.sub,
      email: params.email,
      emailVerified: true
    });
    const headers = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };
    let orgId = params.orgId;
    if (!orgId) {
      const orgRes = await req('/v1/orgs', {
        method: 'POST',
        headers,
        body: JSON.stringify({ displayName: 'Meridian Studio' })
      });
      expect(orgRes.status).toBe(201);
      const oRow = await db.query<{ id: string }>('SELECT id FROM organisations ORDER BY created_at DESC LIMIT 1');
      orgId = oRow.rows[0]!.id;
    } else {
      await db.query(
        `INSERT INTO memberships (org_id, account_id, role, state) VALUES ($1, $2, $3, 'active')`,
        [orgId, accountId, params.role ?? 'member']
      );
    }
    return { accountId, orgId, token, headers };
  }

  it('reproduces and passes DEF-005 ("Facade"), enforces Project scope, private Board isolation, Trash exclusion, and server resilience without AI', async () => {
    const owner = await seedActor({
      email: 'owner.facade@studio.test',
      sub: 'p22-owner',
      displayName: 'Elena Facade Lead'
    });
    const member = await seedActor({
      email: 'member.priya@studio.test',
      sub: 'p22-member',
      displayName: 'Priya Nair',
      orgId: owner.orgId,
      role: 'member'
    });
    const ownerToken = owner.token;
    const memberToken = member.token;

    // 3. Seed Projects A & B, Note, Task, Team, Contacts, and Owner's Private Board
    const projectAId = crypto.randomUUID();
    const projectBId = crypto.randomUUID();
    const mRow = await db.query<{ id: string }>(
      `SELECT id FROM memberships WHERE org_id = $1 AND account_id = $2 LIMIT 1`,
      [owner.orgId, owner.accountId]
    );
    const ownerMemId = mRow.rows[0]!.id;
    await db.query(
      `INSERT INTO projects (id, org_id, name, lifecycle, creator_membership_id)
       VALUES ($1, $2, 'Harbourfront Facade Tower', 'active', $4),
              ($3, $2, 'Secret Facade Vault', 'active', $4)`,
      [projectAId, owner.orgId, projectBId, ownerMemId]
    );

    const noteRes = await req(`/v1/projects/${projectAId}/notes`, {
      method: 'POST',
      headers: bearer(ownerToken),
      body: JSON.stringify({ title: 'Facade Acoustic Spec', content: 'Double-glazed facade strategy.' })
    });
    expect(noteRes.status).toBe(201);
    const noteRow = await db.query<{ id: string }>(
      `SELECT id FROM project_notes WHERE project_id = $1 LIMIT 1`,
      [projectAId]
    );
    const noteId = noteRow.rows[0]?.id;

    await req('/v1/tasks', {
      method: 'POST',
      headers: bearer(ownerToken),
      body: JSON.stringify({ title: 'Review Facade Shop Drawings', projectId: projectAId })
    });

    await req('/v1/teams', {
      method: 'POST',
      headers: bearer(ownerToken),
      body: JSON.stringify({ name: 'Facade & Envelope Studio' })
    });

    await req('/v1/contacts/people', {
      method: 'POST',
      headers: bearer(ownerToken),
      body: JSON.stringify({ name: 'Arjun Facade Consultant', designation: 'Principal' })
    });

    await req('/v1/contacts/companies', {
      method: 'POST',
      headers: bearer(ownerToken),
      body: JSON.stringify({ name: 'Facade Systems Ltd' })
    });

    await req('/v1/boards', {
      method: 'POST',
      headers: bearer(ownerToken),
      body: JSON.stringify({ name: 'My Private Facade Board', description: 'Private owner board' })
    });

    // 4. Home Search for "Facade" (DEF-005 regression — MUST return 200 OK without AI!)
    const homeSearch = await req('/v1/search', {
      method: 'POST',
      headers: bearer(ownerToken),
      body: JSON.stringify({ query: 'Facade' })
    });
    expect([200, 201]).toContain(homeSearch.status);
    const homeBody = (await homeSearch.json()) as { evidence: Array<{ sourceType: string; sourceTitle?: string }> };
    const types = new Set(homeBody.evidence.map((e) => e.sourceType));
    expect(types.has('project')).toBe(true);
    expect(types.has('project_note')).toBe(true);
    expect(types.has('task')).toBe(true);
    expect(types.has('team')).toBe(true);
    expect(types.has('person_contact')).toBe(true);
    expect(types.has('company_contact')).toBe(true);
    expect(types.has('personal_board')).toBe(true);
    expect(types.has('member')).toBe(true);

    // 5. Project-scoped Search excludes Project B
    const scopedSearch = await req('/v1/search', {
      method: 'POST',
      headers: bearer(ownerToken),
      body: JSON.stringify({ query: 'Facade', projectId: projectAId })
    });
    expect([200, 201]).toContain(scopedSearch.status);
    const scopedBody = (await scopedSearch.json()) as { evidence: Array<{ projectId?: string; sourceRecordId: string }> };
    expect(scopedBody.evidence.some((e) => e.projectId === projectBId || e.sourceRecordId === projectBId)).toBe(false);

    // 6. Member isolation: cannot see Owner's private Board or inaccessible Project B
    const memberSearch = await req('/v1/search', {
      method: 'POST',
      headers: bearer(memberToken),
      body: JSON.stringify({ query: 'Facade' })
    });
    expect([200, 201]).toContain(memberSearch.status);
    const memberBody = (await memberSearch.json()) as { evidence: Array<{ sourceType: string; sourceTitle?: string }> };
    expect(memberBody.evidence.some((e) => e.sourceTitle?.includes('My Private Facade Board'))).toBe(false);
    expect(memberBody.evidence.some((e) => e.sourceTitle?.includes('Secret Facade Vault'))).toBe(false);

    // 7. Trash Note -> immediately excluded from active Search
    if (noteId) {
      await db.query(`UPDATE project_notes SET lifecycle = 'trashed' WHERE id = $1`, [noteId]);
      const afterTrash = await req('/v1/search', {
        method: 'POST',
        headers: bearer(ownerToken),
        body: JSON.stringify({ query: 'Facade Acoustic Spec', projectId: projectAId })
      });
      expect([200, 201]).toContain(afterTrash.status);
      const afterTrashBody = (await afterTrash.json()) as { evidence: Array<{ sourceRecordId: string }> };
      expect(afterTrashBody.evidence.some((e) => e.sourceRecordId === noteId)).toBe(false);
    }

    // 8. Board Picker Search works without AI
    const pickerRes = await req('/v1/boards/picker-browse?q=Facade', {
      method: 'GET',
      headers: bearer(ownerToken)
    });
    expect(pickerRes.status).toBe(200);
    const pickerItems = ((await pickerRes.json()) as { items: Array<{ label: string }> }).items;
    expect(pickerItems.some((i) => i.label.includes('Harbourfront Facade Tower'))).toBe(true);

    // 9. Recoverable invalid query (empty query -> 400) does NOT crash server; next valid query succeeds
    const badRes = await req('/v1/search', {
      method: 'POST',
      headers: bearer(ownerToken),
      body: JSON.stringify({ query: '   ' })
    });
    expect(badRes.status).toBe(400);

    const followUp = await req('/v1/search', {
      method: 'POST',
      headers: bearer(ownerToken),
      body: JSON.stringify({ query: 'Harbourfront' })
    });
    expect([200, 201]).toContain(followUp.status);
  });
});
