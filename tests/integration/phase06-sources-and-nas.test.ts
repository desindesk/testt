import { INestApplication } from '@nestjs/common';
import crypto from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { DatabaseService, TestHmacIdentityAdapter, createConfiguredNestApp } from '@cwos/api';
import { invokeNestHttp } from './http-harness';

describe('Phase 06 Integration — Sources, Per-Device NAS Isolation (FILE-NAS-01), Metadata & Library Policies', () => {
  let app: INestApplication;
  let db: DatabaseService;
  const authAdapter = new TestHmacIdentityAdapter('phase06-integration-secret-min-32c!!');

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
        physical_file_operations,
        section_file_contexts,
        source_inclusions,
        device_source_mappings,
        physical_source_identities,
        storage_connections,
        in_app_notifications,
        project_team_members,
        project_linked_teams,
        project_direct_grants,
        projects,
        org_invitations,
        memberships,
        organisations,
        auth_identities,
        accounts
      RESTART IDENTITY CASCADE;
    `);
  });

  async function seedUser(email: string, sub: string, name: string) {
    const accountId = crypto.randomUUID();
    await db.query(
      `INSERT INTO accounts (id, canonical_email, email_verified_at, display_name)
       VALUES ($1, $2, now(), $3)`,
      [accountId, email, name]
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
    return {
      accountId,
      token,
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }
    };
  }

  async function createOrgWithMembers() {
    const owner = await seedUser('owner.p6@studio.test', 'auth0|owner-p6', 'Studio Owner');
    const orgRes = await req('/v1/orgs', {
      method: 'POST',
      headers: owner.headers,
      body: JSON.stringify({ displayName: 'Studio NAS Co' })
    });
    const { orgId, membershipId: ownerMembershipId } = (await orgRes.json()) as {
      orgId: string;
      membershipId: string;
    };

    const addMember = async (email: string, sub: string, name: string) => {
      const user = await seedUser(email, sub, name);
      const invRes = await req(`/v1/orgs/${orgId}/invite`, {
        method: 'POST',
        headers: owner.headers,
        body: JSON.stringify({ email })
      });
      const { invitationId } = (await invRes.json()) as { invitationId: string };
      const accRes = await req(`/v1/orgs/${orgId}/invitations/${invitationId}/accept`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${user.token}` }
      });
      const { membershipId } = (await accRes.json()) as { membershipId: string };
      return { ...user, membershipId };
    };

    return { orgId, owner, ownerMembershipId, addMember };
  }

  it('enforces per-device NAS authority, reconciles multi-device observations without timestamp-wins ambiguity, and isolates section metadata', async () => {
    const { orgId, owner, addMember } = await createOrgWithMembers();
    const member = await addMember('architect@studio.test', 'auth0|arch-p6', 'Project Architect');

    // Create two Projects via API as Member (creator automatically gets Full Access on each)
    const p1Res = await req('/v1/projects', {
      method: 'POST',
      headers: member.headers,
      body: JSON.stringify({ idempotencyKey: crypto.randomUUID(), name: 'Tower North' })
    });
    expect(p1Res.status).toBe(201);
    const proj1Id = ((await p1Res.json()) as { projectId: string }).projectId;

    const p2Res = await req('/v1/projects', {
      method: 'POST',
      headers: member.headers,
      body: JSON.stringify({ idempotencyKey: crypto.randomUUID(), name: 'Tower South' })
    });
    expect(p2Res.status).toBe(201);
    const proj2Id = ((await p2Res.json()) as { projectId: string }).projectId;

    const deviceA = crypto.randomUUID();
    const deviceB = crypto.randomUUID();

    // 1. Device A registers a shared SMB NAS connection with its own local path hint
    const regRes = await req('/v1/sources', {
      method: 'POST',
      headers: owner.headers,
      body: JSON.stringify({
        providerKind: 'nas_smb',
        displayName: 'Studio NAS Archive',
        providerAccountRef: 'smb://nas01.studio/shared',
        deviceId: deviceA,
        deviceLocalPathHint: '\\\\nas01.studio\\shared\\TowerNorth'
      })
    });
    expect(regRes.status).toBe(201);
    const { connectionId, providerImplemented } = (await regRes.json()) as {
      connectionId: string;
      providerImplemented: boolean;
    };
    expect(providerImplemented).toBe(true);

    // 2. Cloud provider connection reports protocol support AND stays 'reauth_required' until explicit OAuth consent
    const cloudReg = await req('/v1/sources', {
      method: 'POST',
      headers: owner.headers,
      body: JSON.stringify({
        providerKind: 'google_drive',
        displayName: 'Google Drive (Pending OAuth)',
        providerAccountRef: 'gdrive:pending',
        deviceId: deviceA
      })
    });
    expect(cloudReg.status).toBe(201);
    const cloudJson = (await cloudReg.json()) as {
      connectionId: string;
      providerImplemented: boolean;
      requiresExplicitOAuth: boolean;
      connectionState: string;
    };
    expect(cloudJson.providerImplemented).toBe(true);
    expect(cloudJson.requiresExplicitOAuth).toBe(true);
    expect(cloudJson.connectionState).toBe('reauth_required');

    // Member cannot list Organisation-managed Connections (403); Owner can list & explicitly authorise OAuth
    const memberConnList = await req('/v1/sources/connections?scope=organisation', {
      headers: member.headers
    });
    expect(memberConnList.status).toBe(403);

    const ownerAuthCloud = await req(`/v1/sources/connections/${cloudJson.connectionId}/authorize`, {
      method: 'POST',
      headers: owner.headers,
      body: JSON.stringify({ providerAccountRef: 'gdrive:studio@acme.test' })
    });
    expect(ownerAuthCloud.status).toBe(201);
    const orgConnsAfter = (await (
      await req('/v1/sources/connections?scope=organisation', { headers: owner.headers })
    ).json()) as {
      connections: Array<{ connectionId: string; state: string; providerAccountRef: string }>;
    };
    expect(
      orgConnsAfter.connections.find((c) => c.connectionId === cloudJson.connectionId)
    ).toMatchObject({
      state: 'connected',
      providerAccountRef: 'gdrive:studio@acme.test'
    });

    // 3. FILE-NAS-01: Member on Device B WITHOUT their own mapping sees storage_unavailable and cannot observe using Device A's mapping!
    const statusUnmapped = await req(`/v1/sources/connections/${connectionId}/status?deviceId=${deviceB}`, {
      headers: member.headers
    });
    expect(statusUnmapped.status).toBe(200);
    expect(await statusUnmapped.json()).toMatchObject({
      hasDeviceMapping: false,
      deviceAvailability: 'storage_unavailable'
    });

    const unmappedObserve = await req(`/v1/sources/connections/${connectionId}/observe`, {
      method: 'POST',
      headers: member.headers,
      body: JSON.stringify({
        deviceId: deviceB,
        providerKind: 'nas_smb',
        connectionReachable: true,
        observations: []
      })
    });
    expect(unmappedObserve.status).toBe(403);

    // Once Member registers Device B's own macOS SMB mount mapping, Device B becomes authorised independently!
    const mapDevB = await req(`/v1/sources/connections/${connectionId}/device-mappings`, {
      method: 'POST',
      headers: member.headers,
      body: JSON.stringify({
        deviceId: deviceB,
        localPathHint: '/Volumes/shared/TowerNorth'
      })
    });
    expect(mapDevB.status).toBe(201);

    // 4. Register physical identity (Plan.dwg) -> create overlapping inclusions in Work Space & Project Documents
    const digestV1 = 'a'.repeat(64);
    const physRes = await req('/v1/sources/identities', {
      method: 'POST',
      headers: member.headers,
      body: JSON.stringify({
        providerKind: 'nas_smb',
        osDeviceId: 'win-smb-1',
        osInode: '9001',
        sizeBytes: 2048,
        headerSha256: digestV1,
        lastVerifiedName: 'Plan.dwg'
      })
    });
    expect(physRes.status).toBe(201);
    const physicalIdentityId = ((await physRes.json()) as { physicalIdentityId: string }).physicalIdentityId;

    // Duplicate registration with same OS inode/header deduplicates to SAME physicalIdentityId!
    const physDup = await req('/v1/sources/identities', {
      method: 'POST',
      headers: member.headers,
      body: JSON.stringify({
        providerKind: 'nas_smb',
        osDeviceId: 'win-smb-1',
        osInode: '9001',
        sizeBytes: 2048,
        headerSha256: digestV1,
        lastVerifiedName: 'Plan-Renamed.dwg'
      })
    });
    expect(await physDup.json()).toEqual({
      physicalIdentityId,
      deduplicated: true
    });

    const incWsRes = await req('/v1/sources/inclusions', {
      method: 'POST',
      headers: member.headers,
      body: JSON.stringify({
        connectionId,
        projectId: proj1Id,
        sectionScope: 'work_space',
        physicalIdentityId,
        isFolderRoot: false
      })
    });
    const incWsId = ((await incWsRes.json()) as { inclusionId: string }).inclusionId;

    const incDocsRes = await req('/v1/sources/inclusions', {
      method: 'POST',
      headers: member.headers,
      body: JSON.stringify({
        connectionId,
        projectId: proj1Id,
        sectionScope: 'project_documents',
        physicalIdentityId,
        isFolderRoot: false
      })
    });
    expect(incDocsRes.status).toBe(201);

    // Update Work Space metadata; confirm Project Documents NEVER receives Work Space metadata!
    await req(`/v1/sources/inclusions/${incWsId}/metadata`, {
      method: 'PATCH',
      headers: member.headers,
      body: JSON.stringify({ description: 'Internal Draft Notes', stage: 'DD' })
    });

    const docsList = await req(`/v1/sources/projects/${proj1Id}/documents`, { headers: member.headers });
    expect(docsList.status).toBe(200);
    const docsJson = (await docsList.json()) as { entries: Array<{ contextMetadata: unknown }> };
    expect(docsJson.entries[0]!.contextMetadata).toBeNull();

    // 5. Cross-OS Device B observation with conflicting digest flags identity_ambiguous cleanly
    const obsConflict = await req(`/v1/sources/connections/${connectionId}/observe`, {
      method: 'POST',
      headers: member.headers,
      body: JSON.stringify({
        deviceId: deviceB,
        providerKind: 'nas_smb',
        connectionReachable: true,
        observations: [
          {
            physicalIdentityId,
            osDeviceId: 'mac-smb-2',
            osInode: '4444',
            sizeBytes: 9999,
            headerSha256: 'b'.repeat(64),
            observedName: 'Plan-Renamed.dwg'
          }
        ]
      })
    });
    expect(obsConflict.status).toBe(201);
    expect(await obsConflict.json()).toMatchObject({
      availability: 'identity_ambiguous',
      ambiguousIds: [physicalIdentityId]
    });

    // 6. Physical delete requires Full Access + explicit confirmDeleteFromStorage; cross-project Library transfer blocked!
    const incProjLib1 = await req('/v1/sources/inclusions', {
      method: 'POST',
      headers: member.headers,
      body: JSON.stringify({
        connectionId,
        projectId: proj1Id,
        sectionScope: 'project_library',
        physicalIdentityId,
        isFolderRoot: false
      })
    });
    const projLibIncId = ((await incProjLib1.json()) as { inclusionId: string }).inclusionId;

    const crossProjLib = await req('/v1/sources/operations/authorise', {
      method: 'POST',
      headers: member.headers,
      body: JSON.stringify({
        operation: 'copy',
        projectId: proj1Id,
        sourceInclusionId: projLibIncId,
        destinationProjectId: proj2Id,
        destinationSectionScope: 'project_library',
        targetName: 'Disallowed.dwg',
        providerAuthority: { providerConnected: true, canRead: true, canWrite: true, canDelete: true }
      })
    });
    expect(crossProjLib.status).toBe(403);

    const deleteUnconfirmed = await req('/v1/sources/operations/authorise', {
      method: 'POST',
      headers: member.headers,
      body: JSON.stringify({
        operation: 'delete_from_storage',
        projectId: proj1Id,
        sourceInclusionId: incWsId,
        deviceId: deviceB,
        targetName: 'Plan.dwg',
        providerAuthority: { providerConnected: true, canRead: true, canWrite: true, canDelete: true }
      })
    });
    expect(deleteUnconfirmed.status).toBe(412);

    const deleteConfirmed = await req('/v1/sources/operations/authorise', {
      method: 'POST',
      headers: member.headers,
      body: JSON.stringify({
        operation: 'delete_from_storage',
        projectId: proj1Id,
        sourceInclusionId: incWsId,
        deviceId: deviceB,
        targetName: 'Plan.dwg',
        confirmDeleteFromStorage: true,
        providerAuthority: { providerConnected: true, canRead: true, canWrite: true, canDelete: true }
      })
    });
    expect(deleteConfirmed.status).toBe(201);
    expect(((await deleteConfirmed.json()) as { authorised: boolean }).authorised).toBe(true);

    // 7. Member granted Edit (not Full Access) on a project CANNOT delete_from_storage,
    //    and revoking project access redacts Board placements targeting source_inclusion!
    const editor = await addMember('editor@studio.test', 'auth0|editor-p6', 'Editor Member');
    const editorGrantRes = await req(`/v1/projects/${proj1Id}/direct-grants/${editor.membershipId}`, {
      method: 'PUT',
      headers: owner.headers,
      body: JSON.stringify({ level: 'edit' })
    });
    expect([200, 201]).toContain(editorGrantRes.status);

    const editorDeleteDenied = await req('/v1/sources/operations/authorise', {
      method: 'POST',
      headers: editor.headers,
      body: JSON.stringify({
        operation: 'delete_from_storage',
        projectId: proj1Id,
        sourceInclusionId: incWsId,
        targetName: 'Plan.dwg',
        confirmDeleteFromStorage: true,
        providerAuthority: { providerConnected: true, canRead: true, canWrite: true, canDelete: true }
      })
    });
    expect(editorDeleteDenied.status).toBe(403);

    // Create a private Board placement targeting the Work Space source inclusion, then revoke Editor's Project access
    const boardId = crypto.randomUUID();
    const placementId = crypto.randomUUID();
    await db.query(
      `INSERT INTO private_boards (id, org_id, owner_account_id, name, description, layout)
       VALUES ($1, $2, $3, 'My Review Board', '', 'stacked')`,
      [boardId, orgId, editor.accountId]
    );
    await db.query(
      `INSERT INTO board_placements (id, org_id, owner_account_id, board_id, section_name, target_kind, target_id, project_id, label_snapshot, status)
       VALUES ($1, $2, $3, $4, 'Main', 'source_inclusion', $5, $6, 'Plan.dwg', 'active')`,
      [placementId, orgId, editor.accountId, boardId, incWsId, proj1Id]
    );

    const revokeRes = await req(`/v1/projects/${proj1Id}/direct-grants/${editor.membershipId}`, {
      method: 'DELETE',
      headers: owner.headers
    });
    expect([200, 204]).toContain(revokeRes.status);

    const placementCheck = await db.query<{ status: string; label_snapshot: string }>(
      `SELECT status, label_snapshot FROM board_placements WHERE id = $1`,
      [placementId]
    );
    expect(placementCheck.rows[0]).toEqual({
      status: 'unavailable',
      label_snapshot: 'Unavailable item'
    });
  });
});
