import { OverflowMenu, type MenuAction } from '../components/OverflowMenu';
import React, { useRef, useState } from 'react';
import { Button } from '../components/Button';
import { useTabOrder } from '../components/CustomPanels';
import { ChevronDown, ChevronLeft, ChevronRight, CloseIcon, PlusIcon } from '../components/Icons';
import { ContextMenu, contextMenuKeyboardAnchor, type MenuItem } from '../components/Overlays';
import { useMenuDismissal } from '../components/useTemporaryOverlay';
import { anchorPanelEnd } from '../components/anchorPanel';

export type ProjectDestination =
  | 'work_space'
  | 'about'
  | 'notes'
  | 'documents'
  | 'project_tasks'
  | 'project_schedule'
  | 'project_meetings'
  | 'project_library'
  | 'team'
  | 'contacts';

export interface ProjectShellProps {
  projectName: string;
  activeDestination: ProjectDestination;
  dashboardOpen: boolean;
  /** Less frequent actions on the Project itself. */
  actions?: MenuAction[];
  onOpenDashboard: () => void;
  onSelectDestination: (dest: ProjectDestination) => void;
  dashboardContent: React.ReactNode;
  children: React.ReactNode;
}

/** The owner's default row is Work Space, About and Notes. The rest waits under More until a person adds it (UX-115). */
export const PROJECT_TABS: Array<{ id: ProjectDestination; label: string; defaultHidden?: boolean }> = [
  { id: 'work_space', label: 'Work Space' },
  { id: 'about', label: 'About' },
  { id: 'notes', label: 'Notes' },
  { id: 'documents', label: 'Documents', defaultHidden: true },
  { id: 'project_tasks', label: 'Tasks', defaultHidden: true },
  { id: 'project_schedule', label: 'Schedule', defaultHidden: true },
  { id: 'project_meetings', label: 'Meetings', defaultHidden: true },
  { id: 'project_library', label: 'Library', defaultHidden: true },
  { id: 'team', label: 'Team', defaultHidden: true },
  { id: 'contacts', label: 'Contacts', defaultHidden: true }
];
const labelOf = (id: string) => PROJECT_TABS.find((tab) => tab.id === id)!.label;

/**
 * One Project: its name, the Dashboard beside it, and a personal row of tabs (Product §8.4; UX §21).
 * Work Space is always first. The open page always shows in the row, even when it lives under More.
 */
export const ProjectShell: React.FC<ProjectShellProps> = ({
  projectName, activeDestination, dashboardOpen, actions = [], onOpenDashboard, onSelectDestination, dashboardContent, children
}) => {
  const tabs = useTabOrder('project_row', PROJECT_TABS, ['work_space']);
  const [menu, setMenu] = useState<{ id: string; x: number; y: number } | null>(null);
  const row = dashboardOpen || tabs.order.includes(activeDestination) ? tabs.order : [...tabs.order, activeDestination];
  // Alt+Page Down / Alt+Page Up (Option on a Mac) move to the next or previous Project section, in this person's tab order.
  const sectionKeys = useRef({ order: row, active: activeDestination, select: onSelectDestination, dashboardOpen });
  sectionKeys.current = { order: row, active: activeDestination, select: onSelectDestination, dashboardOpen };
  React.useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || !event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      const step = event.key === 'PageDown' ? 1 : event.key === 'PageUp' ? -1 : 0;
      const { order, active, select, dashboardOpen: onDashboard } = sectionKeys.current;
      if (!step) return;
      const index = onDashboard ? -1 : order.indexOf(active);
      const next = order[(index < 0 ? 0 : index + step + order.length) % order.length];
      if (!next) return;
      event.preventDefault();
      select(next as ProjectDestination);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const tabMenu = (id: string): MenuItem[] => !tabs.editable || id === 'work_space' ? [] : tabs.hidden.includes(id)
    ? [{ id: 'add', label: 'Add to tabs', onSelect: () => tabs.show(id) }]
    : [
        { id: 'left', label: 'Move left', disabled: tabs.order.indexOf(id) <= 1, onSelect: () => tabs.move(id, -1) },
        { id: 'right', label: 'Move right', disabled: tabs.order.at(-1) === id, onSelect: () => tabs.move(id, 1) },
        { id: 'hide', label: 'Move to More', onSelect: () => tabs.hide(id) }
      ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-4)' }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 'var(--cw-space-3)' }}>
        <h1>{projectName}</h1>
        <Button data-testid="project-dashboard-button" aria-pressed={dashboardOpen} className={dashboardOpen ? 'cw-pressed' : undefined} onClick={onOpenDashboard}>Dashboard</Button>
        {actions.length ? <OverflowMenu label={`Actions for ${projectName}`} actions={actions} /> : null}
      </div>

      <nav aria-label="Project destinations" className="cw-project-tabs">
        <div className="cw-project-tab-row">
          {row.map((id) => {
            const active = !dashboardOpen && activeDestination === id;
            const { onKeyDown, ...drag } = (tabs.hidden.includes(id) ? {} : tabs.tabProps(id)) as { onKeyDown?: (event: React.KeyboardEvent) => void };
            return (
              <button key={id} type="button" className="cw-project-tab" aria-current={active ? 'page' : undefined} data-testid={`project-tab-${id}`}
                title={tabMenu(id).length ? 'Right-click for more. Drag to reorder.' : undefined} {...drag}
                onClick={() => onSelectDestination(id as ProjectDestination)}
                onContextMenu={(event) => { if (!tabMenu(id).length) return; event.preventDefault(); setMenu({ id, x: event.clientX, y: event.clientY }); }}
                onKeyDown={(event) => {
                  onKeyDown?.(event);
                  const anchor = tabMenu(id).length ? contextMenuKeyboardAnchor(event) : null;
                  if (anchor) setMenu({ id, ...anchor });
                }}>
                {labelOf(id)}
              </button>
            );
          })}
        </div>
        <MoreTabs tabs={tabs} onOpen={onSelectDestination} />
      </nav>
      <ContextMenu open={menu !== null} x={menu?.x ?? 0} y={menu?.y ?? 0} ariaLabel={menu ? `Tab ${labelOf(menu.id)}` : 'Tab'} items={menu ? tabMenu(menu.id) : []} onClose={() => setMenu(null)} />
      <div>{dashboardOpen ? dashboardContent : children}</div>
    </div>
  );
};

/** The pages outside the row, each with Add to tabs, and the same moves as dragging for keyboard and touch. */
const MoreTabs: React.FC<{ tabs: ReturnType<typeof useTabOrder>; onOpen: (id: ProjectDestination) => void }> = ({ tabs, onOpen }) => {
  const [open, setOpen] = useState(false);
  const [arranging, setArranging] = useState(false);
  const close = () => { setOpen(false); setArranging(false); };
  const container = useMenuDismissal(open, close);
  const line = (id: string, buttons: React.ReactNode) => (
    <li key={id}>
      <Button variant="ghost" className="cw-tab-choice" data-testid={`more-tab-${id}`} onClick={() => { close(); onOpen(id as ProjectDestination); }}>{labelOf(id)}</Button>
      {buttons}
    </li>
  );
  return (
    <div ref={container} style={{ position: 'relative', flexShrink: 0 }}>
      <button type="button" className="cw-project-tab" aria-haspopup="dialog" aria-expanded={open} aria-label="More Project destinations" data-testid="project-tabs-more" onClick={() => (open ? close() : setOpen(true))}>
        More <ChevronDown size={11} />
      </button>
      {open ? (
        <div ref={anchorPanelEnd} role="dialog" aria-label="More Project destinations" className="cw-view-panel cw-tab-panel">
          {tabs.hidden.length ? (
            <ul aria-label="Under More">
              {tabs.hidden.map((id) => line(id, tabs.editable
                ? <Button size="row" aria-label={`Add ${labelOf(id)} to tabs`} onClick={() => tabs.show(id)}><PlusIcon size={11} /> Add to tabs</Button> : null))}
            </ul>
          ) : <span className="cw-menu-note">Every page is in the row.</span>}
          {tabs.editable ? (
            <>
              <Button variant="ghost" aria-expanded={arranging} onClick={() => setArranging(!arranging)}>Arrange tabs <ChevronDown size={11} /></Button>
              {arranging ? (
                <ul aria-label="Tabs in the row">
                  {tabs.order.filter((id) => !tabs.isFixed(id)).map((id, index, list) => line(id, (
                    <>
                      <Button size="row" aria-label={`Move ${labelOf(id)} left`} disabled={index === 0} onClick={() => tabs.move(id, -1)}><ChevronLeft size={11} /></Button>
                      <Button size="row" aria-label={`Move ${labelOf(id)} right`} disabled={index === list.length - 1} onClick={() => tabs.move(id, 1)}><ChevronRight size={11} /></Button>
                      <Button size="row" aria-label={`Move ${labelOf(id)} to More`} onClick={() => tabs.hide(id)}><CloseIcon size={11} /></Button>
                    </>
                  )))}
                </ul>
              ) : null}
              {tabs.customised ? <Button variant="ghost" onClick={tabs.reset}>Restore the first tabs</Button> : null}
            </>
          ) : null}
        </div>
      ) : null}
    </div>
  );
};
