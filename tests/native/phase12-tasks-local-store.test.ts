import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { SaveLocalDraftAndEnqueueInputSchema } from '@cwos/desktop-contracts';
import { TaskSummaryRecord, applyLocalTaskPatch, asBrand, evaluateTaskPermissions } from '@cwos/domain';
import type { SyncBootstrapResponse, SyncOperationEnvelope } from '@cwos/sync-contracts';
import { LocalSqliteStore } from '../../apps/desktop/main/local-data/sqlite-store';
import { SafeStorageBackend, SafeStorageKeyProvider } from '../../apps/desktop/main/index';

const ORG = '11111111-1111-4111-8111-111111111111';
const ACCOUNT = '22222222-2222-4222-8222-111111111111';
const MEMBER = '33333333-3333-4333-8333-111111111111';
const DEVICE = '88888888-8888-4888-8888-111111111111';

const keychain: SafeStorageBackend = {
  isEncryptionAvailable: () => true,
  encryptString: (text: string) => Buffer.from(`k:${text}`, 'utf8'),
  decryptString: (data: Buffer) => data.toString('utf8').slice(2)
} as SafeStorageBackend;

function standaloneTask(title: string): TaskSummaryRecord {
  return {
    id: crypto.randomUUID(),
    title,
    status: 'open',
    priority: 'none',
    description: '',
    projectId: null,
    projectName: null,
    startDate: null,
    dueDate: null,
    isPrivate: true,
    ownerAccountId: ACCOUNT,
    lifecycle: 'active',
    trashedAt: null,
    rowRevision: 1,
    fieldRevisions: { title: 1, description: 1, status: 1, priority: 1, startDate: 1, dueDate: 1 },
    updatedAt: new Date().toISOString(),
    directAssignees: [],
    assignedTeams: [],
    effectiveAssignees: [],
    historicalAssigneeNames: [],
    isFollowing: true,
    permissions: evaluateTaskPermissions({
      orgLifecycle: 'active',
      actorAccountId: ACCOUNT,
      taskOwnerAccountId: ACCOUNT,
      taskProjectId: null,
      projectAccess: 'none',
      isEffectiveAssignee: false
    })
  };
}

const toSync = (task: TaskSummaryRecord): NonNullable<SyncBootstrapResponse['tasks']>[number] => ({
  id: task.id,
  orgId: ORG,
  projectId: task.projectId,
  title: task.title,
  description: task.description,
  status: task.status,
  startDate: task.startDate,
  dueDate: task.dueDate,
  priority: task.priority,
  lifecycle: task.lifecycle,
  rowRevision: task.rowRevision,
  fieldRevisions: task.fieldRevisions,
  summary: task
});

const snapshot = (tasks: TaskSummaryRecord[]): SyncBootstrapResponse => ({
  orgId: ORG,
  cursor: 'seq:1:epoch:1',
  authorizationEpoch: 1,
  orgLifecycle: 'active',
  serverTime: new Date().toISOString(),
  entitlementVerifiedThrough: null,
  sections: [],
  subsections: [],
  projects: [],
  notes: [],
  tasks: tasks.map(toSync)
});

describe('Phase 12 — Tasks in the encrypted desktop store', () => {
  let dir: string;
  let store: LocalSqliteStore;

  const open = () => {
    const next = new LocalSqliteStore(
      path.join(dir, 'tasks.sqlite'),
      new SafeStorageKeyProvider(path.join(dir, 'keys'), keychain)
    );
    next.unlockSession({
      accountId: ACCOUNT,
      orgId: ORG,
      deviceId: DEVICE,
      activationGeneration: 1,
      orgLifecycle: 'active',
      knownRevoked: false
    });
    return next;
  };

  beforeEach(async () => {
    dir = await fs.mkdtemp(path.join(os.tmpdir(), 'cwos-p12-'));
    store = open();
    const now = Date.now();
    const expiresAt = new Date(now + 5 * 86_400_000).toISOString();
    store.storeOfflineLease(
      {
        leaseId: asBrand(crypto.randomUUID()),
        accountId: asBrand(ACCOUNT),
        orgId: asBrand(ORG),
        membershipId: asBrand(MEMBER),
        activationGeneration: 1,
        deviceId: asBrand(DEVICE),
        issuedAt: new Date(now).toISOString(),
        expiresAt,
        entitlementExpiresAt: expiresAt,
        authorizationEpoch: 1,
        signatureKeyId: 'test',
        signature: 'test'
      },
      now
    );
  });

  afterEach(async () => {
    store.close();
    await fs.rm(dir, { recursive: true, force: true });
  });

  /** Goes through the IPC schema, as the sandboxed renderer's call does. */
  const saveTask = (
    task: TaskSummaryRecord,
    payload: Record<string, unknown>,
    baseFieldRevisions?: Record<string, number>
  ) =>
    store.saveDraftAndEnqueueOp(
      SaveLocalDraftAndEnqueueInputSchema.parse({
        recordKind: 'task',
        recordId: task.id,
        projectId: task.projectId ?? task.id,
        title: task.title,
        content: task.description,
        task: { payload, summary: task },
        baseRevision: baseFieldRevisions ? task.rowRevision : 0,
        baseFieldRevisions,
        dependsOn: []
      })
    );
  const edit = (task: TaskSummaryRecord, patch: Parameters<typeof applyLocalTaskPatch>[1]) => {
    const next = applyLocalTaskPatch(task, patch, new Date().toISOString());
    const { opId } = saveTask(next.task, next.payload as Record<string, unknown>, next.baseFieldRevisions);
    return { ...next, opId };
  };
  const local = (id: string) => store.listRecords().find((r) => r.recordId === id);

  it('keeps a standalone Task and its ordered edits across restart, encrypted on disk', async () => {
    const task = standaloneTask('Confidential errand');
    saveTask(task, { title: task.title, projectId: null });
    const first = edit(task, { title: 'Confidential errand v2' });
    edit(first.task, { title: 'Confidential errand v3', startDate: '2026-12-01' });

    store.close();
    const files = (await fs.readdir(dir)).filter((f) => f.startsWith('tasks.sqlite'));
    for (const file of files) {
      expect((await fs.readFile(path.join(dir, file))).includes('Confidential errand')).toBe(false);
    }
    store = open();

    expect(local(task.id)).toMatchObject({
      syncState: 'pending_local',
      summary: { title: 'Confidential errand v3', startDate: '2026-12-01' }
    });
    const queued: SyncOperationEnvelope[] = store.listPendingOperations();
    expect(queued.map((o) => [o.operationType, o.payload.title, o.baseFieldRevisions?.title])).toEqual([
      ['task_create', 'Confidential errand', undefined],
      ['task_update', 'Confidential errand v2', 1],
      ['task_update', 'Confidential errand v3', 2]
    ]);
    expect(queued.every((o) => !o.payload.projectId)).toBe(true);
  });

  it('shows the newest local edit until its own result arrives, and survives a rebootstrap', () => {
    const task = standaloneTask('Draft');
    store.applyBootstrapSnapshot(snapshot([task]));
    const first = edit(task, { title: 'First' });
    const second = edit(first.task, { title: 'Second' });

    store.applyOperationOutcome({
      opId: first.opId,
      state: 'server_accepted',
      serverRevision: 2,
      resolvedContent: toSync({ ...task, title: 'First', rowRevision: 2 })
    });
    expect(local(task.id)).toMatchObject({ syncState: 'pending_local', summary: { title: 'Second' } });

    // Someone else's change arrives first, then a full refresh: the queued edit still stands.
    store.applyDeltaEntry({
      seq: 5,
      streamScope: 'account_private',
      recordKind: 'task',
      recordId: task.id,
      rowRevision: 9,
      changeKind: 'upsert',
      payload: toSync({ ...task, title: 'Remote', rowRevision: 9 }),
      occurredAt: new Date().toISOString()
    });
    store.applyBootstrapSnapshot(snapshot([{ ...task, title: 'Remote', rowRevision: 9 }]));
    expect(local(task.id)?.summary?.title).toBe('Second');
    expect(store.listPendingOperations().map((o) => o.payload.title)).toEqual(['Second']);

    store.applyOperationOutcome({
      opId: second.opId,
      state: 'server_accepted',
      serverRevision: 10,
      resolvedContent: toSync({ ...task, title: 'Second', rowRevision: 10 })
    });
    expect(local(task.id)).toMatchObject({ syncState: 'server_accepted', rowRevision: 10, title: 'Second' });
  });

  it('removes a Task whose access ended and holds its pending edit in quarantine', () => {
    const kept = standaloneTask('Kept');
    const lost = standaloneTask('Lost');
    const created = standaloneTask('Created offline');
    store.applyBootstrapSnapshot(snapshot([kept, lost]));
    edit(kept, { status: 'in_progress' });
    const held = edit(lost, { status: 'completed' });
    saveTask(created, { title: created.title });

    store.applyBootstrapSnapshot(snapshot([kept]));
    expect(local(lost.id)).toBeUndefined();
    expect(store.getQuarantinedWorkSummary().items.map((i) => i.opId)).toEqual([held.opId]);
    expect(store.listPendingOperations().map((o) => o.recordId)).toEqual([kept.id, created.id]);
    expect(local(created.id)?.summary?.title).toBe('Created offline');

    store.applyDeltaEntry({
      seq: 9,
      streamScope: 'account_private',
      recordKind: 'task',
      recordId: kept.id,
      rowRevision: 0,
      changeKind: 'redaction_directive',
      payload: null,
      redactionReason: 'task_unavailable',
      occurredAt: new Date().toISOString()
    });
    expect(local(kept.id)).toBeUndefined();
    expect(store.getQuarantinedWorkSummary().count).toBe(2);
  });

  it('rejects Task fields a device may not queue', () => {
    const task = standaloneTask('x');
    expect(() => saveTask(task, { title: 'x', ownerAccountId: 'someone-else' })).toThrow();
    expect(() => saveTask(task, { priority: 'urgent' })).toThrow();
  });

  it('keeps the pages someone saw encrypted, for that account alone, and shows none once access is known to be gone', () => {
    const page = '/v1/projects/44444444-4444-4444-8444-444444444444/schedule';
    store.saveLastSeen(page, '{"items":["Secret walk"]}');
    store.saveLastSeen(page, '{"items":["Secret walk 2"]}');
    expect(store.readLastSeen(page)).toMatchObject({ url: page, body: '{"items":["Secret walk 2"]}' });
    const rows = JSON.stringify(store['db'].prepare('SELECT * FROM local_last_seen').all());
    expect(rows).not.toContain('Secret');
    expect(rows).not.toContain('44444444-4444');
    store.updateOrgLifecycle('active', true);
    expect(store.readLastSeen(page)).toBeNull();
    store.updateOrgLifecycle('active', false);
    expect(store.listLastSeen()).toEqual([page]);
    expect(store.forgetLastSeen([page, '/v1/other'])).toBe(1);
    expect(store.listLastSeen()).toEqual([]);
  });
});
