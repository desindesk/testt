import { CustomPanels } from '../components/CustomPanels';
import React, { useState } from 'react';
import {
  DashboardChartType,
  DashboardNeedsAttentionItem,
  DashboardResponsibilitySummary,
  DashboardTasksMetrics,
  DashboardUpNextItem
} from '@cwos/domain';
import { dayWords, formatDateTime } from '../components/dateTime';
import type { ComposerDraft } from '../shell/composerServices';
import { FolderIcon, MeetingsIcon, TasksIcon } from '../components/Icons';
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
    /** In the order the studio gave its Stages, which is also what keeps the colour of a Stage. */
    stageBuckets: Array<{ label: string; count: number; position?: number }>;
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
  onSubmitAskQuery?: (query: string, draft: ComposerDraft) => void;
  onOpenSchedule?: () => void;
  onOpenWorkSpace?: () => void;
  onOpenMeeting?: (meetingId: string) => void;
  onOpenEvent?: (eventId: string) => void;
  /** Only for people who may add to this Project. */
  onAddFiles?: () => void;
  onAddTask?: () => void;
  onPlanMeeting?: () => void;
  onDrillDownWorkSpace?: (filter: { progress?: string; stage?: string }) => void;
  onDrillDownTasks?: (filter: { metric?: string; assigneeId?: string }) => void;
}

const CHART_COLOURS = [
  'var(--cw-chart-1)',
  'var(--cw-chart-2)',
  'var(--cw-chart-3)',
  'var(--cw-chart-4)',
  'var(--cw-chart-5)',
  'var(--cw-chart-6)'
];
/** A studio with more Stages than colours gets the same ones again, lighter. shortcut: past 12 Stages two can look alike, the names and numbers beside them count. */
const stageColour = (position: number) => {
  const colour = CHART_COLOURS[position % CHART_COLOURS.length]!;
  return Math.floor(position / CHART_COLOURS.length) % 2 ? `color-mix(in srgb, ${colour} 50%, var(--cw-bg-surface))` : colour;
};
/** "Today, 11:00", "Tomorrow, 11:00", "Monday, 11:00", and the date from a week on. */
const when = (item: DashboardUpNextItem) => {
  const words = dayWords(item.isAllDay ? item.startsAt.slice(0, 10) : item.startsAt, new Date()).replace(/^on /, '');
  return words[0]!.toUpperCase() + words.slice(1);
};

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
 * UX §21.7 / §21.12: pie (≤6 Stage buckets) or horizontal bar chart; hiding hides only the chart,
 * counts stay visible and are the authoritative, keyboard-operable drill-down (colour is supplementary).
 */
const DistributionChart: React.FC<{
  title: string;
  ariaPrefix?: string;
  buckets: Array<{ label: string; count: number; position?: number }>;
  chartType: DashboardChartType;
  collapsed: boolean;
  onSelect: (label: string) => void;
}> = ({ title, ariaPrefix = '', buckets, chartType, collapsed, onSelect }) => {
  const total = buckets.reduce((sum, b) => sum + b.count, 0);
  const colour = (i: number) => BUCKET_COLOURS[buckets[i]!.label] ?? stageColour(buckets[i]!.position ?? i);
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
      <strong style={{ display: 'block', marginBottom: '6px', color: 'var(--cw-text-primary)' }}>{title}</strong>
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
  onOpenEvent,
  onAddFiles,
  onAddTask,
  onPlanMeeting,
  onDrillDownWorkSpace,
  onDrillDownTasks
}) => {
  // Each person's own choice, kept for every Project Dashboard they open on this device.
  const [hiddenCharts, setHiddenCharts] = useState<string[]>(() => {
    try { return JSON.parse(localStorage.getItem(chartsKey) ?? '[]') as string[]; } catch { return []; }
  });
  const chartsHidden = hiddenCharts.length > 1;
  const toggleCharts = () => {
    const next = chartsHidden ? [] : ['progress', 'stage'];
    setHiddenCharts(next);
    try { localStorage.setItem(chartsKey, JSON.stringify(next)); } catch { /* Still applied for this visit. */ }
  };
  /** Nothing to count yet: how to begin says more than a page of zeros. */
  const empty = !data.workSpace.hasSources && data.workSpace.totalFiles === 0 && data.tasks.activeCount === 0 && data.upNext.length === 0 && data.needsAttention.length === 0;
  const firstSteps = [
    { label: 'Add files', icon: <FolderIcon size={16} />, go: onAddFiles },
    { label: 'Add a Task', icon: <TasksIcon size={16} />, go: onAddTask },
    { label: 'Plan a Meeting', icon: <MeetingsIcon size={16} />, go: onPlanMeeting }
  ].filter((step) => step.go);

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
        draftKey={`dashboard:${data.projectId}`}
        onSubmit={(query, draft) => onSubmitAskQuery?.(query, draft)}
      />

      {empty ? (
        <div className="cw-dash-section" data-testid="dashboard-start">
          <h2 style={{ margin: 0, fontSize: '15px', fontWeight: 600, color: 'var(--cw-text-primary)' }}>{firstSteps.length ? 'How do you want to start?' : 'Nothing to show yet'}</h2>
          <p style={{ margin: '4px 0 0', color: 'var(--cw-text-secondary)' }}>Files, Tasks and Meetings of this Project are summed up here.</p>
          {firstSteps.length ? <div className="cw-dash-start">{firstSteps.map((step) => <AntButton key={step.label} icon={step.icon} onClick={step.go}>{step.label}</AntButton>)}</div> : null}
        </div>
      ) : <CustomPanels
        layoutKey="project_dashboard"
        panels={[
          { id: 'up_next', label: 'Up Next', defaultHalf: true, content: (
      <div className="cw-dash-section">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
          <h2 style={{ margin: 0, fontSize: '15px', fontWeight: 600, color: 'var(--cw-text-primary)' }}>Up Next</h2>
          {onOpenSchedule ? (
            <AntButton type="text" className="cw-text-link" onClick={onOpenSchedule}>
              Open Schedule
            </AntButton>
          ) : null}
        </div>
        {data.upNext.length === 0 ? (
          <div style={{ color: 'var(--cw-text-secondary)' }}>No Events or Meetings are planned.</div>
        ) : (
          <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: '6px' }}>
            {data.upNext.map((item) => (
              <li key={item.id}>
                <button type="button" className="cw-dash-metric cw-dash-row" onClick={() => (item.itemKind === 'meeting' ? onOpenMeeting : onOpenEvent)?.(item.id)}>
                  <span className="cw-dash-row-name">{item.title}</span>
                  {item.itemKind === 'meeting' ? <StatusTag tone="information">Meeting</StatusTag> : null}
                  <span className="cw-dash-row-end">{when(item)}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
          ) },
          { id: 'tasks', label: 'Tasks', defaultHalf: true, content: (
        <div className="cw-dash-section">
          <h2 style={{ margin: '0 0 10px', fontSize: '15px', fontWeight: 600, color: 'var(--cw-text-primary)' }}>Tasks</h2>
          {data.tasks.activeCount === 0 ? (
            <div style={{ color: 'var(--cw-text-secondary)' }}>No open Tasks.{onAddTask ? <AntButton type="text" className="cw-text-link" onClick={onAddTask}>Add a Task</AntButton> : null}</div>
          ) : <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            {(
              [
                ['active', `${data.tasks.activeCount} active ${data.tasks.activeCount === 1 ? 'Task' : 'Tasks'}`, 'var(--cw-link-accent)'],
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
          </div>}
        </div>
          ) },
          { id: 'responsibility', label: 'Who is doing what', content: (
        <div className="cw-dash-section">
          <h2 style={{ margin: '0 0 10px', fontSize: '15px', fontWeight: 600, color: 'var(--cw-text-primary)' }}>
            Who is doing what
          </h2>
          {data.responsibility.visibleEntities.length === 0 ? (
            <div style={{ color: 'var(--cw-text-secondary)' }}>Nobody has an open Task here.</div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              {data.responsibility.visibleEntities.map((ent) => (
                <button
                  key={`${ent.entityKind}:${ent.entityId}`}
                  type="button"
                  className="cw-dash-metric cw-dash-row"
                  onClick={() => onDrillDownTasks?.({ assigneeId: ent.entityId })}
                >
                  <span className="cw-dash-row-name">{ent.displayName}{ent.entityKind === 'team' ? ' (Team)' : ''}</span>
                  <span className="cw-dash-row-end">{ent.activeTaskCount === 1 ? '1 open Task' : `${ent.activeTaskCount} open Tasks`}</span>
                </button>
              ))}
              {data.responsibility.omittedAssigneeCount > 0 ? (
                <div style={{ color: 'var(--cw-text-secondary)', fontSize: '12px', marginTop: '4px' }}>
                  + {data.responsibility.omittedAssigneeCount} others with open Tasks
                </div>
              ) : null}
              <AntButton type="text" className="cw-text-link" style={{ alignSelf: 'flex-start' }} onClick={() => onDrillDownTasks?.({ metric: 'by_assignee' })}>Show Tasks by person</AntButton>
            </div>
          )}
        </div>
          ) },
          { id: 'work_space', label: 'Files', required: true, content: (
      <div className="cw-dash-section">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
          <h2 style={{ margin: 0, fontSize: '15px', fontWeight: 600, color: 'var(--cw-text-primary)' }}>
            Files ({data.workSpace.totalFiles})
          </h2>
          <span style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
            {data.workSpace.totalFiles ? <AntButton type="text" className="cw-text-link" aria-expanded={!chartsHidden} onClick={toggleCharts}>{chartsHidden ? 'Show charts' : 'Hide charts'}</AntButton> : null}
            {onOpenWorkSpace ? <AntButton type="text" className="cw-text-link" onClick={onOpenWorkSpace}>{data.workSpace.hasSources ? 'Open files' : 'Add files'}</AntButton> : null}
          </span>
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
          <div style={{ color: 'var(--cw-text-secondary)' }}>No files in this Project yet.</div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 'var(--cw-space-4)' }}>
            <DistributionChart
              title="Progress"
              buckets={data.workSpace.progressBuckets}
              chartType={data.workSpace.chartType}
              collapsed={chartsHidden}
              onSelect={(label) => onDrillDownWorkSpace?.({ progress: toFilterValue(label) })}
            />
            <DistributionChart
              title="Stage"
              ariaPrefix="Stage "
              buckets={data.workSpace.stageBuckets}
              chartType={data.workSpace.chartType}
              collapsed={chartsHidden}
              onSelect={(label) => onDrillDownWorkSpace?.({ stage: toFilterValue(label) })}
            />
          </div>
        )}
      </div>
          ) },
          ...(data.needsAttention.length > 0 ? [{ id: 'needs_attention', label: 'Needs Attention', required: true, content: (
        <div className="cw-dash-section">
          <h2 style={{ margin: '0 0 8px', fontSize: '15px', fontWeight: 600, color: 'var(--cw-warning)' }}>Needs Attention</h2>
          <ul style={{ margin: 0, padding: 0, listStyle: 'none' }}>
            {data.needsAttention.map((ex) => (
              <li key={ex.id}>
                <button type="button" className="cw-dash-metric cw-dash-row" onClick={() => onOpenEvent?.(ex.targetId)}>
                  <span className="cw-dash-row-name">{ex.title}</span>
                  <span>{ex.summary}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
          ) }] : [])
        ]}
      />}
    </section>
  );
};
