import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { DESKTOP_IPC_CHANNELS } from '@cwos/desktop-contracts';
import { asBrand, computeOfflineLeaseExpiryIso } from '@cwos/domain';
import { signOfflineLeaseBody } from '../../apps/api/src/modules/sync/sync.module';
import {
  DesktopIpcBroker,
  EphemeralTestKeyProvider,
  FileOperationsBroker,
  LocalSqliteStore,
  SourceCapabilityRegistry,
  UtilityWorkerCoordinator
} from '../../apps/desktop/main/index';

const TEMP_ROOTS: string[] = [];

async function makeTempDir(prefix: string): Promise<string> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), prefix));
  TEMP_ROOTS.push(dir);
  return dir;
}

describe('Phase 07 Native — Work Space IPC Metadata, Nested Folder Creation, Conflict Merge & Show In Folder', () => {
  afterEach(async () => {
    while (TEMP_ROOTS.length > 0) {
      await fs.rm(TEMP_ROOTS.pop()!, { recursive: true, force: true }).catch(() => undefined);
    }
  });

  it('isolates native Project pins by account and protects writes in a restricted workspace', () => {
    const store = new LocalSqliteStore(':memory:', new EphemeralTestKeyProvider());
    const session = {
      accountId: 'account-a', orgId: 'org-a', deviceId: 'device-a',
      activationGeneration: 1, orgLifecycle: 'active' as const, knownRevoked: false
    };
    try {
      store.unlockSession(session);
      store.setNativeProjectPin('file-a', 'project-a');
      store.setNativeProjectPin('file-a', 'project-a');
      expect(store.listNativeProjectPins()).toMatchObject([{ targetId: 'file-a', projectId: 'project-a' }]);
      store.unlockSession({ ...session, accountId: 'account-b' });
      expect(store.listNativeProjectPins()).toEqual([]);
      store.unlockSession({ ...session, orgId: 'org-b' });
      expect(store.listNativeProjectPins()).toEqual([]);
      store.unlockSession({ ...session, orgLifecycle: 'restricted' });
      expect(() => store.setNativeProjectPin('file-a', null)).toThrow('Cannot change pins');
      expect(store.listNativeProjectPins()).toHaveLength(1);
      store.unlockSession(session);
      store.setNativeProjectPin('file-a', null);
      expect(store.listNativeProjectPins()).toEqual([]);
    } finally {
      store.close();
    }
  });

  it('creates child folders in real subfolders, persists Work Space metadata offline without touching files, detects conflicts, and gates Show in Folder', async () => {
    const wsRoot = await makeTempDir('cwos-p7-ws-');
    const subDir = path.join(wsRoot, '01 Drawings');
    await fs.mkdir(subDir, { recursive: true });
    const cadFile = path.join(subDir, 'FloorPlan.dwg');
    await fs.writeFile(cadFile, 'DWG-BYTES-ORIGIN', 'utf8');

    const orgId = '11111111-1111-4111-8111-111111111111';
    const accountId = '22222222-2222-4222-8222-111111111111';
    const deviceId = '88888888-8888-4888-8888-111111111111';
    const projectId = '44444444-4444-4444-8444-111111111111';
    const trustedOrigin = 'file:///app/web/dist/index.html';

    const store = new LocalSqliteStore(':memory:', new EphemeralTestKeyProvider());
    store.unlockSession({
      accountId,
      orgId,
      deviceId,
      activationGeneration: 1,
      orgLifecycle: 'active',
      knownRevoked: false,
      role: 'member'
    });
    const nowMs = Date.now();
    const ent = new Date(nowMs + 30 * 86_400_000).toISOString();
    const leaseBody = {
      leaseId: '66666666-6666-4666-8666-333333333333',
      orgId: asBrand(orgId),
      accountId: asBrand(accountId),
      deviceId: asBrand(deviceId),
      activationGeneration: 1,
      issuedAt: new Date(nowMs).toISOString(),
      expiresAt: computeOfflineLeaseExpiryIso(nowMs, ent),
      entitlementExpiresAt: ent
    };
    store.storeOfflineLease({ ...leaseBody, signatureHex: signOfflineLeaseBody(leaseBody) });
    store.upsertProjectAccessSnapshots([
      { projectId, effectiveAccess: 'edit', provenance: 'explicit_direct_grant' }
    ]);

    const shownPaths: string[] = [];
    const coordinator = new UtilityWorkerCoordinator();
    const registry = new SourceCapabilityRegistry(coordinator);
    const brokerOps = new FileOperationsBroker(registry, store, { utilityWorker: coordinator });
    const ipc = new DesktopIpcBroker([trustedOrigin], store, registry, brokerOps, {
      promptFolderSelection: async () => ({ cancelled: false, folderPath: wsRoot }),
      openPathWithOs: async () => ({ opened: true }),
      showItemInFolder: async (p) => {
        shownPaths.push(p);
        return { shown: true };
      }
    });

    const ticket = (await ipc.dispatch(
      DESKTOP_IPC_CHANNELS.SELECT_SOURCE_FOLDER,
      { senderOriginUrl: trustedOrigin },
      { contextId: projectId }
    )) as { selectionToken: string };

    const connected = (await ipc.dispatch(
      DESKTOP_IPC_CHANNELS.CONNECT_SOURCE,
      { senderOriginUrl: trustedOrigin },
      { selectionToken: ticket.selectionToken, contextId: projectId, sectionScope: 'work_space' }
    )) as { connectionId: string };

    // Verify LIST_SOURCE_CONNECTIONS returns connection cleanly
    const conns = (await ipc.dispatch(
      DESKTOP_IPC_CHANNELS.LIST_SOURCE_CONNECTIONS,
      { senderOriginUrl: trustedOrigin },
      { contextId: projectId, sectionScope: 'work_space' }
    )) as { connections: Array<{ connectionId: string; isFolderRoot: boolean }> };
    expect(conns.connections).toHaveLength(1);
    expect(conns.connections[0]!.isFolderRoot).toBe(true);

    // Inspect discovered entries
    const listed = (await ipc.dispatch(
      DESKTOP_IPC_CHANNELS.LIST_SOURCE_ENTRIES,
      { senderOriginUrl: trustedOrigin },
      { contextId: projectId, sectionScope: 'work_space' }
    )) as {
      entries: Array<{
        primaryInclusionId: string;
        sourceIdentityId: string;
        displayName: string;
        isDirectory: boolean;
        parentRelativePath?: string;
        detectedApplication?: string;
      }>;
    };
    const subEntry = listed.entries.find((e) => e.displayName === '01 Drawings' && e.isDirectory)!;
    const dwgEntry = listed.entries.find((e) => e.displayName === 'FloorPlan.dwg')!;
    expect(dwgEntry.parentRelativePath).toBe('01 Drawings');
    expect(dwgEntry.detectedApplication).toBe('AutoCAD');

    // Create child folder directly inside subEntry ('01 Drawings') using folder identity
    const prepChildFolder = (await ipc.dispatch(
      DESKTOP_IPC_CHANNELS.PREPARE_FILE_ACTION,
      { senderOriginUrl: trustedOrigin },
      {
        operation: 'create_folder',
        sourceIdentityId: subEntry.sourceIdentityId,
        destinationConnectionId: connected.connectionId,
        targetName: '02 Archive',
        collisionPolicy: 'keep_both'
      }
    )) as { preparedActionId: string; confirmationId: string };
    await ipc.dispatch(
      DESKTOP_IPC_CHANNELS.EXECUTE_FILE_ACTION,
      { senderOriginUrl: trustedOrigin },
      prepChildFolder
    );
    const childExists = await fs
      .stat(path.join(subDir, '02 Archive'))
      .then((s) => s.isDirectory())
      .catch(() => false);
    expect(childExists).toBe(true);

    // Update Work Space metadata cleanly; verify physical file untouched & metadata survives external verified rename!
    const meta1 = (await ipc.dispatch(
      DESKTOP_IPC_CHANNELS.UPDATE_SOURCE_METADATA,
      { senderOriginUrl: trustedOrigin },
      {
        inclusionId: dwgEntry.primaryInclusionId,
        contextId: projectId,
        description: 'Issued for Tender',
        stage: 'Technical Design',
        progress: 'In Progress',
        referenceNumber: 'AR-202'
      }
    )) as { rowRevision: number; fieldRevisions: Record<string, number> };
    expect(meta1.fieldRevisions.description).toBe(2);
    expect(await fs.readFile(cadFile, 'utf8')).toBe('DWG-BYTES-ORIGIN');

    // Stale edit to description MUST reject with CONFLICT
    await expect(
      ipc.dispatch(
        DESKTOP_IPC_CHANNELS.UPDATE_SOURCE_METADATA,
        { senderOriginUrl: trustedOrigin },
        {
          inclusionId: dwgEntry.primaryInclusionId,
          contextId: projectId,
          description: 'Conflicting edit',
          expectedRevision: meta1.rowRevision,
          baseFieldRevisions: { description: 1 }
        }
      )
    ).rejects.toThrow(/conflict/i);

    // Independent update to referenceNumber using current ref revision succeeds & merges safely!
    const meta2 = (await ipc.dispatch(
      DESKTOP_IPC_CHANNELS.UPDATE_SOURCE_METADATA,
      { senderOriginUrl: trustedOrigin },
      {
        inclusionId: dwgEntry.primaryInclusionId,
        contextId: projectId,
        referenceNumber: 'AR-202-REV2',
        expectedRevision: meta1.rowRevision,
        baseFieldRevisions: { referenceNumber: meta1.fieldRevisions.referenceNumber! }
      }
    )) as { fieldRevisions: Record<string, number> };
    expect(meta2.fieldRevisions.description).toBe(2);

    // External OS rename preserves same sourceIdentityId AND Work Space metadata!
    const renamedFile = path.join(subDir, 'FloorPlan-Issued.dwg');
    await fs.rename(cadFile, renamedFile);
    await ipc.dispatch(
      DESKTOP_IPC_CHANNELS.OBSERVE_SOURCE,
      { senderOriginUrl: trustedOrigin },
      { connectionId: connected.connectionId }
    );
    const afterRenameList = (await ipc.dispatch(
      DESKTOP_IPC_CHANNELS.LIST_SOURCE_ENTRIES,
      { senderOriginUrl: trustedOrigin },
      { contextId: projectId, sectionScope: 'work_space' }
    )) as { entries: Array<{ sourceIdentityId: string; displayName: string; description?: string | null; referenceNumber?: string | null }> };
    const renamedRow = afterRenameList.entries.find((e) => e.sourceIdentityId === dwgEntry.sourceIdentityId);
    expect(renamedRow?.displayName).toBe('FloorPlan-Issued.dwg');
    expect(renamedRow?.description).toBe('Issued for Tender');
    expect(renamedRow?.referenceNumber).toBe('AR-202-REV2');

    // View user can Show in Folder, but CANNOT edit Work Space metadata!
    store.upsertProjectAccessSnapshots([
      { projectId, effectiveAccess: 'view', provenance: 'explicit_direct_grant' }
    ]);
    await expect(
      ipc.dispatch(
        DESKTOP_IPC_CHANNELS.UPDATE_SOURCE_METADATA,
        { senderOriginUrl: trustedOrigin },
        { inclusionId: dwgEntry.primaryInclusionId, contextId: projectId, description: 'Blocked' }
      )
    ).rejects.toThrow(/Edit access is needed/i);

    const showRes = (await ipc.dispatch(
      DESKTOP_IPC_CHANNELS.SHOW_IN_FOLDER,
      { senderOriginUrl: trustedOrigin },
      { sourceIdentityId: dwgEntry.sourceIdentityId, contextId: projectId }
    )) as { shown: boolean };
    expect(showRes.shown).toBe(true);
    expect(shownPaths).toEqual([renamedFile]);

    store.close();
  });
});
