import {
  DomainError,
  OfflineLeaseStatus,
  OfflineWorkspaceLease,
  OrganisationLifecycle,
  asBrand,
  evaluateOfflineLease
} from '@cwos/domain';
import {
  SyncConflictDetail,
  SyncOperationEnvelope,
  SyncOperationResult,
  SyncOperationState,
  computePayloadDigest
} from '@cwos/sync-contracts';

export interface MobileDraftRecord {
  accountId: string;
  orgId: string;
  recordKind: 'project' | 'project_note' | 'project_about' | 'task';
  recordId: string;
  projectId: string;
  title: string;
  content: string;
  sectionId?: string | null;
  subsectionId?: string | null;
  dueDate?: string | null;
  priority?: 'low' | 'normal' | 'high' | 'urgent';
  status?: 'open' | 'in_progress' | 'completed' | 'cancelled';
  baseRevision: number;
  fieldRevisions?: Record<string, number>;
  syncState: SyncOperationState;
  isProvisionalCreator?: boolean;
  updatedAt: string;
}

export interface MobileConflictItem {
  accountId: string;
  orgId: string;
  opId: string;
  detail: SyncConflictDetail;
  localPayload?: Record<string, unknown>;
  createdAt: string;
}

export interface MobileQuarantineItem {
  accountId: string;
  orgId: string;
  opId: string;
  recordKind: string;
  recordId: string;
  reason: string;
  quarantinedAt: string;
}

export interface MobileSqliteDriver {
  executeTransaction(fn: () => Promise<void>): Promise<void>;
  upsertRecord(record: MobileDraftRecord): Promise<void>;
  deleteProjectRecords?(accountId: string, orgId: string, projectId: string): Promise<void>;
  insertPendingOp(op: SyncOperationEnvelope): Promise<void>;
  updateOpState?(opId: string, state: SyncOperationState, error?: string): Promise<void>;
  listRecords(accountId: string, orgId: string): Promise<MobileDraftRecord[]>;
  listPendingOps(accountId: string, orgId: string): Promise<SyncOperationEnvelope[]>;
  resetSendingOpsToPending(accountId: string): Promise<number>;
  recoverAuthExpiredOps?(accountId: string, orgId: string): Promise<number>;
  insertConflict?(item: MobileConflictItem): Promise<void>;
  listConflicts?(accountId: string, orgId: string): Promise<MobileConflictItem[]>;
  insertQuarantine?(item: MobileQuarantineItem): Promise<void>;
  listQuarantine?(accountId: string, orgId: string): Promise<MobileQuarantineItem[]>;
  getOpEnvelope?(opId: string): Promise<SyncOperationEnvelope | null>;
  deleteQuarantine?(accountId: string, orgId: string, opId: string): Promise<boolean>;
  clearAccountSessionSecrets(accountId: string): Promise<void>;
}

/**
 * Deterministic Mobile SQLite driver backing Phase 03 offline drafts, conflicts, and quarantine
 * (`@capacitor-community/sqlite` hardware runtime parity contract; MOBILE-01).
 */
export class InMemoryMobileSqliteDriver implements MobileSqliteDriver {
  private readonly records = new Map<string, MobileDraftRecord>();
  private readonly ops = new Map<string, { envelope: SyncOperationEnvelope; state: SyncOperationState; lastError?: string }>();
  private readonly conflicts = new Map<string, MobileConflictItem>();
  private readonly quarantine = new Map<string, MobileQuarantineItem>();

  async executeTransaction(fn: () => Promise<void>): Promise<void> {
    await fn();
  }

  async upsertRecord(record: MobileDraftRecord): Promise<void> {
    const key = `${record.accountId}:${record.orgId}:${record.recordKind}:${record.recordId}`;
    this.records.set(key, { ...record });
  }

  async deleteProjectRecords(accountId: string, orgId: string, projectId: string): Promise<void> {
    for (const [k, v] of this.records.entries()) {
      if (v.accountId === accountId && v.orgId === orgId && (v.projectId === projectId || v.recordId === projectId)) {
        this.records.delete(k);
      }
    }
  }

  async insertPendingOp(op: SyncOperationEnvelope): Promise<void> {
    this.ops.set(op.opId, { envelope: op, state: 'pending_local' });
  }

  async updateOpState(opId: string, state: SyncOperationState, error?: string): Promise<void> {
    const cur = this.ops.get(opId);
    if (cur) {
      cur.state = state;
      cur.lastError = error;
    }
  }

  async listRecords(accountId: string, orgId: string): Promise<MobileDraftRecord[]> {
    return Array.from(this.records.values()).filter(
      (r) => r.accountId === accountId && r.orgId === orgId
    );
  }

  async listPendingOps(accountId: string, orgId: string): Promise<SyncOperationEnvelope[]> {
    return Array.from(this.ops.values())
      .filter(
        (o) =>
          o.envelope.actorAccountId === accountId &&
          o.envelope.orgId === orgId &&
          (o.state === 'pending_local' || o.state === 'retryable_failure')
      )
      .map((o) => o.envelope);
  }

  async resetSendingOpsToPending(accountId: string): Promise<number> {
    let count = 0;
    for (const entry of this.ops.values()) {
      if (entry.envelope.actorAccountId === accountId && entry.state === 'sending') {
        entry.state = 'pending_local';
        count += 1;
      }
    }
    return count;
  }

  async recoverAuthExpiredOps(accountId: string, orgId: string): Promise<number> {
    let count = 0;
    for (const entry of this.ops.values()) {
      if (entry.envelope.actorAccountId === accountId && entry.envelope.orgId === orgId && entry.state === 'auth_expired') {
        entry.state = 'pending_local';
        count += 1;
      }
    }
    return count;
  }

  async insertConflict(item: MobileConflictItem): Promise<void> {
    this.conflicts.set(item.detail.conflictId, item);
  }

  async listConflicts(accountId: string, orgId: string): Promise<MobileConflictItem[]> {
    return Array.from(this.conflicts.values()).filter(
      (c) => c.accountId === accountId && c.orgId === orgId
    );
  }

  async insertQuarantine(item: MobileQuarantineItem): Promise<void> {
    this.quarantine.set(item.opId, item);
  }

  async listQuarantine(accountId: string, orgId: string): Promise<MobileQuarantineItem[]> {
    return Array.from(this.quarantine.values()).filter(
      (q) => q.accountId === accountId && q.orgId === orgId
    );
  }

  async getOpEnvelope(opId: string): Promise<SyncOperationEnvelope | null> {
    return this.ops.get(opId)?.envelope ?? null;
  }

  async deleteQuarantine(accountId: string, orgId: string, opId: string): Promise<boolean> {
    const q = this.quarantine.get(opId);
    if (!q || q.accountId !== accountId || q.orgId !== orgId) return false;
    this.quarantine.delete(opId);
    return true;
  }

  async clearAccountSessionSecrets(_accountId: string): Promise<void> {
    // Native keystore session key wipe hook on signout
  }
}

export class MobileOfflinePersistenceService {
  private locked = false;
  private lastMonotonicMs = 0;

  constructor(private readonly driver: MobileSqliteDriver) {}

  unlockOnAuth(accountId?: string): Promise<number> {
    this.locked = false;
    return accountId ? this.driver.resetSendingOpsToPending(accountId) : Promise.resolve(0);
  }

  async saveDraftAndEnqueue(params: {
    accountId: string;
    orgId: string;
    deviceId: string;
    activationGeneration: number;
    orgLifecycle: OrganisationLifecycle;
    lease: OfflineWorkspaceLease | null;
    recordKind: MobileDraftRecord['recordKind'];
    recordId: string;
    projectId: string;
    title: string;
    content: string;
    sectionId?: string | null;
    subsectionId?: string | null;
    dueDate?: string | null;
    priority?: MobileDraftRecord['priority'];
    status?: MobileDraftRecord['status'];
    baseRevision: number;
    baseFieldRevisions?: Record<string, number>;
    dependsOn?: string[];
    nowMs?: number;
  }): Promise<{ opId: string; savedLocallyAt: string }> {
    if (this.locked) {
      throw new DomainError('UNAUTHENTICATED', 'Mobile persistence locked');
    }
    if (params.orgLifecycle === 'restricted') {
      throw new DomainError('RESTRICTED_READ_ONLY', 'Organisation is read-only; mobile edits blocked');
    }

    const nowMs = params.nowMs ?? Date.now();
    const leaseStatus: OfflineLeaseStatus = evaluateOfflineLease({
      lease: params.lease,
      nowMs,
      lastObservedMonotonicMs: this.lastMonotonicMs,
      expectedAccountId: asBrand(params.accountId),
      expectedOrgId: asBrand(params.orgId),
      expectedActivationGeneration: params.activationGeneration,
      orgLifecycle: params.orgLifecycle,
      knownRevoked: false
    });

    if (!leaseStatus.valid) {
      throw new DomainError('OFFLINE_LEASE_EXPIRED', `Mobile lease invalid: ${leaseStatus.reason}`);
    }

    this.lastMonotonicMs = Math.max(this.lastMonotonicMs, nowMs);
    const opId = globalThis.crypto.randomUUID();
    const nowIso = new Date(nowMs).toISOString();
    const operationType =
      params.recordKind === 'project'
        ? 'project_create'
        : params.recordKind === 'project_about'
          ? 'project_about_update'
          : params.recordKind === 'task'
            ? params.baseRevision === 0
              ? 'task_create'
              : 'task_update'
            : params.baseRevision === 0
              ? 'project_note_create'
              : 'project_note_update';

    const payload =
      params.recordKind === 'project'
        ? {
            name: params.title,
            ...(params.sectionId ? { sectionId: params.sectionId } : {}),
            ...(params.subsectionId ? { subsectionId: params.subsectionId } : {})
          }
        : params.recordKind === 'project_about'
          ? { projectId: params.projectId, content: params.content }
          : params.recordKind === 'task'
            ? {
                projectId: params.projectId,
                title: params.title,
                description: params.content,
                ...(params.status ? { status: params.status } : {}),
                ...(params.dueDate !== undefined ? { dueDate: params.dueDate } : {}),
                ...(params.priority ? { priority: params.priority } : {})
              }
            : { projectId: params.projectId, title: params.title, content: params.content };

    const envelope: SyncOperationEnvelope = {
      opId,
      deviceId: params.deviceId,
      actorAccountId: params.accountId,
      orgId: params.orgId,
      activationGeneration: params.activationGeneration,
      recordKind: params.recordKind,
      recordId: params.recordId,
      baseRevision: params.baseRevision,
      ...(params.baseFieldRevisions ? { baseFieldRevisions: params.baseFieldRevisions } : {}),
      operationType,
      payload,
      payloadDigest: computePayloadDigest(payload),
      dependsOn: params.dependsOn ?? [],
      schemaVersion: 1,
      clientCreatedAt: nowIso
    };

    await this.driver.executeTransaction(async () => {
      await this.driver.upsertRecord({
        accountId: params.accountId,
        orgId: params.orgId,
        recordKind: params.recordKind,
        recordId: params.recordId,
        projectId: params.projectId,
        title: params.title,
        content: params.content,
        sectionId: params.sectionId ?? null,
        subsectionId: params.subsectionId ?? null,
        dueDate: params.dueDate ?? null,
        priority: params.priority,
        status: params.status,
        baseRevision: params.baseRevision,
        fieldRevisions: params.baseFieldRevisions,
        syncState: 'pending_local',
        isProvisionalCreator: params.recordKind === 'project',
        updatedAt: nowIso
      });
      await this.driver.insertPendingOp(envelope);
    });

    return { opId, savedLocallyAt: nowIso };
  }

  async applyPushOutcomes(params: {
    accountId: string;
    orgId: string;
    results: SyncOperationResult[];
  }): Promise<void> {
    if (this.locked) {
      throw new DomainError('UNAUTHENTICATED', 'Mobile persistence locked');
    }
    const nowIso = new Date().toISOString();
    const pendingOps = await this.driver.listPendingOps(params.accountId, params.orgId);
    const opsById = new Map(pendingOps.map((op) => [op.opId, op]));
    const recs = await this.driver.listRecords(params.accountId, params.orgId);

    await this.driver.executeTransaction(async () => {
      for (const res of params.results) {
        await this.driver.updateOpState?.(res.opId, res.status, res.rejectionReason);
        const op = opsById.get(res.opId);
        if (!op) continue;
        const existing = recs.find(
          (r) => r.recordKind === op.recordKind && r.recordId === op.recordId
        );
        if (res.status === 'conflict' && res.conflict) {
          await this.driver.insertConflict?.({
            accountId: params.accountId,
            orgId: params.orgId,
            opId: res.opId,
            detail: res.conflict,
            localPayload: op.payload,
            createdAt: nowIso
          });
        }
        if (res.requiresQuarantine || res.status === 'held_revoked' || res.status === 'held_restricted') {
          await this.driver.insertQuarantine?.({
            accountId: params.accountId,
            orgId: params.orgId,
            opId: res.opId,
            recordKind: op.recordKind,
            recordId: op.recordId,
            reason: res.rejectionReason ?? res.status,
            quarantinedAt: nowIso
          });
          if (res.status === 'held_revoked') {
            await this.driver.deleteProjectRecords?.(
              params.accountId,
              params.orgId,
              op.recordKind === 'project' ? op.recordId : String(op.payload.projectId ?? '')
            );
          }
        } else if (existing) {
          await this.driver.upsertRecord({
            ...existing,
            baseRevision: res.serverRevision ?? existing.baseRevision,
            syncState: res.status,
            isProvisionalCreator: res.status === 'server_accepted' ? false : existing.isProvisionalCreator,
            updatedAt: nowIso
          });
        }
      }
    });
  }

  async lockOnSignOut(accountId: string): Promise<void> {
    this.locked = true;
    await this.driver.clearAccountSessionSecrets(accountId);
  }

  async retryQuarantinedOpIfPermitted(params: {
    accountId: string;
    orgId: string;
    opId: string;
    activationGeneration: number;
    orgLifecycle: OrganisationLifecycle;
    effectiveProjectAccess?: 'none' | 'view' | 'edit' | 'full';
  }): Promise<{ requeued: boolean; opId: string }> {
    if (this.locked) {
      throw new DomainError('UNAUTHENTICATED', 'Mobile persistence locked');
    }
    if (params.orgLifecycle !== 'active') {
      throw new DomainError('FORBIDDEN', `Cannot retry while organisation lifecycle is '${params.orgLifecycle}'`);
    }
    const items = (await this.driver.listQuarantine?.(params.accountId, params.orgId)) ?? [];
    const target = items.find((q) => q.opId === params.opId);
    if (!target) {
      throw new DomainError('NOT_FOUND', 'Quarantined mobile operation not found');
    }
    const envelope = await this.driver.getOpEnvelope?.(params.opId);
    if (!envelope || envelope.activationGeneration !== params.activationGeneration) {
      throw new DomainError('FORBIDDEN', 'Stale membership generation blocks retrying quarantined work');
    }
    if (
      envelope.operationType !== 'project_create' &&
      params.effectiveProjectAccess !== 'edit' &&
      params.effectiveProjectAccess !== 'full'
    ) {
      throw new DomainError('FORBIDDEN', 'Project Edit or Full Access required to retry quarantined draft');
    }
    await this.driver.executeTransaction(async () => {
      await this.driver.updateOpState?.(params.opId, 'pending_local', undefined);
      await this.driver.deleteQuarantine?.(params.accountId, params.orgId, params.opId);
    });
    return { requeued: true, opId: params.opId };
  }

  async discardQuarantinedOp(params: {
    accountId: string;
    orgId: string;
    opId: string;
  }): Promise<{ discarded: boolean; opId: string }> {
    if (this.locked) {
      throw new DomainError('UNAUTHENTICATED', 'Mobile persistence locked');
    }
    const discarded = (await this.driver.deleteQuarantine?.(params.accountId, params.orgId, params.opId)) ?? false;
    return { discarded, opId: params.opId };
  }
}
