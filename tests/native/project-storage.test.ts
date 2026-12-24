import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fsSync from 'node:fs';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { asBrand, computeOfflineLeaseExpiryIso } from '@cwos/domain';
import { signOfflineLeaseBody } from '../../apps/api/src/modules/sync/sync.module';
import {
  LocalSqliteStore,
  ProjectStorage,
  SafeStorageKeyProvider,
  SourceCapabilityRegistry,
  assertProjectFolderName
} from '../../apps/desktop/main/index';

const ACCOUNT = '22222222-2222-4222-8222-000000000001';
const OTHER_ACCOUNT = '22222222-2222-4222-8222-000000000002';
const ORG = '11111111-1111-4111-8111-000000000001';
const DEVICE = '88888888-8888-4888-8888-000000000001';

/** The administrative share of this PC: a real network path without a second machine. */
const asNetworkPath = (local: string) => `\\\\localhost\\${local[0]}$${local.slice(2)}`;
const hasNetworkPath = process.platform === 'win32' && fsSync.existsSync(asNetworkPath(os.tmpdir()));

describe('Project storage on this computer (UX-101)', () => {
  let root: string;
  let studio: string;
  let opened: LocalSqliteStore[];
  let locked: string[];
  let nextPick: string | null;
  let picks: Array<{ title: string; defaultPath?: string }>;

  beforeEach(async () => {
    root = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'cwos-ux101-')));
    studio = path.join(root, 'Studio');
    await fs.mkdir(studio);
    opened = [];
    locked = [];
    picks = [];
    nextPick = null;
  });

  afterEach(async () => {
    for (const folder of locked) allowWriting(folder);
    for (const store of opened) store.close();
    await fs.rm(root, { recursive: true, force: true });
  });

  /** One start of the app: a new process memory on the same device database. */
  function start(options: { account?: string; unlock?: boolean; database?: string } = {}) {
    const account = options.account ?? ACCOUNT;
    // The product's own key provider. Only the operating system's key store is replaced.
    const keys = new SafeStorageKeyProvider(path.join(root, 'keys'), {
      isEncryptionAvailable: () => true,
      encryptString: (text) => Buffer.from(text, 'utf8'),
      decryptString: (data) => data.toString('utf8')
    });
    const store = new LocalSqliteStore(path.join(root, options.database ?? 'device.sqlite'), keys);
    opened.push(store);
    const registry = new SourceCapabilityRegistry();
    const storage = new ProjectStorage(store, registry, async (request) => {
      picks.push(request);
      return nextPick;
    });
    const signIn = (who = account, lifecycle: 'active' | 'restricted' = 'active') => {
      store.unlockSession({ accountId: who, orgId: ORG, deviceId: DEVICE, activationGeneration: 1, orgLifecycle: lifecycle, knownRevoked: false, role: 'owner' });
      const now = Date.now();
      const entitlement = new Date(now + 30 * 86_400_000).toISOString();
      const lease = {
        leaseId: crypto.randomUUID(), orgId: asBrand(ORG), accountId: asBrand(who), deviceId: asBrand(DEVICE), activationGeneration: 1,
        issuedAt: new Date(now).toISOString(), expiresAt: computeOfflineLeaseExpiryIso(now, entitlement), entitlementExpiresAt: entitlement
      };
      store.storeOfflineLease({ ...lease, signatureHex: signOfflineLeaseBody(lease) } as never);
      storage.restore();
    };
    if (options.unlock !== false) signIn();
    const quit = () => { store.close(); opened.splice(opened.indexOf(store), 1); };
    return { store, registry, storage, signIn, quit };
  }

  const pick = async (storage: ProjectStorage, folder: string, mode: 'create_new' | 'use_existing' = 'create_new', connectionId?: string) => {
    nextPick = folder;
    const choice = await storage.chooseFolder({ mode, ...(connectionId ? { connectionId } : {}) });
    if (choice.cancelled) throw new Error('unexpected cancel');
    return choice.folder;
  };
  const project = (name: string, locationId: string, mode: 'create_new' | 'use_existing' = 'create_new') => ({ projectId: crypto.randomUUID(), name, mode, locationId });
  const entries = (registry: SourceCapabilityRegistry, projectId: string) =>
    registry.listSectionEntries({ contextId: projectId, sectionScope: 'work_space' }).entries;
  const listing = () => fsSync.readdirSync(studio).sort();

  let refusal: { mockRestore: () => void } | null = null;
  function denyWriting(folder: string) {
    if (process.platform === 'win32') execFileSync('icacls', [folder, '/deny', `${os.userInfo().username}:(WD,AD)`], { stdio: 'ignore' });
    else fsSync.chmodSync(folder, 0o555);
    locked.push(folder);
    // Administrator accounts, as on build servers, can write anyway. The refusal then comes from here, with the system's own error.
    const probe = path.join(folder, 'probe');
    try { fsSync.mkdirSync(probe); } catch { return; }
    fsSync.rmdirSync(probe);
    const mkdir = fs.mkdir;
    refusal = vi.spyOn(fs, 'mkdir').mockImplementation(async (target, options) => {
      if (path.dirname(String(target)) === folder) throw Object.assign(new Error(`EPERM: operation not permitted, mkdir '${String(target)}'`), { code: 'EPERM' });
      return mkdir(target, options);
    });
  }
  function allowWriting(folder: string) {
    refusal?.mockRestore();
    refusal = null;
    if (process.platform === 'win32') execFileSync('icacls', [folder, '/remove:d', os.userInfo().username], { stdio: 'ignore' });
    else fsSync.chmodSync(folder, 0o755);
  }

  it('offers Local Disk on a clean profile, and after a restart, without registering or reading anything', async () => {
    const first = start();
    expect(await first.storage.overview()).toEqual({ localDisk: { state: 'connected' }, recentFolders: [], connections: [] });
    expect(first.store.listStorageRecords('source')).toEqual([]);
    expect(first.store.listStorageRecords('location')).toEqual([]);
    expect(first.registry.listFolderRoots('work_space')).toEqual([]);
    first.quit();
    expect((await start().storage.overview()).localDisk.state).toBe('connected');
  });

  it('creates the real folder, saves the Project with it, and shows both after a restart', async () => {
    const app = start();
    const folder = await pick(app.storage, studio);
    expect(folder).toMatchObject({ provider: 'local_disk', path: studio, state: 'connected' });
    expect(listing()).toEqual([]); // the write check left nothing behind
    const input = project('Harbour House', folder.locationId);
    const made = await app.storage.createProject(input);
    expect(made.folderPath).toBe(path.join(studio, 'Harbour House'));
    expect(listing()).toEqual(['Harbour House']);
    expect(app.store.listRecords()).toMatchObject([{ recordKind: 'project', recordId: input.projectId, title: 'Harbour House' }]);

    const plan = path.join(made.folderPath, 'Plan.dwg');
    await fs.writeFile(plan, 'DWG');
    await app.registry.observeConnection(made.connectionId);
    const before = entries(app.registry, input.projectId)[0]!;
    app.registry.setSectionMetadata(before.primaryInclusionId, input.projectId, { stage: 'Tender' });
    app.quit();

    const again = start();
    expect(again.registry.listConnections({ contextId: input.projectId, sectionScope: 'work_space' })).toHaveLength(1);
    expect(entries(again.registry, input.projectId)).toMatchObject([{ displayName: 'Plan.dwg', stage: 'Tender', primaryInclusionId: before.primaryInclusionId }]);
    await again.registry.observeConnection(made.connectionId);
    expect(entries(again.registry, input.projectId)).toMatchObject([{ displayName: 'Plan.dwg', stage: 'Tender', primaryInclusionId: before.primaryInclusionId }]);
    expect((await again.storage.overview()).recentFolders).toMatchObject([{ path: studio, state: 'connected' }]);
    expect(await fs.readFile(plan, 'utf8')).toBe('DWG');
  });

  it('links an existing folder without changing it, and never twice', async () => {
    const existing = path.join(studio, 'Old Mill');
    await fs.mkdir(existing);
    await fs.writeFile(path.join(existing, 'Survey.pdf'), 'PDF');
    const app = start();
    const input = project('Old Mill refurbishment', (await pick(app.storage, existing, 'use_existing')).locationId, 'use_existing');
    await app.storage.createProject(input);
    expect(entries(app.registry, input.projectId).map((e) => e.displayName)).toEqual(['Survey.pdf']);
    expect(listing()).toEqual(['Old Mill']);
    expect(fsSync.readdirSync(existing)).toEqual(['Survey.pdf']);
    await expect(pick(app.storage, existing, 'use_existing')).rejects.toThrow('already belongs to a Project');
    // Its parent was never chosen, so it is not offered as a place for the next Project.
    expect((await app.storage.overview()).recentFolders).toEqual([]);
  });

  it('never overwrites a folder that exists', async () => {
    const taken = path.join(studio, 'Harbour House');
    await fs.mkdir(taken);
    await fs.writeFile(path.join(taken, 'keep.txt'), 'keep');
    const app = start();
    const folder = await pick(app.storage, studio);
    await expect(app.storage.createProject(project('Harbour House', folder.locationId))).rejects.toThrow('already exists');
    expect(await fs.readFile(path.join(taken, 'keep.txt'), 'utf8')).toBe('keep');
    expect(app.store.listRecords()).toEqual([]);
    expect(app.registry.listFolderRoots('work_space')).toEqual([]);
  });

  it('explains a read-only folder and creates nothing', async () => {
    denyWriting(studio);
    const app = start();
    const folder = await pick(app.storage, studio);
    expect(folder.state).toBe('read_only');
    await expect(app.storage.createProject(project('Harbour House', folder.locationId))).rejects.toThrow('It is read-only for you');
    allowWriting(studio);
    expect(listing()).toEqual([]);
    expect(app.store.listRecords()).toEqual([]);
  });

  it('creates nothing when the folder dialog is cancelled', async () => {
    const app = start();
    expect(await app.storage.chooseFolder({ mode: 'create_new' })).toEqual({ cancelled: true });
    expect(listing()).toEqual([]);
    expect(app.store.listRecords()).toEqual([]);
    expect(app.store.listStorageRecords('location')).toEqual([]);
  });

  it('leaves no folder and no registration behind when the Project cannot be saved', async () => {
    const app = start();
    const folder = await pick(app.storage, studio);
    app.store.saveDraftAndEnqueueOp = () => { throw new Error('disk full'); };
    await expect(app.storage.createProject(project('Harbour House', folder.locationId))).rejects.toThrow('disk full');
    expect(listing()).toEqual([]);
    expect(app.registry.listFolderRoots('work_space')).toEqual([]);
    expect(app.store.listStorageRecords('source')).toEqual([]);
  });

  it('refuses whole drives, the personal folder and unsafe names', async () => {
    const app = start();
    for (const folder of [path.parse(root).root, os.homedir(), path.dirname(os.homedir())]) {
      await expect(pick(app.storage, folder, 'use_existing')).rejects.toThrow('not a whole drive or your personal folder');
    }
    for (const name of ['..', 'a/b', 'a\\b', 'CON', 'nul.txt', 'ends.', 'what?', 'x'.repeat(121), 'bell\u0007']) {
      expect(() => assertProjectFolderName(name), name).toThrow('cannot have this name');
    }
    expect(() => assertProjectFolderName('Harbour House 2026 (Phase 1) – Süd')).not.toThrow();
  });

  it('accepts only folders a person picked in this session or used before', async () => {
    const app = start();
    await expect(app.storage.createProject(project('Harbour House', crypto.randomUUID()))).rejects.toThrow('Choose the folder again');
    const folder = await pick(app.storage, studio);
    app.quit();
    await expect(start().storage.createProject(project('Harbour House', folder.locationId))).rejects.toThrow('Choose the folder again');
  });

  it('keeps accounts apart on a shared computer and clears memory on lock', async () => {
    const app = start();
    const input = project('Harbour House', (await pick(app.storage, studio)).locationId);
    await app.storage.createProject(input);
    app.store.lockSession();
    expect(app.registry.listFolderRoots('work_space')).toEqual([]);
    await expect(app.storage.overview()).rejects.toThrow('locked');
    app.signIn(OTHER_ACCOUNT);
    expect((await app.storage.overview()).recentFolders).toEqual([]);
    expect(app.registry.listFolderRoots('work_space')).toEqual([]);
    app.signIn(ACCOUNT);
    expect(app.registry.listFolderRoots('work_space')).toEqual([path.join(studio, 'Harbour House')]);
  });

  it('stores paths encrypted on the device and keeps them readable after the key is rotated', async () => {
    const app = start();
    await app.storage.createProject(project('Harbour House', (await pick(app.storage, studio)).locationId));
    app.store.rekeyActiveAccount();
    expect((await app.storage.overview()).recentFolders).toMatchObject([{ path: studio }]);
    app.quit();
    for (const file of fsSync.readdirSync(root).filter((name) => name.startsWith('device.sqlite'))) {
      expect(fsSync.readFileSync(path.join(root, file)).includes('Harbour House')).toBe(false);
    }
  });

  it('works offline with a valid lease and stops when it has run out or the Organisation is read-only', async () => {
    const app = start(); // no server exists in this test
    const folder = await pick(app.storage, studio);
    await app.storage.createProject(project('Offline House', folder.locationId));
    expect(listing()).toEqual(['Offline House']);
    app.store.evaluateCurrentOfflineLease = () => ({ status: { valid: false, reason: 'expired' }, lease: null }) as never;
    await expect(app.storage.createProject(project('Late House', folder.locationId))).rejects.toThrow('Connect to the internet once');
    app.store.lockSession();
    app.signIn(ACCOUNT, 'restricted');
    expect((await app.storage.overview()).localDisk.state).toBe('connected');
    await expect(app.storage.chooseFolder({ mode: 'create_new' })).rejects.toThrow('read-only');
    await expect(app.storage.connect('nas')).rejects.toThrow('read-only');
    expect(listing()).toEqual(['Offline House']);
  });

  it('does not report the folders of another computer', async () => {
    const first = start();
    const input = project('Harbour House', (await pick(first.storage, studio)).locationId);
    await first.storage.createProject(input);
    const second = start({ database: 'second-computer.sqlite' });
    expect(await second.storage.overview()).toEqual({ localDisk: { state: 'connected' }, recentFolders: [], connections: [] });
    expect(second.registry.listConnections({ contextId: input.projectId, sectionScope: 'work_space' })).toEqual([]);
  });

  it('accepts cloud folders only where the provider keeps them, and beside Local Disk', async () => {
    const app = start();
    nextPick = studio;
    await expect(app.storage.connect('dropbox')).rejects.toThrow('not inside Dropbox');
    await expect(app.storage.connect('google_drive')).rejects.toThrow('not inside Google Drive');
    nextPick = path.join(root, 'OneDrive - Meridian', 'Projects');
    await fs.mkdir(nextPick, { recursive: true });
    const choice = await app.storage.connect('onedrive');
    if (choice.cancelled) throw new Error('unexpected cancel');
    await app.storage.createProject(project('Cloud House', choice.folder.locationId));
    expect(fsSync.existsSync(path.join(nextPick, 'Cloud House'))).toBe(true);

    const overview = await app.storage.overview();
    expect(overview.localDisk.state).toBe('connected');
    expect(overview.connections).toMatchObject([{ provider: 'onedrive', state: 'connected' }]);
    // A folder inside the connection can hold a Project without becoming a second connection.
    const inner = path.join(root, 'OneDrive - Meridian', 'Projects', '2026');
    await fs.mkdir(path.join(inner, 'Old Mill'), { recursive: true });
    await app.storage.createProject(project('Inner House', (await pick(app.storage, inner, 'create_new', choice.folder.locationId)).locationId));
    await app.storage.createProject(project('Old Mill', (await pick(app.storage, path.join(inner, 'Old Mill'), 'use_existing', choice.folder.locationId)).locationId, 'use_existing'));
    expect((await app.storage.overview()).connections).toHaveLength(1);
    // The connection limits its own folder dialog.
    nextPick = studio;
    await expect(app.storage.chooseFolder({ mode: 'create_new', connectionId: choice.folder.locationId })).rejects.toThrow('Choose a folder inside Projects');
    app.storage.disconnect(choice.folder.locationId);
    expect((await app.storage.overview()).connections).toEqual([]);
    expect(fsSync.existsSync(path.join(root, 'OneDrive - Meridian', 'Projects', 'Cloud House'))).toBe(true);
    await app.storage.createProject(project('Local House', (await pick(app.storage, studio)).locationId));
    expect(listing()).toEqual(['Local House']);
  });

  it.skipIf(!hasNetworkPath)('keeps network storage optional and local Projects working when it is gone', async () => {
    const shared = path.join(root, 'Shared');
    await fs.mkdir(shared);
    const app = start();
    nextPick = shared;
    await expect(app.storage.connect('nas')).rejects.toThrow('This folder is on this computer');
    nextPick = asNetworkPath(shared);
    const nas = await app.storage.connect('nas');
    if (nas.cancelled) throw new Error('unexpected cancel');
    expect(nas.folder).toMatchObject({ provider: 'nas', state: 'connected' });
    const onNas = project('Network House', nas.folder.locationId);
    const made = await app.storage.createProject(onNas);
    expect(app.registry.getConnection(made.connectionId).providerKind).toBe('nas_smb');
    expect(fsSync.existsSync(path.join(shared, 'Network House'))).toBe(true);

    await fs.rename(shared, `${shared}-gone`);
    app.quit();
    const again = start();
    const overview = await again.storage.overview();
    expect(overview.localDisk.state).toBe('connected');
    expect(overview.connections).toMatchObject([{ provider: 'nas', state: 'unavailable' }]);
    await expect(again.storage.createProject(project('Second', nas.folder.locationId))).rejects.toThrow('cannot be reached');
    await again.storage.createProject(project('Local House', (await pick(again.storage, studio)).locationId));
    expect(listing()).toEqual(['Local House']);

    await fs.rename(`${shared}-gone`, shared);
    expect((await again.storage.recheck(nas.folder.locationId)).state).toBe('connected');
  });

  it('tells the server the folder name but never a path, and continues after a failure', async () => {
    const app = start();
    const input = project('Harbour House', (await pick(app.storage, studio)).locationId);
    await app.storage.createProject(input);
    const sent: Array<{ route: string; body: Record<string, unknown> }> = [];
    let failOn: string | null = '/v1/sources/inclusions';
    const request = async (route: string, body: Record<string, unknown>) => {
      if (route === failOn) throw new Error('offline');
      sent.push({ route, body });
      return { connectionId: 'c'.repeat(8), physicalIdentityId: 'i'.repeat(8) };
    };
    await app.storage.publish(request);
    expect(sent).toEqual([]); // the Project itself has not been accepted yet

    const records = app.store.listRecords();
    app.store.listRecords = () => records.map((record) => ({ ...record, syncState: 'server_accepted' }));
    await app.storage.publish(request);
    failOn = null;
    await app.storage.publish(request);
    await app.storage.publish(request);
    // The folder itself, then once what is in it.
    expect(sent.map((item) => item.route)).toEqual(['/v1/sources', '/v1/sources/identities', '/v1/sources/inclusions', '/v1/sources/connections/cccccccc/contents']);
    expect(sent[2]!.body).toMatchObject({ projectId: input.projectId, displayNameSnapshot: 'Harbour House', isFolderRoot: true });
    const text = JSON.stringify(sent);
    expect(text).not.toContain('Studio');
    expect(text).not.toContain(os.userInfo().username);
  });
});
