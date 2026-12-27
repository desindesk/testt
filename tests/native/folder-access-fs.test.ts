import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { DESKTOP_IPC_CHANNELS } from '@cwos/desktop-contracts';
import { SafeStorageKeyProvider } from '../../apps/desktop/main/auth/key-provider';
import { DesktopIpcBroker } from '../../apps/desktop/main/ipc/ipc-broker';
import { LocalSqliteStore } from '../../apps/desktop/main/local-data/sqlite-store';
import { FileOperationsBroker } from '../../apps/desktop/main/operations/file-operations-broker';
import { SourceCapabilityRegistry } from '../../apps/desktop/main/source-registry/capability-registry';
import { ProjectStorage } from '../../apps/desktop/main/storage/project-storage';

const ORG = crypto.randomUUID(), ME = crypto.randomUUID(), VILLA = crypto.randomUUID(), SERVER = crypto.randomUUID(), ORIGIN = 'app://creativework';
let root: string, folder: string, store: LocalSqliteStore, registry: SourceCapabilityRegistry, operations: FileOperationsBroker, broker: DesktopIpcBroker, connectionId: string;

const grant = (effectiveAccess: 'view' | 'edit' | 'full') => store.upsertProjectAccessSnapshots([{ projectId: VILLA, effectiveAccess, provenance: 'explicit_direct_grant' }] as never);
const send = <T>(channel: string, input: unknown) => broker.dispatch(channel, { senderOriginUrl: ORIGIN } as never, input) as Promise<T>;
const list = async () => (await send<{ entries: Array<{ sourceIdentityId: string; displayName: string; relativePath: string }> }>(DESKTOP_IPC_CHANNELS.LIST_SOURCE_ENTRIES, { contextId: VILLA, sectionScope: 'work_space' })).entries;
const mark = (place: string) => crypto.createHash('sha256').update(`${SERVER}/${place.toLowerCase()}`).digest('hex');

beforeEach(async () => {
  root = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'cwos-folder-access-')));
  folder = path.join(root, 'Villa');
  await fs.mkdir(path.join(folder, 'Office', 'Fees'), { recursive: true });
  await fs.writeFile(path.join(folder, 'Office', 'Fees', 'Offer.txt'), 'offer');
  await fs.writeFile(path.join(folder, 'Plan.txt'), 'plan');
  const keys = new SafeStorageKeyProvider(path.join(root, 'keys'), { isEncryptionAvailable: () => true, encryptString: (t) => Buffer.from(t, 'utf8'), decryptString: (d) => d.toString('utf8') });
  store = new LocalSqliteStore(path.join(root, 'device.sqlite'), keys);
  registry = new SourceCapabilityRegistry();
  operations = new FileOperationsBroker(registry, store);
  const storage = new ProjectStorage(store, registry, async () => null);
  broker = new DesktopIpcBroker([ORIGIN], store, registry, operations, { promptFolderSelection: async () => ({ cancelled: false, folderPath: folder }), promptFilesSelection: async () => ({ cancelled: true, filePaths: [] }), openPathWithOs: async () => ({ opened: true }) });
  store.unlockSession({ accountId: ME, orgId: ORG, deviceId: crypto.randomUUID(), activationGeneration: 1, orgLifecycle: 'active', knownRevoked: false, role: 'member' });
  storage.restore();
  grant('edit');
  // As on the computer of a colleague: the folder has an id here and another one on the server.
  connectionId = (await registry.connectFolder({ contextId: VILLA, folderPath: folder, providerKind: 'local_fs', sectionScope: 'work_space', mapsConnectionId: SERVER })).connectionId;
});
afterEach(async () => { store.close(); await fs.rm(root, { recursive: true, force: true }); });

it('a closed folder is not in the list, its files do not open, and the folder around it stays where it is', async () => {
  const before = await list();
  const offer = before.find((one) => one.displayName === 'Offer.txt')!, office = before.find((one) => one.displayName === 'Office')!;
  expect(before.map((one) => one.displayName)).toContain('Fees');
  expect(registry.serverIdOf(connectionId)).toBe(SERVER);
  registry.setClosedFolders([mark('Office/Fees')]);
  expect((await list()).map((one) => one.displayName)).not.toEqual(expect.arrayContaining(['Fees']));
  expect((await list()).map((one) => one.displayName)).not.toEqual(expect.arrayContaining(['Offer.txt']));
  expect((await list()).map((one) => one.displayName)).toEqual(expect.arrayContaining(['Office', 'Plan.txt']));
  expect(() => registry.resolveVerifiedSourcePath(offer.sourceIdentityId, VILLA)).toThrow();
  await expect(send(DESKTOP_IPC_CHANNELS.OPEN_VERIFIED_SOURCE, { sourceIdentityId: offer.sourceIdentityId, contextId: VILLA })).rejects.toThrow();
  expect(registry.hasClosedInside(connectionId, office.relativePath)).toBe(true);
  expect(await fs.readFile(path.join(folder, 'Office/Fees/Offer.txt'), 'utf8')).toBe('offer');
  registry.setClosedFolders([]);
  expect((await list()).map((one) => one.displayName)).toContain('Offer.txt');
});

it('View opens a copy that cannot be saved over, Edit opens the file itself', async () => {
  const plan = (await list()).find((one) => one.displayName === 'Plan.txt')!;
  const open = () => operations.copyForReading({ sourceIdentityId: plan.sourceIdentityId, contextId: VILLA }, path.join(folder, 'Plan.txt'), path.join(root, 'copies'));
  expect(await open()).toBeNull();
  grant('view');
  const copy = (await open())!;
  expect(copy).not.toBe(path.join(folder, 'Plan.txt'));
  expect(await fs.readFile(copy, 'utf8')).toBe('plan');
  expect((await fs.stat(copy)).mode & 0o222).toBe(0);
});
