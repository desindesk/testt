import { useFileDrop } from '../components/useFileDrop';
import { anchorPanelStart } from '../components/anchorPanel';
import { LoadingRows } from '../components/Loading';
import { InlineStageEditor, type InlineStageConfiguration } from './InlineStageEditor';
import { ContextMenu, contextMenuKeyboardAnchor, runContextActionShortcut, runSelectionShortcut } from '../components/Overlays';
import { useTemporaryOverlay } from '../components/useTemporaryOverlay';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  DEFAULT_WORK_SPACE_COLUMN_ORDER,
  detectApplicationFromFileName,
  filterWorkSpaceFiles,
  sortWorkSpaceFiles
} from '@cwos/domain';
import { Button } from '../components/Button';
import { StatusPill } from '../components/InputsAndPills';
import { ConfirmDialog, Dialog, MenuItem, PopoverMenu } from '../components/Overlays';
import { PinToggle } from '../components/PinToggle';
import { ContextualState } from '../components/StructureAndForms';
import {
  WorkSpaceApprovedStage,
  WorkSpaceConflictPrompt,
  WorkSpaceConnectionSummary,
  WorkSpaceEntryItem,
  WorkSpaceFilterState,
  WorkSpaceMetadataColumn,
  WorkSpaceProgressValue,
  WorkSpaceSortField,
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
  onCopyOrMoveEntry: (params: {
    operation: 'copy' | 'move';
    entry: WorkSpaceEntryItem;
    destinationConnectionId: string;
    collisionPolicy: 'keep_both' | 'skip' | 'replace';
    confirmReplace?: boolean;
    crossProviderApproved?: boolean;
  }) => Promise<void>;
  onDeleteFromStorage: (entry: WorkSpaceEntryItem) => Promise<void>;
  onSetClipboard: (intent: 'cut' | 'copy', entry: WorkSpaceEntryItem) => void;
  onPasteIntoFolder: (targetFolder: WorkSpaceEntryItem) => Promise<void>;
  onTransferFile?: (operation: 'move' | 'copy', file: WorkSpaceEntryItem, folder: WorkSpaceEntryItem) => Promise<void>;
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
  onResolveMetadataConflict?: (resolution: 'keep_authoritative' | 'apply_local') => Promise<void>;
  stageConfiguration?: InlineStageConfiguration;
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
  stage: 130,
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
      return 'Needs Locate File';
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
  projectName,
  effectiveAccess,
  orgLifecycle,
  projectLifecycle,
  isOffline,
  hasDesktopCompanion,
  entries,
  connections,
  approvedStages,
  preferences,
  temporaryDashboardFilter,
  includeHidden,
  clipboardItem,
  loading,
  actionError,
  pendingConflict,
  onDismissError,
  onUpdatePreferences,
  onClearDashboardFilter,
  onToggleIncludeHidden,
  onAddFiles,
  onAddFolder,
  onCreateFolder,
  onOpenFile,
  onShowInFolder,
  onRenameEntry,
  onCopyOrMoveEntry,
  onDeleteFromStorage,
  onSetClipboard,
  onPasteIntoFolder,
  onTransferFile,
  onSetVisibility,
  onRemoveInclusion,
  onTogglePin,
  onDisconnectConnection,
  onReconnectConnection,
  onDiscardConnectionMetadata,
  onLocateEntry,
  onUpdateMetadata,
  onResolveMetadataConflict,
  stageConfiguration
}) => {
  const canEditWorkSpace =
    (effectiveAccess === 'edit' || effectiveAccess === 'full') &&
    orgLifecycle === 'active' &&
    projectLifecycle === 'active';
  const canDeleteStorage =
    effectiveAccess === 'full' &&
    orgLifecycle === 'active' &&
    projectLifecycle === 'active';

  const [dismissedEmptyPrompt, setDismissedEmptyPrompt] = useState(false);
  const [selectedInclusionIds, setSelectedInclusionIds] = useState<string[]>([]);
  const [lastClickedId, setLastClickedId] = useState<string | null>(null);
  const [detailsEntry, setDetailsEntry] = useState<WorkSpaceEntryItem | null>(null);
  const [manageSourcesOpen, setManageSourcesOpen] = useState(false);
  const [contextMenuState, setContextMenuState] = useState<{
    entry: WorkSpaceEntryItem;
    x: number;
    y: number;
  } | null>(null);
  const [newFolderDialog, setNewFolderDialog] = useState<{
    open: boolean;
    parentEntry: WorkSpaceEntryItem | null;
  }>({ open: false, parentEntry: null });
  const [newFolderName, setNewFolderName] = useState('');
  const [newFolderTargetConnId, setNewFolderTargetConnId] = useState<string>('');
  const [newFolderPickStandalone, setNewFolderPickStandalone] = useState(false);

  const [renameDialog, setRenameDialog] = useState<{ entry: WorkSpaceEntryItem; value: string } | null>(null);
  const [transferDialog, setTransferDialog] = useState<{
    operation: 'copy' | 'move';
    entry: WorkSpaceEntryItem;
    destinationConnectionId: string;
    collisionPolicy: 'keep_both' | 'skip' | 'replace';
    confirmReplace: boolean;
    crossProviderApproved: boolean;
  } | null>(null);
  const [deleteDialogEntry, setDeleteDialogEntry] = useState<WorkSpaceEntryItem | null>(null);
  const [disconnectTargetConn, setDisconnectTargetConn] = useState<WorkSpaceConnectionSummary | null>(null);

  const [savedFilter, setSavedFilter] = useState<WorkSpaceFilterState>({});
  const activeFilter: WorkSpaceFilterState = temporaryDashboardFilter ?? savedFilter;

  const [editingCell, setEditingCell] = useState<{
    inclusionId: string;
    field: 'description' | 'referenceNumber';
    value: string;
  } | null>(null);
  const [openDropdown, setOpenDropdown] = useState<{
    inclusionId: string;
    field: 'stage' | 'progress';
  } | null>(null);

  const longPressTimerRef = useRef<number | null>(null);
  const cancelLongPress = () => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };
  useEffect(() => cancelLongPress, []);

  const folderRoots = useMemo(
    () => connections.filter((c) => c.isFolderRoot && c.state !== 'disconnected'),
    [connections]
  );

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
  const { standaloneFiles, rootFolders, flatVisibleFileIds } = useMemo(() => {
    const normalizeRel = (p: string) => p.replace(/\\/g, '/').replace(/^\/+|\/+$/g, '');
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
      const isExpanded = preferences.expandedFolderKeys.includes(node.key) || !preferences.expandedFolderKeys.length;
      if (isExpanded) {
        for (const f of node.directFiles) finalizedIds.push(f.inclusionId);
      }
      for (const sub of node.subfolders) finalizeNode(sub);
    };

    topFolders.sort((a, b) =>
      a.displayName.localeCompare(b.displayName, undefined, { sensitivity: 'base' })
    );
    for (const root of topFolders) finalizeNode(root);

    return {
      standaloneFiles: sortedSolo,
      rootFolders: topFolders,
      flatVisibleFileIds: finalizedIds
    };
  }, [entries, connections, activeFilter, preferences.sortBy, preferences.expandedFolderKeys, includeHidden]);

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
    return `minmax(180px, ${nameW}px) ${cols.join(' ')} 68px`;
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

  const isFolderExpanded = (folderKey: string) =>
    preferences.expandedFolderKeys.length === 0 || preferences.expandedFolderKeys.includes(folderKey);

  const toggleFolderExpansion = (folderKey: string) => {
    const allFolderKeys = new Set<string>();
    const collectKeys = (n: FolderNode) => {
      allFolderKeys.add(n.key);
      n.subfolders.forEach(collectKeys);
    };
    rootFolders.forEach(collectKeys);

    const baseSet = new Set(
      preferences.expandedFolderKeys.length === 0
        ? Array.from(allFolderKeys)
        : preferences.expandedFolderKeys
    );
    if (baseSet.has(folderKey)) {
      baseSet.delete(folderKey);
    } else {
      baseSet.add(folderKey);
    }
    // Keep non-empty sentinel if user collapses all folders
    const nextArr = baseSet.size > 0 ? Array.from(baseSet) : ['__ALL_COLLAPSED__'];
    onUpdatePreferences({ ...preferences, expandedFolderKeys: nextArr });
  };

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

  const handleRowClick = (e: React.MouseEvent, entry: WorkSpaceEntryItem) => {
    if (e.shiftKey && lastClickedId) {
      const start = flatVisibleFileIds.indexOf(lastClickedId);
      const end = flatVisibleFileIds.indexOf(entry.inclusionId);
      if (start >= 0 && end >= 0) {
        const [lo, hi] = start < end ? [start, end] : [end, start];
        setSelectedInclusionIds(flatVisibleFileIds.slice(lo, hi + 1));
        return;
      }
    }
    if (e.ctrlKey || e.metaKey) {
      setSelectedInclusionIds((prev) =>
        prev.includes(entry.inclusionId)
          ? prev.filter((id) => id !== entry.inclusionId)
          : [...prev, entry.inclusionId]
      );
      setLastClickedId(entry.inclusionId);
      return;
    }
    setSelectedInclusionIds([entry.inclusionId]);
    setLastClickedId(entry.inclusionId);
  };

  const canPinEntry = (entry: WorkSpaceEntryItem): boolean =>
    orgLifecycle !== 'restricted' &&
    projectLifecycle !== 'trashed' &&
    !isOffline &&
    entry.availability !== 'permission_revoked' &&
    entry.availability !== 'provider_permission_revoked' &&
    entry.availability !== 'physically_deleted' &&
    (!entry.syncState || entry.syncState === 'server_accepted');

  const buildEntryMenuItems = (entry: WorkSpaceEntryItem): MenuItem[] => {
    const items: MenuItem[] = [];
    if (!entry.isDirectory) {
      items.push({
        id: 'open-file',
        label: 'Open File',
        onSelect: () => void onOpenFile(entry)
      });
      items.push({
        id: 'details',
        label: 'Details',
        onSelect: () => setDetailsEntry(entry)
      });
    } else if (canEditWorkSpace) {
      items.push({
        id: 'new-subfolder',
        label: 'New Folder',
        onSelect: () => {
          setNewFolderName('');
          setNewFolderPickStandalone(false);
          setNewFolderDialog({ open: true, parentEntry: entry });
        }
      });
    }

    if (entry.availability === 'identity_ambiguous' && canEditWorkSpace) {
      items.push({
        id: 'locate-file',
        label: 'Locate File…',
        onSelect: () => void onLocateEntry(entry)
      });
    }

    if (canEditWorkSpace) {
      items.push({
        id: 'rename',
        label: 'Rename',
        onSelect: () => setRenameDialog({ entry, value: entry.displayName })
      });
      if (!entry.isDirectory) {
        items.push({
          id: 'move-to',
          label: 'Move to…',
          onSelect: () =>
            setTransferDialog({
              operation: 'move',
              entry,
              destinationConnectionId: folderRoots[0]?.connectionId ?? entry.connectionId,
              collisionPolicy: 'keep_both',
              confirmReplace: false,
              crossProviderApproved: false
            })
        });
        items.push({
          id: 'copy-to',
          label: 'Copy to…',
          onSelect: () =>
            setTransferDialog({
              operation: 'copy',
              entry,
              destinationConnectionId: folderRoots[0]?.connectionId ?? entry.connectionId,
              collisionPolicy: 'keep_both',
              confirmReplace: false,
              crossProviderApproved: false
            })
        });
        items.push({
          id: 'cut',
          label: 'Cut',
          clipboardShortcut: 'X',
          onSelect: () => onSetClipboard('cut', entry)
        });
        items.push({
          id: 'copy-clip',
          label: 'Copy',
          clipboardShortcut: 'C',
          onSelect: () => onSetClipboard('copy', entry)
        });
      }
      if (entry.isDirectory && clipboardItem) {
        items.push({
          id: 'paste',
          clipboardShortcut: 'V',
          label: `Paste "${clipboardItem.displayName}"`,
          onSelect: () => void onPasteIntoFolder(entry)
        });
      }
      items.push({
        id: 'toggle-hide',
        label: entry.hiddenFromSection ? 'Show in Work Space' : 'Hide from Work Space',
        onSelect: () => void onSetVisibility(entry, !entry.hiddenFromSection)
      });
      if (!entry.isFolderRoot && !entry.isDirectory) {
        items.push({
          id: 'remove-ref',
          label: 'Remove from Work Space',
          deleteShortcut: true,
          onSelect: () => void onRemoveInclusion(entry)
        });
      }
    }

    if (canPinEntry(entry)) {
      items.push({
        id: 'pin-toggle',
        label: entry.pinned ? 'Unpin' : 'Pin',
        onSelect: () => void onTogglePin(entry)
      });
    }

    items.push({
      id: 'show-in-folder',
      label: 'Show in Folder / Open in storage',
      onSelect: () => void onShowInFolder(entry)
    });

    if (canDeleteStorage) {
      items.push({
        id: 'delete-storage',
        label: 'Delete from Storage…',
        danger: true,
        onSelect: () => setDeleteDialogEntry(entry)
      });
    }

    return items;
  };

  const renderColumnHeaderRow = (headerKey: string) => (
    <div
      key={headerKey}
      role="row"
      data-testid="ws-repeated-column-header"
      style={{
        display: 'grid',
        gridTemplateColumns,
        alignItems: 'center',
        padding: '6px 8px',
        borderBottom: '1px solid var(--cw-border-subtle)',
        background: 'var(--cw-bg-subtle)',
        fontSize: '12px',
        fontWeight: 600,
        color: 'var(--cw-text-secondary)',
        userSelect: 'none'
      }}
    >
      <div role="columnheader" style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
        <span>Name</span>
      </div>
      {orderedMetaCols.map((col, idx) => (
        <div
          key={col}
          role="columnheader"
          data-testid={`ws-colheader-${col}`}
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '4px',
            paddingRight: '6px',
            borderRight: '1px solid var(--cw-border-subtle)',
            overflow: 'hidden'
          }}
        >
          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {COLUMN_LABELS[col]}
          </span>
          <span style={{ display: 'inline-flex', gap: '2px', opacity: 0.7 }}>
            {idx > 0 ? (
              <button
                type="button"
                aria-label={`Move ${COLUMN_LABELS[col]} column left`}
                onClick={() => moveColumn(col, -1)}
                style={{
                  border: 'none',
                  background: 'transparent',
                  cursor: 'pointer',
                  fontSize: '10px',
                  padding: '0 2px',
                  color: 'inherit'
                }}
              >
                ←
              </button>
            ) : null}
            {idx < orderedMetaCols.length - 1 ? (
              <button
                type="button"
                aria-label={`Move ${COLUMN_LABELS[col]} column right`}
                onClick={() => moveColumn(col, 1)}
                style={{
                  border: 'none',
                  background: 'transparent',
                  cursor: 'pointer',
                  fontSize: '10px',
                  padding: '0 2px',
                  color: 'inherit'
                }}
              >
                →
              </button>
            ) : null}
            <button
              type="button"
              aria-label={`Widen ${COLUMN_LABELS[col]} column`}
              onClick={() => adjustColumnWidth(col, 24)}
              style={{
                border: 'none',
                background: 'transparent',
                cursor: 'col-resize',
                fontSize: '10px',
                padding: '0 2px',
                color: 'inherit'
              }}
            >
              |
            </button>
          </span>
        </div>
      ))}
      <div role="columnheader" aria-label="Actions" />
    </div>
  );

  const renderFileRow = (entry: WorkSpaceEntryItem) => {
    const selected = selectedInclusionIds.includes(entry.inclusionId);
    const avText = availabilityLabel(entry.availability);
    const appLabel =
      entry.detectedApplication || detectApplicationFromFileName(entry.displayName).detectedApplication;

    const renderMetaCell = (col: WorkSpaceMetadataColumn) => {
      switch (col) {
        case 'description': {
          const isEditing =
            editingCell?.inclusionId === entry.inclusionId && editingCell.field === 'description';
          if (isEditing && canEditWorkSpace) {
            return (
              <input
                autoFocus
                aria-label={`Description for ${entry.displayName}`}
                data-testid={`ws-input-description-${entry.inclusionId}`}
                value={editingCell.value}
                onClick={(e) => e.stopPropagation()}
                onDoubleClick={(e) => e.stopPropagation()}
                onChange={(e) => setEditingCell({ ...editingCell, value: e.target.value })}
                onBlur={() => {
                  const val = editingCell.value.trim();
                  setEditingCell(null);
                  if (val !== (entry.description ?? '')) {
                    void onUpdateMetadata(entry, { description: val || null });
                  }
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    const val = editingCell.value.trim();
                    setEditingCell(null);
                    if (val !== (entry.description ?? '')) {
                      void onUpdateMetadata(entry, { description: val || null });
                    }
                  } else if (e.key === 'Escape') {
                    setEditingCell(null);
                  }
                }}
                style={{
                  width: '100%',
                  padding: '2px 6px',
                  fontSize: '12px',
                  border: '1px solid var(--cw-accent-primary)',
                  borderRadius: 'var(--cw-radius-sm)',
                  background: 'var(--cw-bg-surface)',
                  color: 'var(--cw-text-primary)'
                }}
              />
            );
          }
          return (
            <div
              onClick={(e) => {
                if (!canEditWorkSpace) return;
                e.stopPropagation();
                setEditingCell({
                  inclusionId: entry.inclusionId,
                  field: 'description',
                  value: entry.description ?? ''
                });
              }}
              onDoubleClick={(e) => e.stopPropagation()}
              title={entry.description ?? (canEditWorkSpace ? 'Click to add description' : '')}
              data-testid={`ws-cell-description-${entry.inclusionId}`}
              style={{
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
                fontSize: '12px',
                color: entry.description ? 'var(--cw-text-primary)' : 'var(--cw-text-muted)',
                cursor: canEditWorkSpace ? 'text' : 'default',
                paddingRight: '8px'
              }}
            >
              {entry.description || (canEditWorkSpace ? 'Add description…' : '—')}
            </div>
          );
        }

        case 'stage': {
          const isOpen =
            openDropdown?.inclusionId === entry.inclusionId && openDropdown.field === 'stage';
          return (
            <div
              style={{ position: 'relative', paddingRight: '6px' }}
              onClick={(e) => e.stopPropagation()}
              data-workspace-picker="true"
              onDoubleClick={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                disabled={!canEditWorkSpace}
                id={`stage-trigger-${entry.inclusionId}`}
                data-testid={`ws-stage-pill-${entry.inclusionId}`}
                aria-label={`Stage for ${entry.displayName}: ${entry.stage ?? 'Not set'}`}
                title={entry.stage ?? undefined}
                aria-haspopup="listbox"
                aria-expanded={isOpen}
                onClick={() => {
                  setStageEditMode(null);
                  setOpenDropdown(isOpen ? null : { inclusionId: entry.inclusionId, field: 'stage' });
                }}
                style={{
                  border: 'none',
                  background: 'transparent',
                  padding: 0,
                  cursor: canEditWorkSpace ? 'pointer' : 'default'
                }}
              >
                <StatusPill tone={entry.stage ? 'accent' : 'neutral'}>
                  {entry.stage || 'Not set'}
                </StatusPill>
              </button>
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
                        <button type="button" className="cw-stage-option" onClick={() => setStageEditMode('add')}>Add Stage</button>
                        <button type="button" className="cw-stage-option" onClick={() => setStageEditMode('configure')}>Configure Stages</button>
                      </div>
                    ) : null}
                    </>
                  )}
                </div>
              ) : null}
            </div>
          );
        }

        case 'progress': {
          const isOpen =
            openDropdown?.inclusionId === entry.inclusionId && openDropdown.field === 'progress';
          return (
            <div
              style={{ position: 'relative', paddingRight: '6px' }}
              onClick={(e) => e.stopPropagation()}
              data-workspace-picker="true"
              onDoubleClick={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                disabled={!canEditWorkSpace}
                id={`progress-trigger-${entry.inclusionId}`}
                data-testid={`ws-progress-pill-${entry.inclusionId}`}
                aria-label={`Progress for ${entry.displayName}: ${entry.progress ?? 'Not set'}`}
                onClick={() =>
                  setOpenDropdown(isOpen ? null : { inclusionId: entry.inclusionId, field: 'progress' })
                }
                style={{
                  border: 'none',
                  background: 'transparent',
                  padding: 0,
                  cursor: canEditWorkSpace ? 'pointer' : 'default'
                }}
              >
                <StatusPill tone={progressTone(entry.progress)}>
                  {entry.progress ?? 'Not set'}
                </StatusPill>
              </button>
              {isOpen && canEditWorkSpace ? (
                <div
                  ref={anchorPanelStart}
                  role="listbox"
                  aria-label="Select Progress"
                  style={{
                    position: 'absolute',
                    top: 'calc(100% + 4px)',
                    left: 0,
                    minWidth: '165px',
                    background: 'var(--cw-bg-surface)',
                    border: '1px solid var(--cw-border-strong)',
                    borderRadius: 'var(--cw-radius-md)',
                    boxShadow: 'var(--cw-shadow-md)',
                    padding: '4px',
                    zIndex: 40
                  }}
                >
                  {PROGRESS_OPTIONS.map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      role="option"
                      aria-selected={entry.progress === opt}
                      onClick={() => {
                        setOpenDropdown(null);
                        void onUpdateMetadata(entry, { progress: opt });
                      }}
                      style={{
                        display: 'block',
                        width: '100%',
                        textAlign: 'left',
                        padding: '6px 8px',
                        border: 'none',
                        background: 'transparent',
                        fontSize: '12px',
                        cursor: 'pointer',
                        color: 'var(--cw-text-primary)'
                      }}
                    >
                      {opt}
                    </button>
                  ))}
                  <button
                    type="button"
                    role="option"
                    aria-selected={entry.progress === null}
                    onClick={() => {
                      setOpenDropdown(null);
                      void onUpdateMetadata(entry, { progress: null });
                    }}
                    style={{
                      display: 'block',
                      width: '100%',
                      textAlign: 'left',
                      padding: '6px 8px',
                      border: 'none',
                      borderTop: '1px solid var(--cw-border-subtle)',
                      background: 'transparent',
                      fontSize: '12px',
                      cursor: 'pointer',
                      color: 'var(--cw-text-secondary)'
                    }}
                  >
                    Clear (Not set)
                  </button>
                </div>
              ) : null}
            </div>
          );
        }

        case 'referenceNumber': {
          const isEditing =
            editingCell?.inclusionId === entry.inclusionId && editingCell.field === 'referenceNumber';
          if (isEditing && canEditWorkSpace) {
            return (
              <input
                autoFocus
                aria-label={`Reference number for ${entry.displayName}`}
                data-testid={`ws-input-ref-${entry.inclusionId}`}
                value={editingCell.value}
                onClick={(e) => e.stopPropagation()}
                onDoubleClick={(e) => e.stopPropagation()}
                onChange={(e) => setEditingCell({ ...editingCell, value: e.target.value })}
                onBlur={() => {
                  const val = editingCell.value.trim();
                  setEditingCell(null);
                  if (val !== (entry.referenceNumber ?? '')) {
                    void onUpdateMetadata(entry, { referenceNumber: val || null });
                  }
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    const val = editingCell.value.trim();
                    setEditingCell(null);
                    if (val !== (entry.referenceNumber ?? '')) {
                      void onUpdateMetadata(entry, { referenceNumber: val || null });
                    }
                  } else if (e.key === 'Escape') {
                    setEditingCell(null);
                  }
                }}
                style={{
                  width: '100%',
                  padding: '2px 6px',
                  fontSize: '12px',
                  border: '1px solid var(--cw-accent-primary)',
                  borderRadius: 'var(--cw-radius-sm)',
                  background: 'var(--cw-bg-surface)',
                  color: 'var(--cw-text-primary)'
                }}
              />
            );
          }
          return (
            <div
              onClick={(e) => {
                if (!canEditWorkSpace) return;
                e.stopPropagation();
                setEditingCell({
                  inclusionId: entry.inclusionId,
                  field: 'referenceNumber',
                  value: entry.referenceNumber ?? ''
                });
              }}
              onDoubleClick={(e) => e.stopPropagation()}
              data-testid={`ws-cell-ref-${entry.inclusionId}`}
              style={{
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
                fontSize: '12px',
                color: entry.referenceNumber ? 'var(--cw-text-primary)' : 'var(--cw-text-muted)',
                cursor: canEditWorkSpace ? 'text' : 'default',
                paddingRight: '8px'
              }}
            >
              {entry.referenceNumber || (canEditWorkSpace ? '—' : '—')}
            </div>
          );
        }

        case 'application':
          return (
            <div
              title="Detected from filename extension; does not guarantee application installation or content understanding"
              style={{
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
                fontSize: '12px',
                color: 'var(--cw-text-secondary)',
                paddingRight: '8px'
              }}
            >
              {appLabel}
            </div>
          );
      }
    };

    return (
      <div
        key={entry.inclusionId}
        className="cw-pinnable-row cw-virtual-row"
        role="row"
        tabIndex={0}
        aria-selected={selected}
        data-testid={`ws-file-row-${entry.inclusionId}`}
        onClick={(e) => handleRowClick(e, entry)}
        onDoubleClick={() => void onOpenFile(entry)}
        onKeyDown={(e) => {
          if (e.target !== e.currentTarget) return;
          if (runSelectionShortcut(e, () => setSelectedInclusionIds(flatVisibleFileIds), () => setSelectedInclusionIds([]))) return;
          if (runContextActionShortcut(e, () => buildEntryMenuItems(entry), selectedInclusionIds.length <= 1)) return;
          const anchor = contextMenuKeyboardAnchor(e);
          if (anchor) {
            setContextMenuState({ ...anchor, entry });
            return;
          }
          if (e.key === 'Enter' && editingCell === null) {
            e.preventDefault();
            void onOpenFile(entry);
          }
        }}
        onContextMenu={(e) => {
          e.preventDefault();
          handleRowClick(e, entry);
          setContextMenuState({ entry, x: e.clientX, y: e.clientY });
        }}
        onTouchStart={(event) => {
          cancelLongPress();
          if (event.touches.length !== 1 || (event.target instanceof Element &&
            event.target.closest('button, input, select, textarea, a'))) return;
          longPressTimerRef.current = window.setTimeout(() => {
            longPressTimerRef.current = null;
            setSelectedInclusionIds((prev) => prev.includes(entry.inclusionId) ? prev : [...prev, entry.inclusionId]);
          }, 500);
        }}
        onTouchMove={cancelLongPress}
        onTouchEnd={cancelLongPress}
        onTouchCancel={cancelLongPress}
        {...fileDrop.source(canDragFiles && editingCell === null && entry.availability === 'available', () => dragSelection(entry))}
        style={{
          display: 'grid',
          gridTemplateColumns,
          alignItems: 'center',
          padding: '7px 8px',
          borderBottom: '1px solid var(--cw-border-subtle)',
          background: selected ? 'var(--cw-bg-active-soft)' : 'var(--cw-bg-surface)',
          opacity: entry.hiddenFromSection ? 0.58 : 1,
          cursor: 'pointer'
        }}
      >
        <div
          role="gridcell"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
            overflow: 'hidden',
            paddingRight: '8px'
          }}
        >
          <span
            style={{
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
              fontSize: '13px',
              fontWeight: 500,
              color: 'var(--cw-text-primary)'
            }}
          >
            {entry.displayName}
          </span>
          {entry.hiddenFromSection ? (
            <StatusPill tone="neutral">Hidden from Work Space</StatusPill>
          ) : null}
          {avText ? <StatusPill tone="warning">{avText}</StatusPill> : null}
          {entry.syncState && entry.syncState !== 'server_accepted' ? (
            <StatusPill tone="warning">{entry.syncState}</StatusPill>
          ) : null}
        </div>
        {orderedMetaCols.map((col) => (
          <div key={col} role="gridcell" style={{ minWidth: 0 }}>
            {renderMetaCell(col)}
          </div>
        ))}
        <div
          role="gridcell"
          onClick={(e) => e.stopPropagation()}
          onDoubleClick={(e) => e.stopPropagation()}
          style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '2px' }}
        >
          {canPinEntry(entry) ? (
            <PinToggle
              pinned={Boolean(entry.pinned)}
              itemLabel={entry.displayName}
              visibility="reveal"
              testId={`ws-pin-btn-${entry.inclusionId}`}
              onToggle={() => onTogglePin(entry)}
            />
          ) : null}
          <PopoverMenu
            triggerLabel="⋯"
            ariaLabel={`Actions for ${entry.displayName}`}
            items={buildEntryMenuItems(entry)}
          />
        </div>
      </div>
    );
  };

  const canDragFiles = canEditWorkSpace && !isOffline && hasDesktopCompanion && Boolean(onTransferFile);
  const [dropError, setDropError] = useState<string | null>(null);
  const fileDrop = useFileDrop<WorkSpaceEntryItem>((operation, file, folder) => onTransferFile!(operation, file, folder), setDropError);
  /** Dragging a selected file takes the whole selection. */
  const dragSelection = (entry: WorkSpaceEntryItem) => selectedInclusionIds.includes(entry.inclusionId)
    ? entries.filter((item) => selectedInclusionIds.includes(item.inclusionId) && item.availability === 'available') : [entry];

  const renderFolderSection = (node: FolderNode): React.ReactNode => {
    const expanded = isFolderExpanded(node.key);
    const avText = availabilityLabel(node.availability);
    const isFiltered =
      Boolean(activeFilter.stage) || Boolean(activeFilter.progress) || Boolean(activeFilter.application);

    const directFileCount = node.directFiles.length;
    const directSubfolderCount = node.subfolders.length;
    const isEmptyLeaf = directFileCount === 0 && directSubfolderCount === 0;

    return (
      <section
        key={node.key}
        data-testid={`ws-folder-section-${node.key}`}
        style={{
          display: 'flex',
          flexDirection: 'column',
          opacity: node.hiddenFromSection ? 0.6 : 1
        }}
      >
        {/* Structural Folder Heading: ONLY folder heading indents by depth; NO file metadata attached (§10, §11) */}
        <div
          className="cw-pinnable-row"
          data-testid={`ws-folder-heading-${node.key}`}
          {...(node.folderEntry ? fileDrop.target(canDragFiles && node.availability === 'available', node.folderEntry) : {})}
          {...(node.folderEntry && !node.folderEntry.isFolderRoot ? fileDrop.source(canDragFiles && node.availability === 'available', () => [node.folderEntry!]) : {})}
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '8px',
            padding: '8px 8px 8px ' + `${8 + node.depth * 20}px`,
            borderBottom: '1px solid var(--cw-border-subtle)',
            background: 'var(--cw-bg-surface)'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
            <button
              type="button"
              aria-expanded={expanded}
              aria-label={`${expanded ? 'Collapse' : 'Expand'} folder ${node.displayName}`}
              onClick={() => toggleFolderExpansion(node.key)}
              style={{
                border: 'none',
                background: 'transparent',
                cursor: 'pointer',
                padding: '2px 4px',
                color: 'var(--cw-text-secondary)',
                fontSize: '12px'
              }}
            >
              {expanded ? '▾' : '▸'}
            </button>
            <strong style={{ fontSize: '14px', color: 'var(--cw-text-primary)' }}>
              {node.displayName}
            </strong>
            {preferences.showFolderCounts ? (
              <span
                data-testid={`ws-folder-counts-${node.key}`}
                style={{ fontSize: '12px', color: 'var(--cw-text-secondary)' }}
              >
                {directFileCount} {directFileCount === 1 ? 'file' : 'files'} · {directSubfolderCount}{' '}
                {directSubfolderCount === 1 ? 'subfolder' : 'subfolders'}
              </span>
            ) : null}
            {node.hiddenFromSection ? (
              <StatusPill tone="neutral">Hidden from Work Space</StatusPill>
            ) : null}
            {avText ? <StatusPill tone="warning">{avText}</StatusPill> : null}
          </div>
          {node.folderEntry ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: '2px', flexShrink: 0 }} onClick={(e) => e.stopPropagation()}>
              {canPinEntry(node.folderEntry) ? (
                <PinToggle
                  pinned={Boolean(node.folderEntry.pinned)}
                  itemLabel={node.displayName}
                  visibility="reveal"
                  testId={`ws-pin-btn-${node.folderEntry.inclusionId}`}
                  onToggle={() => {
                    if (node.folderEntry) return onTogglePin(node.folderEntry);
                  }}
                />
              ) : null}
              <PopoverMenu
                triggerLabel="⋯"
                ariaLabel={`Folder actions for ${node.displayName}`}
                items={buildEntryMenuItems(node.folderEntry)}
              />
            </div>
          ) : null}
        </div>

        {expanded ? (
          <div>
            {directFileCount > 0 ? (
              <div role="grid" aria-label={`${node.displayName} files`}>
                {renderColumnHeaderRow(`hdr-${node.key}`)}
                {node.directFiles.map(renderFileRow)}
              </div>
            ) : isEmptyLeaf ? (
              <div
                data-testid={`ws-empty-folder-${node.key}`}
                style={{
                  padding: '8px 12px',
                  fontSize: '12px',
                  color: 'var(--cw-text-muted)',
                  borderBottom: '1px solid var(--cw-border-subtle)'
                }}
              >
                {isFiltered ? 'No matching files in this folder' : 'Empty folder'}
              </div>
            ) : null}
            {node.subfolders.map((sub) => renderFolderSection(sub))}
          </div>
        ) : null}
      </section>
    );
  };

  const hasAnySources = connections.length > 0 || entries.length > 0;

  const menuEntry = contextMenuState ? entries.find((entry) => entry.inclusionId === contextMenuState.entry.inclusionId) : undefined;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-3)' }}>
      {/* Exact Baseline Work Space Toolbar (§6): + Add · + New Folder · View ▾ · ⋯ */}
      <div
        data-testid="ws-toolbar"
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '8px'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          {canEditWorkSpace ? (
            <>
              <PopoverMenu
                triggerLabel="+ Add ▾"
                ariaLabel="Add storage files or folders"
                items={[
                  { id: 'add-files', label: 'Add Files', onSelect: onAddFiles },
                  { id: 'add-folder', label: 'Add Folder', onSelect: onAddFolder }
                ]}
              />
              <Button
                variant="secondary"
                size="sm"
                data-testid="ws-new-folder-btn"
                onClick={() => {
                  setNewFolderName('');
                  setNewFolderTargetConnId(folderRoots[0]?.connectionId ?? '');
                  setNewFolderPickStandalone(folderRoots.length === 0);
                  setNewFolderDialog({ open: true, parentEntry: null });
                }}
              >
                + New Folder
              </Button>
            </>
          ) : null}

          <PopoverMenu
            triggerLabel={`View ▾`}
            ariaLabel="Work Space sort and filter view options"
            items={[
              ...(
                [
                  { id: 'sort-name', field: 'name' as WorkSpaceSortField, label: 'Sort: Name (A–Z)' },
                  { id: 'sort-stage', field: 'stage' as WorkSpaceSortField, label: 'Sort: Stage' },
                  { id: 'sort-progress', field: 'progress' as WorkSpaceSortField, label: 'Sort: Progress' },
                  { id: 'sort-app', field: 'application' as WorkSpaceSortField, label: 'Sort: Application' }
                ] as const
              ).map((s) => ({
                id: s.id,
                label: `${preferences.sortBy === s.field ? '✓ ' : ''}${s.label}`,
                onSelect: () => onUpdatePreferences({ ...preferences, sortBy: s.field })
              })),
              {
                id: 'filter-progress-unset',
                label: `${activeFilter.progress === '__UNSET__' ? '✓ ' : ''}Filter: Progress = Not set`,
                onSelect: () =>
                  setSavedFilter((prev) => ({
                    ...prev,
                    progress: prev.progress === '__UNSET__' ? undefined : '__UNSET__'
                  }))
              },
              ...PROGRESS_OPTIONS.map((p) => ({
                id: `filter-progress-${p}`,
                label: `${activeFilter.progress === p ? '✓ ' : ''}Filter: Progress = ${p}`,
                onSelect: () =>
                  setSavedFilter((prev) => ({
                    ...prev,
                    progress: prev.progress === p ? undefined : p
                  }))
              })),
              ...approvedStages.map((st) => ({
                id: `filter-stage-${st.id}`,
                label: `${activeFilter.stage === st.label ? '✓ ' : ''}Filter: Stage = ${st.label}`,
                onSelect: () =>
                  setSavedFilter((prev) => ({
                    ...prev,
                    stage: prev.stage === st.label ? undefined : st.label
                  }))
              })),
              ...distinctApplications.map((appName) => ({
                id: `filter-app-${appName}`,
                label: `${activeFilter.application === appName ? '✓ ' : ''}Filter: Application = ${appName}`,
                onSelect: () =>
                  setSavedFilter((prev) => ({
                    ...prev,
                    application: prev.application === appName ? undefined : appName
                  }))
              })),
              {
                id: 'clear-filters',
                label: 'Clear all Filters',
                onSelect: () => {
                  setSavedFilter({});
                  onClearDashboardFilter();
                }
              }
            ]}
          />

          <PopoverMenu
            triggerLabel="⋯"
            ariaLabel="Work Space options"
            items={[
              {
                id: 'manage-sources',
                label: 'Manage Sources',
                onSelect: () => setManageSourcesOpen(true)
              },
              {
                id: 'toggle-folder-counts',
                label: `${preferences.showFolderCounts ? '✓ ' : ''}Show folder counts`,
                onSelect: () =>
                  onUpdatePreferences({
                    ...preferences,
                    showFolderCounts: !preferences.showFolderCounts
                  })
              },
              {
                id: 'toggle-hidden-items',
                label: `${includeHidden ? '✓ ' : ''}Show hidden items`,
                onSelect: () => onToggleIncludeHidden(!includeHidden)
              }
            ]}
          />
        </div>

        {temporaryDashboardFilter ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <StatusPill tone="accent">Filtered from Dashboard</StatusPill>
            <Button variant="ghost" size="sm" onClick={onClearDashboardFilter}>
              Clear filter
            </Button>
          </div>
        ) : null}
      </div>

      {actionError ? (
        <div
          role="alert"
          data-testid="ws-error-banner"
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '8px 12px',
            borderRadius: 'var(--cw-radius-md)',
            border: '1px solid var(--cw-status-danger-border)',
            background: 'var(--cw-status-danger-bg)',
            color: 'var(--cw-status-danger-text)',
            fontSize: '13px'
          }}
        >
          <span>{actionError}</span>
          {onDismissError ? (
            <Button variant="ghost" size="sm" onClick={onDismissError}>
              Dismiss
            </Button>
          ) : null}
        </div>
      ) : null}

      {pendingConflict ? (
        <div
          data-testid="ws-metadata-conflict-banner"
          style={{
            padding: '12px',
            borderRadius: 'var(--cw-radius-md)',
            border: '1px solid var(--cw-status-warning-border)',
            background: 'var(--cw-status-warning-bg)',
            display: 'flex',
            flexDirection: 'column',
            gap: '8px'
          }}
        >
          <strong style={{ fontSize: '13px' }}>
            Conflicting edits detected on {pendingConflict.fileName} (
            {pendingConflict.conflictingFields.join(', ')})
          </strong>
          <div style={{ fontSize: '12px', color: 'var(--cw-text-secondary)' }}>
            Server revision {pendingConflict.authoritativeRevision}:{' '}
            {JSON.stringify(pendingConflict.authoritativeContent)}
          </div>
          {onResolveMetadataConflict ? (
            <div style={{ display: 'flex', gap: '8px' }}>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => void onResolveMetadataConflict('keep_authoritative')}
              >
                Keep server version
              </Button>
              <Button
                size="sm"
                variant="primary"
                onClick={() => void onResolveMetadataConflict('apply_local')}
              >
                Apply my edit
              </Button>
            </div>
          ) : null}
        </div>
      ) : null}

      {fileDrop.dialog}
      {dropError ? <p role="alert" className="cw-chat-notice">{dropError} <Button size="sm" variant="ghost" onClick={() => setDropError(null)}>Dismiss</Button></p> : null}
      {loading && !hasAnySources ? <LoadingRows label="Loading Work Space files" columns={2} /> : null}

      {/* Empty Work Space State (§5): Never forces storage setup */}
      {!loading && !hasAnySources ? (
        canEditWorkSpace && !dismissedEmptyPrompt ? (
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
              Connect real folders or individually selected files from customer-controlled storage whenever ready. Files remain in their original location.
            </p>
            {!hasDesktopCompanion ? (
              <p style={{ margin: 0, fontSize: '12px', color: 'var(--cw-text-muted)' }}>
                Local OS/NAS folder picking requires the Creative Work OS Desktop Companion; synced metadata remains viewable and editable here.
              </p>
            ) : null}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
              <Button variant="primary" size="sm" onClick={onAddFiles}>
                Add Files
              </Button>
              <Button variant="secondary" size="sm" onClick={onAddFolder}>
                Add Folder
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setNewFolderName('');
                  setNewFolderPickStandalone(true);
                  setNewFolderDialog({ open: true, parentEntry: null });
                }}
              >
                New Folder
              </Button>
              <Button
                variant="ghost"
                size="sm"
                data-testid="ws-empty-later-btn"
                onClick={() => setDismissedEmptyPrompt(true)}
              >
                Do this later
              </Button>
            </div>
          </div>
        ) : (
          <ContextualState
            kind="empty"
            title={readOnlyProjectMessage(effectiveAccess, orgLifecycle, projectLifecycle)}
            message={
              dismissedEmptyPrompt
                ? 'You can connect folders or add files from the + Add menu whenever needed.'
                : 'No Work Space files or folders are connected for this Project yet.'
            }
          />
        )
      ) : (
        <div
          style={{
            border: '1px solid var(--cw-border-subtle)',
            borderRadius: 'var(--cw-radius-lg)',
            background: 'var(--cw-bg-surface)',
            overflowX: 'auto'
          }}
        >
          {/* Standalone top-level individually added files without fabricated parent folder (§7, §10) */}
          {standaloneFiles.length > 0 ? (
            <div role="grid" aria-label={`${projectName} standalone Work Space files`}>
              {renderColumnHeaderRow('hdr-standalone')}
              {standaloneFiles.map(renderFileRow)}
            </div>
          ) : null}

          {/* Real vertically flowing folder/subfolder hierarchy sections (§10) */}
          {rootFolders.map((folder) => renderFolderSection(folder))}
        </div>
      )}

      {/* Right-click Context Menu using identical permission-aware action list (§21) */}
      <ContextMenu
        open={Boolean(menuEntry)}
        ariaLabel="Work Space item actions"
        x={contextMenuState?.x ?? 0}
        y={contextMenuState?.y ?? 0}
        items={menuEntry ? buildEntryMenuItems(menuEntry) : []}
        onClose={() => setContextMenuState(null)}
      />

      {/* Details Popover (§22 — Strictly labelled "Details") */}
      <Dialog
        open={Boolean(detailsEntry)}
        title="Details" dismissOnOutsidePointer
        onClose={() => setDetailsEntry(null)}
      >
        {detailsEntry ? (
          <div data-testid="ws-details-popover" style={{ display: 'flex', flexDirection: 'column', gap: '8px', fontSize: '13px' }}>
            <div><strong>Name:</strong> {detailsEntry.displayName}</div>
            <div><strong>Description:</strong> {detailsEntry.description || 'Not set'}</div>
            <div><strong>Stage:</strong> {detailsEntry.stage || 'Not set'}</div>
            <div><strong>Progress:</strong> {detailsEntry.progress ?? 'Not set'}</div>
            <div><strong>Reference Number:</strong> {detailsEntry.referenceNumber || 'Not set'}</div>
            <div><strong>Application:</strong> {detailsEntry.detectedApplication}</div>
            <div>
              <strong>Storage location:</strong>{' '}
              {detailsEntry.storageLocationLabel || 'Unavailable or access restricted'}
            </div>
            <div><strong>Last modified:</strong> {detailsEntry.lastModifiedAt ?? 'Unknown'}</div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '8px' }}>
              <Button variant="secondary" size="sm" onClick={() => setDetailsEntry(null)}>
                Close
              </Button>
              <Button
                variant="primary"
                size="sm"
                onClick={() => {
                  const target = detailsEntry;
                  setDetailsEntry(null);
                  void onOpenFile(target);
                }}
              >
                Open File
              </Button>
            </div>
          </div>
        ) : null}
      </Dialog>

      {/* Manage Sources Modal (§23) */}
      <Dialog
        open={manageSourcesOpen}
        title="Manage Sources"
        description="Review intentionally connected storage folders and individually added files."
        onClose={() => setManageSourcesOpen(false)}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '320px', overflowY: 'auto' }}>
          {connections.length === 0 ? (
            <p style={{ margin: 0, fontSize: '13px', color: 'var(--cw-text-secondary)' }}>
              No storage sources registered in Work Space yet.
            </p>
          ) : (
            connections.map((conn) => (
              <div
                key={conn.connectionId}
                style={{
                  padding: '10px',
                  border: '1px solid var(--cw-border-subtle)',
                  borderRadius: 'var(--cw-radius-md)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '8px'
                }}
              >
                <div>
                  <div style={{ fontSize: '13px', fontWeight: 600 }}>{conn.displayName}</div>
                  <div style={{ fontSize: '12px', color: 'var(--cw-text-secondary)' }}>
                    {conn.providerKind} · {conn.state} · {conn.entryCount} entries
                  </div>
                </div>
                <div style={{ display: 'flex', gap: '6px' }}>
                  {canEditWorkSpace && conn.state === 'disconnected' ? (
                    <>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => void onReconnectConnection(conn)}
                      >
                        Reconnect
                      </Button>
                      {canDeleteStorage && onDiscardConnectionMetadata ? (
                        <Button
                          size="sm"
                          variant="danger"
                          onClick={() => void onDiscardConnectionMetadata(conn)}
                        >
                          Discard Metadata
                        </Button>
                      ) : null}
                    </>
                  ) : canEditWorkSpace ? (
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => setDisconnectTargetConn(conn)}
                    >
                      Disconnect
                    </Button>
                  ) : null}
                </div>
              </div>
            ))
          )}
        </div>
        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <Button variant="primary" size="sm" onClick={() => setManageSourcesOpen(false)}>
            Done
          </Button>
        </div>
      </Dialog>

      {/* Disconnect Confirmation (§23) */}
      <ConfirmDialog
        open={Boolean(disconnectTargetConn)}
        title={`Disconnect ${disconnectTargetConn?.displayName ?? 'source'}?`}
        consequence="Disconnecting updates shared Project Work Space visibility and Search/AI indexing. Your physical files remain completely untouched on storage, and recoverable Work Space metadata is preserved."
        confirmLabel="Disconnect Source"
        onCancel={() => setDisconnectTargetConn(null)}
        onConfirm={() => {
          const target = disconnectTargetConn;
          setDisconnectTargetConn(null);
          if (target) void onDisconnectConnection(target);
        }}
      />

      {/* Delete from Storage Confirmation (§25) */}
      <ConfirmDialog
        open={Boolean(deleteDialogEntry)}
        title={`Delete ${deleteDialogEntry?.displayName ?? ''} from Storage?`}
        consequence={
          deleteDialogEntry?.isDirectory
            ? 'This will delete the physical folder and all its descendants from customer storage (preferring OS Trash where supported) and make any shared references in other Project sections unavailable.'
            : 'This will delete the physical file from customer storage (preferring OS Trash where supported) and make any independent references in Project Documents or Libraries unavailable.'
        }
        confirmLabel="Delete from Storage"
        destructive
        onCancel={() => setDeleteDialogEntry(null)}
        onConfirm={() => {
          const target = deleteDialogEntry;
          setDeleteDialogEntry(null);
          if (target) void onDeleteFromStorage(target);
        }}
      />

      {/* New Folder Dialog (§9) */}
      <Dialog
        open={newFolderDialog.open}
        title={
          newFolderDialog.parentEntry
            ? `New Folder inside "${newFolderDialog.parentEntry.displayName}"`
            : 'New Folder'
        }
        description={
          newFolderDialog.parentEntry
            ? 'Creates a real storage subfolder in this folder.'
            : 'Choose an authorised destination location or pick a new standalone storage path.'
        }
        onClose={() => setNewFolderDialog({ open: false, parentEntry: null })}
      >
        <input
          autoFocus
          placeholder="Folder name"
          value={newFolderName}
          onChange={(e) => setNewFolderName(e.target.value)}
          style={{
            padding: '8px 10px',
            borderRadius: 'var(--cw-radius-md)',
            border: '1px solid var(--cw-border-strong)',
            background: 'var(--cw-bg-surface)',
            color: 'var(--cw-text-primary)',
            font: 'inherit'
          }}
        />
        {!newFolderDialog.parentEntry && folderRoots.length > 0 ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '13px' }}>
            <label style={{ fontWeight: 500 }}>Destination folder root</label>
            <select
              value={newFolderPickStandalone ? '__NEW_ROOT__' : newFolderTargetConnId}
              onChange={(e) => {
                if (e.target.value === '__NEW_ROOT__') {
                  setNewFolderPickStandalone(true);
                } else {
                  setNewFolderPickStandalone(false);
                  setNewFolderTargetConnId(e.target.value);
                }
              }}
              style={{
                padding: '7px 10px',
                borderRadius: 'var(--cw-radius-md)',
                border: '1px solid var(--cw-border-strong)',
                background: 'var(--cw-bg-surface)',
                color: 'var(--cw-text-primary)'
              }}
            >
              {folderRoots.length > 1 ? <option value="">Select a connected root…</option> : null}
              {folderRoots.map((c) => (
                <option key={c.connectionId} value={c.connectionId}>
                  {c.displayName} ({c.providerKind})
                </option>
              ))}
              <option value="__NEW_ROOT__">Choose new standalone storage location…</option>
            </select>
          </div>
        ) : null}
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setNewFolderDialog({ open: false, parentEntry: null })}
          >
            Cancel
          </Button>
          <Button
            variant="primary"
            size="sm"
            disabled={
              !newFolderName.trim() ||
              (!newFolderDialog.parentEntry &&
                !newFolderPickStandalone &&
                folderRoots.length > 1 &&
                !newFolderTargetConnId)
            }
            onClick={() => {
              const name = newFolderName.trim();
              const parent = newFolderDialog.parentEntry;
              setNewFolderDialog({ open: false, parentEntry: null });
              void onCreateFolder({
                folderName: name,
                parentFolderIdentityId: parent?.sourceIdentityId,
                destinationConnectionId: parent?.connectionId ?? newFolderTargetConnId,
                pickNewRootPath: !parent && (newFolderPickStandalone || folderRoots.length === 0)
              });
            }}
          >
            Create Folder
          </Button>
        </div>
      </Dialog>

      {/* Rename Dialog */}
      <Dialog
        open={Boolean(renameDialog)}
        title="Rename"
        description="Renames the real physical file or folder on storage."
        onClose={() => setRenameDialog(null)}
      >
        {renameDialog ? (
          <>
            <input
              autoFocus
              value={renameDialog.value}
              onChange={(e) => setRenameDialog({ ...renameDialog, value: e.target.value })}
              style={{
                padding: '8px 10px',
                borderRadius: 'var(--cw-radius-md)',
                border: '1px solid var(--cw-border-strong)',
                background: 'var(--cw-bg-surface)',
                color: 'var(--cw-text-primary)',
                font: 'inherit'
              }}
            />
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
              <Button variant="secondary" size="sm" onClick={() => setRenameDialog(null)}>
                Cancel
              </Button>
              <Button
                variant="primary"
                size="sm"
                disabled={!renameDialog.value.trim()}
                onClick={() => {
                  const { entry, value } = renameDialog;
                  setRenameDialog(null);
                  void onRenameEntry(entry, value.trim());
                }}
              >
                Save Name
              </Button>
            </div>
          </>
        ) : null}
      </Dialog>

      {/* Move / Copy Dialog */}
      <Dialog
        open={Boolean(transferDialog)}
        title={transferDialog?.operation === 'move' ? 'Move to…' : 'Copy to…'}
        onClose={() => setTransferDialog(null)}
      >
        {transferDialog ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', fontSize: '13px' }}>
            <label style={{ fontWeight: 500 }}>Destination folder root</label>
            <select
              value={transferDialog.destinationConnectionId}
              onChange={(e) =>
                setTransferDialog({ ...transferDialog, destinationConnectionId: e.target.value })
              }
              style={{ padding: '7px 10px', borderRadius: 'var(--cw-radius-md)' }}
            >
              {connections
                .filter((c) => c.state !== 'disconnected')
                .map((c) => (
                  <option key={c.connectionId} value={c.connectionId}>
                    {c.displayName} ({c.providerKind})
                  </option>
                ))}
            </select>

            <label style={{ fontWeight: 500 }}>If filename already exists</label>
            <select
              value={transferDialog.collisionPolicy}
              onChange={(e) =>
                setTransferDialog({
                  ...transferDialog,
                  collisionPolicy: e.target.value as 'keep_both' | 'skip' | 'replace'
                })
              }
              style={{ padding: '7px 10px', borderRadius: 'var(--cw-radius-md)' }}
            >
              <option value="keep_both">Keep Both (default)</option>
              <option value="skip">Skip</option>
              <option value="replace">Replace (overwrite destination)</option>
            </select>

            {transferDialog.collisionPolicy === 'replace' ? (
              <label style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <input
                  type="checkbox"
                  checked={transferDialog.confirmReplace}
                  onChange={(e) =>
                    setTransferDialog({ ...transferDialog, confirmReplace: e.target.checked })
                  }
                />
                Confirm replacing existing destination file
              </label>
            ) : null}

            {transferDialog.operation === 'move' ? (
              <label style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <input
                  type="checkbox"
                  checked={transferDialog.crossProviderApproved}
                  onChange={(e) =>
                    setTransferDialog({ ...transferDialog, crossProviderApproved: e.target.checked })
                  }
                />
                Approve copy-verify-delete if moving across storage providers
              </label>
            ) : null}

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
              <Button variant="secondary" size="sm" onClick={() => setTransferDialog(null)}>
                Cancel
              </Button>
              <Button
                variant="primary"
                size="sm"
                onClick={() => {
                  const payload = transferDialog;
                  setTransferDialog(null);
                  void onCopyOrMoveEntry({
                    operation: payload.operation,
                    entry: payload.entry,
                    destinationConnectionId: payload.destinationConnectionId,
                    collisionPolicy: payload.collisionPolicy,
                    confirmReplace: payload.confirmReplace,
                    crossProviderApproved: payload.crossProviderApproved
                  });
                }}
              >
                {transferDialog.operation === 'move' ? 'Move' : 'Copy'}
              </Button>
            </div>
          </div>
        ) : null}
      </Dialog>
    </div>
  );
};

function readOnlyProjectMessage(
  effectiveAccess: 'view' | 'edit' | 'full',
  orgLifecycle: string,
  projectLifecycle: string
): string {
  if (projectLifecycle === 'archived') return 'Project Archived — Work Space Read-Only';
  if (orgLifecycle === 'restricted') return 'Organisation Restricted — Work Space Read-Only';
  if (effectiveAccess === 'view') return 'Work Space (View Only)';
  return 'Work Space is Empty';
}

