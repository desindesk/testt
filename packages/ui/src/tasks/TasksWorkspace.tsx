import { useItemDrag } from '../components/useItemDrag';
import { anchorPanelEnd } from '../components/anchorPanel';
import { useTemporaryOverlay } from '../components/useTemporaryOverlay';
import { useWorkspaceShortcut, workspaceShortcutLabel } from '../components/workspaceShortcuts';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  EMPTY_TASK_FILTERS,
  TASK_PRIORITY_LABELS,
  TASK_STATUS_LABELS,
  TaskDueFilter,
  TaskGroupBy,
  TaskPriority,
  TaskSavedFilters,
  TaskSortBy,
  TaskStatus,
  TaskSummaryRecord,
  TaskViewPreferences,
  computeProjectTasksOrientation,
  formatTaskDate,
  groupAndSortTasks,
  isTaskOverdue,
  validateTaskDates,
  viewerCalendarDate
} from '@cwos/domain';
import { Button } from '../components/Button';
import { LoadingRows } from '../components/Loading';
import { DeleteIcon } from '../components/Icons';
import { ConfirmDialog, ContextMenu, contextMenuKeyboardAnchor } from '../components/Overlays';
import { ContextualState, ToastUndoBanner } from '../components/StructureAndForms';
import { TaskDetailActions, TaskDetailPanel } from './TaskDetailPanel';
import {
  AssigneePicker,
  Field,
  Notice,
  PRIORITY_STYLE,
  PrioritySelect,
  StatusControl,
  TASK_PRIORITY_ORDER,
  TASK_STATUS_ORDER,
  TaskDetailsPayload,
  TaskFieldPatch,
  TaskMemberOption,
  TaskProjectOption,
  TaskTeamOption,
  assigneeSummary,
  errorText,
  fieldStyle
} from './TaskParts';
import dayjs from 'dayjs';
import { DatePicker, Input, Select, Checkbox } from 'antd';

export interface TaskCreateInput {
  /** Also becomes the Task's id, so an offline save and an online retry are one Task. */
  idempotencyKey: string;
  title: string;
  status: TaskStatus;
  priority: TaskPriority;
  projectId: string | null;
  assigneeMembershipIds: string[];
  assigneeTeamIds: string[];
  startDate: string | null;
  dueDate: string | null;
  description: string;
}

export interface TaskConflictItem {
  conflictId: string;
  taskId: string;
  authoritative: Record<string, unknown>;
  local: Record<string, unknown>;
}

export interface TasksWorkspaceProps extends TaskDetailActions {
  scope: 'my_work' | 'project';
  currentProjectId?: string;
  currentProjectName?: string;
  canCreateTask: boolean;
  isOffline: boolean;
  currentAccountId: string;
  loadState: 'loading' | 'ready' | 'error';
  onReload: () => Promise<void>;
  tasks: TaskSummaryRecord[];
  trashedTasks: TaskSummaryRecord[];
  /** Tasks whose latest edit exists only on this device. */
  pendingTaskIds: ReadonlySet<string>;
  conflicts: TaskConflictItem[];
  details: TaskDetailsPayload | null;
  preferences: TaskViewPreferences;
  members: TaskMemberOption[];
  teams: TaskTeamOption[];
  projects: TaskProjectOption[];
  onSelectTask: (taskId: string | null) => Promise<void>;
  onCreateTask: (input: TaskCreateInput) => Promise<TaskSummaryRecord>;
  /** Resolves with the saved Task, or null when the change ended this person's access. */
  onUpdateTask: (task: TaskSummaryRecord, patch: TaskFieldPatch) => Promise<TaskSummaryRecord | null>;
  onTrashTask: (taskId: string) => Promise<void>;
  onRestoreTask: (taskId: string) => Promise<void>;
  onLoadTrashed: () => Promise<void>;
  onResolveConflict: (conflictId: string, keep: 'local' | 'authoritative') => Promise<void>;
  onUpdatePreferences: (patch: Partial<TaskViewPreferences>) => Promise<void>;
}

/** Below this width the detail or creation panel takes over the workspace instead of sitting beside the list. */
const NARROW_QUERY = '(max-width: 1023px)';
/** Beside an open panel, columns need this much room before the title is squeezed; otherwise rows stack. */
const TIGHT_WITH_PANEL_QUERY = '(max-width: 1535px)';
const TRASH_RETENTION_DAYS = 30;
const UNDO_VISIBLE_MS = 10_000;

function useMediaQuery(query: string): boolean {
  const [matches, setMatches] = useState(() => typeof window !== 'undefined' && window.matchMedia(query).matches);
  useEffect(() => {
    const media = window.matchMedia(query);
    const update = () => setMatches(media.matches);
    update();
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, [query]);
  return matches;
}

const localDay = (iso: string, addDays = 0) => {
  const d = new Date(iso);
  d.setDate(d.getDate() + addDays);
  return viewerCalendarDate(d);
};

export const TasksWorkspace: React.FC<TasksWorkspaceProps> = (props) => {
  const { scope, tasks, details, preferences: prefs, members, teams, projects, isOffline, pendingTaskIds } = props;
  const narrow = useMediaQuery(NARROW_QUERY);
  const tightWithPanel = useMediaQuery(TIGHT_WITH_PANEL_QUERY);
  const todayIso = viewerCalendarDate();
  const [creating, setCreating] = useState(false);
  const [recovering, setRecovering] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<TaskSummaryRecord | null>(null);
  const [undo, setUndo] = useState<{ task: TaskSummaryRecord; previous: TaskStatus } | null>(null);

  const [deleted, setDeleted] = useState<TaskSummaryRecord | null>(null);
  useEffect(() => {
    if (!deleted) return;
    const timer = setTimeout(() => setDeleted(null), UNDO_VISIBLE_MS);
    return () => clearTimeout(timer);
  }, [deleted]);
  useEffect(() => {
    if (!undo) return;
    const timer = setTimeout(() => setUndo(null), UNDO_VISIBLE_MS);
    return () => clearTimeout(timer);
  }, [undo]);

  const groups = useMemo(
    () =>
      groupAndSortTasks(tasks, {
        scope,
        groupBy: prefs.groupBy,
        sortBy: prefs.sortBy,
        showCompleted: prefs.showCompleted,
        todayIso,
        filters: {
          assigneeIds: prefs.filters.assigneeIds,
          projectIds: prefs.filters.projectIds,
          priorities: prefs.filters.priorities,
          dueFilter: prefs.filters.due,
          statuses: prefs.filters.statuses
        }
      }).filter((g) => g.tasks.length > 0),
    [tasks, scope, prefs, todayIso]
  );
  const orientation = computeProjectTasksOrientation(tasks, todayIso).summaryText;
  const drag = useItemDrag<TaskSummaryRecord>();
  // While a Task is held, show every group it could go to, including empty ones.
  const groupKeys: ReadonlyArray<readonly [string, string]> = !drag.active ? []
    : prefs.groupBy === 'status' ? TASK_STATUS_ORDER.map((s) => [s, TASK_STATUS_LABELS[s]] as const)
      : prefs.groupBy === 'priority' ? (['high', 'medium', 'low', 'none'] as const).map((p) => [p, TASK_PRIORITY_LABELS[p]] as const) : [];
  const shownGroups = [...groups, ...groupKeys.filter(([key]) => !groups.some((g) => g.key === key)).map(([key, label]) => ({ key, label, tasks: [] as TaskSummaryRecord[] }))];
  /** What dropping a Task on a group changes. Null when the group has no single field or the person may not change it. */
  const groupPatch = (task: TaskSummaryRecord | undefined, key: string): TaskFieldPatch | null => {
    if (!task || isOffline) return null;
    if (prefs.groupBy === 'status') return task.status !== key && task.permissions.allowedStatuses.includes(key as TaskStatus) ? { status: key as TaskStatus } : null;
    if (prefs.groupBy === 'priority') return task.priority !== key && task.permissions.canEditCoreFields ? { priority: key as TaskPriority } : null;
    if (prefs.groupBy === 'project') {
      const projectId = key === '__standalone__' ? null : key;
      return task.projectId !== projectId && task.permissions.canEditProject && (projectId === null || projects.some((p) => p.projectId === projectId && p.canEdit)) ? { projectId } : null;
    }
    return null;
  };

  const run = async (action: () => Promise<void>, fallback: string): Promise<boolean> => {
    setError(null);
    try {
      await action();
      return true;
    } catch (err) {
      setError(errorText(err, fallback));
      return false;
    }
  };

  const patchTask = (task: TaskSummaryRecord, patch: TaskFieldPatch) =>
    run(async () => {
      const saved = await props.onUpdateTask(task, patch);
      if (!saved) {
        await props.onSelectTask(null);
        setError('The change was saved. You no longer have access to this Task.');
      }
    }, 'The Task could not be saved');

  const changeStatus = async (task: TaskSummaryRecord, next: TaskStatus) => {
    setUndo(null);
    await run(async () => {
      const saved = await props.onUpdateTask(task, { status: next });
      if (saved && next === 'completed') setUndo({ task: saved, previous: task.status });
    }, 'The Status could not be changed');
  };

  const openTask = (taskId: string) => {
    setCreating(false);
    void run(() => props.onSelectTask(taskId), 'This Task could not be opened');
  };

  const openCreate = () => {
    setError(null);
    void props.onSelectTask(null);
    setCreating(true);
  };

  useWorkspaceShortcut('createTask', props.canCreateTask && !recovering && !creating && !details, openCreate);

  const filtersActive =
    prefs.filters.assigneeIds.length > 0 ||
    (scope === 'my_work' && prefs.filters.projectIds.length > 0) ||
    prefs.filters.priorities.length > 0 ||
    prefs.filters.due !== 'all' ||
    prefs.filters.statuses.length > 0;
  const clearFilters = () =>
    void run(() => props.onUpdatePreferences({ filters: EMPTY_TASK_FILTERS }), 'Filters could not be cleared');

  const panelOpen = creating || Boolean(details);
  const conflicts = props.conflicts.filter((c) => tasks.some((t) => t.id === c.taskId));

  return (
    <section
      data-testid="tasks-workspace"
      style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-3)', color: 'var(--cw-text-primary)' }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 'var(--cw-space-3)', flexWrap: 'wrap' }}>
        <div>
          <h1 style={{ margin: 0, fontSize: '20px', fontWeight: 600 }}>
            {scope === 'project' ? 'Project Tasks' : 'Tasks'}
          </h1>
          {scope === 'project' && props.loadState === 'ready' ? (
            <p
              data-testid="project-tasks-orientation"
              style={{ margin: '4px 0 0', fontSize: '13px', color: 'var(--cw-text-secondary)' }}
            >
              {orientation}
            </p>
          ) : null}
        </div>
        <div style={{ display: 'flex', gap: 'var(--cw-space-2)', alignItems: 'flex-start' }}>
          {props.canCreateTask && !recovering ? (
            <Button variant="primary" size="sm" data-testid="new-task-btn" title={workspaceShortcutLabel('createTask')} onClick={openCreate}>
              + New Task
            </Button>
          ) : null}
          <ViewMenu
            scope={scope}
            prefs={prefs}
            members={members}
            teams={teams}
            projects={projects}
            recovering={recovering}
            isOffline={isOffline}
            onChange={(patch) => void run(() => props.onUpdatePreferences(patch), 'View could not be saved')}
            onToggleRecovery={() => {
              setRecovering(!recovering);
              setCreating(false);
              void props.onSelectTask(null);
              if (!recovering) void run(props.onLoadTrashed, 'Recently deleted could not be loaded');
            }}
          />
        </div>
      </div>

      {error ? (
        <Notice kind="error" onDismiss={() => setError(null)}>
          {error}
        </Notice>
      ) : null}
      {conflicts.map((c) => (
        <ConflictNotice
          key={c.conflictId}
          conflict={c}
          title={tasks.find((t) => t.id === c.taskId)?.title ?? 'Task'}
          disabled={isOffline}
          onResolve={(keep) =>
            void run(() => props.onResolveConflict(c.conflictId, keep), 'The conflict could not be resolved')
          }
        />
      ))}
      {filtersActive && !recovering ? (
        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--cw-space-2)', fontSize: '13px' }}>
          <span style={{ color: 'var(--cw-text-secondary)' }}>Filters are on</span>
          <Button size="sm" variant="ghost" onClick={clearFilters}>
            Clear filters
          </Button>
        </div>
      ) : null}

      <div style={{ display: 'flex', gap: 'var(--cw-space-4)', alignItems: 'flex-start' }}>
        {/* Stays mounted behind a narrow takeover so list state and scroll survive closing the panel. */}
        <div style={{ flex: 1, minWidth: 0, display: narrow && panelOpen ? 'none' : 'block' }}>
          {recovering ? (
            <RecentlyDeleted
              tasks={props.trashedTasks}
              todayIso={todayIso}
              isOffline={isOffline}
              onRestore={(id) => void run(() => props.onRestoreTask(id), 'The Task could not be restored')}
            />
          ) : props.loadState === 'loading' && tasks.length === 0 ? (
            <LoadingRows label="Loading Tasks" rowHeight={36} />
          ) : props.loadState === 'error' && tasks.length === 0 ? (
            <ContextualState
              kind="error"
              title="Tasks could not be loaded"
              message="Check your connection and try again."
              action={<Button onClick={() => void props.onReload()}>Try again</Button>}
            />
          ) : groups.length === 0 ? (
            filtersActive ? (
              <ContextualState
                kind="empty"
                title="No Tasks match these filters"
                message=""
                action={<Button onClick={clearFilters}>Clear filters</Button>}
              />
            ) : (
              <ContextualState
                kind="empty"
                title="No active Tasks"
                message={
                  scope === 'my_work'
                    ? 'Tasks assigned to you or your Teams, and standalone Tasks you create, appear here.'
                    : 'Tasks in this Project appear here.'
                }
              />
            )
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
              {shownGroups.map((group) => (
                <TaskGroup
                  key={group.key}
                  drop={drag.target(group.key, ([task]) => (groupPatch(task, group.key) ? 'move' : null), ([task]) => {
                    const patch = groupPatch(task, group.key);
                    if (!task || !patch) return;
                    if (patch.status) void changeStatus(task, patch.status);
                    else void patchTask(task, patch);
                  })}
                  dragTask={(task) => drag.source(!isOffline && ['status', 'priority', 'project'].includes(prefs.groupBy) &&
                    (task.permissions.canEditCoreFields || task.permissions.canProgressStatus || task.permissions.canEditProject), () => [task])}
                  label={group.label}
                  showLabel={prefs.groupBy !== 'none'}
                  tasks={group.tasks}
                  columns={{ ...prefs.visibleColumns, project: scope === 'my_work' && prefs.visibleColumns.project }}
                  todayIso={todayIso}
                  stacked={narrow || (panelOpen && tightWithPanel)}
                  selectedId={details?.task.id ?? null}
                  pendingTaskIds={pendingTaskIds}
                  isOffline={isOffline}
                  onOpen={openTask}
                  onStatusChange={(t, s) => void changeStatus(t, s)}
                  onDelete={setDeleting}
                />
              ))}
            </div>
          )}
        </div>

        {creating ? (
          <CreatePanel
            scope={scope}
            narrow={narrow}
            projectId={props.currentProjectId}
            projectName={props.currentProjectName}
            members={members}
            teams={teams}
            projects={projects}
            onCancel={() => setCreating(false)}
            onCreate={async (input) => {
              const created = await props.onCreateTask(input);
              setCreating(false);
              // The Task exists now; failing to open it must not look like a failed creation.
              await props.onSelectTask(created.id).catch(() => undefined);
            }}
          />
        ) : details ? (
          <TaskDetailPanel
            key={details.task.id}
            {...props}
            details={details}
            todayIso={todayIso}
            narrow={narrow}
            isPending={pendingTaskIds.has(details.task.id)}
            onPatch={(patch) => patchTask(details.task, patch)}
            onStatusChange={(next) => changeStatus(details.task, next)}
            onDelete={() => setDeleting(details.task)}
            onClose={() => void props.onSelectTask(null)}
          />
        ) : null}
      </div>

      <ConfirmDialog
        open={deleting !== null}
        title="Delete Task?"
        consequence={`"${deleting?.title ?? ''}" moves to Recently deleted and its reminders stop. To keep a record of work that is no longer needed, set its Status to Cancelled instead.`}
        confirmLabel="Delete Task"
        destructive
        onCancel={() => setDeleting(null)}
        onConfirm={() => {
          const target = deleting;
          setDeleting(null);
          if (target) void run(async () => {
            await props.onTrashTask(target.id);
            setUndo(null);
            setDeleted(target);
          }, 'The Task could not be deleted');
        }}
      />
      {deleted ? (
        <ToastUndoBanner message="Task deleted" onDismiss={() => setDeleted(null)} onUndo={() => {
          setDeleted(null);
          void run(() => props.onRestoreTask(deleted.id), 'The Task could not be restored. It is in Recently deleted');
        }} />
      ) : null}
      {undo && !deleted ? (
        <ToastUndoBanner
          message="Task completed"
          onUndo={() => {
            const { task, previous } = undo;
            setUndo(null);
            void patchTask(task, { status: previous });
          }}
          onDismiss={() => setUndo(null)}
        />
      ) : null}
    </section>
  );
};

const TaskGroup: React.FC<{
  drop: object;
  dragTask: (task: TaskSummaryRecord) => object;
  label: string;
  showLabel: boolean;
  tasks: TaskSummaryRecord[];
  columns: TaskViewPreferences['visibleColumns'];
  todayIso: string;
  stacked: boolean;
  selectedId: string | null;
  pendingTaskIds: ReadonlySet<string>;
  isOffline: boolean;
  onOpen: (taskId: string) => void;
  onStatusChange: (task: TaskSummaryRecord, next: TaskStatus) => void;
  onDelete: (task: TaskSummaryRecord) => void;
}> = (p) => {
  const [contextMenu, setContextMenu] = useState<{ task: TaskSummaryRecord; x: number; y: number } | null>(null);
  const menuTask = contextMenu ? p.tasks.find((task) => task.id === contextMenu.task.id) : undefined;
  const touchTimerRef = useRef<number | null>(null);
  const longPressOpened = useRef(false);
  const clearTouchTimer = () => {
    if (touchTimerRef.current !== null) {
      window.clearTimeout(touchTimerRef.current);
      touchTimerRef.current = null;
    }
  };
  useEffect(() => () => clearTouchTimer(), []);

  const cell: React.CSSProperties = { padding: 'var(--cw-space-2)', textAlign: 'left', verticalAlign: 'middle' };
  const due = (t: TaskSummaryRecord) => {
    if (!t.dueDate) return null;
    const overdue = isTaskOverdue(t, p.todayIso);
    return (
      <span style={overdue ? { color: 'var(--cw-status-danger-text)', fontWeight: 600 } : undefined}>
        {overdue ? 'Overdue · ' : ''}
        {formatTaskDate(t.dueDate, p.todayIso)}
      </span>
    );
  };
  const title = (t: TaskSummaryRecord) => (
    <>
      <span style={{ overflowWrap: 'anywhere' }}>{t.title}</span>
      {p.pendingTaskIds.has(t.id) ? (
        <span style={{ marginLeft: '8px', fontSize: '11px', color: 'var(--cw-text-muted)' }}>Saved on this device</span>
      ) : null}
    </>
  );
  const status = (t: TaskSummaryRecord) => (
    <StatusControl task={t} label={`Status for ${t.title}`} onChange={(s) => p.onStatusChange(t, s)} />
  );
  const rowProps = (t: TaskSummaryRecord) => ({
    'data-testid': 'task-row',
    'data-task-id': t.id,
    'data-selected': p.selectedId === t.id ? 'true' : 'false',
    'data-can-delete': t.permissions.canDelete ? 'true' : 'false',
    className: 'cw-task-row',
    ...p.dragTask(t),
    tabIndex: 0,
    'aria-label': t.title,
    onClick: () => {
      if (t.permissions.canView) p.onOpen(t.id);
    },
    onKeyDown: (e: React.KeyboardEvent<HTMLElement>) => {
      if (e.target !== e.currentTarget) return;
      if ((e.key === 'Enter' || e.key === ' ') && t.permissions.canView) {
        e.preventDefault();
        p.onOpen(t.id);
        return;
      }
      // Delete asks first: it opens the same confirmation as the Delete Task menu action.
      if (e.key === 'Delete' && !e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey && t.permissions.canDelete && !p.isOffline) {
        e.preventDefault();
        p.onDelete(t);
        return;
      }
      if (t.permissions.canDelete) {
        const anchor = contextMenuKeyboardAnchor(e);
        if (anchor) setContextMenu({ task: t, ...anchor });
      }
    },
    onContextMenu: (e: React.MouseEvent<HTMLElement>) => {
      if (!t.permissions.canDelete) return;
      e.preventDefault();
      e.stopPropagation();
      setContextMenu({ task: t, x: e.clientX, y: e.clientY });
    },
    onTouchStart: (e: React.TouchEvent<HTMLElement>) => {
      clearTouchTimer();
      longPressOpened.current = false;
      if (!t.permissions.canDelete || e.touches.length !== 1 ||
        (e.target instanceof Element && e.target.closest('button, input, select, textarea, a'))) return;
      const touch = e.touches[0]!;
      const x = touch.clientX;
      const y = touch.clientY;
      touchTimerRef.current = window.setTimeout(() => {
        touchTimerRef.current = null;
        longPressOpened.current = true;
        setContextMenu({ task: t, x, y });
      }, 500);
    },
    onTouchMove: clearTouchTimer,
    onTouchEnd: (event: React.TouchEvent<HTMLElement>) => {
      clearTouchTimer();
      if (longPressOpened.current && event.cancelable) event.preventDefault();
      longPressOpened.current = false;
    },
    onTouchCancel: () => {
      clearTouchTimer();
      longPressOpened.current = false;
    }
  });
  const keepClick = (e: React.SyntheticEvent) => e.stopPropagation();

  return (
    <section aria-label={p.label} data-testid="task-group" {...p.drop}>
      {p.showLabel ? (
        <h2 style={{ margin: '0 0 6px', fontSize: '13px', fontWeight: 600, color: 'var(--cw-text-secondary)' }}>
          {p.label} <span style={{ color: 'var(--cw-text-muted)', fontWeight: 400 }}>{p.tasks.length}</span>
        </h2>
      ) : null}
      {p.tasks.length === 0 ? <p className="cw-menu-note">Drop here</p> : p.stacked ? (
        <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
          {p.tasks.map((t) => (
            <li
              key={t.id}
              {...rowProps(t)}
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                gap: 'var(--cw-space-2)',
                padding: '10px 4px',
                borderBottom: '1px solid var(--cw-border-subtle)',
                fontSize: '13px',
                cursor: 'pointer',
                background: p.selectedId === t.id ? 'var(--cw-bg-active-soft)' : undefined
              }}
            >
              <div style={{ minWidth: 0, display: 'flex', flexDirection: 'column', gap: '6px' }}>
                <div style={{ fontWeight: 500, fontSize: '14px' }}>{title(t)}</div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 10px', alignItems: 'center' }}>
                  {p.columns.status ? (
                    <span onClick={keepClick} onMouseDown={keepClick} onContextMenu={keepClick} onKeyDown={keepClick}>
                      {status(t)}
                    </span>
                  ) : null}
                  {p.columns.project && t.projectName ? <span>{t.projectName}</span> : null}
                  {p.columns.assignee ? <span>{assigneeSummary(t)}</span> : null}
                  {p.columns.due ? due(t) : null}
                  {p.columns.priority && t.priority !== 'none' ? (
                    <span style={PRIORITY_STYLE[t.priority]}>{TASK_PRIORITY_LABELS[t.priority]}</span>
                  ) : null}
                </div>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px', tableLayout: 'fixed' }}>
          <thead>
            <tr style={{ color: 'var(--cw-text-muted)', fontSize: '12px' }}>
              <th style={cell}>Task title</th>
              {p.columns.status ? <th style={{ ...cell, width: '120px' }}>Status</th> : null}
              {p.columns.project ? <th style={{ ...cell, width: '16%' }}>Project</th> : null}
              {p.columns.assignee ? <th style={{ ...cell, width: '18%' }}>Assignee</th> : null}
              {p.columns.due ? <th style={{ ...cell, width: '120px' }}>Due</th> : null}
              {p.columns.priority ? <th style={{ ...cell, width: '84px' }}>Priority</th> : null}
            </tr>
          </thead>
          <tbody>
            {p.tasks.map((t) => (
              <tr
                key={t.id}
                {...rowProps(t)}
                style={{
                  borderTop: '1px solid var(--cw-border-subtle)',
                  cursor: 'pointer',
                  background: p.selectedId === t.id ? 'var(--cw-bg-active-soft)' : undefined
                }}
              >
                <td style={{ ...cell, fontWeight: 500 }}>{title(t)}</td>
                {p.columns.status ? (
                  <td style={cell}>
                    <span onClick={keepClick} onMouseDown={keepClick} onContextMenu={keepClick} onKeyDown={keepClick}>
                      {status(t)}
                    </span>
                  </td>
                ) : null}
                {p.columns.project ? <td style={cell}>{t.projectName}</td> : null}
                {p.columns.assignee ? <td style={cell}>{assigneeSummary(t)}</td> : null}
                {p.columns.due ? <td style={cell}>{due(t)}</td> : null}
                {p.columns.priority ? (
                  <td style={{ ...cell, ...PRIORITY_STYLE[t.priority] }}>{TASK_PRIORITY_LABELS[t.priority]}</td>
                ) : null}
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <ContextMenu
        open={Boolean(menuTask?.permissions.canDelete)}
        x={contextMenu?.x ?? 0}
        y={contextMenu?.y ?? 0}
        ariaLabel={menuTask ? `Task context actions for ${menuTask.title}` : 'Task context menu'}
        onClose={() => setContextMenu(null)}
        items={
          menuTask?.permissions.canDelete
            ? [
                {
                  id: 'delete',
                  label: 'Delete Task',
                  deleteShortcut: true,
                  icon: <DeleteIcon size={16} />,
                  danger: true,
                  disabled: p.isOffline,
                  testId: `task-context-delete-${menuTask.id}`,
                  onSelect: () => p.onDelete(menuTask)
                }
              ]
            : []
        }
      />
    </section>
  );
};

const ViewMenu: React.FC<{
  scope: 'my_work' | 'project';
  prefs: TaskViewPreferences;
  members: TaskMemberOption[];
  teams: TaskTeamOption[];
  projects: TaskProjectOption[];
  recovering: boolean;
  isOffline: boolean;
  onChange: (patch: Partial<TaskViewPreferences>) => void;
  onToggleRecovery: () => void;
}> = ({ scope, prefs, members, teams, projects, recovering, isOffline, onChange, onToggleRecovery }) => {
  const [open, setOpen] = useState(false);
  const container = useRef<HTMLDivElement>(null);
  useTemporaryOverlay(open, {
    contains: (path) => container.current !== null && path.includes(container.current),
    dismiss: (reason) => {
      if (reason === 'escape') container.current?.querySelector('button')?.focus();
      setOpen(false);
    }
  });

  const f = prefs.filters;
  const setFilter = (patch: Partial<TaskSavedFilters>) => onChange({ filters: { ...f, ...patch } });
  const single = (value: string) => (value ? [value] : []);
  const select = (
    label: string,
    value: string,
    onSelect: (value: string) => void,
    options: ReadonlyArray<readonly [string, string]>
  ) => (
    <Field label={label}>
      <Select value={value} onChange={(value: string) => onSelect(value)} style={fieldStyle}>
        {options.map(([id, text]) => (
          <Select.Option key={id} value={id}>
            {text}
          </Select.Option>
        ))}
      </Select>
    </Field>
  );
  const heading = (text: string) => (
    <div
      style={{ fontWeight: 600, borderTop: '1px solid var(--cw-border-subtle)', paddingTop: '10px', fontSize: '12px' }}
    >
      {text}
    </div>
  );
  const columns = (['status', 'project', 'assignee', 'due', 'priority'] as const).filter(
    (c) => scope === 'my_work' || c !== 'project'
  );
  const columnLabel = { status: 'Status', project: 'Project', assignee: 'Assignee', due: 'Due', priority: 'Priority' };

  return (
    <div ref={container} style={{ position: 'relative' }}>
      <Button size="sm" aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(!open)}>
        View ▾
      </Button>
      {open ? (
        <div
          ref={anchorPanelEnd}
          role="dialog"
          aria-label="Task view"
          style={{
            position: 'absolute',
            top: 'calc(100% + 4px)',
            right: 0,
            zIndex: 30,
            width: 'min(280px, 88vw)',
            maxHeight: '70vh',
            overflowY: 'auto',
            boxSizing: 'border-box',
            background: 'var(--cw-bg-surface)',
            border: '1px solid var(--cw-border-strong)',
            borderRadius: 'var(--cw-radius-lg)',
            boxShadow: 'var(--cw-shadow-md)',
            padding: 'var(--cw-space-3)',
            display: 'flex',
            flexDirection: 'column',
            gap: '10px',
            fontSize: '13px'
          }}
        >
          {recovering ? null : (
            <>
              {select('Group by', prefs.groupBy, (v) => onChange({ groupBy: v as TaskGroupBy }), [
                ['status', 'Status'],
                ...(scope === 'my_work' ? ([['project', 'Project']] as const) : []),
                ['assignee', 'Assignee'],
                ['priority', 'Priority'],
                ['none', 'None']
              ])}
              {select('Sort', prefs.sortBy, (v) => onChange({ sortBy: v as TaskSortBy }), [
                ['due_date', 'Due date'],
                ['priority', 'Priority'],
                ['updated_at', 'Recently updated'],
                ['title', 'Title']
              ])}
              <Checkbox checked={prefs.showCompleted} onChange={(e) => onChange({ showCompleted: e.target.checked })} style={{ display: 'flex', gap: 'var(--cw-space-2)', alignItems: 'center' }}>Show completed</Checkbox>
              {heading('Filters')}
              {select('Assignee', f.assigneeIds[0] ?? '', (v) => setFilter({ assigneeIds: single(v) }), [
                ['', 'Anyone'],
                ['__unassigned__', 'Unassigned'],
                ...teams.map((t) => [t.teamId, `${t.name} (Team)`] as const),
                ...members.map((m) => [m.membershipId, m.displayName] as const)
              ])}
              {scope === 'my_work'
                ? select('Project', f.projectIds[0] ?? '', (v) => setFilter({ projectIds: single(v) }), [
                    ['', 'Any Project'],
                    ['__standalone__', 'No Project'],
                    ...projects.map((p) => [p.projectId, p.name] as const)
                  ])
                : null}
              {select(
                'Priority',
                f.priorities[0] ?? '',
                (v) => setFilter({ priorities: single(v) as TaskPriority[] }),
                [['', 'Any Priority'], ...TASK_PRIORITY_ORDER.map((p) => [p, TASK_PRIORITY_LABELS[p]] as const)]
              )}
              {select('Due', f.due, (v) => setFilter({ due: v as TaskDueFilter }), [
                ['all', 'Any time'],
                ['overdue', 'Overdue'],
                ['due_today', 'Due today'],
                ['upcoming', 'Upcoming'],
                ['due_this_week', 'Due this week'],
                ['no_due', 'No Due date']
              ])}
              {select('Status', f.statuses[0] ?? '', (v) => setFilter({ statuses: single(v) as TaskStatus[] }), [
                ['', 'Any Status'],
                ...TASK_STATUS_ORDER.map((s) => [s, TASK_STATUS_LABELS[s]] as const)
              ])}
              {heading('Columns')}
              {columns.map((c) => (
                <Checkbox checked={prefs.visibleColumns[c]} onChange={(e) => onChange({ visibleColumns: { ...prefs.visibleColumns, [c]: e.target.checked } })} key={c} style={{ display: 'flex', gap: 'var(--cw-space-2)', alignItems: 'center' }}>{columnLabel[c]}</Checkbox>
              ))}
            </>
          )}
          <Button
            size="sm"
            disabled={isOffline && !recovering}
            onClick={() => {
              setOpen(false);
              onToggleRecovery();
            }}
          >
            {recovering ? 'Back to Tasks' : 'Recently deleted'}
          </Button>
        </div>
      ) : null}
    </div>
  );
};

const RecentlyDeleted: React.FC<{
  tasks: TaskSummaryRecord[];
  todayIso: string;
  isOffline: boolean;
  onRestore: (taskId: string) => void;
}> = ({ tasks, todayIso, isOffline, onRestore }) => (
  <section aria-label="Recently deleted">
    <h2 style={{ margin: '0 0 8px', fontSize: '15px' }}>Recently deleted</h2>
    {tasks.length === 0 ? (
      <ContextualState kind="empty" title="Nothing to recover" message="Deleted Tasks you can restore appear here." />
    ) : (
      <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
        {tasks.map((t) => (
          <li
            key={t.id}
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 'var(--cw-space-2)',
              padding: '10px 4px',
              borderBottom: '1px solid var(--cw-border-subtle)',
              fontSize: '13px'
            }}
          >
            <div style={{ minWidth: 0 }}>
              <div style={{ fontWeight: 500, overflowWrap: 'anywhere' }}>{t.title}</div>
              {t.trashedAt ? (
                <div style={{ color: 'var(--cw-text-secondary)', fontSize: '12px' }}>
                  Deleted {formatTaskDate(localDay(t.trashedAt), todayIso)} · kept until{' '}
                  {formatTaskDate(localDay(t.trashedAt, TRASH_RETENTION_DAYS), todayIso)}
                </div>
              ) : null}
            </div>
            {t.permissions.canRestore ? (
              <Button size="sm" disabled={isOffline} onClick={() => onRestore(t.id)}>
                Restore Task
              </Button>
            ) : null}
          </li>
        ))}
      </ul>
    )}
  </section>
);

const CONFLICT_FIELDS: ReadonlyArray<readonly [string, string]> = [
  ['title', 'Title'],
  ['status', 'Status'],
  ['priority', 'Priority'],
  ['startDate', 'Start'],
  ['dueDate', 'Due'],
  ['description', 'Description']
];

const ConflictNotice: React.FC<{
  conflict: TaskConflictItem;
  title: string;
  disabled: boolean;
  onResolve: (keep: 'local' | 'authoritative') => void;
}> = ({ conflict, title, disabled, onResolve }) => {
  const show = (field: string, value: unknown) =>
    field === 'status'
      ? TASK_STATUS_LABELS[value as TaskStatus]
      : field === 'priority'
        ? TASK_PRIORITY_LABELS[value as TaskPriority]
        : value === null || value === ''
          ? 'None'
          : String(value);
  return (
    <div data-testid="task-conflict">
      <Notice kind="error">
        <strong>{title}</strong> was changed here and somewhere else. Both versions are kept until you choose.
        <ul style={{ margin: '6px 0', paddingLeft: '18px' }}>
          {CONFLICT_FIELDS.filter(
            ([f]) => conflict.local[f] !== undefined && conflict.local[f] !== conflict.authoritative[f]
          ).map(([f, label]) => (
            <li key={f} style={{ overflowWrap: 'anywhere' }}>
              {label}: yours “{show(f, conflict.local[f])}”, current “{show(f, conflict.authoritative[f])}”
            </li>
          ))}
        </ul>
        <div style={{ display: 'flex', gap: 'var(--cw-space-2)' }}>
          <Button size="sm" disabled={disabled} onClick={() => onResolve('local')}>
            Use mine
          </Button>
          <Button size="sm" disabled={disabled} onClick={() => onResolve('authoritative')}>
            Keep current
          </Button>
        </div>
      </Notice>
    </div>
  );
};

/** Also used by Chat, so a Task made from a message goes through the same review form. */
export const CreatePanel: React.FC<{
  scope: 'my_work' | 'project';
  narrow: boolean;
  projectId?: string;
  projectName?: string;
  members: TaskMemberOption[];
  teams: TaskTeamOption[];
  projects: TaskProjectOption[];
  onCancel: () => void;
  onCreate: (input: TaskCreateInput) => Promise<void>;
  initial?: Partial<Pick<TaskCreateInput, 'title' | 'description' | 'projectId'>>;
}> = ({ scope, narrow, projectId, projectName, members, teams, projects, onCancel, onCreate, initial }) => {
  const [form, setForm] = useState<TaskCreateInput>(() => ({
    idempotencyKey: crypto.randomUUID(),
    title: '',
    status: 'open',
    priority: 'none',
    projectId: scope === 'project' ? (projectId ?? null) : null,
    assigneeMembershipIds: [],
    assigneeTeamIds: [],
    startDate: null,
    dueDate: null,
    description: '',
    ...initial
  }));
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const set = (patch: Partial<TaskCreateInput>) => setForm((prev) => ({ ...prev, ...patch }));
  const dirty = Boolean(
    form.title.trim() ||
      form.description.trim() ||
      form.startDate ||
      form.dueDate ||
      form.assigneeMembershipIds.length ||
      form.assigneeTeamIds.length
  );

  const submit = async () => {
    if (!form.title.trim()) {
      setError('Title is required.');
      return;
    }
    const dates = validateTaskDates(form.startDate, form.dueDate);
    if (!dates.valid) {
      setError(dates.reason ?? 'Invalid dates');
      return;
    }
    setError(null);
    setSaving(true);
    try {
      await onCreate({ ...form, title: form.title.trim() });
    } catch (err) {
      // Everything typed stays, and the same key makes a retry safe.
      setError(errorText(err, 'The Task could not be created'));
      setSaving(false);
    }
  };

  return (
    <aside
      aria-label="New Task"
      onKeyDown={(e) => {
        // An open picker or list takes Escape first.
        if (e.key !== 'Escape' || confirmDiscard || document.querySelector('.ant-select-dropdown:not(.ant-select-dropdown-hidden), .ant-picker-dropdown:not(.ant-picker-dropdown-hidden)')) return;
        e.stopPropagation();
        if (dirty) setConfirmDiscard(true);
        else onCancel();
      }}
      style={{
        flex: narrow ? '1 1 100%' : '0 0 400px',
        boxSizing: 'border-box',
        minWidth: 0,
        border: '1px solid var(--cw-border-subtle)',
        borderRadius: 'var(--cw-radius-lg)',
        background: 'var(--cw-bg-surface)',
        padding: 'var(--cw-space-4)'
      }}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
        noValidate
        style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-3)' }}
      >
        <h2 style={{ margin: 0, fontSize: '16px' }}>New Task</h2>
        {error ? <Notice kind="error">{error}</Notice> : null}
        <Field label="Title *">
          <Input
            autoFocus
            required
            maxLength={300}
            value={form.title}
            onChange={(e) => set({ title: e.target.value })}
            style={fieldStyle}
          />
        </Field>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
          <Field label="Status">
            <Select
              value={form.status}
              onChange={(value: string) => set({ status: value as TaskStatus })}
              style={fieldStyle}
            >
              {TASK_STATUS_ORDER.map((s) => (
                <Select.Option key={s} value={s}>
                  {TASK_STATUS_LABELS[s]}
                </Select.Option>
              ))}
            </Select>
          </Field>
          <Field label="Priority">
            <PrioritySelect value={form.priority} onChange={(priority) => set({ priority })} />
          </Field>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
          <span style={{ color: 'var(--cw-text-secondary)', fontSize: '12px' }}>Assignee</span>
          <AssigneePicker
            members={members}
            teams={teams}
            memberIds={form.assigneeMembershipIds}
            teamIds={form.assigneeTeamIds}
            onChange={(next) => set({ assigneeMembershipIds: next.memberIds, assigneeTeamIds: next.teamIds })}
          />
        </div>
        <Field label="Project">
          {scope === 'project' ? (
            <Input readOnly value={projectName ?? ''} style={fieldStyle} />
          ) : (
            <Select
              value={form.projectId ?? ''}
              onChange={(value: string) => set({ projectId: value || null })}
              style={fieldStyle}
            >
              <Select.Option value="">No Project</Select.Option>
              {projects
                .filter((p) => p.canEdit)
                .map((p) => (
                  <Select.Option key={p.projectId} value={p.projectId}>
                    {p.name}
                  </Select.Option>
                ))}
            </Select>
          )}
        </Field>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
          <Field label="Start">
            <DatePicker
              value={form.startDate ? dayjs(form.startDate) : null}
              onChange={(_date, dateString) => set({ startDate: typeof dateString === 'string' && dateString ? dateString : null })}
              style={{ ...fieldStyle, width: '100%' }}
              placeholder="Select Date"
            />
          </Field>
          <Field label="Due">
            <DatePicker
              value={form.dueDate ? dayjs(form.dueDate) : null}
              onChange={(_date, dateString) => set({ dueDate: typeof dateString === 'string' && dateString ? dateString : null })}
              style={{ ...fieldStyle, width: '100%' }}
              placeholder="Select Date"
            />
          </Field>
        </div>
        <Field label="Description">
          <Input.TextArea
            rows={4}
            maxLength={10000}
            value={form.description}
            onChange={(e) => set({ description: e.target.value })}
            style={{ ...fieldStyle, resize: 'vertical' }}
          />
        </Field>
        <div className="cw-panel-actions" style={{ display: 'flex', justifyContent: 'flex-end', gap: 'var(--cw-space-2)' }}>
          <Button variant="ghost" onClick={() => (dirty ? setConfirmDiscard(true) : onCancel())}>
            Cancel
          </Button>
          <Button variant="primary" type="submit" disabled={saving}>
            {saving ? 'Creating…' : 'Create Task'}
          </Button>
        </div>
      </form>
      <ConfirmDialog
        open={confirmDiscard}
        title="Discard this Task?"
        consequence="What you entered has not been saved."
        confirmLabel="Discard changes"
        destructive
        onCancel={() => setConfirmDiscard(false)}
        onConfirm={onCancel}
      />
    </aside>
  );
};
