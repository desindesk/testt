import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type { TaskSummaryRecord } from '@cwos/domain';
import {
  DomainError,
  OfflineLeaseEvaluationInput,
  OfflineLeaseStatus,
  OfflineWorkspaceLease,
  OrganisationLifecycle,
  OrganisationRole,
  ProjectAccessLevel,
  ProjectAccessProvenance,
  SectionScopeKind,
  asBrand,
  evaluateOfflineLease
} from '@cwos/domain';
import {
  LocalBoardsAndPinsSummary,
  LocalConflictSummary,
  LocalHierarchySummary,
  LocalRecordSummary,
  LocalSyncStatusSummary,
  QuarantinedWorkSummary,
  SaveLocalDraftAndEnqueueInput
} from '@cwos/desktop-contracts';
import {
  SyncBootstrapResponse,
  SyncConflictDetail,
  SyncDeltaEntry,
  SyncOperationEnvelope,
  SyncOperationState,
  computePayloadDigest
} from '@cwos/sync-contracts';
import {
  LocalEncryptionKeyProvider,
  decryptPayloadAesGcm,
  encryptPayloadAesGcm
} from '../auth/key-provider';

/**
 * Enforces Tech Spec §10 & §40.2:
 * SQLite MUST be device-local and MUST NEVER reside on shared NAS / UNC / SMB network mounts.
 */
export function assertDeviceLocalDbPath(dbPath: string): void {
  if (dbPath === ':memory:') return;
  const trimmed = dbPath.trim();
  if (
    trimmed.startsWith('\\\\') ||
    trimmed.startsWith('//') ||
    trimmed.startsWith('smb://') ||
    trimmed.startsWith('nfs://') ||
    /^\/Volumes\/[^/]+\//i.test(trimmed) ||
    /^\/mnt\/nas/i.test(trimmed)
  ) {
    throw new DomainError(
      'PRECONDITION_FAILED',
      'Local SQLite database cannot be placed on NAS/SMB/network storage'
    );
  }
}

export interface LocalStoreSession {
  accountId: string;
  orgId: string;
  deviceId: string;
  activationGeneration: number;
  orgLifecycle: OrganisationLifecycle;
  knownRevoked: boolean;
  role?: OrganisationRole;
  authorizationEpoch?: number;
}

const pageKey = (url: string) => crypto.createHash('sha256').update(url).digest('hex');

/**
 * Single-writer device-local SQLite persistence coordinator.
 * - Atomically commits (1) local record materialisation, (2) draft revision, (3) pending sync operation.
 * - Reports Saved locally ONLY after transaction commit.
 * - Encrypts sensitive record content, drafts, pending op payloads, leases, and quarantine using AES-256-GCM.
 */
export class LocalSqliteStore {
  private readonly db: DatabaseSync;
  private activeSession: LocalStoreSession | null = null;
  private locked = true;
  private lastMonotonicClockMs = 0;
  private clipboardListeners = new Set<() => void>();

  constructor(
    dbPath: string,
    private readonly keyProvider: LocalEncryptionKeyProvider
  ) {
    assertDeviceLocalDbPath(dbPath);
    if (dbPath !== ':memory:') {
      fs.mkdirSync(path.dirname(dbPath), { recursive: true });
    }
    this.db = new DatabaseSync(dbPath);
    this.db.exec('PRAGMA journal_mode = WAL;');
    this.db.exec('PRAGMA foreign_keys = ON;');
    this.db.exec('PRAGMA synchronous = FULL;');
    this.runMigrations();
  }

  private runMigrations(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS local_schema_migrations (
        version TEXT PRIMARY KEY,
        applied_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS local_records (
        account_id TEXT NOT NULL,
        org_id TEXT NOT NULL,
        record_kind TEXT NOT NULL,
        record_id TEXT NOT NULL,
        project_id TEXT NOT NULL,
        encrypted_payload TEXT NOT NULL,
        row_revision INTEGER NOT NULL DEFAULT 0,
        sync_state TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        PRIMARY KEY (account_id, org_id, record_kind, record_id)
      );

      CREATE TABLE IF NOT EXISTS local_draft_revisions (
        revision_id TEXT PRIMARY KEY,
        account_id TEXT NOT NULL,
        org_id TEXT NOT NULL,
        record_kind TEXT NOT NULL,
        record_id TEXT NOT NULL,
        base_revision INTEGER NOT NULL,
        encrypted_draft TEXT NOT NULL,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS local_sync_operations (
        op_id TEXT PRIMARY KEY,
        account_id TEXT NOT NULL,
        org_id TEXT NOT NULL,
        device_id TEXT NOT NULL,
        activation_generation INTEGER NOT NULL,
        record_kind TEXT NOT NULL,
        record_id TEXT NOT NULL,
        base_revision INTEGER NOT NULL,
        operation_type TEXT NOT NULL,
        encrypted_envelope TEXT NOT NULL,
        payload_digest TEXT NOT NULL,
        depends_on_json TEXT NOT NULL,
        state TEXT NOT NULL,
        last_error TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS local_offline_leases (
        account_id TEXT NOT NULL,
        org_id TEXT NOT NULL,
        encrypted_lease TEXT NOT NULL,
        last_monotonic_ms INTEGER NOT NULL,
        updated_at TEXT NOT NULL,
        PRIMARY KEY (account_id, org_id)
      );

      CREATE TABLE IF NOT EXISTS local_quarantine (
        op_id TEXT PRIMARY KEY,
        account_id TEXT NOT NULL,
        org_id TEXT NOT NULL,
        record_kind TEXT NOT NULL,
        record_id TEXT NOT NULL,
        reason TEXT NOT NULL,
        encrypted_payload TEXT NOT NULL,
        quarantined_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS local_sync_cursors (
        account_id TEXT NOT NULL,
        org_id TEXT NOT NULL,
        cursor TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        PRIMARY KEY (account_id, org_id)
      );

      CREATE TABLE IF NOT EXISTS local_project_access (
        account_id TEXT NOT NULL,
        org_id TEXT NOT NULL,
        project_id TEXT NOT NULL,
        effective_access TEXT NOT NULL CHECK (effective_access IN ('view', 'edit', 'full')),
        provenance TEXT NOT NULL,
        activation_generation INTEGER NOT NULL,
        authorization_epoch INTEGER NOT NULL DEFAULT 1,
        is_provisional INTEGER NOT NULL DEFAULT 0,
        is_revoked INTEGER NOT NULL DEFAULT 0,
        updated_at TEXT NOT NULL,
        PRIMARY KEY (account_id, org_id, project_id)
      );

      CREATE TABLE IF NOT EXISTS local_hierarchy_sections (
        account_id TEXT NOT NULL,
        org_id TEXT NOT NULL,
        section_id TEXT NOT NULL,
        encrypted_payload TEXT NOT NULL,
        row_revision INTEGER NOT NULL DEFAULT 1,
        sort_order INTEGER NOT NULL DEFAULT 0,
        is_deleted INTEGER NOT NULL DEFAULT 0,
        updated_at TEXT NOT NULL,
        PRIMARY KEY (account_id, org_id, section_id)
      );

      CREATE TABLE IF NOT EXISTS local_hierarchy_subsections (
        account_id TEXT NOT NULL,
        org_id TEXT NOT NULL,
        subsection_id TEXT NOT NULL,
        section_id TEXT NOT NULL,
        encrypted_payload TEXT NOT NULL,
        row_revision INTEGER NOT NULL DEFAULT 1,
        sort_order INTEGER NOT NULL DEFAULT 0,
        is_deleted INTEGER NOT NULL DEFAULT 0,
        updated_at TEXT NOT NULL,
        PRIMARY KEY (account_id, org_id, subsection_id)
      );

      CREATE TABLE IF NOT EXISTS local_boards (
        account_id TEXT NOT NULL,
        org_id TEXT NOT NULL,
        board_id TEXT NOT NULL,
        encrypted_payload TEXT NOT NULL,
        row_revision INTEGER NOT NULL DEFAULT 1,
        updated_at TEXT NOT NULL,
        PRIMARY KEY (account_id, org_id, board_id)
      );

      CREATE TABLE IF NOT EXISTS local_board_placements (
        account_id TEXT NOT NULL,
        org_id TEXT NOT NULL,
        placement_id TEXT NOT NULL,
        board_id TEXT NOT NULL,
        project_id TEXT,
        section_name TEXT NOT NULL,
        target_kind TEXT NOT NULL,
        target_id TEXT NOT NULL,
        encrypted_payload TEXT NOT NULL,
        row_revision INTEGER NOT NULL DEFAULT 1,
        sort_order INTEGER NOT NULL DEFAULT 0,
        status TEXT NOT NULL DEFAULT 'active',
        updated_at TEXT NOT NULL,
        PRIMARY KEY (account_id, org_id, placement_id)
      );

      CREATE TABLE IF NOT EXISTS local_pins (
        account_id TEXT NOT NULL,
        org_id TEXT NOT NULL,
        pin_id TEXT NOT NULL,
        target_kind TEXT NOT NULL,
        target_id TEXT NOT NULL,
        project_id TEXT,
        encrypted_payload TEXT NOT NULL,
        created_at TEXT NOT NULL,
        PRIMARY KEY (account_id, org_id, pin_id)
      );

      CREATE TABLE IF NOT EXISTS local_conflicts (
        account_id TEXT NOT NULL,
        org_id TEXT NOT NULL,
        conflict_id TEXT NOT NULL,
        op_id TEXT NOT NULL,
        record_kind TEXT NOT NULL,
        record_id TEXT NOT NULL,
        project_id TEXT,
        conflict_kind TEXT NOT NULL,
        authoritative_revision INTEGER NOT NULL,
        encrypted_authoritative TEXT NOT NULL,
        encrypted_local TEXT,
        conflicting_fields_json TEXT,
        recoverable_local_revision_id TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'open',
        created_at TEXT NOT NULL,
        PRIMARY KEY (account_id, org_id, conflict_id)
      );

      CREATE TABLE IF NOT EXISTS local_physical_operations (
        op_id TEXT PRIMARY KEY,
        account_id TEXT NOT NULL,
        org_id TEXT NOT NULL,
        device_id TEXT NOT NULL,
        operation_kind TEXT NOT NULL,
        source_identity_id TEXT NOT NULL,
        destination_connection_id TEXT NOT NULL,
        state TEXT NOT NULL,
        encrypted_details TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS local_source_metadata (
        account_id TEXT NOT NULL,
        org_id TEXT NOT NULL,
        inclusion_id TEXT NOT NULL,
        project_id TEXT NOT NULL,
        section_scope TEXT NOT NULL,
        encrypted_metadata TEXT NOT NULL,
        is_disconnected INTEGER NOT NULL DEFAULT 0,
        updated_at TEXT NOT NULL,
        PRIMARY KEY (account_id, org_id, inclusion_id)
      );

      CREATE TABLE IF NOT EXISTS local_cloud_provider_tokens (
        account_id TEXT NOT NULL,
        org_id TEXT NOT NULL,
        connection_id TEXT NOT NULL,
        provider_kind TEXT NOT NULL,
        provider_account_ref TEXT NOT NULL,
        encrypted_token_json TEXT NOT NULL,
        expires_at TEXT,
        updated_at TEXT NOT NULL,
        PRIMARY KEY (account_id, org_id, connection_id)
      );

      CREATE TABLE IF NOT EXISTS local_storage_records (
        account_id TEXT NOT NULL,
        org_id TEXT NOT NULL,
        record_kind TEXT NOT NULL CHECK (record_kind IN ('source', 'location')),
        record_id TEXT NOT NULL,
        encrypted_payload TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        PRIMARY KEY (account_id, org_id, record_kind, record_id)
      );
      CREATE TABLE IF NOT EXISTS local_forgotten_sources (
        account_id TEXT NOT NULL,
        org_id TEXT NOT NULL,
        connection_id TEXT NOT NULL,
        PRIMARY KEY (account_id, org_id, connection_id)
      );
      CREATE TABLE IF NOT EXISTS local_closed_folders (
        account_id TEXT NOT NULL,
        org_id TEXT NOT NULL,
        marks TEXT NOT NULL,
        PRIMARY KEY (account_id, org_id)
      );
      CREATE TABLE IF NOT EXISTS local_last_seen (
        account_id TEXT NOT NULL,
        org_id TEXT NOT NULL,
        page TEXT NOT NULL,
        encrypted_payload TEXT NOT NULL,
        seen_at TEXT NOT NULL,
        PRIMARY KEY (account_id, org_id, page)
      );
    `);

    this.db
      .prepare(
        `INSERT OR IGNORE INTO local_schema_migrations (version, applied_at) VALUES ('0001_local_init', ?)`
      )
      .run(new Date().toISOString());
    this.db
      .prepare(
        `INSERT OR IGNORE INTO local_schema_migrations (version, applied_at) VALUES ('0002_local_access_cache', ?)`
      )
      .run(new Date().toISOString());
    this.db
      .prepare(
        `INSERT OR IGNORE INTO local_schema_migrations (version, applied_at) VALUES ('0003_phase03_materialisation', ?)`
      )
      .run(new Date().toISOString());
    this.db
      .prepare(
        `INSERT OR IGNORE INTO local_schema_migrations (version, applied_at) VALUES ('0004_phase06_physical_ops_and_sources', ?)`
      )
      .run(new Date().toISOString());
    this.db
      .prepare(
        `INSERT OR IGNORE INTO local_schema_migrations (version, applied_at) VALUES ('0005_cloud_provider_oauth_vault', ?)`
      )
      .run(new Date().toISOString());
    this.db
      .prepare(
        `INSERT OR IGNORE INTO local_schema_migrations (version, applied_at) VALUES ('0006_storage_records', ?)`
      )
      .run(new Date().toISOString());
  }

  unlockSession(session: LocalStoreSession): void {
    // Fail closed if OS secure key provider is unavailable
    this.keyProvider.getOrCreateAccountDataKey(session.accountId);
    this.activeSession = { ...session };
    this.locked = false;
    // Crash recovery: any op stuck in 'sending' resumes with the SAME op_id!
    this.recoverInflightSendingOps(session.accountId);
  }

  onSessionLocked(listener: () => void): () => void {
    this.clipboardListeners.add(listener);
    return () => {
      this.clipboardListeners.delete(listener);
    };
  }

  lockSession(): void {
    if (this.activeSession) {
      this.keyProvider.lockAccountKey(this.activeSession.accountId);
    } else {
      this.keyProvider.lockAll();
    }
    this.activeSession = null;
    this.locked = true;
    for (const listener of this.clipboardListeners) {
      listener();
    }
  }

  isLocked(): boolean {
    return this.locked || !this.activeSession;
  }

  private nativePinTable() {
    this.db.exec(`CREATE TABLE IF NOT EXISTS native_project_pins (
      account_id TEXT NOT NULL,
      org_id TEXT NOT NULL,
      target_id TEXT NOT NULL,
      project_id TEXT NOT NULL,
      created_at TEXT NOT NULL,
      PRIMARY KEY (account_id, org_id, target_id)
    )`);
  }

  listNativeProjectPins() {
    const { accountId, orgId } = this.getActiveSession();
    this.nativePinTable();
    return this.db.prepare(`SELECT target_id AS targetId, project_id AS projectId, created_at AS createdAt
      FROM native_project_pins WHERE account_id = ? AND org_id = ? ORDER BY created_at DESC`)
      .all(accountId, orgId) as Array<{ targetId: string; projectId: string; createdAt: string }>;
  }

  setNativeProjectPin(targetId: string, projectId: string | null) {
    const session = this.getActiveSession();
    if (session.knownRevoked || session.orgLifecycle !== 'active') {
      throw new DomainError('FORBIDDEN', 'Cannot change pins in this workspace session');
    }
    const { accountId, orgId } = session;
    this.nativePinTable();
    if (projectId) {
      this.db.prepare(`INSERT OR IGNORE INTO native_project_pins
        (account_id, org_id, target_id, project_id, created_at) VALUES (?, ?, ?, ?, ?)`)
        .run(accountId, orgId, targetId, projectId, new Date().toISOString());
    } else {
      this.db.prepare('DELETE FROM native_project_pins WHERE account_id = ? AND org_id = ? AND target_id = ?')
        .run(accountId, orgId, targetId);
    }
  }

  getActiveSession(): LocalStoreSession {
    if (this.locked || !this.activeSession) {
      throw new DomainError('UNAUTHENTICATED', 'The work on this computer is locked. Sign in to see it.');
    }
    return this.activeSession;
  }

  updateOrgLifecycle(lifecycle: OrganisationLifecycle, knownRevoked = false): void {
    const sess = this.getActiveSession();
    sess.orgLifecycle = lifecycle;
    sess.knownRevoked = knownRevoked;
  }

  upsertProjectAccessSnapshots(
    snapshots: Array<{
      projectId: string;
      effectiveAccess: ProjectAccessLevel;
      provenance?: ProjectAccessProvenance | 'provisional_offline_creator';
      activationGeneration?: number;
      authorizationEpoch?: number;
      isProvisional?: boolean;
    }>
  ): void {
    const session = this.getActiveSession();
    const nowIso = new Date().toISOString();
    const stmt = this.db.prepare(
      `INSERT INTO local_project_access (
         account_id, org_id, project_id, effective_access, provenance,
         activation_generation, authorization_epoch, is_provisional, is_revoked, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?)
       ON CONFLICT(account_id, org_id, project_id) DO UPDATE SET
         effective_access = excluded.effective_access,
         provenance = excluded.provenance,
         activation_generation = excluded.activation_generation,
         authorization_epoch = excluded.authorization_epoch,
         is_provisional = excluded.is_provisional,
         is_revoked = 0,
         updated_at = excluded.updated_at`
    );

    this.db.exec('BEGIN IMMEDIATE;');
    try {
      for (const item of snapshots) {
        stmt.run(
          session.accountId,
          session.orgId,
          item.projectId,
          item.effectiveAccess,
          item.provenance ?? 'explicit_direct_grant',
          item.activationGeneration ?? session.activationGeneration,
          item.authorizationEpoch ?? session.authorizationEpoch ?? 1,
          item.isProvisional ? 1 : 0,
          nowIso
        );
      }
      this.db.exec('COMMIT;');
    } catch (err) {
      this.db.exec('ROLLBACK;');
      throw err;
    }
  }

  /**
   * Fail-closed desktop Project permission resolver (no hardcoded 'edit' fallback).
   */
  resolveEffectiveProjectAccess(
    contextId: string,
    sectionScope: SectionScopeKind,
    nowMs = Date.now()
  ): ProjectAccessLevel | 'none' {
    const { session, key } = this.getSessionKey();
    if (
      session.knownRevoked ||
      session.orgLifecycle === 'deleted' ||
      session.orgLifecycle === 'pending_deletion'
    ) {
      return 'none';
    }

    const leaseRow = this.db
      .prepare(
        `SELECT encrypted_lease, last_monotonic_ms
           FROM local_offline_leases
          WHERE account_id = ? AND org_id = ?`
      )
      .get(session.accountId, session.orgId) as
      | { encrypted_lease: string; last_monotonic_ms: number }
      | undefined;

    if (leaseRow) {
      const lease = JSON.parse(
        decryptPayloadAesGcm(key, `lease:${session.accountId}:${session.orgId}`, leaseRow.encrypted_lease)
      ) as OfflineWorkspaceLease;
      const leaseStatus = evaluateOfflineLease({
        lease,
        nowMs,
        lastObservedMonotonicMs: Math.max(this.lastMonotonicClockMs, leaseRow.last_monotonic_ms),
        expectedAccountId: asBrand(session.accountId),
        expectedOrgId: asBrand(session.orgId),
        expectedActivationGeneration: session.activationGeneration,
        orgLifecycle: session.orgLifecycle,
        knownRevoked: session.knownRevoked
      });
      if (!leaseStatus.valid) {
        return 'none';
      }
    }

    if (sectionScope === 'organisation_library' && contextId === session.orgId) {
      return session.role === 'admin' || session.role === 'owner' ? 'full' : 'view';
    }

    // The person's own Workspace files. Nobody else's account unlocks this store.
    if (sectionScope === 'personal_workspace') {
      return contextId !== session.accountId ? 'none' : session.orgLifecycle === 'active' ? 'full' : 'view';
    }

    const row = this.db
      .prepare(
        `SELECT effective_access, activation_generation, is_revoked
           FROM local_project_access
          WHERE account_id = ? AND org_id = ? AND project_id = ?`
      )
      .get(session.accountId, session.orgId, contextId) as
      | {
          effective_access: ProjectAccessLevel;
          activation_generation: number;
          is_revoked: number;
        }
      | undefined;

    if (!row || row.is_revoked === 1 || row.activation_generation !== session.activationGeneration) {
      return 'none';
    }

    return row.effective_access;
  }

  private getSessionKey(): { session: LocalStoreSession; key: Buffer } {
    const session = this.getActiveSession();
    const key = this.keyProvider.getOrCreateAccountDataKey(session.accountId);
    return { session, key };
  }

  recoverInflightSendingOps(accountId: string): number {
    const res = this.db
      .prepare(
        `UPDATE local_sync_operations
            SET state = 'pending_local', updated_at = ?
          WHERE account_id = ? AND state = 'sending'`
      )
      .run(new Date().toISOString(), accountId);
    return Number(res.changes);
  }

  recoverAuthExpiredOps(accountId?: string): number {
    const session = this.getActiveSession();
    const targetAccountId = accountId ?? session.accountId;
    const res = this.db
      .prepare(
        `UPDATE local_sync_operations
            SET state = 'pending_local', updated_at = ?
          WHERE account_id = ? AND org_id = ? AND state = 'auth_expired'`
      )
      .run(new Date().toISOString(), targetAccountId, session.orgId);
    return Number(res.changes);
  }

  storeOfflineLease(lease: OfflineWorkspaceLease, observedNowMs = Date.now()): void {
    const { session, key } = this.getSessionKey();
    if (lease.accountId !== session.accountId || lease.orgId !== session.orgId) {
      throw new DomainError('CROSS_ORG_ISOLATION_VIOLATION', 'Lease does not match active account/org');
    }
    this.lastMonotonicClockMs = Math.max(this.lastMonotonicClockMs, observedNowMs);
    const encryptedLease = encryptPayloadAesGcm(
      key,
      `lease:${session.accountId}:${session.orgId}`,
      JSON.stringify(lease)
    );
    this.db
      .prepare(
        `INSERT INTO local_offline_leases (account_id, org_id, encrypted_lease, last_monotonic_ms, updated_at)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(account_id, org_id) DO UPDATE SET
           encrypted_lease = excluded.encrypted_lease,
           last_monotonic_ms = MAX(local_offline_leases.last_monotonic_ms, excluded.last_monotonic_ms),
           updated_at = excluded.updated_at`
      )
      .run(session.accountId, session.orgId, encryptedLease, this.lastMonotonicClockMs, new Date().toISOString());
  }

  evaluateCurrentOfflineLease(nowMs = Date.now()): {
    status: OfflineLeaseStatus;
    lease: OfflineWorkspaceLease | null;
  } {
    const { session, key } = this.getSessionKey();
    const row = this.db
      .prepare(
        `SELECT encrypted_lease, last_monotonic_ms
           FROM local_offline_leases
          WHERE account_id = ? AND org_id = ?`
      )
      .get(session.accountId, session.orgId) as
      | { encrypted_lease: string; last_monotonic_ms: number }
      | undefined;

    if (!row) {
      const status = evaluateOfflineLease({
        lease: null,
        nowMs,
        lastObservedMonotonicMs: this.lastMonotonicClockMs,
        expectedAccountId: asBrand(session.accountId),
        expectedOrgId: asBrand(session.orgId),
        expectedActivationGeneration: session.activationGeneration,
        orgLifecycle: session.orgLifecycle,
        knownRevoked: session.knownRevoked
      });
      return { status, lease: null };
    }

    const lease = JSON.parse(
      decryptPayloadAesGcm(key, `lease:${session.accountId}:${session.orgId}`, row.encrypted_lease)
    ) as OfflineWorkspaceLease;

    const input: OfflineLeaseEvaluationInput = {
      lease,
      nowMs,
      lastObservedMonotonicMs: Math.max(this.lastMonotonicClockMs, row.last_monotonic_ms),
      expectedAccountId: asBrand(session.accountId),
      expectedOrgId: asBrand(session.orgId),
      expectedActivationGeneration: session.activationGeneration,
      orgLifecycle: session.orgLifecycle,
      knownRevoked: session.knownRevoked
    };

    const status = evaluateOfflineLease(input);
    if (status.valid) {
      this.lastMonotonicClockMs = Math.max(this.lastMonotonicClockMs, nowMs);
      this.db
        .prepare(
          `UPDATE local_offline_leases SET last_monotonic_ms = ? WHERE account_id = ? AND org_id = ?`
        )
        .run(this.lastMonotonicClockMs, session.accountId, session.orgId);
    }

    return { status, lease };
  }

  /**
   * Atomically commits (1) local record materialisation, (2) draft revision,
   * and (3) pending sync operation in one SQLite transaction.
   * Reports Saved locally ONLY after COMMIT succeeds.
   */
  saveDraftAndEnqueueOp(
    input: SaveLocalDraftAndEnqueueInput,
    options?: {
      opId?: string;
      nowMs?: number;
      /** Test hook allowing crash-safety verification before COMMIT */
      beforeCommitHook?: () => void;
    }
  ): { opId: string; savedLocallyAt: string } {
    const { session, key } = this.getSessionKey();
    const nowMs = options?.nowMs ?? Date.now();

    if (session.orgLifecycle === 'restricted') {
      throw new DomainError('RESTRICTED_READ_ONLY', 'Organisation is read-only; new edits blocked');
    }
    if (session.knownRevoked || session.orgLifecycle === 'pending_deletion' || session.orgLifecycle === 'deleted') {
      throw new DomainError('FORBIDDEN', 'Workspace access is revoked or suspended');
    }

    const leaseCheck = this.evaluateCurrentOfflineLease(nowMs);
    if (!leaseCheck.status.valid) {
      throw new DomainError(
        'OFFLINE_LEASE_EXPIRED',
        `Connect to the internet once to keep working on this computer. (${leaseCheck.status.reason})`
      );
    }

    const opId = options?.opId ?? crypto.randomUUID();
    const revisionId = crypto.randomUUID();
    const nowIso = new Date(nowMs).toISOString();
    const operationType =
      input.recordKind === 'project'
        ? 'project_create'
        : input.recordKind === 'project_about'
          ? 'project_about_update'
          : input.recordKind === 'task'
            ? input.baseRevision === 0
              ? 'task_create'
              : 'task_update'
            : input.baseRevision === 0
              ? 'project_note_create'
              : 'project_note_update';

    const payload =
      input.recordKind === 'project'
        ? {
            name: input.title,
            ...(input.sectionId ? { sectionId: input.sectionId } : {}),
            ...(input.subsectionId ? { subsectionId: input.subsectionId } : {})
          }
        : input.recordKind === 'project_about'
          ? { projectId: input.projectId, content: input.content }
          : input.recordKind === 'task' && input.task
            ? input.task.payload
            : input.recordKind === 'task'
            ? {
                projectId: input.projectId,
                title: input.title,
                description: input.content,
                ...(input.status ? { status: input.status } : {}),
                ...(input.dueDate !== undefined ? { dueDate: input.dueDate } : {}),
                ...(input.priority ? { priority: input.priority } : {})
              }
            : { projectId: input.projectId, title: input.title, content: input.content, ...(input.categoryId === undefined ? {} : { categoryId: input.categoryId }) };

    const payloadDigest = computePayloadDigest(payload);
    const envelope: SyncOperationEnvelope = {
      opId,
      deviceId: session.deviceId,
      actorAccountId: session.accountId,
      orgId: session.orgId,
      activationGeneration: session.activationGeneration,
      recordKind: input.recordKind,
      recordId: input.recordId,
      baseRevision: input.baseRevision,
      ...(input.baseFieldRevisions ? { baseFieldRevisions: input.baseFieldRevisions } : {}),
      operationType,
      payload,
      payloadDigest,
      dependsOn: input.dependsOn,
      schemaVersion: 1,
      clientCreatedAt: nowIso
    };

    const localRecordPayload = {
      title: input.title,
      content: input.content,
      projectId: input.projectId,
      sectionId: input.sectionId ?? null,
      subsectionId: input.subsectionId ?? null,
      ...(input.recordKind === 'project_note' ? { categoryId: input.categoryId ?? null } : {}),
      dueDate: input.dueDate ?? null,
      priority: input.priority,
      status: input.status,
      fieldRevisions: input.baseFieldRevisions,
      ...(input.task ? this.localTaskFields(input.task.summary) : {}),
      lifecycle: 'active' as const,
      personallyInvolved: input.recordKind === 'project' ? true : undefined
    };
    const encryptedRecord = encryptPayloadAesGcm(
      key,
      `rec:${session.accountId}:${input.recordKind}:${input.recordId}`,
      JSON.stringify(localRecordPayload)
    );
    const encryptedDraft = encryptPayloadAesGcm(
      key,
      `draft:${revisionId}`,
      JSON.stringify({ title: input.title, content: input.content })
    );
    const encryptedEnvelope = encryptPayloadAesGcm(
      key,
      `op:${opId}`,
      JSON.stringify(envelope)
    );

    this.db.exec('BEGIN IMMEDIATE;');
    try {
      this.db
        .prepare(
          `INSERT INTO local_records (account_id, org_id, record_kind, record_id, project_id, encrypted_payload, row_revision, sync_state, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, 'pending_local', ?)
           ON CONFLICT(account_id, org_id, record_kind, record_id) DO UPDATE SET
             encrypted_payload = excluded.encrypted_payload,
             sync_state = 'pending_local',
             updated_at = excluded.updated_at`
        )
        .run(
          session.accountId,
          session.orgId,
          input.recordKind,
          input.recordId,
          input.projectId,
          encryptedRecord,
          input.baseRevision,
          nowIso
        );

      this.db
        .prepare(
          `INSERT INTO local_draft_revisions (revision_id, account_id, org_id, record_kind, record_id, base_revision, encrypted_draft, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          revisionId,
          session.accountId,
          session.orgId,
          input.recordKind,
          input.recordId,
          input.baseRevision,
          encryptedDraft,
          nowIso
        );

      this.db
        .prepare(
          `INSERT INTO local_sync_operations (
             op_id, account_id, org_id, device_id, activation_generation, record_kind, record_id,
             base_revision, operation_type, encrypted_envelope, payload_digest, depends_on_json,
             state, created_at, updated_at
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending_local', ?, ?)`
        )
        .run(
          opId,
          session.accountId,
          session.orgId,
          session.deviceId,
          session.activationGeneration,
          input.recordKind,
          input.recordId,
          input.baseRevision,
          operationType,
          encryptedEnvelope,
          payloadDigest,
          JSON.stringify(input.dependsOn),
          nowIso,
          nowIso
        );

      if (input.recordKind === 'project') {
        this.db
          .prepare(
            `INSERT INTO local_project_access (
               account_id, org_id, project_id, effective_access, provenance,
               activation_generation, authorization_epoch, is_provisional, is_revoked, updated_at
             ) VALUES (?, ?, ?, 'full', 'provisional_offline_creator', ?, ?, 1, 0, ?)
             ON CONFLICT(account_id, org_id, project_id) DO NOTHING`
          )
          .run(
            session.accountId,
            session.orgId,
            input.recordId,
            session.activationGeneration,
            session.authorizationEpoch ?? 1,
            nowIso
          );
      }

      if (options?.beforeCommitHook) {
        options.beforeCommitHook();
      }

      this.db.exec('COMMIT;');
      return { opId, savedLocallyAt: nowIso };
    } catch (err) {
      this.db.exec('ROLLBACK;');
      throw err;
    }
  }

  private localTaskFields(summary: TaskSummaryRecord) {
    return {
      title: summary.title,
      content: summary.description,
      projectId: summary.projectId,
      status: summary.status,
      startDate: summary.startDate,
      dueDate: summary.dueDate,
      priority: summary.priority,
      fieldRevisions: summary.fieldRevisions,
      lifecycle: summary.lifecycle,
      summary
    };
  }

  private hasOtherPendingOperation(
    session: LocalStoreSession,
    recordKind: string,
    recordId: string,
    exceptOpId: string
  ): boolean {
    return Boolean(
      this.db
        .prepare(
          `SELECT 1 FROM local_sync_operations
            WHERE account_id = ? AND org_id = ? AND record_kind = ? AND record_id = ? AND op_id <> ?
              AND state IN ('pending_local', 'sending', 'retryable_failure') LIMIT 1`
        )
        .get(session.accountId, session.orgId, recordKind, recordId, exceptOpId)
    );
  }

  /**
   * The server keeps the rejected local values of a Task conflict, so once its current version arrives the
   * device stops presenting the conflicting copy as its own.
   */
  private settleTaskConflict(session: LocalStoreSession, taskId: string): void {
    this.db
      .prepare(
        `DELETE FROM local_sync_operations
          WHERE account_id = ? AND org_id = ? AND record_kind = 'task' AND record_id = ? AND state = 'conflict'`
      )
      .run(session.accountId, session.orgId, taskId);
    this.db
      .prepare(
        `UPDATE local_conflicts SET status = 'resolved'
          WHERE account_id = ? AND org_id = ? AND record_kind = 'task' AND record_id = ? AND status = 'open'`
      )
      .run(session.accountId, session.orgId, taskId);
  }

  getOperationEnvelope(opId: string): SyncOperationEnvelope | null {
    const { session, key } = this.getSessionKey();
    const row = this.db
      .prepare(
        `SELECT encrypted_envelope FROM local_sync_operations
          WHERE op_id = ? AND account_id = ? AND org_id = ?`
      )
      .get(opId, session.accountId, session.orgId) as { encrypted_envelope: string } | undefined;
    if (!row) return null;
    return JSON.parse(
      decryptPayloadAesGcm(key, `op:${opId}`, row.encrypted_envelope)
    ) as SyncOperationEnvelope;
  }

  listPendingOperations(): SyncOperationEnvelope[] {
    const { session, key } = this.getSessionKey();
    const rows = this.db
      .prepare(
        `SELECT op_id, encrypted_envelope
           FROM local_sync_operations
          WHERE account_id = ? AND org_id = ? AND state IN ('pending_local', 'retryable_failure')
          ORDER BY created_at ASC, rowid ASC`
      )
      .all(session.accountId, session.orgId) as Array<{ op_id: string; encrypted_envelope: string }>;

    return rows.map(
      (r) => JSON.parse(decryptPayloadAesGcm(key, `op:${r.op_id}`, r.encrypted_envelope)) as SyncOperationEnvelope
    );
  }

  markOperationsSending(opIds: string[]): void {
    const { session } = this.getSessionKey();
    const nowIso = new Date().toISOString();
    const stmt = this.db.prepare(
      `UPDATE local_sync_operations SET state = 'sending', updated_at = ? WHERE op_id = ? AND account_id = ?`
    );
    this.db.exec('BEGIN IMMEDIATE;');
    try {
      for (const opId of opIds) {
        stmt.run(nowIso, opId, session.accountId);
      }
      this.db.exec('COMMIT;');
    } catch (err) {
      this.db.exec('ROLLBACK;');
      throw err;
    }
  }

  applyOperationOutcome(params: {
    opId: string;
    state: SyncOperationState;
    serverRevision?: number;
    resolvedContent?: Record<string, unknown>;
    rejectionReason?: string;
    requiresQuarantine?: boolean;
  }): void {
    const { session, key } = this.getSessionKey();
    const nowIso = new Date().toISOString();

    const row = this.db
      .prepare(
        `SELECT op_id, record_kind, record_id, encrypted_envelope
           FROM local_sync_operations
          WHERE op_id = ? AND account_id = ?`
      )
      .get(params.opId, session.accountId) as
      | { op_id: string; record_kind: string; record_id: string; encrypted_envelope: string }
      | undefined;

    if (!row) return;

    this.db.exec('BEGIN IMMEDIATE;');
    try {
      this.db
        .prepare(
          `UPDATE local_sync_operations
              SET state = ?, last_error = ?, updated_at = ?
            WHERE op_id = ? AND account_id = ?`
        )
        .run(params.state, params.rejectionReason ?? null, nowIso, params.opId, session.accountId);

      // A later local edit of the same Task is still queued: keep showing it, not the older accepted state.
      const keepNewerLocalTask =
        row.record_kind === 'task' &&
        this.hasOtherPendingOperation(session, 'task', row.record_id, row.op_id);

      if (keepNewerLocalTask) {
        // The queued operation's own outcome will settle the record.
      } else if (params.state === 'server_accepted' && params.serverRevision !== undefined) {
        if (params.resolvedContent) {
          const existingRec = this.db
            .prepare(
              `SELECT project_id, encrypted_payload
                 FROM local_records
                WHERE account_id = ? AND org_id = ? AND record_kind = ? AND record_id = ?`
            )
            .get(session.accountId, session.orgId, row.record_kind, row.record_id) as
            | { project_id: string; encrypted_payload: string }
            | undefined;

          if (existingRec) {
            const decoded = JSON.parse(
              decryptPayloadAesGcm(
                key,
                `rec:${session.accountId}:${row.record_kind}:${row.record_id}`,
                existingRec.encrypted_payload
              )
            ) as Record<string, unknown>;
            const mergedPayload = {
              ...decoded,
              ...params.resolvedContent,
              ...(params.resolvedContent.name !== undefined
                ? { title: params.resolvedContent.name }
                : {}),
              ...(params.resolvedContent.description !== undefined
                ? { content: params.resolvedContent.description }
                : {})
            };
            const encryptedMerged = encryptPayloadAesGcm(
              key,
              `rec:${session.accountId}:${row.record_kind}:${row.record_id}`,
              JSON.stringify(mergedPayload)
            );
            this.db
              .prepare(
                `UPDATE local_records
                    SET encrypted_payload = ?, row_revision = ?, sync_state = 'server_accepted', updated_at = ?
                  WHERE account_id = ? AND org_id = ? AND record_kind = ? AND record_id = ?`
              )
              .run(
                encryptedMerged,
                params.serverRevision,
                nowIso,
                session.accountId,
                session.orgId,
                row.record_kind,
                row.record_id
              );
          }
        } else {
          this.db
            .prepare(
              `UPDATE local_records
                  SET row_revision = ?, sync_state = 'server_accepted', updated_at = ?
                WHERE account_id = ? AND org_id = ? AND record_kind = ? AND record_id = ?`
            )
            .run(
              params.serverRevision,
              nowIso,
              session.accountId,
              session.orgId,
              row.record_kind,
              row.record_id
            );
        }

        // Clear any open local conflict on this record once server accepts resolved state
        this.db
          .prepare(
            `UPDATE local_conflicts
                SET status = 'resolved'
              WHERE account_id = ? AND org_id = ? AND record_kind = ? AND record_id = ? AND status = 'open'`
          )
          .run(session.accountId, session.orgId, row.record_kind, row.record_id);

        // A server-admitted Project is no longer a provisional offline creation.
        if (row.record_kind === 'project') {
          this.db
            .prepare(
              `UPDATE local_project_access
                  SET is_provisional = 0, updated_at = ?
                WHERE account_id = ? AND org_id = ? AND project_id = ?`
            )
            .run(nowIso, session.accountId, session.orgId, row.record_id);
        }
      } else {
        this.db
          .prepare(
            `UPDATE local_records
                SET sync_state = ?, updated_at = ?
              WHERE account_id = ? AND org_id = ? AND record_kind = ? AND record_id = ?`
          )
          .run(
            params.state,
            nowIso,
            session.accountId,
            session.orgId,
            row.record_kind,
            row.record_id
          );
      }

      if (params.requiresQuarantine || params.state === 'held_revoked' || params.state === 'held_restricted') {
        const decryptedEnvelope = decryptPayloadAesGcm(key, `op:${row.op_id}`, row.encrypted_envelope);
        const quarantineEncrypted = encryptPayloadAesGcm(
          key,
          `quarantine:${session.accountId}:${row.op_id}`,
          decryptedEnvelope
        );
        this.db
          .prepare(
            `INSERT INTO local_quarantine (op_id, account_id, org_id, record_kind, record_id, reason, encrypted_payload, quarantined_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)
             ON CONFLICT(op_id) DO NOTHING`
          )
          .run(
            row.op_id,
            session.accountId,
            session.orgId,
            row.record_kind,
            row.record_id,
            params.rejectionReason ?? params.state,
            quarantineEncrypted,
            nowIso
          );
      }

      this.db.exec('COMMIT;');
    } catch (err) {
      this.db.exec('ROLLBACK;');
      throw err;
    }
  }

  applyRedactionDirective(recordKind: string, recordId: string, reason: string): void {
    const { session, key } = this.getSessionKey();
    const nowIso = new Date().toISOString();

    this.db.exec('BEGIN IMMEDIATE;');
    try {
      // Quarantine any unsynced ops targeting this revoked record before removing local UI materialisation.
      // Revoking a Project also protects every pending child draft (notes/tasks) scoped to that Project.
      const pendingRows = this.db
        .prepare(
          `SELECT o.op_id, o.encrypted_envelope
             FROM local_sync_operations o
            WHERE o.account_id = ? AND o.org_id = ?
              AND o.state IN ('pending_local', 'sending', 'retryable_failure')
              AND (
                (o.record_kind = ? AND o.record_id = ?)
                OR (
                  ? = 'project'
                  AND EXISTS (
                    SELECT 1 FROM local_records r
                     WHERE r.account_id = o.account_id AND r.org_id = o.org_id
                       AND r.record_kind = o.record_kind AND r.record_id = o.record_id
                       AND r.project_id = ?
                  )
                )
              )`
        )
        .all(
          session.accountId,
          session.orgId,
          recordKind,
          recordId,
          recordKind,
          recordId
        ) as Array<{
        op_id: string;
        encrypted_envelope: string;
      }>;

      for (const op of pendingRows) {
        const plaintext = decryptPayloadAesGcm(key, `op:${op.op_id}`, op.encrypted_envelope);
        const quarantineEncrypted = encryptPayloadAesGcm(
          key,
          `quarantine:${session.accountId}:${op.op_id}`,
          plaintext
        );
        this.db
          .prepare(
            `INSERT INTO local_quarantine (op_id, account_id, org_id, record_kind, record_id, reason, encrypted_payload, quarantined_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)
             ON CONFLICT(op_id) DO NOTHING`
          )
          .run(op.op_id, session.accountId, session.orgId, recordKind, recordId, reason, quarantineEncrypted, nowIso);

        this.db
          .prepare(
            `UPDATE local_sync_operations SET state = 'held_revoked', last_error = ?, updated_at = ? WHERE op_id = ?`
          )
          .run(reason, nowIso, op.op_id);
      }

      this.db
        .prepare(
          `DELETE FROM local_records
            WHERE account_id = ? AND org_id = ? AND record_kind = ? AND record_id = ?`
        )
        .run(session.accountId, session.orgId, recordKind, recordId);

      if (recordKind === 'project') {
        // Revocation of a Project removes cached Project records, access, and Pins,
        // while replacing user Board placements with neutral unavailable placeholders (T-PERS-07).
        this.db
          .prepare(
            `DELETE FROM local_records
              WHERE account_id = ? AND org_id = ? AND project_id = ?`
          )
          .run(session.accountId, session.orgId, recordId);

        const boardRows = this.db
          .prepare(
            `SELECT placement_id FROM local_board_placements
              WHERE account_id = ? AND org_id = ? AND project_id = ?`
          )
          .all(session.accountId, session.orgId, recordId) as Array<{ placement_id: string }>;
        for (const bp of boardRows) {
          const maskedPayload = encryptPayloadAesGcm(
            key,
            `placement:${session.accountId}:${bp.placement_id}`,
            JSON.stringify({ labelSnapshot: 'Unavailable item', unavailableReason: reason })
          );
          this.db
            .prepare(
              `UPDATE local_board_placements
                  SET status = 'unavailable', encrypted_payload = ?, row_revision = row_revision + 1, updated_at = ?
                WHERE account_id = ? AND org_id = ? AND placement_id = ?`
            )
            .run(maskedPayload, nowIso, session.accountId, session.orgId, bp.placement_id);
        }

        this.db
          .prepare(
            `DELETE FROM local_pins
              WHERE account_id = ? AND org_id = ? AND project_id = ?`
          )
          .run(session.accountId, session.orgId, recordId);
      }

      if (recordKind === 'project') {
        this.db
          .prepare(
            `DELETE FROM local_project_access
              WHERE account_id = ? AND org_id = ? AND project_id = ?`
          )
          .run(session.accountId, session.orgId, recordId);
        this.db
          .prepare(
            `DELETE FROM local_source_metadata
              WHERE account_id = ? AND org_id = ? AND project_id = ?`
          )
          .run(session.accountId, session.orgId, recordId);
      }

      this.db.exec('COMMIT;');
    } catch (err) {
      this.db.exec('ROLLBACK;');
      throw err;
    }
  }

  listRecords(): LocalRecordSummary[] {
    const { session, key } = this.getSessionKey();
    const rows = this.db
      .prepare(
        `SELECT record_kind, record_id, project_id, encrypted_payload, row_revision, sync_state, updated_at
           FROM local_records
          WHERE account_id = ? AND org_id = ?
          ORDER BY updated_at DESC`
      )
      .all(session.accountId, session.orgId) as Array<{
      record_kind: 'project' | 'project_note' | 'project_about' | 'task';
      record_id: string;
      project_id: string;
      encrypted_payload: string;
      row_revision: number;
      sync_state: SyncOperationState;
      updated_at: string;
    }>;

    return rows.map((r) => {
      const dec = JSON.parse(
        decryptPayloadAesGcm(
          key,
          `rec:${session.accountId}:${r.record_kind}:${r.record_id}`,
          r.encrypted_payload
        )
      ) as {
        title: string;
        content: string;
        projectId?: string | null;
        sectionId?: string | null;
        subsectionId?: string | null;
        categoryId?: string | null;
        dueDate?: string | null;
        priority?: 'none' | 'low' | 'medium' | 'high';
        summary?: TaskSummaryRecord;
        status?: 'open' | 'in_progress' | 'completed' | 'cancelled';
        fieldRevisions?: Record<string, number>;
        lifecycle?: 'active' | 'archived' | 'trashed';
        personallyInvolved?: boolean;
        effectiveAccess?: 'view' | 'edit' | 'full';
        thumbnailUrl?: string | null;
      };

      return {
        recordKind: r.record_kind,
        recordId: r.record_id,
        projectId: r.project_id,
        title: dec.title,
        content: dec.content,
        sectionId: dec.sectionId ?? null,
        subsectionId: dec.subsectionId ?? null,
        ...(r.record_kind === 'project_note' ? { categoryId: dec.categoryId ?? null } : {}),
        dueDate: dec.dueDate ?? null,
        priority: dec.priority,
        status: dec.status,
        fieldRevisions: dec.fieldRevisions,
        lifecycle: dec.lifecycle,
        personallyInvolved: dec.personallyInvolved,
        effectiveAccess: dec.effectiveAccess,
        thumbnailUrl: dec.thumbnailUrl ?? null,
        ...(dec.summary ? { summary: dec.summary } : {}),
        rowRevision: r.row_revision,
        syncState: r.sync_state,
        updatedAt: r.updated_at
      };
    });
  }

  getSyncStatusSummary(): LocalSyncStatusSummary {
    const session = this.getActiveSession();
    const counts = this.db
      .prepare(
        `SELECT
           SUM(CASE WHEN state IN ('pending_local', 'retryable_failure') THEN 1 ELSE 0 END) AS pending_count,
           SUM(CASE WHEN state = 'sending' THEN 1 ELSE 0 END) AS sending_count,
           SUM(CASE WHEN state = 'conflict' THEN 1 ELSE 0 END) AS conflict_count,
           MAX(updated_at) AS last_committed_at
         FROM local_sync_operations
        WHERE account_id = ? AND org_id = ?`
      )
      .get(session.accountId, session.orgId) as {
      pending_count: number | null;
      sending_count: number | null;
      conflict_count: number | null;
      last_committed_at: string | null;
    };

    const qCount = this.db
      .prepare(`SELECT COUNT(*) AS cnt FROM local_quarantine WHERE account_id = ? AND org_id = ?`)
      .get(session.accountId, session.orgId) as { cnt: number };

    return {
      pendingCount: counts.pending_count ?? 0,
      sendingCount: counts.sending_count ?? 0,
      conflictCount: counts.conflict_count ?? 0,
      quarantinedCount: qCount.cnt ?? 0,
      lastCommittedAt: counts.last_committed_at ?? null
    };
  }

  getQuarantinedWorkSummary(): QuarantinedWorkSummary {
    const session = this.getActiveSession();
    const rows = this.db
      .prepare(
        `SELECT op_id, record_kind, record_id, reason, quarantined_at
           FROM local_quarantine
          WHERE account_id = ? AND org_id = ?
          ORDER BY quarantined_at DESC`
      )
      .all(session.accountId, session.orgId) as Array<{
      op_id: string;
      record_kind: string;
      record_id: string;
      reason: string;
      quarantined_at: string;
    }>;

    return {
      count: rows.length,
      items: rows.map((r) => ({
        opId: r.op_id,
        recordKind: r.record_kind,
        recordId: r.record_id,
        reason: r.reason,
        quarantinedAt: r.quarantined_at
      }))
    };
  }

  /**
   * Supervised quarantine recovery (REC-01 / Tech Spec §36.2):
   * - Re-enqueues a held op ONLY when live org lifecycle is 'active', activationGeneration matches,
   *   and current cached Project access permits writing ('edit' | 'full').
   * - Never bypasses revocation or reveals unpermitted authoritative state.
   */
  retryQuarantinedOpIfPermitted(opId: string): { requeued: boolean; opId: string } {
    const { session, key } = this.getSessionKey();
    if (session.knownRevoked || session.orgLifecycle !== 'active') {
      throw new DomainError(
        'FORBIDDEN',
        `Cannot retry quarantined work while organisation lifecycle is '${session.orgLifecycle}'`
      );
    }

    const qRow = this.db
      .prepare(
        `SELECT op_id, record_kind, record_id, encrypted_payload
           FROM local_quarantine
          WHERE op_id = ? AND account_id = ? AND org_id = ?`
      )
      .get(opId, session.accountId, session.orgId) as
      | { op_id: string; record_kind: string; record_id: string; encrypted_payload: string }
      | undefined;
    if (!qRow) {
      throw new DomainError('NOT_FOUND', 'This change is not on this computer any more.');
    }

    const envelope = JSON.parse(
      decryptPayloadAesGcm(key, `quarantine:${session.accountId}:${opId}`, qRow.encrypted_payload)
    ) as SyncOperationEnvelope;

    if (envelope.activationGeneration !== session.activationGeneration) {
      throw new DomainError(
        'FORBIDDEN',
        'You left this Organisation and came back since then, so the change cannot be sent. Make it once more.'
      );
    }

    if (envelope.operationType !== 'project_create') {
      const targetProjectId =
        envelope.recordKind === 'project' || envelope.recordKind === 'project_about'
          ? envelope.recordId
          : String(envelope.payload.projectId ?? '');
      if (targetProjectId) {
        const access = this.resolveEffectiveProjectAccess(targetProjectId, 'work_space');
        if (access !== 'edit' && access !== 'full') {
          throw new DomainError(
            'FORBIDDEN',
            `Current Project access ('${access}') does not permit resubmitting quarantined edit`
          );
        }
      }
    }

    const nowIso = new Date().toISOString();
    const encryptedEnvelope = encryptPayloadAesGcm(key, `op:${opId}`, JSON.stringify(envelope));
    const payload = envelope.payload;
    const restoredProjectId =
      envelope.recordKind === 'project' || envelope.recordKind === 'project_about'
        ? envelope.recordId
        : String(payload.projectId ?? envelope.recordId);

    this.db.exec('BEGIN IMMEDIATE;');
    try {
      this.db
        .prepare(
          `INSERT INTO local_sync_operations (
             op_id, account_id, org_id, device_id, activation_generation,
             record_kind, record_id, base_revision, operation_type,
             encrypted_envelope, payload_digest, depends_on_json,
             state, last_error, created_at, updated_at
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending_local', NULL, ?, ?)
           ON CONFLICT(op_id) DO UPDATE SET
             state = 'pending_local',
             last_error = NULL,
             encrypted_envelope = excluded.encrypted_envelope,
             updated_at = excluded.updated_at`
        )
        .run(
          envelope.opId,
          session.accountId,
          session.orgId,
          envelope.deviceId,
          envelope.activationGeneration,
          envelope.recordKind,
          envelope.recordId,
          envelope.baseRevision,
          envelope.operationType,
          encryptedEnvelope,
          envelope.payloadDigest,
          JSON.stringify(envelope.dependsOn ?? []),
          envelope.clientCreatedAt,
          nowIso
        );

      if (
        envelope.recordKind === 'project' ||
        envelope.recordKind === 'project_note' ||
        envelope.recordKind === 'project_about' ||
        envelope.recordKind === 'task'
      ) {
        const recPayload = JSON.stringify({
          title: String(payload.name ?? payload.title ?? 'Recovered Draft'),
          content: String(payload.content ?? payload.description ?? ''),
          projectId: restoredProjectId,
          sectionId: typeof payload.sectionId === 'string' ? payload.sectionId : null,
          subsectionId: typeof payload.subsectionId === 'string' ? payload.subsectionId : null,
          dueDate: typeof payload.dueDate === 'string' ? payload.dueDate : null,
          priority: payload.priority,
          status: payload.status,
          fieldRevisions: envelope.baseFieldRevisions
        });
        const encryptedRec = encryptPayloadAesGcm(
          key,
          `rec:${session.accountId}:${envelope.recordKind}:${envelope.recordId}`,
          recPayload
        );
        this.db
          .prepare(
            `INSERT INTO local_records (
               account_id, org_id, record_kind, record_id, project_id,
               encrypted_payload, row_revision, sync_state, updated_at
             ) VALUES (?, ?, ?, ?, ?, ?, ?, 'pending_local', ?)
             ON CONFLICT(account_id, org_id, record_kind, record_id) DO UPDATE SET
               encrypted_payload = excluded.encrypted_payload,
               sync_state = 'pending_local',
               updated_at = excluded.updated_at`
          )
          .run(
            session.accountId,
            session.orgId,
            envelope.recordKind,
            envelope.recordId,
            restoredProjectId,
            encryptedRec,
            envelope.baseRevision,
            nowIso
          );
      }

      this.db
        .prepare(`DELETE FROM local_quarantine WHERE op_id = ? AND account_id = ? AND org_id = ?`)
        .run(opId, session.accountId, session.orgId);

      this.db.exec('COMMIT;');
      return { requeued: true, opId };
    } catch (err) {
      this.db.exec('ROLLBACK;');
      throw err;
    }
  }

  discardQuarantinedOp(opId: string): { discarded: boolean; opId: string } {
    const session = this.getActiveSession();
    this.db.exec('BEGIN IMMEDIATE;');
    try {
      const del = this.db
        .prepare(`DELETE FROM local_quarantine WHERE op_id = ? AND account_id = ? AND org_id = ?`)
        .run(opId, session.accountId, session.orgId);
      this.db
        .prepare(
          `DELETE FROM local_sync_operations
            WHERE op_id = ? AND account_id = ? AND org_id = ? AND state IN ('held_revoked', 'held_restricted')`
        )
        .run(opId, session.accountId, session.orgId);
      this.db.exec('COMMIT;');
      return { discarded: Number(del.changes) > 0, opId };
    } catch (err) {
      this.db.exec('ROLLBACK;');
      throw err;
    }
  }

  /**
   * Atomic per-account local encryption key rotation (OPS-01):
   * Re-encrypts every encrypted row across all local tables inside one SQLite transaction
   * before persisting the newly wrapped data key and zeroizing the previous key buffer.
   */
  rekeyActiveAccount(): { rotatedRecords: number } {
    const session = this.getActiveSession();
    const { previousKey, nextKey } = this.keyProvider.rotateAccountDataKey(session.accountId);
    let rotated = 0;

    const reEncrypt = (aad: string, cipherText: string): string => {
      const plain = decryptPayloadAesGcm(previousKey, aad, cipherText);
      rotated += 1;
      return encryptPayloadAesGcm(nextKey, aad, plain);
    };

    this.db.exec('BEGIN IMMEDIATE;');
    try {
      const recs = this.db
        .prepare(
          `SELECT org_id, record_kind, record_id, encrypted_payload FROM local_records WHERE account_id = ?`
        )
        .all(session.accountId) as Array<{
        org_id: string;
        record_kind: string;
        record_id: string;
        encrypted_payload: string;
      }>;
      for (const r of recs) {
        const nextCt = reEncrypt(`rec:${session.accountId}:${r.record_kind}:${r.record_id}`, r.encrypted_payload);
        this.db
          .prepare(
            `UPDATE local_records SET encrypted_payload = ? WHERE account_id = ? AND org_id = ? AND record_kind = ? AND record_id = ?`
          )
          .run(nextCt, session.accountId, r.org_id, r.record_kind, r.record_id);
      }

      const drafts = this.db
        .prepare(`SELECT revision_id, encrypted_draft FROM local_draft_revisions WHERE account_id = ?`)
        .all(session.accountId) as Array<{ revision_id: string; encrypted_draft: string }>;
      for (const d of drafts) {
        const nextCt = reEncrypt(`draft:${d.revision_id}`, d.encrypted_draft);
        this.db
          .prepare(`UPDATE local_draft_revisions SET encrypted_draft = ? WHERE revision_id = ?`)
          .run(nextCt, d.revision_id);
      }

      const ops = this.db
        .prepare(`SELECT op_id, encrypted_envelope FROM local_sync_operations WHERE account_id = ?`)
        .all(session.accountId) as Array<{ op_id: string; encrypted_envelope: string }>;
      for (const o of ops) {
        const nextCt = reEncrypt(`op:${o.op_id}`, o.encrypted_envelope);
        this.db
          .prepare(`UPDATE local_sync_operations SET encrypted_envelope = ? WHERE op_id = ?`)
          .run(nextCt, o.op_id);
      }

      const leases = this.db
        .prepare(`SELECT org_id, encrypted_lease FROM local_offline_leases WHERE account_id = ?`)
        .all(session.accountId) as Array<{ org_id: string; encrypted_lease: string }>;
      for (const l of leases) {
        const nextCt = reEncrypt(`lease:${session.accountId}:${l.org_id}`, l.encrypted_lease);
        this.db
          .prepare(`UPDATE local_offline_leases SET encrypted_lease = ? WHERE account_id = ? AND org_id = ?`)
          .run(nextCt, session.accountId, l.org_id);
      }

      const quars = this.db
        .prepare(`SELECT op_id, encrypted_payload FROM local_quarantine WHERE account_id = ?`)
        .all(session.accountId) as Array<{ op_id: string; encrypted_payload: string }>;
      for (const q of quars) {
        const nextCt = reEncrypt(`quarantine:${session.accountId}:${q.op_id}`, q.encrypted_payload);
        this.db
          .prepare(`UPDATE local_quarantine SET encrypted_payload = ? WHERE op_id = ?`)
          .run(nextCt, q.op_id);
      }

      const secs = this.db
        .prepare(`SELECT org_id, section_id, encrypted_payload FROM local_hierarchy_sections WHERE account_id = ?`)
        .all(session.accountId) as Array<{ org_id: string; section_id: string; encrypted_payload: string }>;
      for (const s of secs) {
        const nextCt = reEncrypt(`section:${session.accountId}:${s.section_id}`, s.encrypted_payload);
        this.db
          .prepare(
            `UPDATE local_hierarchy_sections SET encrypted_payload = ? WHERE account_id = ? AND org_id = ? AND section_id = ?`
          )
          .run(nextCt, session.accountId, s.org_id, s.section_id);
      }

      const subs = this.db
        .prepare(`SELECT org_id, subsection_id, encrypted_payload FROM local_hierarchy_subsections WHERE account_id = ?`)
        .all(session.accountId) as Array<{ org_id: string; subsection_id: string; encrypted_payload: string }>;
      for (const s of subs) {
        const nextCt = reEncrypt(`subsection:${session.accountId}:${s.subsection_id}`, s.encrypted_payload);
        this.db
          .prepare(
            `UPDATE local_hierarchy_subsections SET encrypted_payload = ? WHERE account_id = ? AND org_id = ? AND subsection_id = ?`
          )
          .run(nextCt, session.accountId, s.org_id, s.subsection_id);
      }

      const boards = this.db
        .prepare(`SELECT org_id, board_id, encrypted_payload FROM local_boards WHERE account_id = ?`)
        .all(session.accountId) as Array<{ org_id: string; board_id: string; encrypted_payload: string }>;
      for (const b of boards) {
        const nextCt = reEncrypt(`board:${session.accountId}:${b.board_id}`, b.encrypted_payload);
        this.db
          .prepare(`UPDATE local_boards SET encrypted_payload = ? WHERE account_id = ? AND org_id = ? AND board_id = ?`)
          .run(nextCt, session.accountId, b.org_id, b.board_id);
      }

      const placements = this.db
        .prepare(`SELECT org_id, placement_id, encrypted_payload FROM local_board_placements WHERE account_id = ?`)
        .all(session.accountId) as Array<{ org_id: string; placement_id: string; encrypted_payload: string }>;
      for (const p of placements) {
        const nextCt = reEncrypt(`placement:${session.accountId}:${p.placement_id}`, p.encrypted_payload);
        this.db
          .prepare(
            `UPDATE local_board_placements SET encrypted_payload = ? WHERE account_id = ? AND org_id = ? AND placement_id = ?`
          )
          .run(nextCt, session.accountId, p.org_id, p.placement_id);
      }

      const pins = this.db
        .prepare(`SELECT org_id, pin_id, encrypted_payload FROM local_pins WHERE account_id = ?`)
        .all(session.accountId) as Array<{ org_id: string; pin_id: string; encrypted_payload: string }>;
      for (const p of pins) {
        const nextCt = reEncrypt(`pin:${session.accountId}:${p.pin_id}`, p.encrypted_payload);
        this.db
          .prepare(`UPDATE local_pins SET encrypted_payload = ? WHERE account_id = ? AND org_id = ? AND pin_id = ?`)
          .run(nextCt, session.accountId, p.org_id, p.pin_id);
      }

      const conflicts = this.db
        .prepare(
          `SELECT org_id, conflict_id, encrypted_authoritative, encrypted_local FROM local_conflicts WHERE account_id = ?`
        )
        .all(session.accountId) as Array<{
        org_id: string;
        conflict_id: string;
        encrypted_authoritative: string;
        encrypted_local: string | null;
      }>;
      for (const c of conflicts) {
        const nextAuth = reEncrypt(`conflict:${session.accountId}:${c.conflict_id}:authoritative`, c.encrypted_authoritative);
        const nextLoc = c.encrypted_local
          ? reEncrypt(`conflict:${session.accountId}:${c.conflict_id}:local`, c.encrypted_local)
          : null;
        this.db
          .prepare(
            `UPDATE local_conflicts SET encrypted_authoritative = ?, encrypted_local = ? WHERE account_id = ? AND org_id = ? AND conflict_id = ?`
          )
          .run(nextAuth, nextLoc, session.accountId, c.org_id, c.conflict_id);
      }

      const storage = this.db
        .prepare(`SELECT org_id, record_kind, record_id, encrypted_payload FROM local_storage_records WHERE account_id = ?`)
        .all(session.accountId) as Array<{ org_id: string; record_kind: string; record_id: string; encrypted_payload: string }>;
      for (const s of storage) {
        const nextCt = reEncrypt(`storage:${session.accountId}:${s.record_kind}:${s.record_id}`, s.encrypted_payload);
        this.db
          .prepare(
            `UPDATE local_storage_records SET encrypted_payload = ? WHERE account_id = ? AND org_id = ? AND record_kind = ? AND record_id = ?`
          )
          .run(nextCt, session.accountId, s.org_id, s.record_kind, s.record_id);
      }

      // Only copies of what the server has. They fill again with use.
      this.db.prepare(`DELETE FROM local_last_seen WHERE account_id = ?`).run(session.accountId);
      this.db.exec('COMMIT;');
      this.keyProvider.commitRotatedAccountDataKey(session.accountId, nextKey);
      return { rotatedRecords: rotated };
    } catch (err) {
      this.db.exec('ROLLBACK;');
      nextKey.fill(0);
      throw err;
    }
  }

  /**
   * Pull/bootstrap materialisation. Applies an authoritative delta while never
   * overwriting a newer local pending edit (conflicts are surfaced separately).
   */
  applyDeltaEntry(entry: SyncDeltaEntry): void {
    const { session, key } = this.getSessionKey();

    if (entry.changeKind === 'redaction_directive') {
      this.applyRedactionDirective(
        entry.recordKind,
        entry.recordId,
        entry.redactionReason ?? 'access_revoked'
      );
      return;
    }

    if (entry.changeKind === 'tombstone') {
      this.removeMaterialisedRecord(entry.recordKind, entry.recordId, entry.rowRevision);
      return;
    }

    const payload = (entry.payload ?? {}) as Record<string, unknown>;
    const projectId =
      typeof payload.projectId === 'string'
        ? payload.projectId
        : entry.recordKind === 'project'
          ? entry.recordId
          : null;

    const nowIso = new Date().toISOString();
    this.db.exec('BEGIN IMMEDIATE;');
    try {
      switch (entry.recordKind) {
        case 'project_section':
          this.upsertSection(session, key, entry.recordId, payload, nowIso);
          break;
        case 'project_subsection':
          this.upsertSubsection(session, key, entry.recordId, payload, nowIso);
          break;
        case 'board':
          this.upsertBoard(session, key, entry.recordId, payload, nowIso);
          if (Array.isArray(payload.placements)) {
            for (const placement of payload.placements as Array<Record<string, unknown>>) {
              this.upsertBoardPlacement(
                session,
                key,
                String(placement.id ?? ''),
                entry.recordId,
                placement,
                nowIso
              );
            }
          }
          break;
        case 'board_placement':
          this.upsertBoardPlacement(
            session,
            key,
            entry.recordId,
            typeof payload.boardId === 'string' ? payload.boardId : '',
            payload,
            nowIso
          );
          break;
        case 'user_pin':
          this.upsertPin(session, key, entry.recordId, payload, nowIso);
          break;
        default: {
          if (this.hasNewerPendingLocalRecord(session, entry.recordKind, entry.recordId, entry.rowRevision)) {
            break;
          }
          if (entry.recordKind === 'task') this.settleTaskConflict(session, entry.recordId);
          const recordPayload = this.normalizeRecordPayload(entry.recordKind, entry.recordId, payload);
          this.writeMaterialisedRecord(
            session,
            key,
            entry.recordKind,
            entry.recordId,
            projectId ?? entry.recordId,
            recordPayload,
            entry.rowRevision,
            'server_accepted',
            nowIso
          );
          if (entry.recordKind === 'project') {
            const effectiveAccess = payload.effectiveAccess;
            if (effectiveAccess === 'view' || effectiveAccess === 'edit' || effectiveAccess === 'full') {
              this.writeProjectAccessRow(session, entry.recordId, effectiveAccess, {
                provenance:
                  typeof payload.provenance === 'string' ? payload.provenance : 'server_snapshot',
                isProvisional: false,
                nowIso
              });
            }
          }
          break;
        }
      }
      this.db.exec('COMMIT;');
    } catch (err) {
      this.db.exec('ROLLBACK;');
      throw err;
    }
  }

  /** Authorised full scoped rebootstrap; local pending ops, conflicts and quarantine are preserved unless revoked. */
  applyBootstrapSnapshot(bootstrap: SyncBootstrapResponse): void {
    const { session, key } = this.getSessionKey();
    const nowIso = new Date().toISOString();
    const allowedProjectIds = new Set(
      (bootstrap.projects ?? []).filter((p) => p.lifecycle === 'active').map((p) => p.id)
    );

    // Task authority can come from assignment or standalone ownership, so it is not derived from Projects.
    const visibleTaskIds = new Set((bootstrap.tasks ?? []).map((t) => t.id));
    const isTaskOpPermitted = (
      recordId: string,
      operationType: string,
      projectId: unknown,
      provisional: ReadonlySet<string>
    ) =>
      visibleTaskIds.has(recordId) ||
      (operationType === 'task_create' &&
        (typeof projectId !== 'string' || allowedProjectIds.has(projectId) || provisional.has(projectId)));

    session.orgLifecycle = bootstrap.orgLifecycle;
    session.authorizationEpoch = bootstrap.authorizationEpoch;

    this.db.exec('BEGIN IMMEDIATE;');
    try {
      const pendingOpsRows = this.db
        .prepare(
          `SELECT op_id, record_kind, record_id, operation_type, encrypted_envelope
             FROM local_sync_operations
            WHERE account_id = ? AND org_id = ?
              AND state IN ('pending_local', 'sending', 'retryable_failure', 'auth_expired', 'conflict')`
        )
        .all(session.accountId, session.orgId) as Array<{
        op_id: string;
        record_kind: string;
        record_id: string;
        operation_type: string;
        encrypted_envelope: string;
      }>;

      const provisionalOfflineProjectIds = new Set<string>();
      for (const op of pendingOpsRows) {
        if (op.operation_type === 'project_create') {
          provisionalOfflineProjectIds.add(op.record_id);
        }
      }
      const permittedPendingTaskIds = new Set<string>();
      for (const op of pendingOpsRows) {
        if (op.record_kind !== 'task') continue;
        const env = JSON.parse(
          decryptPayloadAesGcm(key, `op:${op.op_id}`, op.encrypted_envelope)
        ) as SyncOperationEnvelope;
        if (
          isTaskOpPermitted(op.record_id, op.operation_type, env.payload.projectId, provisionalOfflineProjectIds)
        ) {
          permittedPendingTaskIds.add(op.record_id);
        }
      }

      const pendingRecordKeys = new Set<string>();
      const preservedPendingRecords = this.db
        .prepare(
          `SELECT record_kind, record_id, project_id, encrypted_payload, row_revision, sync_state, updated_at
             FROM local_records
            WHERE account_id = ? AND org_id = ?
              AND sync_state IN ('pending_local', 'sending', 'retryable_failure', 'auth_expired', 'conflict')`
        )
        .all(session.accountId, session.orgId) as Array<{
        record_kind: string;
        record_id: string;
        project_id: string;
        encrypted_payload: string;
        row_revision: number;
        sync_state: SyncOperationState;
        updated_at: string;
      }>;

      for (const table of [
        'local_records',
        'local_hierarchy_sections',
        'local_hierarchy_subsections',
        'local_boards',
        'local_board_placements',
        'local_pins',
        'local_project_access'
      ]) {
        this.db
          .prepare(`DELETE FROM ${table} WHERE account_id = ? AND org_id = ?`)
          .run(session.accountId, session.orgId);
      }

      for (const rec of preservedPendingRecords) {
        if (rec.record_kind === 'task' && rec.sync_state === 'conflict') {
          this.settleTaskConflict(session, rec.record_id);
          continue;
        }
        const stillPermitted =
          rec.record_kind === 'task'
            ? permittedPendingTaskIds.has(rec.record_id)
            : allowedProjectIds.has(rec.project_id) || provisionalOfflineProjectIds.has(rec.project_id);
        if (stillPermitted) {
          pendingRecordKeys.add(`${rec.record_kind}:${rec.record_id}`);
          this.db
            .prepare(
              `INSERT INTO local_records (
                 account_id, org_id, record_kind, record_id, project_id, encrypted_payload,
                 row_revision, sync_state, updated_at
               ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
               ON CONFLICT(account_id, org_id, record_kind, record_id) DO NOTHING`
            )
            .run(
              session.accountId,
              session.orgId,
              rec.record_kind,
              rec.record_id,
              rec.project_id,
              rec.encrypted_payload,
              rec.row_revision,
              rec.sync_state,
              rec.updated_at
            );
        }
      }

      for (const projId of provisionalOfflineProjectIds) {
        if (!allowedProjectIds.has(projId)) {
          this.writeProjectAccessRow(session, projId, 'full', {
            provenance: 'provisional_offline_creator',
            isProvisional: true,
            nowIso
          });
        }
      }

      for (const op of pendingOpsRows) {
        if (op.operation_type === 'project_create') continue;
        const env = JSON.parse(
          decryptPayloadAesGcm(key, `op:${op.op_id}`, op.encrypted_envelope)
        ) as SyncOperationEnvelope;
        const targetProjId =
          env.recordKind === 'project' || env.recordKind === 'project_about'
            ? env.recordId
            : typeof env.payload.projectId === 'string'
              ? env.payload.projectId
              : null;
        const accessLost =
          op.record_kind === 'task'
            ? !permittedPendingTaskIds.has(op.record_id)
            : targetProjId !== null &&
              !allowedProjectIds.has(targetProjId) &&
              !provisionalOfflineProjectIds.has(targetProjId);
        if (accessLost) {
          const qEnc = encryptPayloadAesGcm(
            key,
            `quarantine:${session.accountId}:${op.op_id}`,
            JSON.stringify(env)
          );
          this.db
            .prepare(
              `INSERT INTO local_quarantine (op_id, account_id, org_id, record_kind, record_id, reason, encrypted_payload, quarantined_at)
               VALUES (?, ?, ?, ?, ?, 'project_access_revoked_on_rebootstrap', ?, ?)
               ON CONFLICT(op_id) DO NOTHING`
            )
            .run(op.op_id, session.accountId, session.orgId, op.record_kind, op.record_id, qEnc, nowIso);
          this.db
            .prepare(
              `UPDATE local_sync_operations SET state = 'held_revoked', last_error = 'Access revoked on rebootstrap', updated_at = ? WHERE op_id = ?`
            )
            .run(nowIso, op.op_id);
        }
      }

      for (const project of bootstrap.projects ?? []) {
        if (!pendingRecordKeys.has(`project:${project.id}`)) {
          this.writeMaterialisedRecord(
            session,
            key,
            'project',
            project.id,
            project.id,
            {
              title: project.name,
              content: project.aboutContent ?? '',
              projectId: project.id,
              sectionId: project.sectionId ?? null,
              subsectionId: project.subsectionId ?? null,
              lifecycle: project.lifecycle,
              trashedAt: project.trashedAt ?? null,
              thumbnailUrl: project.thumbnailUrl ?? null,
              personallyInvolved: project.personallyInvolved ?? false,
              effectiveAccess: project.effectiveAccess,
              aboutRevision: project.aboutRevision ?? 1,
              hierarchyRevision: project.hierarchyRevision ?? 1
            },
            project.rowRevision,
            'server_accepted',
            nowIso
          );
        }
        if (project.lifecycle === 'active') {
          this.writeProjectAccessRow(session, project.id, project.effectiveAccess, {
            provenance: project.provenance ?? 'server_snapshot',
            isProvisional: false,
            nowIso
          });
        }
      }

      for (const section of bootstrap.sections ?? []) {
        this.upsertSection(
          session,
          key,
          section.id,
          {
            name: section.name,
            sortOrder: section.sortOrder,
            sectionId: section.id,
            rowRevision: section.rowRevision
          },
          nowIso
        );
      }

      for (const subsection of bootstrap.subsections ?? []) {
        this.upsertSubsection(
          session,
          key,
          subsection.id,
          {
            name: subsection.name,
            sectionId: subsection.sectionId,
            sortOrder: subsection.sortOrder,
            rowRevision: subsection.rowRevision
          },
          nowIso
        );
      }

      for (const note of bootstrap.notes ?? []) {
        if (pendingRecordKeys.has(`project_note:${note.id}`)) continue;
        this.writeMaterialisedRecord(
          session,
          key,
          'project_note',
          note.id,
          note.projectId,
          {
            title: note.title,
            content: note.content,
            projectId: note.projectId,
            lifecycle: note.lifecycle,
            contentRevisionId: note.contentRevisionId
          },
          note.rowRevision,
          'server_accepted',
          nowIso
        );
      }

      for (const task of bootstrap.tasks ?? []) {
        if (pendingRecordKeys.has(`task:${task.id}`)) continue;
        this.writeMaterialisedRecord(
          session,
          key,
          'task',
          task.id,
          task.projectId ?? task.id,
          {
            title: task.title,
            content: task.description,
            projectId: task.projectId,
            status: task.status,
            startDate: task.startDate ?? null,
            dueDate: task.dueDate,
            priority: task.priority,
            lifecycle: task.lifecycle,
            fieldRevisions: task.fieldRevisions,
            ...(task.summary ? { summary: task.summary } : {})
          },
          task.rowRevision,
          'server_accepted',
          nowIso
        );
      }

      for (const board of bootstrap.boards ?? []) {
        this.upsertBoard(
          session,
          key,
          board.id,
          {
            name: board.name,
            description: board.description,
            layout: board.layout,
            rowRevision: board.rowRevision
          },
          nowIso
        );
        for (const placement of board.placements) {
          this.upsertBoardPlacement(
            session,
            key,
            placement.id,
            board.id,
            placement as unknown as Record<string, unknown>,
            nowIso
          );
        }
      }

      for (const pin of bootstrap.pins ?? []) {
        this.upsertPin(
          session,
          key,
          pin.id,
          {
            targetKind: pin.targetKind,
            targetId: pin.targetId,
            projectId: pin.projectId,
            labelSnapshot: pin.labelSnapshot,
            createdAt: pin.createdAt
          },
          nowIso
        );
      }

      this.upsertCursor(session, bootstrap.cursor, nowIso);
      this.db.exec('COMMIT;');
    } catch (err) {
      this.db.exec('ROLLBACK;');
      throw err;
    }
  }

  recordConflictResult(
    opId: string,
    conflict: SyncConflictDetail,
    localContent?: Record<string, unknown>
  ): void {
    const { session, key } = this.getSessionKey();
    const nowIso = new Date().toISOString();
    const projectId =
      typeof conflict.authoritativeContent.projectId === 'string'
        ? (conflict.authoritativeContent.projectId as string)
        : typeof localContent?.projectId === 'string'
          ? (localContent.projectId as string)
          : null;

    const encryptedAuthoritative = encryptPayloadAesGcm(
      key,
      `conflict:${session.accountId}:${conflict.conflictId}:authoritative`,
      JSON.stringify(conflict.authoritativeContent)
    );
    const encryptedLocal = localContent
      ? encryptPayloadAesGcm(
          key,
          `conflict:${session.accountId}:${conflict.conflictId}:local`,
          JSON.stringify(localContent)
        )
      : null;

    this.db
      .prepare(
        `INSERT INTO local_conflicts (
           account_id, org_id, conflict_id, op_id, record_kind, record_id, project_id,
           conflict_kind, authoritative_revision, encrypted_authoritative, encrypted_local,
           conflicting_fields_json, recoverable_local_revision_id, status, created_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'open', ?)
         ON CONFLICT(account_id, org_id, conflict_id) DO UPDATE SET
           authoritative_revision = excluded.authoritative_revision,
           encrypted_authoritative = excluded.encrypted_authoritative,
           encrypted_local = excluded.encrypted_local,
           conflicting_fields_json = excluded.conflicting_fields_json,
           recoverable_local_revision_id = excluded.recoverable_local_revision_id`
      )
      .run(
        session.accountId,
        session.orgId,
        conflict.conflictId,
        opId,
        conflict.recordKind,
        conflict.recordId,
        projectId,
        conflict.conflictKind ?? 'revision_mismatch',
        conflict.authoritativeRevision,
        encryptedAuthoritative,
        encryptedLocal,
        conflict.conflictingFields ? JSON.stringify(conflict.conflictingFields) : null,
        conflict.recoverableLocalRevisionId,
        nowIso
      );
  }

  listLocalConflicts(): LocalConflictSummary[] {
    const { session, key } = this.getSessionKey();
    const rows = this.db
      .prepare(
        `SELECT conflict_id, op_id, record_kind, record_id, project_id, conflict_kind,
                authoritative_revision, encrypted_authoritative, encrypted_local,
                conflicting_fields_json, recoverable_local_revision_id, created_at
           FROM local_conflicts
          WHERE account_id = ? AND org_id = ? AND status = 'open'
          ORDER BY created_at DESC`
      )
      .all(session.accountId, session.orgId) as Array<{
      conflict_id: string;
      op_id: string;
      record_kind: string;
      record_id: string;
      project_id: string | null;
      conflict_kind: string;
      authoritative_revision: number;
      encrypted_authoritative: string;
      encrypted_local: string | null;
      conflicting_fields_json: string | null;
      recoverable_local_revision_id: string;
      created_at: string;
    }>;

    return rows.map((row) => ({
      conflictId: row.conflict_id,
      opId: row.op_id,
      recordKind: row.record_kind,
      recordId: row.record_id,
      projectId: row.project_id ?? '',
      conflictKind: row.conflict_kind,
      authoritativeRevision: row.authoritative_revision,
      authoritativeContent: JSON.parse(
        decryptPayloadAesGcm(
          key,
          `conflict:${session.accountId}:${row.conflict_id}:authoritative`,
          row.encrypted_authoritative
        )
      ) as Record<string, unknown>,
      localContent: row.encrypted_local
        ? (JSON.parse(
            decryptPayloadAesGcm(
              key,
              `conflict:${session.accountId}:${row.conflict_id}:local`,
              row.encrypted_local
            )
          ) as Record<string, unknown>)
        : {},
      conflictingFields: row.conflicting_fields_json
        ? (JSON.parse(row.conflicting_fields_json) as string[])
        : undefined,
      recoverableLocalRevisionId: row.recoverable_local_revision_id,
      createdAt: row.created_at
    }));
  }

  listLocalHierarchy(): LocalHierarchySummary {
    const { session, key } = this.getSessionKey();
    const sectionRows = this.db
      .prepare(
        `SELECT section_id, encrypted_payload, row_revision, sort_order
           FROM local_hierarchy_sections
          WHERE account_id = ? AND org_id = ? AND is_deleted = 0
          ORDER BY sort_order ASC`
      )
      .all(session.accountId, session.orgId) as Array<{
      section_id: string;
      encrypted_payload: string;
      row_revision: number;
      sort_order: number;
    }>;
    const subsectionRows = this.db
      .prepare(
        `SELECT subsection_id, section_id, encrypted_payload, row_revision, sort_order
           FROM local_hierarchy_subsections
          WHERE account_id = ? AND org_id = ? AND is_deleted = 0
          ORDER BY sort_order ASC`
      )
      .all(session.accountId, session.orgId) as Array<{
      subsection_id: string;
      section_id: string;
      encrypted_payload: string;
      row_revision: number;
      sort_order: number;
    }>;
    const accessRows = this.db
      .prepare(
        `SELECT project_id, effective_access, is_provisional
           FROM local_project_access
          WHERE account_id = ? AND org_id = ? AND is_revoked = 0
            AND activation_generation = ?
          ORDER BY project_id ASC`
      )
      .all(session.accountId, session.orgId, session.activationGeneration) as Array<{
      project_id: string;
      effective_access: 'view' | 'edit' | 'full';
      is_provisional: number;
    }>;

    return {
      sections: sectionRows.map((row) => {
        const payload = JSON.parse(
          decryptPayloadAesGcm(
            key,
            `section:${session.accountId}:${row.section_id}`,
            row.encrypted_payload
          )
        ) as { name: string; sortOrder?: number };
        return {
          id: row.section_id,
          name: payload.name,
          sortOrder: payload.sortOrder ?? row.sort_order,
          rowRevision: row.row_revision
        };
      }),
      subsections: subsectionRows.map((row) => {
        const payload = JSON.parse(
          decryptPayloadAesGcm(
            key,
            `subsection:${session.accountId}:${row.subsection_id}`,
            row.encrypted_payload
          )
        ) as { name: string; sortOrder?: number };
        return {
          id: row.subsection_id,
          sectionId: row.section_id,
          name: payload.name,
          sortOrder: payload.sortOrder ?? row.sort_order,
          rowRevision: row.row_revision
        };
      }),
      projectAccess: accessRows.map((row) => ({
        projectId: row.project_id,
        effectiveAccess: row.effective_access,
        isProvisional: row.is_provisional === 1
      }))
    };
  }

  listLocalBoardsAndPins(): LocalBoardsAndPinsSummary {
    const { session, key } = this.getSessionKey();
    const boardRows = this.db
      .prepare(
        `SELECT board_id, encrypted_payload, row_revision
           FROM local_boards WHERE account_id = ? AND org_id = ?
          ORDER BY board_id ASC`
      )
      .all(session.accountId, session.orgId) as Array<{
      board_id: string;
      encrypted_payload: string;
      row_revision: number;
    }>;
    const placementRows = this.db
      .prepare(
        `SELECT placement_id, board_id, project_id, section_name, target_kind, target_id,
                encrypted_payload, status, sort_order
           FROM local_board_placements WHERE account_id = ? AND org_id = ?
          ORDER BY sort_order ASC`
      )
      .all(session.accountId, session.orgId) as Array<{
      placement_id: string;
      board_id: string;
      project_id: string | null;
      section_name: string;
      target_kind: 'project' | 'project_note' | 'task' | 'source_inclusion';
      target_id: string;
      encrypted_payload: string;
      status: 'active' | 'unavailable';
      sort_order: number;
    }>;
    const pinRows = this.db
      .prepare(
        `SELECT pin_id, target_kind, target_id, project_id, encrypted_payload
           FROM local_pins WHERE account_id = ? AND org_id = ?
          ORDER BY created_at ASC`
      )
      .all(session.accountId, session.orgId) as Array<{
      pin_id: string;
      target_kind: 'project' | 'project_note' | 'board' | 'task';
      target_id: string;
      project_id: string | null;
      encrypted_payload: string;
    }>;

    return {
      boards: boardRows.map((board) => {
        const payload = JSON.parse(
          decryptPayloadAesGcm(key, `board:${session.accountId}:${board.board_id}`, board.encrypted_payload)
        ) as { name: string; description: string; layout: 'stacked' | 'grid' };
        return {
          id: board.board_id,
          name: payload.name,
          description: payload.description,
          layout: payload.layout,
          placements: placementRows
            .filter((placement) => placement.board_id === board.board_id)
            .map((placement) => {
              const placementPayload = JSON.parse(
                decryptPayloadAesGcm(
                  key,
                  `placement:${session.accountId}:${placement.placement_id}`,
                  placement.encrypted_payload
                )
              ) as { labelSnapshot: string; unavailableReason: string | null };
              return {
                id: placement.placement_id,
                sectionName: placement.section_name,
                targetKind: placement.target_kind,
                targetId: placement.target_id,
                projectId: placement.project_id,
                labelSnapshot: placementPayload.labelSnapshot,
                status: placement.status,
                unavailableReason: placementPayload.unavailableReason ?? null
              };
            })
        };
      }),
      pins: pinRows.map((pin) => {
        const payload = JSON.parse(
          decryptPayloadAesGcm(key, `pin:${session.accountId}:${pin.pin_id}`, pin.encrypted_payload)
        ) as { labelSnapshot: string };
        return {
          id: pin.pin_id,
          targetKind: pin.target_kind,
          targetId: pin.target_id,
          projectId: pin.project_id,
          labelSnapshot: payload.labelSnapshot
        };
      })
    };
  }

  getOfflineLeaseId(): string | null {
    const { session, key } = this.getSessionKey();
    const row = this.db
      .prepare(
        `SELECT encrypted_lease FROM local_offline_leases WHERE account_id = ? AND org_id = ?`
      )
      .get(session.accountId, session.orgId) as { encrypted_lease: string } | undefined;
    if (!row) return null;
    const lease = JSON.parse(
      decryptPayloadAesGcm(key, `lease:${session.accountId}:${session.orgId}`, row.encrypted_lease)
    ) as OfflineWorkspaceLease;
    return lease.leaseId;
  }

  private hasNewerPendingLocalRecord(
    session: LocalStoreSession,
    recordKind: string,
    recordId: string,
    incomingRevision: number
  ): boolean {
    const row = this.db
      .prepare(
        `SELECT sync_state, row_revision FROM local_records
          WHERE account_id = ? AND org_id = ? AND record_kind = ? AND record_id = ?`
      )
      .get(session.accountId, session.orgId, recordKind, recordId) as
      | { sync_state: SyncOperationState; row_revision: number }
      | undefined;
    if (!row) return false;
    const pending = row.sync_state === 'pending_local' || row.sync_state === 'sending' || row.sync_state === 'retryable_failure';
    // A queued Task edit is merged field by field on the server; until then the local copy stands.
    if (recordKind === 'task') return pending;
    return pending && row.row_revision >= incomingRevision;
  }

  private normalizeRecordPayload(
    recordKind: string,
    recordId: string,
    payload: Record<string, unknown>
  ): Record<string, unknown> {
    if (recordKind === 'project') {
      return {
        title: String(payload.name ?? payload.title ?? ''),
        content: String(payload.aboutContent ?? payload.content ?? ''),
        projectId: recordId,
        sectionId: payload.sectionId ?? null,
        subsectionId: payload.subsectionId ?? null,
        lifecycle: payload.lifecycle ?? 'active',
        trashedAt: payload.trashedAt ?? null,
        thumbnailUrl: payload.thumbnailUrl ?? null,
        personallyInvolved:
          typeof payload.personallyInvolved === 'boolean' ? payload.personallyInvolved : undefined,
        effectiveAccess:
          payload.effectiveAccess === 'view' ||
          payload.effectiveAccess === 'edit' ||
          payload.effectiveAccess === 'full'
            ? payload.effectiveAccess
            : undefined,
        aboutRevision: payload.aboutRevision ?? 1,
        hierarchyRevision: payload.hierarchyRevision ?? 1,
        nameRevision: payload.nameRevision ?? 1
      };
    }
    if (recordKind === 'project_about') {
      return {
        title: 'About',
        content: String(payload.content ?? ''),
        projectId: payload.projectId ?? null,
        aboutRevision: payload.aboutRevision ?? payload.rowRevision ?? 1
      };
    }
    if (recordKind === 'task') {
      return {
        title: String(payload.title ?? ''),
        content: String(payload.description ?? payload.content ?? ''),
        projectId: payload.projectId ?? null,
        status: payload.status ?? 'open',
        startDate: payload.startDate ?? null,
        dueDate: payload.dueDate ?? null,
        priority: payload.priority ?? 'none',
        lifecycle: payload.lifecycle ?? 'active',
        fieldRevisions: payload.fieldRevisions ?? {},
        ...(payload.summary ? { summary: payload.summary } : {})
      };
    }
    return {
      title: String(payload.title ?? ''),
      content: String(payload.content ?? ''),
      projectId: payload.projectId ?? null,
      categoryId: payload.categoryId ?? null,
      lifecycle: payload.lifecycle ?? 'active',
      contentRevisionId: payload.contentRevisionId ?? null
    };
  }

  private writeMaterialisedRecord(
    session: LocalStoreSession,
    key: Buffer,
    recordKind: string,
    recordId: string,
    projectId: string,
    payload: Record<string, unknown>,
    rowRevision: number,
    syncState: SyncOperationState,
    nowIso: string
  ): void {
    const encrypted = encryptPayloadAesGcm(
      key,
      `rec:${session.accountId}:${recordKind}:${recordId}`,
      JSON.stringify(payload)
    );
    this.db
      .prepare(
        `INSERT INTO local_records (
           account_id, org_id, record_kind, record_id, project_id, encrypted_payload,
           row_revision, sync_state, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(account_id, org_id, record_kind, record_id) DO UPDATE SET
           project_id = excluded.project_id,
           encrypted_payload = excluded.encrypted_payload,
           row_revision = excluded.row_revision,
           sync_state = excluded.sync_state,
           updated_at = excluded.updated_at`
      )
      .run(
        session.accountId,
        session.orgId,
        recordKind,
        recordId,
        projectId,
        encrypted,
        rowRevision,
        syncState,
        nowIso
      );
  }

  private writeProjectAccessRow(
    session: LocalStoreSession,
    projectId: string,
    effectiveAccess: ProjectAccessLevel,
    params: { provenance: string; isProvisional: boolean; nowIso: string }
  ): void {
    this.db
      .prepare(
        `INSERT INTO local_project_access (
           account_id, org_id, project_id, effective_access, provenance,
           activation_generation, authorization_epoch, is_provisional, is_revoked, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?)
         ON CONFLICT(account_id, org_id, project_id) DO UPDATE SET
           effective_access = excluded.effective_access,
           provenance = excluded.provenance,
           activation_generation = excluded.activation_generation,
           authorization_epoch = excluded.authorization_epoch,
           is_provisional = excluded.is_provisional,
           is_revoked = 0,
           updated_at = excluded.updated_at`
      )
      .run(
        session.accountId,
        session.orgId,
        projectId,
        effectiveAccess,
        params.provenance,
        session.activationGeneration,
        session.authorizationEpoch ?? 1,
        params.isProvisional ? 1 : 0,
        params.nowIso
      );
  }

  private upsertSection(
    session: LocalStoreSession,
    key: Buffer,
    sectionId: string,
    payload: Record<string, unknown>,
    nowIso: string
  ): void {
    const sortOrder = Number(payload.sortOrder ?? 0);
    const rowRevision = Number(payload.rowRevision ?? 1);
    const encrypted = encryptPayloadAesGcm(
      key,
      `section:${session.accountId}:${sectionId}`,
      JSON.stringify({ name: String(payload.name ?? ''), sortOrder })
    );
    this.db
      .prepare(
        `INSERT INTO local_hierarchy_sections (
           account_id, org_id, section_id, encrypted_payload, row_revision, sort_order,
           is_deleted, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?, 0, ?)
         ON CONFLICT(account_id, org_id, section_id) DO UPDATE SET
           encrypted_payload = excluded.encrypted_payload,
           row_revision = excluded.row_revision,
           sort_order = excluded.sort_order,
           is_deleted = 0,
           updated_at = excluded.updated_at`
      )
      .run(session.accountId, session.orgId, sectionId, encrypted, rowRevision, sortOrder, nowIso);
  }

  private upsertSubsection(
    session: LocalStoreSession,
    key: Buffer,
    subsectionId: string,
    payload: Record<string, unknown>,
    nowIso: string
  ): void {
    const sortOrder = Number(payload.sortOrder ?? 0);
    const rowRevision = Number(payload.rowRevision ?? 1);
    const sectionId = String(payload.sectionId ?? '');
    const encrypted = encryptPayloadAesGcm(
      key,
      `subsection:${session.accountId}:${subsectionId}`,
      JSON.stringify({ name: String(payload.name ?? ''), sortOrder })
    );
    this.db
      .prepare(
        `INSERT INTO local_hierarchy_subsections (
           account_id, org_id, subsection_id, section_id, encrypted_payload, row_revision,
           sort_order, is_deleted, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)
         ON CONFLICT(account_id, org_id, subsection_id) DO UPDATE SET
           section_id = excluded.section_id,
           encrypted_payload = excluded.encrypted_payload,
           row_revision = excluded.row_revision,
           sort_order = excluded.sort_order,
           is_deleted = 0,
           updated_at = excluded.updated_at`
      )
      .run(
        session.accountId,
        session.orgId,
        subsectionId,
        sectionId,
        encrypted,
        rowRevision,
        sortOrder,
        nowIso
      );
  }

  private upsertBoard(
    session: LocalStoreSession,
    key: Buffer,
    boardId: string,
    payload: Record<string, unknown>,
    nowIso: string
  ): void {
    const encrypted = encryptPayloadAesGcm(
      key,
      `board:${session.accountId}:${boardId}`,
      JSON.stringify({
        name: String(payload.name ?? 'Board'),
        description: String(payload.description ?? ''),
        layout: payload.layout === 'grid' ? 'grid' : 'stacked'
      })
    );
    this.db
      .prepare(
        `INSERT INTO local_boards (account_id, org_id, board_id, encrypted_payload, row_revision, updated_at)
         VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT(account_id, org_id, board_id) DO UPDATE SET
           encrypted_payload = excluded.encrypted_payload,
           row_revision = excluded.row_revision,
           updated_at = excluded.updated_at`
      )
      .run(
        session.accountId,
        session.orgId,
        boardId,
        encrypted,
        Number(payload.rowRevision ?? 1),
        nowIso
      );
  }

  private upsertBoardPlacement(
    session: LocalStoreSession,
    key: Buffer,
    placementId: string,
    boardId: string,
    payload: Record<string, unknown>,
    nowIso: string
  ): void {
    if (!placementId) return;
    const encrypted = encryptPayloadAesGcm(
      key,
      `placement:${session.accountId}:${placementId}`,
      JSON.stringify({
        labelSnapshot: String(payload.labelSnapshot ?? ''),
        unavailableReason:
          typeof payload.unavailableReason === 'string' ? payload.unavailableReason : null
      })
    );
    this.db
      .prepare(
        `INSERT INTO local_board_placements (
           account_id, org_id, placement_id, board_id, project_id, section_name, target_kind,
           target_id, encrypted_payload, row_revision, sort_order, status, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(account_id, org_id, placement_id) DO UPDATE SET
           board_id = excluded.board_id,
           project_id = excluded.project_id,
           section_name = excluded.section_name,
           target_kind = excluded.target_kind,
           target_id = excluded.target_id,
           encrypted_payload = excluded.encrypted_payload,
           row_revision = excluded.row_revision,
           sort_order = excluded.sort_order,
           status = excluded.status,
           updated_at = excluded.updated_at`
      )
      .run(
        session.accountId,
        session.orgId,
        placementId,
        boardId,
        typeof payload.projectId === 'string' ? payload.projectId : null,
        String(payload.sectionName ?? ''),
        String(payload.targetKind ?? 'project'),
        String(payload.targetId ?? ''),
        encrypted,
        Number(payload.rowRevision ?? 1),
        Number(payload.sortOrder ?? 0),
        payload.status === 'unavailable' ? 'unavailable' : 'active',
        nowIso
      );
  }

  private upsertPin(
    session: LocalStoreSession,
    key: Buffer,
    pinId: string,
    payload: Record<string, unknown>,
    nowIso: string
  ): void {
    const encrypted = encryptPayloadAesGcm(
      key,
      `pin:${session.accountId}:${pinId}`,
      JSON.stringify({ labelSnapshot: String(payload.labelSnapshot ?? '') })
    );
    this.db
      .prepare(
        `INSERT INTO local_pins (
           account_id, org_id, pin_id, target_kind, target_id, project_id, encrypted_payload, created_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(account_id, org_id, pin_id) DO UPDATE SET
           target_kind = excluded.target_kind,
           target_id = excluded.target_id,
           project_id = excluded.project_id,
           encrypted_payload = excluded.encrypted_payload`
      )
      .run(
        session.accountId,
        session.orgId,
        pinId,
        String(payload.targetKind ?? 'project'),
        String(payload.targetId ?? ''),
        typeof payload.projectId === 'string' ? payload.projectId : null,
        encrypted,
        typeof payload.createdAt === 'string' ? payload.createdAt : nowIso
      );
  }

  private removeMaterialisedRecord(recordKind: string, recordId: string, rowRevision: number): void {
    const { session } = this.getSessionKey();
    if (this.hasNewerPendingLocalRecord(session, recordKind, recordId, rowRevision)) {
      return;
    }
    if (recordKind === 'project_section') {
      this.db
        .prepare(
          `UPDATE local_hierarchy_sections SET is_deleted = 1
            WHERE account_id = ? AND org_id = ? AND section_id = ?`
        )
        .run(session.accountId, session.orgId, recordId);
      return;
    }
    if (recordKind === 'project_subsection') {
      this.db
        .prepare(
          `UPDATE local_hierarchy_subsections SET is_deleted = 1
            WHERE account_id = ? AND org_id = ? AND subsection_id = ?`
        )
        .run(session.accountId, session.orgId, recordId);
      return;
    }
    if (recordKind === 'board_placement') {
      this.db
        .prepare(
          `DELETE FROM local_board_placements
            WHERE account_id = ? AND org_id = ? AND placement_id = ?`
        )
        .run(session.accountId, session.orgId, recordId);
      return;
    }
    if (recordKind === 'user_pin') {
      this.db
        .prepare(`DELETE FROM local_pins WHERE account_id = ? AND org_id = ? AND pin_id = ?`)
        .run(session.accountId, session.orgId, recordId);
      return;
    }
    if (recordKind === 'board') {
      this.db
        .prepare(
          `DELETE FROM local_board_placements WHERE account_id = ? AND org_id = ? AND board_id = ?`
        )
        .run(session.accountId, session.orgId, recordId);
      this.db
        .prepare(`DELETE FROM local_boards WHERE account_id = ? AND org_id = ? AND board_id = ?`)
        .run(session.accountId, session.orgId, recordId);
      return;
    }

    this.db
      .prepare(
        `DELETE FROM local_records
          WHERE account_id = ? AND org_id = ? AND record_kind = ? AND record_id = ?`
      )
      .run(session.accountId, session.orgId, recordKind, recordId);
    if (recordKind === 'project') {
      this.db
        .prepare(
          `DELETE FROM local_project_access
            WHERE account_id = ? AND org_id = ? AND project_id = ?`
        )
        .run(session.accountId, session.orgId, recordId);
      this.db
        .prepare(
          `DELETE FROM local_records WHERE account_id = ? AND org_id = ? AND project_id = ?`
        )
        .run(session.accountId, session.orgId, recordId);
    }
  }

  private upsertCursor(session: LocalStoreSession, cursor: string, nowIso: string): void {
    this.db
      .prepare(
        `INSERT INTO local_sync_cursors (account_id, org_id, cursor, updated_at)
         VALUES (?, ?, ?, ?)
         ON CONFLICT(account_id, org_id) DO UPDATE SET
           cursor = excluded.cursor, updated_at = excluded.updated_at`
      )
      .run(session.accountId, session.orgId, cursor, nowIso);
  }

  getCursor(): string | undefined {
    const session = this.getActiveSession();
    const row = this.db
      .prepare(`SELECT cursor FROM local_sync_cursors WHERE account_id = ? AND org_id = ?`)
      .get(session.accountId, session.orgId) as { cursor: string } | undefined;
    return row?.cursor;
  }

  setCursor(cursor: string): void {
    const session = this.getActiveSession();
    this.db
      .prepare(
        `INSERT INTO local_sync_cursors (account_id, org_id, cursor, updated_at)
         VALUES (?, ?, ?, ?)
         ON CONFLICT(account_id, org_id) DO UPDATE SET cursor = excluded.cursor, updated_at = excluded.updated_at`
      )
      .run(session.accountId, session.orgId, cursor, new Date().toISOString());
  }

  recordPhysicalOperation(entry: {
    opId: string;
    operationKind: string;
    sourceIdentityId: string;
    destinationConnectionId: string;
    state: string;
    details: Record<string, unknown>;
  }): void {
    const { session, key } = this.getSessionKey();
    const nowIso = new Date().toISOString();
    const encryptedDetails = encryptPayloadAesGcm(
      key,
      `physop:${session.accountId}:${entry.opId}`,
      JSON.stringify(entry.details)
    );
    this.db
      .prepare(
        `INSERT INTO local_physical_operations (
           op_id, account_id, org_id, device_id, operation_kind, source_identity_id,
           destination_connection_id, state, encrypted_details, created_at, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(op_id) DO UPDATE SET
           state = excluded.state,
           encrypted_details = excluded.encrypted_details,
           updated_at = excluded.updated_at`
      )
      .run(
        entry.opId,
        session.accountId,
        session.orgId,
        session.deviceId,
        entry.operationKind,
        entry.sourceIdentityId,
        entry.destinationConnectionId,
        entry.state,
        encryptedDetails,
        nowIso,
        nowIso
      );
  }

  getPhysicalOperation(opId: string): {
    opId: string;
    operationKind: string;
    state: string;
    details: Record<string, unknown>;
    updatedAt: string;
  } | null {
    const { session, key } = this.getSessionKey();
    const row = this.db
      .prepare(
        `SELECT op_id, operation_kind, state, encrypted_details, updated_at
           FROM local_physical_operations
          WHERE op_id = ? AND account_id = ? AND org_id = ?`
      )
      .get(opId, session.accountId, session.orgId) as
      | {
          op_id: string;
          operation_kind: string;
          state: string;
          encrypted_details: string;
          updated_at: string;
        }
      | undefined;
    if (!row) return null;
    const details = JSON.parse(
      decryptPayloadAesGcm(key, `physop:${session.accountId}:${row.op_id}`, row.encrypted_details)
    ) as Record<string, unknown>;
    return {
      opId: row.op_id,
      operationKind: row.operation_kind,
      state: row.state,
      details,
      updatedAt: row.updated_at
    };
  }

  saveSectionSourceMetadata(entry: {
    inclusionId: string;
    projectId: string;
    sectionScope: SectionScopeKind;
    metadata: Record<string, unknown>;
    isDisconnected?: boolean;
  }): void {
    const { session, key } = this.getSessionKey();
    const nowIso = new Date().toISOString();
    const encrypted = encryptPayloadAesGcm(
      key,
      `srcmeta:${session.accountId}:${entry.inclusionId}`,
      JSON.stringify(entry.metadata)
    );
    this.db
      .prepare(
        `INSERT INTO local_source_metadata (
           account_id, org_id, inclusion_id, project_id, section_scope,
           encrypted_metadata, is_disconnected, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(account_id, org_id, inclusion_id) DO UPDATE SET
           encrypted_metadata = excluded.encrypted_metadata,
           is_disconnected = excluded.is_disconnected,
           updated_at = excluded.updated_at`
      )
      .run(
        session.accountId,
        session.orgId,
        entry.inclusionId,
        entry.projectId,
        entry.sectionScope,
        encrypted,
        entry.isDisconnected ? 1 : 0,
        nowIso
      );
  }

  deleteSectionSourceMetadata(inclusionId: string): void {
    const { session } = this.getSessionKey();
    this.db
      .prepare(
        `DELETE FROM local_source_metadata WHERE account_id = ? AND org_id = ? AND inclusion_id = ?`
      )
      .run(session.accountId, session.orgId, inclusionId);
  }

  /** The last answers of the server, by page. The address is a digest, so it does not name a Project outside the encryption. */
  /** Marks of the folders that are closed to this person, so they stay closed without a connection. A mark does not tell the name. */
  saveClosedFolders(marks: readonly string[]): void {
    const { accountId, orgId } = this.getActiveSession();
    this.db.prepare(`INSERT INTO local_closed_folders (account_id, org_id, marks) VALUES (?, ?, ?) ON CONFLICT (account_id, org_id) DO UPDATE SET marks = excluded.marks`).run(accountId, orgId, JSON.stringify(marks));
  }

  readClosedFolders(): string[] {
    const { accountId, orgId } = this.getActiveSession();
    const row = this.db.prepare(`SELECT marks FROM local_closed_folders WHERE account_id = ? AND org_id = ?`).get(accountId, orgId) as { marks: string } | undefined;
    return row ? (JSON.parse(row.marks) as string[]) : [];
  }

  saveLastSeen(url: string, body: string): void {
    const { session, key } = this.getSessionKey();
    const page = pageKey(url), scope = [session.accountId, session.orgId] as const;
    this.db.prepare(`INSERT INTO local_last_seen (account_id, org_id, page, encrypted_payload, seen_at) VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(account_id, org_id, page) DO UPDATE SET encrypted_payload = excluded.encrypted_payload, seen_at = excluded.seen_at`)
      .run(...scope, page, encryptPayloadAesGcm(key, `seen:${session.accountId}:${session.orgId}:${page}`, JSON.stringify({ url, body })), new Date().toISOString());
    this.db.prepare(`DELETE FROM local_last_seen WHERE account_id = ? AND org_id = ? AND page NOT IN (SELECT page FROM local_last_seen WHERE account_id = ? AND org_id = ? ORDER BY seen_at DESC LIMIT 400)`).run(...scope, ...scope);
  }

  private lastSeenRows(page?: string): Array<{ url: string; body: string; seenAt: string }> {
    const { session, key } = this.getSessionKey();
    // Known to be revoked: nothing that was seen before may be shown.
    if (session.knownRevoked || !this.evaluateCurrentOfflineLease().status.valid) return [];
    const rows = this.db.prepare(`SELECT page, encrypted_payload, seen_at FROM local_last_seen WHERE account_id = ? AND org_id = ?${page ? ' AND page = ?' : ''}`)
      .all(session.accountId, session.orgId, ...(page ? [page] : [])) as Array<{ page: string; encrypted_payload: string; seen_at: string }>;
    return rows.flatMap((row) => {
      try {
        return [{ ...JSON.parse(decryptPayloadAesGcm(key, `seen:${session.accountId}:${session.orgId}:${row.page}`, row.encrypted_payload)) as { url: string; body: string }, seenAt: row.seen_at }];
      } catch {
        return [];
      }
    });
  }

  readLastSeen(url: string) {
    return this.lastSeenRows(pageKey(url))[0] ?? null;
  }

  listLastSeen(): string[] {
    return this.lastSeenRows().map((row) => row.url);
  }

  forgetLastSeen(urls: readonly string[]): number {
    const session = this.getActiveSession();
    const gone = this.db.prepare(`DELETE FROM local_last_seen WHERE account_id = ? AND org_id = ? AND page = ?`);
    return urls.reduce((count, url) => count + Number(gone.run(session.accountId, session.orgId, pageKey(url)).changes), 0);
  }

  /** Folders whose details were deleted here, by the id the server gave them, until the server has deleted its own. */
  rememberForgotten(connectionId: string): void {
    const session = this.getActiveSession();
    this.db.prepare(`INSERT OR IGNORE INTO local_forgotten_sources (account_id, org_id, connection_id) VALUES (?, ?, ?)`).run(session.accountId, session.orgId, connectionId);
  }

  listForgotten(): string[] {
    const session = this.getActiveSession();
    return (this.db.prepare(`SELECT connection_id FROM local_forgotten_sources WHERE account_id = ? AND org_id = ?`).all(session.accountId, session.orgId) as Array<{ connection_id: string }>).map((row) => row.connection_id);
  }

  serverForgot(connectionId: string): void {
    const session = this.getActiveSession();
    this.db.prepare(`DELETE FROM local_forgotten_sources WHERE account_id = ? AND org_id = ? AND connection_id = ?`).run(session.accountId, session.orgId, connectionId);
  }

  /** Registered folders ('source') and folders a person authorised ('location'). They never leave this device. */
  saveStorageRecord(kind: 'source' | 'location', recordId: string, payload: object): void {
    const { session, key } = this.getSessionKey();
    const encrypted = encryptPayloadAesGcm(key, `storage:${session.accountId}:${kind}:${recordId}`, JSON.stringify(payload));
    this.db
      .prepare(
        `INSERT INTO local_storage_records (account_id, org_id, record_kind, record_id, encrypted_payload, updated_at)
         VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT(account_id, org_id, record_kind, record_id) DO UPDATE SET
           encrypted_payload = excluded.encrypted_payload,
           updated_at = excluded.updated_at`
      )
      .run(session.accountId, session.orgId, kind, recordId, encrypted, new Date().toISOString());
  }

  deleteStorageRecord(kind: 'source' | 'location', recordId: string): void {
    const { session } = this.getSessionKey();
    this.db
      .prepare(`DELETE FROM local_storage_records WHERE account_id = ? AND org_id = ? AND record_kind = ? AND record_id = ?`)
      .run(session.accountId, session.orgId, kind, recordId);
  }

  listStorageRecords<T>(kind: 'source' | 'location'): T[] {
    const { session, key } = this.getSessionKey();
    const rows = this.db
      .prepare(
        `SELECT record_id, encrypted_payload FROM local_storage_records WHERE account_id = ? AND org_id = ? AND record_kind = ?`
      )
      .all(session.accountId, session.orgId, kind) as Array<{ record_id: string; encrypted_payload: string }>;
    return rows.flatMap((row) => {
      try {
        return [JSON.parse(decryptPayloadAesGcm(key, `storage:${session.accountId}:${kind}:${row.record_id}`, row.encrypted_payload)) as T];
      } catch {
        // One damaged row must not hide the other folders.
        return [];
      }
    });
  }

  saveCloudProviderToken(entry: {
    connectionId: string;
    providerKind: 'google_drive' | 'onedrive' | 'dropbox';
    providerAccountRef: string;
    accessToken: string;
    refreshToken?: string;
    scope?: string;
    expiresAt?: string | null;
  }): void {
    const { session, key } = this.getSessionKey();
    const nowIso = new Date().toISOString();
    const encrypted = encryptPayloadAesGcm(
      key,
      `cloudtok:${session.accountId}:${entry.connectionId}`,
      JSON.stringify({
        accessToken: entry.accessToken,
        refreshToken: entry.refreshToken ?? null,
        scope: entry.scope ?? null
      })
    );
    this.db
      .prepare(
        `INSERT INTO local_cloud_provider_tokens (
           account_id, org_id, connection_id, provider_kind, provider_account_ref,
           encrypted_token_json, expires_at, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(account_id, org_id, connection_id) DO UPDATE SET
           provider_kind = excluded.provider_kind,
           provider_account_ref = excluded.provider_account_ref,
           encrypted_token_json = excluded.encrypted_token_json,
           expires_at = excluded.expires_at,
           updated_at = excluded.updated_at`
      )
      .run(
        session.accountId,
        session.orgId,
        entry.connectionId,
        entry.providerKind,
        entry.providerAccountRef,
        encrypted,
        entry.expiresAt ?? null,
        nowIso
      );
  }

  getCloudProviderToken(connectionId: string): {
    connectionId: string;
    providerKind: 'google_drive' | 'onedrive' | 'dropbox';
    providerAccountRef: string;
    accessToken: string;
    refreshToken: string | null;
    scope: string | null;
    expiresAt: string | null;
  } | null {
    const { session, key } = this.getSessionKey();
    const row = this.db
      .prepare(
        `SELECT connection_id, provider_kind, provider_account_ref, encrypted_token_json, expires_at
           FROM local_cloud_provider_tokens
          WHERE account_id = ? AND org_id = ? AND connection_id = ?`
      )
      .get(session.accountId, session.orgId, connectionId) as
      | {
          connection_id: string;
          provider_kind: 'google_drive' | 'onedrive' | 'dropbox';
          provider_account_ref: string;
          encrypted_token_json: string;
          expires_at: string | null;
        }
      | undefined;
    if (!row) return null;
    const parsed = JSON.parse(
      decryptPayloadAesGcm(
        key,
        `cloudtok:${session.accountId}:${row.connection_id}`,
        row.encrypted_token_json
      )
    ) as { accessToken: string; refreshToken: string | null; scope: string | null };
    return {
      connectionId: row.connection_id,
      providerKind: row.provider_kind,
      providerAccountRef: row.provider_account_ref,
      accessToken: parsed.accessToken,
      refreshToken: parsed.refreshToken,
      scope: parsed.scope,
      expiresAt: row.expires_at
    };
  }

  listCloudProviderTokens(): Array<{
    connectionId: string;
    providerKind: 'google_drive' | 'onedrive' | 'dropbox';
    providerAccountRef: string;
    expiresAt: string | null;
    updatedAt: string;
  }> {
    const { session } = this.getSessionKey();
    const rows = this.db
      .prepare(
        `SELECT connection_id, provider_kind, provider_account_ref, expires_at, updated_at
           FROM local_cloud_provider_tokens
          WHERE account_id = ? AND org_id = ?`
      )
      .all(session.accountId, session.orgId) as Array<{
      connection_id: string;
      provider_kind: 'google_drive' | 'onedrive' | 'dropbox';
      provider_account_ref: string;
      expires_at: string | null;
      updated_at: string;
    }>;
    return rows.map((r) => ({
      connectionId: r.connection_id,
      providerKind: r.provider_kind,
      providerAccountRef: r.provider_account_ref,
      expiresAt: r.expires_at,
      updatedAt: r.updated_at
    }));
  }

  deleteCloudProviderToken(connectionId: string): void {
    const { session } = this.getSessionKey();
    this.db
      .prepare(
        `DELETE FROM local_cloud_provider_tokens
          WHERE account_id = ? AND org_id = ? AND connection_id = ?`
      )
      .run(session.accountId, session.orgId, connectionId);
  }

  close(): void {
    this.lockSession();
    this.db.close();
  }
}
