import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { DESKTOP_IPC_CHANNELS } from '@cwos/desktop-contracts';
import { asBrand, computeOfflineLeaseExpiryIso } from '@cwos/domain';
import { signOfflineLeaseBody } from '../../apps/api/src/modules/sync/sync.module';
import { DesktopIpcBroker } from '../../apps/desktop/main/ipc/ipc-broker';
import { EphemeralTestKeyProvider } from '../../apps/desktop/main/auth/key-provider';
import { FileOperationsBroker } from '../../apps/desktop/main/operations/file-operations-broker';
import { LocalSqliteStore } from '../../apps/desktop/main/local-data/sqlite-store';
import { SourceCapabilityRegistry } from '../../apps/desktop/main/source-registry/capability-registry';
import { UtilityWorkerCoordinator } from '../../apps/desktop/main/utility/utility-runner';

const TEMP_ROOTS: string[] = [];

async function makeTempDir(prefix: string): Promise<string> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), prefix));
  TEMP_ROOTS.push(dir);
  return dir;
}

describe('Phase 08 Native — Electron Note Attachment Link, Upload Copy & Non-Destructive Removal', () => {
  afterEach(async () => {
    while (TEMP_ROOTS.length > 0) {
      await fs.rm(TEMP_ROOTS.pop()!, { recursive: true, force: true }).catch(() => undefined);
    }
  });

  it('links an existing file without copying, uploads to an explicit storage destination, and preserves the physical file when removing the attachment', async () => {
    const existingDir = await makeTempDir('cwos-p8-existing-');
    const destDir = await makeTempDir('cwos-p8-dest-');
    const existingFile = path.join(existingDir, 'SiteSurvey.pdf');
    await fs.writeFile(existingFile, 'SURVEY-PDF-BYTES', 'utf8');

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
      leaseId: '66666666-6666-4666-8666-444444444444',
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
    store.upsertProjectAccessSnapshots([
      { projectId, effectiveAccess: 'edit', provenance: 'explicit_direct_grant' }
    ]);

    const worker = new UtilityWorkerCoordinator();
    const registry = new SourceCapabilityRegistry(worker);
    const fileOps = new FileOperationsBroker(registry, store, { utilityWorker: worker });
    const openedPaths: string[] = [];
    const ipc = new DesktopIpcBroker([trustedOrigin], store, registry, fileOps, {
      promptFolderSelection: async () => ({ cancelled: false, folderPath: destDir }),
      promptFilesSelection: async () => ({ cancelled: false, filePaths: [existingFile] }),
      openPathWithOs: async (targetPath) => {
        openedPaths.push(targetPath);
        return { opened: true };
      }
    });

    // 1. Link Existing File in note_attachment scope (no physical copy created)
    const fileSel = (await ipc.dispatch(
      DESKTOP_IPC_CHANNELS.SELECT_SOURCE_FILES,
      { senderOriginUrl: trustedOrigin },
      { contextId: projectId }
    )) as { cancelled: boolean; tickets: Array<{ selectionToken: string }> };
    await ipc.dispatch(
      DESKTOP_IPC_CHANNELS.CONNECT_SOURCE,
      { senderOriginUrl: trustedOrigin },
      {
        selectionToken: fileSel.tickets[0]!.selectionToken,
        contextId: projectId,
        sectionScope: 'note_attachment',
        scopeOwnership: 'organisation'
      }
    );

    const listed = (await ipc.dispatch(
      DESKTOP_IPC_CHANNELS.LIST_SOURCE_ENTRIES,
      { senderOriginUrl: trustedOrigin },
      { contextId: projectId, sectionScope: 'note_attachment' }
    )) as { entries: Array<{ primaryInclusionId: string; sourceIdentityId: string; displayName: string }> };
    expect(listed.entries).toHaveLength(1);
    const linkedEntry = listed.entries[0]!;

    // Verify opening the verified attachment succeeds via openVerifiedSource
    await ipc.dispatch(
      DESKTOP_IPC_CHANNELS.OPEN_VERIFIED_SOURCE,
      { senderOriginUrl: trustedOrigin },
      {
        sourceIdentityId: linkedEntry.sourceIdentityId,
        contextId: projectId
      }
    );
    expect(openedPaths).toEqual([existingFile]);

    // 2. Upload New File to explicit authorised destination folder (real physical copy verified on disk)
    const destSel = (await ipc.dispatch(
      DESKTOP_IPC_CHANNELS.SELECT_SOURCE_FOLDER,
      { senderOriginUrl: trustedOrigin },
      { contextId: projectId }
    )) as { selectionToken: string };
    const destConn = (await ipc.dispatch(
      DESKTOP_IPC_CHANNELS.CONNECT_SOURCE,
      { senderOriginUrl: trustedOrigin },
      {
        selectionToken: destSel.selectionToken,
        contextId: projectId,
        sectionScope: 'note_attachment',
        scopeOwnership: 'organisation'
      }
    )) as { connectionId: string };

    const prepared = (await ipc.dispatch(
      DESKTOP_IPC_CHANNELS.PREPARE_FILE_ACTION,
      { senderOriginUrl: trustedOrigin },
      {
        operation: 'copy',
        sourceIdentityId: linkedEntry.sourceIdentityId,
        destinationConnectionId: destConn.connectionId,
        targetName: 'SiteSurvey_Copy.pdf',
        collisionPolicy: 'keep_both'
      }
    )) as { preparedActionId: string; confirmationId: string };

    const executed = (await ipc.dispatch(
      DESKTOP_IPC_CHANNELS.EXECUTE_FILE_ACTION,
      { senderOriginUrl: trustedOrigin },
      {
        preparedActionId: prepared.preparedActionId,
        confirmationId: prepared.confirmationId
      }
    )) as { state: string };
    expect(executed.state).toBe('confirmed');

    const uploadedContent = await fs.readFile(path.join(destDir, 'SiteSurvey_Copy.pdf'), 'utf8');
    expect(uploadedContent).toBe('SURVEY-PDF-BYTES');

    // 3. Removing Note attachment inclusion NEVER deletes physical source file on disk
    await ipc.dispatch(
      DESKTOP_IPC_CHANNELS.REMOVE_INCLUSION,
      { senderOriginUrl: trustedOrigin },
      {
        inclusionId: linkedEntry.primaryInclusionId,
        contextId: projectId
      }
    );
    const originalStillIntact = await fs.readFile(existingFile, 'utf8');
    expect(originalStillIntact).toBe('SURVEY-PDF-BYTES');

    store.close();
  });
});
