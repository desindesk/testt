import {
  OrganisationLifecycle,
  ProjectAccessLevel,
  ProjectLifecycle,
  SourceAvailabilityState,
  StorageProviderKind
} from '../types';

/**
 * Phase 09 — Project Documents Domain Rules
 * Authority: Product §§8.1, 10, 13, 15.1–15.3, 22.2–24; UX §§21.3, 29, 32.1–32.3, 33; Tech §§5.2, 24, 31.3
 */

export type ProjectDocumentsSortOption = 'name_asc' | 'name_za' | 'last_modified_desc';

export interface ProjectDocumentsViewPreferences {
  sortBy: ProjectDocumentsSortOption;
  expandedFolderKeys: string[];
}

export const DEFAULT_PROJECT_DOCUMENTS_PREFERENCES: ProjectDocumentsViewPreferences = {
  sortBy: 'name_asc',
  expandedFolderKeys: []
};

export interface ProjectDocumentEntry {
  inclusionId: string;
  physicalIdentityId: string;
  overlappingInclusionIds: string[];
  connectionId: string;
  connectionDisplayName: string;
  providerKind: StorageProviderKind;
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
}

export interface ProjectDocumentTreeNode {
  key: string;
  entry: ProjectDocumentEntry;
  depth: number;
  children: ProjectDocumentTreeNode[];
  directFileCount: number;
  directSubfolderCount: number;
  hasDuplicateNameAtLevel: boolean;
}

export type ProjectDocumentActionKind =
  | 'open'
  | 'details'
  | 'rename'
  | 'move'
  | 'copy'
  | 'remove_from_documents'
  | 'hide_from_documents'
  | 'show_in_documents'
  | 'delete_from_storage';

function compareAlphaAsc(a: string, b: string): number {
  return a.localeCompare(b, undefined, { sensitivity: 'base', numeric: true });
}

function compareTimestampDesc(aIso: string | null, bIso: string | null): number {
  const aMs = aIso ? Date.parse(aIso) || 0 : 0;
  const bMs = bIso ? Date.parse(bIso) || 0 : 0;
  return bMs - aMs;
}

export function inferDocumentFileType(displayName: string, isDirectory: boolean): string {
  if (isDirectory) return 'Folder';
  const dotIdx = displayName.lastIndexOf('.');
  if (dotIdx <= 0 || dotIdx === displayName.length - 1) return 'File';
  return `${displayName.slice(dotIdx + 1).toUpperCase()} File`;
}

/**
 * Provider privacy masking (UX §33; Phase 09 §33):
 * When storage provider access is revoked, never disclose protected filenames, folder names,
 * paths, sizes, or modified times.
 */
export function maskProtectedDocumentEntry<T extends ProjectDocumentEntry>(entry: T): T {
  if (
    entry.availability !== 'permission_revoked' &&
    entry.availability !== 'provider_permission_revoked'
  ) {
    return entry;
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
    fileType: null
  };
}

function sortNodesAtLevel(
  nodes: ProjectDocumentTreeNode[],
  sortBy: ProjectDocumentsSortOption
): ProjectDocumentTreeNode[] {
  const sorted = [...nodes].sort((a, b) => {
    // Folder-first presentation is ALWAYS preserved within every real folder level (Product §13; UX §32.1)
    if (a.entry.isDirectory !== b.entry.isDirectory) {
      return a.entry.isDirectory ? -1 : 1;
    }
    if (sortBy === 'name_za') {
      const diff = compareAlphaAsc(b.entry.displayName, a.entry.displayName);
      return diff !== 0 ? diff : compareAlphaAsc(a.entry.connectionDisplayName, b.entry.connectionDisplayName);
    }
    if (sortBy === 'last_modified_desc') {
      const timeDiff = compareTimestampDesc(a.entry.lastModifiedAt, b.entry.lastModifiedAt);
      if (timeDiff !== 0) return timeDiff;
    }
    const nameDiff = compareAlphaAsc(a.entry.displayName, b.entry.displayName);
    return nameDiff !== 0 ? nameDiff : compareAlphaAsc(a.entry.connectionDisplayName, b.entry.connectionDisplayName);
  });

  // Flag duplicate display names at this hierarchy level so UI can disambiguate via source without virtual folders
  const counts = new Map<string, number>();
  for (const node of sorted) {
    const k = `${node.entry.isDirectory ? 'd' : 'f'}:${node.entry.displayName.toLowerCase()}`;
    counts.set(k, (counts.get(k) ?? 0) + 1);
  }

  return sorted.map((node) => {
    const k = `${node.entry.isDirectory ? 'd' : 'f'}:${node.entry.displayName.toLowerCase()}`;
    const sortedChildren = sortNodesAtLevel(node.children, sortBy);
    let directFileCount = 0;
    let directSubfolderCount = 0;
    for (const child of sortedChildren) {
      if (child.entry.isDirectory) directSubfolderCount += 1;
      else directFileCount += 1;
    }
    return {
      ...node,
      children: sortedChildren,
      directFileCount,
      directSubfolderCount,
      hasDuplicateNameAtLevel: (counts.get(k) ?? 0) > 1
    };
  });
}

/**
 * Builds the real expandable folder hierarchy for Project Documents (Product §13; UX §32.1):
 * - Preserves real nested folder structure of any depth (no virtual folders, no synthetic root).
 * - Individually added files with no connected parent appear directly at top level.
 * - Preserves empty connected folders.
 * - Excludes disconnected entries from the active browser tree.
 * - Applies folder-first sorting at each hierarchy level.
 */
export function buildProjectDocumentsTree(
  entries: readonly ProjectDocumentEntry[],
  sortBy: ProjectDocumentsSortOption = 'name_asc',
  includeHidden = false
): ProjectDocumentTreeNode[] {
  const visible = entries
    .filter((e) => !e.isDisconnected && (includeHidden || !e.hiddenFromSection))
    .map((e) => maskProtectedDocumentEntry(e));

  const nodeByPathKey = new Map<string, ProjectDocumentTreeNode>();
  const allNodes: ProjectDocumentTreeNode[] = [];

  for (const entry of visible) {
    const normRel = entry.relativePath.replace(/^\/+|\/+$/g, '');
    const key = `${entry.connectionId}:${normRel || entry.inclusionId}`;
    const node: ProjectDocumentTreeNode = {
      key,
      entry,
      depth: 0,
      children: [],
      directFileCount: 0,
      directSubfolderCount: 0,
      hasDuplicateNameAtLevel: false
    };
    allNodes.push(node);
    if (entry.isDirectory && normRel) {
      nodeByPathKey.set(`${entry.connectionId}:${normRel}`, node);
    } else if (entry.isDirectory && entry.isFolderRoot) {
      nodeByPathKey.set(`${entry.connectionId}:`, node);
    }
  }

  const roots: ProjectDocumentTreeNode[] = [];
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
      // Individually added file or folder with no connected parent -> top level directly (no synthetic parent!)
      roots.push(node);
    }
  }

  const assignDepth = (nodes: ProjectDocumentTreeNode[], depth: number): void => {
    for (const n of nodes) {
      n.depth = depth;
      assignDepth(n.children, depth + 1);
    }
  };

  const sortedRoots = sortNodesAtLevel(roots, sortBy);
  assignDepth(sortedRoots, 0);
  return sortedRoots;
}

export interface DocumentActionPolicyInput {
  entry: Pick<
    ProjectDocumentEntry,
    'isDirectory' | 'isFolderRoot' | 'parentRelativePath' | 'hiddenFromSection' | 'availability' | 'elsewhere'
  >;
  effectiveAccess: ProjectAccessLevel | 'none';
  orgLifecycle: OrganisationLifecycle;
  projectLifecycle: ProjectLifecycle;
  providerCanRead?: boolean;
  providerCanWrite?: boolean;
  providerCanDelete?: boolean;
  isOffline?: boolean;
}

/**
 * Resolves the exact authorised file/folder actions for Project Documents overflow,
 * right-click menu, keyboard shortcuts, and drag/paste gestures (Product §§13, 15, 22.2; UX §32.2).
 */
export function resolveProjectDocumentAllowedActions(
  input: DocumentActionPolicyInput
): ProjectDocumentActionKind[] {
  const {
    entry,
    effectiveAccess,
    orgLifecycle,
    projectLifecycle,
    providerCanRead = true,
    providerCanWrite = true,
    providerCanDelete = true,
    isOffline = false
  } = input;

  if (effectiveAccess === 'none' || orgLifecycle === 'deleted' || orgLifecycle === 'pending_deletion') {
    return [];
  }

  const actions: ProjectDocumentActionKind[] = [];
  const isRevoked =
    entry.availability === 'permission_revoked' ||
    entry.availability === 'provider_permission_revoked';
  const isPhysicallyAvailable =
    entry.availability === 'available' || entry.availability === 'unindexed_unsupported';

  // Open File (non-directories only, when readable & available)
  if (!entry.isDirectory && (isPhysicallyAvailable || entry.elsewhere) && providerCanRead && !isRevoked) {
    actions.push('open');
  }

  // Details is always available for View/Edit/Full (privacy-masked if revoked)
  actions.push('details');

  const canMutateProject =
    (effectiveAccess === 'edit' || effectiveAccess === 'full') &&
    orgLifecycle === 'active' &&
    projectLifecycle === 'active';

  if (!canMutateProject) {
    return actions;
  }

  // Physical mutations require online/available storage + provider write authority (never blindly queued offline)
  const canMutatePhysical = !isOffline && isPhysicallyAvailable && !isRevoked && providerCanWrite;
  if (canMutatePhysical) {
    actions.push('rename', 'move', 'copy');
  }

  // Inclusion visibility vs one-off removal:
  // Auto-discovered entries inside a connected folder use Hide/Show; standalone top-level inclusions use Remove.
  const isAutoDiscoveredChild = !entry.isFolderRoot && Boolean(entry.parentRelativePath);
  if (entry.hiddenFromSection) {
    actions.push('show_in_documents');
  } else if (isAutoDiscoveredChild) {
    actions.push('hide_from_documents');
  } else {
    actions.push('remove_from_documents');
  }

  // Delete from Storage: strictly Project Full Access + provider delete permission + available physical object
  if (
    effectiveAccess === 'full' &&
    !isOffline &&
    isPhysicallyAvailable &&
    !isRevoked &&
    providerCanDelete
  ) {
    actions.push('delete_from_storage');
  }

  return actions;
}

/**
 * Determines whether a physical destination is valid for New Folder / Move / Copy.
 * Rejects virtual Project Documents root (must target an explicit real connected storage destination).
 */
export function isValidDocumentPhysicalDestination(params: {
  destinationConnectionId: string | null | undefined;
  isDisconnected?: boolean;
}): boolean {
  if (!params.destinationConnectionId || params.destinationConnectionId.trim().length === 0) {
    return false;
  }
  return !params.isDisconnected;
}
