import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { describe, expect, it } from 'vitest';
import { asBrand, computeOfflineLeaseExpiryIso, evaluateTaskScalarFieldMerge, isOnlineOnlySyncOperation } from '@cwos/domain';
import { computePayloadDigest } from '@cwos/sync-contracts';
import {
  DesktopSyncClient,
  EphemeralTestKeyProvider,
  LocalSqliteStore,
  SafeStorageBackend,
  SafeStorageKeyProvider,
  SyncHttpError,
  SyncTransport
} from '../../apps/desktop/main/index';
import {
  InMemoryMobileSqliteDriver,
  MobileOfflinePersistenceService
} from '../../apps/mobile/src/persistence/mobile-sqlite-adapter';
import { signOfflineLeaseBody, verifyOfflineLeaseSignature } from '../../apps/api/src/modules/sync/sync.module';

const ORG_A = '11111111-1111-4111-8111-111111111111';
const ACC_A = '22222222-2222-4222-8222-111111111111';
const ACC_B = '22222222-2222-4222-8222-222222222222';
const MEM_A = '33333333-3333-4333-8333-111111111111';
const DEV_1 = '88888888-8888-4888-8888-111111111111';
const DEV_2 = '88888888-8888-4888-8888-222222222222';
const PROJ_1 = '44444444-4444-4444-8444-111111111111';

describe('Phase 03 Offline Lease, HMAC Signatures, Account Isolation, Schema Upgrades & Mobile Parity', () => {
  it('enforces HMAC-SHA256 lease signing, entitlement ceiling < 14d (SYNC-08/09), and tamper rejection', () => {
    const nowMs = Date.parse('2026-11-17T10:00:00.000Z');
    // Entitlement ends in 5 days -> offline lease MUST stop at day 5, NOT 14 days!
    const shortEntitlementEnd = new Date(nowMs + 5 * 24 * 60 * 60 * 1000).toISOString();
    const expiresAt = computeOfflineLeaseExpiryIso(nowMs, shortEntitlementEnd);
    expect(expiresAt).toBe(shortEntitlementEnd);

    const body = {
      leaseId: '99999999-9999-4999-8999-111111111111',
      accountId: ACC_A,
      orgId: ORG_A,
      membershipId: MEM_A,
      activationGeneration: 1,
      deviceId: DEV_1,
      issuedAt: new Date(nowMs).toISOString(),
      expiresAt,
      entitlementExpiresAt: shortEntitlementEnd,
      authorizationEpoch: 1,
      signatureKeyId: 'phase03-lease-hmac-v1'
    };
    const signed = { ...body, signature: signOfflineLeaseBody(body) };
    expect(verifyOfflineLeaseSignature(signed)).toBe(true);

    // Tampering expiresAt invalidates signature immediately
    expect(
      verifyOfflineLeaseSignature({
        ...signed,
        expiresAt: new Date(nowMs + 30 * 24 * 60 * 60 * 1000).toISOString()
      })
    ).toBe(false);

    const store = new LocalSqliteStore(':memory:', new EphemeralTestKeyProvider());
    store.unlockSession({
      accountId: ACC_A,
      orgId: ORG_A,
      deviceId: DEV_1,
      activationGeneration: 1,
      orgLifecycle: 'active',
      knownRevoked: false
    });
    store.storeOfflineLease(
      {
        ...signed,
        leaseId: asBrand(signed.leaseId),
        accountId: asBrand(signed.accountId),
        orgId: asBrand(signed.orgId),
        membershipId: asBrand(signed.membershipId),
        deviceId: asBrand(signed.deviceId)
      },
      nowMs
    );

    // Day 6 write fails because verified entitlement ended on Day 5 (SYNC-09)
    const day6Ms = nowMs + 6 * 24 * 60 * 60 * 1000;
    expect(() =>
      store.saveDraftAndEnqueueOp(
        {
          recordKind: 'project_note',
          recordId: '77777777-7777-4777-8777-111111111111',
          orgId: ORG_A,
          projectId: PROJ_1,
          title: 'Post-entitlement write',
          content: '',
          baseRevision: 0,
          dependsOn: []
        },
        { nowMs: day6Ms }
      )
    ).toThrow(/ENTITLEMENT_EXPIRED/);

    store.close();
  });

  it('enforces multi-account SQLite isolation on shared DB file & preserves v1 encrypted drafts across schema upgrade (SYNC-07)', async () => {
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'cwos-p3-sqlite-'));
    const dbPath = path.join(tmpDir, 'shared-device.sqlite');
    const keyDir = path.join(tmpDir, 'keys');
    const safeStorageStub: SafeStorageBackend = {
      isEncryptionAvailable: () => true,
      encryptString: (plain) => Buffer.from(`wrapped:${plain}`, 'utf8'),
      decryptString: (enc) => {
        const s = enc.toString('utf8');
        if (!s.startsWith('wrapped:')) throw new Error('Corrupt wrapped key');
        return s.slice('wrapped:'.length);
      }
    };
    const keyProvider = new SafeStorageKeyProvider(keyDir, safeStorageStub);

    // Seed an authentic legacy Phase 00 v1 SQLite database BEFORE Phase 03 tables existed
    const legacyDb = new DatabaseSync(dbPath);
    legacyDb.exec(`
      CREATE TABLE local_schema_migrations (version TEXT PRIMARY KEY, applied_at TEXT NOT NULL);
      CREATE TABLE local_records (account_id TEXT NOT NULL, org_id TEXT NOT NULL, record_kind TEXT NOT NULL, record_id TEXT NOT NULL, project_id TEXT NOT NULL, encrypted_payload TEXT NOT NULL, row_revision INTEGER NOT NULL DEFAULT 0, sync_state TEXT NOT NULL, updated_at TEXT NOT NULL, PRIMARY KEY (account_id, org_id, record_kind, record_id));
      CREATE TABLE local_draft_revisions (revision_id TEXT PRIMARY KEY, account_id TEXT NOT NULL, org_id TEXT NOT NULL, record_kind TEXT NOT NULL, record_id TEXT NOT NULL, base_revision INTEGER NOT NULL, encrypted_draft TEXT NOT NULL, created_at TEXT NOT NULL);
      CREATE TABLE local_sync_operations (op_id TEXT PRIMARY KEY, account_id TEXT NOT NULL, org_id TEXT NOT NULL, device_id TEXT NOT NULL, activation_generation INTEGER NOT NULL, record_kind TEXT NOT NULL, record_id TEXT NOT NULL, base_revision INTEGER NOT NULL, operation_type TEXT NOT NULL, encrypted_envelope TEXT NOT NULL, payload_digest TEXT NOT NULL, depends_on_json TEXT NOT NULL, state TEXT NOT NULL, last_error TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
      CREATE TABLE local_offline_leases (account_id TEXT NOT NULL, org_id TEXT NOT NULL, encrypted_lease TEXT NOT NULL, last_monotonic_ms INTEGER NOT NULL, updated_at TEXT NOT NULL, PRIMARY KEY (account_id, org_id));
      CREATE TABLE local_quarantine (op_id TEXT PRIMARY KEY, account_id TEXT NOT NULL, org_id TEXT NOT NULL, record_kind TEXT NOT NULL, record_id TEXT NOT NULL, reason TEXT NOT NULL, encrypted_payload TEXT NOT NULL, quarantined_at TEXT NOT NULL);
      CREATE TABLE local_sync_cursors (account_id TEXT NOT NULL, org_id TEXT NOT NULL, cursor TEXT NOT NULL, updated_at TEXT NOT NULL, PRIMARY KEY (account_id, org_id));
      INSERT INTO local_schema_migrations VALUES ('0001_local_init', '2026-11-17T00:00:00.000Z');
    `);
    legacyDb.close();

    // Open upgraded LocalSqliteStore as Account A -> writes encrypted offline Project & Note
    const store = new LocalSqliteStore(dbPath, keyProvider);
    const nowMs = Date.parse('2026-11-17T10:00:00.000Z');
    const entEnd = new Date(nowMs + 30 * 24 * 60 * 60 * 1000).toISOString();

    store.unlockSession({
      accountId: ACC_A,
      orgId: ORG_A,
      deviceId: DEV_1,
      activationGeneration: 1,
      orgLifecycle: 'active',
      knownRevoked: false,
      role: 'member'
    });
    store.storeOfflineLease(
      {
        leaseId: asBrand('99999999-9999-4999-8999-222222222222'),
        accountId: asBrand(ACC_A),
        orgId: asBrand(ORG_A),
        membershipId: asBrand(MEM_A),
        activationGeneration: 1,
        deviceId: asBrand(DEV_1),
        issuedAt: new Date(nowMs).toISOString(),
        expiresAt: computeOfflineLeaseExpiryIso(nowMs, entEnd),
        entitlementExpiresAt: entEnd,
        authorizationEpoch: 1,
        signatureKeyId: 'test'
      },
      nowMs
    );

    const accANoteId = '77777777-7777-4777-8777-aaaaaaaaaaaa';
    const savedA = store.saveDraftAndEnqueueOp(
      {
        recordKind: 'project_note',
        recordId: accANoteId,
        orgId: ORG_A,
        projectId: PROJ_1,
        title: 'Account A Secret Note',
        content: 'Confidential Account A draft',
        baseRevision: 0,
        dependsOn: []
      },
      { nowMs }
    );
    expect(store.listRecords()).toHaveLength(1);

    // Lock / sign out Account A -> every protected getter throws UNAUTHENTICATED
    store.lockSession();
    expect(() => store.listRecords()).toThrow(/locked/);
    expect(() => store.listLocalConflicts()).toThrow(/locked/);
    expect(() => store.listLocalHierarchy()).toThrow(/locked/);
    expect(() => store.listLocalBoardsAndPins()).toThrow(/locked/);

    // Unlock same SQLite DB file as Account B -> ZERO leakage of Account A records, ops, or quarantine!
    store.unlockSession({
      accountId: ACC_B,
      orgId: ORG_A,
      deviceId: DEV_2,
      activationGeneration: 1,
      orgLifecycle: 'active',
      knownRevoked: false,
      role: 'admin'
    });
    expect(store.listRecords()).toHaveLength(0);
    expect(store.listPendingOperations()).toHaveLength(0);
    expect(store.listLocalConflicts()).toHaveLength(0);
    expect(store.getQuarantinedWorkSummary().count).toBe(0);

    // Re-open fresh LocalSqliteStore + SafeStorageKeyProvider instances -> verifies schema upgrade persisted & Account A draft intact!
    store.close();
    const reopenedKeyProvider = new SafeStorageKeyProvider(keyDir, safeStorageStub);
    const reopened = new LocalSqliteStore(dbPath, reopenedKeyProvider);
    reopened.unlockSession({
      accountId: ACC_A,
      orgId: ORG_A,
      deviceId: DEV_1,
      activationGeneration: 1,
      orgLifecycle: 'active',
      knownRevoked: false,
      role: 'member'
    });
    expect(reopened.listRecords()[0]!.title).toBe('Account A Secret Note');
    expect(reopened.listPendingOperations()[0]!.opId).toBe(savedA.opId);

    // Verify atomic per-account encryption key rotation (OPS-01):
    // old ciphertext is replaced under a newly wrapped key and fresh SafeStorageKeyProvider decrypts cleanly
    const rawBeforeDb = new DatabaseSync(dbPath);
    const rawBeforeRotate = rawBeforeDb
      .prepare('SELECT encrypted_payload FROM local_records WHERE record_id = ?')
      .get(accANoteId) as { encrypted_payload: string };
    rawBeforeDb.close();
    const rotated = reopened.rekeyActiveAccount();
    expect(rotated.rotatedRecords).toBeGreaterThanOrEqual(3);
    const rawAfterDb = new DatabaseSync(dbPath);
    const rawAfterRotate = rawAfterDb
      .prepare('SELECT encrypted_payload FROM local_records WHERE record_id = ?')
      .get(accANoteId) as { encrypted_payload: string };
    rawAfterDb.close();
    expect(rawAfterRotate.encrypted_payload).not.toBe(rawBeforeRotate.encrypted_payload);
    reopened.close();

    const postRotate = new LocalSqliteStore(dbPath, new SafeStorageKeyProvider(keyDir, safeStorageStub));
    postRotate.unlockSession({
      accountId: ACC_A,
      orgId: ORG_A,
      deviceId: DEV_1,
      activationGeneration: 1,
      orgLifecycle: 'active',
      knownRevoked: false,
      role: 'member'
    });
    expect(postRotate.listRecords()[0]!.title).toBe('Account A Secret Note');

    // REC-01 Supervised quarantine retry/discard on Desktop SQLite:
    // Quarantined op cannot be retried while restricted or lacking edit/full access, and retries with exact opId once active+edit
    postRotate.applyOperationOutcome({
      opId: savedA.opId,
      state: 'held_restricted',
      rejectionReason: 'Org Restricted',
      requiresQuarantine: true
    });
    expect(postRotate.getQuarantinedWorkSummary().count).toBe(1);
    postRotate.unlockSession({
      accountId: ACC_A,
      orgId: ORG_A,
      deviceId: DEV_1,
      activationGeneration: 1,
      orgLifecycle: 'restricted',
      knownRevoked: false,
      role: 'member'
    });
    expect(() => postRotate.retryQuarantinedOpIfPermitted(savedA.opId)).toThrow(/restricted/);
    postRotate.unlockSession({
      accountId: ACC_A,
      orgId: ORG_A,
      deviceId: DEV_1,
      activationGeneration: 1,
      orgLifecycle: 'active',
      knownRevoked: false,
      role: 'member'
    });
    const liveNowMs = Date.now();
    const liveEntEnd = new Date(liveNowMs + 30 * 24 * 60 * 60 * 1000).toISOString();
    postRotate.storeOfflineLease(
      {
        leaseId: asBrand('99999999-9999-4999-8999-222222222222'),
        accountId: asBrand(ACC_A),
        orgId: asBrand(ORG_A),
        membershipId: asBrand(MEM_A),
        activationGeneration: 1,
        deviceId: asBrand(DEV_1),
        issuedAt: new Date(liveNowMs).toISOString(),
        expiresAt: computeOfflineLeaseExpiryIso(liveNowMs, liveEntEnd),
        entitlementExpiresAt: liveEntEnd,
        authorizationEpoch: 1,
        signatureKeyId: 'test'
      },
      liveNowMs
    );
    postRotate.upsertProjectAccessSnapshots([
      { projectId: PROJ_1, effectiveAccess: 'view', provenance: 'explicit_direct_grant' }
    ]);
    expect(() => postRotate.retryQuarantinedOpIfPermitted(savedA.opId)).toThrow(/view/);
    postRotate.upsertProjectAccessSnapshots([
      { projectId: PROJ_1, effectiveAccess: 'edit', provenance: 'explicit_direct_grant' }
    ]);
    const retried = postRotate.retryQuarantinedOpIfPermitted(savedA.opId);
    expect(retried.requeued).toBe(true);
    expect(postRotate.getQuarantinedWorkSummary().count).toBe(0);
    expect(postRotate.listPendingOperations()[0]!.opId).toBe(savedA.opId);

    // Explicit quarantine discard clears unrecoverable item cleanly
    postRotate.applyOperationOutcome({
      opId: savedA.opId,
      state: 'held_revoked',
      rejectionReason: 'Permanent removal',
      requiresQuarantine: true
    });
    expect(postRotate.discardQuarantinedOp(savedA.opId).discarded).toBe(true);
    expect(postRotate.getQuarantinedWorkSummary().count).toBe(0);

    // Transport 401 -> transitions op to auth_expired, then create new note & recoverAuthExpiredOps restores exact opId!
    const savedRecovery = postRotate.saveDraftAndEnqueueOp(
      {
        recordKind: 'project_note',
        recordId: '77777777-7777-4777-8777-cccccccccccc',
        orgId: ORG_A,
        projectId: PROJ_1,
        title: 'Recovery Draft',
        content: 'Will pause on 401',
        baseRevision: 0,
        dependsOn: []
      },
      { nowMs: liveNowMs + 1000 }
    );
    const authFailTransport: SyncTransport = {
      async push() {
        throw new SyncHttpError(401, 'UNAUTHENTICATED', 'Bearer session expired');
      },
      async pull() {
        throw new SyncHttpError(401, 'UNAUTHENTICATED', 'Bearer session expired');
      },
      async bootstrap() {
        throw new SyncHttpError(401, 'UNAUTHENTICATED', 'Bearer session expired');
      }
    };
    const syncClient = new DesktopSyncClient(postRotate, authFailTransport);
    await expect(syncClient.syncPendingOperations()).rejects.toThrow(/expired/);
    expect(postRotate.listPendingOperations()).toHaveLength(0); // Not retried until auth recovered!
    expect(postRotate.recoverAuthExpiredOps()).toBe(1);
    expect(postRotate.listPendingOperations()[0]!.opId).toBe(savedRecovery.opId);

    postRotate.close();
    await fs.rm(tmpDir, { recursive: true, force: true });
  });

  it('validates domain sync merge / online-only guardrails and Mobile SQLite Phase 03 parity (MOB-01)', async () => {
    expect(isOnlineOnlySyncOperation('grant_project_access')).toBe(true);
    expect(isOnlineOnlySyncOperation('transfer_primary_ownership')).toBe(true);
    expect(isOnlineOnlySyncOperation('project_note_update')).toBe(false);

    const mergeOk = evaluateTaskScalarFieldMerge({
      current: {
        title: 'Rev2 Title',
        description: 'Desc',
        status: 'open',
        dueDate: null,
        priority: 'normal',
        fieldRevisions: { title: 2, description: 1, status: 1, dueDate: 1, priority: 1 }
      },
      patch: { priority: 'high' },
      baseFieldRevisions: { priority: 1 },
      fallbackBaseRevision: 1
    });
    expect(mergeOk.outcome).toBe('merged');

    const driver = new InMemoryMobileSqliteDriver();
    const mobile = new MobileOfflinePersistenceService(driver);
    const nowMs = Date.parse('2026-11-17T10:00:00.000Z');
    const entEnd = new Date(nowMs + 30 * 24 * 60 * 60 * 1000).toISOString();
    const lease = {
      leaseId: asBrand('99999999-9999-4999-8999-333333333333'),
      accountId: asBrand(ACC_A),
      orgId: asBrand(ORG_A),
      membershipId: asBrand(MEM_A),
      activationGeneration: 1,
      deviceId: asBrand(DEV_1),
      issuedAt: new Date(nowMs).toISOString(),
      expiresAt: computeOfflineLeaseExpiryIso(nowMs, entEnd),
      entitlementExpiresAt: entEnd,
      authorizationEpoch: 1,
      signatureKeyId: 'mobile-test'
    };

    const noteId = '77777777-7777-4777-8777-bbbbbbbbbbbb';
    const saved = await mobile.saveDraftAndEnqueue({
      accountId: ACC_A,
      orgId: ORG_A,
      deviceId: DEV_1,
      activationGeneration: 1,
      orgLifecycle: 'active',
      lease,
      recordKind: 'project_note',
      recordId: noteId,
      projectId: PROJ_1,
      title: 'Mobile Offline Draft',
      content: 'Survey sketch notes',
      baseRevision: 0,
      nowMs
    });

    await mobile.applyPushOutcomes({
      accountId: ACC_A,
      orgId: ORG_A,
      results: [
        {
          opId: saved.opId,
          status: 'held_revoked',
          rejectionReason: 'Project access revoked on server',
          requiresQuarantine: true
        }
      ]
    });

    expect(await driver.listRecords(ACC_A, ORG_A)).toHaveLength(0);
    expect(await driver.listQuarantine(ACC_A, ORG_A)).toHaveLength(1);
    await expect(
      mobile.retryQuarantinedOpIfPermitted({
        accountId: ACC_A,
        orgId: ORG_A,
        opId: saved.opId,
        activationGeneration: 1,
        orgLifecycle: 'active',
        effectiveProjectAccess: 'view'
      })
    ).rejects.toThrow(/Edit or Full/);
    const mobRetried = await mobile.retryQuarantinedOpIfPermitted({
      accountId: ACC_A,
      orgId: ORG_A,
      opId: saved.opId,
      activationGeneration: 1,
      orgLifecycle: 'active',
      effectiveProjectAccess: 'edit'
    });
    expect(mobRetried.requeued).toBe(true);
    expect(await driver.listQuarantine(ACC_A, ORG_A)).toHaveLength(0);
    expect(computePayloadDigest({ a: 1, b: 2 })).toBe(computePayloadDigest({ b: 2, a: 1 }));
  });
});
