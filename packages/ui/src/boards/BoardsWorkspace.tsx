import { anchorPanelEnd } from '../components/anchorPanel';
import { useWorkspaceShortcut, workspaceShortcutLabel } from '../components/workspaceShortcuts';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BOARD_BROWSE_CATEGORIES,
  BOARD_TASK_STATUS_VALUES,
  BOARD_WORK_SPACE_PROGRESS_VALUES,
  BoardLayout,
  BoardListSort,
  BoardPlacementItem,
  BoardSectionItem,
  BoardSummaryItem,
  isEligibleProgressTargetKind,
  sortBoards
} from '@cwos/domain';
import { Button } from '../components/Button';
import { formatDate } from '../components/dateTime';
import {
  ContactsOutlinedIcon, EditIcon, ExternalSquare, FileIcon, FileTextOutlinedIcon, FolderIcon, HelpIcon, MeetingsIcon,
  PictureIcon, ProfileIcon, ScheduleIcon, SectionIcon, TasksIcon
} from '../components/Icons';
import { Dialog, PopoverMenu } from '../components/Overlays';
import { ManageSectionsDialog } from '../components/ManageSectionsDialog';
import { SemanticBanner } from '../components/DesignSystemPrimitives';
import { SegmentedControl } from '../components/SegmentedControl';
import { ContextualState } from '../components/StructureAndForms';
import { Input, Checkbox, Button as AntButton, Select, Tag } from 'antd';

export interface BoardDetailsPayload {
  board: BoardSummaryItem;
  sections: BoardSectionItem[];
  placements: BoardPlacementItem[];
}

export interface BoardPickerItem {
  category: string;
  targetKind: string;
  targetId: string;
  projectId: string | null;
  label: string;
  subtitle: string;
  groupLabel: string;
}

export interface BoardsWorkspaceProps {
  isRestricted: boolean;
  /** Account + Org scope key for personal View preferences & untitled draft isolation */
  preferenceScopeKey?: string;
  boards: BoardSummaryItem[];
  trashedBoards?: BoardSummaryItem[];
  activeBoard: BoardDetailsPayload | null;
  availableProjects: Array<{ projectId: string; name: string }>;
  onSelectBoard: (boardId: string | null) => void | Promise<void>;
  onCreateBoard: (name: string, description: string) => Promise<BoardDetailsPayload>;
  onUpdateBoard: (
    boardId: string,
    patch: { name?: string; description?: string; layout?: BoardLayout; expectedRevision: number }
  ) => Promise<void>;
  onDuplicateBoard: (boardId: string) => Promise<void>;
  onDeleteBoard: (boardId: string) => Promise<void>;
  onRestoreBoard?: (boardId: string) => Promise<void>;
  onLoadTrashedBoards?: () => Promise<BoardSummaryItem[]>;
  onReorderBoards?: (boardIds: string[]) => Promise<void>;
  onCreateSection: (boardId: string, name: string) => Promise<void>;
  onUpdateSection: (
    boardId: string,
    sectionId: string,
    patch: { name?: string; isCollapsed?: boolean; sortOrder?: number }
  ) => Promise<void>;
  onReorderSections?: (boardId: string, sectionIds: string[]) => Promise<void>;
  onRemoveSection: (boardId: string, sectionId: string) => Promise<void>;
  onRestoreSection?: (
    boardId: string,
    snapshot: {
      name: string;
      sortOrder: number;
      isCollapsed: boolean;
      placements: Array<{
        targetKind: string;
        targetId: string;
        projectId?: string | null;
        labelSnapshot: string;
        sortOrder: number;
      }>;
    }
  ) => Promise<void>;
  onAddPlacement: (
    boardId: string,
    input: {
      sectionId: string | null;
      targetKind: string;
      targetId: string;
      projectId?: string | null;
      labelSnapshot: string;
    }
  ) => Promise<void>;
  onMovePlacement?: (
    boardId: string,
    placementId: string,
    targetSectionId: string | null,
    sortOrder: number
  ) => Promise<void>;
  onRemovePlacement: (boardId: string, placementId: string) => Promise<void>;
  onUpdatePlacementProgress?: (
    boardId: string,
    placement: BoardPlacementItem,
    nextValue: string
  ) => Promise<void>;
  onBrowsePickerItems?: (params: { category?: string; q?: string }) => Promise<BoardPickerItem[]>;
  onOpenProject?: (projectId: string) => void;
  onOpenSourceItem?: (placement: BoardPlacementItem) => void;
}

const TARGET_ICONS: Record<string, React.FC<{ size?: number }>> = {
  project: FolderIcon,
  work_space_file: FileIcon,
  work_space_folder: FolderIcon,
  project_document: FileTextOutlinedIcon,
  project_note: EditIcon,
  task: TasksIcon,
  schedule_event: ScheduleIcon,
  meeting: MeetingsIcon,
  project_library_item: PictureIcon,
  organisation_library_item: PictureIcon,
  member: ProfileIcon,
  team: MeetingsIcon,
  contact_person: ContactsOutlinedIcon,
  contact_company: ContactsOutlinedIcon
};

interface UndoBannerState {
  message: string;
  onUndo: () => Promise<void>;
}

export const BoardsWorkspace: React.FC<BoardsWorkspaceProps> = ({
  isRestricted,
  preferenceScopeKey = 'default',
  boards,
  trashedBoards: trashedProp,
  activeBoard,
  availableProjects,
  onSelectBoard,
  onCreateBoard,
  onUpdateBoard,
  onDuplicateBoard,
  onDeleteBoard,
  onRestoreBoard,
  onLoadTrashedBoards,
  onReorderBoards,
  onCreateSection,
  onUpdateSection,
  onReorderSections,
  onRemoveSection,
  onRestoreSection,
  onAddPlacement,
  onMovePlacement,
  onRemovePlacement,
  onUpdatePlacementProgress,
  onBrowsePickerItems,
  onOpenProject,
  onOpenSourceItem
}) => {
  const prefKey = `cwos_boards_view_pref_v1:${preferenceScopeKey}`;
  const draftKey = `cwos_boards_untitled_draft_v1:${preferenceScopeKey}`;

  // Personal persisted View preferences (§5)
  const [sortBy, setSortBy] = useState<BoardListSort>(() => {
    try {
      const raw = localStorage.getItem(prefKey);
      if (raw) return (JSON.parse(raw) as { sortBy?: BoardListSort }).sortBy ?? 'name_asc';
    } catch { /* ignore */ }
    return 'name_asc';
  });
  const [showDescription, setShowDescription] = useState<boolean>(() => {
    try {
      const raw = localStorage.getItem(prefKey);
      if (raw) return Boolean((JSON.parse(raw) as { showDescription?: boolean }).showDescription);
    } catch { /* ignore */ }
    return false;
  });
  const [showLastEdited, setShowLastEdited] = useState<boolean>(() => {
    try {
      const raw = localStorage.getItem(prefKey);
      if (raw) {
        const parsed = JSON.parse(raw) as { showLastEdited?: boolean };
        return parsed.showLastEdited ?? true;
      }
    } catch { /* ignore */ }
    return true;
  });

  useEffect(() => {
    try {
      localStorage.setItem(prefKey, JSON.stringify({ sortBy, showDescription, showLastEdited }));
    } catch { /* ignore */ }
  }, [prefKey, sortBy, showDescription, showLastEdited]);

  // Collection UI state
  const [viewMenuOpen, setViewMenuOpen] = useState(false);
  const [listOverflowOpen, setListOverflowOpen] = useState(false);
  const [trashMode, setTrashMode] = useState(false);
  const [trashedList, setTrashedList] = useState<BoardSummaryItem[]>(trashedProp ?? []);
  const [boardRowMenuId, setBoardRowMenuId] = useState<string | null>(null);
  const [renamingBoardId, setRenamingBoardId] = useState<string | null>(null);
  const [renameBoardDraft, setRenameBoardDraft] = useState('');
  const [dragBoardId, setDragBoardId] = useState<string | null>(null);

  // Direct inline New Board creation (§6)
  const [creatingInline, setCreatingInline] = useState(false);
  const [draftName, setDraftName] = useState('');
  const [draftDesc, setDraftDesc] = useState('');
  const creatingCommitRef = useRef(false);

  // Active Board inline editing (§7)
  const [editingBoardName, setEditingBoardName] = useState('');
  const [editingBoardDesc, setEditingBoardDesc] = useState('');
  useEffect(() => {
    if (activeBoard) {
      setEditingBoardName(activeBoard.board.name);
      setEditingBoardDesc(activeBoard.board.description);
    }
  }, [activeBoard?.board.id, activeBoard?.board.name, activeBoard?.board.description]);

  // Sections & cards state (§8, §17, §20)
  const [addingSection, setAddingSection] = useState(false);
  const [managingBoardSections, setManagingBoardSections] = useState(false);
  const [newSectionName, setNewSectionName] = useState('');
  const [renamingSectionId, setRenamingSectionId] = useState<string | null>(null);
  const [renameSectionDraft, setRenameSectionDraft] = useState('');
  const [sectionMenuId, setSectionMenuId] = useState<string | null>(null);
  const [cardMenuId, setCardMenuId] = useState<string | null>(null);
  const [savingProgressId, setSavingProgressId] = useState<string | null>(null);
  const [moveCardId, setMoveCardId] = useState<string | null>(null);
  const [dragCardId, setDragCardId] = useState<string | null>(null);
  const [dragSectionId, setDragSectionId] = useState<string | null>(null);
  const [dropTargetKey, setDropTargetKey] = useState<string | null>(null);

  // Feedback banners
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [undoBanner, setUndoBanner] = useState<UndoBannerState | null>(null);

  // Universal Add Items Picker (§10–14)
  const [pickerTargetSectionId, setPickerTargetSectionId] = useState<string | null | undefined>(undefined);
  const [pickerCategory, setPickerCategory] = useState<(typeof BOARD_BROWSE_CATEGORIES)[number] | null>(null);
  const [pickerSearch, setPickerSearch] = useState('');
  const [pickerItems, setPickerItems] = useState<BoardPickerItem[]>([]);
  const [pickerLoading, setPickerLoading] = useState(false);
  const [pickerError, setPickerError] = useState<string | null>(null);
  const [selectedPickerMap, setSelectedPickerMap] = useState<Map<string, BoardPickerItem>>(new Map());
  const [committingPicker, setCommittingPicker] = useState(false);

  const sortedBoards = useMemo(() => sortBoards(boards, sortBy), [boards, sortBy]);

  // Fetch picker items whenever category or search changes
  useEffect(() => {
    if (pickerTargetSectionId === undefined) return;
    if (!pickerCategory && !pickerSearch.trim()) {
      setPickerItems([]);
      setPickerError(null);
      return;
    }
    let cancelled = false;
    setPickerLoading(true);
    setPickerError(null);

    const run = async () => {
      try {
        if (onBrowsePickerItems) {
          const items = await onBrowsePickerItems({
            category: pickerCategory ?? undefined,
            q: pickerSearch.trim() || undefined
          });
          if (!cancelled) setPickerItems(items);
        } else if (pickerCategory === 'Projects' || pickerSearch.trim()) {
          const q = pickerSearch.trim().toLowerCase();
          const fallback = availableProjects
            .filter((p) => !q || p.name.toLowerCase().includes(q))
            .map((p) => ({
              category: 'Projects',
              targetKind: 'project',
              targetId: p.projectId,
              projectId: p.projectId,
              label: p.name,
              subtitle: 'Project',
              groupLabel: 'Active Projects'
            }));
          if (!cancelled) setPickerItems(fallback);
        } else {
          if (!cancelled) setPickerItems([]);
        }
      } catch (err) {
        if (!cancelled) {
          setPickerError(err instanceof Error ? err.message : 'Unable to retrieve records.');
        }
      } finally {
        if (!cancelled) setPickerLoading(false);
      }
    };
    void run();
    return () => {
      cancelled = true;
    };
  }, [pickerTargetSectionId, pickerCategory, pickerSearch, onBrowsePickerItems, availableProjects]);

  const openPickerFor = (sectionId: string | null) => {
    setErrorBanner(null);
    setPickerTargetSectionId(sectionId);
    setPickerCategory(null);
    setPickerSearch('');
    setPickerItems([]);
    setPickerError(null);
    setSelectedPickerMap(new Map());
  };

  const commitInlineNewBoard = async (andOpen: boolean) => {
    if (creatingCommitRef.current) return;
    const trimmed = draftName.trim();
    if (!trimmed) {
      if (draftDesc.trim()) {
        try {
          localStorage.setItem(draftKey, JSON.stringify({ description: draftDesc }));
        } catch { /* ignore */ }
      }
      setCreatingInline(false);
      return;
    }
    creatingCommitRef.current = true;
    try {
      const created = await onCreateBoard(trimmed, draftDesc.trim());
      try {
        localStorage.removeItem(draftKey);
      } catch { /* ignore */ }
      setCreatingInline(false);
      setDraftName('');
      setDraftDesc('');
      if (andOpen) {
        await onSelectBoard(created.board.id);
      }
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Unable to create Board');
    } finally {
      creatingCommitRef.current = false;
    }
  };

  const openNewBoard = () => {
    try {
      const raw = localStorage.getItem(draftKey);
      if (raw) {
        const draft = JSON.parse(raw) as { description?: string };
        setDraftDesc(draft.description ?? '');
      }
    } catch { /* optional draft */ }
    setCreatingInline(true);
  };
  useWorkspaceShortcut('createBoard', !isRestricted && !activeBoard && !creatingInline && !trashMode, openNewBoard);

  // ===========================================================================
  // 1. DIRECT INLINE NEW BOARD CREATION (§6 — no creation modal)
  // ===========================================================================
  if (creatingInline) {
    return (
      <section data-testid="new-board-inline-view" style={{ display: 'flex', flexDirection: 'column', gap: '14px', maxWidth: '680px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <Button
            variant="ghost"
            onClick={() => void commitInlineNewBoard(false)}
          >
            ← Back to Boards
          </Button>
        </div>
        <Input
          autoFocus
          data-testid="new-board-name-input"
          aria-label="Board name"
          placeholder="Untitled Board"
          value={draftName}
          onChange={(e) => setDraftName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              void commitInlineNewBoard(true);
            }
          }}
          onBlur={() => {
            if (draftName.trim()) {
              void commitInlineNewBoard(true);
            }
          }}
          style={{ fontSize: '22px', fontWeight: 600 }}
        />
        <Input.TextArea
          rows={2}
          aria-label="Board description"
          placeholder="Optional description…"
          value={draftDesc}
          onChange={(e) => setDraftDesc(e.target.value)}
          style={{ fontSize: '13px' }}
        />
        <p style={{ margin: 0, fontSize: '12px', color: 'var(--cw-text-secondary)' }}>
          Enter a name to save this private Board immediately. An untouched unnamed Board creates no list entry.
        </p>
      </section>
    );
  }

  // ===========================================================================
  // 2. ACTIVE BOARD WORKSPACE (§7–22)
  // ===========================================================================
  if (activeBoard) {
    const { board, sections, placements } = activeBoard;
    const unsectioned = placements.filter((p) => p.sectionId === null);

    const handleMoveCardTo = async (placementId: string, targetSectionId: string | null) => {
      setErrorBanner(null);
      setMoveCardId(null);
      setCardMenuId(null);
      const card = placements.find((p) => p.id === placementId);
      if (!card) return;
      if (card.sectionId === targetSectionId) return;

      const dup = placements.some(
        (p) =>
          p.id !== placementId &&
          p.sectionId === targetSectionId &&
          p.targetKind === card.targetKind &&
          p.targetId === card.targetId
      );
      if (dup) {
        setErrorBanner(
          targetSectionId
            ? 'This section already contains this item.'
            : 'This board area already contains this item.'
        );
        return;
      }
      try {
        const destCount = placements.filter((p) => p.sectionId === targetSectionId).length;
        if (onMovePlacement) {
          await onMovePlacement(board.id, placementId, targetSectionId, destCount);
        }
      } catch (err) {
        setErrorBanner(err instanceof Error ? err.message : 'Unable to move item');
      }
    };

    const handleRemoveCardWithUndo = async (p: BoardPlacementItem) => {
      setCardMenuId(null);
      setErrorBanner(null);
      try {
        await onRemovePlacement(board.id, p.id);
        setUndoBanner({
          message: `Removed "${p.label}" from Board`,
          onUndo: async () => {
            await onAddPlacement(board.id, {
              sectionId: p.sectionId,
              targetKind: p.targetKind,
              targetId: p.targetId,
              projectId: p.projectId,
              labelSnapshot: p.label
            });
            setUndoBanner(null);
          }
        });
      } catch (err) {
        setErrorBanner(err instanceof Error ? err.message : 'Unable to remove item');
      }
    };

    const handleRemoveSectionWithUndo = async (sec: BoardSectionItem) => {
      setSectionMenuId(null);
      setErrorBanner(null);
      const secPlacements = placements.filter((p) => p.sectionId === sec.id);
      try {
        await onRemoveSection(board.id, sec.id);
        if (onRestoreSection) {
          setUndoBanner({
            message: 'Section removed',
            onUndo: async () => {
              await onRestoreSection(board.id, {
                name: sec.name,
                sortOrder: sec.sortOrder,
                isCollapsed: sec.isCollapsed,
                placements: secPlacements.map((p) => ({
                  targetKind: p.targetKind,
                  targetId: p.targetId,
                  projectId: p.projectId,
                  labelSnapshot: p.label,
                  sortOrder: p.sortOrder
                }))
              });
              setUndoBanner(null);
            }
          });
        }
      } catch (err) {
        setErrorBanner(err instanceof Error ? err.message : 'Unable to remove section');
      }
    };

    const handleMoveSectionOrder = async (sectionId: string, delta: -1 | 1) => {
      const idx = sections.findIndex((s) => s.id === sectionId);
      const nextIdx = idx + delta;
      if (idx < 0 || nextIdx < 0 || nextIdx >= sections.length) return;
      const reordered = [...sections];
      const [moved] = reordered.splice(idx, 1);
      reordered.splice(nextIdx, 0, moved!);
      if (onReorderSections) {
        await onReorderSections(board.id, reordered.map((s) => s.id));
      }
    };

    const isAlreadyInTarget = (item: BoardPickerItem) =>
      placements.some(
        (p) =>
          p.sectionId === (pickerTargetSectionId ?? null) &&
          p.targetKind === item.targetKind &&
          p.targetId === item.targetId
      );

    const togglePickerItem = (item: BoardPickerItem) => {
      if (isAlreadyInTarget(item)) return;
      const key = `${item.targetKind}:${item.targetId}`;
      setSelectedPickerMap((prev) => {
        const next = new Map(prev);
        if (next.has(key)) next.delete(key);
        else next.set(key, item);
        return next;
      });
    };

    const commitPickerSelections = async () => {
      if (selectedPickerMap.size === 0 || pickerTargetSectionId === undefined) return;
      setCommittingPicker(true);
      setPickerError(null);
      try {
        for (const item of selectedPickerMap.values()) {
          await onAddPlacement(board.id, {
            sectionId: pickerTargetSectionId,
            targetKind: item.targetKind,
            targetId: item.targetId,
            projectId: item.projectId,
            labelSnapshot: item.label
          });
        }
        setPickerTargetSectionId(undefined);
        setSelectedPickerMap(new Map());
      } catch (err) {
        // Keep picker open and preserve selections on failure (§13)
        setPickerError(err instanceof Error ? err.message : 'Unable to add selected items');
      } finally {
        setCommittingPicker(false);
      }
    };

    const renderCard = (p: BoardPlacementItem) => {
      const isUnavailable = p.status === 'unavailable';
      const TargetIcon = isUnavailable ? HelpIcon : (TARGET_ICONS[p.targetKind] ?? ExternalSquare);
      return (
        <div
          key={p.id}
          data-testid={`board-card-${p.id}`}
          draggable={!isRestricted}
          onDragStart={(e) => {
            setDragCardId(p.id);
            e.dataTransfer.effectAllowed = 'move';
            e.dataTransfer.setData('text/plain', p.id);
          }}
          onDragEnd={() => {
            setDragCardId(null);
            setDropTargetKey(null);
          }}
          style={{
            position: 'relative',
            border: '1px solid var(--cw-border-subtle)',
            borderRadius: 'var(--cw-radius-md)',
            padding: '10px 12px',
            background: isUnavailable ? 'var(--cw-bg-subtle)' : 'var(--cw-bg-surface)',
            minWidth: '210px',
            maxWidth: '280px',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'flex-start',
            gap: '8px',
            fontSize: '13px',
            opacity: dragCardId === p.id ? 0.55 : 1
          }}
        >
          <div
            role={!isUnavailable ? 'button' : undefined}
            tabIndex={!isUnavailable ? 0 : undefined}
            onClick={() => {
              if (isUnavailable) return;
              if (onOpenSourceItem) {
                onOpenSourceItem(p);
              } else if (p.targetKind === 'project' && onOpenProject) {
                onOpenProject(p.targetId);
              }
            }}
            onKeyDown={(e) => {
              if (!isUnavailable && (e.key === 'Enter' || e.key === ' ')) {
                e.preventDefault();
                if (onOpenSourceItem) onOpenSourceItem(p);
                else if (p.targetKind === 'project' && onOpenProject) onOpenProject(p.targetId);
              }
            }}
            style={{ cursor: !isUnavailable ? 'pointer' : 'default', flex: 1, minWidth: 0 }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontWeight: 500, color: isUnavailable ? 'var(--cw-text-secondary)' : 'var(--cw-text-primary)' }}>
              <TargetIcon size={15} />
              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {isUnavailable ? 'Unavailable item' : p.label}
              </span>
            </div>
            <div style={{ fontSize: '11px', color: 'var(--cw-text-secondary)', marginTop: '2px' }}>
              {isUnavailable ? (p.unavailableReason || 'You cannot open this any more') : p.targetKind.replace(/_/g, ' ')}
            </div>
            {!isUnavailable && isEligibleProgressTargetKind(p.targetKind) && activeBoard ? (
              <div
                style={{ marginTop: 6 }}
                onClick={(e) => e.stopPropagation()}
                onPointerDown={(e) => e.stopPropagation()}
                data-testid={`board-card-progress-${p.id}`}
              >
                {p.canEditProgress && !isRestricted && onUpdatePlacementProgress ? (
                  <Select<string>
                    size="small"
                    aria-label={`Progress for ${p.label}`}
                    data-testid={`board-card-progress-select-${p.id}`}
                    value={p.progress ?? (p.targetKind === 'task' ? 'to_do' : 'Not Started')}
                    loading={savingProgressId === p.id}
                    disabled={savingProgressId === p.id}
                    style={{ minWidth: 132 }}
                    options={
                      p.targetKind === 'task'
                        ? BOARD_TASK_STATUS_VALUES.map((v): { value: string; label: string } => ({
                            value: v,
                            label: v === 'to_do' ? 'To Do' : v === 'in_progress' ? 'In Progress' : 'Completed'
                          }))
                        : BOARD_WORK_SPACE_PROGRESS_VALUES.map((v): { value: string; label: string } => ({
                            value: v,
                            label: v
                          }))
                    }
                    onChange={(nextValue: string) => {
                      setSavingProgressId(p.id);
                      void onUpdatePlacementProgress(activeBoard.board.id, p, nextValue).finally(() => {
                        setSavingProgressId((cur) => (cur === p.id ? null : cur));
                      });
                    }}
                  />
                ) : (
                  <Tag data-testid={`board-card-progress-readonly-${p.id}`}>
                    {p.progress ?? (p.targetKind === 'task' ? 'To Do' : 'Not Started')}
                  </Tag>
                )}
              </div>
            ) : null}
          </div>

          {!isRestricted ? (
            <div style={{ position: 'relative' }}>
              <Button
                variant="ghost"
                aria-label={`Card actions for ${p.label}`}
                onClick={() => {
                  setMoveCardId(null);
                  setCardMenuId((cur) => (cur === p.id ? null : p.id));
                }}
              >
                ⋯
              </Button>
              {cardMenuId === p.id ? (
                <div
                  ref={anchorPanelEnd}
                  role="menu"
                  data-testid={`card-menu-${p.id}`}
                  style={{
                    position: 'absolute',
                    right: 0,
                    top: '100%',
                    zIndex: 25,
                    minWidth: '170px',
                    background: 'var(--cw-bg-surface)',
                    border: '1px solid var(--cw-border-subtle)',
                    borderRadius: 'var(--cw-radius-md)',
                    boxShadow: 'var(--cw-shadow-md)',
                    padding: '6px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '4px'
                  }}
                >
                  <Button
                    variant="ghost"
                    onClick={() => setMoveCardId(p.id)}
                  >
                    Move to…
                  </Button>
                  {moveCardId === p.id ? (
                    <div
                      data-testid={`move-to-targets-${p.id}`}
                      style={{
                        borderTop: '1px solid var(--cw-border-subtle)',
                        paddingTop: '4px',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '2px'
                      }}
                    >
                      <Button
                        variant="ghost"
                        disabled={p.sectionId === null}
                        onClick={() => void handleMoveCardTo(p.id, null)}
                      >
                        Board (Unsectioned)
                      </Button>
                      {sections.map((s) => (
                        <Button
                          key={s.id}
                          variant="ghost"
                          disabled={p.sectionId === s.id}
                          onClick={() => void handleMoveCardTo(p.id, s.id)}
                        >
                          {s.name}
                        </Button>
                      ))}
                    </div>
                  ) : null}
                  <Button
                    variant="ghost"
                    onClick={() => void handleRemoveCardWithUndo(p)}
                  >
                    Remove from Board
                  </Button>
                </div>
              ) : null}
            </div>
          ) : null}
        </div>
      );
    };

    return (
      <section data-testid="active-board-workspace" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
        {/* Header bar */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
          <Button variant="ghost" onClick={() => void onSelectBoard(null)}>
            ← Back to Boards
          </Button>
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
            <SegmentedControl
              mode="group"
              ariaLabel="Board layout"
              value={board.layout}
              onChange={(lyt) =>
                void onUpdateBoard(board.id, { layout: lyt, expectedRevision: board.rowRevision })
              }
              options={[
                { id: 'stacked', label: 'Stacked', testId: 'board-layout-stacked', disabled: isRestricted },
                { id: 'grid', label: 'Grid', testId: 'board-layout-grid', disabled: isRestricted }
              ]}
            />
            {!isRestricted ? (
              <>
                <Button
                  variant="primary"
                  data-testid="board-add-items-btn"
                  onClick={() => openPickerFor(null)}
                >
                  + Add Items
                </Button>
                <Button
                  variant="secondary"
                  data-testid="board-add-section-btn"
                  onClick={() => setAddingSection(true)}
                >
                  + Add Section
                </Button>
                <PopoverMenu
                  triggerLabel="⋯"
                  triggerTestId="board-manage-sections"
                  ariaLabel="Board section actions"
                  items={[
                    {
                      id: 'manage-sections',
                      label: 'Manage Sections',
                      icon: <SectionIcon size={15} />,
                      testId: 'board-manage-sections',
                      onSelect: () => setManagingBoardSections(true)
                    }
                  ]}
                />
              </>
            ) : null}
          </div>
        </div>

        {!isRestricted ? (
          <ManageSectionsDialog
            open={managingBoardSections}
            onClose={() => setManagingBoardSections(false)}
            sections={sections.map((sec) => ({
              id: sec.id,
              name: sec.name,
              parentId: null,
              sortOrder: sec.sortOrder,
              itemCount: placements.filter((p) => p.sectionId === sec.id).length
            }))}
            maxDepth={1}
            itemNoun="Board items"
            onCreateSection={async (name) => {
              await onCreateSection(board.id, name);
            }}
            onRenameSection={async (sectionId, nextName) => {
              await onUpdateSection(board.id, sectionId, { name: nextName });
            }}
            onReorderSection={
              onReorderSections
                ? async (sectionId, delta) => {
                    const ordered = [...sections].sort((a, b) => a.sortOrder - b.sortOrder);
                    const idx = ordered.findIndex((s) => s.id === sectionId);
                    const nextIdx = idx + delta;
                    if (idx < 0 || nextIdx < 0 || nextIdx >= ordered.length) return;
                    const reordered = [...ordered];
                    const [moved] = reordered.splice(idx, 1);
                    reordered.splice(nextIdx, 0, moved!);
                    await onReorderSections(board.id, reordered.map((s) => s.id));
                  }
                : undefined
            }
            onRemoveSection={async (sectionId) => {
              await onRemoveSection(board.id, sectionId);
            }}
          />
        ) : null}

        {/* Inline editable Board Name & Description (§7) */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
          <Input
            aria-label="Board name"
            data-testid="active-board-name-input"
            disabled={isRestricted}
            value={editingBoardName}
            onChange={(e) => setEditingBoardName(e.target.value)}
            onBlur={() => {
              const trimmed = editingBoardName.trim();
              if (trimmed && trimmed !== board.name) {
                void onUpdateBoard(board.id, { name: trimmed, expectedRevision: board.rowRevision });
              } else {
                setEditingBoardName(board.name);
              }
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
            }}
            variant="borderless" style={{ fontSize: '20px', fontWeight: 600 }}
          />
          <Input
            aria-label="Board description"
            placeholder="Add an optional description…"
            disabled={isRestricted}
            value={editingBoardDesc}
            onChange={(e) => setEditingBoardDesc(e.target.value)}
            onBlur={() => {
              if (editingBoardDesc !== board.description) {
                void onUpdateBoard(board.id, {
                  description: editingBoardDesc,
                  expectedRevision: board.rowRevision
                });
              }
            }}
            variant="borderless" style={{ fontSize: '13px' }}
          />
        </div>

        {errorBanner ? <SemanticBanner tone="error" description={errorBanner} /> : null}

        {undoBanner ? (
          <div
            role="status"
            data-testid="board-undo-banner"
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '8px 12px',
              background: 'var(--cw-bg-subtle)',
              border: '1px solid var(--cw-border-subtle)',
              borderRadius: 'var(--cw-radius-md)',
              fontSize: '13px'
            }}
          >
            <span>{undoBanner.message} ·</span>
            <div style={{ display: 'flex', gap: '8px' }}>
              <Button variant="primary" onClick={() => void undoBanner.onUndo()}>
                Undo
              </Button>
              <Button variant="ghost" onClick={() => setUndoBanner(null)}>
                Dismiss
              </Button>
            </div>
          </div>
        ) : null}

        {/* Unsectioned area FIRST (no visible heading or enclosing Section container per §7) */}
        <div
          data-testid="board-unsectioned-area"
          onDragOver={(e) => {
            if (dragCardId) {
              e.preventDefault();
              setDropTargetKey('unsectioned');
            }
          }}
          onDragLeave={() => setDropTargetKey(null)}
          onDrop={(e) => {
            e.preventDefault();
            setDropTargetKey(null);
            if (dragCardId) void handleMoveCardTo(dragCardId, null);
          }}
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            gap: '10px',
            minHeight: dragCardId ? '56px' : undefined,
            padding: dropTargetKey === 'unsectioned' ? '8px' : undefined,
            outline: dropTargetKey === 'unsectioned' ? '2px dashed var(--cw-selection)' : undefined,
            borderRadius: 'var(--cw-radius-md)'
          }}
        >
          {unsectioned.map(renderCard)}
        </div>

        {/* Empty named Board calm prompt preserving both starting actions (§7) */}
        {unsectioned.length === 0 && sections.length === 0 && !addingSection ? (
          <ContextualState
            kind="empty"
            title="This Board is empty"
            message="Use + Add Items to pin references directly onto this Board, or + Add Section to group references."
          />
        ) : null}

        {/* Inline new Section (§8 — no creation modal) */}
        {addingSection ? (
          <form
            data-testid="new-section-inline-form"
            onSubmit={async (e) => {
              e.preventDefault();
              const trimmed = newSectionName.trim();
              if (!trimmed) {
                setAddingSection(false);
                return;
              }
              await onCreateSection(board.id, trimmed);
              setNewSectionName('');
              setAddingSection(false);
            }}
            style={{ display: 'flex', gap: '8px', alignItems: 'center', maxWidth: '420px' }}
          >
            <Input
              autoFocus
              data-testid="new-section-name-input"
              aria-label="New section name"
              placeholder="Section name"
              value={newSectionName}
              onChange={(e) => setNewSectionName(e.target.value)}
              onBlur={() => {
                if (!newSectionName.trim()) setAddingSection(false);
              }}
              style={{ flex: 1, fontSize: '13px' }}
            />
            <Button type="submit" variant="primary">
              Add
            </Button>
            <Button type="button" variant="ghost" onClick={() => setAddingSection(false)}>
              Cancel
            </Button>
          </form>
        ) : null}

        {/* Sections container — Stacked (default) vs Grid (§9) */}
        <div
          data-testid={`board-sections-${board.layout}`}
          style={
            board.layout === 'grid'
              ? { display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: '14px', alignItems: 'start' }
              : { display: 'flex', flexDirection: 'column', gap: '14px' }
          }
        >
          {sections.map((sec, secIdx) => {
            const secItems = placements.filter((p) => p.sectionId === sec.id);
            return (
              <div
                key={sec.id}
                data-testid={`board-section-${sec.id}`}
                draggable={!isRestricted && !dragCardId}
                onDragStart={() => setDragSectionId(sec.id)}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDropTargetKey(sec.id);
                }}
                onDragLeave={() => setDropTargetKey(null)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDropTargetKey(null);
                  if (dragCardId) {
                    void handleMoveCardTo(dragCardId, sec.id);
                  } else if (dragSectionId && dragSectionId !== sec.id && onReorderSections) {
                    const from = sections.findIndex((s) => s.id === dragSectionId);
                    const to = sections.findIndex((s) => s.id === sec.id);
                    if (from >= 0 && to >= 0) {
                      const reordered = [...sections];
                      const [moved] = reordered.splice(from, 1);
                      reordered.splice(to, 0, moved!);
                      void onReorderSections(board.id, reordered.map((s) => s.id));
                    }
                  }
                  setDragSectionId(null);
                }}
                style={{
                  border: dropTargetKey === sec.id ? '2px dashed var(--cw-selection)' : '1px solid var(--cw-border-subtle)',
                  borderRadius: 'var(--cw-radius-lg)',
                  padding: '12px',
                  background: 'var(--cw-bg-subtle)'
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', marginBottom: sec.isCollapsed ? 0 : '10px' }}>
                  {renamingSectionId === sec.id ? (
                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        const trimmed = renameSectionDraft.trim();
                        if (trimmed && trimmed !== sec.name) {
                          await onUpdateSection(board.id, sec.id, { name: trimmed });
                        }
                        setRenamingSectionId(null);
                      }}
                      style={{ display: 'flex', gap: '6px', flex: 1 }}
                    >
                      <Input
                        autoFocus
                        aria-label="Rename section"
                        value={renameSectionDraft}
                        onChange={(e) => setRenameSectionDraft(e.target.value)}
                        style={{ flex: 1, fontSize: '13px' }}
                      />
                      <Button type="submit" variant="primary">Save</Button>
                      <Button type="button" variant="ghost" onClick={() => setRenamingSectionId(null)}>Cancel</Button>
                    </form>
                  ) : (
                    <AntButton style={{ justifyContent: 'flex-start', textAlign: 'start' }} type="text" onClick={() => void onUpdateSection(board.id, sec.id, { isCollapsed: !sec.isCollapsed })}>
                      {sec.isCollapsed ? '▸' : '▾'} {sec.name}
                    </AntButton>
                  )}

                  {!isRestricted ? (
                    <div style={{ display: 'flex', gap: '4px', alignItems: 'center', position: 'relative' }}>
                      <Button variant="secondary" onClick={() => openPickerFor(sec.id)}>
                        + Add Items
                      </Button>
                      <Button
                        variant="ghost"
                        aria-label={`Section actions for ${sec.name}`}
                        onClick={() => setSectionMenuId((cur) => (cur === sec.id ? null : sec.id))}
                      >
                        ⋯
                      </Button>
                      {sectionMenuId === sec.id ? (
                        <div
                          ref={anchorPanelEnd}
                          role="menu"
                          style={{
                            position: 'absolute',
                            right: 0,
                            top: '100%',
                            zIndex: 25,
                            minWidth: '150px',
                            background: 'var(--cw-bg-surface)',
                            border: '1px solid var(--cw-border-subtle)',
                            borderRadius: 'var(--cw-radius-md)',
                            boxShadow: 'var(--cw-shadow-md)',
                            padding: '6px',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '4px'
                          }}
                        >
                          <Button
                            variant="ghost"
                            onClick={() => {
                              setSectionMenuId(null);
                              setRenamingSectionId(sec.id);
                              setRenameSectionDraft(sec.name);
                            }}
                          >
                            Rename
                          </Button>
                          {secIdx > 0 ? (
                            <Button
                              variant="ghost"
                              onClick={() => {
                                setSectionMenuId(null);
                                void handleMoveSectionOrder(sec.id, -1);
                              }}
                            >
                              Move Up
                            </Button>
                          ) : null}
                          {secIdx < sections.length - 1 ? (
                            <Button
                              variant="ghost"
                              onClick={() => {
                                setSectionMenuId(null);
                                void handleMoveSectionOrder(sec.id, 1);
                              }}
                            >
                              Move Down
                            </Button>
                          ) : null}
                          <Button
                            variant="ghost"
                            onClick={() => void handleRemoveSectionWithUndo(sec)}
                          >
                            Remove Section
                          </Button>
                        </div>
                      ) : null}
                    </div>
                  ) : null}
                </div>

                {!sec.isCollapsed ? (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                    {secItems.length === 0 ? (
                      <span style={{ fontSize: '12px', color: 'var(--cw-text-secondary)' }}>
                        No items in this section yet.
                      </span>
                    ) : (
                      secItems.map(renderCard)
                    )}
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>

        {/* Universal Add Items Picker (§10–14 — Exact 12 Browse categories + Live Search + Multiselect) */}
        <Dialog
          open={pickerTargetSectionId !== undefined}
          onClose={() => setPickerTargetSectionId(undefined)}
          title="ADD ITEMS"
        >
          <div data-testid="universal-add-items-picker" style={{ display: 'flex', flexDirection: 'column', gap: '12px', minWidth: '520px', maxWidth: '100%' }}>
            <Input
              autoFocus
              data-testid="picker-search-input"
              aria-label="Search Creative Work OS"
              placeholder="Search Creative Work OS..."
              value={pickerSearch}
              onChange={(e) => setPickerSearch(e.target.value)}
              style={{ fontSize: '13px' }}
            />

            <div>
              <div style={{ fontSize: '11px', fontWeight: 600, textTransform: 'uppercase', color: 'var(--cw-text-secondary)', marginBottom: '6px' }}>
                Browse
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                {BOARD_BROWSE_CATEGORIES.map((cat) => (
                  <Button
                    key={cat}
                    variant={pickerCategory === cat ? 'primary' : 'secondary'}
                    data-testid={`picker-cat-${cat.toLowerCase().replace(/\s+/g, '-')}`}
                    onClick={() => setPickerCategory(cat)}
                  >
                    {cat}
                  </Button>
                ))}
              </div>
            </div>

            {pickerError ? <SemanticBanner tone="error" description={pickerError} /> : null}

            <div
              data-testid="picker-results-list"
              style={{
                maxHeight: '280px',
                overflowY: 'auto',
                border: '1px solid var(--cw-border-subtle)',
                borderRadius: 'var(--cw-radius-md)',
                padding: '8px',
                display: 'flex',
                flexDirection: 'column',
                gap: '6px'
              }}
            >
              {!pickerCategory && !pickerSearch.trim() ? (
                <div style={{ fontSize: '12px', color: 'var(--cw-text-secondary)', padding: '12px', textAlign: 'center' }}>
                  Search Creative Work OS above or choose one of the twelve Browse categories.
                </div>
              ) : pickerLoading ? (
                <div style={{ fontSize: '12px', color: 'var(--cw-text-secondary)', padding: '12px' }}>
                  Loading accessible records…
                </div>
              ) : pickerItems.length === 0 ? (
                <div style={{ fontSize: '12px', color: 'var(--cw-text-secondary)', padding: '12px' }}>
                  No accessible records found in {pickerCategory ?? 'search results'}.
                </div>
              ) : (
                pickerItems.map((item) => {
                  const key = `${item.targetKind}:${item.targetId}`;
                  const already = isAlreadyInTarget(item);
                  const checked = selectedPickerMap.has(key);
                  return (
                    <label
                      key={key}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '8px',
                        padding: '6px 8px',
                        borderRadius: 'var(--cw-radius-sm)',
                        background: checked ? 'var(--cw-bg-subtle)' : 'transparent',
                        cursor: already ? 'default' : 'pointer',
                        fontSize: '13px'
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
                        <Checkbox
                          disabled={already}
                          checked={checked}
                          onChange={() => togglePickerItem(item)}
                        />
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontWeight: 500 }}>{item.label}</div>
                          <div style={{ fontSize: '11px', color: 'var(--cw-text-secondary)' }}>
                            {item.groupLabel} · {item.subtitle}
                          </div>
                        </div>
                      </div>
                      {already ? (
                        <span style={{ fontSize: '11px', color: 'var(--cw-text-secondary)', fontWeight: 500 }}>
                          Already added
                        </span>
                      ) : null}
                    </label>
                  );
                })
              )}
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: '4px' }}>
              <span data-testid="picker-selection-count" style={{ fontSize: '12px', color: 'var(--cw-text-secondary)' }}>
                {selectedPickerMap.size} {selectedPickerMap.size === 1 ? 'item' : 'items'} selected
              </span>
              <div style={{ display: 'flex', gap: '8px' }}>
                <Button variant="secondary" onClick={() => setPickerTargetSectionId(undefined)}>
                  Cancel
                </Button>
                <Button
                  variant="primary"
                  data-testid="picker-confirm-add-btn"
                  disabled={selectedPickerMap.size === 0 || committingPicker}
                  onClick={() => void commitPickerSelections()}
                >
                  {committingPicker ? 'Adding…' : 'Add Items'}
                </Button>
              </div>
            </div>
          </div>
        </Dialog>
      </section>
    );
  }

  // ===========================================================================
  // 3. BOARDS COLLECTION LIST & PERSONAL TRASH (§4–5, §19)
  // ===========================================================================
  return (
    <section data-testid="boards-collection-view" style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
        <h1>
          {trashMode ? 'Recently deleted Boards' : 'Boards'}
        </h1>
        <div style={{ display: 'flex', gap: '8px', alignItems: 'center', position: 'relative' }}>
          {trashMode ? (
            <Button variant="secondary" onClick={() => setTrashMode(false)}>
              ← Back to Boards
            </Button>
          ) : (
            <>
              <div style={{ position: 'relative' }}>
                <Button
                  variant="secondary"
                  data-testid="boards-view-menu-btn"
                  onClick={() => {
                    setListOverflowOpen(false);
                    setViewMenuOpen((v) => !v);
                  }}
                >
                  View ▾
                </Button>
                {viewMenuOpen ? (
                  <div
                    ref={anchorPanelEnd}
                    role="menu"
                    data-testid="boards-view-menu"
                    style={{
                      position: 'absolute',
                      right: 0,
                      top: '100%',
                      marginTop: '4px',
                      zIndex: 30,
                      minWidth: '210px',
                      background: 'var(--cw-bg-surface)',
                      border: '1px solid var(--cw-border-subtle)',
                      borderRadius: 'var(--cw-radius-md)',
                      boxShadow: 'var(--cw-shadow-lg)',
                      padding: '10px',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '8px',
                      fontSize: '13px'
                    }}
                  >
                    <div style={{ fontSize: '11px', fontWeight: 600, textTransform: 'uppercase', color: 'var(--cw-text-secondary)' }}>
                      Sort
                    </div>
                    {(
                      [
                        ['name_asc', 'Name A–Z'],
                        ['name_desc', 'Name Z–A'],
                        ['last_edited_desc', 'Last edited'],
                        ['custom', 'Custom order']
                      ] as Array<[BoardListSort, string]>
                    ).map(([val, label]) => (
                      <button
                        key={val}
                        type="button"
                        role="menuitemradio"
                        aria-checked={sortBy === val}
                        onClick={() => setSortBy(val)}
                        style={{
                          textAlign: 'left',
                          border: 'none',
                          background: sortBy === val ? 'var(--cw-bg-subtle)' : 'transparent',
                          padding: '5px 8px',
                          borderRadius: '4px',
                          cursor: 'pointer',
                          color: 'var(--cw-text-primary)',
                          fontWeight: sortBy === val ? 600 : 400
                        }}
                      >
                        {sortBy === val ? '✓ ' : ''}{label}
                      </button>
                    ))}
                    <div style={{ borderTop: '1px solid var(--cw-border-subtle)', paddingTop: '8px', fontSize: '11px', fontWeight: 600, textTransform: 'uppercase', color: 'var(--cw-text-secondary)' }}>
                      Show details
                    </div>
                    <Checkbox checked={showDescription} onChange={(e) => setShowDescription(e.target.checked)} style={{ display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer' }}>Description</Checkbox>
                    <Checkbox checked={showLastEdited} onChange={(e) => setShowLastEdited(e.target.checked)} style={{ display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer' }}>Last edited</Checkbox>
                  </div>
                ) : null}
              </div>

              <div style={{ position: 'relative' }}>
                <Button
                  variant="ghost"
                  aria-label="Boards overflow actions"
                  data-testid="boards-list-overflow-btn"
                  onClick={() => {
                    setViewMenuOpen(false);
                    setListOverflowOpen((v) => !v);
                  }}
                >
                  ⋯
                </Button>
                {listOverflowOpen ? (
                  <div
                    ref={anchorPanelEnd}
                    role="menu"
                    style={{
                      position: 'absolute',
                      right: 0,
                      top: '100%',
                      marginTop: '4px',
                      zIndex: 30,
                      minWidth: '190px',
                      background: 'var(--cw-bg-surface)',
                      border: '1px solid var(--cw-border-subtle)',
                      borderRadius: 'var(--cw-radius-md)',
                      boxShadow: 'var(--cw-shadow-lg)',
                      padding: '6px'
                    }}
                  >
                    <Button
                      variant="ghost"
                      onClick={async () => {
                        setListOverflowOpen(false);
                        setTrashMode(true);
                        if (onLoadTrashedBoards) {
                          const list = await onLoadTrashedBoards();
                          setTrashedList(list);
                        }
                      }}
                    >
                      Recently deleted Boards
                    </Button>
                  </div>
                ) : null}
              </div>

              {!isRestricted ? (
                <Button
                  variant="primary"
                  data-testid="new-board-btn"
                  title={workspaceShortcutLabel('createBoard')}
                  onClick={openNewBoard}
                >
                  + New Board
                </Button>
              ) : null}
            </>
          )}
        </div>
      </div>

      {undoBanner ? (
        <div
          role="status"
          data-testid="boards-list-undo-banner"
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '8px 12px',
            background: 'var(--cw-bg-subtle)',
            border: '1px solid var(--cw-border-subtle)',
            borderRadius: 'var(--cw-radius-md)',
            fontSize: '13px'
          }}
        >
          <span>{undoBanner.message}</span>
          <div style={{ display: 'flex', gap: '8px' }}>
            <Button variant="primary" onClick={() => void undoBanner.onUndo()}>
              Undo
            </Button>
            <Button variant="ghost" onClick={() => setUndoBanner(null)}>
              Dismiss
            </Button>
          </div>
        </div>
      ) : null}

      {trashMode ? (
        trashedList.length === 0 ? (
          <ContextualState
            kind="empty"
            title="No recently deleted Boards"
            message="Deleted personal Boards appear here for 30 days and can be restored without affecting underlying records."
          />
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            {trashedList.map((b) => (
              <div
                key={b.id}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  padding: '10px 12px',
                  border: '1px solid var(--cw-border-subtle)',
                  borderRadius: 'var(--cw-radius-md)',
                  background: 'var(--cw-bg-surface)',
                  fontSize: '13px'
                }}
              >
                <div>
                  <strong>{b.name}</strong>
                  <div style={{ fontSize: '11px', color: 'var(--cw-text-secondary)' }}>
                    Deleted · {formatDate(b.updatedAt)}
                  </div>
                </div>
                {onRestoreBoard ? (
                  <Button
                    variant="secondary"
                    onClick={async () => {
                      await onRestoreBoard(b.id);
                      setTrashedList((prev) => prev.filter((item) => item.id !== b.id));
                    }}
                  >
                    Restore
                  </Button>
                ) : null}
              </div>
            ))}
          </div>
        )
      ) : sortedBoards.length === 0 ? (
        <ContextualState
          kind="empty"
          title="No private Boards yet"
          message="Create a private Board to organise references across Projects and your Organisation."
        />
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
          {sortedBoards.map((b) => (
            <div
              key={b.id}
              data-testid={`board-row-${b.id}`}
              draggable={!isRestricted}
              onDragStart={() => setDragBoardId(b.id)}
              onDragOver={(e) => {
                if (dragBoardId && dragBoardId !== b.id) e.preventDefault();
              }}
              onDrop={(e) => {
                e.preventDefault();
                if (!dragBoardId || dragBoardId === b.id) return;
                const from = sortedBoards.findIndex((item) => item.id === dragBoardId);
                const to = sortedBoards.findIndex((item) => item.id === b.id);
                if (from >= 0 && to >= 0) {
                  const reordered = [...sortedBoards];
                  const [moved] = reordered.splice(from, 1);
                  reordered.splice(to, 0, moved!);
                  setSortBy('custom');
                  if (onReorderBoards) {
                    void onReorderBoards(reordered.map((item) => item.id));
                  }
                }
                setDragBoardId(null);
              }}
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                padding: '10px 12px',
                border: '1px solid var(--cw-border-subtle)',
                borderRadius: 'var(--cw-radius-md)',
                background: 'var(--cw-bg-surface)',
                fontSize: '13px',
                gap: '10px'
              }}
            >
              {renamingBoardId === b.id ? (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const trimmed = renameBoardDraft.trim();
                    if (trimmed && trimmed !== b.name) {
                      await onUpdateBoard(b.id, { name: trimmed, expectedRevision: b.rowRevision });
                    }
                    setRenamingBoardId(null);
                  }}
                  style={{ display: 'flex', gap: '6px', flex: 1 }}
                >
                  <Input
                    autoFocus
                    aria-label="Rename board"
                    value={renameBoardDraft}
                    onChange={(e) => setRenameBoardDraft(e.target.value)}
                    style={{ flex: 1, fontSize: '13px' }}
                  />
                  <Button type="submit" variant="primary">Save</Button>
                  <Button type="button" variant="ghost" onClick={() => setRenamingBoardId(null)}>Cancel</Button>
                </form>
              ) : (
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => void onSelectBoard(b.id)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      void onSelectBoard(b.id);
                    }
                  }}
                  style={{ cursor: 'pointer', flex: 1, minWidth: 0 }}
                >
                  <strong>{b.name}</strong>
                  {showDescription && b.description ? (
                    <div style={{ fontSize: '12px', color: 'var(--cw-text-secondary)', marginTop: '2px' }}>
                      {b.description}
                    </div>
                  ) : null}
                </div>
              )}

              <div style={{ display: 'flex', gap: '10px', alignItems: 'center', fontSize: '12px', color: 'var(--cw-text-secondary)', position: 'relative' }}>
                {showLastEdited ? <span>{formatDate(b.updatedAt)}</span> : null}
                {!isRestricted ? (
                  <>
                    <Button
                      variant="ghost"
                      aria-label={`Board actions for ${b.name}`}
                      onClick={() => setBoardRowMenuId((cur) => (cur === b.id ? null : b.id))}
                    >
                      ⋯
                    </Button>
                    {boardRowMenuId === b.id ? (
                      <div
                        ref={anchorPanelEnd}
                        role="menu"
                        style={{
                          position: 'absolute',
                          right: 0,
                          top: '100%',
                          zIndex: 25,
                          minWidth: '140px',
                          background: 'var(--cw-bg-surface)',
                          border: '1px solid var(--cw-border-subtle)',
                          borderRadius: 'var(--cw-radius-md)',
                          boxShadow: 'var(--cw-shadow-md)',
                          padding: '6px',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '4px'
                        }}
                      >
                        <Button
                          variant="ghost"
                          onClick={() => {
                            setBoardRowMenuId(null);
                            setRenamingBoardId(b.id);
                            setRenameBoardDraft(b.name);
                          }}
                        >
                          Rename
                        </Button>
                        <Button
                          variant="ghost"
                          onClick={() => {
                            setBoardRowMenuId(null);
                            void onDuplicateBoard(b.id);
                          }}
                        >
                          Duplicate
                        </Button>
                        <Button
                          variant="ghost"
                          onClick={async () => {
                            setBoardRowMenuId(null);
                            await onDeleteBoard(b.id);
                            if (onRestoreBoard) {
                              setUndoBanner({
                                message: `Deleted Board "${b.name}"`,
                                onUndo: async () => {
                                  await onRestoreBoard(b.id);
                                  setUndoBanner(null);
                                }
                              });
                            }
                          }}
                        >
                          Delete
                        </Button>
                      </div>
                    ) : null}
                  </>
                ) : null}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
};
