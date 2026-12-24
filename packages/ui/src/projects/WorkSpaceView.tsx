import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Button as AntButton, Checkbox, Input } from 'antd';
import { DEFAULT_WORK_SPACE_COLUMN_ORDER, detectApplicationFromFileName, filterWorkSpaceFiles, sortWorkSpaceFiles } from '@cwos/domain';
import { Button } from '../components/Button';
import { anchorPanelStart } from '../components/anchorPanel';
import { formatDateTime } from '../components/dateTime';
import { ChevronIcon, ChevronLeft, ChevronRight, FileIcon, FolderIcon, PlusIcon } from '../components/Icons';
import { StatusPill } from '../components/InputsAndPills';
import { LoadingRows } from '../components/Loading';
import { ContextMenu, contextMenuKeyboardAnchor, PopoverMenu, runContextActionShortcut, runSelectionShortcut, type MenuItem } from '../components/Overlays';
import { PinToggle } from '../components/PinToggle';
import { SelectionBar } from '../components/SelectionBar';
import { ContextualState } from '../components/StructureAndForms';
import { showToast } from '../components/Toast';
import { useFileDrop } from '../components/useFileDrop';
import { useNarrow } from '../components/useNarrow';
import { useRemembered } from '../components/useRemembered';
import { useRowKeys } from '../components/useRowKeys';
import { useTemporaryOverlay } from '../components/useTemporaryOverlay';
import { FilterChips, ViewHeading, ViewPanel, ViewSelect } from '../components/ViewPanel';
import {
  cleanPath, DeleteFileDialog, eachFile, FileDetails, FileProblems, folderPlaces, NewFolderDialog, OpenElsewhereDialog, RenameDialog, SourcesDialog, TransferDialog,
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
  /** A link that opens this file in the desktop app. Given only in a browser. */
  appLink?: (entry: WorkSpaceEntryItem) => string;
}

const PROGRESS_OPTIONS: readonly WorkSpaceProgressValue[] = [
  'Not Started',
  'In Progress',
  'Nearly Complete',
  'Complete'
];

const COLUMN_LABELS: Record<WorkSpaceMetadataColumn, string> = {
  description: 'Description',
  stage: 'Stage',
  progress: 'Progress',
  referenceNumber: 'Reference No.',
  application: 'Application'
};

const DEFAULT_WIDTHS: Record<string, number> = {
  name: 220,
  description: 210,
  stage: 150,
  progress: 140,
  referenceNumber: 120,
  application: 135
};

function progressTone(progress: WorkSpaceProgressValue | null): 'neutral' | 'accent' | 'warning' | 'success' {
  if (!progress || progress === 'Not Started') return 'neutral';
  if (progress === 'In Progress') return 'accent';
  if (progress === 'Nearly Complete') return 'warning';
  return 'success';
}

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
  key: string;
  connectionId: string;
  folderEntry: WorkSpaceEntryItem | null;
  displayName: string;
  depth: number;
  availability: WorkSpaceEntryItem['availability'];
  hiddenFromSection: boolean;
  directFiles: WorkSpaceEntryItem[];
  subfolders: FolderNode[];
}

export const WorkSpaceView: React.FC<WorkSpaceViewProps> = ({
  projectId, projectName, effectiveAccess, orgLifecycle, projectLifecycle, isOffline, hasDesktopCompanion, entries, connections, approvedStages, preferences, temporaryDashboardFilter, includeHidden, clipboardItem,
  loading, actionError, pendingConflict, onDismissError, onUpdatePreferences, onClearDashboardFilter, onToggleIncludeHidden, onAddFiles, onAddFolder, onCreateFolder, onOpenFile, onShowInFolder, onRenameEntry,
  onDeleteFromStorage, onSetClipboard, onPasteIntoFolder, onTransferFile, onFilesChanged, onSetVisibility, onRemoveInclusion, onTogglePin, onDisconnectConnection, onReconnectConnection, onDiscardConnectionMetadata,
  onLocateEntry, onUpdateMetadata, onUpdateMany, onResolveMetadataConflict, stageConfiguration, folderElsewhere, focusId, appLink
}) => {
  const canEditWorkSpace = (effectiveAccess === 'edit' || effectiveAccess === 'full') && orgLifecycle === 'active' && projectLifecycle === 'active';
  const canDeleteStorage = effectiveAccess === 'full' && orgLifecycle === 'active' && projectLifecycle === 'active';
  /** Real files can change only where the storage is, and only while the server can confirm access. */
  const canChangeFiles = canEditWorkSpace && !isOffline && hasDesktopCompanion;
  const phone = useNarrow();

  const [dismissedEmptyPrompt, setDismissedEmptyPrompt] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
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

  // Build hierarchical real folder structure + standalone top-level files
  const { standaloneFiles, rootFolders, flatVisibleFileIds, allFolderKeys } = useMemo(() => {
    const normalizeRel = cleanPath;
    const sortedColumnsFilterFn = (items: WorkSpaceEntryItem[]) => {
      const mapped = items.map((e) => ({
        ...e,
        name: e.displayName,
        application: e.detectedApplication
      }));
      const filtered = filterWorkSpaceFiles(mapped, activeFilter);
      return sortWorkSpaceFiles(filtered, preferences.sortBy);
    };

    const solo: WorkSpaceEntryItem[] = [];
    const folderNodesByKey = new Map<string, FolderNode>();

    // Index all connected folder roots first so even empty roots remain visible (§11)
    for (const conn of connections) {
      if (!conn.isFolderRoot) continue;
      if (conn.state === 'disconnected' && !includeHidden) continue;
      const rootEntry =
        entries.find(
          (e) =>
            e.connectionId === conn.connectionId &&
            e.isDirectory &&
            normalizeRel(e.relativePath) === ''
        ) ?? null;
      const rootKey = `${conn.connectionId}::`;
      folderNodesByKey.set(rootKey, {
        key: rootKey,
        connectionId: conn.connectionId,
        folderEntry: rootEntry,
        displayName: rootEntry?.displayName ?? conn.displayName,
        depth: 0,
        availability: rootEntry?.availability ?? (conn.state === 'connected' ? 'available' : 'temporarily_unavailable'),
        hiddenFromSection: rootEntry?.hiddenFromSection ?? false,
        directFiles: [],
        subfolders: []
      });
    }

    // Create subfolder nodes for all directory entries
    for (const e of entries) {
      if (!e.isDirectory) continue;
      const rel = normalizeRel(e.relativePath);
      const key = `${e.connectionId}::${rel}`;
      if (!folderNodesByKey.has(key)) {
        folderNodesByKey.set(key, {
          key,
          connectionId: e.connectionId,
          folderEntry: e,
          displayName: e.displayName,
          depth: rel ? rel.split('/').length : 0,
          availability: e.availability,
          hiddenFromSection: e.hiddenFromSection,
          directFiles: [],
          subfolders: []
        });
      }
    }

    // Wire subfolders under parent folders
    const topFolders: FolderNode[] = [];
    for (const node of folderNodesByKey.values()) {
      const rel = node.folderEntry ? normalizeRel(node.folderEntry.relativePath) : '';
      if (rel === '') {
        topFolders.push(node);
      } else {
        const lastSlash = rel.lastIndexOf('/');
        const parentRel = lastSlash > 0 ? rel.slice(0, lastSlash) : '';
        const parentNode = folderNodesByKey.get(`${node.connectionId}::${parentRel}`);
        if (parentNode && parentNode !== node) {
          node.depth = parentNode.depth + 1;
          parentNode.subfolders.push(node);
        } else {
          node.depth = 0;
          topFolders.push(node);
        }
      }
    }

    // Distribute non-directory files into their real parent folder or top-level standalone row
    for (const e of entries) {
      if (e.isDirectory) continue;
      const rel = normalizeRel(e.relativePath);
      const parentRel = e.parentRelativePath
        ? normalizeRel(e.parentRelativePath)
        : rel.includes('/')
          ? rel.slice(0, rel.lastIndexOf('/'))
          : '';
      const targetFolderKey = `${e.connectionId}::${parentRel}`;
      const conn = connections.find((c) => c.connectionId === e.connectionId);
      const belongsToFolder = conn?.isFolderRoot || parentRel.length > 0;
      const folderNode = belongsToFolder ? folderNodesByKey.get(targetFolderKey) : undefined;
      if (folderNode) {
        folderNode.directFiles.push(e);
      } else {
        solo.push(e);
      }
    }

    // Apply file sorting/filtering inside every folder & sort real folders A-Z (§11, §19)
    const finalizedIds: string[] = [];
    const sortedSolo = sortedColumnsFilterFn(solo);
    for (const f of sortedSolo) finalizedIds.push(f.inclusionId);

    const finalizeNode = (node: FolderNode) => {
      node.directFiles = sortedColumnsFilterFn(node.directFiles);
      node.subfolders.sort((a, b) =>
        a.displayName.localeCompare(b.displayName, undefined, { sensitivity: 'base' })
      );
      if (!filtered && preferences.expandedFolderKeys.length && !preferences.expandedFolderKeys.includes(node.key)) return;
      for (const f of node.directFiles) finalizedIds.push(f.inclusionId);
      for (const sub of node.subfolders) finalizeNode(sub);
    };

    topFolders.sort((a, b) =>
      a.displayName.localeCompare(b.displayName, undefined, { sensitivity: 'base' })
    );
    for (const root of topFolders) finalizeNode(root);

    return {
      standaloneFiles: sortedSolo,
      rootFolders: topFolders,
      flatVisibleFileIds: finalizedIds,
      allFolderKeys: [...folderNodesByKey.keys()]
    };
  }, [entries, connections, activeFilter, filtered, preferences.sortBy, preferences.expandedFolderKeys, includeHidden]);

  const orderedMetaCols = useMemo<WorkSpaceMetadataColumn[]>(() => {
    const valid = preferences.columnOrder.filter((c): c is WorkSpaceMetadataColumn =>
      (DEFAULT_WORK_SPACE_COLUMN_ORDER as readonly string[]).includes(c)
    );
    for (const col of DEFAULT_WORK_SPACE_COLUMN_ORDER) {
      if (!valid.includes(col)) valid.push(col);
    }
    return valid;
  }, [preferences.columnOrder]);

  const gridTemplateColumns = useMemo(() => {
    const nameW = preferences.columnWidths.name ?? DEFAULT_WIDTHS.name;
    const cols = orderedMetaCols.map(
      (col) => `minmax(96px, ${preferences.columnWidths[col] ?? DEFAULT_WIDTHS[col] ?? 140}px)`
    );
    return `minmax(180px, ${nameW}px) ${cols.join(' ')} 72px`;
  }, [orderedMetaCols, preferences.columnWidths]);

  const distinctApplications = useMemo(() => {
    const set = new Set<string>();
    for (const e of entries) {
      if (!e.isDirectory) {
        set.add(e.detectedApplication || detectApplicationFromFileName(e.displayName).detectedApplication);
      }
    }
    return Array.from(set).sort();
  }, [entries]);

  // A filter shows every folder that has a match, whatever is folded.
  const isFolderExpanded = (folderKey: string) =>
    filtered || preferences.expandedFolderKeys.length === 0 || preferences.expandedFolderKeys.includes(folderKey);

  const toggleFolder = (folderKey: string) => {
    const open = new Set(preferences.expandedFolderKeys.length === 0 ? allFolderKeys : preferences.expandedFolderKeys);
    if (!open.delete(folderKey)) open.add(folderKey);
    // Not empty when everything is folded, because an empty list means the first visit, with all folders open.
    onUpdatePreferences({ ...preferences, expandedFolderKeys: open.size > 0 ? [...open] : ['__ALL_COLLAPSED__'] });
  };

  // The file from the address: open its folders, mark it and bring it into view, once.
  const shown = useRef<string | null>(null);
  useEffect(() => {
    if (!focusId || shown.current === focusId) return;
    const entry = entries.find((e) => e.inclusionId === focusId);
    if (!entry) return;
    shown.current = focusId;
    if (preferences.expandedFolderKeys.length) {
      const keys = [`${entry.connectionId}::`];
      const parts = cleanPath(entry.relativePath).split('/').slice(0, entry.isDirectory ? undefined : -1);
      parts.forEach((_, i) => keys.push(`${entry.connectionId}::${parts.slice(0, i + 1).join('/')}`));
      onUpdatePreferences({ ...preferences, expandedFolderKeys: [...new Set([...preferences.expandedFolderKeys, ...keys])] });
    }
    setSelected([focusId]);
    setLastClickedId(focusId);
    window.setTimeout(() => {
      const row = document.querySelector<HTMLElement>(`[data-row="${CSS.escape(focusId)}"]`);
      row?.scrollIntoView({ block: 'center' });
      row?.focus({ preventScroll: true });
    }, 60);
  }, [focusId, entries]);

  const moveColumn = (col: WorkSpaceMetadataColumn, dir: -1 | 1) => {
    const idx = orderedMetaCols.indexOf(col);
    const nextIdx = idx + dir;
    if (nextIdx < 0 || nextIdx >= orderedMetaCols.length) return;
    const copy = [...orderedMetaCols];
    [copy[idx], copy[nextIdx]] = [copy[nextIdx]!, copy[idx]!];
    onUpdatePreferences({ ...preferences, columnOrder: copy });
  };

  const adjustColumnWidth = (col: string, delta: number) => {
    const cur = preferences.columnWidths[col] ?? DEFAULT_WIDTHS[col] ?? 140;
    const next = Math.max(96, Math.min(520, cur + delta));
    onUpdatePreferences({
      ...preferences,
      columnWidths: { ...preferences.columnWidths, [col]: next }
    });
  };

  const rangeTo = (id: string) => {
    const [a, b] = [flatVisibleFileIds.indexOf(lastClickedId ?? ''), flatVisibleFileIds.indexOf(id)];
    return a < 0 || b < 0 ? [id] : flatVisibleFileIds.slice(Math.min(a, b), Math.max(a, b) + 1);
  };
  const chooseRow = (event: { shiftKey: boolean; ctrlKey: boolean; metaKey: boolean }, id: string) => {
    if (event.shiftKey && lastClickedId) { setSelected(rangeTo(id)); return; }
    if (event.ctrlKey || event.metaKey || selecting) setSelected((prev) => (prev.includes(id) ? prev.filter((other) => other !== id) : [...prev, id]));
    else setSelected([id]);
    setLastClickedId(id);
  };
  const clearSelection = () => { setSelected([]); setSelecting(false); };
  const keys = useRowKeys((row, event) => {
    const id = row.dataset.row!;
    if (!flatVisibleFileIds.includes(id)) { if (!event.shiftKey) setSelected([]); return; }
    if (event.shiftKey) setSelected(rangeTo(id));
    else { setSelected([id]); setLastClickedId(id); }
  });

  /** Shows a problem in the page and never as a success. */
  const attempt = async (work: () => Promise<unknown>) => {
    setProblem(null);
    setFailures(null);
    try { await work(); return true; } catch (cause) { setProblem(cause instanceof Error ? cause.message : 'That did not work. Try again.'); return false; }
  };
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

  const buildEntryMenuItems = (entry: WorkSpaceEntryItem): MenuItem[] => {
    const items: MenuItem[] = [];
    if (!entry.isDirectory) {
      items.push({ id: 'open-file', label: 'Open File', onSelect: () => openFile(entry) });
      items.push({ id: 'details', label: 'Details', onSelect: () => setDetailsId(entry.inclusionId) });
      if (canEditWorkSpace) items.push({ id: 'select', label: 'Select', onSelect: () => { setSelecting(true); setSelected((prev) => [...new Set([...prev, entry.inclusionId])]); setLastClickedId(entry.inclusionId); } });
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
    if (hasDesktopCompanion) items.push({ id: 'show-in-folder', label: 'Show in Folder', onSelect: () => void onShowInFolder(entry) });
    if (canEditWorkSpace && !isOffline) {
      items.push({ id: 'toggle-hide', label: entry.hiddenFromSection ? 'Show in Work Space' : 'Hide from Work Space', onSelect: () => void setHidden([entry], !entry.hiddenFromSection) });
      if (!entry.isFolderRoot && !entry.isDirectory) items.push({ id: 'remove-ref', label: 'Remove from Work Space', deleteShortcut: true, onSelect: () => void onRemoveInclusion(entry) });
    }
    if (canDeleteStorage && canChangeFiles) items.push({ id: 'delete-storage', label: 'Delete from Storage…', danger: true, onSelect: () => setDeleting(entry) });
    return items;
  };

  const headerRow = (
    <div role="row" className="cw-ws-row cw-ws-head" data-testid="ws-column-header" style={{ gridTemplateColumns }}>
      <div role="columnheader">Name</div>
      {orderedMetaCols.map((col, idx) => (
        <div key={col} role="columnheader" data-col={col} data-testid={`ws-colheader-${col}`}>
          <span>{COLUMN_LABELS[col]}</span>
          <span className="cw-column-tools">
            {idx > 0 ? <AntButton type="text" size="small" title="Move left" aria-label={`Move ${COLUMN_LABELS[col]} column left`} onClick={() => moveColumn(col, -1)}><ChevronLeft size={12} /></AntButton> : null}
            {idx < orderedMetaCols.length - 1 ? <AntButton type="text" size="small" title="Move right" aria-label={`Move ${COLUMN_LABELS[col]} column right`} onClick={() => moveColumn(col, 1)}><ChevronRight size={12} /></AntButton> : null}
            <AntButton type="text" size="small" title="Wider" aria-label={`Widen ${COLUMN_LABELS[col]} column`} onClick={() => adjustColumnWidth(col, 24)}><PlusIcon size={12} /></AntButton>
          </span>
        </div>
      ))}
      <div role="columnheader"><span className="cw-sr-only">Actions</span></div>
    </div>
  );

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
    ? <StatusPill tone={field === 'stage' ? 'accent' : progressTone(value as WorkSpaceProgressValue)}>{value}</StatusPill>
    : <span className="cw-ws-unset">{canEditWorkSpace ? 'Not set' : ''}</span>;
  const pickerCell = (entry: WorkSpaceEntryItem, field: 'stage' | 'progress') => {
    const value = entry[field];
    if (!canEditWorkSpace) return pill(field, value);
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

  const metaCell = (entry: WorkSpaceEntryItem, col: WorkSpaceMetadataColumn) => {
    if (col === 'stage' || col === 'progress') return pickerCell(entry, col);
    if (col === 'description' || col === 'referenceNumber') return textCell(entry, col);
    return <span className="cw-ws-text" title="Taken from the file name">{applicationOf(entry)}</span>;
  };

  const rowTools = (entry: WorkSpaceEntryItem, label: string) => (
    <div role="gridcell" className="cw-ws-tools" onClick={(e) => e.stopPropagation()} onDoubleClick={(e) => e.stopPropagation()}>
      {canPinEntry(entry) ? <PinToggle pinned={Boolean(entry.pinned)} itemLabel={entry.displayName} visibility="reveal" testId={`ws-pin-btn-${entry.inclusionId}`} onToggle={() => onTogglePin(entry)} /> : null}
      <PopoverMenu triggerLabel="⋯" inRow ariaLabel={label} items={buildEntryMenuItems(entry)} />
    </div>
  );

  const renderFileRow = (entry: WorkSpaceEntryItem, depth: number) => {
    const isSelected = selected.includes(entry.inclusionId);
    const state = availabilityLabel(entry.availability);
    return (
      <div key={entry.inclusionId} className="cw-pinnable-row cw-virtual-row cw-ws-row" role="row" aria-level={depth + 1} aria-selected={isSelected} data-row={entry.inclusionId} data-hidden-item={entry.hiddenFromSection || undefined}
        data-testid={`ws-file-row-${entry.inclusionId}`} style={{ gridTemplateColumns }}
        onClick={(e) => {
          // On a phone there is no double click: a tap shows the details, with Open in them.
          if (phone && !selecting) setDetailsId(entry.inclusionId); else chooseRow(e, entry.inclusionId);
        }}
        onDoubleClick={() => openFile(entry)}
        onKeyDown={(e) => {
          if (e.target !== e.currentTarget) return;
          if (runSelectionShortcut(e, () => setSelected(flatVisibleFileIds), clearSelection)) return;
          if (runContextActionShortcut(e, () => buildEntryMenuItems(entry), selected.length <= 1)) return;
          const anchor = contextMenuKeyboardAnchor(e);
          if (anchor) { setContextMenu({ ...anchor, id: entry.inclusionId }); return; }
          if (e.key === 'Enter') { e.preventDefault(); openFile(entry); }
          else if (e.key === ' ') {
            e.preventDefault();
            if (e.ctrlKey || e.metaKey) chooseRow(e, entry.inclusionId); else setDetailsId(entry.inclusionId);
          }
        }}
        onContextMenu={(e) => {
          e.preventDefault();
          if (!isSelected) setSelected([entry.inclusionId]);
          setContextMenu({ id: entry.inclusionId, x: e.clientX, y: e.clientY });
        }}
        onTouchStart={(event) => {
          cancelLongPress();
          if (event.touches.length !== 1 || (event.target instanceof Element && event.target.closest('button, input, select, textarea, a'))) return;
          longPressTimerRef.current = window.setTimeout(() => {
            longPressTimerRef.current = null;
            setSelecting(true);
            setSelected((prev) => [...new Set([...prev, entry.inclusionId])]);
          }, 500);
        }}
        onTouchMove={cancelLongPress} onTouchEnd={cancelLongPress} onTouchCancel={cancelLongPress}
        {...fileDrop.source(canChangeFiles && editingCell === null && entry.availability === 'available', () => dragSelection(entry))}>
        <div role="gridcell" className="cw-ws-name" style={{ paddingInlineStart: depth * 20 + 26 }}>
          <FileIcon size={14} />
          <span title={entry.displayName}>{entry.displayName}</span>
          {entry.hiddenFromSection ? <StatusPill>Hidden</StatusPill> : null}
          {state ? <StatusPill tone="warning">{state}</StatusPill> : null}
          {entry.syncState && entry.syncState !== 'server_accepted' ? <StatusPill tone="warning">Waiting to sync</StatusPill> : null}
        </div>
        {orderedMetaCols.map((col) => <div key={col} role="gridcell" data-col={col}>{metaCell(entry, col)}</div>)}
        {rowTools(entry, `Actions for ${entry.displayName}`)}
      </div>
    );
  };

  const fileDrop = useFileDrop<WorkSpaceEntryItem>((operation, file, folder) => onTransferFile(operation, file, placeOf(folder), { collisionPolicy: 'keep_both' }), setProblem, onFilesChanged);
  /** Dragging a selected file takes the whole selection. */
  const dragSelection = (entry: WorkSpaceEntryItem) => (selected.includes(entry.inclusionId) ? entries.filter((item) => selected.includes(item.inclusionId) && item.availability === 'available') : [entry]);

  const hasMatch = (node: FolderNode): boolean => node.directFiles.length > 0 || node.subfolders.some(hasMatch);
  const renderFolder = (node: FolderNode): React.ReactNode => {
    if (filtered && !hasMatch(node)) return null;
    const expanded = isFolderExpanded(node.key);
    const state = availabilityLabel(node.availability);
    const entry = node.folderEntry;
    const [files, folders] = [node.directFiles.length, node.subfolders.length];
    return (
      <React.Fragment key={node.key}>
        <div role="row" aria-level={node.depth + 1} aria-expanded={expanded} className="cw-pinnable-row cw-ws-folder" data-row={node.key} data-hidden-item={node.hiddenFromSection || undefined} data-testid={`ws-folder-heading-${node.key}`}
          {...(entry ? fileDrop.target(canChangeFiles && node.availability === 'available', entry) : {})}
          {...(entry && !entry.isFolderRoot ? fileDrop.source(canChangeFiles && node.availability === 'available', () => [entry]) : {})}
          onClick={() => toggleFolder(node.key)}
          onContextMenu={(e) => { if (!entry) return; e.preventDefault(); setContextMenu({ id: entry.inclusionId, x: e.clientX, y: e.clientY }); }}
          onKeyDown={(e) => {
            if (e.target !== e.currentTarget) return;
            if (entry && runContextActionShortcut(e, () => buildEntryMenuItems(entry), true)) return;
            const anchor = entry ? contextMenuKeyboardAnchor(e) : null;
            if (anchor) setContextMenu({ ...anchor, id: entry!.inclusionId });
            else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggleFolder(node.key); }
          }}>
          <div role="gridcell" className="cw-ws-name" style={{ paddingInlineStart: node.depth * 20 + 6 }}>
            <ChevronIcon expanded={expanded} size={12} />
            <FolderIcon size={15} />
            <span title={node.displayName}>{node.displayName}</span>
            {node.hiddenFromSection ? <StatusPill>Hidden</StatusPill> : null}
            {state ? <StatusPill tone="warning">{state}</StatusPill> : null}
          </div>
          <div role="gridcell" className="cw-ws-count" data-testid={`ws-folder-counts-${node.key}`}>
            {preferences.showFolderCounts ? (files + folders ? [files ? `${files} ${files === 1 ? 'file' : 'files'}` : '', folders ? `${folders} ${folders === 1 ? 'folder' : 'folders'}` : ''].filter(Boolean).join(', ') : 'Empty folder') : null}
          </div>
          {entry ? rowTools(entry, `Folder actions for ${node.displayName}`) : null}
        </div>
        {expanded ? (
          <>
            {node.subfolders.map(renderFolder)}
            {node.directFiles.map((file) => renderFileRow(file, node.depth + 1))}
          </>
        ) : null}
      </React.Fragment>
    );
  };

  const applicationOf = (entry: WorkSpaceEntryItem) => entry.detectedApplication || detectApplicationFromFileName(entry.displayName).detectedApplication;
  const places = useMemo(() => (transfer || newFolder ? folderPlaces(entries, connections, (entry) => entry.sourceIdentityId) : []), [transfer, newFolder, entries, connections]);
  const placeOf = (entry: WorkSpaceEntryItem): FilePlace => ({ connectionId: entry.connectionId, identityId: entry.sourceIdentityId, path: cleanPath(entry.relativePath), name: entry.displayName });
  const makeFolder = (parent: FilePlace, name: string) => onCreateFolder({ folderName: name, parentFolderIdentityId: parent.identityId, destinationConnectionId: parent.connectionId });

  const byId = (id: string | null | undefined) => (id ? entries.find((entry) => entry.inclusionId === id) : undefined);
  const chosen = selected.map(byId).filter((entry): entry is WorkSpaceEntryItem => Boolean(entry) && flatVisibleFileIds.includes(entry!.inclusionId));
  const menuEntry = byId(contextMenu?.id);
  const details = byId(detailsId);
  const hasAnySources = connections.length > 0 || entries.length > 0;
  const chosenReady = chosen.every((entry) => entry.availability === 'available');
  const chips = ([['stage', 'Stage'], ['progress', 'Progress'], ['application', 'Application']] as const).flatMap(([field, name]) =>
    (activeFilter[field] ? [{ id: field, label: `${name}: ${activeFilter[field] === '__UNSET__' ? 'Not set' : activeFilter[field]}`, onRemove: () => setFilter({ [field]: undefined }) }] : []));
  const clearFilters = () => { setSavedFilter({}); onClearDashboardFilter(); };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-3)' }}>
      <div data-testid="ws-toolbar" className="cw-page-toolbar">
        {canEditWorkSpace && hasAnySources ? (
          <>
            <PopoverMenu triggerLabel="+ Add" triggerVariant="primary" align="start" disabled={!canChangeFiles} ariaLabel={hasDesktopCompanion ? 'Add files or folders' : 'Add files or folders. Works in the desktop app'} items={[
              { id: 'add-files', label: 'Add Files', onSelect: onAddFiles },
              { id: 'add-folder', label: 'Add Folder', onSelect: onAddFolder },
              ...(phone ? [{ id: 'new-folder', label: 'New Folder', onSelect: () => setNewFolder({ parent: null }) }] : [])
            ]} />
            {phone ? null : <Button data-testid="ws-new-folder-btn" disabled={!canChangeFiles} onClick={() => setNewFolder({ parent: null })}>+ New Folder</Button>}
          </>
        ) : null}
        {hasAnySources ? (
          <>
            <ViewPanel align="start" ariaLabel="Sort, filter and show" count={chips.length} testId="ws-view">
              <ViewSelect label="Sort by" value={preferences.sortBy} onChange={(sortBy) => onUpdatePreferences({ ...preferences, sortBy: sortBy as WorkSpaceSortField })} options={[['name', 'Name'], ['stage', 'Stage'], ['progress', 'Progress'], ['application', 'Application']]} />
              <ViewHeading>Filter</ViewHeading>
              <ViewSelect label="Stage" value={activeFilter.stage ?? ''} onChange={(stage) => setFilter({ stage: stage || undefined })} options={[['', 'All'], ['__UNSET__', 'Not set'], ...approvedStages.map((s) => [s.label, s.label] as const)]} />
              <ViewSelect label="Progress" value={activeFilter.progress ?? ''} onChange={(progress) => setFilter({ progress: (progress || undefined) as WorkSpaceFilterState['progress'] })} options={[['', 'All'], ['__UNSET__', 'Not set'], ...PROGRESS_OPTIONS.map((p) => [p, p] as const)]} />
              <ViewSelect label="Application" value={activeFilter.application ?? ''} onChange={(application) => setFilter({ application: application || undefined })} options={[['', 'All'], ...distinctApplications.map((a) => [a, a] as const)]} />
              <ViewHeading>Show</ViewHeading>
              <Checkbox checked={preferences.showFolderCounts} onChange={(e) => onUpdatePreferences({ ...preferences, showFolderCounts: e.target.checked })}>Number of files in each folder</Checkbox>
              <Checkbox checked={includeHidden} onChange={(e) => onToggleIncludeHidden(e.target.checked)}>Hidden items</Checkbox>
            </ViewPanel>
            <PopoverMenu triggerLabel="⋯" ariaLabel="Work Space options" items={[{ id: 'manage-sources', label: 'Folders shown here', onSelect: () => setManageSourcesOpen(true) }]} />
          </>
        ) : null}
      </div>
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

      {fileDrop.dialog}
      {loading && !hasAnySources ? <LoadingRows label="Loading Work Space files" columns={2} /> : null}

      {/* Never asks for storage by force, and never stands in for a load that failed */}
      {!loading && !hasAnySources && !actionError ? (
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
        <div className="cw-ws-list" role="treegrid" aria-multiselectable aria-label={`${projectName} files`} {...keys}>
          {headerRow}
          {standaloneFiles.map((file) => renderFileRow(file, 0))}
          {rootFolders.map(renderFolder)}
          {filtered && !flatVisibleFileIds.length ? <p className="cw-ws-none">No file matches. <Button variant="ghost" onClick={clearFilters}>Clear filters</Button></p> : null}
        </div>
      ) : null}

      {chosen.length > 1 || (selecting && chosen.length) ? (
        <SelectionBar count={chosen.length} noun="file" onClear={clearSelection}>
          {canEditWorkSpace && !isOffline ? (
            <>
              <PopoverMenu triggerLabel="Set Stage" align="start" ariaLabel="Set Stage for the selected files" items={[...approvedStages.map((s) => ({ id: s.id, label: s.label, onSelect: () => void updateMany(chosen, { stage: s.label }) })), { id: 'none', label: 'Not set', onSelect: () => void updateMany(chosen, { stage: null }) }]} />
              <PopoverMenu triggerLabel="Set progress" align="start" ariaLabel="Set Progress for the selected files" items={[...PROGRESS_OPTIONS.map((p) => ({ id: p, label: p, onSelect: () => void updateMany(chosen, { progress: p }) })), { id: 'none', label: 'Not set', onSelect: () => void updateMany(chosen, { progress: null }) }]} />
            </>
          ) : null}
          {canChangeFiles && chosenReady ? (
            <>
              <Button onClick={() => setTransfer({ operation: 'move', files: chosen })}>Move</Button>
              <Button onClick={() => setTransfer({ operation: 'copy', files: chosen })}>Copy</Button>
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
          onStep={(by) => { const next = flatVisibleFileIds[flatVisibleFileIds.indexOf(details.inclusionId) + by]; if (next) { setDetailsId(next); setSelected([next]); setLastClickedId(next); } }}
          rows={[
            ['Description', details.description], ['Stage', details.stage], ['Progress', details.progress], ['Reference number', details.referenceNumber], ['Application', applicationOf(details)],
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
