import React from 'react';
import { OrganisationLifecycle, OrganisationRole } from '@cwos/domain';
import { DestinationIcon } from '../components/Icons';
import { HierarchyNode, HierarchyTree } from '../components/StructureAndForms';
import { AskSearchComposer } from './AskSearchComposer';

export type MyWorkSection =
  | 'my_projects'
  | 'boards'
  | 'tasks'
  | 'schedule'
  | 'meetings'
  | 'pinned';

export interface MyWorkSidebarProps {
  open: boolean;
  activeSection: MyWorkSection | null;
  onSelectSection: (section: MyWorkSection) => void;
  myProjectsHierarchy: HierarchyNode[];
  selectedProjectId?: string | null;
  onSelectProject: (projectId: string) => void;
  onClose?: () => void;
  mobile?: boolean;
}

const MY_WORK_SIDEBAR_ORDER: Array<{ id: MyWorkSection; label: string }> = [
  { id: 'my_projects', label: 'My Projects' },
  { id: 'boards', label: 'Boards' },
  { id: 'tasks', label: 'Tasks' },
  { id: 'schedule', label: 'Schedule' },
  { id: 'meetings', label: 'Meetings' },
  { id: 'pinned', label: 'Pinned' }
];

export const MyWorkSidebar: React.FC<MyWorkSidebarProps> = ({
  open,
  activeSection,
  onSelectSection,
  myProjectsHierarchy,
  selectedProjectId,
  onSelectProject, onClose, mobile
}) => {
  const [expanded, setExpanded] = React.useState(true);
  const drawer = React.useRef<HTMLDialogElement>(null);
  React.useEffect(() => {
    const dialog = drawer.current;
    if (!dialog) return;
    if (mobile && open) {
      if (typeof dialog.showModal === 'function') {
        if (!dialog.open) dialog.showModal();
      } else {
        dialog.setAttribute('open', '');
      }
    } else if (dialog.open) {
      if (typeof dialog.close === 'function') dialog.close();
      else dialog.removeAttribute('open');
    }
    return () => {
      if (dialog.open) {
        if (typeof dialog.close === 'function') dialog.close();
        else dialog.removeAttribute('open');
      }
    };
  }, [open, mobile]);
  const sidebar = (
  <aside
    className="cw-sidebar"
    data-open={open ? 'true' : 'false'}
    aria-label="My Work sidebar"
    style={{ display: open ? 'block' : 'none' }}
  >
    {mobile ? (
      <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '8px' }}>
        <button
          type="button"
          onClick={onClose}
          style={{
            border: '1px solid var(--cw-border-subtle)',
            borderRadius: 'var(--cw-radius-sm)',
            background: 'var(--cw-bg-surface)',
            color: 'var(--cw-text-secondary)',
            font: 'inherit',
            fontSize: '12px',
            padding: '4px 8px',
            cursor: 'pointer'
          }}
        >
          Close navigation
        </button>
      </div>
    ) : null}
    <nav aria-label="My Work sections" style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
      {MY_WORK_SIDEBAR_ORDER.map((item) => {
        const isActive = activeSection === item.id;
        return (
          <div key={item.id}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '2px' }}>
              <button
                type="button"
                data-testid={`sidebar-${item.id}`}
                aria-current={isActive ? 'page' : undefined}
                onClick={() => onSelectSection(item.id)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  flex: 1,
                  padding: '7px 10px',
                  border: 'none',
                  borderRadius: 'var(--cw-radius-md)',
                  background: isActive ? 'var(--cw-bg-active-soft)' : 'transparent',
                  color: isActive ? 'var(--cw-accent-text)' : 'var(--cw-text-primary)',
                  font: 'inherit',
                  fontWeight: isActive ? 600 : 500,
                  textAlign: 'left',
                  cursor: 'pointer'
                }}
              >
                <DestinationIcon kind={item.id} size={16} />
                <span>{item.label}</span>
              </button>

              {item.id === 'my_projects' ? (
                <button
                  type="button"
                  aria-expanded={expanded}
                  aria-label={expanded ? 'Collapse project hierarchy' : 'Expand project hierarchy'}
                  onClick={() => setExpanded((prev) => !prev)}
                  style={{
                    padding: '6px 8px',
                    border: 'none',
                    borderRadius: 'var(--cw-radius-sm)',
                    background: 'transparent',
                    color: 'var(--cw-text-secondary)',
                    font: 'inherit',
                    fontSize: '12px',
                    cursor: 'pointer'
                  }}
                >
                  {expanded ? '▾' : '▸'}
                </button>
              ) : null}
            </div>
            {item.id === 'my_projects' && expanded && myProjectsHierarchy.length > 0 ? (
              <div style={{ marginTop: '4px', marginBottom: '6px' }}>
                <HierarchyTree
                  nodes={myProjectsHierarchy}
                  selectedProjectId={selectedProjectId}
                  onSelectProject={onSelectProject}
                />
              </div>
            ) : null}
          </div>
        );
      })}
    </nav>
  </aside>
  );
  return mobile ? <dialog className="cw-drawer" ref={drawer} aria-label="Personal navigation"
    onCancel={onClose} onClick={e => { if (e.target === drawer.current) onClose?.(); }}>{sidebar}</dialog> : sidebar;
};

export interface NonHomeShellProps {
  sidebarOpen: boolean;
  mobile?: boolean;
  composerPlaceholder?: string;
  onToggleSidebar: () => void;
  onCloseSidebar?: () => void;
  activeSidebarSection: MyWorkSection | null;
  onSelectSidebarSection: (section: MyWorkSection) => void;
  myProjectsHierarchy: HierarchyNode[];
  selectedProjectId?: string | null;
  onSelectProject: (projectId: string) => void;
  orgLifecycle: OrganisationLifecycle;
  role: OrganisationRole;
  onReviewSubscription?: () => void;
  hideBottomAskSearch?: boolean;
  onSubmitAskSearch: (query: string) => void;
  children: React.ReactNode;
}

export const NonHomeShell: React.FC<NonHomeShellProps> = ({
  sidebarOpen, mobile, composerPlaceholder,
  onToggleSidebar,
  onCloseSidebar,
  activeSidebarSection,
  onSelectSidebarSection,
  myProjectsHierarchy,
  selectedProjectId,
  onSelectProject,
  orgLifecycle,
  role,
  onReviewSubscription,
  hideBottomAskSearch = false,
  onSubmitAskSearch,
  children
}) => {
  const isAdminOrOwner = role === 'admin' || role === 'owner';

  return (
    <div className="cw-nonhome-body">
      <MyWorkSidebar
        open={sidebarOpen}
        mobile={mobile}
        onClose={onCloseSidebar ?? (() => {
          if (sidebarOpen) onToggleSidebar();
        })}
        activeSection={activeSidebarSection}
        onSelectSection={onSelectSidebarSection}
        myProjectsHierarchy={myProjectsHierarchy}
        selectedProjectId={selectedProjectId}
        onSelectProject={onSelectProject}
      />
      <main className="cw-main-workspace">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-4)' }}>
          {!mobile ? (
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <button
                type="button"
                onClick={onToggleSidebar}
                style={{
                  background: 'transparent',
                  border: '1px solid var(--cw-border-subtle)',
                  borderRadius: 'var(--cw-radius-sm)',
                  padding: '4px 8px',
                  color: 'var(--cw-text-muted)',
                  font: 'inherit',
                  fontSize: '12px',
                  cursor: 'pointer'
                }}
              >
                {sidebarOpen ? 'Hide My Work sidebar' : 'Show My Work sidebar'}
              </button>
            </div>
          ) : null}

          {orgLifecycle === 'restricted' ? (
            <div
              role="status"
              data-testid="restricted-nonhome-banner"
              style={{
                padding: '10px 14px',
                borderRadius: 'var(--cw-radius-md)',
                background: 'var(--cw-status-neutral-bg)',
                border: '1px solid var(--cw-status-neutral-border)',
                color: 'var(--cw-status-neutral-text)',
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '8px',
                fontSize: '13px'
              }}
            >
              <span>This organisation is read-only. You can still view and search existing work.</span>
              {isAdminOrOwner && onReviewSubscription ? (
                <button
                  type="button"
                  onClick={onReviewSubscription}
                  style={{
                    background: 'transparent',
                    border: 'none',
                    color: 'var(--cw-accent-text)',
                    fontWeight: 600,
                    cursor: 'pointer',
                    font: 'inherit'
                  }}
                >
                  Review subscription →
                </button>
              ) : null}
            </div>
          ) : null}

          {children}
        </div>

        {!hideBottomAskSearch ? (
          <AskSearchComposer placeholder={composerPlaceholder} variant="bottom" onSubmitQuery={onSubmitAskSearch} />
        ) : null}
      </main>
    </div>
  );
};
