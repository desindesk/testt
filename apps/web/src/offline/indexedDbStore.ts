import { clearChatOnSignOut } from '../chat/chatStorage';
import type { TaskScalarPatch, TaskSummaryRecord } from '@cwos/domain';
import {
  SyncBootstrapResponse,
  SyncConflictDetail,
  SyncDeltaEntry,
  SyncOperationEnvelope,
  SyncOperationResult,
  SyncOperationState,
  computePayloadDigest
} from '@cwos/sync-contracts';

export interface BrowserOfflineScope {
  accountId: string;
  orgId: string;
  activationGeneration?: number;
}

export interface BrowserDraftRecord {
  /** Account+Org scoped primary key so a restored tab can never cross accounts. */
  key: string;
  accountId: string;
  orgId: string;
  id: string;
  projectId: string;
  recordKind: 'project' | 'project_note' | 'project_about' | 'task' | 'section_file_context';
  title: string;
  content: string;
  categoryId?: string | null;
  categoryName?: string | null;
  stage?: string | null;
  progress?: 'Not Started' | 'In Progress' | 'Nearly Complete' | 'Complete' | null;
  referenceNumber?: string | null;
  sectionId?: string | null;
  subsectionId?: string | null;
  dueDate?: string | null;
  priority?: 'none' | 'low' | 'medium' | 'high';
  /** Tasks only: the permission-filtered copy shown offline, including not-yet-synced local edits. */
  task?: TaskSummaryRecord;
  status?: 'open' | 'in_progress' | 'completed' | 'cancelled';
  fieldRevisions?: Record<string, number>;
  lifecycle?: 'active' | 'archived' | 'trashed';
  thumbnailUrl?: string | null;
  trashedAt?: string | null;
  effectiveAccess?: 'view' | 'edit' | 'full';
  personallyInvolved?: boolean;
  isProvisionalCreator?: boolean;
  rowRevision: number;
  syncState: SyncOperationState;
  updatedAt: string;
}

export interface BrowserPendingOperation {
  opId: string;
  key: string;
  accountId: string;
  orgId: string;
  recordId: string;
  projectId: string;
  payloadDigest: string;
  state: SyncOperationState;
  lastError?: string;
  envelope?: SyncOperationEnvelope;
  seq?: number;
  createdAt: string;
  /** The page that queued it; only that page, or a page loaded later, may replace or follow it. */
  tabId?: string;
  /** Set once it has been pushed; a sent operation is never replaced, since the server may have applied it. */
  sentAt?: string;
  /** A sent, still unanswered save of the same record that this one waits behind. */
  followsOpId?: string;
  acceptedRevision?: number;
}

let pendingOpSeqCounter = 0;
const TAB_ID = crypto.randomUUID();
const TAB_STARTED_AT = new Date().toISOString();
const inFlightOpIds = new Set<string>();
const isOpen = (o: BrowserPendingOperation) => o.state === 'pending_local' || o.state === 'retryable_failure';

export interface BrowserConflictRecord {
  conflictId: string;
  accountId: string;
  orgId: string;
  opId: string;
  recordKind: string;
  recordId: string;
  projectId: string;
  detail: SyncConflictDetail;
  localPayload: Record<string, unknown>;
  status: 'open' | 'resolved';
  createdAt: string;
}

export interface BrowserQuarantineRecord {
  opId: string;
  accountId: string;
  orgId: string;
  recordKind: string;
  recordId: string;
  reason: string;
  quarantinedAt: string;
}

export interface BrowserSyncMetadata {
  key: string;
  accountId: string;
  orgId: string;
  deviceId: string;
  cursor: string | null;
  sections: Array<{ id: string; name: string; sortOrder: number; rowRevision: number }>;
  subsections: Array<{ id: string; sectionId: string; parentSubsectionId?: string | null; name: string; sortOrder: number; rowRevision: number }>;
  updatedAt: string;
}

export interface BrowserPersistenceDiagnostics {
  indexedDbSupported: boolean;
  persistedGrant: boolean | null;
  quotaBytes: number | null;
  usageBytes: number | null;
  limitationNote: string;
}

const DB_NAME = 'cwos_browser_offline_v1';
const DB_VERSION = 4;
const STORE_RECORDS = 'local_records_v2';
const STORE_PENDING_OPS = 'pending_ops_v2';
const STORE_CONFLICTS = 'sync_conflicts_v3';
const STORE_QUARANTINE = 'quarantine_v3';
const STORE_META = 'sync_meta_v3';
const STORE_SEEN = 'last_seen_v4';

/**
 * The active device-local cache scope. It is only populated after an authenticated
 * bootstrap resolves an active account+Organisation. Reads/writes fail closed without it,
 * so a signed-out restored tab cannot enumerate another account's cached content (SYNC-07).
 */
let activeScope: BrowserOfflineScope | null = null;
let activeDeviceId: string | null = null;

export function setBrowserOfflineScope(scope: BrowserOfflineScope, deviceId?: string): void {
  activeScope = {
    accountId: scope.accountId,
    orgId: scope.orgId,
    activationGeneration: scope.activationGeneration ?? 1
  };
  activeDeviceId = deviceId ?? activeDeviceId ?? crypto.randomUUID();
}

export function getBrowserOfflineScope(): BrowserOfflineScope | null {
  return activeScope ? { ...activeScope } : null;
}

export function getBrowserDeviceId(): string {
  if (!activeDeviceId) {
    activeDeviceId = crypto.randomUUID();
  }
  return activeDeviceId;
}

export function clearBrowserOfflineScope(): void {
  activeScope = null;
  activeDeviceId = null;
}

function requireScope(): BrowserOfflineScope {
  if (!activeScope) {
    throw new Error('Browser offline scope is not established; cached content is inaccessible');
  }
  return activeScope;
}

function scopedKey(scope: BrowserOfflineScope, recordId: string): string {
  return `${scope.accountId}:${scope.orgId}:${recordId}`;
}

function metaKey(scope: BrowserOfflineScope): string {
  return `${scope.accountId}:${scope.orgId}`;
}

function openBrowserDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable in this browser context'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_RECORDS)) {
        db.createObjectStore(STORE_RECORDS, { keyPath: 'key' });
      }
      if (!db.objectStoreNames.contains(STORE_PENDING_OPS)) {
        db.createObjectStore(STORE_PENDING_OPS, { keyPath: 'opId' });
      }
      if (!db.objectStoreNames.contains(STORE_CONFLICTS)) {
        db.createObjectStore(STORE_CONFLICTS, { keyPath: 'conflictId' });
      }
      if (!db.objectStoreNames.contains(STORE_QUARANTINE)) {
        db.createObjectStore(STORE_QUARANTINE, { keyPath: 'opId' });
      }
      if (!db.objectStoreNames.contains(STORE_META)) {
        db.createObjectStore(STORE_META, { keyPath: 'key' });
      }
      if (!db.objectStoreNames.contains(STORE_SEEN)) {
        db.createObjectStore(STORE_SEEN, { keyPath: 'key' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Failed to open IndexedDB'));
  });
}

export async function probeBrowserPersistenceDiagnostics(): Promise<BrowserPersistenceDiagnostics> {
  const indexedDbSupported = typeof indexedDB !== 'undefined';
  let persistedGrant: boolean | null = null;
  let quotaBytes: number | null = null;
  let usageBytes: number | null = null;

  if (typeof navigator !== 'undefined' && navigator.storage) {
    try {
      if (typeof navigator.storage.persisted === 'function') {
        persistedGrant = await navigator.storage.persisted();
      }
      if (typeof navigator.storage.estimate === 'function') {
        const est = await navigator.storage.estimate();
        quotaBytes = est.quota ?? null;
        usageBytes = est.usage ?? null;
      }
    } catch {
      // Storage API restricted
    }
  }

  return {
    indexedDbSupported,
    persistedGrant,
    quotaBytes,
    usageBytes,
    limitationNote:
      'Offline work is kept in this browser, which may clear it when space runs low or in a private window. The desktop and installed mobile apps keep it more reliably.'
  };
}

/**
 * Atomic multi-store IndexedDB commit (record + pending SyncOperationEnvelope in one readwrite transaction).
 * Reports Saved locally ONLY after transaction `oncomplete`, and only within the active account scope.
 */
export async function saveBrowserDraftAndEnqueueOp(params: {
  id: string;
  projectId: string;
  title: string;
  content: string;
  rowRevision: number;
  recordKind?: 'project' | 'project_note' | 'project_about' | 'task';
  categoryId?: string | null;
  categoryName?: string | null;
  sectionId?: string | null;
  subsectionId?: string | null;
  dependsOn?: string[];
}): Promise<{ record: BrowserDraftRecord; op: BrowserPendingOperation }> {
  const scope = requireScope();
  const db = await openBrowserDb();
  const nowIso = new Date().toISOString();
  const opId = crypto.randomUUID();
  const deviceId = getBrowserDeviceId();
  const key = scopedKey(scope, params.id);
  const recordKind = params.recordKind ?? 'project_note';

  const operationType: SyncOperationEnvelope['operationType'] =
    recordKind === 'project'
      ? 'project_create'
      : recordKind === 'project_about'
        ? 'project_about_update'
        : recordKind === 'task'
          ? params.rowRevision === 0
            ? 'task_create'
            : 'task_update'
          : params.rowRevision === 0
            ? 'project_note_create'
            : 'project_note_update';

  const payload =
    recordKind === 'project'
      ? {
          name: params.title,
          ...(params.sectionId ? { sectionId: params.sectionId } : {}),
          ...(params.subsectionId ? { subsectionId: params.subsectionId } : {})
        }
      : recordKind === 'project_about'
        ? { projectId: params.projectId, content: params.content }
        : recordKind === 'task'
          ? { projectId: params.projectId, title: params.title, description: params.content }
          : {
              projectId: params.projectId,
              title: params.title,
              content: params.content,
              ...(params.categoryId !== undefined ? { categoryId: params.categoryId } : {})
            };

  const payloadDigest = computePayloadDigest(payload);
  const envelope: SyncOperationEnvelope = {
    opId,
    deviceId,
    actorAccountId: scope.accountId,
    orgId: scope.orgId,
    activationGeneration: scope.activationGeneration ?? 1,
    recordKind,
    recordId: params.id,
    baseRevision: params.rowRevision,
    operationType,
    payload,
    payloadDigest,
    dependsOn: params.dependsOn ?? [],
    schemaVersion: 1,
    clientCreatedAt: nowIso
  };

  const record: BrowserDraftRecord = {
    key,
    accountId: scope.accountId,
    orgId: scope.orgId,
    id: params.id,
    projectId: params.projectId,
    recordKind,
    title: params.title,
    content: params.content,
    categoryId: params.categoryId ?? null,
    categoryName: params.categoryName ?? null,
    sectionId: params.sectionId ?? null,
    subsectionId: params.subsectionId ?? null,
    effectiveAccess: recordKind === 'project' ? 'full' : undefined,
    isProvisionalCreator: recordKind === 'project',
    rowRevision: params.rowRevision,
    syncState: 'pending_local',
    updatedAt: nowIso
  };

  const op: BrowserPendingOperation = {
    opId,
    key,
    accountId: scope.accountId,
    orgId: scope.orgId,
    recordId: params.id,
    projectId: params.projectId,
    payloadDigest,
    state: 'pending_local',
    envelope,
    seq: Date.now() * 1000 + (++pendingOpSeqCounter % 1000),
    createdAt: nowIso,
    tabId: TAB_ID
  };

  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction([STORE_RECORDS, STORE_PENDING_OPS], 'readwrite');
    const opStore = tx.objectStore(STORE_PENDING_OPS);
    const commit = () => {
      tx.objectStore(STORE_RECORDS).put(record);
      opStore.put(op);
    };
    if (recordKind !== 'project_note' && recordKind !== 'project_about') {
      commit();
    } else {
      // Autosave queues many full-state saves; chain them so they never conflict with each other.
      // shortcut: two tabs editing one record offline still queue separate saves (and may conflict), upgrade if tabs must merge.
      const req = opStore.getAll();
      req.onsuccess = () => {
        const mine = (req.result as BrowserPendingOperation[]).filter(
          (o) =>
            o.key === key &&
            (o.tabId === TAB_ID || o.createdAt < TAB_STARTED_AT) &&
            o.envelope?.recordKind === recordKind
        );
        let base = envelope.baseRevision;
        const acceptedFrom = (b: number) =>
          mine.find((o) => o.state === 'server_accepted' && o.envelope!.baseRevision === b && (o.acceptedRevision ?? 0) > b);
        for (let acc = acceptedFrom(base); acc; acc = acceptedFrom(base)) base = acc.acceptedRevision!;
        for (const o of mine) {
          if (!isOpen(o)) continue;
          if (!o.sentAt) opStore.delete(o.opId);
          else if (o.envelope!.baseRevision === base) op.followsOpId = o.opId;
        }
        envelope.baseRevision = base;
        if (recordKind === 'project_note') {
          envelope.operationType = base === 0 ? 'project_note_create' : 'project_note_update';
        }
        record.rowRevision = base;
        commit();
      };
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('IndexedDB transaction failed'));
    tx.onabort = () => reject(tx.error ?? new Error('IndexedDB transaction aborted'));
  });

  db.close();
  return { record, op };
}

export async function listBrowserDrafts(): Promise<{
  records: BrowserDraftRecord[];
  pendingOps: BrowserPendingOperation[];
  conflicts: BrowserConflictRecord[];
  quarantine: BrowserQuarantineRecord[];
  metadata: BrowserSyncMetadata | null;
}> {
  const scope = requireScope();
  const db = await openBrowserDb();
  const readStore = <T>(storeName: string): Promise<T[]> =>
    new Promise<T[]>((resolve, reject) => {
      if (!db.objectStoreNames.contains(storeName)) {
        resolve([]);
        return;
      }
      const tx = db.transaction([storeName], 'readonly');
      const req = tx.objectStore(storeName).getAll();
      req.onsuccess = () => resolve(req.result as T[]);
      req.onerror = () => reject(req.error ?? new Error('Read failed'));
    });

  const [allRecs, allOps, allConflicts, allQuarantine, allMeta] = await Promise.all([
    readStore<BrowserDraftRecord>(STORE_RECORDS),
    readStore<BrowserPendingOperation>(STORE_PENDING_OPS),
    readStore<BrowserConflictRecord>(STORE_CONFLICTS),
    readStore<BrowserQuarantineRecord>(STORE_QUARANTINE),
    readStore<BrowserSyncMetadata>(STORE_META)
  ]);
  db.close();

  return {
    records: allRecs.filter((r) => r.accountId === scope.accountId && r.orgId === scope.orgId),
    pendingOps: allOps
      .filter((o) => o.accountId === scope.accountId && o.orgId === scope.orgId)
      .sort((a, b) => {
        if (a.seq !== undefined && b.seq !== undefined && a.seq !== b.seq) {
          return a.seq - b.seq;
        }
        const cmp = a.createdAt.localeCompare(b.createdAt);
        if (cmp !== 0) return cmp;
        const aRank = a.envelope?.recordKind === 'project' ? 0 : 1;
        const bRank = b.envelope?.recordKind === 'project' ? 0 : 1;
        return aRank - bRank;
      }),
    conflicts: allConflicts.filter(
      (c) => c.accountId === scope.accountId && c.orgId === scope.orgId && c.status === 'open'
    ),
    quarantine: allQuarantine.filter((q) => q.accountId === scope.accountId && q.orgId === scope.orgId),
    metadata: allMeta.find((m) => m.key === metaKey(scope)) ?? null
  };
}

export async function applyBrowserSyncPushResults(params: {
  results: SyncOperationResult[];
}): Promise<void> {
  const scope = requireScope();
  const db = await openBrowserDb();
  const nowIso = new Date().toISOString();

  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction([STORE_RECORDS, STORE_PENDING_OPS, STORE_CONFLICTS, STORE_QUARANTINE], 'readwrite');
    const recStore = tx.objectStore(STORE_RECORDS);
    const opStore = tx.objectStore(STORE_PENDING_OPS);
    const conflictStore = tx.objectStore(STORE_CONFLICTS);
    const quarantineStore = tx.objectStore(STORE_QUARANTINE);

    for (const res of params.results) {
      const getOpReq = opStore.get(res.opId);
      getOpReq.onsuccess = () => {
        const op = getOpReq.result as BrowserPendingOperation | undefined;
        if (!op || op.accountId !== scope.accountId || op.orgId !== scope.orgId) return;

        op.state = res.status;
        op.lastError = res.rejectionReason;
        if (res.status === 'server_accepted') op.acceptedRevision = res.serverRevision;
        opStore.put(op);
        if (res.status !== 'retryable_failure') {
          // A save waiting behind this one moves onto the accepted revision, or is sent as is to surface its own outcome.
          const followersReq = opStore.getAll();
          followersReq.onsuccess = () => {
            for (const f of followersReq.result as BrowserPendingOperation[]) {
              if (f.followsOpId !== op.opId || !f.envelope) continue;
              delete f.followsOpId;
              if (res.status === 'server_accepted' && res.serverRevision !== undefined) {
                f.envelope.baseRevision = res.serverRevision;
                if (f.envelope.operationType === 'project_note_create') f.envelope.operationType = 'project_note_update';
              }
              opStore.put(f);
            }
          };
        }

        const getRecReq = recStore.get(op.key);
        getRecReq.onsuccess = () => {
          const rec = getRecReq.result as BrowserDraftRecord | undefined;
          if (res.requiresQuarantine || res.status === 'held_revoked' || res.status === 'held_restricted') {
            quarantineStore.put({
              opId: op.opId,
              accountId: scope.accountId,
              orgId: scope.orgId,
              recordKind: op.envelope?.recordKind ?? 'project_note',
              recordId: op.recordId,
              reason: res.rejectionReason ?? res.status,
              quarantinedAt: nowIso
            } satisfies BrowserQuarantineRecord);
            if (res.status === 'held_revoked') {
              recStore.delete(op.key);
              return;
            }
          }

          if (res.status === 'conflict' && res.conflict) {
            conflictStore.put({
              conflictId: res.conflict.conflictId,
              accountId: scope.accountId,
              orgId: scope.orgId,
              opId: res.opId,
              recordKind: res.conflict.recordKind,
              recordId: res.conflict.recordId,
              projectId: op.projectId,
              detail: res.conflict,
              localPayload: op.envelope?.payload ?? {},
              status: 'open',
              createdAt: nowIso
            } satisfies BrowserConflictRecord);
          }

          if (rec?.recordKind === 'task') {
            // A later edit may still be queued; only the last outcome decides the cached Task's state.
            const allOpsReq = opStore.getAll();
            allOpsReq.onsuccess = () => {
              const queued = (allOpsReq.result as BrowserPendingOperation[]).some(
                (o) =>
                  o.key === op.key &&
                  o.opId !== op.opId &&
                  (o.state === 'pending_local' || o.state === 'retryable_failure')
              );
              if (queued) return;
              const accepted = (res.resolvedContent as { summary?: TaskSummaryRecord } | undefined)?.summary;
              recStore.put(
                res.status === 'server_accepted' && accepted
                  ? taskRecord(scope, accepted, 'server_accepted')
                  : { ...rec, syncState: res.status, updatedAt: nowIso }
              );
            };
            return;
          }

          if (rec) {
            rec.syncState = res.status;
            if (res.status === 'server_accepted' && res.serverRevision !== undefined) {
              rec.rowRevision = res.serverRevision;
              rec.isProvisionalCreator = false;
            }
            rec.updatedAt = nowIso;
            recStore.put(rec);
          }
        };
      };
    }

    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('IndexedDB update failed'));
  });

  db.close();
}

/** Marks the queued operations this page may push now and returns them in queue order. */
export async function claimBrowserPendingOps(): Promise<SyncOperationEnvelope[]> {
  const scope = requireScope();
  const db = await openBrowserDb();
  const nowIso = new Date().toISOString();
  try {
    return await new Promise<SyncOperationEnvelope[]>((resolve, reject) => {
      const tx = db.transaction([STORE_PENDING_OPS], 'readwrite');
      const store = tx.objectStore(STORE_PENDING_OPS);
      const claimed: BrowserPendingOperation[] = [];
      const req = store.getAll();
      req.onsuccess = () => {
        const all = (req.result as BrowserPendingOperation[]).filter(
          (o) => o.accountId === scope.accountId && o.orgId === scope.orgId
        );
        const openIds = new Set(all.filter(isOpen).map((o) => o.opId));
        for (const o of all) {
          const waiting = o.followsOpId !== undefined && openIds.has(o.followsOpId);
          if (!o.envelope || !isOpen(o) || waiting || inFlightOpIds.has(o.opId)) continue;
          o.sentAt = nowIso;
          store.put(o);
          claimed.push(o);
        }
      };
      tx.oncomplete = () => {
        claimed.sort((a, b) => (a.seq ?? 0) - (b.seq ?? 0) || a.createdAt.localeCompare(b.createdAt));
        for (const o of claimed) inFlightOpIds.add(o.opId);
        resolve(claimed.map((o) => o.envelope!));
      };
      tx.onerror = () => reject(tx.error ?? new Error('Pending operations could not be read'));
    });
  } finally {
    db.close();
  }
}

export function releaseBrowserClaimedOps(opIds: readonly string[]): void {
  for (const id of opIds) inFlightOpIds.delete(id);
}

export async function markBrowserConflictResolved(conflictId: string): Promise<void> {
  const scope = requireScope();
  const db = await openBrowserDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction([STORE_CONFLICTS, STORE_PENDING_OPS], 'readwrite');
    const store = tx.objectStore(STORE_CONFLICTS);
    const opStore = tx.objectStore(STORE_PENDING_OPS);
    const req = store.get(conflictId);
    req.onsuccess = () => {
      const c = req.result as BrowserConflictRecord | undefined;
      if (c && c.accountId === scope.accountId && c.orgId === scope.orgId) {
        c.status = 'resolved';
        store.put(c);
        const opReq = opStore.get(c.opId);
        opReq.onsuccess = () => {
          const op = opReq.result as BrowserPendingOperation | undefined;
          if (op && op.accountId === scope.accountId && op.orgId === scope.orgId) {
            op.state = 'server_accepted';
            opStore.put(op);
          }
        };
      }
    };
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Conflict update failed'));
  });
  db.close();
}

export async function retryBrowserQuarantinedOpIfPermitted(params: {
  opId: string;
  orgLifecycle: string;
  projectAccessByProjectId: Record<string, 'none' | 'view' | 'edit' | 'full'>;
}): Promise<{ requeued: boolean; opId: string }> {
  const scope = requireScope();
  if (params.orgLifecycle !== 'active') {
    throw new Error('This Organisation is read-only now, so the change cannot be sent.');
  }
  const db = await openBrowserDb();
  const nowIso = new Date().toISOString();

  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction([STORE_RECORDS, STORE_PENDING_OPS, STORE_QUARANTINE], 'readwrite');
      const recStore = tx.objectStore(STORE_RECORDS);
      const opStore = tx.objectStore(STORE_PENDING_OPS);
      const qStore = tx.objectStore(STORE_QUARANTINE);

      const qReq = qStore.get(params.opId);
      qReq.onsuccess = () => {
        const q = qReq.result as BrowserQuarantineRecord | undefined;
        if (!q || q.accountId !== scope.accountId || q.orgId !== scope.orgId) {
          reject(new Error('This change is not on this device any more.'));
          return;
        }
        const opReq = opStore.get(params.opId);
        opReq.onsuccess = () => {
          const op = opReq.result as BrowserPendingOperation | undefined;
          const env = op?.envelope;
          if (!op || !env) {
            reject(new Error('This change cannot be sent again. Make it once more.'));
            return;
          }
          if (env.activationGeneration !== (scope.activationGeneration ?? 1)) {
            reject(new Error('You left this Organisation and came back since then, so the change cannot be sent. Make it once more.'));
            return;
          }
          const targetProjectId =
            env.recordKind === 'project' || env.recordKind === 'project_about'
              ? env.recordId
              : op.projectId;
          const effectiveAccess = params.projectAccessByProjectId[targetProjectId] ?? 'none';
          if (
            // Task authority can come from assignment or ownership, so only the server can decide it.
            env.recordKind !== 'task' &&
            env.operationType !== 'project_create' &&
            effectiveAccess !== 'edit' &&
            effectiveAccess !== 'full'
          ) {
            reject(new Error('You need Edit or Full Access in this Project to send this.'));
            return;
          }
          op.state = 'pending_local';
          op.lastError = undefined;
          opStore.put(op);
          qStore.delete(params.opId);

          if (env.recordKind === 'task') return;
          const p = env.payload;
          recStore.put({
            key: scopedKey(scope, env.recordId),
            accountId: scope.accountId,
            orgId: scope.orgId,
            id: env.recordId,
            projectId: op.projectId,
            recordKind: env.recordKind as BrowserDraftRecord['recordKind'],
            title: String(p.name ?? p.title ?? 'Recovered Draft'),
            content: String(p.content ?? p.description ?? ''),
            sectionId: typeof p.sectionId === 'string' ? p.sectionId : null,
            subsectionId: typeof p.subsectionId === 'string' ? p.subsectionId : null,
            effectiveAccess: env.operationType === 'project_create' ? 'full' : undefined,
            isProvisionalCreator: env.operationType === 'project_create',
            rowRevision: env.baseRevision,
            syncState: 'pending_local',
            updatedAt: nowIso
          } satisfies BrowserDraftRecord);
        };
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('The change could not be sent. Try again.'));
    });
    return { requeued: true, opId: params.opId };
  } finally {
    db.close();
  }
}

export async function discardBrowserQuarantinedOp(opId: string): Promise<void> {
  const scope = requireScope();
  const db = await openBrowserDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction([STORE_QUARANTINE, STORE_PENDING_OPS], 'readwrite');
    const qStore = tx.objectStore(STORE_QUARANTINE);
    const opStore = tx.objectStore(STORE_PENDING_OPS);
    const qReq = qStore.get(opId);
    qReq.onsuccess = () => {
      const q = qReq.result as BrowserQuarantineRecord | undefined;
      if (q && q.accountId === scope.accountId && q.orgId === scope.orgId) {
        qStore.delete(opId);
      }
    };
    const opReq = opStore.get(opId);
    opReq.onsuccess = () => {
      const op = opReq.result as BrowserPendingOperation | undefined;
      if (op && op.accountId === scope.accountId && op.orgId === scope.orgId) {
        opStore.delete(opId);
      }
    };
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Failed to discard held draft'));
  });
  db.close();
}

export async function applyBrowserBootstrapSnapshot(
  snapshot: SyncBootstrapResponse
): Promise<void> {
  const scope = requireScope();
  const db = await openBrowserDb();
  const nowIso = new Date().toISOString();
  const deviceId = getBrowserDeviceId();

  await new Promise<void>((resolve, reject) => {
    const stores = [STORE_RECORDS, STORE_PENDING_OPS, STORE_META];
    if (db.objectStoreNames.contains(STORE_QUARANTINE)) {
      stores.push(STORE_QUARANTINE);
    }
    const tx = db.transaction(stores, 'readwrite');
    const recStore = tx.objectStore(STORE_RECORDS);
    const opStore = tx.objectStore(STORE_PENDING_OPS);
    const metaStore = tx.objectStore(STORE_META);
    const quarantineStore = stores.includes(STORE_QUARANTINE)
      ? tx.objectStore(STORE_QUARANTINE)
      : null;

    const allowedProjectIds = new Set(
      snapshot.projects.filter((p) => p.lifecycle !== 'trashed').map((p) => p.id)
    );
    const allowedWriteProjectIds = new Set(
      snapshot.projects.filter((p) => p.lifecycle === 'active').map((p) => p.id)
    );

    const reqAllOps = opStore.getAll();
    reqAllOps.onsuccess = () => {
      const scopedOps = (reqAllOps.result as BrowserPendingOperation[]).filter(
        (o) =>
          o.accountId === scope.accountId &&
          o.orgId === scope.orgId &&
          (o.state === 'pending_local' ||
            o.state === 'sending' ||
            o.state === 'retryable_failure' ||
            o.state === 'auth_expired' ||
            o.state === 'conflict')
      );

      const provisionalOfflineProjectIds = new Set(
        scopedOps
          .filter((o) => o.envelope?.operationType === 'project_create')
          .map((o) => o.recordId)
      );

      const snapshotTaskIds = new Set((snapshot.tasks ?? []).map((t) => t.id));
      // The server cannot name a Task it was not sent yet. A change to one that is new here goes the way of its creation.
      const newTaskIds = new Set(scopedOps.filter((o) => o.envelope?.operationType === 'task_create').map((o) => o.recordId));
      const activePendingRecordIds = new Set<string>();
      for (const op of scopedOps) {
        const projectPermitted =
          allowedWriteProjectIds.has(op.projectId) || provisionalOfflineProjectIds.has(op.projectId);
        const isTask = op.envelope?.recordKind === 'task';
        const permitted = isTask
          ? snapshotTaskIds.has(op.recordId) ||
            (newTaskIds.has(op.recordId) && (op.projectId === '' || projectPermitted))
          : projectPermitted;
        if (!permitted) {
          // Keep the held Task edit itself so a later permitted retry can still send it.
          if (isTask) opStore.put({ ...op, state: 'held_revoked' } satisfies BrowserPendingOperation);
          else opStore.delete(op.opId);
          quarantineStore?.put({
            opId: op.opId,
            accountId: scope.accountId,
            orgId: scope.orgId,
            recordKind: op.envelope?.recordKind ?? 'record',
            recordId: op.recordId,
            reason: isTask ? 'This Task is no longer available to you' : 'You can no longer change this Project, or it is in the Trash.',
            quarantinedAt: nowIso
          } satisfies BrowserQuarantineRecord);
        } else {
          activePendingRecordIds.add(op.recordId);
        }
      }

      const reqAllRecs = recStore.getAll();
      reqAllRecs.onsuccess = () => {
        for (const rec of reqAllRecs.result as BrowserDraftRecord[]) {
          if (rec.accountId !== scope.accountId || rec.orgId !== scope.orgId) {
            continue;
          }
          const keep =
            rec.recordKind === 'task'
              ? activePendingRecordIds.has(rec.id)
              : allowedProjectIds.has(rec.projectId) || provisionalOfflineProjectIds.has(rec.projectId);
          if (!keep) {
            recStore.delete(rec.key);
          }
        }

        for (const proj of snapshot.projects) {
          if (proj.lifecycle === 'trashed') {
            recStore.delete(scopedKey(scope, proj.id));
            continue;
          }
          if (!activePendingRecordIds.has(proj.id)) {
            recStore.put({
              key: scopedKey(scope, proj.id),
              accountId: scope.accountId,
              orgId: scope.orgId,
              id: proj.id,
              projectId: proj.id,
              recordKind: 'project',
              title: proj.name,
              content: proj.aboutContent ?? '',
              sectionId: proj.sectionId ?? null,
              subsectionId: proj.subsectionId ?? null,
              lifecycle: proj.lifecycle,
              thumbnailUrl: proj.thumbnailUrl ?? null,
              trashedAt: proj.trashedAt ?? null,
              effectiveAccess: proj.effectiveAccess,
              personallyInvolved: proj.personallyInvolved,
              isProvisionalCreator: false,
              rowRevision: proj.rowRevision,
              syncState: 'server_accepted',
              updatedAt: nowIso
            } satisfies BrowserDraftRecord);
          }
        }

        for (const t of snapshot.tasks ?? []) {
          if (t.summary && !activePendingRecordIds.has(t.id)) {
            recStore.put(taskRecord(scope, t.summary, 'server_accepted'));
          }
        }

        for (const note of snapshot.notes) {
          if (note.lifecycle !== 'active') {
            recStore.delete(scopedKey(scope, note.id));
            continue;
          }
          if (!activePendingRecordIds.has(note.id)) {
            recStore.put({
              key: scopedKey(scope, note.id),
              accountId: scope.accountId,
              orgId: scope.orgId,
              id: note.id,
              projectId: note.projectId,
              recordKind: 'project_note',
              title: note.title,
              content: note.content,
              categoryId: note.categoryId ?? null,
              categoryName: note.categoryName ?? null,
              lifecycle: note.lifecycle,
              trashedAt: note.trashedAt ?? null,
              rowRevision: note.rowRevision,
              syncState: 'server_accepted',
              updatedAt: note.updatedAt ?? nowIso
            } satisfies BrowserDraftRecord);
          }
        }
      };

      metaStore.put({
        key: metaKey(scope),
        accountId: scope.accountId,
        orgId: scope.orgId,
        deviceId,
        cursor: snapshot.cursor,
        sections: (snapshot.sections ?? []).map((s) => ({
          id: s.id,
          name: s.name,
          sortOrder: s.sortOrder,
          rowRevision: s.rowRevision
        })),
        subsections: (snapshot.subsections ?? []).map((s) => ({
          id: s.id,
          sectionId: s.sectionId,
          parentSubsectionId: s.parentSubsectionId ?? null,
          name: s.name,
          sortOrder: s.sortOrder,
          rowRevision: s.rowRevision
        })),
        updatedAt: nowIso
      } satisfies BrowserSyncMetadata);
    };

    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('IndexedDB bootstrap save failed'));
  });

  db.close();
}

/**
 * Applies authoritative pull deltas to the browser cache within the active scope.
 * Access redactions remove cached content and drop pending drafts from the normal cache
 * (the encrypted quarantine equivalent lives in the Electron/SQLite engine for SYNC-10).
 */
export async function applyBrowserPullDeltas(entries: SyncDeltaEntry[]): Promise<{
  redactedRecordIds: string[];
}> {
  const scope = requireScope();
  const redactedRecordIds: string[] = [];
  const db = await openBrowserDb();

  for (const entry of entries) {
    if (entry.changeKind === 'redaction_directive') {
      redactedRecordIds.push(entry.recordId);
      await deleteScopedRecord(db, scope, entry.recordKind, entry.recordId);
      continue;
    }
    if (entry.changeKind === 'tombstone') {
      await deleteScopedRecord(db, scope, entry.recordKind, entry.recordId);
      continue;
    }
    if (entry.recordKind === 'project_section' || entry.recordKind === 'project_subsection') {
      continue;
    }
    const payload = (entry.payload ?? {}) as Record<string, unknown>;
    if (entry.recordKind === 'task') {
      if (payload.summary) await cacheBrowserTasks([payload.summary as TaskSummaryRecord]);
      continue;
    }
    const projectId =
      typeof payload.projectId === 'string'
        ? payload.projectId
        : entry.recordKind === 'project'
          ? entry.recordId
          : null;
    if (!projectId) continue;
    const record: BrowserDraftRecord = {
      key: scopedKey(scope, entry.recordId),
      accountId: scope.accountId,
      orgId: scope.orgId,
      id: entry.recordId,
      projectId,
      recordKind: entry.recordKind as BrowserDraftRecord['recordKind'],
      title: String(payload.name ?? payload.title ?? ''),
      content: String(payload.aboutContent ?? payload.content ?? payload.description ?? ''),
      sectionId: typeof payload.sectionId === 'string' ? payload.sectionId : null,
      subsectionId: typeof payload.subsectionId === 'string' ? payload.subsectionId : null,
      rowRevision: entry.rowRevision,
      syncState: 'server_accepted',
      updatedAt: entry.occurredAt
    };
    await putRecord(db, record);
  }

  db.close();
  return { redactedRecordIds };
}

async function putRecord(db: IDBDatabase, record: BrowserDraftRecord): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction([STORE_RECORDS], 'readwrite');
    tx.objectStore(STORE_RECORDS).put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('IndexedDB write failed'));
  });
}

async function deleteScopedRecord(
  db: IDBDatabase,
  scope: BrowserOfflineScope,
  recordKind: string,
  recordId: string
): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction([STORE_RECORDS, STORE_PENDING_OPS], 'readwrite');
    const recordStore = tx.objectStore(STORE_RECORDS);
    const opStore = tx.objectStore(STORE_PENDING_OPS);
    recordStore.delete(scopedKey(scope, recordId));
    if (recordKind === 'project') {
      const req = recordStore.getAll();
      req.onsuccess = () => {
        for (const rec of req.result as BrowserDraftRecord[]) {
          if (
            rec.accountId === scope.accountId &&
            rec.orgId === scope.orgId &&
            rec.projectId === recordId
          ) {
            recordStore.delete(rec.key);
          }
        }
      };
      const opReq = opStore.getAll();
      opReq.onsuccess = () => {
        for (const op of opReq.result as BrowserPendingOperation[]) {
          if (
            op.accountId === scope.accountId &&
            op.orgId === scope.orgId &&
            op.projectId === recordId
          ) {
            opStore.delete(op.opId);
          }
        }
      };
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('IndexedDB delete failed'));
  });
}

function taskRecord(
  scope: BrowserOfflineScope,
  task: TaskSummaryRecord,
  syncState: SyncOperationState
): BrowserDraftRecord {
  return {
    key: scopedKey(scope, task.id),
    accountId: scope.accountId,
    orgId: scope.orgId,
    id: task.id,
    projectId: task.projectId ?? '',
    recordKind: 'task',
    title: task.title,
    content: task.description,
    status: task.status,
    dueDate: task.dueDate,
    priority: task.priority,
    fieldRevisions: task.fieldRevisions,
    lifecycle: task.lifecycle,
    rowRevision: task.rowRevision,
    syncState,
    updatedAt: task.updatedAt,
    task
  };
}

/** Commits a Task and its queued change together; resolves only once both are durable in this browser. */
export async function saveBrowserTaskAndEnqueueOp(params: {
  task: TaskSummaryRecord;
  operationType: 'task_create' | 'task_update';
  payload: TaskScalarPatch & {
    projectId?: string | null;
    assigneeMembershipIds?: string[];
    assigneeTeamIds?: string[];
  };
  baseFieldRevisions?: Record<string, number>;
}): Promise<void> {
  const scope = requireScope();
  const db = await openBrowserDb();
  const nowIso = new Date().toISOString();
  const opId = crypto.randomUUID();
  const payload = params.payload as Record<string, unknown>;
  const payloadDigest = computePayloadDigest(payload);
  const record = taskRecord(scope, params.task, 'pending_local');
  const op: BrowserPendingOperation = {
    opId,
    key: record.key,
    accountId: scope.accountId,
    orgId: scope.orgId,
    recordId: params.task.id,
    projectId: record.projectId,
    payloadDigest,
    state: 'pending_local',
    envelope: {
      opId,
      deviceId: getBrowserDeviceId(),
      actorAccountId: scope.accountId,
      orgId: scope.orgId,
      activationGeneration: scope.activationGeneration ?? 1,
      recordKind: 'task',
      recordId: params.task.id,
      baseRevision: params.operationType === 'task_create' ? 0 : params.task.rowRevision,
      ...(params.baseFieldRevisions ? { baseFieldRevisions: params.baseFieldRevisions } : {}),
      operationType: params.operationType,
      payload,
      payloadDigest,
      dependsOn: [],
      schemaVersion: 1,
      clientCreatedAt: nowIso
    },
    seq: Date.now() * 1000 + (++pendingOpSeqCounter % 1000),
    createdAt: nowIso
  };
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction([STORE_RECORDS, STORE_PENDING_OPS], 'readwrite');
      tx.objectStore(STORE_RECORDS).put(record);
      tx.objectStore(STORE_PENDING_OPS).put(op);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('This Task could not be saved on this device'));
      tx.onabort = () => reject(tx.error ?? new Error('This Task could not be saved on this device'));
    });
  } finally {
    db.close();
  }
}

/** Refreshes the offline copies of Tasks just read online, never replacing one with a queued local edit. */
export async function cacheBrowserTasks(tasks: readonly TaskSummaryRecord[]): Promise<void> {
  const scope = requireScope();
  const db = await openBrowserDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction([STORE_RECORDS], 'readwrite');
      const store = tx.objectStore(STORE_RECORDS);
      for (const task of tasks) {
        const key = scopedKey(scope, task.id);
        const existing = store.get(key);
        existing.onsuccess = () => {
          const current = existing.result as BrowserDraftRecord | undefined;
          if (current && current.syncState !== 'server_accepted') return;
          if (task.lifecycle === 'active') store.put(taskRecord(scope, task, 'server_accepted'));
          else store.delete(key);
        };
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('IndexedDB write failed'));
    });
  } finally {
    db.close();
  }
}

export async function removeBrowserTask(taskId: string): Promise<void> {
  const scope = requireScope();
  const db = await openBrowserDb();
  await deleteScopedRecord(db, scope, 'task', taskId);
  db.close();
}

/** The last answers of the server, by address. See lastSeen.ts. */
const inSeen = async <T,>(mode: IDBTransactionMode, work: (store: IDBObjectStore, scope: BrowserOfflineScope) => IDBRequest<T>): Promise<T> => {
  const scope = requireScope(), db = await openBrowserDb();
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(STORE_SEEN, mode), request = work(tx.objectStore(STORE_SEEN), scope);
      tx.oncomplete = () => resolve(request.result);
      tx.onerror = tx.onabort = () => reject(tx.error ?? new Error('The page could not be kept on this device'));
    });
  } finally {
    db.close();
  }
};
const SEEN_AT_MOST = 400;
export const lastSeenStore = {
  read: async (url: string) => (await inSeen('readonly', (store, scope) => store.get(scopedKey(scope, url)) as IDBRequest<{ url: string; body: string; seenAt: string } | undefined>)) ?? null,
  async write(seen: { url: string; body: string; seenAt: string }) {
    await inSeen('readwrite', (store, scope) => store.put({ ...seen, key: scopedKey(scope, seen.url) }));
    if ((await inSeen('readonly', (store) => store.count())) <= SEEN_AT_MOST) return;
    const all = await inSeen('readonly', (store) => store.getAll() as IDBRequest<Array<{ key: string; seenAt: string }>>);
    const old = all.sort((a, b) => (a.seenAt < b.seenAt ? 1 : -1)).slice(SEEN_AT_MOST - 50);
    await inSeen('readwrite', (store) => old.reduce<IDBRequest>((_, one) => store.delete(one.key), store.count()));
  },
  async forget(match: (url: string) => boolean) {
    const scope = requireScope(), start = scopedKey(scope, '');
    const keys = (await inSeen('readonly', (store) => store.getAllKeys())).map(String).filter((key) => key.startsWith(start) && match(key.slice(start.length)));
    await inSeen('readwrite', (store) => keys.reduce<IDBRequest>((_, key) => store.delete(key), store.count()));
  }
};

export async function clearBrowserOfflineDataOnSignOut(): Promise<void> {
  clearChatOnSignOut();
  const db = await openBrowserDb();
  const stores = [
    STORE_RECORDS,
    STORE_PENDING_OPS,
    STORE_CONFLICTS,
    STORE_QUARANTINE,
    STORE_META,
    STORE_SEEN
  ].filter((name) => db.objectStoreNames.contains(name));
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(stores, 'readwrite');
    for (const s of stores) {
      tx.objectStore(s).clear();
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Clear failed'));
  });
  db.close();
  clearBrowserOfflineScope();
}

export async function saveLocalWorkSpaceMetadataDraftAndQueueSync(params: {
  inclusionId: string;
  projectId: string;
  displayName: string;
  description: string | null;
  stage: string | null;
  progress: 'Not Started' | 'In Progress' | 'Nearly Complete' | 'Complete' | null;
  referenceNumber: string | null;
  baseRevision: number;
  baseFieldRevisions: Record<string, number>;
}): Promise<{ opId: string; record: BrowserDraftRecord }> {
  const scope = requireScope();
  const deviceId = activeDeviceId ?? crypto.randomUUID();
  const db = await openBrowserDb();
  const opId = crypto.randomUUID();
  const nowIso = new Date().toISOString();

  const payload: Record<string, unknown> = {
    projectId: params.projectId,
    description: params.description,
    stage: params.stage,
    progress: params.progress,
    referenceNumber: params.referenceNumber
  };

  const envelope: SyncOperationEnvelope = {
    opId,
    deviceId,
    actorAccountId: scope.accountId,
    orgId: scope.orgId,
    activationGeneration: scope.activationGeneration ?? 1,
    recordKind: 'section_file_context',
    recordId: params.inclusionId,
    baseRevision: params.baseRevision,
    baseFieldRevisions: params.baseFieldRevisions,
    operationType: 'section_file_context_update',
    payload,
    payloadDigest: computePayloadDigest(payload),
    dependsOn: [],
    schemaVersion: 1,
    clientCreatedAt: nowIso
  };

  const record: BrowserDraftRecord = {
    key: scopedKey(scope, params.inclusionId),
    accountId: scope.accountId,
    orgId: scope.orgId,
    id: params.inclusionId,
    projectId: params.projectId,
    recordKind: 'section_file_context',
    title: params.displayName,
    content: params.description ?? '',
    stage: params.stage,
    progress: params.progress,
    referenceNumber: params.referenceNumber,
    fieldRevisions: params.baseFieldRevisions,
    rowRevision: params.baseRevision,
    syncState: 'pending_local',
    updatedAt: nowIso
  };

  pendingOpSeqCounter += 1;
  const pendingOp: BrowserPendingOperation = {
    opId,
    key: scopedKey(scope, params.inclusionId),
    accountId: scope.accountId,
    orgId: scope.orgId,
    recordId: params.inclusionId,
    projectId: params.projectId,
    payloadDigest: envelope.payloadDigest,
    state: 'pending_local',
    envelope,
    seq: pendingOpSeqCounter,
    createdAt: nowIso
  };

  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction([STORE_RECORDS, STORE_PENDING_OPS], 'readwrite');
    tx.objectStore(STORE_RECORDS).put(record);
    tx.objectStore(STORE_PENDING_OPS).put(pendingOp);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Failed to queue Work Space metadata draft'));
  });
  db.close();
  return { opId, record };
}

export interface LocalUntitledNoteDraft {
  draftId: string;
  projectId: string;
  content: string;
  categoryId: string | null;
  updatedAt: string;
}

function untitledDraftStorageKey(scope: BrowserOfflineScope, projectId: string): string {
  return `cwos:untitled-note-draft:${scope.accountId}:${scope.orgId}:${projectId}`;
}

export function saveLocalUntitledNoteDraft(draft: LocalUntitledNoteDraft): void {
  if (!activeScope || typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(
      untitledDraftStorageKey(activeScope, draft.projectId),
      JSON.stringify(draft)
    );
  } catch {
    // Storage quota unavailable
  }
}

export function loadLocalUntitledNoteDraft(projectId: string): LocalUntitledNoteDraft | null {
  if (!activeScope || typeof window === 'undefined' || !window.localStorage) return null;
  try {
    const raw = window.localStorage.getItem(untitledDraftStorageKey(activeScope, projectId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<LocalUntitledNoteDraft>;
    if (typeof parsed.draftId !== 'string' || typeof parsed.content !== 'string') {
      return null;
    }
    return {
      draftId: parsed.draftId,
      projectId,
      content: parsed.content,
      categoryId: typeof parsed.categoryId === 'string' ? parsed.categoryId : null,
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : new Date().toISOString()
    };
  } catch {
    return null;
  }
}

export function clearLocalUntitledNoteDraft(projectId: string): void {
  if (!activeScope || typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.removeItem(untitledDraftStorageKey(activeScope, projectId));
  } catch {
    // Ignore
  }
}
