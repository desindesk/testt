import { useFileDrop } from '../components/useFileDrop';
import { anchorPanelEnd, anchorPanelStart } from '../components/anchorPanel';
import { ContextMenu, contextMenuKeyboardAnchor, runContextActionShortcut, runSelectionShortcut, type MenuItem } from '../components/Overlays';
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
  isValidDocumentPhysicalDestination,
  resolveLibraryAllowedActions,
  searchLibraryEntries
} from '@cwos/domain';
import { Button } from '../components/Button';
import { ListStatus, type ListLoadState } from '../components/Loading';
import { SegmentedControl } from '../components/SegmentedControl';
import { StatusPill } from '../components/InputsAndPills';
import { ConfirmDialog, Dialog, PopoverMenu } from '../components/Overlays';
import { PinToggle } from '../components/PinToggle';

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
  onCopyToProject?: (input: {
    entry: LibraryEntry;
    destinationProjectId: string;
    destinationSectionScope: 'project_library' | 'work_space';
    destinationConnectionId: string;
    targetName: string;
  }) => Promise<void>;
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
  }) => Promise<void>;
  onRemoveInclusion: (inclusionId: string) => Promise<void>;
  onSetVisibility: (inclusionId: string, hiddenFromSection: boolean) => Promise<void>;
  onDeleteFromStorage: (entry: LibraryEntry) => Promise<void>;
  onDisconnectSource: (connectionId: string) => Promise<void>;
  onReconnectSource: (connectionId: string) => Promise<void>;
  onLocateSource: (sourceIdentityId: string, confirmUseAsReplacement: boolean) => Promise<void>;
  onDiscardDisconnectedMetadata: (inclusionId: string) => Promise<void>;
  onSetClipboard?: (intent: 'cut' | 'copy', entry: LibraryEntry) => Promise<void> | void;
  onClearClipboard?: () => Promise<void> | void;
  pinnedEntryIds?: ReadonlySet<string>;
  onTogglePinEntry?: (entry: LibraryEntry, currentlyPinned: boolean) => Promise<void> | void;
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

function thumbnailBadge(displayName: string, isDirectory: boolean): string {
  if (isDirectory) return '📁';
  const lower = displayName.toLowerCase();
  if (/\.(png|jpe?g|webp|gif|svg|tif|tiff)$/.test(lower)) return '🖼️';
  if (/\.pdf$/.test(lower)) return 'PDF';
  if (/\.(dwg|dxf|rvt|skp|3dm)$/.test(lower)) return 'CAD';
  return '📄';
}

/**
 * Phase 10 — Organisation Library & Project Library Shared Real-Folder Browser.
 * Authority: Product §§10–12, 15, 22–24; UX §§29, 33, 34.
 *
 * - List (default, ~44px thumbnail beside filename + ~2-line inline-editable file Description)
 * - Gallery (only alternate layout, one predictable larger thumbnail size — NO Small/Medium/Large controls)
 * - Continuous vertically scrolling real-folder hierarchy (folders NEVER have descriptions)
 * - Needs Attention (n) toggle filter (hidden when zero issues)
 */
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
  onAddFiles,
  onAddFolder,
  onNewFolder,
  onOpenFile,
  onSaveDescription,
  onCopyToProject,
  onRenameEntry,
  onMoveOrCopyEntry,
  onRemoveInclusion,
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
  const isAdminOrOwner = orgRole === 'admin' || orgRole === 'owner';
  const canManageSection =
    scope === 'organisation_library'
      ? orgLifecycle === 'active' && isAdminOrOwner
      : orgLifecycle === 'active' &&
        projectLifecycle === 'active' &&
        (projectAccess === 'edit' || projectAccess === 'full');
  const canFullDelete =
    scope === 'organisation_library'
      ? orgLifecycle === 'active' && isAdminOrOwner
      : orgLifecycle === 'active' && projectLifecycle === 'active' && projectAccess === 'full';

  const heading = title ?? (scope === 'organisation_library' ? 'Library' : 'Project Library');
  const removeLabel =
    scope === 'organisation_library' ? 'Remove from Library' : 'Remove from Project Library';

  const [searchQuery, setSearchQuery] = useState('');
  const [needsAttentionActive, setNeedsAttentionActive] = useState(false);
  const [includeHidden, setIncludeHidden] = useState(false);
  const [addMenuOpen, setAddMenuOpen] = useState(false);
  const [viewMenuOpen, setViewMenuOpen] = useState(false);
  const [expandedKeys, setExpandedKeys] = useState<Set<string>>(
    () => new Set(preferences.expandedFolderKeys)
  );
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [lastSelectedId, setLastSelectedId] = useState<string | null>(null);
  const [editingDescId, setEditingDescId] = useState<string | null>(null);
  const [editingDescValue, setEditingDescValue] = useState('');
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number; entry: LibraryEntry } | null>(
    null
  );
  const [clipboard, setClipboard] = useState<{ intent: 'cut' | 'copy'; entry: LibraryEntry } | null>(
    null
  );

  // Dialog states
  const [detailsEntry, setDetailsEntry] = useState<LibraryEntry | null>(null);
  const [newFolderOpen, setNewFolderOpen] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [newFolderDestConnId, setNewFolderDestConnId] = useState('');
  const [newFolderParentId, setNewFolderParentId] = useState<string | undefined>(undefined);
  const [renameTarget, setRenameTarget] = useState<LibraryEntry | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [copyToProjTarget, setCopyToProjTarget] = useState<{
    entry: LibraryEntry;
    destinationSectionScope: 'project_library' | 'work_space';
  } | null>(null);
  const [copyToProjId, setCopyToProjId] = useState(editableProjects[0]?.projectId ?? '');
  const [copyToDestConnId, setCopyToDestConnId] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<LibraryEntry | null>(null);
  const [manageSourcesOpen, setManageSourcesOpen] = useState(false);
  const [disconnectTarget, setDisconnectTarget] = useState<LibraryConnectionSummary | null>(null);
  const [locateTarget, setLocateTarget] = useState<LibraryEntry | null>(null);
  const [locateUseReplacement, setLocateUseReplacement] = useState(false);
  const [feedbackError, setFeedbackError] = useState<string | null>(null);
  const savedScrollYRef = useRef(0);

  const activeConnections = useMemo(
    () => connections.filter((c) => !c.disconnectedAt && c.state !== 'disconnected'),
    [connections]
  );

  const tree = useMemo(
    () => buildLibraryTree(entries, preferences.sortBy, includeHidden),
    [entries, preferences.sortBy, includeHidden]
  );

  const searchResults = useMemo(
    () => (searchQuery.trim() ? searchLibraryEntries(entries, searchQuery) : []),
    [entries, searchQuery]
  );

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
    setExpandedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      void onUpdatePreferences({ expandedFolderKeys: Array.from(next) });
      return next;
    });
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

  const handleAction = async (action: LibraryActionKind, entry: LibraryEntry) => {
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
        case 'edit_description':
          if (!entry.isDirectory) {
            setEditingDescId(entry.inclusionId);
            setEditingDescValue(entry.description ?? '');
          }
          break;
        case 'copy_to_project_library':
          setCopyToProjTarget({ entry, destinationSectionScope: 'project_library' });
          setCopyToProjId(editableProjects[0]?.projectId ?? '');
          setCopyToDestConnId(activeConnections[0]?.connectionId ?? '');
          break;
        case 'copy_to_work_space':
          setCopyToProjTarget({ entry, destinationSectionScope: 'work_space' });
          setCopyToProjId(editableProjects[0]?.projectId ?? '');
          setCopyToDestConnId(activeConnections[0]?.connectionId ?? '');
          break;
        case 'rename':
          setRenameTarget(entry);
          setRenameValue(entry.displayName);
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
          await onRemoveInclusion(entry.inclusionId);
          break;
        case 'hide_from_library':
          await onSetVisibility(entry.inclusionId, true);
          break;
        case 'show_in_library':
          await onSetVisibility(entry.inclusionId, false);
          break;
        case 'delete_from_storage':
          setDeleteTarget(entry);
          break;
        default:
          break;
      }
    } catch (err) {
      setFeedbackError(err instanceof Error ? err.message : 'Action failed');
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

  const buildMenuItems = (entry: LibraryEntry) => {
    const allowed = getAllowedActions(entry);
    const items: MenuItem[] = [];

    if (allowed.includes('open')) {
      items.push({ id: 'open', label: 'Open Original', onSelect: () => void handleAction('open', entry) });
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
    if (allowed.includes('copy_to_project_library') && onCopyToProject) {
      items.push({
        id: 'copy-proj-lib',
        label: 'Copy to Project Library…',
        onSelect: () => void handleAction('copy_to_project_library', entry)
      });
    }
    if (allowed.includes('copy_to_work_space') && onCopyToProject) {
      items.push({
        id: 'copy-ws',
        label: 'Copy to Work Space…',
        onSelect: () => void handleAction('copy_to_work_space', entry)
      });
    }
    if (allowed.includes('rename')) {
      items.push({ id: 'rename', label: 'Rename', onSelect: () => void handleAction('rename', entry) });
    }
    if (allowed.includes('cut')) {
      items.push({ id: 'cut', label: 'Cut', clipboardShortcut: 'X', onSelect: () => void handleAction('cut', entry) });
    }
    if (allowed.includes('copy')) {
      items.push({ id: 'copy', label: 'Copy', clipboardShortcut: 'C', onSelect: () => void handleAction('copy', entry) });
    }
    if (entry.isDirectory && canManageSection && !isOffline) {
      items.push({
        id: 'new-sub',
        label: '+ New Folder here',
        onSelect: () => {
          setContextMenu(null);
          setNewFolderName('');
          setNewFolderDestConnId(entry.connectionId);
          setNewFolderParentId(entry.physicalIdentityId);
          setNewFolderOpen(true);
        }
      });
      if (clipboard) {
        items.push({
          id: 'paste-here',
          label: `Paste "${clipboard.entry.displayName}" here`,
          onSelect: async () => {
            setContextMenu(null);
            await onMoveOrCopyEntry({
              operation: clipboard.intent === 'cut' ? 'move' : 'copy',
              entry: clipboard.entry,
              destinationConnectionId: entry.connectionId,
              destinationFolderId: entry.physicalIdentityId,
              targetName: clipboard.entry.displayName,
              collisionPolicy: 'keep_both'
            });
            setClipboard(null);
            await onClearClipboard?.();
          }
        });
      }
    }
    if (allowed.includes('remove_from_library')) {
      items.push({
        id: 'remove',
        label: removeLabel,
        onSelect: () => void handleAction('remove_from_library', entry)
      });
    }
    if (allowed.includes('hide_from_library')) {
      items.push({
        id: 'hide',
        label: 'Hide from Library',
        onSelect: () => void handleAction('hide_from_library', entry)
      });
    }
    if (allowed.includes('show_in_library')) {
      items.push({
        id: 'show',
        label: 'Show in Library',
        onSelect: () => void handleAction('show_in_library', entry)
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

  const commitInlineDescription = async (entry: LibraryEntry) => {
    const trimmed = editingDescValue.trim();
    setEditingDescId(null);
    if (entry.isDirectory) return;
    if (trimmed !== (entry.description ?? '')) {
      await onSaveDescription({ entry, description: trimmed });
    }
  };

  const renderDescriptionCell = (entry: LibraryEntry) => {
    // Folders NEVER have descriptions (Product §§11–12; UX §34.2)
    if (entry.isDirectory || !preferences.showDescriptions) return null;
    const canEditDesc = getAllowedActions(entry).includes('edit_description');

    if (editingDescId === entry.inclusionId && canEditDesc) {
      return (
        <input
          type="text"
          autoFocus
          aria-label={`Edit description for ${entry.displayName}`}
          data-testid={`library-desc-input-${entry.inclusionId}`}
          value={editingDescValue}
          onChange={(e) => setEditingDescValue(e.target.value)}
          onBlur={() => void commitInlineDescription(entry)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              void commitInlineDescription(entry);
            } else if (e.key === 'Escape') {
              // Escape cancels unsaved inline editing
              setEditingDescId(null);
            }
          }}
          onClick={(e) => e.stopPropagation()}
          style={{
            width: '100%',
            padding: '4px 6px',
            borderRadius: 'var(--cw-radius-sm)',
            border: '1px solid var(--cw-accent-primary)',
            font: 'inherit',
            fontSize: '13px'
          }}
        />
      );
    }

    return (
      <div
        data-testid={`library-desc-cell-${entry.inclusionId}`}
        onClick={(e) => {
          if (!canEditDesc) return;
          e.stopPropagation();
          setEditingDescId(entry.inclusionId);
          setEditingDescValue(entry.description ?? '');
        }}
        style={{
          fontSize: '13px',
          color: entry.description ? 'var(--cw-text-secondary)' : 'var(--cw-text-muted)',
          cursor: canEditDesc ? 'text' : 'default',
          display: '-webkit-box',
          WebkitLineClamp: 2,
          WebkitBoxOrient: 'vertical',
          overflow: 'hidden'
        }}
      >
        {entry.description || (canEditDesc ? 'Add description…' : '')}
      </div>
    );
  };

  const visibleSelectionIds = () => {
    const ids: string[] = [];
    const visit = (nodes: LibraryTreeNode[]) => {
      for (const node of nodes) {
        ids.push(node.entry.inclusionId);
        if (node.entry.isDirectory && expandedKeys.has(node.key)) visit(node.children);
      }
    };
    visit(tree);
    return ids;
  };

  const selectLibraryRow = (event: React.MouseEvent<HTMLElement>, entry: LibraryEntry) => {
    const id = entry.inclusionId;
    if (event.shiftKey && lastSelectedId) {
      const visible = visibleSelectionIds();
      const start = visible.indexOf(lastSelectedId);
      const end = visible.indexOf(id);
      if (start >= 0 && end >= 0) {
        setSelectedIds(new Set(visible.slice(Math.min(start, end), Math.max(start, end) + 1)));
        return;
      }
    }
    if (event.metaKey || event.ctrlKey) {
      setSelectedIds((previous) => {
        const next = new Set(previous);
        if (!next.delete(id)) next.add(id);
        return next;
      });
    } else {
      setSelectedIds(new Set([id]));
    }
    setLastSelectedId(id);
  };
  const handleLibrarySelectionKey = (event: React.KeyboardEvent<HTMLElement>) =>
    runSelectionShortcut(event, () => setSelectedIds(new Set(visibleSelectionIds())), () => setSelectedIds(new Set()));

  const [dropError, setDropError] = useState<string | null>(null);
  const canDragFiles = canManageSection && !isOffline && hasDesktopCompanion;
  const fileDrop = useFileDrop<LibraryEntry>((operation, entry, folder) => onMoveOrCopyEntry({
    operation, entry, destinationConnectionId: folder.connectionId, destinationFolderId: folder.physicalIdentityId,
    targetName: entry.displayName, collisionPolicy: 'keep_both'
  }), setDropError);
  /** Dragging a selected item takes the whole selection. */
  const dragSelection = (entry: LibraryEntry) =>
    selectedIds.has(entry.inclusionId) ? entries.filter((item) => selectedIds.has(item.inclusionId) && item.availability === 'available') : [entry];

  const renderTreeNodes = (nodes: LibraryTreeNode[]): React.ReactNode => {
    const folders = nodes.filter((n) => n.entry.isDirectory);
    const files = nodes.filter((n) => !n.entry.isDirectory);

    return (
      <>
        {folders.map((node) => {
          const isExpanded = expandedKeys.has(node.key);
          const menuItems = buildMenuItems(node.entry);
          return (
            <div key={node.key} data-testid={`library-folder-${node.entry.inclusionId}`}>
              <div
                className="cw-pinnable-row"
                role="treeitem"
                aria-expanded={isExpanded}
                tabIndex={0}
                aria-selected={selectedIds.has(node.entry.inclusionId)}
                onClick={(event) => selectLibraryRow(event, node.entry)}
                onDoubleClick={() => toggleFolder(node.key)}
                onKeyDown={(event) => {
                  if (event.target !== event.currentTarget || handleLibrarySelectionKey(event)) return;
                  if (runContextActionShortcut(event, () => buildMenuItems(node.entry), selectedIds.size <= 1)) return;
                  const anchor = contextMenuKeyboardAnchor(event);
                  if (anchor) setContextMenu({ ...anchor, entry: node.entry });
                  else if (event.target === event.currentTarget && event.key === 'Enter') toggleFolder(node.key);
                }}
                onContextMenu={(e) => {
                  e.preventDefault();
                  setContextMenu({ x: e.clientX, y: e.clientY, entry: node.entry });
                }}
                {...fileDrop.source(canDragFiles && node.entry.availability === 'available', () => dragSelection(node.entry))}
                {...fileDrop.target(canDragFiles, node.entry)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '8px 10px',
                  paddingLeft: `${10 + node.depth * 20}px`,
                  borderRadius: 'var(--cw-radius-sm)',
                  background: 'transparent',
                  border: '1px solid transparent',
                  cursor: 'pointer'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <button
                    type="button"
                    aria-label={isExpanded ? `Collapse ${node.entry.displayName}` : `Expand ${node.entry.displayName}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleFolder(node.key);
                    }}
                    style={{ border: 'none', background: 'transparent', cursor: 'pointer', fontSize: '12px' }}
                  >
                    {isExpanded ? '▾' : '▸'}
                  </button>
                  <span aria-hidden="true">📁</span>
                  <strong style={{ fontSize: '14px' }}>{node.entry.displayName}</strong>
                  {node.entry.availability !== 'available' ? (
                    <StatusPill tone="warning">Last-known contents</StatusPill>
                  ) : null}
                </div>
                <div
                  style={{ display: 'flex', alignItems: 'center', gap: '2px', flexShrink: 0 }}
                  onClick={(e) => e.stopPropagation()}
                >
                  {canPinEntry(node.entry) && onTogglePinEntry ? (
                    <PinToggle
                      pinned={Boolean(pinnedEntryIds?.has(node.entry.inclusionId))}
                      itemLabel={node.entry.displayName}
                      visibility="reveal"
                      testId={`library-pin-btn-${node.entry.inclusionId}`}
                      onToggle={() => onTogglePinEntry(node.entry, Boolean(pinnedEntryIds?.has(node.entry.inclusionId)))}
                    />
                  ) : null}
                  {menuItems.length > 0 ? (
                    <PopoverMenu
                      triggerLabel="⋯"
                      ariaLabel={`Actions for ${node.entry.displayName}`}
                      items={menuItems}
                    />
                  ) : null}
                </div>
              </div>
              {isExpanded ? (
                <div role="group">
                  {node.children.length === 0 ? (
                    <div
                      style={{
                        padding: '6px 10px',
                        paddingLeft: `${36 + (node.depth + 1) * 20}px`,
                        fontSize: '12px',
                        color: 'var(--cw-text-secondary)'
                      }}
                    >
                      Empty folder
                    </div>
                  ) : (
                    renderTreeNodes(node.children)
                  )}
                </div>
              ) : null}
            </div>
          );
        })}

        {/* Files: List view (default, ~44px thumbnail + Description) OR Gallery view (one predictable larger card size) */}
        {files.length > 0 ? (
          preferences.layout === 'gallery' ? (
            <div
              data-testid="library-gallery-grid"
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))',
                gap: '12px',
                padding: '8px 10px',
                paddingLeft: `${10 + (files[0]?.depth ?? 0) * 20}px`
              }}
            >
              {files.map((node) => {
                const { entry } = node;
                const isSelected = selectedIds.has(entry.inclusionId);
                const menuItems = buildMenuItems(entry);
                return (
                  <div
                    key={node.key}
                    className="cw-pinnable-row cw-virtual-row"
                    data-testid={`library-file-${entry.inclusionId}`}
                    tabIndex={0}
                    {...fileDrop.source(canDragFiles && entry.availability === 'available', () => dragSelection(entry))}
                    onClick={(event) => selectLibraryRow(event, entry)}
                    onDoubleClick={() => void handleAction('open', entry)}
                    onKeyDown={(e) => {
                      if (e.target !== e.currentTarget || handleLibrarySelectionKey(e)) return;
                      if (runContextActionShortcut(e, () => buildMenuItems(entry), selectedIds.size <= 1)) return;
                      const anchor = contextMenuKeyboardAnchor(e);
                      if (anchor) {
                        setContextMenu({ ...anchor, entry });
                        return;
                      }
                      if (e.key === 'Enter') void handleAction('open', entry);
                    }}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      setContextMenu({ x: e.clientX, y: e.clientY, entry });
                    }}
                    style={{
                      border: `1px solid ${isSelected ? 'var(--cw-accent-primary)' : 'var(--cw-border-subtle)'}`,
                      borderRadius: 'var(--cw-radius-md)',
                      padding: '10px',
                      background: 'var(--cw-bg-canvas)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '8px',
                      cursor: 'pointer'
                    }}
                  >
                    <div
                      style={{
                        height: '110px',
                        borderRadius: 'var(--cw-radius-sm)',
                        background: 'var(--cw-bg-subtle)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: '26px',
                        fontWeight: 600,
                        color: 'var(--cw-text-secondary)'
                      }}
                    >
                      {thumbnailBadge(entry.displayName, false)}
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '4px' }}>
                      <span
                        style={{
                          fontSize: '13px',
                          fontWeight: 500,
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap'
                        }}
                      >
                        {entry.displayName}
                      </span>
                      <div
                        style={{ display: 'flex', alignItems: 'center', gap: '2px', flexShrink: 0 }}
                        onClick={(e) => e.stopPropagation()}
                      >
                        {canPinEntry(entry) && onTogglePinEntry ? (
                          <PinToggle
                            pinned={Boolean(pinnedEntryIds?.has(entry.inclusionId))}
                            itemLabel={entry.displayName}
                            visibility="reveal"
                            testId={`library-pin-btn-${entry.inclusionId}`}
                            onToggle={() => onTogglePinEntry(entry, Boolean(pinnedEntryIds?.has(entry.inclusionId)))}
                          />
                        ) : null}
                        <PopoverMenu
                          triggerLabel="⋯"
                          ariaLabel={`Actions for ${entry.displayName}`}
                          items={menuItems}
                        />
                      </div>
                    </div>
                    {renderDescriptionCell(entry)}
                  </div>
                );
              })}
            </div>
          ) : (
            files.map((node) => {
              const { entry } = node;
              const isSelected = selectedIds.has(entry.inclusionId);
              const menuItems = buildMenuItems(entry);
              return (
                <div
                  key={node.key}
                  className="cw-pinnable-row cw-virtual-row"
                  data-testid={`library-file-${entry.inclusionId}`}
                  role="treeitem"
                  aria-selected={isSelected}
                  tabIndex={0}
                  {...fileDrop.source(canDragFiles && entry.availability === 'available', () => dragSelection(entry))}
                  onClick={(event) => selectLibraryRow(event, entry)}
                  onDoubleClick={() => void handleAction('open', entry)}
                  onKeyDown={(e) => {
                    if (e.target !== e.currentTarget || handleLibrarySelectionKey(e)) return;
                      if (runContextActionShortcut(e, () => buildMenuItems(entry), selectedIds.size <= 1)) return;
                    const anchor = contextMenuKeyboardAnchor(e);
                    if (anchor) {
                      setContextMenu({ ...anchor, entry });
                      return;
                    }
                    if (e.key === 'Enter') void handleAction('open', entry);
                  }}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    setContextMenu({ x: e.clientX, y: e.clientY, entry });
                  }}
                  style={{
                    display: 'grid',
                    gridTemplateColumns: preferences.showDescriptions
                      ? 'minmax(200px, 1.2fr) minmax(180px, 1.5fr) auto'
                      : '1fr auto',
                    alignItems: 'center',
                    gap: '12px',
                    padding: '8px 10px',
                    paddingLeft: `${26 + node.depth * 20}px`,
                    borderRadius: 'var(--cw-radius-sm)',
                    background: isSelected ? 'var(--cw-bg-subtle)' : 'transparent',
                    cursor: 'pointer'
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
                    {/* Small ~44px thumbnail immediately beside actual filename */}
                    <div
                      aria-hidden="true"
                      style={{
                        width: '44px',
                        height: '44px',
                        flexShrink: 0,
                        borderRadius: 'var(--cw-radius-sm)',
                        background: 'var(--cw-bg-subtle)',
                        border: '1px solid var(--cw-border-subtle)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: '12px',
                        fontWeight: 600,
                        color: 'var(--cw-text-secondary)'
                      }}
                    >
                      {thumbnailBadge(entry.displayName, false)}
                    </div>
                    <div style={{ minWidth: 0 }}>
                      <div
                        style={{
                          fontSize: '14px',
                          fontWeight: 500,
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap'
                        }}
                      >
                        {entry.displayName}
                      </div>
                      {node.hasDuplicateNameAtLevel ? (
                        <div style={{ fontSize: '11px', color: 'var(--cw-text-secondary)' }}>
                          {entry.connectionDisplayName}
                        </div>
                      ) : null}
                    </div>
                  </div>
                  {preferences.showDescriptions ? renderDescriptionCell(entry) : null}
                  <div
                    style={{ display: 'flex', alignItems: 'center', gap: '2px', flexShrink: 0 }}
                    onClick={(e) => e.stopPropagation()}
                  >
                    {canPinEntry(entry) && onTogglePinEntry ? (
                      <PinToggle
                        pinned={Boolean(pinnedEntryIds?.has(entry.inclusionId))}
                        itemLabel={entry.displayName}
                        visibility="reveal"
                        testId={`library-pin-btn-${entry.inclusionId}`}
                        onToggle={() => onTogglePinEntry(entry, Boolean(pinnedEntryIds?.has(entry.inclusionId)))}
                      />
                    ) : null}
                    <PopoverMenu
                      triggerLabel="⋯"
                      ariaLabel={`Actions for ${entry.displayName}`}
                      items={menuItems}
                    />
                  </div>
                </div>
              );
            })
          )
        ) : null}
      </>
    );
  };


  const menuEntry = contextMenu ? entries.find((entry) => entry.inclusionId === contextMenu.entry.inclusionId) : undefined;

  return (
    <div
      data-testid={scope === 'organisation_library' ? 'org-library-view' : 'project-library-view'}
      style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-4)' }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
        <h2 style={{ margin: 0, fontSize: '18px', fontWeight: 600 }}>{heading}</h2>
        {isOffline ? (
          <StatusPill tone="warning">Offline — showing permitted last-known hierarchy</StatusPill>
        ) : null}
      </div>

      {/* Search Library… + Conditional Needs Attention (n) */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flex: '1 1 260px', maxWidth: '420px' }}>
          <input
            type="search"
            aria-label="Search Library"
            data-testid="library-search-input"
            placeholder="Search Library…"
            value={searchQuery}
            onChange={(e) => {
              if (!searchQuery && e.target.value && typeof window !== 'undefined') {
                savedScrollYRef.current = window.scrollY;
              }
              setSearchQuery(e.target.value);
              if (!e.target.value && typeof window !== 'undefined') {
                setTimeout(() => window.scrollTo(0, savedScrollYRef.current), 0);
              }
            }}
            style={{
              width: '100%',
              padding: '6px 10px',
              borderRadius: 'var(--cw-radius-md)',
              border: '1px solid var(--cw-border-strong)',
              background: 'var(--cw-bg-surface)',
              font: 'inherit',
              fontSize: '13px'
            }}
          />
          {searchQuery ? (
            <Button size="sm" variant="ghost" onClick={() => setSearchQuery('')}>
              Clear
            </Button>
          ) : null}
        </div>

        {/* Needs Attention (n) appears ONLY when actionable issues exist */}
        {needsAttention.count > 0 ? (
          <Button
            size="sm"
            variant={needsAttentionActive ? 'primary' : 'secondary'}
            data-testid="library-needs-attention-btn"
            onClick={() => setNeedsAttentionActive((v) => !v)}
          >
            Needs Attention ({needsAttention.count})
          </Button>
        ) : null}
      </div>

      {/* Toolbar: + Add ▾ · + New Folder · View ▾ · ⋯ */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          {canManageSection ? (
            <>
              <div style={{ position: 'relative' }}>
                <Button
                  size="sm"
                  variant="primary"
                  disabled={isOffline}
                  data-testid="library-add-btn"
                  onClick={() => {
                    setAddMenuOpen((o) => !o);
                    setViewMenuOpen(false);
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
                data-testid="library-new-folder-btn"
                onClick={() => {
                  setNewFolderName('');
                  setNewFolderParentId(undefined);
                  setNewFolderDestConnId(
                    activeConnections.length === 1 ? activeConnections[0]!.connectionId : ''
                  );
                  setNewFolderOpen(true);
                }}
              >
                + New Folder
              </Button>
            </>
          ) : null}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <div style={{ position: 'relative' }}>
            <Button
              size="sm"
              variant="secondary"
              data-testid="library-view-btn"
              onClick={() => {
                setViewMenuOpen((o) => !o);
                setAddMenuOpen(false);
              }}
            >
              View ▾
            </Button>
            {viewMenuOpen ? (
              <div
                ref={anchorPanelEnd}
                role="menu"
                data-testid="library-view-menu"
                style={{
                  position: 'absolute',
                  right: 0,
                  top: '100%',
                  marginTop: '4px',
                  zIndex: 25,
                  minWidth: '220px',
                  background: 'var(--cw-bg-surface)',
                  border: '1px solid var(--cw-border-strong)',
                  borderRadius: 'var(--cw-radius-md)',
                  boxShadow: 'var(--cw-shadow-md)',
                  padding: '8px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '6px'
                }}
              >
                <div style={{ fontSize: '11px', fontWeight: 600, color: 'var(--cw-text-secondary)' }}>
                  Layout
                </div>
                <SegmentedControl
                  mode="group"
                  size="sm"
                  ariaLabel="Library layout"
                  value={preferences.layout}
                  onChange={(mode) => {
                    void onUpdatePreferences({ layout: mode });
                    setViewMenuOpen(false);
                  }}
                  options={[
                    { id: 'list', label: 'List' },
                    { id: 'gallery', label: 'Gallery' }
                  ]}
                />

                <div style={{ borderTop: '1px solid var(--cw-border-subtle)', margin: '2px 0' }} />
                <div style={{ fontSize: '11px', fontWeight: 600, color: 'var(--cw-text-secondary)' }}>
                  Sort
                </div>
                {(
                  [
                    { id: 'name_asc', label: 'Name A–Z' },
                    { id: 'name_za', label: 'Name Z–A' },
                    { id: 'date_modified', label: 'Date Modified' },
                    { id: 'file_type', label: 'File Type' }
                  ] as Array<{ id: LibrarySortOption; label: string }>
                ).map((opt) => (
                  <Button
                    key={opt.id}
                    size="sm"
                    variant={preferences.sortBy === opt.id ? 'secondary' : 'ghost'}
                    onClick={() => {
                      void onUpdatePreferences({ sortBy: opt.id });
                      setViewMenuOpen(false);
                    }}
                  >
                    {opt.label}
                  </Button>
                ))}

                <div style={{ borderTop: '1px solid var(--cw-border-subtle)', margin: '2px 0' }} />
                <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '13px' }}>
                  <input
                    type="checkbox"
                    checked={preferences.showDescriptions}
                    onChange={(e) => void onUpdatePreferences({ showDescriptions: e.target.checked })}
                  />
                  Show file descriptions
                </label>
              </div>
            ) : null}
          </div>

          {canManageSection ? (
            <PopoverMenu
              triggerLabel="⋯"
              ariaLabel="Library actions"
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
                    void onReload(next);
                  }
                }
              ]}
            />
          ) : null}
        </div>
      </div>

      {feedbackError ? (
        <div
          role="alert"
          style={{
            padding: '8px 12px',
            borderRadius: 'var(--cw-radius-sm)',
            border: '1px solid var(--cw-status-danger)',
            fontSize: '13px',
            color: 'var(--cw-status-danger)'
          }}
        >
          {feedbackError}
        </div>
      ) : null}

      {/* Main Content: Needs Attention Filter OR Search Results OR Continuous Real-Folder Hierarchy */}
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
            <strong>Actionable Issues ({needsAttention.count})</strong>
            <Button size="sm" variant="ghost" onClick={() => setNeedsAttentionActive(false)}>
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
                      size="sm"
                      variant="secondary"
                      onClick={() => void onReconnectSource(issue.connectionId)}
                    >
                      Reconnect Storage
                    </Button>
                  ) : issue.affectedEntries[0] ? (
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => {
                        setLocateTarget(issue.affectedEntries[0]!);
                        setLocateUseReplacement(false);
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
      ) : searchQuery.trim() ? (
        <div
          data-testid="library-search-results"
          style={{
            background: 'var(--cw-bg-surface)',
            border: '1px solid var(--cw-border-subtle)',
            borderRadius: 'var(--cw-radius-lg)',
            padding: 'var(--cw-space-4)',
            display: 'flex',
            flexDirection: 'column',
            gap: '8px'
          }}
        >
          <div style={{ fontSize: '12px', color: 'var(--cw-text-secondary)' }}>
            {searchResults.length} matching {searchResults.length === 1 ? 'item' : 'items'} in {heading}
          </div>
          {searchResults.map((entry) => (
            <div
              key={entry.inclusionId}
              onDoubleClick={() => void handleAction('open', entry)}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '12px',
                padding: '8px',
                borderRadius: 'var(--cw-radius-sm)',
                border: '1px solid var(--cw-border-subtle)'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <div
                  style={{
                    width: '40px',
                    height: '40px',
                    borderRadius: 'var(--cw-radius-sm)',
                    background: 'var(--cw-bg-subtle)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: '12px'
                  }}
                >
                  {thumbnailBadge(entry.displayName, entry.isDirectory)}
                </div>
                <div>
                  <div style={{ fontSize: '14px', fontWeight: 500 }}>{entry.displayName}</div>
                  {entry.description ? (
                    <div style={{ fontSize: '12px', color: 'var(--cw-text-secondary)' }}>{entry.description}</div>
                  ) : null}
                  {entry.storageLocationLabel ? (
                    <div style={{ fontSize: '11px', color: 'var(--cw-text-muted)' }}>
                      {entry.storageLocationLabel}
                    </div>
                  ) : null}
                </div>
              </div>
              {!entry.isDirectory ? (
                <Button size="sm" variant="ghost" onClick={() => void handleAction('open', entry)}>
                  Open
                </Button>
              ) : null}
            </div>
          ))}
        </div>
      ) : (
        <div
          role="tree"
          aria-label={`${heading} files and folders`}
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
          {preferences.layout === 'list' && tree.length > 0 ? (
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: preferences.showDescriptions
                  ? 'minmax(200px, 1.2fr) minmax(180px, 1.5fr) auto'
                  : '1fr auto',
                padding: '6px 10px',
                borderBottom: '1px solid var(--cw-border-subtle)',
                fontSize: '12px',
                fontWeight: 600,
                color: 'var(--cw-text-secondary)'
              }}
            >
              <span>Name / Thumbnail</span>
              {preferences.showDescriptions ? <span>Description</span> : null}
              <span />
            </div>
          ) : null}
          {fileDrop.dialog}
          {dropError ? <p role="alert" className="cw-chat-notice">{dropError} <Button size="sm" variant="ghost" onClick={() => setDropError(null)}>Dismiss</Button></p> : null}
          {entries.length === 0 && loadState !== 'ready' ? (
            <ListStatus state={loadState} label="Library files" columns={2} onRetry={() => void onReload(false)} />
          ) : tree.length === 0 ? (
            <div style={{ padding: 'var(--cw-space-6)', textAlign: 'center' }}>
              <p style={{ margin: 0, fontSize: '14px', color: 'var(--cw-text-secondary)' }}>
                {canManageSection
                  ? `Add real folders or individual files to build your ${heading}.`
                  : `No items have been connected to ${heading} yet.`}
              </p>
            </div>
          ) : (
            renderTreeNodes(tree)
          )}
        </div>
      )}

      {/* Right-click context menu */}
      <ContextMenu
        open={Boolean(menuEntry)}
        ariaLabel="Library item actions"
        x={contextMenu?.x ?? 0}
        y={contextMenu?.y ?? 0}
        items={menuEntry ? buildMenuItems(menuEntry) : []}
        onClose={() => setContextMenu(null)}
      />

      {/* Details Dialog */}
      <Dialog open={Boolean(detailsEntry)} title="Details" dismissOnOutsidePointer onClose={() => setDetailsEntry(null)}>
        {detailsEntry ? (
          <dl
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
            <dd style={{ margin: 0 }}>{detailsEntry.storageLocationLabel ?? 'Unavailable'}</dd>
            <dt style={{ color: 'var(--cw-text-secondary)' }}>File type</dt>
            <dd style={{ margin: 0 }}>
              {detailsEntry.fileType ?? inferDocumentFileType(detailsEntry.displayName, detailsEntry.isDirectory)}
            </dd>
            {!detailsEntry.isDirectory ? (
              <>
                <dt style={{ color: 'var(--cw-text-secondary)' }}>File size</dt>
                <dd style={{ margin: 0 }}>{formatBytes(detailsEntry.fileSizeBytes)}</dd>
                <dt style={{ color: 'var(--cw-text-secondary)' }}>Description</dt>
                <dd style={{ margin: 0 }}>{detailsEntry.description || 'None'}</dd>
                <dt style={{ color: 'var(--cw-text-secondary)' }}>Description updated</dt>
                <dd style={{ margin: 0 }}>{formatDate(detailsEntry.descriptionUpdatedAt)}</dd>
              </>
            ) : null}
            <dt style={{ color: 'var(--cw-text-secondary)' }}>Last modified</dt>
            <dd style={{ margin: 0 }}>{formatDate(detailsEntry.lastModifiedAt)}</dd>
          </dl>
        ) : null}
      </Dialog>

      {/* New Folder Dialog */}
      <Dialog open={newFolderOpen} title="New Folder" onClose={() => setNewFolderOpen(false)}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <input
            type="text"
            placeholder="Folder name"
            value={newFolderName}
            onChange={(e) => setNewFolderName(e.target.value)}
            style={{ padding: '6px 8px', borderRadius: 'var(--cw-radius-sm)', border: '1px solid var(--cw-border-strong)' }}
          />
          <select
            value={newFolderDestConnId}
            onChange={(e) => setNewFolderDestConnId(e.target.value)}
            style={{ padding: '6px 8px', borderRadius: 'var(--cw-radius-sm)', border: '1px solid var(--cw-border-strong)' }}
          >
            <option value="">Select real storage destination…</option>
            {activeConnections.map((c) => (
              <option key={c.connectionId} value={c.connectionId}>
                {c.displayName} ({c.providerKind})
              </option>
            ))}
          </select>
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

      {/* Copy to Project (Copy-First Rule) Dialog */}
      <Dialog
        open={Boolean(copyToProjTarget)}
        title={
          copyToProjTarget?.destinationSectionScope === 'work_space'
            ? 'Copy to Project Work Space'
            : 'Copy to Project Library'
        }
        onClose={() => setCopyToProjTarget(null)}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <p style={{ margin: 0, fontSize: '12px', color: 'var(--cw-text-secondary)' }}>
            Creates an independent physical copy in the destination Project storage. The original source master remains untouched.
          </p>
          <select
            value={copyToProjId}
            onChange={(e) => setCopyToProjId(e.target.value)}
            style={{ padding: '6px 8px', borderRadius: 'var(--cw-radius-sm)', border: '1px solid var(--cw-border-strong)' }}
          >
            <option value="">Select destination Project…</option>
            {editableProjects.map((p) => (
              <option key={p.projectId} value={p.projectId}>
                {p.projectName}
              </option>
            ))}
          </select>
          <select
            value={copyToDestConnId}
            onChange={(e) => setCopyToDestConnId(e.target.value)}
            style={{ padding: '6px 8px', borderRadius: 'var(--cw-radius-sm)', border: '1px solid var(--cw-border-strong)' }}
          >
            <option value="">Select real storage destination…</option>
            {activeConnections.map((c) => (
              <option key={c.connectionId} value={c.connectionId}>
                {c.displayName} ({c.providerKind})
              </option>
            ))}
          </select>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
            <Button size="sm" variant="ghost" onClick={() => setCopyToProjTarget(null)}>
              Cancel
            </Button>
            <Button
              size="sm"
              variant="primary"
              disabled={!copyToProjTarget || !copyToProjId || !copyToDestConnId}
              onClick={async () => {
                if (!copyToProjTarget || !onCopyToProject) return;
                await onCopyToProject({
                  entry: copyToProjTarget.entry,
                  destinationProjectId: copyToProjId,
                  destinationSectionScope: copyToProjTarget.destinationSectionScope,
                  destinationConnectionId: copyToDestConnId,
                  targetName: copyToProjTarget.entry.displayName
                });
                setCopyToProjTarget(null);
              }}
            >
              Create Physical Copy
            </Button>
          </div>
        </div>
      </Dialog>

      {/* Rename Dialog */}
      <Dialog open={Boolean(renameTarget)} title="Rename in Storage" onClose={() => setRenameTarget(null)}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <input
            type="text"
            value={renameValue}
            onChange={(e) => setRenameValue(e.target.value)}
            style={{ padding: '6px 8px', borderRadius: 'var(--cw-radius-sm)', border: '1px solid var(--cw-border-strong)' }}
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

      {/* Delete from Storage Confirmation */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={`Delete "${deleteTarget?.displayName ?? ''}" from Storage?`}
        consequence="This permanently deletes the real physical file/folder from customer storage (preferring provider/OS Trash where supported). Independent references across Work Space, Documents, Notes, or Libraries will lose their physical source. This cannot be undone by Creative Work OS."
        confirmLabel="Delete from Storage"
        destructive
        onCancel={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (!deleteTarget) return;
          await onDeleteFromStorage(deleteTarget);
          setDeleteTarget(null);
        }}
      />

      {/* Manage Sources Dialog */}
      <Dialog
        open={manageSourcesOpen}
        title={`Manage ${heading} Sources`}
        onClose={() => setManageSourcesOpen(false)}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          {connections.length === 0 ? (
            <p style={{ margin: 0, fontSize: '13px', color: 'var(--cw-text-secondary)' }}>
              No sources connected yet.
            </p>
          ) : (
            connections.map((conn) => {
              const isDisconnected = Boolean(conn.disconnectedAt) || conn.state === 'disconnected';
              const entryForConn = entries.find((e) => e.connectionId === conn.connectionId);
              return (
                <div
                  key={conn.connectionId}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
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
                  <div style={{ display: 'flex', gap: '6px' }}>
                    {isDisconnected ? (
                      <>
                        <Button size="sm" variant="secondary" onClick={() => void onReconnectSource(conn.connectionId)}>
                          Reconnect
                        </Button>
                        {canFullDelete && entryForConn ? (
                          <Button
                            size="sm"
                            variant="danger"
                            onClick={() => void onDiscardDisconnectedMetadata(entryForConn.inclusionId)}
                          >
                            Discard metadata
                          </Button>
                        ) : null}
                      </>
                    ) : (
                      <Button size="sm" variant="secondary" onClick={() => setDisconnectTarget(conn)}>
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
        title={`Disconnect "${disconnectTarget?.displayName ?? ''}"?`}
        consequence="Removes this source from Library visibility and Search/AI. Physical files are never deleted, and other sections or your provider account remain unaffected."
        confirmLabel="Disconnect Source"
        destructive
        onCancel={() => setDisconnectTarget(null)}
        onConfirm={async () => {
          if (!disconnectTarget) return;
          await onDisconnectSource(disconnectTarget.connectionId);
          setDisconnectTarget(null);
        }}
      />

      {/* Locate File/Folder with Use as Replacement */}
      <Dialog open={Boolean(locateTarget)} title="Locate Source" onClose={() => setLocateTarget(null)}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <p style={{ margin: 0, fontSize: '13px', color: 'var(--cw-text-secondary)' }}>
            Select the real object in storage to verify identity for "{locateTarget?.displayName}". Filename matching alone is never used.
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
