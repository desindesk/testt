import React, { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Button as AntButton, Checkbox, Collapse, Select, Tooltip, type CollapseProps } from 'antd';
import { moveItem } from '@cwos/domain';
import { PageHead } from '../components/PageHead';
import { Button } from '../components/Button';
import {
  AddSubsectionIcon,
  ArchiveIcon,
  ArrowDownIcon,
  ArrowLeft,
  ArrowUpIcon,
  BoardsIcon,
  DeleteIcon,
  DetailsViewIcon,
  EditIcon,
  ExternalSquare,
  FolderIcon,
  LinkIcon,
  MoveIcon,
  OpenFolderIcon,
  PictureIcon,
  PinIcon,
  PinnedIcon,
  RestoreRecordIcon,
  SectionIcon,
  SettingsIcon,
  SortAscIcon,
  SortDescIcon,
  StorageIcon
} from '../components/Icons';
import { StatusPill, TextField } from '../components/InputsAndPills';
import { ListStatus, type ListLoadState } from '../components/Loading';
import {
  ConfirmDialog,
  ContextMenu,
  contextMenuKeyboardAnchor,
  Dialog,
  PopoverMenu,
  runContextActionShortcut,
  runSelectionShortcut,
  type MenuItem
} from '../components/Overlays';
import { PinToggle } from '../components/PinToggle';
import { SelectionBar } from '../components/SelectionBar';
import { ContextualState } from '../components/StructureAndForms';
import { showToast } from '../components/Toast';
import { useItemDrag } from '../components/useItemDrag';
import { useNarrow } from '../components/useNarrow';
import { useRemembered, useRememberedScroll } from '../components/useRemembered';
import { useRowKeys } from '../components/useRowKeys';
import { ViewChoice, ViewPanel } from '../components/ViewPanel';
import { ExplorerTile, FoldChoice, LayoutChoice, ShowChoice } from '../explorer/Explorer';
import { ProjectMark } from '../explorer/ProjectMark';
import type { ProjectFacts, ProjectsSortBy, ProjectsViewPreferences, TrashSortBy } from '../explorer/projectFacts';
import { useProvideHeaderSearch } from '../shell/headerSearch';
import { formatDate } from '../components/dateTime';
import { EditProjectDialog } from './EditProjectDialog';
import { StorageProviderBadge } from './FileParts';
import { computeTrashRetention, getSubsectionDepth, naturalCollator, sortProjects, sortTrashedProjects } from './projectsHelpers';
import type { ProjectBrowserItem, ProjectLifecycleState, ProjectSectionModel, ProjectSubsectionModel } from './ProjectsTypes';

export interface ProjectsBrowserViewProps {
  /** Projects, Others and All of My Work. */
  switcher?: React.ReactNode;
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
  /** Kept optional for backward compatibility; Recent Projects block is removed per specification §05. */
  recentProjectIds?: readonly string[];
  onOpenProject: (projectId: string) => void;
  onOpenProjectSettings?: (projectId: string) => void;
  onOpenOriginalLocation?: (projectId: string, projectName: string) => Promise<void> | void;
  onOpenStorageConnections?: () => void;
  pinnedProjectIds?: ReadonlySet<string>;
  onTogglePinProject?: (projectId: string, projectName: string, currentlyPinned: boolean) => Promise<void> | void;
  onCreateSection?: (name: string) => Promise<void> | void;
  onRenameSection?: (sectionId: string, name: string, expectedRevision: number) => Promise<void> | void;
  onDeleteSection?: (sectionId: string) => Promise<void> | void;
  onCreateSubsection?: (sectionId: string, name: string, parentSubsectionId?: string | null) => Promise<void> | void;
  onRenameSubsection?: (subsectionId: string, name: string, expectedRevision: number) => Promise<void> | void;
  onDeleteSubsection?: (subsectionId: string) => Promise<void> | void;
  onReorderHierarchy?: (payload: { sectionIds?: string[]; sectionId?: string; subsectionIds?: string[] }) => Promise<void> | void;
  onMoveProject?: (projectId: string, sectionId: string | null, subsectionId: string | null, expectedHierarchyRevision?: number) => Promise<void> | void;
  onArchiveProject?: (projectId: string) => Promise<void> | void;
  onExportProject?: (projectId: string, name: string) => void;
  /** Multi-project export entry point (Projects Settings -> Export Project Data, or multi-selection bar). */
  onExportProjects?: (projectIds?: string[]) => void;
  /** Changes the name or the cover. Throws when it failed. */
  onUpdateProject?: (projectId: string, patch: { name?: string; coverUrl?: string | null }) => Promise<void>;
  /** Opens Overview, where the description is written. */
  onEditProjectInformation?: (projectId: string) => void;
  onCopyProjectLink?: (projectId: string) => void;
  onAddProjectToBoard?: (projectId: string, name: string) => void;
  onTrashProject?: (projectId: string) => Promise<void> | void;
  onRestoreProject?: (projectId: string) => Promise<void> | void;
  onPermanentlyDeleteProject?: (projectId: string) => Promise<void> | void;
}

type Folder = { kind: 'section'; model: ProjectSectionModel } | { kind: 'subsection'; model: ProjectSubsectionModel };
type Row = { folder: Folder; depth: number; count: number; folders: number } | { project: ProjectBrowserItem; depth: number };

const SECTIONS_OFFERED = 'cwos_sections_offered';
const OFTEN = new Set(['open', 'open-location', 'pin-toggle', 'copy-link', 'rename', 'settings', 'move', 'restore', 'trash']);

/** All Projects in their Sections, as rows that unfold or as tiles grouped by Section headers. */
export const ProjectsBrowserView: React.FC<ProjectsBrowserViewProps> = ({
  switcher, loadState = 'ready', onReload, projects, sections, subsections, facts, view = {}, onChangeView, folderId = null, onOpenFolder,
  lifecycleFilter = 'active', onChangeLifecycleFilter, canCreateProject, canManageHierarchy, readOnlyOrg,
  isOffline = false, onOpenNewProject, onOpenProject, onOpenProjectSettings, onOpenOriginalLocation, onOpenStorageConnections,
  pinnedProjectIds, onTogglePinProject, onCreateSection, onRenameSection, onDeleteSection, onCreateSubsection, onRenameSubsection,
  onDeleteSubsection, onReorderHierarchy, onMoveProject, onArchiveProject, onExportProject, onExportProjects, onUpdateProject,
  onEditProjectInformation: _onEditProjectInformation, onCopyProjectLink, onAddProjectToBoard, onTrashProject, onRestoreProject, onPermanentlyDeleteProject
}) => {
  const phone = useNarrow();
  const [newSectionName, setNewSectionName] = useState('');
  const [addingSection, setAddingSection] = useState(false);
  const [displaySettingsOpen, setDisplaySettingsOpen] = useState(false);
  const [sectionManagementOpen, setSectionManagementOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [moveTargets, setMoveTargets] = useState<ProjectBrowserItem[]>([]);
  const [moveSectionId, setMoveSectionId] = useState<string>('');
  const [moveSubsectionId, setMoveSubsectionId] = useState<string>('');
  const [trashTarget, setTrashTarget] = useState<ProjectBrowserItem | null>(null);
  const [permanentDeleteTargets, setPermanentDeleteTargets] = useState<ProjectBrowserItem[]>([]);
  const [addSubTarget, setAddSubTarget] = useState<{
    sectionId: string;
    parentSubsectionId: string | null;
    parentName: string;
    isLevel3: boolean;
  } | null>(null);
  const [addSubName, setAddSubName] = useState('');
  const [renameSectionTarget, setRenameSectionTarget] = useState<ProjectSectionModel | null>(null);
  const [renameSectionValue, setRenameSectionValue] = useState('');
  const [deleteSectionTarget, setDeleteSectionTarget] = useState<ProjectSectionModel | null>(null);
  const [renameSubTarget, setRenameSubTarget] = useState<ProjectSubsectionModel | null>(null);
  const [renameSubValue, setRenameSubValue] = useState('');
  const [deleteSubTarget, setDeleteSubTarget] = useState<ProjectSubsectionModel | null>(null);
  const [restoringIds, setRestoringIds] = useState<ReadonlySet<string>>(new Set());

  // Clear obsolete "Projects I work on" presentation filter so eligible Projects are never accidentally hidden (§06.1).
  useEffect(() => {
    try {
      sessionStorage.removeItem('cwos:projects-filter');
      localStorage.removeItem('cwos:projects-filter');
    } catch {
      /* ignore storage errors */
    }
  }, []);

  const isTrash = lifecycleFilter === 'trashed';
  const isArchived = lifecycleFilter === 'archived';
  const tiles = isTrash ? view.trashViewMode === 'tiles' : view.viewMode === 'tiles';
  const sortBy: ProjectsSortBy = view.sortBy ?? 'name';
  const sortDirection = view.sortDirection ?? 'asc';
  const trashSortBy: TrashSortBy = view.trashSortBy ?? 'deleted_at';
  const trashSortDirection = view.trashSortDirection ?? 'desc';
  const trashShowDescription = Boolean(view.trashShowDescription);
  const trashShowStorage = Boolean(view.trashShowStorage);
  const trashShowOriginalSection = view.trashShowOriginalSection ?? true;

  const [search, setSearch] = useRemembered('projects-search', '');
  useProvideHeaderSearch({
    label: isTrash ? 'Search Trash' : isArchived ? 'Search Archived Projects' : 'Search Projects',
    value: search,
    testId: 'projects-search',
    onChange: setSearch
  });
  const needle = useDeferredValue(search.trim().toLowerCase());
  const [editing, setEditing] = useState<{ project: ProjectBrowserItem; part: 'name' | 'cover' } | null>(null);
  const narrowed = Boolean(needle);
  const place = `${lifecycleFilter}:${folderId ?? ''}`;
  const [selected, setSelected] = useRemembered<string[]>(`projects-selected:${place}`, []);
  const [last, setLast] = useState<string | null>(null);
  const [menu, setMenu] = useState<{ id: string; x: number; y: number } | null>(null);
  const [sectionsOffered, setSectionsOffered] = useState(() => {
    try { return localStorage.getItem(SECTIONS_OFFERED) === '1'; } catch { return false; }
  });
  const [folded, setFolded] = useState<ReadonlySet<string>>(() => new Set(view.collapsed));
  useEffect(() => { if (view.collapsed) setFolded(new Set(view.collapsed)); }, [view.collapsed]);
  const saveFolded = (next: Set<string>) => { setFolded(next); onChangeView?.({ collapsed: [...next] }); };
  const toggle = (id: string) => { const next = new Set(folded); if (!next.delete(id)) next.add(id); saveFolded(next); };

  const sortedSections = useMemo(
    () => [...sections].sort((a, b) => a.sortOrder - b.sortOrder || naturalCollator.compare(a.name, b.name)),
    [sections]
  );
  const sortedSubsections = useMemo(
    () => [...subsections].sort((a, b) => a.sortOrder - b.sortOrder || naturalCollator.compare(a.name, b.name)),
    [subsections]
  );
  const inLifecycle = useMemo(
    () => projects.filter((p) => (p.lifecycle ?? 'active') === lifecycleFilter),
    [projects, lifecycleFilter]
  );
  const shown = useMemo(() => {
    const matched = inLifecycle.filter(
      (p) => !needle || p.name.toLowerCase().includes(needle) || p.description?.toLowerCase().includes(needle)
    );
    if (isTrash) return sortTrashedProjects(matched, trashSortBy, trashSortDirection);
    return sortProjects(matched, sortBy, sortDirection, facts);
  }, [inLifecycle, needle, isTrash, trashSortBy, trashSortDirection, sortBy, sortDirection, facts]);

  const manage = canManageHierarchy && !readOnlyOrg && lifecycleFilter === 'active';
  const openSection = sortedSections.find((s) => s.id === folderId);
  const openSubsection = sortedSubsections.find((s) => s.id === folderId);
  const openSubsectionDepth = openSubsection ? getSubsectionDepth(openSubsection, sortedSubsections) : null;
  const known = useMemo(() => new Set(sections.map((s) => s.id)), [sections]);
  const knownSub = useMemo(() => new Set(subsections.map((s) => s.id)), [subsections]);
  const placeOf = (p: ProjectBrowserItem) =>
    p.sectionId && known.has(p.sectionId)
      ? p.subsectionId && knownSub.has(p.subsectionId)
        ? p.subsectionId
        : p.sectionId
      : null;

  type NestedSubsectionNode = {
    folder: Extract<Folder, { kind: 'subsection' }>;
    depthLevel: 2 | 3;
    count: number;
    subCount: number;
    directProjects: ProjectBrowserItem[];
    subsections: NestedSubsectionNode[];
  };
  type NestedSectionNode = {
    folder: Extract<Folder, { kind: 'section' }>;
    count: number;
    subCount: number;
    directProjects: ProjectBrowserItem[];
    subsections: NestedSubsectionNode[];
  };

  /**
   * 3-level organisational hierarchy (§09 & §20):
   * Level 1: Section
   * Level 2: Subsection (direct Projects first, then Level 3 Nested Subsections)
   * Level 3: Nested Subsection (direct Projects only; no Level 4 permitted)
   */
  const { rows, folderIds, nestedSections, openSectionSubs, rootProjects } = useMemo(() => {
    const list: Row[] = [];
    const folders: string[] = [];
    const secNodes: NestedSectionNode[] = [];
    const openSubs: NestedSubsectionNode[] = [];
    let flatProjects: ProjectBrowserItem[] = [];

    if (lifecycleFilter !== 'active') {
      const flat = shown.map((project): Row => ({ project, depth: 0 }));
      return { rows: flat, folderIds: folders, nestedSections: secNodes, openSectionSubs: openSubs, rootProjects: shown };
    }

    const inside = new Map<string | null, ProjectBrowserItem[]>();
    for (const project of shown) {
      const key = placeOf(project);
      inside.set(key, [...(inside.get(key) ?? []), project]);
    }

    const putProjects = (id: string | null, depth: number) => {
      for (const project of inside.get(id) ?? []) list.push({ project, depth });
    };

    const buildSubNode = (sub: ProjectSubsectionModel, depth: number, addRows: boolean): NestedSubsectionNode | null => {
      const depthLevel = getSubsectionDepth(sub, sortedSubsections);
      const childSubs = depthLevel === 2
        ? sortedSubsections.filter((s) => s.sectionId === sub.sectionId && s.parentSubsectionId === sub.id)
        : [];
      const directProjects = inside.get(sub.id) ?? [];
      const builtChildren: NestedSubsectionNode[] = [];
      const expanded = narrowed || !folded.has(sub.id);
      const totalCount = directProjects.length + childSubs.reduce((sum, child) => sum + (inside.get(child.id)?.length ?? 0), 0);
      if (!totalCount && (narrowed || !canManageHierarchy)) return null;
      folders.push(sub.id);
      const subFolder: Extract<Folder, { kind: 'subsection' }> = { kind: 'subsection', model: sub };
      if (addRows) {
        list.push({ folder: subFolder, depth, count: totalCount, folders: childSubs.length });
        if (expanded) {
          // Direct Projects appear BEFORE Nested Subsections (§20)
          putProjects(sub.id, depth + 1);
        }
      }
      for (const child of childSubs) {
        const node = buildSubNode(child, depth + 1, addRows && expanded);
        if (node) builtChildren.push(node);
      }
      return {
        folder: subFolder,
        depthLevel,
        count: totalCount,
        subCount: builtChildren.length,
        directProjects,
        subsections: builtChildren
      };
    };

    const buildSectionNode = (section: ProjectSectionModel): NestedSectionNode | null => {
      const allSecSubs = sortedSubsections.filter((sub) => sub.sectionId === section.id);
      const topSubs = allSecSubs.filter((sub) => !sub.parentSubsectionId);
      const directProjects = inside.get(section.id) ?? [];
      const count = directProjects.length + allSecSubs.reduce((sum, sub) => sum + (inside.get(sub.id)?.length ?? 0), 0);
      if (!count && (narrowed || !canManageHierarchy)) return null;
      folders.push(section.id);
      const secFolder: Extract<Folder, { kind: 'section' }> = { kind: 'section', model: section };
      list.push({ folder: secFolder, depth: 0, count, folders: topSubs.length });
      const expanded = narrowed || !folded.has(section.id);
      const builtSubs: NestedSubsectionNode[] = [];
      if (expanded) {
        // Direct Projects appear BEFORE Subsections (§20)
        putProjects(section.id, 1);
      }
      for (const sub of topSubs) {
        const node = buildSubNode(sub, 1, expanded);
        if (node) builtSubs.push(node);
      }
      return { folder: secFolder, count, subCount: builtSubs.length, directProjects, subsections: builtSubs };
    };

    if (openSubsection) {
      flatProjects = inside.get(openSubsection.id) ?? [];
      putProjects(openSubsection.id, 0);
      if (openSubsectionDepth === 2) {
        for (const child of sortedSubsections.filter((s) => s.sectionId === openSubsection.sectionId && s.parentSubsectionId === openSubsection.id)) {
          const node = buildSubNode(child, 0, true);
          if (node) openSubs.push(node);
        }
      }
    } else if (openSection) {
      // Dedicated Section page: direct Projects first, then Level 2 Subsections (with nested Level 3) (§20)
      flatProjects = inside.get(openSection.id) ?? [];
      putProjects(openSection.id, 0);
      for (const sub of sortedSubsections.filter((s) => s.sectionId === openSection.id && !s.parentSubsectionId)) {
        const node = buildSubNode(sub, 0, true);
        if (node) openSubs.push(node);
      }
    } else {
      for (const section of sortedSections) {
        const node = buildSectionNode(section);
        if (node) secNodes.push(node);
      }
      flatProjects = inside.get(null) ?? [];
      putProjects(null, 0);
    }

    return { rows: list, folderIds: folders, nestedSections: secNodes, openSectionSubs: openSubs, rootProjects: flatProjects };
  }, [shown, lifecycleFilter, sortedSections, sortedSubsections, openSection, openSubsection, openSubsectionDepth, folded, narrowed, canManageHierarchy, known, knownSub]);

  const idOf = (row: Row) => ('project' in row ? row.project.id : row.folder.model.id);
  const rowIds = rows.map(idOf);
  const projectById = useMemo(() => new Map(projects.map((p) => [p.id, p])), [projects]);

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
    if (event?.ctrlKey || event?.metaKey) {
      setSelected((before) => (before.includes(id) ? before.filter((one) => one !== id) : [...before, id]));
    } else {
      setSelected([id]);
    }
    setLast(id);
  };
  const toggleCheckbox = (id: string, checked: boolean) => {
    setSelected((before) => (checked ? (before.includes(id) ? before : [...before, id]) : before.filter((one) => one !== id)));
    setLast(id);
  };

  const keys = useRowKeys((row, event) => choose(row.dataset.row!, { shiftKey: event.shiftKey, ctrlKey: false, metaKey: false }), tiles);
  const scroll = useRememberedScroll(`projects:${place}:${tiles ? 'tiles' : 'details'}`);
  const shownPlace = useRef<string | null>(null);
  useEffect(() => {
    if (shownPlace.current === place || !rowIds.length) return;
    const before = shownPlace.current;
    shownPlace.current = place;
    const knownId = selected.find((id) => rowIds.includes(id));
    if (knownId) setLast(knownId);
    if (document.activeElement === document.body && (knownId || before !== null)) focusRow(knownId ?? rowIds[0]);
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
      for (const project of moveTargets) {
        await onMoveProject(project.id, moveSectionId || null, moveSectionId && moveSubsectionId ? moveSubsectionId : null, project.hierarchyRevision);
      }
      setMoveTargets([]);
      setSelected([]);
    } finally {
      setBusy(false);
    }
  };
  const reorder = async (list: Array<{ id: string }>, index: number, by: -1 | 1, sectionId?: string) => {
    if (!onReorderHierarchy || !list[index + by]) return;
    const reorderedGroup = moveItem(list.map((item) => item.id), index, index + by);
    setBusy(true);
    try {
      if (sectionId) {
        const groupSet = new Set(reorderedGroup);
        let cursor = 0;
        const fullSectionSubIds = sortedSubsections
          .filter((s) => s.sectionId === sectionId)
          .map((s) => (groupSet.has(s.id) ? reorderedGroup[cursor++]! : s.id));
        await onReorderHierarchy({ sectionId, subsectionIds: fullSectionSubIds });
      } else {
        await onReorderHierarchy({ sectionIds: reorderedGroup });
      }
    } finally {
      setBusy(false);
    }
  };

  const drag = useItemDrag<{ project: ProjectBrowserItem } | { sectionId: string }>();
  const canMove = (p: ProjectBrowserItem) => Boolean(onMoveProject) && p.effectiveAccess === 'full' && !readOnlyOrg && !isOffline && (p.lifecycle ?? 'active') === 'active';
  const canPin = (p: ProjectBrowserItem) => !readOnlyOrg && !isOffline && p.lifecycle !== 'trashed' && Boolean(onTogglePinProject);
  const projectDrag = (p: ProjectBrowserItem) =>
    drag.source(canMove(p), () =>
      (selected.includes(p.id)
        ? selected.map((id) => projectById.get(id)).filter((one): one is ProjectBrowserItem => Boolean(one) && canMove(one!))
        : [p]
      ).map((project) => ({ project }))
    );
  const placeTarget = (sectionId: string | null, subsectionId: string | null) =>
    drag.target(
      `${sectionId}/${subsectionId}`,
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
        void (async () => {
          for (const one of items) if ('project' in one) await onMoveProject?.(one.project.id, sectionId, subsectionId, one.project.hierarchyRevision);
        })();
      }
    );

  const handleRestoreOne = async (project: ProjectBrowserItem) => {
    if (!onRestoreProject || restoringIds.has(project.id)) return;
    setRestoringIds((prev) => new Set(prev).add(project.id));
    try {
      await onRestoreProject(project.id);
      setSelected((prev) => prev.filter((id) => id !== project.id));
      showToast(`“${project.name}” restored to Projects`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : `Could not restore “${project.name}”.`);
    } finally {
      setRestoringIds((prev) => {
        const next = new Set(prev);
        next.delete(project.id);
        return next;
      });
    }
  };

  const handleRestoreMany = async (targets: ProjectBrowserItem[]) => {
    if (!onRestoreProject || targets.length === 0) return;
    setBusy(true);
    let restored = 0;
    const failed: string[] = [];
    try {
      for (const project of targets) {
        try {
          await onRestoreProject(project.id);
          restored += 1;
        } catch {
          failed.push(project.name);
        }
      }
      setSelected((prev) => prev.filter((id) => !targets.some((t) => t.id === id) || failed.some((name) => projectById.get(id)?.name === name)));
      if (failed.length === 0) {
        showToast(restored === 1 ? `“${targets[0]!.name}” restored to Projects` : `${restored} Projects restored`);
      } else if (restored > 0) {
        showToast(`${restored} restored; failed to restore: ${failed.join(', ')}`);
      } else {
        showToast(`Could not restore selected Projects: ${failed.join(', ')}`);
      }
    } finally {
      setBusy(false);
    }
  };

  const handlePermanentDeleteConfirm = async () => {
    if (!onPermanentlyDeleteProject || permanentDeleteTargets.length === 0) return;
    let deleted = 0;
    const failed: string[] = [];
    for (const project of permanentDeleteTargets) {
      try {
        await onPermanentlyDeleteProject(project.id);
        deleted += 1;
      } catch {
        failed.push(project.name);
      }
    }
    setPermanentDeleteTargets([]);
    setSelected([]);
    if (failed.length === 0) {
      showToast(deleted === 1 ? `“${permanentDeleteTargets[0]!.name}” permanently deleted` : `${deleted} Projects permanently deleted`);
    } else if (deleted > 0) {
      showToast(`${deleted} permanently deleted; failed: ${failed.join(', ')}`);
    } else {
      showToast(`Could not permanently delete: ${failed.join(', ')}`);
    }
  };

  const projectMenu = (project: ProjectBrowserItem): MenuItem[] => {
    const items: MenuItem[] = [];
    const lifecycle = project.lifecycle ?? 'active';
    const full = project.effectiveAccess === 'full' && !readOnlyOrg;
    const trashed = lifecycle === 'trashed';
    const pinned = Boolean(pinnedProjectIds?.has(project.id));
    const add = (group: string, id: string, label: string, icon: React.ReactNode, onSelect: () => void, more: Partial<MenuItem> = {}) =>
      items.push({ group, id, label, icon, onSelect, ...more });
    const canEdit = (project.effectiveAccess === 'edit' || full) && !readOnlyOrg && !isOffline && lifecycle === 'active' && (!project.syncState || project.syncState === 'server_accepted');

    if (!trashed) add('open', 'open', 'Open', <FolderIcon size={14} />, () => onOpenProject(project.id), { hint: 'Enter' });
    if (!trashed && onOpenOriginalLocation) {
      add('open', 'open-location', 'Open Original Location', <OpenFolderIcon size={14} />, () => void onOpenOriginalLocation(project.id, project.name), {
        testId: `project-open-location-${project.id}`
      });
    }
    if (canPin(project)) {
      add('open', 'pin-toggle', pinned ? 'Unpin' : 'Pin', pinned ? <PinnedIcon size={14} /> : <PinIcon size={14} />, () => void onTogglePinProject!(project.id, project.name, pinned));
    }
    if (onAddProjectToBoard && !trashed && !readOnlyOrg && !isOffline) {
      add('open', 'board', 'Add to Board', <BoardsIcon size={14} />, () => onAddProjectToBoard(project.id, project.name));
    }
    if (onCopyProjectLink && !trashed) {
      add('open', 'copy-link', 'Copy Link', <LinkIcon size={14} />, () => onCopyProjectLink(project.id));
    }
    if (canEdit && onUpdateProject) {
      add('edit', 'rename', 'Rename', <EditIcon size={14} />, () => setEditing({ project, part: 'name' }));
      add('edit', 'cover', project.thumbnailUrl ? 'Change cover…' : 'Add cover…', <PictureIcon size={14} />, () => setEditing({ project, part: 'cover' }));
    }
    if (onOpenProjectSettings && !trashed) {
      add('edit', 'settings', 'Project Settings', <SettingsIcon size={14} />, () => onOpenProjectSettings(project.id));
    }
    if (onExportProject && project.effectiveAccess === 'full' && !trashed && !isOffline) {
      add('manage', 'export', 'Export Project Data', <ExternalSquare size={14} />, () => onExportProject(project.id, project.name));
    }
    if (!full) return items.map((item) => (OFTEN.has(item.id) ? item : { ...item, seldom: true }));
    if (lifecycle === 'active' && onMoveProject) {
      add('manage', 'move', 'Move to Section…', <MoveIcon size={14} />, () => openMoveDialog([project]));
    }
    if (lifecycle === 'active' && onArchiveProject) {
      add('manage', 'archive', 'Archive', <ArchiveIcon size={14} />, () => void onArchiveProject(project.id));
    }
    if (lifecycle !== 'active' && onRestoreProject) {
      add('manage', 'restore', trashed ? 'Restore' : 'Restore to Active', <RestoreRecordIcon size={14} />, () => void handleRestoreOne(project));
    }
    if (!trashed && onTrashProject) {
      add('trash', 'trash', 'Move to Trash…', <DeleteIcon size={14} />, () => setTrashTarget(project), { deleteShortcut: true, danger: true });
    }
    if (trashed && onPermanentlyDeleteProject) {
      add('trash', 'delete-permanent', 'Delete Permanently…', <DeleteIcon size={14} />, () => setPermanentDeleteTargets([project]), { deleteShortcut: true, danger: true });
    }
    return items.map((item) => (OFTEN.has(item.id) ? item : { ...item, seldom: true }));
  };

  /** Section & Subsection Context Menu (§18, §08, §09): icons + labels, disabled edge states, max 3 levels, red Remove. */
  const folderMenu = ({ kind, model }: Folder): MenuItem[] => {
    const items: MenuItem[] = [
      { id: 'open', group: 'open', label: 'Open', icon: <OpenFolderIcon size={14} />, hint: 'Enter', onSelect: () => onOpenFolder?.(model.id) }
    ];
    if (!manage) return items;
    const subDepth = kind === 'subsection' ? getSubsectionDepth(model, sortedSubsections) : 1;
    const list =
      kind === 'section'
        ? sortedSections
        : sortedSubsections.filter(
            (sub) => sub.sectionId === model.sectionId && (sub.parentSubsectionId ?? null) === (model.parentSubsectionId ?? null)
          );
    const at = list.findIndex((one) => one.id === model.id);
    // Allow Add Subsection on Level 1 Section and Level 2 Subsection only; never on Level 3 Nested Subsection (§08, §09).
    if (onCreateSubsection && (kind === 'section' || subDepth < 3)) {
      items.push({
        id: 'add-sub',
        group: 'structure',
        label: 'Add Subsection',
        icon: <AddSubsectionIcon size={14} />,
        onSelect: () => {
          setAddSubTarget(
            kind === 'section'
              ? { sectionId: model.id, parentSubsectionId: null, parentName: model.name, isLevel3: false }
              : { sectionId: model.sectionId, parentSubsectionId: model.id, parentName: model.name, isLevel3: true }
          );
          setAddSubName('');
        }
      });
    }
    if (onReorderHierarchy) {
      items.push(
        {
          id: 'up',
          group: 'order',
          label: 'Move Up',
          icon: <ArrowUpIcon size={14} />,
          disabled: busy || at <= 0,
          onSelect: () => void reorder(list, at, -1, kind === 'subsection' ? model.sectionId : undefined)
        },
        {
          id: 'down',
          group: 'order',
          label: 'Move Down',
          icon: <ArrowDownIcon size={14} />,
          disabled: busy || at < 0 || at >= list.length - 1,
          onSelect: () => void reorder(list, at, 1, kind === 'subsection' ? model.sectionId : undefined)
        }
      );
    }
    if (kind === 'section') {
      if (onRenameSection) {
        items.push({
          id: 'rename',
          group: 'edit',
          label: 'Rename Section',
          icon: <EditIcon size={14} />,
          onSelect: () => { setRenameSectionTarget(model); setRenameSectionValue(model.name); }
        });
      }
      if (onDeleteSection) {
        items.push({
          id: 'delete',
          group: 'danger',
          label: 'Remove Section',
          icon: <DeleteIcon size={14} />,
          danger: true,
          deleteShortcut: true,
          onSelect: () => setDeleteSectionTarget(model)
        });
      }
    } else {
      if (onRenameSubsection) {
        items.push({
          id: 'rename',
          group: 'edit',
          label: 'Rename Subsection',
          icon: <EditIcon size={14} />,
          onSelect: () => { setRenameSubTarget(model); setRenameSubValue(model.name); }
        });
      }
      if (onDeleteSubsection) {
        items.push({
          id: 'delete',
          group: 'danger',
          label: 'Remove Subsection',
          icon: <DeleteIcon size={14} />,
          danger: true,
          deleteShortcut: true,
          onSelect: () => setDeleteSubTarget(model)
        });
      }
    }
    return items;
  };

  const chooseAll = () => {
    const all = rowIds.filter((id) => projectById.has(id));
    setSelected(all.length ? all : rowIds);
  };
  const commonKeys = (event: React.KeyboardEvent<HTMLElement>, id: string, items: () => MenuItem[]) => {
    if (runSelectionShortcut(event, chooseAll, () => setSelected([])) || runContextActionShortcut(event, items, false)) return true;
    const anchor = contextMenuKeyboardAnchor(event);
    if (anchor) setMenu({ id, ...anchor });
    return Boolean(anchor) || event.altKey || event.ctrlKey || event.metaKey;
  };
  const rightClick = (id: string) => (event: React.MouseEvent) => {
    event.preventDefault();
    if (!selected.includes(id)) choose(id);
    setMenu({ id, x: event.clientX, y: event.clientY });
  };
  const toParent = (id: string) => {
    const at = rowIds.indexOf(id);
    for (let i = at - 1; i >= 0; i -= 1) {
      if ('folder' in rows[i]! && rows[i]!.depth < rows[at]!.depth) {
        choose(rowIds[i]!);
        focusRow(rowIds[i]);
        return;
      }
    }
  };
  const projectEvents = (project: ProjectBrowserItem): React.HTMLAttributes<HTMLDivElement> => {
    const open = () => { if (project.lifecycle !== 'trashed') onOpenProject(project.id); };
    return {
      ...projectDrag(project),
      onClick: (event) => {
        if (isTrash) { choose(project.id, event); return; }
        if (phone) open();
        else choose(project.id, event);
      },
      onDoubleClick: () => { if (!phone && !isTrash) open(); },
      onContextMenu: rightClick(project.id),
      onKeyDown: (event) => {
        if (event.target !== event.currentTarget || commonKeys(event, project.id, () => projectMenu(project))) return;
        if (event.key === 'Enter' && !isTrash) { event.preventDefault(); open(); }
        else if (event.key === ' ' && isTrash) { event.preventDefault(); toggleCheckbox(project.id, !selected.includes(project.id)); }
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
      onClick: (event) => {
        if (event.ctrlKey || event.metaKey || event.shiftKey) {
          event.stopPropagation();
          choose(id, event);
        } else if (!phone) {
          choose(id, event);
        }
      },
      onDoubleClick: (event) => {
        if (!phone) {
          event.stopPropagation();
          onOpenFolder?.(id);
        }
      },
      onContextMenu: (event) => {
        event.stopPropagation();
        rightClick(id)(event);
      },
      onKeyDown: (event) => {
        if (event.target !== event.currentTarget || commonKeys(event, id, () => folderMenu(folder))) return;
        const open = narrowed || !folded.has(id);
        if (event.key === 'Enter') { event.preventDefault(); event.stopPropagation(); onOpenFolder?.(id); }
        else if (event.key === ' ' || (event.key === 'ArrowRight' && !open) || (event.key === 'ArrowLeft' && open && !narrowed)) { event.preventDefault(); event.stopPropagation(); toggle(id); }
        else if (event.key === 'ArrowRight') { event.preventDefault(); event.stopPropagation(); const next = rowIds[rowIds.indexOf(id) + 1]; if (next) { choose(next); focusRow(next); } }
        else if (event.key === 'ArrowLeft') { event.preventDefault(); event.stopPropagation(); toParent(id); }
      }
    };
  };

  const renderStorageBadges = (project: ProjectBrowserItem) => {
    const fact = facts?.get(project.id);
    if (!fact || fact.storage.length === 0) return null;
    const ready = fact.storageReady ?? true;
    return (
      <span className="cw-project-storage-badges">
        {fact.storage.map((kind) => (
          <StorageProviderBadge key={kind} kind={kind} size={14} ready={ready} />
        ))}
      </span>
    );
  };

  const originalSectionOf = (project: ProjectBrowserItem) => {
    const secId = project.previousSectionId ?? project.sectionId;
    const subId = project.previousSubsectionId ?? project.subsectionId;
    const secName = secId ? sections.find((s) => s.id === secId)?.name : undefined;
    const subName = subId ? subsections.find((s) => s.id === subId)?.name : undefined;
    return [secName, subName].filter(Boolean).join(' / ');
  };

  const waiting = (project: ProjectBrowserItem) =>
    project.syncState && project.syncState !== 'server_accepted'
      ? <span data-testid={`project-pending-sync-${project.id}`}><StatusPill tone="warning">Not sent yet</StatusPill></span>
      : null;

  const tools = (label: string, items: MenuItem[], pin?: ProjectBrowserItem) => (
    <div role={tiles ? undefined : 'gridcell'} className="cw-ws-tools" onClick={(event) => event.stopPropagation()} onDoubleClick={(event) => event.stopPropagation()}>
      {pin && canPin(pin) ? (
        <PinToggle
          pinned={Boolean(pinnedProjectIds?.has(pin.id))}
          itemLabel={pin.name}
          testId={`project-pin-btn-${pin.id}`}
          onToggle={() => void onTogglePinProject!(pin.id, pin.name, Boolean(pinnedProjectIds?.has(pin.id)))}
        />
      ) : null}
      {items.length ? <PopoverMenu triggerLabel="⋯" inRow ariaLabel={label} items={items} /> : null}
    </div>
  );

  const countText = (count: number, subFolders: number) =>
    [subFolders ? `${subFolders} ${subFolders === 1 ? 'Subsection' : 'Subsections'}` : '', `${count} ${count === 1 ? 'Project' : 'Projects'}`].filter(Boolean).join(', ');
  const labelOf = ({ kind, model }: Folder) => `${kind === 'section' ? 'Section' : 'Subsection'} actions for ${model.name}`;
  const whereIs = (project: ProjectBrowserItem) =>
    [sections.find((s) => s.id === project.sectionId)?.name, subsections.find((s) => s.id === project.subsectionId)?.name].filter(Boolean).join(' / ');

  const opens = (project: ProjectBrowserItem) =>
    project.lifecycle === 'trashed'
      ? {}
      : {
          onClick: (event: React.MouseEvent) => {
            if (event.ctrlKey || event.metaKey || event.shiftKey) return;
            event.stopPropagation();
            choose(project.id);
            onOpenProject(project.id);
          }
        };

  const renderTrashRow = (project: ProjectBrowserItem) => {
    const retention = computeTrashRetention(project.trashedAt, project.scheduledPurgeAt);
    const origSec = trashShowOriginalSection ? originalSectionOf(project) : '';
    const storageBadges = trashShowStorage ? renderStorageBadges(project) : null;
    const desc = trashShowDescription ? project.description || undefined : undefined;
    const isChecked = selected.includes(project.id);
    const canRestore = Boolean(onRestoreProject) && project.effectiveAccess === 'full' && !readOnlyOrg && !isOffline && retention.remainingMs > 0;
    const isRestoring = restoringIds.has(project.id);

    return (
      <div
        key={project.id}
        role="row"
        aria-level={1}
        aria-selected={isChecked}
        className="cw-pinnable-row cw-project-row cw-trash-row"
        data-row={project.id}
        data-testid={`project-row-${project.id}`}
        {...projectEvents(project)}
      >
        <div role="gridcell" className="cw-trash-check" onClick={(e) => e.stopPropagation()}>
          <Checkbox
            aria-label={`Select ${project.name}`}
            data-testid={`trash-select-${project.id}`}
            checked={isChecked}
            onChange={(e) => toggleCheckbox(project.id, e.target.checked)}
          />
        </div>
        <div role="gridcell" className="cw-project-main">
          <ProjectMark name={project.name} url={project.thumbnailUrl} />
          <span className="cw-project-names">
            <span className="cw-project-title" data-testid={`project-name-${project.id}`} title={project.name}>{project.name}</span>
            {desc ? <span className="cw-project-desc" data-testid={`project-description-${project.id}`} title={desc}>{desc}</span> : null}
            <span className="cw-trash-meta" data-testid={`trash-meta-${project.id}`}>
              {retention.trashedDateIso ? <span>Moved to Trash on {formatDate(retention.trashedDateIso)}</span> : null}
              {retention.scheduledPurgeIso ? <span> · Permanent deletion on {formatDate(retention.scheduledPurgeIso)}</span> : null}
              {origSec ? <span> · Section: {origSec}</span> : null}
            </span>
          </span>
        </div>
        {storageBadges ? <div role="gridcell" className="cw-project-storage" data-testid={`project-storage-${project.id}`}>{storageBadges}</div> : null}
        <div role="gridcell" className="cw-trash-retention" data-testid={`trash-retention-${project.id}`} data-tone={retention.tone}>
          <StatusPill tone={retention.tone}>{retention.label}</StatusPill>
        </div>
        <div role="gridcell" className="cw-trash-actions" onClick={(e) => e.stopPropagation()}>
          {canRestore ? (
            <Tooltip title="Restore this Project from Trash">
              <Button
                variant="secondary"
                size="row"
                loading={isRestoring}
                data-testid={`trash-restore-${project.id}`}
                onClick={() => void handleRestoreOne(project)}
              >
                <RestoreRecordIcon size={14} /> Restore
              </Button>
            </Tooltip>
          ) : null}
          {onPermanentlyDeleteProject && project.effectiveAccess === 'full' && !readOnlyOrg && !isOffline ? (
            <Tooltip title="Permanently delete this Project">
              <Button
                variant="ghost"
                danger
                size="row"
                aria-label={`Delete ${project.name} permanently`}
                data-testid={`trash-delete-permanent-${project.id}`}
                onClick={() => setPermanentDeleteTargets([project])}
              >
                <DeleteIcon size={14} />
              </Button>
            </Tooltip>
          ) : null}
        </div>
      </div>
    );
  };

  const renderTrashTile = (project: ProjectBrowserItem) => {
    const retention = computeTrashRetention(project.trashedAt, project.scheduledPurgeAt);
    const origSec = trashShowOriginalSection ? originalSectionOf(project) : '';
    const storageBadges = trashShowStorage ? renderStorageBadges(project) : null;
    const desc = trashShowDescription ? project.description || undefined : undefined;
    const isChecked = selected.includes(project.id);
    const canRestore = Boolean(onRestoreProject) && project.effectiveAccess === 'full' && !readOnlyOrg && !isOffline && retention.remainingMs > 0;
    const isRestoring = restoringIds.has(project.id);

    return (
      <div
        key={project.id}
        role="row"
        aria-selected={isChecked}
        className="cw-pinnable-row cw-tile cw-trash-tile"
        data-kind="project"
        data-row={project.id}
        data-testid={`project-row-${project.id}`}
        {...projectEvents(project)}
      >
        <div className="cw-trash-tile-head">
          <div onClick={(e) => e.stopPropagation()}>
            <Checkbox
              aria-label={`Select ${project.name}`}
              data-testid={`trash-select-${project.id}`}
              checked={isChecked}
              onChange={(e) => toggleCheckbox(project.id, e.target.checked)}
            />
          </div>
          <ProjectMark name={project.name} url={project.thumbnailUrl} large />
          <div className="cw-tile-title">
            <strong data-testid={`project-name-${project.id}`} title={project.name}>{project.name}</strong>
            {desc ? <div className="cw-project-desc" title={desc}>{desc}</div> : null}
            {origSec ? <span className="cw-quiet">Section: {origSec}</span> : null}
            {storageBadges ? <div className="cw-project-storage">{storageBadges}</div> : null}
          </div>
        </div>
        <div className="cw-trash-tile-foot">
          <span className="cw-trash-meta">
            {retention.trashedDateIso ? `Moved to Trash on ${formatDate(retention.trashedDateIso)}` : ''}
          </span>
          <div className="cw-trash-tile-controls" onClick={(e) => e.stopPropagation()}>
            <StatusPill tone={retention.tone}>{retention.label}</StatusPill>
            {canRestore ? (
              <Tooltip title="Restore this Project from Trash">
                <Button variant="secondary" size="row" loading={isRestoring} data-testid={`trash-restore-${project.id}`} onClick={() => void handleRestoreOne(project)}>
                  <RestoreRecordIcon size={14} /> Restore
                </Button>
              </Tooltip>
            ) : null}
          </div>
        </div>
      </div>
    );
  };

  const syncCollapseGroup = (groupIds: readonly string[], activeKeys: string | string[]) => {
    if (narrowed) return;
    const openSet = new Set(Array.isArray(activeKeys) ? activeKeys : [activeKeys]);
    const next = new Set(folded);
    for (const id of groupIds) {
      if (openSet.has(id)) next.delete(id);
      else next.add(id);
    }
    saveFolded(next);
  };

  const renderCollapseHeader = (folder: Folder, depth: number, count: number, subCount: number) => {
    const { id, name } = folder.model;
    const open = narrowed || !folded.has(id);
    return (
      <div
        role="row"
        tabIndex={0}
        aria-level={depth + 1}
        aria-expanded={open}
        aria-selected={selected.includes(id)}
        className="cw-collapse-header-row"
        data-depth={Math.min(depth, 2)}
        data-kind={folder.kind}
        data-row={id}
        data-testid={`hierarchy-${folder.kind}-${id}`}
        {...folderEvents(folder)}
      >
        <div role="gridcell" className="cw-project-main">
          <span
            className="cw-group-name cw-project-open"
            title={name}
            onClick={(event) => {
              if (event.ctrlKey || event.metaKey || event.shiftKey) return;
              event.stopPropagation();
              onOpenFolder?.(id);
            }}
          >
            {name}
          </span>
          <span className="cw-section-badge" title={countText(count, subCount)}>
            {count} {count === 1 ? 'Project' : 'Projects'}
          </span>
        </div>
        <div onClick={(event) => event.stopPropagation()} onDoubleClick={(event) => event.stopPropagation()}>
          {tools(labelOf(folder), folderMenu(folder))}
        </div>
      </div>
    );
  };

  const renderProjectRow = (project: ProjectBrowserItem, depth: number, insideCollapse = false) => {
    if (isTrash) return renderTrashRow(project);
    const description = view.showDescription ? project.description || undefined : undefined;
    const storageBadges = view.showStorage ? renderStorageBadges(project) : null;
    return (
      <div
        key={project.id}
        role="row"
        aria-level={depth + 1}
        aria-selected={selected.includes(project.id)}
        className={`cw-pinnable-row cw-project-row${insideCollapse ? ' cw-project-row-in-collapse' : ''}`}
        data-row={project.id}
        data-testid={`project-row-${project.id}`}
        style={{ '--cw-depth': insideCollapse ? 0 : depth } as React.CSSProperties}
        {...projectEvents(project)}
      >
        <div role="gridcell" className="cw-project-main">
          <span className="cw-project-open" {...opens(project)}>
            <ProjectMark name={project.name} url={project.thumbnailUrl} />
          </span>
          <span className="cw-project-names">
            <span className="cw-project-open cw-project-title" data-testid={`project-name-${project.id}`} title={project.name} {...opens(project)}>
              {project.name}
            </span>
            {description ? (
              <Tooltip title={description.length > 80 ? description : undefined}>
                <span className="cw-project-desc" data-testid={`project-description-${project.id}`}>
                  {description}
                </span>
              </Tooltip>
            ) : null}
          </span>
          {waiting(project)}
        </div>
        {storageBadges ? (
          <div role="gridcell" className="cw-project-storage" data-testid={`project-storage-${project.id}`}>
            {storageBadges}
          </div>
        ) : null}
        {tools(`More actions for ${project.name}`, projectMenu(project), project)}
      </div>
    );
  };

  const renderProjectCollection = (items: ProjectBrowserItem[], depth: number, insideCollapse = false) => {
    if (items.length === 0) return null;
    if (tiles) {
      return (
        <div className="cw-tile-grid" role="presentation">
          {items.map(renderProjectTile)}
        </div>
      );
    }
    return (
      <div className={insideCollapse ? 'cw-collapse-project-rows' : 'cw-project-list'} role="presentation">
        {items.map((project) => renderProjectRow(project, depth, insideCollapse))}
      </div>
    );
  };

  const renderSubsectionsCollapse = (subs: NestedSubsectionNode[], depth: number) => {
    if (subs.length === 0) return null;
    const subIds = subs.map((s) => s.folder.model.id);
    const activeSubKeys = subIds.filter((id) => narrowed || !folded.has(id));
    const subItems: CollapseProps['items'] = subs.map((subNode) => ({
      key: subNode.folder.model.id,
      className: 'cw-subsection-collapse-panel cw-gallery-group',
      label: renderCollapseHeader(subNode.folder, depth, subNode.count, subNode.subCount),
      children: (
        <div className="cw-section-collapse-body">
          {/* Direct Projects appear BEFORE nested Level 3 Subsections (§20) */}
          {renderProjectCollection(subNode.directProjects, depth + 1, true)}
          {subNode.subsections.length > 0 ? renderSubsectionsCollapse(subNode.subsections, depth + 1) : null}
          {subNode.directProjects.length === 0 && subNode.subsections.length === 0 ? (
            <p className="cw-collapse-empty">No Projects in this Subsection yet.</p>
          ) : null}
        </div>
      )
    }));
    return (
      <Collapse
        className="cw-subsections-collapse"
        activeKey={activeSubKeys}
        onChange={(keys) => syncCollapseGroup(subIds, keys)}
        items={subItems}
        destroyOnHidden
      />
    );
  };

  const renderSectionsCollapse = (secNodes: NestedSectionNode[]) => {
    if (secNodes.length === 0) return null;
    const secIds = secNodes.map((s) => s.folder.model.id);
    const activeSecKeys = secIds.filter((id) => narrowed || !folded.has(id));
    const secItems: CollapseProps['items'] = secNodes.map((secNode) => ({
      key: secNode.folder.model.id,
      className: 'cw-section-collapse-panel cw-gallery-group',
      label: renderCollapseHeader(secNode.folder, 0, secNode.count, secNode.subCount),
      children: (
        <div className="cw-section-collapse-body">
          {/* Direct Projects appear BEFORE nested Subsections (§20) */}
          {renderProjectCollection(secNode.directProjects, 1, true)}
          {/* Ant Design Nested Collapse for Subsections inside Section */}
          {renderSubsectionsCollapse(secNode.subsections, 1)}
          {secNode.directProjects.length === 0 && secNode.subsections.length === 0 ? (
            <p className="cw-collapse-empty">No Projects in this Section yet.</p>
          ) : null}
        </div>
      )
    }));
    return (
      <Collapse
        className="cw-sections-collapse"
        data-testid="projects-nested-collapse"
        activeKey={activeSecKeys}
        onChange={(keys) => syncCollapseGroup(secIds, keys)}
        items={secItems}
        destroyOnHidden
      />
    );
  };

  const renderProjectTile = (project: ProjectBrowserItem) => {
    if (isTrash) return renderTrashTile(project);
    const description = view.showDescription ? project.description || undefined : undefined;
    const storageBadges = view.showStorage ? renderStorageBadges(project) : null;
    return (
      <ExplorerTile
        key={project.id}
        id={project.id}
        kind="project"
        name={project.name}
        testId={`project-row-${project.id}`}
        selected={selected.includes(project.id)}
        icon={<ProjectMark name={project.name} url={project.thumbnailUrl} large />}
        note={narrowed ? whereIs(project) : undefined}
        marks={waiting(project)}
        tools={tools(`More actions for ${project.name}`, projectMenu(project), project)}
        description={description ? <span className="cw-project-desc" title={description}>{description}</span> : undefined}
        storage={storageBadges ?? undefined}
        {...projectEvents(project)}
        onClick={(event: React.MouseEvent<HTMLDivElement>) => {
          if (event.target instanceof Element && event.target.closest('.cw-tile-icon, .cw-tile-title > strong') && !event.ctrlKey && !event.metaKey && !event.shiftKey) {
            choose(project.id);
            onOpenProject(project.id);
          } else if (phone) {
            onOpenProject(project.id);
          } else {
            choose(project.id, event);
          }
        }}
      />
    );
  };

  const chosen = selected.filter((id) => rowIds.includes(id)).map((id) => projectById.get(id));
  const chosenProjects = chosen.filter((p): p is ProjectBrowserItem => Boolean(p));
  const mixed = chosenProjects.length !== chosen.length;
  const allPinned = chosenProjects.every((p) => pinnedProjectIds?.has(p.id));
  const clearFilters = () => setSearch('');
  const menuProject = menu ? projectById.get(menu.id) : undefined;
  const menuRow = menu ? rows.find((row) => idOf(row) === menu.id) : undefined;
  const menuItems = menuProject ? projectMenu(menuProject) : menuRow && 'folder' in menuRow ? folderMenu(menuRow.folder) : [];
  const missing = Boolean(folderId && !openSection && !openSubsection && loadState === 'ready' && sections.length > 0);
  const empty = inLifecycle.length === 0 && (lifecycleFilter !== 'active' || sections.length === 0 || !canManageHierarchy);
  const counts: Record<string, number> = {};
  for (const project of projects) counts[project.lifecycle ?? 'active'] = (counts[project.lifecycle ?? 'active'] ?? 0) + 1;
  const offerSections = manage && Boolean(onCreateSection) && !sectionsOffered && loadState === 'ready' && sections.length === 0 && inLifecycle.length > 1;
  const modalSubsections = moveSectionId ? sortedSubsections.filter((s) => s.sectionId === moveSectionId) : [];
  const allTrashSelected = isTrash && shown.length > 0 && shown.every((p) => selected.includes(p.id));
  const eligibleExportProjects = projects.filter((p) => (p.lifecycle ?? 'active') !== 'trashed' && p.effectiveAccess === 'full');

  const sectionProjectCount = openSubsection
    ? (() => {
        const childSubIds = new Set(
          sortedSubsections
            .filter((s) => s.parentSubsectionId === openSubsection.id)
            .map((s) => s.id)
        );
        return shown.filter((p) => p.subsectionId === openSubsection.id || (p.subsectionId && childSubIds.has(p.subsectionId))).length;
      })()
    : openSection
      ? shown.filter((p) => p.sectionId === openSection.id).length
      : 0;

  const settingsMenuItems: MenuItem[] = [
    ...(onChangeLifecycleFilter
      ? [{
          id: 'trash',
          group: 'lifecycle',
          label: counts.trashed ? `Trash (${counts.trashed})` : 'Trash',
          icon: <DeleteIcon size={14} />,
          testId: 'projects-filter-trashed',
          onSelect: () => onChangeLifecycleFilter('trashed')
        }]
      : []),
    ...(onExportProjects && !isOffline && eligibleExportProjects.length > 0
      ? [{
          id: 'export',
          group: 'data',
          label: 'Export Project Data',
          icon: <ExternalSquare size={14} />,
          testId: 'projects-settings-export',
          onSelect: () => onExportProjects()
        }]
      : []),
    {
      id: 'display',
      group: 'preferences',
      label: 'Project Display Settings',
      icon: <DetailsViewIcon size={14} />,
      testId: 'projects-settings-display',
      onSelect: () => setDisplaySettingsOpen(true)
    },
    ...(manage
      ? [{
          id: 'sections',
          group: 'preferences',
          label: 'Manage Sections',
          icon: <SectionIcon size={14} />,
          testId: 'projects-settings-sections',
          onSelect: () => setSectionManagementOpen(true)
        }]
      : []),
    ...(onOpenStorageConnections
      ? [{
          id: 'storage',
          group: 'storage',
          label: 'Manage Storages',
          icon: <StorageIcon size={14} />,
          testId: 'projects-settings-storage',
          onSelect: onOpenStorageConnections
        }]
      : [])
  ];

  const pageTitle = isTrash ? (
    <span className="cw-trash-heading">
      <DeleteIcon size={20} />
      <span>Trash</span>
      <span className="cw-section-badge" data-testid="trash-count">
        {inLifecycle.length} {inLifecycle.length === 1 ? 'Project' : 'Projects'}
      </span>
    </span>
  ) : isArchived ? (
    <span className="cw-trash-heading">
      <ArchiveIcon size={20} />
      <span>Archived Projects</span>
      {inLifecycle.length > 0 ? <span className="cw-section-badge">{inLifecycle.length}</span> : null}
    </span>
  ) : openSubsection ? (
    openSubsection.name
  ) : openSection ? (
    openSection.name
  ) : (
    'Projects'
  );

  const pageNote = isTrash
    ? 'Deleted Projects remain in Trash for 30 days before permanent deletion. Files in your original storage are never deleted.'
    : isArchived
      ? 'Archived Projects remain viewable read-only until restored.'
      : openSubsection
        ? `${openSubsectionDepth === 3 ? 'Nested Subsection' : 'Subsection'} · ${sectionProjectCount} ${sectionProjectCount === 1 ? 'Project' : 'Projects'}`
        : openSection
          ? `Section · ${sectionProjectCount} ${sectionProjectCount === 1 ? 'Project' : 'Projects'}`
          : null;

  // Context-aware Section / Subsection creation button (§08, §09):
  // - Projects root -> + Add Section
  // - Inside Level 1 Section or Level 2 Subsection -> + Add Subsection
  // - Inside Level 3 Nested Subsection (max depth) -> hidden
  const hierarchyCreateButton = (() => {
    if (!manage) return null;
    if (openSubsection) {
      if (openSubsectionDepth === 3 || !onCreateSubsection) return null;
      return (
        <Tooltip title="Create a Nested Subsection inside this Subsection">
          <Button
            data-testid="add-subsection-open"
            onClick={() => {
              setAddSubTarget({
                sectionId: openSubsection.sectionId,
                parentSubsectionId: openSubsection.id,
                parentName: openSubsection.name,
                isLevel3: true
              });
              setAddSubName('');
            }}
          >
            + Add Subsection
          </Button>
        </Tooltip>
      );
    }
    if (openSection) {
      if (!onCreateSubsection) return null;
      return (
        <Tooltip title="Create a Subsection inside this Section">
          <Button
            data-testid="add-subsection-open"
            onClick={() => {
              setAddSubTarget({
                sectionId: openSection.id,
                parentSubsectionId: null,
                parentName: openSection.name,
                isLevel3: false
              });
              setAddSubName('');
            }}
          >
            + Add Subsection
          </Button>
        </Tooltip>
      );
    }
    if (!onCreateSection) return null;
    return (
      <Tooltip title="Organise Projects into a new Section">
        <Button data-testid="add-section-open" onClick={() => { setNewSectionName(''); setAddingSection(true); }}>
          + Add Section
        </Button>
      </Tooltip>
    );
  })();

  const archiveToolbarIcon = onChangeLifecycleFilter ? (
    <Tooltip title={isArchived ? 'Return to active Projects' : counts.archived ? `Archived Projects (${counts.archived})` : 'Archived Projects'}>
      <AntButton
        type="text"
        className={isArchived ? 'cw-toolbar-icon-btn cw-toolbar-icon-active' : 'cw-toolbar-icon-btn'}
        aria-label="Archived Projects"
        aria-pressed={isArchived}
        data-testid="projects-filter-archived"
        icon={<ArchiveIcon size={16} />}
        onClick={() => onChangeLifecycleFilter(isArchived ? 'active' : 'archived')}
      />
    </Tooltip>
  ) : null;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-3)' }}>
      <PageHead
        toolsLabel="Projects tools"
        title={pageTitle}
        note={pageNote}
        about={lifecycleFilter !== 'active' || openSection || openSubsection ? undefined : 'projects'}
        primaryAction={isTrash ? (
          <Tooltip title="Return to Projects">
            <Button data-testid="projects-filter-active" onClick={() => { setSelected([]); onChangeLifecycleFilter?.('active'); }}>
              <ArrowLeft size={14} /> Projects
            </Button>
          </Tooltip>
        ) : isArchived ? (
          <Tooltip title="Return to active Projects">
            <Button data-testid="projects-filter-active" onClick={() => onChangeLifecycleFilter?.('active')}>
              <ArrowLeft size={14} /> Projects
            </Button>
          </Tooltip>
        ) : canCreateProject && onOpenNewProject ? (
          <Tooltip title="Create a Project in your storage">
            <Button variant="primary" data-testid="new-project-button" onClick={onOpenNewProject}>
              + New Project
            </Button>
          </Tooltip>
        ) : null}
        archiveControl={!isTrash ? archiveToolbarIcon : undefined}
        secondaryToolsLabel={isTrash ? 'Trash view tools' : 'Projects secondary tools'}
        secondaryToolsTestId={isTrash ? 'trash-secondary-toolbar' : 'projects-secondary-toolbar'}
        secondaryTools={isTrash ? (
          <ViewPanel ariaLabel="Trash View" tooltip="Change layout, sorting and visible information" testId="trash-view">
            <LayoutChoice value={tiles ? 'tiles' : 'details'} onChange={(trashViewMode) => onChangeView?.({ trashViewMode })} />
            <ViewChoice<TrashSortBy>
              heading="Sort by"
              value={trashSortBy}
              onChange={(next) => onChangeView?.({ trashSortBy: next })}
              options={[
                { id: 'name', label: 'Project name', testId: 'trash-sort-name' },
                { id: 'deleted_at', label: 'Date deleted', testId: 'trash-sort-deleted' },
                { id: 'remaining', label: 'Remaining time', testId: 'trash-sort-remaining' }
              ]}
            />
            <ViewChoice<'asc' | 'desc'>
              heading="Order"
              value={trashSortDirection}
              onChange={(next) => onChangeView?.({ trashSortDirection: next })}
              options={[
                { id: 'asc', testId: 'trash-order-asc', label: <span className="cw-view-option"><SortAscIcon size={13} /> Ascending</span> },
                { id: 'desc', testId: 'trash-order-desc', label: <span className="cw-view-option"><SortDescIcon size={13} /> Descending</span> }
              ]}
            />
            <ShowChoice
              heading="Show"
              options={[
                ['description', 'Description'],
                ['storage', 'Storage'],
                ['original_section', 'Original Section']
              ]}
              shown={(id) => (id === 'description' ? trashShowDescription : id === 'storage' ? trashShowStorage : trashShowOriginalSection)}
              onToggle={(id, on) =>
                onChangeView?.(
                  id === 'description'
                    ? { trashShowDescription: on }
                    : id === 'storage'
                      ? { trashShowStorage: on }
                      : { trashShowOriginalSection: on }
                )
              }
            />
          </ViewPanel>
        ) : lifecycleFilter === 'active' ? (
          <>
            {hierarchyCreateButton}
            <ViewPanel ariaLabel="View" tooltip="Change layout, sorting and visible information" testId="projects-view">
              <LayoutChoice value={tiles ? 'tiles' : 'details'} onChange={(viewMode) => onChangeView?.({ viewMode })} />
              <ShowChoice
                heading="Show"
                options={[['description', 'Description'], ['storage', 'Storage']]}
                shown={(id) => Boolean(id === 'description' ? view.showDescription : view.showStorage)}
                onToggle={(id, on) => onChangeView?.(id === 'description' ? { showDescription: on } : { showStorage: on })}
              />
              <ViewChoice<ProjectsSortBy>
                heading="Sort by"
                value={sortBy}
                onChange={(next) => onChangeView?.({ sortBy: next })}
                options={[
                  { id: 'name', label: 'Name', testId: 'projects-sort-name' },
                  { id: 'created_at', label: 'Date created', testId: 'projects-sort-created' },
                  { id: 'storage', label: 'Storage', testId: 'projects-sort-storage' }
                ]}
              />
              <ViewChoice<'asc' | 'desc'>
                heading="Order"
                value={sortDirection}
                onChange={(next) => onChangeView?.({ sortDirection: next })}
                options={[
                  { id: 'asc', testId: 'projects-order-asc', label: <span className="cw-view-option"><SortAscIcon size={13} /> Ascending</span> },
                  { id: 'desc', testId: 'projects-order-desc', label: <span className="cw-view-option"><SortDescIcon size={13} /> Descending</span> }
                ]}
              />
              {!folderIds.length ? null : (
                <FoldChoice
                  heading="Sections"
                  expanded={narrowed || !folderIds.some((id) => folded.has(id))}
                  collapsed={narrowed || folderIds.every((id) => folded.has(id))}
                  onExpand={() => saveFolded(new Set())}
                  onCollapse={() => saveFolded(new Set([...sections, ...subsections].map((s) => s.id)))}
                />
              )}
            </ViewPanel>
            {settingsMenuItems.length > 0 ? (
              <Tooltip title="Manage Project settings, Trash and exports">
                <span>
                  <PopoverMenu
                    triggerLabel={<SettingsIcon size={16} />}
                    triggerVariant="ghost"
                    triggerClassName="cw-toolbar-icon-btn"
                    triggerTestId="projects-settings-btn"
                    ariaLabel="Project settings"
                    menuWidth={240}
                    items={settingsMenuItems}
                  />
                </span>
              </Tooltip>
            ) : null}
          </>
        ) : undefined}
      >
        {isTrash ? (
          shown.length > 0 ? (
            <Tooltip title={allTrashSelected ? 'Deselect all trashed Projects' : 'Select all trashed Projects'}>
              <Button
                data-testid="trash-select-all"
                onClick={() => setSelected(allTrashSelected ? [] : shown.map((p) => p.id))}
              >
                {allTrashSelected ? 'Deselect All' : 'Select All'}
              </Button>
            </Tooltip>
          ) : null
        ) : (
          switcher
        )}
      </PageHead>

      {offerSections ? (
        <Alert
          type="info"
          showIcon
          data-testid="offer-sections"
          title="Sort your Projects into Sections, for example Residential or Interiors."
          closable={{
            onClose: () => {
              setSectionsOffered(true);
              try { localStorage.setItem(SECTIONS_OFFERED, '1'); } catch { /* ignore */ }
            }
          }}
          action={<Button onClick={() => { setNewSectionName(''); setAddingSection(true); }}>Add Section</Button>}
        />
      ) : null}

      {projects.length === 0 && loadState !== 'ready' ? (
        <ListStatus state={loadState} label="Projects" rowHeight={48} onRetry={onReload} />
      ) : missing ? (
        <ContextualState
          kind="unavailable"
          headingLevel={2}
          title="This Section is not here any more"
          message="It was removed or renamed. Its Projects are still in the list."
          action={<Button onClick={() => onOpenFolder?.(null)}>All Projects</Button>}
        />
      ) : empty ? (
        lifecycleFilter === 'active' ? (
          <ContextualState
            kind="empty"
            title="No active Projects yet"
            message="A Project keeps the files, Tasks, Meetings and Notes of one job together. Every Project you can open shows here."
            action={canCreateProject && onOpenNewProject ? <Button variant="primary" onClick={onOpenNewProject}>+ New Project</Button> : undefined}
          />
        ) : (
          <ContextualState
            kind="empty"
            title={isArchived ? 'No archived Projects' : 'Trash is empty'}
            message={isArchived ? 'Archived Projects remain viewable read-only here until restored.' : 'Projects stay in Trash for 30 days. Their files stay in your original storage.'}
          />
        )
      ) : (
        <div
          className={
            nestedSections.length > 0 || openSectionSubs.length > 0
              ? 'cw-projects-nested-container'
              : tiles
                ? 'cw-tiles'
                : 'cw-project-list'
          }
          role={tiles ? 'grid' : 'treegrid'}
          aria-multiselectable
          aria-label={isTrash ? 'Trashed Projects' : isArchived ? 'Archived Projects' : 'Projects'}
          data-testid={sections.length ? 'shared-hierarchy-sections' : undefined}
          onFocus={keys.onFocus}
          onKeyDown={keys.onKeyDown}
          onScroll={scroll.onScroll}
          ref={(node) => { box.current = node; keys.ref.current = node; scroll.ref(node); }}
        >
          {lifecycleFilter === 'active' && !openSection && !openSubsection && nestedSections.length > 0 ? (
            <>
              {renderSectionsCollapse(nestedSections)}
              {rootProjects.length > 0 ? (
                <div className="cw-ungrouped-projects">
                  {renderProjectCollection(rootProjects, 0, false)}
                </div>
              ) : null}
            </>
          ) : lifecycleFilter === 'active' && (openSection || (openSubsection && openSubsectionDepth === 2)) ? (
            <>
              {rootProjects.length > 0 ? renderProjectCollection(rootProjects, 0, false) : null}
              {renderSubsectionsCollapse(openSectionSubs, 0)}
            </>
          ) : tiles ? (
            <div className="cw-tile-grid" role="presentation">
              {rootProjects.map(renderProjectTile)}
            </div>
          ) : (
            rootProjects.map((project) => renderProjectRow(project, 0, false))
          )}
          {drag.active && sections.length && !folderId && lifecycleFilter === 'active' ? (
            <div className="cw-ws-none" data-testid="hierarchy-ungrouped" {...placeTarget(null, null)}>
              Drop here to take a Project out of its Section
            </div>
          ) : null}
          {!rows.length ? (
            <p className="cw-ws-none">
              {narrowed ? (
                <>No Project matches. <Button variant="ghost" onClick={clearFilters}>Clear search</Button></>
              ) : (
                'No Projects here yet.'
              )}
            </p>
          ) : null}
        </div>
      )}

      {/* Multi-selection bar: appears for >= 1 selection in Trash (§13.2) and >= 2 selections in active/archived */}
      {(isTrash && chosenProjects.length >= 1) || (!isTrash && chosen.length > 1) ? (
        <SelectionBar count={isTrash ? chosenProjects.length : chosen.length} noun={mixed ? 'item' : 'Project'} onClear={() => setSelected([])}>
          {isTrash ? (
            <>
              {onRestoreProject ? (
                <Tooltip title="Restore all selected Projects from Trash">
                  <Button
                    variant="primary"
                    disabled={busy || !chosenProjects.every((p) => p.effectiveAccess === 'full' && !readOnlyOrg && !isOffline)}
                    data-testid="trash-restore-selected"
                    onClick={() => void handleRestoreMany(chosenProjects)}
                  >
                    <RestoreRecordIcon size={14} /> Restore Selected
                  </Button>
                </Tooltip>
              ) : null}
              {onPermanentlyDeleteProject ? (
                <Tooltip title="Permanently delete selected Projects">
                  <Button
                    variant="danger"
                    disabled={busy || !chosenProjects.every((p) => p.effectiveAccess === 'full' && !readOnlyOrg && !isOffline)}
                    data-testid="trash-delete-selected"
                    onClick={() => setPermanentDeleteTargets(chosenProjects)}
                  >
                    <DeleteIcon size={14} /> Delete Permanently
                  </Button>
                </Tooltip>
              ) : null}
            </>
          ) : (
            <>
              {onExportProjects && !isOffline ? (
                <Tooltip title="Export selected Project data as a CWOS package">
                  <Button
                    disabled={mixed || !chosenProjects.every((p) => p.effectiveAccess === 'full')}
                    data-testid="projects-export-selected"
                    onClick={() => onExportProjects(chosenProjects.map((p) => p.id))}
                  >
                    <ExternalSquare size={14} /> Export Selected
                  </Button>
                </Tooltip>
              ) : null}
              {onTogglePinProject ? (
                <Button
                  disabled={mixed || !chosenProjects.every(canPin)}
                  title={mixed ? 'A Section cannot be pinned. Choose Projects only.' : undefined}
                  onClick={() =>
                    void (async () => {
                      for (const p of chosenProjects) {
                        if (Boolean(pinnedProjectIds?.has(p.id)) === allPinned) await onTogglePinProject(p.id, p.name, allPinned);
                      }
                    })()
                  }
                >
                  {allPinned && !mixed ? 'Unpin' : 'Pin'}
                </Button>
              ) : null}
              {onMoveProject && lifecycleFilter === 'active' ? (
                <Button
                  disabled={mixed || !chosenProjects.every(canMove)}
                  title={mixed ? 'Choose Projects only.' : chosenProjects.every(canMove) ? undefined : 'You need Full access to every chosen Project.'}
                  onClick={() => openMoveDialog(chosenProjects)}
                >
                  Move…
                </Button>
              ) : null}
            </>
          )}
        </SelectionBar>
      ) : null}

      <ContextMenu
        open={menuItems.length > 0}
        x={menu?.x ?? 0}
        y={menu?.y ?? 0}
        ariaLabel={menuProject ? `Project actions for ${menuProject.name}` : 'Section actions'}
        items={menuItems}
        onClose={() => setMenu(null)}
      />

      {editing && onUpdateProject ? (
        <EditProjectDialog
          project={editing.project}
          part={editing.part}
          onSave={(patch) => onUpdateProject(editing.project.id, patch)}
          onClose={() => setEditing(null)}
        />
      ) : null}

      {/* Project Display Settings Dialog (Projects -> Settings -> Project Display Settings) */}
      <Dialog open={displaySettingsOpen} title="Project Display Settings" description="Choose how Projects are arranged and displayed." onClose={() => setDisplaySettingsOpen(false)}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-3)' }}>
          <LayoutChoice value={view.viewMode === 'tiles' ? 'tiles' : 'details'} onChange={(viewMode) => onChangeView?.({ viewMode })} />
          <ShowChoice
            heading="Visible fields"
            options={[['description', 'Description'], ['storage', 'Storage']]}
            shown={(id) => Boolean(id === 'description' ? view.showDescription : view.showStorage)}
            onToggle={(id, on) => onChangeView?.(id === 'description' ? { showDescription: on } : { showStorage: on })}
          />
          <ViewChoice<ProjectsSortBy>
            heading="Default sort"
            value={sortBy}
            onChange={(next) => onChangeView?.({ sortBy: next })}
            options={[
              { id: 'name', label: 'Name' },
              { id: 'created_at', label: 'Date created' },
              { id: 'storage', label: 'Storage' }
            ]}
          />
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <Button variant="primary" onClick={() => setDisplaySettingsOpen(false)}>Done</Button>
          </div>
        </div>
      </Dialog>

      {/* Manage Sections Dialog (Projects -> Settings -> Manage Sections) (§06, §08, §09) */}
      <Dialog open={sectionManagementOpen} title="Manage Sections" description="Organise, rename, reorder or remove Project Sections (up to 3 levels: Section, Subsection, Nested Subsection). Removing a Section always preserves its Projects and Subsections." onClose={() => setSectionManagementOpen(false)}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-3)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span className="cw-quiet">{sortedSections.length} {sortedSections.length === 1 ? 'Section' : 'Sections'}</span>
            {onCreateSection ? (
              <Button variant="primary" data-testid="manage-sections-add" onClick={() => { setSectionManagementOpen(false); setNewSectionName(''); setAddingSection(true); }}>
                + Add Section
              </Button>
            ) : null}
          </div>
          {sortedSections.length === 0 ? (
            <p className="cw-note" style={{ margin: 0 }}>No Sections yet. Add a Section to organise Projects.</p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 340, overflowY: 'auto' }}>
              {sortedSections.map((sec, idx) => {
                const level2Subs = sortedSubsections.filter((s) => s.sectionId === sec.id && !s.parentSubsectionId);
                return (
                  <React.Fragment key={sec.id}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, padding: '6px 10px', border: '1px solid var(--cw-border-subtle)', borderRadius: 'var(--cw-radius-md)' }}>
                      <span style={{ fontWeight: 600, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{sec.name}</span>
                      <div style={{ display: 'inline-flex', gap: 4, flexShrink: 0 }}>
                        {onCreateSubsection ? (
                          <Tooltip title="Create a Subsection inside this Section">
                            <Button size="row" variant="ghost" aria-label={`Add Subsection to ${sec.name}`} onClick={() => { setSectionManagementOpen(false); setAddSubTarget({ sectionId: sec.id, parentSubsectionId: null, parentName: sec.name, isLevel3: false }); setAddSubName(''); }}>
                              <AddSubsectionIcon size={13} />
                            </Button>
                          </Tooltip>
                        ) : null}
                        {onReorderHierarchy ? (
                          <>
                            <Tooltip title="Move Up">
                              <Button size="row" variant="ghost" disabled={busy || idx === 0} aria-label={`Move ${sec.name} up`} onClick={() => void reorder(sortedSections, idx, -1)}>
                                <ArrowUpIcon size={13} />
                              </Button>
                            </Tooltip>
                            <Tooltip title="Move Down">
                              <Button size="row" variant="ghost" disabled={busy || idx === sortedSections.length - 1} aria-label={`Move ${sec.name} down`} onClick={() => void reorder(sortedSections, idx, 1)}>
                                <ArrowDownIcon size={13} />
                              </Button>
                            </Tooltip>
                          </>
                        ) : null}
                        {onRenameSection ? (
                          <Tooltip title="Rename Section">
                            <Button size="row" variant="ghost" aria-label={`Rename ${sec.name}`} onClick={() => { setSectionManagementOpen(false); setRenameSectionTarget(sec); setRenameSectionValue(sec.name); }}>
                              <EditIcon size={13} />
                            </Button>
                          </Tooltip>
                        ) : null}
                        {onDeleteSection ? (
                          <Tooltip title="Remove this Section while preserving its contents">
                            <Button size="row" variant="ghost" danger aria-label={`Remove ${sec.name}`} onClick={() => { setSectionManagementOpen(false); setDeleteSectionTarget(sec); }}>
                              <DeleteIcon size={13} />
                            </Button>
                          </Tooltip>
                        ) : null}
                      </div>
                    </div>
                    {level2Subs.map((sub2) => {
                      const level3Subs = sortedSubsections.filter((s) => s.sectionId === sec.id && s.parentSubsectionId === sub2.id);
                      return (
                        <React.Fragment key={sub2.id}>
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, padding: '5px 10px', marginInlineStart: 18, border: '1px solid var(--cw-border-subtle)', borderRadius: 'var(--cw-radius-md)' }}>
                            <span style={{ fontWeight: 500, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{sub2.name}</span>
                            <div style={{ display: 'inline-flex', gap: 4, flexShrink: 0 }}>
                              {onCreateSubsection ? (
                                <Tooltip title="Create a Nested Subsection inside this Subsection">
                                  <Button size="row" variant="ghost" aria-label={`Add Subsection to ${sub2.name}`} onClick={() => { setSectionManagementOpen(false); setAddSubTarget({ sectionId: sec.id, parentSubsectionId: sub2.id, parentName: sub2.name, isLevel3: true }); setAddSubName(''); }}>
                                    <AddSubsectionIcon size={13} />
                                  </Button>
                                </Tooltip>
                              ) : null}
                              {onRenameSubsection ? (
                                <Tooltip title="Rename Subsection">
                                  <Button size="row" variant="ghost" aria-label={`Rename ${sub2.name}`} onClick={() => { setSectionManagementOpen(false); setRenameSubTarget(sub2); setRenameSubValue(sub2.name); }}>
                                    <EditIcon size={13} />
                                  </Button>
                                </Tooltip>
                              ) : null}
                              {onDeleteSubsection ? (
                                <Tooltip title="Remove this Subsection while preserving its contents">
                                  <Button size="row" variant="ghost" danger aria-label={`Remove ${sub2.name}`} onClick={() => { setSectionManagementOpen(false); setDeleteSubTarget(sub2); }}>
                                    <DeleteIcon size={13} />
                                  </Button>
                                </Tooltip>
                              ) : null}
                            </div>
                          </div>
                          {level3Subs.map((sub3) => (
                            <div key={sub3.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, padding: '5px 10px', marginInlineStart: 36, border: '1px solid var(--cw-border-subtle)', borderRadius: 'var(--cw-radius-md)' }}>
                              <span style={{ fontWeight: 400, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{sub3.name}</span>
                              <div style={{ display: 'inline-flex', gap: 4, flexShrink: 0 }}>
                                {onRenameSubsection ? (
                                  <Tooltip title="Rename Nested Subsection">
                                    <Button size="row" variant="ghost" aria-label={`Rename ${sub3.name}`} onClick={() => { setSectionManagementOpen(false); setRenameSubTarget(sub3); setRenameSubValue(sub3.name); }}>
                                      <EditIcon size={13} />
                                    </Button>
                                  </Tooltip>
                                ) : null}
                                {onDeleteSubsection ? (
                                  <Tooltip title="Remove this Nested Subsection while preserving its contents">
                                    <Button size="row" variant="ghost" danger aria-label={`Remove ${sub3.name}`} onClick={() => { setSectionManagementOpen(false); setDeleteSubTarget(sub3); }}>
                                      <DeleteIcon size={13} />
                                    </Button>
                                  </Tooltip>
                                ) : null}
                              </div>
                            </div>
                          ))}
                        </React.Fragment>
                      );
                    })}
                  </React.Fragment>
                );
              })}
            </div>
          )}
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <Button variant="secondary" onClick={() => setSectionManagementOpen(false)}>Close</Button>
          </div>
        </div>
      </Dialog>

      <Dialog
        open={moveTargets.length > 0}
        title={moveTargets.length === 1 ? `Move ${moveTargets[0]!.name}` : `Move ${moveTargets.length} Projects`}
        description="A Project is in one place, and it is the same for everyone."
        onClose={() => setMoveTargets([])}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-3)' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
            <label htmlFor="cw-move-section" style={{ fontSize: '13px', fontWeight: 500 }}>Section</label>
            <Select
              id="cw-move-section"
              value={moveSectionId}
              onChange={(value: string) => { setMoveSectionId(value); setMoveSubsectionId(''); }}
              style={{ minWidth: 120 }}
            >
              <Select.Option value="">Not in a Section</Select.Option>
              {sortedSections.map((sec) => (
                <Select.Option key={sec.id} value={sec.id}>{sec.name}</Select.Option>
              ))}
            </Select>
          </div>

          {moveSectionId && modalSubsections.length > 0 ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
              <label htmlFor="cw-move-subsection" style={{ fontSize: '13px', fontWeight: 500 }}>Subsection (optional)</label>
              <Select
                id="cw-move-subsection"
                value={moveSubsectionId}
                onChange={(value: string) => setMoveSubsectionId(value)}
                style={{ minWidth: 120 }}
              >
                <Select.Option value="">Direct in Section</Select.Option>
                {modalSubsections.map((sub) => {
                  const parentSub = sub.parentSubsectionId ? modalSubsections.find((p) => p.id === sub.parentSubsectionId) : null;
                  return (
                    <Select.Option key={sub.id} value={sub.id}>
                      {parentSub ? `${parentSub.name} / ${sub.name}` : sub.name}
                    </Select.Option>
                  );
                })}
              </Select>
            </div>
          ) : null}

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 'var(--cw-space-2)' }}>
            <Button variant="secondary" onClick={() => setMoveTargets([])}>Cancel</Button>
            <Button variant="primary" disabled={busy} onClick={() => void handleMoveConfirm()}>Move</Button>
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
            <Button variant="secondary" onClick={() => setAddingSection(false)}>Cancel</Button>
            <Button type="submit" variant="primary" data-testid="add-section-btn" disabled={busy || !newSectionName.trim()}>Add Section</Button>
          </div>
        </form>
      </Dialog>

      <Dialog open={Boolean(addSubTarget)} title={addSubTarget ? `Add Subsection in ${addSubTarget.parentName}` : 'Add Subsection'} onClose={() => setAddSubTarget(null)}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!addSubTarget || !onCreateSubsection || !addSubName.trim() || busy) return;
            setBusy(true);
            Promise.resolve(onCreateSubsection(addSubTarget.sectionId, addSubName.trim(), addSubTarget.parentSubsectionId))
              .then(() => setAddSubTarget(null))
              .finally(() => setBusy(false));
          }}
          style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-3)' }}
        >
          <TextField label={addSubTarget?.isLevel3 ? 'Nested Subsection name' : 'Subsection name'} value={addSubName} onChange={(e) => setAddSubName(e.target.value)} required />
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 'var(--cw-space-2)' }}>
            <Button variant="secondary" onClick={() => setAddSubTarget(null)}>Cancel</Button>
            <Button
              type="submit"
              variant="primary"
              data-testid="add-subsection-btn"
              disabled={busy || !addSubName.trim()}
            >
              Create Subsection
            </Button>
          </div>
        </form>
      </Dialog>

      <Dialog open={Boolean(renameSectionTarget)} title="Rename Section" onClose={() => setRenameSectionTarget(null)}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-3)' }}>
          <TextField label="Section name" value={renameSectionValue} onChange={(e) => setRenameSectionValue(e.target.value)} required />
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 'var(--cw-space-2)' }}>
            <Button variant="secondary" onClick={() => setRenameSectionTarget(null)}>Cancel</Button>
            <Button
              variant="primary"
              disabled={busy || !renameSectionValue.trim()}
              onClick={() => {
                if (!renameSectionTarget || !onRenameSection || !renameSectionValue.trim()) return;
                setBusy(true);
                Promise.resolve(onRenameSection(renameSectionTarget.id, renameSectionValue.trim(), renameSectionTarget.rowRevision))
                  .then(() => setRenameSectionTarget(null))
                  .finally(() => setBusy(false));
              }}
            >
              Save
            </Button>
          </div>
        </div>
      </Dialog>

      <Dialog open={Boolean(renameSubTarget)} title="Rename Subsection" onClose={() => setRenameSubTarget(null)}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-3)' }}>
          <TextField label="Subsection name" value={renameSubValue} onChange={(e) => setRenameSubValue(e.target.value)} required />
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 'var(--cw-space-2)' }}>
            <Button variant="secondary" onClick={() => setRenameSubTarget(null)}>Cancel</Button>
            <Button
              variant="primary"
              disabled={busy || !renameSubValue.trim()}
              onClick={() => {
                if (!renameSubTarget || !onRenameSubsection || !renameSubValue.trim()) return;
                setBusy(true);
                Promise.resolve(onRenameSubsection(renameSubTarget.id, renameSubValue.trim(), renameSubTarget.rowRevision))
                  .then(() => setRenameSubTarget(null))
                  .finally(() => setBusy(false));
              }}
            >
              Save
            </Button>
          </div>
        </div>
      </Dialog>

      {/* Safe Section Removal Confirmation (§21.3) */}
      <ConfirmDialog
        open={Boolean(deleteSectionTarget)}
        title={deleteSectionTarget ? `Remove “${deleteSectionTarget.name}” Section?` : 'Remove Section?'}
        consequence="This Section will be removed. Its Projects, folders and Subsections will be moved to the parent location. No original files will be deleted."
        confirmLabel="Confirm"
        destructive
        onCancel={() => setDeleteSectionTarget(null)}
        onConfirm={async () => {
          if (!deleteSectionTarget || !onDeleteSection) return;
          await onDeleteSection(deleteSectionTarget.id);
          setDeleteSectionTarget(null);
        }}
      />

      <ConfirmDialog
        open={Boolean(deleteSubTarget)}
        title={deleteSubTarget ? `Remove “${deleteSubTarget.name}” Subsection?` : 'Remove Subsection?'}
        consequence="This Subsection will be removed. Its Projects and folders will be moved to the parent Section. No original files will be deleted."
        confirmLabel="Confirm"
        destructive
        onCancel={() => setDeleteSubTarget(null)}
        onConfirm={async () => {
          if (!deleteSubTarget || !onDeleteSubsection) return;
          await onDeleteSubsection(deleteSubTarget.id);
          setDeleteSubTarget(null);
        }}
      />

      {/* Move Project to Trash Confirmation (§02.1) */}
      <ConfirmDialog
        open={Boolean(trashTarget)}
        title={trashTarget ? `Move “${trashTarget.name}” to Trash?` : 'Move Project to Trash?'}
        consequence="This Project will remain in Trash for 30 days. After that, its Tasks, Notes and Meetings will be permanently deleted. Files in your original storage will remain untouched."
        confirmLabel="Confirm"
        destructive
        onCancel={() => setTrashTarget(null)}
        onConfirm={async () => {
          if (!trashTarget || !onTrashProject) return;
          const target = trashTarget;
          await onTrashProject(target.id);
          setTrashTarget(null);
          showToast(
            `“${target.name}” moved to Trash`,
            onRestoreProject ? () => onRestoreProject(target.id) : undefined
          );
        }}
      />

      {/* Permanent Deletion Confirmation in Trash (§13.5) */}
      <ConfirmDialog
        open={permanentDeleteTargets.length > 0}
        title={
          permanentDeleteTargets.length === 1
            ? `Permanently delete “${permanentDeleteTargets[0]!.name}”?`
            : `Permanently delete ${permanentDeleteTargets.length} Projects?`
        }
        consequence={
          permanentDeleteTargets.length === 1
            ? 'This operation cannot be undone. This Project and its Tasks, Notes and Meetings in Creative Work OS will be permanently deleted. Original files in your customer storage will remain untouched.'
            : `This operation cannot be undone. ${permanentDeleteTargets.map((p) => p.name).slice(0, 5).join(', ')}${permanentDeleteTargets.length > 5 ? ` and ${permanentDeleteTargets.length - 5} more` : ''} and their CWOS records will be permanently deleted. Original files in your customer storage will remain untouched.`
        }
        confirmLabel="Confirm"
        destructive
        onCancel={() => setPermanentDeleteTargets([])}
        onConfirm={handlePermanentDeleteConfirm}
      />
    </div>
  );
};
