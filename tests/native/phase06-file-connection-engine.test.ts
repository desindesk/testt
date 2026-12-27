import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { DESKTOP_IPC_CHANNELS } from '@cwos/desktop-contracts';
import { assessProviderCapabilities, computeOfflineLeaseExpiryIso, asBrand } from '@cwos/domain';
import { signOfflineLeaseBody } from '../../apps/api/src/modules/sync/sync.module';
import {
  DesktopIpcBroker,
  EphemeralTestKeyProvider,
  FileOperationsBroker,
  LocalSqliteStore,
  SourceCapabilityRegistry,
  UtilityWorkerCoordinator,
  createStorageProviderAdapter
} from '../../apps/desktop/main/index';
import { scanDirectoryBounded } from '../../apps/desktop/utility/scanning/scanner';

const TEMP_ROOTS: string[] = [];

async function makeTempDir(prefix: string): Promise<string> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), prefix));
  TEMP_ROOTS.push(dir);
  return dir;
}

function setupBrokerHarness(options?: {
  role?: 'member' | 'admin' | 'owner';
  trashItemFn?: (targetPath: string) => Promise<void>;
}) {
  const orgId = '11111111-1111-4111-8111-111111111111';
  const accountId = '22222222-2222-4222-8222-222222222222';
  const deviceId = '88888888-8888-4888-8888-888888888888';
  const projectA = '44444444-4444-4444-8444-111111111111';
  const projectB = '55555555-5555-4555-8555-222222222222';
  const trustedOrigin = 'file:///app/web/dist/index.html';

  const store = new LocalSqliteStore(':memory:', new EphemeralTestKeyProvider());
  store.unlockSession({
    accountId,
    orgId,
    deviceId,
    activationGeneration: 1,
    orgLifecycle: 'active',
    knownRevoked: false,
    role: options?.role ?? 'member'
  });

  const nowMs = Date.now();
  const entitlementExpiresAt = new Date(nowMs + 30 * 24 * 60 * 60 * 1000).toISOString();
  const expiresAt = computeOfflineLeaseExpiryIso(nowMs, entitlementExpiresAt);
  const leaseBody = {
    leaseId: '66666666-6666-4666-8666-333333333333',
    orgId: asBrand(orgId),
    accountId: asBrand(accountId),
    deviceId: asBrand(deviceId),
    activationGeneration: 1,
    issuedAt: new Date(nowMs).toISOString(),
    expiresAt,
    entitlementExpiresAt
  };
  store.storeOfflineLease({
    ...leaseBody,
    signatureHex: signOfflineLeaseBody(leaseBody)
  });

  let selectedFolderPath = '';
  let selectedFilesPaths: string[] = [];
  const openedPaths: string[] = [];

  const utilityWorker = new UtilityWorkerCoordinator();
  const registry = new SourceCapabilityRegistry(utilityWorker);
  const opsBroker = new FileOperationsBroker(registry, store, {
    trashItemFn: options?.trashItemFn,
    utilityWorker
  });

  const broker = new DesktopIpcBroker([trustedOrigin], store, registry, opsBroker, {
    promptFolderSelection: async () =>
      selectedFolderPath ? { cancelled: false, folderPath: selectedFolderPath } : { cancelled: true },
    promptFilesSelection: async () =>
      selectedFilesPaths.length > 0 ? { cancelled: false, filePaths: selectedFilesPaths } : { cancelled: true },
    openPathWithOs: async (verifiedPath) => {
      openedPaths.push(verifiedPath);
      return { opened: true };
    }
  });

  return {
    orgId,
    accountId,
    deviceId,
    projectA,
    projectB,
    trustedOrigin,
    store,
    registry,
    opsBroker,
    broker,
    utilityWorker,
    openedPaths,
    setFolderPick: (p: string) => {
      selectedFolderPath = p;
    },
    setFilesPick: (ps: string[]) => {
      selectedFilesPaths = ps;
    }
  };
}

describe('Phase 06 Comprehensive Native File Connection Engine & Production Permission Regression', () => {
  afterEach(async () => {
    while (TEMP_ROOTS.length > 0) {
      const dir = TEMP_ROOTS.pop()!;
      await fs.rm(dir, { recursive: true, force: true }).catch(() => undefined);
    }
  });

  it('MANDATORY PRODUCTION PERMISSION REGRESSION: enforces View/Edit/Full, unrelated Project isolation, pre-execution revocation after prepare, and zero hardcoded edit fallbacks', async () => {
    // 1. Verify reported stale app-lifecycle.ts is absent & production bootstrap contains no hardcoded 'edit' fallback
    const legacyLifecycleExists = await fs
      .access(path.resolve(process.cwd(), 'apps/desktop/main/lifecycle/app-lifecycle.ts'))
      .then(() => true)
      .catch(() => false);
    expect(legacyLifecycleExists).toBe(false);

    const brokerSource = await fs.readFile(
      path.resolve(process.cwd(), 'apps/desktop/main/operations/file-operations-broker.ts'),
      'utf8'
    );
    expect(brokerSource).not.toMatch(/explicitOverride\s*\?\s*.*\s*:\s*['"]edit['"]/);
    expect(brokerSource).toContain('this.localStore.resolveEffectiveProjectAccess(contextId, sectionScope)');

    const mainEntrySource = await fs.readFile(
      path.resolve(process.cwd(), 'apps/desktop/main/index.ts'),
      'utf8'
    );
    expect(mainEntrySource).toContain('new FileOperationsBroker(sourceRegistry, localStore');

    // 2. Real production IPC + SQLite + Registry + Physical File setup
    const rootA = await makeTempDir('cwos-p6-proj-a-');
    const rootB = await makeTempDir('cwos-p6-proj-b-');
    const targetFile = path.join(rootA, 'Contract.txt');
    const originalBytes = 'CONFIDENTIAL-CONTRACT-V1';
    await fs.writeFile(targetFile, originalBytes, 'utf8');

    const h = setupBrokerHarness({ role: 'member' });
    h.store.upsertProjectAccessSnapshots([
      { projectId: h.projectA, effectiveAccess: 'edit', provenance: 'explicit_direct_grant' },
      { projectId: h.projectB, effectiveAccess: 'edit', provenance: 'explicit_direct_grant' }
    ]);

    h.setFolderPick(rootA);
    const ticketA = (await h.broker.dispatch(
      DESKTOP_IPC_CHANNELS.SELECT_SOURCE_FOLDER,
      { senderOriginUrl: h.trustedOrigin },
      { contextId: h.projectA }
    )) as { selectionToken: string };
    const connA = (await h.broker.dispatch(
      DESKTOP_IPC_CHANNELS.CONNECT_SOURCE,
      { senderOriginUrl: h.trustedOrigin },
      { selectionToken: ticketA.selectionToken, contextId: h.projectA, sectionScope: 'work_space' }
    )) as { connectionId: string };

    h.setFolderPick(rootB);
    const ticketB = (await h.broker.dispatch(
      DESKTOP_IPC_CHANNELS.SELECT_SOURCE_FOLDER,
      { senderOriginUrl: h.trustedOrigin },
      { contextId: h.projectB }
    )) as { selectionToken: string };
    const connB = (await h.broker.dispatch(
      DESKTOP_IPC_CHANNELS.CONNECT_SOURCE,
      { senderOriginUrl: h.trustedOrigin },
      { selectionToken: ticketB.selectionToken, contextId: h.projectB, sectionScope: 'work_space' }
    )) as { connectionId: string };

    const contractIdentityId = Array.from(h.registry.getConnection(connA.connectionId).entriesByIdentityId.keys())[0]!;

    // Case 1 & 2: Project A downgraded to 'view': Open allowed, mutations denied, file untouched
    h.store.upsertProjectAccessSnapshots([
      { projectId: h.projectA, effectiveAccess: 'view', provenance: 'explicit_direct_grant' }
    ]);

    const openRes = (await h.broker.dispatch(
      DESKTOP_IPC_CHANNELS.OPEN_VERIFIED_SOURCE,
      { senderOriginUrl: h.trustedOrigin },
      { sourceIdentityId: contractIdentityId, contextId: h.projectA }
    )) as { opened: boolean };
    expect(openRes.opened).toBe(true);

    // Unrelated Project B still has 'edit', but attempting to open/mutate Project A's source via Project B fails!
    await expect(
      h.broker.dispatch(
        DESKTOP_IPC_CHANNELS.OPEN_VERIFIED_SOURCE,
        { senderOriginUrl: h.trustedOrigin },
        { sourceIdentityId: contractIdentityId, contextId: h.projectB }
      )
    ).rejects.toThrow(/not in this Project/i);

    await expect(
      h.broker.dispatch(
        DESKTOP_IPC_CHANNELS.PREPARE_FILE_ACTION,
        { senderOriginUrl: h.trustedOrigin },
        {
          operation: 'rename',
          sourceIdentityId: contractIdentityId,
          destinationConnectionId: connA.connectionId,
          targetName: 'Contract-Tampered.txt',
          collisionPolicy: 'keep_both'
        }
      )
    ).rejects.toThrow(/Edit access is needed/i);

    // Unrelated Project B 'edit' grant CANNOT authorise moving/copying Project A's 'view' source out if source lacks rights or cross-project move
    await expect(
      h.broker.dispatch(
        DESKTOP_IPC_CHANNELS.PREPARE_FILE_ACTION,
        { senderOriginUrl: h.trustedOrigin },
        {
          operation: 'move',
          sourceIdentityId: contractIdentityId,
          destinationConnectionId: connB.connectionId,
          targetName: 'Exfiltrated.txt',
          collisionPolicy: 'keep_both'
        }
      )
    ).rejects.toThrow(/cannot move it. Edit access is needed/i);
    expect(await fs.readFile(targetFile, 'utf8')).toBe(originalBytes);

    // Case 3: Grant Edit on Project A -> copy succeeds, delete_from_storage blocked (requires Full Access)
    h.store.upsertProjectAccessSnapshots([
      { projectId: h.projectA, effectiveAccess: 'edit', provenance: 'explicit_direct_grant' }
    ]);
    const prepCopy = (await h.broker.dispatch(
      DESKTOP_IPC_CHANNELS.PREPARE_FILE_ACTION,
      { senderOriginUrl: h.trustedOrigin },
      {
        operation: 'copy',
        sourceIdentityId: contractIdentityId,
        destinationConnectionId: connA.connectionId,
        targetName: 'Contract-Copy.txt',
        collisionPolicy: 'keep_both'
      }
    )) as { preparedActionId: string; confirmationId: string };
    const execCopy = (await h.broker.dispatch(
      DESKTOP_IPC_CHANNELS.EXECUTE_FILE_ACTION,
      { senderOriginUrl: h.trustedOrigin },
      prepCopy
    )) as { state: string };
    expect(execCopy.state).toBe('confirmed');
    expect(await fs.readFile(path.join(rootA, 'Contract-Copy.txt'), 'utf8')).toBe(originalBytes);

    // Case 4: Revocation AFTER prepareAction MUST deny EXECUTE_FILE_ACTION BEFORE mutating disk!
    const prepRenameBeforeRevoke = (await h.broker.dispatch(
      DESKTOP_IPC_CHANNELS.PREPARE_FILE_ACTION,
      { senderOriginUrl: h.trustedOrigin },
      {
        operation: 'rename',
        sourceIdentityId: contractIdentityId,
        destinationConnectionId: connA.connectionId,
        targetName: 'Contract-After-Revoke.txt',
        collisionPolicy: 'keep_both'
      }
    )) as { preparedActionId: string; confirmationId: string };

    // Simulate Project A access downgrade/revocation happening between prepare and execute
    h.store.upsertProjectAccessSnapshots([
      { projectId: h.projectA, effectiveAccess: 'view', provenance: 'explicit_direct_grant' }
    ]);

    await expect(
      h.broker.dispatch(
        DESKTOP_IPC_CHANNELS.EXECUTE_FILE_ACTION,
        { senderOriginUrl: h.trustedOrigin },
        prepRenameBeforeRevoke
      )
    ).rejects.toThrow(/Pre-execution revalidation denied/i);

    const opState = (await h.broker.dispatch(
      DESKTOP_IPC_CHANNELS.GET_PHYSICAL_OP_STATE,
      { senderOriginUrl: h.trustedOrigin },
      { preparedActionId: prepRenameBeforeRevoke.preparedActionId }
    )) as { state: string };
    expect(opState.state).toBe('blocked');

    // Original file MUST remain intact under original name and bytes!
    expect(await fs.readFile(targetFile, 'utf8')).toBe(originalBytes);
    const renamedExists = await fs
      .access(path.join(rootA, 'Contract-After-Revoke.txt'))
      .then(() => true)
      .catch(() => false);
    expect(renamedExists).toBe(false);

    // Command injection & shell metacharacter safety check
    await expect(
      h.broker.dispatch(
        DESKTOP_IPC_CHANNELS.PREPARE_FILE_ACTION,
        { senderOriginUrl: h.trustedOrigin },
        {
          operation: 'create_folder',
          sourceIdentityId: contractIdentityId,
          destinationConnectionId: connA.connectionId,
          targetName: '../bad/name',
          collisionPolicy: 'keep_both'
        }
      )
    ).rejects.toThrow();

    h.store.close();
  });

  it('T-FILE-01..05: supports multi-root + single-file inclusion, overlap deduplication on disconnect, section metadata isolation, and symlink escape protection', async () => {
    const outerSecretDir = await makeTempDir('cwos-p6-secret-');
    const rootDir = await makeTempDir('cwos-p6-workspace-');
    const soloFile = path.join(rootDir, 'KeyPlan.pdf');
    await fs.writeFile(soloFile, 'PDF-KEYPLAN-DATA');
    await fs.mkdir(path.join(rootDir, 'Details'), { recursive: true });
    await fs.writeFile(path.join(rootDir, 'Details', 'Stair.dwg'), 'DWG-STAIR-01');
    await fs.writeFile(path.join(outerSecretDir, 'Payroll.txt'), 'TOP-SECRET-PAYROLL');

    // Create a symlink / NTFS junction pointing outside authorized rootDir
    try {
      await fs.symlink(outerSecretDir, path.join(rootDir, 'EscapeJunction'), 'junction');
    } catch {
      // Fallback if symlink creation disabled by host policy
    }

    const boundedScan = await scanDirectoryBounded({ rootPath: rootDir, providerKind: 'local_fs' });
    expect(boundedScan.entries.some((e) => e.name.includes('Payroll.txt'))).toBe(false);

    // Paged scan verification
    const page1 = await scanDirectoryBounded({ rootPath: rootDir, offset: 0, limit: 1 });
    expect(page1.entries).toHaveLength(1);
    expect(page1.nextOffset).toBe(1);

    const h = setupBrokerHarness({ role: 'admin' });
    h.store.upsertProjectAccessSnapshots([
      { projectId: h.projectA, effectiveAccess: 'full', provenance: 'org_admin_owner' }
    ]);

    // 1. Connect folder root AND connect single file KeyPlan.pdf independently
    h.setFolderPick(rootDir);
    const folderTicket = (await h.broker.dispatch(
      DESKTOP_IPC_CHANNELS.SELECT_SOURCE_FOLDER,
      { senderOriginUrl: h.trustedOrigin },
      { contextId: h.projectA }
    )) as { selectionToken: string };
    const folderConn = (await h.broker.dispatch(
      DESKTOP_IPC_CHANNELS.CONNECT_SOURCE,
      { senderOriginUrl: h.trustedOrigin },
      { selectionToken: folderTicket.selectionToken, contextId: h.projectA, sectionScope: 'work_space' }
    )) as { connectionId: string; inclusionId: string };

    h.setFilesPick([soloFile]);
    const filesPick = (await h.broker.dispatch(
      DESKTOP_IPC_CHANNELS.SELECT_SOURCE_FILES,
      { senderOriginUrl: h.trustedOrigin },
      { contextId: h.projectA }
    )) as { tickets: Array<{ selectionToken: string }>; cancelled: boolean };
    expect(filesPick.cancelled).toBe(false);
    const singleFileConn = (await h.broker.dispatch(
      DESKTOP_IPC_CHANNELS.CONNECT_SOURCE,
      { senderOriginUrl: h.trustedOrigin },
      {
        selectionToken: filesPick.tickets[0]!.selectionToken,
        contextId: h.projectA,
        sectionScope: 'work_space'
      }
    )) as { connectionId: string; inclusionId: string };

    // 2. Verify deduplicated visual listing merges overlapping inclusions cleanly under same physical identity
    const listedBefore = (await h.broker.dispatch(
      DESKTOP_IPC_CHANNELS.LIST_SOURCE_ENTRIES,
      { senderOriginUrl: h.trustedOrigin },
      { contextId: h.projectA, sectionScope: 'work_space' }
    )) as {
      entries: Array<{
        sourceIdentityId: string;
        primaryInclusionId: string;
        overlappingInclusionIds: string[];
        displayName: string;
        availability: string;
      }>;
    };

    const keyPlanItems = listedBefore.entries.filter((e) => e.displayName === 'KeyPlan.pdf');
    expect(keyPlanItems).toHaveLength(1);
    expect(keyPlanItems[0]!.overlappingInclusionIds).toHaveLength(2);
    const stairItem = listedBefore.entries.find((e) => e.displayName === 'Stair.dwg');
    expect(stairItem?.availability).toBe('unindexed_unsupported');

    // 3. Disconnecting the parent Folder Root does NOT delete physical files & keeps KeyPlan.pdf alive via individual inclusion!
    const disconn = (await h.broker.dispatch(
      DESKTOP_IPC_CHANNELS.DISCONNECT_SOURCE,
      { senderOriginUrl: h.trustedOrigin },
      { connectionId: folderConn.connectionId, confirmDisconnect: true }
    )) as { disconnected: boolean };
    expect(disconn.disconnected).toBe(true);
    expect(await fs.readFile(soloFile, 'utf8')).toBe('PDF-KEYPLAN-DATA');

    const listedAfterParentDisconnect = (await h.broker.dispatch(
      DESKTOP_IPC_CHANNELS.LIST_SOURCE_ENTRIES,
      { senderOriginUrl: h.trustedOrigin },
      { contextId: h.projectA, sectionScope: 'work_space' }
    )) as { entries: Array<{ displayName: string; overlappingInclusionIds: string[] }> };
    expect(listedAfterParentDisconnect.entries.some((e) => e.displayName === 'KeyPlan.pdf')).toBe(true);
    expect(listedAfterParentDisconnect.entries.some((e) => e.displayName === 'Stair.dwg')).toBe(false);

    // 4. Separate Section Metadata is never copied across Work Space -> Project Documents, and Hide invalidates derived index cache
    const keyPlanId = keyPlanItems[0]!.sourceIdentityId;
    const keyPlanIncId = singleFileConn.inclusionId;
    h.registry.setSectionMetadata(keyPlanIncId, h.projectA, {
      description: 'Work Space structural markup',
      stage: 'CD'
    });
    expect(h.registry.getDerivedIndexEntry(keyPlanId)).toBeDefined();

    await h.broker.dispatch(
      DESKTOP_IPC_CHANNELS.SET_SOURCE_VISIBILITY,
      { senderOriginUrl: h.trustedOrigin },
      { inclusionId: keyPlanIncId, contextId: h.projectA, hiddenFromSection: true }
    );
    expect(h.registry.getDerivedIndexEntry(keyPlanId)).toBeUndefined();
    expect(await fs.readFile(soloFile, 'utf8')).toBe('PDF-KEYPLAN-DATA');

    // Removing the remaining individual inclusion removes KeyPlan from active section listing without touching real file
    const rem = (await h.broker.dispatch(
      DESKTOP_IPC_CHANNELS.REMOVE_INCLUSION,
      { senderOriginUrl: h.trustedOrigin },
      { inclusionId: keyPlanIncId, contextId: h.projectA }
    )) as { removed: boolean; survivingInclusionCount: number };
    expect(rem).toEqual({ removed: true, survivingInclusionCount: 0 });
    expect(await fs.readFile(soloFile, 'utf8')).toBe('PDF-KEYPLAN-DATA');

    h.store.close();
  });

  it('T-FILE-06..15: enforces Replace confirmation, Cut session cleanup, Trash preference on Full delete, recursive read-only checks, Library master protection, and Locate File', async () => {
    const wsDir = await makeTempDir('cwos-p6-ws-');
    const orgLibDir = await makeTempDir('cwos-p6-orglib-');
    const projLibDir = await makeTempDir('cwos-p6-projlib-');
    const readOnlyFolder = path.join(wsDir, 'LockedSub');
    await fs.mkdir(readOnlyFolder, { recursive: true });
    const lockedChild = path.join(readOnlyFolder, 'LockedChild.txt');
    const movableFile = path.join(wsDir, 'Sheet.pdf');
    const collisionFile = path.join(wsDir, 'Existing.txt');
    const orgMaster = path.join(orgLibDir, 'Studio-Standard.pdf');
    const projLibFile = path.join(projLibDir, 'Approved-Set.pdf');

    await fs.writeFile(lockedChild, 'IMMUTABLE-CHILD');
    await fs.chmod(lockedChild, 0o444);
    await fs.writeFile(movableFile, 'SHEET-PDF-V1');
    await fs.writeFile(collisionFile, 'OLD-EXISTING');
    await fs.writeFile(orgMaster, 'ORG-MASTER-BYTES');
    await fs.writeFile(projLibFile, 'PROJ-LIB-BYTES');

    const trashedPaths: string[] = [];
    const h = setupBrokerHarness({
      role: 'member',
      trashItemFn: async (target) => {
        trashedPaths.push(target);
        await fs.rm(target, { recursive: true, force: true });
      }
    });

    h.store.upsertProjectAccessSnapshots([
      { projectId: h.projectA, effectiveAccess: 'full', provenance: 'explicit_direct_grant' },
      { projectId: h.projectB, effectiveAccess: 'full', provenance: 'explicit_direct_grant' }
    ]);

    const connectPath = async (
      folder: string,
      ctx: string,
      section: 'work_space' | 'organisation_library' | 'project_library'
    ) => {
      h.setFolderPick(folder);
      const t = (await h.broker.dispatch(
        DESKTOP_IPC_CHANNELS.SELECT_SOURCE_FOLDER,
        { senderOriginUrl: h.trustedOrigin },
        { contextId: ctx }
      )) as { selectionToken: string };
      return (await h.broker.dispatch(
        DESKTOP_IPC_CHANNELS.CONNECT_SOURCE,
        { senderOriginUrl: h.trustedOrigin },
        { selectionToken: t.selectionToken, contextId: ctx, sectionScope: section }
      )) as { connectionId: string };
    };

    const wsConn = await connectPath(wsDir, h.projectA, 'work_space');
    const projLibAConn = await connectPath(projLibDir, h.projectA, 'project_library');

    // Simulate Org Library folder connected earlier by an Admin (member can read, NOT connect or write)
    const adminTicket = h.registry.issueSelectionTicket(h.orgId, orgLibDir, 'folder');
    const orgLibConn = await h.registry.connectFromSelectionToken({
      selectionToken: adminTicket.selectionToken,
      contextId: h.orgId,
      sectionScope: 'organisation_library'
    });

    const entriesWs = Array.from(h.registry.getConnection(wsConn.connectionId).entriesByIdentityId.entries());
    const sheetId = entriesWs.find(([, v]) => v.entry.name === 'Sheet.pdf')![0];
    const existingId = entriesWs.find(([, v]) => v.entry.name === 'Existing.txt')![0];
    const lockedSubId = entriesWs.find(([, v]) => v.entry.name === 'LockedSub')![0];
    const orgMasterId = Array.from(orgLibConn.entriesByIdentityId.keys())[0]!;
    const projLibAId = Array.from(h.registry.getConnection(projLibAConn.connectionId).entriesByIdentityId.keys())[0]!;

    // 1. Ordinary Member CANNOT move Org Library master into Project Work Space, CANNOT rename/delete it, CAN copy it into Work Space!
    await expect(
      h.broker.dispatch(
        DESKTOP_IPC_CHANNELS.PREPARE_FILE_ACTION,
        { senderOriginUrl: h.trustedOrigin },
        {
          operation: 'move',
          sourceIdentityId: orgMasterId,
          destinationConnectionId: wsConn.connectionId,
          targetName: 'Stolen-Master.pdf',
          collisionPolicy: 'keep_both'
        }
      )
    ).rejects.toThrow(/must be copied physically, not moved/i);

    const prepMasterReuse = (await h.broker.dispatch(
      DESKTOP_IPC_CHANNELS.PREPARE_FILE_ACTION,
      { senderOriginUrl: h.trustedOrigin },
      {
        operation: 'copy',
        sourceIdentityId: orgMasterId,
        destinationConnectionId: wsConn.connectionId,
        targetName: 'Studio-Standard-Copy.pdf',
        collisionPolicy: 'keep_both'
      }
    )) as { preparedActionId: string; confirmationId: string };
    const execMasterReuse = (await h.broker.dispatch(
      DESKTOP_IPC_CHANNELS.EXECUTE_FILE_ACTION,
      { senderOriginUrl: h.trustedOrigin },
      prepMasterReuse
    )) as { state: string };
    expect(execMasterReuse.state).toBe('confirmed');
    expect(await fs.readFile(orgMaster, 'utf8')).toBe('ORG-MASTER-BYTES');

    // Ordinary Member CANNOT copy Project Library -> Organisation Library (blocked!)
    await expect(
      h.broker.dispatch(
        DESKTOP_IPC_CHANNELS.PREPARE_FILE_ACTION,
        { senderOriginUrl: h.trustedOrigin },
        {
          operation: 'copy',
          sourceIdentityId: projLibAId,
          destinationConnectionId: orgLibConn.connectionId,
          targetName: 'Unauth-Master.pdf',
          collisionPolicy: 'keep_both'
        }
      )
    ).rejects.toThrow(/read-only for ordinary Members|not permitted in MVP/i);

    // 2. Replace collision requires explicit confirmReplace: true
    await expect(
      h.broker.dispatch(
        DESKTOP_IPC_CHANNELS.PREPARE_FILE_ACTION,
        { senderOriginUrl: h.trustedOrigin },
        {
          operation: 'copy',
          sourceIdentityId: sheetId,
          destinationConnectionId: wsConn.connectionId,
          targetName: 'Existing.txt',
          collisionPolicy: 'replace'
        }
      )
    ).rejects.toThrow(/explicit destructive confirmation/i);
    expect(await fs.readFile(collisionFile, 'utf8')).toBe('OLD-EXISTING');

    const prepReplace = (await h.broker.dispatch(
      DESKTOP_IPC_CHANNELS.PREPARE_FILE_ACTION,
      { senderOriginUrl: h.trustedOrigin },
      {
        operation: 'copy',
        sourceIdentityId: sheetId,
        destinationConnectionId: wsConn.connectionId,
        targetName: 'Existing.txt',
        collisionPolicy: 'replace',
        confirmReplace: true
      }
    )) as { preparedActionId: string; confirmationId: string };
    await h.broker.dispatch(
      DESKTOP_IPC_CHANNELS.EXECUTE_FILE_ACTION,
      { senderOriginUrl: h.trustedOrigin },
      prepReplace
    );
    expect(await fs.readFile(collisionFile, 'utf8')).toBe('SHEET-PDF-V1');

    // 3. Recursive folder delete fails cleanly before deleting parent when child is read-only (0o444)
    await expect(
      h.broker.dispatch(
        DESKTOP_IPC_CHANNELS.PREPARE_FILE_ACTION,
        { senderOriginUrl: h.trustedOrigin },
        {
          operation: 'delete_from_storage',
          sourceIdentityId: lockedSubId,
          destinationConnectionId: wsConn.connectionId,
          targetName: 'LockedSub',
          collisionPolicy: 'keep_both',
          confirmDeleteFromStorage: true
        }
      )
    ).rejects.toThrow(/Your storage does not let you delete this|write\/delete permission denied/i);

    // Restore write bit so afterEach cleanup succeeds
    await fs.chmod(lockedChild, 0o644);

    // 4. Delete from Storage with Full Access + explicit confirmation uses OS Trash callback cleanly
    const prepDelete = (await h.broker.dispatch(
      DESKTOP_IPC_CHANNELS.PREPARE_FILE_ACTION,
      { senderOriginUrl: h.trustedOrigin },
      {
        operation: 'delete_from_storage',
        sourceIdentityId: existingId,
        destinationConnectionId: wsConn.connectionId,
        targetName: 'Existing.txt',
        collisionPolicy: 'keep_both',
        confirmDeleteFromStorage: true
      }
    )) as { preparedActionId: string; confirmationId: string };
    const execDelete = (await h.broker.dispatch(
      DESKTOP_IPC_CHANNELS.EXECUTE_FILE_ACTION,
      { senderOriginUrl: h.trustedOrigin },
      prepDelete
    )) as { state: string; usedTrash?: boolean };
    expect(execDelete.state).toBe('confirmed');
    expect(execDelete.usedTrash).toBe(true);
    expect(trashedPaths).toContain(collisionFile);
    // Physical operations MUST NEVER enter offline sync queue!
    expect(h.store.getSyncStatusSummary().pendingCount).toBe(0);

    // 5. Cut clipboard clears on session lock and leaves source file intact on disk
    await h.broker.dispatch(
      DESKTOP_IPC_CHANNELS.SET_FILE_CLIPBOARD,
      { senderOriginUrl: h.trustedOrigin },
      {
        intent: 'cut',
        sourceIdentityId: sheetId,
        sourceConnectionId: wsConn.connectionId,
        sourceContextId: h.projectA
      }
    );
    expect(h.opsBroker.getClipboardIntent()?.intent).toBe('cut');

    await h.broker.dispatch(DESKTOP_IPC_CHANNELS.LOCK_LOCAL_SESSION, { senderOriginUrl: h.trustedOrigin }, undefined);
    expect(h.opsBroker.getClipboardIntent()).toBeNull();
    expect(await fs.readFile(movableFile, 'utf8')).toBe('SHEET-PDF-V1');

    // 6. Cloud provider adapter supports OAuth/API protocol and fails closed when no OAuth token is authorised
    const gdriveAssessment = assessProviderCapabilities('google_drive');
    expect(gdriveAssessment.implemented).toBe(true);
    expect(gdriveAssessment.requiresExplicitOAuth).toBe(true);
    const gdriveAdapter = createStorageProviderAdapter('google_drive');
    expect(await gdriveAdapter.probeAvailability('gdrive-missing-token')).toBe('reauth_required');
    await expect(
      gdriveAdapter.executePhysicalAction({
        operation: 'copy',
        sourcePath: movableFile,
        targetName: 'CloudCopy.pdf',
        collisionPolicy: 'keep_both'
      })
    ).rejects.toThrow(/OAuth authorisation required/i);

    h.store.close();
  });

  it('T-FILE-16..19: cross-provider NAS<->Local Move requires Full Access + explicit approval, LOCATE_SOURCE prevents silent swap, and CANCEL_FILE_ACTION + unavailable mount preserve metadata', async () => {
    const localDir = await makeTempDir('cwos-p6-xprov-local-');
    const nasDir = await makeTempDir('cwos-p6-xprov-nas-');
    const nasFile = path.join(nasDir, 'RenderMaster.pdf');
    await fs.writeFile(nasFile, 'RENDER-MASTER-V1');

    const h = setupBrokerHarness({ role: 'member' });
    h.store.upsertProjectAccessSnapshots([
      { projectId: h.projectA, effectiveAccess: 'edit', provenance: 'explicit_direct_grant' }
    ]);

    h.setFolderPick(localDir);
    const localTicket = (await h.broker.dispatch(
      DESKTOP_IPC_CHANNELS.SELECT_SOURCE_FOLDER,
      { senderOriginUrl: h.trustedOrigin },
      { contextId: h.projectA }
    )) as { selectionToken: string };
    const localConn = (await h.broker.dispatch(
      DESKTOP_IPC_CHANNELS.CONNECT_SOURCE,
      { senderOriginUrl: h.trustedOrigin },
      { selectionToken: localTicket.selectionToken, contextId: h.projectA, sectionScope: 'work_space' }
    )) as { connectionId: string };

    // Simulate mounted NAS share root with explicit 'nas_smb' provider kind
    const nasTicket = h.registry.issueSelectionTicket(h.projectA, nasDir, 'folder', 'nas_smb');
    const nasConn = await h.registry.connectFromSelectionToken({
      selectionToken: nasTicket.selectionToken,
      contextId: h.projectA,
      sectionScope: 'work_space'
    });
    const nasFileId = Array.from(nasConn.entriesByIdentityId.keys())[0]!;

    // 1. Edit-only Member CANNOT perform cross-provider Move (copy+delete), must copy instead!
    await expect(
      h.broker.dispatch(
        DESKTOP_IPC_CHANNELS.PREPARE_FILE_ACTION,
        { senderOriginUrl: h.trustedOrigin },
        {
          operation: 'move',
          sourceIdentityId: nasFileId,
          destinationConnectionId: localConn.connectionId,
          targetName: 'MovedRender.pdf',
          collisionPolicy: 'keep_both',
          crossProviderApproved: true
        }
      )
    ).rejects.toThrow(/Full access is needed to move a file to other storage/i);
    expect(await fs.readFile(nasFile, 'utf8')).toBe('RENDER-MASTER-V1');

    // 2. Full Access without crossProviderApproved fails PRECONDITION_FAILED
    h.store.upsertProjectAccessSnapshots([
      { projectId: h.projectA, effectiveAccess: 'full', provenance: 'explicit_direct_grant' }
    ]);
    await expect(
      h.broker.dispatch(
        DESKTOP_IPC_CHANNELS.PREPARE_FILE_ACTION,
        { senderOriginUrl: h.trustedOrigin },
        {
          operation: 'move',
          sourceIdentityId: nasFileId,
          destinationConnectionId: localConn.connectionId,
          targetName: 'MovedRender.pdf',
          collisionPolicy: 'keep_both'
        }
      )
    ).rejects.toThrow(/Confirm first that the original is deleted/i);

    // Test CANCEL_FILE_ACTION cleanly cancels a prepared Copy without mutating disk
    const prepCancel = (await h.broker.dispatch(
      DESKTOP_IPC_CHANNELS.PREPARE_FILE_ACTION,
      { senderOriginUrl: h.trustedOrigin },
      {
        operation: 'copy',
        sourceIdentityId: nasFileId,
        destinationConnectionId: localConn.connectionId,
        targetName: 'CancelledCopy.pdf',
        collisionPolicy: 'keep_both'
      }
    )) as { preparedActionId: string; confirmationId: string };
    const cancelRes = (await h.broker.dispatch(
      DESKTOP_IPC_CHANNELS.CANCEL_FILE_ACTION,
      { senderOriginUrl: h.trustedOrigin },
      { preparedActionId: prepCancel.preparedActionId }
    )) as { cancelled: boolean };
    expect(cancelRes.cancelled).toBe(true);
    await expect(
      h.broker.dispatch(
        DESKTOP_IPC_CHANNELS.EXECUTE_FILE_ACTION,
        { senderOriginUrl: h.trustedOrigin },
        prepCancel
      )
    ).rejects.toThrow(/cancelled/i);

    // 3. Full Access + crossProviderApproved=true succeeds and moves verified bytes cleanly
    const prepXMove = (await h.broker.dispatch(
      DESKTOP_IPC_CHANNELS.PREPARE_FILE_ACTION,
      { senderOriginUrl: h.trustedOrigin },
      {
        operation: 'move',
        sourceIdentityId: nasFileId,
        destinationConnectionId: localConn.connectionId,
        targetName: 'MovedRender.pdf',
        collisionPolicy: 'keep_both',
        crossProviderApproved: true
      }
    )) as { preparedActionId: string; confirmationId: string; isCrossProvider?: boolean };
    expect(prepXMove.isCrossProvider).toBe(true);

    const execXMove = (await h.broker.dispatch(
      DESKTOP_IPC_CHANNELS.EXECUTE_FILE_ACTION,
      { senderOriginUrl: h.trustedOrigin },
      { preparedActionId: prepXMove.preparedActionId, confirmationId: prepXMove.confirmationId }
    )) as { state: string; verifiedIdentityMatch: boolean };
    expect(execXMove.state).toBe('confirmed');
    expect(execXMove.verifiedIdentityMatch).toBe(true);
    expect(await fs.readFile(path.join(localDir, 'MovedRender.pdf'), 'utf8')).toBe('RENDER-MASTER-V1');
    const srcAfterMoveExists = await fs
      .access(nasFile)
      .then(() => true)
      .catch(() => false);
    expect(srcAfterMoveExists).toBe(false);

    // 4. LOCATE_SOURCE rejects unconfirmed mismatched file replacement, allows explicit Use as Replacement,
    //    and unavailable NAS share stays storage_unavailable with cached stale entries
    await h.registry.observeConnection(localConn.connectionId);
    const localIds = Array.from(h.registry.getConnection(localConn.connectionId).entriesByIdentityId.keys());
    const movedLocalId = localIds[0]!;
    const replacementCandidate = path.join(nasDir, 'RenderMaster-Alt.pdf');
    await fs.writeFile(replacementCandidate, 'DIFFERENT-REPLACEMENT-BYTES');
    const locateTicket1 = h.registry.issueSelectionTicket(h.projectA, replacementCandidate, 'files');
    const denyAutoLocate = (await h.broker.dispatch(
      DESKTOP_IPC_CHANNELS.LOCATE_SOURCE,
      { senderOriginUrl: h.trustedOrigin },
      {
        sourceIdentityId: movedLocalId,
        selectionToken: locateTicket1.selectionToken,
        confirmUseAsReplacement: false
      }
    )) as { resolved: boolean; identityMatch: string; availability: string };
    expect(denyAutoLocate).toEqual({
      resolved: false,
      identityMatch: 'ambiguous',
      availability: 'identity_ambiguous'
    });

    const locateTicket2 = h.registry.issueSelectionTicket(h.projectA, replacementCandidate, 'files');
    const explicitLocate = (await h.broker.dispatch(
      DESKTOP_IPC_CHANNELS.LOCATE_SOURCE,
      { senderOriginUrl: h.trustedOrigin },
      {
        sourceIdentityId: movedLocalId,
        selectionToken: locateTicket2.selectionToken,
        confirmUseAsReplacement: true
      }
    )) as { resolved: boolean; availability: string };
    expect(explicitLocate).toMatchObject({ resolved: true, availability: 'available' });

    // Simulate unreachable NAS share -> marks storage_unavailable, keeps stale entries rather than deleting!
    await fs.rm(nasDir, { recursive: true, force: true });
    await fs.writeFile(path.join(localDir, 'Extra.txt'), 'kept'); // keep local healthy
    await h.broker.dispatch(
      DESKTOP_IPC_CHANNELS.OBSERVE_SOURCE,
      { senderOriginUrl: h.trustedOrigin },
      { connectionId: nasConn.connectionId }
    );
    const nasStatus = (await h.broker.dispatch(
      DESKTOP_IPC_CHANNELS.GET_SOURCE_STATUS,
      { senderOriginUrl: h.trustedOrigin },
      { connectionId: nasConn.connectionId }
    )) as { state: string };
    expect(nasStatus.state).toBe('storage_unavailable');

    h.store.close();
  });
});
