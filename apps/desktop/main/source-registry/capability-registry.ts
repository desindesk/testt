import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {
  DomainError,
  PhysicalIdentityEvidence,
  SectionScopeKind,
  SourceAvailabilityState,
  SourceInclusionRecord,
  StorageProviderKind,
  WorkSpaceProgress,
  asBrand,
  deduplicateSectionInclusions,
  detectApplicationFromFileName,
  evaluatePhysicalIdentityConfidence,
  evaluateWorkSpaceMetadataFieldMerge,
  shouldInvalidateDerivedArtifacts
} from '@cwos/domain';
import {
  DesktopSourceConnectionSummary,
  DesktopSourceEntrySummary,
  DesktopSourceStatus,
  ListSourceEntriesResult
} from '@cwos/desktop-contracts';
import {
  ObservedFileEntry,
  extractFileIdentityEvidence,
  identityKeys,
  indexObserved,
  matchObservedIdentity
} from '../../utility/file-identity/file-identity';
import { LocalFileMetadataSummary, inspectMetadataOnly } from '../../utility/indexing/metadata-indexer';
import { scanDirectoryBounded } from '../../utility/scanning/scanner';
import {
  CloudStorageProviderKind,
  StorageProviderAdapter,
  createStorageProviderAdapter
} from '../providers/storage-providers';
import { UtilityWorkerCoordinator } from '../utility/utility-runner';

export interface BoundSelectionTicket {
  selectionToken: string;
  contextId: string;
  resolvedPath: string;
  selectionKind: 'folder' | 'files';
  providerKind: 'local_fs' | 'nas_smb';
  expiresAtMs: number;
  consumed: boolean;
}

export interface BoundConnectionEntry {
  fullPath: string;
  entry: ObservedFileEntry;
  inclusionId: string;
  availability: SourceAvailabilityState;
}

export interface BoundConnectionRecord {
  connectionId: string;
  contextId: string;
  rootPath: string;
  displayName?: string;
  providerAccountRef?: string;
  providerKind: StorageProviderKind;
  sectionScope: 'work_space' | 'project_documents' | 'organisation_library' | 'project_library' | 'note_attachment' | 'personal_workspace';
  scopeOwnership: 'personal' | 'organisation';
  isFolderRoot: boolean;
  entriesByIdentityId: Map<string, BoundConnectionEntry>;
  lastCheckedAt: string;
  lastCheckpoint?: string;
  /** When it was added, and when it was connected last. */
  createdAt?: string;
  connectedAt?: string;
  state: DesktopSourceStatus['state'];
  diagnosticMessage?: string;
  /** The last reading stopped before the end, because the folder holds too much. */
  partlyRead?: boolean;
  /** The registration on the server that this folder stands for, when a colleague added it on another computer. */
  mapsConnectionId?: string;
  /** Set for folders and files the server should know about. Holds how far that got. */
  publication?: SourcePublication;
}

export interface SourcePublication {
  done: boolean;
  serverConnectionId?: string;
  /** What the server last got of the contents of a folder, as a digest. */
  contents?: string;
  /** The server was told that this place no longer shows the folder or file. */
  withdrawn?: boolean;
}

/** Everything needed to bring a connection back after a restart with the same identities and metadata. */
export interface SourceConnectionSnapshot {
  connection: Omit<BoundConnectionRecord, 'entriesByIdentityId'>;
  entries: Array<{
    identity: PhysicalIdentityRecord;
    entry: BoundConnectionEntry;
    inclusion: BoundInclusionState;
    metadata?: SectionMetadataEntry;
  }>;
}

export interface PhysicalIdentityRecord {
  physicalIdentityId: string;
  providerKind: StorageProviderKind;
  evidence: PhysicalIdentityEvidence;
  sourceRevision: number;
  isDirectory: boolean;
  lastKnownFullPath: string;
}

export interface BoundInclusionState {
  inclusionId: string;
  connectionId: string;
  contextId: string;
  sectionScope: SectionScopeKind;
  physicalIdentityId: string;
  isFolderRoot: boolean;
  displayName: string;
  relativePath: string;
  availability: SourceAvailabilityState;
  hiddenFromSection: boolean;
  isDisconnected: boolean;
  /** A person took it out of its section. It stays out when the folder is read again. */
  removed?: boolean;
}

/** One file or folder inside a registered folder, as the server may know it. */
export interface FolderContentsItem {
  id: string;
  identityId: string;
  relativePath: string;
  isDirectory: boolean;
  sizeBytes?: number;
  modifiedAt?: string;
  hidden: boolean;
}

type DetailField = 'description' | 'stage' | 'progress' | 'referenceNumber';

export interface SectionMetadataEntry {
  inclusionId: string;
  sectionScope: SectionScopeKind;
  description?: string;
  stage?: string;
  progress?: WorkSpaceProgress;
  referenceNumber?: string;
  detectedApplication?: string;
  rowRevision: number;
  fieldRevisions: Record<DetailField, number>;
  updatedAt: string;
  /** The revisions the server gave out last. An edit made without a connection is based on them. */
  serverFieldRevisions?: Record<string, number>;
  /** Changed here and not yet accepted by the server. Missing on entries from before the server knew these files. */
  unsent?: DetailField[];
}

const DETAIL_FIELDS: DetailField[] = ['description', 'stage', 'progress', 'referenceNumber'];
const unsentDetails = (entry?: SectionMetadataEntry): DetailField[] => entry?.unsent ?? DETAIL_FIELDS.filter((field) => entry?.[field]);

const plain = (target: string) => (process.platform === 'linux' ? path.resolve(target) : path.resolve(target).toLowerCase());
const sameFile = (a: string, b: string) => plain(a) === plain(b);
const isInside = (folder: string, target: string) => plain(target).startsWith(plain(folder).endsWith(path.sep) ? plain(folder) : plain(folder) + path.sep);

/** A registered folder is read through, so a whole drive or a personal home folder is never accepted as one. */
export async function assertNotWholeDisk(folder: string): Promise<void> {
  const real = await fs.realpath(folder).catch(() => path.resolve(folder));
  const home = await fs.realpath(os.homedir()).catch(() => os.homedir());
  if (sameFile(path.parse(real).root, real) || sameFile(real, home) || isInside(real, home)) {
    throw new DomainError('VALIDATION_ERROR', 'Choose one folder, not a whole drive or your personal folder.');
  }
}

export function isNetworkUncOrSmbPath(targetPath: string): boolean {
  const t = targetPath.trim();
  return (
    t.startsWith('\\\\') ||
    t.startsWith('//') ||
    t.startsWith('smb://') ||
    /^\/mnt\/nas/i.test(t)
  );
}

/**
 * Capability registry owned exclusively by Electron main process (Phase 06 §5–12; Tech Spec §40.3):
 * - Separates physical source identity, connection/source inclusion, and per-section context metadata.
 * - Supports folder roots and individually selected existing files without parent folder connection.
 * - Deduplicates overlapping inclusions visually while preserving independent surviving connections.
 * - Never auto-relinks ambiguous identities by filename/path alone.
 * - Never exposes raw filesystem paths across IPC.
 */
export class SourceCapabilityRegistry {
  private readonly selectionTickets = new Map<string, BoundSelectionTicket>();
  private readonly connections = new Map<string, BoundConnectionRecord>();
  private readonly physicalIdentities = new Map<string, PhysicalIdentityRecord>();
  private readonly inclusions = new Map<string, BoundInclusionState>();
  private readonly sectionMetadata = new Map<string, SectionMetadataEntry>();
  private readonly derivedIndexCache = new Map<string, LocalFileMetadataSummary>();
  private readonly identityToConnections = new Map<string, Set<string>>();

  /** Called after a connection, its files or their metadata changed, so the owner can save it. */
  onConnectionChanged?: (connectionId: string) => void;

  constructor(
    private readonly utilityWorker?: UtilityWorkerCoordinator,
    private readonly cloudAdapterFactory?: (
      connectionId: string,
      providerKind: CloudStorageProviderKind,
      /** The signed-in account. Left out for a connection that is registered already. */
      accountId?: string
    ) => StorageProviderAdapter
  ) {}

  private isCloudKind(kind: StorageProviderKind): kind is CloudStorageProviderKind {
    return kind === 'google_drive' || kind === 'onedrive' || kind === 'dropbox';
  }

  private getCloudAdapter(connectionId: string, providerKind: CloudStorageProviderKind, accountId = this.connections.get(connectionId)?.providerAccountRef): StorageProviderAdapter {
    if (this.cloudAdapterFactory) {
      return this.cloudAdapterFactory(connectionId, providerKind, accountId);
    }
    return createStorageProviderAdapter(providerKind);
  }

  async connectCloudSource(params: {
    connectionId?: string;
    contextId: string;
    providerKind: CloudStorageProviderKind;
    rootObjectId: string;
    displayName: string;
    providerAccountRef: string;
    sectionScope: BoundConnectionRecord['sectionScope'];
    scopeOwnership?: 'personal' | 'organisation';
    isFolderRoot?: boolean;
    needsPublishing?: boolean;
  }): Promise<BoundConnectionRecord & { rootInclusionId: string }> {
    const connectionId = params.connectionId ?? crypto.randomUUID();
    const adapter = this.getCloudAdapter(connectionId, params.providerKind, params.providerAccountRef);
    const isFolder = params.isFolderRoot ?? true;
    const avail = await adapter.probeAvailability(params.rootObjectId, isFolder);
    if (avail === 'reauth_required') {
      throw new DomainError(
        'UNAUTHENTICATED',
        `Cloud source '${params.providerKind}' requires explicit OAuth authorisation before connecting`
      );
    }
    if (avail === 'permission_revoked' || avail === 'provider_permission_revoked') {
      throw new DomainError('FORBIDDEN', `Provider denied read access to cloud root '${params.displayName}'`);
    }
    if (avail === 'physically_deleted') {
      throw new DomainError('NOT_FOUND', `Cloud source '${params.displayName}' was not found`);
    }

    const record: BoundConnectionRecord = {
      connectionId,
      contextId: params.contextId,
      rootPath: params.rootObjectId,
      displayName: params.displayName,
      providerAccountRef: params.providerAccountRef,
      providerKind: params.providerKind,
      sectionScope: params.sectionScope,
      scopeOwnership: params.scopeOwnership ?? 'organisation',
      isFolderRoot: isFolder,
      entriesByIdentityId: new Map(),
      lastCheckedAt: new Date().toISOString(),
      state: 'connected',
      ...(params.needsPublishing ? { publication: { done: false } } : {})
    };
    this.connections.set(connectionId, record);
    await this.observeConnection(connectionId);
    const firstInclusionId =
      Array.from(record.entriesByIdentityId.values())[0]?.inclusionId ?? crypto.randomUUID();
    return Object.assign(record, { rootInclusionId: firstInclusionId });
  }

  /** Every place that shows a folder of one signed-in cloud account. */
  connectionsOfAccount(accountId: string): string[] {
    return [...this.connections.values()].filter((conn) => conn.providerAccountRef === accountId && conn.state !== 'disconnected').map((conn) => conn.connectionId);
  }

  findCloudFolder(contextId: string, sectionScope: BoundConnectionRecord['sectionScope'], rootObjectId: string): string | undefined {
    return [...this.connections.values()].find((conn) => this.isCloudKind(conn.providerKind) && conn.contextId === contextId && conn.sectionScope === sectionScope && conn.rootPath === rootObjectId && conn.state !== 'disconnected')?.connectionId;
  }

  /** The page of a cloud file at its provider. Null for a file of this computer. */
  async webPageOf(sourceIdentityId: string, contextId: string): Promise<string | null> {
    const { connection, fullPath } = this.resolveVerifiedSourcePath(sourceIdentityId, contextId);
    if (!this.isCloudKind(connection.providerKind)) return null;
    const page = await this.getCloudAdapter(connection.connectionId, connection.providerKind).webPage?.(fullPath);
    if (!page || new URL(page).protocol !== 'https:') throw new DomainError('PRECONDITION_FAILED', 'This file cannot be opened at its provider now.');
    return page;
  }

  issueSelectionTicket(
    contextId: string,
    selectedPath: string,
    selectionKind: 'folder' | 'files' = 'folder',
    providerKindOverride?: 'local_fs' | 'nas_smb'
  ): BoundSelectionTicket {
    const normalized = path.resolve(selectedPath);
    const ticket: BoundSelectionTicket = {
      selectionToken: crypto.randomUUID(),
      contextId,
      resolvedPath: normalized,
      selectionKind,
      providerKind: providerKindOverride ?? (isNetworkUncOrSmbPath(selectedPath) ? 'nas_smb' : 'local_fs'),
      expiresAtMs: Date.now() + 5 * 60 * 1000,
      consumed: false
    };
    this.selectionTickets.set(ticket.selectionToken, ticket);
    return ticket;
  }

  issueMultiSelectionTickets(
    contextId: string,
    selectedPaths: readonly string[]
  ): BoundSelectionTicket[] {
    return selectedPaths.map((p) => this.issueSelectionTicket(contextId, p, 'files'));
  }

  private consumeValidTicket(selectionToken: string, expectedContextId?: string): BoundSelectionTicket {
    const ticket = this.selectionTickets.get(selectionToken);
    if (!ticket || ticket.consumed) {
      throw new DomainError('FORBIDDEN', 'Choose the file or folder again.');
    }
    if (expectedContextId && ticket.contextId !== expectedContextId) {
      throw new DomainError('FORBIDDEN', 'Choose the file or folder again.');
    }
    if (Date.now() > ticket.expiresAtMs) {
      throw new DomainError('PRECONDITION_FAILED', 'Choose the file or folder again.');
    }
    ticket.consumed = true;
    return ticket;
  }

  async connectFromSelectionToken(params: {
    selectionToken: string;
    contextId: string;
    sectionScope: BoundConnectionRecord['sectionScope'];
    scopeOwnership?: 'personal' | 'organisation';
    /** The same folder on another computer, which the server already knows by this id. */
    mapsConnectionId?: string;
    /** Only read as the source of a copy, and forgotten after it. */
    temporary?: boolean;
  }): Promise<BoundConnectionRecord & { rootInclusionId: string; already: boolean }> {
    const ticket = this.consumeValidTicket(params.selectionToken, params.contextId);
    if (ticket.selectionKind === 'folder') await assertNotWholeDisk(ticket.resolvedPath);
    const personal = params.sectionScope === 'personal_workspace';
    return this.registerOnce({
      contextId: params.contextId,
      rootPath: ticket.resolvedPath,
      providerKind: ticket.providerKind,
      sectionScope: params.sectionScope,
      scopeOwnership: personal ? 'personal' : params.scopeOwnership ?? 'organisation',
      isFolderRoot: ticket.selectionKind === 'folder',
      ...(params.temporary ? {} : params.mapsConnectionId ? { mapsConnectionId: params.mapsConnectionId } : { publication: { done: false } })
    });
  }

  /** A registered folder itself. The scan lists only what is inside, so the folder answers to the id of its connection. */
  private rootOf(id: string) {
    const connection = this.connections.get(id);
    if (!connection?.isFolderRoot || connection.state === 'disconnected') return undefined;
    const name = connection.displayName ?? (path.basename(connection.rootPath) || connection.rootPath);
    const availability: SourceAvailabilityState = connection.state === 'connected' || connection.state === 'unindexed_unsupported' ? 'available' : 'temporarily_unavailable';
    const inclusion: BoundInclusionState = {
      inclusionId: id, connectionId: id, contextId: connection.contextId, sectionScope: connection.sectionScope, physicalIdentityId: id,
      isFolderRoot: true, displayName: name, relativePath: '', availability, hiddenFromSection: false, isDisconnected: false
    };
    return { connection, fullPath: connection.rootPath, entry: { relativePath: '', name, isDirectory: true, evidence: { providerKind: connection.providerKind, observedName: name } } as ObservedFileEntry, inclusion };
  }

  private closedMarks: ReadonlySet<string> = new Set();
  /** Folders of a Project that are not open to this person. The server names them only by their marks. */
  setClosedFolders(marks: readonly string[]): void {
    this.closedMarks = new Set(marks);
  }

  /** What the server calls a folder of this computer. The two have ids of their own. */
  serverIdOf(connectionId: string): string | undefined {
    const conn = this.connections.get(connectionId);
    return conn?.mapsConnectionId ?? conn?.publication?.serverConnectionId;
  }

  /** The other way round: every place on this computer that stands for it. */
  idsHere(serverConnectionId: string): string[] {
    return [...this.connections.keys()].filter((id) => this.serverIdOf(id) === serverConnectionId);
  }

  /** The folder itself, or anything in it. The server marks folders with its own id. */
  isClosed(connectionId: string, relativePath: string): boolean {
    if (this.closedMarks.size === 0) return false;
    const id = this.serverIdOf(connectionId);
    if (!id) return false;
    const parts = relativePath.replace(/\\/g, '/').split('/').filter(Boolean);
    for (let n = 0; n <= parts.length; n++) {
      if (this.closedMarks.has(crypto.createHash('sha256').update(`${id}/${parts.slice(0, n).join('/').toLowerCase()}`).digest('hex'))) return true;
    }
    return false;
  }

  /** A folder cannot be moved, renamed or deleted by someone who cannot see all of it. */
  hasClosedInside(connectionId: string, relativePath: string): boolean {
    if (this.closedMarks.size === 0) return false;
    const above = relativePath ? `${relativePath.replace(/\\/g, '/')}/` : '';
    return [...(this.connections.get(connectionId)?.entriesByIdentityId.values() ?? [])].some(({ entry }) =>
      entry.isDirectory && entry.relativePath.replace(/\\/g, '/').startsWith(above) && this.isClosed(connectionId, entry.relativePath));
  }

  isRootFolder(id: string): boolean {
    return Boolean(this.rootOf(id));
  }

  /** The entry of a file this process just made or moved. */
  findByPath(connectionId: string, fullPath: string): BoundInclusionState | undefined {
    const entry = [...(this.connections.get(connectionId)?.entriesByIdentityId.values() ?? [])].find((item) => sameFile(item.fullPath, fullPath));
    return entry && this.inclusions.get(entry.inclusionId);
  }

  /** A file, a folder inside a registered folder, or that folder itself. */
  getSource(id: string): BoundInclusionState {
    return this.rootOf(id)?.inclusion ?? this.getInclusion(id);
  }

  /** Shows a file this process has already resolved and authorised in the Work Space of one more Project. */
  linkIntoProject(source: BoundInclusionState, projectId: string): Promise<BoundConnectionRecord & { rootInclusionId: string; already: boolean }> {
    const { connection, fullPath, entry } = this.resolveVerifiedSourcePath(source.physicalIdentityId, source.contextId);
    if (this.isCloudKind(connection.providerKind)) {
      throw new DomainError('PRECONDITION_FAILED', 'Files of a cloud account that is read online are added in the Project itself.');
    }
    return this.registerOnce({
      contextId: projectId, rootPath: fullPath, providerKind: connection.providerKind, sectionScope: 'work_space', scopeOwnership: 'organisation',
      isFolderRoot: entry.isDirectory, publication: { done: false }
    }, true);
  }

  private readonly registering = new Map<string, Promise<unknown>>();
  /** One place never holds the same path twice, also when a person clicks twice. */
  private async registerOnce(base: Parameters<SourceCapabilityRegistry['connectPath']>[0], alsoInsideFolders = false): Promise<BoundConnectionRecord & { rootInclusionId: string; already: boolean }> {
    const key = `${base.contextId}:${base.sectionScope}`;
    const before = this.registering.get(key) ?? Promise.resolve();
    const run = before.catch(() => undefined).then(async () => {
      // The same folder that was disconnected here before comes back as itself, with its details, and never twice.
      const before = [...this.connections.values()].find((conn) => conn.contextId === base.contextId && conn.sectionScope === base.sectionScope && conn.state === 'disconnected' && conn.isFolderRoot && base.isFolderRoot && sameFile(conn.rootPath, base.rootPath));
      if (before && (await this.reconnectConnection(before.connectionId)).reconnected) return Object.assign({ ...before }, { rootInclusionId: before.connectionId, already: false });
      for (const conn of this.connections.values()) {
        if (conn.contextId !== base.contextId || conn.sectionScope !== base.sectionScope || conn.state === 'disconnected') continue;
        // A file chosen in the picker may also be in a registered folder: it then stays when that folder is disconnected.
        if (sameFile(conn.rootPath, base.rootPath) && conn.isFolderRoot) return Object.assign({ ...conn }, { rootInclusionId: conn.connectionId, already: true });
        if (!alsoInsideFolders && !sameFile(conn.rootPath, base.rootPath)) continue;
        for (const known of conn.entriesByIdentityId.values()) {
          if (sameFile(known.fullPath, base.rootPath) && !this.inclusions.get(known.inclusionId)?.isDisconnected) return Object.assign({ ...conn }, { rootInclusionId: known.inclusionId, already: true });
        }
      }
      const made = await this.connectPath(base);
      if (made.state !== 'connected' && made.state !== 'unindexed_unsupported') {
        this.forgetConnection(made.connectionId);
        throw new DomainError('PRECONDITION_FAILED', 'Storage is currently unavailable.');
      }
      return Object.assign(made, { already: false });
    });
    this.registering.set(key, run);
    return run;
  }

  /** The Projects that also hold this file, through their own registration of it or of a folder above it. */
  projectsHolding(fullPath: string): Array<{ contextId: string; sectionScope: SectionScopeKind }> {
    return [...this.connections.values()].filter((conn) => this.isShown(conn) && conn.sectionScope !== 'personal_workspace' && !this.isCloudKind(conn.providerKind)
      && (sameFile(conn.rootPath, fullPath) || (conn.isFolderRoot && isInside(conn.rootPath, fullPath))));
  }

  /** Main-process only: registers a folder this process has already validated. */
  connectFolder(params: {
    contextId: string;
    folderPath: string;
    providerKind: 'local_fs' | 'nas_smb';
    sectionScope: BoundConnectionRecord['sectionScope'];
    needsPublishing?: boolean;
    mapsConnectionId?: string;
  }): Promise<BoundConnectionRecord & { rootInclusionId: string }> {
    return this.connectPath({
      contextId: params.contextId,
      rootPath: params.folderPath,
      providerKind: params.providerKind,
      sectionScope: params.sectionScope,
      scopeOwnership: 'organisation',
      isFolderRoot: true,
      ...(params.needsPublishing ? { publication: { done: false } } : {}),
      ...(params.mapsConnectionId ? { mapsConnectionId: params.mapsConnectionId } : {})
    });
  }

  /** True when this computer has its own place for a folder the server knows by this id. */
  hasPlaceFor(serverConnectionId: string): boolean {
    return Array.from(this.connections.values()).some((conn) => conn.mapsConnectionId === serverConnectionId);
  }

  private async connectPath(
    base: Pick<BoundConnectionRecord, 'contextId' | 'rootPath' | 'providerKind' | 'sectionScope' | 'scopeOwnership' | 'isFolderRoot' | 'publication' | 'mapsConnectionId'>
  ): Promise<BoundConnectionRecord & { rootInclusionId: string }> {
    const connectionId = crypto.randomUUID();
    const now = new Date().toISOString();
    const record: BoundConnectionRecord = {
      ...base,
      connectionId,
      entriesByIdentityId: new Map(),
      lastCheckedAt: now,
      createdAt: now,
      connectedAt: now,
      state: 'connected'
    };

    this.connections.set(connectionId, record);
    await this.observeConnection(connectionId);

    const firstInclusionId =
      Array.from(record.entriesByIdentityId.values())[0]?.inclusionId ?? crypto.randomUUID();
    return Object.assign(record, { rootInclusionId: firstInclusionId });
  }

  snapshotConnection(connectionId: string): SourceConnectionSnapshot | null {
    const conn = this.connections.get(connectionId);
    // A single file that was taken out of its section leaves nothing worth bringing back, once the server knows.
    if (!conn || (!this.isShown(conn) && !conn.isFolderRoot && !(conn.publication?.serverConnectionId && !conn.publication.withdrawn))) return null;
    const { entriesByIdentityId, ...connection } = conn;
    return {
      connection,
      entries: Array.from(entriesByIdentityId).flatMap(([identityId, entry]) => {
        const identity = this.physicalIdentities.get(identityId);
        const inclusion = this.inclusions.get(entry.inclusionId);
        const metadata = this.sectionMetadata.get(entry.inclusionId);
        return identity && inclusion ? [{ identity, entry, inclusion, ...(metadata ? { metadata } : {}) }] : [];
      })
    };
  }

  restoreConnection({ connection, entries }: SourceConnectionSnapshot): void {
    this.connections.set(connection.connectionId, {
      ...connection,
      entriesByIdentityId: new Map(entries.map(({ identity, entry }) => [identity.physicalIdentityId, entry]))
    });
    for (const { identity, inclusion, metadata } of entries) {
      this.physicalIdentities.set(identity.physicalIdentityId, identity);
      this.inclusions.set(inclusion.inclusionId, inclusion);
      if (metadata) this.sectionMetadata.set(inclusion.inclusionId, metadata);
      this.linkIdentityToConnection(identity.physicalIdentityId, connection.connectionId);
    }
  }

  forgetConnection(connectionId: string): void {
    const conn = this.connections.get(connectionId);
    if (!conn) return;
    for (const [identityId, entry] of conn.entriesByIdentityId) {
      this.inclusions.delete(entry.inclusionId);
      this.sectionMetadata.delete(entry.inclusionId);
      this.derivedIndexCache.delete(identityId);
      this.identityToConnections.get(identityId)?.delete(connectionId);
    }
    this.connections.delete(connectionId);
    this.onConnectionChanged?.(connectionId);
  }

  /** Forgets a folder a person disconnected: its place, what was in it and everything written about it. Nothing on the disk changes. */
  forgetSource(connectionId: string): { inclusionIds: string[] } {
    const conn = this.getConnection(connectionId);
    if (conn.state !== 'disconnected') throw new DomainError('PRECONDITION_FAILED', 'Disconnect the folder first. Its details can be deleted after that.');
    const inclusionIds = [...conn.entriesByIdentityId.values()].map((entry) => entry.inclusionId);
    const identities = [...conn.entriesByIdentityId.keys()];
    this.forgetConnection(connectionId);
    // An identity that no other place uses would let old details find their way to a file added later.
    for (const id of identities) if (!this.identityToConnections.get(id)?.size) { this.physicalIdentities.delete(id); this.identityToConnections.delete(id); }
    return { inclusionIds };
  }

  /** Nothing one account registered stays in memory for the next. */
  clear(): void {
    for (const map of [this.selectionTickets, this.connections, this.physicalIdentities, this.inclusions,
      this.sectionMetadata, this.derivedIndexCache, this.identityToConnections]) map.clear();
  }

  listFolderRoots(sectionScope: BoundConnectionRecord['sectionScope']): string[] {
    return Array.from(this.connections.values())
      .filter((conn) => conn.isFolderRoot && conn.sectionScope === sectionScope && conn.state !== 'disconnected' && !this.isCloudKind(conn.providerKind))
      .map((conn) => conn.rootPath);
  }

  /** False once a person disconnected the folder, or removed the one file this connection stands for. */
  private isShown(conn: BoundConnectionRecord): boolean {
    return conn.state !== 'disconnected' && (conn.isFolderRoot || [...conn.entriesByIdentityId.values()].some((item) => !this.inclusions.get(item.inclusionId)?.removed));
  }

  /** What the server should know about: folders and files of Projects and of the person's own Workspace. */
  listPublications(): Array<{ connectionId: string; contextId: string; sectionScope: SectionScopeKind; isFolderRoot: boolean; displayName: string; providerKind: StorageProviderKind; publication: SourcePublication; shown: boolean; readable: boolean; itemId: string; identityId: string; sizeBytes?: number }> {
    return Array.from(this.connections.values()).flatMap((conn) => {
      if (!conn.publication) return [];
      // A folder answers to the id of its connection, a single file to its own.
      const [single] = conn.isFolderRoot ? [] : conn.entriesByIdentityId;
      if (!conn.isFolderRoot && !single) return [];
      const sizeBytes = single?.[1].entry.evidence.sizeBytes;
      return [{ itemId: single?.[1].inclusionId ?? conn.connectionId, identityId: single?.[0] ?? conn.connectionId, ...(sizeBytes === undefined ? {} : { sizeBytes }), connectionId: conn.connectionId, contextId: conn.contextId, sectionScope: conn.sectionScope, isFolderRoot: conn.isFolderRoot, displayName: path.basename(conn.rootPath), providerKind: conn.providerKind, publication: conn.publication,
          shown: this.isShown(conn), readable: conn.state === 'connected' || conn.state === 'identity_ambiguous' }];
    });
  }

  /** What is inside a registered folder, in the order of the ids. Names and places inside the folder only. */
  listFolderContents(connectionId: string): FolderContentsItem[] {
    const conn = this.getConnection(connectionId);
    return Array.from(conn.entriesByIdentityId).flatMap(([identityId, item]) => {
      const inclusion = this.inclusions.get(item.inclusionId);
      const relativePath = path.sep === '\\' ? item.entry.relativePath.replace(/\\/g, '/') : item.entry.relativePath;
      // shortcut: a path of more than 1,000 characters stays on the computer, raise the limit of the server if someone needs it.
      if (!inclusion || inclusion.removed || item.availability === 'physically_deleted' || !relativePath || relativePath.length > 1000) return [];
      const { sizeBytes, lastModifiedAt } = item.entry.evidence;
      return [{ id: item.inclusionId, identityId, relativePath, isDirectory: item.entry.isDirectory, hidden: inclusion.hiddenFromSection,
        ...(item.entry.isDirectory || sizeBytes === undefined ? {} : { sizeBytes }), ...(lastModifiedAt ? { modifiedAt: new Date(lastModifiedAt).toISOString() } : {}) }];
    }).sort((a, b) => (a.id < b.id ? -1 : 1));
  }

  setPublication(connectionId: string, publication: SourcePublication): void {
    const conn = this.connections.get(connectionId);
    if (!conn) return;
    conn.publication = publication;
    this.onConnectionChanged?.(connectionId);
  }

  getConnection(connectionId: string): BoundConnectionRecord {
    const conn = this.connections.get(connectionId);
    if (!conn) {
      throw new DomainError('NOT_FOUND', 'Unknown source connection');
    }
    return conn;
  }

  getInclusion(inclusionId: string): BoundInclusionState {
    const inc = this.inclusions.get(inclusionId);
    if (!inc) {
      throw new DomainError('NOT_FOUND', 'This file is no longer listed here.');
    }
    return inc;
  }

  private linkIdentityToConnection(identityId: string, connectionId: string): void {
    let set = this.identityToConnections.get(identityId);
    if (!set) {
      set = new Set();
      this.identityToConnections.set(identityId, set);
    }
    set.add(connectionId);
  }

  resolveVerifiedSourcePath(
    sourceIdentityId: string,
    preferredContextId?: string
  ): {
    connection: BoundConnectionRecord;
    fullPath: string;
    entry: ObservedFileEntry;
    inclusion: BoundInclusionState;
  } {
    const root = this.rootOf(sourceIdentityId);
    if (root && !this.isClosed(root.connection.connectionId, '')) return root;
    const connIds = this.identityToConnections.get(sourceIdentityId);
    if (!connIds || connIds.size === 0) {
      throw new DomainError('FORBIDDEN', 'This file is no longer listed here. Read the folder again.');
    }

    const candidates: Array<{
      connection: BoundConnectionRecord;
      match: BoundConnectionEntry;
      inclusion: BoundInclusionState;
    }> = [];

    for (const cid of connIds) {
      const conn = this.connections.get(cid);
      if (!conn || conn.state === 'disconnected') continue;
      const match = conn.entriesByIdentityId.get(sourceIdentityId);
      if (!match) continue;
      const inc = this.inclusions.get(match.inclusionId);
      if (!inc || inc.isDisconnected || this.isClosed(cid, match.entry.relativePath)) continue;
      candidates.push({ connection: conn, match, inclusion: inc });
    }

    if (candidates.length === 0) {
      throw new DomainError('NOT_FOUND', 'This file is no longer in a connected folder.');
    }

    const chosen = preferredContextId
      ? candidates.find((c) => c.connection.contextId === preferredContextId) ?? candidates[0]!
      : candidates[0]!;

    return {
      connection: chosen.connection,
      fullPath: chosen.match.fullPath,
      entry: chosen.match.entry,
      inclusion: chosen.inclusion
    };
  }

  private findOrCreatePhysicalIdentity(params: {
    observed: ObservedFileEntry;
    fullPath: string;
    providerKind: StorageProviderKind;
    priorEntriesInConnection: Map<string, BoundConnectionEntry>;
    known: Map<string, Set<string>>;
  }): string {
    const keys = identityKeys(params.observed.evidence);
    const remember = (id: string) => {
      for (const key of keys) {
        const ids = params.known.get(key);
        if (ids) ids.add(id); else params.known.set(key, new Set([id]));
      }
    };
    const candidates = new Set(keys.flatMap((key) => [...(params.known.get(key) ?? [])]));
    // 1. Check same connection's prior entries first (verified rename/move within root)
    for (const existingId of candidates) {
      const existingPhys = this.physicalIdentities.get(existingId);
      if (
        existingPhys &&
        params.priorEntriesInConnection.has(existingId) &&
        evaluatePhysicalIdentityConfidence(existingPhys.evidence, params.observed.evidence) === 'certain'
      ) {
        existingPhys.evidence = params.observed.evidence;
        existingPhys.lastKnownFullPath = params.fullPath;
        existingPhys.sourceRevision += 1;
        remember(existingId);
        return existingId;
      }
    }

    // 2. Check all tracked physical identities for verified overlap (e.g. parent folder + individual file)
    for (const existingId of candidates) {
      const existingPhys = this.physicalIdentities.get(existingId);
      if (
        existingPhys &&
        evaluatePhysicalIdentityConfidence(existingPhys.evidence, params.observed.evidence) === 'certain'
      ) {
        existingPhys.evidence = params.observed.evidence;
        existingPhys.lastKnownFullPath = params.fullPath;
        remember(existingId);
        return existingId;
      }
    }

    // 3. Otherwise mint new stable physical identity UUID
    const newId = crypto.randomUUID();
    this.physicalIdentities.set(newId, {
      physicalIdentityId: newId,
      providerKind: params.providerKind,
      evidence: params.observed.evidence,
      sourceRevision: 1,
      isDirectory: params.observed.isDirectory,
      lastKnownFullPath: params.fullPath
    });
    remember(newId);
    return newId;
  }

  private async scanCloudConnection(
    conn: BoundConnectionRecord,
    providerKind: CloudStorageProviderKind
  ): Promise<{
    entries: Array<ObservedFileEntry & { cloudObjectId: string }>;
    partlyRead?: boolean;
    unavailableCode?: string;
    unavailableReason?: string;
  }> {
    const adapter = this.getCloudAdapter(conn.connectionId, providerKind);
    const rootAvail = await adapter.probeAvailability(conn.rootPath, conn.isFolderRoot);
    if (rootAvail !== 'available') {
      return {
        entries: [],
        unavailableCode: rootAvail,
        unavailableReason: `Cloud source unavailable (${rootAvail})`
      };
    }

    const discovered: Array<ObservedFileEntry & { cloudObjectId: string }> = [];
    const maxEntries = 2000;
    const maxDepth = 12;

    if (!conn.isFolderRoot) {
      discovered.push({
        cloudObjectId: conn.rootPath,
        relativePath: '',
        name: conn.displayName ?? conn.rootPath,
        isDirectory: false,
        evidence: {
          providerKind,
          providerObjectId: conn.rootPath,
          observedName: conn.displayName ?? conn.rootPath,
          lastModifiedAt: new Date().toISOString()
        }
      });
    } else if (adapter.listChildren) {
      const queue: Array<{ folderId: string; prefix: string; depth: number }> = [
        { folderId: conn.rootPath, prefix: '', depth: 0 }
      ];
      while (queue.length > 0 && discovered.length < maxEntries) {
        const cur = queue.shift()!;
        if (cur.depth >= maxDepth) continue;
        let pageToken: string | undefined;
        do {
          const page = await adapter.listChildren(cur.folderId, pageToken);
          for (const item of page.items) {
            if (discovered.length >= maxEntries) break;
            const rel = cur.prefix ? `${cur.prefix}/${item.name}` : item.name;
            discovered.push({
              cloudObjectId: item.providerObjectId,
              relativePath: rel,
              name: item.name,
              isDirectory: item.isDirectory,
              evidence: {
                providerKind,
                providerObjectId: item.providerObjectId,
                sizeBytes: item.sizeBytes,
                headerSha256: item.headerSha256,
                observedName: item.name,
                lastModifiedAt: item.lastModifiedAt
              }
            });
            if (item.isDirectory) {
              queue.push({ folderId: item.providerObjectId, prefix: rel, depth: cur.depth + 1 });
            }
          }
          pageToken = page.nextPageToken;
        } while (pageToken && discovered.length < maxEntries);
      }
      if (adapter.observeChanges) {
        try {
          const delta = await adapter.observeChanges(conn.lastCheckpoint);
          if (delta.checkpoint) conn.lastCheckpoint = delta.checkpoint;
        } catch {
          // Optional checkpoint update failure does not break bounded child scan
        }
      }
    }
    return { entries: discovered, partlyRead: discovered.length >= maxEntries };
  }

  async observeConnection(
    connectionId: string
  ): Promise<{ entryCount: number; ambiguousCount: number; state: DesktopSourceStatus['state'] }> {
    const conn = this.getConnection(connectionId);
    if (conn.state === 'disconnected') {
      return { entryCount: 0, ambiguousCount: 0, state: 'disconnected' };
    }

    let scanEntries: ObservedFileEntry[] = [];
    let cloudObjectIdByEntry: Map<ObservedFileEntry, string> | undefined;
    let partlyRead = false;
    let unavailableReason: string | undefined;
    let unavailableCode: string | undefined;

    if (this.isCloudKind(conn.providerKind)) {
      try {
        const cloudScan = await this.scanCloudConnection(conn, conn.providerKind);
        scanEntries = cloudScan.entries;
        partlyRead = cloudScan.partlyRead ?? false;
        cloudObjectIdByEntry = new Map(cloudScan.entries.map((e) => [e, e.cloudObjectId]));
        unavailableReason = cloudScan.unavailableReason;
        unavailableCode = cloudScan.unavailableCode;
      } catch (err) {
        unavailableReason = err instanceof Error ? err.message : 'Cloud observation failed';
        unavailableCode = err instanceof DomainError && err.code === 'UNAUTHENTICATED' ? 'reauth_required' : 'temporarily_unavailable';
      }
    } else {
      const scan = this.utilityWorker
        ? await this.utilityWorker.scanBounded({
            rootPath: conn.rootPath,
            providerKind: conn.providerKind
          })
        : await scanDirectoryBounded({
            rootPath: conn.rootPath,
            providerKind: conn.providerKind
          });
      scanEntries = scan.entries;
      partlyRead = scan.truncated;
      unavailableReason = scan.unavailableReason;
      unavailableCode = scan.unavailableCode;
    }

    // The person signed out or removed the folder while it was being read.
    if (this.connections.get(connectionId) !== conn) {
      return { entryCount: 0, ambiguousCount: 0, state: 'disconnected' };
    }

    conn.lastCheckedAt = new Date().toISOString();

    if (unavailableReason) {
      if (
        unavailableCode === 'EACCES' ||
        unavailableCode === 'EPERM' ||
        unavailableCode === 'permission_revoked' ||
        unavailableCode === 'provider_permission_revoked'
      ) {
        conn.state = 'permission_revoked';
      } else if (unavailableCode === 'reauth_required') {
        conn.state = 'reauth_required';
      } else if (unavailableCode === 'physically_deleted') {
        conn.state = 'physically_deleted';
      } else if (unavailableCode === 'identity_ambiguous') {
        conn.state = 'identity_ambiguous';
      } else if (unavailableCode === 'ENOENT' || unavailableCode === 'ENOTDIR') {
        conn.state = conn.providerKind === 'nas_smb' ? 'storage_unavailable' : 'temporarily_unavailable';
      } else {
        conn.state = 'temporarily_unavailable';
      }
      conn.diagnosticMessage = unavailableReason;

      // Retain permitted last-known hierarchy as stale rather than classifying inaccessible storage as deleted (§10, §12)
      for (const item of conn.entriesByIdentityId.values()) {
        item.availability =
          unavailableCode === 'provider_permission_revoked'
            ? 'provider_permission_revoked'
            : conn.state;
        const inc = this.inclusions.get(item.inclusionId);
        if (inc) {
          inc.availability = item.availability;
        }
      }
      if (conn.state === 'permission_revoked' || conn.state === 'reauth_required') {
        for (const id of conn.entriesByIdentityId.keys()) {
          this.derivedIndexCache.delete(id);
        }
      }
      this.onConnectionChanged?.(connectionId);
      return { entryCount: conn.entriesByIdentityId.size, ambiguousCount: 0, state: conn.state };
    }

    const priorEntries = new Map(conn.entriesByIdentityId);
    const nextEntries = new Map<string, BoundConnectionEntry>();
    let ambiguousCount = 0;
    const seen = indexObserved(scanEntries);
    const readPaths = partlyRead ? new Set(scanEntries.map((e) => e.relativePath)) : null;
    /** A reading that stopped early says nothing about what it did not reach. That file is gone only when it is not in its place any more. */
    const notReached = async (item: BoundConnectionEntry) => Boolean(readPaths && !readPaths.has(item.entry.relativePath) &&
      (this.isCloudKind(conn.providerKind) || (await fs.access(item.fullPath).then(() => true, () => false))));

    // Step A: Reconcile prior entries for rename, ambiguous swap, or deletion
    for (const [identityId, priorItem] of priorEntries) {
      const phys = this.physicalIdentities.get(identityId);
      if (!phys) continue;
      const matchRes = matchObservedIdentity(phys.evidence, seen);
      if (matchRes.status === 'ambiguous') {
        ambiguousCount += 1;
        // Preserve prior identity & metadata, mark identity_ambiguous — NEVER auto-retarget to same filename!
        const updatedItem: BoundConnectionEntry = {
          ...priorItem,
          availability: 'identity_ambiguous'
        };
        nextEntries.set(identityId, updatedItem);
        const inc = this.inclusions.get(priorItem.inclusionId);
        if (inc) inc.availability = 'identity_ambiguous';
        this.derivedIndexCache.delete(identityId);
      } else if (matchRes.status === 'absent' && (await notReached(priorItem))) {
        nextEntries.set(identityId, priorItem);
      } else if (matchRes.status === 'absent') {
        const updatedItem: BoundConnectionEntry = {
          ...priorItem,
          availability: 'physically_deleted'
        };
        nextEntries.set(identityId, updatedItem);
        const inc = this.inclusions.get(priorItem.inclusionId);
        if (inc) inc.availability = 'physically_deleted';
        this.derivedIndexCache.delete(identityId);
      }
    }

    /** Which tracked identities can match, by what a certain match must share. */
    const known = new Map<string, Set<string>>();
    for (const [id, phys] of this.physicalIdentities) {
      for (const key of identityKeys(phys.evidence)) {
        const ids = known.get(key);
        if (ids) ids.add(id); else known.set(key, new Set([id]));
      }
    }

    // Step B: Populate all currently scanned entries using verified physical identity matching
    for (const entry of scanEntries) {
      const fullPath =
        cloudObjectIdByEntry?.get(entry) ??
        (entry.relativePath ? path.join(conn.rootPath, entry.relativePath) : conn.rootPath);
      const identityId = this.findOrCreatePhysicalIdentity({
        observed: entry,
        fullPath,
        providerKind: conn.providerKind,
        priorEntriesInConnection: priorEntries,
        known
      });

      const priorMatch = priorEntries.get(identityId);
      const inclusionId = priorMatch?.inclusionId ?? crypto.randomUUID();

      const meta = inspectMetadataOnly(fullPath, {
        providerKind: conn.providerKind,
        evidence: entry.evidence
      });
      const entryAvailability: SourceAvailabilityState =
        meta.availability === 'unindexed_unsupported' ? 'unindexed_unsupported' : 'available';

      nextEntries.set(identityId, {
        fullPath,
        entry,
        inclusionId,
        availability: entryAvailability
      });
      this.linkIdentityToConnection(identityId, connectionId);

      const existingInc = this.inclusions.get(inclusionId);
      this.inclusions.set(inclusionId, {
        inclusionId,
        connectionId,
        contextId: conn.contextId,
        sectionScope: conn.sectionScope,
        physicalIdentityId: identityId,
        isFolderRoot: conn.isFolderRoot && entry.isDirectory && entry.relativePath === '',
        displayName: entry.name,
        relativePath: entry.relativePath || entry.name,
        availability: entryAvailability,
        hiddenFromSection: existingInc?.hiddenFromSection ?? false,
        ...(existingInc?.removed ? { removed: true, isDisconnected: true } : { isDisconnected: false })
      });

      if (!existingInc?.hiddenFromSection) {
        this.derivedIndexCache.set(identityId, meta);
      }
    }

    conn.entriesByIdentityId = nextEntries;
    conn.partlyRead = partlyRead;
    conn.diagnosticMessage = undefined;
    conn.state = ambiguousCount > 0 ? 'identity_ambiguous' : 'connected';
    this.onConnectionChanged?.(connectionId);
    return { entryCount: conn.entriesByIdentityId.size, ambiguousCount, state: conn.state };
  }

  disconnectConnection(connectionId: string, confirmDisconnect: boolean): { disconnected: boolean } {
    if (!confirmDisconnect) {
      throw new DomainError('PRECONDITION_FAILED', 'Disconnecting a source requires explicit confirmation');
    }
    const conn = this.getConnection(connectionId);
    conn.state = 'disconnected';
    conn.lastCheckedAt = new Date().toISOString();

    for (const [identityId, entry] of conn.entriesByIdentityId) {
      const inc = this.inclusions.get(entry.inclusionId);
      if (inc) {
        inc.isDisconnected = true;
        inc.availability = 'disconnected';
      }
      entry.availability = 'disconnected';
      const hasSurvivingInclusion = Array.from(this.inclusions.values()).some(
        (candidate) =>
          candidate.physicalIdentityId === identityId &&
          !candidate.isDisconnected &&
          !candidate.hiddenFromSection
      );
      if (
        !hasSurvivingInclusion &&
        shouldInvalidateDerivedArtifacts({ availability: 'disconnected', disconnected: true })
      ) {
        this.derivedIndexCache.delete(identityId);
      }
    }
    this.onConnectionChanged?.(connectionId);
    return { disconnected: true };
  }

  async refreshEntryAfterAuthorizedWrite(connectionId: string, fullPath: string): Promise<void> {
    const conn = this.connections.get(connectionId);
    if (!conn) return;
    if (this.isCloudKind(conn.providerKind)) {
      await this.observeConnection(connectionId).catch(() => undefined);
      return;
    }
    try {
      const fresh = await extractFileIdentityEvidence(fullPath, conn.providerKind);
      for (const [identityId, item] of conn.entriesByIdentityId) {
        if (path.resolve(item.fullPath) === path.resolve(fullPath)) {
          const phys = this.physicalIdentities.get(identityId);
          if (phys) {
            phys.evidence = fresh;
            phys.sourceRevision += 1;
          }
          item.entry = {
            ...item.entry,
            evidence: fresh
          };
          item.availability = 'available';
        }
      }
    } catch {
      // Ignore if path no longer exists
    }
  }

  async reconnectConnection(
    connectionId: string,
    selectionToken?: string
  ): Promise<{ reconnected: boolean; state: DesktopSourceStatus['state'] }> {
    const conn = this.getConnection(connectionId);
    if (selectionToken) {
      const ticket = this.consumeValidTicket(selectionToken, conn.contextId);
      conn.rootPath = ticket.resolvedPath;
      conn.providerKind = ticket.providerKind;
    } else if (!this.isCloudKind(conn.providerKind)) {
      const there = await fs.stat(conn.rootPath).catch(() => null);
      if (!there || there.isDirectory() !== conn.isFolderRoot) return { reconnected: false, state: 'storage_unavailable' };
    }
    if ([...this.connections.values()].some((other) => other !== conn && other.contextId === conn.contextId && other.sectionScope === conn.sectionScope && other.isFolderRoot && other.state !== 'disconnected' && sameFile(other.rootPath, conn.rootPath))) {
      throw new DomainError('PRECONDITION_FAILED', 'This folder already shows here. Delete the details of the disconnected one if you do not need them.');
    }
    conn.state = 'connected';
    conn.connectedAt = new Date().toISOString();
    for (const entry of conn.entriesByIdentityId.values()) {
      const inc = this.inclusions.get(entry.inclusionId);
      if (inc) inc.isDisconnected = Boolean(inc.removed);
    }
    const obs = await this.observeConnection(connectionId);
    return { reconnected: true, state: obs.state };
  }

  removeInclusion(
    inclusionId: string,
    contextId: string
  ): { removed: boolean; survivingInclusionCount: number } {
    const inc = this.getInclusion(inclusionId);
    if (inc.contextId !== contextId) {
      throw new DomainError('FORBIDDEN', 'This file is not in this Project.');
    }
    for (const one of this.withInside(inc)) {
      if (one.removed) continue;
      one.removed = true;
      one.isDisconnected = true;
    }

    const surviving = Array.from(this.inclusions.values()).filter(
      (candidate) =>
        candidate.physicalIdentityId === inc.physicalIdentityId &&
        candidate.contextId === inc.contextId &&
        candidate.sectionScope === inc.sectionScope &&
        !candidate.isDisconnected
    );
    if (surviving.length === 0) {
      this.derivedIndexCache.delete(inc.physicalIdentityId);
    }
    this.onConnectionChanged?.(inc.connectionId);
    return { removed: true, survivingInclusionCount: surviving.length };
  }

  /**
   * A person deleted this file or folder here, so its entry goes everywhere it was listed. One that disappears by itself
   * stays in the list instead, because it may only have been moved.
   */
  async forgetDeleted(physicalIdentityId: string): Promise<void> {
    for (const connectionId of [...(this.identityToConnections.get(physicalIdentityId) ?? [])]) {
      await this.observeConnection(connectionId).catch(() => undefined);
      const conn = this.connections.get(connectionId);
      const entry = conn?.entriesByIdentityId.get(physicalIdentityId);
      const inclusion = entry && this.inclusions.get(entry.inclusionId);
      if (!conn || !inclusion || entry.availability !== 'physically_deleted') continue;
      for (const one of this.withInside(inclusion)) {
        conn.entriesByIdentityId.delete(one.physicalIdentityId);
        this.inclusions.delete(one.inclusionId);
        this.sectionMetadata.delete(one.inclusionId);
        this.derivedIndexCache.delete(one.physicalIdentityId);
        this.identityToConnections.get(one.physicalIdentityId)?.delete(connectionId);
      }
      this.onConnectionChanged?.(connectionId);
    }
  }

  /** An entry, and for a folder also what is inside it. */
  private withInside(inc: BoundInclusionState): BoundInclusionState[] {
    if (!this.physicalIdentities.get(inc.physicalIdentityId)?.isDirectory) return [inc];
    const above = inc.relativePath.replace(/[\\/]+$/, '') + path.sep;
    return [inc, ...[...this.inclusions.values()].filter((one) => one.connectionId === inc.connectionId && one.relativePath.startsWith(above))];
  }

  /** Undo of a removal. The file was never touched, so its entry and details are as before. */
  restoreInclusion(inclusionId: string, contextId: string): { restored: boolean } {
    const inc = this.getInclusion(inclusionId);
    if (inc.contextId !== contextId) throw new DomainError('FORBIDDEN', 'This file is not in this Project.');
    const conn = this.getConnection(inc.connectionId);
    if (!inc.removed || conn.state === 'disconnected') return { restored: false };
    for (const one of this.withInside(inc)) {
      delete one.removed;
      one.isDisconnected = false;
    }
    this.onConnectionChanged?.(inc.connectionId);
    return { restored: true };
  }

  setInclusionVisibility(
    inclusionId: string,
    contextId: string,
    hiddenFromSection: boolean
  ): { updated: boolean; hiddenFromSection: boolean } {
    const inc = this.getInclusion(inclusionId);
    if (inc.contextId !== contextId) {
      throw new DomainError('FORBIDDEN', 'This file is not in this Project.');
    }
    inc.hiddenFromSection = hiddenFromSection;
    if (hiddenFromSection) {
      this.derivedIndexCache.delete(inc.physicalIdentityId);
    }
    this.onConnectionChanged?.(inc.connectionId);
    return { updated: true, hiddenFromSection };
  }

  async locateSource(params: {
    sourceIdentityId: string;
    selectionToken: string;
    confirmUseAsReplacement?: boolean;
  }): Promise<{ resolved: boolean; identityMatch: 'certain' | 'ambiguous'; availability: SourceAvailabilityState }> {
    const phys = this.physicalIdentities.get(params.sourceIdentityId);
    if (!phys) {
      throw new DomainError('NOT_FOUND', 'This file is no longer listed here.');
    }
    const ticket = this.consumeValidTicket(params.selectionToken);
    const observed = await extractFileIdentityEvidence(ticket.resolvedPath, ticket.providerKind);
    const confidence = evaluatePhysicalIdentityConfidence(phys.evidence, observed);

    if (confidence === 'ambiguous' && !params.confirmUseAsReplacement) {
      return {
        resolved: false,
        identityMatch: 'ambiguous',
        availability: 'identity_ambiguous'
      };
    }

    phys.evidence = observed;
    phys.lastKnownFullPath = ticket.resolvedPath;
    phys.sourceRevision += 1;

    const connIds = this.identityToConnections.get(params.sourceIdentityId) ?? new Set();
    for (const cid of connIds) {
      const conn = this.connections.get(cid);
      const existing = conn?.entriesByIdentityId.get(params.sourceIdentityId);
      if (conn && existing) {
        existing.fullPath = ticket.resolvedPath;
        existing.entry = {
          relativePath: path.relative(conn.rootPath, ticket.resolvedPath) || observed.observedName,
          name: observed.observedName,
          isDirectory: false,
          evidence: observed
        };
        existing.availability = 'available';
        const inc = this.inclusions.get(existing.inclusionId);
        if (inc) {
          inc.displayName = observed.observedName;
          inc.availability = 'available';
        }
      }
      this.onConnectionChanged?.(cid);
    }

    return {
      resolved: true,
      identityMatch: confidence,
      availability: 'available'
    };
  }

  setSectionMetadata(
    inclusionId: string,
    contextId: string,
    updates: {
      description?: string | null;
      stage?: string | null;
      progress?: WorkSpaceProgress | null;
      referenceNumber?: string | null;
      detectedApplication?: string;
      expectedRevision?: number;
      baseFieldRevisions?: Record<string, number>;
      /** Set when the server accepted these values, with the revisions it gave them. */
      serverFieldRevisions?: Record<string, number>;
    }
  ): SectionMetadataEntry {
    const inc = this.getInclusion(inclusionId);
    if (inc.contextId !== contextId) {
      throw new DomainError('FORBIDDEN', 'This file is not in this Project.');
    }
    const existing = this.sectionMetadata.get(inclusionId);
    const currentFieldRevs = existing?.fieldRevisions ?? {
      description: 1,
      stage: 1,
      progress: 1,
      referenceNumber: 1
    };
    const curRev = existing?.rowRevision ?? 1;
    const changed = DETAIL_FIELDS.filter((field) => updates[field] !== undefined);
    const waiting = unsentDetails(existing);
    const sending: Pick<SectionMetadataEntry, 'unsent' | 'serverFieldRevisions'> = updates.serverFieldRevisions
      ? { unsent: waiting.filter((field) => !changed.includes(field)), serverFieldRevisions: updates.serverFieldRevisions }
      : { unsent: [...new Set([...waiting, ...changed])], serverFieldRevisions: existing?.serverFieldRevisions };

    if (updates.expectedRevision !== undefined || updates.baseFieldRevisions !== undefined) {
      const merge = evaluateWorkSpaceMetadataFieldMerge({
        current: {
          description: existing?.description ?? null,
          stage: existing?.stage ?? null,
          progress: existing?.progress ?? null,
          referenceNumber: existing?.referenceNumber ?? null,
          fieldRevisions: currentFieldRevs
        },
        patch: {
          description: updates.description,
          stage: updates.stage,
          progress: updates.progress,
          referenceNumber: updates.referenceNumber
        },
        baseFieldRevisions: (updates.baseFieldRevisions ?? {}) as Record<string, number>,
        fallbackBaseRevision: updates.expectedRevision ?? curRev
      });
      if (merge.outcome === 'conflict') {
        throw new DomainError(
          'CONFLICT',
          `Concurrent Work Space edit conflict on field(s): ${merge.conflictingFields.join(', ')}`
        );
      }
      const next: SectionMetadataEntry = {
        inclusionId,
        sectionScope: inc.sectionScope,
        description: merge.mergedState.description ?? undefined,
        stage: merge.mergedState.stage ?? undefined,
        progress: merge.mergedState.progress ?? undefined,
        referenceNumber: merge.mergedState.referenceNumber ?? undefined,
        detectedApplication: updates.detectedApplication ?? existing?.detectedApplication,
        rowRevision: curRev + 1,
        fieldRevisions: merge.mergedState.fieldRevisions,
        updatedAt: new Date().toISOString(),
        ...sending
      };
      this.sectionMetadata.set(inclusionId, next);
      this.onConnectionChanged?.(inc.connectionId);
      return next;
    }

    const nextFieldRevisions = { ...currentFieldRevs };
    if (updates.description !== undefined) nextFieldRevisions.description += 1;
    if (updates.stage !== undefined) nextFieldRevisions.stage += 1;
    if (updates.progress !== undefined) nextFieldRevisions.progress += 1;
    if (updates.referenceNumber !== undefined) nextFieldRevisions.referenceNumber += 1;

    const next: SectionMetadataEntry = {
      inclusionId,
      sectionScope: inc.sectionScope,
      description:
        updates.description === null ? undefined : (updates.description ?? existing?.description),
      stage: updates.stage === null ? undefined : (updates.stage ?? existing?.stage),
      progress: updates.progress === null ? undefined : (updates.progress ?? existing?.progress),
      referenceNumber:
        updates.referenceNumber === null
          ? undefined
          : (updates.referenceNumber ?? existing?.referenceNumber),
      detectedApplication: updates.detectedApplication ?? existing?.detectedApplication,
      rowRevision: existing ? curRev + 1 : 1,
      fieldRevisions: nextFieldRevisions,
      updatedAt: new Date().toISOString(),
      ...sending
    };
    this.sectionMetadata.set(inclusionId, next);
    this.onConnectionChanged?.(inc.connectionId);
    return next;
  }

  getSectionMetadata(inclusionId: string): SectionMetadataEntry | undefined {
    return this.sectionMetadata.get(inclusionId);
  }

  listConnections(params: {
    contextId: string;
    sectionScope: SectionScopeKind;
  }): DesktopSourceConnectionSummary[] {
    const res: DesktopSourceConnectionSummary[] = [];
    for (const conn of this.connections.values()) {
      if (conn.contextId !== params.contextId || conn.sectionScope !== params.sectionScope) continue;
      res.push({
        connectionId: conn.connectionId,
        providerKind: conn.providerKind,
        displayName: conn.displayName ?? (path.basename(conn.rootPath) || conn.rootPath),
        sectionScope: conn.sectionScope,
        isFolderRoot: conn.isFolderRoot,
        state: conn.state,
        entryCount: conn.entriesByIdentityId.size,
        ...(conn.mapsConnectionId || conn.publication?.serverConnectionId ? { serverConnectionId: conn.mapsConnectionId ?? conn.publication!.serverConnectionId } : {}),
        ...(conn.publication?.withdrawn ? { withdrawn: true } : {}),
        ...(conn.partlyRead ? { partlyRead: true } : {}),
        lastCheckedAt: conn.lastCheckedAt,
        ...(conn.createdAt ? { createdAt: conn.createdAt } : {}),
        ...(conn.connectedAt ? { connectedAt: conn.connectedAt } : {}),
        ...(this.isCloudKind(conn.providerKind) ? {} : { storageLocationLabel: conn.rootPath }),
        diagnosticMessage: conn.diagnosticMessage
      });
    }
    return res;
  }

  discardPreservedMetadata(inclusionId: string, contextId: string): { discarded: boolean } {
    const inc = this.getInclusion(inclusionId);
    if (inc.contextId !== contextId) {
      throw new DomainError('FORBIDDEN', 'This file is not in this Project.');
    }
    if (!inc.isDisconnected && inc.availability !== 'physically_deleted') {
      throw new DomainError(
        'PRECONDITION_FAILED',
        'The details of a file can be deleted only after its folder is disconnected.'
      );
    }
    const existed = this.sectionMetadata.delete(inclusionId);
    this.derivedIndexCache.delete(inc.physicalIdentityId);
    this.onConnectionChanged?.(inc.connectionId);
    return { discarded: existed };
  }

  getDerivedIndexEntry(sourceIdentityId: string): LocalFileMetadataSummary | undefined {
    return this.derivedIndexCache.get(sourceIdentityId);
  }

  listSectionEntries(params: {
    contextId: string;
    sectionScope: SectionScopeKind;
    includeHidden?: boolean;
    offset?: number;
    limit?: number;
  }): ListSourceEntriesResult {
    const matchingInclusions: SourceInclusionRecord[] = [];
    for (const inc of this.inclusions.values()) {
      if (inc.contextId !== params.contextId || inc.sectionScope !== params.sectionScope || this.isClosed(inc.connectionId, inc.relativePath)) continue;
      matchingInclusions.push({
        inclusionId: asBrand(inc.inclusionId),
        connectionId: asBrand(inc.connectionId),
        physicalIdentityId: asBrand(inc.physicalIdentityId),
        sectionScope: inc.sectionScope,
        isFolderRoot: inc.isFolderRoot,
        displayName: inc.displayName,
        availability: inc.availability,
        hiddenFromSection: inc.hiddenFromSection,
        isDisconnected: inc.isDisconnected
      });
    }

    const deduped = deduplicateSectionInclusions(matchingInclusions, params.sectionScope).filter(
      (entry) => params.includeHidden || !entry.hiddenFromSection
    );

    const offset = params.offset ?? 0;
    const limit = params.limit ?? 200;
    const sliced = deduped.slice(offset, offset + limit);

    const entries: DesktopSourceEntrySummary[] = sliced.map((d) => {
      const inc = this.inclusions.get(d.primaryInclusionId)!;
      const conn = this.connections.get(inc.connectionId);
      const phys = this.physicalIdentities.get(d.physicalIdentityId);
      const idx = this.derivedIndexCache.get(d.physicalIdentityId);
      const meta = this.sectionMetadata.get(d.primaryInclusionId);
      const normalizedRel = inc.relativePath.replace(/\\/g, '/');
      const slashIdx = normalizedRel.lastIndexOf('/');
      const parentRelativePath = slashIdx > 0 ? normalizedRel.slice(0, slashIdx) : '';
      const rootLabel = conn ? (conn.displayName ?? (path.basename(conn.rootPath) || conn.rootPath)) : '';
      const appDetection =
        phys?.isDirectory
          ? { detectedApplication: 'Folder', textExtractionSupported: false }
          : detectApplicationFromFileName(d.displayName);

      return {
        sourceIdentityId: d.physicalIdentityId,
        primaryInclusionId: d.primaryInclusionId,
        overlappingInclusionIds: d.overlappingInclusionIds,
        connectionId: inc.connectionId,
        connectionRootName: rootLabel,
        displayName: d.displayName,
        relativePath: normalizedRel,
        parentRelativePath,
        isDirectory: phys?.isDirectory ?? false,
        isFolderRoot: conn?.isFolderRoot ?? d.isFolderRoot,
        availability: d.availability,
        hiddenFromSection: d.hiddenFromSection,
        sizeBytes: phys?.evidence.sizeBytes,
        lastModifiedAt: phys?.evidence.lastModifiedAt ?? null,
        textIndexSupported: idx?.textExtractionSupported ?? appDetection.textExtractionSupported,
        description:
          inc.sectionScope === 'project_documents' ? null : (meta?.description ?? null),
        stage: inc.sectionScope === 'project_documents' ? null : (meta?.stage ?? null),
        progress: inc.sectionScope === 'project_documents' ? null : (meta?.progress ?? null),
        referenceNumber:
          inc.sectionScope === 'project_documents' ? null : (meta?.referenceNumber ?? null),
        detectedApplication: idx?.detectedApplication ?? appDetection.detectedApplication,
        storageLocationLabel:
          d.availability === 'permission_revoked' || d.availability === 'provider_permission_revoked'
            ? undefined
            : conn?.isFolderRoot
              ? `${rootLabel}/${normalizedRel}`.replace(/\/+/g, '/')
              : d.displayName,
        rowRevision: meta?.rowRevision ?? 1,
        fieldRevisions: meta?.fieldRevisions ?? {
          description: 1,
          stage: 1,
          progress: 1,
          referenceNumber: 1
        },
        unsentDetails: unsentDetails(meta),
        serverFieldRevisions: meta?.serverFieldRevisions
      };
    });

    return {
      entries,
      totalCount: deduped.length,
      nextOffset: offset + entries.length < deduped.length ? offset + entries.length : null
    };
  }

  redactContext(contextId: string): void {
    for (const [cid, conn] of this.connections) {
      if (conn.contextId === contextId) {
        for (const identityId of conn.entriesByIdentityId.keys()) {
          this.derivedIndexCache.delete(identityId);
          this.identityToConnections.get(identityId)?.delete(cid);
        }
        conn.state = 'permission_revoked';
        conn.entriesByIdentityId.clear();
        this.connections.delete(cid);
      }
    }
    for (const [incId, inc] of this.inclusions) {
      if (inc.contextId === contextId) {
        this.derivedIndexCache.delete(inc.physicalIdentityId);
        this.inclusions.delete(incId);
      }
    }
  }

  async verifyReadableForOpen(sourceIdentityId: string, expectedContextId: string): Promise<string> {
    const resolved = this.resolveVerifiedSourcePath(sourceIdentityId, expectedContextId);
    if (resolved.connection.contextId !== expectedContextId) {
      throw new DomainError('FORBIDDEN', 'This file is not in this Project.');
    }
    if (this.isCloudKind(resolved.connection.providerKind)) {
      const adapter = this.getCloudAdapter(
        resolved.connection.connectionId,
        resolved.connection.providerKind
      );
      const avail = await adapter.probeAvailability(resolved.fullPath);
      if (avail !== 'available') {
        throw new DomainError(
          avail === 'reauth_required' ? 'UNAUTHENTICATED' : 'FORBIDDEN',
          `Cloud source is currently ${avail}`
        );
      }
      return resolved.fullPath;
    }
    await fs.access(resolved.fullPath);
    return resolved.fullPath;
  }
}
