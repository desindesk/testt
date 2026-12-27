import {
  OrganisationLifecycle,
  OrganisationRole,
  ProjectAccessLevel,
  ProjectLifecycle,
  SourceAvailabilityState,
  StorageProviderKind
} from '../types';
import { inferDocumentFileType } from '../project-documents/project-documents';

/**
 * Phase 10 — Organisation Library & Project Library Domain Rules
 * Authority: Product §§10–12, 15, 22–24; UX §§29, 33, 34; Tech §§4.2–4.3, 5.2, 7, 24, 31.3
 */

export type LibraryScopeKind = 'organisation_library' | 'project_library';

export type LibraryLayoutMode = 'list' | 'gallery';

export type LibrarySortOption = 'name_asc' | 'name_za' | 'date_modified' | 'file_type';

export interface LibraryViewPreferences {
  layout: LibraryLayoutMode;
  sortBy: LibrarySortOption;
  showDescriptions: boolean;
  expandedFolderKeys: string[];
}

export const DEFAULT_LIBRARY_VIEW_PREFERENCES: LibraryViewPreferences = {
  layout: 'list',
  sortBy: 'name_asc',
  showDescriptions: true,
  expandedFolderKeys: []
};

export interface LibraryEntry {
  inclusionId: string;
  physicalIdentityId: string;
  overlappingInclusionIds: string[];
  connectionId: string;
  connectionDisplayName: string;
  providerKind: StorageProviderKind;
  sectionScope: LibraryScopeKind;
  displayName: string;
  isDirectory: boolean;
  /** A folder that only chosen people open. */
  locked?: boolean;
  isFolderRoot: boolean;
  relativePath: string;
  parentRelativePath: string;
  availability: SourceAvailabilityState;
  hiddenFromSection: boolean;
  isDisconnected: boolean;
  storageLocationLabel: string | null;
  /** In a folder on another computer, so it cannot be opened here. */
  elsewhere?: boolean;
  fileSizeBytes: number | null;
  lastModifiedAt: string | null;
  fileType: string | null;
  /** File-only Creative Work OS metadata (always null on folders) */
  description: string | null;
  descriptionRowRevision: number;
  descriptionUpdatedAt: string | null;
  /** Unknown for what was written before it was kept, or without a connection. */
  descriptionUpdatedBy?: string | null;
}

export interface LibraryConnectionSummary {
  connectionId: string;
  providerKind: StorageProviderKind;
  displayName: string;
  state: string;
  entryCount: number;
  isFolderRoot: boolean;
  disconnectedAt: string | null;
}

export interface LibraryTreeNode {
  key: string;
  entry: LibraryEntry;
  depth: number;
  children: LibraryTreeNode[];
  hasDuplicateNameAtLevel: boolean;
}

export interface LibraryNeedsAttentionIssue {
  issueId: string;
  kind: 'connection_issue' | 'identity_ambiguous' | 'physically_deleted';
  connectionId: string;
  connectionDisplayName: string;
  providerKind: StorageProviderKind;
  availability: SourceAvailabilityState;
  reason: string;
  affectedEntries: LibraryEntry[];
}

export type LibraryActionKind =
  | 'open'
  | 'details'
  | 'edit_description'
  | 'copy_to_project_library'
  | 'copy_to_work_space'
  | 'rename'
  | 'move'
  | 'copy'
  | 'cut'
  | 'remove_from_library'
  | 'hide_from_library'
  | 'show_in_library'
  | 'delete_from_storage';

function compareAlphaAsc(a: string, b: string): number {
  return a.localeCompare(b, undefined, { sensitivity: 'base', numeric: true });
}

function compareTimestampDesc(aIso: string | null, bIso: string | null): number {
  const aMs = aIso ? Date.parse(aIso) || 0 : 0;
  const bMs = bIso ? Date.parse(bIso) || 0 : 0;
  return bMs - aMs;
}

/**
 * Masks protected filenames, folder names, paths, and descriptions when provider access is revoked (UX §§33, 34.5).
 */
export function maskProtectedLibraryEntry<T extends LibraryEntry>(entry: T): T {
  if (
    entry.availability !== 'permission_revoked' &&
    entry.availability !== 'provider_permission_revoked'
  ) {
    return {
      ...entry,
      // Enforce file-only descriptions: folders NEVER carry a description
      description: entry.isDirectory ? null : entry.description
    };
  }
  return {
    ...entry,
    displayName: entry.isDirectory
      ? 'Unavailable folder (no storage access)'
      : 'Unavailable file (no storage access)',
    relativePath: '',
    parentRelativePath: '',
    storageLocationLabel: null,
    fileSizeBytes: null,
    lastModifiedAt: null,
    fileType: null,
    description: null
  };
}

function sortLibraryNodesAtLevel(
  nodes: LibraryTreeNode[],
  sortBy: LibrarySortOption
): LibraryTreeNode[] {
  const sorted = [...nodes].sort((a, b) => {
    // Folders ALWAYS precede files within every real parent (Product §§11–12; UX §34.2)
    if (a.entry.isDirectory !== b.entry.isDirectory) {
      return a.entry.isDirectory ? -1 : 1;
    }
    if (sortBy === 'name_za') {
      const diff = compareAlphaAsc(b.entry.displayName, a.entry.displayName);
      return diff !== 0 ? diff : compareAlphaAsc(a.entry.connectionDisplayName, b.entry.connectionDisplayName);
    }
    if (sortBy === 'date_modified') {
      const timeDiff = compareTimestampDesc(a.entry.lastModifiedAt, b.entry.lastModifiedAt);
      if (timeDiff !== 0) return timeDiff;
    }
    if (sortBy === 'file_type') {
      const typeA = a.entry.fileType ?? inferDocumentFileType(a.entry.displayName, a.entry.isDirectory);
      const typeB = b.entry.fileType ?? inferDocumentFileType(b.entry.displayName, b.entry.isDirectory);
      const typeDiff = compareAlphaAsc(typeA, typeB);
      if (typeDiff !== 0) return typeDiff;
    }
    const nameDiff = compareAlphaAsc(a.entry.displayName, b.entry.displayName);
    return nameDiff !== 0 ? nameDiff : compareAlphaAsc(a.entry.connectionDisplayName, b.entry.connectionDisplayName);
  });

  const counts = new Map<string, number>();
  for (const node of sorted) {
    const k = `${node.entry.isDirectory ? 'd' : 'f'}:${node.entry.displayName.toLowerCase()}`;
    counts.set(k, (counts.get(k) ?? 0) + 1);
  }

  return sorted.map((node) => {
    const k = `${node.entry.isDirectory ? 'd' : 'f'}:${node.entry.displayName.toLowerCase()}`;
    return {
      ...node,
      children: sortLibraryNodesAtLevel(node.children, sortBy),
      hasDuplicateNameAtLevel: (counts.get(k) ?? 0) > 1
    };
  });
}

/**
 * Builds the continuous vertically scrolling real-folder hierarchy for Organisation/Project Library.
 * - Preserves nested real folders of arbitrary depth and empty connected folders.
 * - Individually added files outside connected folders appear directly at top level.
 * - Excludes disconnected and confirmed physically deleted items from live normal browsing.
 */
export function buildLibraryTree(
  entries: readonly LibraryEntry[],
  sortBy: LibrarySortOption = 'name_asc',
  includeHidden = false
): LibraryTreeNode[] {
  const visible = entries
    .filter(
      (e) =>
        !e.isDisconnected &&
        e.availability !== 'physically_deleted' &&
        (includeHidden || !e.hiddenFromSection)
    )
    .map((e) => maskProtectedLibraryEntry(e));

  const nodeByPathKey = new Map<string, LibraryTreeNode>();
  const allNodes: LibraryTreeNode[] = [];

  for (const entry of visible) {
    const normRel = entry.relativePath.replace(/^\/+|\/+$/g, '');
    const key = `${entry.connectionId}:${normRel || entry.inclusionId}`;
    const node: LibraryTreeNode = {
      key,
      entry,
      depth: 0,
      children: [],
      hasDuplicateNameAtLevel: false
    };
    allNodes.push(node);
    if (entry.isDirectory && normRel) {
      nodeByPathKey.set(`${entry.connectionId}:${normRel}`, node);
    } else if (entry.isDirectory && entry.isFolderRoot) {
      nodeByPathKey.set(`${entry.connectionId}:`, node);
    }
  }

  const roots: LibraryTreeNode[] = [];
  for (const node of allNodes) {
    const normParent = node.entry.parentRelativePath.replace(/^\/+|\/+$/g, '');
    if (node.entry.isFolderRoot) {
      roots.push(node);
      continue;
    }
    const parentNode = normParent
      ? nodeByPathKey.get(`${node.entry.connectionId}:${normParent}`)
      : nodeByPathKey.get(`${node.entry.connectionId}:`);
    if (parentNode && parentNode !== node) {
      parentNode.children.push(node);
    } else {
      roots.push(node);
    }
  }

  const assignDepth = (nodes: LibraryTreeNode[], depth: number): void => {
    for (const n of nodes) {
      n.depth = depth;
      assignDepth(n.children, depth + 1);
    }
  };

  const sortedRoots = sortLibraryNodesAtLevel(roots, sortBy);
  assignDepth(sortedRoots, 0);
  return sortedRoots;
}

/**
 * Searches permitted filenames and file descriptions across the ENTIRE accessible current Library,
 * including items under collapsed folders (Product §§11–12; UX §34.2). What lies in a folder with that name
 * comes after what has the word itself.
 * Never leaks revoked, hidden, disconnected, or physically deleted items.
 */
export function searchLibraryEntries(
  entries: readonly LibraryEntry[],
  query: string
): LibraryEntry[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const own = (e: LibraryEntry) => e.displayName.toLowerCase().includes(q) || (!e.isDirectory && Boolean(e.description?.toLowerCase().includes(q)));
  return entries
    .filter((e) => {
      if (
        e.isDisconnected ||
        e.hiddenFromSection ||
        e.availability === 'permission_revoked' ||
        e.availability === 'provider_permission_revoked' ||
        e.availability === 'physically_deleted'
      ) {
        return false;
      }
      return own(e) || e.relativePath.replace(/\\/g, '/').toLowerCase().split('/').slice(0, -1).some((folder) => folder.includes(q));
    })
    .sort((a, b) => Number(own(b)) - Number(own(a)) || Number(b.isDirectory) - Number(a.isDirectory) || compareAlphaAsc(a.displayName, b.displayName));
}

/**
 * Computes actionable Needs Attention (n) issues for a Library (Product §12; UX §34.5):
 * - Counts actionable problems (one broken/unavailable connection = 1 issue, NOT every descendant).
 * - Includes individual identity_ambiguous and physically_deleted items.
 * - Zero issues -> hide the Needs Attention control.
 */
export function computeLibraryNeedsAttention(
  entries: readonly LibraryEntry[],
  connections: readonly LibraryConnectionSummary[]
): { count: number; issues: LibraryNeedsAttentionIssue[] } {
  const issues: LibraryNeedsAttentionIssue[] = [];
  const affectedConnIds = new Set<string>();

  for (const conn of connections) {
    if (conn.disconnectedAt || conn.state === 'disconnected' || conn.state === 'connected') {
      continue;
    }
    affectedConnIds.add(conn.connectionId);
    const affected = entries
      .filter((e) => e.connectionId === conn.connectionId && !e.isDisconnected)
      .map((e) => maskProtectedLibraryEntry(e));
    const avail: SourceAvailabilityState =
      conn.state === 'permission_revoked'
        ? 'permission_revoked'
        : conn.state === 'reauth_required'
          ? 'reauth_required'
          : 'temporarily_unavailable';
    issues.push({
      issueId: `conn:${conn.connectionId}`,
      kind: 'connection_issue',
      connectionId: conn.connectionId,
      connectionDisplayName: conn.displayName,
      providerKind: conn.providerKind,
      availability: avail,
      reason:
        avail === 'permission_revoked'
          ? 'Storage permission revoked — protected contents hidden'
          : avail === 'reauth_required'
            ? 'Storage connection requires reauthentication'
            : 'Storage temporarily unavailable — showing permitted last-known hierarchy',
      affectedEntries: affected
    });
  }

  // Per-item ambiguous identity or confirmed physical deletion not already grouped under a broken connection
  for (const entry of entries) {
    if (entry.isDisconnected || affectedConnIds.has(entry.connectionId)) continue;
    if (entry.availability === 'identity_ambiguous' || entry.availability === 'physically_deleted') {
      issues.push({
        issueId: `item:${entry.inclusionId}`,
        kind: entry.availability,
        connectionId: entry.connectionId,
        connectionDisplayName: entry.connectionDisplayName,
        providerKind: entry.providerKind,
        availability: entry.availability,
        reason:
          entry.availability === 'physically_deleted'
            ? 'File or folder was deleted in storage'
            : 'Source identity could not be verified — Locate File/Folder required',
        affectedEntries: [maskProtectedLibraryEntry(entry)]
      });
    }
  }

  return { count: issues.length, issues };
}

/**
 * Resolves exact authorised actions for Organisation Library & Project Library (Product §§11–12; UX §34.4):
 * - Organisation Library: ordinary Members can browse/search/open read-only + Copy to… an authorised Project;
 *   only Admin/Owner can manage inclusions, edit file descriptions, create folders, rename, move, or Delete from Storage.
 * - Project Library: View reads/opens; Edit manages inclusions/descriptions/folders/rename/move/copy;
 *   Full Access additionally permits Delete from Storage.
 * - Folders NEVER get `edit_description`.
 */
export function resolveLibraryAllowedActions(params: {
  scope: LibraryScopeKind;
  entry: Pick<
    LibraryEntry,
    'isDirectory' | 'isFolderRoot' | 'parentRelativePath' | 'hiddenFromSection' | 'availability' | 'elsewhere'
  >;
  orgRole: OrganisationRole;
  orgLifecycle: OrganisationLifecycle;
  projectAccess?: ProjectAccessLevel | 'none';
  projectLifecycle?: ProjectLifecycle;
  hasAnyEditableProject?: boolean;
  providerCanRead?: boolean;
  providerCanWrite?: boolean;
  providerCanDelete?: boolean;
  isOffline?: boolean;
}): LibraryActionKind[] {
  const {
    scope,
    entry,
    orgRole,
    orgLifecycle,
    projectAccess = 'none',
    projectLifecycle = 'active',
    hasAnyEditableProject = false,
    providerCanRead = true,
    providerCanWrite = true,
    providerCanDelete = true,
    isOffline = false
  } = params;

  if (orgLifecycle === 'deleted' || orgLifecycle === 'pending_deletion') {
    return [];
  }
  if (scope === 'project_library' && projectAccess === 'none') {
    return [];
  }

  const actions: LibraryActionKind[] = [];
  const isRevoked =
    entry.availability === 'permission_revoked' ||
    entry.availability === 'provider_permission_revoked';
  const isPhysicallyAvailable =
    entry.availability === 'available' || entry.availability === 'unindexed_unsupported';

  // Open original (non-directories only)
  if (!entry.isDirectory && (isPhysicallyAvailable || entry.elsewhere) && providerCanRead && !isRevoked) {
    actions.push('open');
  }
  actions.push('details');

  const isAdminOrOwner = orgRole === 'admin' || orgRole === 'owner';
  const isOrgActive = orgLifecycle === 'active';

  // Copy-first from Organisation Library -> Project Library or Work Space (any Member with an editable Project!)
  if (
    scope === 'organisation_library' &&
    isOrgActive &&
    !isOffline &&
    isPhysicallyAvailable &&
    !isRevoked &&
    providerCanRead &&
    (hasAnyEditableProject || isAdminOrOwner)
  ) {
    actions.push('copy_to_project_library', 'copy_to_work_space');
  }

  // Copy from Project Library -> Work Space (Project Edit/Full)
  if (
    scope === 'project_library' &&
    isOrgActive &&
    projectLifecycle === 'active' &&
    !isOffline &&
    isPhysicallyAvailable &&
    !isRevoked &&
    providerCanRead &&
    (projectAccess === 'edit' || projectAccess === 'full')
  ) {
    actions.push('copy_to_work_space');
  }

  const canManageSection =
    scope === 'organisation_library'
      ? isOrgActive && isAdminOrOwner
      : isOrgActive &&
        projectLifecycle === 'active' &&
        (projectAccess === 'edit' || projectAccess === 'full');

  if (!canManageSection) {
    return actions;
  }

  // File-only description editing (never on folders; allowed offline via local-first metadata!)
  if (!entry.isDirectory && !isRevoked && entry.availability !== 'physically_deleted') {
    actions.push('edit_description');
  }

  // Physical mutations require online available storage + provider write permission
  const canMutatePhysical = !isOffline && isPhysicallyAvailable && !isRevoked && providerCanWrite;
  if (canMutatePhysical) {
    actions.push('rename', 'move', 'copy', 'cut');
  }

  // Auto-discovered children use Hide/Show; deliberately included standalone files & root folders use Remove
  const isAutoDiscoveredChild = !entry.isFolderRoot && Boolean(entry.parentRelativePath);
  if (entry.hiddenFromSection) {
    actions.push('show_in_library');
  } else if (isAutoDiscoveredChild) {
    actions.push('hide_from_library');
  } else {
    actions.push('remove_from_library');
  }

  // Delete from Storage: Admin/Owner for Organisation Library; Full Access for Project Library
  const canDeletePhysical =
    scope === 'organisation_library' ? isAdminOrOwner : projectAccess === 'full';
  if (canDeletePhysical && !isOffline && isPhysicallyAvailable && !isRevoked && providerCanDelete) {
    actions.push('delete_from_storage');
  }

  return actions;
}
