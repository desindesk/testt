import { INestApplication } from '@nestjs/common';
import crypto from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { DatabaseService, TestHmacIdentityAdapter, createConfiguredNestApp } from '@cwos/api';
import { invokeNestHttp } from './http-harness';

describe('Phase 10 Integration — Organisation Library & Project Library API, Master Protection, Copy-First & Preferences', () => {
  let app: INestApplication;
  let db: DatabaseService;
  const authAdapter = new TestHmacIdentityAdapter('phase10-integration-secret-min-32c!!');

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
        user_workspace_preferences,
        section_file_contexts,
        source_inclusions,
        physical_source_identities,
        storage_connections,
        project_direct_grants,
        projects,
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
    orgId?: string;
    role?: 'owner' | 'admin' | 'member';
  }) {
    const accountId = crypto.randomUUID();
    await db.query(
      `INSERT INTO accounts (id, canonical_email, email_verified_at, display_name)
       VALUES ($1, $2, now(), $3)`,
      [accountId, params.email, params.sub]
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
    const headers = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };

    let orgId = params.orgId;
    let membershipId = '';
    if (!orgId) {
      const orgRes = await req('/v1/orgs', {
        method: 'POST',
        headers,
        body: JSON.stringify({ displayName: 'Phase 10 Studio' })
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

  it('enforces Org Library ACLs, file-only descriptions, protected master inclusion guard, copy-first metadata independence, and independent preferences', async () => {
    const owner = await seedActor({ email: 'owner@p10.test', sub: 'auth0|p10-owner' });
    const member = await seedActor({
      email: 'member@p10.test',
      sub: 'auth0|p10-member',
      orgId: owner.orgId,
      role: 'member'
    });
    const projectA = await createProject(owner.headers, 'Civic Centre');
    const projectB = await createProject(owner.headers, 'Botanic Pavilion');

    // Grant member Edit access on Project A and Project B
    await req(`/v1/projects/${projectA}/direct-grants/${member.membershipId}`, {
      method: 'PUT',
      headers: owner.headers,
      body: JSON.stringify({ level: 'edit' })
    });
    await req(`/v1/projects/${projectB}/direct-grants/${member.membershipId}`, {
      method: 'PUT',
      headers: owner.headers,
      body: JSON.stringify({ level: 'edit' })
    });

    // Register shared NAS connection, master folder, and master file
    const conn = (await (
      await req('/v1/sources', {
        method: 'POST',
        headers: owner.headers,
        body: JSON.stringify({
          providerKind: 'nas_smb',
          displayName: 'Studio Library NAS',
          providerAccountRef: 'smb://nas/library',
          deviceId: crypto.randomUUID()
        })
      })
    ).json()) as { connectionId: string };

    const folderIdent = (await (
      await req('/v1/sources/identities', {
        method: 'POST',
        headers: owner.headers,
        body: JSON.stringify({
          providerKind: 'nas_smb',
          providerObjectId: 'nas:dir-materials',
          lastVerifiedName: 'Materials',
          isDirectory: true
        })
      })
    ).json()) as { physicalIdentityId?: string; identityId?: string; id?: string };
    const folderPhysId = folderIdent.physicalIdentityId ?? folderIdent.identityId ?? folderIdent.id!;

    const masterIdent = (await (
      await req('/v1/sources/identities', {
        method: 'POST',
        headers: owner.headers,
        body: JSON.stringify({
          providerKind: 'nas_smb',
          providerObjectId: 'nas:oak-master',
          lastVerifiedName: 'OakVeneer.jpg',
          isDirectory: false
        })
      })
    ).json()) as { physicalIdentityId?: string; identityId?: string; id?: string };
    const masterPhysId = masterIdent.physicalIdentityId ?? masterIdent.identityId ?? masterIdent.id!;

    // Ordinary Member CANNOT add to Organisation Library
    const memberAddMaster = await req('/v1/sources/inclusions', {
      method: 'POST',
      headers: member.headers,
      body: JSON.stringify({
        connectionId: conn.connectionId,
        sectionScope: 'organisation_library',
        physicalIdentityId: masterPhysId,
        isFolderRoot: false,
        displayNameSnapshot: 'OakVeneer.jpg'
      })
    });
    expect(memberAddMaster.status).toBe(403);

    // Owner adds folder + master file to Organisation Library
    const folderInc = (await (
      await req('/v1/sources/inclusions', {
        method: 'POST',
        headers: owner.headers,
        body: JSON.stringify({
          connectionId: conn.connectionId,
          sectionScope: 'organisation_library',
          physicalIdentityId: folderPhysId,
          isFolderRoot: true,
          isDirectory: true,
          relativePath: 'Materials',
          displayNameSnapshot: 'Materials'
        })
      })
    ).json()) as { inclusionId: string };

    const masterInc = (await (
      await req('/v1/sources/inclusions', {
        method: 'POST',
        headers: owner.headers,
        body: JSON.stringify({
          connectionId: conn.connectionId,
          sectionScope: 'organisation_library',
          physicalIdentityId: masterPhysId,
          isFolderRoot: false,
          isDirectory: false,
          relativePath: 'Materials/OakVeneer.jpg',
          parentRelativePath: 'Materials',
          displayNameSnapshot: 'OakVeneer.jpg'
        })
      })
    ).json()) as { inclusionId: string };

    // Folders CANNOT have Library descriptions!
    const folderDescReject = await req(`/v1/sources/inclusions/${folderInc.inclusionId}/metadata`, {
      method: 'PATCH',
      headers: owner.headers,
      body: JSON.stringify({ description: 'Illegal folder description' })
    });
    expect(folderDescReject.status).toBe(422);

    // Owner sets master file description; Member CANNOT edit master description
    const masterDescOk = await req(`/v1/sources/inclusions/${masterInc.inclusionId}/metadata`, {
      method: 'PATCH',
      headers: owner.headers,
      body: JSON.stringify({ description: 'Standard studio warm oak veneer' })
    });
    expect(masterDescOk.status).toBe(200);

    const memberEditMasterDesc = await req(`/v1/sources/inclusions/${masterInc.inclusionId}/metadata`, {
      method: 'PATCH',
      headers: member.headers,
      body: JSON.stringify({ description: 'Unauthorized edit' })
    });
    expect(memberEditMasterDesc.status).toBe(403);

    // The list says which version it shows, so the same person can change a description again and again.
    for (const description of ['Second thought', 'Standard studio warm oak veneer']) {
      const { entries } = (await (await req('/v1/sources/organisation-library', { headers: owner.headers })).json()) as { entries: Array<{ displayName: string; contextMetadata: { rowRevision: number; fieldRevisions: Record<string, number> } }> };
      const { rowRevision, fieldRevisions } = entries.find((e) => e.displayName === 'OakVeneer.jpg')!.contextMetadata;
      const again = (base: Record<string, number>) => req(`/v1/sources/inclusions/${masterInc.inclusionId}/metadata`, {
        method: 'PATCH', headers: owner.headers, body: JSON.stringify({ description, expectedRevision: rowRevision, baseFieldRevisions: base })
      });
      const old = await again({ ...fieldRevisions, description: fieldRevisions.description! - 1 });
      expect(old.status).toBe(409);
      expect(((await old.json()) as { message: string }).message).toContain('Someone else changed the description at the same time.');
      expect((await again(fieldRevisions)).status).toBe(200);
    }

    // Member CAN browse Organisation Library & search master description
    const orgLibRes = await req('/v1/sources/organisation-library', { headers: member.headers });
    expect(orgLibRes.status).toBe(200);
    const orgLib = (await orgLibRes.json()) as {
      entries: Array<{ displayName: string; contextMetadata: { description: string } | null }>;
    };
    expect(orgLib.entries.find((e) => e.displayName === 'OakVeneer.jpg')?.contextMetadata?.description).toBe(
      'Standard studio warm oak veneer'
    );

    const searchLib = (await (
      await req('/v1/search', {
        method: 'POST',
        headers: member.headers,
        body: JSON.stringify({ query: 'warm oak veneer' })
      })
    ).json()) as { evidence: Array<{ sourceTitle: string }> };
    expect(searchLib.evidence.some((e) => e.sourceTitle === 'OakVeneer.jpg')).toBe(true);

    // Protected master guard: including verified Org Library master directly into Project Library by reference is REJECTED (409)
    const directMasterRef = await req('/v1/sources/inclusions', {
      method: 'POST',
      headers: member.headers,
      body: JSON.stringify({
        connectionId: conn.connectionId,
        projectId: projectA,
        sectionScope: 'project_library',
        physicalIdentityId: masterPhysId,
        isFolderRoot: false,
        displayNameSnapshot: 'OakVeneer.jpg'
      })
    });
    expect(directMasterRef.status).toBe(409);

    // Copy-first: Member with Project Edit creates independent physical copy into Project A Library
    const copyIdent = (await (
      await req('/v1/sources/identities', {
        method: 'POST',
        headers: member.headers,
        body: JSON.stringify({
          providerKind: 'nas_smb',
          providerObjectId: 'nas:projA-oak-copy',
          lastVerifiedName: 'OakVeneer.jpg',
          isDirectory: false
        })
      })
    ).json()) as { physicalIdentityId?: string; identityId?: string; id?: string };
    const copyPhysId = copyIdent.physicalIdentityId ?? copyIdent.identityId ?? copyIdent.id!;

    const copyRes = await req('/v1/sources/library/copy-to-project', {
      method: 'POST',
      headers: member.headers,
      body: JSON.stringify({
        sourceInclusionId: masterInc.inclusionId,
        destinationProjectId: projectA,
        destinationSectionScope: 'project_library',
        destinationConnectionId: conn.connectionId,
        newPhysicalIdentityId: copyPhysId,
        displayName: 'OakVeneer.jpg'
      })
    });
    expect(copyRes.status).toBe(201);
    const copied = (await copyRes.json()) as { inclusionId: string; copiedDescription: string | null };
    expect(copied.copiedDescription).toBe('Standard studio warm oak veneer');

    // Editing Project A copy description does NOT change Organisation Library master description
    await req(`/v1/sources/inclusions/${copied.inclusionId}/metadata`, {
      method: 'PATCH',
      headers: member.headers,
      body: JSON.stringify({ description: 'Civic Centre lobby oak custom stain' })
    });
    const masterAfter = (await (
      await req('/v1/sources/organisation-library', { headers: owner.headers })
    ).json()) as {
      entries: Array<{ displayName: string; contextMetadata: { description: string } | null }>;
    };
    expect(masterAfter.entries.find((e) => e.displayName === 'OakVeneer.jpg')?.contextMetadata?.description).toBe(
      'Standard studio warm oak veneer'
    );

    // Cross-Project Library transfer (Project A Library -> Project B Library) is REJECTED (403)
    const crossProjCopy = await req('/v1/sources/library/copy-to-project', {
      method: 'POST',
      headers: member.headers,
      body: JSON.stringify({
        sourceInclusionId: copied.inclusionId,
        destinationProjectId: projectB,
        destinationSectionScope: 'project_library',
        destinationConnectionId: conn.connectionId,
        newPhysicalIdentityId: crypto.randomUUID(),
        displayName: 'OakVeneer.jpg'
      })
    });
    expect(crossProjCopy.status).toBe(403);

    // Independent personal preferences for Org Library vs Project Library
    await req('/v1/sources/preferences/organisation-library', {
      method: 'PATCH',
      headers: member.headers,
      body: JSON.stringify({ layout: 'gallery', sortBy: 'file_type', showDescriptions: false })
    });
    await req('/v1/sources/preferences/project-library', {
      method: 'PATCH',
      headers: member.headers,
      body: JSON.stringify({ layout: 'list', sortBy: 'date_modified', showDescriptions: true })
    });

    const orgPrefs = (await (
      await req('/v1/sources/preferences/organisation-library', { headers: member.headers })
    ).json()) as { layout: string; sortBy: string; showDescriptions: boolean };
    const projPrefs = (await (
      await req('/v1/sources/preferences/project-library', { headers: member.headers })
    ).json()) as { layout: string; sortBy: string; showDescriptions: boolean };
    expect(orgPrefs).toMatchObject({ layout: 'gallery', sortBy: 'file_type', showDescriptions: false });
    expect(projPrefs).toMatchObject({ layout: 'list', sortBy: 'date_modified', showDescriptions: true });
  });
});
