import { INestApplication } from '@nestjs/common';
import crypto from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { DatabaseService, TestHmacIdentityAdapter, createConfiguredNestApp } from '@cwos/api';
import { computePayloadDigest } from '@cwos/sync-contracts';
import { invokeNestHttp } from './http-harness';

describe('Phase 08 Integration — Overview, About, Project Notes, Categories, Attachments, Trash, Permissions & Sync', () => {
  let app: INestApplication;
  let db: DatabaseService;
  const authAdapter = new TestHmacIdentityAdapter('phase08-integration-secret-min-32c!!');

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

  it('handles About rich-text sanitisation, optimistic conflict preservation, and conflict resolution', async () => {
    const owner = await seedActor({ email: 'owner@p8.test', sub: 'p8-owner', name: 'Lead Architect' });
    const proj = await createProject(owner.headers, 'Riverfront Gallery');

    // Update About with rich-text + attempted XSS payload
    const put1 = await req(`/v1/projects/${proj.id}/about`, {
      method: 'PUT',
      headers: owner.headers,
      body: JSON.stringify({
        content: '<h2>Brief</h2><p>Public gallery with <strong>timber</strong> roof.</p><script>alert(1)</script>',
        expectedAboutRevision: 1
      })
    });
    expect(put1.status).toBe(200);
    const body1 = (await put1.json()) as { aboutContent: string; aboutRevision: number };
    expect(body1.aboutRevision).toBe(2);
    expect(body1.aboutContent).toContain('<h2>Brief</h2>');
    expect(body1.aboutContent).not.toContain('<script>');

    // Concurrent stale About update creates recoverable conflict copy instead of silent LWW
    const deviceId = crypto.randomUUID();
    const conflictPayload = { projectId: proj.id, content: '<p>Offline conflicting brief edit</p>' };
    const pushRes = await req('/v1/sync/push', {
      method: 'POST',
      headers: owner.headers,
      body: JSON.stringify({
        deviceId,
        orgId: owner.orgId,
        operations: [
          {
            opId: crypto.randomUUID(),
            deviceId,
            actorAccountId: owner.accountId,
            orgId: owner.orgId,
            activationGeneration: 1,
            recordKind: 'project_about',
            recordId: proj.id,
            baseRevision: 1, // stale! server is at rev 2
            operationType: 'project_about_update',
            payload: conflictPayload,
            payloadDigest: computePayloadDigest(conflictPayload),
            dependsOn: [],
            schemaVersion: 1,
            clientCreatedAt: new Date().toISOString()
          }
        ]
      })
    });
    expect(pushRes.status).toBe(201);
    const pushData = (await pushRes.json()) as {
      results: Array<{ status: string; conflict?: { conflictId: string; authoritativeRevision: number } }>;
    };
    expect(pushData.results[0]!.status).toBe('conflict');
    const conflictId = pushData.results[0]!.conflict!.conflictId;
    expect(conflictId).toBeTruthy();

    // Resolve About conflict by applying local draft
    const resolveRes = await req(`/v1/sync/conflicts/${conflictId}/resolve`, {
      method: 'POST',
      headers: owner.headers,
      body: JSON.stringify({
        resolution: 'apply_local',
        newOpId: crypto.randomUUID(),
        deviceId
      })
    });
    expect(resolveRes.status).toBe(201);
    const resolved = (await resolveRes.json()) as { resolved: boolean; recordRevision: number };
    expect(resolved.resolved).toBe(true);
    expect(resolved.recordRevision).toBe(3);

    // Overview reflects resolved About content
    const overviewRes = await req(`/v1/projects/${proj.id}/overview`, { headers: owner.headers });
    expect(overviewRes.status).toBe(200);
    const overview = (await overviewRes.json()) as {
      project: { aboutContent: string; aboutRevision: number };
    };
    expect(overview.project.aboutRevision).toBe(3);
    expect(overview.project.aboutContent).toContain('Offline conflicting brief edit');
  });

  it('enforces Notes, Categories, rename without Last edited bump, delete preserving Notes, blank-title guard, and duplicate titles', async () => {
    const owner = await seedActor({ email: 'notes@p8.test', sub: 'p8-notes', name: 'Studio Lead' });
    const proj = await createProject(owner.headers, 'North Library');

    // Empty Categories persist even before Notes exist
    const catRes = await req(`/v1/projects/${proj.id}/note-categories`, {
      method: 'POST',
      headers: owner.headers,
      body: JSON.stringify({ name: 'Design' })
    });
    expect(catRes.status).toBe(201);
    const cat = (await catRes.json()) as { id: string; name: string; noteCount: number };
    expect(cat.noteCount).toBe(0);

    // Create 6 notes including duplicate valid Titles
    const createdNotes: Array<{ id: string; updatedAt: string; rowRevision: number }> = [];
    for (let i = 1; i <= 6; i++) {
      const title = i <= 2 ? 'Site Observations' : `Note ${i}`;
      const res = await req(`/v1/projects/${proj.id}/notes`, {
        method: 'POST',
        headers: owner.headers,
        body: JSON.stringify({
          title,
          content: `<p>Body ${i}</p>`,
          categoryId: i === 1 ? cat.id : null
        })
      });
      expect(res.status).toBe(201);
      createdNotes.push((await res.json()) as { id: string; updatedAt: string; rowRevision: number });
    }

    // Overview preview returns at most 5 newest active Notes across all Categories
    const overviewRes = await req(`/v1/projects/${proj.id}/overview`, { headers: owner.headers });
    expect(overviewRes.status).toBe(200);
    const overview = (await overviewRes.json()) as { notesPreview: Array<{ id: string }>; totalActiveNotes: number };
    expect(overview.notesPreview).toHaveLength(5);
    expect(overview.totalActiveNotes).toBe(6);

    // Each Note names who changed it last, at the revision that person wrote.
    const editors = async () => ((await (await req(`/v1/projects/${proj.id}/overview`, { headers: owner.headers })).json()) as { noteEditors: Array<{ id: string; rowRevision: number; name: string | null }> }).noteEditors;
    expect((await editors()).map((editor) => editor.name)).toEqual(Array(6).fill('Studio Lead'));
    const colleague = await seedActor({ email: 'colleague@p8.test', sub: 'p8-colleague', name: 'Priya Nair', orgId: owner.orgId, role: 'admin' });
    const last = createdNotes[5]!;
    const changed = await req(`/v1/projects/${proj.id}/notes/${last.id}`, { method: 'PATCH', headers: colleague.headers, body: JSON.stringify({ content: '<p>Oak, not teak</p>', expectedRevision: last.rowRevision }) });
    expect(changed.status).toBe(200);
    expect((await editors()).find((editor) => editor.id === last.id)).toEqual({ id: last.id, rowRevision: last.rowRevision + 1, name: 'Priya Nair' });
    expect((await editors()).filter((editor) => editor.name === 'Studio Lead')).toHaveLength(5);

    // Clearing existing Note's Title is rejected and preserves last valid saved Title
    const targetNote = createdNotes[0]!;
    const blankRes = await req(`/v1/projects/${proj.id}/notes/${targetNote.id}`, {
      method: 'PATCH',
      headers: owner.headers,
      body: JSON.stringify({ title: '   ', expectedRevision: targetNote.rowRevision })
    });
    expect(blankRes.status).toBe(422);

    const afterBlank = await req(`/v1/projects/${proj.id}/notes/${targetNote.id}`, {
      headers: owner.headers
    });
    const afterBlankJson = (await afterBlank.json()) as { note: { title: string; updatedAt: string } };
    expect(afterBlankJson.note.title).toBe('Site Observations');
    const updatedAtBeforeRename = afterBlankJson.note.updatedAt;

    // Renaming Category preserves relationship and does NOT revise Note Last edited
    const renameCatRes = await req(`/v1/projects/${proj.id}/note-categories/${cat.id}`, {
      method: 'PATCH',
      headers: owner.headers,
      body: JSON.stringify({ name: 'Architecture Design' })
    });
    expect(renameCatRes.status).toBe(200);

    const afterRename = await req(`/v1/projects/${proj.id}/notes/${targetNote.id}`, {
      headers: owner.headers
    });
    const afterRenameJson = (await afterRename.json()) as {
      note: { categoryId: string; categoryName: string; updatedAt: string };
    };
    expect(afterRenameJson.note.categoryId).toBe(cat.id);
    expect(afterRenameJson.note.categoryName).toBe('Architecture Design');
    expect(afterRenameJson.note.updatedAt).toBe(updatedAtBeforeRename);

    // Deleting Category preserves Notes and sets them uncategorised
    const delCatRes = await req(`/v1/projects/${proj.id}/note-categories/${cat.id}`, {
      method: 'DELETE',
      headers: owner.headers
    });
    expect(delCatRes.status).toBe(200);
    const delCatJson = (await delCatRes.json()) as { uncategorisedNotesCount: number };
    expect(delCatJson.uncategorisedNotesCount).toBe(1);

    const afterDelCat = await req(`/v1/projects/${proj.id}/notes/${targetNote.id}`, {
      headers: owner.headers
    });
    const afterDelCatJson = (await afterDelCat.json()) as {
      note: { id: string; categoryId: string | null; title: string };
    };
    expect(afterDelCatJson.note.id).toBe(targetNote.id);
    expect(afterDelCatJson.note.categoryId).toBeNull();
    expect(afterDelCatJson.note.title).toBe('Site Observations');
  });

  it('links and uploads Note attachments without enrolling in Work Space/Documents, preserves physical files on remove/trash, and guards trashed-Project restore', async () => {
    const owner = await seedActor({ email: 'attach@p8.test', sub: 'p8-attach', name: 'Attachment Owner' });
    const proj = await createProject(owner.headers, 'Museum Annex');

    // Create storage connection & verified physical file
    const connRes = await req('/v1/sources', {
      method: 'POST',
      headers: owner.headers,
      body: JSON.stringify({
        providerKind: 'nas_smb',
        displayName: 'Studio NAS',
        providerAccountRef: 'smb://studio-nas/projects',
        scopeOwnership: 'organisation',
        deviceId: crypto.randomUUID()
      })
    });
    expect(connRes.status).toBe(201);
    const conn = (await connRes.json()) as { connectionId: string };

    const identRes = await req('/v1/sources/identities', {
      method: 'POST',
      headers: owner.headers,
      body: JSON.stringify({
        providerKind: 'nas_smb',
        providerObjectId: 'inode:survey-pdf',
        lastVerifiedName: 'SiteSurvey.pdf',
        isDirectory: false
      })
    });
    expect(identRes.status).toBe(201);
    const ident = (await identRes.json()) as { id?: string; identityId?: string; physicalIdentityId?: string };
    const identId = ident.physicalIdentityId ?? ident.identityId ?? ident.id!;

    const noteRes = await req(`/v1/projects/${proj.id}/notes`, {
      method: 'POST',
      headers: owner.headers,
      body: JSON.stringify({ title: 'Survey Review', content: '<p>Attached site survey</p>' })
    });
    const note = (await noteRes.json()) as { id: string };

    // Link Existing File
    const linkRes = await req(`/v1/projects/${proj.id}/notes/${note.id}/attachments/link`, {
      method: 'POST',
      headers: owner.headers,
      body: JSON.stringify({
        connectionId: conn.connectionId,
        physicalIdentityId: identId,
        displayName: 'SiteSurvey.pdf',
        relativePath: 'Surveys/SiteSurvey.pdf'
      })
    });
    expect(linkRes.status).toBe(201);
    const linked = (await linkRes.json()) as { id: string; attachmentMode: string };
    expect(linked.attachmentMode).toBe('linked');

    // Verify linking did NOT auto-enrol in Work Space or Project Documents
    const wsRes = await req(`/v1/sources/projects/${proj.id}/work-space`, { headers: owner.headers });
    expect(((await wsRes.json()) as { entries: unknown[] }).entries).toHaveLength(0);
    const docsRes = await req(`/v1/sources/projects/${proj.id}/documents`, { headers: owner.headers });
    expect(((await docsRes.json()) as { entries: unknown[] }).entries).toHaveLength(0);

    // Upload New File with idempotent operationId reconciliation + remember default destination
    const uploadOpId = crypto.randomUUID();
    const uploadIdentRes = await req('/v1/sources/identities', {
      method: 'POST',
      headers: owner.headers,
      body: JSON.stringify({
        providerKind: 'nas_smb',
        providerObjectId: `upload:${uploadOpId}`,
        lastVerifiedName: 'Sketch01.jpg',
        isDirectory: false
      })
    });
    const uploadIdent = (await uploadIdentRes.json()) as { id?: string; identityId?: string; physicalIdentityId?: string };
    const uploadIdentId = uploadIdent.physicalIdentityId ?? uploadIdent.identityId ?? uploadIdent.id!;

    // Queued/unverified transfer must NOT be accepted as a saved attachment
    const unverifiedRes = await req(`/v1/projects/${proj.id}/notes/${note.id}/attachments/upload`, {
      method: 'POST',
      headers: owner.headers,
      body: JSON.stringify({
        operationId: uploadOpId,
        connectionId: conn.connectionId,
        physicalIdentityId: uploadIdentId,
        displayName: 'Sketch01.jpg',
        destinationRelativePath: 'Notes/Uploads/Sketch01.jpg',
        transferVerified: false
      })
    });
    expect(unverifiedRes.status).toBe(422);

    // Verified upload succeeds and replays idempotently on retry
    const upload1 = await req(`/v1/projects/${proj.id}/notes/${note.id}/attachments/upload`, {
      method: 'POST',
      headers: owner.headers,
      body: JSON.stringify({
        operationId: uploadOpId,
        connectionId: conn.connectionId,
        physicalIdentityId: uploadIdentId,
        displayName: 'Sketch01.jpg',
        destinationRelativePath: 'Notes/Uploads/Sketch01.jpg',
        rememberAsProjectDefault: true,
        transferVerified: true
      })
    });
    expect(upload1.status).toBe(201);
    const uploaded1 = (await upload1.json()) as { id: string };

    const uploadRetry = await req(`/v1/projects/${proj.id}/notes/${note.id}/attachments/upload`, {
      method: 'POST',
      headers: owner.headers,
      body: JSON.stringify({
        operationId: uploadOpId,
        connectionId: conn.connectionId,
        physicalIdentityId: uploadIdentId,
        displayName: 'Sketch01.jpg',
        destinationRelativePath: 'Notes/Uploads/Sketch01.jpg',
        transferVerified: true
      })
    });
    expect(uploadRetry.status).toBe(201);
    expect(((await uploadRetry.json()) as { id: string }).id).toBe(uploaded1.id);

    // Remove linked attachment removes relationship only (never deletes physical file)
    const removeRes = await req(`/v1/projects/${proj.id}/notes/${note.id}/attachments/${linked.id}`, {
      method: 'DELETE',
      headers: owner.headers
    });
    expect(removeRes.status).toBe(200);
    expect(((await removeRes.json()) as { physicalFileDeleted: boolean }).physicalFileDeleted).toBe(false);

    // Trash Note -> appears in Recently deleted; survives restore with surviving uploaded attachment
    const trashRes = await req(`/v1/projects/${proj.id}/notes/${note.id}/trash`, {
      method: 'POST',
      headers: owner.headers
    });
    expect(trashRes.status).toBe(201);

    // Trash parent Project -> restoring Note must be blocked until Project is restored first
    const trashProjRes = await req(`/v1/projects/${proj.id}/trash`, {
      method: 'POST',
      headers: owner.headers
    });
    expect(trashProjRes.status).toBe(201);

    const blockedRestore = await req(`/v1/projects/${proj.id}/notes/${note.id}/restore`, {
      method: 'POST',
      headers: owner.headers
    });
    expect(blockedRestore.status).toBe(409);

    // Restore Project, then restore Note
    const restoreProjRes = await req(`/v1/projects/${proj.id}/restore`, {
      method: 'POST',
      headers: owner.headers
    });
    expect(restoreProjRes.status).toBe(201);

    const restoreNoteRes = await req(`/v1/projects/${proj.id}/notes/${note.id}/restore`, {
      method: 'POST',
      headers: owner.headers
    });
    expect(restoreNoteRes.status).toBe(201);
    const restoredNote = (await restoreNoteRes.json()) as { id: string; attachmentCount: number };
    expect(restoredNote.id).toBe(note.id);
    expect(restoredNote.attachmentCount).toBe(1);
  });

  it('enforces Project View read-only, permission revocation quarantine, personal preferences, and authorised Search', async () => {
    const owner = await seedActor({ email: 'perm-owner@p8.test', sub: 'p8-perm-o', name: 'Owner' });
    const viewer = await seedActor({
      email: 'perm-viewer@p8.test',
      sub: 'p8-perm-v',
      name: 'Viewer',
      orgId: owner.orgId,
      role: 'member'
    });
    const proj = await createProject(owner.headers, 'Protected Tower');

    // Grant viewer explicit View access
    const grantRes = await req(`/v1/projects/${proj.id}/direct-grants/${viewer.membershipId}`, {
      method: 'PUT',
      headers: owner.headers,
      body: JSON.stringify({ level: 'view' })
    });
    expect(grantRes.status).toBe(200);

    // Owner updates About and creates a Note
    await req(`/v1/projects/${proj.id}/about`, {
      method: 'PUT',
      headers: owner.headers,
      body: JSON.stringify({ content: '<p>Structural timber atrium brief</p>', expectedAboutRevision: 1 })
    });
    await req(`/v1/projects/${proj.id}/notes`, {
      method: 'POST',
      headers: owner.headers,
      body: JSON.stringify({ title: 'Facade Louvres', content: '<p>Bronze finish specified</p>' })
    });

    // Viewer CAN read Overview and search About/Notes
    const viewerOverview = await req(`/v1/projects/${proj.id}/overview`, { headers: viewer.headers });
    expect(viewerOverview.status).toBe(200);

    const searchAbout = await req('/v1/search', {
      method: 'POST',
      headers: viewer.headers,
      body: JSON.stringify({ query: 'timber', projectId: proj.id })
    });
    expect(searchAbout.status).toBe(201);
    const searchData = (await searchAbout.json()) as { evidence: Array<{ sourceType: string }> };
    expect(searchData.evidence.some((e) => e.sourceType === 'project_about')).toBe(true);

    // Viewer CANNOT edit About, create Notes, or create Categories
    const viewerAboutPut = await req(`/v1/projects/${proj.id}/about`, {
      method: 'PUT',
      headers: viewer.headers,
      body: JSON.stringify({ content: '<p>Unauthorized</p>', expectedAboutRevision: 2 })
    });
    expect(viewerAboutPut.status).toBe(403);

    const viewerNotePost = await req(`/v1/projects/${proj.id}/notes`, {
      method: 'POST',
      headers: viewer.headers,
      body: JSON.stringify({ title: 'Unauthorized Note', content: '' })
    });
    expect(viewerNotePost.status).toBe(403);

    const viewerCatPost = await req(`/v1/projects/${proj.id}/note-categories`, {
      method: 'POST',
      headers: viewer.headers,
      body: JSON.stringify({ name: 'Unauthorized Cat' })
    });
    expect(viewerCatPost.status).toBe(403);

    // Personal Notes view preferences persist independently per account
    const prefUpdate = await req('/v1/preferences/notes-view', {
      method: 'PATCH',
      headers: viewer.headers,
      body: JSON.stringify({ showCategory: false, showLastEdited: false, sortBy: 'category_asc' })
    });
    expect(prefUpdate.status).toBe(200);

    const ownerPrefs = await req('/v1/preferences/notes-view', { headers: owner.headers });
    expect((await ownerPrefs.json()) as { showCategory: boolean }).toMatchObject({
      showCategory: true,
      showLastEdited: true,
      sortBy: 'last_edited_desc'
    });

    // Revoking Viewer's access suppresses Search results immediately
    await req(`/v1/projects/${proj.id}/direct-grants/${viewer.membershipId}`, {
      method: 'DELETE',
      headers: owner.headers
    });
    const revokedSearch = await req('/v1/search', {
      method: 'POST',
      headers: viewer.headers,
      body: JSON.stringify({ query: 'timber', projectId: proj.id })
    });
    expect(((await revokedSearch.json()) as { evidence: unknown[] }).evidence).toHaveLength(0);
  });
});
