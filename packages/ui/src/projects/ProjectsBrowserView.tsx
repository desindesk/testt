import React, { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Button as AntButton, Checkbox, Select } from 'antd';
import { moveItem } from '@cwos/domain';
import { Button } from '../components/Button';
import { BoardsIcon, ChevronIcon, DeleteIcon, EditIcon, ExternalSquare, FileTextOutlinedIcon, FolderIcon, LinkIcon, MoveIcon, PictureIcon, PinIcon, PinnedIcon, RefreshIcon, StorageIcon } from '../components/Icons';
import { StatusPill, TextField } from '../components/InputsAndPills';
import { ListStatus, type ListLoadState } from '../components/Loading';
import { OverflowMenu } from '../components/OverflowMenu';
import { ConfirmDialog, ContextMenu, contextMenuKeyboardAnchor, Dialog, PopoverMenu, runContextActionShortcut, runSelectionShortcut, type MenuItem } from '../components/Overlays';
import { PinToggle } from '../components/PinToggle';
import { SegmentedControl } from '../components/SegmentedControl';
import { SelectionBar } from '../components/SelectionBar';
import { ContextualState } from '../components/StructureAndForms';
import { useItemDrag } from '../components/useItemDrag';
import { useNarrow } from '../components/useNarrow';
import { useRemembered, useRememberedScroll } from '../components/useRemembered';
import { useRowKeys } from '../components/useRowKeys';
import { FilterChips, ViewPanel } from '../components/ViewPanel';
import { ExplorerTile, FindField, FolderMark, FoldChoice, LayoutChoice, OpenButton, ShowChoice } from '../explorer/Explorer';
import { ProjectMark } from '../explorer/ProjectMark';
import type { ProjectFacts, ProjectsViewPreferences } from '../explorer/projectFacts';
import { EditProjectDialog } from './EditProjectDialog';
import { STORAGE_NAMES } from './FileParts';
import type { ProjectBrowserItem, ProjectLifecycleState, ProjectSectionModel, ProjectSubsectionModel } from './ProjectsTypes';

export interface ProjectsBrowserViewProps {
  /** Heading level for the section title (default 1; use 2 when embedded inside another page). */
  headingLevel?: 1 | 2;
  /** Optional switcher shown beside the Projects controls. */
  toolbarStart?: React.ReactNode;
  /** Controlled search query when rendered externally (e.g. in the top Header). */
  searchQuery?: string;
  onSearchQueryChange?: (next: string) => void;
  /** Hides the inline toolbar search input when an external search input is rendered. */
  hideToolbarSearch?: boolean;
  loadState?: ListLoadState;
  onReload?: () => void;
  projects: ProjectBrowserItem[];
  sections: ProjectSectionModel[];
  subsections: ProjectSubsectionModel[];
  /** Where the files of each Project are. Missing while it loads and offline. */
  facts?: ReadonlyMap<string, ProjectFacts>;
  view?: ProjectsViewPreferences;
  onChangeView?: (patch: ProjectsViewPreferences) => void;
  /** The open Section or Subsection, or null for all Projects. */
  folderId?: string | null;
  onOpenFolder?: (id: string | null) => void;
  lifecycleFilter?: ProjectLifecycleState;
  onChangeLifecycleFilter?: (next: ProjectLifecycleState) => void;
  canCreateProject: boolean;
  canManageHierarchy: boolean;
  readOnlyOrg: boolean;
  isOffline?: boolean;
  onOpenNewProject?: () => void;
  /** Projects this person opened last, the latest first. */
  recentProjectIds?: readonly string[];
  onOpenProject: (projectId: string) => void;
  pinnedProjectIds?: ReadonlySet<string>;
  onTogglePinProject?: (projectId: string, projectName: string, currentlyPinned: boolean) => Promise<void> | void;
  onCreateSection?: (name: string) => Promise<void> | void;
  onRenameSection?: (sectionId: string, name: string, expectedRevision: number) => Promise<void> | void;
  onDeleteSection?: (sectionId: string) => Promise<void> | void;
  onCreateSubsection?: (sectionId: string, name: string) => Promise<void> | void;
  onRenameSubsection?: (subsectionId: string, name: string, expectedRevision: number) => Promise<void> | void;
  onDeleteSubsection?: (subsectionId: string) => Promise<void> | void;
  onReorderHierarchy?: (payload: { sectionIds?: string[]; sectionId?: string; subsectionIds?: string[] }) => Promise<void> | void;
  onMoveProject?: (projectId: string, sectionId: string | null, subsectionId: string | null, expectedHierarchyRevision?: number) => Promise<void> | void;
  onArchiveProject?: (projectId: string) => Promise<void> | void;
  onExportProject?: (projectId: string, name: string) => void;
  /** Changes the name or the cover. Throws when it failed. */
  onUpdateProject?: (projectId: string, patch: { name?: string; coverUrl?: string | null }) => Promise<void>;
  /** Opens Overview, where the description is written. */
  onEditProjectInformation?: (projectId: string) => void;
  onCopyProjectLink?: (projectId: string) => void;
  onAddProjectToBoard?: (projectId: string, name: string) => void;
  onTrashProject?: (projectId: string) => Promise<void> | void;
  onRestoreProject?: (projectId: string) => Promise<void> | void;
}

const names = new Intl.Collator(undefined, { sensitivity: 'base', numeric: true });

type Folder = { kind: 'section'; model: ProjectSectionModel } | { kind: 'subsection'; model: ProjectSubsectionModel };
type Row = { folder: Folder; depth: number; count: number; folders: number } | { project: ProjectBrowserItem; depth: number };

const SECTIONS_OFFERED = 'cwos_sections_offered';
/** What people do with a Project nearly every time. The rest is behind More…. */
const OFTEN = new Set(['open', 'pin-toggle', 'copy-link', 'rename', 'move', 'restore', 'trash']);

/** All Projects in their Sections, as rows that unfold or as tiles of one place at a time. Both show the same shared order. */
export const ProjectsBrowserView: React.FC<ProjectsBrowserViewProps> = ({
  headingLevel = 1, toolbarStart, searchQuery, onSearchQueryChange, hideToolbarSearch = false, loadState = 'ready', onReload, projects, sections, subsections, facts, view = {}, onChangeView, folderId = null, onOpenFolder, lifecycleFilter = 'active', onChangeLifecycleFilter, canCreateProject, canManageHierarchy, readOnlyOrg, recentProjectIds = [],
  isOffline = false, onOpenNewProject, onOpenProject, pinnedProjectIds, onTogglePinProject, onCreateSection, onRenameSection, onDeleteSection, onCreateSubsection, onRenameSubsection, onDeleteSubsection, onReorderHierarchy,
  onMoveProject, onArchiveProject, onExportProject, onUpdateProject, onEditProjectInformation, onCopyProjectLink, onAddProjectToBoard, onTrashProject, onRestoreProject
}) => {
  const phone = useNarrow();
  const [newSectionName, setNewSectionName] = useState('');
  const [addingSection, setAddingSection] = useState(false);
  const [busy, setBusy] = useState(false);
  const [moveTargets, setMoveTargets] = useState<ProjectBrowserItem[]>([]);
  const [moveSectionId, setMoveSectionId] = useState<string>('');
  const [moveSubsectionId, setMoveSubsectionId] = useState<string>('');
  const [trashTarget, setTrashTarget] = useState<ProjectBrowserItem | null>(null);
  const [addSubTarget, setAddSubTarget] = useState<ProjectSectionModel | null>(null);
  const [addSubName, setAddSubName] = useState('');
  const [renameSectionTarget, setRenameSectionTarget] = useState<ProjectSectionModel | null>(null);
  const [renameSectionValue, setRenameSectionValue] = useState('');
  const [deleteSectionTarget, setDeleteSectionTarget] = useState<ProjectSectionModel | null>(null);
  const [renameSubTarget, setRenameSubTarget] = useState<ProjectSubsectionModel | null>(null);
  const [renameSubValue, setRenameSubValue] = useState('');
  const [deleteSubTarget, setDeleteSubTarget] = useState<ProjectSubsectionModel | null>(null);

  const tiles = view.viewMode === 'tiles';
  const [internalSearch, setInternalSearch] = useRemembered('projects-search', '');
  const search = searchQuery !== undefined ? searchQuery : internalSearch;
  const setSearch = onSearchQueryChange ?? setInternalSearch;
  const [filter, setFilter] = useRemembered<{ mine?: boolean }>('projects-filter', {});
  const needle = useDeferredValue(search.trim().toLowerCase());
  const filtered = Boolean(filter.mine);
  const [editing, setEditing] = useState<{ project: ProjectBrowserItem; part: 'name' | 'cover' } | null>(null);
  const narrowed = filtered || Boolean(needle);
  const place = `${lifecycleFilter}:${folderId ?? ''}`;
  const [selected, setSelected] = useRemembered<string[]>(`projects-selected:${place}`, []);
  const [last, setLast] = useState<string | null>(null);
  const [menu, setMenu] = useState<{ id: string; x: number; y: number } | null>(null);
  const [sectionsOffered, setSectionsOffered] = useState(() => { try { return localStorage.getItem(SECTIONS_OFFERED) === '1'; } catch { return false; } });
  const [folded, setFolded] = useState<ReadonlySet<string>>(() => new Set(view.collapsed));
  useEffect(() => { if (view.collapsed) setFolded(new Set(view.collapsed)); }, [view.collapsed]);
  const saveFolded = (next: Set<string>) => { setFolded(next); onChangeView?.({ collapsed: [...next] }); };
  const toggle = (id: string) => { const next = new Set(folded); if (!next.delete(id)) next.add(id); saveFolded(next); };

  const sortedSections = useMemo(() => [...sections].sort((a, b) => a.sortOrder - b.sortOrder || names.compare(a.name, b.name)), [sections]);
  const sortedSubsections = useMemo(() => [...subsections].sort((a, b) => a.sortOrder - b.sortOrder || names.compare(a.name, b.name)), [subsections]);
  const inLifecycle = useMemo(() => projects.filter((p) => (p.lifecycle ?? 'active') === lifecycleFilter), [projects, lifecycleFilter]);
  const shown = useMemo(() => inLifecycle
    .filter((p) => (!filter.mine || p.personallyInvolved) && (!needle || p.name.toLowerCase().includes(needle) || p.description?.toLowerCase().includes(needle)))
    .sort((a, b) => names.compare(a.name, b.name)), [inLifecycle, filter, needle]);

  const manage = canManageHierarchy && !readOnlyOrg && lifecycleFilter === 'active';
  const openSection = sortedSections.find((s) => s.id === folderId);
  const openSubsection = sortedSubsections.find((s) => s.id === folderId);
  const known = new Set(sections.map((s) => s.id));
  const knownSub = new Set(subsections.map((s) => s.id));
  /** A Project whose Section this person's list does not hold still shows, at the top. */
  const placeOf = (p: ProjectBrowserItem) => (p.sectionId && known.has(p.sectionId) ? (p.subsectionId && knownSub.has(p.subsectionId) ? p.subsectionId : p.sectionId) : null);

  const { rows, folderIds } = useMemo(() => {
    const list: Row[] = [];
    const folders: string[] = [];
    if (lifecycleFilter !== 'active') return { rows: shown.map((project): Row => ({ project, depth: 0 })), folderIds: folders };
    const inside = new Map<string | null, ProjectBrowserItem[]>();
    for (const project of shown) inside.set(placeOf(project), [...(inside.get(placeOf(project)) ?? []), project]);
    const putProjects = (id: string | null, depth: number) => { for (const project of inside.get(id) ?? []) list.push({ project, depth }); };
    const putFolder = (folder: Folder, depth: number): void => {
      const { id } = folder.model;
      const subs = folder.kind === 'section' ? sortedSubsections.filter((sub) => sub.sectionId === id) : [];
      const count = (inside.get(id)?.length ?? 0) + subs.reduce((sum, sub) => sum + (inside.get(sub.id)?.length ?? 0), 0);
      // Empty folders help only the people who arrange them, and never while searching.
      if (!count && (narrowed || !canManageHierarchy)) return;
      folders.push(id);
      list.push({ folder, depth, count, folders: subs.length });
      if (tiles || (folded.has(id) && !narrowed)) return;
      for (const sub of subs) putFolder({ kind: 'subsection', model: sub }, depth + 1);
      putProjects(id, depth + 1);
    };
    if (tiles && narrowed) {
      const reach = openSubsection ? new Set([openSubsection.id]) : openSection ? new Set([openSection.id, ...sortedSubsections.filter((s) => s.sectionId === openSection.id).map((s) => s.id)]) : null;
      for (const project of shown) if (!reach || reach.has(placeOf(project) ?? '')) list.push({ project, depth: 0 });
    } else if (openSubsection) putProjects(openSubsection.id, 0);
    else if (openSection) {
      for (const sub of sortedSubsections.filter((s) => s.sectionId === openSection.id)) putFolder({ kind: 'subsection', model: sub }, 0);
      putProjects(openSection.id, 0);
    } else {
      for (const section of sortedSections) putFolder({ kind: 'section', model: section }, 0);
      putProjects(null, 0);
    }
    return { rows: list, folderIds: folders };
  }, [shown, lifecycleFilter, sortedSections, sortedSubsections, folderId, folded, narrowed, tiles, canManageHierarchy]);
  const idOf = (row: Row) => ('project' in row ? row.project.id : row.folder.model.id);
  const rowIds = rows.map(idOf);
  const projectById = new Map(projects.map((p) => [p.id, p]));

  const box = useRef<HTMLDivElement | null>(null);
  const focusRow = (id: string | undefined) => {
    const row = id ? box.current?.querySelector<HTMLElement>(`[data-row="${CSS.escape(id)}"]`) : null;
    row?.focus({ preventScroll: true });
    row?.scrollIntoView({ block: 'nearest' });
  };
  const choose = (id: string, event?: { shiftKey: boolean; ctrlKey: boolean; metaKey: boolean }) => {
    if (event?.shiftKey && last && rowIds.includes(last)) {
      const [a, b] = [rowIds.indexOf(last), rowIds.indexOf(id)];
      const range = rowIds.slice(Math.min(a, b), Math.max(a, b) + 1);
      setSelected(projectById.has(id) && projectById.has(last) ? range.filter((one) => projectById.has(one)) : range);
      return;
    }
    if (event?.ctrlKey || event?.metaKey) setSelected((before) => (before.includes(id) ? before.filter((one) => one !== id) : [...before, id]));
    else setSelected([id]);
    setLast(id);
  };
  const keys = useRowKeys((row, event) => choose(row.dataset.row!, { shiftKey: event.shiftKey, ctrlKey: false, metaKey: false }), tiles);
  const scroll = useRememberedScroll(`projects:${place}:${tiles ? 'tiles' : 'details'}`);
  const shownPlace = useRef<string | null>(null);
  useEffect(() => {
    // The Projects may still be loading, so this waits for the first rows.
    if (shownPlace.current === place || !rowIds.length) return;
    const before = shownPlace.current;
    shownPlace.current = place;
    const known = selected.find((id) => rowIds.includes(id));
    if (known) setLast(known);
    if (document.activeElement === document.body && (known || before !== null)) focusRow(known ?? rowIds[0]);
  });

  const openMoveDialog = (targets: ProjectBrowserItem[]) => {
    setMoveTargets(targets);
    setMoveSectionId(targets.length === 1 ? targets[0]!.sectionId ?? '' : '');
    setMoveSubsectionId(targets.length === 1 ? targets[0]!.subsectionId ?? '' : '');
  };
  const handleMoveConfirm = async () => {
    if (!onMoveProject) return;
    setBusy(true);
    try {
      for (const project of moveTargets) await onMoveProject(project.id, moveSectionId || null, moveSectionId && moveSubsectionId ? moveSubsectionId : null, project.hierarchyRevision);
      setMoveTargets([]);
      setSelected([]);
    } finally {
      setBusy(false);
    }
  };
  const reorder = async (list: Array<{ id: string }>, index: number, by: -1 | 1, sectionId?: string) => {
    if (!onReorderHierarchy || !list[index + by]) return;
    const ids = moveItem(list.map((item) => item.id), index, index + by);
    setBusy(true);
    try {
      await onReorderHierarchy(sectionId ? { sectionId, subsectionIds: ids } : { sectionIds: ids });
    } finally {
      setBusy(false);
    }
  };

  // One drag carries either Projects, which change Section, or a Section, which changes position.
  const drag = useItemDrag<{ project: ProjectBrowserItem } | { sectionId: string }>();
  const canMove = (p: ProjectBrowserItem) => Boolean(onMoveProject) && p.effectiveAccess === 'full' && !readOnlyOrg && !isOffline && (p.lifecycle ?? 'active') === 'active';
  const canPin = (p: ProjectBrowserItem) => !readOnlyOrg && !isOffline && p.lifecycle !== 'trashed' && Boolean(onTogglePinProject);
  const projectDrag = (p: ProjectBrowserItem) => drag.source(canMove(p), () => (selected.includes(p.id) ? selected.map((id) => projectById.get(id)).filter((one): one is ProjectBrowserItem => Boolean(one) && canMove(one!)) : [p]).map((project) => ({ project })));
  const placeTarget = (sectionId: string | null, subsectionId: string | null) => drag.target(`${sectionId}/${subsectionId}`,
    (items) => {
      const [item] = items;
      if (!item) return null;
      if ('sectionId' in item) return sectionId && !subsectionId && item.sectionId !== sectionId ? 'move' : null;
      return items.some((one) => 'project' in one && ((one.project.sectionId ?? null) !== sectionId || (one.project.subsectionId ?? null) !== subsectionId)) ? 'move' : null;
    },
    (items) => {
      const [item] = items;
      if (!item) return;
      if ('sectionId' in item) {
        const ids = sortedSections.map((section) => section.id);
        void onReorderHierarchy?.({ sectionIds: moveItem(ids, ids.indexOf(item.sectionId), ids.indexOf(sectionId!)) });
        return;
      }
      void (async () => { for (const one of items) if ('project' in one) await onMoveProject?.(one.project.id, sectionId, subsectionId, one.project.hierarchyRevision); })();
    });

  const projectMenu = (project: ProjectBrowserItem): MenuItem[] => {
    const items: MenuItem[] = [];
    const lifecycle = project.lifecycle ?? 'active';
    const full = project.effectiveAccess === 'full' && !readOnlyOrg;
    const trashed = lifecycle === 'trashed';
    const pinned = Boolean(pinnedProjectIds?.has(project.id));
    const add = (group: string, id: string, label: string, icon: React.ReactNode, onSelect: () => void, more: Partial<MenuItem> = {}) => items.push({ group, id, label, icon, onSelect, ...more });
    const canEdit = (project.effectiveAccess === 'edit' || full) && !readOnlyOrg && !isOffline && lifecycle === 'active' && (!project.syncState || project.syncState === 'server_accepted');
    if (!trashed) add('open', 'open', 'Open', <FolderIcon size={14} />, () => onOpenProject(project.id), { hint: 'Enter' });
    if (canPin(project)) add('open', 'pin-toggle', pinned ? 'Unpin' : 'Pin', pinned ? <PinnedIcon size={14} /> : <PinIcon size={14} />, () => void onTogglePinProject!(project.id, project.name, pinned));
    if (onAddProjectToBoard && !trashed && !readOnlyOrg && !isOffline) add('open', 'board', 'Add to Board', <BoardsIcon size={14} />, () => onAddProjectToBoard(project.id, project.name));
    if (onCopyProjectLink && !trashed) add('open', 'copy-link', 'Copy Link', <LinkIcon size={14} />, () => onCopyProjectLink(project.id));
    if (canEdit && onUpdateProject) {
      add('edit', 'rename', 'Rename', <EditIcon size={14} />, () => setEditing({ project, part: 'name' }));
      add('edit', 'cover', project.thumbnailUrl ? 'Change cover…' : 'Add cover…', <PictureIcon size={14} />, () => setEditing({ project, part: 'cover' }));
    }
    if (canEdit && onEditProjectInformation) add('edit', 'information', 'Edit Project information', <FileTextOutlinedIcon size={14} />, () => onEditProjectInformation(project.id));
    // Reading out one's own work stays possible while the Organisation is read-only.
    if (onExportProject && project.effectiveAccess === 'full' && !trashed && !isOffline) add('manage', 'export', 'Export Project Data', <ExternalSquare size={14} />, () => onExportProject(project.id, project.name));
    if (!full) return items.map((item) => (OFTEN.has(item.id) ? item : { ...item, seldom: true }));
    if (lifecycle === 'active' && onMoveProject) add('manage', 'move', 'Move to Section…', <MoveIcon size={14} />, () => openMoveDialog([project]));
    if (lifecycle === 'active' && onArchiveProject) add('manage', 'archive', 'Archive', <StorageIcon size={14} />, () => void onArchiveProject(project.id));
    if (lifecycle !== 'active' && onRestoreProject) add('manage', 'restore', trashed ? 'Restore' : 'Restore to Active', <RefreshIcon size={14} />, () => void onRestoreProject(project.id));
    // It asks before the Project moves to Trash.
    if (!trashed && onTrashProject) add('trash', 'trash', 'Move to Trash…', <DeleteIcon size={14} />, () => setTrashTarget(project), { deleteShortcut: true, danger: true });
    return items.map((item) => (OFTEN.has(item.id) ? item : { ...item, seldom: true }));
  };
  const folderMenu = ({ kind, model }: Folder): MenuItem[] => {
    const items: MenuItem[] = [{ id: 'open', label: 'Open', onSelect: () => onOpenFolder?.(model.id) }];
    if (!manage) return items;
    const list = kind === 'section' ? sortedSections : sortedSubsections.filter((sub) => sub.sectionId === model.sectionId);
    const at = list.findIndex((one) => one.id === model.id);
    if (kind === 'section' && onCreateSubsection) items.push({ id: 'add-sub', label: 'Add Subsection', onSelect: () => { setAddSubTarget(model); setAddSubName(''); } });
    if (onReorderHierarchy && list.length > 1) {
      items.push({ id: 'up', label: 'Move up', disabled: busy || at === 0, onSelect: () => void reorder(list, at, -1, kind === 'subsection' ? model.sectionId : undefined) },
        { id: 'down', label: 'Move down', disabled: busy || at === list.length - 1, onSelect: () => void reorder(list, at, 1, kind === 'subsection' ? model.sectionId : undefined) });
    }
    if (kind === 'section') {
      if (onRenameSection) items.push({ id: 'rename', label: 'Rename Section', onSelect: () => { setRenameSectionTarget(model); setRenameSectionValue(model.name); } });
      if (onDeleteSection) items.push({ id: 'delete', label: 'Remove Section', onSelect: () => setDeleteSectionTarget(model) });
    } else {
      if (onRenameSubsection) items.push({ id: 'rename', label: 'Rename Subsection', onSelect: () => { setRenameSubTarget(model); setRenameSubValue(model.name); } });
      if (onDeleteSubsection) items.push({ id: 'delete', label: 'Remove Subsection', onSelect: () => setDeleteSubTarget(model) });
    }
    return items;
  };

  const chooseAll = () => { const all = rowIds.filter((id) => projectById.has(id)); setSelected(all.length ? all : rowIds); };
  const commonKeys = (event: React.KeyboardEvent<HTMLElement>, id: string, items: () => MenuItem[]) => {
    if (runSelectionShortcut(event, chooseAll, () => setSelected([])) || runContextActionShortcut(event, items, false)) return true;
    const anchor = contextMenuKeyboardAnchor(event);
    if (anchor) setMenu({ id, ...anchor });
    return Boolean(anchor) || event.altKey || event.ctrlKey || event.metaKey;
  };
  const rightClick = (id: string) => (event: React.MouseEvent) => { event.preventDefault(); if (!selected.includes(id)) choose(id); setMenu({ id, x: event.clientX, y: event.clientY }); };
  const toParent = (id: string) => {
    const at = rowIds.indexOf(id);
    for (let i = at - 1; i >= 0; i -= 1) if ('folder' in rows[i]! && rows[i]!.depth < rows[at]!.depth) { choose(rowIds[i]!); focusRow(rowIds[i]); return; }
  };
  const projectEvents = (project: ProjectBrowserItem): React.HTMLAttributes<HTMLDivElement> => {
    const open = () => { if (project.lifecycle !== 'trashed') onOpenProject(project.id); };
    return {
      ...projectDrag(project),
      onClick: (event) => { if (phone) open(); else choose(project.id, event); },
      onDoubleClick: () => { if (!phone) open(); },
      onContextMenu: rightClick(project.id),
      onKeyDown: (event) => {
        if (event.target !== event.currentTarget || commonKeys(event, project.id, () => projectMenu(project))) return;
        if (event.key === 'Enter') { event.preventDefault(); open(); }
        else if (event.key === 'ArrowLeft' && !tiles) { event.preventDefault(); toParent(project.id); }
      }
    };
  };
  const folderEvents = (folder: Folder): React.HTMLAttributes<HTMLDivElement> => {
    const { id } = folder.model;
    const sectionId = folder.kind === 'section' ? id : folder.model.sectionId;
    return {
      ...drag.source(Boolean(folder.kind === 'section' && manage && onReorderHierarchy && sortedSections.length > 1), () => [{ sectionId: id }]),
      ...placeTarget(sectionId, folder.kind === 'section' ? null : id),
      onClick: (event) => { if (!phone) choose(id, event); else if (tiles) onOpenFolder?.(id); else toggle(id); },
      onDoubleClick: () => { if (!phone) onOpenFolder?.(id); },
      onContextMenu: rightClick(id),
      onKeyDown: (event) => {
        if (event.target !== event.currentTarget || commonKeys(event, id, () => folderMenu(folder))) return;
        const open = narrowed || !folded.has(id);
        if (event.key === 'Enter') { event.preventDefault(); onOpenFolder?.(id); }
        else if (tiles) return;
        else if (event.key === ' ' || (event.key === 'ArrowRight' && !open) || (event.key === 'ArrowLeft' && open && !narrowed)) { event.preventDefault(); toggle(id); }
        else if (event.key === 'ArrowRight') { event.preventDefault(); const next = rowIds[rowIds.indexOf(id) + 1]; if (next) { choose(next); focusRow(next); } }
        else if (event.key === 'ArrowLeft') { event.preventDefault(); toParent(id); }
      }
    };
  };

  const facts1 = (project: ProjectBrowserItem) => {
    const storage = view.showStorage ? facts?.get(project.id)?.storage.map((kind) => STORAGE_NAMES[kind] ?? kind).join(', ') : undefined;
    return { description: view.showDescription ? project.description || undefined : undefined, storage: storage || undefined };
  };
  const waiting = (project: ProjectBrowserItem) => (project.syncState && project.syncState !== 'server_accepted' ? <span data-testid={`project-pending-sync-${project.id}`}><StatusPill tone="warning">Not sent yet</StatusPill></span> : null);
  const tools = (label: string, items: MenuItem[], pin?: ProjectBrowserItem) => (
    <div role={tiles ? undefined : 'gridcell'} className="cw-ws-tools" onClick={(event) => event.stopPropagation()} onDoubleClick={(event) => event.stopPropagation()}>
      {pin && canPin(pin) ? <PinToggle pinned={Boolean(pinnedProjectIds?.has(pin.id))} itemLabel={pin.name} visibility="reveal" testId={`project-pin-btn-${pin.id}`} onToggle={() => void onTogglePinProject!(pin.id, pin.name, Boolean(pinnedProjectIds?.has(pin.id)))} /> : null}
      {items.length ? <PopoverMenu triggerLabel="⋯" inRow ariaLabel={label} items={items} /> : null}
    </div>
  );
  const countText = (row: { count: number; folders: number }) => [row.folders ? `${row.folders} ${row.folders === 1 ? 'Subsection' : 'Subsections'}` : '', `${row.count} ${row.count === 1 ? 'Project' : 'Projects'}`].filter(Boolean).join(', ');
  const labelOf = ({ kind, model }: Folder) => `${kind === 'section' ? 'Section' : 'Subsection'} actions for ${model.name}`;
  const whereIs = (project: ProjectBrowserItem) => [sections.find((s) => s.id === project.sectionId)?.name, subsections.find((s) => s.id === project.subsectionId)?.name].filter(Boolean).join(' / ');
  /** The name and the picture open the Project with one click. The rest of the row only chooses it. */
  const opens = (project: ProjectBrowserItem) => (project.lifecycle === 'trashed' ? {} : {
    onClick: (event: React.MouseEvent) => { if (event.ctrlKey || event.metaKey || event.shiftKey) return; event.stopPropagation(); choose(project.id); onOpenProject(project.id); }
  });
  const renderRow = (row: Row) => {
    if ('project' in row) {
      const { project, depth } = row;
      const { description, storage } = facts1(project);
      return (
        <div key={project.id} role="row" aria-level={depth + 1} aria-selected={selected.includes(project.id)} className="cw-pinnable-row cw-project-row" data-row={project.id} data-testid={`project-row-${project.id}`} style={{ '--cw-depth': depth } as React.CSSProperties} {...projectEvents(project)}>
          <div role="gridcell" className="cw-project-main">
            <span className="cw-project-open" {...opens(project)}><ProjectMark name={project.name} url={project.thumbnailUrl} /></span>
            <span className="cw-project-names"><span className="cw-project-open" data-testid={`project-name-${project.id}`} title={project.name} {...opens(project)}>{project.name}</span>{description ? <span className="cw-quiet" data-testid={`project-description-${project.id}`} title={description}>{description}</span> : null}</span>
            {waiting(project)}
          </div>
          {storage ? <div role="gridcell" className="cw-project-storage" data-testid={`project-storage-${project.id}`}>{storage}</div> : null}
          {tools(`More actions for ${project.name}`, projectMenu(project), project)}
        </div>
      );
    }
    const { folder, depth } = row;
    const { id, name } = folder.model;
    const open = narrowed || !folded.has(id);
    return (
      <div key={id} role="row" aria-level={depth + 1} aria-expanded={open} aria-selected={selected.includes(id)} className="cw-group-row" data-depth={Math.min(depth, 1)} data-row={id} data-testid={`hierarchy-${folder.kind}-${id}`} style={{ '--cw-depth': depth } as React.CSSProperties} {...folderEvents(folder)}>
        <div role="gridcell" className="cw-project-main">
          <AntButton type="text" size="small" className="cw-fold" aria-label={`${open ? 'Collapse' : 'Expand'} ${name}`} disabled={narrowed} onClick={(event) => { event.stopPropagation(); toggle(id); }} onDoubleClick={(event) => event.stopPropagation()}><ChevronIcon expanded={open} size={12} /></AntButton>
          <span className="cw-group-name" title={name}>{name}</span><span className="cw-quiet" title={countText(row)}>({row.count})<span className="cw-sr-only"> {row.count === 1 ? 'Project' : 'Projects'}</span></span>
        </div>
        <OpenButton name={name} onOpen={() => onOpenFolder?.(id)} />
        {tools(labelOf(folder), folderMenu(folder))}
      </div>
    );
  };
  const renderTile = (row: Row) => {
    if ('project' in row) {
      const { project } = row;
      const { description, storage } = facts1(project);
      return <ExplorerTile key={project.id} id={project.id} kind="project" name={project.name} testId={`project-row-${project.id}`} selected={selected.includes(project.id)} icon={<ProjectMark name={project.name} url={project.thumbnailUrl} large />}
        note={narrowed ? whereIs(project) : undefined} marks={waiting(project)} tools={tools(`More actions for ${project.name}`, projectMenu(project), project)}
        description={description ? <span title={description}>{description}</span> : undefined} storage={storage} {...projectEvents(project)} {...(project.lifecycle === 'trashed' ? {} : {
          onClick: (event: React.MouseEvent<HTMLDivElement>) => {
            // As in the list: the picture and the name open, the space around them chooses.
            if (event.target instanceof Element && event.target.closest('.cw-tile-icon, .cw-tile-title > strong') && !event.ctrlKey && !event.metaKey && !event.shiftKey) { choose(project.id); onOpenProject(project.id); }
            else if (phone) onOpenProject(project.id);
            else choose(project.id, event);
          }
        })} />;
    }
    const { folder } = row;
    return <ExplorerTile key={folder.model.id} id={folder.model.id} kind="folder" name={folder.model.name} testId={`hierarchy-${folder.kind}-${folder.model.id}`} selected={selected.includes(folder.model.id)} icon={<FolderMark size={40} />}
      note={countText(row)} tools={tools(labelOf(folder), folderMenu(folder))} {...folderEvents(folder)} />;
  };

  const chosen = selected.filter((id) => rowIds.includes(id)).map((id) => projectById.get(id));
  const chosenProjects = chosen.filter((p): p is ProjectBrowserItem => Boolean(p));
  const mixed = chosenProjects.length !== chosen.length;
  const allPinned = chosenProjects.every((p) => pinnedProjectIds?.has(p.id));
  const clearFilters = () => { setFilter({}); setSearch(''); };
  const chips = [
    ...(filter.mine ? [{ id: 'mine', label: 'Projects I work on', onRemove: () => setFilter({}) }] : [])
  ];
  const menuProject = menu ? projectById.get(menu.id) : undefined;
  const menuRow = menu ? rows.find((row) => idOf(row) === menu.id) : undefined;
  const menuItems = menuProject ? projectMenu(menuProject) : menuRow && 'folder' in menuRow ? folderMenu(menuRow.folder) : [];
  const missing = Boolean(folderId && !openSection && !openSubsection && loadState === 'ready' && sections.length > 0);
  const empty = inLifecycle.length === 0 && (lifecycleFilter !== 'active' || sections.length === 0 || !canManageHierarchy);
  const activeCount = useMemo(() => projects.filter((p) => (p.lifecycle ?? 'active') === 'active').length, [projects]);
  const archivedCount = useMemo(() => projects.filter((p) => (p.lifecycle ?? 'active') === 'archived').length, [projects]);
  const trashedCount = useMemo(() => projects.filter((p) => (p.lifecycle ?? 'active') === 'trashed').length, [projects]);
  /** Only where a list is long enough to look for a Project in it. */
  const recent = lifecycleFilter === 'active' && !folderId && !narrowed && inLifecycle.length > 8 ? recentProjectIds.flatMap((id) => inLifecycle.find((p) => p.id === id) ?? []).slice(0, 4) : [];
  const offerSections = manage && Boolean(onCreateSection) && !sectionsOffered && loadState === 'ready' && sections.length === 0 && inLifecycle.length > 1;
  const modalSubsections = moveSectionId ? sortedSubsections.filter((s) => s.sectionId === moveSectionId) : [];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-3)' }}>
      <div className="cw-projects-head" style={{ alignItems: 'flex-start' }}>
        {headingLevel === 2 ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            {folderId && onOpenFolder ? (
              <Button variant="secondary" onClick={() => onOpenFolder(openSubsection ? openSubsection.sectionId : null)}>← Back</Button>
            ) : null}
            <h2 style={{ margin: 0 }}>{openSubsection?.name ?? openSection?.name ?? 'Projects'}</h2>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <h1 style={{ margin: 0 }}>{openSubsection?.name ?? openSection?.name ?? 'Projects'}</h1>
            {!openSection && !openSubsection ? (
              <p className="cw-note" style={{ margin: 0 }}>Your studio’s Projects, with their files, folders, and teams.</p>
            ) : null}
          </div>
        )}
        <div className="cw-projects-new">
          {canCreateProject && onOpenNewProject && lifecycleFilter === 'active' ? <Button variant="primary" data-testid="new-project-button" onClick={onOpenNewProject}>+ New Project</Button> : null}
          {manage && onCreateSection ? <OverflowMenu label="Projects page actions" actions={[{ id: 'add-section', label: 'Add Section', onSelect: () => { setNewSectionName(''); setAddingSection(true); } }]} /> : null}
        </div>
      </div>

      <div className="cw-projects-subbar" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 'var(--cw-space-3)' }}>
        {toolbarStart}
        {onChangeLifecycleFilter ? (
          <SegmentedControl ariaLabel="Project lifecycle filter" value={lifecycleFilter} onChange={onChangeLifecycleFilter} options={[
            { id: 'active', label: activeCount > 0 ? `Active (${activeCount})` : 'Active', testId: 'projects-filter-active' },
            { id: 'archived', label: archivedCount > 0 ? `Archived (${archivedCount})` : 'Archived', testId: 'projects-filter-archived' },
            { id: 'trashed', label: trashedCount > 0 ? `Trash (${trashedCount})` : 'Trash', testId: 'projects-filter-trashed' }]} />
        ) : null}
        <ViewPanel plain ariaLabel="View" testId="projects-view" count={chips.length}>
          <LayoutChoice value={tiles ? 'tiles' : 'details'} onChange={(viewMode) => onChangeView?.({ viewMode })} />
          <ShowChoice heading="Show" options={[['description', 'Description'], ['storage', 'Storage']]} shown={(id) => Boolean(id === 'description' ? view.showDescription : view.showStorage)} onToggle={(id, on) => onChangeView?.(id === 'description' ? { showDescription: on } : { showStorage: on })} />
          {tiles || !folderIds.length ? null : <FoldChoice expanded={narrowed || !folderIds.some((id) => folded.has(id))} collapsed={narrowed || folderIds.every((id) => folded.has(id))} onExpand={() => saveFolded(new Set())} onCollapse={() => saveFolded(new Set([...sections, ...subsections].map((s) => s.id)))} />}
          <div className="cw-view-group"><strong>Only</strong><Checkbox checked={Boolean(filter.mine)} onChange={(event) => setFilter({ mine: event.target.checked || undefined })}>Projects I work on</Checkbox></div>
          <Button data-testid="reset-view" onClick={() => { setFolded(new Set()); onChangeView?.({ viewMode: 'details', showDescription: false, showStorage: false, collapsed: [] }); }}>Reset View</Button>
        </ViewPanel>
        {!hideToolbarSearch ? (
          <div style={{ marginLeft: 'auto' }}>
            <FindField label="Search Projects" value={search} onChange={setSearch} testId="projects-search" />
          </div>
        ) : null}
      </div>

      <FilterChips chips={chips} onClear={clearFilters} />
      {lifecycleFilter === 'trashed' && inLifecycle.length ? <p className="cw-note">Deleted Projects stay in Trash for 30 days. The files in your storage are never deleted.</p> : null}

      {recent.length ? (
        <nav className="cw-recent" aria-label="Recent Projects" data-testid="recent-projects">
          <span className="cw-quiet">Recent</span>
          {recent.map((project) => <Button key={project.id} title={whereIs(project) ? `${project.name}, in ${whereIs(project)}` : project.name} onClick={() => onOpenProject(project.id)}><ProjectMark name={project.name} url={project.thumbnailUrl} /><span>{project.name}</span></Button>)}
        </nav>
      ) : null}
      {offerSections ? (
        <Alert type="info" showIcon data-testid="offer-sections" title="Sort your Projects into Sections, for example Residential or Interiors." closable={{ onClose: () => { setSectionsOffered(true); try { localStorage.setItem(SECTIONS_OFFERED, '1'); } catch { /* it is offered again */ } } }}
          action={<Button onClick={() => { setNewSectionName(''); setAddingSection(true); }}>Add Section</Button>} />
      ) : null}

      {projects.length === 0 && loadState !== 'ready' ? (
        <ListStatus state={loadState} label="Projects" rowHeight={48} onRetry={onReload} />
      ) : missing ? (
        <ContextualState kind="unavailable" headingLevel={2} title="This Section is not here any more" message="It was removed or renamed. Its Projects are still in the list." action={<Button onClick={() => onOpenFolder?.(null)}>All Projects</Button>} />
      ) : empty ? (
        lifecycleFilter === 'active' ? (
          <ContextualState kind="empty" title="No active Projects yet" message="A Project keeps the files, Tasks, Meetings and Notes of one job together. Every Project you can open shows here."
            action={canCreateProject && onOpenNewProject ? <Button variant="primary" onClick={onOpenNewProject}>+ New Project</Button> : undefined} />
        ) : (
          <ContextualState kind="empty" title={lifecycleFilter === 'archived' ? 'No archived Projects' : 'Trash is empty'}
            message={lifecycleFilter === 'archived' ? 'Archived Projects remain viewable read-only here until restored.' : 'Projects stay in Trash for 30 days. Their files stay in your storage.'} />
        )
      ) : (
        <div className={tiles ? 'cw-tiles' : 'cw-project-list'} role={tiles ? 'grid' : 'treegrid'} aria-multiselectable aria-label="Projects" data-testid={sections.length ? 'shared-hierarchy-sections' : undefined}
          onFocus={keys.onFocus} onKeyDown={keys.onKeyDown} onScroll={scroll.onScroll} ref={(node) => { box.current = node; keys.ref.current = node; scroll.ref(node); }}>
          {tiles ? (
            <div className="cw-tile-grid" role="presentation">{rows.map(renderTile)}</div>
          ) : rows.map(renderRow)}
          {drag.active && sections.length && !folderId ? <div className="cw-ws-none" data-testid="hierarchy-ungrouped" {...placeTarget(null, null)}>Drop here to take a Project out of its Section</div> : null}
          {!rows.length ? <p className="cw-ws-none">{narrowed ? <>No Project matches. <Button variant="ghost" onClick={clearFilters}>Clear search and filters</Button></> : 'No Projects here yet.'}</p> : null}
        </div>
      )}

      {chosen.length > 1 ? (
        <SelectionBar count={chosen.length} noun={mixed ? 'item' : 'Project'} onClear={() => setSelected([])}>
          {onTogglePinProject ? <Button disabled={mixed || !chosenProjects.every(canPin)} title={mixed ? 'A Section cannot be pinned. Choose Projects only.' : undefined}
            onClick={() => void (async () => { for (const p of chosenProjects) if (Boolean(pinnedProjectIds?.has(p.id)) === allPinned) await onTogglePinProject(p.id, p.name, allPinned); })()}>{allPinned && !mixed ? 'Unpin' : 'Pin'}</Button> : null}
          {onMoveProject && lifecycleFilter === 'active' ? <Button disabled={mixed || !chosenProjects.every(canMove)} title={mixed ? 'Choose Projects only.' : chosenProjects.every(canMove) ? undefined : 'You need Full access to every chosen Project.'} onClick={() => openMoveDialog(chosenProjects)}>Move…</Button> : null}
        </SelectionBar>
      ) : null}
      <ContextMenu open={menuItems.length > 0} x={menu?.x ?? 0} y={menu?.y ?? 0} ariaLabel={menuProject ? `Project actions for ${menuProject.name}` : 'Section actions'} items={menuItems} onClose={() => setMenu(null)} />

      {editing && onUpdateProject ? <EditProjectDialog project={editing.project} part={editing.part} onSave={(patch) => onUpdateProject(editing.project.id, patch)} onClose={() => setEditing(null)} /> : null}

      <Dialog
        open={moveTargets.length > 0}
        title={moveTargets.length === 1 ? `Move ${moveTargets[0]!.name}` : `Move ${moveTargets.length} Projects`}
        description="A Project is in one place, and it is the same for everyone."
        onClose={() => setMoveTargets([])}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-3)' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
            <label htmlFor="cw-move-section" style={{ fontSize: '13px', fontWeight: 500 }}>
              Section
            </label>
            <Select
              id="cw-move-section"
              value={moveSectionId}
              onChange={(value: string) => {
                setMoveSectionId(value);
                setMoveSubsectionId('');
              }}
              style={{ minWidth: 120 }}
            >
              <Select.Option value="">Not in a Section</Select.Option>
              {sortedSections.map((sec) => (
                <Select.Option key={sec.id} value={sec.id}>
                  {sec.name}
                </Select.Option>
              ))}
            </Select>
          </div>

          {moveSectionId && modalSubsections.length > 0 ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
              <label htmlFor="cw-move-subsection" style={{ fontSize: '13px', fontWeight: 500 }}>
                Subsection (optional)
              </label>
              <Select
                id="cw-move-subsection"
                value={moveSubsectionId}
                onChange={(value: string) => setMoveSubsectionId(value)}
                style={{ minWidth: 120 }}
              >
                <Select.Option value="">Direct in Section</Select.Option>
                {modalSubsections.map((sub) => (
                  <Select.Option key={sub.id} value={sub.id}>
                    {sub.name}
                  </Select.Option>
                ))}
              </Select>
            </div>
          ) : null}

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 'var(--cw-space-2)' }}>
            <Button variant="secondary" onClick={() => setMoveTargets([])}>
              Cancel
            </Button>
            <Button variant="primary" disabled={busy} onClick={() => void handleMoveConfirm()}>
              Move
            </Button>
          </div>
        </div>
      </Dialog>

      <Dialog open={addingSection} title="Add Section" onClose={() => setAddingSection(false)}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const trimmed = newSectionName.trim();
            if (!trimmed || busy || !onCreateSection) return;
            setBusy(true);
            Promise.resolve(onCreateSection(trimmed))
              .then(() => setAddingSection(false))
              .finally(() => setBusy(false));
          }}
          style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-3)' }}
        >
          <TextField label="Section name" value={newSectionName} onChange={(e) => setNewSectionName(e.target.value)} required />
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 'var(--cw-space-2)' }}>
            <Button variant="secondary" onClick={() => setAddingSection(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" data-testid="add-section-btn" disabled={busy || !newSectionName.trim()}>
              Add Section
            </Button>
          </div>
        </form>
      </Dialog>

      <Dialog
        open={Boolean(addSubTarget)}
        title={addSubTarget ? `Add Subsection in ${addSubTarget.name}` : 'Add Subsection'}
        onClose={() => setAddSubTarget(null)}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-3)' }}>
          <TextField
            label="Subsection name"
            value={addSubName}
            onChange={(e) => setAddSubName(e.target.value)}
            required
          />
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 'var(--cw-space-2)' }}>
            <Button variant="secondary" onClick={() => setAddSubTarget(null)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              disabled={busy || !addSubName.trim()}
              onClick={() => {
                if (!addSubTarget || !onCreateSubsection || !addSubName.trim()) return;
                setBusy(true);
                Promise.resolve(onCreateSubsection(addSubTarget.id, addSubName.trim()))
                  .then(() => setAddSubTarget(null))
                  .finally(() => setBusy(false));
              }}
            >
              Create Subsection
            </Button>
          </div>
        </div>
      </Dialog>

      <Dialog
        open={Boolean(renameSectionTarget)}
        title="Rename Section"
        onClose={() => setRenameSectionTarget(null)}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-3)' }}>
          <TextField
            label="Section name"
            value={renameSectionValue}
            onChange={(e) => setRenameSectionValue(e.target.value)}
            required
          />
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 'var(--cw-space-2)' }}>
            <Button variant="secondary" onClick={() => setRenameSectionTarget(null)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              disabled={busy || !renameSectionValue.trim()}
              onClick={() => {
                if (!renameSectionTarget || !onRenameSection || !renameSectionValue.trim()) return;
                setBusy(true);
                Promise.resolve(
                  onRenameSection(
                    renameSectionTarget.id,
                    renameSectionValue.trim(),
                    renameSectionTarget.rowRevision
                  )
                )
                  .then(() => setRenameSectionTarget(null))
                  .finally(() => setBusy(false));
              }}
            >
              Save
            </Button>
          </div>
        </div>
      </Dialog>

      <Dialog
        open={Boolean(renameSubTarget)}
        title="Rename Subsection"
        onClose={() => setRenameSubTarget(null)}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-3)' }}>
          <TextField
            label="Subsection name"
            value={renameSubValue}
            onChange={(e) => setRenameSubValue(e.target.value)}
            required
          />
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 'var(--cw-space-2)' }}>
            <Button variant="secondary" onClick={() => setRenameSubTarget(null)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              disabled={busy || !renameSubValue.trim()}
              onClick={() => {
                if (!renameSubTarget || !onRenameSubsection || !renameSubValue.trim()) return;
                setBusy(true);
                Promise.resolve(
                  onRenameSubsection(renameSubTarget.id, renameSubValue.trim(), renameSubTarget.rowRevision)
                )
                  .then(() => setRenameSubTarget(null))
                  .finally(() => setBusy(false));
              }}
            >
              Save
            </Button>
          </div>
        </div>
      </Dialog>

      <ConfirmDialog
        open={Boolean(deleteSectionTarget)}
        title={deleteSectionTarget ? `Remove Section "${deleteSectionTarget.name}"?` : 'Remove Section'}
        consequence="All Projects in this Section and its Subsections will no longer be in a Section. No Projects or permissions will be deleted."
        confirmLabel="Remove Section"
        destructive
        onCancel={() => setDeleteSectionTarget(null)}
        onConfirm={() => {
          if (!deleteSectionTarget || !onDeleteSection) return;
          setBusy(true);
          Promise.resolve(onDeleteSection(deleteSectionTarget.id))
            .then(() => setDeleteSectionTarget(null))
            .finally(() => setBusy(false));
        }}
      />

      <ConfirmDialog
        open={Boolean(deleteSubTarget)}
        title={deleteSubTarget ? `Remove Subsection "${deleteSubTarget.name}"?` : 'Remove Subsection'}
        consequence="All Projects in this Subsection will move directly into its parent Section. No Projects or permissions will be deleted."
        confirmLabel="Remove Subsection"
        destructive
        onCancel={() => setDeleteSubTarget(null)}
        onConfirm={() => {
          if (!deleteSubTarget || !onDeleteSubsection) return;
          setBusy(true);
          Promise.resolve(onDeleteSubsection(deleteSubTarget.id))
            .then(() => setDeleteSubTarget(null))
            .finally(() => setBusy(false));
        }}
      />

      <ConfirmDialog
        open={Boolean(trashTarget)}
        title={trashTarget ? `Move "${trashTarget.name}" to Trash?` : 'Move Project to Trash'}
        consequence="It stays in Trash for 30 days. Then its Tasks, Notes and Meetings are deleted for good. The files in your storage are never deleted."
        confirmLabel="Move to Trash"
        destructive
        onCancel={() => setTrashTarget(null)}
        onConfirm={() => {
          if (!trashTarget || !onTrashProject) return;
          setBusy(true);
          Promise.resolve(onTrashProject(trashTarget.id))
            .then(() => setTrashTarget(null))
            .finally(() => setBusy(false));
        }}
      />
    </div>
  );
};
