import { INestApplication } from '@nestjs/common';
import crypto from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { DatabaseService, TestHmacIdentityAdapter, createConfiguredNestApp } from '@cwos/api';
import {
  SyncOperationEnvelope,
  SyncOperationType,
  computePayloadDigest
} from '@cwos/sync-contracts';
import { OfflineWorkspaceLease, asBrand } from '@cwos/domain';
import { invokeNestHttp } from './http-harness';
import {
  EphemeralTestKeyProvider,
  LocalSqliteStore
} from '../../apps/desktop/main/index';

interface HarnessResponse {
  status: number;
  json<T = unknown>(): Promise<T>;
}

describe('Phase 03 Local-First Sync Engine (SYNC-01 … SYNC-10)', () => {
  let app: INestApplication;
  let db: DatabaseService;
  const authAdapter = new TestHmacIdentityAdapter('phase03-sync-secret-key-min-32-chars!!');

  const request = (
    urlPath: string,
    init?: { method?: string; headers?: Record<string, string>; body?: string }
  ): Promise<HarnessResponse> => invokeNestHttp(app, urlPath, init);

  const authed = (token: string, extra?: Record<string, string>) => ({
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json',
    ...(extra ?? {})
  });

  beforeAll(async () => {
    db = new DatabaseService();
    await db.init();
    app = await createConfiguredNestApp({ identityAdapter: authAdapter, databaseService: db });
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  interface Person {
    accountId: string;
    email: string;
    providerSubject: string;
    deviceId: string;
    token: string;
  }

  async function createPerson(label: string): Promise<Person> {
    const accountId = crypto.randomUUID();
    const email = `${label}-${accountId.slice(0, 8)}@phase03.studio.example`;
    const providerSubject = `${label}-sub-${accountId}`;
    const deviceId = crypto.randomUUID();
    await db.query(
      `INSERT INTO accounts (id, canonical_email, email_verified_at, display_name)
       VALUES ($1, $2, now(), $3)`,
      [accountId, email, label]
    );
    await db.query(
      `INSERT INTO auth_identities (account_id, issuer, provider_subject) VALUES ($1, 'auth0', $2)`,
      [accountId, providerSubject]
    );
    const token = authAdapter.signToken({
      issuer: 'auth0',
      providerSubject,
      email,
      emailVerified: true,
      deviceId
    });
    return { accountId, email, providerSubject, deviceId, token };
  }

  async function createOrg(owner: Person, displayName: string): Promise<string> {
    const res = await request('/v1/orgs', {
      method: 'POST',
      headers: authed(owner.token),
      body: JSON.stringify({ displayName })
    });
    const body = await res.json<{ orgId: string }>();
    return body.orgId;
  }

  async function inviteAndAccept(
    orgId: string,
    owner: Person,
    invitee: Person
  ): Promise<string> {
    const invRes = await request(`/v1/orgs/${orgId}/invite`, {
      method: 'POST',
      headers: authed(owner.token),
      body: JSON.stringify({ email: invitee.email })
    });
    const { invitationId } = await invRes.json<{ invitationId: string }>();
    const accRes = await request(`/v1/orgs/${orgId}/invitations/${invitationId}/accept`, {
      method: 'POST',
      headers: authed(invitee.token)
    });
    const { membershipId } = await accRes.json<{ membershipId: string }>();
    return membershipId;
  }

  async function issueLease(person: Person, orgId: string): Promise<OfflineWorkspaceLease> {
    const res = await request('/v1/sync/lease', {
      method: 'POST',
      headers: authed(person.token),
      body: JSON.stringify({ deviceId: person.deviceId, orgId })
    });
    const dto = await res.json<Record<string, unknown>>();
    return {
      leaseId: asBrand(dto.leaseId as string),
      accountId: asBrand(dto.accountId as string),
      orgId: asBrand(dto.orgId as string),
      membershipId: asBrand(dto.membershipId as string),
      activationGeneration: dto.activationGeneration as number,
      deviceId: asBrand(dto.deviceId as string),
      issuedAt: dto.issuedAt as string,
      expiresAt: dto.expiresAt as string,
      entitlementExpiresAt: dto.entitlementExpiresAt as string,
      authorizationEpoch: dto.authorizationEpoch as number,
      signatureKeyId: dto.signatureKeyId as string,
      signature: dto.signature as string
    } as OfflineWorkspaceLease;
  }

  function buildOperation(params: {
    deviceId: string;
    actorAccountId: string;
    orgId: string;
    recordKind: SyncOperationEnvelope['recordKind'];
    recordId: string;
    operationType: SyncOperationType;
    payload: Record<string, unknown>;
    baseRevision: number;
    baseFieldRevisions?: Record<string, number>;
    activationGeneration?: number;
    dependsOn?: string[];
  }): SyncOperationEnvelope {
    return {
      opId: crypto.randomUUID(),
      deviceId: params.deviceId,
      actorAccountId: params.actorAccountId,
      orgId: params.orgId,
      activationGeneration: params.activationGeneration ?? 1,
      recordKind: params.recordKind,
      recordId: params.recordId,
      baseRevision: params.baseRevision,
      ...(params.baseFieldRevisions ? { baseFieldRevisions: params.baseFieldRevisions } : {}),
      operationType: params.operationType,
      payload: params.payload,
      payloadDigest: computePayloadDigest(params.payload),
      dependsOn: params.dependsOn ?? [],
      schemaVersion: 1,
      clientCreatedAt: new Date().toISOString()
    };
  }

  async function push(
    person: Person,
    orgId: string,
    operations: SyncOperationEnvelope[],
    leaseId?: string
  ): Promise<{
    results: Array<{
      opId: string;
      status: string;
      serverRevision?: number;
      mergedFields?: string[];
      rejectionCode?: string;
      requiresQuarantine?: boolean;
      conflict?: {
        conflictId: string;
        authoritativeRevision: number;
        recoverableLocalRevisionId: string;
        conflictingFields?: string[];
      };
    }>;
    nextPullHint: string;
  }> {
    const res = await request('/v1/sync/push', {
      method: 'POST',
      headers: authed(person.token),
      body: JSON.stringify({
        deviceId: person.deviceId,
        orgId,
        ...(leaseId ? { leaseId } : {}),
        operations
      })
    });
    if (res.status >= 400) {
      throw new Error(`push failed: ${res.status} ${JSON.stringify(await res.json())}`);
    }
    return res.json();
  }

  it('SYNC-03: a retried create after timeout yields exactly one Project and one ledger result', async () => {
    const owner = await createPerson('retry-owner');
    const orgId = await createOrg(owner, 'Retry Studio');
    const projectId = crypto.randomUUID();
    const createOp = buildOperation({
      deviceId: owner.deviceId,
      actorAccountId: owner.accountId,
      orgId,
      recordKind: 'project',
      recordId: projectId,
      operationType: 'project_create',
      payload: { name: 'Idempotent Pavilion' },
      baseRevision: 0
    });

    const first = await push(owner, orgId, [createOp]);
    expect(first.results[0]!.status).toBe('server_accepted');
    expect(first.results[0]!.serverRevision).toBe(1);

    // Byte-identical retry after an imagined timeout.
    const retry = await push(owner, orgId, [createOp]);
    expect(retry.results[0]!.status).toBe('server_accepted');
    expect(retry.results[0]!.serverRevision).toBe(1);

    const projects = await db.query<{ count: string }>(
      `SELECT COUNT(*)::text AS count FROM projects WHERE id = $1 AND org_id = $2`,
      [projectId, orgId]
    );
    expect(projects.rows[0]!.count).toBe('1');

    const ledger = await db.query<{ count: string }>(
      `SELECT COUNT(*)::text AS count FROM sync_operations
        WHERE issuer_account_id = $1 AND device_id = $2 AND op_id = $3`,
      [owner.accountId, owner.deviceId, createOp.opId]
    );
    expect(ledger.rows[0]!.count).toBe('1');
  });

  it('sends every change in its own order, also when there are more than one page of them', async () => {
    const owner = await createPerson('many-changes');
    const orgId = await createOrg(owner, 'Busy Studio');
    for (let i = 0; i < 120; i++) {
      await db.query(
        `INSERT INTO sync_change_log (org_id, stream_scope, record_kind, record_id, row_revision, change_kind, delta_payload)
         VALUES ($1, 'org_shared', 'project_section', $2, 1, 'upsert', $3::jsonb)`,
        [orgId, crypto.randomUUID(), JSON.stringify({ name: `Section ${i}`, sortOrder: i })]
      );
    }
    const names: string[] = [], seqs: number[] = [];
    for (let cursor = '', more = true; more; ) {
      const page = await (await request(`/v1/sync/pull?limit=25${cursor && `&cursor=${encodeURIComponent(cursor)}`}`, { headers: authed(owner.token) })).json<{
        entries: Array<{ seq: number; recordKind: string; payload: { name: string } }>; nextCursor: string; hasMore: boolean;
      }>();
      seqs.push(...page.entries.map((entry) => entry.seq));
      names.push(...page.entries.filter((entry) => entry.recordKind === 'project_section').map((entry) => entry.payload.name));
      cursor = page.nextCursor;
      more = page.hasMore;
    }
    expect(names).toEqual(Array.from({ length: 120 }, (_, i) => `Section ${i}`));
    expect(seqs).toEqual([...seqs].sort((x, y) => x - y));
  });

  it('SYNC-01: two devices editing different Task fields merge safely with no lost value', async () => {
    const owner = await createPerson('merge-owner');
    const orgId = await createOrg(owner, 'Merge Studio');
    const projectId = crypto.randomUUID();
    const taskId = crypto.randomUUID();

    const createProject = buildOperation({
      deviceId: owner.deviceId,
      actorAccountId: owner.accountId,
      orgId,
      recordKind: 'project',
      recordId: projectId,
      operationType: 'project_create',
      payload: { name: 'Field Merge Project' },
      baseRevision: 0
    });
    await push(owner, orgId, [createProject]);

    const createTask = buildOperation({
      deviceId: owner.deviceId,
      actorAccountId: owner.accountId,
      orgId,
      recordKind: 'task',
      recordId: taskId,
      operationType: 'task_create',
      payload: { projectId, title: 'Check grid', description: '', status: 'open', priority: 'normal' },
      baseRevision: 0
    });
    const created = await push(owner, orgId, [createTask]);
    expect(created.results[0]!.status).toBe('server_accepted');

    const allFieldRevs = { title: 1, description: 1, status: 1, dueDate: 1, priority: 1 };
    const deviceATitle = buildOperation({
      deviceId: owner.deviceId,
      actorAccountId: owner.accountId,
      orgId,
      recordKind: 'task',
      recordId: taskId,
      operationType: 'task_update',
      payload: { title: 'Check grid at 7.5m' },
      baseRevision: 1,
      baseFieldRevisions: allFieldRevs
    });
    const a = await push(owner, orgId, [deviceATitle]);
    expect(a.results[0]!.status).toBe('server_accepted');
    expect(a.results[0]!.mergedFields).toEqual(['title']);

    const deviceBStatus = buildOperation({
      deviceId: owner.deviceId,
      actorAccountId: owner.accountId,
      orgId,
      recordKind: 'task',
      recordId: taskId,
      operationType: 'task_update',
      payload: { status: 'completed' },
      baseRevision: 1,
      baseFieldRevisions: allFieldRevs
    });
    const b = await push(owner, orgId, [deviceBStatus]);
    expect(b.results[0]!.status).toBe('server_accepted');
    expect(b.results[0]!.mergedFields).toEqual(['status']);

    const task = await db.query<{ title: string; status: string; field_revisions: Record<string, number> }>(
      `SELECT title, status, field_revisions FROM continuity_task_records WHERE id = $1`,
      [taskId]
    );
    expect(task.rows[0]!.title).toBe('Check grid at 7.5m');
    expect(task.rows[0]!.status).toBe('completed');
    expect(task.rows[0]!.field_revisions.title).toBe(2);
    expect(task.rows[0]!.field_revisions.status).toBe(2);
  });

  it('SYNC-02: concurrent Note body edits preserve both revisions and can be resolved locally', async () => {
    const owner = await createPerson('note-owner');
    const orgId = await createOrg(owner, 'Note Studio');
    const projectId = crypto.randomUUID();
    const noteId = crypto.randomUUID();

    await push(owner, orgId, [
      buildOperation({
        deviceId: owner.deviceId,
        actorAccountId: owner.accountId,
        orgId,
        recordKind: 'project',
        recordId: projectId,
        operationType: 'project_create',
        payload: { name: 'Note Project' },
        baseRevision: 0
      })
    ]);
    await push(owner, orgId, [
      buildOperation({
        deviceId: owner.deviceId,
        actorAccountId: owner.accountId,
        orgId,
        recordKind: 'project_note',
        recordId: noteId,
        operationType: 'project_note_create',
        payload: { projectId, title: 'Structural Notes', content: 'Initial 6m bay' },
        baseRevision: 0
      })
    ]);

    // Device 1 advances the Note to revision 2.
    const advanced = await push(owner, orgId, [
      buildOperation({
        deviceId: owner.deviceId,
        actorAccountId: owner.accountId,
        orgId,
        recordKind: 'project_note',
        recordId: noteId,
        operationType: 'project_note_update',
        payload: { projectId, title: 'Structural Notes', content: 'Device 1: 7.5m bay' },
        baseRevision: 1
      })
    ]);
    expect(advanced.results[0]!.serverRevision).toBe(2);

    // Device 2 pushes a stale baseRevision: both values must survive.
    const conflict = await push(owner, orgId, [
      buildOperation({
        deviceId: owner.deviceId,
        actorAccountId: owner.accountId,
        orgId,
        recordKind: 'project_note',
        recordId: noteId,
        operationType: 'project_note_update',
        payload: { projectId, title: 'Structural Notes', content: 'Device 2: 8m bay' },
        baseRevision: 1
      })
    ]);
    expect(conflict.results[0]!.status).toBe('conflict');
    expect(conflict.results[0]!.conflict!.authoritativeRevision).toBe(2);
    const recoverableId = conflict.results[0]!.conflict!.recoverableLocalRevisionId;
    expect(recoverableId).toBeTruthy();

    const revisions = await db.query<{ content: string; is_conflict_copy: boolean }>(
      `SELECT content, is_conflict_copy FROM project_note_revisions WHERE note_id = $1 ORDER BY created_at ASC`,
      [noteId]
    );
    expect(revisions.rows.some((r) => r.content === 'Device 1: 7.5m bay')).toBe(true);
    expect(
      revisions.rows.some((r) => r.is_conflict_copy && r.content === 'Device 2: 8m bay')
    ).toBe(true);

    const conflictRow = await db.query<{ status: string }>(
      `SELECT status FROM sync_conflicts WHERE recoverable_revision_id = $1`,
      [recoverableId]
    );
    expect(conflictRow.rows[0]!.status).toBe('open');

    const resolve = await request(
      `/v1/sync/conflicts/${conflict.results[0]!.conflict!.conflictId}/resolve`,
      {
        method: 'POST',
        headers: authed(owner.token),
        body: JSON.stringify({
          resolution: 'apply_local',
          newOpId: crypto.randomUUID(),
          deviceId: owner.deviceId
        })
      }
    );
    expect(resolve.status).toBe(201);
    const resolved = await resolve.json<{ status: string; recordRevision: number }>();
    expect(resolved.status).toBe('resolved_local');
    expect(resolved.recordRevision).toBe(3);

    const note = await db.query<{ content: string; row_revision: string }>(
      `SELECT content, row_revision::text FROM project_notes WHERE id = $1`,
      [noteId]
    );
    expect(note.rows[0]!.content).toBe('Device 2: 8m bay');
    expect(note.rows[0]!.row_revision).toBe('3');

    const resolvedRow = await db.query<{ status: string }>(
      `SELECT status FROM sync_conflicts WHERE id = $1`,
      [conflict.results[0]!.conflict!.conflictId]
    );
    expect(resolvedRow.rows[0]!.status).toBe('resolved_local');
  });

  it('SYNC-04: trashing a parent Project before a child Note edit reconnects never resurrects it', async () => {
    const owner = await createPerson('trash-owner');
    const orgId = await createOrg(owner, 'Trash Studio');

    const created = await request('/v1/projects', {
      method: 'POST',
      headers: authed(owner.token),
      body: JSON.stringify({ idempotencyKey: crypto.randomUUID(), name: 'Doomed Project' })
    });
    const project = await created.json<{ projectId: string }>();
    const noteId = crypto.randomUUID();

    await push(owner, orgId, [
      buildOperation({
        deviceId: owner.deviceId,
        actorAccountId: owner.accountId,
        orgId,
        recordKind: 'project_note',
        recordId: noteId,
        operationType: 'project_note_create',
        payload: { projectId: project.projectId, title: 'Child Note', content: 'Before trash' },
        baseRevision: 0
      })
    ]);

    const trash = await request(`/v1/projects/${project.projectId}/trash`, {
      method: 'POST',
      headers: authed(owner.token)
    });
    expect(trash.status).toBeLessThan(400);

    const lateEdit = await push(owner, orgId, [
      buildOperation({
        deviceId: owner.deviceId,
        actorAccountId: owner.accountId,
        orgId,
        recordKind: 'project_note',
        recordId: noteId,
        operationType: 'project_note_update',
        payload: { projectId: project.projectId, title: 'Child Note', content: 'Offline edit after trash' },
        baseRevision: 1
      })
    ]);
    expect(lateEdit.results[0]!.status).toBe('held_revoked');
    expect(lateEdit.results[0]!.requiresQuarantine).toBe(true);

    const projectRow = await db.query<{ lifecycle: string }>(
      `SELECT lifecycle FROM projects WHERE id = $1`,
      [project.projectId]
    );
    expect(projectRow.rows[0]!.lifecycle).toBe('trashed');

    const noteRow = await db.query<{ content: string; row_revision: string }>(
      `SELECT content, row_revision::text FROM project_notes WHERE id = $1`,
      [noteId]
    );
    expect(noteRow.rows[0]!.content).toBe('Before trash');
    expect(noteRow.rows[0]!.row_revision).toBe('1');
  });

  it('SYNC-05: a Direct View grant overrides a linked Team Edit in the permission-aware snapshot', async () => {
    const owner = await createPerson('access-owner');
    const editor = await createPerson('access-editor');
    const orgId = await createOrg(owner, 'Access Studio');
    const editorMembershipId = await inviteAndAccept(orgId, owner, editor);

    const created = await request('/v1/projects', {
      method: 'POST',
      headers: authed(owner.token),
      body: JSON.stringify({ idempotencyKey: crypto.randomUUID(), name: 'Access Project' })
    });
    const project = await created.json<{ projectId: string }>();

    const teamRes = await request('/v1/teams', {
      method: 'POST',
      headers: authed(owner.token),
      body: JSON.stringify({ name: 'Design Team' })
    });
    const team = await teamRes.json<{ teamId: string }>();

    await request(`/v1/teams/${team.teamId}/members`, {
      method: 'POST',
      headers: authed(owner.token),
      body: JSON.stringify({ membershipIds: [editorMembershipId] })
    });
    await request(`/v1/projects/${project.projectId}/linked-teams/${team.teamId}`, {
      method: 'PUT',
      headers: authed(owner.token),
      body: JSON.stringify({ level: 'edit' })
    });

    const teamView = await request('/v1/sync/bootstrap', {
      headers: authed(editor.token)
    });
    const teamBootstrap = await teamView.json<{ projects: Array<{ id: string; effectiveAccess: string }> }>();
    expect(teamBootstrap.projects.find((p) => p.id === project.projectId)?.effectiveAccess).toBe('edit');

    // Direct View is more specific than the linked Team Edit and must win.
    await request(`/v1/projects/${project.projectId}/direct-grants/${editorMembershipId}`, {
      method: 'PUT',
      headers: authed(owner.token),
      body: JSON.stringify({ level: 'view' })
    });

    const directView = await request('/v1/sync/bootstrap', {
      headers: authed(editor.token)
    });
    const directBootstrap = await directView.json<{ projects: Array<{ id: string; effectiveAccess: string }> }>();
    expect(directBootstrap.projects.find((p) => p.id === project.projectId)?.effectiveAccess).toBe('view');
  });

  it('SYNC-06: a stale membership generation neither resurrects rights nor accepts stale writes', async () => {
    const owner = await createPerson('stale-owner');
    const editor = await createPerson('stale-editor');
    const orgId = await createOrg(owner, 'Stale Studio');
    const editorMembershipId = await inviteAndAccept(orgId, owner, editor);

    const created = await request('/v1/projects', {
      method: 'POST',
      headers: authed(owner.token),
      body: JSON.stringify({ idempotencyKey: crypto.randomUUID(), name: 'Glacier Project' })
    });
    const project = await created.json<{ projectId: string }>();
    await request(`/v1/projects/${project.projectId}/direct-grants/${editorMembershipId}`, {
      method: 'PUT',
      headers: authed(owner.token),
      body: JSON.stringify({ level: 'edit' })
    });

    // Editor captures a lease/write at generation 1, then is deactivated & reactivated (generation 2).
    const staleLease = await issueLease(editor, orgId);
    const staleOp = buildOperation({
      deviceId: editor.deviceId,
      actorAccountId: editor.accountId,
      orgId,
      recordKind: 'project',
      recordId: project.projectId,
      operationType: 'project_rename',
      payload: { name: 'Stale Rename' },
      baseRevision: 1
    });
    await db.query(
      `UPDATE memberships SET activation_generation = activation_generation + 1 WHERE id = $1`,
      [editorMembershipId]
    );

    const rejected = await push(editor, orgId, [staleOp], staleLease.leaseId);
    expect(rejected.results[0]!.status).toBe('held_revoked');
    expect(rejected.results[0]!.rejectionCode).toBe('LEASE_STALE_GENERATION');
    expect(rejected.results[0]!.requiresQuarantine).toBe(true);

    const projectRow = await db.query<{ name: string }>(
      `SELECT name FROM projects WHERE id = $1`,
      [project.projectId]
    );
    expect(projectRow.rows[0]!.name).toBe('Glacier Project');
  });

  it('SYNC-08/09: the device-local lease caps offline writes at the 14-day/entitlement boundary', async () => {
    const person = await createPerson('lease-person');
    const orgId = await createOrg(person, 'Lease Studio');
    const lease = await issueLease(person, orgId);

    const store = new LocalSqliteStore(':memory:', new EphemeralTestKeyProvider());
    store.unlockSession({
      accountId: person.accountId,
      orgId,
      deviceId: person.deviceId,
      activationGeneration: lease.activationGeneration,
      orgLifecycle: 'active',
      knownRevoked: false
    });
    store.storeOfflineLease(lease);

    const nowMs = Date.now();
    const noteId = crypto.randomUUID();
    store.saveDraftAndEnqueueOp(
      {
        recordKind: 'project_note',
        recordId: noteId,
        orgId,
        projectId: crypto.randomUUID(),
        title: 'In-window draft',
        content: 'Allowed',
        baseRevision: 0,
        dependsOn: []
      },
      { nowMs }
    );

    const day15Ms = nowMs + 15 * 24 * 60 * 60 * 1000;
    expect(() =>
      store.saveDraftAndEnqueueOp(
        {
          recordKind: 'project_note',
          recordId: crypto.randomUUID(),
          orgId,
          projectId: crypto.randomUUID(),
          title: 'Expired draft',
          content: '',
          baseRevision: 0,
          dependsOn: []
        },
        { nowMs: day15Ms }
      )
    ).toThrow(/OFFLINE_LEASE_EXPIRED/);

    store.close();
  });

  it('SYNC-10: known revocation redacts locally and quarantines pending drafts', async () => {
    const owner = await createPerson('revoke-owner');
    const editor = await createPerson('revoke-editor');
    const orgId = await createOrg(owner, 'Revocation Studio');
    const editorMembershipId = await inviteAndAccept(orgId, owner, editor);

    const created = await request('/v1/projects', {
      method: 'POST',
      headers: authed(owner.token),
      body: JSON.stringify({ idempotencyKey: crypto.randomUUID(), name: 'Revoked Project' })
    });
    const project = await created.json<{ projectId: string }>();
    await request(`/v1/projects/${project.projectId}/direct-grants/${editorMembershipId}`, {
      method: 'PUT',
      headers: authed(owner.token),
      body: JSON.stringify({ level: 'edit' })
    });

    const noteId = crypto.randomUUID();
    await push(owner, orgId, [
      buildOperation({
        deviceId: owner.deviceId,
        actorAccountId: owner.accountId,
        orgId,
        recordKind: 'project_note',
        recordId: noteId,
        operationType: 'project_note_create',
        payload: { projectId: project.projectId, title: 'Sensitive Note', content: 'Protected body' },
        baseRevision: 0
      })
    ]);

    // Editor device is bootstrapped then makes a pending local edit.
    const editorLease = await issueLease(editor, orgId);
    const editorStore = new LocalSqliteStore(':memory:', new EphemeralTestKeyProvider());
    editorStore.unlockSession({
      accountId: editor.accountId,
      orgId,
      deviceId: editor.deviceId,
      activationGeneration: editorLease.activationGeneration,
      orgLifecycle: 'active',
      knownRevoked: false
    });
    editorStore.storeOfflineLease(editorLease);
    editorStore.applyBootstrapSnapshot(
      await (
        await request('/v1/sync/bootstrap', { headers: authed(editor.token) })
      ).json()
    );
    const pending = editorStore.saveDraftAndEnqueueOp({
      recordKind: 'project_note',
      recordId: noteId,
      orgId,
      projectId: project.projectId,
      title: 'Sensitive Note edit',
      content: 'Unsynced local edit',
      baseRevision: 1,
      dependsOn: []
    });

    // Owner revokes the editor's direct grant -> authorization epoch advances.
    await request(`/v1/projects/${project.projectId}/direct-grants/${editorMembershipId}`, {
      method: 'DELETE',
      headers: authed(owner.token)
    });

    const pull = await request('/v1/sync/pull?limit=200', {
      headers: authed(editor.token)
    });
    const delta = await pull.json<{
      entries: Array<{ recordKind: string; recordId: string; changeKind: string }>;
    }>();
    for (const entry of delta.entries) {
      editorStore.applyDeltaEntry(entry as never);
    }

    expect(editorStore.listRecords()).toHaveLength(0);
    const quarantine = editorStore.getQuarantinedWorkSummary();
    expect(quarantine.count).toBeGreaterThanOrEqual(1);
    expect(quarantine.items.some((item) => item.opId === pending.opId)).toBe(true);
    editorStore.close();
  });

  it('SYNC-07: a restored session opening another account cache exposes no protected content', async () => {
    const accountA = await createPerson('isolation-a');
    const accountB = await createPerson('isolation-b');
    const orgA = await createOrg(accountA, 'Isolation A');
    const orgB = await createOrg(accountB, 'Isolation B');
    const leaseA = await issueLease(accountA, orgA);
    const leaseB = await issueLease(accountB, orgB);

    const store = new LocalSqliteStore(':memory:', new EphemeralTestKeyProvider());
    store.unlockSession({
      accountId: accountA.accountId,
      orgId: orgA,
      deviceId: accountA.deviceId,
      activationGeneration: leaseA.activationGeneration,
      orgLifecycle: 'active',
      knownRevoked: false
    });
    store.storeOfflineLease(leaseA);
    store.saveDraftAndEnqueueOp({
      recordKind: 'project_note',
      recordId: crypto.randomUUID(),
      orgId: orgA,
      projectId: crypto.randomUUID(),
      title: 'Account A secret',
      content: 'Never visible to B',
      baseRevision: 0,
      dependsOn: []
    });
    expect(store.listRecords()).toHaveLength(1);

    // Sign out (lock) then the restored tab unlocks as a different account.
    store.lockSession();
    expect(() => store.listRecords()).toThrow(/locked/);

    store.unlockSession({
      accountId: accountB.accountId,
      orgId: orgB,
      deviceId: accountB.deviceId,
      activationGeneration: leaseB.activationGeneration,
      orgLifecycle: 'active',
      knownRevoked: false
    });
    expect(store.listRecords()).toHaveLength(0);
    expect(store.listPendingOperations()).toHaveLength(0);
    store.close();
  });

  it('propagates Section/Subsection/Board/Pin hierarchy through bootstrap and local materialisation', async () => {
    const owner = await createPerson('hierarchy-owner');
    const orgId = await createOrg(owner, 'Hierarchy Studio');
    const projectId = crypto.randomUUID();
    await push(owner, orgId, [
      buildOperation({
        deviceId: owner.deviceId,
        actorAccountId: owner.accountId,
        orgId,
        recordKind: 'project',
        recordId: projectId,
        operationType: 'project_create',
        payload: { name: 'Hierarchy Project' },
        baseRevision: 0
      })
    ]);

    const sectionId = crypto.randomUUID();
    const subsectionId = crypto.randomUUID();
    await push(owner, orgId, [
      buildOperation({
        deviceId: owner.deviceId,
        actorAccountId: owner.accountId,
        orgId,
        recordKind: 'project_section',
        recordId: sectionId,
        operationType: 'project_section_upsert',
        payload: { name: 'Design', sortOrder: 0 },
        baseRevision: 0
      })
    ]);
    await push(owner, orgId, [
      buildOperation({
        deviceId: owner.deviceId,
        actorAccountId: owner.accountId,
        orgId,
        recordKind: 'project_subsection',
        recordId: subsectionId,
        operationType: 'project_subsection_upsert',
        payload: { sectionId, name: 'Concept', sortOrder: 0 },
        baseRevision: 0
      })
    ]);

    const move = await push(owner, orgId, [
      buildOperation({
        deviceId: owner.deviceId,
        actorAccountId: owner.accountId,
        orgId,
        recordKind: 'project',
        recordId: projectId,
        operationType: 'project_move_hierarchy',
        payload: { sectionId, subsectionId },
        baseRevision: 1
      })
    ]);
    expect(move.results[0]!.status).toBe('server_accepted');

    const boardRes = await request('/v1/my-work/boards', {
      method: 'POST',
      headers: authed(owner.token),
      body: JSON.stringify({ name: 'Personal Board', description: 'My work' })
    });
    const board = await boardRes.json<{ boardId: string }>();
    const placementId = crypto.randomUUID();
    const placement = await push(owner, orgId, [
      buildOperation({
        deviceId: owner.deviceId,
        actorAccountId: owner.accountId,
        orgId,
        recordKind: 'board_placement',
        recordId: placementId,
        operationType: 'board_placement_upsert',
        payload: {
          boardId: board.boardId,
          sectionName: 'Today',
          targetKind: 'project',
          targetId: projectId,
          projectId,
          labelSnapshot: 'Hierarchy Project',
          sortOrder: 0
        },
        baseRevision: 0
      })
    ]);
    expect(placement.results[0]!.status).toBe('server_accepted');

    const pinId = crypto.randomUUID();
    const pin = await push(owner, orgId, [
      buildOperation({
        deviceId: owner.deviceId,
        actorAccountId: owner.accountId,
        orgId,
        recordKind: 'user_pin',
        recordId: pinId,
        operationType: 'user_pin_set',
        payload: {
          targetKind: 'project',
          targetId: projectId,
          projectId,
          labelSnapshot: 'Hierarchy Project'
        },
        baseRevision: 0
      })
    ]);
    expect(pin.results[0]!.status).toBe('server_accepted');

    const bootstrap = await (
      await request('/v1/sync/bootstrap', { headers: authed(owner.token) })
    ).json<{
      sections: Array<{ id: string; name: string }>;
      subsections: Array<{ id: string; sectionId: string; name: string }>;
      boards: Array<{ id: string; placements: Array<{ id: string; sectionName: string }> }>;
      pins: Array<{ id: string; targetId: string }>;
      projects: Array<{ id: string; sectionId: string | null; subsectionId: string | null }>;
    }>();
    expect(bootstrap.sections.some((s) => s.id === sectionId && s.name === 'Design')).toBe(true);
    expect(bootstrap.subsections.some((s) => s.id === subsectionId && s.sectionId === sectionId)).toBe(true);
    expect(
      bootstrap.projects.some(
        (p) => p.id === projectId && p.sectionId === sectionId && p.subsectionId === subsectionId
      )
    ).toBe(true);
    expect(
      bootstrap.boards.some((b) => b.placements.some((p) => p.id === placementId && p.sectionName === 'Today'))
    ).toBe(true);
    expect(bootstrap.pins.some((p) => p.id === pinId && p.targetId === projectId)).toBe(true);

    const lease = await issueLease(owner, orgId);
    const store = new LocalSqliteStore(':memory:', new EphemeralTestKeyProvider());
    store.unlockSession({
      accountId: owner.accountId,
      orgId,
      deviceId: owner.deviceId,
      activationGeneration: lease.activationGeneration,
      orgLifecycle: 'active',
      knownRevoked: false
    });
    store.storeOfflineLease(lease);
    store.applyBootstrapSnapshot(bootstrap as never);

    const localHierarchy = store.listLocalHierarchy();
    expect(localHierarchy.sections.some((s) => s.id === sectionId)).toBe(true);
    expect(localHierarchy.subsections.some((s) => s.id === subsectionId && s.sectionId === sectionId)).toBe(true);
    expect(
      localHierarchy.projectAccess.some((p) => p.projectId === projectId && p.effectiveAccess === 'full')
    ).toBe(true);

    const localBoards = store.listLocalBoardsAndPins();
    expect(localBoards.boards.some((b) => b.id === board.boardId && b.placements.length === 1)).toBe(true);
    expect(localBoards.pins.some((p) => p.id === pinId && p.targetId === projectId)).toBe(true);
    store.close();
  });
});
