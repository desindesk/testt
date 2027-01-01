import React, { useCallback, useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useFolderAccess } from './FolderAccess';
import { Alert, Button as AntButton, Checkbox, Input, Select, Splitter, Tooltip } from 'antd';
import { detectApplicationFromFileName, fileTypeOf, filterWorkSpaceFiles, sortWorkSpaceFiles } from '@cwos/domain';
import { PageHead } from '../components/PageHead';
import type { AboutId } from '../shell/AboutCard';
import { useRecordTools } from '../components/RecordTools';
import { Button } from '../components/Button';
import { anchorPanelStart } from '../components/anchorPanel';
import { formatDateTime } from '../components/dateTime';
import {
  ChevronDown, LockIcon, ChevronIcon, CopyIcon, DeleteIcon, DisconnectIcon, EditIcon, ExternalSquare, FileTextOutlinedIcon, FolderIcon, HideIcon, InfoIcon, LinkIcon, MoveIcon, BoardsIcon, PinIcon, PinnedIcon, PlusIcon, PreviewIcon, ProjectTileIcon, SearchIcon, SectionIcon, Sparkle, StageIcon, StorageIcon
} from '../components/Icons';
import { StatusPill } from '../components/InputsAndPills';
import { LoadingRows } from '../components/Loading';
import { ConfirmDialog, ContextMenu, contextMenuKeyboardAnchor, Dialog, isEditableContextTarget, PopoverMenu, runContextActionShortcut, runSelectionShortcut, triggerUniversalRefresh, type MenuItem } from '../components/Overlays';
import { ManageSectionsDialog } from '../components/ManageSectionsDialog';
import { PinToggle } from '../components/PinToggle';
import { SelectionBar } from '../components/SelectionBar';
import { ContextualState } from '../components/StructureAndForms';
import { showToast } from '../components/Toast';
import { useFileDrop } from '../components/useFileDrop';
import { useNarrow } from '../components/useNarrow';
import { useRemembered, useRememberedScroll } from '../components/useRemembered';
import { useRowKeys } from '../components/useRowKeys';
import { useTemporaryOverlay } from '../components/useTemporaryOverlay';
import { FilterChips, ViewChoice, ViewPanel, ViewSelect } from '../components/ViewPanel';
import {
  ColumnHeads, ExplorerTile, FileTypeIcon, FolderMark, FoldChoice, LayoutChoice, ProgressMark, ShowChoice, TILE_HEIGHT, listWidth, useTileColumns, type ExplorerColumn
} from '../explorer/Explorer';
import { focusHeaderSearch, useProvideHeaderSearch } from '../shell/headerSearch';
import { DRAW_ALL, useRowHeight, useWindowRows } from '../explorer/useWindowRows';
import { AddFilesPopover, type AddBrowseSelection } from './AddFilesPopover';
import { ApplicationBadge } from './ApplicationBadge';
import {
  AssignOthersSectionDialog,
  OthersSectionsPanel,
  createOthersSection,
  removeOthersSectionSafely,
  reorderOthersSibling
} from './OthersSections';
import {
  cleanPath, DeleteFileDialog, DesktopOnlyDialog, type DesktopApp, eachFile, ELSEWHERE, FileDetails, isReachable, FileProblems, folderPlaces, FilePreview, fileSizeText, freeName, NameEditor, NewFolderDialog, OpenElsewhereDialog, SourcesDialog, StorageProviderBadge, PartlyReadNote, toastMoved, TransferDialog,
  type FileFailure, type FilePlace, type TransferOptions, LockMark
} from './FileParts';
import { InlineStageEditor, type InlineStageConfiguration } from './InlineStageEditor';
import type { StorageOverviewData } from '../storage/StorageConnectionsPanel';
import type {
  OthersSectionModel, WorkSpaceApprovedStage, WorkSpaceConflictPrompt, WorkSpaceConnectionSummary, WorkSpaceEntryItem, WorkSpaceFilterState, WorkSpaceMetadataColumn, WorkSpaceProgressValue, WorkSpaceSortField,
  WorkSpaceViewPreferences
} from './WorkSpaceTypes';

export interface WorkSpaceViewProps {
  /** The files of one Project, or the person's own files outside Projects. Both are one Explorer. */
  area?: 'project' | 'workspace';
  /** The Project, or the account for the person's own files. Remembered places are kept for each. */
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
  /** Opens the list of connected network and cloud folders. Desktop only. */
  onAddFromStorage?: () => void;
  /** Opens the person's own files to choose from. Project only. */
  onAddFromWorkspace?: () => void;
  /** Makes a new Project from these files and folders. My Work only. */
  onConvertToProject?: (entries: WorkSpaceEntryItem[]) => void;
  /** The heading of My Work, its switch, optional primary action, and in All the Projects that stand above the files. */
  page?: { title: string; about: AboutId; switcher: React.ReactNode; primaryAction?: React.ReactNode; projects?: React.ReactNode };
  /** Opens the list of Projects for these files and folders. */
  onAddToProjects?: (entries: WorkSpaceEntryItem[]) => void;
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
  /** True when it is done. What went wrong is said on the page. */
  onPasteIntoFolder: (targetFolder: WorkSpaceEntryItem) => Promise<boolean>;
  /** Moves or copies one real file. Call onFilesChanged once after the last one. Throws when it failed. */
  onTransferFile: (operation: 'move' | 'copy', file: WorkSpaceEntryItem, place: FilePlace, options: TransferOptions) => Promise<void>;
  onFilesChanged: () => Promise<void>;
  /** Throws when it failed. */
  onSetVisibility: (entry: WorkSpaceEntryItem, hidden: boolean) => Promise<void>;
  onRemoveInclusion: (entry: WorkSpaceEntryItem) => Promise<void>;
  /** Undo of a removal. */
  onRestoreInclusion: (entry: WorkSpaceEntryItem) => Promise<void>;
  onTogglePin: (entry: WorkSpaceEntryItem) => Promise<void>;
  onDisconnectConnection: (conn: WorkSpaceConnectionSummary) => Promise<void>;
  onReconnectConnection: (conn: WorkSpaceConnectionSummary) => Promise<void>;
  onForgetConnection?: (conn: WorkSpaceConnectionSummary) => Promise<void>;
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
  /** The bytes of one file for a look at it on this device. Desktop only. */
  onReadFile?: (entry: WorkSpaceEntryItem) => Promise<{ bytes?: Uint8Array; picture?: string; text?: string; note?: string }>;
  onCopyLink?: (entry: WorkSpaceEntryItem) => void;
  onAddToBoard?: (entry: WorkSpaceEntryItem) => void;
  /** A link that opens this file in the desktop app. Given only in a browser. */
  appLink?: (entry: WorkSpaceEntryItem) => string;
  /** This page in the desktop app, and where to get the app. Given only in a browser. */
  desktopApp?: DesktopApp;
  /** Real connected storage overview for the shared Storage Card Selector inside Add Files / Folders. */
  storageOverview?: StorageOverviewData | null;
  /** Two-step native/adapter Browse handler for Add Files / Folders popover. */
  onBrowseAdd?: (params: { storageId: string; kind: 'files' | 'folder' }) => Promise<AddBrowseSelection | null>;
  /** Opens canonical Storage management settings. */
  onManageStorage?: () => void;
  /** Personal 3-level organisational Sections for Others (never modifies physical storage). */
  othersSections?: OthersSectionModel[];
  /** Maps an Others inclusionId to a personal Section/Subsection id. */
  othersSectionAssignments?: Record<string, string>;
  /** Persists personal Others Section hierarchy and item assignments. */
  onUpdateOthersSections?: (next: { sections: OthersSectionModel[]; assignments: Record<string, string> }) => void;
}

/** What people do with a file nearly every time. In a Project that includes its Stage. The rest is behind More…. */
const OFTEN = new Set(['open-file', 'open-folder', 'find-related', 'details', 'add-to-projects', 'convert-to-project', 'move-to-section', 'pin-toggle', 'copy-link', 'rename', 'locate-file', 'remove-ref', 'disconnect-folder', 'toggle-hide', 'folder-access']);
const OFTEN_IN_PROJECT = new Set([...[...OFTEN].filter((id) => id !== 'add-to-projects'), 'set-stage']);
const PROGRESS_OPTIONS: readonly WorkSpaceProgressValue[] = [
  'Not Started',
  'In Progress',
  'Nearly Complete',
  'Complete'
];

const COLUMNS: Array<ExplorerColumn<WorkSpaceMetadataColumn>> = [
  { id: 'description', label: 'Description', width: 170 },
  { id: 'stage', label: 'Stage', width: 168, sort: 'stage' },
  { id: 'progress', label: 'Progress', width: 164, sort: 'progress' },
  { id: 'application', label: 'Application', width: 146 },
  { id: 'referenceNumber', label: 'Reference No.', width: 120 },
  { id: 'storage', label: 'Storage', width: 110 }
];
const NAME_WIDTH = 212;
const PLATFORM = typeof navigator === 'undefined' ? '' : navigator.platform;
const NEW_FOLDER_KEY = /Mac/.test(PLATFORM) ? 'Cmd+Shift+N' : 'Ctrl+Shift+N';
const SORT_FIELDS = [{ id: 'name', label: 'Name' }, { id: 'stage', label: 'Stage' }, { id: 'progress', label: 'Progress' }] as const;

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
type Row = { draft: true; depth: number } | { folder: FolderNode; depth: number } | { file: WorkSpaceEntryItem; depth: number };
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
  area = 'project', projectId, projectName, effectiveAccess, orgLifecycle, projectLifecycle, isOffline, hasDesktopCompanion, entries, connections, approvedStages, preferences, temporaryDashboardFilter, includeHidden, clipboardItem,
  loading, actionError, pendingConflict, onDismissError, onUpdatePreferences, onClearDashboardFilter, onToggleIncludeHidden, onAddFiles, onAddFolder, onCreateFolder, onOpenFile, onShowInFolder, onRenameEntry,
  onDeleteFromStorage, onSetClipboard, onPasteIntoFolder, onTransferFile, onFilesChanged, onSetVisibility, onRemoveInclusion, onRestoreInclusion, onTogglePin, onDisconnectConnection, onReconnectConnection, onForgetConnection,
  onLocateEntry, onUpdateMetadata, onUpdateMany, onResolveMetadataConflict, stageConfiguration, folderElsewhere, desktopApp, focusId, appLink, folderId = null, onOpenFolder, notLoadedOffline, onReload, onReadFile, onCopyLink, onAddToBoard, onAddFromStorage, onAddFromWorkspace, onAddToProjects, onConvertToProject, page,
  storageOverview = null, onBrowseAdd, onManageStorage, othersSections = [], othersSectionAssignments = {}, onUpdateOthersSections
}) => {
  const areaName = area === 'workspace' ? 'My Work' : 'Project Files';
  const canEditWorkSpace = (effectiveAccess === 'edit' || effectiveAccess === 'full') && orgLifecycle === 'active' && projectLifecycle === 'active';
  const canDeleteStorage = effectiveAccess === 'full' && orgLifecycle === 'active' && projectLifecycle === 'active';
  /** Real files can change only where the storage is, and only while the server can confirm access. */
  const canChangeFiles = canEditWorkSpace && !isOffline && hasDesktopCompanion;
  const phone = useNarrow();
  const folderAccess = useFolderAccess();

  const recordTools = useRecordTools();
  const [dismissedEmptyPrompt, setDismissedEmptyPrompt] = useState(false);
  const place = `${projectId}:${folderId ?? ''}`;
  const [selected, setSelected] = useRemembered<string[]>(`ws-selected:${place}`, []);
  /** Started by a long press or Select, so a tap adds one more file. */
  const [selecting, setSelecting] = useState(false);
  const [lastClickedId, setLastClickedId] = useState<string | null>(null);
  const [detailsId, setDetailsId] = useState<string | null>(null);
  const [manageSourcesOpen, setManageSourcesOpen] = useState(false);
  const [contextMenu, setContextMenu] = useState<{ id: string; x: number; y: number } | null>(null);
  const [workspaceMenu, setWorkspaceMenu] = useState<{ x: number; y: number } | null>(null);
  const [newFolder, setNewFolder] = useState<{ parent: WorkSpaceEntryItem | null } | null>(null);
  const [renaming, setRenaming] = useState<WorkSpaceEntryItem | null>(null);
  const [transfer, setTransfer] = useState<{ operation: 'copy' | 'move'; files: WorkSpaceEntryItem[] } | null>(null);
  const [deleting, setDeleting] = useState<WorkSpaceEntryItem | null>(null);
  const [removingEntry, setRemovingEntry] = useState<WorkSpaceEntryItem | null>(null);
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

  const [editingCell, setEditingCell] = useState<{ inclusionId: string; field: 'description' | 'referenceNumber'; value: string; inDetails?: boolean } | null>(null);
  const [addingOnDesktop, setAddingOnDesktop] = useState(false);
  const [addPopoverOpen, setAddPopoverOpen] = useState(false);
  const [addingOthersSection, setAddingOthersSection] = useState(false);
  const [managingOthersSections, setManagingOthersSections] = useState(false);
  const [newOthersSectionName, setNewOthersSectionName] = useState('');
  const [assigningSectionEntry, setAssigningSectionEntry] = useState<WorkSpaceEntryItem | null>(null);
  const [othersUndoStack, setOthersUndoStack] = useState<Array<{ sections: OthersSectionModel[]; assignments: Record<string, string> }>>([]);
  const [restoring, setRestoring] = useState<{ showedBefore: boolean } | null>(null);
  /** A folder that was just made, to be marked once the list holds it. */
  const madeFolder = useRef<{ connectionId: string; path: string } | null>(null);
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
        .map((entry) => ({ entry, name: entry.displayName, stage: entry.stage, progress: entry.progress, application: applicationOf(entry) }));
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
  /** In Project Work Space with one registered root folder, hide the redundant root row in both List and Gallery (§23). */
  const only = area === 'project' && !here && shownTree.roots.length === 1 && !tree.loose.length ? shownTree.roots[0] : undefined;
  const inside = here ?? only;
  useProvideHeaderSearch({ label: inside ? `Search in ${inside.displayName}` : 'Search files and folders', value: search, testId: 'ws-search', onChange: setSearch });
  const missing = Boolean(folderId && !here && entries.length > 0);
  /** Where a new folder goes: the open folder, or the one registered folder when there is only one. */
  const current = inside ?? (shownTree.roots.length === 1 ? shownTree.roots[0] : undefined);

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
    const parentId = newFolder?.parent?.inclusionId;
    if (parentId && inside?.id === parentId) list.push({ draft: true, depth: 0 });
    const walk = (node: FolderNode, depth: number) => {
      if (narrowed && !node.match) return;
      list.push({ folder: node, depth });
      if (tiles || !isFolderExpanded(node.key)) return;
      if (parentId === node.id) list.push({ draft: true, depth: depth + 1 });
      node.subfolders.forEach((sub) => walk(sub, depth + 1));
      for (const file of node.directFiles) list.push({ file, depth: depth + 1 });
    };
    folders.forEach((node) => walk(node, 0));
    for (const file of files) list.push({ file, depth: 0 });
    return list;
  }, [shownTree, inside, tiles, narrowed, filtered, needle, openKeys, allOpen, newFolder]);
  const rowIds = useMemo(() => rows.map((row) => ('draft' in row ? 'new-folder' : 'file' in row ? row.file.inclusionId : row.folder.id)), [rows]);
  const fileIds = useMemo(() => rows.flatMap((row) => ('file' in row ? [row.file.inclusionId] : [])), [rows]);
  const isFile = (id: string) => entryById.get(id)?.isDirectory === false;

  const [dragWidth, setDragWidth] = useState<{ id: string; width: number } | null>(null);
  const widthOf = (id: string, first: number) => (dragWidth?.id === id ? dragWidth.width : preferences.columnWidths[id] ?? first);
  const shows = (id: WorkSpaceMetadataColumn) => (id === 'storage' ? preferences.showStorage : !preferences.hiddenColumns.includes(id));
  const columnOrder = preferences.columnOrder ?? [];
  const placeOfColumn = (id: WorkSpaceMetadataColumn) => { const at = columnOrder.indexOf(id); return at < 0 ? columnOrder.length + COLUMNS.findIndex((col) => col.id === id) : at; };
  const shownColumns = COLUMNS.filter((col) => shows(col.id)).sort((a, b) => placeOfColumn(a.id) - placeOfColumn(b.id));
  const moveColumn = (id: string, to: number) => {
    const rest = shownColumns.map((col) => col.id).filter((col) => col !== id);
    rest.splice(to, 0, id as WorkSpaceMetadataColumn);
    onUpdatePreferences({ ...preferences, columnOrder: rest });
  };
  /** Deep folders stop moving to the right at half of the column, so every name stays readable. */
  const indent = (depth: number) => Math.min(depth * (phone ? 10 : 22), Math.round(widthOf('name', NAME_WIDTH) * 0.45));
  /** Free space goes to the name and the description, until a person sets a width. */
  const sized = (id: string) => dragWidth?.id === id || id in preferences.columnWidths;
  const gridTemplateColumns = `minmax(${widthOf('name', NAME_WIDTH)}px, 3fr) ${shownColumns.map((col) => (col.id === 'description' && !sized(col.id) ? `minmax(${col.width}px, 2fr)` : `${widthOf(col.id, col.width)}px`)).join(' ')} 72px`;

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
      // The files can arrive after the person already opened a menu or started to type. The mark is enough then.
      if (!document.activeElement?.closest('[role="menu"], [role="dialog"], input, textarea')) showRow.current(focusId);
    }, 60);
  }, [focusId, entries]);

  useEffect(() => {
    const made = madeFolder.current;
    const entry = made && entries.find((e) => e.isDirectory && e.connectionId === made.connectionId && cleanPath(e.relativePath) === made.path);
    if (!entry) return;
    madeFolder.current = null;
    if (!allOpen && !tiles) {
      const names = made!.path.split('/').slice(0, -1);
      saveOpen([...openKeys, `${entry.connectionId}::`, ...names.map((_, i) => `${entry.connectionId}::${names.slice(0, i + 1).join('/')}`)]);
    }
    setSelected([entry.inclusionId]);
    setLastClickedId(entry.inclusionId);
    window.setTimeout(() => showRow.current(entry.inclusionId), 80);
  }, [entries]);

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
    else setSelected((prev) => (prev.length === 1 && prev[0] === id ? [] : [id]));
    setLastClickedId(id);
  };
  const clearSelection = () => { setSelected([]); setSelecting(false); };
  useEffect(() => {
    if (selected.length === 0) return;
    const onOutside = (event: PointerEvent) => {
      const target = event.target instanceof Element ? event.target : null;
      if (!target || target.closest('[data-row], [role="menu"], [role="dialog"], [role="toolbar"], button, .ant-modal, .ant-dropdown, .cw-selection-bar, .cw-popover-menu')) return;
      clearSelection();
    };
    document.addEventListener('pointerdown', onOutside);
    return () => document.removeEventListener('pointerdown', onOutside);
  }, [selected.length]);
  const chooseAll = () => setSelected(fileIds.length ? fileIds : rowIds);
  const keys = useRowKeys((row, event) => {
    const id = row.dataset.row!;
    if (event.shiftKey) setSelected(rangeTo(id));
    else { setSelected([id]); setLastClickedId(id); }
  }, tiles);

  const rowHeight = useRowHeight();
  const grid = useTileColumns();
  const busyId = editingCell?.inclusionId ?? openDropdown?.inclusionId;
  const busyAt = busyId ? rowIds.indexOf(busyId) : -1;
  const list = useWindowRows(tiles ? 0 : rows.length, rowHeight, busyAt);
  const tileRows = useWindowRows(tiles ? (rows.length <= DRAW_ALL ? 1 : Math.ceil(rows.length / grid.columns)) : 0, TILE_HEIGHT + 4, tiles && busyAt >= 0 ? Math.floor(busyAt / grid.columns) : -1);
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
    if (tiles) tileRows.reach(Math.floor(at / grid.columns), go); else list.reach(at, go);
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
  const togglePins = async (files: WorkSpaceEntryItem[]) => {
    const pinned = files.every((file) => file.pinned);
    const failed = await eachFile(files.filter((file) => file.pinned === pinned), (file) => onTogglePin(file));
    setFailures(failed.length ? { total: files.length, list: failed } : null);
    if (failed.length < files.length) showToast(files.length === 1 ? `${files[0]!.displayName} ${pinned ? 'is no longer pinned' : 'is pinned'}` : `${files.length - failed.length} items ${pinned ? 'unpinned' : 'pinned'}`);
  };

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
    // Without its column there is nothing to open in the row.
    if (!shows(field)) onUpdatePreferences({ ...preferences, hiddenColumns: preferences.hiddenColumns.filter((column) => column !== field) });
    showRow.current(entry.inclusionId);
    window.setTimeout(() => {
      setStageEditMode(null);
      setOpenDropdown({ inclusionId: entry.inclusionId, field });
      window.setTimeout(() => document.querySelector<HTMLElement>('.cw-stage-picker [role="option"]')?.focus(), 40);
    }, 80);
  };
  /**
   * Smart New Folder destination resolution (§22):
   * 1. Explicit target from folder menu (`into`) -> use it.
   * 2. Single eligible reachable folder selected -> use selected folder directly.
   * 3. Multiple items selected or ambiguous file selection -> open location picker dialog.
   * 4. Currently browsing an open folder (or single registered Project root) -> use it.
   * 5. No resolvable destination (e.g. Global Workspace root / multiple roots / empty) -> open location picker dialog.
   */
  const startNewFolder = (into?: WorkSpaceEntryItem) => {
    let parent: WorkSpaceEntryItem | null = null;
    if (into) {
      parent = into;
    } else {
      const selectedEntries = selected.map((id) => entryById.get(id)).filter((e): e is WorkSpaceEntryItem => Boolean(e));
      if (selectedEntries.length === 1 && selectedEntries[0]!.isDirectory && isReachable(selectedEntries[0]!) && !selectedEntries[0]!.elsewhere) {
        parent = selectedEntries[0]!;
      } else if (selectedEntries.length === 0) {
        if (here?.folderEntry && isReachable(here) && !here.folderEntry.elsewhere) {
          parent = here.folderEntry;
        } else if (area === 'project' && current?.folderEntry && isReachable(current) && !current.folderEntry.elsewhere) {
          parent = current.folderEntry;
        }
      }
      // Multiple selected items or a file selected without unambiguous destination -> parent stays null -> opens NewFolderDialog (§22.6)
    }
    if (parent) {
      if (narrowed) { setSavedFilter({}); setSearch(''); onClearDashboardFilter(); }
      const key = `${parent.connectionId}::${cleanPath(parent.relativePath)}`;
      if (inside?.id !== parent.inclusionId) { if (tiles) onOpenFolder?.(parent.inclusionId); else if (!isFolderExpanded(key)) saveOpen([...openKeys, key]); }
    }
    setNewFolder({ parent });
  };
  const commitOthersSections = useCallback(
    (next: { sections: OthersSectionModel[]; assignments: Record<string, string> }, toastMsg?: string) => {
      if (!onUpdateOthersSections) return;
      const previous = { sections: [...othersSections], assignments: { ...othersSectionAssignments } };
      setOthersUndoStack((stack) => [...stack.slice(-19), previous]);
      onUpdateOthersSections(next);
      if (toastMsg) {
        showToast(toastMsg, () => {
          onUpdateOthersSections(previous);
        });
      }
    },
    [onUpdateOthersSections, othersSections, othersSectionAssignments]
  );

  // Universal Ctrl+Z / Cmd+Z undo for Others Section actions (§11, §12)
  useEffect(() => {
    if (area !== 'workspace' || !onUpdateOthersSections || !othersUndoStack.length) return;
    const onKey = (event: KeyboardEvent) => {
      const typing = event.target instanceof HTMLElement && (event.target.isContentEditable || event.target.matches('input, textarea, select') || event.target.closest('[role="dialog"]'));
      const mod = /Mac/.test(PLATFORM) ? event.metaKey && !event.ctrlKey : event.ctrlKey && !event.metaKey;
      if (event.defaultPrevented || typing || !mod || event.shiftKey || event.altKey || event.key.toLowerCase() !== 'z') return;
      event.preventDefault();
      const prev = othersUndoStack[othersUndoStack.length - 1];
      if (!prev) return;
      setOthersUndoStack((stack) => stack.slice(0, -1));
      onUpdateOthersSections(prev);
      showToast('Section change undone');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [area, onUpdateOthersSections, othersUndoStack]);

  /** The one menu of a file or folder, for right-click, ⋯ and the keyboard. Follows locked §16–§20 order and removals. */
  const buildEntryMenuItems = (entry: WorkSpaceEntryItem): MenuItem[] => {
    const items: MenuItem[] = [];
    const file = !entry.isDirectory;
    const canChangeThis = canChangeFiles && !entry.elsewhere;
    /** The registered folder itself: it is disconnected, not renamed or removed from inside. */
    const registeredFolder = entry.isDirectory && cleanPath(entry.relativePath) === '';
    const add = (group: string, id: string, label: string, icon: React.ReactNode, onSelect: () => void, more: Partial<MenuItem> = {}) => items.push({ group, id, label, icon, onSelect, ...more });

    // 1. Open — Enter
    if (file) add('open', 'open-file', 'Open', <FileTextOutlinedIcon size={14} />, () => openFile(entry), { hint: 'Enter' });
    else add('open', 'open-folder', 'Open', <FolderIcon size={14} />, () => onOpenFolder?.(entry.inclusionId), { hint: 'Enter' });
    // 2. Find related — immediately below Open
    if (file) {
      for (const tool of recordTools({ kind: 'file', id: entry.inclusionId, title: entry.displayName })) {
        add('open', tool.id, tool.label as string, <SearchIcon size={14} />, tool.onSelect!);
      }
    }
    // 3. File Details — Space
    add('open', 'details', file ? 'File Details' : 'Folder Details', <InfoIcon size={14} />, () => setDetailsId(entry.inclusionId), { hint: file ? 'Space' : undefined });

    // 4. Pin
    if (canPinEntry(entry)) add('pin', 'pin-toggle', entry.pinned ? 'Unpin' : 'Pin', entry.pinned ? <PinnedIcon size={14} /> : <PinIcon size={14} />, () => void togglePins([entry]));

    // 5. Copy Link
    if (onCopyLink) add('copy-link', 'copy-link', 'Copy Link', <LinkIcon size={14} />, () => onCopyLink(entry));

    // 6. Rename — F2
    if (canChangeThis && !registeredFolder) add('rename', 'rename', 'Rename', <EditIcon size={14} />, () => setRenaming(entry), { hint: 'F2' });
    if (entry.availability === 'identity_ambiguous' && canChangeThis) add('rename', 'locate-file', 'Find this file…', <LinkIcon size={14} />, () => void onLocateEntry(entry));

    // Inline Stage and Progress editing preserved in table rows; removed from context menu.

    // 8. Remove from Project / My Work — Del
    if (canEditWorkSpace && !isOffline) {
      if (registeredFolder) add('remove', 'disconnect-folder', 'Disconnect folder…', <DisconnectIcon size={14} />, () => setManageSourcesOpen(true), { danger: true });
      else if (file) add('remove', 'remove-ref', area === 'workspace' ? 'Remove from My Work' : 'Remove from Project', <DeleteIcon size={14} />, () => setRemovingEntry(entry), { deleteShortcut: true, danger: true });
    }

    // 9. Open Source Location (§19, §20)
    if (hasDesktopCompanion && !entry.elsewhere) add('location', 'show-in-folder', 'Open Source Location', <ExternalSquare size={14} />, () => void onShowInFolder(entry));

    // 10–11. Add to other Projects… / Add to Board (+ Others Section assignment)
    if (onAddToProjects && canEditWorkSpace && !isOffline) add('add', 'add-to-projects', area === 'workspace' ? 'Add to Projects…' : 'Add to other Projects…', <ProjectTileIcon size={14} />, () => onAddToProjects([entry]));
    if (onConvertToProject && canEditWorkSpace && !isOffline) add('add', 'convert-to-project', 'Convert to Project…', <PlusIcon size={14} />, () => onConvertToProject([entry]));
    if (area === 'workspace' && onUpdateOthersSections && othersSections.length > 0 && canEditWorkSpace) {
      add('add', 'move-to-section', 'Move to Group…', <SectionIcon size={14} />, () => setAssigningSectionEntry(entry));
    }
    if (!file && folderAccess && area === 'project' && effectiveAccess === 'full' && !isOffline) add('add', 'folder-access', 'Who can open this…', <LockIcon size={14} />, () => folderAccess.open(entry));
    if (onAddToBoard && !isOffline && orgLifecycle === 'active' && (!entry.syncState || entry.syncState === 'server_accepted')) add('add', 'add-to-board', 'Add to Board', <BoardsIcon size={14} />, () => onAddToBoard(entry));

    // 12–15. Move to… / Copy to… / Cut / Copy (+ folder New Folder / Paste)
    if (!file && canChangeThis) add('transfer', 'new-subfolder', 'New Folder', <PlusIcon size={14} />, () => startNewFolder(entry), { hint: NEW_FOLDER_KEY });
    if (canChangeThis && !registeredFolder) {
      add('transfer', 'move-to', 'Move to…', <MoveIcon size={14} />, () => setTransfer({ operation: 'move', files: [entry] }));
      add('transfer', 'copy-to', 'Copy to…', <CopyIcon size={14} />, () => setTransfer({ operation: 'copy', files: [entry] }));
      add('transfer', 'cut', 'Cut', <MoveIcon size={14} />, () => onSetClipboard('cut', entry), { clipboardShortcut: 'X' });
      add('transfer', 'copy-clip', 'Copy', <CopyIcon size={14} />, () => onSetClipboard('copy', entry), { clipboardShortcut: 'C' });
    }
    if (!file && canChangeThis && clipboardItem) add('transfer', 'paste', `Paste “${clipboardItem.displayName}”`, <CopyIcon size={14} />, () => void pasteInto(entry), { clipboardShortcut: 'V' });

    // 16. Hide for everyone
    if (canEditWorkSpace && !isOffline) {
      if ((area === 'project' || entry.hiddenFromSection) && (!registeredFolder || !hasDesktopCompanion)) {
        add('hide', 'toggle-hide', entry.hiddenFromSection ? 'Show again' : 'Hide for everyone', <HideIcon size={14} />, () => void setHidden([entry], !entry.hiddenFromSection));
      }
    }

    // 17. Delete from Storage…
    if (canDeleteStorage && canChangeThis && !registeredFolder) add('delete', 'delete-storage', 'Delete from Storage…', <DeleteIcon size={14} />, () => setDeleting(entry), { danger: true });

    const often = area === 'workspace' ? OFTEN : OFTEN_IN_PROJECT;
    const ofFolder = (id: string) => !file && (id === 'new-subfolder' || id === 'delete-storage');
    return items.map((item) => (ofFolder(item.id) || (often.has(item.id) && (item.id !== 'toggle-hide' || entry.hiddenFromSection)) ? item : { ...item, seldom: true }));
  };
  const removeEntry = async (entry: WorkSpaceEntryItem) => {
    setProblem(null);
    const failed = (cause: unknown) => (cause instanceof Error ? cause.message : 'The change could not be saved. Try again.');
    try {
      await onRemoveInclusion(entry);
    } catch (cause) {
      setProblem(failed(cause));
      return;
    }
    // The person may have left this page before Undo, so a failure shows in the message itself.
    showToast(`${entry.displayName} is no longer in ${area === 'workspace' ? 'My Work' : 'this Project'}. The file stays in your storage.`,
      () => onRestoreInclusion(entry).then(() => showToast(`${entry.displayName} is back`), (cause) => showToast(failed(cause))));
  };

  const textCell = (entry: WorkSpaceEntryItem, field: 'description' | 'referenceNumber', inDetails = false) => {
    const [name, id, empty] = field === 'description' ? ['Description', 'description', 'Add description'] : ['Reference number', 'ref', 'Add number'];
    const value = entry[field] ?? '';
    if (!canEditWorkSpace) return <span className="cw-ws-text" title={value || undefined} data-testid={`ws-cell-${id}-${entry.inclusionId}`}>{value}</span>;
    if (editingCell?.inclusionId === entry.inclusionId && editingCell.field === field && Boolean(editingCell.inDetails) === inDetails) {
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
            e.stopPropagation();
            const row = e.currentTarget.closest<HTMLElement>('[data-row], .cw-file-details');
            window.setTimeout(() => row?.focus());
          }} />
      );
    }
    return (
      <button type="button" className="cw-ws-text cw-ws-edit" data-empty={!value} title={value || undefined} aria-label={`${name} for ${entry.displayName}: ${value || 'not set'}. Edit`} data-testid={`ws-cell-${id}-${entry.inclusionId}`}
        onDoubleClick={(e) => e.stopPropagation()} onClick={(e) => { e.stopPropagation(); setEditingCell({ inclusionId: entry.inclusionId, field, value, inDetails }); }}>{value || empty}</button>
    );
  };

  /** Stage or Progress in File Details, to be changed there as well. */
  const choice = (entry: WorkSpaceEntryItem, field: 'stage' | 'progress', options: readonly string[]) => (!canEditWorkSpace ? entry[field] : (
    <Select size="small" variant="borderless" className="cw-details-choice" aria-label={`${field === 'stage' ? 'Stage' : 'Progress'} for ${entry.displayName}`} value={entry[field] ?? ''} popupMatchSelectWidth={false}
      getPopupContainer={(node) => node.parentElement!} options={[{ value: '', label: 'Not set' }, ...[...new Set([...options, ...(entry[field] ? [entry[field]!] : [])])].map((value) => ({ value, label: value }))]}
      onChange={(value: string) => void onUpdateMetadata(entry, { [field]: value || null })} />
  ));
  const pill = (field: 'stage' | 'progress', value: string | null) => value
    ? field === 'stage' ? <StatusPill tone="accent">{value}</StatusPill> : <ProgressMark value={value} />
    : <span className="cw-ws-unset">{canEditWorkSpace ? (field === 'stage' ? 'Set Stage' : 'Set Progress') : tiles ? (field === 'stage' ? 'No Stage' : 'No progress') : ''}</span>;
  const pickerCell = (entry: WorkSpaceEntryItem, field: 'stage' | 'progress') => {
    const value = entry[field];
    if (!canEditWorkSpace) return <span data-testid={`ws-${field}-pill-${entry.inclusionId}`}>{pill(field, value)}</span>;
    const isOpen = openDropdown?.inclusionId === entry.inclusionId && openDropdown.field === field;
    const name = field === 'stage' ? 'Stage' : 'Progress';
    return (
      <div style={{ position: 'relative' }} data-workspace-picker="true" onClick={(e) => e.stopPropagation()} onDoubleClick={(e) => e.stopPropagation()}>
        <AntButton type="text" size="small" id={`${field}-trigger-${entry.inclusionId}`} data-testid={`ws-${field}-pill-${entry.inclusionId}`} aria-label={value ? `${name} for ${entry.displayName}: ${value}` : `Set ${name} for ${entry.displayName}`} title={value ?? undefined} aria-haspopup="listbox" aria-expanded={isOpen}
          onClick={() => { setStageEditMode(null); setOpenDropdown(isOpen ? null : { inclusionId: entry.inclusionId, field }); }}>{pill(field, value)}<ChevronDown size={10} /></AntButton>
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
                      <div className="cw-stage-option cw-stage-option--muted" style={{ cursor: 'default' }}>There are no Stages yet. An Admin or Owner can add them.</div>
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

  const metaCell = (entry: WorkSpaceEntryItem, col: WorkSpaceMetadataColumn) => {
    if (col === 'stage' || col === 'progress') return pickerCell(entry, col);
    if (col === 'description') return textCell(entry, 'description');
    if (col === 'application') return <ApplicationBadge application={applicationOf(entry)} testId={`ws-cell-app-${entry.inclusionId}`} />;
    if (col === 'referenceNumber') return textCell(entry, 'referenceNumber');
    return <StorageProviderBadge kind={entry.providerKind} size={14} ready={isReachable(entry)} />;
  };
  const marks = (entry: { locked?: boolean; elsewhere?: boolean; hiddenFromSection: boolean; availability: WorkSpaceEntryItem['availability']; syncState?: string }) => (
    <>
      {entry.locked ? <LockMark /> : null}
      {entry.hiddenFromSection ? <StatusPill>Hidden</StatusPill> : null}
      {entry.elsewhere ? <StatusPill tone="neutral">{ELSEWHERE}</StatusPill> : availabilityLabel(entry.availability) ? <StatusPill tone="warning">{availabilityLabel(entry.availability)}</StatusPill> : null}
      {entry.syncState && entry.syncState !== 'server_accepted' ? <StatusPill tone="warning">Not sent yet</StatusPill> : null}
    </>
  );

  const rowTools = (entry: WorkSpaceEntryItem, label: string) => (
    <div role={tiles ? undefined : 'gridcell'} className="cw-ws-tools" onClick={(e) => e.stopPropagation()} onDoubleClick={(e) => e.stopPropagation()}>
      {canPinEntry(entry) ? <PinToggle pinned={Boolean(entry.pinned)} itemLabel={entry.displayName} testId={`ws-pin-btn-${entry.inclusionId}`} onToggle={() => togglePins([entry])} /> : null}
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
      if (isEditableContextTarget(e.target)) return;
      e.preventDefault();
      e.stopPropagation();
      setWorkspaceMenu(null);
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
    ...fileDrop.source(canChangeFiles && editingCell === null && !renaming && isReachable(entry), () => dragSelection(entry))
  });

  /** Is there something with this name in the same real folder? Storage on Windows and macOS does not tell capitals apart. */
  const isTaken = (connectionId: string, folder: string, name: string, except?: string) => {
    const path = [folder, name].filter(Boolean).join('/').toLowerCase();
    return entries.some((e) => e.inclusionId !== except && e.connectionId === connectionId && cleanPath(e.relativePath).toLowerCase() === path);
  };
  const nameEditor = (entry: WorkSpaceEntryItem) => {
    if (renaming?.inclusionId !== entry.inclusionId) return undefined;
    const path = cleanPath(entry.relativePath), folder = path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : '';
    return (
      <NameEditor label="New name" name={entry.displayName} folder={entry.isDirectory} isTaken={(name) => isTaken(entry.connectionId, folder, name, entry.inclusionId)}
        onSave={async (name) => {
          await onRenameEntry(entry, name);
          // What was open in the folder stays open under its new name.
          const [was, now] = [`${entry.connectionId}::${path}`, `${entry.connectionId}::${[folder, name].filter(Boolean).join('/')}`];
          if (entry.isDirectory && [...openKeys].some((key) => key === was || key.startsWith(`${was}/`))) saveOpen([...openKeys].map((key) => (key === was || key.startsWith(`${was}/`) ? now + key.slice(was.length) : key)));
        }}
        onDone={() => { setRenaming(null); window.setTimeout(() => document.querySelector<HTMLElement>(`[data-row="${CSS.escape(entry.inclusionId)}"]`)?.focus()); }} />
    );
  };
  /** The folder that is being made, in its place. It becomes a real folder with Enter. */
  const draftEditor = () => {
    const parent = placeOf(newFolder!.parent!);
    const taken = (name: string) => isTaken(parent.connectionId, parent.path, name);
    return <NameEditor label="Folder name" name={freeName(taken)} folder always isTaken={taken} onSave={(name) => makeFolder(parent, name)} onDone={() => setNewFolder(null)} />;
  };
  const renderDraft = (depth: number) => (tiles
    ? <ExplorerTile key="new-folder" id="new-folder" kind="folder" name="New Folder" nameEditor={draftEditor()} testId="ws-new-folder" selected={false} faded={false} icon={<FolderMark size={40} />} />
    : (
      <div key="new-folder" role="row" aria-level={depth + 1} className="cw-ws-folder" data-row="new-folder" data-testid="ws-new-folder">
        <div role="gridcell" className="cw-ws-name" style={{ '--cw-indent': `${indent(depth)}px`, paddingInlineStart: indent(depth) + 28 } as React.CSSProperties}><FolderMark />{draftEditor()}</div>
      </div>
    ));

  const renderFileRow = (entry: WorkSpaceEntryItem, depth: number) => (
    <div key={entry.inclusionId} className="cw-pinnable-row cw-ws-row" role="row" aria-level={depth + 1} aria-selected={selected.includes(entry.inclusionId)} data-row={entry.inclusionId} data-hidden-item={entry.hiddenFromSection || undefined}
      data-testid={`ws-file-row-${entry.inclusionId}`} style={{ gridTemplateColumns }} {...fileEvents(entry)}>
      <div role="gridcell" className="cw-ws-name" style={{ '--cw-indent': `${indent(depth)}px`, paddingInlineStart: indent(depth) + 28 } as React.CSSProperties}>
        <FileTypeIcon name={entry.displayName} />
        {nameEditor(entry) ?? <span title={entry.displayName}>{entry.displayName}</span>}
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
    <ExplorerTile key={entry.inclusionId} id={entry.inclusionId} kind="file" name={entry.displayName} nameEditor={nameEditor(entry)} testId={`ws-file-row-${entry.inclusionId}`} selected={selected.includes(entry.inclusionId)} faded={entry.hiddenFromSection}
      icon={<FileTypeIcon name={entry.displayName} size={36} />} note={narrowed ? whereIs(entry) : undefined} marks={marks(entry)} tools={rowTools(entry, `Actions for ${entry.displayName}`)}
      description={shows('description') && !narrowed ? textCell(entry, 'description') : undefined} stage={shows('stage') ? pickerCell(entry, 'stage') : undefined} progress={shows('progress') ? pickerCell(entry, 'progress') : undefined}
      storage={shows('storage') ? <StorageProviderBadge kind={entry.providerKind} size={13} ready={isReachable(entry)} /> : undefined} {...fileEvents(entry)} />
  );

  const moveBack = (file: WorkSpaceEntryItem, place: FilePlace) => onTransferFile('move', file, place, { collisionPolicy: 'keep_both' });
  const sayMoved = (files: WorkSpaceEntryItem[], folder: WorkSpaceEntryItem) => toastMoved(files, placeOf(folder), folderPlaces(entries, connections, (entry) => entry.sourceIdentityId), moveBack, onFilesChanged);
  const pasteInto = async (folder: WorkSpaceEntryItem) => {
    const cut = clipboardItem?.intent === 'cut' ? entries.find((entry) => entry.sourceIdentityId === clipboardItem.sourceIdentityId) : undefined;
    if ((await onPasteIntoFolder(folder)) && cut) sayMoved([cut], folder);
  };
  const fileDrop = useFileDrop<WorkSpaceEntryItem>((operation, file, folder) => onTransferFile(operation, file, placeOf(folder), { collisionPolicy: 'keep_both' }), setProblem, onFilesChanged, (files, folder) => sayMoved(files, folder));
  /** Dragging a selected file takes the whole selection. */
  const dragSelection = (entry: WorkSpaceEntryItem) => (selected.includes(entry.inclusionId) ? entries.filter((item) => selected.includes(item.inclusionId) && isReachable(item)) : [entry]);

  const countText = ({ counts: { files, folders } }: FolderNode) => (files + folders ? [files ? `${files} ${files === 1 ? 'file' : 'files'}` : '', folders ? `${folders} ${folders === 1 ? 'folder' : 'folders'}` : ''].filter(Boolean).join(', ') : 'Empty folder');
  const folderEvents = (node: FolderNode): React.HTMLAttributes<HTMLDivElement> => {
    const entry = node.folderEntry;
    return {
      ...(entry ? fileDrop.target(canChangeFiles && isReachable(node), entry) : {}),
      ...(entry && !entry.isFolderRoot ? fileDrop.source(canChangeFiles && !renaming && isReachable(node), () => [entry]) : {}),
      onClick: (e) => {
        if (phone) { if (tiles) openFolder(node); else toggleFolder(node.key); } else chooseRow(e, node.id);
      },
      onDoubleClick: () => { if (!phone) openFolder(node); },
      onContextMenu: (e) => {
        if (!entry || isEditableContextTarget(e.target)) return;
        e.preventDefault();
        e.stopPropagation();
        setWorkspaceMenu(null);
        if (!selected.includes(node.id)) setSelected([node.id]);
        setContextMenu({ id: entry.inclusionId, x: e.clientX, y: e.clientY });
      },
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
        <div role="gridcell" className="cw-ws-name" style={{ '--cw-indent': `${indent(depth)}px`, paddingInlineStart: indent(depth) } as React.CSSProperties}>
          <AntButton type="text" size="small" className="cw-fold" aria-label={`${expanded ? 'Collapse' : 'Expand'} ${node.displayName}`} disabled={narrowed} onClick={(e) => { e.stopPropagation(); toggleFolder(node.key); }} onDoubleClick={(e) => e.stopPropagation()}><ChevronIcon expanded={expanded} size={12} /></AntButton>
          <FolderMark />
          {(node.folderEntry && nameEditor(node.folderEntry)) ?? <span title={node.displayName}>{node.displayName}</span>}
          {preferences.hideFolderCounts ? null : <span data-testid={`ws-folder-counts-${node.key}`} style={{ color: 'var(--cw-text-secondary)', fontSize: 12, fontWeight: 400, marginInlineStart: 6, flexShrink: 0 }}>{countText(node)}</span>}
          {marks({ ...node, locked: node.folderEntry?.locked })}
        </div>
        <div role="gridcell" className="cw-ws-count" />
        {node.folderEntry ? rowTools(node.folderEntry, `Folder actions for ${node.displayName}`) : <div role="gridcell" className="cw-ws-tools" />}
      </div>
    );
  };
  const renderFolderTile = (node: FolderNode) => (
    <ExplorerTile key={node.key} id={node.id} kind="folder" name={node.displayName} nameEditor={node.folderEntry ? nameEditor(node.folderEntry) : undefined} testId={`ws-folder-tile-${node.id}`} selected={selected.includes(node.id)} faded={node.hiddenFromSection} icon={<FolderMark size={40} />}
      note={preferences.hideFolderCounts ? '' : countText(node)} marks={marks({ ...node, locked: node.folderEntry?.locked })} tools={node.folderEntry ? rowTools(node.folderEntry, `Folder actions for ${node.displayName}`) : undefined} {...folderEvents(node)} />
  );

  const places = useMemo(() => (transfer || newFolder ? folderPlaces(entries, connections, (entry) => entry.sourceIdentityId) : []), [transfer, newFolder, entries, connections]);
  const placeOf = (entry: WorkSpaceEntryItem): FilePlace => ({ connectionId: entry.connectionId, identityId: entry.sourceIdentityId, path: cleanPath(entry.relativePath), name: entry.displayName });
  const makeFolder = async (parent: FilePlace, name: string) => {
    const path = [parent.path, name].filter(Boolean).join('/');
    if (entries.some((e) => e.connectionId === parent.connectionId && cleanPath(e.relativePath).toLowerCase() === path.toLowerCase())) throw new Error(`“${name}” is already used in ${parent.name}. Choose another name.`);
    madeFolder.current = { connectionId: parent.connectionId, path };
    try {
      await onCreateFolder({ folderName: name, parentFolderIdentityId: parent.identityId, destinationConnectionId: parent.connectionId });
    } catch (cause) {
      madeFolder.current = null;
      throw cause;
    }
    showToast(`Folder “${name}” created in ${parent.name}`);
  };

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
  const newFolderReason = canChangeFiles ? null : !hasDesktopCompanion ? 'A browser cannot make folders in your storage. Use the desktop app.' : isOffline ? 'You are offline. Folders are made once your access can be checked again.' : 'You need Edit access to make folders here.';
  const newFolderKey = useRef<(() => void) | null>(null);
  newFolderKey.current = canChangeFiles && !newFolder ? () => startNewFolder() : null;
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const typing = event.target instanceof HTMLElement && (event.target.isContentEditable || event.target.matches('input, textarea, select') || event.target.closest('[role="dialog"]'));
      const modifier = /Mac/.test(PLATFORM) ? event.metaKey && !event.ctrlKey : event.ctrlKey && !event.metaKey;
      if (event.defaultPrevented || typing || !modifier || !event.shiftKey || event.altKey || event.key.toLowerCase() !== 'n' || !newFolderKey.current) return;
      event.preventDefault();
      newFolderKey.current();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  // The list scrolls by itself and ends above the floating AI button, so that button never lies on a file.
  const fitList = () => {
    const box = listBox.current;
    if (!box) return;
    // Below the Projects of All the page scrolls, and the list is as long as its files.
    if (page?.projects) { box.style.maxHeight = 'none'; return; }
    if (tiles || phone) { box.style.maxHeight = ''; return; }
    const room = window.innerHeight - box.getBoundingClientRect().top - window.scrollY - 88;
    // Three rows stay in view. In a short window the list gives way so only the list scrolls.
    box.style.maxHeight = `${Math.max(120, room)}px`;
    const over = document.documentElement.scrollHeight - window.innerHeight;
    if (over > 0 && room - over >= 120) box.style.maxHeight = `${room - over}px`;
  };
  const fit = useRef(fitList);
  fit.current = fitList;
  useLayoutEffect(() => fit.current());
  useEffect(() => {
    const again = () => fit.current();
    window.addEventListener('resize', again);
    return () => window.removeEventListener('resize', again);
  }, []);
  const hiddenEntries = entries.filter((entry) => entry.hiddenFromSection);
  const endRestoring = () => { if (!restoring?.showedBefore) onToggleIncludeHidden(false); setRestoring(null); };

  /** Primary + Add Files / Folders dropdown with Add Files / Folders and New Folder. */
  const primaryAddControl = canEditWorkSpace ? (
    <PopoverMenu
      triggerVariant="primary"
      triggerTestId="ws-add"
      triggerTitle="Add files, folders, or create a new folder"
      ariaLabel="Add files or folders"
      disabled={isOffline && !hasDesktopCompanion}
      align="start"
      menuWidth={220}
      triggerLabel={<span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>+ Add Files / Folders <ChevronDown size={12} /></span>}
      items={[
        {
          id: 'add-files-folders',
          group: 'add',
          label: 'Add Files / Folders',
          icon: <PlusIcon size={14} />,
          onSelect: () => setAddPopoverOpen(true)
        },
        {
          id: 'new-folder',
          group: 'add',
          label: 'New Folder',
          icon: <FolderIcon size={14} />,
          hint: NEW_FOLDER_KEY,
          disabled: !canChangeFiles,
          onSelect: () => startNewFolder()
        }
      ]}
    />
  ) : null;

  const addOthersSectionControl = area === 'workspace' && canEditWorkSpace && onUpdateOthersSections ? (
    <Tooltip title="Organise files and folders into a new Group">
      <Button
        data-testid="others-add-section-btn"
        onClick={() => { setNewOthersSectionName(''); setAddingOthersSection(true); }}
      >
        + New Group
      </Button>
    </Tooltip>
  ) : null;

  const newFolderControl = canEditWorkSpace ? (
    <Tooltip title={newFolderReason ?? 'Create a folder in the selected location'}>
      <span>
        <Button data-testid="ws-new-folder-btn" disabled={!canChangeFiles} onClick={() => startNewFolder()}>+ New Folder</Button>
      </span>
    </Tooltip>
  ) : null;

  const viewControl = (
    <ViewPanel
      ariaLabel={page?.projects ? 'Others View' : 'View'}
      tooltip={page?.projects ? 'Change Others layout, sorting and visible information' : 'Change layout, sorting and visible information'}
      testId="ws-view"
      count={chips.length}
    >{() => (<>
      <LayoutChoice value={preferences.viewMode} onChange={(viewMode) => onUpdatePreferences({ ...preferences, viewMode })} />
      <ViewChoice heading="Sort" value={preferences.sortBy} options={SORT_FIELDS.map((field) => ({ ...field, testId: `sort-${field.id}` }))} onChange={(by) => saveSort(by, preferences.sortDirection)} />
      <ViewChoice heading="Order" value={preferences.sortDirection} options={[{ id: 'asc', label: 'Ascending', testId: 'sort-asc' }, { id: 'desc', label: 'Descending', testId: 'sort-desc' }]} onChange={(direction) => saveSort(preferences.sortBy, direction)} />
      <ShowChoice
        heading="Show"
        options={[
          ...COLUMNS.map((col) => [col.id, col.label] as const),
          ['folderCounts', 'Number of Files & Folders'] as const,
          ...(canEditWorkSpace ? [['hiddenItems', 'Hidden items'] as const] : [])
        ]}
        shown={(id) => (id === 'folderCounts' ? !preferences.hideFolderCounts : id === 'hiddenItems' ? includeHidden : shows(id))}
        onToggle={(id, on) => {
          if (id === 'folderCounts') { onUpdatePreferences({ ...preferences, hideFolderCounts: !on }); return; }
          if (id === 'hiddenItems') { onToggleIncludeHidden(on); return; }
          onUpdatePreferences(id === 'storage' ? { ...preferences, showStorage: on } : { ...preferences, hiddenColumns: on ? preferences.hiddenColumns.filter((col) => col !== id) : [...preferences.hiddenColumns, id] });
        }}
      />
      {tiles || tree.keys.length === 0 ? null : <FoldChoice expanded={narrowed || allOpen} collapsed={narrowed || openKeys.has(foldedMark)} onExpand={() => saveOpen(tree.keys)} onCollapse={() => saveOpen([])} />}
      <div className="cw-view-group">
        <strong>Filters</strong>
        <ViewSelect label="Stage" value={activeFilter.stage ?? ''} onChange={(stage) => setFilter({ stage: stage || undefined })} options={[['', 'Any Stage'], ['__UNSET__', 'Not set'], ...approvedStages.map((s) => [s.label, s.label] as const)]} />
        <ViewSelect label="Progress" value={activeFilter.progress ?? ''} onChange={(progress) => setFilter({ progress: (progress || undefined) as WorkSpaceFilterState['progress'] })} options={[['', 'Any Progress'], ['__UNSET__', 'Not set'], ...PROGRESS_OPTIONS.map((p) => [p, p] as const)]} />
      </div>
    </>)}</ViewPanel>
  );

  const moreControl = (
    <PopoverMenu triggerLabel="⋯" triggerTestId="ws-more" menuWidth={270} ariaLabel={`More ${page?.projects ? 'Others' : areaName} actions`} items={[
      ...(page && desktopApp && canEditWorkSpace ? [{ id: 'add-on-desktop', group: 'add', label: 'Add files in the desktop app…', icon: <ExternalSquare size={14} />, onSelect: () => setAddingOnDesktop(true) }] : []),
      ...(hasDesktopCompanion ? [{ id: 'open-current', group: 'folder', label: 'Open Source Location', icon: <ExternalSquare size={14} />, disabled: !current?.folderEntry, onSelect: () => void onShowInFolder(current!.folderEntry!) }] : []),
      ...(area === 'workspace' && canEditWorkSpace && onUpdateOthersSections ? [{ id: 'manage-sections', group: 'sections', label: 'Manage Groups', icon: <SectionIcon size={14} />, testId: 'others-manage-sections', onSelect: () => setManagingOthersSections(true) }] : []),
      { id: 'manage-storage', group: 'storage', label: 'Manage Storage', icon: <StorageIcon size={14} />, onSelect: () => setManageSourcesOpen(true) }
    ]} />
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-3)' }} data-others-view-mode={tiles ? 'gallery' : 'list'}>
      <PageHead
        level={page ? 1 : 2}
        title={page?.title ?? areaName}
        about={page ? page.about : 'project_work_space'}
        toolsLabel={`${areaName} tools`}
        toolsTestId="ws-toolbar"
        secondaryToolsLabel={`${areaName} secondary tools`}
        secondaryToolsTestId="ws-secondary-toolbar"
        tools={page?.projects ? (page.primaryAction ?? null) : primaryAddControl}
        secondaryTools={page?.projects ? undefined : (
          <>
            {addOthersSectionControl}
            {viewControl}
            {moreControl}
          </>
        )}
      >
        {page?.switcher}
      </PageHead>
      {(() => {
        const filesBody = (
          <>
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

      <PartlyReadNote sources={connections} />
      {unreachable.length ? (
        <Alert type="warning" showIcon data-testid="ws-storage-warning" title={`${unreachable.map((conn) => `“${conn.displayName}”`).join(', ')} cannot be reached now`}
          description="The files are listed as they were last seen. They open again when this storage is back." action={onReload ? <Button onClick={onReload}>Try again</Button> : undefined} />
      ) : null}
      {fileDrop.dialog}
      {loading && !hasAnySources ? <LoadingRows label={`Loading ${areaName} files`} columns={2} /> : null}

      {notLoadedOffline && !hasAnySources ? (
        <ContextualState kind="unavailable" headingLevel={2} title="These files are not available offline yet" message={`Open ${area === 'workspace' ? 'My Work' : 'this Project'} once while you are connected. After that its folders and files are listed offline too.`} action={onReload ? <Button onClick={onReload}>Try again</Button> : undefined} />
      ) : null}
      {!loading && !hasAnySources && actionError ? <ContextualState kind="unavailable" headingLevel={2} title="The files could not be loaded" message="Nothing was changed. Check the connection and try again." action={onReload ? <Button onClick={onReload}>Try again</Button> : undefined} /> : null}

      {/* Never asks for storage by force, and never stands in for a load that failed */}
      {!loading && !hasAnySources && !(area === 'workspace' && othersSections.length > 0) && !actionError && !notLoadedOffline ? (
        folderElsewhere ? (
          <ContextualState kind="unavailable" headingLevel={2} title="The Project folder is not on this computer"
            message={`“${folderElsewhere.name}” was set up on another computer, and its files stay there. If you also have this folder here, choose it.`}
            action={canEditWorkSpace ? <Button variant="primary" data-testid="ws-choose-folder-here" onClick={folderElsewhere.onChoose}>Choose folder</Button> : undefined} />
        ) : canEditWorkSpace && !dismissedEmptyPrompt ? (
          <div
            data-testid="ws-empty-state"
            style={{
              padding: '16px 20px',
              border: '1px solid var(--cw-border-subtle)',
              borderRadius: 'var(--cw-radius-md)',
              background: 'var(--cw-bg-surface)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: '12px'
            }}
          >
            <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
              <strong style={{ fontSize: '14px', fontWeight: 600 }}>No files or folders yet</strong>
              <span style={{ fontSize: '12.5px', color: 'var(--cw-text-secondary)' }}>
                Add files or folders from your storage to get started.
              </span>
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
              <Button
                variant="primary"
                disabled={isOffline && !hasDesktopCompanion}
                onClick={() => (hasDesktopCompanion && !onAddFromWorkspace ? onAddFolder() : setAddPopoverOpen(true))}
              >
                + Add Files / Folders
              </Button>
            </div>
          </div>
        ) : (
          <ContextualState kind="empty" title={readOnlyProjectMessage(effectiveAccess, orgLifecycle, projectLifecycle)}
            message="The files of this Project show here once someone adds them." action={dismissedEmptyPrompt ? <Button onClick={() => setDismissedEmptyPrompt(false)}>Add files</Button> : undefined} />
        )
      ) : null}

      {area === 'workspace' && !inside && othersSections.length > 0 && onUpdateOthersSections ? (
        <OthersSectionsPanel
          sections={othersSections}
          assignments={othersSectionAssignments}
          canEdit={canEditWorkSpace}
          countSectionItems={(secId) =>
            entries.filter((e) => othersSectionAssignments[e.inclusionId] === secId).length
          }
          renderSectionItems={(secId) => {
            const assigned = entries.filter((e) => othersSectionAssignments[e.inclusionId] === secId);
            if (!assigned.length) return null;
            if (tiles) {
              return (
                <div className="cw-tile-grid" role="presentation">
                  {assigned.map((item) => {
                    const node = item.isDirectory ? tree.byId.get(item.inclusionId) : undefined;
                    return node ? renderFolderTile(node) : renderFileTile(item);
                  })}
                </div>
              );
            }
            return (
              <div className="cw-collapse-project-rows" role="presentation">
                {assigned.map((item) => {
                  const node = item.isDirectory ? tree.byId.get(item.inclusionId) : undefined;
                  return node ? renderFolderRow(node, 0) : renderFileRow(item, 0);
                })}
              </div>
            );
          }}
          onAddSubsection={(parentId, name) => {
            const res = createOthersSection(othersSections, name, parentId);
            if (res) commitOthersSections({ sections: res.sections, assignments: othersSectionAssignments }, `Subsection “${res.created.name}” created`);
          }}
          onRenameSection={(secId, nextName) => {
            const nextSections = othersSections.map((s) => (s.id === secId ? { ...s, name: nextName } : s));
            commitOthersSections({ sections: nextSections, assignments: othersSectionAssignments }, `Section renamed to “${nextName}”`);
          }}
          onMoveSection={(secId, delta) => {
            const nextSections = reorderOthersSibling(othersSections, secId, delta);
            commitOthersSections({ sections: nextSections, assignments: othersSectionAssignments });
          }}
          onRemoveSection={(secId) => {
            const target = othersSections.find((s) => s.id === secId);
            const res = removeOthersSectionSafely(othersSections, othersSectionAssignments, secId);
            commitOthersSections(res, target ? `Section “${target.name}” removed. Its files and folders remain intact.` : 'Section removed.');
          }}
        />
      ) : null}

      {hasAnySources ? (
        missing ? (
          <ContextualState kind="unavailable" headingLevel={2} title="This folder is not here any more" message="It was moved, renamed or hidden, or you can no longer open it." action={<Button onClick={() => onOpenFolder?.(null)}>Go to {areaName}</Button>} />
        ) : (
        <div className={tiles ? 'cw-tiles' : 'cw-ws-list'} role={tiles ? 'grid' : 'treegrid'} aria-multiselectable aria-rowcount={rows.length + (tiles ? 0 : 1)} aria-label={inside ? `${inside.displayName} files` : `${projectName} files`} style={{ '--cw-row': `${rowHeight}px`, '--cw-tile-height': `${TILE_HEIGHT}px`, '--cw-list-width': listWidth([widthOf('name', NAME_WIDTH), ...shownColumns.map((col) => widthOf(col.id, col.width))]) } as React.CSSProperties}
          onContextMenu={(e) => {
            if (isEditableContextTarget(e.target)) return;
            if (e.target instanceof Element && e.target.closest('[data-row], [role="columnheader"]')) return;
            e.preventDefault();
            setContextMenu(null);
            setWorkspaceMenu({ x: e.clientX, y: e.clientY });
          }}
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
              void pasteInto(pasteHere);
              return;
            }
            if (!event.defaultPrevented && (mac ? event.metaKey : event.ctrlKey) && !event.shiftKey && !event.altKey && event.key.toLowerCase() === 'f') { event.preventDefault(); focusHeaderSearch(); return; }
            keys.onKeyDown(event);
          }}>
          {tiles ? (
            <>
              <div ref={grid.ref} role="presentation" />
              <div ref={tileRows.ref} role="presentation" style={{ paddingTop: tileRows.before, paddingBottom: Math.max(0, tileRows.after) }}>
                <div className="cw-tile-grid" role="presentation" style={{ gridTemplateColumns: `repeat(${grid.columns}, minmax(0, 1fr))` }}>
                  {(rows.length <= DRAW_ALL ? rows : rows.slice(tileRows.start * grid.columns, tileRows.end * grid.columns)).map((row) => ('draft' in row ? renderDraft(0) : 'file' in row ? renderFileTile(row.file) : renderFolderTile(row.folder)))}
                </div>
              </div>
            </>
          ) : (
            <>
              <ColumnHeads testId="ws-column-header" template={gridTemplateColumns} sortBy={preferences.sortBy} direction={preferences.sortDirection} onSort={saveSort}
                columns={[{ id: 'name', label: 'Name', sort: 'name', width: widthOf('name', NAME_WIDTH) }, ...shownColumns.map((col) => ({ ...col, width: widthOf(col.id, col.width) }))]}
                onMove={moveColumn}
                onWidth={(id, width, done) => { setDragWidth(done ? null : { id, width }); if (done) onUpdatePreferences({ ...preferences, columnWidths: { ...preferences.columnWidths, [id]: width } }); }} />
              <div ref={list.ref} role="presentation" className="cw-ws-body" style={{ paddingTop: list.before, paddingBottom: Math.max(0, list.after) }}>
                {rows.slice(list.start, list.end).map((row) => ('draft' in row ? renderDraft(row.depth) : 'file' in row ? renderFileRow(row.file, row.depth) : renderFolderRow(row.folder, row.depth)))}
              </div>
            </>
          )}
          {!rows.length ? <p className="cw-ws-none">{narrowed ? <>Nothing here matches. <Button variant="ghost" onClick={clearFilters}>Clear search and filters</Button></> : 'This folder is empty.'}</p> : null}
        </div>
        )
      ) : null}
      {hasAnySources && !missing && !narrowed && canChangeFiles && rows.length > 0 && entries.every((entry) => entry.isFolderRoot) ? (
        <p className="cw-note" data-testid="ws-first-files">Nothing is in this folder yet. Choose Add, or put files into the folder on your computer. They show here.</p>
      ) : null}
          </>
        );
        if (!page?.projects) return filesBody;
        return (
          <div className="cw-mywork-all-layout" data-testid="mywork-all-layout">
            <div className="cw-mywork-all-projects">
              {page.projects}
            </div>
            <div className="cw-mywork-all-others">
              <div className="cw-mywork-section-head cw-mywork-others-head" data-testid="mywork-others-header">
                <div className="cw-mywork-section-title">
                  <h2 className="cw-mywork-others">Others</h2>
                </div>
                <div className="cw-mywork-section-tools" role="toolbar" aria-label="Others section tools" data-testid="mywork-others-tools">
                  {primaryAddControl}
                  {addOthersSectionControl}
                  {viewControl}
                  {moreControl}
                </div>
              </div>
              <div className="cw-mywork-all-others-body">
                {filesBody}
              </div>
            </div>
          </div>
        );
      })()}

      {chosen.length > 1 || (selecting && chosen.length) ? (
        <SelectionBar count={chosen.length} noun={noun} onClear={clearSelection}>
          {canEditWorkSpace && !isOffline ? (
            <>
              {onAddToProjects ? <Button variant="primary" onClick={() => onAddToProjects(chosen)}>{area === 'workspace' ? 'Add to Projects' : 'Add to other Projects'}</Button> : null}
              {onConvertToProject ? <Button onClick={() => onConvertToProject(chosen)}>Convert to Project</Button> : null}
              {area === 'project' || shows('stage') ? <PopoverMenu triggerLabel="Set Stage" disabled={chosenFolders} triggerTitle={chosenFolders ? 'A folder has no Stage. Choose files only.' : undefined} align="start" ariaLabel="Set Stage for the selected files" items={[...approvedStages.map((s) => ({ id: s.id, label: s.label, onSelect: () => void updateMany(chosen, { stage: s.label }) })), { id: 'none', label: 'Not set', onSelect: () => void updateMany(chosen, { stage: null }) }]} /> : null}
              {area === 'project' || shows('progress') ? <PopoverMenu triggerLabel="Set Progress" disabled={chosenFolders} triggerTitle={chosenFolders ? 'A folder has no Progress. Choose files only.' : undefined} align="start" ariaLabel="Set Progress for the selected files" items={[...PROGRESS_OPTIONS.map((p) => ({ id: p, label: p, onSelect: () => void updateMany(chosen, { progress: p }) })), { id: 'none', label: 'Not set', onSelect: () => void updateMany(chosen, { progress: null }) }]} /> : null}
            </>
          ) : null}
          {canChangeFiles ? (
            <>
              {(['move', 'copy'] as const).map((operation) => (
                <Button key={operation} disabled={!chosenReady} title={chosenReady ? undefined : 'Some of these files cannot be reached now.'} onClick={() => setTransfer({ operation, files: chosen })}>{operation === 'move' ? 'Move' : 'Copy'}</Button>
              ))}
            </>
          ) : null}
          {chosen.every(canPinEntry) ? <Button onClick={() => void togglePins(chosen)}>{chosen.every((entry) => entry.pinned) ? 'Unpin' : 'Pin'}</Button> : null}
          {canEditWorkSpace && !isOffline && (area === 'project' || chosen.every((e) => e.hiddenFromSection)) ? <PopoverMenu triggerLabel="More" align="start" ariaLabel="More actions for the selected files" items={[
            chosen.every((e) => e.hiddenFromSection) ? { id: 'show', label: 'Show again', onSelect: () => void setHidden(chosen, false) } : { id: 'hide', label: 'Hide for everyone', onSelect: () => void setHidden(chosen.filter((e) => !e.hiddenFromSection), true) }
          ]} /> : null}
        </SelectionBar>
      ) : null}

      <ContextMenu open={Boolean(menuEntry)} ariaLabel={`${areaName} item actions`} x={contextMenu?.x ?? 0} y={contextMenu?.y ?? 0} items={menuEntry ? buildEntryMenuItems(menuEntry) : []} onClose={() => setContextMenu(null)} />
      <ContextMenu
        open={Boolean(workspaceMenu)}
        ariaLabel={`${areaName} workspace actions`}
        x={workspaceMenu?.x ?? 0}
        y={workspaceMenu?.y ?? 0}
        onClose={() => setWorkspaceMenu(null)}
        items={[
          ...(canEditWorkSpace ? [{ id: 'ws-ctx-add', group: 'create', label: 'Add Files / Folders', onSelect: () => { setWorkspaceMenu(null); if (hasDesktopCompanion && !onAddFromWorkspace) onAddFolder(); else setAddPopoverOpen(true); } }] : []),
          ...(canEditWorkSpace && canChangeFiles ? [{ id: 'ws-ctx-new-folder', group: 'create', label: 'New Folder', hint: NEW_FOLDER_KEY, onSelect: () => { setWorkspaceMenu(null); startNewFolder(); } }] : []),
          ...(area === 'workspace' && canEditWorkSpace && onUpdateOthersSections ? [{ id: 'ws-ctx-new-group', group: 'create', label: 'New Group', onSelect: () => { setWorkspaceMenu(null); setNewOthersSectionName(''); setAddingOthersSection(true); } }] : []),
          ...(clipboardItem && pasteHere && canChangeFiles ? [{ id: 'ws-ctx-paste', group: 'clipboard', label: `Paste “${clipboardItem.displayName}”`, clipboardShortcut: 'V' as const, onSelect: () => { setWorkspaceMenu(null); void pasteInto(pasteHere); } }] : []),
          { id: 'ws-ctx-refresh', group: 'refresh', label: 'Refresh', hint: 'F5', onSelect: () => { setWorkspaceMenu(null); triggerUniversalRefresh(onReload); } }
        ]}
      />

      {details ? (
        <FileDetails testId="ws-details-popover" rowId={details.inclusionId} name={details.displayName} onClose={() => setDetailsId(null)}
          onStep={(by) => { const next = fileIds[fileIds.indexOf(details.inclusionId) + by]; if (next) { setDetailsId(next); setSelected([next]); setLastClickedId(next); if (!document.querySelector(`[data-row="${CSS.escape(next)}"]`)) list.reach(rowIds.indexOf(next)); } }}
          rows={[
            ...(details.isDirectory ? [] : [
              ['Description', canEditWorkSpace ? textCell(details, 'description', true) : details.description], ['Stage', choice(details, 'stage', approvedStages.map((s) => s.label))], ['Progress', choice(details, 'progress', PROGRESS_OPTIONS)],
              ['Reference number', canEditWorkSpace ? textCell(details, 'referenceNumber', true) : details.referenceNumber]
            ] as Array<readonly [string, React.ReactNode]>),
            ['File type', details.isDirectory ? 'Folder' : kindOf(details)], ...(details.isDirectory ? [] : [['File size', fileSizeText(details.fileSizeBytes)]] as Array<readonly [string, React.ReactNode]>),
            ['Modified date', details.lastModifiedAt ? formatDateTime(details.lastModifiedAt) : 'Not known'], ['Storage', <StorageProviderBadge kind={details.providerKind} size={14} ready={isReachable(details)} />],
            ['Path', details.storageLocationLabel ?? 'You cannot open this place'], ...(details.elsewhere || availabilityLabel(details.availability) ? [['Availability', details.elsewhere ? ELSEWHERE : availabilityLabel(details.availability)] as const] : []), ['Your access', area === 'workspace' ? 'Yours. Nobody else sees it here.' : { full: 'Full', edit: 'Can edit', view: 'Can view' }[effectiveAccess]]
          ]}
          preview={details.isDirectory ? undefined : <FilePreview key={details.inclusionId} name={details.displayName} read={onReadFile && isReachable(details) ? () => onReadFile(details) : undefined} />}
          actions={
            <>
              {onAddToProjects && canEditWorkSpace && !isOffline ? <Button onClick={() => { setDetailsId(null); onAddToProjects([details]); }}>{area === 'workspace' ? 'Add to Projects' : 'Add to other Projects'}</Button> : null}
              {onConvertToProject && canEditWorkSpace && !isOffline ? <Button onClick={() => { setDetailsId(null); onConvertToProject([details]); }}>Convert to Project</Button> : null}
              <Button variant="primary" onClick={() => { setDetailsId(null); if (details.isDirectory) onOpenFolder?.(details.inclusionId); else openFile(details); }}>{details.isDirectory ? 'Open Folder' : 'Open File'}</Button>
            </>
          } />
      ) : null}

      {addingOnDesktop && desktopApp ? <DesktopOnlyDialog title="Add files in the desktop app" app={desktopApp} onClose={() => setAddingOnDesktop(false)}
        text="A browser cannot reach the folders on your computer. Add them in the desktop app, and they show here too. Your files stay where they are." /> : null}
      <AddFilesPopover
        open={addPopoverOpen}
        onClose={() => setAddPopoverOpen(false)}
        storageOverview={storageOverview}
        hasDesktopCompanion={hasDesktopCompanion}
        isOffline={isOffline}
        desktopApp={desktopApp}
        onBrowse={onBrowseAdd}
        onAddFiles={onAddFiles}
        onAddFolder={onAddFolder}
        onAddFromStorage={onAddFromStorage}
        onAddFromWorkspace={onAddFromWorkspace}
        onManageStorage={onManageStorage}
      />
      {area === 'workspace' && canEditWorkSpace && onUpdateOthersSections ? (
        <ManageSectionsDialog
          open={managingOthersSections}
          onClose={() => setManagingOthersSections(false)}
          sections={othersSections.map((sec) => ({
            id: sec.id,
            name: sec.name,
            parentId: sec.parentId,
            sortOrder: sec.sortOrder,
            itemCount: Object.values(othersSectionAssignments).filter((id) => id === sec.id).length
          }))}
          maxDepth={3}
          itemNoun="files and folders"
          onCreateSection={(name, parentId) => {
            const res = createOthersSection(othersSections, name, parentId);
            if (res) commitOthersSections({ sections: res.sections, assignments: othersSectionAssignments }, `${parentId ? 'Subgroup' : 'Group'} “${res.created.name}” created.`);
          }}
          onRenameSection={(secId, nextName) => {
            const nextSections = othersSections.map((s) => (s.id === secId ? { ...s, name: nextName } : s));
            commitOthersSections({ sections: nextSections, assignments: othersSectionAssignments }, `Section renamed to “${nextName}”.`);
          }}
          onReorderSection={(secId, delta) => {
            const nextSections = reorderOthersSibling(othersSections, secId, delta);
            commitOthersSections({ sections: nextSections, assignments: othersSectionAssignments });
          }}
          onReparentSection={(secId, nextParentId) => {
            const siblings = othersSections.filter((s) => s.parentId === nextParentId && s.id !== secId);
            const maxOrder = siblings.reduce((m, s) => Math.max(m, s.sortOrder), -1);
            const nextSections = othersSections.map((s) => (s.id === secId ? { ...s, parentId: nextParentId, sortOrder: maxOrder + 1 } : s));
            commitOthersSections({ sections: nextSections, assignments: othersSectionAssignments }, 'Section moved.');
          }}
          onRemoveSection={(secId) => {
            const target = othersSections.find((s) => s.id === secId);
            const res = removeOthersSectionSafely(othersSections, othersSectionAssignments, secId);
            commitOthersSections(res, target ? `Section “${target.name}” removed. Its files and folders remain intact.` : 'Section removed.');
          }}
        />
      ) : null}

      <Dialog
        open={addingOthersSection}
        title="New Group"
        description="Organise files and folders inside Others without changing their physical storage."
        onClose={() => setAddingOthersSection(false)}
      >
        <form
          data-testid="others-add-section-dialog"
          style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-3)' }}
          onSubmit={(e) => {
            e.preventDefault();
            const res = createOthersSection(othersSections, newOthersSectionName, null);
            if (!res) return;
            commitOthersSections({ sections: res.sections, assignments: othersSectionAssignments }, `Section “${res.created.name}” created`);
            setAddingOthersSection(false);
          }}
        >
          <label className="cw-field">
            <span>Group name</span>
            <Input
              autoFocus
              aria-label="Group name"
              data-testid="others-section-name-input"
              maxLength={120}
              placeholder="e.g. References, Templates, Personal"
              value={newOthersSectionName}
              onChange={(e) => setNewOthersSectionName(e.target.value)}
            />
          </label>
          <div className="cw-dialog-actions">
            <Button type="button" onClick={() => setAddingOthersSection(false)}>Cancel</Button>
            <Button type="submit" variant="primary" data-testid="others-section-create-btn" disabled={!newOthersSectionName.trim()}>
              Create Section
            </Button>
          </div>
        </form>
      </Dialog>
      {assigningSectionEntry && onUpdateOthersSections ? (
        <AssignOthersSectionDialog
          open
          itemName={assigningSectionEntry.displayName}
          currentSectionId={othersSectionAssignments[assigningSectionEntry.inclusionId] ?? null}
          sections={othersSections}
          onAssign={(sectionId) => {
            const next = { ...othersSectionAssignments };
            if (sectionId) next[assigningSectionEntry.inclusionId] = sectionId;
            else delete next[assigningSectionEntry.inclusionId];
            commitOthersSections({ sections: othersSections, assignments: next }, sectionId ? `“${assigningSectionEntry.displayName}” moved to Section` : `“${assigningSectionEntry.displayName}” moved to Others root`);
          }}
          onClose={() => setAssigningSectionEntry(null)}
        />
      ) : null}
      {manageSourcesOpen ? (
        <SourcesDialog section={areaName} personal={area === 'workspace'} sources={connections} canEdit={canEditWorkSpace && !isOffline} canForget={() => canDeleteStorage} onClose={() => setManageSourcesOpen(false)}
          onDisconnect={(source) => onDisconnectConnection(source as WorkSpaceConnectionSummary)} onReconnect={(source) => onReconnectConnection(source as WorkSpaceConnectionSummary)}
          onForget={onForgetConnection ? (source) => onForgetConnection(source as WorkSpaceConnectionSummary) : undefined} />
      ) : null}
      <ConfirmDialog open={Boolean(restoring) && !loading} title={hiddenEntries.length ? `Show ${hiddenEntries.length === 1 ? '1 hidden item' : `${hiddenEntries.length} hidden items`} again?` : 'Nothing is hidden here'} confirmLabel={hiddenEntries.length ? 'Show again' : 'Close'}
        consequence={hiddenEntries.length ? hiddenEntries.slice(0, 8).map((entry) => entry.displayName).join(', ') + (hiddenEntries.length > 8 ? ` and ${hiddenEntries.length - 8} more` : '') : 'Every file and folder already shows.'}
        onCancel={endRestoring} onConfirm={() => { const back = hiddenEntries; if (back.length) void setHidden(back, false).finally(endRestoring); else endRestoring(); }} />
      <DeleteFileDialog file={deleting} onCancel={() => setDeleting(null)} onConfirm={async () => { const target = deleting!; await onDeleteFromStorage(target); setDeleting(null); }} />
      <ConfirmDialog
        open={Boolean(removingEntry)}
        title={removingEntry ? `Remove “${removingEntry.displayName}” from ${area === 'workspace' ? 'My Work' : 'this Project'}?` : 'Remove reference?'}
        consequence={`This removes the reference from ${area === 'workspace' ? 'My Work' : 'this Project'}. The original file in your storage will remain untouched.`}
        confirmLabel="Confirm"
        destructive
        onCancel={() => setRemovingEntry(null)}
        onConfirm={async () => {
          if (!removingEntry) return;
          const target = removingEntry;
          await removeEntry(target);
          setRemovingEntry(null);
        }}
      />
      {newFolder && !newFolder.parent ? (
        <NewFolderDialog
          places={places}
          sourcePathByConnection={new Map(connections.map((c) => [c.connectionId, { providerKind: c.providerKind, label: c.storageLocationLabel, displayName: c.displayName }]))}
          onCreate={makeFolder}
          onClose={() => setNewFolder(null)}
          onPickElsewhere={(name) => onCreateFolder({ folderName: name, pickNewRootPath: true })}
        />
      ) : null}
      {transfer ? (
        <TransferDialog operation={transfer.operation} files={transfer.files} places={places} onNewFolder={makeFolder} onMoveBack={moveBack} onMovedBack={onFilesChanged} onClose={() => setTransfer(null)}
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

/** "PDF Document", or "DWG" when only the ending of the name is known. */
const kindOf = (entry: WorkSpaceEntryItem) => { const app = applicationOf(entry); const type = fileTypeOf(entry.displayName); return app && app !== 'Other File' ? app : type || 'Not known'; };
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
  if (effectiveAccess === 'view') return 'No files yet';
  return 'No files yet';
}
