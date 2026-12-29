import { useFileDrop } from '../components/useFileDrop';
import { useRowKeys } from '../components/useRowKeys';
import { useNarrow } from '../components/useNarrow';
import { showToast } from '../components/Toast';
import { SelectionBar } from '../components/SelectionBar';
import { ViewHeading, ViewPanel, ViewSelect } from '../components/ViewPanel';
import { formatDateTime } from '../components/dateTime';
import { useFolderAccess } from './FolderAccess';
import { ABOUT_DOCUMENTS, AddFilesButton, type DesktopApp,
  cleanPath, DeleteFileDialog, eachFile, ELSEWHERE, FileDetails, isReachable, FileProblems, fileSizeText, folderPlaces, LocateDialog, LockMark, NewFolderDialog, OpenElsewhereDialog, RenameDialog, SourcesDialog, PartlyReadNote, toastMoved, TransferDialog,
  type FileFailure, type FilePlace
} from './FileParts';
import { ChevronIcon, DeleteIcon, StorageIcon } from '../components/Icons';
import { FileTypeIcon, FolderMark } from '../explorer/Explorer';
import { ConfirmDialog, ContextMenu, contextMenuKeyboardAnchor, runContextActionShortcut, runSelectionShortcut, type MenuItem } from '../components/Overlays';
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
  resolveProjectDocumentAllowedActions
} from '@cwos/domain';
import { Button } from '../components/Button';
import { ListStatus, type ListLoadState } from '../components/Loading';
import { StatusPill } from '../components/InputsAndPills';
import { PopoverMenu } from '../components/Overlays';
import { ContextualState } from '../components/StructureAndForms';
import { PinToggle } from '../components/PinToggle';
import { Checkbox, Button as AntButton } from 'antd';
import { PageHead } from '../components/PageHead';
import { useProvideHeaderSearch } from '../shell/headerSearch';

export interface ProjectDocumentsConnectionItem {
  connectionId: string;
  providerKind: StorageProviderKind;
  displayName: string;
  state: string;
  entryCount: number;
  isFolderRoot: boolean;
  disconnectedAt: string | null;
  partlyRead?: boolean;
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
  /** In the desktop app: the files whose text has these words, by their physical identity. They are read on this computer. */
  onFindInside?: (query: string, signal: AbortSignal) => Promise<Set<string>>;
  /** Given in a browser: this page in the desktop app. */
  desktopApp?: DesktopApp;
  entries: ProjectDocumentEntry[];
  connections: ProjectDocumentsConnectionItem[];
  preferences: ProjectDocumentsViewPreferences;
  focusedFolderPath?: string | null;
  onClearFocusedFolder?: () => void;
  focusId?: string | null;
  /** A link that opens this file in the desktop app. Given only in a browser. */
  appLink?: (entry: ProjectDocumentEntry) => string;
  /** Documents kept at the top of the list for everyone in the Project (UX-116). */
  keptIds?: ReadonlySet<string>;
  onToggleKept?: (entry: ProjectDocumentEntry, kept: boolean) => void;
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
  onRestoreInclusion: (entry: ProjectDocumentEntry) => Promise<void>;
  onSetVisibility: (inclusionId: string, hiddenFromSection: boolean) => Promise<void>;
  onDeleteFromStorage: (entry: ProjectDocumentEntry) => Promise<void>;
  onDisconnectSource: (connectionId: string) => Promise<void>;
  onReconnectSource: (connectionId: string) => Promise<void>;
  onLocateSource: (sourceIdentityId: string, confirmUseAsReplacement: boolean) => Promise<void>;
  onForgetSource: (connectionId: string) => Promise<void>;
  onSetClipboard?: (intent: 'cut' | 'copy', entry: ProjectDocumentEntry) => Promise<void> | void;
  onClearClipboard?: () => Promise<void> | void;
  pinnedEntryIds?: ReadonlySet<string>;
  onTogglePinEntry?: (entry: ProjectDocumentEntry, currentlyPinned: boolean) => Promise<void> | void;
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
      return { label: 'Sign in again', tone: 'warning' };
    case 'permission_revoked':
    case 'provider_permission_revoked':
      return { label: 'No storage access', tone: 'danger' };
    case 'physically_deleted':
      return { label: 'Deleted in storage', tone: 'danger' };
    case 'identity_ambiguous':
      return { label: 'Find this file', tone: 'warning' };
    case 'unindexed_unsupported':
      return { label: 'Name only', tone: 'neutral' };
    default:
      return null;
  }
}

/** The formal files of a Project, in their real folders, with the name only (UX-105 to 111). */
export const ProjectDocumentsBrowserView: React.FC<ProjectDocumentsBrowserProps> = ({
  loadState = 'ready',
  hasDesktopCompanion = false,
  desktopApp,
  onFindInside,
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
  focusId,
  appLink,
  keptIds,
  onToggleKept,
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
  onForgetSource,
  onSetClipboard,
  onClearClipboard,
  pinnedEntryIds,
  onTogglePinEntry
}) => {
  const canEdit =
    (effectiveAccess === 'edit' || effectiveAccess === 'full') &&
    orgLifecycle === 'active' &&
    projectLifecycle === 'active';
  const folderAccess = useFolderAccess();
  const canFullAccess =
    effectiveAccess === 'full' && orgLifecycle === 'active' && projectLifecycle === 'active';

  const [includeHidden, setIncludeHidden] = useState(false);
  const phone = useNarrow();
  const [expandedKeys, setExpandedKeys] = useState<Set<string>>(
    () => new Set(preferences.expandedFolderKeys)
  );
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [selecting, setSelecting] = useState(false);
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
  const [newFolder, setNewFolder] = useState<{ parent: ProjectDocumentEntry | null } | null>(null);
  const [renameTarget, setRenameTarget] = useState<ProjectDocumentEntry | null>(null);
  const [transfer, setTransfer] = useState<{ operation: 'move' | 'copy'; files: ProjectDocumentEntry[] } | null>(null);
  const [elsewhere, setElsewhere] = useState<ProjectDocumentEntry | null>(null);
  const [failures, setFailures] = useState<{ total: number; list: FileFailure[] } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ProjectDocumentEntry | null>(null);
  const [removeTarget, setRemoveTarget] = useState<ProjectDocumentEntry | null>(null);
  const [manageSourcesOpen, setManageSourcesOpen] = useState(false);
  const [locateTarget, setLocateTarget] = useState<ProjectDocumentEntry | null>(null);

  const [feedbackError, setFeedbackError] = useState<string | null>(null);
  const longPressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cancelLongPress = () => {
    if (longPressTimerRef.current !== null) {
      clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };
  useEffect(() => cancelLongPress, []);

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

  const [search, setSearch] = useState('');
  const needle = search.trim().toLowerCase();
  /** Files whose text has the words. Null while they are being read. */
  const [insideIds, setInsideIds] = useState<Set<string> | null>(null);
  const lookInside = useRef(onFindInside);
  lookInside.current = onFindInside;
  useEffect(() => {
    setInsideIds(null);
    if (needle.length < 2 || !lookInside.current) { setInsideIds(new Set()); return; }
    const reading = new AbortController();
    const timer = window.setTimeout(() => lookInside.current!(needle, reading.signal).then(setInsideIds, () => { if (!reading.signal.aborted) setInsideIds(new Set()); }), 400);
    return () => { window.clearTimeout(timer); reading.abort(); };
  }, [needle]);
  /** Every file that fits, from all folders in one list. Its folder stands beside it. */
  const foundNodes = useMemo(() => {
    const words = needle.split(/\s+/).filter(Boolean), list: ProjectDocumentTreeNode[] = [];
    const walk = (nodes: ProjectDocumentTreeNode[]) => nodes.forEach((node) => {
      const name = node.entry.displayName.toLowerCase();
      if (!node.entry.isDirectory && (words.every((word) => name.includes(word)) || insideIds?.has(node.entry.physicalIdentityId))) list.push({ ...node, depth: 0 });
      walk(node.children);
    });
    if (words.length) walk(fullTree);
    return list;
  }, [needle, insideIds, fullTree]);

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
    walk(needle ? foundNodes : displayedTree);
    return flat;
  }, [displayedTree, expandedKeys, needle, foundNodes]);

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
    if (e.ctrlKey || e.metaKey || selecting) {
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

  const setHidden = async (files: ProjectDocumentEntry[], hidden: boolean, quiet = false) => {
    const failed = await eachFile(files, (file) => onSetVisibility(file.inclusionId, hidden));
    setFailures(failed.length ? { total: files.length, list: failed } : null);
    const done = files.filter((file) => !failed.some((f) => f.name === file.displayName));
    if (!done.length || quiet) return;
    setSelectedIds(new Set());
    showToast(hidden ? (done.length === 1 ? `${done[0]!.displayName} is hidden. The ${done[0]!.isDirectory ? 'folder' : 'file'} stays in your storage.` : `${done.length} files are hidden. They stay in your storage.`)
      : done.length === 1 ? `${done[0]!.displayName} shows again` : `${done.length} files show again`, () => setHidden(done, !hidden, true));
  };

  const handleAction = async (action: ProjectDocumentActionKind, entry: ProjectDocumentEntry) => {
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
        case 'rename':
          setRenameTarget(entry);
          break;
        case 'move':
        case 'copy':
          setTransfer({ operation: action, files: [entry] });
          break;
        case 'remove_from_documents':
          setRemoveTarget(entry);
          break;
        case 'hide_from_documents':
          await setHidden([entry], true);
          break;
        case 'show_in_documents':
          await setHidden([entry], false);
          break;
        case 'delete_from_storage':
          setDeleteTarget(entry);
          break;
      }
    } catch (err) {
      setFeedbackError(err instanceof Error ? err.message : 'Action could not be completed');
    }
  };

  const handlePasteInto = async (folder: ProjectDocumentEntry) => {
    if (!clipboard) return;
    setFeedbackError(null);
    try {
      await onMoveOrCopyEntry({
        operation: clipboard.intent === 'cut' ? 'move' : 'copy',
        entry: clipboard.entry,
        destinationConnectionId: folder.connectionId,
        destinationFolderId: folder.physicalIdentityId,
        targetName: clipboard.entry.displayName,
        collisionPolicy: 'keep_both'
      });
      if (clipboard.intent === 'cut') sayMoved([clipboard.entry], folder);
      setClipboard(null);
      await onClearClipboard?.();
    } catch (err) {
      setFeedbackError(err instanceof Error ? err.message : 'It could not be pasted. Try again.');
    }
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
    /** The registered folder itself is disconnected, never moved or renamed from inside. */
    const isRegisteredFolder = entry.isDirectory && cleanPath(entry.relativePath) === '';
    const allowed = getAllowedActions(entry).filter((action) => !isRegisteredFolder || !['rename', 'move', 'copy', 'cut'].includes(action));
    const items: MenuItem[] = [];

    if (allowed.includes('open')) {
      items.push({ id: 'open', label: 'Open File', onSelect: () => void handleAction('open', entry) });
    }
    if (allowed.includes('details')) {
      items.push({ id: 'details', label: 'Details', onSelect: () => void handleAction('details', entry) });
    }
    if (onToggleKept && canEdit && !isOffline) {
      const kept = Boolean(keptIds?.has(entry.inclusionId));
      items.push({ id: 'keep-top', label: kept ? 'Remove from top' : 'Keep at top', onSelect: () => onToggleKept(entry, kept) });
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
    if (entry.isDirectory && folderAccess && canFullAccess && !isOffline) {
      items.push({ id: 'folder-access', label: 'Who can open this…', onSelect: () => folderAccess.open(entry) });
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
          onSelect: () => {
            setContextMenu(null);
            void handlePasteInto(entry);
          }
        });
      }
    }
    if (entry.availability === 'identity_ambiguous' && canEdit) {
      items.push({
        id: 'locate',
        label: 'Find this file…',
        onSelect: () => {
          setContextMenu(null);
          setLocateTarget(entry);
        }
      });
    }
    if (allowed.includes('remove_from_documents')) {
      items.push({
        id: 'remove',
        label: 'Remove from Documents',
        danger: true,
        icon: <DeleteIcon size={14} />,
        onSelect: () => void handleAction('remove_from_documents', entry)
      });
    }
    if (allowed.includes('hide_from_documents')) {
      items.push({
        id: 'hide',
        label: 'Hide from Documents',
        onSelect: () => void handleAction('hide_from_documents', entry)
      });
    }
    if (allowed.includes('show_in_documents')) {
      items.push({
        id: 'show',
        label: 'Show in Documents',
        onSelect: () => void handleAction('show_in_documents', entry)
      });
    }
    if (allowed.includes('delete_from_storage')) {
      items.push({
        id: 'delete-storage',
        label: 'Delete from Storage…',
        danger: true,
        icon: <DeleteIcon size={14} />,
        onSelect: () => void handleAction('delete_from_storage', entry)
      });
    }
    return items;
  };

  const canDragFiles = canEdit && !isOffline && hasDesktopCompanion;
  const moveBack = (entry: ProjectDocumentEntry, place: FilePlace) => onMoveOrCopyEntry({
    operation: 'move', entry, destinationConnectionId: place.connectionId, destinationFolderId: place.identityId, targetName: entry.displayName, collisionPolicy: 'keep_both'
  });
  const sayMoved = (files: ProjectDocumentEntry[], folder: ProjectDocumentEntry) => toastMoved(files, placeOf(folder), folderPlaces(entries, connections, (e) => e.physicalIdentityId), moveBack);
  const fileDrop = useFileDrop<ProjectDocumentEntry>((operation, entry, folder) => onMoveOrCopyEntry({
    operation, entry, destinationConnectionId: folder.connectionId, destinationFolderId: folder.physicalIdentityId,
    targetName: entry.displayName, collisionPolicy: 'keep_both'
  }), setFeedbackError, undefined, (files, folder) => sayMoved(files, folder));
  /** Dragging a selected item takes the whole selection. */
  const dragSelection = (entry: ProjectDocumentEntry) =>
    selectedIds.has(entry.inclusionId) ? entries.filter((item) => selectedIds.has(item.inclusionId) && isReachable(item)) : [entry];

  const countFiles = (node: ProjectDocumentTreeNode): number => node.children.reduce((sum, child) => sum + (child.entry.isDirectory ? countFiles(child) : 1), 0);
  const filesText = (node: ProjectDocumentTreeNode) => { const count = countFiles(node); return count === 1 ? '1 file' : `${count} files`; };

  const renderNode = (node: ProjectDocumentTreeNode): React.ReactNode => {
    const { entry } = node;
    const isExpanded = entry.isDirectory && expandedKeys.has(node.key);
    const isSelected = selectedIds.has(entry.inclusionId);
    const avail = entry.elsewhere ? { label: ELSEWHERE, tone: 'neutral' as const } : availabilityLabel(entry.availability);
    const menuItems = buildMenuItems(entry);

    return (
      <div key={node.key} data-testid={`doc-node-${entry.inclusionId}`}>
        <div
          className="cw-pinnable-row cw-virtual-row cw-doc-row"
          role="treeitem"
          aria-level={node.depth + 1}
          aria-label={entry.displayName}
          aria-expanded={entry.isDirectory ? isExpanded : undefined}
          aria-selected={isSelected}
          data-row={entry.inclusionId}
          onClick={(e) => {
            if (phone && !entry.isDirectory && !selecting) setDetailsEntry(entry); else handleRowSelect(entry, e);
          }}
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
            } else if (e.key === ' ') {
              e.preventDefault();
              if (entry.isDirectory) toggleFolder(node.key); else setDetailsEntry(entry);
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
              setSelecting(true);
              setSelectedIds((prev) => new Set([...prev, entry.inclusionId]));
            }, 500);
          }}
          onTouchMove={cancelLongPress}
          onTouchEnd={cancelLongPress}
          onTouchCancel={cancelLongPress}
          {...fileDrop.source(canDragFiles && isReachable(entry), () => dragSelection(entry))}
          {...fileDrop.target(canDragFiles, entry)}
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '8px',
            padding: '4px 8px',
            paddingLeft: `${8 + node.depth * 20}px`,
            opacity: entry.hiddenFromSection ? 0.6 : 1,
            cursor: 'pointer',
            userSelect: 'none'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0, flex: 1 }}>
            {entry.isDirectory ? (
              <AntButton type="text" className="cw-fold" aria-label={isExpanded ? `Collapse ${entry.displayName}` : `Expand ${entry.displayName}`} onClick={(e) => {
                  e.stopPropagation();
                  toggleFolder(node.key);
                }}>
                <ChevronIcon expanded={isExpanded} size={12} />
              </AntButton>
            ) : (
              <span style={{ width: '24px', flex: 'none' }} aria-hidden="true" />
            )}
            {entry.isDirectory ? <FolderMark /> : <FileTypeIcon name={entry.displayName} />}
            <span
              style={{
                fontSize: '13px',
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
            {needle && entry.parentRelativePath ? <span className="cw-note" style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{entry.parentRelativePath}</span> : null}
            {keptIds?.has(entry.inclusionId) ? <StatusPill>At top</StatusPill> : null}
            {entry.locked ? <LockMark /> : null}
            {entry.hiddenFromSection ? <StatusPill tone="neutral">Hidden</StatusPill> : null}
            {avail ? <StatusPill tone={avail.tone}>{avail.label}</StatusPill> : null}
          </div>

          <div
            onClick={(e) => e.stopPropagation()}
            style={{ display: 'flex', alignItems: 'center', gap: '2px', flexShrink: 0 }}
          >
            {entry.isDirectory ? <span className="cw-quiet" style={{ fontSize: '12px', marginInlineEnd: '8px' }}>{filesText(node)}</span> : null}
            {canPinEntry(entry) && onTogglePinEntry ? (
              <PinToggle
                pinned={Boolean(pinnedEntryIds?.has(entry.inclusionId))}
                itemLabel={entry.displayName}
                testId={`doc-pin-btn-${entry.inclusionId}`}
                onToggle={() => onTogglePinEntry(entry, Boolean(pinnedEntryIds?.has(entry.inclusionId)))}
              />
            ) : null}
            {menuItems.length > 0 ? (
              <PopoverMenu
                triggerLabel="⋯"
                inRow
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
                  padding: '10px 8px',
                  paddingLeft: `${40 + (node.depth + 1) * 20}px`,
                  borderBottom: '1px solid var(--cw-border-subtle)',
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

  const keys = useRowKeys((row, event) => {
    const id = row.dataset.row!;
    if (event.shiftKey && lastSelectedId) {
      const ids = visibleFlatEntries.map((e) => e.inclusionId);
      const [a, b] = [ids.indexOf(lastSelectedId), ids.indexOf(id)];
      setSelectedIds(new Set(ids.slice(Math.min(a, b), Math.max(a, b) + 1)));
    } else { setSelectedIds(new Set([id])); setLastSelectedId(id); }
  });
  const shown = useRef<string | null>(null);
  useEffect(() => {
    const entry = focusId && shown.current !== focusId ? entries.find((e) => e.inclusionId === focusId) : undefined;
    if (!entry) return;
    shown.current = focusId!;
    const path: string[] = [];
    const walk = (nodes: ProjectDocumentTreeNode[], above: string[]): boolean => nodes.some((n) => {
      if (n.entry.inclusionId === focusId) { path.push(...above, ...(n.entry.isDirectory ? [n.key] : [])); return true; }
      return walk(n.children, [...above, n.key]);
    });
    walk(fullTree, []);
    setExpandedKeys((prev) => new Set([...prev, ...path]));
    setSelectedIds(new Set([focusId!]));
    setLastSelectedId(focusId!);
    window.setTimeout(() => document.querySelector<HTMLElement>(`[data-row="${CSS.escape(focusId!)}"]`)?.scrollIntoView({ block: 'center' }), 60);
  }, [focusId, entries]);
  const places = useMemo(() => (transfer || newFolder ? folderPlaces(entries, connections, (e) => e.physicalIdentityId) : []), [transfer, newFolder, entries, connections]);
  const placeOf = (entry: ProjectDocumentEntry): FilePlace => ({ connectionId: entry.connectionId, identityId: entry.physicalIdentityId, path: entry.relativePath, name: entry.displayName });
  const makeFolder = (parent: FilePlace, name: string) => onNewFolder({ destinationConnectionId: parent.connectionId, parentIdentityId: parent.identityId, folderName: name });
  const chosen = visibleFlatEntries.filter((e) => selectedIds.has(e.inclusionId) && !e.isDirectory);
  const allowedForAll = (action: ProjectDocumentActionKind) => chosen.every((e) => getAllowedActions(e).includes(action));

  const menuEntry = contextMenu ? entries.find((entry) => entry.inclusionId === contextMenu.entry.inclusionId) : undefined;

  useProvideHeaderSearch({ label: 'Search Documents', testId: 'documents-search', value: search, onChange: setSearch });

  return (
    <div
      data-testid="project-documents-browser"
      style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-3)' }}
    >
      {fileDrop.dialog}
      <PageHead level={2} title="Documents" about="documents" toolsLabel="Documents tools" toolsTestId="documents-toolbar"
        secondaryToolsLabel="Documents secondary tools"
        tools={canEdit ? (
          <AddFilesButton primary testId="documents-add-btn" disabled={isOffline} onAddFiles={onAddFiles} onAddFolder={onAddFolder} desktopApp={desktopApp}
            more={phone ? [{ id: 'new-folder', label: 'New Folder', onSelect: () => setNewFolder({ parent: null }) }] : []} />
        ) : null}
        secondaryTools={<>
        {canEdit && !phone && !desktopApp ? (
          <Button disabled={isOffline || !hasDesktopCompanion} data-testid="documents-new-folder-btn" onClick={() => setNewFolder({ parent: null })}>+ New Folder</Button>
        ) : null}
        <ViewPanel ariaLabel="Sort and show" testId="documents-view-btn">
          <ViewSelect label="Sort by" value={preferences.sortBy} onChange={(sortBy) => void onUpdatePreferences({ sortBy: sortBy as ProjectDocumentsSortOption })} options={[['name_asc', 'Name A to Z'], ['name_za', 'Name Z to A'], ['last_modified_desc', 'Newest change first']]} />
          {canEdit ? (
            <>
              <ViewHeading>Show</ViewHeading>
              <Checkbox checked={includeHidden} onChange={(e) => { setIncludeHidden(e.target.checked); void onReloadDocuments(e.target.checked); }}>Hidden items</Checkbox>
            </>
          ) : null}
        </ViewPanel>
        {canEdit ? <PopoverMenu triggerLabel="⋯" ariaLabel="Documents actions" items={[{ id: 'manage-sources', label: 'Manage Sources', icon: <StorageIcon size={16} />, onSelect: () => setManageSourcesOpen(true) }]} /> : null}
        </>}>
        {isOffline || (focusedFolderPath && onClearFocusedFolder) ? (
          <>
            {focusedFolderPath && onClearFocusedFolder ? <Button variant="ghost" onClick={onClearFocusedFolder}>Show all folders</Button> : null}
            {isOffline ? <StatusPill tone="warning">Offline. This is what was last seen.</StatusPill> : null}
          </>
        ) : null}
      </PageHead>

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
            <strong>{clipboard.entry.displayName}</strong>. Open the menu of a folder and choose Paste.
          </span>
          <Button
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

      <PartlyReadNote sources={connections} />
      <FileProblems message={feedbackError} failures={failures} onDismiss={() => { setFeedbackError(null); setFailures(null); }} />

      {/* Main Filename-Only Real-Folder Tree */}
      <div
        role="tree"
        aria-multiselectable
        aria-label="Documents"
        {...keys}
        data-testid="documents-tree"
        className="cw-person-list"
      >
        {entries.length === 0 && loadState !== 'ready' ? (
          <ListStatus state={loadState} label="Project Documents" columns={2} onRetry={onReload} />
        ) : needle ? (
          <>
            <p role="status" className="cw-note cw-lib-found">{foundNodes.length === 1 ? '1 item' : `${foundNodes.length} items`} found{onFindInside ? (insideIds === null ? '. Looking inside the files…' : ' by name or by what is written inside') : ' by name'}</p>
            {foundNodes.map((node) => renderNode(node))}
          </>
        ) : displayedTree.length === 0 ? (
          <ContextualState kind="empty" title="No Documents yet" message={ABOUT_DOCUMENTS}
            action={canEdit && !isOffline && hasDesktopCompanion ? <Button onClick={() => void onAddFolder()}>Add Folder</Button> : undefined} />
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

      {detailsEntry ? (
        <FileDetails testId="document-details-list" rowId={detailsEntry.inclusionId} name={detailsEntry.displayName} onClose={() => setDetailsEntry(null)}
          onStep={(by) => {
            const files = visibleFlatEntries.filter((e) => !e.isDirectory);
            const next = files[files.findIndex((e) => e.inclusionId === detailsEntry.inclusionId) + by];
            if (next) { setDetailsEntry(next); setSelectedIds(new Set([next.inclusionId])); setLastSelectedId(next.inclusionId); }
          }}
          rows={[
            ['Where it is', detailsEntry.availability === 'permission_revoked' || detailsEntry.availability === 'provider_permission_revoked' ? 'You cannot open this place' : detailsEntry.storageLocationLabel ?? detailsEntry.connectionDisplayName],
            ['Kind', detailsEntry.fileType ?? inferDocumentFileType(detailsEntry.displayName, detailsEntry.isDirectory)],
            ...(detailsEntry.isDirectory ? [] : [['Size', fileSizeText(detailsEntry.fileSizeBytes)] as const]),
            ['Modified date', detailsEntry.lastModifiedAt ? formatDateTime(detailsEntry.lastModifiedAt) : 'Not known']
          ]}
          actions={getAllowedActions(detailsEntry).includes('open') ? <Button variant="primary" onClick={() => { const entry = detailsEntry; setDetailsEntry(null); void handleAction('open', entry); }}>Open File</Button> : undefined} />
      ) : null}
      {chosen.length > 1 || (selecting && chosen.length) ? (
        <SelectionBar count={chosen.length} noun="file" onClear={() => { setSelectedIds(new Set()); setSelecting(false); }}>
          {hasDesktopCompanion && allowedForAll('move') ? <Button onClick={() => setTransfer({ operation: 'move', files: chosen })}>Move</Button> : null}
          {hasDesktopCompanion && allowedForAll('copy') ? <Button onClick={() => setTransfer({ operation: 'copy', files: chosen })}>Copy</Button> : null}
          {allowedForAll('hide_from_documents') ? <Button onClick={() => void setHidden(chosen, true)}>Hide</Button> : null}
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
        title={removeTarget ? `Remove “${removeTarget.displayName}” from Documents?` : 'Remove from Documents?'}
        consequence="This removes the reference from Documents. The original file in your storage will remain untouched."
        confirmLabel="Confirm"
        destructive
        onCancel={() => setRemoveTarget(null)}
        onConfirm={async () => {
          if (!removeTarget) return;
          const entry = removeTarget;
          try {
            await onRemoveInclusion(entry.inclusionId);
            setRemoveTarget(null);
            showToast(`${entry.displayName} is removed from Documents. The file stays in your storage.`, () => onRestoreInclusion(entry).catch(() => showToast(`${entry.displayName} could not be brought back. Try again.`)));
          } catch (error: unknown) {
            setFeedbackError(error instanceof Error ? error.message : 'That did not work. Try again.');
          }
        }}
      />
      {manageSourcesOpen ? (
        <SourcesDialog section="Documents" sources={connections} canEdit={canEdit && !isOffline} canForget={() => canFullAccess} onClose={() => setManageSourcesOpen(false)}
          onDisconnect={(source) => onDisconnectSource(source.connectionId)} onReconnect={(source) => onReconnectSource(source.connectionId)}
          onForget={(source) => onForgetSource(source.connectionId)} />
      ) : null}
      {locateTarget ? <LocateDialog name={locateTarget.displayName} onLocate={(replace) => onLocateSource(locateTarget.physicalIdentityId, replace)} onClose={() => setLocateTarget(null)} /> : null}
      {elsewhere && appLink ? <OpenElsewhereDialog file={elsewhere} appLink={appLink(elsewhere)} onClose={() => setElsewhere(null)} /> : null}
    </div>
  );
};
