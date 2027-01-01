import { PageHead } from '../components/PageHead';
import { useFileDrop } from '../components/useFileDrop';
import { useRowKeys } from '../components/useRowKeys';
import { useNarrow } from '../components/useNarrow';
import { showToast } from '../components/Toast';
import { SelectionBar } from '../components/SelectionBar';
import { ViewChoice, ViewHeading, ViewPanel } from '../components/ViewPanel';
import { useProvideHeaderSearch } from '../shell/headerSearch';
import { ColumnHeads, ExplorerTile, FileTypeIcon, FolderMark, LayoutChoice } from '../explorer/Explorer';
import { formatDateTime } from '../components/dateTime';
import { useFolderAccess } from './FolderAccess';
import {
  AddFilesButton, cleanPath, DeleteFileDialog, DesktopOnlyDialog, eachFile, ELSEWHERE, FileDetails, FilePicture, FilePreview, isReachable, FileProblems, fileSizeText, folderPlaces, LocateDialog, LockMark, NewFolderDialog,
  OpenElsewhereDialog, RenameDialog, SourcesDialog, PartlyReadNote, toastMoved, TransferDialog, type DesktopApp, type FileFailure, type FilePlace
} from './FileParts';
import { ChevronIcon, DeleteIcon, StorageIcon } from '../components/Icons';
import { ConfirmDialog, ContextMenu, contextMenuKeyboardAnchor, isEditableContextTarget, runContextActionShortcut, runSelectionShortcut, triggerUniversalRefresh, type MenuItem } from '../components/Overlays';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CollisionPolicy,
  LibraryActionKind,
  LibraryConnectionSummary,
  LibraryEntry,
  LibraryScopeKind,
  LibrarySortOption,
  LibraryTreeNode,
  LibraryViewPreferences,
  OrganisationLifecycle,
  OrganisationRole,
  ProjectAccessLevel,
  ProjectLifecycle,
  buildLibraryTree,
  computeLibraryNeedsAttention,
  inferDocumentFileType,
  resolveLibraryAllowedActions,
  searchLibraryEntries
} from '@cwos/domain';
import { Button } from '../components/Button';
import { ListStatus, type ListLoadState } from '../components/Loading';
import { StatusPill } from '../components/InputsAndPills';
import { ContextualState } from '../components/StructureAndForms';
import { PopoverMenu } from '../components/Overlays';
import { PinToggle } from '../components/PinToggle';
import { Input, Checkbox, Button as AntButton } from 'antd';

export interface LibraryEditableProjectOption {
  projectId: string;
  projectName: string;
}

export interface LibraryViewProps {
  hasDesktopCompanion?: boolean;
  loadState?: ListLoadState;
  scope: LibraryScopeKind;
  projectId?: string;
  title?: string;
  orgRole: OrganisationRole;
  orgLifecycle: OrganisationLifecycle;
  projectAccess?: ProjectAccessLevel;
  projectLifecycle?: ProjectLifecycle;
  isOffline: boolean;
  entries: LibraryEntry[];
  connections: LibraryConnectionSummary[];
  preferences: LibraryViewPreferences;
  editableProjects?: LibraryEditableProjectOption[];
  onUpdatePreferences: (patch: Partial<LibraryViewPreferences>) => Promise<void> | void;
  onReload: (includeHidden: boolean) => Promise<void>;
  focusId?: string | null;
  /** The open folder, from the address. Missing at the top. */
  folderId?: string | null;
  onOpenFolder: (folderId: string | null) => void;
  /** A link that opens this file in the desktop app. Given only in a browser. */
  appLink?: (entry: { inclusionId: string }) => string;
  /** This page in the desktop app, for what a browser cannot do. Given only in a browser. */
  desktopApp?: DesktopApp;
  /** A look at the file, read on this device. Given only in the desktop app. */
  onReadFile?: (entry: LibraryEntry) => Promise<{ bytes?: Uint8Array; picture?: string; text?: string; note?: string }>;
  onAddFiles: () => Promise<void>;
  onAddFolder: () => Promise<void>;
  onNewFolder: (input: {
    destinationConnectionId: string;
    parentIdentityId?: string;
    folderName: string;
  }) => Promise<void>;
  onOpenFile: (entry: LibraryEntry) => Promise<void> | void;
  onSaveDescription: (input: {
    entry: LibraryEntry;
    description: string;
  }) => Promise<void>;
  /** Makes separate copies in a folder of a Project. The files in the Library stay as they are. */
  onCopyToProject?: (entries: LibraryEntry[]) => void;
  onRenameEntry: (input: {
    entry: LibraryEntry;
    targetName: string;
    collisionPolicy: CollisionPolicy;
    confirmReplace?: boolean;
  }) => Promise<void>;
  onMoveOrCopyEntry: (input: {
    operation: 'move' | 'copy';
    entry: LibraryEntry;
    destinationConnectionId: string;
    /** The exact folder to put the file in. Without it, the top folder of the connection. */
    destinationFolderId?: string;
    targetName: string;
    collisionPolicy: CollisionPolicy;
    confirmReplace?: boolean;
    crossProviderApproved?: boolean;
  }) => Promise<void>;
  onRemoveInclusion: (inclusionId: string) => Promise<void>;
  onRestoreInclusion: (inclusionId: string) => Promise<void>;
  onSetVisibility: (inclusionId: string, hiddenFromSection: boolean) => Promise<void>;
  onDeleteFromStorage: (entry: LibraryEntry) => Promise<void>;
  onDisconnectSource: (connectionId: string) => Promise<void>;
  onReconnectSource: (connectionId: string) => Promise<void>;
  onLocateSource: (sourceIdentityId: string, confirmUseAsReplacement: boolean) => Promise<void>;
  onForgetSource: (connectionId: string) => Promise<void>;
  onSetClipboard?: (intent: 'cut' | 'copy', entry: LibraryEntry) => Promise<void> | void;
  onClearClipboard?: () => Promise<void> | void;
  pinnedEntryIds?: ReadonlySet<string>;
  onTogglePinEntry?: (entry: LibraryEntry, currentlyPinned: boolean) => Promise<void> | void;
}

/** From the top to the open folder. A link to a file or folder opens the folder that holds it. Empty at the top. */
export function libraryTrail(tree: LibraryTreeNode[], place: { folder?: string | null; item?: string | null }): LibraryTreeNode[] {
  const id = place.folder ?? place.item;
  if (!id) return [];
  const walk = (nodes: LibraryTreeNode[], above: LibraryTreeNode[]): LibraryTreeNode[] | null => {
    for (const node of nodes) {
      if (node.entry.inclusionId === id) return place.folder ? [...above, node] : above;
      const found = walk(node.children, [...above, node]);
      if (found) return found;
    }
    return null;
  };
  return walk(tree, []) ?? [];
}
/** A Library with one folder opens in it. A line for that folder alone would only be one more click. */
export const onlyLibraryFolder = (tree: LibraryTreeNode[]) => (tree.length === 1 && tree[0]!.entry.isDirectory ? tree[0] : undefined);

const SORTS: Array<{ id: LibrarySortOption; label: string }> = [{ id: 'name_asc', label: 'Name A to Z' }, { id: 'name_za', label: 'Name Z to A' }, { id: 'date_modified', label: 'Newest change first' }, { id: 'file_type', label: 'Type of file' }];

/** Library and Project Library: the same Explorer as Files, with a description for each file and pictures in the gallery (UX items 43 to 45). */
export const LibraryView: React.FC<LibraryViewProps> = ({
  loadState = 'ready',
  hasDesktopCompanion = false,
  scope,
  title,
  orgRole,
  orgLifecycle,
  projectAccess = 'view',
  projectLifecycle = 'active',
  isOffline,
  entries,
  connections,
  preferences,
  editableProjects = [],
  onUpdatePreferences,
  onReload,
  focusId,
  folderId = null,
  onOpenFolder,
  appLink,
  desktopApp,
  onReadFile,
  onAddFiles,
  onAddFolder,
  onNewFolder,
  onOpenFile,
  onSaveDescription,
  onCopyToProject,
  onRenameEntry,
  onMoveOrCopyEntry,
  onRemoveInclusion,
  onRestoreInclusion,
  onSetVisibility,
  onDeleteFromStorage,
  onDisconnectSource,
  onReconnectSource,
  onLocateSource,
  onForgetSource,
  onSetClipboard,
  onClearClipboard,
  pinnedEntryIds,
  onTogglePinEntry
}) => {
  const isAdminOrOwner = orgRole === 'admin' || orgRole === 'owner';
  const canManageSection =
    scope === 'organisation_library'
      ? orgLifecycle === 'active' && isAdminOrOwner
      : orgLifecycle === 'active' &&
        projectLifecycle === 'active' &&
        (projectAccess === 'edit' || projectAccess === 'full');
  const folderAccess = useFolderAccess();
  const canFullDelete =
    scope === 'organisation_library'
      ? orgLifecycle === 'active' && isAdminOrOwner
      : orgLifecycle === 'active' && projectLifecycle === 'active' && projectAccess === 'full';

  const heading = title ?? ('Library');
  const removeLabel =
    scope === 'organisation_library' ? 'Remove from Library' : 'Remove from this Project';

  const [searchQuery, setSearchQuery] = useState('');
  const [needsAttentionActive, setNeedsAttentionActive] = useState(false);
  const [includeHidden, setIncludeHidden] = useState(false);
  const phone = useNarrow();
  const [selecting, setSelecting] = useState(false);
  const [failures, setFailures] = useState<{ total: number; list: FileFailure[] } | null>(null);
  const [expandedKeys, setExpandedKeys] = useState<Set<string>>(
    () => new Set(preferences.expandedFolderKeys)
  );
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [lastSelectedId, setLastSelectedId] = useState<string | null>(null);
  /** `inDetails` tells the field in the details from the one in the row behind it. */
  const [editingDesc, setEditingDesc] = useState<{ id: string; inDetails: boolean } | null>(null);
  const [editingDescValue, setEditingDescValue] = useState('');
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number; entry: LibraryEntry } | null>(
    null
  );
  const [clipboard, setClipboard] = useState<{ intent: 'cut' | 'copy'; entry: LibraryEntry } | null>(
    null
  );

  // Dialog states
  const [detailsId, setDetailsId] = useState<string | null>(null);
  /** What a browser cannot do, and the desktop app can. */
  const [onDesktop, setOnDesktop] = useState<{ entry: LibraryEntry; what: 'use' | 'change' } | null>(null);
  const [newFolder, setNewFolder] = useState<{ parent: LibraryEntry | null } | null>(null);
  const [renameTarget, setRenameTarget] = useState<LibraryEntry | null>(null);
  const [transfer, setTransfer] = useState<{ operation: 'move' | 'copy'; files: LibraryEntry[] } | null>(null);
  const [elsewhere, setElsewhere] = useState<LibraryEntry | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<LibraryEntry | null>(null);
  const [removeTarget, setRemoveTarget] = useState<LibraryEntry | null>(null);
  const [manageSourcesOpen, setManageSourcesOpen] = useState(false);
  const [locateTarget, setLocateTarget] = useState<LibraryEntry | null>(null);
  const [feedbackError, setFeedbackError] = useState<string | null>(null);

  const tree = useMemo(
    () => buildLibraryTree(entries, preferences.sortBy, includeHidden),
    [entries, preferences.sortBy, includeHidden]
  );

  const searchResults = useMemo(
    () => (searchQuery.trim() ? searchLibraryEntries(entries, searchQuery) : []),
    [entries, searchQuery]
  );

  const nodeById = useMemo(() => {
    const all = new Map<string, LibraryTreeNode>();
    const add = (nodes: LibraryTreeNode[]) => nodes.forEach((node) => { all.set(node.entry.inclusionId, node); add(node.children); });
    add(tree);
    return all;
  }, [tree]);
  const byId = (id: string | null | undefined) => (id ? nodeById.get(id)?.entry : undefined);
  const only = onlyLibraryFolder(tree);
  const inside = libraryTrail(tree, { folder: folderId, item: focusId }).at(-1) ?? only;
  const missing = Boolean(folderId && !nodeById.has(folderId) && entries.length > 0);
  const searching = Boolean(searchQuery.trim());
  useProvideHeaderSearch({ label: 'Search Library', value: searchQuery, testId: 'library-search-input', onChange: setSearchQuery });
  const gallery = preferences.layout === 'gallery';
  /** What is on the screen, in order. In the list an unfolded folder shows what it holds, one step in. */
  const rows = useMemo(() => {
    const list: Array<{ entry: LibraryEntry; node?: LibraryTreeNode; depth: number }> = [];
    if (searching) return searchResults.map((entry) => ({ entry, node: nodeById.get(entry.inclusionId), depth: 0 }));
    const walk = (nodes: LibraryTreeNode[], depth: number) => nodes.forEach((node) => {
      list.push({ entry: node.entry, node, depth });
      if (node.entry.isDirectory && !gallery && expandedKeys.has(node.key)) walk(node.children, depth + 1);
    });
    walk(inside ? inside.children : tree, 0);
    return list;
  }, [searching, searchResults, nodeById, inside, tree, gallery, expandedKeys]);
  const rowIds = rows.map((row) => row.entry.inclusionId);
  const openFolder = (id: string | null) => { setSearchQuery(''); setSelectedIds(new Set()); onOpenFolder(id); };

  const needsAttention = useMemo(
    () => computeLibraryNeedsAttention(entries, connections),
    [entries, connections]
  );

  useEffect(() => {
    if (needsAttention.count === 0 && needsAttentionActive) {
      setNeedsAttentionActive(false);
    }
  }, [needsAttention.count, needsAttentionActive]);

  const toggleFolder = (key: string) => {
    const next = new Set(expandedKeys);
    if (!next.delete(key)) next.add(key);
    setExpandedKeys(next);
    void onUpdatePreferences({ expandedFolderKeys: [...next] });
  };

  const getAllowedActions = (entry: LibraryEntry): LibraryActionKind[] =>
    resolveLibraryAllowedActions({
      scope,
      entry,
      orgRole,
      orgLifecycle,
      projectAccess,
      projectLifecycle,
      hasAnyEditableProject: editableProjects.length > 0,
      isOffline
    });

  const setHidden = async (files: LibraryEntry[], hidden: boolean, quiet = false) => {
    const failed = await eachFile(files, (file) => onSetVisibility(file.inclusionId, hidden));
    setFailures(failed.length ? { total: files.length, list: failed } : null);
    const done = files.filter((file) => !failed.some((f) => f.name === file.displayName));
    if (!done.length || quiet) return;
    setSelectedIds(new Set());
    showToast(hidden ? (done.length === 1 ? `${done[0]!.displayName} is hidden. The ${done[0]!.isDirectory ? 'folder' : 'file'} stays in your storage.` : `${done.length} files are hidden. They stay in your storage.`)
      : done.length === 1 ? `${done[0]!.displayName} shows again` : `${done.length} files show again`, () => setHidden(done, !hidden, true));
  };

  const handleAction = async (action: LibraryActionKind, entry: LibraryEntry) => {
    setContextMenu(null);
    setFeedbackError(null);
    try {
      switch (action) {
        case 'open':
          if (appLink) setElsewhere(entry); else await onOpenFile(entry);
          break;
        case 'details':
          setDetailsId(entry.inclusionId);
          break;
        case 'rename':
          setRenameTarget(entry);
          break;
        case 'cut':
          setClipboard({ intent: 'cut', entry });
          await onSetClipboard?.('cut', entry);
          break;
        case 'copy':
          setClipboard({ intent: 'copy', entry });
          await onSetClipboard?.('copy', entry);
          break;
        case 'remove_from_library':
          setRemoveTarget(entry);
          break;
        case 'hide_from_library':
          await setHidden([entry], true);
          break;
        case 'show_in_library':
          await setHidden([entry], false);
          break;
        case 'delete_from_storage':
          setDeleteTarget(entry);
          break;
        default:
          break;
      }
    } catch (err) {
      setFeedbackError(err instanceof Error ? err.message : 'That did not work. Try again.');
    }
  };

  const canPinEntry = (entry: LibraryEntry) =>
    Boolean(
      onTogglePinEntry &&
        orgLifecycle === 'active' &&
        (scope === 'organisation_library' || projectLifecycle !== 'trashed') &&
        !isOffline &&
        entry.availability !== 'permission_revoked' &&
        entry.availability !== 'provider_permission_revoked' &&
        entry.availability !== 'physically_deleted'
    );

  /** The one menu of a file or folder. What is used often comes first, the rest waits behind More…. */
  const useLabel = scope === 'organisation_library' ? 'Use in a Project…' : 'Copy to the Files of this Project…';
  const canUse = (entry: LibraryEntry) => Boolean(onCopyToProject) && getAllowedActions(entry).includes('copy_to_work_space');
  const useInProject = (files: LibraryEntry[]) => { if (desktopApp) setOnDesktop({ entry: files[0]!, what: 'use' }); else onCopyToProject!(files); };
  const buildMenuItems = (entry: LibraryEntry): MenuItem[] => {
    /** The registered folder itself is disconnected, never moved or renamed from inside. */
    const isRegisteredFolder = entry.isDirectory && cleanPath(entry.relativePath) === '';
    const allowed = getAllowedActions(entry);
    const can = (action: LibraryActionKind) => allowed.includes(action);
    /** Real files change only where the storage is. */
    const change = hasDesktopCompanion && !isRegisteredFolder;
    const act = (action: LibraryActionKind) => () => void handleAction(action, entry);
    const isPinned = Boolean(pinnedEntryIds?.has(entry.inclusionId));
    return [
      ...(entry.isDirectory ? [{ id: 'open', group: 'open', label: 'Open', hint: 'Enter', onSelect: () => openFolder(entry.inclusionId) }] : can('open') ? [{ id: 'open', group: 'open', label: 'Open', hint: 'Enter', onSelect: act('open') }] : []),
      ...(canUse(entry) ? [{ id: 'use', group: 'open', label: useLabel, note: desktopApp ? 'In the desktop app' : undefined, onSelect: () => useInProject([entry]) }] : []),
      ...(can('details') ? [{ id: 'details', group: 'open', label: 'Details', hint: entry.isDirectory ? undefined : 'Space', onSelect: act('details') }] : []),
      ...(canPinEntry(entry) && onTogglePinEntry ? [{ id: 'pin-toggle', group: 'open', label: isPinned ? 'Unpin' : 'Pin', onSelect: () => void onTogglePinEntry(entry, isPinned) }] : []),
      ...(entry.isDirectory && scope === 'project_library' && folderAccess && canFullDelete && !isOffline ? [{ id: 'folder-access', group: 'open', label: 'Who can open this…', onSelect: () => folderAccess.open(entry) }] : []),
      ...(change && can('rename') ? [{ id: 'rename', group: 'change', label: 'Rename', onSelect: act('rename') }] : []),
      ...(entry.isDirectory && canManageSection && !isOffline && hasDesktopCompanion ? [{ id: 'new-sub', group: 'change', label: 'New Folder', onSelect: () => setNewFolder({ parent: entry }) }] : []),
      ...(change && can('cut') ? [
        { id: 'move', group: 'change', label: 'Move to…', seldom: true, onSelect: () => setTransfer({ operation: 'move', files: [entry] }) },
        { id: 'cut', group: 'change', label: 'Cut', clipboardShortcut: 'X' as const, seldom: true, onSelect: act('cut') }
      ] : []),
      ...(change && can('copy') ? [
        { id: 'copy-to', group: 'change', label: 'Copy to…', seldom: true, onSelect: () => setTransfer({ operation: 'copy', files: [entry] }) },
        { id: 'copy', group: 'change', label: 'Copy', clipboardShortcut: 'C' as const, seldom: true, onSelect: act('copy') }
      ] : []),
      ...(entry.isDirectory && canManageSection && !isOffline && hasDesktopCompanion && clipboard ? [{
        id: 'paste-here', group: 'change', label: `Paste “${clipboard.entry.displayName}”`,
        onSelect: () => {
          void onMoveOrCopyEntry({ operation: clipboard.intent === 'cut' ? 'move' : 'copy', entry: clipboard.entry, destinationConnectionId: entry.connectionId, destinationFolderId: entry.physicalIdentityId, targetName: clipboard.entry.displayName, collisionPolicy: 'keep_both' })
            .then(() => { if (clipboard.intent === 'cut') sayMoved([clipboard.entry], entry); setClipboard(null); return onClearClipboard?.(); })
            .catch((error: unknown) => setFeedbackError(error instanceof Error ? error.message : 'That did not work. Try again.'));
        }
      }] : []),
      ...(can('show_in_library') ? [{ id: 'show', group: 'list', label: 'Show again', onSelect: act('show_in_library') }] : []),
      ...(can('hide_from_library') ? [{ id: 'hide', group: 'list', label: 'Hide for everyone', seldom: true, onSelect: act('hide_from_library') }] : []),
      ...(can('remove_from_library') ? [{ id: 'remove', group: 'list', label: removeLabel, danger: true, icon: <DeleteIcon size={14} />, onSelect: act('remove_from_library') }] : []),
      ...(desktopApp && can('rename') && !isRegisteredFolder ? [{ id: 'change-on-desktop', group: 'delete', label: 'Rename, move or delete…', note: 'In the desktop app', seldom: true, onSelect: () => setOnDesktop({ entry, what: 'change' }) }] : []),
      ...(change && can('delete_from_storage') ? [{ id: 'delete-storage', group: 'delete', label: 'Delete from Storage…', danger: true, icon: <DeleteIcon size={14} />, seldom: true, onSelect: act('delete_from_storage') }] : [])
    ];
  };

  // A phone shows the name only. The description is one tap away in Details.
  const showDescriptions = preferences.showDescriptions && !phone;
  const saveDescription = (entry: LibraryEntry) => {
    const description = editingDescValue.trim();
    setEditingDesc(null);
    if (description !== (entry.description ?? '')) onSaveDescription({ entry, description }).catch((error: unknown) => setFeedbackError(error instanceof Error ? error.message : 'The description could not be saved. Try again.'));
  };
  /** Folders never have a description (Product §§11 and 12). */
  const descriptionCell = (entry: LibraryEntry, inDetails = false) => {
    const canEdit = getAllowedActions(entry).includes('edit_description');
    if (!canEdit) return <span className="cw-ws-text" title={entry.description ?? undefined} data-testid={`library-desc-cell-${entry.inclusionId}`}>{entry.description}</span>;
    if (editingDesc?.id === entry.inclusionId && editingDesc.inDetails === inDetails) return (
      <Input autoFocus size="small" aria-label={`Edit description for ${entry.displayName}`} data-testid={`library-desc-input-${entry.inclusionId}`} value={editingDescValue}
        onChange={(event) => setEditingDescValue(event.target.value)} onBlur={() => saveDescription(entry)} onClick={(event) => event.stopPropagation()} onDoubleClick={(event) => event.stopPropagation()}
        onKeyDown={(event) => { event.stopPropagation(); if (event.key === 'Enter') saveDescription(entry); else if (event.key === 'Escape') setEditingDesc(null); }} />
    );
    return (
      <button type="button" className="cw-ws-text cw-ws-edit" data-empty={!entry.description} title={entry.description ?? undefined} data-testid={`library-desc-cell-${entry.inclusionId}`} onDoubleClick={(event) => event.stopPropagation()}
        onClick={(event) => { event.stopPropagation(); setEditingDescValue(entry.description ?? ''); setEditingDesc({ id: entry.inclusionId, inDetails }); }}>{entry.description || 'Add description…'}</button>
    );
  };

  const chooseRow = (event: { shiftKey: boolean; ctrlKey: boolean; metaKey: boolean }, id: string) => {
    const [a, b] = [rowIds.indexOf(lastSelectedId ?? ''), rowIds.indexOf(id)];
    if (event.shiftKey && a >= 0 && b >= 0) { setSelectedIds(new Set(rowIds.slice(Math.min(a, b), Math.max(a, b) + 1))); return; }
    if (event.metaKey || event.ctrlKey || selecting) setSelectedIds((previous) => { const next = new Set(previous); if (!next.delete(id)) next.add(id); return next; });
    else setSelectedIds(new Set([id]));
    setLastSelectedId(id);
  };

  const canDragFiles = canManageSection && !isOffline && hasDesktopCompanion;
  const moveBack = (entry: LibraryEntry, place: FilePlace) => onMoveOrCopyEntry({
    operation: 'move', entry, destinationConnectionId: place.connectionId, destinationFolderId: place.identityId, targetName: entry.displayName, collisionPolicy: 'keep_both'
  });
  const sayMoved = (files: LibraryEntry[], folder: LibraryEntry) => toastMoved(files, placeOf(folder), folderPlaces(entries, connections, (e) => e.physicalIdentityId), moveBack);
  const fileDrop = useFileDrop<LibraryEntry>((operation, entry, folder) => onMoveOrCopyEntry({
    operation, entry, destinationConnectionId: folder.connectionId, destinationFolderId: folder.physicalIdentityId,
    targetName: entry.displayName, collisionPolicy: 'keep_both'
  }), setFeedbackError, undefined, (files, folder) => sayMoved(files, folder));
  /** Dragging a selected item takes the whole selection. */
  const dragSelection = (entry: LibraryEntry) =>
    selectedIds.has(entry.inclusionId) ? entries.filter((item) => selectedIds.has(item.inclusionId) && isReachable(item)) : [entry];

  const open = (entry: LibraryEntry) => { if (entry.isDirectory) openFolder(entry.inclusionId); else void handleAction('open', entry); };
  /** What a row, a tile and a card answer to. */
  const rowEvents = (entry: LibraryEntry, node?: LibraryTreeNode): React.HTMLAttributes<HTMLDivElement> => ({
    ...fileDrop.source(canDragFiles && isReachable(entry), () => dragSelection(entry)),
    ...(entry.isDirectory ? fileDrop.target(canDragFiles, entry) : {}),
    ...(entry.isDirectory ? {} : longPress(entry)),
    // On a phone there is no double click: a tap opens a folder, and shows the details of a file with Open in them.
    onClick: (event) => { if (phone && !selecting) { if (entry.isDirectory) openFolder(entry.inclusionId); else setDetailsId(entry.inclusionId); } else chooseRow(event, entry.inclusionId); },
    onDoubleClick: () => { if (!phone) open(entry); },
    onContextMenu: (event) => {
      event.preventDefault();
      if (!selectedIds.has(entry.inclusionId)) setSelectedIds(new Set([entry.inclusionId]));
      setContextMenu({ x: event.clientX, y: event.clientY, entry });
    },
    onKeyDown: (event) => {
      if (event.target !== event.currentTarget || runSelectionShortcut(event, () => setSelectedIds(new Set(rowIds)), () => setSelectedIds(new Set()))) return;
      if (runContextActionShortcut(event, () => buildMenuItems(entry), selectedIds.size <= 1)) return;
      const anchor = contextMenuKeyboardAnchor(event);
      if (anchor) { setContextMenu({ ...anchor, entry }); return; }
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      if (event.key === 'Enter') { event.preventDefault(); open(entry); }
      else if (event.key === ' ') { event.preventDefault(); if (!entry.isDirectory) setDetailsId(entry.inclusionId); else if (node && !gallery && !searching) toggleFolder(node.key); }
      else if (node && entry.isDirectory && !gallery && !searching && event.key === (expandedKeys.has(node.key) ? 'ArrowLeft' : 'ArrowRight')) { event.preventDefault(); toggleFolder(node.key); }
    }
  });
  const rowProps = (entry: LibraryEntry, node?: LibraryTreeNode) => ({
    'data-row': entry.inclusionId, 'data-testid': `library-${entry.isDirectory ? 'folder' : 'file'}-${entry.inclusionId}`, 'data-hidden-item': entry.hiddenFromSection || undefined, 'aria-selected': selectedIds.has(entry.inclusionId), ...rowEvents(entry, node)
  });
  const marks = (entry: LibraryEntry) => (
    <>
      {entry.locked ? <LockMark /> : null}
      {entry.hiddenFromSection ? <StatusPill>Hidden</StatusPill> : null}
      {isReachable(entry) ? null : <StatusPill tone={entry.elsewhere ? 'neutral' : 'warning'}>{entry.elsewhere ? ELSEWHERE : 'Cannot be reached now'}</StatusPill>}
    </>
  );
  const tools = (entry: LibraryEntry) => (
    <div role={gallery ? undefined : 'gridcell'} className="cw-ws-tools" onClick={(event) => event.stopPropagation()} onDoubleClick={(event) => event.stopPropagation()}>
      {canPinEntry(entry) && onTogglePinEntry ? (
        <PinToggle pinned={Boolean(pinnedEntryIds?.has(entry.inclusionId))} itemLabel={entry.displayName} testId={`library-pin-btn-${entry.inclusionId}`}
          onToggle={() => onTogglePinEntry(entry, Boolean(pinnedEntryIds?.has(entry.inclusionId)))} />
      ) : null}
      <PopoverMenu triggerLabel="⋯" inRow ariaLabel={`Actions for ${entry.displayName}`} items={buildMenuItems(entry)} />
    </div>
  );
  /** Where a found item is, and which of two folders with one name this is. */
  const whereIs = (entry: LibraryEntry) => [entry.connectionDisplayName, ...cleanPath(entry.relativePath).split('/').slice(0, -1)].filter((part) => part && part !== entry.displayName).join(' / ');
  const countText = (node?: LibraryTreeNode) => {
    const files = node?.children.filter((child) => !child.entry.isDirectory).length ?? 0, folders = (node?.children.length ?? 0) - files;
    return [files ? `${files} ${files === 1 ? 'file' : 'files'}` : '', folders ? `${folders} ${folders === 1 ? 'folder' : 'folders'}` : ''].filter(Boolean).join(', ') || 'Empty folder';
  };
  const template = ['minmax(0, 3fr)', ...(showDescriptions ? ['minmax(0, 3fr)'] : []), ...(searching ? ['minmax(0, 2fr)'] : []), phone ? '48px' : '72px'].join(' ');
  const renderRow = ({ entry, node, depth }: (typeof rows)[number]) => {
    const indent = Math.min(depth * 22, 132);
    const expanded = Boolean(node && !searching && expandedKeys.has(node.key));
    if (entry.isDirectory) return (
      <div key={entry.inclusionId} role="row" aria-level={depth + 1} aria-expanded={searching ? undefined : expanded} className="cw-pinnable-row cw-ws-folder cw-virtual-row" data-depth={Math.min(depth, 2)} {...rowProps(entry, node)}>
        <div role="gridcell" className="cw-ws-name" style={{ '--cw-indent': `${indent}px`, paddingInlineStart: indent } as React.CSSProperties}>
          {searching || !node ? <span className="cw-fold" /> : (
            <AntButton type="text" size="small" className="cw-fold" aria-label={`${expanded ? 'Collapse' : 'Expand'} ${entry.displayName}`} onClick={(event) => { event.stopPropagation(); toggleFolder(node.key); }} onDoubleClick={(event) => event.stopPropagation()}><ChevronIcon expanded={expanded} size={12} /></AntButton>
          )}
          <FolderMark />
          <span title={entry.displayName}>{entry.displayName}</span>
          {marks(entry)}
        </div>
        <div role="gridcell" className="cw-ws-count"><span>{searching || node?.hasDuplicateNameAtLevel ? whereIs(entry) || countText(node) : countText(node)}</span></div>
        {tools(entry)}
      </div>
    );
    return (
      <div key={entry.inclusionId} role="row" aria-level={depth + 1} className="cw-pinnable-row cw-ws-row cw-virtual-row" style={{ gridTemplateColumns: template }} {...rowProps(entry, node)}>
        <div role="gridcell" className="cw-ws-name" style={{ '--cw-indent': `${indent}px`, paddingInlineStart: indent + 28 } as React.CSSProperties}>
          <FileTypeIcon name={entry.displayName} />
          <span title={entry.displayName}>{entry.displayName}</span>
          {node?.hasDuplicateNameAtLevel && !searching ? <small className="cw-quiet">{entry.connectionDisplayName}</small> : null}
          {marks(entry)}
        </div>
        {showDescriptions ? <div role="gridcell">{descriptionCell(entry)}</div> : null}
        {searching ? <div role="gridcell" className="cw-ws-text" title={whereIs(entry)}>{whereIs(entry)}</div> : null}
        {tools(entry)}
      </div>
    );
  };
  const renderCard = ({ entry, node }: (typeof rows)[number]) => (
    <div key={entry.inclusionId} role="row" className="cw-pinnable-row cw-virtual-row cw-lib-card" {...rowProps(entry, node)}>
      <div role="gridcell">
        <FilePicture name={entry.displayName} read={onReadFile && isReachable(entry) ? () => onReadFile(entry) : undefined}><FileTypeIcon name={entry.displayName} size={40} /></FilePicture>
        <div className="cw-lib-card-name"><strong title={entry.displayName}>{entry.displayName}</strong>{tools(entry)}</div>
        {marks(entry)}
        {searching ? <span className="cw-quiet">{whereIs(entry)}</span> : null}
        {preferences.showDescriptions ? descriptionCell(entry) : null}
      </div>
    </div>
  );

  const press = useRef<number | undefined>(undefined);
  /** A long press starts choosing several files, as in the phone's own file app. */
  const longPress = (entry: LibraryEntry) => ({
    onTouchStart: (event: React.TouchEvent) => {
      window.clearTimeout(press.current);
      if (event.touches.length !== 1 || (event.target instanceof Element && event.target.closest('button, input, a'))) return;
      press.current = window.setTimeout(() => { setSelecting(true); setSelectedIds((prev) => new Set([...prev, entry.inclusionId])); }, 500);
    },
    onTouchMove: () => window.clearTimeout(press.current), onTouchEnd: () => window.clearTimeout(press.current), onTouchCancel: () => window.clearTimeout(press.current)
  });
  useEffect(() => () => window.clearTimeout(press.current), []);
  const keys = useRowKeys((row, event) => chooseRow({ shiftKey: event.shiftKey, ctrlKey: false, metaKey: false }, row.dataset.row!), gallery);
  const shown = useRef<string | null>(null);
  useEffect(() => {
    if (!focusId || shown.current === focusId || !entries.some((e) => e.inclusionId === focusId)) return;
    shown.current = focusId;
    setSelectedIds(new Set([focusId]));
    setLastSelectedId(focusId);
    window.setTimeout(() => document.querySelector<HTMLElement>(`[data-row="${CSS.escape(focusId)}"]`)?.scrollIntoView({ block: 'center' }), 60);
  }, [focusId, entries]);
  const places = useMemo(() => (transfer || newFolder ? folderPlaces(entries, connections, (e) => e.physicalIdentityId) : []), [transfer, newFolder, entries, connections]);
  const placeOf = (entry: LibraryEntry): FilePlace => ({ connectionId: entry.connectionId, identityId: entry.physicalIdentityId, path: entry.relativePath, name: entry.displayName });
  const makeFolder = (parent: FilePlace, name: string) => onNewFolder({ destinationConnectionId: parent.connectionId, parentIdentityId: parent.identityId, folderName: name });
  const chosen = rows.map((row) => row.entry).filter((e) => selectedIds.has(e.inclusionId) && !e.isDirectory);
  const allowedForAll = (action: LibraryActionKind) => chosen.every((e) => getAllowedActions(e).includes(action));

  const menuEntry = byId(contextMenu?.entry.inclusionId);
  const details = byId(detailsId);

  const [workspaceMenu, setWorkspaceMenu] = useState<{ x: number; y: number } | null>(null);

  return (
    <div
      data-testid={scope === 'organisation_library' ? 'org-library-view' : 'project-library-view'}
      style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-3)', flex: 1 }}
      onContextMenu={(event) => {
        if (event.defaultPrevented || isEditableContextTarget(event.target)) return;
        if (event.target instanceof Element && event.target.closest('button, a, [data-row], [role="columnheader"]')) return;
        event.preventDefault();
        event.stopPropagation();
        setWorkspaceMenu({ x: event.clientX, y: event.clientY });
      }}
    >
      <ContextMenu
        open={Boolean(workspaceMenu)}
        x={workspaceMenu?.x ?? 0}
        y={workspaceMenu?.y ?? 0}
        ariaLabel={`${heading} workspace actions`}
        onClose={() => setWorkspaceMenu(null)}
        items={[
          ...(canManageSection && !isOffline ? [
            ...(onAddFiles ? [{ id: 'lib-ctx-add-files', group: 'create', label: 'Add Files', onSelect: () => { setWorkspaceMenu(null); onAddFiles(); } }] : []),
            ...(onAddFolder ? [{ id: 'lib-ctx-add-folder', group: 'create', label: 'Add Folder', onSelect: () => { setWorkspaceMenu(null); onAddFolder(); } }] : []),
            { id: 'lib-ctx-new-folder', group: 'create', label: inside ? `New Folder in ${inside.entry.displayName}` : 'New Folder', onSelect: () => { setWorkspaceMenu(null); setNewFolder({ parent: inside && isReachable(inside.entry) ? inside.entry : null }); } }
          ] : []),
          { id: 'lib-ctx-refresh', group: 'refresh', label: 'Refresh', hint: 'F5', onSelect: () => { setWorkspaceMenu(null); triggerUniversalRefresh(() => void onReload(false)); } }
        ]}
      />
      <PageHead level={scope === 'organisation_library' ? 1 : 2} title={heading} toolsLabel={`${heading} tools`}
        about={scope === 'project_library' ? 'project_project_library' : 'library'} note={!folderId && only ? <>From the folder <strong>{only.entry.displayName}</strong>.</> : null}
        tools={canManageSection ? (
          <AddFilesButton primary testId="library-add-btn" disabled={isOffline} onAddFiles={onAddFiles} onAddFolder={onAddFolder} desktopApp={desktopApp}
            more={[{ id: 'new-folder', group: 'new', label: inside ? `New Folder in ${inside.entry.displayName}` : 'New Folder', onSelect: () => setNewFolder({ parent: inside && isReachable(inside.entry) ? inside.entry : null }) }]} />
        ) : null}
        secondaryTools={<>
          {needsAttention.count > 0 ? (
            <Button variant={needsAttentionActive ? 'primary' : 'secondary'} data-testid="library-needs-attention-btn" onClick={() => setNeedsAttentionActive((v) => !v)}>Needs Attention ({needsAttention.count})</Button>
          ) : null}
          <ViewPanel ariaLabel="View" testId="library-view-btn">
            <LayoutChoice value={gallery ? 'tiles' : 'details'} onChange={(mode) => void onUpdatePreferences({ layout: mode === 'tiles' ? 'gallery' : 'list' })} />
            <ViewChoice heading="Sort" value={preferences.sortBy} options={SORTS.map((sort) => ({ ...sort, testId: `sort-${sort.id}` }))} onChange={(sortBy) => void onUpdatePreferences({ sortBy })} />
            <div className="cw-view-group">
              <ViewHeading>Show</ViewHeading>
              <Checkbox checked={preferences.showDescriptions} onChange={(e) => void onUpdatePreferences({ showDescriptions: e.target.checked })}>Descriptions</Checkbox>
              {canManageSection ? <Checkbox checked={includeHidden} onChange={(e) => { setIncludeHidden(e.target.checked); void onReload(e.target.checked); }}>Hidden items</Checkbox> : null}
            </div>
          </ViewPanel>
          {canManageSection ? <PopoverMenu triggerLabel="⋯" ariaLabel="Library actions" items={[{ id: 'manage-sources', label: 'Manage Storage', icon: <StorageIcon size={16} />, onSelect: () => setManageSourcesOpen(true) }]} /> : null}
        </>}>
        {isOffline ? <StatusPill tone="warning">Offline. This is what was last seen.</StatusPill> : null}
      </PageHead>

      <PartlyReadNote sources={connections} />
      <FileProblems message={feedbackError} failures={failures} onDismiss={() => { setFeedbackError(null); setFailures(null); }} />

      {needsAttentionActive ? (
        <div
          data-testid="library-needs-attention-panel"
          style={{
            background: 'var(--cw-bg-surface)',
            border: '1px solid var(--cw-border-subtle)',
            borderRadius: 'var(--cw-radius-lg)',
            padding: 'var(--cw-space-4)',
            display: 'flex',
            flexDirection: 'column',
            gap: '10px'
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <strong>Needs attention ({needsAttention.count})</strong>
            <Button variant="ghost" onClick={() => setNeedsAttentionActive(false)}>
              Back to Library
            </Button>
          </div>
          {needsAttention.issues.map((issue) => (
            <div
              key={issue.issueId}
              style={{
                padding: '10px',
                borderRadius: 'var(--cw-radius-sm)',
                border: '1px solid var(--cw-border-subtle)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '10px'
              }}
            >
              <div>
                <div style={{ fontSize: '14px', fontWeight: 600 }}>{issue.connectionDisplayName}</div>
                <div style={{ fontSize: '12px', color: 'var(--cw-text-secondary)' }}>{issue.reason}</div>
              </div>
              {canManageSection ? (
                <div style={{ display: 'flex', gap: '6px' }}>
                  {issue.kind === 'connection_issue' ? (
                    <Button
                      variant="secondary"
                      onClick={() => void onReconnectSource(issue.connectionId)}
                    >
                      Reconnect Storage
                    </Button>
                  ) : issue.affectedEntries[0] ? (
                    <Button
                      variant="secondary"
                      onClick={() => {
                        setLocateTarget(issue.affectedEntries[0]!);
                      }}
                    >
                      {issue.affectedEntries[0]!.isDirectory ? 'Locate Folder' : 'Locate File'}
                    </Button>
                  ) : null}
                </div>
              ) : null}
            </div>
          ))}
        </div>
      ) : entries.length === 0 && loadState !== 'ready' ? (
        <ListStatus state={loadState} label="Library files" columns={2} onRetry={() => void onReload(false)} />
      ) : tree.length === 0 ? (
        <ContextualState kind="empty" title={`${heading} is empty`}
          message={`${scope === 'organisation_library' ? 'Materials, details and templates for the whole studio show here. Everyone can use them in their Projects.' : 'References that belong to this Project show here.'}${canManageSection ? ' Your files stay where they are.' : ' An Admin or Owner adds them.'}`}
          action={canManageSection && !isOffline && hasDesktopCompanion ? <Button onClick={() => void onAddFolder()}>Add Folder</Button> : undefined} />
      ) : missing && !searching ? (
        <ContextualState kind="unavailable" headingLevel={2} title="This folder is not here any more" message="It was moved, renamed or hidden, or you can no longer open it." action={<Button onClick={() => openFolder(null)}>Go to {heading}</Button>} />
      ) : (
        <div className={gallery ? 'cw-tiles' : 'cw-ws-list cw-lib-list'} role={gallery ? 'grid' : 'treegrid'} aria-multiselectable aria-label={searching ? `Found in ${heading}` : inside ? `${inside.entry.displayName} files` : heading} {...keys}>
          {searching ? <p role="status" className="cw-note cw-lib-found">{rows.length === 1 ? '1 item' : `${rows.length} items`} found in {heading}</p> : null}
          {gallery ? (
            <>
              {rows.some((row) => row.entry.isDirectory) ? (
                <div className="cw-tile-grid" role="presentation">
                  {rows.filter((row) => row.entry.isDirectory).map(({ entry, node }) => (
                    <ExplorerTile key={entry.inclusionId} id={entry.inclusionId} kind="folder" name={entry.displayName} icon={<FolderMark size={40} />} note={searching ? whereIs(entry) || countText(node) : countText(node)} marks={marks(entry)} tools={tools(entry)} {...rowProps(entry, node)} />
                  ))}
                </div>
              ) : null}
              <div className="cw-lib-cards" role="presentation" data-testid="library-gallery-grid">{rows.filter((row) => !row.entry.isDirectory).map(renderCard)}</div>
            </>
          ) : (
            <>
              {rows.length ? (
                <ColumnHeads template={template} sortBy={preferences.sortBy === 'name_za' ? 'name_asc' : preferences.sortBy} direction={preferences.sortBy === 'name_za' ? 'desc' : 'asc'} onSort={(_by, direction) => void onUpdatePreferences({ sortBy: direction === 'desc' ? 'name_za' : 'name_asc' })}
                  columns={[{ id: 'name', label: 'Name', sort: 'name_asc', width: 0 }, ...(showDescriptions ? [{ id: 'description', label: 'Description', width: 0 }] : []), ...(searching ? [{ id: 'place', label: 'Folder', width: 0 }] : [])]} />
              ) : null}
              {rows.map(renderRow)}
            </>
          )}
          {!rows.length ? <p className="cw-ws-none">{searching ? <>Nothing here matches. <Button variant="ghost" onClick={() => setSearchQuery('')}>Clear search</Button></> : 'This folder is empty.'}</p> : null}
        </div>
      )}
      {fileDrop.dialog}

      <ContextMenu
        open={Boolean(menuEntry)}
        ariaLabel="Library item actions"
        x={contextMenu?.x ?? 0}
        y={contextMenu?.y ?? 0}
        items={menuEntry ? buildMenuItems(menuEntry) : []}
        onClose={() => setContextMenu(null)}
      />

      {details ? (
        <FileDetails testId="library-details" rowId={details.inclusionId} name={details.displayName} onClose={() => { setDetailsId(null); setEditingDesc(null); }}
          onStep={(by) => {
            const files = rows.map((row) => row.entry).filter((e) => !e.isDirectory);
            const next = files[files.findIndex((e) => e.inclusionId === details.inclusionId) + by];
            if (next) { setDetailsId(next.inclusionId); setSelectedIds(new Set([next.inclusionId])); setLastSelectedId(next.inclusionId); }
          }}
          rows={[
            ...(details.isDirectory ? [] : [['Description', getAllowedActions(details).includes('edit_description') ? descriptionCell(details, true) : details.description] as const]),
            ...(details.description && details.descriptionUpdatedAt && details.descriptionUpdatedBy ? [['Described by', `${details.descriptionUpdatedBy}, ${formatDateTime(details.descriptionUpdatedAt)}`] as const] : []),
            ['Where it is', details.availability === 'permission_revoked' || details.availability === 'provider_permission_revoked' ? 'You cannot open this place' : details.storageLocationLabel ?? details.connectionDisplayName],
            ['Kind', details.isDirectory ? 'Folder' : details.fileType ?? inferDocumentFileType(details.displayName, false)],
            ...(details.isDirectory ? [['Holds', countText(nodeById.get(details.inclusionId))] as const] : [['Size', fileSizeText(details.fileSizeBytes)] as const]),
            ['Modified date', details.lastModifiedAt ? formatDateTime(details.lastModifiedAt) : 'Not known']
          ]}
          preview={details.isDirectory ? undefined : <FilePreview key={details.inclusionId} name={details.displayName} read={onReadFile && isReachable(details) ? () => onReadFile(details) : undefined} />}
          actions={
            <>
              {canUse(details) ? <Button onClick={() => { setDetailsId(null); useInProject([details]); }}>{scope === 'organisation_library' ? 'Use in a Project' : 'Copy to Files'}</Button> : null}
              {details.isDirectory || getAllowedActions(details).includes('open') ? <Button variant="primary" onClick={() => { setDetailsId(null); open(details); }}>Open</Button> : null}
            </>
          } />
      ) : null}
      {chosen.length > 1 || (selecting && chosen.length) ? (
        <SelectionBar count={chosen.length} noun="file" onClear={() => { setSelectedIds(new Set()); setSelecting(false); }}>
          {onCopyToProject && !desktopApp && chosen.every(canUse) ? <Button variant="primary" onClick={() => useInProject(chosen)}>{scope === 'organisation_library' ? 'Use in a Project' : 'Copy to Files'}</Button> : null}
          {hasDesktopCompanion && allowedForAll('cut') ? <Button onClick={() => setTransfer({ operation: 'move', files: chosen })}>Move</Button> : null}
          {hasDesktopCompanion && allowedForAll('copy') ? <Button onClick={() => setTransfer({ operation: 'copy', files: chosen })}>Copy</Button> : null}
          {allowedForAll('hide_from_library') ? <Button onClick={() => void setHidden(chosen, true)}>Hide</Button> : null}
        </SelectionBar>
      ) : null}
      {newFolder ? <NewFolderDialog places={places} parent={newFolder.parent ? placeOf(newFolder.parent) : null} onCreate={makeFolder} onClose={() => setNewFolder(null)} /> : null}
      {renameTarget ? <RenameDialog name={renameTarget.displayName} onRename={(targetName) => onRenameEntry({ entry: renameTarget, targetName, collisionPolicy: 'keep_both' })} onClose={() => setRenameTarget(null)} /> : null}
      {transfer ? (
        <TransferDialog operation={transfer.operation} files={transfer.files} places={places} onNewFolder={makeFolder} onMoveBack={moveBack} onClose={() => setTransfer(null)}
          onSubmit={async (place, options) => {
            const failed = await eachFile(transfer.files, (entry) => onMoveOrCopyEntry({ operation: transfer.operation, entry, destinationConnectionId: place.connectionId, destinationFolderId: place.identityId, targetName: entry.displayName, ...options }));
            setFailures(failed.length ? { total: transfer.files.length, list: failed } : null);
            setSelectedIds(new Set());
            return failed;
          }} />
      ) : null}
      <DeleteFileDialog file={deleteTarget} onCancel={() => setDeleteTarget(null)} onConfirm={async () => {
        const entry = deleteTarget!;
        try {
          await onDeleteFromStorage(entry);
          setDeleteTarget(null);
        } catch (error: unknown) {
          setFeedbackError(error instanceof Error ? error.message : 'The file could not be deleted.');
        }
      }} />
      <ConfirmDialog
        open={Boolean(removeTarget)}
        title={removeTarget ? `Remove “${removeTarget.displayName}” from ${heading}?` : `Remove from ${heading}?`}
        consequence={`This removes the reference from ${heading}. The original ${removeTarget?.isDirectory ? 'folder' : 'file'} in your storage will remain untouched.`}
        confirmLabel="Confirm"
        destructive
        onCancel={() => setRemoveTarget(null)}
        onConfirm={async () => {
          if (!removeTarget) return;
          const entry = removeTarget;
          try {
            await onRemoveInclusion(entry.inclusionId);
            setRemoveTarget(null);
            showToast(`${entry.displayName} is removed from the Library. The ${entry.isDirectory ? 'folder' : 'file'} stays in your storage.`,
              () => onRestoreInclusion(entry.inclusionId).catch(() => showToast(`${entry.displayName} could not be brought back. Try again.`)));
          } catch (error: unknown) {
            setFeedbackError(error instanceof Error ? error.message : 'That did not work. Try again.');
          }
        }}
      />
      {manageSourcesOpen ? (
        <SourcesDialog section={heading} sources={connections} canEdit={canManageSection && !isOffline} canForget={() => canFullDelete} onClose={() => setManageSourcesOpen(false)}
          onDisconnect={(source) => onDisconnectSource(source.connectionId)} onReconnect={(source) => onReconnectSource(source.connectionId)}
          onForget={(source) => onForgetSource(source.connectionId)} />
      ) : null}
      {locateTarget ? <LocateDialog name={locateTarget.displayName} onLocate={(replace) => onLocateSource(locateTarget.physicalIdentityId, replace)} onClose={() => setLocateTarget(null)} /> : null}
      {onDesktop && desktopApp ? (
        <DesktopOnlyDialog title={onDesktop.what === 'use' ? `Use “${onDesktop.entry.displayName}” in a Project` : `Change “${onDesktop.entry.displayName}”`} app={{ ...desktopApp, link: appLink?.(onDesktop.entry) ?? desktopApp.link }} onClose={() => setOnDesktop(null)}
          text={onDesktop.what === 'use' ? 'The desktop app makes the copy, because a browser cannot reach your files. The file in the Library stays as it is.' : 'You rename, move and delete files in the desktop app. A browser cannot reach the files in your storage.'} />
      ) : null}
      {elsewhere && appLink ? <OpenElsewhereDialog file={elsewhere} appLink={appLink(elsewhere)} onClose={() => setElsewhere(null)} /> : null}
    </div>
  );
};
