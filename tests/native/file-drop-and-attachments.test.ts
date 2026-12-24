import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DESKTOP_IPC_CHANNELS, type DesktopIpcChannel } from '@cwos/desktop-contracts';
import { asBrand, computeOfflineLeaseExpiryIso } from '@cwos/domain';
import { signOfflineLeaseBody } from '../../apps/api/src/modules/sync/sync.module';
import {
  DesktopIpcBroker, EphemeralTestKeyProvider, FileOperationsBroker, LocalSqliteStore, SourceCapabilityRegistry, UtilityWorkerCoordinator
} from '../../apps/desktop/main/index';

const ORIGIN = 'file:///app/web/dist/index.html';
const projectId = '44444444-4444-4444-8444-222222222222';
const otherProject = '44444444-4444-4444-8444-333333333333';
type Entry = { sourceIdentityId: string; displayName: string; isDirectory: boolean };

describe('Dropping files into folders, and reading one for an AI question', () => {
  let root: string;
  let store: LocalSqliteStore;
  let ipc: DesktopIpcBroker;
  let connectionId: string;
  let entries: Entry[];
  const call = (channel: DesktopIpcChannel, payload: unknown) => ipc.dispatch(channel, { senderOriginUrl: ORIGIN }, payload);
  const find = (name: string) => entries.find((e) => e.displayName === name)!;
  const tree = async (dir = root): Promise<string[]> =>
    (await fs.readdir(dir, { recursive: true, withFileTypes: true })).filter((f) => f.isFile()).map((f) => path.relative(root, path.join(f.parentPath, f.name)).replace(/\\/g, '/')).sort();
  const transfer = async (operation: 'move' | 'copy', name: string, folder?: string) => {
    const prepared = (await call(DESKTOP_IPC_CHANNELS.PREPARE_FILE_ACTION, {
      operation, sourceIdentityId: find(name).sourceIdentityId, destinationConnectionId: connectionId, targetName: name, collisionPolicy: 'keep_both',
      destinationFolderIdentityId: folder && find(folder).sourceIdentityId
    })) as { preparedActionId: string; confirmationId: string };
    return call(DESKTOP_IPC_CHANNELS.EXECUTE_FILE_ACTION, { preparedActionId: prepared.preparedActionId, confirmationId: prepared.confirmationId });
  };

  beforeEach(async () => {
    root = await fs.mkdtemp(path.join(os.tmpdir(), 'cwos-drop-'));
    await fs.mkdir(path.join(root, 'Drawings', 'Old'), { recursive: true });
    await fs.writeFile(path.join(root, 'brief.txt'), 'Roof load 4 kN');
    await fs.writeFile(path.join(root, 'model.dwg'), 'AC1032');
    await fs.writeFile(path.join(root, 'Drawings', 'plan.txt'), 'Plan');
    const ids = { accountId: '22222222-2222-4222-8222-222222222222', orgId: '11111111-1111-4111-8111-222222222222', deviceId: '88888888-8888-4888-8888-222222222222' };
    store = new LocalSqliteStore(':memory:', new EphemeralTestKeyProvider());
    store.unlockSession({ ...ids, activationGeneration: 1, orgLifecycle: 'active', knownRevoked: false, role: 'member' });
    const now = Date.now();
    const ends = new Date(now + 30 * 86_400_000).toISOString();
    const lease = {
      leaseId: '66666666-6666-4666-8666-222222222222', orgId: asBrand(ids.orgId), accountId: asBrand(ids.accountId), deviceId: asBrand(ids.deviceId),
      activationGeneration: 1, issuedAt: new Date(now).toISOString(), expiresAt: computeOfflineLeaseExpiryIso(now, ends), entitlementExpiresAt: ends
    };
    store.storeOfflineLease({ ...lease, signatureHex: signOfflineLeaseBody(lease) } as Parameters<LocalSqliteStore['storeOfflineLease']>[0]);
    store.upsertProjectAccessSnapshots([{ projectId, effectiveAccess: 'full', provenance: 'explicit_direct_grant' }]);
    const worker = new UtilityWorkerCoordinator();
    const registry = new SourceCapabilityRegistry(worker);
    ipc = new DesktopIpcBroker([ORIGIN], store, registry, new FileOperationsBroker(registry, store, { utilityWorker: worker }), {
      promptFolderSelection: async () => ({ cancelled: false, folderPath: root }),
      openPathWithOs: async () => ({ opened: true }), showItemInFolder: async () => ({ shown: true })
    });
    const ticket = (await call(DESKTOP_IPC_CHANNELS.SELECT_SOURCE_FOLDER, { contextId: projectId })) as { selectionToken: string };
    ({ connectionId } = (await call(DESKTOP_IPC_CHANNELS.CONNECT_SOURCE, { selectionToken: ticket.selectionToken, contextId: projectId, sectionScope: 'work_space' })) as { connectionId: string });
    ({ entries } = (await call(DESKTOP_IPC_CHANNELS.LIST_SOURCE_ENTRIES, { contextId: projectId, sectionScope: 'work_space' })) as { entries: Entry[] });
  });
  afterEach(async () => {
    store.close();
    await fs.rm(root, { recursive: true, force: true });
  });

  it('moves and copies into the folder it was dropped on', async () => {
    await transfer('move', 'brief.txt', 'Drawings');
    expect(await tree()).toEqual(['Drawings/brief.txt', 'Drawings/plan.txt', 'model.dwg']);
    await transfer('copy', 'model.dwg', 'Old');
    expect(await tree()).toEqual(['Drawings/Old/model.dwg', 'Drawings/brief.txt', 'Drawings/plan.txt', 'model.dwg']);
    await transfer('move', 'Old');
    expect(await tree()).toEqual(['Drawings/brief.txt', 'Drawings/plan.txt', 'Old/model.dwg', 'model.dwg']);
  });

  it('refuses drops that would change nothing or nest a folder in itself, leaving the files alone', async () => {
    const before = await tree();
    await expect(transfer('move', 'plan.txt', 'Drawings')).rejects.toThrow('already in that folder');
    await expect(transfer('move', 'Drawings', 'Old')).rejects.toThrow();
    await expect(transfer('move', 'brief.txt', 'model.dwg')).rejects.toThrow('no longer available');
    expect(await tree()).toEqual(before);
  });

  it('reads only a permitted, readable file', async () => {
    const read = (name: string, contextId = projectId) => call(DESKTOP_IPC_CHANNELS.READ_SOURCE_FOR_ATTACHMENT, { sourceIdentityId: find(name).sourceIdentityId, contextId });
    const file = (await read('brief.txt')) as { name: string; bytes: Uint8Array };
    expect([file.name, Buffer.from(file.bytes).toString()]).toEqual(['brief.txt', 'Roof load 4 kN']);
    await expect(read('model.dwg')).rejects.toThrow('cannot be read');
    await expect(read('Drawings')).rejects.toThrow();
    await expect(read('brief.txt', otherProject)).rejects.toThrow();
  });
});
