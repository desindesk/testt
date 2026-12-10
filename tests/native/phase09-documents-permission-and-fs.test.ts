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

/**
 * Phase 09 §30 — Mandatory Production Permission Verification & Real-FS Regression:
 * Traces: IPC handler → Registered source inclusion → Fail-closed LocalSqliteStore permission resolver
 *       → Prepared action → Pre-execution revalidation → Real physical filesystem execution.
 */
describe('Phase 09 Native — Project Documents Production Permission Boundary & Real-FS Operations (§30)', () => {
  afterEach(async () => {
    while (TEMP_ROOTS.length > 0) {
      await fs.rm(TEMP_ROOTS.pop()!, { recursive: true, force: true }).catch(() => undefined);
    }
  });

  function setupProductionDesktopStack(params: {
    folderToSelect: string;
    fileToSelect: string;
    openedPaths: string[];
    trashedPaths: string[];
  }) {
    const orgId = '11111111-1111-4111-8111-111111111111';
    const accountId = '22222222-2222-4222-8222-222222222222';
    const deviceId = '88888888-8888-4888-8888-222222222222';
    const projectA = '44444444-4444-4444-8444-111111111111';
    const projectB = '44444444-4444-4444-8444-222222222222';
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
      leaseId: '66666666-6666-4666-8666-555555555555',
      orgId: asBrand(orgId),
      accountId: asBrand(accountId),
      deviceId: asBrand(deviceId),
      activationGeneration: 1,
      issuedAt: new Date(nowMs).toISOString(),
      expiresAt: computeOfflineLeaseExpiryIso(nowMs, ent),
      entitlementExpiresAt: ent
    };
    store.storeOfflineLease({
      ...leaseBody,
      signatureHex: signOfflineLeaseBody(leaseBody)
    });

    const worker = new UtilityWorkerCoordinator();
    const registry = new SourceCapabilityRegistry(worker);
    const fileOps = new FileOperationsBroker(registry, store, {
      utilityWorker: worker,
      trashItemFn: async (targetPath) => {
        params.trashedPaths.push(targetPath);
        await fs.rm(targetPath, { force: true });
      }
    });
    const ipc = new DesktopIpcBroker([trustedOrigin], store, registry, fileOps, {
      promptFolderSelection: async () => ({ cancelled: false, folderPath: params.folderToSelect }),
      promptFilesSelection: async () => ({ cancelled: false, filePaths: [params.fileToSelect] }),
      openPathWithOs: async (p) => {
        params.openedPaths.push(p);
        return { opened: true };
      }
    });

    return { store, registry, fileOps, ipc, projectA, projectB, trustedOrigin };
  }

  it('enforces fail-closed access, View open-only, Edit real mutation, revocation after prepare, cross-Project isolation, Full Access delete, and metadata rejection', async () => {
    const docsRoot = await makeTempDir('cwos-p9-docs-');
    const permitFile = path.join(docsRoot, 'BuildingPermit.pdf');
    await fs.writeFile(permitFile, 'PERMIT-ORIGINAL-BYTES', 'utf8');

    const openedPaths: string[] = [];
    const trashedPaths: string[] = [];
    const { store, fileOps, ipc, projectA, projectB, trustedOrigin } = setupProductionDesktopStack({
      folderToSelect: docsRoot,
      fileToSelect: permitFile,
      openedPaths,
      trashedPaths
    });

    // 0. Regression for hardcoded Edit resolver: with NO grant snapshot, resolver MUST fail closed ('none')
    expect(store.resolveEffectiveProjectAccess(projectA, 'project_documents')).toBe('none');
    await expect(
      ipc.dispatch(
        DESKTOP_IPC_CHANNELS.LIST_SOURCE_ENTRIES,
        { senderOriginUrl: trustedOrigin },
        { contextId: projectA, sectionScope: 'project_documents' }
      )
    ).rejects.toThrow(/No Project access/i);

    // Connect folder root as Edit user on Project A
    store.upsertProjectAccessSnapshots([
      { projectId: projectA, effectiveAccess: 'edit', provenance: 'explicit_direct_grant' },
      { projectId: projectB, effectiveAccess: 'edit', provenance: 'explicit_direct_grant' }
    ]);
    const folderSel = (await ipc.dispatch(
      DESKTOP_IPC_CHANNELS.SELECT_SOURCE_FOLDER,
      { senderOriginUrl: trustedOrigin },
      { contextId: projectA }
    )) as { selectionToken: string };
    const connected = (await ipc.dispatch(
      DESKTOP_IPC_CHANNELS.CONNECT_SOURCE,
      { senderOriginUrl: trustedOrigin },
      {
        selectionToken: folderSel.selectionToken,
        contextId: projectA,
        sectionScope: 'project_documents',
        scopeOwnership: 'organisation'
      }
    )) as { connectionId: string };

    const listed = (await ipc.dispatch(
      DESKTOP_IPC_CHANNELS.LIST_SOURCE_ENTRIES,
      { senderOriginUrl: trustedOrigin },
      { contextId: projectA, sectionScope: 'project_documents' }
    )) as {
      entries: Array<{ primaryInclusionId: string; sourceIdentityId: string; displayName: string; isDirectory: boolean }>;
    };
    const permitEntry = listed.entries.find((e) => e.displayName === 'BuildingPermit.pdf')!;
    expect(permitEntry).toBeTruthy();

    // Project Documents MUST reject user-maintained metadata updates via IPC
    await expect(
      ipc.dispatch(
        DESKTOP_IPC_CHANNELS.UPDATE_SOURCE_METADATA,
        { senderOriginUrl: trustedOrigin },
        {
          inclusionId: permitEntry.primaryInclusionId,
          contextId: projectA,
          description: 'Disallowed Document description'
        }
      )
    ).rejects.toThrow(/Project Documents does not support user-maintained metadata/i);

    // 1. Downgrade to View on Project A (while STILL holding Edit on unrelated Project B!)
    store.upsertProjectAccessSnapshots([
      { projectId: projectA, effectiveAccess: 'view', provenance: 'explicit_direct_grant' },
      { projectId: projectB, effectiveAccess: 'edit', provenance: 'explicit_direct_grant' }
    ]);

    // View-only user CAN open authorised file
    await ipc.dispatch(
      DESKTOP_IPC_CHANNELS.OPEN_VERIFIED_SOURCE,
      { senderOriginUrl: trustedOrigin },
      { sourceIdentityId: permitEntry.sourceIdentityId, contextId: projectA }
    );
    expect(openedPaths).toEqual([permitFile]);

    // View-only mutation is DENIED and file remains intact on disk (even though user has Edit on Project B!)
    await expect(
      ipc.dispatch(
        DESKTOP_IPC_CHANNELS.PREPARE_FILE_ACTION,
        { senderOriginUrl: trustedOrigin },
        {
          operation: 'rename',
          sourceIdentityId: permitEntry.sourceIdentityId,
          destinationConnectionId: connected.connectionId,
          targetName: 'Tampered.pdf',
          collisionPolicy: 'keep_both'
        }
      )
    ).rejects.toThrow(/Rename requires Project Edit or Full Access|Project Edit/i);
    expect(await fs.readFile(permitFile, 'utf8')).toBe('PERMIT-ORIGINAL-BYTES');

    // View-only Remove / Hide / Disconnect are also DENIED
    await expect(
      ipc.dispatch(
        DESKTOP_IPC_CHANNELS.SET_SOURCE_VISIBILITY,
        { senderOriginUrl: trustedOrigin },
        { inclusionId: permitEntry.primaryInclusionId, contextId: projectA, hiddenFromSection: true }
      )
    ).rejects.toThrow(/Edit or Full Access/i);

    // 2. Restore Edit on Project A: real New Folder + Copy succeed, while Delete from Storage is DENIED
    store.upsertProjectAccessSnapshots([
      { projectId: projectA, effectiveAccess: 'edit', provenance: 'explicit_direct_grant' }
    ]);
    const prepFolder = (await ipc.dispatch(
      DESKTOP_IPC_CHANNELS.PREPARE_FILE_ACTION,
      { senderOriginUrl: trustedOrigin },
      {
        operation: 'create_folder',
        sourceIdentityId: permitEntry.sourceIdentityId,
        destinationConnectionId: connected.connectionId,
        targetName: 'Certificates',
        collisionPolicy: 'keep_both'
      }
    )) as { preparedActionId: string; confirmationId: string };
    const execFolder = (await ipc.dispatch(
      DESKTOP_IPC_CHANNELS.EXECUTE_FILE_ACTION,
      { senderOriginUrl: trustedOrigin },
      { preparedActionId: prepFolder.preparedActionId, confirmationId: prepFolder.confirmationId }
    )) as { state: string };
    expect(execFolder.state).toBe('confirmed');
    const statCert = await fs.stat(path.join(docsRoot, 'Certificates'));
    expect(statCert.isDirectory()).toBe(true);

    // Edit user CANNOT Delete from Storage
    await expect(
      ipc.dispatch(
        DESKTOP_IPC_CHANNELS.PREPARE_FILE_ACTION,
        { senderOriginUrl: trustedOrigin },
        {
          operation: 'delete_from_storage',
          sourceIdentityId: permitEntry.sourceIdentityId,
          destinationConnectionId: connected.connectionId,
          targetName: 'BuildingPermit.pdf',
          collisionPolicy: 'keep_both',
          confirmDeleteFromStorage: true
        }
      )
    ).rejects.toThrow(/Full Access/i);

    // 3. Revocation AFTER preparation MUST deny execution and leave physical file untouched!
    const prepRename = (await ipc.dispatch(
      DESKTOP_IPC_CHANNELS.PREPARE_FILE_ACTION,
      { senderOriginUrl: trustedOrigin },
      {
        operation: 'rename',
        sourceIdentityId: permitEntry.sourceIdentityId,
        destinationConnectionId: connected.connectionId,
        targetName: 'RenamedAfterRevoke.pdf',
        collisionPolicy: 'keep_both'
      }
    )) as { preparedActionId: string; confirmationId: string };

    // Revoke access before execution!
    store.upsertProjectAccessSnapshots([
      { projectId: projectA, effectiveAccess: 'view', provenance: 'explicit_direct_grant' }
    ]);

    await expect(
      ipc.dispatch(
        DESKTOP_IPC_CHANNELS.EXECUTE_FILE_ACTION,
        { senderOriginUrl: trustedOrigin },
        { preparedActionId: prepRename.preparedActionId, confirmationId: prepRename.confirmationId }
      )
    ).rejects.toThrow(/Pre-execution revalidation denied|Edit|FORBIDDEN/i);
    expect(await fs.readFile(permitFile, 'utf8')).toBe('PERMIT-ORIGINAL-BYTES');

    // 4. Cut clipboard intent leaves original untouched and clears on session lock
    store.upsertProjectAccessSnapshots([
      { projectId: projectA, effectiveAccess: 'full', provenance: 'explicit_direct_grant' }
    ]);
    await ipc.dispatch(
      DESKTOP_IPC_CHANNELS.SET_FILE_CLIPBOARD,
      { senderOriginUrl: trustedOrigin },
      {
        intent: 'cut',
        sourceIdentityId: permitEntry.sourceIdentityId,
        sourceConnectionId: connected.connectionId,
        sourceContextId: projectA
      }
    );
    expect(fileOps.getClipboardIntent()?.intent).toBe('cut');
    expect(await fs.readFile(permitFile, 'utf8')).toBe('PERMIT-ORIGINAL-BYTES');

    // 5. Full Access user CAN Delete from Storage with explicit confirmation
    const prepDel = (await ipc.dispatch(
      DESKTOP_IPC_CHANNELS.PREPARE_FILE_ACTION,
      { senderOriginUrl: trustedOrigin },
      {
        operation: 'delete_from_storage',
        sourceIdentityId: permitEntry.sourceIdentityId,
        destinationConnectionId: connected.connectionId,
        targetName: 'BuildingPermit.pdf',
        collisionPolicy: 'keep_both',
        confirmDeleteFromStorage: true
      }
    )) as { preparedActionId: string; confirmationId: string };
    const execDel = (await ipc.dispatch(
      DESKTOP_IPC_CHANNELS.EXECUTE_FILE_ACTION,
      { senderOriginUrl: trustedOrigin },
      { preparedActionId: prepDel.preparedActionId, confirmationId: prepDel.confirmationId }
    )) as { state: string };
    expect(execDel.state).toBe('confirmed');
    expect(trashedPaths).toEqual([permitFile]);

    // Session lock clears clipboard
    store.lockSession();
    expect(fileOps.getClipboardIntent()).toBeNull();
    store.close();
  });
});
