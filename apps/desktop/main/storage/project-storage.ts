import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import type {
  ChooseProjectFolderInput,
  CloudFolder,
  CreateProjectInFolderInput,
  ExternalStorageProvider,
  StorageFolderChoice,
  StorageLocationState,
  StorageLocationSummary,
  StorageOverview,
  StorageProvider
} from '@cwos/desktop-contracts';
import { DomainError } from '@cwos/domain';
import type { CloudStorageProviderKind } from '../providers/cloud-oauth';
import type { CloudAccounts } from './cloud-accounts';
import type { LocalSqliteStore } from '../local-data/sqlite-store';
import {
  SourceCapabilityRegistry,
  SourceConnectionSnapshot,
  assertNotWholeDisk,
  isNetworkUncOrSmbPath
} from '../source-registry/capability-registry';

interface SavedLocation {
  locationId: string;
  provider: StorageProvider;
  name: string;
  path: string;
  writable: boolean;
  lastUsedAt: string;
  /** A signed-in cloud account. `path` is its address, not a folder of this computer. */
  account?: boolean;
}

/** Sends one request to the CWOS API with the signed-in session. */
export type PublishRequest = (path: string, body: Record<string, unknown>) => Promise<Record<string, unknown>>;

/** Marks a server registration that stands for one Project folder, not for a storage connection. */
export const PROJECT_FOLDER_ACCOUNT_REF = 'project-folder';

type SourcePlace = 'work_space' | 'project_documents' | 'organisation_library' | 'project_library' | 'personal_workspace';
const CLOUD_TOP: Record<CloudStorageProviderKind, string> = { google_drive: 'root', onedrive: 'root', dropbox: '/' };
const RECENT_LOCAL_FOLDERS = 5;
const CONTENTS_AT_ONCE = 1000;
const CHECK_TIMEOUT_MS = 5000;
const PROVIDER_LABEL: Record<ExternalStorageProvider, string> = {
  nas: 'Network Storage',
  google_drive: 'Google Drive',
  onedrive: 'OneDrive',
  dropbox: 'Dropbox'
};
/** Google Drive for desktop translates the name of its top folder. */
const GOOGLE_TOP_FOLDERS = /^(my drive|meine ablage|mon drive|mi unidad|il mio drive|meu drive|o meu disco|mijn drive|min enhet|mit drev|min disk|mój dysk)$/i;

const samePath = (a: string, b: string) =>
  process.platform === 'linux' ? a === b : a.toLowerCase() === b.toLowerCase();

const realPath = (target: string) => fs.realpath(target).catch(() => path.resolve(target));

/** Folder names every supported system can store. */
export function assertProjectFolderName(name: string): void {
  if (
    !name ||
    name.length > 120 ||
    /[<>:"/\\|?*]/.test(name) ||
    [...name].some((char) => char.charCodeAt(0) < 32) ||
    /[. ]$/.test(name) ||
    /^\.+$/.test(name) ||
    /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\.|$)/i.test(name)
  ) {
    throw new DomainError(
      'VALIDATION_ERROR',
      'A folder cannot have this name. Remove characters such as / \\ : * ? " < > | and any dot or space at the end.'
    );
  }
}

/** Mapped drives such as Z: resolve to their \\server\share path. */
async function isNetworkFolder(target: string): Promise<boolean> {
  return isNetworkUncOrSmbPath(target) || isNetworkUncOrSmbPath(await realPath(target));
}

async function isInsideCloudFolder(provider: 'google_drive' | 'onedrive' | 'dropbox', target: string): Promise<boolean> {
  const parts = path.resolve(target).split(/[\\/]/).filter(Boolean);
  if (provider === 'dropbox') return parts.some((part) => /^dropbox\b/i.test(part));
  if (provider === 'onedrive') return parts.some((part) => /^onedrive\b/i.test(part));
  if (parts.some((part) => /^google ?drive\b/i.test(part) || GOOGLE_TOP_FOLDERS.test(part))) return true;
  return fs.access(path.join(path.parse(target).root, '.shortcut-targets-by-id')).then(() => true, () => false);
}

/** Windows reports read-only folders as writable, so the only honest check is to write. The probe is removed at once. */
async function canWrite(folder: string): Promise<boolean> {
  const probe = path.join(folder, `.cwos-write-check-${crypto.randomUUID()}`);
  try {
    await fs.mkdir(probe);
  } catch {
    return false;
  }
  await fs.rmdir(probe).catch(() => undefined);
  return true;
}

/**
 * Where Projects live on this computer (UX-101).
 * - Local Disk is built in: it is offered at once and nothing is registered, scanned or read until a person picks a folder.
 * - Network and cloud folders are optional connections, kept per account on this device.
 * - Creating a Project makes or links its real folder, registers it and saves the Project, or leaves nothing behind.
 * Paths stay on this device. The server learns only that a Project has a folder, and its name.
 */
export class ProjectStorage {
  private readonly picked = new Map<string, SavedLocation>();
  private readonly pendingChecks = new Map<string, Promise<StorageLocationState>>();
  private restoredFor: string | null = null;
  private publishing: Promise<void> | null = null;
  private publishAgain = false;
  /** Something registered here changed, so the server may have to hear about it. */
  onSourcesChanged?: () => void;

  constructor(
    private readonly store: LocalSqliteStore,
    private readonly registry: SourceCapabilityRegistry,
    private readonly pickFolder: (options: { title: string; defaultPath?: string }) => Promise<string | null>,
    private readonly cloud?: CloudAccounts
  ) {
    registry.onConnectionChanged = (connectionId) => {
      this.saveSource(connectionId);
      this.onSourcesChanged?.();
    };
    store.onSessionLocked(() => this.forgetSession());
  }

  // --- Sources across restarts ---

  private sessionKey(): string {
    const session = this.store.getActiveSession();
    return `${session.accountId}:${session.orgId}`;
  }

  private forgetSession(): void {
    this.registry.clear();
    this.picked.clear();
    this.restoredFor = null;
  }

  private saveSource(connectionId: string): void {
    if (this.store.isLocked() || this.restoredFor !== this.sessionKey()) return;
    const snapshot = this.registry.snapshotConnection(connectionId);
    if (snapshot) this.store.saveStorageRecord('source', connectionId, snapshot);
    else this.store.deleteStorageRecord('source', connectionId);
  }

  /** Brings back the folders this account registered on this device. Safe to call after every sign in. */
  restore(): void {
    const key = this.sessionKey();
    if (this.restoredFor === key) return;
    this.forgetSession();
    this.restoredFor = key;
    const snapshots = this.store.listStorageRecords<SourceConnectionSnapshot>('source');
    for (const snapshot of snapshots) this.registry.restoreConnection(snapshot);
    // Local folders first, so an unreachable network share cannot hold them up.
    const ids = snapshots
      .sort((a, b) => Number(a.connection.providerKind === 'nas_smb') - Number(b.connection.providerKind === 'nas_smb'))
      .map((snapshot) => snapshot.connection.connectionId);
    void (async () => {
      for (const id of ids) await this.registry.observeConnection(id).catch(() => undefined);
    })();
  }

  /** Deletes what is known about a disconnected folder here, and remembers to ask the server for the same. */
  forgetSource(connectionId: string): { inclusionIds: string[] } {
    const serverConnectionId = this.registry.getConnection(connectionId).publication?.serverConnectionId;
    const forgotten = this.registry.forgetSource(connectionId);
    if (serverConnectionId) this.store.saveStorageRecord('forgotten', serverConnectionId, { serverConnectionId });
    return forgotten;
  }

  // --- Locations ---

  private saved(): SavedLocation[] {
    return this.store
      .listStorageRecords<SavedLocation>('location')
      .sort((a, b) => b.lastUsedAt.localeCompare(a.lastUsedAt));
  }

  private find(locationId: string): SavedLocation {
    const found = this.picked.get(locationId) ?? this.saved().find((item) => item.locationId === locationId);
    if (!found) throw new DomainError('NOT_FOUND', 'Choose the folder again.');
    return found;
  }

  /** An unreachable share can block for a long time, so a location never has more than one check running. */
  private async check(location: SavedLocation, write: boolean): Promise<StorageLocationState> {
    if (location.account) return (await this.cloud?.token(location.locationId)) ? 'connected' : 'unavailable';
    const key = `${write}:${location.path}`;
    let running = this.pendingChecks.get(key);
    if (!running) {
      running = (async (): Promise<StorageLocationState> => {
        const stat = await fs.stat(location.path).catch(() => null);
        if (!stat?.isDirectory()) return 'unavailable';
        return (write ? await canWrite(location.path) : location.writable) ? 'connected' : 'read_only';
      })().finally(() => this.pendingChecks.delete(key));
      this.pendingChecks.set(key, running);
    }
    let timer: NodeJS.Timeout | undefined;
    const timeout = new Promise<StorageLocationState>((resolve) => {
      timer = setTimeout(() => resolve('unavailable'), CHECK_TIMEOUT_MS);
    });
    return Promise.race([running, timeout]).finally(() => clearTimeout(timer));
  }

  private async summary(location: SavedLocation, write = false): Promise<StorageLocationSummary> {
    const { locationId, provider, name, path: folder } = location;
    return { locationId, provider, name, path: folder, state: await this.check(location, write), ...(location.account ? { account: true } : {}) };
  }

  private assertCanChange(): void {
    const session = this.store.getActiveSession();
    if (session.knownRevoked || session.orgLifecycle !== 'active') {
      throw new DomainError('RESTRICTED_READ_ONLY', 'This Organisation is read-only.');
    }
  }

  async overview(): Promise<StorageOverview> {
    this.store.getActiveSession();
    const saved = this.saved();
    const local = saved.filter((item) => item.provider === 'local_disk').slice(0, RECENT_LOCAL_FOLDERS);
    const [recentFolders, connections] = await Promise.all([
      Promise.all(local.map((item) => this.summary(item))),
      Promise.all(saved.filter((item) => item.provider !== 'local_disk').map((item) => this.summary(item)))
    ]);
    return {
      localDisk: { state: 'connected' },
      recentFolders: recentFolders.filter((item) => item.state !== 'unavailable'),
      connections: connections.sort((a, b) => a.name.localeCompare(b.name)),
      ...(this.cloud?.offered().length ? { signInTo: this.cloud.offered() } : {})
    };
  }

  private async remember(provider: StorageProvider, folder: string): Promise<SavedLocation> {
    const resolved = path.resolve(folder);
    const known = this.saved().find((item) => item.provider === provider && samePath(item.path, resolved));
    const location: SavedLocation = {
      locationId: known?.locationId ?? crypto.randomUUID(),
      provider,
      name: path.basename(resolved) || resolved,
      path: resolved,
      writable: false,
      lastUsedAt: new Date().toISOString()
    };
    location.writable = (await this.check(location, true)) === 'connected';
    return location;
  }

  private async assertInside(connection: SavedLocation, folder: string): Promise<void> {
    const inside = path.relative(await realPath(connection.path), await realPath(folder));
    if (inside === '..' || inside.startsWith(`..${path.sep}`) || path.isAbsolute(inside)) {
      throw new DomainError('VALIDATION_ERROR', `Choose a folder inside ${connection.name}.`);
    }
  }

  /** A folder inside one connected storage, for a Project or for Workspace. Null when the person cancels. */
  async pickInside(locationId: string): Promise<string | null> {
    this.assertCanChange();
    const connection = this.find(locationId);
    if (connection.account) throw new DomainError('VALIDATION_ERROR', 'Choose a folder of this account in the app.');
    if ((await this.check(connection, false)) === 'unavailable') throw new DomainError('PRECONDITION_FAILED', `${connection.name} cannot be reached now.`);
    const folder = await this.pickFolder({ title: `Choose a folder in ${connection.name}`, defaultPath: connection.path });
    if (folder) await this.assertInside(connection, folder);
    return folder;
  }

  /** Picking a folder authorises it for this session only. It is saved once a Project uses it. */
  async chooseFolder(input: ChooseProjectFolderInput): Promise<StorageFolderChoice> {
    this.assertCanChange();
    const connection = input.connectionId ? this.find(input.connectionId) : null;
    if (connection?.account) throw new DomainError('VALIDATION_ERROR', 'A new Project needs a folder on this computer or on your network.');
    const folder = await this.pickFolder({
      title: input.mode === 'use_existing' ? 'Choose the Project folder' : 'Choose where to save this Project',
      defaultPath: connection?.path ?? this.saved().find((item) => item.provider === 'local_disk')?.path
    });
    if (!folder) return { cancelled: true };
    if (connection) await this.assertInside(connection, folder);
    if (input.mode === 'use_existing') await this.assertUsableAsProject(folder);
    const location = await this.remember(connection?.provider ?? 'local_disk', folder);
    this.picked.set(location.locationId, location);
    return { cancelled: false, folder: await this.summary(location) };
  }

  async connect(provider: ExternalStorageProvider): Promise<StorageFolderChoice> {
    this.assertCanChange();
    const label = PROVIDER_LABEL[provider];
    const folder = await this.pickFolder({
      title: provider === 'nas' ? 'Choose a folder on your network storage' : `Choose a folder that ${label} keeps on this computer`
    });
    if (!folder) return { cancelled: true };
    if (provider === 'nas') {
      // macOS and Linux mount shares as ordinary folders, so there the person's choice of a mounted volume counts.
      const mounted = process.platform !== 'win32' && /^\/(Volumes|mnt|media|net)\//.test(folder);
      if (!mounted && !(await isNetworkFolder(folder))) {
        throw new DomainError('VALIDATION_ERROR', 'This folder is on this computer. Local Disk already covers it. Choose a folder on a network drive or share.');
      }
    } else if (!(await isInsideCloudFolder(provider, folder))) {
      throw new DomainError('VALIDATION_ERROR', `This folder is not inside ${label}. Install the ${label} app on this computer, then choose a folder inside it.`);
    }
    const location = await this.remember(provider, folder);
    this.store.saveStorageRecord('location', location.locationId, location);
    return { cancelled: false, folder: await this.summary(location) };
  }

  /** The provider's own page asks the person. Signing in to the same account again renews it and adds nothing. */
  async signInToCloud(provider: CloudStorageProviderKind): Promise<StorageFolderChoice> {
    this.assertCanChange();
    if (!this.cloud) throw new DomainError('PRECONDITION_FAILED', 'Cloud sign-in is not available here.');
    const fresh = crypto.randomUUID();
    const signedIn = await this.cloud.signIn(provider, fresh);
    if (!signedIn) return { cancelled: true };
    const known = this.saved().find((item) => item.account && item.provider === provider && item.path === signedIn.email);
    if (known) this.cloud.adopt(fresh, known.locationId);
    const location: SavedLocation = { locationId: known?.locationId ?? fresh, provider, name: PROVIDER_LABEL[provider], path: signedIn.email, writable: true, lastUsedAt: new Date().toISOString(), account: true };
    this.store.saveStorageRecord('location', location.locationId, location);
    for (const id of this.registry.connectionsOfAccount(location.locationId)) await this.registry.observeConnection(id).catch(() => undefined);
    return { cancelled: false, folder: await this.summary(location) };
  }

  private cloudAccount(locationId: string): SavedLocation & { provider: CloudStorageProviderKind } {
    const found = this.find(locationId);
    if (!found.account) throw new DomainError('VALIDATION_ERROR', 'This storage is a folder on this computer.');
    return found as SavedLocation & { provider: CloudStorageProviderKind };
  }

  async cloudFolders(locationId: string, folderId: string): Promise<CloudFolder[]> {
    const account = this.cloudAccount(locationId);
    const adapter = this.cloud!.adapter(account.provider, () => locationId);
    const folders: CloudFolder[] = [];
    let next: string | undefined;
    // shortcut: the first 1,000 items of one cloud folder are looked through, page further if someone keeps more in one place.
    for (let page = 0; page < 5; page++) {
      const answer = await adapter.listChildren!(folderId || CLOUD_TOP[account.provider], next).catch(() => { throw new DomainError('PRECONDITION_FAILED', `${account.name} did not answer. Sign in again if this stays.`); });
      folders.push(...answer.items.filter((item) => item.isDirectory).map((item) => ({ id: item.providerObjectId, name: item.name })));
      if (!(next = answer.nextPageToken)) break;
    }
    return folders.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
  }

  /** Shows one folder of the account in a section. Its files stay where they are. */
  async connectCloudFolder(input: { locationId: string; folderId: string; name: string; contextId: string; sectionScope: SourcePlace }): Promise<{ connectionId: string; already: boolean }> {
    this.assertCanChange();
    const account = this.cloudAccount(input.locationId);
    // The whole account may hold private files, so a folder has to be named.
    if (!input.folderId) throw new DomainError('VALIDATION_ERROR', 'Choose a folder, not the whole account.');
    const known = this.registry.findCloudFolder(input.contextId, input.sectionScope, input.folderId);
    if (known) return { connectionId: known, already: true };
    const made = await this.registry.connectCloudSource({
      contextId: input.contextId, providerKind: account.provider, rootObjectId: input.folderId, displayName: input.name, providerAccountRef: account.locationId, sectionScope: input.sectionScope,
      scopeOwnership: input.sectionScope === 'personal_workspace' ? 'personal' : 'organisation', needsPublishing: true
    });
    return { connectionId: made.connectionId, already: false };
  }

  async recheck(locationId: string): Promise<StorageLocationSummary> {
    const location = this.find(locationId);
    const state = await this.check(location, true);
    if (state !== 'unavailable') {
      this.store.saveStorageRecord('location', locationId, { ...location, writable: state === 'connected' });
    }
    return { ...(await this.summary(location)), state };
  }

  /** Forgets the connection. Files stay, and Projects already on it keep their own registered folder. */
  disconnect(locationId: string): { disconnected: boolean } {
    this.assertCanChange();
    const location = this.find(locationId);
    if (location.provider === 'local_disk') {
      throw new DomainError('FORBIDDEN', 'Local Disk is built in and cannot be disconnected.');
    }
    if (location.account) this.cloud?.signOut(locationId);
    this.store.deleteStorageRecord('location', locationId);
    return { disconnected: true };
  }

  // --- Projects ---

  /** A Project folder is scanned, so a whole drive or a personal home folder is never accepted as one. */
  private async assertUsableAsProject(folder: string): Promise<void> {
    await assertNotWholeDisk(folder);
    const real = await realPath(folder);
    for (const root of this.registry.listFolderRoots('work_space')) {
      if (samePath(await realPath(root), real)) {
        throw new DomainError('CONFLICT', 'This folder already belongs to a Project.');
      }
    }
  }

  async createProject(input: CreateProjectInFolderInput): Promise<{ projectId: string; connectionId: string; folderPath: string }> {
    this.assertCanChange();
    const lease = this.store.evaluateCurrentOfflineLease().status;
    if (!lease.valid) {
      throw new DomainError('OFFLINE_LEASE_EXPIRED', 'Connect to the internet once to keep working on this computer.');
    }
    const name = input.name.trim();
    const session = this.store.getActiveSession();
    const sessionKey = this.sessionKey();
    const location = this.find(input.locationId);
    const state = await this.check(location, true);
    if (state === 'unavailable') {
      throw new DomainError('PRECONDITION_FAILED', `${location.path} cannot be reached. Check that it is connected, or choose another folder.`);
    }
    if (state === 'read_only') {
      throw new DomainError('FORBIDDEN', `You cannot save in ${location.path}. It is read-only for you. Choose another folder.`);
    }

    const createNew = input.mode === 'create_new';
    let folderPath = location.path;
    if (createNew) {
      assertProjectFolderName(name);
      folderPath = path.join(location.path, name);
      try {
        // Not recursive: this fails when anything with this name exists, so nothing is ever overwritten.
        await fs.mkdir(folderPath);
      } catch (cause) {
        if ((cause as NodeJS.ErrnoException).code === 'EEXIST') {
          throw new DomainError('CONFLICT', `“${name}” already exists in ${location.path}. Use another name, or choose Use existing folder.`);
        }
        throw new DomainError('FORBIDDEN', `The folder could not be created in ${location.path}. Choose another folder.`);
      }
    } else {
      await this.assertUsableAsProject(folderPath);
    }

    let connectionId: string | null = null;
    try {
      const source = await this.registry.connectFolder({
        contextId: input.projectId,
        folderPath,
        providerKind: location.provider === 'nas' || (await isNetworkFolder(folderPath)) ? 'nas_smb' : 'local_fs',
        sectionScope: 'work_space',
        needsPublishing: true
      });
      connectionId = source.connectionId;
      if (source.state !== 'connected') {
        throw new DomainError('PRECONDITION_FAILED', `${folderPath} could not be read. Choose another folder.`);
      }
      if (this.store.isLocked() || this.sessionKey() !== sessionKey) {
        throw new DomainError('UNAUTHENTICATED', 'You were signed out. Sign in and try again.');
      }
      this.store.saveDraftAndEnqueueOp({
        recordKind: 'project',
        recordId: input.projectId,
        orgId: session.orgId,
        projectId: input.projectId,
        title: name,
        content: '',
        sectionId: input.sectionId ?? null,
        subsectionId: input.subsectionId ?? null,
        baseRevision: 0,
        dependsOn: []
      });
    } catch (cause) {
      if (connectionId) this.registry.forgetConnection(connectionId);
      // rmdir only removes an empty folder, so files that appeared meanwhile are kept.
      if (createNew) await fs.rmdir(folderPath).catch(() => undefined);
      throw cause;
    }

    // Remembered as a place for the next Project: a local folder that Projects are created in, or the connection itself.
    // An existing Project folder is no such place, and a folder inside a connection is not another connection.
    if ((createNew && location.provider === 'local_disk') || !this.picked.has(location.locationId)) {
      this.store.saveStorageRecord('location', location.locationId, { ...location, writable: true, lastUsedAt: new Date().toISOString() });
    }
    this.picked.delete(location.locationId);
    return { projectId: input.projectId, connectionId, folderPath };
  }

  /**
   * Tells the server that a Project has a folder, so other devices can explain why it is not here.
   * Sends the folder name and never a path. Runs after a sync, and continues where it stopped.
   */
  /** One run at a time. Whoever asks while one is running waits for a full run that starts after it. */
  publish(request: PublishRequest): Promise<void> {
    if (this.publishing) {
      this.publishAgain = true;
      return this.publishing;
    }
    this.publishing = (async () => {
      do {
        this.publishAgain = false;
        await this.publishOnce(request);
      } while (this.publishAgain);
    })().finally(() => { this.publishing = null; });
    return this.publishing;
  }

  private async publishOnce(request: PublishRequest): Promise<void> {
    if (this.store.isLocked() || this.restoredFor !== this.sessionKey()) return;
    for (const { serverConnectionId } of this.store.listStorageRecords<{ serverConnectionId: string }>('forgotten')) {
      const place = `/v1/sources/connections/${serverConnectionId}`;
      const gone = (cause: { status?: number }) => { if (cause.status !== 404) throw cause; };
      await request(`${place}/disconnect`, { confirmDisconnect: true }).catch(gone)
        .then(() => request(`${place}/forget`, {}).catch(gone))
        .then(() => this.store.deleteStorageRecord('forgotten', serverConnectionId), () => undefined);
    }
    const sources = this.registry.listPublications();
    if (!sources.length) return;
    const session = this.sessionKey();
    const { deviceId } = this.store.getActiveSession();
    const accepted = new Set(
      this.store.listRecords().filter((r) => r.recordKind === 'project' && r.syncState === 'server_accepted').map((r) => r.recordId)
    );
    for (const source of sources.filter((item) => ['personal_workspace', 'organisation_library'].includes(item.sectionScope) || accepted.has(item.contextId))) {
      // The person signed out while an earlier folder was sent.
      if (this.store.isLocked() || this.restoredFor !== session) return;
      // Whatever fails is tried again after the next sync or change. The files already work on this device.
      await this.publishSource(source, deviceId, request).catch(() => undefined);
    }
  }

  private async publishSource(source: ReturnType<SourceCapabilityRegistry['listPublications']>[number], deviceId: string, request: PublishRequest): Promise<void> {
    const { connectionId, displayName, providerKind, contextId, isFolderRoot } = source;
    // A Workspace registration belongs to this account alone, and the server shows it to nobody else.
    const personal = source.sectionScope === 'personal_workspace';
    let progress = { ...source.publication };
    const save = (next: Partial<typeof progress>) => {
      progress = { ...progress, ...next };
      this.registry.setPublication(connectionId, progress);
    };
    const onServer = () => `/v1/sources/connections/${progress.serverConnectionId}`;
    if (!source.shown) {
      if (!progress.serverConnectionId || progress.withdrawn) return;
      await request(`${onServer()}/disconnect`, { confirmDisconnect: true });
      return save({ withdrawn: true, contents: undefined });
    }
    if (!progress.done) {
      if (!progress.serverConnectionId) {
        const made = await request('/v1/sources', { providerKind, displayName, providerAccountRef: PROJECT_FOLDER_ACCOUNT_REF, deviceId, scopeOwnership: personal ? 'personal' : 'organisation' });
        save({ serverConnectionId: String(made.connectionId) });
      }
      await request('/v1/sources/inclusions', {
        connectionId: progress.serverConnectionId, ...(personal || source.sectionScope === 'organisation_library' ? {} : { projectId: contextId }), sectionScope: source.sectionScope,
        id: source.itemId, localIdentityId: source.identityId, ...(source.sizeBytes === undefined ? {} : { sizeBytes: source.sizeBytes }), isFolderRoot, isDirectory: isFolderRoot, displayNameSnapshot: displayName
      });
      save({ done: true });
    }
    if (progress.withdrawn) {
      await request(`${onServer()}/reconnect`, {}).catch((cause: { status?: number }) => {
        // Its details were deleted in a browser meanwhile, so the server gets it as a new one.
        if (cause.status === 404) save({ done: false, serverConnectionId: undefined, contents: undefined, withdrawn: undefined });
        throw cause;
      });
      save({ withdrawn: false });
    }
    // Storage that cannot be reached keeps its last known list.
    if (!isFolderRoot || !source.readable) return;
    const items = this.registry.listFolderContents(connectionId);
    const digest = crypto.createHash('sha256').update(JSON.stringify(items)).digest('hex');
    if (digest === progress.contents) return;
    for (let start = 0; start === 0 || start < items.length; start += CONTENTS_AT_ONCE) {
      const part = items.slice(start, start + CONTENTS_AT_ONCE);
      const last = start + CONTENTS_AT_ONCE >= items.length;
      await request(`${onServer()}/contents`, { items: part, after: start ? items[start - 1]!.id : null, upTo: last ? null : part.at(-1)!.id });
    }
    save({ contents: digest });
  }
}
