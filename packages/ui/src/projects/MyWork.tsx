import React, { useMemo, useState } from 'react';
import { Button as AntButton, Radio, Select, Tooltip } from 'antd';
import { Button } from '../components/Button';
import { ChevronRight, More, SortAscIcon, SortDescIcon } from '../components/Icons';
import { TextField } from '../components/InputsAndPills';
import { ListStatus, type ListLoadState } from '../components/Loading';
import { ContextMenu, Dialog, isEditableContextTarget, PopoverMenu, triggerUniversalRefresh } from '../components/Overlays';
import { ViewChoice, ViewPanel } from '../components/ViewPanel';
import { LayoutChoice, ShowChoice } from '../explorer/Explorer';
import { ProjectMark } from '../explorer/ProjectMark';
import type { ProjectFacts, ProjectsSortBy, ProjectsViewPreferences } from '../explorer/projectFacts';
import { AboutLabel } from '../shell/AboutCard';
import { useHeaderSearch } from '../shell/headerSearch';
import type { AddProblem } from './AddToProjects';
import { StorageProviderBadge } from './FileParts';
import type { ProjectBrowserItem, ProjectSectionModel, ProjectSubsectionModel } from './ProjectsTypes';
import { sortProjects } from './projectsHelpers';
import type { WorkSpaceEntryItem } from './WorkSpaceTypes';

export type MyWorkPart = 'Projects' | 'Others' | 'All';

/** The three views of My Work, on each of its pages. */
export const MyWorkSwitch: React.FC<{ value: MyWorkPart; onChange: (part: MyWorkPart) => void }> = ({ value, onChange }) => (
  <div className="cw-mywork-switch" data-testid="mywork-switch">
    <Radio.Group
      aria-label="My Work"
      optionType="button"
      value={value}
      onChange={(e) => onChange(e.target.value as MyWorkPart)}
      options={([['Projects', 'projects'], ['Others', 'others'], ['All', 'all']] as const).map(([part, about]) => ({
        value: part,
        label: <AboutLabel id={about}>{part}</AboutLabel>
      }))}
    />
  </div>
);

/** Maximum active Projects previewed at the top of My Work → All (Option 04). */
const PREVIEW_LIMIT = 5;
const names = new Intl.Collator(undefined, { sensitivity: 'base', numeric: true });

/**
 * The active Projects section at the top of All / My Work with its own independent View preferences
 * (Layout, Description, Storage, Sort by, Order). Never displays Stage, Progress, Owner, or Date Modified.
 */
export const MyWorkProjects: React.FC<{
  projects: ProjectBrowserItem[];
  loadState: ListLoadState;
  recentProjectIds?: readonly string[];
  facts?: ReadonlyMap<string, ProjectFacts>;
  view?: ProjectsViewPreferences;
  onChangeView?: (patch: Partial<ProjectsViewPreferences>) => void;
  onOpen: (projectId: string) => void;
  onShowAll: () => void;
  onNewProject?: () => void;
  onNewGroup?: () => void;
  onReload?: () => void;
}> = ({ projects, loadState, recentProjectIds = [], facts, view, onChangeView, onOpen, onShowAll, onNewProject, onNewGroup, onReload }) => {
  const wanted = useHeaderSearch()?.value.trim().toLowerCase() ?? '';
  const [workspaceMenu, setWorkspaceMenu] = useState<{ x: number; y: number } | null>(null);
  const [projectRowMenu, setProjectRowMenu] = useState<{ project: ProjectBrowserItem; x: number; y: number } | null>(null);
  const viewMode = view?.viewMode ?? 'details';
  const showDescription = Boolean(view?.showDescription);
  const showStorage = Boolean(view?.showStorage);
  const sortBy: ProjectsSortBy = view?.sortBy ?? 'name';
  const sortDirection: 'asc' | 'desc' = view?.sortDirection ?? 'asc';
  const isList = viewMode === 'details';

  const listed = useMemo(() => {
    const active = projects.filter((project) => (project.lifecycle ?? 'active') === 'active');
    const filtered = active.filter(
      (project) => !wanted || project.name.toLowerCase().includes(wanted) || project.description?.toLowerCase().includes(wanted)
    );
    if (view?.sortBy) {
      return sortProjects(filtered, view.sortBy, sortDirection, facts);
    }
    if (recentProjectIds.length > 0) {
      const place = (id: string) => {
        const at = recentProjectIds.indexOf(id);
        return at < 0 ? Infinity : at;
      };
      return [...filtered].sort((a, b) => (place(a.id) === place(b.id) ? names.compare(a.name, b.name) : place(a.id) - place(b.id)));
    }
    return sortProjects(filtered, 'name', sortDirection, facts);
  }, [projects, wanted, view?.sortBy, sortDirection, facts, recentProjectIds]);

  const shown = wanted ? listed : listed.slice(0, PREVIEW_LIMIT);
  const remainingCount = wanted ? 0 : Math.max(0, listed.length - PREVIEW_LIMIT);

  const continuationRow = remainingCount > 0 ? (
    <button
      type="button"
      className="cw-mywork-continuation-row"
      data-testid="mywork-projects-continuation"
      onClick={onShowAll}
      aria-label={`View ${remainingCount} more ${remainingCount === 1 ? 'project' : 'projects'} in Projects`}
    >
      <span className="cw-mywork-continuation-left">
        <span className="cw-mywork-continuation-icon" aria-hidden="true">
          <More size={15} />
        </span>
        <span>
          {remainingCount} more {remainingCount === 1 ? 'project' : 'projects'}
        </span>
      </span>
      <span className="cw-mywork-continuation-chevron" aria-hidden="true">
        <ChevronRight size={13} />
      </span>
    </button>
  ) : null;

  const renderStorage = (project: ProjectBrowserItem, size: number) => {
    const kinds = facts?.get(project.id)?.storage ?? [];
    if (!kinds.length) return null;
    return (
      <span className="cw-project-storage-badges" data-testid={`mywork-project-storage-${project.id}`}>
        {kinds.map((kind) => (
          <StorageProviderBadge key={kind} kind={kind} size={size} />
        ))}
      </span>
    );
  };

  return (
    <section
      aria-label="Projects"
      data-testid="mywork-projects"
      data-view-mode={isList ? 'list' : 'gallery'}
      className="cw-mywork-section"
      onContextMenu={(e) => {
        if (isEditableContextTarget(e.target)) return;
        if (e.target instanceof Element && e.target.closest('button, a, [role="listitem"]')) return;
        e.preventDefault();
        setWorkspaceMenu({ x: e.clientX, y: e.clientY });
      }}
    >
      <div className="cw-mywork-section-head" data-testid="mywork-projects-header">
        <div className="cw-mywork-section-title">
          <h2>Projects</h2>
          {listed.length > 0 ? (
            <span className="cw-section-badge" data-testid="mywork-projects-count">
              {listed.length}
            </span>
          ) : null}
        </div>
        <div className="cw-mywork-section-tools" role="toolbar" aria-label="Projects section tools" data-testid="mywork-projects-tools">
          {onNewProject ? (
            <Tooltip title="Create a Project in your storage">
              <Button variant="primary" data-testid="mywork-new-project" onClick={onNewProject}>
                + New Project
              </Button>
            </Tooltip>
          ) : null}
          {onNewGroup ? (
            <Tooltip title="Organise Projects into a new Group">
              <Button data-testid="mywork-new-group" onClick={onNewGroup}>
                + New Group
              </Button>
            </Tooltip>
          ) : null}
          <ViewPanel
            ariaLabel="Projects View"
            tooltip="Change Projects layout, sorting and visible information"
            testId="mywork-projects-view"
          >
            <LayoutChoice value={isList ? 'details' : 'tiles'} onChange={(next) => onChangeView?.({ viewMode: next })} />
            <ShowChoice
              heading="Show"
              options={[['description', 'Description'], ['storage', 'Storage']]}
              shown={(id) => (id === 'description' ? showDescription : showStorage)}
              onToggle={(id, on) => onChangeView?.(id === 'description' ? { showDescription: on } : { showStorage: on })}
            />
            <ViewChoice<ProjectsSortBy>
              heading="Sort by"
              value={sortBy}
              onChange={(next) => onChangeView?.({ sortBy: next })}
              options={[
                { id: 'name', label: 'Name', testId: 'mywork-projects-sort-name' },
                { id: 'created_at', label: 'Date created', testId: 'mywork-projects-sort-created' },
                { id: 'modified_at', label: 'Date modified', testId: 'mywork-projects-sort-modified' },
                { id: 'storage', label: 'Storage', testId: 'mywork-projects-sort-storage' }
              ]}
            />
            <ViewChoice<'asc' | 'desc'>
              heading="Order"
              value={sortDirection}
              onChange={(next) => onChangeView?.({ sortBy: view?.sortBy ?? 'name', sortDirection: next })}
              options={[
                { id: 'asc', testId: 'mywork-projects-order-asc', label: <span className="cw-view-option"><SortAscIcon size={13} /> Ascending</span> },
                { id: 'desc', testId: 'mywork-projects-order-desc', label: <span className="cw-view-option"><SortDescIcon size={13} /> Descending</span> }
              ]}
            />
          </ViewPanel>
          {onNewGroup || onReload ? (
            <PopoverMenu
              triggerLabel="⋯"
              triggerTestId="mywork-projects-more"
              ariaLabel="More Projects actions"
              menuWidth={220}
              items={[
                ...(onNewGroup ? [{ id: 'manage-groups', label: 'Manage Groups', onSelect: onNewGroup }] : []),
                ...(onReload ? [{ id: 'refresh-projects', label: 'Refresh Projects', onSelect: onReload }] : [])
              ]}
            />
          ) : null}
        </div>
      </div>
      {!projects.length && loadState !== 'ready' ? (
        <ListStatus state={loadState} label="Projects" rowHeight={64} onRetry={onReload} />
      ) : shown.length ? (
        isList ? (
          <div className="cw-mywork-projects-frame" data-testid="mywork-projects-frame">
            <div className="cw-project-list cw-mywork-projects-scroll" role="list" data-testid="mywork-projects-list">
              {shown.map((project) => {
                const desc = showDescription ? project.description || undefined : undefined;
                const storage = showStorage ? renderStorage(project, 13) : null;
                return (
                  <button
                    key={project.id}
                    type="button"
                    role="listitem"
                    className="cw-project-row cw-mywork-project-row"
                    data-testid={`mywork-project-${project.id}`}
                    title={project.name}
                    onClick={() => onOpen(project.id)}
                    onContextMenu={(event) => {
                      event.preventDefault();
                      event.stopPropagation();
                      setWorkspaceMenu(null);
                      setProjectRowMenu({ project, x: event.clientX, y: event.clientY });
                    }}
                  >
                    <div className="cw-project-main">
                      <ProjectMark name={project.name} url={project.thumbnailUrl} />
                      <span className="cw-project-names">
                        <span className="cw-project-title">{project.name}</span>
                        {desc ? (
                          <Tooltip title={desc.length > 80 ? desc : undefined}>
                            <span className="cw-project-desc" data-testid={`mywork-project-desc-${project.id}`}>{desc}</span>
                          </Tooltip>
                        ) : null}
                      </span>
                    </div>
                    {storage ? <div className="cw-project-storage">{storage}</div> : null}
                  </button>
                );
              })}
            </div>
            {continuationRow}
          </div>
        ) : (
          <div className="cw-mywork-projects-frame" data-testid="mywork-projects-frame">
            <ul className="cw-mywork-cards cw-mywork-projects-scroll" data-testid="mywork-projects-gallery">
              {shown.map((project) => {
                const desc = showDescription ? project.description || undefined : undefined;
                const storage = showStorage ? renderStorage(project, 12) : null;
                return (
                  <li key={project.id}>
                    <AntButton
                      block
                      className={`cw-mywork-card${desc || storage ? ' cw-mywork-card-rich' : ''}`}
                      data-testid={`mywork-project-${project.id}`}
                      title={project.name}
                      onClick={() => onOpen(project.id)}
                      onContextMenu={(event) => {
                        event.preventDefault();
                        event.stopPropagation();
                        setWorkspaceMenu(null);
                        setProjectRowMenu({ project, x: event.clientX, y: event.clientY });
                      }}
                    >
                      <ProjectMark name={project.name} url={project.thumbnailUrl} />
                      <span className="cw-mywork-card-body">
                        <strong className="cw-project-title">{project.name}</strong>
                        {desc ? <span className="cw-project-desc" data-testid={`mywork-project-desc-${project.id}`}>{desc}</span> : null}
                        {storage}
                      </span>
                    </AntButton>
                  </li>
                );
              })}
            </ul>
            {continuationRow}
          </div>
        )
      ) : (
        <p className="cw-note">{wanted ? 'No Project matches.' : 'No active Projects yet.'}</p>
      )}
      <ContextMenu
        open={Boolean(projectRowMenu)}
        x={projectRowMenu?.x ?? 0}
        y={projectRowMenu?.y ?? 0}
        ariaLabel={projectRowMenu ? `Actions for ${projectRowMenu.project.name}` : 'Project actions'}
        onClose={() => setProjectRowMenu(null)}
        items={projectRowMenu ? [
          { id: 'open', group: 'open', label: 'Open', hint: 'Enter', onSelect: () => { const id = projectRowMenu.project.id; setProjectRowMenu(null); onOpen(id); } },
          { id: 'open-all', group: 'nav', label: 'Open in Projects', onSelect: () => { setProjectRowMenu(null); onShowAll(); } }
        ] : []}
      />
      <ContextMenu
        open={Boolean(workspaceMenu)}
        x={workspaceMenu?.x ?? 0}
        y={workspaceMenu?.y ?? 0}
        ariaLabel="Projects workspace actions"
        onClose={() => setWorkspaceMenu(null)}
        items={[
          ...(onNewProject ? [{ id: 'mw-ctx-new-project', group: 'create', label: 'New Project', onSelect: () => { setWorkspaceMenu(null); onNewProject(); } }] : []),
          ...(onNewGroup ? [{ id: 'mw-ctx-new-group', group: 'create', label: 'New Group', onSelect: () => { setWorkspaceMenu(null); onNewGroup(); } }] : []),
          { id: 'mw-ctx-refresh', group: 'refresh', label: 'Refresh', hint: 'F5', onSelect: () => { setWorkspaceMenu(null); triggerUniversalRefresh(onReload); } }
        ]}
      />
    </section>
  );
};

/**
 * Makes a Project from the person's own files and folders. Nothing on the disk moves: the Project shows the same files, and
 * the people in it then see their names. That is said before it happens.
 */
export const ConvertToProjectDialog: React.FC<{
  items: WorkSpaceEntryItem[];
  sections: ProjectSectionModel[];
  subsections: ProjectSubsectionModel[];
  /** Makes the Project once. Trying again after a failure never makes a second one. */
  onCreate: (input: { projectId: string; name: string; sectionId?: string; subsectionId?: string }) => Promise<void>;
  /** Resolves with what did not arrive. */
  onAdd: (items: WorkSpaceEntryItem[], projectId: string) => Promise<AddProblem[]>;
  onOpen: (projectId: string) => void;
  onClose: () => void;
}> = ({ items, sections, subsections, onCreate, onAdd, onOpen, onClose }) => {
  const [projectId] = useState(() => crypto.randomUUID());
  const [name, setName] = useState(() => (items.length === 1 ? (items[0]!.isDirectory ? items[0]!.displayName : items[0]!.displayName.replace(/\.[^.]+$/, '')) : ''));
  const [sectionId, setSectionId] = useState('');
  const [subsectionId, setSubsectionId] = useState('');
  const [made, setMade] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [problems, setProblems] = useState<AddProblem[]>([]);
  const inSection = subsections.filter((sub) => sub.sectionId === sectionId);
  const folders = items.some((item) => item.isDirectory);

  const submit = async () => {
    if (busy || !name.trim()) return;
    setBusy(true);
    setError('');
    try {
      if (!made) await onCreate({ projectId, name: name.trim(), ...(sectionId ? { sectionId } : {}), ...(sectionId && subsectionId ? { subsectionId } : {}) });
      setMade(true);
      const left = problems.length ? items.filter((item) => problems.some((problem) => problem.name === item.displayName)) : items;
      const failed = await onAdd(left, projectId);
      setProblems(failed);
      if (!failed.length) { onClose(); onOpen(projectId); }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The Project could not be created. Try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open title="Convert to Project" description={items.length === 1 ? `“${items[0]!.displayName}” becomes the start of a new Project.` : `${items.length} items become the start of a new Project.`} onClose={() => { if (!busy) onClose(); }}>
      <form className="cw-convert" data-testid="convert-dialog" onSubmit={(event) => { event.preventDefault(); void submit(); }}>
        <TextField label="Project name" required autoFocus maxLength={200} disabled={made} value={name} onChange={(event) => setName(event.target.value)} />
        {sections.length ? (
          <div className="cw-field"><span>Section (optional)</span>
            <Select aria-label="Section (optional)" disabled={made} value={sectionId} onChange={(next: string) => { setSectionId(next); setSubsectionId(''); }} options={[{ value: '', label: 'Not in a Section' }, ...sections.map((section) => ({ value: section.id, label: section.name }))]} />
          </div>
        ) : null}
        {inSection.length ? (
          <div className="cw-field"><span>Subgroup (optional)</span>
            <Select aria-label="Subgroup (optional)" disabled={made} value={subsectionId} onChange={setSubsectionId} options={[{ value: '', label: 'Direct in Group' }, ...inSection.map((sub) => ({ value: sub.id, label: sub.name }))]} />
          </div>
        ) : null}
        <p className="cw-note">Nothing is moved or copied. The files stay where they are and still show in Others. People you add to this Project, and Admins and Owners, see their names{folders ? ' and everything inside the folders' : ''}.</p>
        {problems.length ? (
          <div role="alert" className="cw-file-problems"><div><strong>The Project is there, but some items could not be added.</strong><ul>{problems.map((problem, index) => <li key={index}>{problem.name}: {problem.reason}</li>)}</ul></div></div>
        ) : null}
        {error ? <p role="alert" className="cw-error-text">{error}</p> : null}
        <div className="cw-dialog-actions">
          <Button disabled={busy} onClick={() => { onClose(); if (made) onOpen(projectId); }}>{made ? 'Open Project' : 'Cancel'}</Button>
          <Button type="submit" variant="primary" data-testid="convert-confirm" disabled={busy || !name.trim()}>{busy ? 'Working…' : made ? 'Try again' : 'Convert to Project'}</Button>
        </div>
      </form>
    </Dialog>
  );
};
