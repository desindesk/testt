import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { asBrand, computeOfflineLeaseExpiryIso } from '@cwos/domain';
import {
  EphemeralTestKeyProvider,
  LocalSqliteStore,
  SafeStorageKeyProvider,
  assertDeviceLocalDbPath
} from '../../apps/desktop/main/index';

const ACC_A = '22222222-2222-4222-8222-111111111111';
const ORG_A = '11111111-1111-4111-8111-111111111111';
const DEV_1 = '88888888-8888-4888-8888-111111111111';
const PROJ_1 = '44444444-4444-4444-8444-111111111111';

describe('Local SQLite Encryption, Crash Safety & SEC-OFF-01 Lease Enforcement', () => {
  it('refuses NAS/SMB paths for SQLite and refuses plaintext downgrade when safeStorage unavailable', async () => {
    expect(() => assertDeviceLocalDbPath('\\\\studio-nas\\shared\\cwos.sqlite')).toThrow(
      /cannot be placed on NAS/
    );
    expect(() => assertDeviceLocalDbPath('//fileserver/share/db.sqlite')).toThrow();

    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'cwos-keyfail-'));
    const unavailableKeyProvider = new SafeStorageKeyProvider(tmpDir, {
      isEncryptionAvailable: () => false,
      encryptString: () => Buffer.alloc(0),
      decryptString: () => ''
    });

    const dbPath = path.join(tmpDir, 'device.sqlite');
    const store = new LocalSqliteStore(dbPath, unavailableKeyProvider);
    expect(() =>
      store.unlockSession({
        accountId: ACC_A,
        orgId: ORG_A,
        deviceId: DEV_1,
        activationGeneration: 1,
        orgLifecycle: 'active',
        knownRevoked: false
      })
    ).toThrow(/refusing unencrypted local database downgrade/);

    store.close();
    await fs.rm(tmpDir, { recursive: true, force: true });
  });

  it('commits atomically, rolls back completely on simulated crash, encrypts on disk, and quarantines on revocation', async () => {
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'cwos-sqlite-tx-'));
    const dbPath = path.join(tmpDir, 'device.sqlite');
    const keyProvider = new EphemeralTestKeyProvider();
    const store = new LocalSqliteStore(dbPath, keyProvider);

    store.unlockSession({
      accountId: ACC_A,
      orgId: ORG_A,
      deviceId: DEV_1,
      activationGeneration: 1,
      orgLifecycle: 'active',
      knownRevoked: false
    });

    const nowMs = Date.parse('2026-11-17T10:00:00.000Z');
    const entitlementEnd = '2026-12-17T10:00:00.000Z';
    store.storeOfflineLease(
      {
        leaseId: asBrand('99999999-9999-4999-8999-111111111111'),
        accountId: asBrand(ACC_A),
        orgId: asBrand(ORG_A),
        membershipId: asBrand('33333333-3333-4333-8333-111111111111'),
        activationGeneration: 1,
        deviceId: asBrand(DEV_1),
        issuedAt: new Date(nowMs).toISOString(),
        expiresAt: computeOfflineLeaseExpiryIso(nowMs, entitlementEnd),
        entitlementExpiresAt: entitlementEnd,
        authorizationEpoch: 1,
        signatureKeyId: 'test'
      },
      nowMs
    );

    // 1. Simulated crash mid-transaction rolls back both record and pending operation
    const crashedNoteId = '77777777-7777-4777-8777-111111111111';
    expect(() =>
      store.saveDraftAndEnqueueOp(
        {
          recordKind: 'project_note',
          recordId: crashedNoteId,
          orgId: ORG_A,
          projectId: PROJ_1,
          title: 'Secret Crashed Draft',
          content: 'Should not survive rollback',
          baseRevision: 0,
          dependsOn: []
        },
        {
          nowMs,
          beforeCommitHook: () => {
            throw new Error('Simulated power loss before SQLite COMMIT');
          }
        }
      )
    ).toThrow(/Simulated power loss/);

    expect(store.listRecords()).toHaveLength(0);
    expect(store.listPendingOperations()).toHaveLength(0);

    // 2. Successful commit writes record + draft + op atomically, and raw SQLite file has ZERO plaintext
    const noteId = '77777777-7777-4777-8777-222222222222';
    const secretTitle = 'Confidential Site Strategy 9981';
    const committed = store.saveDraftAndEnqueueOp(
      {
        recordKind: 'project_note',
        recordId: noteId,
        orgId: ORG_A,
        projectId: PROJ_1,
        title: secretTitle,
        content: 'Encrypted body payload XYZ',
        baseRevision: 0,
        dependsOn: []
      },
      { nowMs }
    );

    expect(store.listRecords()).toHaveLength(1);
    expect(store.listPendingOperations()).toHaveLength(1);

    const rawDbBytes = await fs.readFile(dbPath);
    expect(rawDbBytes.toString('utf8')).not.toContain(secretTitle);
    expect(rawDbBytes.toString('utf8')).not.toContain('Encrypted body payload XYZ');

    // 3. Crash while op is 'sending' preserves exact same opId upon restart/unlock
    store.markOperationsSending([committed.opId]);
    expect(store.listPendingOperations()).toHaveLength(0);
    store.unlockSession({
      accountId: ACC_A,
      orgId: ORG_A,
      deviceId: DEV_1,
      activationGeneration: 1,
      orgLifecycle: 'active',
      knownRevoked: false
    });
    const recoveredOps = store.listPendingOperations();
    expect(recoveredOps).toHaveLength(1);
    expect(recoveredOps[0]!.opId).toBe(committed.opId);

    // 4. Clock rollback fails closed, and 14-day offline lease expiration blocks offline writes
    const rollbackCheck = store.evaluateCurrentOfflineLease(nowMs - 60 * 60 * 1000);
    expect(rollbackCheck.status.valid).toBe(false);
    if (!rollbackCheck.status.valid) {
      expect(rollbackCheck.status.reason).toBe('CLOCK_ROLLBACK_DETECTED');
    }

    const day15Ms = nowMs + 15 * 24 * 60 * 60 * 1000;
    expect(() =>
      store.saveDraftAndEnqueueOp(
        {
          recordKind: 'project_note',
          recordId: '77777777-7777-4777-8777-333333333333',
          orgId: ORG_A,
          projectId: PROJ_1,
          title: 'Expired Lease Write',
          content: '',
          baseRevision: 0,
          dependsOn: []
        },
        { nowMs: day15Ms }
      )
    ).toThrow(/OFFLINE_LEASE_EXPIRED/);

    // 5. Known revocation redaction directive strips UI record & moves pending op to encrypted quarantine
    store.applyRedactionDirective('project_note', noteId, 'project_access_revoked');
    expect(store.listRecords()).toHaveLength(0);
    const quarantine = store.getQuarantinedWorkSummary();
    expect(quarantine.count).toBe(1);
    expect(quarantine.items[0]!.opId).toBe(committed.opId);

    // 6. Signout locks local workspace
    store.lockSession();
    expect(() => store.listRecords()).toThrow(/locked/);

    store.close();
    await fs.rm(tmpDir, { recursive: true, force: true });
  });
});
