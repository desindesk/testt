import { PageHead, TrashButton } from '../components/PageHead';
import { useProvideHeaderSearch } from '../shell/headerSearch';
import { useWorkspaceShortcut, workspaceShortcutLabel } from '../components/workspaceShortcuts';
import React, { useMemo, useRef, useState } from 'react';
import {
  BoardSummaryItem,
  BoardTemplateDefinition,
  moveItem,
  VisualBoardMeta
} from '@cwos/domain';
import { MoveHandle } from '../components/CustomPanels';
import { useItemDrag } from '../components/useItemDrag';
import { Button } from '../components/Button';
import { ListStatus, type ListLoadState } from '../components/Loading';
import { ConfirmDialog, ContextMenu, Dialog, isEditableContextTarget, PopoverMenu, triggerUniversalRefresh } from '../components/Overlays';
import { showToast } from '../components/Toast';
import { ArrowLeft, BoardsIcon, DeleteIcon, LockIcon, MeetingsIcon } from '../components/Icons';
import { changedWords } from '../components/dateTime';
import { BoardPicture } from './BoardPicture';
import { ContextualState } from '../components/StructureAndForms';
import { Input } from 'antd';
import { usePinItem } from '../components/PinRecords';

export interface VisualBoardSearchHit {
  boardId: string;
  boardName: string;
  itemId: string | null;
  kind: string;
  title: string;
  snippet: string;
}

export interface VisualBoardsHomeProps {
  loadState?: ListLoadState;
  onReload?: () => void;
  boards: VisualBoardMeta[];
  trashedBoards?: BoardSummaryItem[];
  templates: BoardTemplateDefinition[];
  isRestricted: boolean;
  onOpenBoard: (boardId: string, focusItemId?: string | null) => void;
  onCreateBlankBoard: (name: string, description: string) => Promise<void>;
  onInstantiateTemplate: (templateId: string, name?: string) => Promise<void>;
  onDuplicateBoard: (boardId: string) => Promise<void>;
  onDeleteBoard: (boardId: string) => Promise<void>;
  onRestoreBoard?: (boardId: string) => Promise<void>;
  onLoadTrashedBoards?: () => Promise<BoardSummaryItem[]>;
  onSearchBoards?: (q: string) => Promise<VisualBoardSearchHit[]>;
  /** Saves the order of the person's own top-level Boards. Shared Boards keep their owner's order. */
  onReorderBoards?: (boardIds: string[]) => Promise<void>;
}

export const VisualBoardsHome: React.FC<VisualBoardsHomeProps> = ({
  loadState = 'ready',
  onReload,
  boards,
  templates,
  isRestricted,
  onOpenBoard,
  onCreateBlankBoard,
  onInstantiateTemplate,
  onDuplicateBoard,
  onDeleteBoard,
  onRestoreBoard,
  onLoadTrashedBoards,
  onSearchBoards,
  onReorderBoards
}) => {
  const pinItem = usePinItem();
  const [newOpen, setNewOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [templatesOpen, setTemplatesOpen] = useState(false);
  const [templateCat, setTemplateCat] = useState<string>('All');
  const [trashOpen, setTrashOpen] = useState(false);
  const [trashed, setTrashed] = useState<BoardSummaryItem[]>([]);
  const [query, setQuery] = useState('');
  const [searchHits, setSearchHits] = useState<VisualBoardSearchHit[] | null>(null);
  const [creating, setCreating] = useState(false);
  const [deletingBoard, setDeletingBoard] = useState<VisualBoardMeta | null>(null);
  const openNewBoard = () => setNewOpen(true);
  useWorkspaceShortcut('createBoard', !isRestricted && !newOpen && !trashOpen && !templatesOpen, openNewBoard);

  const [order, setOrder] = useState<{ basis: VisualBoardMeta[]; ids: string[] } | null>(null);
  const [reorderError, setReorderError] = useState<string | null>(null);
  const rootBoards = useMemo(() => {
    const roots = boards.filter((b) => !b.parentBoardId);
    // A local order applies only to the list it was made from, so a refresh always wins.
    if (!order || order.basis !== boards) return roots;
    const rank = new Map(order.ids.map((id, index) => [id, index]));
    const own = roots.filter((b) => rank.has(b.id)).sort((a, b) => rank.get(a.id)! - rank.get(b.id)!);
    let next = 0;
    return roots.map((b) => (rank.has(b.id) ? own[next++]! : b));
  }, [boards, order]);
  const ownRootIds = rootBoards.filter((b) => b.accessLevel === 'owner').map((b) => b.id);
  const canReorder = Boolean(onReorderBoards) && !isRestricted && searchHitsIsEmpty(query) && ownRootIds.length > 1;
  const drag = useItemDrag<string>();
  const reorder = (id: string, to: number) => {
    const from = ownRootIds.indexOf(id);
    if (from < 0 || to < 0 || to >= ownRootIds.length || from === to) return;
    const ids = moveItem(ownRootIds, from, to);
    const previous = order;
    setOrder({ basis: boards, ids });
    setReorderError(null);
    void onReorderBoards!(ids).catch(() => {
      setOrder(previous);
      setReorderError('The new Board order could not be saved. Try again.');
    });
  };
  const childrenByParent = useMemo(() => {
    const map = new Map<string, VisualBoardMeta[]>();
    for (const b of boards) {
      if (b.parentBoardId) {
        const list = map.get(b.parentBoardId) ?? [];
        list.push(b);
        map.set(b.parentBoardId, list);
      }
    }
    return map;
  }, [boards]);

  const templateCategories = useMemo(
    () => ['All', ...Array.from(new Set(templates.map((t) => t.category)))],
    [templates]
  );

  const visibleTemplates = useMemo(
    () => (templateCat === 'All' ? templates : templates.filter((t) => t.category === templateCat)),
    [templates, templateCat]
  );

  const wanted = useRef('');
  const runSearch = async (value: string) => {
    setQuery(value);
    wanted.current = value;
    if (!value.trim()) {
      setSearchHits(null);
      return;
    }
    if (onSearchBoards) {
      const hits = await onSearchBoards(value.trim()).catch(() => null);
      // An answer to an older text is of no use.
      if (hits && wanted.current === value) setSearchHits(hits);
    }
  };

  useProvideHeaderSearch({ label: 'Search Boards', testId: 'boards-search', value: query, onChange: (next) => void runSearch(next) });

  const [workspaceMenu, setWorkspaceMenu] = useState<{ x: number; y: number } | null>(null);
  const [boardCardMenu, setBoardCardMenu] = useState<{ board: VisualBoardMeta; x: number; y: number } | null>(null);

  const boardMenuItems = (b: VisualBoardMeta, subBoards: VisualBoardMeta[]) => [
    { id: 'open', label: 'Open', onSelect: () => onOpenBoard(b.id) },
    ...(isRestricted ? [] : pinItem({ kind: 'board', id: b.id, projectId: null, label: b.name })),
    ...subBoards.map((sb) => ({ id: sb.id, label: `Open ${sb.name}`, icon: <BoardsIcon size={14} />, onSelect: () => onOpenBoard(sb.id) })),
    ...(!isRestricted && b.accessLevel === 'owner' ? [
      { id: 'duplicate', label: 'Duplicate', onSelect: () => void onDuplicateBoard(b.id) },
      { id: 'trash', label: 'Move to Trash', danger: true, icon: <DeleteIcon size={14} />, deleteShortcut: true, onSelect: () => setDeletingBoard(b) }
    ] : [])
  ];

  if (trashOpen) {
    return (
      <section data-testid="boards-trash-page" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-3)', flex: 1 }}>
        <PageHead
          title={
            <span className="cw-trash-heading">
              <DeleteIcon size={20} />
              <span>Boards Trash</span>
              <span className="cw-section-badge">{trashed.length}</span>
            </span>
          }
          note="Deleted Boards remain in Trash for 30 days before permanent deletion."
          tools={
            <Button variant="secondary" onClick={() => setTrashOpen(false)}>
              <ArrowLeft size={14} /> Boards
            </Button>
          }
        />
        {trashed.length === 0 ? (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 8, padding: '48px 16px', color: 'var(--cw-text-secondary)' }}>
            <DeleteIcon size={24} />
            <span style={{ fontSize: 14, fontWeight: 500 }}>Trash is empty</span>
          </div>
        ) : (
          <div className="cw-person-list" role="list" aria-label="Deleted Boards">
            {trashed.map((tb) => (
              <div key={tb.id} role="listitem" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 14px', borderBottom: '1px solid var(--cw-border-subtle)' }}>
                <span style={{ fontSize: '13.5px', fontWeight: 500 }}>{tb.name}</span>
                {onRestoreBoard ? (
                  <Button
                    variant="secondary"
                    onClick={() => {
                      void onRestoreBoard(tb.id).then(() => setTrashed((prev) => prev.filter((x) => x.id !== tb.id)));
                    }}
                  >
                    Restore
                  </Button>
                ) : null}
              </div>
            ))}
          </div>
        )}
      </section>
    );
  }

  return (
    <section
      data-testid="visual-boards-home"
      style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-3)', flex: 1 }}
      onContextMenu={(e) => {
        if (isEditableContextTarget(e.target)) return;
        if (e.target instanceof Element && e.target.closest('button, a, [role="listitem"], [data-row]')) return;
        if (isRestricted) return;
        e.preventDefault();
        setWorkspaceMenu({ x: e.clientX, y: e.clientY });
      }}
    >
      <PageHead title="Boards" about="boards"
        tools={!isRestricted ? (
          <Button variant="primary" data-testid="boards-new-btn" title={workspaceShortcutLabel('createBoard')} onClick={openNewBoard}>
            + New Board
          </Button>
        ) : null}
        secondaryTools={(!isRestricted || onLoadTrashedBoards) ? (
          <>
            {!isRestricted ? (
              <Button variant="secondary" data-testid="boards-templates-btn" onClick={() => setTemplatesOpen(true)}>
                Templates
              </Button>
            ) : null}
            {onLoadTrashedBoards ? <TrashButton onClick={() => { setTrashOpen(true); void onLoadTrashedBoards().then(setTrashed); }} /> : null}
          </>
        ) : null} />

      {/* Live Search Results */}
      {searchHits !== null ? (
        <section data-testid="boards-search-results" aria-label="Boards found" className="cw-list-part">
          <p role="status" className="cw-note">{searchHits.length ? `${searchHits.length} found` : `Nothing found for “${query.trim()}”.`}</p>
          {searchHits.length ? (
            <div className="cw-person-list">
              {searchHits.map((hit, idx) => (
                <button key={`${hit.boardId}:${hit.itemId ?? idx}`} type="button" className="cw-person-row" onClick={() => onOpenBoard(hit.boardId, hit.itemId)}>
                  <span className="cw-person-text"><strong>{hit.title}</strong><span>{hit.boardName}{hit.snippet ? `: ${hit.snippet}` : ''}</span></span>
                </button>
              ))}
            </div>
          ) : null}
        </section>
      ) : null}

      {reorderError ? <div role="alert" style={{ fontSize: '13px', color: 'var(--cw-danger)' }}>{reorderError}</div> : null}

      {/* Boards Grid. What was found stands in its place. */}
      {searchHits !== null ? null : boards.length === 0 && loadState !== 'ready' ? (
        <ListStatus state={loadState} label="Boards" columns={3} rowHeight={120} onRetry={onReload} />
      ) : boards.length === 0 ? (
        <ContextualState
          kind="empty"
          title="No Boards yet"
          message="A Board holds pictures, notes and links to your work, for example a mood board or a site study."
          action={
            !isRestricted ? (
              <Button variant="primary" onClick={() => setNewOpen(true)}>New Board</Button>
            ) : undefined
          }
        />
      ) : (
        <div
          data-testid="visual-boards-grid"
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 240px), 1fr))',
            gap: '14px'
          }}
        >
          {(rootBoards.length > 0 ? rootBoards : boards).map((b) => {
            const subBoards = childrenByParent.get(b.id) ?? [];
            const movable = canReorder && b.accessLevel === 'owner' && !b.parentBoardId;
            return (
              <div
                key={b.id}
                className="cw-board-card"
                data-testid={`visual-board-card-${b.id}`}
                onContextMenu={(event) => {
                  if (isEditableContextTarget(event.target)) return;
                  event.preventDefault();
                  event.stopPropagation();
                  setWorkspaceMenu(null);
                  setBoardCardMenu({ board: b, x: event.clientX, y: event.clientY });
                }}
                {...(movable ? drag.target(b.id, (dragged) => (dragged[0] !== b.id ? 'move' : null), (dragged) => reorder(dragged[0]!, ownRootIds.indexOf(b.id))) : {})}
              >
                {/* The whole card opens the Board. The other controls lie above this button. */}
                <button type="button" className="cw-board-card-open" onClick={() => onOpenBoard(b.id)} aria-label={`Open ${b.name}`} />
                <BoardPicture preview={b.preview} />
                {movable ? <MoveHandle label={b.name} drag={drag.source(true, () => [b.id])} onMove={(delta) => reorder(b.id, ownRootIds.indexOf(b.id) + delta)} /> : null}
                <div className="cw-board-card-text">
                  <div>
                    <strong>{b.name}</strong>
                    <span className="cw-board-card-who">{b.accessLevel === 'owner' && b.sharingMode === 'private' ? <><LockIcon size={12} /> Private</>
                      : <><MeetingsIcon size={12} /> <span>{b.accessLevel === 'owner' ? 'Shared by you' : b.sharedBy ? `Shared by ${b.sharedBy}` : 'Shared with you'}</span></>}</span>
                    <span>{[`${b.itemCount ?? 0} ${b.itemCount === 1 ? 'item' : 'items'}`, subBoards.length ? `${subBoards.length} ${subBoards.length === 1 ? 'Board' : 'Boards'} inside` : '', changedWords(b.updatedAt)].filter(Boolean).join(' · ')}</span>
                    {b.description ? <span className="cw-board-card-note">{b.description}</span> : null}
                  </div>
                  <PopoverMenu triggerLabel="⋯" inRow ariaLabel={`Actions for ${b.name}`} items={boardMenuItems(b, subBoards)} />
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* New Blank Board Dialog */}
      <Dialog open={newOpen} title="New Board" onClose={() => setNewOpen(false)}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!newName.trim() || creating) return;
            setCreating(true);
            void onCreateBlankBoard(newName.trim(), newDesc.trim()).finally(() => {
              setCreating(false);
              setNewName('');
              setNewDesc('');
              setNewOpen(false);
            });
          }}
          style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}
        >
          <label className="cw-field"><span>Name</span><Input required autoFocus aria-label="Board name" value={newName} onChange={(e) => setNewName(e.target.value)} /></label>
          <label className="cw-field"><span>Description, if you like</span><Input.TextArea rows={2} aria-label="Description" value={newDesc} onChange={(e) => setNewDesc(e.target.value)} /></label>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
            <Button variant="ghost" onClick={() => setNewOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary" disabled={creating}>Create Board</Button>
          </div>
        </form>
      </Dialog>

      {/* Reusable Templates Gallery Dialog */}
      <Dialog
        open={templatesOpen}
        width={720}
        title="Start from a template"
        onClose={() => setTemplatesOpen(false)}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
            {templateCategories.map((cat) => (
              <Button key={cat} aria-pressed={templateCat === cat} variant={templateCat === cat ? 'secondary' : 'ghost'} onClick={() => setTemplateCat(cat)}>
                {cat}
              </Button>
            ))}
          </div>
          <div className="cw-template-grid">
            {visibleTemplates.map((tpl) => (
              <button key={tpl.id} type="button" className="cw-template" data-testid={`board-template-${tpl.id}`} onClick={() => { setTemplatesOpen(false); void onInstantiateTemplate(tpl.id, tpl.name); }}>
                <BoardPicture preview={tpl.items.map((item) => ({ kind: item.kind, x: item.x, y: item.y, width: item.width, height: item.height ?? 120, color: null }))} />
                <strong>{tpl.name}</strong>
                <span>{tpl.isCustom ? 'Made by you. ' : ''}{tpl.description}</span>
              </button>
            ))}
          </div>
        </div>
      </Dialog>

      <ConfirmDialog
        open={deletingBoard !== null}
        title={deletingBoard ? `Move “${deletingBoard.name}” to Trash?` : 'Move Board to Trash?'}
        consequence="This Board will remain in Trash for 30 days before permanent deletion. Linked records and files in your storage will remain untouched."
        confirmLabel="Confirm"
        destructive
        onCancel={() => setDeletingBoard(null)}
        onConfirm={async () => {
          if (!deletingBoard) return;
          const board = deletingBoard;
          try {
            await onDeleteBoard(board.id);
            setDeletingBoard(null);
            showToast(`${board.name} moved to Trash`, onRestoreBoard ? () => onRestoreBoard(board.id) : undefined);
          } catch {
            showToast('The Board could not be moved to Trash. Try again.');
          }
        }}
      />
      <ContextMenu
        open={Boolean(boardCardMenu)}
        x={boardCardMenu?.x ?? 0}
        y={boardCardMenu?.y ?? 0}
        ariaLabel={boardCardMenu ? `Actions for ${boardCardMenu.board.name}` : 'Board actions'}
        onClose={() => setBoardCardMenu(null)}
        items={boardCardMenu ? boardMenuItems(boardCardMenu.board, childrenByParent.get(boardCardMenu.board.id) ?? []) : []}
      />
      <ContextMenu
        open={Boolean(workspaceMenu)}
        x={workspaceMenu?.x ?? 0}
        y={workspaceMenu?.y ?? 0}
        ariaLabel="Boards workspace actions"
        onClose={() => setWorkspaceMenu(null)}
        items={[
          ...(!isRestricted ? [
            { id: 'boards-ctx-new', group: 'create', label: 'New Board', onSelect: () => { setWorkspaceMenu(null); openNewBoard(); } },
            { id: 'boards-ctx-templates', group: 'create', label: 'Templates', onSelect: () => { setWorkspaceMenu(null); setTemplatesOpen(true); } }
          ] : []),
          ...(onLoadTrashedBoards ? [{ id: 'boards-ctx-trash', group: 'manage', label: 'Trash', onSelect: () => { setWorkspaceMenu(null); setTrashOpen(true); void onLoadTrashedBoards().then(setTrashed); } }] : []),
          { id: 'boards-ctx-refresh', group: 'refresh', label: 'Refresh', hint: 'F5', onSelect: () => { setWorkspaceMenu(null); triggerUniversalRefresh(); } }
        ]}
      />
    </section>
  );
};

const searchHitsIsEmpty = (query: string) => query.trim() === '';
