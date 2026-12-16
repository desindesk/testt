import { useFileDrop } from '../components/useFileDrop';
import { anchorPanelEnd, anchorPanelStart } from '../components/anchorPanel';
import { ContextMenu, contextMenuKeyboardAnchor, runContextActionShortcut, runSelectionShortcut, type MenuItem } from '../components/Overlays';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CollisionPolicy,
  OrganisationLifecycle,
  ProjectAccessLevel,
  ProjectDocumentActionKind,
  ProjectDocumentEntry,
  ProjectDocumentTreeNode,
  ProjectDocumentsSortOption,
  ProjectDocumentsViewPreferences,
  ProjectLifecycle,
  StorageProviderKind,
  buildProjectDocumentsTree,
  inferDocumentFileType,
  isValidDocumentPhysicalDestination,
  resolveProjectDocumentAllowedActions
} from '@cwos/domain';
import { Button } from '../components/Button';
import { ListStatus, type ListLoadState } from '../components/Loading';
import { StatusPill } from '../components/InputsAndPills';
import { ConfirmDialog, Dialog, PopoverMenu } from '../components/Overlays';
import { PinToggle } from '../components/PinToggle';

export interface ProjectDocumentsConnectionItem {
  connectionId: string;
  providerKind: StorageProviderKind;
  displayName: string;
  state: string;
  entryCount: number;
  isFolderRoot: boolean;
  disconnectedAt: string | null;
}

export interface ProjectDocumentsBrowserProps {
  loadState?: ListLoadState;
  onReload?: () => void;
  projectId: string;
  projectName: string;
  effectiveAccess: ProjectAccessLevel;
  orgLifecycle: OrganisationLifecycle;
  projectLifecycle: ProjectLifecycle;
  isOffline: boolean;
  hasDesktopCompanion: boolean;
  entries: ProjectDocumentEntry[];
  connections: ProjectDocumentsConnectionItem[];
  preferences: ProjectDocumentsViewPreferences;
  focusedFolderPath?: string | null;
  onClearFocusedFolder?: () => void;
  onBackToOverview: () => void;
  onUpdatePreferences: (patch: Partial<ProjectDocumentsViewPreferences>) => Promise<void> | void;
  onReloadDocuments: (includeHidden: boolean) => Promise<void>;
  onAddFiles: () => Promise<void>;
  onAddFolder: () => Promise<void>;
  onNewFolder: (input: {
    destinationConnectionId: string;
    parentIdentityId?: string;
    folderName: string;
  }) => Promise<void>;
  onOpenFile: (entry: ProjectDocumentEntry) => Promise<void> | void;
  onRenameEntry: (input: {
    entry: ProjectDocumentEntry;
    targetName: string;
    collisionPolicy: CollisionPolicy;
    confirmReplace?: boolean;
  }) => Promise<void>;
  onMoveOrCopyEntry: (input: {
    operation: 'move' | 'copy';
    entry: ProjectDocumentEntry;
    destinationConnectionId: string;
    /** The exact folder to put the file in. Without it, the top folder of the connection. */
    destinationFolderId?: string;
    targetName: string;
    collisionPolicy: CollisionPolicy;
    confirmReplace?: boolean;
    crossProviderApproved?: boolean;
  }) => Promise<void>;
  onRemoveInclusion: (inclusionId: string) => Promise<void>;
  onRestoreInclusion?: (entry: ProjectDocumentEntry) => Promise<void>;
  onSetVisibility: (inclusionId: string, hiddenFromSection: boolean) => Promise<void>;
  onDeleteFromStorage: (entry: ProjectDocumentEntry) => Promise<void>;
  onDisconnectSource: (connectionId: string) => Promise<void>;
  onReconnectSource: (connectionId: string) => Promise<void>;
  onLocateSource: (sourceIdentityId: string, confirmUseAsReplacement: boolean) => Promise<void>;
  onDiscardDisconnectedMetadata: (inclusionId: string) => Promise<void>;
  onSetClipboard?: (intent: 'cut' | 'copy', entry: ProjectDocumentEntry) => Promise<void> | void;
  onClearClipboard?: () => Promise<void> | void;
  pinnedEntryIds?: ReadonlySet<string>;
  onTogglePinEntry?: (entry: ProjectDocumentEntry, currentlyPinned: boolean) => Promise<void> | void;
}

function formatBytes(bytes: number | null): string {
  if (bytes === null || Number.isNaN(bytes)) return 'Unavailable';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(1)} GB`;
}

function formatDate(iso: string | null): string {
  if (!iso) return 'Unavailable';
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return 'Unavailable';
  return new Date(ms).toLocaleString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
}

function availabilityLabel(state: ProjectDocumentEntry['availability']): {
  label: string;
  tone: 'neutral' | 'warning' | 'danger';
} | null {
  switch (state) {
    case 'available':
      return null;
    case 'temporarily_unavailable':
      return { label: 'Temporarily offline', tone: 'warning' };
    case 'storage_unavailable':
      return { label: 'Storage unavailable', tone: 'warning' };
    case 'reauth_required':
      return { label: 'Reconnect required', tone: 'warning' };
    case 'permission_revoked':
    case 'provider_permission_revoked':
      return { label: 'No storage access', tone: 'danger' };
    case 'physically_deleted':
      return { label: 'Deleted in storage', tone: 'danger' };
    case 'identity_ambiguous':
      return { label: 'Locate file', tone: 'warning' };
    case 'unindexed_unsupported':
      return { label: 'Metadata only', tone: 'neutral' };
    default:
      return null;
  }
}

/**
 * Phase 09 — Full Project Documents Real-File Browser (within Overview).
 * Authority: Product §§8.1, 10, 13, 15.1–15.3, 22.2–24; UX §§21.3, 29, 32.1–32.3, 33.
 *
 * Deliberately simple filename-only expandable real-folder browser:
 * - Toolbar: + Add ▾ · + New Folder · Sort ▾ · ⋯
 * - NO table, Name header, Description, Category, Reference Number, Stage, Progress, Filter, or List/Gallery switcher.
 */
export const ProjectDocumentsBrowserView: React.FC<ProjectDocumentsBrowserProps> = ({
  loadState = 'ready',
  hasDesktopCompanion = false,
  onReload,
  effectiveAccess,
  orgLifecycle,
  projectLifecycle,
  isOffline,
  entries,
  connections,
  preferences,
  focusedFolderPath,
  onClearFocusedFolder,
  onBackToOverview,
  onUpdatePreferences,
  onReloadDocuments,
  onAddFiles,
  onAddFolder,
  onNewFolder,
  onOpenFile,
  onRenameEntry,
  onMoveOrCopyEntry,
  onRemoveInclusion,
  onRestoreInclusion,
  onSetVisibility,
  onDeleteFromStorage,
  onDisconnectSource,
  onReconnectSource,
  onLocateSource,
  onDiscardDisconnectedMetadata,
  onSetClipboard,
  onClearClipboard,
  pinnedEntryIds,
  onTogglePinEntry
}) => {
  const canEdit =
    (effectiveAccess === 'edit' || effectiveAccess === 'full') &&
    orgLifecycle === 'active' &&
    projectLifecycle === 'active';
  const canFullAccess =
    effectiveAccess === 'full' && orgLifecycle === 'active' && projectLifecycle === 'active';

  const [includeHidden, setIncludeHidden] = useState(false);
  const [addMenuOpen, setAddMenuOpen] = useState(false);
  const [sortMenuOpen, setSortMenuOpen] = useState(false);
  const [expandedKeys, setExpandedKeys] = useState<Set<string>>(
    () => new Set(preferences.expandedFolderKeys)
  );
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [lastSelectedId, setLastSelectedId] = useState<string | null>(null);
  const [contextMenu, setContextMenu] = useState<{
    x: number;
    y: number;
    entry: ProjectDocumentEntry;
  } | null>(null);
  const [clipboard, setClipboard] = useState<{
    intent: 'cut' | 'copy';
    entry: ProjectDocumentEntry;
  } | null>(null);

  // Dialog states
  const [detailsEntry, setDetailsEntry] = useState<ProjectDocumentEntry | null>(null);
  const [newFolderOpen, setNewFolderOpen] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [newFolderDestConnId, setNewFolderDestConnId] = useState('');
  const [newFolderParentId, setNewFolderParentId] = useState<string | undefined>(undefined);

  const [renameTarget, setRenameTarget] = useState<ProjectDocumentEntry | null>(null);
  const [renameValue, setRenameValue] = useState('');

  const [transferTarget, setTransferTarget] = useState<{
    operation: 'move' | 'copy';
    entry: ProjectDocumentEntry;
  } | null>(null);
  const [transferDestConnId, setTransferDestConnId] = useState('');
  const [transferTargetName, setTransferTargetName] = useState('');
  const [transferCollision, setTransferCollision] = useState<CollisionPolicy>('keep_both');
  const [transferConfirmReplace, setTransferConfirmReplace] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<ProjectDocumentEntry | null>(null);
  const [manageSourcesOpen, setManageSourcesOpen] = useState(false);
  const [disconnectTarget, setDisconnectTarget] = useState<ProjectDocumentsConnectionItem | null>(null);
  const [locateTarget, setLocateTarget] = useState<ProjectDocumentEntry | null>(null);
  const [locateUseReplacement, setLocateUseReplacement] = useState(false);

  const [undoBanner, setUndoBanner] = useState<{
    label: string;
    onUndo: () => Promise<void>;
  } | null>(null);
  const [feedbackError, setFeedbackError] = useState<string | null>(null);
  const longPressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cancelLongPress = () => {
    if (longPressTimerRef.current !== null) {
      clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };
  useEffect(() => cancelLongPress, []);

  const activeConnections = useMemo(
    () => connections.filter((c) => !c.disconnectedAt && c.state !== 'disconnected'),
    [connections]
  );

  // Build real expandable folder tree
  const fullTree = useMemo(
    () => buildProjectDocumentsTree(entries, preferences.sortBy, includeHidden),
    [entries, preferences.sortBy, includeHidden]
  );

  // If entered from Overview preview folder click, focus on that real folder
  const displayedTree = useMemo(() => {
    if (!focusedFolderPath) return fullTree;
    const findFolder = (nodes: ProjectDocumentTreeNode[]): ProjectDocumentTreeNode | null => {
      for (const n of nodes) {
        if (
          n.entry.isDirectory &&
          (n.entry.relativePath === focusedFolderPath || n.entry.displayName === focusedFolderPath)
        ) {
          return n;
        }
        const nested = findFolder(n.children);
        if (nested) return nested;
      }
      return null;
    };
    const match = findFolder(fullTree);
    return match ? [match] : fullTree;
  }, [fullTree, focusedFolderPath]);

  // Auto-expand focused folder when opened from Overview preview
  useEffect(() => {
    if (focusedFolderPath && displayedTree.length === 1 && displayedTree[0]!.entry.isDirectory) {
      setExpandedKeys((prev) => new Set([...prev, displayedTree[0]!.key]));
    }
  }, [focusedFolderPath, displayedTree]);

  // Flatten currently visible rows for Shift-click range selection
  const visibleFlatEntries = useMemo(() => {
    const flat: ProjectDocumentEntry[] = [];
    const walk = (nodes: ProjectDocumentTreeNode[]) => {
      for (const n of nodes) {
        flat.push(n.entry);
        if (n.entry.isDirectory && expandedKeys.has(n.key)) {
          walk(n.children);
        }
      }
    };
    walk(displayedTree);
    return flat;
  }, [displayedTree, expandedKeys]);

  // Close right-click context menu on outside click or Escape
  const toggleFolder = (key: string) => {
    setExpandedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      void onUpdatePreferences({ expandedFolderKeys: Array.from(next) });
      return next;
    });
  };

  const handleRowSelect = (entry: ProjectDocumentEntry, e: React.MouseEvent) => {
    if (e.shiftKey && lastSelectedId) {
      const idxA = visibleFlatEntries.findIndex((item) => item.inclusionId === lastSelectedId);
      const idxB = visibleFlatEntries.findIndex((item) => item.inclusionId === entry.inclusionId);
      if (idxA >= 0 && idxB >= 0) {
        const [start, end] = idxA <= idxB ? [idxA, idxB] : [idxB, idxA];
        const rangeIds = visibleFlatEntries.slice(start, end + 1).map((item) => item.inclusionId);
        setSelectedIds(new Set(rangeIds));
        return;
      }
    }
    if (e.ctrlKey || e.metaKey) {
      setSelectedIds((prev) => {
        const next = new Set(prev);
        if (next.has(entry.inclusionId)) next.delete(entry.inclusionId);
        else next.add(entry.inclusionId);
        return next;
      });
      setLastSelectedId(entry.inclusionId);
      return;
    }
    setSelectedIds(new Set([entry.inclusionId]));
    setLastSelectedId(entry.inclusionId);
  };

  const getAllowedActions = (entry: ProjectDocumentEntry): ProjectDocumentActionKind[] =>
    resolveProjectDocumentAllowedActions({
      entry,
      effectiveAccess,
      orgLifecycle,
      projectLifecycle,
      isOffline
    });

  const handleAction = async (action: ProjectDocumentActionKind, entry: ProjectDocumentEntry) => {
    setContextMenu(null);
    setFeedbackError(null);
    try {
      switch (action) {
        case 'open':
          await onOpenFile(entry);
          break;
        case 'details':
          setDetailsEntry(entry);
          break;
        case 'rename':
          setRenameTarget(entry);
          setRenameValue(entry.displayName);
          break;
        case 'move':
        case 'copy':
          setTransferTarget({ operation: action, entry });
          setTransferDestConnId(activeConnections[0]?.connectionId ?? '');
          setTransferTargetName(entry.displayName);
          setTransferCollision('keep_both');
          setTransferConfirmReplace(false);
          break;
        case 'remove_from_documents':
          await onRemoveInclusion(entry.inclusionId);
          setUndoBanner({
            label: `Removed "${entry.displayName}" from Project Documents (original file untouched).`,
            onUndo: async () => {
              if (onRestoreInclusion) {
                await onRestoreInclusion(entry);
              }
              setUndoBanner(null);
            }
          });
          break;
        case 'hide_from_documents':
          await onSetVisibility(entry.inclusionId, true);
          setUndoBanner({
            label: `Hidden "${entry.displayName}" from Project Documents.`,
            onUndo: async () => {
              await onSetVisibility(entry.inclusionId, false);
              setUndoBanner(null);
            }
          });
          break;
        case 'show_in_documents':
          await onSetVisibility(entry.inclusionId, false);
          break;
        case 'delete_from_storage':
          setDeleteTarget(entry);
          break;
      }
    } catch (err) {
      setFeedbackError(err instanceof Error ? err.message : 'Action could not be completed');
    }
  };

  const handlePasteIntoConnection = async (destinationConnectionId: string) => {
    if (!clipboard) return;
    setFeedbackError(null);
    try {
      await onMoveOrCopyEntry({
        operation: clipboard.intent === 'cut' ? 'move' : 'copy',
        entry: clipboard.entry,
        destinationConnectionId,
        targetName: clipboard.entry.displayName,
        collisionPolicy: 'keep_both'
      });
      setClipboard(null);
      await onClearClipboard?.();
    } catch (err) {
      setFeedbackError(err instanceof Error ? err.message : 'Paste operation could not be completed');
    }
  };

  const openNewFolderModal = (parentEntry?: ProjectDocumentEntry) => {
    setNewFolderName('');
    setNewFolderParentId(parentEntry?.isDirectory ? parentEntry.physicalIdentityId : undefined);
    setNewFolderDestConnId(
      parentEntry?.connectionId ??
        (activeConnections.length === 1 ? activeConnections[0]!.connectionId : '')
    );
    setNewFolderOpen(true);
  };

  const canPinEntry = (entry: ProjectDocumentEntry) =>
    Boolean(
      onTogglePinEntry &&
        orgLifecycle === 'active' &&
        projectLifecycle !== 'trashed' &&
        !isOffline &&
        entry.availability !== 'permission_revoked' &&
        entry.availability !== 'provider_permission_revoked' &&
        entry.availability !== 'physically_deleted'
    );

  const buildMenuItems = (entry: ProjectDocumentEntry) => {
    const allowed = getAllowedActions(entry);
    const items: MenuItem[] = [];

    if (allowed.includes('open')) {
      items.push({ id: 'open', label: 'Open File', onSelect: () => void handleAction('open', entry) });
    }
    if (allowed.includes('details')) {
      items.push({ id: 'details', label: 'Details', onSelect: () => void handleAction('details', entry) });
    }
    if (canPinEntry(entry) && onTogglePinEntry) {
      const isPinned = Boolean(pinnedEntryIds?.has(entry.inclusionId));
      items.push({
        id: 'pin-toggle',
        label: isPinned ? 'Unpin' : 'Pin',
        onSelect: () => {
          setContextMenu(null);
          void onTogglePinEntry(entry, isPinned);
        }
      });
    }
    if (allowed.includes('rename')) {
      items.push({ id: 'rename', label: 'Rename', onSelect: () => void handleAction('rename', entry) });
    }
    if (allowed.includes('move')) {
      items.push({ id: 'move', label: 'Move to…', onSelect: () => void handleAction('move', entry) });
    }
    if (allowed.includes('copy')) {
      items.push({ id: 'copy', label: 'Copy to…', onSelect: () => void handleAction('copy', entry) });
    }
    if (allowed.includes('move')) {
      items.push({
        id: 'cut',
        label: 'Cut',
        clipboardShortcut: 'X',
        onSelect: () => {
          setClipboard({ intent: 'cut', entry });
          void onSetClipboard?.('cut', entry);
          setContextMenu(null);
        }
      });
    }
    if (allowed.includes('copy')) {
      items.push({
        id: 'copy-clip',
        label: 'Copy',
        onSelect: () => {
          setClipboard({ intent: 'copy', entry });
          void onSetClipboard?.('copy', entry);
          setContextMenu(null);
        }
      });
    }
    if (entry.isDirectory && canEdit && !isOffline) {
      items.push({
        id: 'new-subfolder',
        label: '+ New Folder here',
        onSelect: () => {
          setContextMenu(null);
          openNewFolderModal(entry);
        }
      });
      if (clipboard) {
        items.push({
          id: 'paste-here',
          label: `Paste "${clipboard.entry.displayName}" here`,
          onSelect: () => {
            setContextMenu(null);
            void handlePasteIntoConnection(entry.connectionId);
          }
        });
      }
    }
    if (entry.availability === 'identity_ambiguous' && canEdit) {
      items.push({
        id: 'locate',
        label: entry.isDirectory ? 'Locate Folder' : 'Locate File',
        onSelect: () => {
          setContextMenu(null);
          setLocateTarget(entry);
          setLocateUseReplacement(false);
        }
      });
    }
    if (allowed.includes('remove_from_documents')) {
      items.push({
        id: 'remove',
        label: 'Remove from Project Documents',
        onSelect: () => void handleAction('remove_from_documents', entry)
      });
    }
    if (allowed.includes('hide_from_documents')) {
      items.push({
        id: 'hide',
        label: 'Hide from Project Documents',
        onSelect: () => void handleAction('hide_from_documents', entry)
      });
    }
    if (allowed.includes('show_in_documents')) {
      items.push({
        id: 'show',
        label: 'Show in Project Documents',
        onSelect: () => void handleAction('show_in_documents', entry)
      });
    }
    if (allowed.includes('delete_from_storage')) {
      items.push({
        id: 'delete-storage',
        label: 'Delete from Storage…',
        danger: true,
        onSelect: () => void handleAction('delete_from_storage', entry)
      });
    }
    return items;
  };

  const canDragFiles = canEdit && !isOffline && hasDesktopCompanion;
  const fileDrop = useFileDrop<ProjectDocumentEntry>((operation, entry, folder) => onMoveOrCopyEntry({
    operation, entry, destinationConnectionId: folder.connectionId, destinationFolderId: folder.physicalIdentityId,
    targetName: entry.displayName, collisionPolicy: 'keep_both'
  }), setFeedbackError);
  /** Dragging a selected item takes the whole selection. */
  const dragSelection = (entry: ProjectDocumentEntry) =>
    selectedIds.has(entry.inclusionId) ? entries.filter((item) => selectedIds.has(item.inclusionId) && item.availability === 'available') : [entry];

  const renderNode = (node: ProjectDocumentTreeNode): React.ReactNode => {
    const { entry } = node;
    const isExpanded = entry.isDirectory && expandedKeys.has(node.key);
    const isSelected = selectedIds.has(entry.inclusionId);
    const avail = availabilityLabel(entry.availability);
    const menuItems = buildMenuItems(entry);

    return (
      <div key={node.key} data-testid={`doc-node-${entry.inclusionId}`}>
        <div
          className="cw-pinnable-row cw-virtual-row"
          role="treeitem"
          aria-expanded={entry.isDirectory ? isExpanded : undefined}
          aria-selected={isSelected}
          tabIndex={0}
          onClick={(e) => handleRowSelect(entry, e)}
          onDoubleClick={() => {
            if (entry.isDirectory) {
              toggleFolder(node.key);
            } else if (getAllowedActions(entry).includes('open')) {
              void handleAction('open', entry);
            }
          }}
          onKeyDown={(e) => {
            if (e.target !== e.currentTarget) return;
            if (runSelectionShortcut(e, () => setSelectedIds(new Set(visibleFlatEntries.map((item) => item.inclusionId))), () => setSelectedIds(new Set()))) return;
            if (runContextActionShortcut(e, () => buildMenuItems(entry), selectedIds.size <= 1)) return;
            const anchor = contextMenuKeyboardAnchor(e);
            if (anchor) {
              setContextMenu({ ...anchor, entry });
              return;
            }
            if (e.key === 'Enter') {
              if (entry.isDirectory) toggleFolder(node.key);
              else if (getAllowedActions(entry).includes('open')) void handleAction('open', entry);
            }
          }}
          onContextMenu={(e) => {
            e.preventDefault();
            setContextMenu({ x: e.clientX, y: e.clientY, entry });
          }}
          onTouchStart={(event) => {
            cancelLongPress();
            if (event.touches.length !== 1 || (event.target instanceof Element &&
              event.target.closest('button, input, select, textarea, a'))) return;
            longPressTimerRef.current = setTimeout(() => {
              longPressTimerRef.current = null;
              setSelectedIds((prev) => new Set([...prev, entry.inclusionId]));
            }, 500);
          }}
          onTouchMove={cancelLongPress}
          onTouchEnd={cancelLongPress}
          onTouchCancel={cancelLongPress}
          {...fileDrop.source(canDragFiles && entry.availability === 'available', () => dragSelection(entry))}
          {...fileDrop.target(canDragFiles, entry)}
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '8px',
            padding: '7px 10px',
            paddingLeft: `${10 + node.depth * 20}px`,
            borderRadius: 'var(--cw-radius-sm)',
            background: isSelected ? 'var(--cw-bg-subtle)' : 'transparent',
            border: '1px solid transparent',
            opacity: entry.hiddenFromSection ? 0.6 : 1,
            cursor: 'pointer',
            userSelect: 'none'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0, flex: 1 }}>
            {entry.isDirectory ? (
              <button
                type="button"
                aria-label={isExpanded ? `Collapse ${entry.displayName}` : `Expand ${entry.displayName}`}
                onClick={(e) => {
                  e.stopPropagation();
                  toggleFolder(node.key);
                }}
                style={{
                  border: 'none',
                  background: 'transparent',
                  padding: '0 2px',
                  cursor: 'pointer',
                  fontSize: '12px',
                  color: 'var(--cw-text-secondary)'
                }}
              >
                {isExpanded ? '▾' : '▸'}
              </button>
            ) : (
              <span style={{ width: '16px', display: 'inline-block' }} aria-hidden="true" />
            )}
            <span aria-hidden="true">{entry.isDirectory ? '📁' : '📄'}</span>
            <span
              style={{
                fontSize: '14px',
                fontWeight: entry.isDirectory ? 600 : 400,
                color: 'var(--cw-text-primary)',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap'
              }}
            >
              {entry.displayName}
            </span>
            {node.hasDuplicateNameAtLevel ? (
              <span style={{ fontSize: '12px', color: 'var(--cw-text-secondary)' }}>
                ({entry.connectionDisplayName})
              </span>
            ) : null}
            {entry.hiddenFromSection ? <StatusPill tone="neutral">Hidden</StatusPill> : null}
            {avail ? <StatusPill tone={avail.tone}>{avail.label}</StatusPill> : null}
          </div>

          <div
            onClick={(e) => e.stopPropagation()}
            style={{ display: 'flex', alignItems: 'center', gap: '2px', flexShrink: 0 }}
          >
            {canPinEntry(entry) && onTogglePinEntry ? (
              <PinToggle
                pinned={Boolean(pinnedEntryIds?.has(entry.inclusionId))}
                itemLabel={entry.displayName}
                visibility="reveal"
                testId={`doc-pin-btn-${entry.inclusionId}`}
                onToggle={() => onTogglePinEntry(entry, Boolean(pinnedEntryIds?.has(entry.inclusionId)))}
              />
            ) : null}
            {menuItems.length > 0 ? (
              <PopoverMenu
                triggerLabel="⋯"
                ariaLabel={`Actions for ${entry.displayName}`}
                items={menuItems}
              />
            ) : null}
          </div>
        </div>

        {entry.isDirectory && isExpanded ? (
          <div role="group">
            {node.children.length === 0 ? (
              <div
                style={{
                  padding: '6px 10px',
                  paddingLeft: `${34 + (node.depth + 1) * 20}px`,
                  fontSize: '12px',
                  color: 'var(--cw-text-secondary)'
                }}
              >
                Empty folder
              </div>
            ) : (
              node.children.map((child) => renderNode(child))
            )}
          </div>
        ) : null}
      </div>
    );
  };

  const sortLabel: Record<ProjectDocumentsSortOption, string> = {
    name_asc: 'Name A–Z',
    name_za: 'Name Z–A',
    last_modified_desc: 'Last modified'
  };

  const menuEntry = contextMenu ? entries.find((entry) => entry.inclusionId === contextMenu.entry.inclusionId) : undefined;

  return (
    <div
      data-testid="project-documents-browser"
      style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-4)' }}
    >
      {fileDrop.dialog}
      {/* Header & Return path to Overview */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '8px'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          <Button
            size="sm"
            variant="ghost"
            data-testid="documents-back-to-overview-btn"
            onClick={onBackToOverview}
          >
            ← Overview
          </Button>
          <h2 style={{ margin: 0, fontSize: '18px', fontWeight: 600 }}>Project Documents</h2>
          {focusedFolderPath ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <span style={{ fontSize: '13px', color: 'var(--cw-text-secondary)' }}>
                / {focusedFolderPath}
              </span>
              {onClearFocusedFolder ? (
                <Button size="sm" variant="ghost" onClick={onClearFocusedFolder}>
                  Show all folders
                </Button>
              ) : null}
            </div>
          ) : null}
        </div>
        {isOffline ? (
          <StatusPill tone="warning">Offline — showing last-known authorised hierarchy</StatusPill>
        ) : null}
      </div>

      {/* Exact Accepted Toolbar: + Add ▾ · + New Folder · Sort ▾ · ⋯ (NO Filter, NO View, NO List/Gallery) */}
      <div
        data-testid="documents-toolbar"
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '8px'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          {canEdit ? (
            <>
              <div style={{ position: 'relative' }}>
                <Button
                  size="sm"
                  variant="primary"
                  disabled={isOffline}
                  data-testid="documents-add-btn"
                  onClick={() => {
                    setAddMenuOpen((o) => !o);
                    setSortMenuOpen(false);
                  }}
                >
                  + Add ▾
                </Button>
                {addMenuOpen ? (
                  <div
                    ref={anchorPanelStart}
                    role="menu"
                    style={{
                      position: 'absolute',
                      left: 0,
                      top: '100%',
                      marginTop: '4px',
                      zIndex: 25,
                      minWidth: '160px',
                      background: 'var(--cw-bg-surface)',
                      border: '1px solid var(--cw-border-strong)',
                      borderRadius: 'var(--cw-radius-md)',
                      boxShadow: 'var(--cw-shadow-md)',
                      padding: '4px',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '2px'
                    }}
                  >
                    <Button
                      size="sm"
                      variant="ghost"
                      data-testid="documents-add-files-option"
                      onClick={() => {
                        setAddMenuOpen(false);
                        void onAddFiles();
                      }}
                    >
                      Add Files
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      data-testid="documents-add-folder-option"
                      onClick={() => {
                        setAddMenuOpen(false);
                        void onAddFolder();
                      }}
                    >
                      Add Folder
                    </Button>
                  </div>
                ) : null}
              </div>

              <Button
                size="sm"
                variant="secondary"
                disabled={isOffline}
                data-testid="documents-new-folder-btn"
                onClick={() => openNewFolderModal()}
              >
                + New Folder
              </Button>
            </>
          ) : null}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          {/* Simple Sort ▾ (deliberately NOT a combined View control) */}
          <div style={{ position: 'relative' }}>
            <Button
              size="sm"
              variant="secondary"
              data-testid="documents-sort-btn"
              onClick={() => {
                setSortMenuOpen((o) => !o);
                setAddMenuOpen(false);
              }}
            >
              Sort: {sortLabel[preferences.sortBy]} ▾
            </Button>
            {sortMenuOpen ? (
              <div
                ref={anchorPanelEnd}
                role="menu"
                data-testid="documents-sort-menu"
                style={{
                  position: 'absolute',
                  right: 0,
                  top: '100%',
                  marginTop: '4px',
                  zIndex: 25,
                  minWidth: '210px',
                  background: 'var(--cw-bg-surface)',
                  border: '1px solid var(--cw-border-strong)',
                  borderRadius: 'var(--cw-radius-md)',
                  boxShadow: 'var(--cw-shadow-md)',
                  padding: '4px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '2px'
                }}
              >
                {(
                  [
                    { id: 'name_asc', label: 'Name A–Z' },
                    { id: 'name_za', label: 'Name Z–A' },
                    { id: 'last_modified_desc', label: 'Last modified — newest first' }
                  ] as Array<{ id: ProjectDocumentsSortOption; label: string }>
                ).map((opt) => (
                  <Button
                    key={opt.id}
                    size="sm"
                    variant={preferences.sortBy === opt.id ? 'secondary' : 'ghost'}
                    onClick={() => {
                      void onUpdatePreferences({ sortBy: opt.id });
                      setSortMenuOpen(false);
                    }}
                  >
                    {opt.label}
                  </Button>
                ))}
              </div>
            ) : null}
          </div>

          {canEdit ? (
            <PopoverMenu
              triggerLabel="⋯"
              ariaLabel="Project Documents actions"
              items={[
                {
                  id: 'manage-sources',
                  label: 'Manage Sources',
                  onSelect: () => setManageSourcesOpen(true)
                },
                {
                  id: 'toggle-hidden',
                  label: includeHidden ? 'Hide hidden items' : 'Show hidden items',
                  onSelect: () => {
                    const next = !includeHidden;
                    setIncludeHidden(next);
                    void onReloadDocuments(next);
                  }
                }
              ]}
            />
          ) : null}
        </div>
      </div>

      {/* Pending Clipboard Indicator (Cut/Copy without altering original) */}
      {clipboard ? (
        <div
          data-testid="documents-clipboard-banner"
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '8px 12px',
            borderRadius: 'var(--cw-radius-sm)',
            background: 'var(--cw-bg-subtle)',
            border: '1px solid var(--cw-border-subtle)',
            fontSize: '12px'
          }}
        >
          <span>
            {clipboard.intent === 'cut' ? 'Ready to move' : 'Ready to copy'}:{' '}
            <strong>{clipboard.entry.displayName}</strong> — choose a real folder to paste.
          </span>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              setClipboard(null);
              void onClearClipboard?.();
            }}
          >
            Cancel
          </Button>
        </div>
      ) : null}

      {/* Immediate Undo Banner for reliably reversible inclusion actions */}
      {undoBanner ? (
        <div
          role="status"
          data-testid="documents-undo-banner"
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '8px 12px',
            borderRadius: 'var(--cw-radius-sm)',
            background: 'var(--cw-bg-surface)',
            border: '1px solid var(--cw-border-strong)',
            fontSize: '13px'
          }}
        >
          <span>{undoBanner.label}</span>
          <div style={{ display: 'flex', gap: '6px' }}>
            <Button size="sm" variant="primary" onClick={() => void undoBanner.onUndo()}>
              Undo
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setUndoBanner(null)}>
              Dismiss
            </Button>
          </div>
        </div>
      ) : null}

      {feedbackError ? (
        <div
          role="alert"
          style={{
            padding: '8px 12px',
            borderRadius: 'var(--cw-radius-sm)',
            border: '1px solid var(--cw-status-danger)',
            background: 'var(--cw-bg-subtle)',
            fontSize: '13px',
            color: 'var(--cw-status-danger)'
          }}
        >
          {feedbackError}
        </div>
      ) : null}

      {/* Main Filename-Only Real-Folder Tree */}
      <div
        role="tree"
        aria-label="Project Documents files and folders"
        data-testid="documents-tree"
        style={{
          background: 'var(--cw-bg-surface)',
          border: '1px solid var(--cw-border-subtle)',
          borderRadius: 'var(--cw-radius-lg)',
          padding: 'var(--cw-space-3)',
          display: 'flex',
          flexDirection: 'column',
          gap: '2px'
        }}
      >
        {entries.length === 0 && loadState !== 'ready' ? (
          <ListStatus state={loadState} label="Project Documents" columns={2} onRetry={onReload} />
        ) : displayedTree.length === 0 ? (
          <div style={{ padding: 'var(--cw-space-6)', textAlign: 'center' }}>
            <p style={{ margin: '0 0 12px', fontSize: '14px', color: 'var(--cw-text-secondary)' }}>
              {canEdit
                ? 'Connect real folders or add individual formal Project files (contracts, permits, approvals) from your storage.'
                : 'No Project Documents are connected yet.'}
            </p>
            {canEdit && !isOffline ? (
              <div style={{ display: 'flex', justifyContent: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <Button size="sm" variant="secondary" onClick={() => void onAddFiles()}>
                  Add Files
                </Button>
                <Button size="sm" variant="secondary" onClick={() => void onAddFolder()}>
                  Add Folder
                </Button>
              </div>
            ) : null}
          </div>
        ) : (
          displayedTree.map((node) => renderNode(node))
        )}
      </div>

      {/* Right-click context menu (same policy as ⋯ overflow) */}
      <ContextMenu
        open={Boolean(menuEntry)}
        ariaLabel="Project document actions"
        x={contextMenu?.x ?? 0}
        y={contextMenu?.y ?? 0}
        items={menuEntry ? buildMenuItems(menuEntry) : []}
        onClose={() => setContextMenu(null)}
      />

      {/* Details Modal (Read-only automatically available physical info ONLY — NO editable metadata) */}
      <Dialog
        open={Boolean(detailsEntry)}
        title="Details" dismissOnOutsidePointer
        onClose={() => setDetailsEntry(null)}
      >
        {detailsEntry ? (
          <dl
            data-testid="document-details-list"
            style={{
              display: 'grid',
              gridTemplateColumns: '140px 1fr',
              gap: '8px 12px',
              margin: 0,
              fontSize: '13px'
            }}
          >
            <dt style={{ color: 'var(--cw-text-secondary)' }}>Filename</dt>
            <dd style={{ margin: 0, fontWeight: 500 }}>{detailsEntry.displayName}</dd>

            <dt style={{ color: 'var(--cw-text-secondary)' }}>Storage location</dt>
            <dd style={{ margin: 0 }}>
              {detailsEntry.availability === 'permission_revoked' ||
              detailsEntry.availability === 'provider_permission_revoked'
                ? 'Unavailable (no storage access)'
                : (detailsEntry.storageLocationLabel ?? detailsEntry.connectionDisplayName)}
            </dd>

            <dt style={{ color: 'var(--cw-text-secondary)' }}>File type</dt>
            <dd style={{ margin: 0 }}>
              {detailsEntry.fileType ??
                inferDocumentFileType(detailsEntry.displayName, detailsEntry.isDirectory)}
            </dd>

            {!detailsEntry.isDirectory ? (
              <>
                <dt style={{ color: 'var(--cw-text-secondary)' }}>File size</dt>
                <dd style={{ margin: 0 }}>{formatBytes(detailsEntry.fileSizeBytes)}</dd>
              </>
            ) : null}

            <dt style={{ color: 'var(--cw-text-secondary)' }}>Last modified</dt>
            <dd style={{ margin: 0 }}>{formatDate(detailsEntry.lastModifiedAt)}</dd>
          </dl>
        ) : null}
      </Dialog>

      {/* + New Folder Modal (requires explicit real storage destination; never creates virtual folder) */}
      <Dialog
        open={newFolderOpen}
        title="New Folder"
        onClose={() => setNewFolderOpen(false)}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <label style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '13px' }}>
            Folder name
            <input
              type="text"
              placeholder="e.g. Permits"
              value={newFolderName}
              onChange={(e) => setNewFolderName(e.target.value)}
              style={{
                padding: '6px 8px',
                borderRadius: 'var(--cw-radius-sm)',
                border: '1px solid var(--cw-border-strong)'
              }}
            />
          </label>
          <label style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '13px' }}>
            Real storage destination
            <select
              value={newFolderDestConnId}
              onChange={(e) => setNewFolderDestConnId(e.target.value)}
              style={{
                padding: '6px 8px',
                borderRadius: 'var(--cw-radius-sm)',
                border: '1px solid var(--cw-border-strong)'
              }}
            >
              <option value="">Select real storage destination…</option>
              {activeConnections.map((c) => (
                <option key={c.connectionId} value={c.connectionId}>
                  {c.displayName} ({c.providerKind})
                </option>
              ))}
            </select>
          </label>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
            <Button size="sm" variant="ghost" onClick={() => setNewFolderOpen(false)}>
              Cancel
            </Button>
            <Button
              size="sm"
              variant="primary"
              disabled={
                !newFolderName.trim() ||
                !isValidDocumentPhysicalDestination({ destinationConnectionId: newFolderDestConnId })
              }
              onClick={async () => {
                await onNewFolder({
                  destinationConnectionId: newFolderDestConnId,
                  parentIdentityId: newFolderParentId,
                  folderName: newFolderName.trim()
                });
                setNewFolderOpen(false);
              }}
            >
              Create Folder
            </Button>
          </div>
        </div>
      </Dialog>

      {/* Rename Modal (modifies actual physical filename) */}
      <Dialog
        open={Boolean(renameTarget)}
        title="Rename in Storage"
        onClose={() => setRenameTarget(null)}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <p style={{ margin: 0, fontSize: '12px', color: 'var(--cw-text-secondary)' }}>
            This renames the actual physical file in storage and updates all verified references.
          </p>
          <input
            type="text"
            aria-label="New filename"
            value={renameValue}
            onChange={(e) => setRenameValue(e.target.value)}
            style={{
              padding: '6px 8px',
              borderRadius: 'var(--cw-radius-sm)',
              border: '1px solid var(--cw-border-strong)'
            }}
          />
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
            <Button size="sm" variant="ghost" onClick={() => setRenameTarget(null)}>
              Cancel
            </Button>
            <Button
              size="sm"
              variant="primary"
              disabled={!renameTarget || !renameValue.trim()}
              onClick={async () => {
                if (!renameTarget) return;
                await onRenameEntry({
                  entry: renameTarget,
                  targetName: renameValue.trim(),
                  collisionPolicy: 'keep_both'
                });
                setRenameTarget(null);
              }}
            >
              Rename
            </Button>
          </div>
        </div>
      </Dialog>

      {/* Move to… / Copy to… Modal (real destination + Keep Both / Skip / Replace collision policy) */}
      <Dialog
        open={Boolean(transferTarget)}
        title={transferTarget?.operation === 'move' ? 'Move to…' : 'Copy to…'}
        onClose={() => setTransferTarget(null)}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <label style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '13px' }}>
            Real storage destination
            <select
              value={transferDestConnId}
              onChange={(e) => setTransferDestConnId(e.target.value)}
              style={{
                padding: '6px 8px',
                borderRadius: 'var(--cw-radius-sm)',
                border: '1px solid var(--cw-border-strong)'
              }}
            >
              <option value="">Choose destination…</option>
              {activeConnections.map((c) => (
                <option key={c.connectionId} value={c.connectionId}>
                  {c.displayName} ({c.providerKind})
                </option>
              ))}
            </select>
          </label>
          <label style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '13px' }}>
            Target filename
            <input
              type="text"
              value={transferTargetName}
              onChange={(e) => setTransferTargetName(e.target.value)}
              style={{
                padding: '6px 8px',
                borderRadius: 'var(--cw-radius-sm)',
                border: '1px solid var(--cw-border-strong)'
              }}
            />
          </label>
          <label style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '13px' }}>
            If a file with the same name exists
            <select
              value={transferCollision}
              onChange={(e) => setTransferCollision(e.target.value as CollisionPolicy)}
              style={{
                padding: '6px 8px',
                borderRadius: 'var(--cw-radius-sm)',
                border: '1px solid var(--cw-border-strong)'
              }}
            >
              <option value="keep_both">Keep Both (default)</option>
              <option value="skip">Skip</option>
              <option value="replace">Replace (overwrites existing file)</option>
            </select>
          </label>
          {transferCollision === 'replace' ? (
            <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px' }}>
              <input
                type="checkbox"
                checked={transferConfirmReplace}
                onChange={(e) => setTransferConfirmReplace(e.target.checked)}
              />
              Confirm overwriting an existing destination file
            </label>
          ) : null}
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
            <Button size="sm" variant="ghost" onClick={() => setTransferTarget(null)}>
              Cancel
            </Button>
            <Button
              size="sm"
              variant="primary"
              disabled={
                !transferTarget ||
                !transferDestConnId ||
                !transferTargetName.trim() ||
                (transferCollision === 'replace' && !transferConfirmReplace)
              }
              onClick={async () => {
                if (!transferTarget) return;
                await onMoveOrCopyEntry({
                  operation: transferTarget.operation,
                  entry: transferTarget.entry,
                  destinationConnectionId: transferDestConnId,
                  targetName: transferTargetName.trim(),
                  collisionPolicy: transferCollision,
                  confirmReplace: transferConfirmReplace
                });
                setTransferTarget(null);
              }}
            >
              {transferTarget?.operation === 'move' ? 'Move' : 'Copy'}
            </Button>
          </div>
        </div>
      </Dialog>

      {/* Delete from Storage Confirmation (Full Access + explicit physical impact; NO Undo promise) */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={`Delete "${deleteTarget?.displayName ?? ''}" from Storage?`}
        consequence={
          deleteTarget?.isDirectory
            ? 'This permanently deletes the real folder and all its descendants from customer storage (using provider/OS Trash where supported). Any Work Space, Library, or Note attachment references to these files will lose their physical source. This cannot be undone by Creative Work OS.'
            : 'This deletes the actual physical file from customer storage (using provider/OS Trash where supported). Any independent Work Space, Library, or Note attachment references to this file will be affected. This cannot be undone by Creative Work OS.'
        }
        confirmLabel="Delete from Storage"
        destructive
        onCancel={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (!deleteTarget) return;
          await onDeleteFromStorage(deleteTarget);
          setDeleteTarget(null);
        }}
      />

      {/* Manage Sources Modal */}
      <Dialog
        open={manageSourcesOpen}
        title="Manage Project Documents Sources"
        onClose={() => setManageSourcesOpen(false)}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          {connections.length === 0 ? (
            <p style={{ margin: 0, fontSize: '13px', color: 'var(--cw-text-secondary)' }}>
              No Project Documents sources connected yet.
            </p>
          ) : (
            connections.map((conn) => {
              const isDisconnected = Boolean(conn.disconnectedAt) || conn.state === 'disconnected';
              const disconnectedEntry = entries.find((e) => e.connectionId === conn.connectionId);
              return (
                <div
                  key={conn.connectionId}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '10px',
                    padding: '10px',
                    borderRadius: 'var(--cw-radius-sm)',
                    border: '1px solid var(--cw-border-subtle)'
                  }}
                >
                  <div>
                    <div style={{ fontSize: '13px', fontWeight: 600 }}>{conn.displayName}</div>
                    <div style={{ fontSize: '11px', color: 'var(--cw-text-secondary)' }}>
                      {conn.providerKind} · {isDisconnected ? 'Disconnected' : conn.state}
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                    {isDisconnected ? (
                      <>
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => void onReconnectSource(conn.connectionId)}
                        >
                          Reconnect
                        </Button>
                        {canFullAccess && disconnectedEntry ? (
                          <Button
                            size="sm"
                            variant="danger"
                            onClick={() =>
                              void onDiscardDisconnectedMetadata(disconnectedEntry.inclusionId)
                            }
                          >
                            Discard metadata
                          </Button>
                        ) : null}
                      </>
                    ) : (
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => setDisconnectTarget(conn)}
                      >
                        Disconnect
                      </Button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </Dialog>

      {/* Disconnect Source Confirmation */}
      <ConfirmDialog
        open={Boolean(disconnectTarget)}
        title={`Disconnect "${disconnectTarget?.displayName ?? ''}" from Project Documents?`}
        consequence="This removes the source from Project Documents visibility and Search/AI context. Physical files are never deleted, and recoverable source identity is preserved for verified reconnection. Other sections (such as Work Space) and your provider account remain unaffected."
        confirmLabel="Disconnect Source"
        destructive
        onCancel={() => setDisconnectTarget(null)}
        onConfirm={async () => {
          if (!disconnectTarget) return;
          await onDisconnectSource(disconnectTarget.connectionId);
          setDisconnectTarget(null);
        }}
      />

      {/* Locate File/Folder with explicit Use as Replacement approval */}
      <Dialog
        open={Boolean(locateTarget)}
        title={locateTarget?.isDirectory ? 'Locate Folder' : 'Locate File'}
        onClose={() => setLocateTarget(null)}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <p style={{ margin: 0, fontSize: '13px', color: 'var(--cw-text-secondary)' }}>
            The physical identity of "{locateTarget?.displayName}" could not be automatically verified.
            Select the real file/folder in storage to restore this reference without filename-only guessing.
          </p>
          <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px' }}>
            <input
              type="checkbox"
              checked={locateUseReplacement}
              onChange={(e) => setLocateUseReplacement(e.target.checked)}
            />
            Explicitly approve "Use as Replacement" if a different physical object is chosen
          </label>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
            <Button size="sm" variant="ghost" onClick={() => setLocateTarget(null)}>
              Cancel
            </Button>
            <Button
              size="sm"
              variant="primary"
              onClick={async () => {
                if (!locateTarget) return;
                await onLocateSource(locateTarget.physicalIdentityId, locateUseReplacement);
                setLocateTarget(null);
              }}
            >
              Locate…
            </Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
};
