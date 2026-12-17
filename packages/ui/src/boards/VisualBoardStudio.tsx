import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BOARD_BROWSE_CATEGORIES,
  BoardBackgroundStyle,
  BoardCanvasItem,
  BoardCanvasItemKind,
  BoardConnectorItem,
  BoardShareAccessLevel,
  VisualBoardMeta,
  VisualBoardWorkspacePayload,
  computeAlignedPositions,
  computeDistributedPositions,
  exportBoardToMarkdown,
  exportBoardToPlainText,
  exportBoardToWordHtml
} from '@cwos/domain';
import { Button } from '../components/Button';
import { Dialog } from '../components/Overlays';
import { BoardPickerItem } from './BoardsWorkspace';
import { STICKY_COLORS, VisualBoardCardRenderer } from './VisualBoardCardRenderer';

export interface VisualBoardMemberOption {
  accountId: string;
  displayName: string;
  email: string;
}

export interface VisualBoardStudioProps {
  workspace: VisualBoardWorkspacePayload;
  allBoards: VisualBoardMeta[];
  orgMembers?: VisualBoardMemberOption[];
  isRestricted: boolean;
  preferenceScopeKey?: string;
  focusItemId?: string | null;
  onBackToBoardsHome: () => void;
  onOpenBoard: (boardId: string) => void;
  onUpdateBoardMeta: (boardId: string, patch: Record<string, unknown>) => Promise<void>;
  onDuplicateBoard: (boardId: string) => Promise<void>;
  onDeleteBoard: (boardId: string) => Promise<void>;
  onCreateItem: (boardId: string, input: Record<string, unknown>) => Promise<BoardCanvasItem>;
  onUpdateItem: (boardId: string, itemId: string, patch: Record<string, unknown>) => Promise<void>;
  onBatchUpdateItems: (boardId: string, updates: Array<Record<string, unknown>>) => Promise<void>;
  onDeleteItem: (boardId: string, itemId: string) => Promise<void>;
  onMoveItemsToBoard: (boardId: string, targetBoardId: string, itemIds: string[]) => Promise<void>;
  onCreateConnector: (boardId: string, input: Record<string, unknown>) => Promise<BoardConnectorItem>;
  onUpdateConnector: (boardId: string, connectorId: string, patch: Record<string, unknown>) => Promise<void>;
  onDeleteConnector: (boardId: string, connectorId: string) => Promise<void>;
  onUpsertShare: (boardId: string, accountId: string, accessLevel: BoardShareAccessLevel) => Promise<void>;
  onRemoveShare: (boardId: string, accountId: string) => Promise<void>;
  onCreateComment: (boardId: string, body: { itemId?: string | null; parentCommentId?: string | null; body: string }) => Promise<void>;
  onToggleCommentReaction: (boardId: string, commentId: string, emoji: string) => Promise<void>;
  onSaveAsTemplate: (boardId: string, input: { name: string; category?: string; description?: string }) => Promise<void>;
  onBrowseCwosRecords?: (params: { category?: string; q?: string }) => Promise<BoardPickerItem[]>;
  onPickNativeFile?: () => Promise<{ fileName: string; sourcePath: string; sourceIdentityId?: string } | null>;
  onPickNativeFolder?: () => Promise<{ folderName: string; sourcePath: string; sourceIdentityId?: string } | null>;
  onOpenCwosRecord?: (item: BoardCanvasItem) => void;
  onOpenFileRef?: (item: BoardCanvasItem) => void;
  onRevealFileRef?: (item: BoardCanvasItem) => void;
  onConvertTodoToTask?: (title: string) => Promise<{ taskId: string } | null>;
}

const TOOLBAR_ITEMS: Array<{
  kind: BoardCanvasItemKind | 'connector';
  label: string;
  icon: string;
  defaultWidth: number;
  defaultHeight?: number | null;
  defaultPayload: Record<string, unknown>;
}> = [
  { kind: 'note', label: 'Note', icon: '📝', defaultWidth: 260, defaultPayload: { title: '', content: '' } },
  { kind: 'sticky_note', label: 'Sticky', icon: '🟨', defaultWidth: 220, defaultPayload: { text: '', color: '#FFF4C4' } },
  { kind: 'text', label: 'Text', icon: 'T', defaultWidth: 260, defaultPayload: { text: 'Heading', fontSize: 22, bold: true } },
  { kind: 'todo_list', label: 'To-do', icon: '☑', defaultWidth: 260, defaultPayload: { title: 'Checklist', items: [] } },
  { kind: 'column', label: 'Column', icon: '▥', defaultWidth: 300, defaultPayload: { title: 'Column', color: '#F7F8FA', collapsed: false } },
  { kind: 'nested_board', label: 'Board', icon: '▦', defaultWidth: 240, defaultPayload: { title: 'New Sub-Board', coverColor: '#5046C8' } },
  { kind: 'connector', label: 'Arrow', icon: '↗', defaultWidth: 180, defaultPayload: {} },
  { kind: 'image', label: 'Image', icon: '🖼', defaultWidth: 280, defaultPayload: { src: '', caption: '' } },
  { kind: 'file_ref', label: 'File', icon: '📄', defaultWidth: 260, defaultPayload: { fileName: 'Drawing.dwg', sourcePath: 'Connected storage' } },
  { kind: 'folder_ref', label: 'Folder', icon: '📂', defaultWidth: 260, defaultPayload: { fileName: 'Project Folder', sourcePath: 'Connected folder' } },
  { kind: 'link', label: 'Link', icon: '🔗', defaultWidth: 270, defaultPayload: { url: 'https://', title: 'Reference Link' } },
  { kind: 'swatch', label: 'Swatch', icon: '🎨', defaultWidth: 200, defaultPayload: { hex: '#5046C8', name: 'Studio Indigo', description: '' } },
  { kind: 'table', label: 'Table', icon: '⊞', defaultWidth: 440, defaultPayload: { title: 'Schedule / Budget', headers: ['Item', 'Qty', 'Rate', 'Total'], rows: [['Timber Cladding', '10', '120', '=B1*C1'], ['Total', '', '', '=SUM(D1:D1)']] } },
  { kind: 'drawing', label: 'Sketch', icon: '✏️', defaultWidth: 340, defaultHeight: 240, defaultPayload: { title: 'Concept Sketch', strokes: [] } },
  { kind: 'shape', label: 'Shape', icon: '▢', defaultWidth: 180, defaultHeight: 96, defaultPayload: { shapeType: 'rounded_rect', label: 'Zone', fillColor: '#F3F2FC', strokeColor: '#5046C8' } },
  { kind: 'document', label: 'Doc', icon: '📑', defaultWidth: 360, defaultPayload: { title: 'Brief Document', content: '' } },
  { kind: 'video', label: 'Video', icon: '🎬', defaultWidth: 300, defaultPayload: { title: 'Video Reference', url: '' } },
  { kind: 'audio', label: 'Audio', icon: '🔊', defaultWidth: 280, defaultPayload: { title: 'Audio Note', url: '' } },
  { kind: 'map', label: 'Map', icon: '📍', defaultWidth: 300, defaultPayload: { title: 'Site Pin', address: '', lat: 37.7955, lng: -122.3937 } },
  { kind: 'comment_pin', label: 'Comment', icon: '💬', defaultWidth: 220, defaultPayload: { text: '' } }
];

function downloadBlob(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function getCardCenter(item: BoardCanvasItem): { x: number; y: number } {
  return {
    x: item.x + item.width / 2,
    y: item.y + (item.height ?? 120) / 2
  };
}

export const VisualBoardStudio: React.FC<VisualBoardStudioProps> = ({
  workspace,
  allBoards,
  orgMembers = [],
  isRestricted,
  preferenceScopeKey = 'default',
  focusItemId,
  onBackToBoardsHome,
  onOpenBoard,
  onUpdateBoardMeta,
  onDuplicateBoard: _onDuplicateBoard,
  onDeleteBoard: _onDeleteBoard,
  onCreateItem,
  onUpdateItem,
  onBatchUpdateItems,
  onDeleteItem,
  onMoveItemsToBoard,
  onCreateConnector,
  onUpdateConnector,
  onDeleteConnector,
  onUpsertShare,
  onRemoveShare,
  onCreateComment,
  onToggleCommentReaction,
  onSaveAsTemplate,
  onBrowseCwosRecords,
  onPickNativeFile,
  onPickNativeFolder,
  onOpenCwosRecord,
  onOpenFileRef,
  onRevealFileRef,
  onConvertTodoToTask
}) => {
  const canEdit =
    !isRestricted && (workspace.board.accessLevel === 'owner' || workspace.board.accessLevel === 'edit');
  const canComment = !isRestricted && workspace.board.accessLevel !== 'view';
  const isOwner = workspace.board.accessLevel === 'owner';

  const [items, setItems] = useState<BoardCanvasItem[]>(workspace.items);
  const [connectors, setConnectors] = useState<BoardConnectorItem[]>(workspace.connectors);
  const [boardName, setBoardName] = useState(workspace.board.name);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [selectedConnectorId, setSelectedConnectorId] = useState<string | null>(null);
  const [connectFromId, setConnectFromId] = useState<string | null>(null);

  // Viewport pan & zoom (persisted independently per user + board)
  const vpKey = `cwos_board_vp_${preferenceScopeKey}_${workspace.board.id}`;
  const [viewport, setViewport] = useState<{ x: number; y: number; zoom: number }>(() => {
    try {
      const saved = localStorage.getItem(vpKey);
      if (saved) return JSON.parse(saved) as { x: number; y: number; zoom: number };
    } catch {
      /* ignore */
    }
    return { x: 0, y: 0, zoom: 1 };
  });

  useEffect(() => {
    setItems(workspace.items);
    setConnectors(workspace.connectors);
    setBoardName(workspace.board.name);
    setSelectedIds(focusItemId ? [focusItemId] : []);
    setSelectedConnectorId(null);
    setConnectFromId(null);
  }, [workspace, focusItemId]);

  useEffect(() => {
    try {
      localStorage.setItem(vpKey, JSON.stringify(viewport));
    } catch {
      /* ignore */
    }
  }, [vpKey, viewport]);

  // Undo/Redo snapshots
  const [undoStack, setUndoStack] = useState<BoardCanvasItem[][]>([]);
  const [redoStack, setRedoStack] = useState<BoardCanvasItem[][]>([]);
  const pushUndo = useCallback((snapshot: BoardCanvasItem[]) => {
    setUndoStack((prev) => [...prev.slice(-24), snapshot]);
    setRedoStack([]);
  }, []);

  // Panels & Modals
  const [presentationMode, setPresentationMode] = useState(false);
  const [unsortedOpen, setUnsortedOpen] = useState(false);
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [cwosPickerOpen, setCwosPickerOpen] = useState(false);
  const [templateSaveOpen, setTemplateSaveOpen] = useState(false);
  const [moveBoardOpen, setMoveBoardOpen] = useState(false);
  const [expandedDoc, setExpandedDoc] = useState<BoardCanvasItem | null>(null);
  const [contextMenu, setContextMenu] = useState<{
    x: number;
    y: number;
    canvasX: number;
    canvasY: number;
    itemId: string | null;
  } | null>(null);

  // Search within Board
  const [boardSearch, setBoardSearch] = useState('');
  // Unsorted quick capture
  const [unsortedQuickText, setUnsortedQuickText] = useState('');
  // Comments input
  const [commentText, setCommentText] = useState('');
  const [replyToId, setReplyToId] = useState<string | null>(null);
  // Share form
  const [shareAccountId, setShareAccountId] = useState('');
  const [shareLevel, setShareLevel] = useState<BoardShareAccessLevel>('edit');
  // Save Template form
  const [tplName, setTplName] = useState(`${workspace.board.name} Template`);
  const [tplCategory, setTplCategory] = useState('Studio');
  // CWOS Picker
  const [pickerCategory, setPickerCategory] = useState<string>(BOARD_BROWSE_CATEGORIES[0]);
  const [pickerQuery, setPickerQuery] = useState('');
  const [pickerItems, setPickerItems] = useState<BoardPickerItem[]>([]);
  // Status notice
  const [toast, setToast] = useState<string | null>(null);
  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 2600);
  }, []);

  const canvasWrapRef = useRef<HTMLDivElement>(null);
  const payloadTimersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());

  // Pointer interaction state: pan, card drag, resize, marquee
  const [panState, setPanState] = useState<{ startX: number; startY: number; origX: number; origY: number } | null>(null);
  const [dragState, setDragState] = useState<{
    ids: string[];
    startClientX: number;
    startClientY: number;
    origins: Record<string, { x: number; y: number }>;
  } | null>(null);
  const [resizeState, setResizeState] = useState<{
    id: string;
    startClientX: number;
    startClientY: number;
    origW: number;
    origH: number;
  } | null>(null);
  const [marquee, setMarquee] = useState<{ x1: number; y1: number; x2: number; y2: number } | null>(null);
  const [snapLines, setSnapLines] = useState<{ x: number | null; y: number | null }>({ x: null, y: null });

  const canvasItems = useMemo(
    () => items.filter((i) => !i.inUnsorted && !i.parentColumnId),
    [items]
  );
  const unsortedItems = useMemo(() => items.filter((i) => i.inUnsorted), [items]);
  const childrenByColumn = useMemo(() => {
    const map = new Map<string, BoardCanvasItem[]>();
    for (const i of items) {
      if (i.parentColumnId && !i.inUnsorted) {
        const list = map.get(i.parentColumnId) ?? [];
        list.push(i);
        map.set(i.parentColumnId, list);
      }
    }
    for (const list of map.values()) {
      list.sort((a, b) => a.columnSortOrder - b.columnSortOrder);
    }
    return map;
  }, [items]);

  const itemById = useMemo(() => new Map(items.map((i) => [i.id, i])), [items]);
  const selectedItems = useMemo(
    () => selectedIds.map((id) => itemById.get(id)).filter((x): x is BoardCanvasItem => Boolean(x)),
    [selectedIds, itemById]
  );
  const selectedConnector = useMemo(
    () => connectors.find((c) => c.id === selectedConnectorId) ?? null,
    [connectors, selectedConnectorId]
  );

  // Convert screen point -> canvas coordinates
  const screenToCanvas = useCallback(
    (clientX: number, clientY: number) => {
      const rect = canvasWrapRef.current?.getBoundingClientRect();
      if (!rect) return { x: 120, y: 120 };
      return {
        x: Math.round((clientX - rect.left - viewport.x) / viewport.zoom),
        y: Math.round((clientY - rect.top - viewport.y) / viewport.zoom)
      };
    },
    [viewport]
  );

  const fitToContent = useCallback(() => {
    const rect = canvasWrapRef.current?.getBoundingClientRect();
    if (!rect || canvasItems.length === 0) {
      setViewport({ x: 0, y: 0, zoom: 1 });
      return;
    }
    const minX = Math.min(...canvasItems.map((i) => i.x));
    const minY = Math.min(...canvasItems.map((i) => i.y));
    const maxX = Math.max(...canvasItems.map((i) => i.x + i.width));
    const maxY = Math.max(...canvasItems.map((i) => i.y + (i.height ?? 180)));
    const contentW = Math.max(200, maxX - minX + 120);
    const contentH = Math.max(200, maxY - minY + 120);
    const z = Math.min(1.1, Math.max(0.25, Math.min(rect.width / contentW, rect.height / contentH)));
    setViewport({
      x: Math.round((rect.width - (maxX - minX) * z) / 2 - minX * z),
      y: Math.round((rect.height - (maxY - minY) * z) / 2 - minY * z),
      zoom: Number(z.toFixed(2))
    });
  }, [canvasItems]);

  const focusItem = useCallback(
    (target: BoardCanvasItem) => {
      const rect = canvasWrapRef.current?.getBoundingClientRect();
      if (!rect) return;
      const z = Math.max(0.9, viewport.zoom);
      setViewport({
        x: Math.round(rect.width / 2 - (target.x + target.width / 2) * z),
        y: Math.round(rect.height / 2 - (target.y + (target.height ?? 120) / 2) * z),
        zoom: z
      });
      setSelectedIds([target.id]);
    },
    [viewport.zoom]
  );

  const spawnItem = useCallback(
    async (
      kind: BoardCanvasItemKind,
      x: number,
      y: number,
      overrides?: {
        width?: number;
        height?: number | null;
        parentColumnId?: string | null;
        inUnsorted?: boolean;
        payload?: Record<string, unknown>;
        linkedBoardId?: string | null;
        syncedNoteGroupId?: string | null;
        sourceTargetKind?: string | null;
        sourceTargetId?: string | null;
        sourceProjectId?: string | null;
      }
    ) => {
      if (!canEdit) return;
      const toolDef = TOOLBAR_ITEMS.find((t) => t.kind === kind);
      let payload = { ...(toolDef?.defaultPayload ?? {}), ...(overrides?.payload ?? {}) };

      if (kind === 'file_ref' && !overrides?.payload && onPickNativeFile) {
        const picked = await onPickNativeFile();
        if (picked) {
          payload = { fileName: picked.fileName, sourcePath: picked.sourcePath, sourceIdentityId: picked.sourceIdentityId };
        }
      }
      if (kind === 'folder_ref' && !overrides?.payload && onPickNativeFolder) {
        const picked = await onPickNativeFolder();
        if (picked) {
          payload = { fileName: picked.folderName, sourcePath: picked.sourcePath, sourceIdentityId: picked.sourceIdentityId };
        }
      }

      pushUndo(items);
      const created = await onCreateItem(workspace.board.id, {
        kind,
        x: Math.round(x),
        y: Math.round(y),
        width: overrides?.width ?? toolDef?.defaultWidth ?? 260,
        height: overrides?.height ?? toolDef?.defaultHeight ?? null,
        parentColumnId: overrides?.parentColumnId ?? null,
        inUnsorted: overrides?.inUnsorted ?? false,
        linkedBoardId: overrides?.linkedBoardId ?? null,
        syncedNoteGroupId: overrides?.syncedNoteGroupId ?? null,
        sourceTargetKind: overrides?.sourceTargetKind ?? null,
        sourceTargetId: overrides?.sourceTargetId ?? null,
        sourceProjectId: overrides?.sourceProjectId ?? null,
        payload
      });
      setItems((prev) => [...prev, created]);
      if (!created.inUnsorted) setSelectedIds([created.id]);
    },
    [canEdit, items, onCreateItem, onPickNativeFile, onPickNativeFolder, pushUndo, workspace.board.id]
  );

  const handleUpdatePayload = useCallback(
    (itemId: string, patch: Record<string, unknown>) => {
      setItems((prev) => {
        const target = prev.find((i) => i.id === itemId);
        const syncGroup = target?.syncedNoteGroupId;
        return prev.map((i) => {
          if (i.id === itemId || (syncGroup && i.syncedNoteGroupId === syncGroup)) {
            return { ...i, payload: { ...i.payload, ...patch } };
          }
          return i;
        });
      });
      const existingTimer = payloadTimersRef.current.get(itemId);
      if (existingTimer) clearTimeout(existingTimer);
      payloadTimersRef.current.set(
        itemId,
        setTimeout(() => {
          payloadTimersRef.current.delete(itemId);
          void onUpdateItem(workspace.board.id, itemId, { payload: patch });
        }, 350)
      );
    },
    [onUpdateItem, workspace.board.id]
  );

  const handleDeleteSelected = useCallback(async () => {
    if (!canEdit) return;
    if (selectedConnectorId) {
      await onDeleteConnector(workspace.board.id, selectedConnectorId);
      setConnectors((prev) => prev.filter((c) => c.id !== selectedConnectorId));
      setSelectedConnectorId(null);
      return;
    }
    if (selectedIds.length === 0) return;
    pushUndo(items);
    const toRemove = new Set(selectedIds);
    setItems((prev) => prev.filter((i) => !toRemove.has(i.id)));
    setConnectors((prev) =>
      prev.filter((c) => !toRemove.has(c.sourceItemId ?? '') && !toRemove.has(c.targetItemId ?? ''))
    );
    setSelectedIds([]);
    for (const id of toRemove) {
      await onDeleteItem(workspace.board.id, id);
    }
  }, [canEdit, items, onDeleteConnector, onDeleteItem, pushUndo, selectedConnectorId, selectedIds, workspace.board.id]);

  const handleDuplicateSelected = useCallback(async () => {
    if (!canEdit || selectedItems.length === 0) return;
    pushUndo(items);
    const createdIds: string[] = [];
    for (const src of selectedItems) {
      const copy = await onCreateItem(workspace.board.id, {
        kind: src.kind === 'nested_board' ? 'board_shortcut' : src.kind,
        x: src.x + 28,
        y: src.y + 28,
        width: src.width,
        height: src.height,
        linkedBoardId: src.linkedBoardId,
        sourceTargetKind: src.sourceTargetKind,
        sourceTargetId: src.sourceTargetId,
        sourceProjectId: src.sourceProjectId,
        payload: { ...src.payload }
      });
      setItems((prev) => [...prev, copy]);
      createdIds.push(copy.id);
    }
    setSelectedIds(createdIds);
  }, [canEdit, items, onCreateItem, pushUndo, selectedItems, workspace.board.id]);

  const handleUndo = useCallback(async () => {
    if (!canEdit || undoStack.length === 0) return;
    const prevSnapshot = undoStack[undoStack.length - 1]!;
    setRedoStack((r) => [...r, items]);
    setUndoStack((u) => u.slice(0, -1));
    setItems(prevSnapshot);
    await onBatchUpdateItems(
      workspace.board.id,
      prevSnapshot.map((i) => ({
        id: i.id,
        x: i.x,
        y: i.y,
        width: i.width,
        height: i.height,
        zIndex: i.zIndex,
        locked: i.locked,
        parentColumnId: i.parentColumnId,
        inUnsorted: i.inUnsorted
      }))
    ).catch(() => undefined);
  }, [canEdit, items, onBatchUpdateItems, undoStack, workspace.board.id]);

  const handleRedo = useCallback(async () => {
    if (!canEdit || redoStack.length === 0) return;
    const nextSnapshot = redoStack[redoStack.length - 1]!;
    setUndoStack((u) => [...u, items]);
    setRedoStack((r) => r.slice(0, -1));
    setItems(nextSnapshot);
    await onBatchUpdateItems(
      workspace.board.id,
      nextSnapshot.map((i) => ({
        id: i.id,
        x: i.x,
        y: i.y,
        width: i.width,
        height: i.height,
        zIndex: i.zIndex,
        locked: i.locked,
        parentColumnId: i.parentColumnId,
        inUnsorted: i.inUnsorted
      }))
    ).catch(() => undefined);
  }, [canEdit, items, onBatchUpdateItems, redoStack, workspace.board.id]);

  // Keyboard shortcuts + Clipboard paste (URL -> Link, Image -> Image, Text -> Note)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      const editingText = tag === 'INPUT' || tag === 'TEXTAREA' || (e.target as HTMLElement)?.isContentEditable;
      if (e.key === 'Escape') {
        if (presentationMode) setPresentationMode(false);
        setContextMenu(null);
        setConnectFromId(null);
        setSelectedIds([]);
        setSelectedConnectorId(null);
        return;
      }
      if (editingText) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) void handleRedo();
        else void handleUndo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        void handleRedo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        void handleDuplicateSelected();
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        if (selectedIds.length > 0 || selectedConnectorId) {
          e.preventDefault();
          void handleDeleteSelected();
        }
      }
    };

    const onPaste = (e: ClipboardEvent) => {
      if (!canEdit) return;
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      const imgFile = Array.from(e.clipboardData?.files ?? []).find((f) => f.type.startsWith('image/'));
      if (imgFile) {
        e.preventDefault();
        const reader = new FileReader();
        reader.onload = () => {
          if (typeof reader.result === 'string') {
            void spawnItem('image', 180 - viewport.x, 140 - viewport.y, {
              payload: { src: reader.result, caption: imgFile.name }
            });
          }
        };
        reader.readAsDataURL(imgFile);
        return;
      }
      const text = e.clipboardData?.getData('text/plain')?.trim();
      if (!text) return;
      if (/^https?:\/\/\S+$/i.test(text)) {
        e.preventDefault();
        void spawnItem('link', 180 - viewport.x, 140 - viewport.y, {
          payload: { url: text, title: text }
        });
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('paste', onPaste);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('paste', onPaste);
    };
  }, [
    canEdit,
    handleDeleteSelected,
    handleDuplicateSelected,
    handleRedo,
    handleUndo,
    presentationMode,
    selectedConnectorId,
    selectedIds,
    spawnItem,
    viewport.x,
    viewport.y
  ]);

  // Global pointer move / up for smooth drag, resize, pan, marquee
  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      if (panState) {
        setViewport((v) => ({
          ...v,
          x: panState.origX + (e.clientX - panState.startX),
          y: panState.origY + (e.clientY - panState.startY)
        }));
        return;
      }
      if (dragState) {
        const dx = (e.clientX - dragState.startClientX) / viewport.zoom;
        const dy = (e.clientY - dragState.startClientY) / viewport.zoom;
        const draggedSet = new Set(dragState.ids);
        const otherItems = canvasItems.filter((i) => !draggedSet.has(i.id));
        let guideX: number | null = null;
        let guideY: number | null = null;

        setItems((prev) =>
          prev.map((item) => {
            const orig = dragState.origins[item.id];
            if (!orig) return item;
            let nx = Math.round((orig.x + dx) / 8) * 8;
            let ny = Math.round((orig.y + dy) / 8) * 8;
            if (dragState.ids.length === 1) {
              for (const other of otherItems) {
                if (Math.abs(other.x - nx) < 10) {
                  nx = other.x;
                  guideX = other.x;
                }
                if (Math.abs(other.y - ny) < 10) {
                  ny = other.y;
                  guideY = other.y;
                }
              }
            }
            return { ...item, x: nx, y: ny };
          })
        );
        setSnapLines({ x: guideX, y: guideY });
        return;
      }
      if (resizeState) {
        const dx = (e.clientX - resizeState.startClientX) / viewport.zoom;
        const dy = (e.clientY - resizeState.startClientY) / viewport.zoom;
        const nw = Math.max(140, Math.round(resizeState.origW + dx));
        const nh = Math.max(70, Math.round(resizeState.origH + dy));
        setItems((prev) =>
          prev.map((i) => (i.id === resizeState.id ? { ...i, width: nw, height: nh } : i))
        );
        return;
      }
      if (marquee) {
        const pt = screenToCanvas(e.clientX, e.clientY);
        setMarquee((m) => (m ? { ...m, x2: pt.x, y2: pt.y } : null));
      }
    };

    const onUp = () => {
      if (panState) setPanState(null);
      if (dragState) {
        const movedUpdates = dragState.ids
          .map((id) => itemById.get(id))
          .filter((i): i is BoardCanvasItem => Boolean(i))
          .map((i) => ({ id: i.id, x: i.x, y: i.y }));
        if (movedUpdates.length > 0) {
          void onBatchUpdateItems(workspace.board.id, movedUpdates);
        }
        setDragState(null);
        setSnapLines({ x: null, y: null });
      }
      if (resizeState) {
        const resized = itemById.get(resizeState.id);
        if (resized) {
          void onUpdateItem(workspace.board.id, resized.id, {
            width: resized.width,
            height: resized.height
          });
        }
        setResizeState(null);
      }
      if (marquee) {
        const minX = Math.min(marquee.x1, marquee.x2);
        const maxX = Math.max(marquee.x1, marquee.x2);
        const minY = Math.min(marquee.y1, marquee.y2);
        const maxY = Math.max(marquee.y1, marquee.y2);
        if (maxX - minX > 8 || maxY - minY > 8) {
          const hits = canvasItems
            .filter(
              (i) =>
                i.x + i.width >= minX &&
                i.x <= maxX &&
                i.y + (i.height ?? 140) >= minY &&
                i.y <= maxY
            )
            .map((i) => i.id);
          setSelectedIds(hits);
        }
        setMarquee(null);
      }
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, [
    canvasItems,
    dragState,
    itemById,
    marquee,
    onBatchUpdateItems,
    onUpdateItem,
    panState,
    resizeState,
    screenToCanvas,
    viewport.zoom,
    workspace.board.id
  ]);

  // Alignment, distribution, layering, grouping helpers
  const applyAlignment = async (align: 'left' | 'center' | 'right' | 'top' | 'middle' | 'bottom') => {
    if (!canEdit || selectedItems.length < 2) return;
    pushUndo(items);
    const nextPos = computeAlignedPositions(
      selectedItems.map((i) => ({ id: i.id, x: i.x, y: i.y, width: i.width, height: i.height ?? 140 })),
      align
    );
    const byId = new Map(nextPos.map((p) => [p.id, p]));
    setItems((prev) => prev.map((i) => (byId.has(i.id) ? { ...i, ...byId.get(i.id)! } : i)));
    await onBatchUpdateItems(workspace.board.id, nextPos);
  };

  const applyDistribution = async (axis: 'horizontal' | 'vertical') => {
    if (!canEdit || selectedItems.length < 3) return;
    pushUndo(items);
    const nextPos = computeDistributedPositions(
      selectedItems.map((i) => ({ id: i.id, x: i.x, y: i.y, width: i.width, height: i.height ?? 140 })),
      axis
    );
    const byId = new Map(nextPos.map((p) => [p.id, p]));
    setItems((prev) => prev.map((i) => (byId.has(i.id) ? { ...i, ...byId.get(i.id)! } : i)));
    await onBatchUpdateItems(workspace.board.id, nextPos);
  };

  const handleGroupIntoColumn = async () => {
    if (!canEdit || selectedItems.length < 1) return;
    const minX = Math.min(...selectedItems.map((i) => i.x));
    const minY = Math.min(...selectedItems.map((i) => i.y));
    const col = await onCreateItem(workspace.board.id, {
      kind: 'column',
      x: minX,
      y: minY,
      width: 300,
      payload: { title: 'Grouped Column', color: '#F7F8FA', collapsed: false }
    });
    const updates = selectedItems
      .filter((i) => i.kind !== 'column')
      .map((i, idx) => ({ id: i.id, parentColumnId: col.id, columnSortOrder: idx, inUnsorted: false }));
    setItems((prev) => [
      ...prev.map((i) => {
        const u = updates.find((x) => x.id === i.id);
        return u ? { ...i, parentColumnId: col.id, columnSortOrder: u.columnSortOrder, inUnsorted: false } : i;
      }),
      col
    ]);
    await onBatchUpdateItems(workspace.board.id, updates);
    setSelectedIds([col.id]);
  };

  const handleLayerChange = async (mode: 'front' | 'back' | 'forward' | 'backward') => {
    if (!canEdit || selectedItems.length !== 1) return;
    const target = selectedItems[0]!;
    const maxZ = Math.max(1, ...items.map((i) => i.zIndex));
    const minZ = Math.min(1, ...items.map((i) => i.zIndex));
    const nextZ =
      mode === 'front' ? maxZ + 1 : mode === 'back' ? Math.max(0, minZ - 1) : mode === 'forward' ? target.zIndex + 1 : Math.max(0, target.zIndex - 1);
    setItems((prev) => prev.map((i) => (i.id === target.id ? { ...i, zIndex: nextZ } : i)));
    await onUpdateItem(workspace.board.id, target.id, { zIndex: nextZ });
  };

  const handleExportPng = () => {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1400" height="900"><rect width="100%" height="100%" fill="#FFFFFF"/><text x="32" y="48" font-family="Segoe UI,sans-serif" font-size="24" font-weight="700" fill="#182137">${workspace.board.name.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</text>${canvasItems
      .slice(0, 80)
      .map((i) => {
        const label = String(i.payload.title ?? i.payload.text ?? i.payload.label ?? i.payload.fileName ?? i.kind)
          .slice(0, 42)
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;');
        const fill = i.kind === 'sticky_note' ? String(i.payload.color ?? '#FFF4C4') : '#F7F8FA';
        return `<rect x="${Math.max(20, i.x)}" y="${Math.max(70, i.y)}" width="${i.width}" height="${i.height ?? 110}" rx="8" fill="${fill}" stroke="#D5D8DF"/><text x="${Math.max(32, i.x + 12)}" y="${Math.max(96, i.y + 26)}" font-family="Segoe UI,sans-serif" font-size="13" fill="#182137">${label}</text>`;
      })
      .join('')}</svg>`;
    const img = new Image();
    const svgBlob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(svgBlob);
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = 1400;
      c.height = 900;
      const ctx = c.getContext('2d');
      ctx?.drawImage(img, 0, 0);
      URL.revokeObjectURL(url);
      c.toBlob((png) => {
        if (!png) return;
        const pngUrl = URL.createObjectURL(png);
        const a = document.createElement('a');
        a.href = pngUrl;
        a.download = `${workspace.board.name.replace(/[^a-z0-9-_]+/gi, '_')}.png`;
        a.click();
        URL.revokeObjectURL(pngUrl);
      }, 'image/png');
    };
    img.src = url;
    showToast('Exported PNG snapshot');
  };

  // Load CWOS records when picker opens
  useEffect(() => {
    if (!cwosPickerOpen || !onBrowseCwosRecords) return;
    void onBrowseCwosRecords({ category: pickerCategory, q: pickerQuery }).then(setPickerItems);
  }, [cwosPickerOpen, pickerCategory, pickerQuery, onBrowseCwosRecords]);

  // Search matches on current board
  const searchMatches = useMemo(() => {
    const q = boardSearch.trim().toLowerCase();
    if (!q) return [];
    return items.filter((i) => JSON.stringify(i.payload).toLowerCase().includes(q));
  }, [boardSearch, items]);

  const bgPattern: React.CSSProperties =
    workspace.board.backgroundStyle === 'grid'
      ? {
          backgroundImage:
            'linear-gradient(to right, var(--cw-border-divider) 1px, transparent 1px), linear-gradient(to bottom, var(--cw-border-divider) 1px, transparent 1px)',
          backgroundSize: `${24 * viewport.zoom}px ${24 * viewport.zoom}px`,
          backgroundPosition: `${viewport.x}px ${viewport.y}px`
        }
      : workspace.board.backgroundStyle === 'dots'
        ? {
            backgroundImage: 'radial-gradient(var(--cw-border-control) 1px, transparent 1px)',
            backgroundSize: `${24 * viewport.zoom}px ${24 * viewport.zoom}px`,
            backgroundPosition: `${viewport.x}px ${viewport.y}px`
          }
        : {};

  const renderCardFrame = (item: BoardCanvasItem, inColumn = false) => {
    const isSel = selectedIds.includes(item.id);
    const isMatch = boardSearch.trim().length > 0 && searchMatches.some((m) => m.id === item.id);
    const isConnectingSource = connectFromId === item.id;
    return (
      <div
        key={item.id}
        data-testid={`canvas-item-${item.id}`}
        data-item-kind={item.kind}
        draggable={canEdit && !item.locked && item.kind !== 'column'}
        onDragStart={(e) => {
          e.dataTransfer.setData('application/x-cwos-card-id', item.id);
        }}
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          e.stopPropagation();
          setContextMenu(null);
          setSelectedConnectorId(null);

          if (connectFromId && connectFromId !== item.id && canEdit) {
            const src = itemById.get(connectFromId);
            if (src) {
              const c1 = getCardCenter(src);
              const c2 = getCardCenter(item);
              void onCreateConnector(workspace.board.id, {
                sourceItemId: src.id,
                targetItemId: item.id,
                x1: c1.x,
                y1: c1.y,
                x2: c2.x,
                y2: c2.y,
                curveType: 'curved',
                strokeColor: '#5046C8',
                endHead: 'arrow'
              }).then((conn) => setConnectors((prev) => [...prev, conn]));
            }
            setConnectFromId(null);
            return;
          }

          let nextSelected = selectedIds;
          if (e.shiftKey || e.ctrlKey || e.metaKey) {
            nextSelected = isSel ? selectedIds.filter((id) => id !== item.id) : [...selectedIds, item.id];
          } else if (!isSel) {
            // If part of a group, select entire group
            if (item.groupId) {
              nextSelected = items.filter((x) => x.groupId === item.groupId).map((x) => x.id);
            } else {
              nextSelected = [item.id];
            }
          }
          setSelectedIds(nextSelected);

          if (!inColumn && canEdit && !item.locked && !presentationMode) {
            const origins: Record<string, { x: number; y: number }> = {};
            for (const id of nextSelected) {
              const target = itemById.get(id);
              if (target && !target.locked && !target.parentColumnId) {
                origins[id] = { x: target.x, y: target.y };
              }
            }
            if (Object.keys(origins).length > 0) {
              pushUndo(items);
              setDragState({
                ids: Object.keys(origins),
                startClientX: e.clientX,
                startClientY: e.clientY,
                origins
              });
            }
          }
        }}
        onContextMenu={(e) => {
          e.preventDefault();
          e.stopPropagation();
          if (!selectedIds.includes(item.id)) setSelectedIds([item.id]);
          const pt = screenToCanvas(e.clientX, e.clientY);
          setContextMenu({ x: e.clientX, y: e.clientY, canvasX: pt.x, canvasY: pt.y, itemId: item.id });
        }}
        style={{
          position: inColumn ? 'relative' : 'absolute',
          left: inColumn ? undefined : `${item.x}px`,
          top: inColumn ? undefined : `${item.y}px`,
          width: inColumn ? '100%' : `${item.width}px`,
          zIndex: inColumn ? 1 : item.zIndex,
          background:
            item.kind === 'sticky_note' || item.kind === 'text' || item.kind === 'shape' || item.kind === 'column' || item.kind === 'comment_pin'
              ? 'transparent'
              : 'var(--cw-bg-surface)',
          border:
            item.kind === 'text' || item.kind === 'shape' || item.kind === 'column'
              ? isSel
                ? '2px solid var(--cw-selection)'
                : '1px solid transparent'
              : isSel
                ? '2px solid var(--cw-selection)'
                : isMatch
                  ? '2px solid var(--cw-warning-accent)'
                  : '1px solid var(--cw-border-subtle)',
          borderRadius: '10px',
          boxShadow:
            item.kind === 'text' || item.kind === 'shape' || item.kind === 'sticky_note'
              ? undefined
              : isSel
                ? '0 6px 20px var(--cw-selection-hover)'
                : 'var(--cw-shadow-sm)',
          cursor: item.locked ? 'default' : inColumn ? 'grab' : 'move',
          userSelect: 'none'
        }}
      >
        {item.locked ? (
          <span
            title="Locked"
            style={{
              position: 'absolute',
              top: '4px',
              right: '6px',
              fontSize: '10px',
              color: 'var(--cw-text-muted)',
              zIndex: 3
            }}
          >
            🔒
          </span>
        ) : null}

        <VisualBoardCardRenderer
          item={item}
          canEdit={canEdit && !item.locked && !presentationMode}
          isSelected={isSel}
          onUpdatePayload={handleUpdatePayload}
          onOpenNestedBoard={onOpenBoard}
          onOpenCwosRecord={onOpenCwosRecord}
          onOpenFileRef={onOpenFileRef}
          onRevealFileRef={onRevealFileRef}
          onExpandDocument={setExpandedDoc}
          onConvertTodoToTask={
            onConvertTodoToTask
              ? (text, itemId, todoId) => {
                  void onConvertTodoToTask(text).then((res) => {
                    if (!res) return;
                    const cur = itemById.get(itemId);
                    const todos = Array.isArray(cur?.payload.items) ? (cur!.payload.items as Array<{ id: string; text: string; done: boolean; linkedTaskId?: string | null }>) : [];
                    handleUpdatePayload(itemId, {
                      items: todos.map((t) => (t.id === todoId ? { ...t, linkedTaskId: res.taskId } : t))
                    });
                    showToast('Created Creative Work OS Task');
                  });
                }
              : undefined
          }
          childItems={item.kind === 'column' ? (childrenByColumn.get(item.id) ?? []) : undefined}
          renderChildCard={(child) => renderCardFrame(child, true)}
          onDropCardIntoColumn={(colId, cardId) => {
            const targetCard = itemById.get(cardId);
            if (!targetCard || targetCard.kind === 'column' || targetCard.parentColumnId === colId) return;
            pushUndo(items);
            const nextOrder = (childrenByColumn.get(colId) ?? []).length;
            setItems((prev) =>
              prev.map((x) =>
                x.id === cardId ? { ...x, parentColumnId: colId, columnSortOrder: nextOrder, inUnsorted: false } : x
              )
            );
            void onUpdateItem(workspace.board.id, cardId, {
              parentColumnId: colId,
              columnSortOrder: nextOrder,
              inUnsorted: false
            });
          }}
          onAddCardInColumn={(colId, kind) => {
            void spawnItem(kind, 0, 0, {
              parentColumnId: colId,
              width: 268
            });
          }}
        />

        {/* Edge connector handle */}
        {!inColumn && canEdit && !presentationMode && (isSel || isConnectingSource) ? (
          <button
            type="button"
            title="Click then click another card to connect with an arrow"
            aria-label="Connect arrow from this card"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              setConnectFromId((cur) => (cur === item.id ? null : item.id));
              showToast('Click a destination card to attach arrow');
            }}
            style={{
              position: 'absolute',
              right: '-9px',
              top: '50%',
              transform: 'translateY(-50%)',
              width: '18px',
              height: '18px',
              borderRadius: '50%',
              border: '2px solid var(--cw-bg-surface)',
              background: isConnectingSource ? 'var(--cw-danger)' : 'var(--cw-selection)',
              color: 'var(--cw-text-on-solid)',
              fontSize: '11px',
              lineHeight: 1,
              cursor: 'crosshair',
              padding: 0,
              zIndex: 6
            }}
          >
            +
          </button>
        ) : null}

        {/* Bottom-right resize handle */}
        {!inColumn && canEdit && !item.locked && !presentationMode && isSel ? (
          <div
            role="presentation"
            title="Drag to resize"
            onPointerDown={(e) => {
              e.stopPropagation();
              pushUndo(items);
              setResizeState({
                id: item.id,
                startClientX: e.clientX,
                startClientY: e.clientY,
                origW: item.width,
                origH: item.height ?? 140
              });
            }}
            style={{
              position: 'absolute',
              right: '-4px',
              bottom: '-4px',
              width: '12px',
              height: '12px',
              borderRadius: '3px',
              background: 'var(--cw-selection)',
              border: '2px solid var(--cw-bg-surface)',
              cursor: 'nwse-resize',
              zIndex: 6
            }}
          />
        ) : null}
      </div>
    );
  };

  return (
    <div
      data-testid="visual-board-studio"
      style={{
        position: presentationMode ? 'fixed' : 'relative',
        inset: presentationMode ? 0 : undefined,
        zIndex: presentationMode ? 90 : 1,
        height: presentationMode ? '100vh' : 'calc(100vh - 118px)',
        minHeight: '560px',
        display: 'flex',
        flexDirection: 'column',
        background: 'var(--cw-bg-canvas)',
        border: presentationMode ? 'none' : '1px solid var(--cw-border-subtle)',
        borderRadius: presentationMode ? 0 : '12px',
        overflow: 'hidden'
      }}
    >
      {/* Compact Board Header */}
      <header
        data-testid="visual-board-header"
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '8px',
          padding: '8px 12px',
          background: 'var(--cw-bg-surface)',
          borderBottom: '1px solid var(--cw-border-subtle)',
          zIndex: 20
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
          {!presentationMode ? (
            <Button size="sm" variant="ghost" onClick={onBackToBoardsHome} data-testid="board-back-home">
              ← Boards
            </Button>
          ) : (
            <Button size="sm" variant="secondary" onClick={() => setPresentationMode(false)} data-testid="exit-presentation">
              Exit Presentation (Esc)
            </Button>
          )}
          {workspace.breadcrumbs.length > 1 ? (
            <nav aria-label="Board breadcrumbs" style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '12px', color: 'var(--cw-text-muted)' }}>
              {workspace.breadcrumbs.slice(0, -1).map((bc) => (
                <React.Fragment key={bc.id}>
                  <button
                    type="button"
                    onClick={() => onOpenBoard(bc.id)}
                    style={{ border: 'none', background: 'transparent', color: 'var(--cw-accent-text)', cursor: 'pointer', font: 'inherit', padding: '2px 4px' }}
                  >
                    {bc.name}
                  </button>
                  <span>/</span>
                </React.Fragment>
              ))}
            </nav>
          ) : null}
          <input
            type="text"
            aria-label="Board name"
            data-testid="visual-board-title-input"
            readOnly={!canEdit || presentationMode}
            value={boardName}
            onChange={(e) => setBoardName(e.target.value)}
            onBlur={() => {
              if (canEdit && boardName.trim() && boardName.trim() !== workspace.board.name) {
                void onUpdateBoardMeta(workspace.board.id, { name: boardName.trim() });
              }
            }}
            style={{
              border: 'none',
              background: 'transparent',
              font: 'inherit',
              fontWeight: 700,
              fontSize: '15px',
              color: 'var(--cw-text-primary)',
              width: '200px',
              outline: 'none'
            }}
          />
          {workspace.board.sharingMode === 'shared' ? (
            <span style={{ fontSize: '11px', padding: '2px 7px', borderRadius: '99px', background: 'var(--cw-success-bg)', color: 'var(--cw-success-text)', fontWeight: 600 }}>
              Shared
            </span>
          ) : null}
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '6px' }}>
          {!presentationMode ? (
            <>
              <input
                type="search"
                aria-label="Search this board"
                placeholder="Search board…"
                value={boardSearch}
                onChange={(e) => setBoardSearch(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && searchMatches[0]) focusItem(searchMatches[0]);
                }}
                style={{
                  width: '140px',
                  padding: '4px 8px',
                  fontSize: '12px',
                  border: '1px solid var(--cw-border-subtle)',
                  borderRadius: '6px',
                  background: 'var(--cw-bg-subtle)',
                  color: 'var(--cw-text-primary)'
                }}
              />
              <Button size="sm" variant="ghost" disabled={!canEdit || undoStack.length === 0} onClick={() => void handleUndo()} title="Undo (Ctrl+Z)">
                ↶
              </Button>
              <Button size="sm" variant="ghost" disabled={!canEdit || redoStack.length === 0} onClick={() => void handleRedo()} title="Redo (Ctrl+Y)">
                ↷
              </Button>
            </>
          ) : null}

          {/* Zoom Controls */}
          <div style={{ display: 'inline-flex', alignItems: 'center', border: '1px solid var(--cw-border-subtle)', borderRadius: '6px', overflow: 'hidden' }}>
            <button type="button" aria-label="Zoom out" onClick={() => setViewport((v) => ({ ...v, zoom: Math.max(0.25, Number((v.zoom - 0.15).toFixed(2))) }))} style={{ border: 'none', background: 'var(--cw-bg-surface)', padding: '3px 7px', cursor: 'pointer' }}>−</button>
            <button type="button" aria-label="Reset zoom to 100%" onClick={() => setViewport((v) => ({ ...v, zoom: 1 }))} style={{ border: 'none', background: 'var(--cw-bg-surface)', padding: '3px 6px', fontSize: '11.5px', cursor: 'pointer', minWidth: '42px' }}>{Math.round(viewport.zoom * 100)}%</button>
            <button type="button" aria-label="Zoom in" onClick={() => setViewport((v) => ({ ...v, zoom: Math.min(2.5, Number((v.zoom + 0.15).toFixed(2))) }))} style={{ border: 'none', background: 'var(--cw-bg-surface)', padding: '3px 7px', cursor: 'pointer' }}>+</button>
            <button type="button" onClick={fitToContent} style={{ border: 'none', borderLeft: '1px solid var(--cw-border-subtle)', background: 'var(--cw-bg-subtle)', padding: '3px 7px', fontSize: '11px', cursor: 'pointer' }}>Fit</button>
          </div>

          {!presentationMode ? (
            <>
              <Button
                size="sm"
                variant={unsortedOpen ? 'primary' : 'secondary'}
                data-testid="toggle-unsorted-btn"
                onClick={() => {
                  setUnsortedOpen((o) => !o);
                  setCommentsOpen(false);
                }}
              >
                Unsorted ({unsortedItems.length})
              </Button>
              <Button
                size="sm"
                variant={commentsOpen ? 'primary' : 'secondary'}
                onClick={() => {
                  setCommentsOpen((o) => !o);
                  setUnsortedOpen(false);
                }}
              >
                Comments ({workspace.comments.length})
              </Button>
              <Button size="sm" variant="secondary" onClick={() => setShareOpen(true)} data-testid="board-share-btn">
                Share
              </Button>
              <Button size="sm" variant="secondary" onClick={() => setExportOpen((o) => !o)} data-testid="board-export-btn">
                Export
              </Button>
              <Button size="sm" variant="secondary" onClick={() => setPresentationMode(true)} data-testid="board-present-btn">
                Present
              </Button>
              {canEdit ? (
                <Button size="sm" variant="ghost" onClick={() => setTemplateSaveOpen(true)} title="Save layout as reusable template">
                  Save Template
                </Button>
              ) : null}
            </>
          ) : null}
        </div>
      </header>

      {/* Contextual Editing Toolbar (visible ONLY when objects or a connector are selected) */}
      {!presentationMode && canEdit && (selectedItems.length > 0 || selectedConnector) ? (
        <div
          data-testid="visual-board-context-toolbar"
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            gap: '6px',
            padding: '6px 12px',
            background: 'var(--cw-bg-subtle)',
            borderBottom: '1px solid var(--cw-border-subtle)',
            fontSize: '12px',
            zIndex: 18
          }}
        >
          {selectedConnector ? (
            <>
              <strong>Connector:</strong>
              {(['straight', 'curved', 'elbow'] as const).map((ct) => (
                <Button
                  key={ct}
                  size="sm"
                  variant={selectedConnector.curveType === ct ? 'primary' : 'secondary'}
                  onClick={() => {
                    setConnectors((prev) => prev.map((c) => (c.id === selectedConnector.id ? { ...c, curveType: ct } : c)));
                    void onUpdateConnector(workspace.board.id, selectedConnector.id, { curveType: ct });
                  }}
                >
                  {ct}
                </Button>
              ))}
              {(['solid', 'dashed', 'dotted'] as const).map((ls) => (
                <Button
                  key={ls}
                  size="sm"
                  variant={selectedConnector.lineStyle === ls ? 'primary' : 'secondary'}
                  onClick={() => {
                    setConnectors((prev) => prev.map((c) => (c.id === selectedConnector.id ? { ...c, lineStyle: ls } : c)));
                    void onUpdateConnector(workspace.board.id, selectedConnector.id, { lineStyle: ls });
                  }}
                >
                  {ls}
                </Button>
              ))}
              <input
                type="text"
                placeholder="Arrow label…"
                value={selectedConnector.label}
                onChange={(e) => {
                  const lbl = e.target.value;
                  setConnectors((prev) => prev.map((c) => (c.id === selectedConnector.id ? { ...c, label: lbl } : c)));
                  void onUpdateConnector(workspace.board.id, selectedConnector.id, { label: lbl });
                }}
                style={{ padding: '3px 6px', borderRadius: '4px', border: '1px solid var(--cw-border-subtle)', fontSize: '12px' }}
              />
              <Button size="sm" variant="danger" onClick={() => void handleDeleteSelected()}>
                Delete Arrow
              </Button>
            </>
          ) : selectedItems.length === 1 ? (
            <>
              <strong>{selectedItems[0]!.kind.replace(/_/g, ' ')}:</strong>
              {selectedItems[0]!.kind === 'sticky_note' ? (
                <div style={{ display: 'inline-flex', gap: '4px', alignItems: 'center' }}>
                  {STICKY_COLORS.map((c) => (
                    <button
                      key={c.value}
                      type="button"
                      title={c.label}
                      onClick={() => handleUpdatePayload(selectedItems[0]!.id, { color: c.value })}
                      style={{
                        width: '18px',
                        height: '18px',
                        borderRadius: '50%',
                        border: selectedItems[0]!.payload.color === c.value ? '2px solid var(--cw-selection)' : '1px solid var(--cw-border-separation)',
                        background: c.value,
                        cursor: 'pointer'
                      }}
                    />
                  ))}
                </div>
              ) : null}
              {(selectedItems[0]!.kind === 'note' || selectedItems[0]!.kind === 'text' || selectedItems[0]!.kind === 'document') ? (
                <>
                  <Button size="sm" variant="secondary" onClick={() => handleUpdatePayload(selectedItems[0]!.id, { bold: !selectedItems[0]!.payload.bold })}>
                    <strong>B</strong>
                  </Button>
                  <Button size="sm" variant="secondary" onClick={() => handleUpdatePayload(selectedItems[0]!.id, { italic: !selectedItems[0]!.payload.italic })}>
                    <em>I</em>
                  </Button>
                  <Button size="sm" variant="secondary" onClick={() => {
                    const syncId = selectedItems[0]!.syncedNoteGroupId ?? crypto.randomUUID();
                    void onUpdateItem(workspace.board.id, selectedItems[0]!.id, { syncedNoteGroupId: syncId });
                    void spawnItem(selectedItems[0]!.kind, selectedItems[0]!.x + 36, selectedItems[0]!.y + 36, {
                      width: selectedItems[0]!.width,
                      syncedNoteGroupId: syncId,
                      payload: { ...selectedItems[0]!.payload }
                    });
                    setItems((prev) => prev.map((x) => (x.id === selectedItems[0]!.id ? { ...x, syncedNoteGroupId: syncId } : x)));
                    showToast('Created Synced Note reference');
                  }}>
                    Create Synced Copy
                  </Button>
                </>
              ) : null}
              {selectedItems[0]!.kind === 'shape' ? (
                <>
                  {(['rounded_rect', 'rect', 'circle'] as const).map((st) => (
                    <Button key={st} size="sm" variant="secondary" onClick={() => handleUpdatePayload(selectedItems[0]!.id, { shapeType: st })}>
                      {st === 'rounded_rect' ? 'Rounded' : st === 'rect' ? 'Square' : 'Circle'}
                    </Button>
                  ))}
                </>
              ) : null}
              <Button size="sm" variant="secondary" onClick={() => void handleLayerChange('front')}>Front</Button>
              <Button size="sm" variant="secondary" onClick={() => void handleLayerChange('back')}>Back</Button>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => {
                  const nextLocked = !selectedItems[0]!.locked;
                  setItems((prev) => prev.map((i) => (i.id === selectedItems[0]!.id ? { ...i, locked: nextLocked } : i)));
                  void onUpdateItem(workspace.board.id, selectedItems[0]!.id, { locked: nextLocked });
                }}
              >
                {selectedItems[0]!.locked ? 'Unlock' : 'Lock'}
              </Button>
              <Button size="sm" variant="secondary" onClick={() => void handleDuplicateSelected()}>Duplicate</Button>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => {
                  const id = selectedItems[0]!.id;
                  setItems((prev) => prev.map((i) => (i.id === id ? { ...i, inUnsorted: true, parentColumnId: null } : i)));
                  setSelectedIds([]);
                  void onUpdateItem(workspace.board.id, id, { inUnsorted: true, parentColumnId: null });
                  setUnsortedOpen(true);
                }}
              >
                Send to Unsorted
              </Button>
              {allBoards.length > 1 ? (
                <Button size="sm" variant="secondary" onClick={() => setMoveBoardOpen(true)}>Move to Board…</Button>
              ) : null}
              <Button size="sm" variant="danger" onClick={() => void handleDeleteSelected()}>Remove</Button>
            </>
          ) : (
            <>
              <strong>{selectedItems.length} selected:</strong>
              <Button size="sm" variant="secondary" onClick={() => void applyAlignment('left')}>Align Left</Button>
              <Button size="sm" variant="secondary" onClick={() => void applyAlignment('center')}>Center</Button>
              <Button size="sm" variant="secondary" onClick={() => void applyAlignment('top')}>Align Top</Button>
              {selectedItems.length >= 3 ? (
                <>
                  <Button size="sm" variant="secondary" onClick={() => void applyDistribution('horizontal')}>Distribute H</Button>
                  <Button size="sm" variant="secondary" onClick={() => void applyDistribution('vertical')}>Distribute V</Button>
                </>
              ) : null}
              <Button
                size="sm"
                variant="secondary"
                onClick={() => {
                  const alreadyGrouped = selectedItems.every((i) => i.groupId && i.groupId === selectedItems[0]!.groupId);
                  const nextGroupId = alreadyGrouped ? null : crypto.randomUUID();
                  setItems((prev) => prev.map((i) => (selectedIds.includes(i.id) ? { ...i, groupId: nextGroupId } : i)));
                  void onBatchUpdateItems(workspace.board.id, selectedIds.map((id) => ({ id, groupId: nextGroupId })));
                }}
              >
                {selectedItems.every((i) => i.groupId && i.groupId === selectedItems[0]!.groupId) ? 'Ungroup' : 'Group'}
              </Button>
              <Button size="sm" variant="secondary" onClick={() => void handleGroupIntoColumn()}>Group into Column</Button>
              <Button size="sm" variant="danger" onClick={() => void handleDeleteSelected()}>Remove Selected</Button>
            </>
          )}
        </div>
      ) : null}

      {/* Main Workspace Body: Left Creation Toolbar + Infinite Canvas + Optional Right Drawer */}
      <div style={{ flex: 1, display: 'flex', minHeight: 0, position: 'relative' }}>
        {/* Left Vertical Milanote-Style Creation Toolbar */}
        {!presentationMode && canEdit ? (
          <aside
            aria-label="Board creation tools"
            data-testid="visual-board-toolbar"
            style={{
              width: '74px',
              flexShrink: 0,
              background: 'var(--cw-bg-surface)',
              borderRight: '1px solid var(--cw-border-subtle)',
              padding: '8px 6px',
              display: 'flex',
              flexDirection: 'column',
              gap: '4px',
              overflowY: 'auto',
              zIndex: 15
            }}
          >
            {TOOLBAR_ITEMS.map((tool) => (
              <button
                key={tool.kind}
                type="button"
                draggable={tool.kind !== 'connector'}
                data-testid={`tool-${tool.kind}`}
                title={`Click or drag ${tool.label} onto the canvas`}
                onDragStart={(e) => {
                  e.dataTransfer.setData('application/x-cwos-tool', tool.kind);
                }}
                onClick={() => {
                  if (tool.kind === 'connector') {
                    if (selectedItems.length >= 2) {
                      const c1 = getCardCenter(selectedItems[0]!);
                      const c2 = getCardCenter(selectedItems[1]!);
                      void onCreateConnector(workspace.board.id, {
                        sourceItemId: selectedItems[0]!.id,
                        targetItemId: selectedItems[1]!.id,
                        x1: c1.x,
                        y1: c1.y,
                        x2: c2.x,
                        y2: c2.y
                      }).then((conn) => setConnectors((prev) => [...prev, conn]));
                    } else if (selectedItems.length === 1) {
                      setConnectFromId(selectedItems[0]!.id);
                      showToast('Click another card to connect arrow');
                    } else {
                      void onCreateConnector(workspace.board.id, {
                        x1: 120 - viewport.x,
                        y1: 120 - viewport.y,
                        x2: 320 - viewport.x,
                        y2: 200 - viewport.y
                      }).then((conn) => setConnectors((prev) => [...prev, conn]));
                    }
                    return;
                  }
                  const offset = (canvasItems.length % 6) * 28;
                  void spawnItem(tool.kind, Math.round((140 - viewport.x) / viewport.zoom) + offset, Math.round((100 - viewport.y) / viewport.zoom) + offset);
                }}
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '2px',
                  padding: '6px 4px',
                  border: '1px solid transparent',
                  borderRadius: '8px',
                  background: 'transparent',
                  color: 'var(--cw-text-primary)',
                  font: 'inherit',
                  fontSize: '10.5px',
                  fontWeight: 500,
                  cursor: 'pointer'
                }}
              >
                <span style={{ fontSize: '15px', lineHeight: 1.1 }}>{tool.icon}</span>
                <span>{tool.label}</span>
              </button>
            ))}

            {onBrowseCwosRecords ? (
              <button
                type="button"
                data-testid="tool-cwos-record"
                onClick={() => setCwosPickerOpen(true)}
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: '2px',
                  padding: '6px 4px',
                  marginTop: '4px',
                  border: '1px dashed var(--cw-border-strong)',
                  borderRadius: '8px',
                  background: 'var(--cw-selection-bg)',
                  color: 'var(--cw-selection-text)',
                  font: 'inherit',
                  fontSize: '10px',
                  fontWeight: 600,
                  cursor: 'pointer'
                }}
              >
                <span style={{ fontSize: '14px' }}>⊕</span>
                <span>CWOS</span>
              </button>
            ) : null}
          </aside>
        ) : null}

        {/* Infinite 2D Freeform Canvas */}
        <div
          ref={canvasWrapRef}
          data-testid="visual-board-canvas"
          onWheel={(e) => {
            if (e.ctrlKey || e.metaKey) {
              e.preventDefault();
              const factor = e.deltaY < 0 ? 1.08 : 0.92;
              setViewport((v) => ({
                ...v,
                zoom: Math.min(2.5, Math.max(0.25, Number((v.zoom * factor).toFixed(2))))
              }));
            } else {
              setViewport((v) => ({ ...v, x: v.x - e.deltaX, y: v.y - e.deltaY }));
            }
          }}
          onPointerDown={(e) => {
            setContextMenu(null);
            setExportOpen(false);
            if (e.button === 1 || (e.button === 0 && e.altKey)) {
              e.preventDefault();
              setPanState({ startX: e.clientX, startY: e.clientY, origX: viewport.x, origY: viewport.y });
              return;
            }
            if (e.button === 0) {
              setSelectedIds([]);
              setSelectedConnectorId(null);
              setConnectFromId(null);
              const pt = screenToCanvas(e.clientX, e.clientY);
              setMarquee({ x1: pt.x, y1: pt.y, x2: pt.x, y2: pt.y });
            }
          }}
          onDoubleClick={(e) => {
            if (!canEdit || presentationMode) return;
            const pt = screenToCanvas(e.clientX, e.clientY);
            void spawnItem('sticky_note', pt.x - 110, pt.y - 55);
          }}
          onContextMenu={(e) => {
            e.preventDefault();
            const pt = screenToCanvas(e.clientX, e.clientY);
            setContextMenu({ x: e.clientX, y: e.clientY, canvasX: pt.x, canvasY: pt.y, itemId: null });
          }}
          onDragOver={(e) => {
            if (!canEdit) return;
            e.preventDefault();
          }}
          onDrop={(e) => {
            if (!canEdit) return;
            e.preventDefault();
            const pt = screenToCanvas(e.clientX, e.clientY);

            // 1. Toolbar drag onto canvas
            const toolKind = e.dataTransfer.getData('application/x-cwos-tool') as BoardCanvasItemKind;
            if (toolKind) {
              void spawnItem(toolKind, pt.x - 120, pt.y - 40);
              return;
            }

            // 2. Dragging card out of Column or Unsorted onto freeform canvas
            const draggedCardId = e.dataTransfer.getData('application/x-cwos-card-id');
            if (draggedCardId) {
              const card = itemById.get(draggedCardId);
              if (card && (card.parentColumnId || card.inUnsorted)) {
                pushUndo(items);
                setItems((prev) =>
                  prev.map((x) =>
                    x.id === draggedCardId
                      ? { ...x, x: pt.x - 120, y: pt.y - 40, parentColumnId: null, inUnsorted: false }
                      : x
                  )
                );
                void onUpdateItem(workspace.board.id, draggedCardId, {
                  x: pt.x - 120,
                  y: pt.y - 40,
                  parentColumnId: null,
                  inUnsorted: false
                });
              }
              return;
            }

            // 3. OS File Explorer / Finder drag-and-drop onto canvas!
            const droppedFiles = Array.from(e.dataTransfer.files ?? []);
            droppedFiles.forEach((file, idx) => {
              const ox = pt.x + idx * 30;
              const oy = pt.y + idx * 30;
              if (file.type.startsWith('image/')) {
                const reader = new FileReader();
                reader.onload = () => {
                  if (typeof reader.result === 'string') {
                    void spawnItem('image', ox, oy, { payload: { src: reader.result, caption: file.name } });
                  }
                };
                reader.readAsDataURL(file);
              } else {
                const nativePath = (file as unknown as { path?: string }).path;
                void spawnItem('file_ref', ox, oy, {
                  payload: {
                    fileName: file.name,
                    sourcePath: nativePath || `Local file (${Math.round(file.size / 1024)} KB)`,
                    caption: ''
                  }
                });
              }
            });
          }}
          style={{
            flex: 1,
            position: 'relative',
            overflow: 'hidden',
            backgroundColor: 'var(--cw-bg-subtle)',
            cursor: panState ? 'grabbing' : connectFromId ? 'crosshair' : 'default',
            ...bgPattern
          }}
        >
          {/* Transformed World Layer */}
          <div
            style={{
              position: 'absolute',
              inset: 0,
              transform: `translate(${viewport.x}px, ${viewport.y}px) scale(${viewport.zoom})`,
              transformOrigin: '0 0'
            }}
          >
            {/* SVG Connectors & Snap Guides Layer */}
            <svg
              style={{
                position: 'absolute',
                left: 0,
                top: 0,
                width: '10000px',
                height: '10000px',
                overflow: 'visible',
                pointerEvents: 'none',
                zIndex: 0
              }}
            >
              <defs>
                <marker id="cw-arrow-end" markerWidth="10" markerHeight="10" refX="8" refY="3" orient="auto">
                  <path d="M0,0 L0,6 L9,3 z" fill="currentColor" />
                </marker>
              </defs>
              {connectors.map((c) => {
                const src = c.sourceItemId ? itemById.get(c.sourceItemId) : null;
                const dst = c.targetItemId ? itemById.get(c.targetItemId) : null;
                const p1 = src ? getCardCenter(src) : { x: c.x1, y: c.y1 };
                const p2 = dst ? getCardCenter(dst) : { x: c.x2, y: c.y2 };
                const midX = (p1.x + p2.x) / 2;
                const midY = (p1.y + p2.y) / 2;
                const d =
                  c.curveType === 'straight'
                    ? `M${p1.x},${p1.y} L${p2.x},${p2.y}`
                    : c.curveType === 'elbow'
                      ? `M${p1.x},${p1.y} L${midX},${p1.y} L${midX},${p2.y} L${p2.x},${p2.y}`
                      : `M${p1.x},${p1.y} Q${midX},${p1.y} ${p2.x},${p2.y}`;
                const dash = c.lineStyle === 'dashed' ? '8 5' : c.lineStyle === 'dotted' ? '2 5' : undefined;
                const isSel = selectedConnectorId === c.id;
                return (
                  <g
                    key={c.id}
                    style={{ color: isSel ? 'var(--cw-selection)' : c.strokeColor, pointerEvents: 'stroke', cursor: 'pointer' }}
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedIds([]);
                      setSelectedConnectorId(c.id);
                    }}
                  >
                    <path d={d} fill="none" stroke="transparent" strokeWidth={14} />
                    <path
                      d={d}
                      fill="none"
                      stroke={isSel ? 'var(--cw-selection)' : c.strokeColor}
                      strokeWidth={isSel ? c.strokeWidth + 1.5 : c.strokeWidth}
                      strokeDasharray={dash}
                      markerEnd={c.endHead === 'arrow' ? 'url(#cw-arrow-end)' : undefined}
                    />
                    {c.label ? (
                      <text x={midX} y={midY - 6} textAnchor="middle" fontSize="12" fontWeight="600" fill="var(--cw-text-primary)">
                        {c.label}
                      </text>
                    ) : null}
                  </g>
                );
              })}
              {snapLines.x !== null ? (
                <line x1={snapLines.x} y1={-4000} x2={snapLines.x} y2={4000} stroke="var(--cw-selection)" strokeWidth={1} strokeDasharray="4 4" />
              ) : null}
              {snapLines.y !== null ? (
                <line x1={-4000} y1={snapLines.y} x2={4000} y2={snapLines.y} stroke="var(--cw-selection)" strokeWidth={1} strokeDasharray="4 4" />
              ) : null}
            </svg>

            {/* Marquee Selection Box */}
            {marquee ? (
              <div
                style={{
                  position: 'absolute',
                  left: `${Math.min(marquee.x1, marquee.x2)}px`,
                  top: `${Math.min(marquee.y1, marquee.y2)}px`,
                  width: `${Math.abs(marquee.x2 - marquee.x1)}px`,
                  height: `${Math.abs(marquee.y2 - marquee.y1)}px`,
                  border: '1px solid var(--cw-selection)',
                  background: 'var(--cw-selection-hover)',
                  pointerEvents: 'none',
                  zIndex: 999
                }}
              />
            ) : null}

            {/* Freeform Canvas Cards */}
            {canvasItems.map((item) => renderCardFrame(item, false))}
          </div>

          {/* Subtle Canvas Hint when completely empty */}
          {canvasItems.length === 0 && !presentationMode ? (
            <div
              style={{
                position: 'absolute',
                inset: 0,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                pointerEvents: 'none',
                color: 'var(--cw-text-muted)',
                fontSize: '13.5px',
                textAlign: 'center',
                padding: '24px'
              }}
            >
              Double-click anywhere to add a Sticky Note, drag tools from the left rail, or drop files & images directly onto the canvas.
            </div>
          ) : null}

          {/* Background style switcher (bottom-left) */}
          {!presentationMode && canEdit ? (
            <div
              style={{
                position: 'absolute',
                left: '12px',
                bottom: '12px',
                display: 'flex',
                gap: '4px',
                background: 'var(--cw-bg-surface)',
                border: '1px solid var(--cw-border-subtle)',
                borderRadius: '8px',
                padding: '4px',
                zIndex: 12
              }}
            >
              {(['dots', 'grid', 'plain'] as BoardBackgroundStyle[]).map((bg) => (
                <button
                  key={bg}
                  type="button"
                  onClick={() => void onUpdateBoardMeta(workspace.board.id, { backgroundStyle: bg })}
                  style={{
                    border: 'none',
                    borderRadius: '5px',
                    padding: '3px 7px',
                    fontSize: '11px',
                    textTransform: 'capitalize',
                    background: workspace.board.backgroundStyle === bg ? 'var(--cw-bg-active-soft)' : 'transparent',
                    color: workspace.board.backgroundStyle === bg ? 'var(--cw-accent-text)' : 'var(--cw-text-secondary)',
                    cursor: 'pointer'
                  }}
                >
                  {bg}
                </button>
              ))}
            </div>
          ) : null}

          {/* Export Dropdown Popover */}
          {exportOpen ? (
            <div
              role="menu"
              data-testid="board-export-menu"
              style={{
                position: 'absolute',
                top: '8px',
                right: '12px',
                width: '210px',
                background: 'var(--cw-bg-surface)',
                border: '1px solid var(--cw-border-strong)',
                borderRadius: '8px',
                boxShadow: 'var(--cw-shadow-md)',
                padding: '6px',
                display: 'flex',
                flexDirection: 'column',
                gap: '4px',
                zIndex: 40
              }}
            >
              <Button size="sm" variant="ghost" onClick={() => { setExportOpen(false); handleExportPng(); }}>
                Export PNG Image
              </Button>
              <Button size="sm" variant="ghost" onClick={() => { setExportOpen(false); window.print(); }}>
                Print / Save as PDF
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  setExportOpen(false);
                  downloadBlob(`${workspace.board.name}.md`, exportBoardToMarkdown({ ...workspace, items, connectors }), 'text/markdown');
                  showToast('Downloaded Markdown export');
                }}
              >
                Export Markdown (.md)
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  setExportOpen(false);
                  downloadBlob(`${workspace.board.name}.txt`, exportBoardToPlainText({ ...workspace, items, connectors }), 'text/plain');
                  showToast('Downloaded Plain Text export');
                }}
              >
                Export Plain Text (.txt)
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  setExportOpen(false);
                  downloadBlob(`${workspace.board.name}.doc`, exportBoardToWordHtml({ ...workspace, items, connectors }), 'application/msword');
                  showToast('Downloaded Word-compatible (.doc)');
                }}
              >
                Export Word (.doc)
              </Button>
            </div>
          ) : null}

          {/* Toast feedback */}
          {toast ? (
            <div
              role="status"
              style={{
                position: 'absolute',
                bottom: '16px',
                left: '50%',
                transform: 'translateX(-50%)',
                background: 'var(--cw-carbon)',
                color: 'var(--cw-text-on-solid)',
                padding: '7px 14px',
                borderRadius: '8px',
                fontSize: '12.5px',
                boxShadow: 'var(--cw-shadow-md)',
                zIndex: 50
              }}
            >
              {toast}
            </div>
          ) : null}
        </div>

        {/* Collapsible Unsorted Drawer */}
        {!presentationMode && unsortedOpen ? (
          <aside
            data-testid="board-unsorted-drawer"
            style={{
              width: '290px',
              flexShrink: 0,
              background: 'var(--cw-bg-surface)',
              borderLeft: '1px solid var(--cw-border-subtle)',
              padding: '12px',
              display: 'flex',
              flexDirection: 'column',
              gap: '10px',
              overflowY: 'auto',
              zIndex: 16
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <strong style={{ fontSize: '13.5px' }}>Unsorted ({unsortedItems.length})</strong>
              <Button size="sm" variant="ghost" onClick={() => setUnsortedOpen(false)}>✕</Button>
            </div>
            {canEdit ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!unsortedQuickText.trim()) return;
                  const txt = unsortedQuickText.trim();
                  setUnsortedQuickText('');
                  const isUrl = /^https?:\/\/\S+$/i.test(txt);
                  void spawnItem(isUrl ? 'link' : 'note', 100, 100, {
                    inUnsorted: true,
                    payload: isUrl ? { url: txt, title: txt } : { title: '', content: txt }
                  });
                }}
                style={{ display: 'flex', gap: '4px' }}
              >
                <input
                  type="text"
                  value={unsortedQuickText}
                  onChange={(e) => setUnsortedQuickText(e.target.value)}
                  placeholder="Quick capture note or URL…"
                  style={{
                    flex: 1,
                    padding: '6px 8px',
                    borderRadius: '6px',
                    border: '1px solid var(--cw-border-subtle)',
                    fontSize: '12px'
                  }}
                />
                <Button size="sm" type="submit" variant="primary">Add</Button>
              </form>
            ) : null}
            {unsortedItems.length === 0 ? (
              <p style={{ margin: 0, fontSize: '12px', color: 'var(--cw-text-muted)' }}>
                Collect quick thoughts, links, and references here before arranging them on the canvas.
              </p>
            ) : (
              unsortedItems.map((u) => (
                <div
                  key={u.id}
                  draggable={canEdit}
                  onDragStart={(e) => e.dataTransfer.setData('application/x-cwos-card-id', u.id)}
                  style={{
                    border: '1px solid var(--cw-border-subtle)',
                    borderRadius: '8px',
                    padding: '8px',
                    background: 'var(--cw-bg-subtle)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '6px'
                  }}
                >
                  <div style={{ fontSize: '12.5px', fontWeight: 500 }}>
                    {String(u.payload.title || u.payload.content || u.payload.text || u.payload.url || u.kind).slice(0, 80)}
                  </div>
                  {canEdit ? (
                    <div style={{ display: 'flex', gap: '6px' }}>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => {
                          const x = Math.round((460 - viewport.x) / viewport.zoom) + (canvasItems.length % 5) * 32;
                          const y = Math.round((320 - viewport.y) / viewport.zoom) + (canvasItems.length % 4) * 28;
                          setItems((prev) => prev.map((i) => (i.id === u.id ? { ...i, inUnsorted: false, x, y } : i)));
                          void onUpdateItem(workspace.board.id, u.id, { inUnsorted: false, x, y });
                        }}
                      >
                        Place on Canvas
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => {
                          setItems((prev) => prev.filter((i) => i.id !== u.id));
                          void onDeleteItem(workspace.board.id, u.id);
                        }}
                      >
                        Remove
                      </Button>
                    </div>
                  ) : null}
                </div>
              ))
            )}
          </aside>
        ) : null}

        {/* Collapsible Comments Drawer */}
        {!presentationMode && commentsOpen ? (
          <aside
            data-testid="board-comments-drawer"
            style={{
              width: '310px',
              flexShrink: 0,
              background: 'var(--cw-bg-surface)',
              borderLeft: '1px solid var(--cw-border-subtle)',
              padding: '12px',
              display: 'flex',
              flexDirection: 'column',
              gap: '10px',
              overflowY: 'auto',
              zIndex: 16
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <strong style={{ fontSize: '13.5px' }}>Board Comments ({workspace.comments.length})</strong>
              <Button size="sm" variant="ghost" onClick={() => setCommentsOpen(false)}>✕</Button>
            </div>
            {canComment ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!commentText.trim()) return;
                  const body = commentText.trim();
                  setCommentText('');
                  void onCreateComment(workspace.board.id, {
                    itemId: selectedIds.length === 1 ? selectedIds[0]! : null,
                    parentCommentId: replyToId,
                    body
                  });
                  setReplyToId(null);
                }}
                style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}
              >
                <textarea
                  rows={2}
                  value={commentText}
                  onChange={(e) => setCommentText(e.target.value)}
                  placeholder={replyToId ? 'Write a reply…' : 'Add comment or @mention…'}
                  style={{ padding: '6px 8px', borderRadius: '6px', border: '1px solid var(--cw-border-subtle)', font: 'inherit', fontSize: '12px' }}
                />
                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '6px' }}>
                  {replyToId ? <Button size="sm" variant="ghost" onClick={() => setReplyToId(null)}>Cancel reply</Button> : null}
                  <Button size="sm" type="submit" variant="primary">Post</Button>
                </div>
              </form>
            ) : null}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {workspace.comments.map((c) => (
                <div
                  key={c.id}
                  style={{
                    padding: '8px 10px',
                    borderRadius: '8px',
                    border: '1px solid var(--cw-border-subtle)',
                    marginLeft: c.parentCommentId ? '16px' : 0,
                    background: 'var(--cw-bg-subtle)'
                  }}
                >
                  <div style={{ fontSize: '11.5px', fontWeight: 600 }}>{c.authorName}</div>
                  <div style={{ fontSize: '12.5px', marginTop: '3px', color: 'var(--cw-text-primary)' }}>{c.body}</div>
                  <div style={{ display: 'flex', gap: '6px', marginTop: '6px', alignItems: 'center' }}>
                    {['👍', '❤️', '✅'].map((emoji) => {
                      const count = c.reactions[emoji]?.length ?? 0;
                      return (
                        <button
                          key={emoji}
                          type="button"
                          disabled={!canComment}
                          onClick={() => void onToggleCommentReaction(workspace.board.id, c.id, emoji)}
                          style={{
                            border: '1px solid var(--cw-border-subtle)',
                            borderRadius: '99px',
                            padding: '1px 6px',
                            fontSize: '11px',
                            background: count > 0 ? 'var(--cw-selection-bg)' : 'var(--cw-bg-surface)',
                            cursor: canComment ? 'pointer' : 'default'
                          }}
                        >
                          {emoji} {count > 0 ? count : ''}
                        </button>
                      );
                    })}
                    {canComment ? (
                      <button
                        type="button"
                        onClick={() => setReplyToId(c.id)}
                        style={{ marginLeft: 'auto', border: 'none', background: 'transparent', fontSize: '11px', color: 'var(--cw-accent-text)', cursor: 'pointer' }}
                      >
                        Reply
                      </button>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          </aside>
        ) : null}
      </div>

      {/* Right-Click Context Menu */}
      {contextMenu && !presentationMode ? (
        <div
          role="menu"
          style={{
            position: 'fixed',
            left: `${Math.min(contextMenu.x, window.innerWidth - 210)}px`,
            top: `${Math.min(contextMenu.y, window.innerHeight - 260)}px`,
            width: '196px',
            background: 'var(--cw-bg-surface)',
            border: '1px solid var(--cw-border-strong)',
            borderRadius: '8px',
            boxShadow: 'var(--cw-shadow-lg)',
            padding: '4px',
            display: 'flex',
            flexDirection: 'column',
            gap: '2px',
            zIndex: 80
          }}
        >
          {contextMenu.itemId ? (
            <>
              <Button size="sm" variant="ghost" onClick={() => { setContextMenu(null); void handleDuplicateSelected(); }}>Duplicate</Button>
              <Button size="sm" variant="ghost" onClick={() => { setContextMenu(null); void handleLayerChange('front'); }}>Bring to Front</Button>
              <Button size="sm" variant="ghost" onClick={() => { setContextMenu(null); void handleLayerChange('back'); }}>Send to Back</Button>
              <Button size="sm" variant="ghost" onClick={() => { setContextMenu(null); setMoveBoardOpen(true); }}>Move to Board…</Button>
              <Button size="sm" variant="danger" onClick={() => { setContextMenu(null); void handleDeleteSelected(); }}>Remove from Board</Button>
            </>
          ) : canEdit ? (
            <>
              <Button size="sm" variant="ghost" onClick={() => { const m = contextMenu; setContextMenu(null); void spawnItem('note', m.canvasX, m.canvasY); }}>Add Note here</Button>
              <Button size="sm" variant="ghost" onClick={() => { const m = contextMenu; setContextMenu(null); void spawnItem('sticky_note', m.canvasX, m.canvasY); }}>Add Sticky Note here</Button>
              <Button size="sm" variant="ghost" onClick={() => { const m = contextMenu; setContextMenu(null); void spawnItem('column', m.canvasX, m.canvasY); }}>Add Column here</Button>
              <Button size="sm" variant="ghost" onClick={() => { const m = contextMenu; setContextMenu(null); void spawnItem('nested_board', m.canvasX, m.canvasY); }}>Add Sub-Board here</Button>
              <Button size="sm" variant="ghost" onClick={() => { setContextMenu(null); fitToContent(); }}>Fit Canvas to Content</Button>
            </>
          ) : null}
        </div>
      ) : null}

      {/* Share Modal */}
      <Dialog open={shareOpen} title="Share Board" description="Boards are private by default. Sharing grants access only to this Board and never grants Project or physical storage permissions." onClose={() => setShareOpen(false)}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          {isOwner && !isRestricted ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!shareAccountId) return;
                void onUpsertShare(workspace.board.id, shareAccountId, shareLevel).then(() => {
                  setShareAccountId('');
                  showToast('Updated Board sharing');
                });
              }}
              style={{ display: 'flex', gap: '8px' }}
            >
              <select
                value={shareAccountId}
                onChange={(e) => setShareAccountId(e.target.value)}
                style={{ flex: 1, padding: '6px 8px', borderRadius: '6px', border: '1px solid var(--cw-border-subtle)' }}
              >
                <option value="">Select organisation member…</option>
                {orgMembers.map((m) => (
                  <option key={m.accountId} value={m.accountId}>{m.displayName} ({m.email})</option>
                ))}
              </select>
              <select
                value={shareLevel}
                onChange={(e) => setShareLevel(e.target.value as BoardShareAccessLevel)}
                style={{ padding: '6px 8px', borderRadius: '6px', border: '1px solid var(--cw-border-subtle)' }}
              >
                <option value="view">View</option>
                <option value="comment">Comment</option>
                <option value="edit">Edit</option>
              </select>
              <Button size="sm" type="submit" variant="primary">Share</Button>
            </form>
          ) : null}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            {workspace.shares.length === 0 ? (
              <div style={{ fontSize: '12.5px', color: 'var(--cw-text-muted)' }}>Private — only you can access this Board.</div>
            ) : (
              workspace.shares.map((s) => (
                <div key={s.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '6px 8px', borderRadius: '6px', background: 'var(--cw-bg-subtle)' }}>
                  <div>
                    <div style={{ fontSize: '13px', fontWeight: 500 }}>{s.displayName}</div>
                    <div style={{ fontSize: '11px', color: 'var(--cw-text-muted)' }}>{s.email} · {s.accessLevel}</div>
                  </div>
                  {isOwner && !isRestricted ? (
                    <Button size="sm" variant="ghost" onClick={() => void onRemoveShare(workspace.board.id, s.accountId)}>Revoke</Button>
                  ) : null}
                </div>
              ))
            )}
          </div>
        </div>
      </Dialog>

      {/* CWOS Record Picker Modal */}
      <Dialog open={cwosPickerOpen} title="Add Creative Work OS Record" description="Place an existing authorised Project, Work Space file, Task, Meeting, Library item, or Contact onto this Board." onClose={() => setCwosPickerOpen(false)}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px' }}>
            {BOARD_BROWSE_CATEGORIES.map((cat) => (
              <Button key={cat} size="sm" variant={pickerCategory === cat ? 'primary' : 'secondary'} onClick={() => setPickerCategory(cat)}>
                {cat}
              </Button>
            ))}
          </div>
          <input
            type="search"
            value={pickerQuery}
            onChange={(e) => setPickerQuery(e.target.value)}
            placeholder={`Search ${pickerCategory}…`}
            style={{ padding: '7px 10px', borderRadius: '6px', border: '1px solid var(--cw-border-subtle)' }}
          />
          <div style={{ maxHeight: '280px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '6px' }}>
            {pickerItems.length === 0 ? (
              <div style={{ fontSize: '12.5px', color: 'var(--cw-text-muted)', padding: '12px' }}>No matching accessible records.</div>
            ) : (
              pickerItems.map((pi) => (
                <div key={`${pi.targetKind}:${pi.targetId}`} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '8px 10px', borderRadius: '6px', border: '1px solid var(--cw-border-subtle)' }}>
                  <div>
                    <div style={{ fontSize: '13px', fontWeight: 500 }}>{pi.label}</div>
                    <div style={{ fontSize: '11px', color: 'var(--cw-text-muted)' }}>{pi.subtitle}</div>
                  </div>
                  <Button
                    size="sm"
                    variant="primary"
                    onClick={() => {
                      void spawnItem('cwos_record', Math.round((180 - viewport.x) / viewport.zoom), Math.round((140 - viewport.y) / viewport.zoom), {
                        sourceTargetKind: pi.targetKind,
                        sourceTargetId: pi.targetId,
                        sourceProjectId: pi.projectId,
                        payload: { label: pi.label, targetKind: pi.targetKind }
                      });
                      setCwosPickerOpen(false);
                    }}
                  >
                    Add
                  </Button>
                </div>
              ))
            )}
          </div>
        </div>
      </Dialog>

      {/* Save as Template Modal */}
      <Dialog open={templateSaveOpen} title="Save Board as Template" description="Protected files and CWOS record references are excluded automatically." onClose={() => setTemplateSaveOpen(false)}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!tplName.trim()) return;
            void onSaveAsTemplate(workspace.board.id, { name: tplName.trim(), category: tplCategory }).then(() => {
              setTemplateSaveOpen(false);
              showToast('Saved custom Board template');
            });
          }}
          style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}
        >
          <input type="text" value={tplName} onChange={(e) => setTplName(e.target.value)} placeholder="Template name" required style={{ padding: '7px 10px', borderRadius: '6px', border: '1px solid var(--cw-border-subtle)' }} />
          <input type="text" value={tplCategory} onChange={(e) => setTplCategory(e.target.value)} placeholder="Category (e.g. Architecture, Interiors)" style={{ padding: '7px 10px', borderRadius: '6px', border: '1px solid var(--cw-border-subtle)' }} />
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
            <Button size="sm" variant="ghost" onClick={() => setTemplateSaveOpen(false)}>Cancel</Button>
            <Button size="sm" type="submit" variant="primary">Save Template</Button>
          </div>
        </form>
      </Dialog>

      {/* Move Selected Items to Another Board */}
      <Dialog open={moveBoardOpen} title="Move Selected Items to Board" onClose={() => setMoveBoardOpen(false)}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
          {allBoards
            .filter((b) => b.id !== workspace.board.id)
            .map((b) => (
              <Button
                key={b.id}
                size="sm"
                variant="secondary"
                onClick={() => {
                  const ids = [...selectedIds];
                  setItems((prev) => prev.filter((i) => !ids.includes(i.id)));
                  setSelectedIds([]);
                  setMoveBoardOpen(false);
                  void onMoveItemsToBoard(workspace.board.id, b.id, ids).then(() =>
                    showToast(`Moved ${ids.length} item(s) to ${b.name}`)
                  );
                }}
              >
                {b.name}
              </Button>
            ))}
        </div>
      </Dialog>

      {/* Expanded Document Editor Modal */}
      <Dialog open={Boolean(expandedDoc)} title={String(expandedDoc?.payload.title ?? 'Document')} onClose={() => setExpandedDoc(null)}>
        {expandedDoc ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <input
              type="text"
              readOnly={!canEdit}
              value={String(itemById.get(expandedDoc.id)?.payload.title ?? '')}
              onChange={(e) => handleUpdatePayload(expandedDoc.id, { title: e.target.value })}
              style={{ padding: '8px', fontSize: '16px', fontWeight: 600, border: '1px solid var(--cw-border-subtle)', borderRadius: '6px' }}
            />
            <textarea
              rows={14}
              readOnly={!canEdit}
              value={String(itemById.get(expandedDoc.id)?.payload.content ?? '')}
              onChange={(e) => handleUpdatePayload(expandedDoc.id, { content: e.target.value })}
              style={{ padding: '10px', fontSize: '13.5px', lineHeight: 1.6, border: '1px solid var(--cw-border-subtle)', borderRadius: '6px', font: 'inherit' }}
            />
          </div>
        ) : null}
      </Dialog>
    </div>
  );
};
