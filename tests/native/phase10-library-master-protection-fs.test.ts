import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { DESKTOP_IPC_CHANNELS } from '@cwos/desktop-contracts';
import { asBrand, computeOfflineLeaseExpiryIso } from '@cwos/domain';
import { signOfflineLeaseBody } from '../../apps/api/src/modules/sync/sync.module';
import { EphemeralTestKeyProvider } from '../../apps/desktop/main/auth/key-provider';
import { DesktopIpcBroker } from '../../apps/desktop/main/ipc/ipc-broker';
import { LocalSqliteStore } from '../../apps/desktop/main/local-data/sqlite-store';
import { FileOperationsBroker } from '../../apps/desktop/main/operations/file-operations-broker';
import { SourceCapabilityRegistry } from '../../apps/desktop/main/source-registry/capability-registry';
import { UtilityWorkerCoordinator } from '../../apps/desktop/main/utility/utility-runner';

const TEMP_ROOTS: string[] = [];

async function makeTempDir(prefix: string): Promise<string> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), prefix));
  TEMP_ROOTS.push(dir);
  return dir;
}

describe('Phase 10 Native — Organisation Library Master Protection, Copy-First to Project & Cross-Project Restrictions', () => {
  afterEach(async () => {
    while (TEMP_ROOTS.length > 0) {
      await fs.rm(TEMP_ROOTS.pop()!, { recursive: true, force: true }).catch(() => undefined);
    }
  });

  it('blocks Member mutations on Org Library masters, permits Copy-First to Project Library, and blocks Project Library -> Org Library / cross-Project Library', async () => {
    const orgLibRoot = await makeTempDir('cwos-p10-orglib-');
    const projALibRoot = await makeTempDir('cwos-p10-projalib-');
    const projBLibRoot = await makeTempDir('cwos-p10-projblib-');
    const readingRoot = await makeTempDir('cwos-p10-reading-');
    const masterFile = path.join(orgLibRoot, 'StandardDetail.dwg');
    await fs.writeFile(masterFile, 'MASTER-DETAIL-BYTES', 'utf8');

    const orgId = '11111111-1111-4111-8111-111111111111';
    const accountId = '22222222-2222-4222-8222-333333333333';
    const deviceId = '88888888-8888-4888-8888-333333333333';
    const projectA = '44444444-4444-4444-8444-111111111111';
    const projectB = '44444444-4444-4444-8444-222222222222';
    const trustedOrigin = 'file:///app/web/dist/index.html';

    const store = new LocalSqliteStore(':memory:', new EphemeralTestKeyProvider());
    const nowMs = Date.now();
    const ent = new Date(nowMs + 30 * 86_400_000).toISOString();
    const leaseBody = {
      leaseId: '66666666-6666-4666-8666-666666666666',
      orgId: asBrand(orgId),
      accountId: asBrand(accountId),
      deviceId: asBrand(deviceId),
      activationGeneration: 1,
      issuedAt: new Date(nowMs).toISOString(),
      expiresAt: computeOfflineLeaseExpiryIso(nowMs, ent),
      entitlementExpiresAt: ent
    };

    // Start as Admin to connect Org Library root & Project Library roots
    store.unlockSession({
      accountId,
      orgId,
      deviceId,
      activationGeneration: 1,
      orgLifecycle: 'active',
      knownRevoked: false,
      role: 'admin'
    });
    store.storeOfflineLease({ ...leaseBody, signatureHex: signOfflineLeaseBody(leaseBody) });
    store.upsertProjectAccessSnapshots([
      { projectId: projectA, effectiveAccess: 'edit', provenance: 'explicit_direct_grant' },
      { projectId: projectB, effectiveAccess: 'edit', provenance: 'explicit_direct_grant' }
    ]);

    let nextFolderToSelect = orgLibRoot;
    const openedPaths: string[] = [];
    const openMaster = async () => ipc.dispatch(DESKTOP_IPC_CHANNELS.OPEN_VERIFIED_SOURCE, { senderOriginUrl: trustedOrigin }, { sourceIdentityId: masterEntry.sourceIdentityId, contextId: orgId });
    const worker = new UtilityWorkerCoordinator();
    const registry = new SourceCapabilityRegistry(worker);
    const fileOps = new FileOperationsBroker(registry, store, { utilityWorker: worker });
    const ipc = new DesktopIpcBroker([trustedOrigin], store, registry, fileOps, {
      promptFolderSelection: async () => ({ cancelled: false, folderPath: nextFolderToSelect }),
      openPathWithOs: async (opened) => { openedPaths.push(opened); return { opened: true }; },
      readingFolder: () => readingRoot
    });

    // Connect Organisation Library root
    const orgSel = (await ipc.dispatch(
      DESKTOP_IPC_CHANNELS.SELECT_SOURCE_FOLDER,
      { senderOriginUrl: trustedOrigin },
      { contextId: orgId }
    )) as { selectionToken: string };
    const orgConn = (await ipc.dispatch(
      DESKTOP_IPC_CHANNELS.CONNECT_SOURCE,
      { senderOriginUrl: trustedOrigin },
      { selectionToken: orgSel.selectionToken, contextId: orgId, sectionScope: 'organisation_library' }
    )) as { connectionId: string };

    // Connect Project A Library root & Project B Library root
    nextFolderToSelect = projALibRoot;
    const projASel = (await ipc.dispatch(
      DESKTOP_IPC_CHANNELS.SELECT_SOURCE_FOLDER,
      { senderOriginUrl: trustedOrigin },
      { contextId: projectA }
    )) as { selectionToken: string };
    const projAConn = (await ipc.dispatch(
      DESKTOP_IPC_CHANNELS.CONNECT_SOURCE,
      { senderOriginUrl: trustedOrigin },
      { selectionToken: projASel.selectionToken, contextId: projectA, sectionScope: 'project_library' }
    )) as { connectionId: string };

    nextFolderToSelect = projBLibRoot;
    const projBSel = (await ipc.dispatch(
      DESKTOP_IPC_CHANNELS.SELECT_SOURCE_FOLDER,
      { senderOriginUrl: trustedOrigin },
      { contextId: projectB }
    )) as { selectionToken: string };
    const projBConn = (await ipc.dispatch(
      DESKTOP_IPC_CHANNELS.CONNECT_SOURCE,
      { senderOriginUrl: trustedOrigin },
      { selectionToken: projBSel.selectionToken, contextId: projectB, sectionScope: 'project_library' }
    )) as { connectionId: string };

    const orgEntries = (await ipc.dispatch(
      DESKTOP_IPC_CHANNELS.LIST_SOURCE_ENTRIES,
      { senderOriginUrl: trustedOrigin },
      { contextId: orgId, sectionScope: 'organisation_library' }
    )) as { entries: Array<{ primaryInclusionId: string; sourceIdentityId: string; displayName: string }> };
    const masterEntry = orgEntries.entries.find((e) => e.displayName === 'StandardDetail.dwg')!;
    expect(masterEntry).toBeTruthy();
    // Who manages the Library opens the real file.
    expect(await openMaster()).toEqual({ opened: true });
    expect(path.dirname(openedPaths[0]!)).toBe(orgLibRoot);

    // Switch session to ordinary Member (who holds Project Edit on Project A & Project B!)
    store.unlockSession({
      accountId,
      orgId,
      deviceId,
      activationGeneration: 1,
      orgLifecycle: 'active',
      knownRevoked: false,
      role: 'member'
    });
    store.storeOfflineLease({ ...leaseBody, signatureHex: signOfflineLeaseBody(leaseBody) });
    store.upsertProjectAccessSnapshots([
      { projectId: projectA, effectiveAccess: 'edit', provenance: 'explicit_direct_grant' },
      { projectId: projectB, effectiveAccess: 'edit', provenance: 'explicit_direct_grant' }
    ]);
    // Everyone else gets a copy that cannot be written, because this computer would let them change the real file.
    expect(await openMaster()).toEqual({ opened: true, readingCopy: true });
    expect(openedPaths[1]).toContain(readingRoot);
    expect(path.basename(openedPaths[1]!)).toBe('StandardDetail.dwg');
    expect(await fs.readFile(openedPaths[1]!)).toEqual(await fs.readFile(openedPaths[0]!));
    expect((await fs.stat(openedPaths[1]!)).mode & 0o222).toBe(0);

    // 1. Ordinary Member CANNOT rename, cut, move, or delete Organisation Library master
    await expect(
      ipc.dispatch(
        DESKTOP_IPC_CHANNELS.PREPARE_FILE_ACTION,
        { senderOriginUrl: trustedOrigin },
        {
          operation: 'rename',
          sourceIdentityId: masterEntry.sourceIdentityId,
          destinationConnectionId: orgConn.connectionId,
          targetName: 'TamperedMaster.dwg',
          collisionPolicy: 'keep_both'
        }
      )
    ).rejects.toThrow(/Admin|Owner|Organisation Library|FORBIDDEN/i);

    await expect(
      ipc.dispatch(
        DESKTOP_IPC_CHANNELS.SET_FILE_CLIPBOARD,
        { senderOriginUrl: trustedOrigin },
        {
          intent: 'cut',
          sourceIdentityId: masterEntry.sourceIdentityId,
          sourceConnectionId: orgConn.connectionId,
          sourceContextId: orgId
        }
      )
    ).rejects.toThrow(/masters cannot be cut\/moved|cannot move it. Edit access is needed/i);

    expect(await fs.readFile(masterFile, 'utf8')).toBe('MASTER-DETAIL-BYTES');

    // 2. Ordinary Member CAN Copy-First from Organisation Library -> Project A Library (real independent copy!)
    const prepCopy = (await ipc.dispatch(
      DESKTOP_IPC_CHANNELS.PREPARE_FILE_ACTION,
      { senderOriginUrl: trustedOrigin },
      {
        operation: 'copy',
        sourceIdentityId: masterEntry.sourceIdentityId,
        destinationConnectionId: projAConn.connectionId,
        targetName: 'StandardDetail.dwg',
        collisionPolicy: 'keep_both'
      }
    )) as { preparedActionId: string; confirmationId: string };
    const execCopy = (await ipc.dispatch(
      DESKTOP_IPC_CHANNELS.EXECUTE_FILE_ACTION,
      { senderOriginUrl: trustedOrigin },
      { preparedActionId: prepCopy.preparedActionId, confirmationId: prepCopy.confirmationId }
    )) as { state: string };
    expect(execCopy.state).toBe('confirmed');
    expect(await fs.readFile(path.join(projALibRoot, 'StandardDetail.dwg'), 'utf8')).toBe('MASTER-DETAIL-BYTES');
    expect(await fs.readFile(masterFile, 'utf8')).toBe('MASTER-DETAIL-BYTES');

    // Observe Project A Library so the copied file is indexed
    await ipc.dispatch(
      DESKTOP_IPC_CHANNELS.OBSERVE_SOURCE,
      { senderOriginUrl: trustedOrigin },
      { connectionId: projAConn.connectionId }
    );
    const projAEntries = (await ipc.dispatch(
      DESKTOP_IPC_CHANNELS.LIST_SOURCE_ENTRIES,
      { senderOriginUrl: trustedOrigin },
      { contextId: projectA, sectionScope: 'project_library' }
    )) as { entries: Array<{ sourceIdentityId: string; displayName: string }> };
    const projACopyEntry = projAEntries.entries.find((e) => e.displayName === 'StandardDetail.dwg')!;
    expect(projACopyEntry).toBeTruthy();

    // 3. Direct Project A Library -> Project B Library copy/move is DENIED
    await expect(
      ipc.dispatch(
        DESKTOP_IPC_CHANNELS.PREPARE_FILE_ACTION,
        { senderOriginUrl: trustedOrigin },
        {
          operation: 'copy',
          sourceIdentityId: projACopyEntry.sourceIdentityId,
          destinationConnectionId: projBConn.connectionId,
          targetName: 'StandardDetail.dwg',
          collisionPolicy: 'keep_both'
        }
      )
    ).rejects.toThrow(/cross-Project Library|not permitted/i);

    // 4. Direct Project A Library -> Organisation Library copy/move is DENIED
    await expect(
      ipc.dispatch(
        DESKTOP_IPC_CHANNELS.PREPARE_FILE_ACTION,
        { senderOriginUrl: trustedOrigin },
        {
          operation: 'copy',
          sourceIdentityId: projACopyEntry.sourceIdentityId,
          destinationConnectionId: orgConn.connectionId,
          targetName: 'StandardDetail_FromProj.dwg',
          collisionPolicy: 'keep_both'
        }
      )
    ).rejects.toThrow(/Project Library to Organisation Library|read-only for ordinary Members|not permitted/i);

    store.close();
  });
});
