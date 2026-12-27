import type { DesktopSourceConnectionSummary, DesktopSourceEntrySummary } from '@cwos/desktop-contracts';
import { inferDocumentFileType, type SourceAvailabilityState, type StorageProviderKind, type WorkSpaceProgress } from '@cwos/domain';

type Detail = 'description' | 'stage' | 'progress' | 'referenceNumber';

/** One row of a file list as the server answers it, whatever the section. */
export interface ServerFile {
  primaryInclusionId: string; physicalIdentityId: string; overlappingInclusionIds: string[]; connectionId: string; connectionDisplayName: string; providerKind: StorageProviderKind;
  relativePath: string; parentRelativePath: string; isDirectory: boolean; isFolderRoot: boolean; displayName: string; availability: SourceAvailabilityState; hiddenFromSection: boolean;
  detectedApplication?: string; fileSizeBytes: number | null; fileType?: string | null; lastModifiedAt: string | null; storageLocationLabel: string | null; pinned?: boolean; locked?: boolean;
  contextMetadata?: ({ rowRevision: number; fieldRevisions?: Record<string, number>; updatedAt?: string | null; updatedBy?: string | null } & Partial<Record<Detail, string | null>>) | null;
}
export interface ServerConnection { connectionId: string; providerKind: StorageProviderKind; displayName: string; state: string; entryCount: number; isFolderRoot: boolean; disconnectedAt: string | null }
export interface ServerSection { entries: ServerFile[]; connections: ServerConnection[]; removedIds?: string[]; stageAliases?: Record<string, string> }

export interface SectionFile {
  /** What the server calls it, so pins, links and details mean the same on every computer. */
  inclusionId: string;
  /** What this computer calls it. Missing for files that only the server or a colleague's computer knows. */
  localId?: string;
  sourceIdentityId: string; overlappingInclusionIds: string[]; connectionId: string; connectionDisplayName: string; providerKind: StorageProviderKind;
  relativePath: string; parentRelativePath: string; isDirectory: boolean; isFolderRoot: boolean; displayName: string; availability: SourceAvailabilityState; hiddenFromSection: boolean;
  detectedApplication: string; fileType: string | null; description: string | null; stage: string | null; progress: WorkSpaceProgress | null; referenceNumber: string | null;
  rowRevision: number; fieldRevisions: Record<string, number>; updatedAt: string | null; updatedBy: string | null; fileSizeBytes: number | null; lastModifiedAt: string | null; storageLocationLabel: string | null; pinned: boolean;
  /** A folder that only chosen people open. */
  locked?: boolean;
  /** In a folder on another computer. Its name and details are known, the file itself cannot be reached here. */
  elsewhere?: true;
}
export interface SectionConnection extends ServerConnection { serverConnectionId?: string; storageLocationLabel?: string | null; diagnosticMessage?: string; partlyRead?: boolean; connectedAt?: string; elsewhere?: true;
  /** Disconnected in a browser, while the folder here is as before. Connecting it again needs no folder dialog. */
  offOnlyOnServer?: true }
export interface DetailToSend { inclusionId: string; localId: string; displayName: string; baseFieldRevisions: Record<string, number>; patch: Partial<Record<Detail, string | null>> }

const FIRST: Record<Detail, number> = { description: 1, stage: 1, progress: 1, referenceNumber: 1 };
const inside = (path: string) => path.replace(/\\/g, '/').replace(/^\/+|\/+$/g, '');
const parentOf = (path: string) => (path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : '');

export function fromServerFile(e: ServerFile): SectionFile {
  const details = e.contextMetadata;
  return {
    inclusionId: e.primaryInclusionId, sourceIdentityId: e.physicalIdentityId, overlappingInclusionIds: e.overlappingInclusionIds, connectionId: e.connectionId, connectionDisplayName: e.connectionDisplayName,
    providerKind: e.providerKind, relativePath: e.relativePath, parentRelativePath: e.parentRelativePath, isDirectory: e.isDirectory, isFolderRoot: e.isFolderRoot, displayName: e.displayName,
    availability: e.availability, hiddenFromSection: e.hiddenFromSection, detectedApplication: e.detectedApplication ?? '', fileType: e.fileType ?? inferDocumentFileType(e.displayName, e.isDirectory),
    description: details?.description ?? null, stage: details?.stage ?? null, progress: (details?.progress ?? null) as WorkSpaceProgress | null, referenceNumber: details?.referenceNumber ?? null,
    rowRevision: details?.rowRevision ?? 1, fieldRevisions: details?.fieldRevisions ?? FIRST, updatedAt: details?.updatedAt ?? null, updatedBy: details?.updatedBy ?? null, fileSizeBytes: e.fileSizeBytes, lastModifiedAt: e.lastModifiedAt,
    storageLocationLabel: e.storageLocationLabel, pinned: e.pinned ?? false, locked: e.locked
  };
}

/**
 * The files of one section in the desktop app: what is really on this computer, with the details everyone shares, and
 * after that what colleagues added on other computers. The server is asked for hidden files too, and `includeHidden`
 * decides here. Without an answer from the server, this computer's own list and details stand.
 */
export function mergeSectionFiles(input: { entries: DesktopSourceEntrySummary[]; connections: DesktopSourceConnectionSummary[]; server: ServerSection | null; includeHidden: boolean; pinnedIds: ReadonlySet<string> }) {
  const { server, includeHidden, pinnedIds } = input;
  const byId = new Map((server?.entries ?? []).map((e) => [e.primaryInclusionId, e]));
  const byPlace = new Map((server?.entries ?? []).map((e) => [`${e.connectionId}|${inside(e.relativePath)}`, e]));
  const removed = new Set(server?.removedIds);
  const local = new Map(input.connections.map((c) => [c.connectionId, c]));
  const known = new Set(input.connections.flatMap((c) => (c.serverConnectionId ? [c.serverConnectionId] : [])));
  const offOnServer = new Set((server?.connections ?? []).filter((c) => c.disconnectedAt || c.state === 'disconnected').map((c) => c.connectionId));
  /** Someone disconnected it in a browser. The real folder is still there, so this computer cannot see that by itself. */
  const isOff = (c: DesktopSourceConnectionSummary) => c.state === 'disconnected' || Boolean(c.serverConnectionId && !c.withdrawn && offOnServer.has(c.serverConnectionId));
  const aliases = server?.stageAliases ?? {};
  const toSend: DetailToSend[] = [];

  const row = (e: DesktopSourceEntrySummary, c: DesktopSourceConnectionSummary): SectionFile[] => {
    const relativePath = c.isFolderRoot ? inside(e.relativePath) : '';
    const there = byId.get(e.primaryInclusionId) ?? (c.serverConnectionId ? byPlace.get(`${c.serverConnectionId}|${relativePath}`) : undefined);
    if (isOff(c) || removed.has(e.primaryInclusionId)) return [];
    const details = there?.contextMetadata;
    const value = (field: Detail) => (details && !e.unsentDetails?.includes(field) ? details[field] ?? null : e[field] ?? null);
    const inclusionId = there?.primaryInclusionId ?? e.primaryInclusionId;
    if (there && e.unsentDetails?.length) {
      toSend.push({ inclusionId, localId: e.primaryInclusionId, displayName: e.displayName, baseFieldRevisions: e.serverFieldRevisions ?? FIRST, patch: Object.fromEntries(e.unsentDetails.map((field) => [field, e[field] ?? null])) });
    }
    const stage = value('stage');
    return [{
      inclusionId, localId: e.primaryInclusionId, sourceIdentityId: e.sourceIdentityId, overlappingInclusionIds: e.overlappingInclusionIds, connectionId: e.connectionId,
      connectionDisplayName: e.connectionRootName ?? c.displayName, providerKind: c.providerKind, relativePath: relativePath || (c.isFolderRoot ? '' : e.displayName), parentRelativePath: parentOf(relativePath),
      isDirectory: e.isDirectory, isFolderRoot: e.isDirectory && !relativePath, displayName: e.displayName, availability: e.availability, hiddenFromSection: e.hiddenFromSection || Boolean(there?.hiddenFromSection),
      detectedApplication: e.detectedApplication ?? 'Other File', fileType: inferDocumentFileType(e.displayName, e.isDirectory), description: value('description'), stage: stage ? aliases[stage] ?? stage : null,
      progress: value('progress') as WorkSpaceProgress | null, referenceNumber: value('referenceNumber'), rowRevision: details?.rowRevision ?? e.rowRevision ?? 1, fieldRevisions: details?.fieldRevisions ?? e.fieldRevisions ?? FIRST,
      updatedAt: details?.updatedAt ?? null, updatedBy: details?.updatedBy ?? null, fileSizeBytes: e.sizeBytes ?? null, lastModifiedAt: e.lastModifiedAt ?? null, storageLocationLabel: e.storageLocationLabel ?? null, pinned: pinnedIds.has(inclusionId), locked: there?.locked
    }];
  };

  // The scan lists what is inside a registered folder. The folder itself answers to the id of its connection.
  const roots = input.connections.filter((c) => c.isFolderRoot).flatMap((c) => row({
    sourceIdentityId: c.connectionId, primaryInclusionId: c.connectionId, overlappingInclusionIds: [], connectionId: c.connectionId, connectionRootName: c.displayName, displayName: c.displayName, relativePath: '',
    isDirectory: true, textIndexSupported: false, availability: c.state === 'connected' || c.state === 'unindexed_unsupported' ? 'available' : 'temporarily_unavailable', hiddenFromSection: false, detectedApplication: 'Folder',
    storageLocationLabel: c.storageLocationLabel
  }, c));
  const mine = input.entries.flatMap((e) => { const c = local.get(e.connectionId); return c ? row(e, c) : []; });
  const shownHere = new Set([...roots, ...mine].map((f) => f.inclusionId));
  const others = (server?.entries ?? []).filter((e) => !known.has(e.connectionId) && !shownHere.has(e.primaryInclusionId))
    .map((e): SectionFile => ({ ...fromServerFile(e), availability: e.availability === 'available' ? 'storage_unavailable' : e.availability, elsewhere: true }));

  return {
    files: [...roots, ...mine, ...others].filter((f) => includeHidden || !f.hiddenFromSection),
    connections: [
      ...input.connections.map((c): SectionConnection => ({
        connectionId: c.connectionId, serverConnectionId: c.serverConnectionId, providerKind: c.providerKind, displayName: c.displayName, state: isOff(c) ? 'disconnected' : c.state, entryCount: c.entryCount,
        isFolderRoot: c.isFolderRoot, disconnectedAt: null, storageLocationLabel: c.storageLocationLabel ?? null, diagnosticMessage: c.diagnosticMessage, partlyRead: c.partlyRead, connectedAt: c.connectedAt, ...(isOff(c) && c.state !== 'disconnected' ? { offOnlyOnServer: true as const } : {})
      })),
      ...(server?.connections ?? []).filter((c) => !known.has(c.connectionId)).map((c): SectionConnection => ({ ...c, serverConnectionId: c.connectionId, elsewhere: true }))
    ],
    toSend
  };
}
