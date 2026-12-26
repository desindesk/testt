import { INestApplication } from '@nestjs/common';
import crypto from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { DatabaseService, TestHmacIdentityAdapter, createConfiguredNestApp } from '@cwos/api';
import { computePayloadDigest } from '@cwos/sync-contracts';
import { invokeNestHttp } from './http-harness';

describe('Phase 07 Integration — Work Space, Approved Stages, Preferences, Pins & Offline Sync Merge', () => {
  let app: INestApplication;
  let db: DatabaseService;
  const authAdapter = new TestHmacIdentityAdapter('phase07-integration-secret-min-32c!!');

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
        org_work_space_stages,
        physical_file_operations,
        section_file_contexts,
        source_inclusions,
        device_source_mappings,
        physical_source_identities,
        storage_connections,
        sync_conflicts,
        sync_change_log,
        sync_operations,
        user_pins,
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
    const owner = await seedUser('owner.p7@studio.test', 'auth0|owner-p7', 'Owner Aria');
    const orgRes = await req('/v1/orgs', {
      method: 'POST',
      headers: owner.headers,
      body: JSON.stringify({ displayName: 'Phase 07 Studio' })
    });
    const { orgId } = (await orgRes.json()) as { orgId: string };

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

    return { orgId, owner, addMember };
  }

  it('enforces studio-defined Stage governance, metadata merge/conflict, personal preferences, Work Space Pins & Dashboard aggregates', async () => {
    const { owner, addMember } = await createOrgWithMembers();
    const editor = await addMember('editor.p7@studio.test', 'auth0|ed-p7', 'Editor Sam');
    const viewer = await addMember('viewer.p7@studio.test', 'auth0|vw-p7', 'Viewer Mia');

    // Approved stages start empty by default (no invented compulsory universal taxonomy!)
    const initialStages = await req('/v1/sources/orgs/stages', { headers: editor.headers });
    expect(initialStages.status).toBe(200);
    expect((await initialStages.json() as { stages: unknown[] }).stages).toEqual([]);

    // Ordinary member CANNOT configure org Stages
    const memberSetStage = await req('/v1/sources/orgs/stages', {
      method: 'POST',
      headers: editor.headers,
      body: JSON.stringify({ stages: [{ label: 'Rogue Stage', sortOrder: 0, isActive: true }] })
    });
    expect(memberSetStage.status).toBe(403);

    // Owner configures Organisation-approved Stages
    const setStages = await req('/v1/sources/orgs/stages', {
      method: 'POST',
      headers: owner.headers,
      body: JSON.stringify({
        stages: [
          { label: 'Concept', sortOrder: 0, isActive: true },
          { label: 'Technical Design', sortOrder: 1, isActive: true }
        ]
      })
    });
    expect(setStages.status).toBe(201);
    const configured = (await setStages.json()) as { stages: Array<{ id: string; label: string }> };
    const reordered = await req('/v1/sources/orgs/stages', {
      method: 'POST',
      headers: owner.headers,
      body: JSON.stringify({ stages: [
        { label: 'Technical Design', sortOrder: 0, isActive: true },
        { label: 'Concept', sortOrder: 1, isActive: true }
      ] })
    });
    expect(reordered.status).toBe(201);
    const updated = (await reordered.json()) as { stages: Array<{ id: string; label: string }> };
    expect(updated.stages.find((stage) => stage.label === 'Concept')?.id)
      .toBe(configured.stages.find((stage) => stage.label === 'Concept')?.id);


    // Editor creates Project (gets Full Access) & grants View to Viewer
    const pRes = await req('/v1/projects', {
      method: 'POST',
      headers: editor.headers,
      body: JSON.stringify({ idempotencyKey: crypto.randomUUID(), name: 'Civic Gallery' })
    });
    const { projectId } = (await pRes.json()) as { projectId: string };

    await req(`/v1/projects/${projectId}/direct-grants/${viewer.membershipId}`, {
      method: 'PUT',
      headers: editor.headers,
      body: JSON.stringify({ level: 'view' })
    });

    // Connect folder root + nested file + standalone external file
    const deviceId = crypto.randomUUID();
    const regRoot = await req('/v1/sources', {
      method: 'POST',
      headers: editor.headers,
      body: JSON.stringify({
        providerKind: 'local_fs',
        displayName: 'ProjectFiles',
        providerAccountRef: 'local:root',
        deviceId
      })
    });
    const { connectionId: rootConnId } = (await regRoot.json()) as { connectionId: string };

    const idPlan = (
      (await (
        await req('/v1/sources/identities', {
          method: 'POST',
          headers: editor.headers,
          body: JSON.stringify({
            providerKind: 'local_fs',
            osDeviceId: 'd1',
            osInode: '100',
            lastVerifiedName: 'Level1.dwg',
            isDirectory: false
          })
        })
      ).json()) as { physicalIdentityId: string }
    ).physicalIdentityId;

    const idBrief = (
      (await (
        await req('/v1/sources/identities', {
          method: 'POST',
          headers: editor.headers,
          body: JSON.stringify({
            providerKind: 'local_fs',
            osDeviceId: 'd1',
            osInode: '200',
            lastVerifiedName: 'Brief.pdf',
            isDirectory: false
          })
        })
      ).json()) as { physicalIdentityId: string }
    ).physicalIdentityId;

    const incPlan = (
      (await (
        await req('/v1/sources/inclusions', {
          method: 'POST',
          headers: editor.headers,
          body: JSON.stringify({
            connectionId: rootConnId,
            projectId,
            sectionScope: 'work_space',
            physicalIdentityId: idPlan,
            isFolderRoot: true,
            relativePath: '01 Plans/Level1.dwg',
            parentRelativePath: '01 Plans',
            isDirectory: false
          })
        })
      ).json()) as { inclusionId: string }
    ).inclusionId;

    const incBrief = (
      (await (
        await req('/v1/sources/inclusions', {
          method: 'POST',
          headers: editor.headers,
          body: JSON.stringify({
            connectionId: rootConnId,
            projectId,
            sectionScope: 'work_space',
            physicalIdentityId: idBrief,
            isFolderRoot: false,
            relativePath: '',
            parentRelativePath: '',
            isDirectory: false
          })
        })
      ).json()) as { inclusionId: string }
    ).inclusionId;

    // Unapproved Stage rejected
    const badStage = await req(`/v1/sources/inclusions/${incPlan}/metadata`, {
      method: 'PATCH',
      headers: editor.headers,
      body: JSON.stringify({ stage: 'Unapproved Random Stage' })
    });
    expect(badStage.status).toBe(412);

    // Valid metadata edit with duplicate Reference No. on both files allowed!
    await req(`/v1/sources/inclusions/${incPlan}/metadata`, {
      method: 'PATCH',
      headers: editor.headers,
      body: JSON.stringify({
        description: 'Ground floor CAD',
        stage: 'Concept',
        progress: 'In Progress',
        referenceNumber: 'REF-001'
      })
    });
    await req(`/v1/sources/inclusions/${incBrief}/metadata`, {
      method: 'PATCH',
      headers: editor.headers,
      body: JSON.stringify({
        referenceNumber: 'REF-001' // Duplicate allowed in MVP!
      })
    });

    const conceptId = configured.stages.find((stage) => stage.label === 'Concept')!.id;
    const renamePath = `/v1/sources/orgs/stages/${conceptId}`;
    const renameBody = JSON.stringify({ expectedLabel: 'Concept', label: 'Schematic' });
    expect((await req(renamePath, { method: 'PATCH', headers: editor.headers, body: renameBody })).status).toBe(403);
    const renamed = await req(renamePath, { method: 'PATCH', headers: owner.headers, body: renameBody });
    expect(renamed.status).toBe(200);
    expect(await renamed.json()).toMatchObject({
      stageAliases: { Concept: 'Schematic' },
      stages: expect.arrayContaining([expect.objectContaining({ id: conceptId, label: 'Schematic' })])
    });
    expect((await req(renamePath, { method: 'PATCH', headers: owner.headers, body: renameBody })).status).toBe(409);
    const historicLabel = await req(`/v1/sources/inclusions/${incBrief}/metadata`, {
      method: 'PATCH',
      headers: editor.headers,
      body: JSON.stringify({ stage: 'Concept' })
    });
    expect(historicLabel.status).toBe(200);

    // View-only member blocked from editing Work Space metadata
    const viewEditDenied = await req(`/v1/sources/inclusions/${incPlan}/metadata`, {
      method: 'PATCH',
      headers: viewer.headers,
      body: JSON.stringify({ description: 'Viewer overwrite' })
    });
    expect(viewEditDenied.status).toBe(403);

    // Verify Dashboard summary keeps unset Progress on Brief.pdf strictly as 'Not set', NOT 'Not Started'
    const wsRes = await req(`/v1/sources/projects/${projectId}/work-space`, { headers: viewer.headers });
    expect(wsRes.status).toBe(200);
    const wsJson = (await wsRes.json()) as {
      dashboardSummary: {
        totalVisibleFiles: number;
        byStage: Array<{ label: string; count: number }>;
        byProgress: Array<{ label: string; count: number }>;
      };
    };
    expect(wsJson.dashboardSummary.totalVisibleFiles).toBe(2);
    expect(wsJson.dashboardSummary.byStage).toContainEqual({ label: 'Schematic', count: 2 });
    expect(wsJson.dashboardSummary.byProgress).toContainEqual({ label: 'Not set', count: 1 });
    expect(wsJson.dashboardSummary.byProgress).toContainEqual({ label: 'In Progress', count: 1 });
    expect(wsJson.dashboardSummary.byProgress.find((b) => b.label === 'Not Started')).toBeUndefined();

    // The Projects page shows counts from the same files, only for Projects the person may open.
    type Facts = { facts: Array<{ projectId: string; createdBy: string; files: number; complete: number; stages: unknown[]; storage: string[] }> };
    const factsFor = async (headers: Record<string, string>) => ((await (await req('/v1/projects/facts', { headers })).json()) as Facts).facts;
    const known = (await factsFor(viewer.headers)).find((fact) => fact.projectId === projectId)!;
    expect(known).toMatchObject({ files: 2, complete: 0, stages: [{ label: 'Schematic', count: 2 }] });
    const stranger = await addMember('stranger.p7@studio.test', 'auth0|st-p7', 'Stranger Lee');
    expect(await factsFor(stranger.headers)).toEqual([]);
    const outsider = await seedUser('outsider.p7@studio.test', 'auth0|out-p7', 'Outsider Ola');
    await req('/v1/orgs', { method: 'POST', headers: outsider.headers, body: JSON.stringify({ displayName: 'Other Studio' }) });
    expect(await factsFor(outsider.headers)).toEqual([]);
    expect((await req(`/v1/sources/inclusions/${incBrief}/visibility`, { method: 'PATCH', headers: editor.headers, body: JSON.stringify({ hiddenFromSection: true }) })).status).toBe(200);
    expect((await factsFor(viewer.headers)).find((fact) => fact.projectId === projectId)).toMatchObject({ files: 1 });
    // When something last changed: long ago, then a Task of today, and never a day that is still to come.
    const changedAt = async () => Date.parse(((await factsFor(viewer.headers)).find((fact) => fact.projectId === projectId) as unknown as { changedAt: string }).changedAt);
    for (const table of ['project_notes', 'continuity_schedule_items', 'continuity_task_records']) await db.query(`UPDATE ${table} SET updated_at = '2020-01-01' WHERE project_id = $1`, [projectId]);
    await db.query(`UPDATE section_file_contexts SET updated_at = '2020-01-01' WHERE inclusion_id IN (SELECT id FROM source_inclusions WHERE project_id = $1)`, [projectId]);
    await db.query(`UPDATE source_inclusions SET modified_at_source = '2020-01-01' WHERE project_id = $1`, [projectId]);
    await db.query(`UPDATE projects SET updated_at = '2021-05-05T10:00:00Z' WHERE id = $1`, [projectId]);
    expect(new Date(await changedAt()).toISOString()).toBe('2021-05-05T10:00:00.000Z');
    expect((await req('/v1/tasks', { method: 'POST', headers: editor.headers, body: JSON.stringify({ title: 'Measure the wall', projectId }) })).status).toBe(201);
    expect(Date.now() - (await changedAt())).toBeLessThan(60_000);
    await db.query(`UPDATE source_inclusions SET modified_at_source = now() + interval '3 days' WHERE project_id = $1`, [projectId]);
    expect(await changedAt()).toBeLessThanOrEqual(Date.now() + 1000);
    expect((await req(`/v1/sources/inclusions/${incBrief}/visibility`, { method: 'PATCH', headers: editor.headers, body: JSON.stringify({ hiddenFromSection: false }) })).status).toBe(200);

    // Personal preferences isolation (Owner turns Storage on; for the Viewer it stays off)
    await req('/v1/sources/preferences/work-space', {
      method: 'PATCH',
      headers: owner.headers,
      body: JSON.stringify({
        showStorage: true,
        sortBy: 'stage',
        columnOrder: ['stage', 'description', 'progress', 'referenceNumber', 'application'],
        columnWidths: {},
        expandedFolderKeys: []
      })
    });
    const viewerPrefs = (await (
      await req('/v1/sources/preferences/work-space', { headers: viewer.headers })
    ).json()) as { showStorage: boolean; sortBy: string };
    expect(viewerPrefs.showStorage).toBe(false);
    expect(viewerPrefs.sortBy).toBe('name');
    // Choices saved by an earlier version still open without the columns that are gone, and the Projects page has its own.
    await db.query(`UPDATE user_workspace_preferences SET preferences_json = preferences_json || '{"sortBy":"size","hiddenColumns":["type","stage"]}'::jsonb WHERE account_id <> $1`, [crypto.randomUUID()]);
    expect(await (await req('/v1/sources/preferences/work-space', { headers: owner.headers })).json()).toMatchObject({ sortBy: 'name', hiddenColumns: ['stage'] });
    await req('/v1/sources/preferences/work-space', { method: 'PATCH', headers: owner.headers, body: JSON.stringify({ sortBy: 'stage', showStorage: true }) });
    const ownerPrefs = (await (await req('/v1/sources/preferences/work-space', { headers: owner.headers })).json()) as Record<string, unknown>;
    expect(ownerPrefs).toMatchObject({ viewMode: 'details', sortBy: 'stage', sortDirection: 'asc', hiddenColumns: [], projectsView: {} });
    const saved = await req('/v1/sources/preferences/work-space', { method: 'PATCH', headers: owner.headers, body: JSON.stringify({ ...ownerPrefs, projectsView: { viewMode: 'tiles', collapsed: ['x'] } }) });
    expect(await saved.json()).toMatchObject({ viewMode: 'details', projectsView: { viewMode: 'tiles', collapsed: ['x'] } });

    // Sync offline Work Space metadata conflict + resolution
    const bootRes = await (await req('/v1/sync/bootstrap', { headers: editor.headers })).json() as {
      orgId: string;
    };
    const conflictPayload = { projectId, description: 'Stale Offline Description' };
    const staleSync = await req('/v1/sync/push', {
      method: 'POST',
      headers: editor.headers,
      body: JSON.stringify({
        deviceId,
        orgId: bootRes.orgId,
        operations: [
          {
            opId: crypto.randomUUID(),
            deviceId,
            actorAccountId: editor.accountId,
            orgId: bootRes.orgId,
            activationGeneration: 1,
            recordKind: 'section_file_context',
            recordId: incPlan,
            baseRevision: 1,
            baseFieldRevisions: { description: 1 }, // current description rev is 2!
            operationType: 'section_file_context_update',
            payload: conflictPayload,
            payloadDigest: computePayloadDigest(conflictPayload),
            dependsOn: [],
            schemaVersion: 1,
            clientCreatedAt: new Date().toISOString()
          }
        ]
      })
    });
    const syncBody = (await staleSync.json()) as {
      results: Array<{ status: string; conflict?: { conflictId: string; conflictingFields?: string[] } }>;
    };
    expect(syncBody.results[0]!.status).toBe('conflict');
    expect(syncBody.results[0]!.conflict?.conflictingFields).toEqual(['description']);

    // Resolve Work Space metadata conflict via 'apply_local'
    const resConf = await req(
      `/v1/sync/conflicts/${syncBody.results[0]!.conflict!.conflictId}/resolve`,
      {
        method: 'POST',
        headers: editor.headers,
        body: JSON.stringify({
          resolution: 'apply_local',
          newOpId: crypto.randomUUID(),
          deviceId
        })
      }
    );
    expect(resConf.status).toBe(201);

    // Pin Work Space item -> shows in My Work Pins -> temporary disconnect leaves Pin marked unavailable ->
    // revoking Viewer's Project access removes Viewer's Pin per distinct Pin revocation policy!
    await req('/v1/my-work/pins', {
      method: 'PUT',
      headers: viewer.headers,
      body: JSON.stringify({ targetKind: 'source_inclusion', targetId: incPlan, projectId })
    });

    await req(`/v1/sources/connections/${rootConnId}/disconnect`, {
      method: 'POST',
      headers: editor.headers,
      body: JSON.stringify({ confirmDisconnect: true })
    });
    const pinsDuringDisconnect = (await (
      await req('/v1/my-work/pins', { headers: viewer.headers })
    ).json()) as { pins: Array<{ targetKind: string; targetId: string; status: string }> };
    expect(pinsDuringDisconnect.pins).toHaveLength(1);
    expect(pinsDuringDisconnect.pins[0]).toMatchObject({
      targetKind: 'source_inclusion',
      targetId: incPlan,
      status: 'unavailable'
    });

    // Revoke Viewer access -> Pin removed immediately!
    await req(`/v1/projects/${projectId}/direct-grants/${viewer.membershipId}`, {
      method: 'DELETE',
      headers: editor.headers
    });
    const pinsAfterRevoke = (await (
      await req('/v1/my-work/pins', { headers: viewer.headers })
    ).json()) as { pins: unknown[] };
    expect(pinsAfterRevoke.pins).toHaveLength(0);
  });
});
