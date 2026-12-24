import { CustomPanels } from '../components/CustomPanels';
import React, { useState } from 'react';
import {
  DashboardChartType,
  DashboardNeedsAttentionItem,
  DashboardResponsibilitySummary,
  DashboardTasksMetrics,
  DashboardUpNextItem
} from '@cwos/domain';
import { Button } from '../components/Button';
import { formatDate, formatDateTime } from '../components/dateTime';
import { SemanticBanner, StatusTag } from '../components/DesignSystemPrimitives';
import { AskSearchComposer } from '../shell/AskSearchComposer';
import { Button as AntButton } from 'antd';

export interface ProjectDashboardPayload {
  projectId: string;
  computedAt: string;
  upNext: DashboardUpNextItem[];
  workSpace: {
    totalFiles: number;
    hasSources: boolean;
    coverageIncomplete: boolean;
    unavailableConnections: number;
    /** When a storage place that cannot be reached was read last. */
    lastReadAt?: string | null;
    chartType: DashboardChartType;
    progressBuckets: Array<{ label: string; count: number }>;
    stageBuckets: Array<{ label: string; count: number }>;
  };
  tasks: DashboardTasksMetrics;
  responsibility: DashboardResponsibilitySummary;
  needsAttention: DashboardNeedsAttentionItem[];
}

export interface ProjectDashboardViewProps {
  projectName: string;
  data: ProjectDashboardPayload;
  isOffline?: boolean;
  /** Where this account's hidden charts are remembered. */
  chartsKey: string;
  onSubmitAskQuery?: (query: string) => void;
  onOpenSchedule?: () => void;
  onOpenWorkSpace?: () => void;
  onOpenMeeting?: (meetingId: string) => void;
  onDrillDownWorkSpace?: (filter: { progress?: string; stage?: string }) => void;
  onDrillDownTasks?: (filter: { metric?: string; assigneeId?: string }) => void;
}

const CHART_COLOURS = [
  'var(--cw-chart-1)',
  'var(--cw-chart-2)',
  'var(--cw-chart-3)',
  'var(--cw-chart-4)',
  'var(--cw-chart-5)',
  'var(--cw-chart-6)',
  'var(--cw-chart-unset)'
];

/** Progress keeps the colours of its Work Space pills; "Not set" is never a data colour. */
const BUCKET_COLOURS: Record<string, string> = {
  'Not set': 'var(--cw-chart-unset)',
  'Not Started': 'var(--cw-text-disabled)',
  'In Progress': 'var(--cw-chart-1)',
  'Nearly Complete': 'var(--cw-chart-5)',
  Complete: 'var(--cw-chart-2)'
};

/** Work Space drill-down filters use '__UNSET__' for the Not set bucket (domain file-engine contract). */
const toFilterValue = (label: string): string => (label === 'Not set' ? '__UNSET__' : label);

/**
 * UX §21.7 / §21.12: pie (≤6 Stage buckets) or horizontal bar chart; collapsing hides only the chart,
 * counts stay visible and are the authoritative, keyboard-operable drill-down (colour is supplementary).
 */
const DistributionChart: React.FC<{
  title: string;
  ariaPrefix?: string;
  buckets: Array<{ label: string; count: number }>;
  chartType: DashboardChartType;
  collapsed: boolean;
  onToggle: () => void;
  onSelect: (label: string) => void;
}> = ({ title, ariaPrefix = '', buckets, chartType, collapsed, onToggle, onSelect }) => {
  const total = buckets.reduce((sum, b) => sum + b.count, 0);
  const colour = (i: number) => BUCKET_COLOURS[buckets[i]!.label] ?? CHART_COLOURS[i % CHART_COLOURS.length]!;
  let acc = 0;
  const pieStops = buckets
    .map((b, i) => {
      const from = total ? (acc / total) * 360 : 0;
      acc += b.count;
      const to = total ? (acc / total) * 360 : 0;
      return `${colour(i)} ${from}deg ${to}deg`;
    })
    .join(', ');
  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
        <strong style={{ color: 'var(--cw-text-primary)' }}>{title}</strong>
        <Button variant="ghost" aria-expanded={!collapsed} onClick={onToggle}>
          {collapsed ? 'Show chart' : 'Hide chart'}
        </Button>
      </div>
      {!collapsed && chartType === 'pie' && total > 0 ? (
        <div
          aria-hidden="true"
          data-testid={`dashboard-${title.toLowerCase()}-pie`}
          style={{
            width: '96px',
            height: '96px',
            borderRadius: '50%',
            margin: '4px 0 8px',
            background: `conic-gradient(${pieStops})`,
            border: '1px solid var(--cw-border-subtle)'
          }}
        />
      ) : null}
      {buckets.map((b, i) => (
        <button
          key={b.label}
          type="button"
          aria-label={`${ariaPrefix}${b.label}: ${b.count}`}
          onClick={() => onSelect(b.label)}
          style={{
            width: '100%',
            display: 'flex',
            flexDirection: 'column',
            gap: '3px',
            padding: '5px 8px',
            border: 'none',
            borderRadius: 'var(--cw-radius-sm)',
            background: 'transparent',
            color: 'var(--cw-text-primary)',
            font: 'inherit',
            cursor: 'pointer',
            textAlign: 'left'
          }}
        >
          <span style={{ display: 'flex', justifyContent: 'space-between', width: '100%' }}>
            <span>
              {!collapsed ? (
                <span
                  aria-hidden="true"
                  style={{
                    display: 'inline-block',
                    width: '8px',
                    height: '8px',
                    borderRadius: '2px',
                    marginRight: '6px',
                    background: colour(i)
                  }}
                />
              ) : null}
              {b.label}
            </span>
            <strong>{b.count}</strong>
          </span>
          {!collapsed && chartType === 'horizontal_bar' ? (
            <span
              aria-hidden="true"
              style={{
                display: 'block',
                height: '6px',
                width: '100%',
                borderRadius: '3px',
                background: 'var(--cw-progress-track, var(--cw-bg-subtle))'
              }}
            >
              <span
                style={{
                  display: 'block',
                  height: '100%',
                  borderRadius: '3px',
                  width: `${total ? (b.count / total) * 100 : 0}%`,
                  background: colour(i)
                }}
              />
            </span>
          ) : null}
        </button>
      ))}
    </div>
  );
};

export const ProjectDashboardView: React.FC<ProjectDashboardViewProps> = ({
  projectName,
  data,
  isOffline,
  chartsKey,
  onSubmitAskQuery,
  onOpenSchedule,
  onOpenWorkSpace,
  onOpenMeeting,
  onDrillDownWorkSpace,
  onDrillDownTasks
}) => {
  // Each person's own choice, kept for every Project Dashboard they open on this device.
  const [hiddenCharts, setHiddenCharts] = useState<string[]>(() => {
    try { return JSON.parse(localStorage.getItem(chartsKey) ?? '[]') as string[]; } catch { return []; }
  });
  const toggleChart = (chart: string) => {
    const next = hiddenCharts.includes(chart) ? hiddenCharts.filter((c) => c !== chart) : [...hiddenCharts, chart];
    setHiddenCharts(next);
    try { localStorage.setItem(chartsKey, JSON.stringify(next)); } catch { /* Still applied for this visit. */ }
  };

  return (
    <section
      aria-label={`${projectName} Dashboard`}
      style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-5)', fontSize: '13px' }}
    >
      {isOffline ? (
        <SemanticBanner
          tone="warning"
          announce
          title={`Offline. This is from ${formatDateTime(data.computedAt)}.`}
        />
      ) : null}

      {/* 1. Project Ask / Search */}
      <AskSearchComposer
        variant="dashboard"
        aiAvailable={!isOffline}
        onSubmitQuery={(q) => {
          onSubmitAskQuery?.(q);
        }}
      />

      <CustomPanels
        layoutKey="project_dashboard"
        panels={[
          { id: 'up_next', label: 'Up Next', content: (
      <div className="cw-dash-section">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
          <h2 style={{ margin: 0, fontSize: '15px', fontWeight: 600, color: 'var(--cw-text-primary)' }}>Up Next</h2>
          {onOpenSchedule ? (
            <AntButton type="text" className="cw-text-link" onClick={onOpenSchedule}>
              Project Schedule
            </AntButton>
          ) : null}
        </div>
        {data.upNext.length === 0 ? (
          <div style={{ color: 'var(--cw-text-secondary)' }}>No upcoming Events or Meetings scheduled.</div>
        ) : (
          <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-2)' }}>
            {data.upNext.map((item) => (
              <li
                key={item.id}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: '10px',
                  padding: '6px 8px',
                  borderRadius: 'var(--cw-radius-sm)',
                  background: 'var(--cw-bg-daylight)',
                  border: '1px solid var(--cw-border-subtle)'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--cw-space-2)' }}>
                  <strong style={{ color: 'var(--cw-text-primary)' }}>{item.title}</strong>
                  {item.itemKind === 'meeting' ? <StatusTag tone="information">Meeting</StatusTag> : null}
                </div>
                <div style={{ display: 'flex', gap: 'var(--cw-space-2)', alignItems: 'center', color: 'var(--cw-text-secondary)' }}>
                  <span>{item.isAllDay ? formatDate(item.startsAt.slice(0, 10)) : formatDateTime(item.startsAt)}</span>
                  {item.itemKind === 'meeting' && onOpenMeeting ? (
                    <Button variant="secondary" onClick={() => onOpenMeeting(item.id)}>
                      Open
                    </Button>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
          ) },
          { id: 'work_space', label: 'Project Work Space', required: true, content: (
      <div className="cw-dash-section">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
          <h2 style={{ margin: 0, fontSize: '15px', fontWeight: 600, color: 'var(--cw-text-primary)' }}>
            Project Work Space ({data.workSpace.totalFiles === 1 ? '1 file' : `${data.workSpace.totalFiles} files`})
          </h2>
          {onOpenWorkSpace ? <AntButton type="text" className="cw-text-link" onClick={onOpenWorkSpace}>{data.workSpace.hasSources ? 'Open files' : 'Add files'}</AntButton> : null}
        </div>

        {data.workSpace.coverageIncomplete ? (
          <div style={{ marginBottom: '10px' }}>
            <SemanticBanner
              tone="warning"
              announce
              title={`${data.workSpace.unavailableConnections === 1 ? 'One storage place' : `${data.workSpace.unavailableConnections} storage places`} of this Project cannot be reached, so these numbers may be wrong.${data.workSpace.lastReadAt ? ` Last read ${formatDateTime(data.workSpace.lastReadAt)}.` : ''}`}
            />
          </div>
        ) : null}

        {data.workSpace.totalFiles === 0 ? (
          <div style={{ color: 'var(--cw-text-secondary)' }}>No files in Project Work Space yet.</div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 'var(--cw-space-4)' }}>
            <DistributionChart
              title="Progress"
              buckets={data.workSpace.progressBuckets}
              chartType={data.workSpace.chartType}
              collapsed={hiddenCharts.includes('progress')}
              onToggle={() => toggleChart('progress')}
              onSelect={(label) => onDrillDownWorkSpace?.({ progress: toFilterValue(label) })}
            />
            <DistributionChart
              title="Stage"
              ariaPrefix="Stage "
              buckets={data.workSpace.stageBuckets}
              chartType={data.workSpace.chartType}
              collapsed={hiddenCharts.includes('stage')}
              onToggle={() => toggleChart('stage')}
              onSelect={(label) => onDrillDownWorkSpace?.({ stage: toFilterValue(label) })}
            />
          </div>
        )}
      </div>
          ) },
          { id: 'tasks', label: 'Tasks', defaultHalf: true, content: (
        <div className="cw-dash-section">
          <h2 style={{ margin: '0 0 10px', fontSize: '15px', fontWeight: 600, color: 'var(--cw-text-primary)' }}>Tasks</h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            {(
              [
                ['active', `${data.tasks.activeCount} active Tasks`, 'var(--cw-link-accent)'],
                ['overdue', `${data.tasks.overdueCount} overdue`, 'var(--cw-danger-accent)'],
                ['due_this_week', `${data.tasks.dueThisWeekCount} due this week`, 'var(--cw-warning-accent)'],
                ['unassigned', `${data.tasks.unassignedCount} unassigned`, 'var(--cw-advisory-accent)'],
                ['high_priority', `${data.tasks.highPriorityCount} high priority`, 'var(--cw-warning-accent)']
              ] as const
            ).map(([metric, label, dotColor]) => (
              <AntButton style={{ justifyContent: 'flex-start', textAlign: 'start' }} type="text" key={metric} className="cw-dash-metric" onClick={() => onDrillDownTasks?.({ metric })}>
                <span className="cw-dash-metric-dot" aria-hidden="true" style={{ background: dotColor }} />
                <span>{label}</span>
              </AntButton>
            ))}
          </div>
        </div>
          ) },
          { id: 'responsibility', label: 'Responsibility', defaultHalf: true, content: (
        <div className="cw-dash-section">
          <h2 style={{ margin: '0 0 10px', fontSize: '15px', fontWeight: 600, color: 'var(--cw-text-primary)' }}>
            Responsibility · Project Team · {data.responsibility.projectTeamMemberCount === 1 ? '1 member' : `${data.responsibility.projectTeamMemberCount} members`}
          </h2>
          {data.responsibility.visibleEntities.length === 0 ? (
            <div style={{ color: 'var(--cw-text-secondary)' }}>No active assigned Tasks.</div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              {data.responsibility.visibleEntities.map((ent) => (
                <button
                  key={`${ent.entityKind}:${ent.entityId}`}
                  type="button"
                  className="cw-dash-metric"
                  onClick={() => onDrillDownTasks?.({ assigneeId: ent.entityId })}
                  style={{
                    justifyContent: 'space-between',
                    font: 'inherit',
                    color: 'var(--cw-text-primary)',
                    cursor: 'pointer'
                  }}
                >
                  <span>
                    {ent.displayName}
                    {ent.entityKind === 'team' ? ' (Team)' : ''}
                  </span>
                  <strong>{ent.activeTaskCount}</strong>
                </button>
              ))}
              {data.responsibility.omittedAssigneeCount > 0 ? (
                <div style={{ color: 'var(--cw-text-secondary)', fontSize: '12px', marginTop: '4px' }}>
                  + {data.responsibility.omittedAssigneeCount} other assignees with active Tasks
                </div>
              ) : null}
              <AntButton type="text" className="cw-text-link" style={{ alignSelf: 'flex-start' }} onClick={() => onDrillDownTasks?.({ metric: 'by_assignee' })}>View responsibilities</AntButton>
            </div>
          )}
        </div>
          ) },
          ...(data.needsAttention.length > 0 ? [{ id: 'needs_attention', label: 'Needs Attention', required: true, content: (
        <div className="cw-dash-section">
          <h2 style={{ margin: '0 0 8px', fontSize: '15px', fontWeight: 600, color: 'var(--cw-warning)' }}>Needs Attention</h2>
          <ul style={{ margin: 0, paddingLeft: '18px', color: 'var(--cw-text-primary)' }}>
            {data.needsAttention.map((ex) => (
              <li key={ex.id}>
                <strong>{ex.title}</strong> — {ex.summary}
              </li>
            ))}
          </ul>
        </div>
          ) }] : [])
        ]}
      />
    </section>
  );
};
