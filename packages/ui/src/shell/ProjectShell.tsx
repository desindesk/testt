import React from 'react';
import { Button } from '../components/Button';
import { PopoverMenu } from '../components/Overlays';
import { WorkSpaceDashboardSummaryView, WorkSpaceProgressValue } from '../projects/WorkSpaceTypes';
import { AskSearchComposer } from './AskSearchComposer';

export type ProjectDestination =
  | 'work_space'
  | 'overview'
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
  onOpenDashboard: () => void;
  onCloseDashboard: () => void;
  onSelectDestination: (dest: ProjectDestination) => void;
  onSubmitProjectAskSearch: (query: string) => void;
  workSpaceSummary?: WorkSpaceDashboardSummaryView;
  onDrillDownWorkSpaceFilter?: (filter: {
    stage?: string;
    progress?: WorkSpaceProgressValue | '__UNSET__';
  }) => void;
  dashboardContent: React.ReactNode;
  children: React.ReactNode;
}

const PRIMARY_PROJECT_TABS: Array<{ id: ProjectDestination; label: string }> = [
  { id: 'work_space', label: 'Work Space' },
  { id: 'overview', label: 'Overview' },
  { id: 'project_tasks', label: 'Project Tasks' },
  { id: 'project_schedule', label: 'Project Schedule' },
  { id: 'project_meetings', label: 'Project Meetings' },
  { id: 'project_library', label: 'Project Library' }
];

/**
 * Locked Full-Project Shell (Product §§8.4-8.5; UX §21):
 * - Prominent Dashboard control beside Project name (separate intelligence surface).
 * - While Dashboard is open, normal destination row is hidden and top Ask / Search replaces bottom composer.
 * - Normal destinations: Work Space · Overview · Project Tasks · Project Schedule · Project Meetings · Project Library · More (Team, Contacts).
 */
export const ProjectShell: React.FC<ProjectShellProps> = ({
  projectName,
  activeDestination,
  dashboardOpen,
  onOpenDashboard,
  onCloseDashboard,
  onSelectDestination,
  onSubmitProjectAskSearch,
  workSpaceSummary,
  onDrillDownWorkSpaceFilter,
  dashboardContent,
  children
}) => (
  <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-4)' }}>
    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '12px' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
        <h1 style={{ margin: 0, fontSize: '20px', fontWeight: 600 }}>{projectName}</h1>
        {!dashboardOpen ? (
          <Button variant="secondary" size="sm" data-testid="project-dashboard-button" onClick={onOpenDashboard}>
            Project Dashboard
          </Button>
        ) : (
          <Button variant="secondary" size="sm" data-testid="project-dashboard-close" onClick={onCloseDashboard}>
            ← Back to Project
          </Button>
        )}
      </div>
    </div>

    {dashboardOpen ? (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-5)' }}>
        <AskSearchComposer
          variant="dashboard"
          placeholder="Ask or search this Project…"
          onSubmitQuery={onSubmitProjectAskSearch}
        />
        {dashboardContent}
        <section
          aria-label="Project Dashboard resting overview"
          data-testid="project-dashboard-resting-sections"
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
            gap: 'var(--cw-space-4)'
          }}
        >
          <div
            style={{
              padding: 'var(--cw-space-4)',
              borderRadius: 'var(--cw-radius-md)',
              border: '1px solid var(--cw-border-subtle)',
              background: 'var(--cw-bg-surface)'
            }}
          >
            <h2 style={{ margin: '0 0 6px', fontSize: '14px', fontWeight: 600 }}>Up Next</h2>
            <p style={{ margin: 0, fontSize: '13px', color: 'var(--cw-text-secondary)' }}>
              No upcoming Project Schedule items or Meetings recorded yet.
            </p>
          </div>
          <div
            style={{
              padding: 'var(--cw-space-4)',
              borderRadius: 'var(--cw-radius-md)',
              border: '1px solid var(--cw-border-subtle)',
              background: 'var(--cw-bg-surface)'
            }}
          >
            <h2 style={{ margin: '0 0 6px', fontSize: '14px', fontWeight: 600 }}>Work Space</h2>
            {workSpaceSummary && workSpaceSummary.totalVisibleFiles > 0 ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', fontSize: '12px' }}>
                <div style={{ color: 'var(--cw-text-secondary)' }}>
                  {workSpaceSummary.totalVisibleFiles} visible{' '}
                  {workSpaceSummary.totalVisibleFiles === 1 ? 'file' : 'files'}
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                  {workSpaceSummary.byProgress.map((item) => (
                    <button
                      key={`prog-${item.label}`}
                      type="button"
                      onClick={() =>
                        onDrillDownWorkSpaceFilter?.({
                          progress: item.label === 'Not set' ? '__UNSET__' : item.label
                        })
                      }
                      style={{
                        border: '1px solid var(--cw-border-subtle)',
                        borderRadius: 'var(--cw-radius-pill)',
                        background: 'var(--cw-bg-subtle)',
                        color: 'var(--cw-text-primary)',
                        padding: '2px 8px',
                        fontSize: '11px',
                        cursor: 'pointer'
                      }}
                    >
                      {item.label}: {item.count}
                    </button>
                  ))}
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                  {workSpaceSummary.byStage.map((item) => (
                    <button
                      key={`stage-${item.label}`}
                      type="button"
                      onClick={() =>
                        onDrillDownWorkSpaceFilter?.({
                          stage: item.label === 'Not set' ? '__UNSET__' : item.label
                        })
                      }
                      style={{
                        border: '1px solid var(--cw-border-subtle)',
                        borderRadius: 'var(--cw-radius-pill)',
                        background: 'transparent',
                        color: 'var(--cw-text-secondary)',
                        padding: '2px 8px',
                        fontSize: '11px',
                        cursor: 'pointer'
                      }}
                    >
                      Stage {item.label}: {item.count}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <p style={{ margin: 0, fontSize: '13px', color: 'var(--cw-text-secondary)' }}>
                Open Work Space or Overview to inspect Project files and Notes.
              </p>
            )}
          </div>
          <div
            style={{
              padding: 'var(--cw-space-4)',
              borderRadius: 'var(--cw-radius-md)',
              border: '1px solid var(--cw-border-subtle)',
              background: 'var(--cw-bg-surface)'
            }}
          >
            <h2 style={{ margin: '0 0 6px', fontSize: '14px', fontWeight: 600 }}>Tasks + Responsibility</h2>
            <p style={{ margin: 0, fontSize: '13px', color: 'var(--cw-text-secondary)' }}>
              No active Project Tasks assigned yet.
            </p>
          </div>
        </section>
      </div>
    ) : (
      <>
        <nav
          aria-label="Project destinations"
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            gap: '4px',
            borderBottom: '1px solid var(--cw-border-subtle)'
          }}
        >
          {PRIMARY_PROJECT_TABS.map((tab) => {
            const active = activeDestination === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => onSelectDestination(tab.id)}
                style={{
                  padding: '8px 12px',
                  border: 'none',
                  borderBottom: `2px solid ${active ? 'var(--cw-accent-primary)' : 'transparent'}`,
                  background: 'transparent',
                  color: active ? 'var(--cw-accent-text)' : 'var(--cw-text-secondary)',
                  font: 'inherit',
                  fontWeight: active ? 600 : 500,
                  cursor: 'pointer'
                }}
              >
                {tab.label}
              </button>
            );
          })}
          <PopoverMenu
            triggerLabel="More ▾"
            ariaLabel="More Project destinations"
            items={[
              { id: 'team', label: 'Team', onSelect: () => onSelectDestination('team') },
              { id: 'contacts', label: 'Contacts', onSelect: () => onSelectDestination('contacts') }
            ]}
          />
        </nav>
        <div>{children}</div>
      </>
    )}
  </div>
);
