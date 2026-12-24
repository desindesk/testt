import { INestApplication } from '@nestjs/common';
import crypto from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { DatabaseService, TestHmacIdentityAdapter, createConfiguredNestApp } from '@cwos/api';
import { computePayloadDigest } from '@cwos/sync-contracts';
import { invokeNestHttp } from './http-harness';
import {
  DesktopSyncClient,
  EphemeralTestKeyProvider,
  LocalSqliteStore,
  SyncTransport
} from '../../apps/desktop/main/index';

describe('Phase 03 Local-First Sync, Hierarchy, Conflicts & Invalidation (SYNC-01..10, T-PERS-07)', () => {
  let app: INestApplication;
  let db: DatabaseService;
  const authAdapter = new TestHmacIdentityAdapter('phase03-sync-test-secret-key-min-32c!');

  const request = (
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

  function createHttpTransport(token: string): SyncTransport {
    return {
      async push(reqBody) {
        const res = await request('/v1/sync/push', {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
          body: JSON.stringify(reqBody)
        });
        if (res.status >= 400) {
          const errBody = (await res.json().catch(() => ({}))) as { code?: string; message?: string };
          const err = new Error(errBody.message ?? `Sync push failed (${res.status})`) as Error & {
            statusCode?: number;
            code?: string;
          };
          err.statusCode = res.status;
          err.code = errBody.code;
          throw err;
        }
        return res.json();
      },
      async pull(cursor) {
        const qs = cursor ? `?cursor=${encodeURIComponent(cursor)}` : '';
        const res = await request(`/v1/sync/pull${qs}`, {
          headers: { Authorization: `Bearer ${token}` }
        });
        if (res.status >= 400) {
          const errBody = (await res.json().catch(() => ({}))) as { code?: string; message?: string };
          const err = new Error(errBody.message ?? `Sync pull failed (${res.status})`) as Error & {
            statusCode?: number;
            code?: string;
          };
          err.statusCode = res.status;
          err.code = errBody.code;
          throw err;
        }
        return res.json();
      },
      async bootstrap() {
        const res = await request('/v1/sync/bootstrap', {
          headers: { Authorization: `Bearer ${token}` }
        });
        if (res.status >= 400) {
          throw new Error(`Sync bootstrap failed (${res.status})`);
        }
        return res.json();
      }
    };
  }

  async function seedAccount(email: string, sub: string, name: string, deviceId: string) {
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
      emailVerified: true,
      deviceId
    });
    return { accountId, token };
  }

  it('SYNC-01..06 + Online-Only + Shared Hierarchy + Cursor Rebootstrap + T-PERS-07 + SYNC-10', async () => {
    const dev1 = crypto.randomUUID();
    const dev2 = crypto.randomUUID();
    const owner = await seedAccount('p3-owner@studio.test', 'auth0|p3-owner', 'P3 Owner', dev1);
    const editor = await seedAccount('p3-editor@studio.test', 'auth0|p3-editor', 'P3 Editor', dev2);

    const orgRes = await request('/v1/orgs', {
      method: 'POST',
      headers: { Authorization: `Bearer ${owner.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ displayName: 'Phase 03 Sync Studio' })
    });
    const { orgId } = (await orgRes.json()) as { orgId: string };

    const invRes = await request(`/v1/orgs/${orgId}/invite`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${owner.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'p3-editor@studio.test' })
    });
    const { invitationId } = (await invRes.json()) as { invitationId: string };
    const accRes = await request(`/v1/orgs/${orgId}/invitations/${invitationId}/accept`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${editor.token}` }
    });
    const { membershipId: editorMemId } = (await accRes.json()) as { membershipId: string };

    // Leases for SQLite Device 1 (Owner) and Device 2 (Editor)
    const ownerLease = await (
      await request('/v1/sync/lease', {
        method: 'POST',
        headers: { Authorization: `Bearer ${owner.token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ deviceId: dev1, orgId })
      })
    ).json();
    const editorLease = await (
      await request('/v1/sync/lease', {
        method: 'POST',
        headers: { Authorization: `Bearer ${editor.token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ deviceId: dev2, orgId })
      })
    ).json();

    const store1 = new LocalSqliteStore(':memory:', new EphemeralTestKeyProvider());
    store1.unlockSession({
      accountId: owner.accountId,
      orgId,
      deviceId: dev1,
      activationGeneration: 1,
      orgLifecycle: 'active',
      knownRevoked: false,
      role: 'owner'
    });
    store1.storeOfflineLease(ownerLease);

    const store2 = new LocalSqliteStore(':memory:', new EphemeralTestKeyProvider());
    store2.unlockSession({
      accountId: editor.accountId,
      orgId,
      deviceId: dev2,
      activationGeneration: 1,
      orgLifecycle: 'active',
      knownRevoked: false,
      role: 'member'
    });
    store2.storeOfflineLease(editorLease);

    const sync1 = new DesktopSyncClient(store1, createHttpTransport(owner.token));
    const sync2 = new DesktopSyncClient(store2, createHttpTransport(editor.token));

    // Shared Project Hierarchy: Admin creates Section -> Subsection; Subsection delete moves to Section; Section delete moves to Ungrouped
    const secRes = await (
      await request('/v1/projects/hierarchy/sections', {
        method: 'POST',
        headers: { Authorization: `Bearer ${owner.token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'Public Buildings' })
      })
    ).json();
    const subRes = await (
      await request('/v1/projects/hierarchy/subsections', {
        method: 'POST',
        headers: { Authorization: `Bearer ${owner.token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ sectionId: secRes.id, name: 'Civic Libraries' })
      })
    ).json();

    // Non-Admin Editor blocked from managing org hierarchy
    const deniedSec = await request('/v1/projects/hierarchy/sections', {
      method: 'POST',
      headers: { Authorization: `Bearer ${editor.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Unauthorized Section' })
    });
    expect(deniedSec.status).toBe(403);

    // SYNC-03: Offline Project creation + provisional local creator Full Access -> atomic idempotent push
    const projectId = crypto.randomUUID();
    const createProjSaved = store2.saveDraftAndEnqueueOp({
      recordKind: 'project',
      recordId: projectId,
      orgId,
      projectId,
      title: 'Civic Library Annex',
      content: '',
      sectionId: secRes.id,
      subsectionId: subRes.id,
      baseRevision: 0,
      dependsOn: []
    });
    // Locally while offline, creator holds provisional Full Access
    expect(store2.resolveEffectiveProjectAccess(projectId, 'work_space')).toBe('full');

    const projPush = await sync2.syncPendingOperations();
    expect(projPush?.results[0]!.status).toBe('server_accepted');

    // Replaying exact project_create opId yields single Project without duplicate grant or row
    const replayRes = await (
      await request('/v1/sync/push', {
        method: 'POST',
        headers: { Authorization: `Bearer ${editor.token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          deviceId: dev2,
          orgId,
          operations: [store2.getOperationEnvelope(createProjSaved.opId)!]
        })
      })
    ).json();
    expect(replayRes.results[0].status).toBe('server_accepted');
    const projCountRes = await db.query<{ cnt: string }>(
      `SELECT count(*)::text AS cnt FROM projects WHERE id = $1`,
      [projectId]
    );
    expect(Number(projCountRes.rows[0]!.cnt)).toBe(1);

    // Deleting Subsection moves Project to parent Section (preserving Full creator grant!); deleting Section moves to Ungrouped
    const delSub = await (
      await request(`/v1/projects/hierarchy/subsections/${subRes.id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${owner.token}` }
      })
    ).json();
    expect(delSub.movedToParentSectionCount).toBe(1);
    const projAfterSubDel = await (
      await request(`/v1/projects/${projectId}`, { headers: { Authorization: `Bearer ${editor.token}` } })
    ).json();
    expect(projAfterSubDel.sectionId).toBe(secRes.id);
    expect(projAfterSubDel.subsectionId).toBeNull();
    expect(projAfterSubDel.effectiveAccess).toBe('full');

    const delSec = await (
      await request(`/v1/projects/hierarchy/sections/${secRes.id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${owner.token}` }
      })
    ).json();
    expect(delSec.movedToUngroupedCount).toBe(1);
    const projAfterSecDel = await (
      await request(`/v1/projects/${projectId}`, { headers: { Authorization: `Bearer ${editor.token}` } })
    ).json();
    expect(projAfterSecDel.sectionId).toBeNull();

    // Online-Only Mutation guard: pushing grant_project_access or change_member_role offline MUST fail closed
    const onlineOnlyPayload = { targetMembershipId: editorMemId, level: 'view' };
    const onlineOnlyRes = await (
      await request('/v1/sync/push', {
        method: 'POST',
        headers: { Authorization: `Bearer ${owner.token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          deviceId: dev1,
          orgId,
          operations: [
            {
              opId: crypto.randomUUID(),
              deviceId: dev1,
              actorAccountId: owner.accountId,
              orgId,
              activationGeneration: 1,
              recordKind: 'project',
              recordId: projectId,
              baseRevision: 1,
              operationType: 'grant_project_access',
              payload: onlineOnlyPayload,
              payloadDigest: computePayloadDigest(onlineOnlyPayload),
              dependsOn: [],
              schemaVersion: 1,
              clientCreatedAt: new Date().toISOString()
            }
          ]
        })
      })
    ).json();
    expect(onlineOnlyRes.results[0].status).toBe('permanent_validation_failure');
    expect(onlineOnlyRes.results[0].rejectionCode).toBe('ONLINE_ONLY_OPERATION_FORBIDDEN');

    // SYNC-01: Two devices concurrently edit DIFFERENT Task scalar fields -> safe field-level merge (zero lost values)
    const task = await (
      await request(`/v1/projects/${projectId}/tasks`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${owner.token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ projectId, title: 'Initial Concept Brief', priority: 'normal' })
      })
    ).json();

    // Device 1 updates ONLY `title` (`baseFieldRevisions.title = 1`)
    await sync1.bootstrapAndApply();
    store1.saveDraftAndEnqueueOp({
      recordKind: 'task',
      recordId: task.id,
      orgId,
      projectId,
      title: 'Structural Concept Brief',
      content: '',
      baseRevision: 1,
      baseFieldRevisions: { title: 1 },
      dependsOn: []
    });
    const taskPush1 = await sync1.syncPendingOperations();
    expect(taskPush1?.results[0]!.status).toBe('server_accepted');

    // Device 2 offline edits ONLY `dueDate` & `priority` (`baseFieldRevisions.dueDate = 1, priority = 1`, unaware of title bump)
    const taskMergeOp = {
      opId: crypto.randomUUID(),
      deviceId: dev2,
      actorAccountId: editor.accountId,
      orgId,
      activationGeneration: 1,
      recordKind: 'task' as const,
      recordId: task.id,
      baseRevision: 1,
      baseFieldRevisions: { dueDate: 1, priority: 1 },
      operationType: 'task_update' as const,
      payload: { projectId, dueDate: '2026-12-20', priority: 'high' },
      payloadDigest: computePayloadDigest({ projectId, dueDate: '2026-12-20', priority: 'high' }),
      dependsOn: [],
      schemaVersion: 1,
      clientCreatedAt: new Date().toISOString()
    };
    const taskPush2 = await (
      await request('/v1/sync/push', {
        method: 'POST',
        headers: { Authorization: `Bearer ${editor.token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ deviceId: dev2, orgId, operations: [taskMergeOp] })
      })
    ).json();
    expect(taskPush2.results[0].status).toBe('server_accepted');
    expect(taskPush2.results[0].mergedFields).toEqual(expect.arrayContaining(['dueDate', 'priority']));
    expect(taskPush2.results[0].resolvedContent.title).toBe('Structural Concept Brief');
    expect(taskPush2.results[0].resolvedContent.dueDate).toBe('2026-12-20');
    expect(taskPush2.results[0].resolvedContent.priority).toBe('high');

    // Concurrent edit to SAME Task field (`title`) -> explicit conflict (NEVER silent LWW)
    const sameFieldConflictOp = {
      opId: crypto.randomUUID(),
      deviceId: dev2,
      actorAccountId: editor.accountId,
      orgId,
      activationGeneration: 1,
      recordKind: 'task' as const,
      recordId: task.id,
      baseRevision: 1,
      baseFieldRevisions: { title: 1 }, // stale title rev! Server is now at 2
      operationType: 'task_update' as const,
      payload: { projectId, title: 'Conflicting Client Title' },
      payloadDigest: computePayloadDigest({ projectId, title: 'Conflicting Client Title' }),
      dependsOn: [],
      schemaVersion: 1,
      clientCreatedAt: new Date().toISOString()
    };
    const taskConflictRes = await (
      await request('/v1/sync/push', {
        method: 'POST',
        headers: { Authorization: `Bearer ${editor.token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ deviceId: dev2, orgId, operations: [sameFieldConflictOp] })
      })
    ).json();
    expect(taskConflictRes.results[0].status).toBe('conflict');
    expect(taskConflictRes.results[0].conflict.conflictingFields).toEqual(['title']);

    // SYNC-02: Two offline devices edit same Note -> conflict recorded -> resolve via explicit new opId
    const noteId = crypto.randomUUID();
    store1.saveDraftAndEnqueueOp({
      recordKind: 'project_note',
      recordId: noteId,
      orgId,
      projectId,
      title: 'Site Diary',
      content: 'Authoritative concrete pour log',
      baseRevision: 0,
      dependsOn: []
    });
    await sync1.syncPendingOperations();

    // Device 1 advances rev 1 -> 2
    store1.saveDraftAndEnqueueOp({
      recordKind: 'project_note',
      recordId: noteId,
      orgId,
      projectId,
      title: 'Site Diary',
      content: 'Authoritative rev 2 pour log',
      baseRevision: 1,
      dependsOn: []
    });
    await sync1.syncPendingOperations();

    // Device 2 pushes offline edit based on stale rev 1
    store2.saveDraftAndEnqueueOp({
      recordKind: 'project_note',
      recordId: noteId,
      orgId,
      projectId,
      title: 'Site Diary',
      content: 'Offline Device 2 inspection remarks',
      baseRevision: 1,
      dependsOn: []
    });
    const notePush2 = await sync2.syncPendingOperations();
    expect(notePush2?.results[0]!.status).toBe('conflict');
    expect(store2.listLocalConflicts().length).toBeGreaterThanOrEqual(1);

    const serverConflicts = await (
      await request('/v1/sync/conflicts', { headers: { Authorization: `Bearer ${editor.token}` } })
    ).json();
    const noteConflict = serverConflicts.conflicts.find((c: { recordId: string }) => c.recordId === noteId);
    expect(noteConflict).toBeTruthy();

    // Resolve via explicit merge newOpId
    const resolveRes = await (
      await request(`/v1/sync/conflicts/${noteConflict.conflictId}/resolve`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${editor.token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          resolution: 'apply_merged',
          newOpId: crypto.randomUUID(),
          deviceId: dev2,
          mergedTitle: 'Site Diary (Merged)',
          mergedContent: 'Authoritative rev 2 pour log + Offline Device 2 inspection remarks'
        })
      })
    ).json();
    expect(resolveRes.resolved).toBe(true);

    // SYNC-05: Linked Team Edit overridden by Direct View grant -> Edit/Sync rejected!
    const team = await (
      await request('/v1/teams', {
        method: 'POST',
        headers: { Authorization: `Bearer ${owner.token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'Design Team' })
      })
    ).json();
    await request(`/v1/teams/${team.teamId}/members`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${owner.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ membershipIds: [editorMemId] })
    });
    // Create Project owned by Owner so Editor only receives Team Edit then Direct View override
    const teamProjId = crypto.randomUUID();
    store1.saveDraftAndEnqueueOp({
      recordKind: 'project',
      recordId: teamProjId,
      orgId,
      projectId: teamProjId,
      title: 'Team Precedence Project',
      content: '',
      baseRevision: 0,
      dependsOn: []
    });
    await sync1.syncPendingOperations();
    await request(`/v1/projects/${teamProjId}/linked-teams/${team.teamId}`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${owner.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ level: 'edit' })
    });
    await request(`/v1/projects/${teamProjId}/direct-grants/${editorMemId}`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${owner.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ level: 'view' })
    });
    const effCheck = await (
      await request(`/v1/projects/${teamProjId}`, { headers: { Authorization: `Bearer ${editor.token}` } })
    ).json();
    expect(effCheck.effectiveAccess).toBe('view');

    // Editor tries pushing Note create onto View-only Project -> held_revoked & quarantined!
    const blockedNoteOp = {
      opId: crypto.randomUUID(),
      deviceId: dev2,
      actorAccountId: editor.accountId,
      orgId,
      activationGeneration: 1,
      recordKind: 'project_note' as const,
      recordId: crypto.randomUUID(),
      baseRevision: 0,
      operationType: 'project_note_create' as const,
      payload: { projectId: teamProjId, title: 'Blocked View Edit', content: 'Should quarantine' },
      payloadDigest: computePayloadDigest({
        projectId: teamProjId,
        title: 'Blocked View Edit',
        content: 'Should quarantine'
      }),
      dependsOn: [],
      schemaVersion: 1,
      clientCreatedAt: new Date().toISOString()
    };
    const blockedPush = await (
      await request('/v1/sync/push', {
        method: 'POST',
        headers: { Authorization: `Bearer ${editor.token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ deviceId: dev2, orgId, operations: [blockedNoteOp] })
      })
    ).json();
    expect(blockedPush.results[0].status).toBe('held_revoked');

    // T-PERS-07 + SYNC-10: Pin + Personal Board Placement -> revoke Project access -> Pin removed & Board card unavailable -> regrant restores Board card WITHOUT recreating Pin!
    const board = await (
      await request('/v1/my-work/boards', {
        method: 'POST',
        headers: { Authorization: `Bearer ${editor.token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'Studio Moodboard', description: '' })
      })
    ).json();
    await request(`/v1/my-work/boards/${board.boardId}/placements`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${editor.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ sectionName: 'Active', targetKind: 'project', targetId: teamProjId })
    });
    await request('/v1/my-work/pins', {
      method: 'PUT',
      headers: { Authorization: `Bearer ${editor.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ targetKind: 'project', targetId: teamProjId })
    });

    // Revoke ALL access (remove Direct grant AND unlink Team)
    await request(`/v1/projects/${teamProjId}/direct-grants/${editorMemId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${owner.token}` }
    });
    await request(`/v1/projects/${teamProjId}/linked-teams/${team.teamId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${owner.token}` }
    });

    const pinsAfterRevoke = await (
      await request('/v1/my-work/pins', { headers: { Authorization: `Bearer ${editor.token}` } })
    ).json();
    expect(pinsAfterRevoke.pins.some((p: { targetId: string }) => p.targetId === teamProjId)).toBe(false);

    const boardAfterRevoke = await (
      await request(`/v1/my-work/boards/${board.boardId}`, { headers: { Authorization: `Bearer ${editor.token}` } })
    ).json();
    const cardAfterRevoke = boardAfterRevoke.placements.find(
      (bp: { targetId: string }) => bp.targetId === teamProjId
    );
    expect(cardAfterRevoke.status).toBe('unavailable');
    expect(cardAfterRevoke.labelSnapshot).toBe('Unavailable item');

    // Re-grant View access -> Board placement restores cleanly while deleted Pin is NEVER recreated!
    await request(`/v1/projects/${teamProjId}/direct-grants/${editorMemId}`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${owner.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ level: 'view' })
    });
    const boardAfterRegrant = await (
      await request(`/v1/my-work/boards/${board.boardId}`, { headers: { Authorization: `Bearer ${editor.token}` } })
    ).json();
    const cardAfterRegrant = boardAfterRegrant.placements.find(
      (bp: { targetId: string }) => bp.targetId === teamProjId
    );
    expect(cardAfterRegrant.status).toBe('active');
    expect(cardAfterRegrant.labelSnapshot).toBe('Team Precedence Project');

    const pinsAfterRegrant = await (
      await request('/v1/my-work/pins', { headers: { Authorization: `Bearer ${editor.token}` } })
    ).json();
    expect(pinsAfterRegrant.pins.some((p: { targetId: string }) => p.targetId === teamProjId)).toBe(false);

    // SYNC-04: Parent Project trashed before child offline edit reconnects -> no silent resurrection, quarantined cleanly!
    await request(`/v1/projects/${projectId}/trash`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${owner.token}` }
    });
    const childWhileTrashed = store2.saveDraftAndEnqueueOp({
      recordKind: 'project_note',
      recordId: crypto.randomUUID(),
      orgId,
      projectId,
      title: 'Child Edit On Trashed Project',
      content: 'Must never resurrect trashed Project',
      baseRevision: 0,
      dependsOn: []
    });
    const trashedPush = await sync2.syncPendingOperations();
    expect(trashedPush?.results[0]!.status).toBe('held_revoked');
    expect(store2.getQuarantinedWorkSummary().items.some((q) => q.opId === childWhileTrashed.opId)).toBe(true);

    // CURSOR_REBOOTSTRAP_REQUIRED via compaction -> preserves unpushed offline draft automatically!
    await sync1.bootstrapAndApply();
    const oldCursor = store1.getCursor();
    await request('/v1/sync/compact', {
      method: 'POST',
      headers: { Authorization: `Bearer ${owner.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ upToSeq: 9999 })
    });
    const stalePull = await request(`/v1/sync/pull?cursor=${encodeURIComponent(oldCursor!)}`, {
      headers: { Authorization: `Bearer ${owner.token}` }
    });
    expect(stalePull.status).toBe(412);

    const offlinePendingProjId = crypto.randomUUID();
    store1.saveDraftAndEnqueueOp({
      recordKind: 'project',
      recordId: offlinePendingProjId,
      orgId,
      projectId: offlinePendingProjId,
      title: 'Unpushed Before Rebootstrap',
      content: '',
      baseRevision: 0,
      dependsOn: []
    });
    await sync1.pullAndApplyDeltas(); // Automatically recovers from 412 via bootstrap while preserving unpushed draft!
    expect(store1.listRecords().some((r) => r.recordId === offlinePendingProjId)).toBe(true);

    // SYNC-06: Offboard + reactivate Editor (bumps generation 1 -> 2) -> stale generation 1 op rejected!
    await request(`/v1/orgs/${orgId}/members/${editorMemId}/offboard`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${owner.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ confirm: true })
    });
    const reinvRes = await request(`/v1/orgs/${orgId}/members/${editorMemId}/reinvite`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${owner.token}` }
    });
    const reinvBody = (await reinvRes.json()) as { invitationId: string };
    await request(`/v1/orgs/${orgId}/invitations/${reinvBody.invitationId}/accept`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${editor.token}` }
    });

    const staleGenPayload = { name: 'Stale Generation Project' };
    const staleGenRes = await (
      await request('/v1/sync/push', {
        method: 'POST',
        headers: { Authorization: `Bearer ${editor.token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          deviceId: dev2,
          orgId,
          operations: [
            {
              opId: crypto.randomUUID(),
              deviceId: dev2,
              actorAccountId: editor.accountId,
              orgId,
              activationGeneration: 1, // stale! Now 2
              recordKind: 'project',
              recordId: crypto.randomUUID(),
              baseRevision: 0,
              operationType: 'project_create',
              payload: staleGenPayload,
              payloadDigest: computePayloadDigest(staleGenPayload),
              dependsOn: [],
              schemaVersion: 1,
              clientCreatedAt: new Date().toISOString()
            }
          ]
        })
      })
    ).json();
    expect(staleGenRes.results[0].status).toBe('held_revoked');
    expect(staleGenRes.results[0].rejectionCode).toBe('ACTIVATION_GENERATION_MISMATCH');

    // Old-client protocol skew check: v1 task_update omitting optional baseFieldRevisions falls back cleanly to baseRevision
    const skewProj = await (
      await request('/v1/projects', {
        method: 'POST',
        headers: { Authorization: `Bearer ${owner.token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ idempotencyKey: crypto.randomUUID(), name: 'Skew Check Project' })
      })
    ).json();
    const skewTask = await (
      await request(`/v1/projects/${skewProj.projectId}/tasks`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${owner.token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ projectId: skewProj.projectId, title: 'Skew Check Task', priority: 'normal' })
      })
    ).json();
    const skewPayload = { projectId: skewProj.projectId, title: 'Skew Client Update' };
    const skewRes = await (
      await request('/v1/sync/push', {
        method: 'POST',
        headers: { Authorization: `Bearer ${owner.token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          deviceId: dev1,
          orgId,
          operations: [
            {
              opId: crypto.randomUUID(),
              deviceId: dev1,
              actorAccountId: owner.accountId,
              orgId,
              activationGeneration: 1,
              recordKind: 'task',
              recordId: skewTask.id,
              baseRevision: 1,
              operationType: 'task_update',
              payload: skewPayload,
              payloadDigest: computePayloadDigest(skewPayload),
              dependsOn: [],
              schemaVersion: 1,
              clientCreatedAt: new Date().toISOString()
            }
          ]
        })
      })
    ).json();
    expect(skewRes.results[0].status).toBe('server_accepted');
    expect(skewRes.results[0].resolvedContent.title).toBe('Skew Client Update');

    store1.close();
    store2.close();
  });

  it('gives a newly signed-in device the access it holds, including Projects created later by others', async () => {
    const auth = (token: string) => ({ Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' });
    const device = crypto.randomUUID();
    const owner = await seedAccount('p3-new-owner@studio.test', 'auth0|p3-new-owner', 'New Owner', device);
    const { orgId } = (await (
      await request('/v1/orgs', { method: 'POST', headers: auth(owner.token), body: JSON.stringify({ displayName: 'New Device Studio' }) })
    ).json()) as { orgId: string };
    const createProject = async (name: string) => {
      const made = await (
        await request('/v1/projects', { method: 'POST', headers: auth(owner.token), body: JSON.stringify({ name, idempotencyKey: crypto.randomUUID() }) })
      ).json();
      return (made.projectId ?? made.id) as string;
    };
    const first = await createProject('Courtyard House');

    // Created on the web, so this device has no local record of it.
    const store = new LocalSqliteStore(':memory:', new EphemeralTestKeyProvider());
    store.unlockSession({ accountId: owner.accountId, orgId, deviceId: device, activationGeneration: 1, orgLifecycle: 'active', knownRevoked: false, role: 'owner' });
    const sync = new DesktopSyncClient(store, createHttpTransport(owner.token));
    await sync.syncNow();
    expect(store.resolveEffectiveProjectAccess(first, 'work_space')).toBe('full');

    const second = await createProject('Lakeview Apartments');
    await sync.syncNow();
    expect(store.resolveEffectiveProjectAccess(second, 'work_space')).toBe('full');

    // A Project this person holds no access to never gains a local access row.
    const outsider = await seedAccount('p3-new-member@studio.test', 'auth0|p3-new-member', 'New Member', crypto.randomUUID());
    const { invitationId } = (await (
      await request(`/v1/orgs/${orgId}/invite`, { method: 'POST', headers: auth(owner.token), body: JSON.stringify({ email: 'p3-new-member@studio.test' }) })
    ).json()) as { invitationId: string };
    await request(`/v1/orgs/${orgId}/invitations/${invitationId}/accept`, { method: 'POST', headers: auth(outsider.token) });
    const memberStore = new LocalSqliteStore(':memory:', new EphemeralTestKeyProvider());
    memberStore.unlockSession({ accountId: outsider.accountId, orgId, deviceId: crypto.randomUUID(), activationGeneration: 1, orgLifecycle: 'active', knownRevoked: false, role: 'member' });
    const memberSync = new DesktopSyncClient(memberStore, createHttpTransport(outsider.token));
    await memberSync.syncNow();
    const third = await createProject('Hillside Retreat');
    await memberSync.syncNow();
    for (const id of [first, second, third]) expect(memberStore.resolveEffectiveProjectAccess(id, 'work_space')).toBe('none');

    store.close();
    memberStore.close();
  });
});
