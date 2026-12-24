import { useItemDrag } from '../components/useItemDrag';
import React, { useMemo, useState } from 'react';
import { moveItem } from '@cwos/domain';
import { Button } from '../components/Button';
import { ListStatus, type ListLoadState } from '../components/Loading';
import { ChevronIcon } from '../components/Icons';
import { TextField } from '../components/InputsAndPills';
import { ConfirmDialog, ContextMenu, contextMenuKeyboardAnchor, Dialog, MenuItem, PopoverMenu } from '../components/Overlays';
import { SegmentedControl } from '../components/SegmentedControl';
import { OverflowMenu } from '../components/OverflowMenu';
import { PinToggle } from '../components/PinToggle';
import { ContextualState } from '../components/StructureAndForms';
import {
  ProjectBrowserItem,
  ProjectLifecycleState,
  ProjectSectionModel,
  ProjectSubsectionModel
} from './ProjectsTypes';
import { Select, Button as AntButton } from 'antd';

const ProjectThumbnail: React.FC<{ name: string; thumbnailUrl?: string | null }> = ({
  name,
  thumbnailUrl
}) => {
  if (thumbnailUrl) {
    return (
      <img
        src={thumbnailUrl}
        alt=""
        aria-hidden="true"
        style={{
          width: '32px',
          height: '32px',
          borderRadius: 'var(--cw-radius-sm)',
          objectFit: 'cover',
          border: '1px solid var(--cw-border-subtle)',
          flexShrink: 0
        }}
      />
    );
  }
  return (
    <span
      aria-hidden="true"
      data-testid="project-neutral-thumbnail"
      title={name}
      style={{
        width: '32px',
        height: '32px',
        borderRadius: 'var(--cw-radius-sm)',
        background: 'var(--cw-bg-subtle)',
        border: '1px solid var(--cw-border-subtle)',
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0
      }}
    >
      <svg width="15" height="15" viewBox="0 0 16 16" fill="none">
        <rect x="2.5" y="3" width="11" height="10" rx="2" stroke="var(--cw-text-muted)" strokeWidth="1.25" />
        <path d="M5 7h6M5 9.8h4" stroke="var(--cw-text-muted)" strokeWidth="1.25" strokeLinecap="round" />
      </svg>
    </span>
  );
};

interface ProjectRowProps {
  drag?: object;
  project: ProjectBrowserItem;
  readOnlyOrg: boolean;
  isOffline?: boolean;
  pinned?: boolean;
  onOpenProject: (projectId: string) => void;
  onTogglePinProject?: (project: ProjectBrowserItem, currentlyPinned: boolean) => void;
  onOpenMove?: (project: ProjectBrowserItem) => void;
  onArchiveProject?: (project: ProjectBrowserItem) => void;
  onExportProject?: (projectId: string, name: string) => void;
  onCopyProjectLink?: (projectId: string) => void;
  onAddProjectToBoard?: (projectId: string, name: string) => void;
  onRequestTrashProject?: (project: ProjectBrowserItem) => void;
  onRestoreProject?: (project: ProjectBrowserItem) => void;
}

/**
 * Compact Project row shared by Projects and My Projects (UX §20; Phase 05 §6):
 * Shows representative thumbnail (or neutral fallback), Project name, and quiet overflow menu only.
 */
const ProjectRowItem: React.FC<ProjectRowProps> = ({
  project,
  readOnlyOrg,
  isOffline = false,
  pinned = false,
  onOpenProject,
  onTogglePinProject,
  onOpenMove,
  onArchiveProject,
  onExportProject,
  onCopyProjectLink,
  onAddProjectToBoard,
  onRequestTrashProject,
  onRestoreProject,
  drag
}) => {
  const [contextAnchor, setContextAnchor] = useState<{ x: number; y: number } | null>(null);
  const lifecycle = project.lifecycle ?? 'active';
  const isFull = project.effectiveAccess === 'full' && !readOnlyOrg;
  const isPendingSync = Boolean(project.syncState && project.syncState !== 'server_accepted');
  const isTrashed = lifecycle === 'trashed';

  const canPinProject = !readOnlyOrg && !isOffline && lifecycle !== 'trashed' && Boolean(onTogglePinProject);
  const menuItems: MenuItem[] = [];
  if (canPinProject && onTogglePinProject) {
    menuItems.push({
      id: 'pin-toggle',
      label: pinned ? 'Unpin' : 'Pin',
      onSelect: () => onTogglePinProject(project, pinned)
    });
  }
  if (onAddProjectToBoard && !isTrashed && !readOnlyOrg && !isOffline) menuItems.push({ id: 'board', label: 'Add to Board', onSelect: () => onAddProjectToBoard(project.id, project.name) });
  if (onCopyProjectLink && !isTrashed) menuItems.push({ id: 'copy-link', label: 'Copy link', onSelect: () => onCopyProjectLink(project.id) });
  // Reading out one's own work stays possible while the Organisation is read-only.
  if (onExportProject && project.effectiveAccess === 'full' && !isTrashed && !isOffline) {
    menuItems.push({ id: 'export', label: 'Export Project Data', onSelect: () => onExportProject(project.id, project.name) });
  }
  if (isFull) {
    if (lifecycle === 'active') {
      if (onOpenMove) {
        menuItems.push({ id: 'move', label: 'Move…', onSelect: () => onOpenMove(project) });
      }
      if (onArchiveProject) {
        menuItems.push({ id: 'archive', label: 'Archive', onSelect: () => onArchiveProject(project) });
      }
      if (onRequestTrashProject) {
        menuItems.push({
          id: 'trash',
          label: 'Delete',
          danger: true,
          deleteShortcut: true,
          onSelect: () => onRequestTrashProject(project)
        });
      }
    } else if (lifecycle === 'archived') {
      if (onRestoreProject) {
        menuItems.push({
          id: 'restore',
          label: 'Restore to Active',
          onSelect: () => onRestoreProject(project)
        });
      }
      if (onRequestTrashProject) {
        menuItems.push({
          id: 'trash',
          label: 'Delete',
          danger: true,
          deleteShortcut: true,
          onSelect: () => onRequestTrashProject(project)
        });
      }
    } else if (lifecycle === 'trashed' && onRestoreProject) {
      menuItems.push({
        id: 'restore',
        label: 'Restore',
        onSelect: () => onRestoreProject(project)
      });
    }
  }

  const overflowItems = menuItems.filter((item) => item.id !== 'pin-toggle');

  return (
    <div
      className="cw-pinnable-row cw-virtual-row"
      {...drag}
      onContextMenu={(event) => {
        if (!menuItems.length) return;
        event.preventDefault();
        setContextAnchor({ x: event.clientX, y: event.clientY });
      }}
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '10px',
        padding: '6px 8px',
        borderRadius: 'var(--cw-radius-md)',
        borderBottom: '1px solid var(--cw-border-subtle)',
        background: 'var(--cw-bg-surface)'
      }}
    >
      <AntButton type="text" data-testid={`project-row-${project.id}`} disabled={isTrashed} onKeyDown={(event) => {
          if (!menuItems.length) return;
          // Delete runs the row's Delete action, which asks for confirmation before moving the Project to Trash.
          if (event.key === 'Delete' && !event.ctrlKey && !event.metaKey && !event.altKey && !event.shiftKey) {
            const remove = menuItems.find((item) => item.deleteShortcut && !item.disabled);
            if (remove) { event.preventDefault(); remove.onSelect(); return; }
          }
          const anchor = contextMenuKeyboardAnchor(event);
          if (anchor) setContextAnchor(anchor);
        }} onClick={() => {
          if (!isTrashed) {
            onOpenProject(project.id);
          }
        }} style={{ justifyContent: 'flex-start', textAlign: 'start', flex: 1, minWidth: 0, display: 'flex', alignItems: 'center', gap: 'var(--cw-space-3)' }}>
        <ProjectThumbnail name={project.name} thumbnailUrl={project.thumbnailUrl} />
        <span
          style={{
            fontSize: '14px',
            fontWeight: 500,
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap'
          }}
        >
          {project.name}
        </span>
        {isPendingSync ? (
          <span
            data-testid={`project-pending-sync-${project.id}`}
            style={{
              fontSize: '11px',
              color: 'var(--cw-status-warning-text)',
              background: 'var(--cw-status-warning-bg)',
              border: '1px solid var(--cw-status-warning-border)',
              borderRadius: 'var(--cw-radius-pill)',
              padding: '1px 7px',
              flexShrink: 0
            }}
          >
            Awaiting sync
          </span>
        ) : null}
      </AntButton>

      <div style={{ display: 'flex', alignItems: 'center', gap: '2px', flexShrink: 0 }} onClick={(e) => e.stopPropagation()}>
        {canPinProject && onTogglePinProject ? (
          <PinToggle
            pinned={pinned}
            itemLabel={project.name}
            visibility="reveal"
            testId={`project-pin-btn-${project.id}`}
            onToggle={() => onTogglePinProject(project, pinned)}
          />
        ) : null}
        {overflowItems.length > 0 ? (
          <PopoverMenu
            triggerLabel="⋯"
            ariaLabel={`More actions for ${project.name}`}
            items={overflowItems}
          />
        ) : null}
      </div>
      {contextAnchor ? <ContextMenu
        open
        x={contextAnchor.x}
        y={contextAnchor.y}
        ariaLabel={`Project actions for ${project.name}`}
        items={menuItems}
        onClose={() => setContextAnchor(null)}
      /> : null}
    </div>
  );
};

export interface ProjectsBrowserViewProps {
  loadState?: ListLoadState;
  onReload?: () => void;
  mode: 'global' | 'my_projects';
  projects: ProjectBrowserItem[];
  sections: ProjectSectionModel[];
  subsections: ProjectSubsectionModel[];
  lifecycleFilter?: ProjectLifecycleState;
  onChangeLifecycleFilter?: (next: ProjectLifecycleState) => void;
  canCreateProject: boolean;
  canManageHierarchy: boolean;
  readOnlyOrg: boolean;
  isOffline?: boolean;
  expandedSections?: Record<string, boolean>;
  onToggleSection?: (sectionId: string) => void;
  expandedSubsections?: Record<string, boolean>;
  onToggleSubsection?: (subsectionId: string) => void;
  onOpenNewProject?: () => void;
  onOpenProject: (projectId: string) => void;
  pinnedProjectIds?: ReadonlySet<string>;
  onTogglePinProject?: (projectId: string, projectName: string, currentlyPinned: boolean) => Promise<void> | void;
  onCreateSection?: (name: string) => Promise<void> | void;
  onRenameSection?: (sectionId: string, name: string, expectedRevision: number) => Promise<void> | void;
  onDeleteSection?: (sectionId: string) => Promise<void> | void;
  onCreateSubsection?: (sectionId: string, name: string) => Promise<void> | void;
  onRenameSubsection?: (subsectionId: string, name: string, expectedRevision: number) => Promise<void> | void;
  onDeleteSubsection?: (subsectionId: string) => Promise<void> | void;
  onReorderHierarchy?: (payload: {
    sectionIds?: string[];
    sectionId?: string;
    subsectionIds?: string[];
  }) => Promise<void> | void;
  onMoveProject?: (
    projectId: string,
    sectionId: string | null,
    subsectionId: string | null,
    expectedHierarchyRevision?: number
  ) => Promise<void> | void;
  onArchiveProject?: (projectId: string) => Promise<void> | void;
  onExportProject?: (projectId: string, name: string) => void;
  onCopyProjectLink?: (projectId: string) => void;
  onAddProjectToBoard?: (projectId: string, name: string) => void;
  onTrashProject?: (projectId: string) => Promise<void> | void;
  onRestoreProject?: (projectId: string) => Promise<void> | void;
}

export const ProjectsBrowserView: React.FC<ProjectsBrowserViewProps> = ({
  loadState = 'ready',
  onReload,
  mode,
  projects,
  sections,
  subsections,
  lifecycleFilter = 'active',
  onChangeLifecycleFilter,
  canCreateProject,
  canManageHierarchy,
  readOnlyOrg,
  isOffline = false,
  expandedSections: controlledExpandedSections,
  onToggleSection,
  expandedSubsections: controlledExpandedSubsections,
  onToggleSubsection,
  onOpenNewProject,
  onOpenProject,
  pinnedProjectIds,
  onTogglePinProject,
  onCreateSection,
  onRenameSection,
  onDeleteSection,
  onCreateSubsection,
  onRenameSubsection,
  onDeleteSubsection,
  onReorderHierarchy,
  onMoveProject,
  onArchiveProject,
  onExportProject,
  onCopyProjectLink,
  onAddProjectToBoard,
  onTrashProject,
  onRestoreProject
}) => {
  const [localExpandedSections, setLocalExpandedSections] = useState<Record<string, boolean>>({});
  const [localExpandedSubsections, setLocalExpandedSubsections] = useState<Record<string, boolean>>({});
  const expandedSections = controlledExpandedSections ?? localExpandedSections;
  const expandedSubsections = controlledExpandedSubsections ?? localExpandedSubsections;
  const toggleSection = (sectionId: string) => {
    if (onToggleSection) {
      onToggleSection(sectionId);
    } else {
      setLocalExpandedSections((prev) => ({
        ...prev,
        [sectionId]: !(prev[sectionId] ?? true)
      }));
    }
  };
  const toggleSubsection = (subsectionId: string) => {
    if (onToggleSubsection) {
      onToggleSubsection(subsectionId);
    } else {
      setLocalExpandedSubsections((prev) => ({
        ...prev,
        [subsectionId]: !(prev[subsectionId] ?? true)
      }));
    }
  };
  const [newSectionName, setNewSectionName] = useState('');
  const [addingSection, setAddingSection] = useState(false);
  const [busy, setBusy] = useState(false);

  const [moveTarget, setMoveTarget] = useState<ProjectBrowserItem | null>(null);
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

  const sortedSections = useMemo(
    () => [...sections].sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name)),
    [sections]
  );
  const sortedSubsections = useMemo(
    () => [...subsections].sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name)),
    [subsections]
  );

  const effectiveLifecycle: ProjectLifecycleState = mode === 'my_projects' ? 'active' : lifecycleFilter;
  const visibleProjects = useMemo(() => {
    if (mode === 'my_projects') {
      return projects.filter(
        (p) => (p.lifecycle ?? 'active') === 'active' && Boolean(p.personallyInvolved)
      );
    }
    return projects.filter((p) => (p.lifecycle ?? 'active') === effectiveLifecycle);
  }, [projects, mode, effectiveLifecycle]);

  const ungroupedProjects = useMemo(
    () => visibleProjects.filter((p) => !p.sectionId),
    [visibleProjects]
  );

  const showHierarchyControls =
    mode === 'global' && canManageHierarchy && !readOnlyOrg && effectiveLifecycle === 'active';

  const openMoveDialog = (proj: ProjectBrowserItem) => {
    setMoveTarget(proj);
    setMoveSectionId(proj.sectionId ?? '');
    setMoveSubsectionId(proj.subsectionId ?? '');
  };

  const handleMoveConfirm = async () => {
    if (!moveTarget || !onMoveProject) return;
    setBusy(true);
    try {
      await onMoveProject(
        moveTarget.id,
        moveSectionId || null,
        moveSectionId && moveSubsectionId ? moveSubsectionId : null,
        moveTarget.hierarchyRevision
      );
      setMoveTarget(null);
    } finally {
      setBusy(false);
    }
  };

  const handleMoveSectionOrder = async (index: number, delta: -1 | 1) => {
    if (!onReorderHierarchy) return;
    const nextIdx = index + delta;
    if (nextIdx < 0 || nextIdx >= sortedSections.length) return;
    const next = [...sortedSections];
    const [moved] = next.splice(index, 1);
    if (!moved) return;
    next.splice(nextIdx, 0, moved);
    setBusy(true);
    try {
      await onReorderHierarchy({ sectionIds: next.map((s) => s.id) });
    } finally {
      setBusy(false);
    }
  };

  const handleMoveSubsectionOrder = async (
    sectionId: string,
    sectionSubs: ProjectSubsectionModel[],
    index: number,
    delta: -1 | 1
  ) => {
    if (!onReorderHierarchy) return;
    const nextIdx = index + delta;
    if (nextIdx < 0 || nextIdx >= sectionSubs.length) return;
    const next = [...sectionSubs];
    const [moved] = next.splice(index, 1);
    if (!moved) return;
    next.splice(nextIdx, 0, moved);
    setBusy(true);
    try {
      await onReorderHierarchy({
        sectionId,
        subsectionIds: next.map((s) => s.id)
      });
    } finally {
      setBusy(false);
    }
  };

  const hideEmptyBranches = mode === 'my_projects' || !canManageHierarchy;

  // One drag carries either Projects, which change Section, or a Section, which changes position.
  const drag = useItemDrag<{ project: ProjectBrowserItem } | { sectionId: string }>();
  const canMove = (p: ProjectBrowserItem) => Boolean(onMoveProject) && p.effectiveAccess === 'full' && !readOnlyOrg && !isOffline && (p.lifecycle ?? 'active') === 'active';
  const projectDrag = (p: ProjectBrowserItem) => drag.source(canMove(p), () => [{ project: p }]);
  const placeTarget = (sectionId: string | null, subsectionId: string | null) => drag.target(`${sectionId}/${subsectionId}`,
    ([item]) => {
      if (!item) return null;
      if ('sectionId' in item) return sectionId && !subsectionId && item.sectionId !== sectionId ? 'move' : null;
      return (item.project.sectionId ?? null) !== sectionId || (item.project.subsectionId ?? null) !== subsectionId ? 'move' : null;
    },
    ([item]) => {
      if (!item) return;
      if ('project' in item) {
        void onMoveProject?.(item.project.id, sectionId, subsectionId, item.project.hierarchyRevision);
        return;
      }
      const ids = sortedSections.map((section) => section.id);
      void onReorderHierarchy?.({ sectionIds: moveItem(ids, ids.indexOf(item.sectionId), ids.indexOf(sectionId!)) });
    });

  const renderHierarchicalRows = () => {
    const renderedSections = sortedSections.map((sec, secIdx) => {
      const secSubs = sortedSubsections.filter((s) => s.sectionId === sec.id);
      const secDirectProjects = visibleProjects.filter(
        (p) => p.sectionId === sec.id && !p.subsectionId
      );
      const secAllProjectCount =
        secDirectProjects.length +
        secSubs.reduce(
          (acc, sub) => acc + visibleProjects.filter((p) => p.subsectionId === sub.id).length,
          0
        );

      if (hideEmptyBranches && secAllProjectCount === 0) {
        return null;
      }

      const isSecOpen = expandedSections[sec.id] ?? true;

      return (
        <section
          key={sec.id}
          aria-label={`Section ${sec.name}`}
          data-testid={`hierarchy-section-${sec.id}`}
          style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}
        >
          <div
            {...drag.source(Boolean(showHierarchyControls && onReorderHierarchy && sortedSections.length > 1), () => [{ sectionId: sec.id }])}
            {...placeTarget(sec.id, null)}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 'var(--cw-space-2)',
              padding: '6px 4px',
              borderBottom: '1px solid var(--cw-border-subtle)'
            }}
          >
            <AntButton type="text" aria-expanded={isSecOpen} onClick={() => toggleSection(sec.id)} style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
              <ChevronIcon expanded={isSecOpen} />
              <span>{sec.name}</span>
            </AntButton>

            {showHierarchyControls ? (
              <div style={{ display: 'flex', alignItems: 'center', gap: '4px', flexWrap: 'wrap' }}>
                {onCreateSubsection ? (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setAddSubTarget(sec);
                      setAddSubName('');
                    }}
                  >
                    + Subsection
                  </Button>
                ) : null}
                {onReorderHierarchy && sortedSections.length > 1 ? (
                  <>
                    <Button
                      variant="ghost"
                      size="sm"
                      aria-label={`Move section ${sec.name} up`}
                      disabled={busy || secIdx === 0}
                      onClick={() => void handleMoveSectionOrder(secIdx, -1)}
                    >
                      ↑
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      aria-label={`Move section ${sec.name} down`}
                      disabled={busy || secIdx === sortedSections.length - 1}
                      onClick={() => void handleMoveSectionOrder(secIdx, 1)}
                    >
                      ↓
                    </Button>
                  </>
                ) : null}
                <PopoverMenu
                  triggerLabel="⋯"
                  ariaLabel={`Section actions for ${sec.name}`}
                  items={[
                    ...(onRenameSection
                      ? [
                          {
                            id: 'rename',
                            label: 'Rename Section',
                            onSelect: () => {
                              setRenameSectionTarget(sec);
                              setRenameSectionValue(sec.name);
                            }
                          }
                        ]
                      : []),
                    ...(onDeleteSection
                      ? [
                          {
                            id: 'delete',
                            label: 'Remove Section',
                            danger: true,
                            onSelect: () => setDeleteSectionTarget(sec)
                          }
                        ]
                      : [])
                  ]}
                />
              </div>
            ) : null}
          </div>

          {isSecOpen ? (
            <div style={{ paddingLeft: '18px', display: 'flex', flexDirection: 'column', gap: '4px' }}>
              {secDirectProjects.map((p) => (
                <ProjectRowItem
                  key={p.id}
                  project={p}
                  readOnlyOrg={readOnlyOrg}
                  isOffline={isOffline}
                  pinned={Boolean(pinnedProjectIds?.has(p.id))}
                  onOpenProject={onOpenProject}
                  onTogglePinProject={
                    onTogglePinProject
                      ? (proj, currentlyPinned) => void onTogglePinProject(proj.id, proj.name, currentlyPinned)
                      : undefined
                  }
                  drag={projectDrag(p)}
                  onOpenMove={onMoveProject ? openMoveDialog : undefined}
                  onExportProject={onExportProject}
                  onCopyProjectLink={onCopyProjectLink}
                  onAddProjectToBoard={onAddProjectToBoard}
                  onArchiveProject={onArchiveProject ? (proj) => void onArchiveProject(proj.id) : undefined}
                  onRequestTrashProject={onTrashProject ? (proj) => setTrashTarget(proj) : undefined}
                  onRestoreProject={onRestoreProject ? (proj) => void onRestoreProject(proj.id) : undefined}
                />
              ))}

              {secSubs.map((sub, subIdx) => {
                const subProjects = visibleProjects.filter((p) => p.subsectionId === sub.id);
                if (hideEmptyBranches && subProjects.length === 0) {
                  return null;
                }
                const isSubOpen = expandedSubsections[sub.id] ?? true;

                return (
                  <div
                    key={sub.id}
                    data-testid={`hierarchy-subsection-${sub.id}`}
                    {...placeTarget(sec.id, sub.id)}
                    style={{ display: 'flex', flexDirection: 'column', gap: '2px', marginTop: '4px' }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 'var(--cw-space-2)',
                        padding: '4px 4px'
                      }}
                    >
                      <AntButton type="text" aria-expanded={isSubOpen} onClick={() => toggleSubsection(sub.id)} style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                        <ChevronIcon expanded={isSubOpen} />
                        <span>{sub.name}</span>
                      </AntButton>

                      {showHierarchyControls ? (
                        <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                          {onReorderHierarchy && secSubs.length > 1 ? (
                            <>
                              <Button
                                variant="ghost"
                                size="sm"
                                aria-label={`Move subsection ${sub.name} up`}
                                disabled={busy || subIdx === 0}
                                onClick={() => void handleMoveSubsectionOrder(sec.id, secSubs, subIdx, -1)}
                              >
                                ↑
                              </Button>
                              <Button
                                variant="ghost"
                                size="sm"
                                aria-label={`Move subsection ${sub.name} down`}
                                disabled={busy || subIdx === secSubs.length - 1}
                                onClick={() => void handleMoveSubsectionOrder(sec.id, secSubs, subIdx, 1)}
                              >
                                ↓
                              </Button>
                            </>
                          ) : null}
                          <PopoverMenu
                            triggerLabel="⋯"
                            ariaLabel={`Subsection actions for ${sub.name}`}
                            items={[
                              ...(onRenameSubsection
                                ? [
                                    {
                                      id: 'rename',
                                      label: 'Rename Subsection',
                                      onSelect: () => {
                                        setRenameSubTarget(sub);
                                        setRenameSubValue(sub.name);
                                      }
                                    }
                                  ]
                                : []),
                              ...(onDeleteSubsection
                                ? [
                                    {
                                      id: 'delete',
                                      label: 'Remove Subsection',
                                      danger: true,
                                      onSelect: () => setDeleteSubTarget(sub)
                                    }
                                  ]
                                : [])
                            ]}
                          />
                        </div>
                      ) : null}
                    </div>

                    {isSubOpen ? (
                      <div style={{ paddingLeft: '18px', display: 'flex', flexDirection: 'column', gap: '2px' }}>
                        {subProjects.length === 0 ? (
                          <div style={{ fontSize: '12px', color: 'var(--cw-text-muted)', padding: '4px 8px' }}>
                            No Projects in this Subsection yet.
                          </div>
                        ) : (
                          subProjects.map((p) => (
                            <ProjectRowItem
                              key={p.id}
                              project={p}
                              readOnlyOrg={readOnlyOrg}
                              isOffline={isOffline}
                              pinned={Boolean(pinnedProjectIds?.has(p.id))}
                              onOpenProject={onOpenProject}
                              onTogglePinProject={
                                onTogglePinProject
                                  ? (proj, currentlyPinned) => void onTogglePinProject(proj.id, proj.name, currentlyPinned)
                                  : undefined
                              }
                              drag={projectDrag(p)}
                              onOpenMove={onMoveProject ? openMoveDialog : undefined}
                              onExportProject={onExportProject}
                              onCopyProjectLink={onCopyProjectLink}
                              onAddProjectToBoard={onAddProjectToBoard}
                              onArchiveProject={
                                onArchiveProject ? (proj) => void onArchiveProject(proj.id) : undefined
                              }
                              onRequestTrashProject={
                                onTrashProject ? (proj) => setTrashTarget(proj) : undefined
                              }
                              onRestoreProject={
                                onRestoreProject ? (proj) => void onRestoreProject(proj.id) : undefined
                              }
                            />
                          ))
                        )}
                      </div>
                    ) : null}
                  </div>
                );
              })}

              {secDirectProjects.length === 0 && secSubs.length === 0 ? (
                <div style={{ fontSize: '12px', color: 'var(--cw-text-muted)', padding: '4px 8px' }}>
                  No Projects in this Section yet.
                </div>
              ) : null}
            </div>
          ) : null}
        </section>
      );
    });

    const hasAnyVisibleSections = renderedSections.some(Boolean);

    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-4)' }}>
        {hasAnyVisibleSections && mode === 'global' ? (
          <div
            data-testid="shared-hierarchy-sections"
            style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-4)' }}
          >
            {renderedSections}
          </div>
        ) : (
          renderedSections
        )}
        {ungroupedProjects.length > 0 || (drag.active && sortedSections.length > 0) ? (
          <section
            aria-label="Ungrouped Projects"
            data-testid="hierarchy-ungrouped"
            {...placeTarget(null, null)}
            style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}
          >
            {hasAnyVisibleSections ? (
              <div
                style={{
                  fontSize: '13px',
                  fontWeight: 600,
                  color: 'var(--cw-text-secondary)',
                  padding: '6px 4px',
                  borderBottom: '1px solid var(--cw-border-subtle)'
                }}
              >
                Ungrouped
              </div>
            ) : null}
            {ungroupedProjects.map((p) => (
              <ProjectRowItem
                key={p.id}
                project={p}
                readOnlyOrg={readOnlyOrg}
                isOffline={isOffline}
                pinned={Boolean(pinnedProjectIds?.has(p.id))}
                onOpenProject={onOpenProject}
                onTogglePinProject={
                  onTogglePinProject
                    ? (proj, currentlyPinned) => void onTogglePinProject(proj.id, proj.name, currentlyPinned)
                    : undefined
                }
                drag={projectDrag(p)}
                onOpenMove={onMoveProject ? openMoveDialog : undefined}
                onExportProject={onExportProject}
                onCopyProjectLink={onCopyProjectLink}
                onAddProjectToBoard={onAddProjectToBoard}
                onArchiveProject={onArchiveProject ? (proj) => void onArchiveProject(proj.id) : undefined}
                onRequestTrashProject={onTrashProject ? (proj) => setTrashTarget(proj) : undefined}
                onRestoreProject={onRestoreProject ? (proj) => void onRestoreProject(proj.id) : undefined}
              />
            ))}
          </section>
        ) : null}
      </div>
    );
  };

  const renderFlatLifecycleRows = () => (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
      {effectiveLifecycle === 'trashed' ? (
        <p style={{ margin: '0 0 6px', fontSize: '13px', color: 'var(--cw-text-secondary)' }}>
          Deleted Projects remain in Trash for 30 days. Physical files on external storage are never deleted.
        </p>
      ) : null}
      {visibleProjects.map((p) => (
        <ProjectRowItem
          key={p.id}
          project={p}
          readOnlyOrg={readOnlyOrg}
          isOffline={isOffline}
          pinned={Boolean(pinnedProjectIds?.has(p.id))}
          onOpenProject={onOpenProject}
          onTogglePinProject={
            onTogglePinProject
              ? (proj, currentlyPinned) => void onTogglePinProject(proj.id, proj.name, currentlyPinned)
              : undefined
          }
          onOpenMove={onMoveProject ? openMoveDialog : undefined}
          onExportProject={onExportProject}
          onCopyProjectLink={onCopyProjectLink}
          onAddProjectToBoard={onAddProjectToBoard}
          onArchiveProject={onArchiveProject ? (proj) => void onArchiveProject(proj.id) : undefined}
          onRequestTrashProject={onTrashProject ? (proj) => setTrashTarget(proj) : undefined}
          onRestoreProject={onRestoreProject ? (proj) => void onRestoreProject(proj.id) : undefined}
        />
      ))}
    </div>
  );

  const modalSubsections = moveSectionId
    ? sortedSubsections.filter((s) => s.sectionId === moveSectionId)
    : [];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-4)' }}>
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 'var(--cw-space-3)'
        }}
      >
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 'var(--cw-space-3)' }}>
          <h1 style={{ margin: 0, fontSize: '20px', fontWeight: 600 }}>
            {mode === 'my_projects' ? 'My Projects' : 'Projects'}
          </h1>
          {mode === 'global' && onChangeLifecycleFilter ? (
            <SegmentedControl
              ariaLabel="Project lifecycle filter"
              size="sm"
              value={effectiveLifecycle}
              onChange={onChangeLifecycleFilter}
              options={[
                { id: 'active', label: 'Active', testId: 'projects-filter-active' },
                { id: 'archived', label: 'Archived', testId: 'projects-filter-archived' },
                { id: 'trashed', label: 'Trash', testId: 'projects-filter-trashed' }
              ]}
            />
          ) : null}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--cw-space-2)' }}>
          {mode === 'global' && canCreateProject && onOpenNewProject ? (
            <Button
              variant="primary"
              size="sm"
              data-testid="new-project-button"
              onClick={onOpenNewProject}
            >
              + New Project
            </Button>
          ) : null}
          {showHierarchyControls && onCreateSection ? (
            <OverflowMenu
              label="Projects page actions"
              actions={[{ id: 'add-section', label: 'Add Section', onSelect: () => { setNewSectionName(''); setAddingSection(true); } }]}
            />
          ) : null}
        </div>
      </div>

      {projects.length === 0 && loadState !== 'ready' ? (
        <ListStatus state={loadState} label="Projects" rowHeight={48} onRetry={onReload} />
      ) : effectiveLifecycle === 'active' ? (
        visibleProjects.length === 0 && (hideEmptyBranches || sortedSections.length === 0) ? (
          <ContextualState
            kind="empty"
            title={mode === 'my_projects' ? 'No active Project involvement' : 'No active Projects yet'}
            message={
              mode === 'my_projects'
                ? 'Active Projects where you are a creator, Project Team member, linked Organisation Team participant, or active Task / Schedule participant appear here.'
                : 'Projects you can access in this Organisation will appear here.'
            }
            action={
              mode === 'global' && canCreateProject && onOpenNewProject ? (
                <Button variant="primary" size="sm" onClick={onOpenNewProject}>
                  + New Project
                </Button>
              ) : undefined
            }
          />
        ) : (
          renderHierarchicalRows()
        )
      ) : visibleProjects.length === 0 ? (
        <ContextualState
          kind="empty"
          title={effectiveLifecycle === 'archived' ? 'No archived Projects' : 'Trash is empty'}
          message={
            effectiveLifecycle === 'archived'
              ? 'Archived Projects remain viewable read-only here until restored.'
              : 'Deleted Projects are held here for 30 days and never remove physical files.'
          }
        />
      ) : (
        renderFlatLifecycleRows()
      )}

      <Dialog
        open={Boolean(moveTarget)}
        title={moveTarget ? `Move ${moveTarget.name}` : 'Move Project'}
        description="A Project has one shared location in the Organisation hierarchy."
        onClose={() => setMoveTarget(null)}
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
              <Select.Option value="">Ungrouped</Select.Option>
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
            <Button variant="secondary" onClick={() => setMoveTarget(null)}>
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
        consequence="All Projects in this Section and its Subsections will move to Ungrouped. No Projects or permissions will be deleted."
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
        consequence="This moves the Project to Trash for 30 days, after which it is eligible for permanent cleanup. Physical files in connected storage are never deleted."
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
