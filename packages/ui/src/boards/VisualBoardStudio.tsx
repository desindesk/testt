import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  BoardBackgroundStyle,
  BoardCanvasItem,
  BoardCanvasItemKind,
  BoardConnectorItem,
  BoardRecordProgress,
  BoardShareAccessLevel,
  BoardSpatialIndex,
  VisualBoardMeta,
  VisualBoardWorkspacePayload,
  arrangeItemsInColumn,
  arrangeItemsInGrid,
  arrangeItemsInRow,
  computeAlignedPositions,
  computeDistributedPositions,
  computeSmartSnap,
  computeVisibleWorldRect,
  cullVisibleConnectors,
  diffBoardSnapshots,
  equaliseItemSizes,
  exportBoardToMarkdown,
  exportBoardToPlainText,
  exportBoardToWordHtml,
  normalizeItemHeights,
  normalizeItemWidths,
  removeItemOverlaps
} from '@cwos/domain';
import { BoardInspectorPanel } from './BoardInspectorPanel';
import { BoardCutSheetView, BoardListView } from './BoardStructuredViews';
import { Button } from '../components/Button';
import { ArrowLeft, CloseIcon, Sparkle } from '../components/Icons';
import { ConfirmDialog, Dialog, PopoverMenu, type MenuItem } from '../components/Overlays';
import { BoardAiAssistPanel, type BoardAiProposedCard } from './BoardAiAssistPanel';
import { BoardAutosaveQueue, formatBoardSaveStatus, type BoardSaveStatus } from './boardAutosave';
import { extractPaletteFromImage } from './imagePalette';
import type { BoardPickerItem } from './BoardsWorkspace';
import { freePlace, type Box } from './freePlace';
import { RecordPicker } from './RecordPicker';
import { showToast as showMessage } from '../components/Toast';
import { STICKY_COLORS, VisualBoardCardRenderer } from './VisualBoardCardRenderer';
import { Input, Select, Segmented, Button as AntButton } from 'antd';
import {
  AppstoreOutlined,
  RedoOutlined,
  SelectOutlined,
  UndoOutlined,
  BgColorsOutlined,
  BorderOutlined,
  CheckSquareOutlined,
  CommentOutlined,
  EnvironmentOutlined,
  FileOutlined,
  FileTextOutlined,
  FolderOutlined,
  FontSizeOutlined,
  FormOutlined,
  HighlightOutlined,
  InsertRowRightOutlined,
  LinkOutlined,
  MinusOutlined,
  PictureOutlined,
  PlusCircleOutlined,
  RiseOutlined,
  SnippetsOutlined,
  SoundOutlined,
  TableOutlined,
  VideoCameraOutlined
} from '@ant-design/icons';

type ToolKind = BoardCanvasItemKind | 'connector';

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
  /** Saves the Progress of the file or the status of the Task itself, and answers with what the record holds then. */
  onSetRecordProgress?: (item: BoardCanvasItem, value: string | null) => Promise<{ progress?: BoardRecordProgress; changedElsewhere?: boolean }>;
  onOpenCwosRecord?: (item: BoardCanvasItem) => void;
  onOpenFileRef?: (item: BoardCanvasItem) => void;
  onRevealFileRef?: (item: BoardCanvasItem) => void;
  onConvertTodoToTask?: (title: string) => Promise<{ taskId: string } | null>;
}

const TOOLBAR_ITEMS: Array<{
  kind: ToolKind;
  label: string;
  icon: React.ReactNode;
  defaultWidth: number;
  defaultHeight?: number | null;
  defaultPayload: Record<string, unknown>;
}> = [
  { kind: 'note', label: 'Note', icon: <FormOutlined />, defaultWidth: 300, defaultHeight: 220, defaultPayload: { title: '', content: '' } },
  { kind: 'sticky_note', label: 'Coloured note', icon: <SnippetsOutlined />, defaultWidth: 220, defaultHeight: 180, defaultPayload: { text: '', color: '#FFF4C4' } },
  { kind: 'text', label: 'Text', icon: <FontSizeOutlined />, defaultWidth: 280, defaultPayload: { text: 'Heading', fontSize: 22, bold: true } },
  { kind: 'todo_list', label: 'Checklist', icon: <CheckSquareOutlined />, defaultWidth: 320, defaultPayload: { title: 'Checklist', items: [] } },
  { kind: 'column', label: 'Section', icon: <InsertRowRightOutlined />, defaultWidth: 340, defaultPayload: { title: 'Section', color: '#F7F8FA', collapsed: false } },
  { kind: 'nested_board', label: 'Board inside', icon: <AppstoreOutlined />, defaultWidth: 260, defaultPayload: { title: 'New Sub-Board', coverColor: '#5046C8' } },
  { kind: 'connector', label: 'Arrow', icon: <RiseOutlined />, defaultWidth: 180, defaultPayload: {} },
  { kind: 'image', label: 'Image', icon: <PictureOutlined />, defaultWidth: 320, defaultPayload: { src: '', caption: '' } },
  { kind: 'file_ref', label: 'File', icon: <FileOutlined />, defaultWidth: 280, defaultPayload: { fileName: 'Drawing.dwg', sourcePath: 'Connected storage' } },
  { kind: 'folder_ref', label: 'Folder', icon: <FolderOutlined />, defaultWidth: 280, defaultPayload: { fileName: 'Project Folder', sourcePath: 'Connected folder' } },
  { kind: 'link', label: 'Web link', icon: <LinkOutlined />, defaultWidth: 270, defaultPayload: { url: 'https://', title: 'Reference Link' } },
  { kind: 'swatch', label: 'Colour', icon: <BgColorsOutlined />, defaultWidth: 200, defaultPayload: { hex: '#5046C8', name: 'Studio Indigo', description: '' } },
  { kind: 'table', label: 'Table', icon: <TableOutlined />, defaultWidth: 440, defaultPayload: { title: 'Schedule / Budget', headers: ['Item', 'Qty', 'Rate', 'Total'], rows: [['Timber Cladding', '10', '120', '=B1*C1'], ['Total', '', '', '=SUM(D1:D1)']] } },
  { kind: 'drawing', label: 'Sketch', icon: <HighlightOutlined />, defaultWidth: 340, defaultHeight: 240, defaultPayload: { title: 'Concept Sketch', strokes: [] } },
  { kind: 'shape', label: 'Shape', icon: <BorderOutlined />, defaultWidth: 180, defaultHeight: 96, defaultPayload: { shapeType: 'rounded_rect', label: 'Zone', fillColor: '#F3F2FC', strokeColor: '#5046C8' } },
  { kind: 'document', label: 'Long text', icon: <FileTextOutlined />, defaultWidth: 360, defaultPayload: { title: 'Brief Document', content: '' } },
  { kind: 'video', label: 'Video', icon: <VideoCameraOutlined />, defaultWidth: 300, defaultPayload: { title: 'Video Reference', url: '' } },
  { kind: 'audio', label: 'Audio', icon: <SoundOutlined />, defaultWidth: 280, defaultPayload: { title: 'Audio Note', url: '' } },
  { kind: 'map', label: 'Place', icon: <EnvironmentOutlined />, defaultWidth: 300, defaultPayload: { title: 'Site Pin', address: '', lat: 37.7955, lng: -122.3937 } },
  { kind: 'divider', label: 'Divider', icon: <MinusOutlined />, defaultWidth: 360, defaultHeight: 44, defaultPayload: { label: '', orientation: 'horizontal' } },
  { kind: 'material_card', label: 'Material card', icon: <BgColorsOutlined />, defaultWidth: 280, defaultPayload: { name: 'Material Sample', category: '', manufacturer: '', productRef: '', sourceUrl: '', notes: '', src: '' } },
  { kind: 'furniture_card', label: 'Furniture card', icon: <AppstoreOutlined />, defaultWidth: 280, defaultPayload: { name: 'Furniture Piece', brand: '', dimensions: '', sourceUrl: '', notes: '', src: '' } },
  { kind: 'comment_pin', label: 'Comment', icon: <CommentOutlined />, defaultWidth: 220, defaultPayload: { text: '' } }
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

/** The five used most, beside Select. The others are under More (UX-131). */
const MAIN_TOOLS: ToolKind[] = ['image', 'note', 'column', 'text'];
/** The others, by what a person wants to do. */
const MORE_TOOLS: Array<{ heading: string; kinds: ToolKind[] }> = [
  { heading: 'Write', kinds: ['sticky_note', 'todo_list', 'document', 'comment_pin', 'table'] },
  { heading: 'Files, links and Boards', kinds: ['file_ref', 'folder_ref', 'link', 'nested_board', 'video', 'audio', 'map'] },
  { heading: 'Draw & Design', kinds: ['connector', 'shape', 'drawing', 'swatch', 'material_card', 'furniture_card', 'divider'] }
];
/** How tall an item is before it is drawn, near enough to find a free place for it. */
const USUAL_HEIGHT: Partial<Record<BoardCanvasItemKind, number>> = { column: 170, table: 220, document: 190, image: 200, video: 200, map: 220, drawing: 240, todo_list: 150 };

const ToolButton: React.FC<{ testId: string; label: string; icon: React.ReactNode; title?: string; pressed?: boolean; onClick: () => void; onDragStart?: (event: React.DragEvent<HTMLElement>) => void }> = ({ testId, label, icon, title, pressed, onClick, onDragStart }) => (
  <AntButton type="text" className="cw-board-tool" data-testid={testId} title={title} aria-pressed={pressed} draggable={Boolean(onDragStart)} onDragStart={onDragStart} onClick={onClick}>
    <span aria-hidden="true">{icon}</span>
    <span>{label}</span>
  </AntButton>
);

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
  onSetRecordProgress,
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
  const spacePanRef = useRef(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'p') {
        e.preventDefault();
        setCommandQuery('');
        setCommandOpen((v) => !v);
        return;
      }
      if (e.code !== 'Space') return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || (e.target as HTMLElement | null)?.isContentEditable) return;
      spacePanRef.current = true;
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') spacePanRef.current = false;
    };
    const onBlur = () => { spacePanRef.current = false; };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, []);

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
  const [boardViewMode, setBoardViewMode] = useState<'canvas' | 'list' | 'cutsheet'>('canvas');
  const [commandOpen, setCommandOpen] = useState(false);
  const [commandQuery, setCommandQuery] = useState('');
  const [presentationMode, setPresentationMode] = useState(false);
  const [presentFrameIdx, setPresentFrameIdx] = useState(0);
  const [inspectorOpen, setInspectorOpen] = useState(true);
  const [aiAssistOpen, setAiAssistOpen] = useState(false);
  const [minimapOpen, setMinimapOpen] = useState(false);
  const [snapToGrid, setSnapToGrid] = useState(true);
  const [snapToObjects, setSnapToObjects] = useState(true);
  const [saveStatus, setSaveStatus] = useState<BoardSaveStatus>('idle');
  const [pendingOps, setPendingOps] = useState(0);
  const [canvasSize, setCanvasSize] = useState<{ width: number; height: number }>({ width: 1200, height: 760 });
  const clipboardRef = useRef<BoardCanvasItem[]>([]);
  const pinchRef = useRef<{ dist: number; zoom: number } | null>(null);
  const nudgeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const autosaveExecutorsRef = useRef({
    onUpdateItem,
    onBatchUpdateItems,
    onDeleteItem,
    onUpdateBoardMeta
  });
  autosaveExecutorsRef.current = { onUpdateItem, onBatchUpdateItems, onDeleteItem, onUpdateBoardMeta };

  const autosaveQueue = useMemo(
    () => new BoardAutosaveQueue(preferenceScopeKey, workspace.board.id),
    [preferenceScopeKey, workspace.board.id]
  );

  useEffect(() => {
    const unsub = autosaveQueue.subscribe((nextStatus, count) => {
      setSaveStatus(nextStatus);
      setPendingOps(count);
    });
    if (autosaveQueue.getPendingCount() > 0) {
      void autosaveQueue.flush(autosaveExecutorsRef.current);
    }
    const onOnline = () => void autosaveQueue.flush(autosaveExecutorsRef.current);
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (autosaveQueue.getPendingCount() > 0) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('online', onOnline);
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => {
      unsub();
      window.removeEventListener('online', onOnline);
      window.removeEventListener('beforeunload', onBeforeUnload);
    };
  }, [autosaveQueue]);
  const [unsortedOpen, setUnsortedOpen] = useState(false);
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [cwosPickerOpen, setCwosPickerOpen] = useState(false);
  const [templateSaveOpen, setTemplateSaveOpen] = useState(false);
  const [moveBoardOpen, setMoveBoardOpen] = useState(false);
  const [confirmRemoveSelection, setConfirmRemoveSelection] = useState(false);
  const [revokingShare, setRevokingShare] = useState<{ accountId: string; displayName: string } | null>(null);
  const [removingUnsortedItem, setRemovingUnsortedItem] = useState<{ id: string; label: string } | null>(null);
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
  const [finding, setFinding] = useState(false);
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
  // Status notice
  const [toast, setToast] = useState<string | null>(null);
  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 2600);
  }, []);

  /** The record may be on this Board more than once, so every card of it follows. It is no part of the undo steps of the canvas. */
  const setRecordProgress = async (item: BoardCanvasItem, value: string | null, undo = false): Promise<void> => {
    const before = item.recordProgress!.value;
    const label = String(item.payload.label ?? 'This item');
    try {
      const { progress, changedElsewhere } = await onSetRecordProgress!(item, value);
      setItems((prev) => prev.map((one) => (one.sourceTargetId === item.sourceTargetId ? { ...one, recordProgress: progress } : one)));
      if (changedElsewhere) showMessage(`Someone else changed ${label}. The card shows it as it is now.`);
      else if (undo) showMessage(`${label} is as before`);
      else showMessage(`${label} is updated`, () => (progress ? setRecordProgress({ ...item, recordProgress: progress }, before, true) : undefined));
    } catch (cause) {
      showMessage(cause instanceof Error ? cause.message : 'The change could not be saved. Try again.');
    }
  };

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

  useEffect(() => {
    const el = canvasWrapRef.current;
    if (!el) return;
    const update = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setCanvasSize({ width: Math.round(rect.width), height: Math.round(rect.height) });
      }
    };
    update();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const spatialIndex = useMemo(() => new BoardSpatialIndex(canvasItems), [canvasItems]);
  const worldRect = useMemo(
    () => computeVisibleWorldRect(viewport, canvasSize, 320),
    [viewport, canvasSize]
  );
  const pinnedVisibleIds = useMemo(() => {
    const set = new Set<string>(selectedIds);
    if (dragState) for (const id of dragState.ids) set.add(id);
    if (resizeState) set.add(resizeState.id);
    if (connectFromId) set.add(connectFromId);
    return set;
  }, [selectedIds, dragState, resizeState, connectFromId]);

  const visibleCanvasItems = useMemo(() => {
    // Small boards render directly; large boards cull off-screen cards via the O(1)-cell spatial index.
    if (canvasItems.length <= 60) return canvasItems;
    return spatialIndex.query(worldRect, pinnedVisibleIds);
  }, [canvasItems, spatialIndex, worldRect, pinnedVisibleIds]);

  const visibleCanvasIds = useMemo(() => new Set(visibleCanvasItems.map((i) => i.id)), [visibleCanvasItems]);
  const visibleConnectors = useMemo(
    () => (connectors.length <= 60 ? connectors : cullVisibleConnectors(connectors, visibleCanvasIds, worldRect, selectedConnectorId)),
    [connectors, visibleCanvasIds, worldRect, selectedConnectorId]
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

  /** What lies on the Board now, with its real height on the screen. */
  const takenPlaces = (): Box[] => canvasItems.map((item) => {
    const element = canvasWrapRef.current?.querySelector<HTMLElement>(`[data-testid="canvas-item-${item.id}"]`);
    return { x: item.x, y: item.y, width: element?.offsetWidth ?? item.width, height: element?.offsetHeight ?? item.height ?? USUAL_HEIGHT[item.kind] ?? 120 };
  });
  /** A free place for something new, in view where there is one. `also` is what was added a moment ago. */
  const placeFor = (kind: BoardCanvasItemKind, also: Box[] = [], width = TOOLBAR_ITEMS.find((tool) => tool.kind === kind)?.defaultWidth ?? 260): Box => {
    const rect = canvasWrapRef.current?.getBoundingClientRect();
    const size = { width, height: USUAL_HEIGHT[kind] ?? 120 };
    const seen = { x: -viewport.x / viewport.zoom, y: -viewport.y / viewport.zoom, width: (rect?.width ?? 900) / viewport.zoom, height: ((rect?.height ?? 600) - 60) / viewport.zoom };
    const at = freePlace([...takenPlaces(), ...also], size, seen);
    // When the part on screen is full, the Board moves to where the new item is.
    if (rect && (at.y + size.height > seen.y + seen.height || at.x < seen.x || at.x + size.width > seen.x + seen.width)) {
      setViewport((v) => ({ ...v, x: Math.round(rect.width / 2 - (at.x + size.width / 2) * v.zoom), y: Math.round(rect.height / 2 - (at.y + size.height / 2) * v.zoom) }));
    }
    return { ...at, ...size };
  };
  const placeNow = useRef(placeFor);
  placeNow.current = placeFor;

  const fitToItems = useCallback((subset: BoardCanvasItem[]) => {
    const rect = canvasWrapRef.current?.getBoundingClientRect();
    if (!rect || subset.length === 0) {
      setViewport({ x: 0, y: 0, zoom: 1 });
      return;
    }
    const minX = Math.min(...subset.map((i) => i.x));
    const minY = Math.min(...subset.map((i) => i.y));
    const maxX = Math.max(...subset.map((i) => i.x + i.width));
    const maxY = Math.max(...subset.map((i) => i.y + (i.height ?? 180)));
    const contentW = Math.max(200, maxX - minX + 120);
    const contentH = Math.max(200, maxY - minY + 120);
    const z = Math.min(1.1, Math.max(0.25, Math.min(rect.width / contentW, rect.height / contentH)));
    setViewport({
      x: Math.round((rect.width - (maxX - minX) * z) / 2 - minX * z),
      y: Math.round((rect.height - (maxY - minY) * z) / 2 - minY * z),
      zoom: Number(z.toFixed(2))
    });
  }, []);

  const fitToContent = useCallback(() => fitToItems(canvasItems), [canvasItems, fitToItems]);
  const fitToSelection = useCallback(() => fitToItems(selectedItems), [selectedItems, fitToItems]);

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
        if (!picked) return;
        payload = { fileName: picked.fileName, sourcePath: picked.sourcePath, sourceIdentityId: picked.sourceIdentityId };
      }
      if (kind === 'folder_ref' && !overrides?.payload && onPickNativeFolder) {
        const picked = await onPickNativeFolder();
        if (!picked) return;
        payload = { fileName: picked.folderName, sourcePath: picked.sourcePath, sourceIdentityId: picked.sourceIdentityId };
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
          autosaveQueue.enqueue({ kind: 'update_item', itemId, patch: { payload: patch } }, autosaveExecutorsRef.current);
        }, 350)
      );
    },
    [autosaveQueue]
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
      autosaveQueue.enqueue({ kind: 'delete_item', itemId: id }, autosaveExecutorsRef.current);
    }
  }, [autosaveQueue, canEdit, items, onDeleteConnector, pushUndo, selectedConnectorId, selectedIds, workspace.board.id]);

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

  const applySnapshotDiff = useCallback(
    async (current: BoardCanvasItem[], target: BoardCanvasItem[]) => {
      const diff = diffBoardSnapshots(current, target);
      if (diff.toUpdate.length > 0) {
        autosaveQueue.enqueue(
          {
            kind: 'batch_update',
            updates: diff.toUpdate.map((i) => ({
              id: i.id,
              x: i.x,
              y: i.y,
              width: i.width,
              height: i.height,
              zIndex: i.zIndex,
              locked: i.locked,
              groupId: i.groupId,
              parentColumnId: i.parentColumnId,
              inUnsorted: i.inUnsorted
            }))
          },
          autosaveExecutorsRef.current
        );
      }
      for (const del of diff.toDelete) {
        autosaveQueue.enqueue({ kind: 'delete_item', itemId: del.id }, autosaveExecutorsRef.current);
      }
      for (const rec of diff.toCreate) {
        try {
          const recreated = await onCreateItem(workspace.board.id, {
            kind: rec.kind,
            x: rec.x,
            y: rec.y,
            width: rec.width,
            height: rec.height,
            parentColumnId: rec.parentColumnId,
            inUnsorted: rec.inUnsorted,
            linkedBoardId: rec.linkedBoardId,
            sourceTargetKind: rec.sourceTargetKind,
            sourceTargetId: rec.sourceTargetId,
            sourceProjectId: rec.sourceProjectId,
            payload: rec.payload
          });
          setItems((prev) => prev.map((x) => (x.id === rec.id ? recreated : x)));
        } catch {
          /* ignore */
        }
      }
    },
    [autosaveQueue, onCreateItem, workspace.board.id]
  );

  const handleUndo = useCallback(async () => {
    if (!canEdit || undoStack.length === 0) return;
    const prevSnapshot = undoStack[undoStack.length - 1]!;
    const current = items;
    setRedoStack((r) => [...r, current]);
    setUndoStack((u) => u.slice(0, -1));
    setItems(prevSnapshot);
    await applySnapshotDiff(current, prevSnapshot);
  }, [applySnapshotDiff, canEdit, items, undoStack]);

  const handleRedo = useCallback(async () => {
    if (!canEdit || redoStack.length === 0) return;
    const nextSnapshot = redoStack[redoStack.length - 1]!;
    const current = items;
    setUndoStack((u) => [...u, current]);
    setRedoStack((r) => r.slice(0, -1));
    setItems(nextSnapshot);
    await applySnapshotDiff(current, nextSnapshot);
  }, [applySnapshotDiff, canEdit, items, redoStack]);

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
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a') {
        e.preventDefault();
        setSelectedConnectorId(null);
        setSelectedIds(canvasItems.map((i) => i.id));
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'c' && selectedItems.length > 0) {
        clipboardRef.current = selectedItems.map((i) => ({ ...i, payload: { ...i.payload } }));
        showToast(`Copied ${selectedItems.length} ${selectedItems.length === 1 ? 'item' : 'items'}`);
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'x' && canEdit && selectedItems.length > 0) {
        e.preventDefault();
        clipboardRef.current = selectedItems.map((i) => ({ ...i, payload: { ...i.payload } }));
        void handleDeleteSelected();
        showToast(`Cut ${selectedItems.length} ${selectedItems.length === 1 ? 'item' : 'items'}`);
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        void handleDuplicateSelected();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'g' && canEdit && selectedItems.length > 1) {
        e.preventDefault();
        const isGrouped = selectedItems.every((i) => i.groupId && i.groupId === selectedItems[0]!.groupId);
        const nextGroupId = isGrouped || e.shiftKey ? null : crypto.randomUUID();
        pushUndo(items);
        setItems((prev) => prev.map((i) => (selectedIds.includes(i.id) ? { ...i, groupId: nextGroupId } : i)));
        autosaveQueue.enqueue(
          { kind: 'batch_update', updates: selectedIds.map((id) => ({ id, groupId: nextGroupId })) },
          autosaveExecutorsRef.current
        );
      } else if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key) && canEdit && selectedItems.length > 0) {
        e.preventDefault();
        const step = e.shiftKey ? 32 : 8;
        const dx = e.key === 'ArrowRight' ? step : e.key === 'ArrowLeft' ? -step : 0;
        const dy = e.key === 'ArrowDown' ? step : e.key === 'ArrowUp' ? -step : 0;
        const movable = selectedItems.filter((i) => !i.locked);
        if (movable.length === 0) return;
        const movableIds = new Set(movable.map((i) => i.id));
        if (!nudgeTimerRef.current) pushUndo(items);
        const updates: Array<{ id: string; x: number; y: number }> = [];
        setItems((prev) =>
          prev.map((i) => {
            if (!movableIds.has(i.id)) return i;
            const nx = i.x + dx;
            const ny = i.y + dy;
            updates.push({ id: i.id, x: nx, y: ny });
            return { ...i, x: nx, y: ny };
          })
        );
        if (nudgeTimerRef.current) clearTimeout(nudgeTimerRef.current);
        nudgeTimerRef.current = setTimeout(() => {
          nudgeTimerRef.current = null;
          if (updates.length > 0) {
            autosaveQueue.enqueue({ kind: 'batch_update', updates }, autosaveExecutorsRef.current);
          }
        }, 250);
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        if (selectedIds.length > 0 || selectedConnectorId) {
          e.preventDefault();
          setConfirmRemoveSelection(true);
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
            const at = placeNow.current('image');
            void spawnItem('image', at.x, at.y, {
              payload: { src: reader.result, caption: imgFile.name }
            });
          }
        };
        reader.readAsDataURL(imgFile);
        return;
      }
      const text = e.clipboardData?.getData('text/plain')?.trim();
      if (!text) {
        if (clipboardRef.current.length > 0) {
          e.preventDefault();
          const copied = clipboardRef.current;
          void (async () => {
            pushUndo(items);
            const createdIds: string[] = [];
            for (const src of copied) {
              const copy = await onCreateItem(workspace.board.id, {
                kind: src.kind === 'nested_board' ? 'board_shortcut' : src.kind,
                x: src.x + 32,
                y: src.y + 32,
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
          })();
        }
        return;
      }
      if (/^https?:\/\/\S+$/i.test(text)) {
        e.preventDefault();
        const at = placeNow.current('link');
        void spawnItem('link', at.x, at.y, {
          payload: { url: text, title: text }
        });
      } else {
        e.preventDefault();
        const at = placeNow.current('note');
        void spawnItem('note', at.x, at.y, {
          payload: { title: '', content: text }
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
        const otherItems = visibleCanvasItems.filter((i) => !draggedSet.has(i.id));
        let guideX: number | null = null;
        let guideY: number | null = null;

        setItems((prev) =>
          prev.map((item) => {
            const orig = dragState.origins[item.id];
            if (!orig) return item;
            const rawX = orig.x + dx;
            const rawY = orig.y + dy;
            if (dragState.ids.length === 1) {
              const snapped = computeSmartSnap(
                { x: rawX, y: rawY, width: item.width, height: item.height ?? 140 },
                otherItems,
                { snapToGrid, snapToObjects }
              );
              guideX = snapped.guideX;
              guideY = snapped.guideY;
              return { ...item, x: snapped.x, y: snapped.y };
            }
            const nx = snapToGrid ? Math.round(rawX / 8) * 8 : Math.round(rawX);
            const ny = snapToGrid ? Math.round(rawY / 8) * 8 : Math.round(rawY);
            return { ...item, x: nx, y: ny };
          })
        );
        setSnapLines({ x: guideX, y: guideY });
        return;
      }
      if (resizeState) {
        const dx = (e.clientX - resizeState.startClientX) / viewport.zoom;
        const dy = (e.clientY - resizeState.startClientY) / viewport.zoom;
        const target = itemById.get(resizeState.id);
        const nw = Math.min(1600, Math.max(140, Math.round(resizeState.origW + dx)));
        let nh = Math.min(1600, Math.max(48, Math.round(resizeState.origH + dy)));
        // Preserve aspect ratio by default when resizing images (hold Shift to free-resize)
        if (target?.kind === 'image' && !e.shiftKey && resizeState.origW > 0 && resizeState.origH > 0) {
          nh = Math.min(1600, Math.max(60, Math.round((nw * resizeState.origH) / resizeState.origW)));
        }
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
          autosaveQueue.enqueue({ kind: 'batch_update', updates: movedUpdates }, autosaveExecutorsRef.current);
        }
        setDragState(null);
        setSnapLines({ x: null, y: null });
      }
      if (resizeState) {
        const resized = itemById.get(resizeState.id);
        if (resized) {
          autosaveQueue.enqueue(
            { kind: 'update_item', itemId: resized.id, patch: { width: resized.width, height: resized.height } },
            autosaveExecutorsRef.current
          );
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

  const applyArrangement = (mode: 'row' | 'column' | 'grid' | 'equalise' | 'deoverlap') => {
    if (!canEdit || selectedItems.length < 2) return;
    pushUndo(items);
    const updates =
      mode === 'row'
        ? arrangeItemsInRow(selectedItems)
        : mode === 'column'
          ? arrangeItemsInColumn(selectedItems)
          : mode === 'grid'
            ? arrangeItemsInGrid(selectedItems)
            : mode === 'equalise'
              ? equaliseItemSizes(selectedItems)
              : removeItemOverlaps(selectedItems);
    if (updates.length === 0) return;
    const byId = new Map(updates.map((u) => [u.id, u]));
    setItems((prev) => prev.map((i) => (byId.has(i.id) ? { ...i, ...byId.get(i.id)! } : i)));
    autosaveQueue.enqueue(
      { kind: 'batch_update', updates: updates.map((u) => ({ ...u })) },
      autosaveExecutorsRef.current
    );
  };

  const handleExtractPalette = async (imageItem: BoardCanvasItem) => {
    const src = String(imageItem.payload.src ?? '');
    if (!src || !canEdit) return;
    const swatches = await extractPaletteFromImage(src, 5);
    if (swatches.length === 0) {
      showToast('Could not extract colours from this image.');
      return;
    }
    const startX = imageItem.x + imageItem.width + 24;
    for (let idx = 0; idx < swatches.length; idx += 1) {
      const s = swatches[idx]!;
      await spawnItem('swatch', startX, imageItem.y + idx * 88, {
        width: 190,
        payload: { hex: s.hex, name: s.hex, description: s.rgb }
      });
    }
    showToast(`Extracted ${swatches.length} colour swatches`);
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

  const runTool = (kind: ToolKind) => {
        if (kind === 'connector') {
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
            showToast('Choose the card the arrow goes to');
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
        const at = placeFor(kind);
        void spawnItem(kind, at.x, at.y);
  };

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
            'linear-gradient(to right, color-mix(in srgb, var(--cw-border-subtle) 55%, transparent) 1px, transparent 1px), linear-gradient(to bottom, color-mix(in srgb, var(--cw-border-subtle) 55%, transparent) 1px, transparent 1px)',
          backgroundSize: `${32 * viewport.zoom}px ${32 * viewport.zoom}px`,
          backgroundPosition: `${viewport.x}px ${viewport.y}px`
        }
      : workspace.board.backgroundStyle === 'dots'
        ? {
            backgroundImage: 'radial-gradient(var(--cw-border-subtle) 1px, transparent 1px)',
            backgroundSize: `${28 * viewport.zoom}px ${28 * viewport.zoom}px`,
            backgroundPosition: `${viewport.x}px ${viewport.y}px`
          }
        : {};

  const selectionBar = useRef<HTMLDivElement>(null);
  // Beside what is chosen, above it where there is room. It lies on the Board, so nothing moves when it comes or goes.
  useLayoutEffect(() => {
    const bar = selectionBar.current, wrap = canvasWrapRef.current;
    if (!bar || !wrap) return;
    const area = wrap.getBoundingClientRect();
    const chosen = selectedIds.flatMap((id) => { const box = wrap.querySelector(`[data-testid="canvas-item-${id}"]`)?.getBoundingClientRect(); return box ? [box] : []; });
    let left = (area.width - bar.offsetWidth) / 2, top = 8;
    if (chosen.length) {
      const above = Math.min(...chosen.map((box) => box.top)) - area.top - bar.offsetHeight - 10, below = Math.max(...chosen.map((box) => box.bottom)) - area.top + 10;
      left = (Math.min(...chosen.map((box) => box.left)) + Math.max(...chosen.map((box) => box.right))) / 2 - area.left - bar.offsetWidth / 2;
      top = above >= 8 ? above : below + bar.offsetHeight <= area.height - 8 ? below : 8;
    }
    bar.style.left = `${Math.max(8, Math.min(left, area.width - bar.offsetWidth - 8))}px`;
    bar.style.top = `${Math.max(8, Math.min(top, area.height - bar.offsetHeight - 8))}px`;
  });

  const saveCopy = (ending: string, mime: string, write: (board: VisualBoardWorkspacePayload) => string) => {
    setExportOpen(false);
    downloadBlob(`${workspace.board.name}.${ending}`, write({ ...workspace, items, connectors }), mime);
    showToast('The copy is saved in your downloads');
  };
  const setBackground = (backgroundStyle: BoardBackgroundStyle) => void onUpdateBoardMeta(workspace.board.id, { backgroundStyle });
  const toggleDrawer = (drawer: 'unsorted' | 'comments') => { setUnsortedOpen(drawer === 'unsorted' && !unsortedOpen); setCommentsOpen(drawer === 'comments' && !commentsOpen); };
  /** What is not needed all the time waits here, so the Board keeps the room. */
  const boardMenu: MenuItem[] = [
    { id: 'find', label: 'Find on this Board…', onSelect: () => setFinding(true) },
    { id: 'comments', label: `Comments (${workspace.comments.length})`, testId: 'board-comments-btn', onSelect: () => toggleDrawer('comments') },
    { id: 'unsorted', label: `Set aside (${unsortedItems.length})`, testId: 'toggle-unsorted-btn', onSelect: () => toggleDrawer('unsorted') },
    { id: 'present', label: 'Show full screen', group: 'show', testId: 'board-present-btn', onSelect: () => { setSelectedIds([]); setPresentationMode(true); } },
    { id: 'export', label: 'Save a copy or print…', group: 'show', testId: 'board-export-btn', onSelect: () => setExportOpen(true) },
    ...(canEdit ? [
      { id: 'template', label: 'Save as template…', group: 'show', onSelect: () => setTemplateSaveOpen(true) },
      { id: 'snap-grid', label: snapToGrid ? '✓ Snap to grid' : 'Snap to grid', group: 'snap', heading: 'Alignment', current: snapToGrid, onSelect: () => setSnapToGrid((v) => !v) },
      { id: 'snap-objects', label: snapToObjects ? '✓ Smart guides' : 'Smart guides', group: 'snap', current: snapToObjects, onSelect: () => setSnapToObjects((v) => !v) },
      ...([['dots', 'Dots'], ['grid', 'Grid'], ['plain', 'Plain']] as Array<[BoardBackgroundStyle, string]>).map(([id, label], index) => (
        { id, label, group: 'background', heading: index ? undefined : 'Background', current: workspace.board.backgroundStyle === id, onSelect: () => setBackground(id) }))
    ] : [])
  ];
  const one = selectedItems.length === 1 ? selectedItems[0]! : null;
  const copyInSecondPlace = (item: BoardCanvasItem) => {
    const syncId = item.syncedNoteGroupId ?? crypto.randomUUID();
    const at = placeFor(item.kind, [], item.width);
    void onUpdateItem(workspace.board.id, item.id, { syncedNoteGroupId: syncId });
    void spawnItem(item.kind, at.x, at.y, { width: item.width, syncedNoteGroupId: syncId, payload: { ...item.payload } });
    setItems((prev) => prev.map((x) => (x.id === item.id ? { ...x, syncedNoteGroupId: syncId } : x)));
    showToast('The same Note is now here too. A change in one changes both.');
  };
  const setAside = (id: string) => {
    setItems((prev) => prev.map((i) => (i.id === id ? { ...i, inUnsorted: true, parentColumnId: null } : i)));
    setSelectedIds([]);
    void onUpdateItem(workspace.board.id, id, { inUnsorted: true, parentColumnId: null });
    setCommentsOpen(false);
    setUnsortedOpen(true);
  };
  const setLocked = (id: string, locked: boolean) => {
    setItems((prev) => prev.map((i) => (i.id === id ? { ...i, locked } : i)));
    void onUpdateItem(workspace.board.id, id, { locked });
  };
  const oneMenu: MenuItem[] = one ? [
    { id: 'front', label: 'Bring to front', onSelect: () => void handleLayerChange('front') },
    { id: 'forward', label: 'Bring forward', onSelect: () => void handleLayerChange('forward') },
    { id: 'backward', label: 'Send backward', onSelect: () => void handleLayerChange('backward') },
    { id: 'back', label: 'Send to back', onSelect: () => void handleLayerChange('back') },
    { id: 'lock', label: one.locked ? 'Unlock' : 'Lock in place', onSelect: () => setLocked(one.id, !one.locked) },
    ...(['note', 'text', 'document'].includes(one.kind) ? [{ id: 'synced', label: 'Show in a second place', note: 'A change in one changes both', group: 'move', onSelect: () => copyInSecondPlace(one) }] : []),
    { id: 'aside', label: 'Set aside', note: 'Off the Board, kept for later', group: 'move', onSelect: () => setAside(one.id) },
    ...(allBoards.length > 1 ? [{ id: 'move', label: 'Move to another Board…', group: 'move', onSelect: () => setMoveBoardOpen(true) }] : [])
  ] : [];
  const grouped = selectedItems.length > 1 && selectedItems.every((i) => i.groupId && i.groupId === selectedItems[0]!.groupId);
  const toggleGroup = () => {
    const nextGroupId = grouped ? null : crypto.randomUUID();
    setItems((prev) => prev.map((i) => (selectedIds.includes(i.id) ? { ...i, groupId: nextGroupId } : i)));
    void onBatchUpdateItems(workspace.board.id, selectedIds.map((id) => ({ id, groupId: nextGroupId })));
  };
  const changeArrow = (patch: Partial<BoardConnectorItem>) => {
    const id = selectedConnector!.id;
    setConnectors((prev) => prev.map((c) => (c.id === id ? { ...c, ...patch } : c)));
    void onUpdateConnector(workspace.board.id, id, patch as Record<string, unknown>);
  };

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

          const interactiveEl = (e.target as HTMLElement | null)?.closest('input,textarea,button,select,a,[contenteditable="true"]');
          if (!interactiveEl && !inColumn && canEdit && !item.locked && !presentationMode) {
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
          onSetRecordProgress={onSetRecordProgress && !isRestricted && !presentationMode ? setRecordProgress : undefined}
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
          <AntButton type="primary" title="Click then click another card to connect with an arrow" aria-label="Connect arrow from this card" onPointerDown={(e) => e.stopPropagation()} onClick={(e) => {
              e.stopPropagation();
              setConnectFromId((cur) => (cur === item.id ? null : item.id));
              showToast('Click a destination card to attach arrow');
            }} style={{ position: 'absolute', right: '-9px', top: '50%', transform: 'translateY(-50%)', width: '18px', zIndex: 6 }}>
            +
          </AntButton>
        ) : null}

        {/* Bottom-right resize handle */}
        {!inColumn && canEdit && !item.locked && !presentationMode && isSel ? (
          <div
            role="presentation"
            title="Drag to resize"
            onTouchStart={(e) => {
            if (e.touches.length === 2) {
              const t0 = e.touches[0]!;
              const t1 = e.touches[1]!;
              pinchRef.current = { dist: Math.hypot(t1.clientX - t0.clientX, t1.clientY - t0.clientY), zoom: viewport.zoom };
            }
          }}
          onTouchMove={(e) => {
            if (e.touches.length === 2 && pinchRef.current) {
              const t0 = e.touches[0]!;
              const t1 = e.touches[1]!;
              const nextDist = Math.hypot(t1.clientX - t0.clientX, t1.clientY - t0.clientY);
              if (pinchRef.current.dist > 0) {
                const nextZoom = Math.min(2.5, Math.max(0.25, Number(((pinchRef.current.zoom * nextDist) / pinchRef.current.dist).toFixed(2))));
                setViewport((v) => ({ ...v, zoom: nextZoom }));
              }
            }
          }}
          onTouchEnd={() => {
            pinchRef.current = null;
          }}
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
      className="cw-board-studio"
      data-presenting={presentationMode || undefined}
    >
      {/* One row, so the Board keeps the room */}
      <header data-testid="visual-board-header" className="cw-board-header">
        {presentationMode ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <Button variant="secondary" onClick={() => setPresentationMode(false)} data-testid="exit-presentation">Exit presentation (Esc)</Button>
            {(() => {
              const frames = canvasItems.filter((i) => i.kind === 'column');
              if (frames.length === 0) return null;
              const goFrame = (idx: number) => {
                const wrapped = (idx + frames.length) % frames.length;
                setPresentFrameIdx(wrapped);
                focusItem(frames[wrapped]!);
              };
              return (
                <>
                  <Button variant="ghost" data-testid="present-prev-frame" onClick={() => goFrame(presentFrameIdx - 1)}>Prev</Button>
                  <span style={{ fontSize: 12, color: 'var(--cw-text-secondary)' }}>
                    Frame {Math.min(presentFrameIdx + 1, frames.length)} / {frames.length}
                  </span>
                  <Button variant="ghost" data-testid="present-next-frame" onClick={() => goFrame(presentFrameIdx + 1)}>Next</Button>
                </>
              );
            })()}
          </div>
        ) : (
          <Button variant="ghost" onClick={onBackToBoardsHome} data-testid="board-back-home" aria-label="Back to Boards" title="Back to Boards"><ArrowLeft size={14} /><span className="cw-board-wide">Boards</span></Button>
        )}
        <Input
          type="text"
          aria-label="Board name"
          data-testid="visual-board-title-input"
          className="cw-board-name"
          readOnly={!canEdit || presentationMode}
          value={boardName}
          onChange={(e) => setBoardName(e.target.value)}
          onBlur={() => {
            if (canEdit && boardName.trim() && boardName.trim() !== workspace.board.name) {
              autosaveQueue.enqueue({ kind: 'update_meta', patch: { name: boardName.trim() } }, autosaveExecutorsRef.current);
            }
          }}
          variant="borderless"
        />
        {!presentationMode ? (
          <Segmented
            size="small"
            data-testid="board-view-mode"
            value={boardViewMode}
            onChange={(val) => setBoardViewMode(val as 'canvas' | 'list' | 'cutsheet')}
            options={[
              { value: 'canvas', label: 'Canvas' },
              { value: 'list', label: 'List' },
              { value: 'cutsheet', label: 'Cut Sheet' }
            ]}
          />
        ) : null}
        {!presentationMode && formatBoardSaveStatus(saveStatus) ? (
          saveStatus === 'failed' ? (
            <AntButton
              type="text"
              size="small"
              danger
              data-testid="board-autosave-status"
              onClick={() => void autosaveQueue.flush(autosaveExecutorsRef.current)}
            >
              {formatBoardSaveStatus(saveStatus)}
            </AntButton>
          ) : (
            <span
              data-testid="board-autosave-status"
              data-pending-ops={pendingOps}
              style={{ fontSize: 12, color: saveStatus === 'offline_saved' ? 'var(--cw-warning-text)' : 'var(--cw-text-tertiary)', whiteSpace: 'nowrap', flexShrink: 0 }}
            >
              {formatBoardSaveStatus(saveStatus)}
            </span>
          )
        ) : null}
        {finding && !presentationMode ? (
          <Input
            type="search"
            autoFocus
            allowClear
            className="cw-board-find"
            data-escape="self"
            aria-label="Find on this Board"
            placeholder="Find on this Board"
            value={boardSearch}
            onChange={(e) => setBoardSearch(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && searchMatches[0]) focusItem(searchMatches[0]);
              if (e.key === 'Escape') { e.stopPropagation(); setBoardSearch(''); setFinding(false); }
            }}
          />
        ) : null}
        {!presentationMode ? (
          <div className="cw-board-actions">
            {canEdit ? (
              <>
                <Button variant="ghost" disabled={undoStack.length === 0} onClick={() => void handleUndo()} title="Undo (Ctrl+Z)" aria-label="Undo"><UndoOutlined /></Button>
                <Button variant="ghost" disabled={redoStack.length === 0} onClick={() => void handleRedo()} title="Redo (Ctrl+Y)" aria-label="Redo"><RedoOutlined /></Button>
                <Button variant="ghost" data-testid="board-ai-assist-btn" aria-pressed={aiAssistOpen} title="Board AI Assist (preview before adding)" onClick={() => { setUnsortedOpen(false); setCommentsOpen(false); setAiAssistOpen((v) => !v); }}>
                  <Sparkle size={14} /> <span className="cw-board-wide">AI Assist</span>
                </Button>
              </>
            ) : null}
            <Button
              variant="ghost"
              data-testid="board-inspector-toggle-btn"
              aria-pressed={inspectorOpen}
              title="Toggle contextual inspector"
              onClick={() => {
                setAiAssistOpen(false);
                setUnsortedOpen(false);
                setCommentsOpen(false);
                setInspectorOpen((v) => !v);
              }}
            >
              <span className="cw-board-wide">Inspector</span>
            </Button>
            <Button
              variant="secondary"
              data-testid="board-header-present-btn"
              title="Present this Board full screen"
              onClick={() => {
                setSelectedIds([]);
                setPresentFrameIdx(0);
                setPresentationMode(true);
              }}
            >
              Present
            </Button>
            <Button variant="secondary" onClick={() => setShareOpen(true)} data-testid="board-share-btn">{workspace.board.sharingMode === 'shared' ? 'Shared' : 'Share'}</Button>
            <PopoverMenu triggerLabel="⋯" ariaLabel="Board options" triggerTestId="board-menu" items={boardMenu} />
          </div>
        ) : null}
      </header>

      {/* Main Workspace Body: Left Creation Toolbar + Infinite Canvas + Optional Right Drawer */}
      <div className="cw-board-body">
        {/* Left Vertical Milanote-Style Creation Toolbar */}
        {!presentationMode && canEdit ? (
          <aside
            aria-label="Board creation tools"
            data-testid="visual-board-toolbar"
            className="cw-board-tools"
          >
            <ToolButton testId="tool-select" label="Select" icon={<SelectOutlined />} pressed={!connectFromId} onClick={() => setConnectFromId(null)} />
            {onBrowseCwosRecords ? <ToolButton testId="tool-cwos-record" label="Add record" icon={<PlusCircleOutlined />} onClick={() => setCwosPickerOpen(true)} /> : null}
            {MAIN_TOOLS.map((kind) => TOOLBAR_ITEMS.find((tool) => tool.kind === kind)!).map((tool) => (
              <ToolButton key={tool.kind} testId={`tool-${tool.kind}`} label={tool.label} icon={tool.icon} title={`Click, or drag onto the Board: ${tool.label}`} onClick={() => runTool(tool.kind)}
                onDragStart={(e) => e.dataTransfer.setData('application/x-cwos-tool', tool.kind)} />
            ))}
            <PopoverMenu triggerLabel="More" align="start" ariaLabel="More tools" triggerTestId="tool-more"
              items={MORE_TOOLS.flatMap(({ heading, kinds }) => kinds
                // Only the desktop app can choose a file. In a browser Add record has the files that are here already.
                .filter((kind) => (kind === 'file_ref' ? Boolean(onPickNativeFile) : kind === 'folder_ref' ? Boolean(onPickNativeFolder) : true))
                .map((kind, index) => { const tool = TOOLBAR_ITEMS.find((t) => t.kind === kind)!; return { id: kind, label: tool.label, icon: tool.icon, group: heading, heading: index ? undefined : heading, testId: `tool-${kind}`, onSelect: () => runTool(kind) }; }))} />
          </aside>
        ) : null}

        {/* Structured List / Cut Sheet Views OR Infinite 2D Freeform Canvas */}
        {!presentationMode && boardViewMode === 'list' ? (
          <BoardListView
            items={items}
            selectedIds={selectedIds}
            onSelectAndFocus={(item) => {
              setSelectedIds([item.id]);
              setInspectorOpen(true);
              focusItem(item);
            }}
            onSwitchToCanvas={() => setBoardViewMode('canvas')}
          />
        ) : !presentationMode && boardViewMode === 'cutsheet' ? (
          <BoardCutSheetView
            boardName={boardName}
            items={items}
            onSelectItem={(item) => {
              setSelectedIds([item.id]);
              setInspectorOpen(true);
            }}
          />
        ) : (
        <div
          ref={canvasWrapRef}
          data-testid="visual-board-canvas"
          onWheel={(e) => {
            if (e.ctrlKey || e.metaKey) {
              e.preventDefault();
              const factor = e.deltaY < 0 ? 1.08 : 0.92;
              const rect = canvasWrapRef.current?.getBoundingClientRect();
              setViewport((v) => {
                const nextZoom = Math.min(2.5, Math.max(0.25, Number((v.zoom * factor).toFixed(2))));
                if (!rect || nextZoom === v.zoom) return { ...v, zoom: nextZoom };
                const px = e.clientX - rect.left;
                const py = e.clientY - rect.top;
                const scaleRatio = nextZoom / v.zoom;
                return {
                  x: Math.round(px - (px - v.x) * scaleRatio),
                  y: Math.round(py - (py - v.y) * scaleRatio),
                  zoom: nextZoom
                };
              });
            } else {
              setViewport((v) => ({ ...v, x: v.x - e.deltaX, y: v.y - e.deltaY }));
            }
          }}
          onTouchStart={(e) => {
            if (e.touches.length === 2) {
              const t0 = e.touches[0]!;
              const t1 = e.touches[1]!;
              pinchRef.current = { dist: Math.hypot(t1.clientX - t0.clientX, t1.clientY - t0.clientY), zoom: viewport.zoom };
            }
          }}
          onTouchMove={(e) => {
            if (e.touches.length === 2 && pinchRef.current) {
              const t0 = e.touches[0]!;
              const t1 = e.touches[1]!;
              const nextDist = Math.hypot(t1.clientX - t0.clientX, t1.clientY - t0.clientY);
              if (pinchRef.current.dist > 0) {
                const nextZoom = Math.min(2.5, Math.max(0.25, Number(((pinchRef.current.zoom * nextDist) / pinchRef.current.dist).toFixed(2))));
                setViewport((v) => ({ ...v, zoom: nextZoom }));
              }
            }
          }}
          onTouchEnd={() => {
            pinchRef.current = null;
          }}
          onPointerDown={(e) => {
            setContextMenu(null);
            // A finger moves the Board. With a mouse that is the wheel, Space+drag, middle-click, or Alt+drag.
            if (e.button === 1 || (e.button === 0 && (e.altKey || spacePanRef.current)) || e.pointerType === 'touch') {
              if (e.pointerType === 'touch') { setSelectedIds([]); setSelectedConnectorId(null); } else e.preventDefault();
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
            touchAction: 'none',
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
              {visibleConnectors.map((c) => {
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
                      stroke={isSel ? 'var(--cw-selection)' : (c.strokeColor || 'var(--cw-border-strong)')}
                      strokeOpacity={isSel ? 1 : 0.65}
                      strokeWidth={isSel ? Math.max(2, c.strokeWidth + 1) : Math.min(1.75, c.strokeWidth || 1.5)}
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

            {/* Freeform Canvas Cards (viewport-culled via BoardSpatialIndex for large boards) */}
            {visibleCanvasItems.map((item) => renderCardFrame(item, false))}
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
              Double-click to add a note. You can also drop pictures and files here.
            </div>
          ) : null}

          {/* What can be done with what is chosen */}
          {!presentationMode && canEdit && (selectedItems.length > 0 || selectedConnector) ? (
            <div ref={selectionBar} role="toolbar" aria-label="Chosen on the Board" data-testid="visual-board-context-toolbar" className="cw-board-selection" onPointerDown={(e) => e.stopPropagation()} onDoubleClick={(e) => e.stopPropagation()}>
              {selectedConnector ? (
                <>
                  <PopoverMenu triggerLabel="Line" align="start" ariaLabel="Kind of line" items={[
                    ...([['straight', 'Straight'], ['curved', 'Curved'], ['elbow', 'With corners']] as const).map(([curveType, label], i) => ({ id: curveType, label, group: 'shape', heading: i ? undefined : 'Shape', current: selectedConnector.curveType === curveType, onSelect: () => changeArrow({ curveType }) })),
                    ...([['solid', 'Full'], ['dashed', 'Dashes'], ['dotted', 'Dots']] as const).map(([lineStyle, label], i) => ({ id: lineStyle, label, group: 'line', heading: i ? undefined : 'Line', current: selectedConnector.lineStyle === lineStyle, onSelect: () => changeArrow({ lineStyle }) }))
                  ]} />
                  <Input size="small" aria-label="Words on the arrow" placeholder="Words on the arrow" value={selectedConnector.label} style={{ width: 150 }} onChange={(e) => changeArrow({ label: e.target.value })} />
                  <Button variant="ghost" danger onClick={() => setConfirmRemoveSelection(true)}>Remove</Button>
                </>
              ) : one ? (
                <>
                  {one.kind === 'sticky_note' ? STICKY_COLORS.map((c) => (
                    <button key={c.value} type="button" className="cw-board-colour" title={c.label} aria-label={c.label} aria-pressed={one.payload.color === c.value} style={{ background: c.value }} onClick={() => handleUpdatePayload(one.id, { color: c.value })} />
                  )) : null}
                  {one.kind === 'note' || one.kind === 'text' || one.kind === 'document' ? (
                    <>
                      <Button variant="ghost" aria-label="Bold" title="Bold" aria-pressed={Boolean(one.payload.bold)} onClick={() => handleUpdatePayload(one.id, { bold: !one.payload.bold })}><strong>B</strong></Button>
                      <Button variant="ghost" aria-label="Italic" title="Italic" aria-pressed={Boolean(one.payload.italic)} onClick={() => handleUpdatePayload(one.id, { italic: !one.payload.italic })}><em>I</em></Button>
                    </>
                  ) : null}
                  {one.kind === 'shape' ? ([['rounded_rect', 'Rounded'], ['rect', 'Square'], ['circle', 'Circle']] as const).map(([shapeType, label]) => (
                    <Button key={shapeType} variant="ghost" aria-pressed={one.payload.shapeType === shapeType} onClick={() => handleUpdatePayload(one.id, { shapeType })}>{label}</Button>
                  )) : null}
                  {one.kind === 'image' ? (
                    <PopoverMenu
                      triggerLabel="Edit image"
                      align="start"
                      ariaLabel="Image adjustments"
                      triggerTestId="board-image-edit-menu"
                      items={[
                        { id: 'rotate', label: 'Rotate 90°', onSelect: () => handleUpdatePayload(one.id, { rotate: ((Number(one.payload.rotate ?? 0) + 90) % 360) }) },
                        { id: 'flip-x', label: 'Flip horizontally', onSelect: () => handleUpdatePayload(one.id, { flipX: !one.payload.flipX }) },
                        { id: 'flip-y', label: 'Flip vertically', onSelect: () => handleUpdatePayload(one.id, { flipY: !one.payload.flipY }) },
                        { id: 'fit', label: one.payload.fit === 'contain' ? 'Fill frame' : 'Fit inside frame', group: 'frame', onSelect: () => handleUpdatePayload(one.id, { fit: one.payload.fit === 'contain' ? 'cover' : 'contain' }) },
                        { id: 'grayscale', label: one.payload.grayscale ? 'Restore colour' : 'Grayscale', group: 'tone', onSelect: () => handleUpdatePayload(one.id, { grayscale: !one.payload.grayscale }) },
                        ...(one.payload.src ? [{ id: 'extract', label: 'Extract colour palette', group: 'palette', onSelect: () => void handleExtractPalette(one) }] : []),
                        { id: 'reset-img', label: 'Restore original', group: 'reset', onSelect: () => handleUpdatePayload(one.id, { rotate: 0, flipX: false, flipY: false, fit: 'cover', opacity: 1, borderRadius: 8, brightness: 100, contrast: 100, saturate: 100, grayscale: false }) }
                      ]}
                    />
                  ) : null}
                  <Button variant="ghost" onClick={() => void handleDuplicateSelected()}>Duplicate</Button>
                  <Button variant="ghost" danger onClick={() => setConfirmRemoveSelection(true)}>Remove</Button>
                  <PopoverMenu triggerLabel="⋯" ariaLabel="More for this item" triggerTestId="board-selection-more" items={oneMenu} />
                </>
              ) : (
                <>
                  <span className="cw-board-count">{selectedItems.length} chosen</span>
                  <PopoverMenu triggerLabel="Line up" align="start" ariaLabel="Line up" items={[
                    { id: 'left', label: 'Align left', onSelect: () => void applyAlignment('left') },
                    { id: 'center', label: 'Align centre', onSelect: () => void applyAlignment('center') },
                    { id: 'right', label: 'Align right', onSelect: () => void applyAlignment('right') },
                    { id: 'top', label: 'Align top', group: 'v', onSelect: () => void applyAlignment('top') },
                    { id: 'middle', label: 'Align middle', group: 'v', onSelect: () => void applyAlignment('middle') },
                    { id: 'bottom', label: 'Align bottom', group: 'v', onSelect: () => void applyAlignment('bottom') },
                    ...(selectedItems.length >= 3 ? [
                      { id: 'across', label: 'Distribute horizontally', group: 'space', onSelect: () => void applyDistribution('horizontal') },
                      { id: 'down', label: 'Distribute vertically', group: 'space', onSelect: () => void applyDistribution('vertical') }
                    ] : []),
                    { id: 'arrange-row', label: 'Arrange in row', group: 'arrange', heading: 'Smart arrange', onSelect: () => applyArrangement('row') },
                    { id: 'arrange-col', label: 'Arrange in column', group: 'arrange', onSelect: () => applyArrangement('column') },
                    { id: 'arrange-grid', label: 'Arrange in grid', group: 'arrange', onSelect: () => applyArrangement('grid') },
                    { id: 'equalise', label: 'Equalise sizes', group: 'arrange', onSelect: () => applyArrangement('equalise') },
                    { id: 'deoverlap', label: 'Remove overlaps', group: 'arrange', onSelect: () => applyArrangement('deoverlap') }
                  ]} />
                  <Button variant="ghost" onClick={toggleGroup}>{grouped ? 'Ungroup' : 'Group'}</Button>
                  <Button variant="ghost" onClick={() => void handleGroupIntoColumn()}>Put in a Section</Button>
                  <Button variant="ghost" danger onClick={() => setConfirmRemoveSelection(true)}>Remove</Button>
                </>
              )}
            </div>
          ) : null}

          {/* How near the Board is, bottom left */}
          <div className="cw-board-zoom" role="group" aria-label="Zoom" onPointerDown={(e) => e.stopPropagation()} onDoubleClick={(e) => e.stopPropagation()}>
            <AntButton type="text" size="small" aria-label="Zoom out" onClick={() => setViewport((v) => ({ ...v, zoom: Math.max(0.25, Number((v.zoom - 0.15).toFixed(2))) }))}>−</AntButton>
            <AntButton type="text" size="small" aria-label="Reset zoom to 100%" title="Back to 100%" onClick={() => setViewport((v) => ({ ...v, zoom: 1 }))} style={{ minWidth: 46 }}>{Math.round(viewport.zoom * 100)}%</AntButton>
            <AntButton type="text" size="small" aria-label="Zoom in" onClick={() => setViewport((v) => ({ ...v, zoom: Math.min(2.5, Number((v.zoom + 0.15).toFixed(2))) }))}>+</AntButton>
            <AntButton type="text" size="small" title="Show everything" onClick={fitToContent}>Fit</AntButton>
            {selectedItems.length > 0 ? (
              <AntButton type="text" size="small" data-testid="board-fit-selection" title="Fit selected content" onClick={fitToSelection}>Fit selection</AntButton>
            ) : null}
            {canvasItems.length > 0 ? (
              <AntButton type="text" size="small" data-testid="board-minimap-toggle" aria-pressed={minimapOpen} title="Toggle Board minimap" onClick={() => setMinimapOpen((v) => !v)}>Map</AntButton>
            ) : null}
          </div>

          {/* Optional Minimap for Large Boards */}
          {minimapOpen && canvasItems.length > 0 && !presentationMode ? (() => {
            const minX = Math.min(...canvasItems.map((i) => i.x));
            const minY = Math.min(...canvasItems.map((i) => i.y));
            const maxX = Math.max(...canvasItems.map((i) => i.x + i.width));
            const maxY = Math.max(...canvasItems.map((i) => i.y + (i.height ?? 140)));
            const spanX = Math.max(400, maxX - minX + 160);
            const spanY = Math.max(300, maxY - minY + 160);
            const mw = 180;
            const mh = 112;
            const scale = Math.min((mw - 12) / spanX, (mh - 12) / spanY);
            const vpLeft = (-viewport.x / viewport.zoom - minX + 80) * scale;
            const vpTop = (-viewport.y / viewport.zoom - minY + 80) * scale;
            const vpW = (canvasSize.width / viewport.zoom) * scale;
            const vpH = (canvasSize.height / viewport.zoom) * scale;
            return (
              <div
                data-testid="board-minimap"
                aria-label="Board minimap"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  const r = e.currentTarget.getBoundingClientRect();
                  const wx = (e.clientX - r.left) / scale + minX - 80;
                  const wy = (e.clientY - r.top) / scale + minY - 80;
                  setViewport((v) => ({
                    ...v,
                    x: Math.round(canvasSize.width / 2 - wx * v.zoom),
                    y: Math.round(canvasSize.height / 2 - wy * v.zoom)
                  }));
                }}
                style={{
                  position: 'absolute',
                  right: 16,
                  bottom: 64,
                  width: mw,
                  height: mh,
                  borderRadius: 8,
                  border: '1px solid var(--cw-border-subtle)',
                  background: 'var(--cw-bg-surface)',
                  boxShadow: 'var(--cw-shadow-sm)',
                  overflow: 'hidden',
                  cursor: 'pointer',
                  zIndex: 25
                }}
              >
                {canvasItems.slice(0, 400).map((it) => (
                  <div
                    key={it.id}
                    style={{
                      position: 'absolute',
                      left: Math.round((it.x - minX + 80) * scale),
                      top: Math.round((it.y - minY + 80) * scale),
                      width: Math.max(3, Math.round(it.width * scale)),
                      height: Math.max(2, Math.round((it.height ?? 140) * scale)),
                      background: selectedIds.includes(it.id) ? 'var(--cw-selection)' : 'var(--cw-border-control)',
                      borderRadius: 1
                    }}
                  />
                ))}
                <div
                  style={{
                    position: 'absolute',
                    left: Math.round(vpLeft),
                    top: Math.round(vpTop),
                    width: Math.max(12, Math.round(vpW)),
                    height: Math.max(10, Math.round(vpH)),
                    border: '1.5px solid var(--cw-selection)',
                    background: 'var(--cw-selection-hover)',
                    pointerEvents: 'none'
                  }}
                />
              </div>
            );
          })() : null}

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
        )}

        {/* Board Command Palette (Ctrl+Shift+P) */}
        <Dialog open={commandOpen} onClose={() => setCommandOpen(false)} title="Board Commands">
          <div data-testid="board-command-palette" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <Input
              autoFocus
              size="middle"
              placeholder="Type a command or element name…"
              value={commandQuery}
              onChange={(e) => setCommandQuery(e.target.value)}
            />
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4, maxHeight: 280, overflowY: 'auto' }}>
              {[
                { label: 'Switch to Canvas view', run: () => setBoardViewMode('canvas') },
                { label: 'Switch to List view', run: () => setBoardViewMode('list') },
                { label: 'Switch to Cut Sheet view', run: () => setBoardViewMode('cutsheet') },
                { label: 'Fit all content to screen', run: () => fitToContent() },
                { label: 'Reset zoom to 100%', run: () => setViewport({ x: 0, y: 0, zoom: 1 }) },
                { label: 'Toggle Minimap', run: () => setMinimapOpen((v) => !v) },
                { label: 'Present Board full screen', run: () => { setSelectedIds([]); setPresentFrameIdx(0); setPresentationMode(true); } },
                ...TOOLBAR_ITEMS.filter((t) => canEdit && t.kind !== 'connector').map((t) => ({
                  label: `Add ${t.label}`,
                  run: () => {
                    setBoardViewMode('canvas');
                    const at = placeFor(t.kind as BoardCanvasItemKind);
                    void spawnItem(t.kind as BoardCanvasItemKind, at.x, at.y);
                  }
                }))
              ]
                .filter((cmd) => !commandQuery.trim() || cmd.label.toLowerCase().includes(commandQuery.trim().toLowerCase()))
                .map((cmd) => (
                  <AntButton
                    key={cmd.label}
                    type="text"
                    style={{ justifyContent: 'flex-start' }}
                    onClick={() => {
                      setCommandOpen(false);
                      cmd.run();
                    }}
                  >
                    {cmd.label}
                  </AntButton>
                ))}
            </div>
          </div>
        </Dialog>

        {/* Contextual Inspector Panel (Edit | Details | Related) */}
        {!presentationMode && inspectorOpen && !aiAssistOpen && !unsortedOpen && !commentsOpen && (selectedItems.length > 0 || selectedConnector !== null) ? (
          <BoardInspectorPanel
            selectedItems={selectedItems}
            selectedConnector={selectedConnector}
            allItems={items}
            allConnectors={connectors}
            canEdit={canEdit}
            onClose={() => setInspectorOpen(false)}
            onUpdateItem={(itemId, patch) => {
              if (!canEdit) return;
              pushUndo(items);
              setItems((prev) => prev.map((i) => (i.id === itemId ? { ...i, ...patch } : i)));
              autosaveQueue.enqueue({ kind: 'update_item', itemId, patch: patch as Record<string, unknown> }, autosaveExecutorsRef.current);
            }}
            onUpdatePayload={handleUpdatePayload}
            onDuplicateSelected={() => void handleDuplicateSelected()}
            onDeleteSelected={() => void handleDeleteSelected()}
            onToggleLockSelected={() => {
              if (!canEdit || selectedItems.length === 0) return;
              const nextLocked = !selectedItems.every((i) => i.locked);
              pushUndo(items);
              setItems((prev) => prev.map((i) => (selectedIds.includes(i.id) ? { ...i, locked: nextLocked } : i)));
              autosaveQueue.enqueue(
                { kind: 'batch_update', updates: selectedIds.map((id) => ({ id, locked: nextLocked })) },
                autosaveExecutorsRef.current
              );
            }}
            onLayerMove={(dir) => void handleLayerChange(dir)}
            onAlign={(mode) => {
              if (!canEdit || selectedItems.length < 2) return;
              pushUndo(items);
              const rects = selectedItems.map((i) => ({ id: i.id, x: i.x, y: i.y, width: i.width, height: i.height ?? 140 }));
              const mapped = mode === 'centerH' ? 'center' : mode === 'centerV' ? 'middle' : mode;
              const updates = computeAlignedPositions(rects, mapped);
              const byId = new Map(updates.map((u) => [u.id, u]));
              setItems((prev) => prev.map((i) => (byId.has(i.id) ? { ...i, x: byId.get(i.id)!.x, y: byId.get(i.id)!.y } : i)));
              autosaveQueue.enqueue({ kind: 'batch_update', updates: updates.map((u) => ({ ...u })) }, autosaveExecutorsRef.current);
            }}
            onDistribute={(axis) => {
              if (!canEdit || selectedItems.length < 3) return;
              pushUndo(items);
              const rects = selectedItems.map((i) => ({ id: i.id, x: i.x, y: i.y, width: i.width, height: i.height ?? 140 }));
              const updates = computeDistributedPositions(rects, axis === 'h' ? 'horizontal' : 'vertical');
              const byId = new Map(updates.map((u) => [u.id, u]));
              setItems((prev) => prev.map((i) => (byId.has(i.id) ? { ...i, x: byId.get(i.id)!.x, y: byId.get(i.id)!.y } : i)));
              autosaveQueue.enqueue({ kind: 'batch_update', updates: updates.map((u) => ({ ...u })) }, autosaveExecutorsRef.current);
            }}
            onSmartArrange={(mode) => {
              if (!canEdit || selectedItems.length < 2) return;
              pushUndo(items);
              const updates =
                mode === 'row'
                  ? arrangeItemsInRow(selectedItems)
                  : mode === 'column'
                    ? arrangeItemsInColumn(selectedItems)
                    : mode === 'grid'
                      ? arrangeItemsInGrid(selectedItems)
                      : mode === 'equalise'
                        ? equaliseItemSizes(selectedItems)
                        : mode === 'normalizeW'
                          ? normalizeItemWidths(selectedItems)
                          : mode === 'normalizeH'
                            ? normalizeItemHeights(selectedItems)
                            : removeItemOverlaps(selectedItems);
              const byId = new Map(updates.map((u) => [u.id, u]));
              setItems((prev) => prev.map((i) => (byId.has(i.id) ? { ...i, ...byId.get(i.id)! } : i)));
              autosaveQueue.enqueue({ kind: 'batch_update', updates: updates.map((u) => ({ ...u })) }, autosaveExecutorsRef.current);
            }}
            onGroupToggle={toggleGroup}
            onExtractPalette={(img) => void handleExtractPalette(img)}
            onFocusItem={focusItem}
            onOpenCwosRecord={onOpenCwosRecord}
            onOpenFileRef={onOpenFileRef}
            onRevealFileRef={onRevealFileRef}
            onOpenNestedBoard={onOpenBoard}
            onUpdateConnector={(connectorId, patch) => {
              if (!canEdit) return;
              setConnectors((prev) => prev.map((c) => (c.id === connectorId ? { ...c, ...patch } : c)));
              void onUpdateConnector(workspace.board.id, connectorId, patch as Record<string, unknown>);
            }}
            onDeleteConnector={(connectorId) => {
              if (!canEdit) return;
              setConnectors((prev) => prev.filter((c) => c.id !== connectorId));
              setSelectedConnectorId(null);
              void onDeleteConnector(workspace.board.id, connectorId);
            }}
            onBrowseCwosRecords={onBrowseCwosRecords}
            onInsertRelatedRecord={(rec) => {
              const at = placeFor('cwos_record');
              void spawnItem('cwos_record', at.x, at.y, {
                sourceTargetKind: rec.targetKind,
                sourceTargetId: rec.targetId,
                sourceProjectId: rec.projectId ?? null,
                payload: { label: rec.label, subtitle: rec.subtitle ?? '', targetKind: rec.targetKind }
              });
            }}
          />
        ) : null}

        {/* Collapsible AI Assist Drawer (Preview & Explicit Approval) */}
        {!presentationMode && aiAssistOpen ? (
          <BoardAiAssistPanel
            boardName={boardName}
            selectedItems={selectedItems}
            allItems={canvasItems}
            canEdit={canEdit}
            onClose={() => setAiAssistOpen(false)}
            onCreateProposedTask={onConvertTodoToTask}
            onApplyCards={async (cards: BoardAiProposedCard[]) => {
              const placed: Box[] = [];
              for (const card of cards) {
                const at = placeFor(card.kind, placed, card.width);
                placed.push(at);
                await spawnItem(card.kind, at.x, at.y, {
                  width: card.width,
                  payload: card.payload
                });
              }
            }}
          />
        ) : null}

        {/* Collapsible Unsorted Drawer */}
        {!presentationMode && unsortedOpen ? (
          <aside
            data-testid="board-unsorted-drawer"
            aria-label="Set aside"
            className="cw-board-drawer"
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <strong style={{ fontSize: '13.5px' }}>Set aside ({unsortedItems.length})</strong>
              <Button variant="ghost" aria-label="Close" onClick={() => setUnsortedOpen(false)}><CloseIcon size={14} /></Button>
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
                <Input
                  type="text"
                  value={unsortedQuickText}
                  onChange={(e) => setUnsortedQuickText(e.target.value)}
                  aria-label="A thought or a link" placeholder="A thought or a link"
                  style={{ flex: 1, fontSize: '12px' }}
                />
                <Button type="submit" variant="primary">Add</Button>
              </form>
            ) : null}
            {unsortedItems.length === 0 ? (
              <p style={{ margin: 0, fontSize: '12px', color: 'var(--cw-text-muted)' }}>
                Things you want to keep, but not on the Board yet.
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
                        variant="secondary"
                        onClick={() => {
                          const { x, y } = placeFor(u.kind, [], u.width);
                          setItems((prev) => prev.map((i) => (i.id === u.id ? { ...i, inUnsorted: false, x, y } : i)));
                          void onUpdateItem(workspace.board.id, u.id, { inUnsorted: false, x, y });
                        }}
                      >
                        Put on the Board
                      </Button>
                      <Button
                        variant="ghost"
                        danger
                        onClick={() => setRemovingUnsortedItem({ id: u.id, label: String(u.payload.title ?? u.payload.label ?? 'item') })}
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
            aria-label="Comments"
            className="cw-board-drawer"
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <strong style={{ fontSize: '13.5px' }}>Comments ({workspace.comments.length})</strong>
              <Button variant="ghost" aria-label="Close" onClick={() => setCommentsOpen(false)}><CloseIcon size={14} /></Button>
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
                <Input.TextArea
                  rows={2}
                  value={commentText}
                  onChange={(e) => setCommentText(e.target.value)}
                  placeholder={replyToId ? 'Write a reply…' : 'Add comment or @mention…'}
                  style={{ fontSize: '12px' }}
                />
                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '6px' }}>
                  {replyToId ? <Button variant="ghost" onClick={() => setReplyToId(null)}>Cancel reply</Button> : null}
                  <Button type="submit" variant="primary">Post</Button>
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
                        <AntButton type="primary" key={emoji} disabled={!canComment} onClick={() => void onToggleCommentReaction(workspace.board.id, c.id, emoji)}>
                          {emoji} {count > 0 ? count : ''}
                        </AntButton>
                      );
                    })}
                    {canComment ? (
                      <AntButton type="text" onClick={() => setReplyToId(c.id)} style={{ marginLeft: 'auto' }}>
                        Reply
                      </AntButton>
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
              <Button variant="ghost" onClick={() => { setContextMenu(null); void handleDuplicateSelected(); }}>Duplicate</Button>
              <Button variant="ghost" onClick={() => { setContextMenu(null); void handleLayerChange('front'); }}>Bring to the front</Button>
              <Button variant="ghost" onClick={() => { setContextMenu(null); void handleLayerChange('back'); }}>Send to the back</Button>
              <Button variant="ghost" onClick={() => { setContextMenu(null); setMoveBoardOpen(true); }}>Move to another Board…</Button>
              <Button variant="secondary" danger onClick={() => { setContextMenu(null); setConfirmRemoveSelection(true); }}>Remove from Board</Button>
            </>
          ) : canEdit ? (
            <>
              <Button variant="ghost" onClick={() => { const m = contextMenu; setContextMenu(null); void spawnItem('note', m.canvasX, m.canvasY); }}>Add a Note here</Button>
              <Button variant="ghost" onClick={() => { const m = contextMenu; setContextMenu(null); void spawnItem('sticky_note', m.canvasX, m.canvasY); }}>Add a coloured note here</Button>
              <Button variant="ghost" onClick={() => { const m = contextMenu; setContextMenu(null); void spawnItem('column', m.canvasX, m.canvasY); }}>Add a Section here</Button>
              <Button variant="ghost" onClick={() => { const m = contextMenu; setContextMenu(null); void spawnItem('nested_board', m.canvasX, m.canvasY); }}>Add a Board inside here</Button>
              <Button variant="ghost" onClick={() => { setContextMenu(null); fitToContent(); }}>Show everything</Button>
            </>
          ) : null}
        </div>
      ) : null}

      {/* Share Modal */}
      <Dialog open={shareOpen} title="Share Board" description="A Board is private until you share it. Sharing gives access to this Board only, never to a Project or its files." onClose={() => setShareOpen(false)}>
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
              <Select
                value={shareAccountId}
                onChange={(value: string) => setShareAccountId(value)}
                style={{ minWidth: 120, flex: 1 }}
              >
                <Select.Option value="">Select organisation member…</Select.Option>
                {orgMembers.map((m) => (
                  <Select.Option key={m.accountId} value={m.accountId}>{m.displayName} ({m.email})</Select.Option>
                ))}
              </Select>
              <Select
                value={shareLevel}
                onChange={(value: string) => setShareLevel(value as BoardShareAccessLevel)}
                style={{ minWidth: 120 }}
              >
                <Select.Option value="view">View</Select.Option>
                <Select.Option value="comment">Comment</Select.Option>
                <Select.Option value="edit">Edit</Select.Option>
              </Select>
              <Button type="submit" variant="primary">Share</Button>
            </form>
          ) : null}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            {workspace.shares.length === 0 ? (
              <div style={{ fontSize: '12.5px', color: 'var(--cw-text-muted)' }}>Private. Only you can open this Board.</div>
            ) : (
              workspace.shares.map((s) => (
                <div key={s.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '6px 8px', borderRadius: '6px', background: 'var(--cw-bg-subtle)' }}>
                  <div>
                    <div style={{ fontSize: '13px', fontWeight: 500 }}>{s.displayName}</div>
                    <div style={{ fontSize: '11px', color: 'var(--cw-text-muted)' }}>{s.email} · {s.accessLevel}</div>
                  </div>
                  {isOwner && !isRestricted ? (
                    <Button variant="ghost" danger onClick={() => setRevokingShare({ accountId: s.accountId, displayName: s.displayName })}>Revoke</Button>
                  ) : null}
                </div>
              ))
            )}
          </div>
        </div>
      </Dialog>

      {cwosPickerOpen && onBrowseCwosRecords ? (
        <RecordPicker browse={onBrowseCwosRecords} onClose={() => setCwosPickerOpen(false)} onAdd={async (records) => {
          const added: Box[] = [];
          for (const record of records) {
            const at = placeFor('cwos_record', added);
            added.push(at);
            await spawnItem('cwos_record', at.x, at.y, {
              sourceTargetKind: record.targetKind, sourceTargetId: record.targetId, sourceProjectId: record.projectId, payload: { label: record.label, targetKind: record.targetKind }
            });
          }
          setCwosPickerOpen(false);
        }} />
      ) : null}

      <Dialog open={exportOpen} title="Save a copy or print" description="The copy is saved on your computer. The Board stays as it is." onClose={() => setExportOpen(false)}>
        <div data-testid="board-export-menu" className="cw-board-copies">
          <Button variant="secondary" onClick={() => { setExportOpen(false); handleExportPng(); }}>Picture (.png)</Button>
          <Button variant="secondary" onClick={() => { setExportOpen(false); window.setTimeout(() => window.print(), 300); }}>Print, or save as PDF</Button>
          <Button variant="secondary" onClick={() => saveCopy('doc', 'application/msword', exportBoardToWordHtml)}>Word (.doc)</Button>
          <Button variant="secondary" onClick={() => saveCopy('txt', 'text/plain', exportBoardToPlainText)}>Plain text (.txt)</Button>
          <Button variant="secondary" onClick={() => saveCopy('md', 'text/markdown', exportBoardToMarkdown)}>Markdown (.md)</Button>
        </div>
      </Dialog>

      {/* Save as Template Modal */}
      <Dialog open={templateSaveOpen} title="Save Board as Template" description="Files and records are left out of the template." onClose={() => setTemplateSaveOpen(false)}>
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
          <Input type="text" value={tplName} onChange={(e) => setTplName(e.target.value)} placeholder="Template name" required  />
          <Input type="text" value={tplCategory} onChange={(e) => setTplCategory(e.target.value)} placeholder="Category (e.g. Architecture, Interiors)"  />
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
            <Button variant="ghost" onClick={() => setTemplateSaveOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary">Save Template</Button>
          </div>
        </form>
      </Dialog>

      {/* Move Selected Items to Another Board */}
      <Dialog open={moveBoardOpen} title="Move to another Board" onClose={() => setMoveBoardOpen(false)}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
          {allBoards
            .filter((b) => b.id !== workspace.board.id)
            .map((b) => (
              <Button
                key={b.id}
                variant="secondary"
                onClick={() => {
                  const ids = [...selectedIds];
                  setItems((prev) => prev.filter((i) => !ids.includes(i.id)));
                  setSelectedIds([]);
                  setMoveBoardOpen(false);
                  void onMoveItemsToBoard(workspace.board.id, b.id, ids).then(() =>
                    showToast(`Moved ${ids.length} ${ids.length === 1 ? 'item' : 'items'} to ${b.name}`)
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
            <Input
              type="text"
              readOnly={!canEdit}
              value={String(itemById.get(expandedDoc.id)?.payload.title ?? '')}
              onChange={(e) => handleUpdatePayload(expandedDoc.id, { title: e.target.value })}
              style={{ fontSize: '16px', fontWeight: 600 }}
            />
            <Input.TextArea
              rows={14}
              readOnly={!canEdit}
              value={String(itemById.get(expandedDoc.id)?.payload.content ?? '')}
              onChange={(e) => handleUpdatePayload(expandedDoc.id, { content: e.target.value })}
              style={{ fontSize: '13.5px', lineHeight: 1.6 }}
            />
          </div>
        ) : null}
      </Dialog>

      <ConfirmDialog
        open={confirmRemoveSelection}
        title={selectedConnectorId ? 'Remove connection?' : selectedIds.length === 1 ? 'Remove item from Board?' : `Remove ${selectedIds.length} items from Board?`}
        consequence="Removed elements are taken off this Board. Original linked records and files in your storage will remain untouched."
        confirmLabel="Confirm"
        destructive
        onCancel={() => setConfirmRemoveSelection(false)}
        onConfirm={async () => {
          await handleDeleteSelected();
          setConfirmRemoveSelection(false);
        }}
      />

      <ConfirmDialog
        open={Boolean(revokingShare)}
        title={revokingShare ? `Remove Board access for “${revokingShare.displayName}”?` : 'Remove Board access?'}
        consequence="This person will no longer be able to open this Board."
        confirmLabel="Confirm"
        destructive
        onCancel={() => setRevokingShare(null)}
        onConfirm={async () => {
          if (!revokingShare) return;
          const target = revokingShare;
          await onRemoveShare(workspace.board.id, target.accountId);
          setRevokingShare(null);
        }}
      />

      <ConfirmDialog
        open={Boolean(removingUnsortedItem)}
        title={removingUnsortedItem ? `Remove “${removingUnsortedItem.label}” from Board?` : 'Remove item from Board?'}
        consequence="This item will be removed from this Board. Original records and files will remain untouched."
        confirmLabel="Confirm"
        destructive
        onCancel={() => setRemovingUnsortedItem(null)}
        onConfirm={async () => {
          if (!removingUnsortedItem) return;
          const target = removingUnsortedItem;
          setItems((prev) => prev.filter((i) => i.id !== target.id));
          await onDeleteItem(workspace.board.id, target.id);
          setRemovingUnsortedItem(null);
        }}
      />
    </div>
  );
};
