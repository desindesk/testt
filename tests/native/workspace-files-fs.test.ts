import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DESKTOP_IPC_CHANNELS, type AddSourceToProjectInput } from '@cwos/desktop-contracts';
import { SafeStorageKeyProvider } from '../../apps/desktop/main/auth/key-provider';
import { DesktopIpcBroker } from '../../apps/desktop/main/ipc/ipc-broker';
import { LocalSqliteStore } from '../../apps/desktop/main/local-data/sqlite-store';
import { FileOperationsBroker } from '../../apps/desktop/main/operations/file-operations-broker';
import { SourceCapabilityRegistry } from '../../apps/desktop/main/source-registry/capability-registry';
import { ProjectStorage } from '../../apps/desktop/main/storage/project-storage';
import { scanDirectoryBounded, type ScanOptions } from '../../apps/desktop/utility/scanning/scanner';

const ORG = crypto.randomUUID(), ME = crypto.randomUUID(), OTHER = crypto.randomUUID(), DEVICE = crypto.randomUUID();
const VILLA = crypto.randomUUID(), TOWER = crypto.randomUUID();
const ORIGIN = 'app://creativework';

describe('Workspace files and Add to Projects on real folders', () => {
  let root: string, store: LocalSqliteStore, registry: SourceCapabilityRegistry, broker: DesktopIpcBroker, storage: ProjectStorage, folder: string, picks: string[];

  beforeEach(async () => {
    root = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'cwos-workspace-')));
    folder = path.join(root, 'References');
    await fs.mkdir(path.join(folder, 'Stone'), { recursive: true });
    await fs.writeFile(path.join(folder, 'Stone', 'Granite.txt'), 'granite');
    await fs.writeFile(path.join(folder, 'Brief.txt'), 'brief');
    const keys = new SafeStorageKeyProvider(path.join(root, 'keys'), { isEncryptionAvailable: () => true, encryptString: (t) => Buffer.from(t, 'utf8'), decryptString: (d) => d.toString('utf8') });
    store = new LocalSqliteStore(path.join(root, 'device.sqlite'), keys);
    registry = new SourceCapabilityRegistry();
    storage = new ProjectStorage(store, registry, async () => null);
    picks = [];
    broker = new DesktopIpcBroker([ORIGIN], store, registry, new FileOperationsBroker(registry, store), {
      promptFolderSelection: async () => ({ cancelled: !picks.length, folderPath: picks[0] }),
      promptFilesSelection: async () => ({ cancelled: !picks.length, filePaths: picks }),
      openPathWithOs: async () => ({ opened: true })
    });
    signIn(ME);
    grant(VILLA, 'edit');
  });
  afterEach(async () => { store.close(); await fs.rm(root, { recursive: true, force: true }); });

  const signIn = (accountId: string) => {
    store.unlockSession({ accountId, orgId: ORG, deviceId: DEVICE, activationGeneration: 1, orgLifecycle: 'active', knownRevoked: false, role: 'member' });
    storage.restore();
  };
  const grant = (projectId: string, effectiveAccess: 'view' | 'edit' | 'full') => store.upsertProjectAccessSnapshots([{ projectId, effectiveAccess, provenance: 'explicit_direct_grant' }] as never);
  const send = <T = Record<string, unknown>>(channel: string, input: unknown) => broker.dispatch(channel, { senderOriginUrl: ORIGIN } as never, input) as Promise<T>;
  const register = async (target: string, contextId: string, sectionScope: 'personal_workspace' | 'work_space') => {
    picks = [target];
    const isFolder = (await fs.stat(target)).isDirectory();
    const token = isFolder ? (await send<{ selectionToken: string }>(DESKTOP_IPC_CHANNELS.SELECT_SOURCE_FOLDER, { contextId })).selectionToken
      : (await send<{ tickets: Array<{ selectionToken: string }> }>(DESKTOP_IPC_CHANNELS.SELECT_SOURCE_FILES, { contextId })).tickets[0]!.selectionToken;
    return send<{ connectionId: string; inclusionId: string; already: boolean }>(DESKTOP_IPC_CHANNELS.CONNECT_SOURCE, { selectionToken: token, contextId, sectionScope });
  };
  const list = async (contextId: string, sectionScope: 'personal_workspace' | 'work_space') =>
    (await send<{ entries: Array<{ primaryInclusionId: string; sourceIdentityId: string; connectionId: string; displayName: string }> }>(DESKTOP_IPC_CHANNELS.LIST_SOURCE_ENTRIES, { contextId, sectionScope })).entries;
  const add = (input: AddSourceToProjectInput) => send<{ status: string; connectionId: string; inclusionId: string }>(DESKTOP_IPC_CHANNELS.ADD_SOURCE_TO_PROJECT, input);
  const names = (rows: Array<{ displayName: string }>) => rows.map((row) => row.displayName).sort();

  it('says when a folder is too large to read to the end, and never calls a file deleted that it did not reach', async () => {
    let most = 100;
    const large = new SourceCapabilityRegistry({ scanBounded: (options: ScanOptions) => scanDirectoryBounded({ ...options, maxEntries: most }) } as never);
    const { connectionId } = await large.connectFolder({ contextId: VILLA, folderPath: folder, providerKind: 'local_fs', sectionScope: 'work_space' });
    const listed = () => large.listFolderContents(connectionId).map((item) => item.relativePath).sort();
    const partly = () => large.listConnections({ contextId: VILLA, sectionScope: 'work_space' })[0]!.partlyRead;
    expect(listed()).toEqual(['Brief.txt', 'Stone', 'Stone/Granite.txt']);
    expect(partly()).toBeUndefined();

    most = 1;
    await large.observeConnection(connectionId);
    expect(partly()).toBe(true);
    expect(listed()).toEqual(['Brief.txt', 'Stone', 'Stone/Granite.txt']);
    // What is really gone from the disk is gone, whether the reading got that far or not.
    await fs.rm(path.join(folder, 'Brief.txt'));
    await large.observeConnection(connectionId);
    expect(listed()).toEqual(['Stone', 'Stone/Granite.txt']);
    most = 100;
    await large.observeConnection(connectionId);
    expect(partly()).toBeUndefined();
  });

  it('takes a file out, keeps it out when the folder is read again and after a restart, and brings it back with its details', async () => {
    await register(folder, VILLA, 'work_space');
    const single = path.join(root, 'Single.txt');
    await fs.writeFile(single, 'one');
    const alone = await register(single, VILLA, 'work_space');
    const granite = (await list(VILLA, 'work_space')).find((row) => row.displayName === 'Granite.txt')!;
    await send(DESKTOP_IPC_CHANNELS.UPDATE_SOURCE_METADATA, { inclusionId: granite.primaryInclusionId, contextId: VILLA, description: 'Dark' });
    for (const inclusionId of [granite.primaryInclusionId, alone.inclusionId]) await send(DESKTOP_IPC_CHANNELS.REMOVE_INCLUSION, { inclusionId, contextId: VILLA });
    await registry.observeConnection(granite.connectionId);
    expect(names(await list(VILLA, 'work_space'))).toEqual(['Brief.txt', 'Stone']);
    await expect(send(DESKTOP_IPC_CHANNELS.OPEN_VERIFIED_SOURCE, { sourceIdentityId: granite.sourceIdentityId, contextId: VILLA })).rejects.toThrow();

    // Someone who may only view brings nothing back.
    grant(VILLA, 'view');
    await expect(send(DESKTOP_IPC_CHANNELS.RESTORE_INCLUSION, { inclusionId: granite.primaryInclusionId, contextId: VILLA })).rejects.toThrow('Edit');
    grant(VILLA, 'edit');
    expect(await send(DESKTOP_IPC_CHANNELS.RESTORE_INCLUSION, { inclusionId: alone.inclusionId, contextId: VILLA })).toEqual({ restored: true });

    store.lockSession();
    signIn(ME);
    grant(VILLA, 'edit');
    await expect.poll(async () => names(await list(VILLA, 'work_space'))).toEqual(['Brief.txt', 'Single.txt', 'Stone']);
    await send(DESKTOP_IPC_CHANNELS.RESTORE_INCLUSION, { inclusionId: granite.primaryInclusionId, contextId: VILLA });
    expect(await list(VILLA, 'work_space')).toContainEqual(expect.objectContaining({ primaryInclusionId: granite.primaryInclusionId, displayName: 'Granite.txt', description: 'Dark', unsentDetails: ['description'] }));
    expect(await fs.readFile(path.join(folder, 'Stone', 'Granite.txt'), 'utf8')).toBe('granite');
    expect(await fs.readFile(single, 'utf8')).toBe('one');
  });

  it('knows which details the server has accepted, and which were written without a connection', async () => {
    await register(folder, ME, 'personal_workspace');
    const { primaryInclusionId: inclusionId } = (await list(ME, 'personal_workspace')).find((row) => row.displayName === 'Brief.txt')!;
    const now = async () => (await list(ME, 'personal_workspace')).find((row) => row.primaryInclusionId === inclusionId) as unknown as { unsentDetails: string[]; serverFieldRevisions?: Record<string, number> };
    const write = (patch: object) => send(DESKTOP_IPC_CHANNELS.UPDATE_SOURCE_METADATA, { inclusionId, contextId: ME, ...patch });
    const accepted = { description: 4, stage: 1, progress: 1, referenceNumber: 1 };
    await write({ description: 'From the server', serverFieldRevisions: accepted });
    expect(await now()).toMatchObject({ unsentDetails: [], serverFieldRevisions: accepted });
    await write({ description: 'Offline', progress: 'Complete' });
    expect(await now()).toMatchObject({ unsentDetails: ['description', 'progress'], serverFieldRevisions: accepted });
    await write({ description: 'Offline', serverFieldRevisions: { ...accepted, description: 5 } });
    expect((await now()).unsentDetails).toEqual(['progress']);
  });

  it('registers only what the person picks, once, and gives it to no other account', async () => {
    const first = await register(folder, ME, 'personal_workspace');
    expect(first.already).toBe(false);
    expect((await register(folder, ME, 'personal_workspace'))).toMatchObject({ already: true, connectionId: first.connectionId });
    expect(names(await list(ME, 'personal_workspace'))).toEqual(['Brief.txt', 'Granite.txt', 'Stone']);
    await expect(list(OTHER, 'personal_workspace')).rejects.toThrow('do not have access');
    expect(await send(DESKTOP_IPC_CHANNELS.LIST_SOURCE_CONNECTIONS, { contextId: ME, sectionScope: 'personal_workspace' })).toMatchObject({ connections: [{ displayName: 'References', isFolderRoot: true, state: 'connected', storageLocationLabel: folder }] });
    for (const whole of [path.parse(root).root, os.homedir()]) await expect(register(whole, ME, 'personal_workspace')).rejects.toThrow('not a whole drive');

    // Back after a restart for the same account, and never for the next one.
    signIn(OTHER);
    expect(await list(OTHER, 'personal_workspace')).toEqual([]);
    signIn(ME);
    expect(names(await list(ME, 'personal_workspace'))).toContain('Granite.txt');
  });

  it('adds a folder to a Project by reference: nothing is copied, moved or registered twice', async () => {
    await register(folder, ME, 'personal_workspace');
    const stone = (await list(ME, 'personal_workspace')).find((row) => row.displayName === 'Stone')!;
    const input = { inclusionId: stone.primaryInclusionId, contextId: ME, projectId: VILLA };
    // Two clicks at once.
    const results = await Promise.all([add(input), add(input)]);
    expect(results.map((r) => r.status).sort()).toEqual(['added', 'already']);
    expect(names(await list(VILLA, 'work_space'))).toEqual(['Granite.txt']);
    // It is the same physical file, not a second one.
    expect((await list(VILLA, 'work_space'))[0]!.sourceIdentityId).toBe((await list(ME, 'personal_workspace')).find((row) => row.displayName === 'Granite.txt')!.sourceIdentityId);
    expect((await fs.readdir(root)).filter((name) => !['keys'].includes(name) && !name.startsWith('device'))).toEqual(['References']);
    // A file inside the folder that the Project already shows.
    const granite = (await list(ME, 'personal_workspace')).find((row) => row.displayName === 'Granite.txt')!;
    expect((await add({ ...input, inclusionId: granite.primaryInclusionId })).status).toBe('already');

    // Undo takes the registration away and leaves the file and the Workspace as they were.
    await send(DESKTOP_IPC_CHANNELS.DISCONNECT_SOURCE, { connectionId: results.find((r) => r.status === 'added')!.connectionId, confirmDisconnect: true });
    expect(await list(VILLA, 'work_space')).toEqual([]);
    expect(await fs.readFile(path.join(folder, 'Stone', 'Granite.txt'), 'utf8')).toBe('granite');
    expect(names(await list(ME, 'personal_workspace'))).toContain('Granite.txt');
  });

  it('adds a registered folder itself, and never renames, moves or deletes it from here', async () => {
    const mine = await register(folder, ME, 'personal_workspace');
    expect((await add({ inclusionId: mine.connectionId, contextId: ME, projectId: VILLA })).status).toBe('added');
    expect(names(await list(VILLA, 'work_space'))).toEqual(['Brief.txt', 'Granite.txt', 'Stone']);
    expect((await add({ inclusionId: mine.connectionId, contextId: ME, projectId: VILLA })).status).toBe('already');
    for (const operation of ['rename', 'delete_from_storage'] as const) {
      await expect(send(DESKTOP_IPC_CHANNELS.PREPARE_FILE_ACTION, { operation, sourceIdentityId: mine.connectionId, sourceContextId: ME, destinationConnectionId: mine.connectionId, targetName: 'Gone', collisionPolicy: 'keep_both', confirmDeleteFromStorage: true })).rejects.toThrow('registered folder itself');
    }
    expect(await fs.readdir(folder)).toHaveLength(2);
  });

  it('checks the source and the Project every time', async () => {
    await register(folder, ME, 'personal_workspace');
    const brief = (await list(ME, 'personal_workspace')).find((row) => row.displayName === 'Brief.txt')!;
    const input = { inclusionId: brief.primaryInclusionId, contextId: ME, projectId: TOWER };
    await expect(add(input)).rejects.toThrow('You do not have permission to add files here.');
    grant(TOWER, 'view');
    await expect(add(input)).rejects.toThrow('You do not have permission to add files here.');
    await expect(add({ ...input, contextId: VILLA })).rejects.toThrow('cannot be added');
    expect(names(await list(TOWER, 'work_space'))).toEqual([]);

    // A file of a Project the person can only view cannot be passed on to another Project.
    grant(TOWER, 'edit');
    await register(folder, TOWER, 'work_space');
    grant(TOWER, 'view');
    const inTower = (await list(TOWER, 'work_space')).find((row) => row.displayName === 'Brief.txt')!;
    await expect(add({ inclusionId: inTower.primaryInclusionId, contextId: TOWER, projectId: VILLA })).rejects.toThrow('cannot add it to other Projects');
    expect(await list(VILLA, 'work_space')).toEqual([]);

    await fs.rm(path.join(folder, 'Brief.txt'));
    grant(TOWER, 'edit');
    await expect(add({ inclusionId: brief.primaryInclusionId, contextId: ME, projectId: VILLA })).rejects.toThrow();
    expect(await list(VILLA, 'work_space')).toEqual([]);
  });

  it('never lets a Workspace registration go around the Project that holds the same file', async () => {
    await register(folder, TOWER, 'work_space').catch(() => undefined);
    grant(TOWER, 'edit');
    await register(folder, TOWER, 'work_space');
    const mine = await register(folder, ME, 'personal_workspace');
    const brief = (await list(ME, 'personal_workspace')).find((row) => row.displayName === 'Brief.txt')!;
    const rename = (sourceContextId: string) => send<{ preparedActionId: string; confirmationId: string }>(DESKTOP_IPC_CHANNELS.PREPARE_FILE_ACTION, {
      operation: 'rename', sourceIdentityId: brief.sourceIdentityId, sourceContextId, destinationConnectionId: mine.connectionId, targetName: 'Changed.txt', collisionPolicy: 'keep_both' });
    const prepared = await rename(ME);
    // Access goes down after the change was prepared.
    grant(TOWER, 'view');
    await expect(send(DESKTOP_IPC_CHANNELS.EXECUTE_FILE_ACTION, prepared)).rejects.toThrow('no longer have the access');
    await expect(rename(ME)).rejects.toThrow('Edit access is needed');
    await expect(rename(TOWER)).rejects.toThrow('Edit access is needed');
    expect(await fs.readFile(path.join(folder, 'Brief.txt'), 'utf8')).toBe('brief');
    expect(await send(DESKTOP_IPC_CHANNELS.OPEN_VERIFIED_SOURCE, { sourceIdentityId: brief.sourceIdentityId, contextId: ME })).toMatchObject({ opened: true });
    grant(TOWER, 'edit');
    const again = await rename(ME);
    await send(DESKTOP_IPC_CHANNELS.EXECUTE_FILE_ACTION, again);
    expect((await fs.readdir(folder)).sort()).toEqual(['Changed.txt', 'Stone']);
  });

  it('copies and moves a whole folder with everything in it, and keeps the details of moved files', async () => {
    await register(folder, VILLA, 'work_space');
    const other = path.join(root, 'Archive');
    await fs.mkdir(path.join(other, 'Stone'), { recursive: true });
    const { connectionId: archive } = await register(other, VILLA, 'work_space');
    const find = async (name: string, connectionId?: string) => (await list(VILLA, 'work_space')).find((row) => row.displayName === name && (!connectionId || row.connectionId === connectionId))!;
    const act = async (operation: 'copy' | 'move', input: object) => {
      const prepared = await send<{ preparedActionId: string; confirmationId: string }>(DESKTOP_IPC_CHANNELS.PREPARE_FILE_ACTION, { operation, sourceContextId: VILLA, collisionPolicy: 'keep_both', ...input });
      return send<{ state: string; destinationInclusionId?: string }>(DESKTOP_IPC_CHANNELS.EXECUTE_FILE_ACTION, prepared);
    };
    const stone = await find('Stone', (await find('Brief.txt')).connectionId), granite = await find('Granite.txt');
    await send(DESKTOP_IPC_CHANNELS.UPDATE_SOURCE_METADATA, { inclusionId: granite.primaryInclusionId, contextId: VILLA, description: 'Dark' });
    const from = { sourceIdentityId: stone.sourceIdentityId, targetName: 'Stone' };

    // A folder with this name is there, so the copy gets another name. Nothing is replaced or mixed.
    expect((await act('copy', { ...from, destinationConnectionId: archive })).state).toBe('confirmed');
    expect(await fs.readFile(path.join(other, 'Stone (1)', 'Granite.txt'), 'utf8')).toBe('granite');
    expect(await fs.readdir(path.join(other, 'Stone'))).toEqual([]);
    await expect(act('copy', { ...from, destinationConnectionId: archive, collisionPolicy: 'replace', confirmReplace: true })).rejects.toThrow('not replaced');
    await expect(act('move', { ...from, destinationConnectionId: stone.connectionId, destinationFolderIdentityId: stone.sourceIdentityId })).rejects.toThrow('inside itself');
    expect((await act('copy', { ...from, destinationConnectionId: archive, collisionPolicy: 'skip' })).state).toBe('cancelled');

    const inside = await find('Stone (1)', archive);
    expect((await act('move', { ...from, destinationConnectionId: archive, destinationFolderIdentityId: inside.sourceIdentityId })).state).toBe('confirmed');
    expect(await fs.readFile(path.join(other, 'Stone (1)', 'Stone', 'Granite.txt'), 'utf8')).toBe('granite');
    await expect(fs.access(path.join(folder, 'Stone'))).rejects.toThrow();
    const moved = (await list(VILLA, 'work_space')).filter((row) => row.displayName === 'Granite.txt') as unknown as Array<{ description?: string; relativePath: string }>;
    expect(moved.find((row) => row.relativePath.split(/[\\/]/).includes('Stone'))?.description).toBe('Dark');
  });
});
