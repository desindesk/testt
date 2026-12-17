import { useWorkspaceShortcut, workspaceShortcutLabel } from '../components/workspaceShortcuts';
import React, { useMemo, useState } from 'react';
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
import { Dialog } from '../components/Overlays';
import { ContextualState } from '../components/StructureAndForms';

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

  const runSearch = async (value: string) => {
    setQuery(value);
    if (!value.trim()) {
      setSearchHits(null);
      return;
    }
    if (onSearchBoards) {
      const hits = await onSearchBoards(value.trim());
      setSearchHits(hits);
    }
  };

  return (
    <section data-testid="visual-boards-home" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-4)' }}>
      {/* Header */}
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '10px' }}>
        <div>
          <h1 style={{ margin: 0, fontSize: '20px', fontWeight: 600 }}>Boards</h1>
          <p style={{ margin: '2px 0 0', fontSize: '13px', color: 'var(--cw-text-secondary)' }}>
            Freeform visual workspaces for architectural concepts, moodboards, drawings, tables, and project studies.
          </p>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px' }}>
          <input
            type="search"
            aria-label="Search Boards and cards"
            placeholder="Search boards & cards…"
            value={query}
            onChange={(e) => void runSearch(e.target.value)}
            style={{
              width: '210px',
              padding: '6px 10px',
              borderRadius: '6px',
              border: '1px solid var(--cw-border-subtle)',
              background: 'var(--cw-bg-surface)',
              fontSize: '13px'
            }}
          />
          {!isRestricted ? (
            <>
              <Button size="sm" variant="secondary" data-testid="boards-templates-btn" onClick={() => setTemplatesOpen(true)}>
                Templates ({templates.length})
              </Button>
              <Button size="sm" variant="primary" data-testid="boards-new-btn" title={workspaceShortcutLabel('createBoard')} onClick={openNewBoard}>
                + New Board
              </Button>
            </>
          ) : null}
          {onLoadTrashedBoards ? (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                setTrashOpen(true);
                void onLoadTrashedBoards().then(setTrashed);
              }}
            >
              Trash
            </Button>
          ) : null}
        </div>
      </div>

      {/* Live Search Results */}
      {searchHits !== null ? (
        <div
          data-testid="boards-search-results"
          style={{
            border: '1px solid var(--cw-border-subtle)',
            borderRadius: '10px',
            background: 'var(--cw-bg-surface)',
            padding: '12px',
            display: 'flex',
            flexDirection: 'column',
            gap: '6px'
          }}
        >
          <div style={{ fontSize: '12px', fontWeight: 600, color: 'var(--cw-text-secondary)' }}>
            Search Results ({searchHits.length})
          </div>
          {searchHits.length === 0 ? (
            <div style={{ fontSize: '13px', color: 'var(--cw-text-muted)' }}>No matching Boards or canvas items.</div>
          ) : (
            searchHits.map((hit, idx) => (
              <button
                key={`${hit.boardId}:${hit.itemId ?? idx}`}
                type="button"
                onClick={() => onOpenBoard(hit.boardId, hit.itemId)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  textAlign: 'left',
                  padding: '8px 10px',
                  borderRadius: '6px',
                  border: '1px solid var(--cw-border-subtle)',
                  background: 'var(--cw-bg-subtle)',
                  cursor: 'pointer',
                  font: 'inherit'
                }}
              >
                <div>
                  <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--cw-text-primary)' }}>{hit.title}</div>
                  <div style={{ fontSize: '11.5px', color: 'var(--cw-text-muted)' }}>
                    {hit.boardName} · {hit.kind.replace(/_/g, ' ')} — {hit.snippet}
                  </div>
                </div>
                <span style={{ fontSize: '12px', color: 'var(--cw-accent-text)' }}>Open →</span>
              </button>
            ))
          )}
        </div>
      ) : null}

      {reorderError ? <div role="alert" style={{ fontSize: '13px', color: 'var(--cw-danger)' }}>{reorderError}</div> : null}

      {/* Boards Grid */}
      {boards.length === 0 && loadState !== 'ready' ? (
        <ListStatus state={loadState} label="Boards" columns={3} rowHeight={120} onRetry={onReload} />
      ) : boards.length === 0 ? (
        <ContextualState
          kind="empty"
          title="Create your first Visual Board"
          message="Start with an open infinite canvas or pick an architecture, moodboard, material palette, or site analysis template."
          action={
            !isRestricted ? (
              <div style={{ display: 'flex', gap: '8px' }}>
                <Button size="sm" variant="primary" onClick={() => setNewOpen(true)}>
                  + New Blank Board
                </Button>
                <Button size="sm" variant="secondary" onClick={() => setTemplatesOpen(true)}>
                  Browse Templates
                </Button>
              </div>
            ) : undefined
          }
        />
      ) : (
        <div
          data-testid="visual-boards-grid"
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))',
            gap: '14px'
          }}
        >
          {(rootBoards.length > 0 ? rootBoards : boards).map((b) => {
            const subBoards = childrenByParent.get(b.id) ?? [];
            const movable = canReorder && b.accessLevel === 'owner' && !b.parentBoardId;
            return (
              <div
                key={b.id}
                data-testid={`visual-board-card-${b.id}`}
                {...(movable ? drag.target(b.id, (dragged) => (dragged[0] !== b.id ? 'move' : null), (dragged) => reorder(dragged[0]!, ownRootIds.indexOf(b.id))) : {})}
                style={{
                  border: '1px solid var(--cw-border-subtle)',
                  borderRadius: '10px',
                  background: 'var(--cw-bg-surface)',
                  overflow: 'hidden',
                  display: 'flex',
                  flexDirection: 'column',
                  boxShadow: 'var(--cw-shadow-sm)'
                }}
              >
                <div style={{ padding: '14px', display: 'flex', flexDirection: 'column', gap: '8px', flex: 1 }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px' }}>
                    {movable ? (
                      <MoveHandle label={b.name} drag={drag.source(true, () => [b.id])}
                        onMove={(delta) => reorder(b.id, ownRootIds.indexOf(b.id) + delta)} />
                    ) : null}
                    <span aria-hidden="true" style={{ width: '10px', height: '10px', flex: '0 0 auto', borderRadius: '50%', border: '1px solid var(--cw-border-subtle)', background: b.coverColor || 'var(--cw-bg-subtle)' }} />
                    <button
                      type="button"
                      onClick={() => onOpenBoard(b.id)}
                      style={{
                        border: 'none',
                        background: 'transparent',
                        padding: 0,
                        textAlign: 'left',
                        flex: 1,
                        minWidth: 0,
                        font: 'inherit',
                        fontSize: '15px',
                        fontWeight: 600,
                        color: 'var(--cw-text-primary)',
                        cursor: 'pointer'
                      }}
                    >
                      {b.name}
                    </button>
                    <span
                      style={{
                        fontSize: '10.5px',
                        padding: '2px 7px',
                        borderRadius: '99px',
                        background: b.sharingMode === 'shared' ? 'var(--cw-success-bg, #EDF8F2)' : 'var(--cw-bg-subtle)',
                        color: b.sharingMode === 'shared' ? 'var(--cw-success, #226C53)' : 'var(--cw-text-muted)',
                        fontWeight: 600
                      }}
                    >
                      {b.sharingMode === 'shared' ? 'Shared' : 'Private'}
                    </span>
                  </div>
                  {b.description ? (
                    <p style={{ margin: 0, fontSize: '12.5px', color: 'var(--cw-text-secondary)' }}>{b.description}</p>
                  ) : null}
                  <div style={{ fontSize: '11.5px', color: 'var(--cw-text-muted)' }}>
                    {b.itemCount ?? 0} {b.itemCount === 1 ? 'item' : 'items'}
                    {subBoards.length > 0 ? ` · ${subBoards.length} sub-board${subBoards.length === 1 ? '' : 's'}` : ''}
                  </div>
                  {subBoards.length > 0 ? (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px' }}>
                      {subBoards.slice(0, 4).map((sb) => (
                        <button
                          key={sb.id}
                          type="button"
                          onClick={() => onOpenBoard(sb.id)}
                          style={{
                            border: '1px solid var(--cw-border-subtle)',
                            borderRadius: '6px',
                            background: 'var(--cw-bg-subtle)',
                            color: 'var(--cw-text-secondary)',
                            fontSize: '11px',
                            padding: '2px 7px',
                            cursor: 'pointer'
                          }}
                        >
                          ▦ {sb.name}
                        </button>
                      ))}
                    </div>
                  ) : null}
                  <div style={{ display: 'flex', gap: '6px', marginTop: 'auto', paddingTop: '6px' }}>
                    <Button size="sm" variant="primary" onClick={() => onOpenBoard(b.id)}>Open</Button>
                    {!isRestricted && b.accessLevel === 'owner' ? (
                      <>
                        <Button size="sm" variant="ghost" onClick={() => void onDuplicateBoard(b.id)}>Duplicate</Button>
                        <Button size="sm" variant="ghost" onClick={() => void onDeleteBoard(b.id)}>Trash</Button>
                      </>
                    ) : null}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* New Blank Board Dialog */}
      <Dialog open={newOpen} title="New Visual Board" onClose={() => setNewOpen(false)}>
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
          <input
            type="text"
            required
            autoFocus
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="Board name (e.g. Harbor Pavilion Concept)"
            style={{ padding: '8px 10px', borderRadius: '6px', border: '1px solid var(--cw-border-subtle)', font: 'inherit' }}
          />
          <textarea
            rows={2}
            value={newDesc}
            onChange={(e) => setNewDesc(e.target.value)}
            placeholder="Optional description…"
            style={{ padding: '8px 10px', borderRadius: '6px', border: '1px solid var(--cw-border-subtle)', font: 'inherit' }}
          />
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
            <Button size="sm" variant="ghost" onClick={() => setNewOpen(false)}>Cancel</Button>
            <Button size="sm" type="submit" variant="primary" disabled={creating}>Create Board</Button>
          </div>
        </form>
      </Dialog>

      {/* Reusable Templates Gallery Dialog */}
      <Dialog
        open={templatesOpen}
        title="Board Templates"
        description="Start immediately with an architecture, interiors, strategy, or studio collaboration template."
        onClose={() => setTemplatesOpen(false)}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
            {templateCategories.map((cat) => (
              <Button key={cat} size="sm" variant={templateCat === cat ? 'primary' : 'secondary'} onClick={() => setTemplateCat(cat)}>
                {cat}
              </Button>
            ))}
          </div>
          <div style={{ maxHeight: '380px', overflowY: 'auto', display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: '10px' }}>
            {visibleTemplates.map((tpl) => (
              <div
                key={tpl.id}
                data-testid={`board-template-${tpl.id}`}
                style={{
                  border: '1px solid var(--cw-border-subtle)',
                  borderRadius: '8px',
                  padding: '12px',
                  background: 'var(--cw-bg-subtle)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '6px'
                }}
              >
                <div style={{ fontSize: '10.5px', fontWeight: 600, color: 'var(--cw-selection, #5046C8)', textTransform: 'uppercase' }}>
                  {tpl.isCustom ? 'Custom · ' : ''}{tpl.category}
                </div>
                <div style={{ fontSize: '13.5px', fontWeight: 600 }}>{tpl.name}</div>
                <div style={{ fontSize: '12px', color: 'var(--cw-text-secondary)', flex: 1 }}>{tpl.description}</div>
                <Button
                  size="sm"
                  variant="primary"
                  onClick={() => {
                    setTemplatesOpen(false);
                    void onInstantiateTemplate(tpl.id, tpl.name);
                  }}
                >
                  Use Template
                </Button>
              </div>
            ))}
          </div>
        </div>
      </Dialog>

      {/* Trash Dialog */}
      <Dialog open={trashOpen} title="Board Trash" onClose={() => setTrashOpen(false)}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          {trashed.length === 0 ? (
            <div style={{ fontSize: '13px', color: 'var(--cw-text-muted)' }}>No trashed Boards.</div>
          ) : (
            trashed.map((tb) => (
              <div key={tb.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '8px', borderRadius: '6px', border: '1px solid var(--cw-border-subtle)' }}>
                <span style={{ fontSize: '13px', fontWeight: 500 }}>{tb.name}</span>
                {onRestoreBoard ? (
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      void onRestoreBoard(tb.id).then(() => setTrashed((prev) => prev.filter((x) => x.id !== tb.id)));
                    }}
                  >
                    Restore
                  </Button>
                ) : null}
              </div>
            ))
          )}
        </div>
      </Dialog>
    </section>
  );
};

const searchHitsIsEmpty = (query: string) => query.trim() === '';
