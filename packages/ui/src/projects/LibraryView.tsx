import { useFileDrop } from '../components/useFileDrop';
import { useRowKeys } from '../components/useRowKeys';
import { useNarrow } from '../components/useNarrow';
import { showToast } from '../components/Toast';
import { SelectionBar } from '../components/SelectionBar';
import { ViewHeading, ViewPanel, ViewSelect } from '../components/ViewPanel';
import { formatDateTime } from '../components/dateTime';
import {
  DeleteFileDialog, eachFile, FileDetails, isReachable, FileProblems, fileSizeText, folderPlaces, LocateDialog, NewFolderDialog, OpenElsewhereDialog, RenameDialog, SourcesDialog, TransferDialog,
  type FileFailure, type FilePlace
} from './FileParts';
import { ChevronIcon, FileIcon, FolderIcon, PictureIcon } from '../components/Icons';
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
  resolveLibraryAllowedActions,
  searchLibraryEntries
} from '@cwos/domain';
import { Button } from '../components/Button';
import { ListStatus, type ListLoadState } from '../components/Loading';
import { SegmentedControl } from '../components/SegmentedControl';
import { StatusPill } from '../components/InputsAndPills';
import { ContextualState } from '../components/StructureAndForms';
import { Dialog, PopoverMenu } from '../components/Overlays';
import { PinToggle } from '../components/PinToggle';
import { Input, Select, Checkbox, Button as AntButton } from 'antd';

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
  /** A link that opens this file in the desktop app. Given only in a browser. */
  appLink?: (entry: LibraryEntry) => string;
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
    crossProviderApproved?: boolean;
  }) => Promise<void>;
  onRemoveInclusion: (inclusionId: string) => Promise<void>;
  onRestoreInclusion: (inclusionId: string) => Promise<void>;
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

function thumbnailBadge(displayName: string, isDirectory: boolean): React.ReactNode {
  if (isDirectory) return <FolderIcon />;
  const lower = displayName.toLowerCase();
  if (/\.(png|jpe?g|webp|gif|svg|tif|tiff)$/.test(lower)) return <PictureIcon />;
  if (/\.pdf$/.test(lower)) return 'PDF';
  if (/\.(dwg|dxf|rvt|skp|3dm)$/.test(lower)) return 'CAD';
  return <FileIcon />;
}

/** Library and Project Library: real folders, a picture and a description for each file, as a list or a gallery (UX-105 to 111). */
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
  appLink,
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
  const phone = useNarrow();
  const [selecting, setSelecting] = useState(false);
  const [failures, setFailures] = useState<{ total: number; list: FileFailure[] } | null>(null);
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
  const [newFolder, setNewFolder] = useState<{ parent: LibraryEntry | null } | null>(null);
  const [renameTarget, setRenameTarget] = useState<LibraryEntry | null>(null);
  const [transfer, setTransfer] = useState<{ operation: 'move' | 'copy'; files: LibraryEntry[] } | null>(null);
  const [elsewhere, setElsewhere] = useState<LibraryEntry | null>(null);
  const [copyToProjTarget, setCopyToProjTarget] = useState<{
    entry: LibraryEntry;
    destinationSectionScope: 'project_library' | 'work_space';
  } | null>(null);
  const [copyToProjId, setCopyToProjId] = useState(editableProjects[0]?.projectId ?? '');
  const [copyToDestConnId, setCopyToDestConnId] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<LibraryEntry | null>(null);
  const [manageSourcesOpen, setManageSourcesOpen] = useState(false);
  const [locateTarget, setLocateTarget] = useState<LibraryEntry | null>(null);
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
          showToast(`${entry.displayName} is removed from the Library. The ${entry.isDirectory ? 'folder' : 'file'} stays in your storage.`,
            () => onRestoreInclusion(entry.inclusionId).catch(() => showToast(`${entry.displayName} could not be brought back. Try again.`)));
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
        label: 'Copy to Project Work Space…',
        onSelect: () => void handleAction('copy_to_work_space', entry)
      });
    }
    if (allowed.includes('rename')) {
      items.push({ id: 'rename', label: 'Rename', onSelect: () => void handleAction('rename', entry) });
    }
    if (!entry.isDirectory && allowed.includes('cut') && hasDesktopCompanion) items.push({ id: 'move', label: 'Move to…', onSelect: () => setTransfer({ operation: 'move', files: [entry] }) });
    if (!entry.isDirectory && allowed.includes('copy') && hasDesktopCompanion) items.push({ id: 'copy-to', label: 'Copy to…', onSelect: () => setTransfer({ operation: 'copy', files: [entry] }) });
    if (allowed.includes('cut')) {
      items.push({ id: 'cut', label: 'Cut', clipboardShortcut: 'X', onSelect: () => void handleAction('cut', entry) });
    }
    if (allowed.includes('copy')) {
      items.push({ id: 'copy', label: 'Copy', clipboardShortcut: 'C', onSelect: () => void handleAction('copy', entry) });
    }
    if (entry.isDirectory && canManageSection && !isOffline) {
      items.push({
        id: 'new-sub',
        label: 'New Folder',
        onSelect: () => {
          setContextMenu(null);
          setNewFolder({ parent: entry });
        }
      });
      if (clipboard) {
        items.push({
          id: 'paste-here',
          label: `Paste “${clipboard.entry.displayName}”`,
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
        label: `Hide from ${heading}`,
        onSelect: () => void handleAction('hide_from_library', entry)
      });
    }
    if (allowed.includes('show_in_library')) {
      items.push({
        id: 'show',
        label: `Show in ${heading}`,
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

  // A phone shows the name only. The description is one tap away in Details.
  const showDescriptions = preferences.showDescriptions && !phone;
  const renderDescriptionCell = (entry: LibraryEntry) => {
    // Folders NEVER have descriptions (Product §§11–12; UX §34.2)
    if (entry.isDirectory || !preferences.showDescriptions) return null;
    const canEditDesc = getAllowedActions(entry).includes('edit_description');

    if (editingDescId === entry.inclusionId && canEditDesc) {
      return (
        <Input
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
          style={{ width: '100%', fontSize: '13px' }}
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
    if (event.metaKey || event.ctrlKey || selecting) {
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

  const canDragFiles = canManageSection && !isOffline && hasDesktopCompanion;
  const fileDrop = useFileDrop<LibraryEntry>((operation, entry, folder) => onMoveOrCopyEntry({
    operation, entry, destinationConnectionId: folder.connectionId, destinationFolderId: folder.physicalIdentityId,
    targetName: entry.displayName, collisionPolicy: 'keep_both'
  }), setFeedbackError);
  /** Dragging a selected item takes the whole selection. */
  const dragSelection = (entry: LibraryEntry) =>
    selectedIds.has(entry.inclusionId) ? entries.filter((item) => selectedIds.has(item.inclusionId) && isReachable(item)) : [entry];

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
                aria-level={node.depth + 1}
                aria-label={node.entry.displayName}
                data-row={node.entry.inclusionId}
                aria-selected={selectedIds.has(node.entry.inclusionId)}
                onClick={(event) => selectLibraryRow(event, node.entry)}
                onDoubleClick={() => toggleFolder(node.key)}
                onKeyDown={(event) => {
                  if (event.target !== event.currentTarget || handleLibrarySelectionKey(event)) return;
                  if (runContextActionShortcut(event, () => buildMenuItems(node.entry), selectedIds.size <= 1)) return;
                  const anchor = contextMenuKeyboardAnchor(event);
                  if (anchor) setContextMenu({ ...anchor, entry: node.entry });
                  else if (event.target === event.currentTarget && ['Enter', ' '].includes(event.key)) { event.preventDefault(); toggleFolder(node.key); }
                }}
                onContextMenu={(e) => {
                  e.preventDefault();
                  setContextMenu({ x: e.clientX, y: e.clientY, entry: node.entry });
                }}
                {...fileDrop.source(canDragFiles && isReachable(node.entry), () => dragSelection(node.entry))}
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
                  <AntButton type="text" aria-label={isExpanded ? `Collapse ${node.entry.displayName}` : `Expand ${node.entry.displayName}`} onClick={(e) => {
                      e.stopPropagation();
                      toggleFolder(node.key);
                    }}>
                    <ChevronIcon expanded={isExpanded} size={12} />
                  </AntButton>
                  <FolderIcon size={16} />
                  <strong style={{ fontSize: '14px' }}>{node.entry.displayName}</strong>
                  {!isReachable(node.entry) ? (
                    <StatusPill tone="warning">Last seen contents</StatusPill>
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
                      inRow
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
                    role="treeitem"
                    aria-label={entry.displayName}
                    aria-selected={isSelected}
                    data-row={entry.inclusionId}
                    {...fileDrop.source(canDragFiles && isReachable(entry), () => dragSelection(entry))}
                    onClick={(event) => { if (phone && !selecting) setDetailsEntry(entry); else selectLibraryRow(event, entry); }}
                  {...longPress(entry)}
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
                    else if (e.key === ' ') { e.preventDefault(); setDetailsEntry(entry); }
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
                          inRow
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
                  aria-level={node.depth + 1}
                  aria-label={entry.displayName}
                  aria-selected={isSelected}
                  data-row={entry.inclusionId}
                  {...fileDrop.source(canDragFiles && isReachable(entry), () => dragSelection(entry))}
                  onClick={(event) => { if (phone && !selecting) setDetailsEntry(entry); else selectLibraryRow(event, entry); }}
                  {...longPress(entry)}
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
                    else if (e.key === ' ') { e.preventDefault(); setDetailsEntry(entry); }
                  }}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    setContextMenu({ x: e.clientX, y: e.clientY, entry });
                  }}
                  style={{
                    display: 'grid',
                    gridTemplateColumns: showDescriptions
                      ? 'minmax(200px, 1.2fr) minmax(180px, 1.5fr) auto'
                      : '1fr auto',
                    alignItems: 'center',
                    gap: '12px',
                    padding: '8px 10px',
                    paddingLeft: `${26 + node.depth * 20}px`,
                    borderRadius: 'var(--cw-radius-sm)',
                    background: isSelected ? 'var(--cw-selection-bg)' : 'transparent',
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
                  {showDescriptions ? renderDescriptionCell(entry) : null}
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
                      inRow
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
  const keys = useRowKeys((row, event) => {
    const id = row.dataset.row!;
    if (event.shiftKey && lastSelectedId) {
      const ids = visibleSelectionIds();
      const [a, b] = [ids.indexOf(lastSelectedId), ids.indexOf(id)];
      setSelectedIds(new Set(ids.slice(Math.min(a, b), Math.max(a, b) + 1)));
    } else { setSelectedIds(new Set([id])); setLastSelectedId(id); }
  });
  const shown = useRef<string | null>(null);
  useEffect(() => {
    if (!focusId || shown.current === focusId || !entries.some((e) => e.inclusionId === focusId)) return;
    shown.current = focusId;
    const path: string[] = [];
    const walk = (nodes: LibraryTreeNode[], above: string[]): boolean => nodes.some((n) => {
      if (n.entry.inclusionId === focusId) { path.push(...above); return true; }
      return walk(n.children, [...above, n.key]);
    });
    walk(tree, []);
    setExpandedKeys((prev) => new Set([...prev, ...path]));
    setSelectedIds(new Set([focusId]));
    setLastSelectedId(focusId);
    window.setTimeout(() => document.querySelector<HTMLElement>(`[data-row="${CSS.escape(focusId)}"]`)?.scrollIntoView({ block: 'center' }), 60);
  }, [focusId, entries]);
  const places = useMemo(() => (transfer || newFolder ? folderPlaces(entries, connections, (e) => e.physicalIdentityId) : []), [transfer, newFolder, entries, connections]);
  const placeOf = (entry: LibraryEntry): FilePlace => ({ connectionId: entry.connectionId, identityId: entry.physicalIdentityId, path: entry.relativePath, name: entry.displayName });
  const makeFolder = (parent: FilePlace, name: string) => onNewFolder({ destinationConnectionId: parent.connectionId, parentIdentityId: parent.identityId, folderName: name });
  const chosen = entries.filter((e) => selectedIds.has(e.inclusionId) && !e.isDirectory);
  const allowedForAll = (action: LibraryActionKind) => chosen.every((e) => getAllowedActions(e).includes(action));

  const menuEntry = contextMenu ? entries.find((entry) => entry.inclusionId === contextMenu.entry.inclusionId) : undefined;

  return (
    <div
      data-testid={scope === 'organisation_library' ? 'org-library-view' : 'project-library-view'}
      style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-4)' }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
        {scope === 'organisation_library' ? <h1>{heading}</h1> : <h2 className="cw-page-title">{heading}</h2>}
        {isOffline ? (
          <StatusPill tone="warning">Offline. This is what was last seen.</StatusPill>
        ) : null}
      </div>

      {/* Search Library… + Conditional Needs Attention (n) */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flex: '1 1 260px', maxWidth: '420px' }}>
          <Input
            type="search"
            aria-label={`Search ${heading}`}
            data-testid="library-search-input"
            placeholder={`Search ${heading}`}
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
            style={{ width: '100%', fontSize: '13px' }}
          />
          {searchQuery ? (
            <Button variant="ghost" onClick={() => setSearchQuery('')}>
              Clear
            </Button>
          ) : null}
        </div>

        {/* Needs Attention (n) appears ONLY when actionable issues exist */}
        {needsAttention.count > 0 ? (
          <Button
            variant={needsAttentionActive ? 'primary' : 'secondary'}
            data-testid="library-needs-attention-btn"
            onClick={() => setNeedsAttentionActive((v) => !v)}
          >
            Needs Attention ({needsAttention.count})
          </Button>
        ) : null}
      </div>

      <div className="cw-page-toolbar">
        {canManageSection ? (
          <>
            <PopoverMenu triggerLabel="+ Add" triggerVariant="primary" triggerTestId="library-add-btn" align="start" disabled={isOffline || !hasDesktopCompanion}
              ariaLabel={hasDesktopCompanion ? 'Add files or a folder' : 'Add files or a folder. Works in the desktop app'} items={[
                { id: 'add-files', label: 'Add Files', onSelect: () => void onAddFiles() },
                { id: 'add-folder', label: 'Add Folder', onSelect: () => void onAddFolder() },
                ...(phone ? [{ id: 'new-folder', label: 'New Folder', onSelect: () => setNewFolder({ parent: null }) }] : [])
              ]} />
            {phone ? null : <Button disabled={isOffline || !hasDesktopCompanion} data-testid="library-new-folder-btn" onClick={() => setNewFolder({ parent: null })}>+ New Folder</Button>}
          </>
        ) : null}
        <ViewPanel align="start" ariaLabel="Layout, sort and show" testId="library-view-btn">
          <SegmentedControl mode="group" ariaLabel="Library layout" value={preferences.layout} onChange={(layout) => void onUpdatePreferences({ layout })} options={[{ id: 'list', label: 'List' }, { id: 'gallery', label: 'Gallery' }]} />
          <ViewSelect label="Sort by" value={preferences.sortBy} onChange={(sortBy) => void onUpdatePreferences({ sortBy: sortBy as LibrarySortOption })} options={[['name_asc', 'Name A to Z'], ['name_za', 'Name Z to A'], ['date_modified', 'Newest change first'], ['file_type', 'Kind of file']]} />
          <ViewHeading>Show</ViewHeading>
          <Checkbox checked={preferences.showDescriptions} onChange={(e) => void onUpdatePreferences({ showDescriptions: e.target.checked })}>Descriptions</Checkbox>
          {canManageSection ? <Checkbox checked={includeHidden} onChange={(e) => { setIncludeHidden(e.target.checked); void onReload(e.target.checked); }}>Hidden items</Checkbox> : null}
        </ViewPanel>
        {canManageSection ? <PopoverMenu triggerLabel="⋯" ariaLabel="Library actions" items={[{ id: 'manage-sources', label: 'Folders shown here', onSelect: () => setManageSourcesOpen(true) }]} /> : null}
      </div>

      <FileProblems message={feedbackError} failures={failures} onDismiss={() => { setFeedbackError(null); setFailures(null); }} />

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
                <Button variant="ghost" onClick={() => void handleAction('open', entry)}>
                  Open
                </Button>
              ) : null}
            </div>
          ))}
        </div>
      ) : (
        <div
          role="tree"
          aria-multiselectable
          aria-label={heading}
          {...keys}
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
                gridTemplateColumns: showDescriptions
                  ? 'minmax(200px, 1.2fr) minmax(180px, 1.5fr) auto'
                  : '1fr auto',
                padding: '6px 10px',
                borderBottom: '1px solid var(--cw-border-subtle)',
                fontSize: '12px',
                fontWeight: 600,
                color: 'var(--cw-text-secondary)'
              }}
            >
              <span>Name</span>
              {showDescriptions ? <span>Description</span> : null}
              <span />
            </div>
          ) : null}
          {fileDrop.dialog}
          {entries.length === 0 && loadState !== 'ready' ? (
            <ListStatus state={loadState} label="Library files" columns={2} onRetry={() => void onReload(false)} />
          ) : tree.length === 0 ? (
            <ContextualState kind="empty" title={`${heading} is empty`} message={scope === 'organisation_library' ? 'Materials, details and references for the whole studio show here.' : 'References that belong to this Project show here.'}
              action={canManageSection && !isOffline && hasDesktopCompanion ? <Button onClick={() => void onAddFolder()}>Add Folder</Button> : undefined} />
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
            This makes a separate copy. The file in the Library stays as it is.
          </p>
          <Select
            value={copyToProjId}
            onChange={(value: string) => setCopyToProjId(value)}
            style={{ minWidth: 120 }}
          >
            <Select.Option value="">Choose a Project</Select.Option>
            {editableProjects.map((p) => (
              <Select.Option key={p.projectId} value={p.projectId}>
                {p.projectName}
              </Select.Option>
            ))}
          </Select>
          <Select
            value={copyToDestConnId}
            onChange={(value: string) => setCopyToDestConnId(value)}
            style={{ minWidth: 120 }}
          >
            <Select.Option value="">Choose where it goes</Select.Option>
            {activeConnections.map((c) => (
              <Select.Option key={c.connectionId} value={c.connectionId}>
                {c.displayName}
              </Select.Option>
            ))}
          </Select>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
            <Button variant="ghost" onClick={() => setCopyToProjTarget(null)}>
              Cancel
            </Button>
            <Button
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
              Copy
            </Button>
          </div>
        </div>
      </Dialog>

      {detailsEntry ? (
        <FileDetails testId="library-details" rowId={detailsEntry.inclusionId} name={detailsEntry.displayName} onClose={() => setDetailsEntry(null)}
          onStep={(by) => {
            const files = visibleSelectionIds().map((id) => entries.find((e) => e.inclusionId === id)!).filter((e) => !e.isDirectory);
            const next = files[files.findIndex((e) => e.inclusionId === detailsEntry.inclusionId) + by];
            if (next) { setDetailsEntry(next); setSelectedIds(new Set([next.inclusionId])); setLastSelectedId(next.inclusionId); }
          }}
          rows={[
            ['Description', detailsEntry.description],
            ['Where it is', detailsEntry.availability === 'permission_revoked' || detailsEntry.availability === 'provider_permission_revoked' ? 'You cannot open this place' : detailsEntry.storageLocationLabel ?? detailsEntry.connectionDisplayName],
            ['Kind', detailsEntry.fileType ?? inferDocumentFileType(detailsEntry.displayName, detailsEntry.isDirectory)],
            ...(detailsEntry.isDirectory ? [] : [['Size', fileSizeText(detailsEntry.fileSizeBytes)] as const]),
            ['Modified date', detailsEntry.lastModifiedAt ? formatDateTime(detailsEntry.lastModifiedAt) : 'Not known']
          ]}
          actions={getAllowedActions(detailsEntry).includes('open') ? <Button variant="primary" onClick={() => { const entry = detailsEntry; setDetailsEntry(null); void handleAction('open', entry); }}>Open File</Button> : undefined} />
      ) : null}
      {chosen.length > 1 || (selecting && chosen.length) ? (
        <SelectionBar count={chosen.length} noun="file" onClear={() => { setSelectedIds(new Set()); setSelecting(false); }}>
          {hasDesktopCompanion && allowedForAll('cut') ? <Button onClick={() => setTransfer({ operation: 'move', files: chosen })}>Move</Button> : null}
          {hasDesktopCompanion && allowedForAll('copy') ? <Button onClick={() => setTransfer({ operation: 'copy', files: chosen })}>Copy</Button> : null}
          {allowedForAll('hide_from_library') ? <Button onClick={() => void setHidden(chosen, true)}>Hide</Button> : null}
        </SelectionBar>
      ) : null}
      {newFolder ? <NewFolderDialog places={places} parent={newFolder.parent ? placeOf(newFolder.parent) : null} onCreate={makeFolder} onClose={() => setNewFolder(null)} /> : null}
      {renameTarget ? <RenameDialog name={renameTarget.displayName} onRename={(targetName) => onRenameEntry({ entry: renameTarget, targetName, collisionPolicy: 'keep_both' })} onClose={() => setRenameTarget(null)} /> : null}
      {transfer ? (
        <TransferDialog operation={transfer.operation} files={transfer.files} places={places} onNewFolder={makeFolder} onClose={() => setTransfer(null)}
          onSubmit={async (place, options) => {
            const failed = await eachFile(transfer.files, (entry) => onMoveOrCopyEntry({ operation: transfer.operation, entry, destinationConnectionId: place.connectionId, destinationFolderId: place.identityId, targetName: entry.displayName, ...options }));
            setFailures(failed.length ? { total: transfer.files.length, list: failed } : null);
            setSelectedIds(new Set());
            return failed;
          }} />
      ) : null}
      <DeleteFileDialog file={deleteTarget} onCancel={() => setDeleteTarget(null)} onConfirm={() => {
        const entry = deleteTarget!;
        setDeleteTarget(null);
        onDeleteFromStorage(entry).catch((error: unknown) => setFeedbackError(error instanceof Error ? error.message : 'The file could not be deleted.'));
      }} />
      {manageSourcesOpen ? (
        <SourcesDialog section={heading} sources={connections} canEdit={canManageSection && !isOffline} canForget={(source) => canFullDelete && entries.some((e) => e.connectionId === source.connectionId)} onClose={() => setManageSourcesOpen(false)}
          onDisconnect={(source) => onDisconnectSource(source.connectionId)} onReconnect={(source) => onReconnectSource(source.connectionId)}
          onForget={(source) => onDiscardDisconnectedMetadata(entries.find((e) => e.connectionId === source.connectionId)!.inclusionId)} />
      ) : null}
      {locateTarget ? <LocateDialog name={locateTarget.displayName} onLocate={(replace) => onLocateSource(locateTarget.physicalIdentityId, replace)} onClose={() => setLocateTarget(null)} /> : null}
      {elsewhere && appLink ? <OpenElsewhereDialog file={elsewhere} appLink={appLink(elsewhere)} onClose={() => setElsewhere(null)} /> : null}
    </div>
  );
};
