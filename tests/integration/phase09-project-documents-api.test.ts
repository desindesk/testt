import { INestApplication } from '@nestjs/common';
import crypto from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { DatabaseService, TestHmacIdentityAdapter, createConfiguredNestApp } from '@cwos/api';
import { invokeNestHttp } from './http-harness';

describe('Phase 09 Integration — Project Documents Separation, Deduplication, Privacy, Preferences & Search', () => {
  let app: INestApplication;
  let db: DatabaseService;
  const authAdapter = new TestHmacIdentityAdapter('phase09-integration-secret-min-32c!!');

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
        projects,
        memberships,
        organisations,
        auth_identities,
        accounts
      RESTART IDENTITY CASCADE;
    `);
  });

  async function seedOwner(email: string, sub: string) {
    const accountId = crypto.randomUUID();
    await db.query(
      `INSERT INTO accounts (id, canonical_email, email_verified_at, display_name)
       VALUES ($1, $2, now(), 'Phase 09 Lead')`,
      [accountId, email]
    );
    await db.query(
      `INSERT INTO auth_identities (account_id, issuer, provider_subject)
       VALUES ($1, 'auth0', $2)`,
      [accountId, sub]
    );
    const token = authAdapter.signToken({
      issuer: 'auth0',
      providerSubject: sub,
      email,
      emailVerified: true
    });
    const headers = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };
    const orgRes = await req('/v1/orgs', {
      method: 'POST',
      headers,
      body: JSON.stringify({ displayName: 'Phase 09 Studio' })
    });
    expect(orgRes.status).toBe(201);
    const { orgId } = (await orgRes.json()) as { orgId: string };

    const projRes = await req('/v1/projects', {
      method: 'POST',
      headers,
      body: JSON.stringify({ name: 'Harbour Bridge', idempotencyKey: crypto.randomUUID() })
    });
    expect(projRes.status).toBe(201);
    const projBody = (await projRes.json()) as { projectId?: string; id?: string };
    return { accountId, orgId, projectId: projBody.projectId ?? projBody.id!, headers };
  }

  it('keeps Project Documents strictly separate from Work Space, rejects user-maintained metadata, and deduplicates overlapping sources', async () => {
    const { projectId, headers } = await seedOwner('p9-sep@studio.test', 'auth0|p9-sep');

    const connRes = await req('/v1/sources', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        providerKind: 'nas_smb',
        displayName: 'Studio NAS',
        providerAccountRef: 'smb://nas/docs',
        deviceId: crypto.randomUUID()
      })
    });
    const { connectionId } = (await connRes.json()) as { connectionId: string };

    const identRes = await req('/v1/sources/identities', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        providerKind: 'nas_smb',
        providerObjectId: 'nas:permit-01',
        lastVerifiedName: 'BuildingPermit.pdf',
        isDirectory: false
      })
    });
    const identBody = (await identRes.json()) as { physicalIdentityId?: string; identityId?: string; id?: string };
    const physId = identBody.physicalIdentityId ?? identBody.identityId ?? identBody.id!;

    // Include in Work Space with Work Space metadata
    const wsIncRes = await req('/v1/sources/inclusions', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        connectionId,
        projectId,
        sectionScope: 'work_space',
        physicalIdentityId: physId,
        isFolderRoot: false,
        displayNameSnapshot: 'BuildingPermit.pdf'
      })
    });
    expect(wsIncRes.status).toBe(201);
    const wsInc = (await wsIncRes.json()) as { inclusionId: string };

    await req(`/v1/sources/inclusions/${wsInc.inclusionId}/metadata`, {
      method: 'PATCH',
      headers,
      body: JSON.stringify({ description: 'Work Space internal note', progress: 'In Progress' })
    });

    // Project Documents MUST NOT automatically mirror Work Space
    const docsEmpty = (await (
      await req(`/v1/sources/projects/${projectId}/documents`, { headers })
    ).json()) as { entries: unknown[] };
    expect(docsEmpty.entries).toHaveLength(0);

    // Deliberately include the same physical file in Project Documents (twice via overlapping paths)
    const docInc1 = (await (
      await req('/v1/sources/inclusions', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          connectionId,
          projectId,
          sectionScope: 'project_documents',
          physicalIdentityId: physId,
          isFolderRoot: false,
          relativePath: 'Approvals/BuildingPermit.pdf',
          parentRelativePath: 'Approvals',
          displayNameSnapshot: 'BuildingPermit.pdf'
        })
      })
    ).json()) as { inclusionId: string };

    const docInc2 = (await (
      await req('/v1/sources/inclusions', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          connectionId,
          projectId,
          sectionScope: 'project_documents',
          physicalIdentityId: physId,
          isFolderRoot: false,
          relativePath: 'BuildingPermit.pdf',
          parentRelativePath: '',
          displayNameSnapshot: 'BuildingPermit.pdf'
        })
      })
    ).json()) as { inclusionId: string };

    // Deduplicated to 1 visible entry with contextMetadata === null
    const docsPopulated = (await (
      await req(`/v1/sources/projects/${projectId}/documents`, { headers })
    ).json()) as {
      entries: Array<{
        primaryInclusionId: string;
        displayName: string;
        contextMetadata: unknown;
        overlappingInclusionIds: string[];
      }>;
    };
    expect(docsPopulated.entries).toHaveLength(1);
    expect(docsPopulated.entries[0]!.displayName).toBe('BuildingPermit.pdf');
    expect(docsPopulated.entries[0]!.contextMetadata).toBeNull();
    expect(docsPopulated.entries[0]!.overlappingInclusionIds).toHaveLength(2);

    // Project Documents MUST reject user-maintained Description/Stage/Progress/Reference Number metadata!
    const metaReject = await req(`/v1/sources/inclusions/${docInc1.inclusionId}/metadata`, {
      method: 'PATCH',
      headers,
      body: JSON.stringify({ description: 'Illegal Document metadata' })
    });
    expect(metaReject.status).toBe(403);

    // Search exposes authorised Project Document filename
    const searchHit = (await (
      await req('/v1/search', {
        method: 'POST',
        headers,
        body: JSON.stringify({ query: 'BuildingPermit', projectId })
      })
    ).json()) as { evidence: Array<{ sourceType: string; sourceTitle: string }> };
    expect(searchHit.evidence.some((e) => e.sourceType === 'file_metadata' && e.sourceTitle === 'BuildingPermit.pdf')).toBe(
      true
    );

    // Hiding only one overlapping inclusion keeps the surviving independent inclusion visible!
    await req(`/v1/sources/inclusions/${docInc1.inclusionId}/visibility`, {
      method: 'PATCH',
      headers,
      body: JSON.stringify({ hiddenFromSection: true })
    });
    const docsSurvivingOverlap = (await (
      await req(`/v1/sources/projects/${projectId}/documents`, { headers })
    ).json()) as { entries: unknown[] };
    expect(docsSurvivingOverlap.entries).toHaveLength(1);

    // Hiding the remaining inclusion hides it from Project Documents & Search without affecting Work Space
    await req(`/v1/sources/inclusions/${docInc2.inclusionId}/visibility`, {
      method: 'PATCH',
      headers,
      body: JSON.stringify({ hiddenFromSection: true })
    });
    const docsAfterHide = (await (
      await req(`/v1/sources/projects/${projectId}/documents`, { headers })
    ).json()) as { entries: unknown[] };
    expect(docsAfterHide.entries).toHaveLength(0);

    const searchAfterHide = (await (
      await req('/v1/search', {
        method: 'POST',
        headers,
        body: JSON.stringify({ query: 'BuildingPermit', projectId })
      })
    ).json()) as { evidence: Array<{ sourceVersion: string }> };
    // Hidden from Project Documents only; the independent Work Space inclusion stays searchable.
    expect(searchAfterHide.evidence.filter((e) => e.sourceVersion === 'project_documents:v1')).toHaveLength(0);
    expect(searchAfterHide.evidence.some((e) => e.sourceVersion === 'work_space:v1')).toBe(true);

    const docsWithHidden = (await (
      await req(`/v1/sources/projects/${projectId}/documents?includeHidden=true`, { headers })
    ).json()) as { entries: unknown[] };
    expect(docsWithHidden.entries).toHaveLength(1);

    const wsStillVisible = (await (
      await req(`/v1/sources/projects/${projectId}/work-space`, { headers })
    ).json()) as { entries: unknown[] };
    expect(wsStillVisible.entries).toHaveLength(1);
  });

  it('persists personal Project Documents Sort preferences without clobbering Work Space or Notes preferences and masks revoked provider filenames', async () => {
    const { projectId, headers } = await seedOwner('p9-prefs@studio.test', 'auth0|p9-prefs');

    // Update Notes preferences, Work Space preferences, and Project Documents preferences
    await req('/v1/preferences/notes-view', {
      method: 'PATCH',
      headers,
      body: JSON.stringify({ showCategory: false, sortBy: 'name_asc' })
    });
    await req('/v1/sources/preferences/project-documents', {
      method: 'PATCH',
      headers,
      body: JSON.stringify({ sortBy: 'last_modified_desc', expandedFolderKeys: ['c1:Contracts'] })
    });
    await req('/v1/sources/preferences/work-space', {
      method: 'PATCH',
      headers,
      body: JSON.stringify({
        showFolderCounts: false,
        sortBy: 'stage',
        columnOrder: ['description', 'stage', 'progress', 'referenceNumber', 'application'],
        columnWidths: {},
        expandedFolderKeys: []
      })
    });

    // All three personal preferences survive independently!
    const docPrefs = (await (
      await req('/v1/sources/preferences/project-documents', { headers })
    ).json()) as { sortBy: string; expandedFolderKeys: string[] };
    expect(docPrefs.sortBy).toBe('last_modified_desc');
    expect(docPrefs.expandedFolderKeys).toEqual(['c1:Contracts']);

    const notesPrefs = (await (
      await req('/v1/preferences/notes-view', { headers })
    ).json()) as { showCategory: boolean };
    expect(notesPrefs.showCategory).toBe(false);

    // Revoked storage connection masks protected filename & path in Documents API and hides from Search
    const connRes = await req('/v1/sources', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        providerKind: 'google_drive',
        displayName: 'Private Drive',
        providerAccountRef: 'gdrive:private',
        deviceId: crypto.randomUUID()
      })
    });
    const { connectionId } = (await connRes.json()) as { connectionId: string };
    const identRes = await req('/v1/sources/identities', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        providerKind: 'google_drive',
        providerObjectId: 'gd:secret-1',
        lastVerifiedName: 'TopSecretContract.pdf',
        isDirectory: false
      })
    });
    const identBody = (await identRes.json()) as { physicalIdentityId?: string; identityId?: string; id?: string };
    const physId = identBody.physicalIdentityId ?? identBody.identityId ?? identBody.id!;

    await req('/v1/sources/inclusions', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        connectionId,
        projectId,
        sectionScope: 'project_documents',
        physicalIdentityId: physId,
        isFolderRoot: false,
        relativePath: 'Confidential/TopSecretContract.pdf',
        displayNameSnapshot: 'TopSecretContract.pdf'
      })
    });

    // Simulate provider permission revocation
    await db.query(`UPDATE storage_connections SET connection_state = 'permission_revoked' WHERE id = $1`, [
      connectionId
    ]);

    const revokedDocs = (await (
      await req(`/v1/sources/projects/${projectId}/documents`, { headers })
    ).json()) as {
      entries: Array<{ displayName: string; relativePath: string; storageLocationLabel: string | null }>;
    };
    expect(revokedDocs.entries).toHaveLength(1);
    expect(revokedDocs.entries[0]!.displayName).toBe('Unavailable file (no storage access)');
    expect(revokedDocs.entries[0]!.relativePath).toBe('');
    expect(revokedDocs.entries[0]!.storageLocationLabel).toBeNull();

    const revokedSearch = (await (
      await req('/v1/search', {
        method: 'POST',
        headers,
        body: JSON.stringify({ query: 'TopSecretContract', projectId })
      })
    ).json()) as { evidence: unknown[] };
    expect(revokedSearch.evidence).toHaveLength(0);
  });
});
