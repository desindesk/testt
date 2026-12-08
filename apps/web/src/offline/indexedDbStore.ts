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
  recordKind: 'project' | 'project_note' | 'project_about' | 'task';
  title: string;
  content: string;
  sectionId?: string | null;
  subsectionId?: string | null;
  dueDate?: string | null;
  priority?: 'low' | 'normal' | 'high' | 'urgent';
  status?: 'open' | 'in_progress' | 'completed' | 'cancelled';
  fieldRevisions?: Record<string, number>;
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
}

let pendingOpSeqCounter = 0;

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
  subsections: Array<{ id: string; sectionId: string; name: string; sortOrder: number; rowRevision: number }>;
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
const DB_VERSION = 3;
const STORE_RECORDS = 'local_records_v2';
const STORE_PENDING_OPS = 'pending_ops_v2';
const STORE_CONFLICTS = 'sync_conflicts_v3';
const STORE_QUARANTINE = 'quarantine_v3';
const STORE_META = 'sync_meta_v3';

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
      'Browser IndexedDB is subject to browser quota eviction and private-mode limits (MOBILE-01 validation gate); Desktop Electron SQLite and installed Capacitor native SQLite provide durable offline guarantees.'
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
          : { projectId: params.projectId, title: params.title, content: params.content };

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
    createdAt: nowIso
  };

  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction([STORE_RECORDS, STORE_PENDING_OPS], 'readwrite');
    tx.objectStore(STORE_RECORDS).put(record);
    tx.objectStore(STORE_PENDING_OPS).put(op);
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
        opStore.put(op);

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
    throw new Error(`Cannot retry quarantined edit while organisation is ${params.orgLifecycle}.`);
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
          reject(new Error('Quarantined item not found for active session.'));
          return;
        }
        const opReq = opStore.get(params.opId);
        opReq.onsuccess = () => {
          const op = opReq.result as BrowserPendingOperation | undefined;
          const env = op?.envelope;
          if (!op || !env) {
            reject(new Error('Original operation envelope missing; cannot resubmit safely.'));
            return;
          }
          if (env.activationGeneration !== (scope.activationGeneration ?? 1)) {
            reject(new Error('Membership generation changed; stale draft remains quarantined.'));
            return;
          }
          const targetProjectId =
            env.recordKind === 'project' || env.recordKind === 'project_about'
              ? env.recordId
              : op.projectId;
          const effectiveAccess = params.projectAccessByProjectId[targetProjectId] ?? 'none';
          if (
            env.operationType !== 'project_create' &&
            effectiveAccess !== 'edit' &&
            effectiveAccess !== 'full'
          ) {
            reject(new Error('Project Edit or Full Access required before resubmitting held draft.'));
            return;
          }
          op.state = 'pending_local';
          op.lastError = undefined;
          opStore.put(op);
          qStore.delete(params.opId);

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
      tx.onerror = () => reject(tx.error ?? new Error('Quarantine retry failed'));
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
    const tx = db.transaction([STORE_RECORDS, STORE_PENDING_OPS, STORE_META], 'readwrite');
    const recStore = tx.objectStore(STORE_RECORDS);
    const opStore = tx.objectStore(STORE_PENDING_OPS);
    const metaStore = tx.objectStore(STORE_META);

    const reqAllOps = opStore.getAll();
    reqAllOps.onsuccess = () => {
      const activePendingRecordIds = new Set(
        (reqAllOps.result as BrowserPendingOperation[])
          .filter(
            (o) =>
              o.accountId === scope.accountId &&
              o.orgId === scope.orgId &&
              (o.state === 'pending_local' ||
                o.state === 'sending' ||
                o.state === 'retryable_failure' ||
                o.state === 'auth_expired' ||
                o.state === 'conflict')
          )
          .map((o) => o.recordId)
      );

      for (const proj of snapshot.projects) {
        if (proj.lifecycle !== 'active') {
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
            effectiveAccess: proj.effectiveAccess,
            personallyInvolved: proj.personallyInvolved,
            isProvisionalCreator: false,
            rowRevision: proj.rowRevision,
            syncState: 'server_accepted',
            updatedAt: nowIso
          } satisfies BrowserDraftRecord);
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
            rowRevision: note.rowRevision,
            syncState: 'server_accepted',
            updatedAt: nowIso
          } satisfies BrowserDraftRecord);
        }
      }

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

export async function clearBrowserOfflineDataOnSignOut(): Promise<void> {
  const db = await openBrowserDb();
  const stores = [
    STORE_RECORDS,
    STORE_PENDING_OPS,
    STORE_CONFLICTS,
    STORE_QUARANTINE,
    STORE_META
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
