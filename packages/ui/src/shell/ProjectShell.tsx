import { ABOUT, AboutLabel, aboutOf } from './AboutCard';
import React, { useLayoutEffect, useRef, useState } from 'react';
import { OverflowMenu, type MenuAction } from '../components/OverflowMenu';
import { Button } from '../components/Button';
import { PopoverMenu } from '../components/Overlays';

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
  | 'contacts'
  | 'settings';

export interface ProjectShellProps {
  projectName: string;
  activeDestination: ProjectDestination;
  dashboardOpen: boolean;
  /** Actions on the Project itself, beside its name. */
  actions?: MenuAction[];
  /** Under More, after Team and Contacts. */
  moreActions?: MenuAction[];
  onOpenDashboard: () => void;
  onSelectDestination: (dest: ProjectDestination) => void;
  dashboardContent: React.ReactNode;
  children: React.ReactNode;
}

/** The owner's fixed order (2026-12-24). About, Notes and Documents are parts of Overview and keep their own addresses. */
export const PROJECT_TABS: Array<{ id: ProjectDestination; label: string }> = [
  { id: 'work_space', label: 'Project Files' },
  { id: 'about', label: 'Overview' },
  { id: 'project_tasks', label: 'Project Tasks' },
  { id: 'project_meetings', label: 'Project Meetings' },
  { id: 'project_library', label: 'Project Library' },
  { id: 'project_schedule', label: 'Project Schedule' }
];
const MORE_TABS: typeof PROJECT_TABS = [
  { id: 'team', label: 'Team' },
  { id: 'contacts', label: 'Contacts' },
  { id: 'settings', label: 'Project Settings' }
];
const aboutTab = (id: ProjectDestination) => aboutOf(`project_${id}`)!;
const tabIcon = (id: ProjectDestination) => { const Icon = ABOUT[aboutTab(id)].icon; return <Icon size={14} />; };
/** The tab a page belongs to. */
export const projectTabOf = (destination: ProjectDestination): ProjectDestination => (destination === 'notes' || destination === 'documents' ? 'about' : destination);
export const projectTabLabel = (destination: ProjectDestination) => [...PROJECT_TABS, ...MORE_TABS].find((tab) => tab.id === projectTabOf(destination))!.label;

/** One Project: its name, the Dashboard beside it, and the same tabs in the same order for everyone (Product §8.4). */
export const ProjectShell: React.FC<ProjectShellProps> = ({
  projectName, activeDestination, dashboardOpen, actions = [], moreActions = [], onOpenDashboard, onSelectDestination, dashboardContent, children
}) => {
  const active = dashboardOpen ? null : projectTabOf(activeDestination);
  // Tabs without room move under More, the last ones first, so the row never wraps and never changes its order.
  const nav = useRef<HTMLElement | null>(null);
  const ruler = useRef<HTMLDivElement | null>(null);
  const [fits, setFits] = useState(PROJECT_TABS.length);
  useLayoutEffect(() => {
    if (!nav.current || !ruler.current) return;
    const measure = () => {
      const widths = [...ruler.current!.children].map((tab) => (tab as HTMLElement).offsetWidth);
      const more = widths.pop() ?? 0;
      const room = nav.current!.clientWidth;
      if (!room) return;
      let [count, used] = [0, more];
      while (count < widths.length && used + widths[count]! <= room) used += widths[count++]!;
      setFits(Math.max(1, count));
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const watch = new ResizeObserver(measure);
    watch.observe(nav.current);
    return () => watch.disconnect();
  }, []);
  const row = PROJECT_TABS.slice(0, fits);
  const under = [...PROJECT_TABS.slice(fits), ...MORE_TABS];
  const openUnderMore = under.find((tab) => tab.id === active);

  // Alt+Page Down / Alt+Page Up (Option on a Mac) move to the next or previous Project section.
  const sectionKeys = useRef({ active, select: onSelectDestination });
  sectionKeys.current = { active, select: onSelectDestination };
  React.useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || !event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      const step = event.key === 'PageDown' ? 1 : event.key === 'PageUp' ? -1 : 0;
      if (!step) return;
      const index = PROJECT_TABS.findIndex((tab) => tab.id === sectionKeys.current.active);
      event.preventDefault();
      sectionKeys.current.select(PROJECT_TABS[(index < 0 ? 0 : index + step + PROJECT_TABS.length) % PROJECT_TABS.length]!.id);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <div className="cw-project-page">
      <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--cw-space-3)' }}>
        <h1 style={{ minWidth: 0, overflowWrap: 'anywhere' }}>{projectName}</h1>
        <Button data-testid="project-dashboard-button" aria-pressed={dashboardOpen} className={dashboardOpen ? 'cw-pressed' : undefined} onClick={onOpenDashboard}><AboutLabel id="project_dashboard">Dashboard</AboutLabel></Button>
        {actions.length ? <OverflowMenu label={`Actions for ${projectName}`} actions={actions} /> : null}
      </div>

      <nav ref={nav} aria-label="Project destinations" className="cw-project-tabs">
        <div ref={ruler} className="cw-project-tab-ruler" aria-hidden="true">
          {PROJECT_TABS.map((tab) => <span key={tab.id} className="cw-project-tab"><AboutLabel id={aboutTab(tab.id)}>{tab.label}</AboutLabel></span>)}
          <span className="cw-project-tab">More: Contacts ⌄</span>
        </div>
        {row.map((tab) => (
          <button key={tab.id} type="button" className="cw-project-tab" aria-current={active === tab.id ? 'page' : undefined} data-testid={`project-tab-${tab.id}`} onClick={() => onSelectDestination(tab.id)}><AboutLabel id={aboutTab(tab.id)}>{tab.label}</AboutLabel></button>
        ))}
        <PopoverMenu triggerLabel={openUnderMore ? `More: ${openUnderMore.label}` : 'More'} triggerClassName="cw-project-tab" triggerTestId="project-tabs-more" triggerCurrent={Boolean(openUnderMore)} align="end" menuWidth={220}
          ariaLabel={openUnderMore ? `More, ${openUnderMore.label} is open` : 'More Project destinations'}
          items={[
            ...under.map((tab) => ({ id: tab.id, testId: `more-tab-${tab.id}`, label: tab.label, icon: tabIcon(tab.id), current: tab.id === active, onSelect: () => onSelectDestination(tab.id) })),
            ...moreActions.map((action) => ({ ...action, group: 'actions', testId: `more-${action.id}` }))
          ]} />
      </nav>
      <div>{dashboardOpen ? dashboardContent : children}</div>
    </div>
  );
};
