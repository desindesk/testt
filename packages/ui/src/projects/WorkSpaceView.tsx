import React, { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Button as AntButton, Checkbox, Input } from 'antd';
import { DEFAULT_WORK_SPACE_COLUMN_ORDER, detectApplicationFromFileName, fileTypeOf, filterWorkSpaceFiles, sortWorkSpaceFiles } from '@cwos/domain';
import { Button } from '../components/Button';
import { anchorPanelStart } from '../components/anchorPanel';
import { formatDateTime } from '../components/dateTime';
import { ChevronIcon } from '../components/Icons';
import { StatusPill } from '../components/InputsAndPills';
import { LoadingRows } from '../components/Loading';
import { ContextMenu, contextMenuKeyboardAnchor, PopoverMenu, runContextActionShortcut, runSelectionShortcut, type MenuItem } from '../components/Overlays';
import { PinToggle } from '../components/PinToggle';
import { SelectionBar } from '../components/SelectionBar';
import { ContextualState } from '../components/StructureAndForms';
import { showToast } from '../components/Toast';
import { useFileDrop } from '../components/useFileDrop';
import { useNarrow } from '../components/useNarrow';
import { useRemembered, useRememberedScroll } from '../components/useRemembered';
import { useRowKeys } from '../components/useRowKeys';
import { useTemporaryOverlay } from '../components/useTemporaryOverlay';
import { FilterChips, ViewHeading, ViewPanel, ViewSelect } from '../components/ViewPanel';
import {
  ColumnChoices, ColumnHeads, ExplorerTile, FileTypeIcon, FindField, FolderMark, FoldButtons, OpenButton, ProgressMark, SortMenu, listWidth, useTileColumns, ViewSwitch, type ExplorerColumn
} from '../explorer/Explorer';
import { DRAW_ALL, useRowHeight, useWindowRows } from '../explorer/useWindowRows';
import {
  cleanPath, DeleteFileDialog, eachFile, FileDetails, isReachable, FileProblems, folderPlaces, fileSizeText, NewFolderDialog, OpenElsewhereDialog, RenameDialog, SourcesDialog, STORAGE_NAMES, TransferDialog,
  type FileFailure, type FilePlace, type TransferOptions
} from './FileParts';
import { InlineStageEditor, type InlineStageConfiguration } from './InlineStageEditor';
import type {
  WorkSpaceApprovedStage, WorkSpaceConflictPrompt, WorkSpaceConnectionSummary, WorkSpaceEntryItem, WorkSpaceFilterState, WorkSpaceMetadataColumn, WorkSpaceProgressValue, WorkSpaceSortField,
  WorkSpaceViewPreferences
} from './WorkSpaceTypes';

export interface WorkSpaceViewProps {
  projectId: string;
  projectName: string;
  effectiveAccess: 'view' | 'edit' | 'full';
  orgLifecycle: 'active' | 'restricted' | 'pending_deletion' | 'deleted';
  projectLifecycle: 'active' | 'archived' | 'trashed';
  isOffline: boolean;
  hasDesktopCompanion: boolean;
  entries: WorkSpaceEntryItem[];
  connections: WorkSpaceConnectionSummary[];
  approvedStages: WorkSpaceApprovedStage[];
  preferences: WorkSpaceViewPreferences;
  temporaryDashboardFilter: WorkSpaceFilterState | null;
  includeHidden: boolean;
  clipboardItem: {
    intent: 'cut' | 'copy';
    sourceIdentityId: string;
    connectionId: string;
    displayName: string;
  } | null;
  loading?: boolean;
  actionError?: string | null;
  pendingConflict?: WorkSpaceConflictPrompt | null;
  onDismissError?: () => void;
  onUpdatePreferences: (next: WorkSpaceViewPreferences) => void;
  onClearDashboardFilter: () => void;
  onToggleIncludeHidden: (next: boolean) => void;
  onAddFiles: () => void;
  onAddFolder: () => void;
  onCreateFolder: (params: {
    folderName: string;
    destinationConnectionId?: string;
    parentFolderIdentityId?: string;
    pickNewRootPath?: boolean;
  }) => Promise<void>;
  onOpenFile: (entry: WorkSpaceEntryItem) => Promise<void>;
  onShowInFolder: (entry: WorkSpaceEntryItem) => Promise<void>;
  onRenameEntry: (entry: WorkSpaceEntryItem, nextName: string) => Promise<void>;
  onDeleteFromStorage: (entry: WorkSpaceEntryItem) => Promise<void>;
  onSetClipboard: (intent: 'cut' | 'copy', entry: WorkSpaceEntryItem) => void;
  onPasteIntoFolder: (targetFolder: WorkSpaceEntryItem) => Promise<void>;
  /** Moves or copies one real file. Call onFilesChanged once after the last one. Throws when it failed. */
  onTransferFile: (operation: 'move' | 'copy', file: WorkSpaceEntryItem, place: FilePlace, options: TransferOptions) => Promise<void>;
  onFilesChanged: () => Promise<void>;
  /** Throws when it failed. */
  onSetVisibility: (entry: WorkSpaceEntryItem, hidden: boolean) => Promise<void>;
  onRemoveInclusion: (entry: WorkSpaceEntryItem) => Promise<void>;
  onTogglePin: (entry: WorkSpaceEntryItem) => Promise<void>;
  onDisconnectConnection: (conn: WorkSpaceConnectionSummary) => Promise<void>;
  onReconnectConnection: (conn: WorkSpaceConnectionSummary) => Promise<void>;
  onDiscardConnectionMetadata?: (conn: WorkSpaceConnectionSummary) => Promise<void>;
  onLocateEntry: (entry: WorkSpaceEntryItem) => Promise<void>;
  onUpdateMetadata: (
    entry: WorkSpaceEntryItem,
    patch: {
      description?: string | null;
      stage?: string | null;
      progress?: WorkSpaceProgressValue | null;
      referenceNumber?: string | null;
    }
  ) => Promise<void>;
  /** One change to several files. Resolves with the files that could not be changed. */
  onUpdateMany: (entries: WorkSpaceEntryItem[], patch: { stage?: string | null; progress?: WorkSpaceProgressValue | null }) => Promise<FileFailure[]>;
  onResolveMetadataConflict?: (resolution: 'keep_authoritative' | 'apply_local') => Promise<void>;
  stageConfiguration?: InlineStageConfiguration;
  /** The Project's folder is registered on another computer and not mapped here. */
  folderElsewhere?: { name: string; onChoose: () => void } | null;
  /** The file the address names. Its folders open and its row is marked. */
  focusId?: string | null;
  /** The open folder, or null for the top of the Project. */
  folderId?: string | null;
  onOpenFolder?: (id: string | null) => void;
  /** No connection, and nothing about these files was loaded before. */
  notLoadedOffline?: boolean;
  onReload?: () => void;
  onCopyLink?: (entry: WorkSpaceEntryItem) => void;
  onAddToBoard?: (entry: WorkSpaceEntryItem) => void;
  /** A link that opens this file in the desktop app. Given only in a browser. */
  appLink?: (entry: WorkSpaceEntryItem) => string;
}

const PROGRESS_OPTIONS: readonly WorkSpaceProgressValue[] = [
  'Not Started',
  'In Progress',
  'Nearly Complete',
  'Complete'
];

const COLUMNS: Record<WorkSpaceMetadataColumn, Omit<ExplorerColumn<WorkSpaceMetadataColumn>, 'id'>> = {
  description: { label: 'Description', width: 150 },
  stage: { label: 'Stage', width: 140, sort: 'stage' },
  progress: { label: 'Progress', width: 154, sort: 'progress' },
  type: { label: 'Type', width: 64, sort: 'type' },
  size: { label: 'Size', width: 76, sort: 'size' },
  availability: { label: 'Availability', width: 92 },
  referenceNumber: { label: 'Reference No.', width: 102 },
  application: { label: 'Application', width: 104, sort: 'application' }
};
const NAME_WIDTH = 206;
const SORT_FIELDS = [['name', 'Name'], ['stage', 'Stage'], ['progress', 'Progress'], ['type', 'Type'], ['size', 'Size'], ['application', 'Application']] as const;
const TILE_HEIGHT = 156;

function availabilityLabel(av: WorkSpaceEntryItem['availability']): string | null {
  switch (av) {
    case 'available':
      return null;
    case 'temporarily_unavailable':
      return 'Temporarily unavailable';
    case 'storage_unavailable':
      return 'Storage unavailable';
    case 'reauth_required':
      return 'Connection required';
    case 'permission_revoked':
    case 'provider_permission_revoked':
      return 'Access unavailable';
    case 'disconnected':
      return 'Disconnected';
    case 'physically_deleted':
      return 'File not found';
    case 'identity_ambiguous':
      return 'Find this file';
    case 'unindexed_unsupported':
      return null;
  }
}

interface FolderNode {
  /** Stable name for the folded state. */
  key: string;
  /** What the address and the selection use. */
  id: string;
  parent: FolderNode | null;
  folderEntry: WorkSpaceEntryItem | null;
  displayName: string;
  availability: WorkSpaceEntryItem['availability'];
  hiddenFromSection: boolean;
  directFiles: WorkSpaceEntryItem[];
  subfolders: FolderNode[];
  /** Files and folders inside before any filter. */
  counts: { files: number; folders: number };
  match: boolean;
}
type Row = { folder: FolderNode; depth: number } | { file: WorkSpaceEntryItem; depth: number };
const byName = new Intl.Collator(undefined, { sensitivity: 'base', numeric: true });

/** The real folders as registered, each file in its own folder, and files that were added on their own. */
function readFolders(entries: WorkSpaceEntryItem[], connections: WorkSpaceConnectionSummary[], includeHidden: boolean) {
  const byKey = new Map<string, FolderNode>();
  const add = (key: string, id: string, entry: WorkSpaceEntryItem | null, name: string, availability: FolderNode['availability']) => byKey.set(key, {
    key, id, parent: null, folderEntry: entry, displayName: name, availability, hiddenFromSection: entry?.hiddenFromSection ?? false, directFiles: [], subfolders: [], counts: { files: 0, folders: 0 }, match: false
  });
  const rootEntries = new Map(entries.filter((e) => e.isDirectory && cleanPath(e.relativePath) === '').map((e) => [e.connectionId, e]));
  const folderRoots = new Set<string>();
  for (const conn of connections) {
    if (!conn.isFolderRoot) continue;
    folderRoots.add(conn.connectionId);
    if (conn.state === 'disconnected' && !includeHidden) continue;
    const entry = rootEntries.get(conn.connectionId) ?? null;
    add(`${conn.connectionId}::`, entry?.inclusionId ?? conn.connectionId, entry, entry?.displayName ?? conn.displayName, entry?.availability ?? (conn.state === 'connected' ? 'available' : 'temporarily_unavailable'));
  }
  for (const e of entries) {
    const key = `${e.connectionId}::${cleanPath(e.relativePath)}`;
    if (e.isDirectory && !byKey.has(key)) add(key, e.inclusionId, e, e.displayName, e.availability);
  }
  const roots: FolderNode[] = [];
  for (const node of byKey.values()) {
    const at = node.key.indexOf('::');
    const path = node.key.slice(at + 2);
    const parent = path ? byKey.get(`${node.key.slice(0, at)}::${path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : ''}`) : undefined;
    if (parent) { node.parent = parent; parent.subfolders.push(node); } else roots.push(node);
  }
  const loose: WorkSpaceEntryItem[] = [];
  for (const e of entries) {
    if (e.isDirectory) continue;
    const path = cleanPath(e.relativePath);
    const parentPath = e.parentRelativePath ? cleanPath(e.parentRelativePath) : path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : '';
    const folder = folderRoots.has(e.connectionId) || parentPath ? byKey.get(`${e.connectionId}::${parentPath}`) : undefined;
    if (folder) folder.directFiles.push(e); else loose.push(e);
  }
  const order = (nodes: FolderNode[]) => nodes.sort((a, b) => byName.compare(a.displayName, b.displayName));
  for (const node of byKey.values()) { order(node.subfolders); node.counts = { files: node.directFiles.length, folders: node.subfolders.length }; }
  return { roots: order(roots), loose, byId: new Map([...byKey.values()].map((node) => [node.id, node])), keys: [...byKey.keys()] };
}

/** The way from the top of the Project to a folder, for the breadcrumbs and Up. Empty when the folder is not known. */
export function folderTrail(entries: WorkSpaceEntryItem[], connections: WorkSpaceConnectionSummary[], folderId: string | null | undefined): Array<{ id: string; name: string }> {
  const trail: Array<{ id: string; name: string }> = [];
  if (folderId) for (let node = readFolders(entries, connections, true).byId.get(folderId) ?? null; node; node = node.parent) trail.unshift({ id: node.id, name: node.displayName });
  return trail;
}

export const WorkSpaceView: React.FC<WorkSpaceViewProps> = ({
  projectId, projectName, effectiveAccess, orgLifecycle, projectLifecycle, isOffline, hasDesktopCompanion, entries, connections, approvedStages, preferences, temporaryDashboardFilter, includeHidden, clipboardItem,
  loading, actionError, pendingConflict, onDismissError, onUpdatePreferences, onClearDashboardFilter, onToggleIncludeHidden, onAddFiles, onAddFolder, onCreateFolder, onOpenFile, onShowInFolder, onRenameEntry,
  onDeleteFromStorage, onSetClipboard, onPasteIntoFolder, onTransferFile, onFilesChanged, onSetVisibility, onRemoveInclusion, onTogglePin, onDisconnectConnection, onReconnectConnection, onDiscardConnectionMetadata,
  onLocateEntry, onUpdateMetadata, onUpdateMany, onResolveMetadataConflict, stageConfiguration, folderElsewhere, focusId, appLink, folderId = null, onOpenFolder, notLoadedOffline, onReload, onCopyLink, onAddToBoard
}) => {
  const canEditWorkSpace = (effectiveAccess === 'edit' || effectiveAccess === 'full') && orgLifecycle === 'active' && projectLifecycle === 'active';
  const canDeleteStorage = effectiveAccess === 'full' && orgLifecycle === 'active' && projectLifecycle === 'active';
  /** Real files can change only where the storage is, and only while the server can confirm access. */
  const canChangeFiles = canEditWorkSpace && !isOffline && hasDesktopCompanion;
  const phone = useNarrow();

  const [dismissedEmptyPrompt, setDismissedEmptyPrompt] = useState(false);
  const place = `${projectId}:${folderId ?? ''}`;
  const [selected, setSelected] = useRemembered<string[]>(`ws-selected:${place}`, []);
  /** Started by a long press or Select, so a tap adds one more file. */
  const [selecting, setSelecting] = useState(false);
  const [lastClickedId, setLastClickedId] = useState<string | null>(null);
  const [detailsId, setDetailsId] = useState<string | null>(null);
  const [manageSourcesOpen, setManageSourcesOpen] = useState(false);
  const [contextMenu, setContextMenu] = useState<{ id: string; x: number; y: number } | null>(null);
  const [newFolder, setNewFolder] = useState<{ parent: WorkSpaceEntryItem | null } | null>(null);
  const [renaming, setRenaming] = useState<WorkSpaceEntryItem | null>(null);
  const [transfer, setTransfer] = useState<{ operation: 'copy' | 'move'; files: WorkSpaceEntryItem[] } | null>(null);
  const [deleting, setDeleting] = useState<WorkSpaceEntryItem | null>(null);
  const [elsewhere, setElsewhere] = useState<WorkSpaceEntryItem | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [failures, setFailures] = useState<{ total: number; list: FileFailure[] } | null>(null);

  const [savedFilter, setSavedFilter] = useRemembered<WorkSpaceFilterState>(`ws-filter:${projectId}`, {});
  const activeFilter: WorkSpaceFilterState = temporaryDashboardFilter ?? savedFilter;
  const filtered = Boolean(activeFilter.stage || activeFilter.progress || activeFilter.application);
  const [search, setSearch] = useRemembered(`ws-search:${projectId}`, '');
  const needle = useDeferredValue(search.trim().toLowerCase());
  const narrowed = filtered || Boolean(needle);
  const tiles = preferences.viewMode === 'tiles';
  const setFilter = (patch: WorkSpaceFilterState) => { setSavedFilter({ ...activeFilter, ...patch }); if (temporaryDashboardFilter) onClearDashboardFilter(); };

  const [editingCell, setEditingCell] = useState<{ inclusionId: string; field: 'description' | 'referenceNumber'; value: string } | null>(null);
  const [openDropdown, setOpenDropdown] = useState<{ inclusionId: string; field: 'stage' | 'progress' } | null>(null);

  const longPressTimerRef = useRef<number | null>(null);
  const cancelLongPress = () => {
    if (longPressTimerRef.current !== null) window.clearTimeout(longPressTimerRef.current);
    longPressTimerRef.current = null;
  };
  useEffect(() => cancelLongPress, []);

  const [stageEditMode, setStageEditMode] = useState<'add' | 'configure' | null>(null);
  // A ref, so typing a Stage name does not re-render every file row.
  const stageDraft = useRef(false);
  const setStageDraft = useCallback((hasDraft: boolean) => { stageDraft.current = hasDraft; }, []);
  const closeStageEditor = () => {
    setStageEditMode(null);
    setStageDraft(false);
    if (openDropdown) document.getElementById(`stage-trigger-${openDropdown.inclusionId}`)?.focus();
  };

  // Unsaved Stage edits stay open until they are saved or cancelled.
  useTemporaryOverlay(Boolean(openDropdown), {
    contains: (path) => path.some((target) => target instanceof HTMLElement && target.dataset.workspacePicker === 'true'),
    dismiss: (reason) => {
      if (stageDraft.current) return;
      if (reason === 'escape' && openDropdown) document.getElementById(`${openDropdown.field}-trigger-${openDropdown.inclusionId}`)?.focus();
      setStageEditMode(null);
      setOpenDropdown(null);
    }
  });

  const tree = useMemo(() => readFolders(entries, connections, includeHidden), [entries, connections, includeHidden]);
  const entryById = useMemo(() => new Map(entries.map((entry) => [entry.inclusionId, entry])), [entries]);
  /** Every folder with its files filtered and in order. The folders themselves stay from A to Z. */
  const shownTree = useMemo(() => {
    const pick = (files: WorkSpaceEntryItem[]) => {
      const rows = files.filter((e) => !needle || [e.displayName, e.description, e.referenceNumber].some((text) => text?.toLowerCase().includes(needle)))
        .map((entry) => ({ entry, name: entry.displayName, stage: entry.stage, progress: entry.progress, application: applicationOf(entry), sizeBytes: entry.fileSizeBytes }));
      return sortWorkSpaceFiles(filterWorkSpaceFiles(rows, activeFilter), preferences.sortBy, preferences.sortDirection).map((row) => row.entry);
    };
    const byId = new Map<string, FolderNode>();
    const copy = (node: FolderNode, parent: FolderNode | null): FolderNode => {
      const next: FolderNode = { ...node, parent, directFiles: pick(node.directFiles) };
      next.subfolders = node.subfolders.map((sub) => copy(sub, next));
      next.match = next.directFiles.length > 0 || next.subfolders.some((sub) => sub.match) || (!filtered && Boolean(needle) && node.displayName.toLowerCase().includes(needle));
      byId.set(next.id, next);
      return next;
    };
    return { roots: tree.roots.map((root) => copy(root, null)), loose: pick(tree.loose), byId };
  }, [tree, activeFilter, filtered, needle, preferences.sortBy, preferences.sortDirection]);

  // Folded folders are kept for each Project, because one list of names holds them all.
  const foldedMark = `__ALL_COLLAPSED__:${projectId}`;
  const { openKeys, otherKeys } = useMemo(() => {
    const mine = new Set([...tree.keys, foldedMark]);
    return { openKeys: new Set(preferences.expandedFolderKeys.filter((key) => mine.has(key))), otherKeys: preferences.expandedFolderKeys.filter((key) => !mine.has(key)) };
  }, [preferences.expandedFolderKeys, tree, foldedMark]);
  const allOpen = openKeys.size === 0;
  // A search or filter shows every folder that has a match, whatever is folded.
  const isFolderExpanded = (key: string) => narrowed || allOpen || openKeys.has(key);
  const saveOpen = (keys: Iterable<string>) => {
    const next = [...new Set(keys)].filter((key) => key !== foldedMark);
    const everything = next.length === tree.keys.length;
    onUpdatePreferences({ ...preferences, expandedFolderKeys: [...otherKeys.slice(-2000), ...(everything ? [] : next.length ? next : [foldedMark])] });
  };
  const toggleFolder = (key: string) => {
    const open = new Set(allOpen ? tree.keys : openKeys);
    if (!open.delete(key)) open.add(key);
    saveOpen(open);
  };

  // In Tiles a link to a file opens the folder that holds it.
  const focused = focusId && !folderId && tiles ? entryById.get(focusId) : undefined;
  const focusedIn = focused ? shownTree.byId.get(tree.byId.get(focused.isDirectory ? focused.inclusionId : '')?.parent?.id ?? '') ?? [...shownTree.byId.values()].find((node) => node.directFiles.some((file) => file.inclusionId === focused.inclusionId)) : undefined;
  const here = folderId ? shownTree.byId.get(folderId) : focusedIn;
  /** A Project with one folder opens in it. A tile for that folder alone would only be one more click. */
  const only = tiles && !here && shownTree.roots.length === 1 && !tree.loose.length ? shownTree.roots[0] : undefined;
  const inside = here ?? only;
  const missing = Boolean(folderId && !here && entries.length > 0);

  const rows = useMemo(() => {
    const list: Row[] = [];
    const folders = inside ? inside.subfolders : shownTree.roots;
    const files = inside ? inside.directFiles : shownTree.loose;
    if (tiles && narrowed) {
      // Found items stand in one list, each with the place it is in, as in the file manager.
      const found: Row[] = [];
      const walk = (node: FolderNode) => {
        if (!filtered && needle && node.displayName.toLowerCase().includes(needle)) list.push({ folder: node, depth: 0 });
        for (const file of node.directFiles) found.push({ file, depth: 0 });
        node.subfolders.forEach(walk);
      };
      folders.forEach(walk);
      list.push(...files.map((file) => ({ file, depth: 0 })), ...found);
      return list;
    }
    const walk = (node: FolderNode, depth: number) => {
      if (narrowed && !node.match) return;
      list.push({ folder: node, depth });
      if (tiles || !isFolderExpanded(node.key)) return;
      node.subfolders.forEach((sub) => walk(sub, depth + 1));
      for (const file of node.directFiles) list.push({ file, depth: depth + 1 });
    };
    folders.forEach((node) => walk(node, 0));
    for (const file of files) list.push({ file, depth: 0 });
    return list;
  }, [shownTree, inside, tiles, narrowed, filtered, needle, openKeys, allOpen]);
  const rowIds = useMemo(() => rows.map((row) => ('file' in row ? row.file.inclusionId : row.folder.id)), [rows]);
  const fileIds = useMemo(() => rows.flatMap((row) => ('file' in row ? [row.file.inclusionId] : [])), [rows]);
  const isFile = (id: string) => entryById.get(id)?.isDirectory === false;

  const columns = useMemo<Array<ExplorerColumn<WorkSpaceMetadataColumn>>>(() => {
    const known = (DEFAULT_WORK_SPACE_COLUMN_ORDER as readonly WorkSpaceMetadataColumn[]);
    return [...new Set([...preferences.columnOrder.filter((col) => known.includes(col)), ...known])].map((id) => ({ id, ...COLUMNS[id] }));
  }, [preferences.columnOrder]);
  const [dragWidth, setDragWidth] = useState<{ id: string; width: number } | null>(null);
  const widthOf = (id: string, first: number) => (dragWidth?.id === id ? dragWidth.width : preferences.columnWidths[id] ?? first);
  const shownColumns = columns.filter((col) => !(preferences.hiddenColumns ?? []).includes(col.id));
  /** Deep folders stop moving to the right at half of the column, so every name stays readable. */
  const indent = (depth: number) => Math.min(depth * 22, Math.round(widthOf('name', NAME_WIDTH) * 0.45));
  const gridTemplateColumns = `minmax(${widthOf('name', NAME_WIDTH)}px, 1fr) ${shownColumns.map((col) => `${widthOf(col.id, col.width)}px`).join(' ')} 72px`;

  const distinctApplications = useMemo(() => {
    const set = new Set<string>();
    for (const e of entries) {
      if (!e.isDirectory) {
        set.add(e.detectedApplication || detectApplicationFromFileName(e.displayName).detectedApplication);
      }
    }
    return Array.from(set).sort();
  }, [entries]);

  // The file from the address: open its folders, mark it and bring it into view, once.
  const shown = useRef<string | null>(null);
  useEffect(() => {
    if (!focusId || shown.current === focusId) return;
    const entry = entries.find((e) => e.inclusionId === focusId);
    if (!entry) return;
    shown.current = focusId;
    if (!allOpen) {
      const names = cleanPath(entry.relativePath).split('/').slice(0, -1);
      saveOpen([...openKeys, `${entry.connectionId}::`, ...names.map((_, i) => `${entry.connectionId}::${names.slice(0, i + 1).join('/')}`)]);
    }
    setSelected([focusId]);
    setLastClickedId(focusId);
    window.setTimeout(() => {
      showRow.current(focusId);
    }, 60);
  }, [focusId, entries]);

  const rangeTo = (id: string) => {
    const [a, b] = [rowIds.indexOf(lastClickedId ?? ''), rowIds.indexOf(id)];
    if (a < 0 || b < 0) return [id];
    const range = rowIds.slice(Math.min(a, b), Math.max(a, b) + 1);
    // From file to file, the folder lines in between are only headings.
    return isFile(id) && isFile(lastClickedId!) ? range.filter(isFile) : range;
  };
  const chooseRow = (event: { shiftKey: boolean; ctrlKey: boolean; metaKey: boolean }, id: string) => {
    if (event.shiftKey && lastClickedId) { setSelected(rangeTo(id)); return; }
    if (event.ctrlKey || event.metaKey || selecting) setSelected((prev) => (prev.includes(id) ? prev.filter((other) => other !== id) : [...prev, id]));
    else setSelected([id]);
    setLastClickedId(id);
  };
  const clearSelection = () => { setSelected([]); setSelecting(false); };
  const chooseAll = () => setSelected(fileIds.length ? fileIds : rowIds);
  const keys = useRowKeys((row, event) => {
    const id = row.dataset.row!;
    if (event.shiftKey) setSelected(rangeTo(id));
    else { setSelected([id]); setLastClickedId(id); }
  }, tiles);

  const rowHeight = useRowHeight();
  const grid = useTileColumns();
  const folderTiles = tiles ? rows.filter((row) => 'folder' in row).length : 0;
  const busyId = editingCell?.inclusionId ?? openDropdown?.inclusionId;
  const busyAt = busyId ? rowIds.indexOf(busyId) : -1;
  const list = useWindowRows(tiles ? 0 : rows.length, rowHeight, busyAt);
  // Folder tiles are low and few, so only the file tiles are drawn as needed.
  const tileRows = useWindowRows(tiles ? (rows.length - folderTiles <= DRAW_ALL ? 1 : Math.ceil((rows.length - folderTiles) / grid.columns)) : 0, TILE_HEIGHT + 12, tiles && busyAt >= folderTiles ? Math.floor((busyAt - folderTiles) / grid.columns) : -1);
  const listScroll = useRememberedScroll(`ws:${place}:${preferences.viewMode}`);
  const listBox = useRef<HTMLDivElement | null>(null);
  const showRow = useRef<(id: string) => void>(() => undefined);
  showRow.current = (id) => {
    const at = rowIds.indexOf(id);
    if (at < 0) return;
    const go = () => {
      const row = listBox.current?.querySelector<HTMLElement>(`[data-row="${CSS.escape(id)}"]`);
      row?.focus({ preventScroll: true });
      row?.scrollIntoView({ block: 'nearest' });
      return Boolean(row);
    };
    if (go()) return;
    if (tiles) tileRows.reach(Math.floor((at - folderTiles) / grid.columns), go); else list.reach(at, go);
  };
  // After a folder opens or closes, the keys go on from the row that was chosen there, or from the first one.
  const shownPlace = useRef<string | null>(null);
  useEffect(() => {
    // The files may still be loading, so this waits for the first rows.
    if (shownPlace.current === place || !rowIds.length) return;
    const before = shownPlace.current;
    shownPlace.current = place;
    if (before !== null) setDetailsId(null);
    const known = selected.find((id) => rowIds.includes(id));
    if (known) setLastClickedId(known);
    if (document.activeElement === document.body && (known || before !== null)) showRow.current(known ?? rowIds[0]!);
  }, [place, rowIds]);

  const openFolder = (node: FolderNode) => onOpenFolder?.(node.id);
  const openFile = (entry: WorkSpaceEntryItem) => {
    if (appLink) setElsewhere(entry);
    else void onOpenFile(entry);
  };
  const setHidden = async (files: WorkSpaceEntryItem[], hidden: boolean, quiet = false) => {
    setProblem(null);
    const failed = await eachFile(files, (file) => onSetVisibility(file, hidden));
    setFailures(failed.length ? { total: files.length, list: failed } : null);
    const done = files.filter((file) => !failed.some((f) => f.name === file.displayName));
    if (!done.length || quiet) return;
    clearSelection();
    showToast(hidden ? (done.length === 1 ? `${done[0]!.displayName} is hidden. The ${done[0]!.isDirectory ? 'folder' : 'file'} stays in your storage.` : `${done.length} files are hidden. They stay in your storage.`)
      : done.length === 1 ? `${done[0]!.displayName} shows again` : `${done.length} files show again`, () => setHidden(done, !hidden, true));
  };

  const canPinEntry = (entry: WorkSpaceEntryItem): boolean =>
    orgLifecycle !== 'restricted' &&
    projectLifecycle !== 'trashed' &&
    !isOffline &&
    entry.availability !== 'permission_revoked' &&
    entry.availability !== 'provider_permission_revoked' &&
    entry.availability !== 'physically_deleted' &&
    (!entry.syncState || entry.syncState === 'server_accepted');

  const latest = useRef(entries);
  latest.current = entries;
  const updateMany = async (files: WorkSpaceEntryItem[], patch: { stage?: string | null; progress?: WorkSpaceProgressValue | null }) => {
    setProblem(null);
    const failed = await onUpdateMany(files, patch);
    setFailures(failed.length ? { total: files.length, list: failed } : null);
    const done = files.filter((file) => !failed.some((f) => f.name === file.displayName));
    if (!done.length) return;
    const [name, value] = patch.stage !== undefined ? ['Stage', patch.stage] : ['Progress', patch.progress];
    showToast(`${name} ${value ? `set to ${value}` : 'cleared'} for ${done.length} ${done.length === 1 ? 'file' : 'files'}`, async () => {
      // Back to what each file had before, on the newest version of each.
      const left: FileFailure[] = [];
      for (const old of [...new Set(done.map((f) => (patch.stage !== undefined ? f.stage : f.progress)))]) {
        const group = done.filter((f) => (patch.stage !== undefined ? f.stage : f.progress) === old).map((f) => latest.current.find((e) => e.inclusionId === f.inclusionId) ?? f);
        left.push(...await onUpdateMany(group, patch.stage !== undefined ? { stage: old } : { progress: old as WorkSpaceProgressValue | null }));
      }
      if (left.length) setFailures({ total: done.length, list: left });
    });
  };

  /** Opens the same picker as in the row, with the first choice ready for the keyboard. */
  const openPicker = (entry: WorkSpaceEntryItem, field: 'stage' | 'progress') => {
    showRow.current(entry.inclusionId);
    window.setTimeout(() => {
      setStageEditMode(null);
      setOpenDropdown({ inclusionId: entry.inclusionId, field });
      window.setTimeout(() => document.querySelector<HTMLElement>('.cw-stage-picker [role="option"]')?.focus(), 40);
    }, 80);
  };
  const buildEntryMenuItems = (entry: WorkSpaceEntryItem): MenuItem[] => {
    const items: MenuItem[] = [];
    if (entry.isDirectory) items.push({ id: 'open-folder', label: 'Open', onSelect: () => onOpenFolder?.(entry.inclusionId) });
    if (!entry.isDirectory) {
      items.push({ id: 'open-file', label: 'Open File', onSelect: () => openFile(entry) });
      items.push({ id: 'details', label: 'Details', onSelect: () => setDetailsId(entry.inclusionId) });
      if (canEditWorkSpace) items.push({ id: 'select', label: 'Select', onSelect: () => { setSelecting(true); setSelected((prev) => [...new Set([...prev, entry.inclusionId])]); setLastClickedId(entry.inclusionId); } });
      if (canEditWorkSpace && !phone) items.push({ id: 'set-stage', label: 'Set Stage…', onSelect: () => openPicker(entry, 'stage') }, { id: 'set-progress', label: 'Set progress…', onSelect: () => openPicker(entry, 'progress') });
    } else if (canChangeFiles) {
      items.push({ id: 'new-subfolder', label: 'New Folder', onSelect: () => setNewFolder({ parent: entry }) });
    }
    if (entry.availability === 'identity_ambiguous' && canChangeFiles) items.push({ id: 'locate-file', label: 'Find this file…', onSelect: () => void onLocateEntry(entry) });
    if (canChangeFiles) {
      items.push({ id: 'rename', label: 'Rename', onSelect: () => setRenaming(entry) });
      if (!entry.isDirectory) {
        items.push({ id: 'move-to', label: 'Move to…', onSelect: () => setTransfer({ operation: 'move', files: [entry] }) });
        items.push({ id: 'copy-to', label: 'Copy to…', onSelect: () => setTransfer({ operation: 'copy', files: [entry] }) });
        items.push({ id: 'cut', label: 'Cut', clipboardShortcut: 'X', onSelect: () => onSetClipboard('cut', entry) });
        items.push({ id: 'copy-clip', label: 'Copy', clipboardShortcut: 'C', onSelect: () => onSetClipboard('copy', entry) });
      } else if (clipboardItem) {
        items.push({ id: 'paste', clipboardShortcut: 'V', label: `Paste “${clipboardItem.displayName}”`, onSelect: () => void onPasteIntoFolder(entry) });
      }
    }
    if (canPinEntry(entry)) items.push({ id: 'pin-toggle', label: entry.pinned ? 'Unpin' : 'Pin', onSelect: () => void onTogglePin(entry) });
    if (onAddToBoard && !entry.isDirectory && !isOffline && orgLifecycle === 'active' && (!entry.syncState || entry.syncState === 'server_accepted')) items.push({ id: 'add-to-board', label: 'Add to Board', onSelect: () => onAddToBoard(entry) });
    if (onCopyLink) items.push({ id: 'copy-link', label: 'Copy link', onSelect: () => onCopyLink(entry) });
    if (entry.storageLocationLabel) items.push({ id: 'copy-path', label: 'Copy path', onSelect: () => { navigator.clipboard.writeText(entry.storageLocationLabel!).then(() => showToast('Path copied'), () => setProblem('The path could not be copied.')); } });
    if (hasDesktopCompanion) items.push({ id: 'show-in-folder', label: 'Show in Folder', onSelect: () => void onShowInFolder(entry) });
    if (canEditWorkSpace && !isOffline) {
      items.push({ id: 'toggle-hide', label: entry.hiddenFromSection ? 'Show in Work Space' : 'Hide from Work Space', onSelect: () => void setHidden([entry], !entry.hiddenFromSection) });
      if (!entry.isFolderRoot && !entry.isDirectory) items.push({ id: 'remove-ref', label: 'Remove from Work Space', deleteShortcut: true, onSelect: () => void onRemoveInclusion(entry) });
    }
    if (canDeleteStorage && canChangeFiles) items.push({ id: 'delete-storage', label: 'Delete from Storage…', danger: true, onSelect: () => setDeleting(entry) });
    return items;
  };

  const textCell = (entry: WorkSpaceEntryItem, field: 'description' | 'referenceNumber') => {
    const [name, id, empty] = field === 'description' ? ['Description', 'description', 'Add description'] : ['Reference number', 'ref', 'Add number'];
    const value = entry[field] ?? '';
    if (!canEditWorkSpace) return <span className="cw-ws-text" title={value || undefined} data-testid={`ws-cell-${id}-${entry.inclusionId}`}>{value}</span>;
    if (editingCell?.inclusionId === entry.inclusionId && editingCell.field === field) {
      const save = () => {
        const next = editingCell.value.trim();
        setEditingCell(null);
        if (next !== value) void onUpdateMetadata(entry, { [field]: next || null });
      };
      return (
        <Input autoFocus size="small" data-escape="self" aria-label={`${name} for ${entry.displayName}`} data-testid={`ws-input-${id}-${entry.inclusionId}`} value={editingCell.value}
          onClick={(e) => e.stopPropagation()} onDoubleClick={(e) => e.stopPropagation()} onChange={(e) => setEditingCell({ ...editingCell, value: e.target.value })} onBlur={save}
          onKeyDown={(e) => {
            if (e.key === 'Enter') save();
            else if (e.key === 'Escape') setEditingCell(null);
            else return;
            const row = e.currentTarget.closest<HTMLElement>('[data-row]');
            window.setTimeout(() => row?.focus());
          }} />
      );
    }
    return (
      <button type="button" className="cw-ws-text cw-ws-edit" data-empty={!value} title={value || undefined} aria-label={`${name} for ${entry.displayName}: ${value || 'not set'}. Edit`} data-testid={`ws-cell-${id}-${entry.inclusionId}`}
        onDoubleClick={(e) => e.stopPropagation()} onClick={(e) => { e.stopPropagation(); setEditingCell({ inclusionId: entry.inclusionId, field, value }); }}>{value || empty}</button>
    );
  };

  const pill = (field: 'stage' | 'progress', value: string | null) => value
    ? field === 'stage' ? <StatusPill tone="accent">{value}</StatusPill> : <ProgressMark value={value} />
    : <span className="cw-ws-unset">{tiles ? (field === 'stage' ? 'No Stage' : 'No progress') : canEditWorkSpace ? 'Not set' : ''}</span>;
  const pickerCell = (entry: WorkSpaceEntryItem, field: 'stage' | 'progress') => {
    const value = entry[field];
    if (!canEditWorkSpace) return <span data-testid={`ws-${field}-pill-${entry.inclusionId}`}>{pill(field, value)}</span>;
    const isOpen = openDropdown?.inclusionId === entry.inclusionId && openDropdown.field === field;
    const name = field === 'stage' ? 'Stage' : 'Progress';
    return (
      <div style={{ position: 'relative' }} data-workspace-picker="true" onClick={(e) => e.stopPropagation()} onDoubleClick={(e) => e.stopPropagation()}>
        <AntButton type="text" size="small" id={`${field}-trigger-${entry.inclusionId}`} data-testid={`ws-${field}-pill-${entry.inclusionId}`} aria-label={`${name} for ${entry.displayName}: ${value ?? 'Not set'}`} title={value ?? undefined} aria-haspopup="listbox" aria-expanded={isOpen}
          onClick={() => { setStageEditMode(null); setOpenDropdown(isOpen ? null : { inclusionId: entry.inclusionId, field }); }}>{pill(field, value)}</AntButton>
        {field === 'progress' ? (isOpen ? (
          <div ref={anchorPanelStart} className="cw-stage-picker" role="listbox" aria-label="Select Progress">
            {[...PROGRESS_OPTIONS, null].map((option) => (
              <button key={option ?? 'none'} type="button" role="option" className={`cw-stage-option${option ? '' : ' cw-stage-option--muted'}`} aria-selected={value === option}
                onClick={() => { setOpenDropdown(null); void onUpdateMetadata(entry, { progress: option }); }}>{option ?? 'Clear (Not set)'}</button>
            ))}
          </div>
        ) : null) : (
          <>
              {isOpen && canEditWorkSpace ? (
                <div ref={anchorPanelStart} className="cw-stage-picker">
                  {stageEditMode && stageConfiguration ? (
                    <InlineStageEditor mode={stageEditMode} configuration={stageConfiguration} onClose={closeStageEditor} onDraftChange={setStageDraft} />
                  ) : (
                    <>
                    {approvedStages.length === 0 ? (
                      <div className="cw-stage-option cw-stage-option--muted" style={{ cursor: 'default' }}>No studio Stages configured yet.</div>
                    ) : null}
                    <div role="listbox" aria-label="Select approved Stage">
                  {(
                    approvedStages.map((st) => (
                      <button
                        key={st.id}
                        type="button"
                        role="option"
                        className="cw-stage-option"
                        aria-selected={entry.stage === st.label}
                        onClick={() => {
                          setOpenDropdown(null);
                          void onUpdateMetadata(entry, { stage: st.label });
                        }}
                      >
                        {st.label}
                      </button>
                    ))
                  )}
                  <button
                    type="button"
                    role="option"
                    className="cw-stage-option cw-stage-option--muted"
                    aria-selected={!entry.stage}
                    onClick={() => {
                      setOpenDropdown(null);
                      void onUpdateMetadata(entry, { stage: null });
                    }}
                  >
                    Clear (Not set)
                  </button>
                    </div>
                    {stageConfiguration ? (
                      <div className="cw-stage-picker-config">
                        <AntButton type="text" className="cw-stage-option" onClick={() => setStageEditMode('add')}>Add Stage</AntButton>
                        <AntButton type="text" className="cw-stage-option" onClick={() => setStageEditMode('configure')}>Configure Stages</AntButton>
                      </div>
                    ) : null}
                    </>
                  )}
                </div>
              ) : null}
          </>
        )}
      </div>
    );
  };

  const sayIn = (entry: WorkSpaceEntryItem) => availabilityLabel(entry.availability);
  const metaCell = (entry: WorkSpaceEntryItem, col: WorkSpaceMetadataColumn) => {
    if (col === 'stage' || col === 'progress') return pickerCell(entry, col);
    if (col === 'description' || col === 'referenceNumber') return textCell(entry, col);
    if (col === 'type') return <span className="cw-ws-text">{fileTypeOf(entry.displayName) || '—'}</span>;
    if (col === 'size') return <span className="cw-ws-text">{entry.fileSizeBytes === null ? '—' : fileSizeText(entry.fileSizeBytes)}</span>;
    if (col === 'availability') return <span className="cw-ws-text" data-tone={sayIn(entry) ? 'warning' : undefined} title={sayIn(entry) ?? undefined}>{sayIn(entry) ?? 'Available'}</span>;
    return <span className="cw-ws-text" title="Taken from the file name">{applicationOf(entry)}</span>;
  };
  const availabilityShown = !tiles && !phone && shownColumns.some((col) => col.id === 'availability');
  const marks = (entry: { hiddenFromSection: boolean; availability: WorkSpaceEntryItem['availability']; syncState?: string }, folder = false) => (
    <>
      {entry.hiddenFromSection ? <StatusPill>Hidden</StatusPill> : null}
      {availabilityLabel(entry.availability) && (folder || !availabilityShown) ? <StatusPill tone="warning">{availabilityLabel(entry.availability)}</StatusPill> : null}
      {entry.syncState && entry.syncState !== 'server_accepted' ? <StatusPill tone="warning">Waiting to sync</StatusPill> : null}
    </>
  );

  const rowTools = (entry: WorkSpaceEntryItem, label: string) => (
    <div role={tiles ? undefined : 'gridcell'} className="cw-ws-tools" onClick={(e) => e.stopPropagation()} onDoubleClick={(e) => e.stopPropagation()}>
      {canPinEntry(entry) ? <PinToggle pinned={Boolean(entry.pinned)} itemLabel={entry.displayName} visibility="reveal" testId={`ws-pin-btn-${entry.inclusionId}`} onToggle={() => onTogglePin(entry)} /> : null}
      <PopoverMenu triggerLabel="⋯" inRow ariaLabel={label} items={buildEntryMenuItems(entry)} />
    </div>
  );

  /** What a file answers to, the same as a row and as a tile. */
  const fileEvents = (entry: WorkSpaceEntryItem): React.HTMLAttributes<HTMLDivElement> => ({
    onClick: (e) => {
      // On a phone there is no double click: a tap shows the details, with Open in them.
      if (phone && !selecting) setDetailsId(entry.inclusionId); else chooseRow(e, entry.inclusionId);
    },
    onDoubleClick: () => openFile(entry),
    onKeyDown: (e) => {
      if (e.target !== e.currentTarget) return;
      if (runSelectionShortcut(e, chooseAll, clearSelection)) return;
      if (runContextActionShortcut(e, () => buildEntryMenuItems(entry), selected.length <= 1)) return;
      const anchor = contextMenuKeyboardAnchor(e);
      if (anchor) { setContextMenu({ ...anchor, id: entry.inclusionId }); return; }
      if (e.key === 'Enter') { e.preventDefault(); openFile(entry); }
      else if (e.key === ' ') {
        e.preventDefault();
        if (e.ctrlKey || e.metaKey) chooseRow(e, entry.inclusionId); else setDetailsId(entry.inclusionId);
      } else if (e.key === 'ArrowLeft' && !tiles && !e.altKey && !e.ctrlKey && !e.metaKey) {
        const at = rowIds.indexOf(entry.inclusionId);
        const above = rows.slice(0, at).findLastIndex((row) => 'folder' in row && row.depth < rows[at]!.depth);
        if (above >= 0) { e.preventDefault(); chooseRow({ shiftKey: false, ctrlKey: false, metaKey: false }, rowIds[above]!); showRow.current(rowIds[above]!); }
      }
    },
    onContextMenu: (e) => {
      e.preventDefault();
      if (!selected.includes(entry.inclusionId)) setSelected([entry.inclusionId]);
      setContextMenu({ id: entry.inclusionId, x: e.clientX, y: e.clientY });
    },
    onTouchStart: (event) => {
      cancelLongPress();
      if (event.touches.length !== 1 || (event.target instanceof Element && event.target.closest('button, input, select, textarea, a'))) return;
      longPressTimerRef.current = window.setTimeout(() => {
        longPressTimerRef.current = null;
        setSelecting(true);
        setSelected((prev) => [...new Set([...prev, entry.inclusionId])]);
      }, 500);
    },
    onTouchMove: cancelLongPress, onTouchEnd: cancelLongPress, onTouchCancel: cancelLongPress,
    ...fileDrop.source(canChangeFiles && editingCell === null && isReachable(entry), () => dragSelection(entry))
  });

  const renderFileRow = (entry: WorkSpaceEntryItem, depth: number) => (
    <div key={entry.inclusionId} className="cw-pinnable-row cw-ws-row" role="row" aria-level={depth + 1} aria-selected={selected.includes(entry.inclusionId)} data-row={entry.inclusionId} data-hidden-item={entry.hiddenFromSection || undefined}
      data-testid={`ws-file-row-${entry.inclusionId}`} style={{ gridTemplateColumns }} {...fileEvents(entry)}>
      <div role="gridcell" className="cw-ws-name" style={{ paddingInlineStart: indent(depth) + 28 }}>
        <FileTypeIcon name={entry.displayName} />
        <span title={entry.displayName}>{entry.displayName}</span>
        {marks(entry)}
      </div>
      {shownColumns.map((col) => <div key={col.id} role="gridcell" data-col={col.id}>{metaCell(entry, col.id)}</div>)}
      {rowTools(entry, `Actions for ${entry.displayName}`)}
    </div>
  );

  const whereIs = (entry: WorkSpaceEntryItem) => {
    const path = cleanPath(entry.relativePath);
    return [entry.connectionDisplayName, ...(path.includes('/') ? path.split('/').slice(0, -1) : [])].filter((part) => part !== entry.displayName).join(' / ');
  };
  const renderFileTile = (entry: WorkSpaceEntryItem) => (
    <ExplorerTile key={entry.inclusionId} id={entry.inclusionId} kind="file" name={entry.displayName} testId={`ws-file-row-${entry.inclusionId}`} selected={selected.includes(entry.inclusionId)} faded={entry.hiddenFromSection}
      icon={<FileTypeIcon name={entry.displayName} size={26} />} note={narrowed ? whereIs(entry) : undefined} marks={marks(entry)} tools={rowTools(entry, `Actions for ${entry.displayName}`)}
      description={textCell(entry, 'description')} stage={pickerCell(entry, 'stage')} progress={pickerCell(entry, 'progress')} {...fileEvents(entry)} />
  );

  const fileDrop = useFileDrop<WorkSpaceEntryItem>((operation, file, folder) => onTransferFile(operation, file, placeOf(folder), { collisionPolicy: 'keep_both' }), setProblem, onFilesChanged);
  /** Dragging a selected file takes the whole selection. */
  const dragSelection = (entry: WorkSpaceEntryItem) => (selected.includes(entry.inclusionId) ? entries.filter((item) => selected.includes(item.inclusionId) && isReachable(item)) : [entry]);

  const countText = ({ counts: { files, folders } }: FolderNode) => (files + folders ? [files ? `${files} ${files === 1 ? 'file' : 'files'}` : '', folders ? `${folders} ${folders === 1 ? 'folder' : 'folders'}` : ''].filter(Boolean).join(', ') : 'Empty folder');
  const folderEvents = (node: FolderNode): React.HTMLAttributes<HTMLDivElement> => {
    const entry = node.folderEntry;
    return {
      ...(entry ? fileDrop.target(canChangeFiles && isReachable(node), entry) : {}),
      ...(entry && !entry.isFolderRoot ? fileDrop.source(canChangeFiles && isReachable(node), () => [entry]) : {}),
      onClick: (e) => {
        if (phone) { if (tiles) openFolder(node); else toggleFolder(node.key); } else chooseRow(e, node.id);
      },
      onDoubleClick: () => { if (!phone) openFolder(node); },
      onContextMenu: (e) => { if (!entry) return; e.preventDefault(); setSelected([node.id]); setContextMenu({ id: entry.inclusionId, x: e.clientX, y: e.clientY }); },
      onKeyDown: (e) => {
        if (e.target !== e.currentTarget) return;
        if (runSelectionShortcut(e, chooseAll, clearSelection)) return;
        if (entry && runContextActionShortcut(e, () => buildEntryMenuItems(entry), true)) return;
        const anchor = entry ? contextMenuKeyboardAnchor(e) : null;
        if (anchor) { setContextMenu({ ...anchor, id: entry!.inclusionId }); return; }
        if (e.altKey || e.ctrlKey || e.metaKey) return;
        const open = isFolderExpanded(node.key);
        if (e.key === 'Enter') { e.preventDefault(); openFolder(node); }
        else if (tiles) return;
        else if (e.key === ' ' || (e.key === 'ArrowRight' && !open) || (e.key === 'ArrowLeft' && open && !narrowed)) { e.preventDefault(); toggleFolder(node.key); }
        else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
          e.preventDefault();
          const next = e.key === 'ArrowRight' ? rowIds[rowIds.indexOf(node.id) + 1] : node.parent && node.parent !== inside ? node.parent.id : undefined;
          if (next) { chooseRow({ shiftKey: false, ctrlKey: false, metaKey: false }, next); showRow.current(next); }
        }
      }
    };
  };
  const renderFolderRow = (node: FolderNode, depth: number) => {
    const expanded = isFolderExpanded(node.key);
    return (
      <div key={node.key} role="row" aria-level={depth + 1} aria-expanded={expanded} aria-selected={selected.includes(node.id)} className="cw-pinnable-row cw-ws-folder" data-depth={Math.min(depth, 2)} data-row={node.id} data-hidden-item={node.hiddenFromSection || undefined}
        data-testid={`ws-folder-heading-${node.key}`} {...folderEvents(node)}>
        <div role="gridcell" className="cw-ws-name" style={{ paddingInlineStart: indent(depth) }}>
          <AntButton type="text" size="small" className="cw-fold" aria-label={`${expanded ? 'Collapse' : 'Expand'} ${node.displayName}`} disabled={narrowed} onClick={(e) => { e.stopPropagation(); toggleFolder(node.key); }} onDoubleClick={(e) => e.stopPropagation()}><ChevronIcon expanded={expanded} size={12} /></AntButton>
          <FolderMark />
          <span title={node.displayName}>{node.displayName}</span>
          {marks(node, true)}
        </div>
        <div role="gridcell" className="cw-ws-count"><OpenButton name={node.displayName} onOpen={() => openFolder(node)} /><span data-testid={`ws-folder-counts-${node.key}`}>{preferences.showFolderCounts ? countText(node) : null}</span></div>
        {node.folderEntry ? rowTools(node.folderEntry, `Folder actions for ${node.displayName}`) : <div role="gridcell" className="cw-ws-tools" />}
      </div>
    );
  };
  const renderFolderTile = (node: FolderNode) => (
    <ExplorerTile key={node.key} id={node.id} kind="folder" name={node.displayName} testId={`ws-folder-tile-${node.id}`} selected={selected.includes(node.id)} faded={node.hiddenFromSection} icon={<FolderMark size={30} />}
      note={preferences.showFolderCounts ? countText(node) : undefined} marks={marks(node, true)} tools={node.folderEntry ? rowTools(node.folderEntry, `Folder actions for ${node.displayName}`) : undefined} {...folderEvents(node)} />
  );

  const places = useMemo(() => (transfer || newFolder ? folderPlaces(entries, connections, (entry) => entry.sourceIdentityId) : []), [transfer, newFolder, entries, connections]);
  const placeOf = (entry: WorkSpaceEntryItem): FilePlace => ({ connectionId: entry.connectionId, identityId: entry.sourceIdentityId, path: cleanPath(entry.relativePath), name: entry.displayName });
  const makeFolder = (parent: FilePlace, name: string) => onCreateFolder({ folderName: name, parentFolderIdentityId: parent.identityId, destinationConnectionId: parent.connectionId });

  const byId = (id: string | null | undefined) => (id ? entryById.get(id) : undefined);
  const shownIds = useMemo(() => new Set(rowIds), [rowIds]);
  const chosen = selected.filter((id) => shownIds.has(id)).map(byId).filter((entry): entry is WorkSpaceEntryItem => Boolean(entry));
  const chosenFolders = chosen.some((entry) => entry.isDirectory);
  const noun = chosenFolders ? 'item' : 'file';
  const menuEntry = byId(contextMenu?.id);
  const details = byId(detailsId);
  const hasAnySources = connections.length > 0 || entries.length > 0;
  const chosenReady = chosen.every((entry) => isReachable(entry));
  const chips = ([['stage', 'Stage'], ['progress', 'Progress'], ['application', 'Application']] as const).flatMap(([field, name]) =>
    (activeFilter[field] ? [{ id: field, label: `${name}: ${activeFilter[field] === '__UNSET__' ? 'Not set' : activeFilter[field]}`, onRemove: () => setFilter({ [field]: undefined }) }] : []));
  const clearFilters = () => { setSavedFilter({}); setSearch(''); onClearDashboardFilter(); };
  const unreachable = connections.filter((conn) => !conn.disconnectedAt && !['connected', 'disconnected'].includes(conn.state));
  const saveSort = (by: string, direction: 'asc' | 'desc') => onUpdatePreferences({ ...preferences, sortBy: by as WorkSpaceSortField, sortDirection: direction });
  const pasteHere = inside?.folderEntry;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-3)' }}>
      {hasAnySources ? <div data-testid="ws-toolbar" className="cw-page-toolbar">
        {canEditWorkSpace ? (
          <>
            <PopoverMenu triggerLabel="+ Add" triggerVariant="primary" align="start" disabled={!canChangeFiles} ariaLabel={hasDesktopCompanion ? 'Add files or folders' : 'Add files or folders. Works in the desktop app'} items={[
              { id: 'add-files', label: 'Add Files', onSelect: onAddFiles },
              { id: 'add-folder', label: 'Add Folder', onSelect: onAddFolder },
              ...(phone ? [{ id: 'new-folder', label: 'New Folder', onSelect: () => setNewFolder({ parent: inside?.folderEntry ?? null }) }] : [])
            ]} />
            {phone ? null : <Button data-testid="ws-new-folder-btn" disabled={!canChangeFiles} onClick={() => setNewFolder({ parent: inside?.folderEntry ?? null })}>+ New Folder</Button>}
          </>
        ) : null}
        <FindField label={inside ? `Search in ${inside.displayName}` : 'Search files and folders'} value={search} onChange={setSearch} testId="ws-search" />
        <SortMenu testId="ws-sort" fields={SORT_FIELDS} by={preferences.sortBy} direction={preferences.sortDirection} onChange={saveSort} />
        <ViewPanel align="start" label="Filter" ariaLabel="Filter files" count={chips.length} testId="ws-filter">
          <ViewSelect label="Stage" value={activeFilter.stage ?? ''} onChange={(stage) => setFilter({ stage: stage || undefined })} options={[['', 'All'], ['__UNSET__', 'Not set'], ...approvedStages.map((s) => [s.label, s.label] as const)]} />
          <ViewSelect label="Progress" value={activeFilter.progress ?? ''} onChange={(progress) => setFilter({ progress: (progress || undefined) as WorkSpaceFilterState['progress'] })} options={[['', 'All'], ['__UNSET__', 'Not set'], ...PROGRESS_OPTIONS.map((p) => [p, p] as const)]} />
          <ViewSelect label="Application" value={activeFilter.application ?? ''} onChange={(application) => setFilter({ application: application || undefined })} options={[['', 'All'], ...distinctApplications.map((a) => [a, a] as const)]} />
        </ViewPanel>
        <ViewSwitch value={preferences.viewMode} onChange={(viewMode) => onUpdatePreferences({ ...preferences, viewMode })} />
        {tiles || tree.keys.length === 0 ? null : <FoldButtons expanded={narrowed || allOpen} collapsed={narrowed || openKeys.has(foldedMark)} onExpand={() => saveOpen(tree.keys)} onCollapse={() => saveOpen([])} />}
        <ViewPanel label="More" ariaLabel="What the list shows" testId="ws-view">{(close) => (
          <>
            {tiles ? null : (
              <>
                <strong>Columns</strong>
                <ColumnChoices columns={columns} hidden={preferences.hiddenColumns ?? []} onHidden={(hiddenColumns) => onUpdatePreferences({ ...preferences, hiddenColumns })} onOrder={(columnOrder) => onUpdatePreferences({ ...preferences, columnOrder })} />
                <ViewHeading>Show</ViewHeading>
              </>
            )}
            <Checkbox checked={preferences.showFolderCounts} onChange={(e) => onUpdatePreferences({ ...preferences, showFolderCounts: e.target.checked })}>Number of files in each folder</Checkbox>
            <Checkbox checked={includeHidden} onChange={(e) => onToggleIncludeHidden(e.target.checked)}>Hidden items</Checkbox>
            <ViewHeading>Folders and view</ViewHeading>
            <Button onClick={() => { close(); setManageSourcesOpen(true); }}>Folders shown here</Button>
            <Button onClick={() => onUpdatePreferences({ ...preferences, viewMode: 'details', sortBy: 'name', sortDirection: 'asc', columnOrder: [...DEFAULT_WORK_SPACE_COLUMN_ORDER], hiddenColumns: [], columnWidths: {}, showFolderCounts: true })}>Reset view</Button>
          </>
        )}</ViewPanel>
      </div> : null}
      <FilterChips chips={chips} onClear={clearFilters} />

      <FileProblems message={actionError} onDismiss={() => onDismissError?.()} testId="ws-error-banner" />
      <FileProblems message={problem} failures={failures} onDismiss={() => { setProblem(null); setFailures(null); }} testId="ws-problems" />

      {pendingConflict ? (
        <div data-testid="ws-metadata-conflict-banner" className="cw-file-conflict" role="alert">
          <strong>Someone else changed {pendingConflict.fileName} at the same time</strong>
          <span>Now saved: {conflictText(pendingConflict)}</span>
          {onResolveMetadataConflict ? (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              <Button onClick={() => void onResolveMetadataConflict('keep_authoritative')}>Keep what is saved</Button>
              <Button variant="primary" onClick={() => void onResolveMetadataConflict('apply_local')}>Use my change</Button>
            </div>
          ) : null}
        </div>
      ) : null}

      {unreachable.length ? (
        <Alert type="warning" showIcon data-testid="ws-storage-warning" title={`${unreachable.map((conn) => `“${conn.displayName}”`).join(', ')} cannot be reached now`}
          description="The files are listed as they were last seen. They open again when this storage is back." action={onReload ? <Button onClick={onReload}>Try again</Button> : undefined} />
      ) : null}
      {fileDrop.dialog}
      {loading && !hasAnySources ? <LoadingRows label="Loading Work Space files" columns={2} /> : null}

      {notLoadedOffline && !hasAnySources ? (
        <ContextualState kind="unavailable" headingLevel={2} title="These files are not available offline yet" message="Open this Project once while you are connected. After that its folders and files are listed offline too." action={onReload ? <Button onClick={onReload}>Try again</Button> : undefined} />
      ) : null}
      {!loading && !hasAnySources && actionError ? <ContextualState kind="unavailable" headingLevel={2} title="The files could not be loaded" message="Nothing was changed. Check the connection and try again." action={onReload ? <Button onClick={onReload}>Try again</Button> : undefined} /> : null}

      {/* Never asks for storage by force, and never stands in for a load that failed */}
      {!loading && !hasAnySources && !actionError && !notLoadedOffline ? (
        folderElsewhere ? (
          <ContextualState kind="unavailable" headingLevel={2} title="The Project folder is not on this computer"
            message={`“${folderElsewhere.name}” was set up on another computer, and its files stay there. If you also have this folder here, choose it.`}
            action={canEditWorkSpace ? <Button variant="primary" data-testid="ws-choose-folder-here" onClick={folderElsewhere.onChoose}>Choose folder</Button> : undefined} />
        ) : canEditWorkSpace && !dismissedEmptyPrompt ? (
          <div
            data-testid="ws-empty-state"
            style={{
              padding: '28px 24px',
              border: '1px solid var(--cw-border-subtle)',
              borderRadius: 'var(--cw-radius-lg)',
              background: 'var(--cw-bg-surface)',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'flex-start',
              gap: '12px'
            }}
          >
            <h2 style={{ margin: 0, fontSize: '16px', fontWeight: 600 }}>Work Space starts empty</h2>
            <p style={{ margin: 0, fontSize: '13px', color: 'var(--cw-text-secondary)' }}>
              Add the folders and files this Project uses. They stay where they are in your storage.
            </p>
            {!hasDesktopCompanion ? (
              <p className="cw-note">A browser cannot reach folders on your computer. Add them in the desktop app, and they show here too.</p>
            ) : (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
              <Button variant="primary" onClick={onAddFolder}>Add Folder</Button>
              <Button onClick={onAddFiles}>Add Files</Button>
              <Button onClick={() => setNewFolder({ parent: null })}>New Folder</Button>
              <Button variant="ghost" data-testid="ws-empty-later-btn" onClick={() => setDismissedEmptyPrompt(true)}>Do this later</Button>
            </div>
            )}
          </div>
        ) : (
          <ContextualState kind="empty" title={readOnlyProjectMessage(effectiveAccess, orgLifecycle, projectLifecycle)}
            message="The files of this Project show here once someone adds them." action={dismissedEmptyPrompt ? <Button onClick={() => setDismissedEmptyPrompt(false)}>Add files</Button> : undefined} />
        )
      ) : hasAnySources ? (
        missing ? (
          <ContextualState kind="unavailable" headingLevel={2} title="This folder is not here any more" message="It was moved, renamed or hidden, or you can no longer open it." action={<Button onClick={() => onOpenFolder?.(null)}>Go to Work Space</Button>} />
        ) : (
        <div className={tiles ? 'cw-tiles' : 'cw-ws-list'} role={tiles ? 'grid' : 'treegrid'} aria-multiselectable aria-rowcount={rows.length + (tiles ? 0 : 1)} aria-label={inside ? `${inside.displayName} files` : `${projectName} files`} style={{ '--cw-row': `${rowHeight}px`, '--cw-tile-height': `${TILE_HEIGHT}px`, '--cw-list-width': listWidth([widthOf('name', NAME_WIDTH), ...shownColumns.map((col) => widthOf(col.id, col.width))]) } as React.CSSProperties}
          onFocus={keys.onFocus} onScroll={listScroll.onScroll}
          ref={(node) => { listBox.current = node; keys.ref.current = node; listScroll.ref(node); }}
          onKeyDown={(event) => {
            if (rows.length > DRAW_ALL && (event.key === 'Home' || event.key === 'End') && (event.target as HTMLElement).matches('[data-row]')) {
              event.preventDefault();
              const id = event.key === 'Home' ? rowIds[0]! : rowIds.at(-1)!;
              setSelected([id]); setLastClickedId(id); showRow.current(id);
              return;
            }
            const mac = /Mac/.test(navigator.platform);
            if (!event.defaultPrevented && pasteHere && clipboardItem && canChangeFiles && (mac ? event.metaKey : event.ctrlKey) && !event.shiftKey && !event.altKey && event.key.toLowerCase() === 'v' && (event.target as HTMLElement).matches('[data-row]')) {
              event.preventDefault();
              void onPasteIntoFolder(pasteHere);
              return;
            }
            keys.onKeyDown(event);
          }}>
          {tiles ? (
            <>
              <div ref={grid.ref} role="presentation" />
              <div className="cw-tile-grid" role="presentation" style={{ gridTemplateColumns: `repeat(${grid.columns}, minmax(0, 1fr))` }}>{rows.slice(0, folderTiles).map((row) => ('folder' in row ? renderFolderTile(row.folder) : null))}</div>
              <div ref={tileRows.ref} role="presentation" style={{ paddingTop: tileRows.before, paddingBottom: Math.max(0, tileRows.after) }}>
                <div className="cw-tile-grid" role="presentation" style={{ gridTemplateColumns: `repeat(${grid.columns}, minmax(0, 1fr))` }}>
                  {(rows.length - folderTiles <= DRAW_ALL ? rows.slice(folderTiles) : rows.slice(folderTiles + tileRows.start * grid.columns, folderTiles + tileRows.end * grid.columns)).map((row) => ('file' in row ? renderFileTile(row.file) : renderFolderTile(row.folder)))}
                </div>
              </div>
            </>
          ) : (
            <>
              <ColumnHeads testId="ws-column-header" template={gridTemplateColumns} sortBy={preferences.sortBy} direction={preferences.sortDirection} onSort={saveSort}
                columns={[{ id: 'name', label: 'Name', sort: 'name', width: widthOf('name', NAME_WIDTH) }, ...shownColumns.map((col) => ({ ...col, width: widthOf(col.id, col.width) }))]}
                onWidth={(id, width, done) => { setDragWidth(done ? null : { id, width }); if (done) onUpdatePreferences({ ...preferences, columnWidths: { ...preferences.columnWidths, [id]: width } }); }} />
              <div ref={list.ref} role="presentation" className="cw-ws-body" style={{ paddingTop: list.before, paddingBottom: Math.max(0, list.after) }}>
                {rows.slice(list.start, list.end).map((row) => ('file' in row ? renderFileRow(row.file, row.depth) : renderFolderRow(row.folder, row.depth)))}
              </div>
            </>
          )}
          {!rows.length ? <p className="cw-ws-none">{narrowed ? <>Nothing here matches. <Button variant="ghost" onClick={clearFilters}>Clear search and filters</Button></> : 'This folder is empty.'}</p> : null}
        </div>
        )
      ) : null}

      {chosen.length > 1 || (selecting && chosen.length) ? (
        <SelectionBar count={chosen.length} noun={noun} onClear={clearSelection}>
          {canEditWorkSpace && !isOffline ? (
            <>
              <PopoverMenu triggerLabel="Set Stage" disabled={chosenFolders} triggerTitle={chosenFolders ? 'A folder has no Stage. Choose files only.' : undefined} align="start" ariaLabel="Set Stage for the selected files" items={[...approvedStages.map((s) => ({ id: s.id, label: s.label, onSelect: () => void updateMany(chosen, { stage: s.label }) })), { id: 'none', label: 'Not set', onSelect: () => void updateMany(chosen, { stage: null }) }]} />
              <PopoverMenu triggerLabel="Set progress" disabled={chosenFolders} triggerTitle={chosenFolders ? 'A folder has no Progress. Choose files only.' : undefined} align="start" ariaLabel="Set Progress for the selected files" items={[...PROGRESS_OPTIONS.map((p) => ({ id: p, label: p, onSelect: () => void updateMany(chosen, { progress: p }) })), { id: 'none', label: 'Not set', onSelect: () => void updateMany(chosen, { progress: null }) }]} />
            </>
          ) : null}
          {canChangeFiles ? (
            <>
              {(['move', 'copy'] as const).map((operation) => (
                <Button key={operation} disabled={chosenFolders || !chosenReady} title={chosenFolders ? 'Drag a folder to move it, or choose files only.' : chosenReady ? undefined : 'Some of these files cannot be reached now.'} onClick={() => setTransfer({ operation, files: chosen })}>{operation === 'move' ? 'Move' : 'Copy'}</Button>
              ))}
            </>
          ) : null}
          {canEditWorkSpace && !isOffline ? <PopoverMenu triggerLabel="More" align="start" ariaLabel="More actions for the selected files" items={[
            chosen.every((e) => e.hiddenFromSection) ? { id: 'show', label: 'Show in Work Space', onSelect: () => void setHidden(chosen, false) } : { id: 'hide', label: 'Hide from Work Space', onSelect: () => void setHidden(chosen.filter((e) => !e.hiddenFromSection), true) }
          ]} /> : null}
        </SelectionBar>
      ) : null}

      <ContextMenu open={Boolean(menuEntry)} ariaLabel="Work Space item actions" x={contextMenu?.x ?? 0} y={contextMenu?.y ?? 0} items={menuEntry ? buildEntryMenuItems(menuEntry) : []} onClose={() => setContextMenu(null)} />

      {details ? (
        <FileDetails testId="ws-details-popover" rowId={details.inclusionId} name={details.displayName} onClose={() => setDetailsId(null)}
          onStep={(by) => { const next = fileIds[fileIds.indexOf(details.inclusionId) + by]; if (next) { setDetailsId(next); setSelected([next]); setLastClickedId(next); if (!document.querySelector(`[data-row="${CSS.escape(next)}"]`)) list.reach(rowIds.indexOf(next)); } }}
          rows={[
            ['Description', details.description], ['Stage', details.stage], ['Progress', details.progress], ['Reference number', details.referenceNumber], ['File type', fileTypeOf(details.displayName) || 'Not known'], ['Size', fileSizeText(details.fileSizeBytes)], ['Application', applicationOf(details)],
            ['Storage', STORAGE_NAMES[details.providerKind]], ['Availability', availabilityLabel(details.availability) ?? 'Available'], ['Your access', { full: 'Full', edit: 'Can edit', view: 'Can view' }[effectiveAccess]],
            ['Where it is', details.storageLocationLabel ?? 'You cannot open this place'], ['Modified date', details.lastModifiedAt ? formatDateTime(details.lastModifiedAt) : 'Not known']
          ]}
          actions={<Button variant="primary" onClick={() => { setDetailsId(null); openFile(details); }}>Open File</Button>} />
      ) : null}

      {manageSourcesOpen ? (
        <SourcesDialog section="Work Space" sources={connections} canEdit={canEditWorkSpace && !isOffline} canForget={() => canDeleteStorage} onClose={() => setManageSourcesOpen(false)}
          onDisconnect={(source) => onDisconnectConnection(source as WorkSpaceConnectionSummary)} onReconnect={(source) => onReconnectConnection(source as WorkSpaceConnectionSummary)}
          onForget={onDiscardConnectionMetadata ? (source) => onDiscardConnectionMetadata(source as WorkSpaceConnectionSummary) : undefined} />
      ) : null}
      <DeleteFileDialog file={deleting} onCancel={() => setDeleting(null)} onConfirm={() => { const target = deleting!; setDeleting(null); void onDeleteFromStorage(target); }} />
      {newFolder ? (
        <NewFolderDialog places={places} parent={newFolder.parent ? placeOf(newFolder.parent) : null} onCreate={makeFolder} onClose={() => setNewFolder(null)}
          onPickElsewhere={(name) => onCreateFolder({ folderName: name, pickNewRootPath: true })} />
      ) : null}
      {renaming ? <RenameDialog name={renaming.displayName} onRename={(name) => onRenameEntry(renaming, name)} onClose={() => setRenaming(null)} /> : null}
      {transfer ? (
        <TransferDialog operation={transfer.operation} files={transfer.files} places={places} onNewFolder={makeFolder} onClose={() => setTransfer(null)}
          onSubmit={async (place, options) => {
            setProblem(null);
            const failed = await eachFile(transfer.files, (file) => onTransferFile(transfer.operation, file, place, options));
            await onFilesChanged();
            setFailures(failed.length ? { total: transfer.files.length, list: failed } : null);
            clearSelection();
            return failed;
          }} />
      ) : null}
      {elsewhere && appLink ? <OpenElsewhereDialog file={elsewhere} appLink={appLink(elsewhere)} onClose={() => setElsewhere(null)} /> : null}
    </div>
  );
};

const applicationOf = (entry: WorkSpaceEntryItem) => entry.detectedApplication || detectApplicationFromFileName(entry.displayName).detectedApplication;

function conflictText({ conflictingFields, authoritativeContent }: WorkSpaceConflictPrompt): string {
  const names: Record<string, string> = { description: 'Description', stage: 'Stage', progress: 'Progress', referenceNumber: 'Reference number' };
  const saved = authoritativeContent as unknown as Record<string, string | null | undefined>;
  return conflictingFields.map((field) => `${names[field] ?? 'Details'}${field in names ? ` “${saved[field] ?? 'not set'}”` : ''}`).join(', ');
}

function readOnlyProjectMessage(
  effectiveAccess: 'view' | 'edit' | 'full',
  orgLifecycle: string,
  projectLifecycle: string
): string {
  if (projectLifecycle === 'archived') return 'Project is archived';
  if (orgLifecycle === 'restricted') return 'Organisation is read-only';
  if (effectiveAccess === 'view') return 'Work Space (View Only)';
  return 'Work Space is empty';
}
