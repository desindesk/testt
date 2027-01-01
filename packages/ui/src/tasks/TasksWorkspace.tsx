import { PageHead, TrashButton } from '../components/PageHead';
import { useProvideHeaderSearch } from '../shell/headerSearch';
import { useItemDrag } from '../components/useItemDrag';
import { useWorkspaceShortcut, workspaceShortcutLabel } from '../components/workspaceShortcuts';
import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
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
  taskDay,
  validateTaskDates,
  viewerCalendarDate
} from '@cwos/domain';
import { Button } from '../components/Button';
import { LoadingRows } from '../components/Loading';
import { ArrowLeft, CheckIcon, DeleteIcon } from '../components/Icons';
import { DateInput } from '../components/DateInput';
import { SelectionBar } from '../components/SelectionBar';
import { SidePanel } from '../components/SidePanel';
import { showToast } from '../components/Toast';
import { useRowKeys } from '../components/useRowKeys';
import { FilterChips, ViewHeading, ViewPanel, ViewSelect } from '../components/ViewPanel';
import { ConfirmDialog, ContextMenu, PopoverMenu, contextMenuKeyboardAnchor, isEditableContextTarget, runSelectionShortcut, triggerUniversalRefresh, type MenuItem } from '../components/Overlays';
import { ContextualState } from '../components/StructureAndForms';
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
import { Input, Select, Checkbox, Popover, type InputRef } from 'antd';
import { usePinItem } from '../components/PinRecords';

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
  currentMembershipId: string;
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
  /** Several Tasks at once. Each result says whether that Task changed. */
  onUpdateTasks: (changes: Array<{ task: TaskSummaryRecord; patch: TaskFieldPatch }>) => Promise<Array<{ taskId: string; task: TaskSummaryRecord | null; error: string | null }>>;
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

const DUE_LABELS: Record<TaskDueFilter, string> = {
  all: 'Any time', overdue: 'Overdue', due_today: 'Due today', upcoming: 'Upcoming', due_this_week: 'Due this week', no_due: 'No Due date'
};

export const TasksWorkspace: React.FC<TasksWorkspaceProps> = (props) => {
  const { scope, tasks, details, preferences: prefs, members, teams, projects, isOffline, pendingTaskIds } = props;
  const narrow = useMediaQuery(NARROW_QUERY);
  const tightWithPanel = useMediaQuery(TIGHT_WITH_PANEL_QUERY);
  const todayIso = viewerCalendarDate();
  const [creating, setCreating] = useState(false);
  const [recovering, setRecovering] = useState(false);
  const [query, setQuery] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [chosen, setChosen] = useState<string[]>([]);
  const rangeStart = useRef<string | null>(null);

  const { groups, finished } = useMemo(
    () => {
      const wanted = query.trim().toLowerCase();
      const found = wanted ? tasks.filter((t) => `${t.title} ${t.projectName ?? ''}`.toLowerCase().includes(wanted)) : tasks;
      const view = (showCompleted: boolean) => groupAndSortTasks(found, {
        scope,
        groupBy: prefs.groupBy,
        sortBy: prefs.sortBy,
        showCompleted,
        todayIso,
        filters: {
          assigneeIds: prefs.filters.assigneeIds,
          projectIds: prefs.filters.projectIds,
          priorities: prefs.filters.priorities,
          dueFilter: prefs.filters.due,
          statuses: prefs.filters.statuses
        }
      }).filter((g) => g.tasks.length > 0);
      return {
        groups: view(prefs.showCompleted),
        /** Done or cancelled Tasks that fit the filters. A filter by Status already says which ones are meant. */
        finished: prefs.filters.statuses.length ? [] : view(true).flatMap((g) => g.tasks).filter((t) => t.status === 'completed' || t.status === 'cancelled')
      };
    },
    [tasks, scope, prefs, todayIso, query]
  );
  useProvideHeaderSearch(recovering ? null : { label: 'Search Tasks', testId: 'tasks-search', value: query, onChange: setQuery });
  const visibleTasks = groups.flatMap((g) => g.tasks);
  // Only Tasks still in the list count, so nothing hidden by a filter is ever changed.
  const selected = visibleTasks.filter((t) => chosen.includes(t.id));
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
    await run(async () => {
      const saved = await props.onUpdateTask(task, { status: next });
      if (saved && next === 'completed') showToast('Task done', () => patchTask(saved, { status: task.status }));
    }, 'The Status could not be changed');
  };

  const [deletingTask, setDeletingTask] = useState<TaskSummaryRecord | null>(null);
  const deleteTask = (task: TaskSummaryRecord) => setDeletingTask(task);
  const confirmDeleteTask = async () => {
    if (!deletingTask) return;
    const task = deletingTask;
    await run(async () => {
      await props.onTrashTask(task.id);
      setDeletingTask(null);
      showToast('Task moved to Trash', () => run(() => props.onRestoreTask(task.id), 'The Task could not be restored. It is in Trash'));
    }, 'The Task could not be deleted');
  };

  const changeSelected = (patchFor: (task: TaskSummaryRecord) => TaskFieldPatch, before: (task: TaskSummaryRecord) => TaskFieldPatch, done: string) =>
    run(async () => {
      const targets = selected;
      const results = await props.onUpdateTasks(targets.map((task) => ({ task, patch: patchFor(task) })));
      const failed = results.filter((r) => r.error);
      const saved = results.flatMap((r) => (r.task ? [r.task] : []));
      const names = failed.map((r) => targets.find((t) => t.id === r.taskId)?.title ?? 'Task');
      setChosen(failed.map((r) => r.taskId));
      if (failed.length) setError(`${failed.length} of ${results.length} Tasks did not change: ${names.join(', ')}. ${failed[0]!.error}`);
      if (saved.length) {
        showToast(`${saved.length} ${saved.length === 1 ? 'Task' : 'Tasks'} ${done}`, () => run(async () => {
          const back = await props.onUpdateTasks(saved.map((task) => ({ task, patch: before(targets.find((t) => t.id === task.id)!) })));
          const kept = back.filter((r) => r.error);
          if (kept.length) setError(`${kept.length} ${kept.length === 1 ? 'Task was' : 'Tasks were'} not changed back. ${kept[0]!.error}`);
        }, 'The Tasks could not be changed back'));
      }
    }, 'The Tasks could not be changed');

  const openTask = (taskId: string) => {
    setCreating(false);
    setChosen([]);
    void run(() => props.onSelectTask(taskId), 'This Task could not be opened');
  };
  const toggleChosen = (taskId: string) => {
    rangeStart.current = taskId;
    setChosen((prev) => (prev.includes(taskId) ? prev.filter((id) => id !== taskId) : [...prev, taskId]));
  };
  const chooseRange = (taskId: string) => {
    const ids = visibleTasks.map((t) => t.id);
    const from = Math.max(0, ids.indexOf(rangeStart.current ?? details?.task.id ?? taskId));
    const to = ids.indexOf(taskId);
    if (rangeStart.current === null) rangeStart.current = ids[from] ?? taskId;
    setChosen(ids.slice(Math.min(from, to), Math.max(from, to) + 1));
  };

  const openCreate = () => {
    setError(null);
    void props.onSelectTask(null);
    setCreating(true);
  };

  useWorkspaceShortcut('createTask', props.canCreateTask && !recovering && !creating && !details, openCreate);

  const f = prefs.filters;
  const savePrefs = (patch: Partial<TaskViewPreferences>) => void run(() => props.onUpdatePreferences(patch), 'View could not be saved');
  const setFilter = (patch: Partial<TaskSavedFilters>) => savePrefs({ filters: { ...f, ...patch } });
  const clearFilters = () => savePrefs({ filters: EMPTY_TASK_FILTERS });
  const assigneeName = (id: string) => id === '__unassigned__' ? 'Unassigned' : teams.find((t) => t.teamId === id)?.name ?? members.find((m) => m.membershipId === id)?.displayName ?? 'Someone';
  const chips = [
    ...f.assigneeIds.map((id) => ({ id: `a-${id}`, label: `Assignee: ${assigneeName(id)}`, onRemove: () => setFilter({ assigneeIds: f.assigneeIds.filter((x) => x !== id) }) })),
    ...(scope === 'my_work' ? f.projectIds.map((id) => ({ id: `p-${id}`, label: `Project: ${id === '__standalone__' ? 'None' : projects.find((p) => p.projectId === id)?.name ?? 'Unavailable'}`, onRemove: () => setFilter({ projectIds: f.projectIds.filter((x) => x !== id) }) })) : []),
    ...f.priorities.map((id) => ({ id: `r-${id}`, label: `Priority: ${TASK_PRIORITY_LABELS[id]}`, onRemove: () => setFilter({ priorities: f.priorities.filter((x) => x !== id) }) })),
    ...(f.due !== 'all' ? [{ id: 'due', label: `Due: ${DUE_LABELS[f.due]}`, onRemove: () => setFilter({ due: 'all' }) }] : []),
    ...f.statuses.map((id) => ({ id: `s-${id}`, label: `Status: ${TASK_STATUS_LABELS[id]}`, onRemove: () => setFilter({ statuses: f.statuses.filter((x) => x !== id) }) }))
  ];

  const panelOpen = creating || Boolean(details);
  const conflicts = props.conflicts.filter((c) => tasks.some((t) => t.id === c.taskId));
  const every = (allowed: (task: TaskSummaryRecord) => boolean) => !isOffline && selected.every((t) => allowed(t) && !pendingTaskIds.has(t.id));

  const [workspaceMenu, setWorkspaceMenu] = useState<{ x: number; y: number } | null>(null);

  return (
    <section
      data-testid="tasks-workspace"
      style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-3)', color: 'var(--cw-text-primary)', flex: 1 }}
      onContextMenu={(e) => {
        if (isEditableContextTarget(e.target)) return;
        if (e.target instanceof Element && e.target.closest('button, a, [role="listitem"], [data-row]')) return;
        if (recovering || isOffline) return;
        e.preventDefault();
        setWorkspaceMenu({ x: e.clientX, y: e.clientY });
      }}
    >
      <PageHead level={scope === 'project' ? 2 : 1} title={recovering ? 'Trash' : scope === 'project' ? 'Project Tasks' : 'Tasks'} noteTestId={scope === 'project' && !recovering ? 'project-tasks-orientation' : undefined}
        note={recovering ? 'Deleted Tasks stay here for 30 days.' : scope === 'project' && props.loadState === 'ready' ? orientation : null}
        about={recovering ? undefined : scope === 'project' ? 'project_project_tasks' : 'tasks'}
        tools={recovering ? (
          <Button onClick={() => { setRecovering(false); setChosen([]); }}><ArrowLeft size={14} /> Tasks</Button>
        ) : props.canCreateTask ? (
          <Button variant="primary" data-testid="new-task-btn" title={workspaceShortcutLabel('createTask')} onClick={openCreate}>
            + New Task
          </Button>
        ) : null}
        secondaryTools={recovering ? null : <>
          <ViewPanel ariaLabel="Task view">
            <ViewSelect label="Group by" value={prefs.groupBy} onChange={(v) => savePrefs({ groupBy: v as TaskGroupBy })} options={[
              ['due', 'Day'], ['status', 'Status'], ...(scope === 'my_work' ? ([['project', 'Project']] as const) : []), ['assignee', 'Assignee'], ['priority', 'Priority'], ['none', 'None']]} />
            <ViewSelect label="Sort" value={prefs.sortBy} onChange={(v) => savePrefs({ sortBy: v as TaskSortBy })} options={[
              ['due_date', 'Due date'], ['priority', 'Priority'], ['updated_at', 'Recently updated'], ['title', 'Title']]} />
            <Checkbox checked={prefs.showCompleted} onChange={(e) => savePrefs({ showCompleted: e.target.checked })}>Show done Tasks</Checkbox>
            <ViewHeading>Filters</ViewHeading>
            <ViewSelect label="Assignee" value={f.assigneeIds[0] ?? ''} onChange={(v) => setFilter({ assigneeIds: v ? [v] : [] })} options={[
              ['', 'Anyone'], ['__unassigned__', 'Unassigned'], ...teams.map((t) => [t.teamId, `${t.name} (Team)`] as const), ...members.map((m) => [m.membershipId, m.displayName] as const)]} />
            {scope === 'my_work' ? (
              <ViewSelect label="Project" value={f.projectIds[0] ?? ''} onChange={(v) => setFilter({ projectIds: v ? [v] : [] })} options={[
                ['', 'Any Project'], ['__standalone__', 'No Project'], ...projects.map((p) => [p.projectId, p.name] as const)]} />
            ) : null}
            <ViewSelect label="Priority" value={f.priorities[0] ?? ''} onChange={(v) => setFilter({ priorities: v ? [v as TaskPriority] : [] })} options={[
              ['', 'Any Priority'], ...TASK_PRIORITY_ORDER.map((p) => [p, TASK_PRIORITY_LABELS[p]] as const)]} />
            <ViewSelect label="Due" value={f.due} onChange={(v) => setFilter({ due: v as TaskDueFilter })} options={Object.entries(DUE_LABELS)} />
            <ViewSelect label="Status" value={f.statuses[0] ?? ''} onChange={(v) => setFilter({ statuses: v ? [v as TaskStatus] : [] })} options={[
              ['', 'Any Status'], ...TASK_STATUS_ORDER.map((s) => [s, TASK_STATUS_LABELS[s]] as const)]} />
            <ViewHeading>Columns</ViewHeading>
            {(['status', 'project', 'assignee', 'due', 'priority'] as const).filter((c) => scope === 'my_work' || c !== 'project').map((c) => (
              <Checkbox key={c} checked={prefs.visibleColumns[c]} onChange={(e) => savePrefs({ visibleColumns: { ...prefs.visibleColumns, [c]: e.target.checked } })}>
                {{ status: 'Status', project: 'Project', assignee: 'Assignee', due: 'Due', priority: 'Priority' }[c]}
              </Checkbox>
            ))}
          </ViewPanel>
          <TrashButton disabled={isOffline} onClick={() => {
            setRecovering(true);
            setCreating(false);
            setChosen([]);
            void props.onSelectTask(null);
            void run(props.onLoadTrashed, 'Trash could not be loaded');
          }} />
        </>} />

      {error ? <Notice kind="error" onDismiss={() => setError(null)}>{error}</Notice> : null}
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
      {recovering ? null : <FilterChips chips={chips} onClear={clearFilters} />}

      {recovering ? (
        <TrashedTasks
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
        query.trim() ? (
          <ContextualState kind="empty" title="No Task matches" message={`Nothing found for “${query.trim()}”.`} action={<Button onClick={() => setQuery('')}>Clear search</Button>} />
        ) : chips.length ? (
          <ContextualState kind="empty" title="No Tasks match these filters" message="" action={<Button onClick={clearFilters}>Clear filters</Button>} />
        ) : (
          <ContextualState
            kind="empty"
            title="No active Tasks"
            message={scope === 'my_work' ? 'Tasks for you or one of your Teams appear here.' : 'Tasks in this Project appear here.'}
            action={props.canCreateTask ? <Button variant="primary" onClick={openCreate}>+ New Task</Button> : undefined}
          />
        )
      ) : (
        <TaskList
          groups={shownGroups}
          dropOn={(key) => drag.target(key, ([task]) => (groupPatch(task, key) ? 'move' : null), ([task]) => {
            const patch = groupPatch(task, key);
            if (!task || !patch) return;
            if (patch.status) void changeStatus(task, patch.status);
            else void patchTask(task, patch);
          })}
          dragTask={(task) => drag.source(!isOffline && ['status', 'priority', 'project'].includes(prefs.groupBy) &&
            (task.permissions.canEditCoreFields || task.permissions.canProgressStatus || task.permissions.canEditProject), () => [task])}
          showLabels={prefs.groupBy !== 'none'}
          columns={{ ...prefs.visibleColumns, project: scope === 'my_work' && prefs.visibleColumns.project }}
          todayIso={todayIso}
          stacked={narrow || (panelOpen && tightWithPanel)}
          me={props.currentMembershipId}
          openId={details?.task.id ?? null}
          chosen={chosen}
          pendingTaskIds={pendingTaskIds}
          isOffline={isOffline}
          onOpen={openTask}
          onToggle={toggleChosen}
          onRange={chooseRange}
          onChooseAll={() => setChosen(visibleTasks.map((t) => t.id))}
          onClearChosen={() => setChosen([])}
          onStatusChange={(t, s) => void changeStatus(t, s)}
          onDelete={deleteTask}
          onAddToBoard={props.onAddToBoard}
        />
      )}

      {finished.length > 0 && !recovering && props.loadState === 'ready' ? (
        <div>
          <Button variant="ghost" data-testid="toggle-done-tasks" aria-expanded={prefs.showCompleted} onClick={() => savePrefs({ showCompleted: !prefs.showCompleted })}>
            {prefs.showCompleted ? 'Hide' : 'Show'} {finished.length} {finished.every((t) => t.status === 'completed') ? 'done' : finished.some((t) => t.status === 'completed') ? 'done or cancelled' : 'cancelled'} {finished.length === 1 ? 'Task' : 'Tasks'}
          </Button>
        </div>
      ) : null}

      {selected.length > 0 && !recovering ? (
        <SelectionBar count={selected.length} noun="Task" onClear={() => setChosen([])}>
          <AssignSelected members={members} teams={teams} disabled={!every((t) => t.permissions.canEditAssignees)}
            onAssign={(next) => void changeSelected(() => ({ assigneeMembershipIds: next.memberIds, assigneeTeamIds: next.teamIds }),
              (t) => ({ assigneeMembershipIds: t.directAssignees.map((m) => m.membershipId), assigneeTeamIds: t.assignedTeams.map((x) => x.teamId) }), 'reassigned')} />
          <span style={{ width: 150 }}>
            <DateInput aria-label="Due date for the selected Tasks" placeholder="Due date" value={null} disabled={!every((t) => t.permissions.canEditCoreFields)}
              onChange={(dueDate) => { if (dueDate) void changeSelected(() => ({ dueDate }), (t) => ({ dueDate: t.dueDate }), 'moved to a new Due date'); }} />
          </span>
          <PopoverMenu triggerLabel="Priority" ariaLabel="Priority for the selected Tasks" disabled={!every((t) => t.permissions.canEditCoreFields)}
            items={TASK_PRIORITY_ORDER.map((priority) => ({ id: priority, label: TASK_PRIORITY_LABELS[priority], onSelect: () => void changeSelected(() => ({ priority }), (t) => ({ priority: t.priority }), 'changed') }))} />
          <Button disabled={!every((t) => t.status === 'completed' || t.permissions.allowedStatuses.includes('completed'))}
            onClick={() => void changeSelected(() => ({ status: 'completed' }), (t) => ({ status: t.status }), 'done')}>Done</Button>
        </SelectionBar>
      ) : null}

      {creating ? (
        <CreatePanel
          scope={scope}
          projectId={props.currentProjectId}
          projectName={props.currentProjectName}
          members={members}
          teams={teams}
          projects={projects}
          // The list here shows a person's own Tasks, so a new one is theirs until they choose somebody else.
          initial={scope === 'my_work' ? { assigneeMembershipIds: [props.currentMembershipId] } : undefined}
          onCancel={() => setCreating(false)}
          onCreate={async (input, another) => {
            await props.onCreateTask(input);
            if (another) return;
            setCreating(false);
          }}
        />
      ) : details ? (
        <TaskDetailPanel
          key={details.task.id}
          {...props}
          details={details}
          todayIso={todayIso}
          isPending={pendingTaskIds.has(details.task.id)}
          onPatch={(patch) => patchTask(details.task, patch)}
          onStatusChange={(next) => changeStatus(details.task, next)}
          onDelete={() => deleteTask(details.task)}
          onClose={() => void props.onSelectTask(null)}
        />
      ) : null}
      <ConfirmDialog
        open={deletingTask !== null}
        title={deletingTask ? `Move “${deletingTask.title}” to Trash?` : 'Move Task to Trash?'}
        consequence="This Task will remain in Trash for 30 days before permanent deletion. You can restore it anytime during that period."
        confirmLabel="Confirm"
        destructive
        onCancel={() => setDeletingTask(null)}
        onConfirm={confirmDeleteTask}
      />
      <ContextMenu
        open={Boolean(workspaceMenu)}
        x={workspaceMenu?.x ?? 0}
        y={workspaceMenu?.y ?? 0}
        ariaLabel="Tasks workspace actions"
        onClose={() => setWorkspaceMenu(null)}
        items={[
          ...(props.canCreateTask && !recovering ? [{ id: 'tasks-ctx-new', group: 'create', label: 'New Task', onSelect: () => { setWorkspaceMenu(null); openCreate(); } }] : []),
          ...(!isOffline && !recovering ? [{ id: 'tasks-ctx-trash', group: 'manage', label: 'Trash', onSelect: () => { setWorkspaceMenu(null); setRecovering(true); void props.onLoadTrashed?.(); } }] : []),
          { id: 'tasks-ctx-refresh', group: 'refresh', label: 'Refresh', hint: 'F5', onSelect: () => { setWorkspaceMenu(null); triggerUniversalRefresh(); } }
        ]}
      />
    </section>
  );
};

/** Chooses who the selected Tasks go to. It replaces their assignees, which Undo brings back. */
const AssignSelected: React.FC<{
  members: TaskMemberOption[]; teams: TaskTeamOption[]; disabled: boolean; onAssign: (next: { memberIds: string[]; teamIds: string[] }) => void;
}> = ({ members, teams, disabled, onAssign }) => {
  const [open, setOpen] = useState(false);
  const [next, setNext] = useState<{ memberIds: string[]; teamIds: string[] }>({ memberIds: [], teamIds: [] });
  return (
    <Popover open={open} trigger="click" placement="top" onOpenChange={(show) => { setOpen(show); if (show) setNext({ memberIds: [], teamIds: [] }); }}
      content={(
        <div role="dialog" aria-label="Assign the selected Tasks" style={{ width: 260, display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-2)' }}>
          <AssigneePicker members={members} teams={teams} {...next} onChange={setNext} />
          <Button variant="primary" disabled={next.memberIds.length + next.teamIds.length === 0} onClick={() => { setOpen(false); onAssign(next); }}>Assign</Button>
        </div>
      )}>
      <Button disabled={disabled} aria-haspopup="dialog" aria-expanded={open}>Assign</Button>
    </Popover>
  );
};

/** A round checkbox that finishes the Task in one click (UX-119). The Status list stays for the other states. */
const DoneCheck: React.FC<{ task: TaskSummaryRecord; onChange: (next: TaskStatus) => void }> = ({ task, onChange }) => {
  const done = task.status === 'completed';
  const next: TaskStatus = done ? 'open' : 'completed';
  return (
    <span className="cw-round-check" onClick={(e) => e.stopPropagation()}>
      <Checkbox checked={done} aria-label={`Done: ${task.title}`} disabled={!task.permissions.allowedStatuses.includes(next)} onChange={() => onChange(next)} />
    </span>
  );
};

const TaskList: React.FC<{
  groups: Array<{ key: string; label: string; tasks: TaskSummaryRecord[] }>;
  /** The membership of the reader. */
  me: string;
  dropOn: (key: string) => object;
  dragTask: (task: TaskSummaryRecord) => object;
  showLabels: boolean;
  columns: TaskViewPreferences['visibleColumns'];
  todayIso: string;
  stacked: boolean;
  openId: string | null;
  chosen: string[];
  pendingTaskIds: ReadonlySet<string>;
  isOffline: boolean;
  onOpen: (taskId: string) => void;
  onToggle: (taskId: string) => void;
  onRange: (taskId: string) => void;
  onChooseAll: () => void;
  onClearChosen: () => void;
  onStatusChange: (task: TaskSummaryRecord, next: TaskStatus) => void;
  onDelete: (task: TaskSummaryRecord) => void;
  onAddToBoard?: (task: { id: string; title: string; projectId: string | null }) => void;
}> = (p) => {
  const [contextMenu, setContextMenu] = useState<{ task: TaskSummaryRecord; x: number; y: number } | null>(null);
  const menuTask = contextMenu ? p.groups.flatMap((g) => g.tasks).find((task) => task.id === contextMenu.task.id) : undefined;
  const touchTimerRef = useRef<number | null>(null);
  const longPressOpened = useRef(false);
  const keys = useRowKeys((row, event) => { if (event.shiftKey) p.onRange(row.dataset.row!); });
  const clearTouchTimer = () => {
    if (touchTimerRef.current !== null) {
      window.clearTimeout(touchTimerRef.current);
      touchTimerRef.current = null;
    }
  };
  useEffect(() => () => clearTouchTimer(), []);

  const due = (t: TaskSummaryRecord) => {
    if (!t.dueDate) return null;
    const overdue = isTaskOverdue(t, p.todayIso);
    return (
      <span style={overdue ? { color: 'var(--cw-status-danger-text)', fontWeight: 600 } : undefined}>
        {overdue ? 'Overdue · ' : ''}
        {taskDay(t.dueDate, p.todayIso)}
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
    'data-row': t.id,
    'data-task-id': t.id,
    'data-selected': p.openId === t.id ? 'true' : 'false',
    'data-can-delete': t.permissions.canDelete ? 'true' : 'false',
    className: 'cw-task-row',
    ...p.dragTask(t),
    'aria-label': t.title,
    'aria-selected': p.chosen.includes(t.id),
    onClick: (e: React.MouseEvent<HTMLElement>) => {
      if (e.ctrlKey || e.metaKey) p.onToggle(t.id);
      else if (e.shiftKey) p.onRange(t.id);
      else if (p.chosen.length > 0 && window.matchMedia('(pointer: coarse)').matches) p.onToggle(t.id);
      else if (t.permissions.canView) p.onOpen(t.id);
    },
    onKeyDown: (e: React.KeyboardEvent<HTMLElement>) => {
      if (e.target !== e.currentTarget) return;
      if (p.chosen.length > 0 || e.key !== 'Escape') {
        if (runSelectionShortcut(e, p.onChooseAll, p.onClearChosen)) return;
      }
      if (e.key === ' ' && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        p.onToggle(t.id);
        return;
      }
      if ((e.key === 'Enter' || e.key === ' ') && t.permissions.canView) {
        e.preventDefault();
        p.onOpen(t.id);
        return;
      }
      if (e.key === 'Delete' && !e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey && t.permissions.canDelete && !p.isOffline) {
        e.preventDefault();
        p.onDelete(t);
        return;
      }
      const anchor = contextMenuKeyboardAnchor(e);
      if (anchor) setContextMenu({ task: t, ...anchor });
    },
    onContextMenu: (e: React.MouseEvent<HTMLElement>) => {
      e.preventDefault();
      e.stopPropagation();
      setContextMenu({ task: t, x: e.clientX, y: e.clientY });
    },
    onTouchStart: (e: React.TouchEvent<HTMLElement>) => {
      clearTouchTimer();
      longPressOpened.current = false;
      if (e.touches.length !== 1 ||
        (e.target instanceof Element && e.target.closest('button, input, select, textarea, a'))) return;
      const { clientX: x, clientY: y } = e.touches[0]!;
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
  const pinItem = usePinItem();
  const menuItems = (t: TaskSummaryRecord): MenuItem[] => [
    { id: 'open', label: 'Open', disabled: !t.permissions.canView, onSelect: () => p.onOpen(t.id) },
    ...(['completed', 'open'] as const).filter((next) => (next === 'open') === (t.status === 'completed') && t.permissions.allowedStatuses.includes(next)).map((next) => ({
      id: 'done', label: next === 'completed' ? 'Mark as done' : 'Mark as not done', icon: <CheckIcon size={14} />, onSelect: () => p.onStatusChange(t, next)
    })),
    { id: 'select', label: p.chosen.includes(t.id) ? 'Deselect' : 'Select', onSelect: () => p.onToggle(t.id) },
    ...(t.lifecycle === 'trashed' || !t.permissions.canView ? [] : pinItem({ kind: 'task', id: t.id, projectId: t.projectId ?? null, label: t.title })),
    ...(p.onAddToBoard && !p.isOffline ? [{ id: 'board', label: 'Add to Board', onSelect: () => p.onAddToBoard!(t) }] : []),
    ...(t.permissions.canDelete ? [{ id: 'delete', label: 'Delete Task', danger: true, deleteShortcut: true, icon: <DeleteIcon size={14} />, disabled: p.isOffline, testId: `task-context-delete-${t.id}`, onSelect: () => p.onDelete(t) }] : [])
  ];
  const stop = { onClick: (e: React.SyntheticEvent) => e.stopPropagation() };
  const heads = (['status', 'project', 'assignee', 'due', 'priority'] as const).filter((c) => p.columns[c]);
  const width = { status: '140px', project: '16%', assignee: '18%', due: '130px', priority: '96px' };

  return (
    <>
      {p.stacked ? (
        <div {...keys} data-testid="task-list">
          {p.groups.map((group) => (
            <section key={group.key} aria-label={group.label} data-testid="task-group" {...p.dropOn(group.key)}>
              {p.showLabels ? (
                <h3 style={{ margin: '14px 0 6px', fontSize: '13px', fontWeight: 600 }}>
                  {group.label} <span style={{ color: 'var(--cw-text-secondary)', fontWeight: 400 }}>{group.tasks.length}</span>
                </h3>
              ) : null}
              {group.tasks.length === 0 ? <p className="cw-menu-note">Drop here</p> : null}
              <div role="listbox" aria-multiselectable="true" aria-label={group.label} className="cw-person-list">
                {group.tasks.map((t) => (
                  <div key={t.id} role="option" {...rowProps(t)} style={{ display: 'flex', gap: 'var(--cw-space-2)', padding: '10px 12px', fontSize: '13px' }}>
                    <DoneCheck task={t} onChange={(s) => p.onStatusChange(t, s)} />
                    <div style={{ minWidth: 0, display: 'flex', flexDirection: 'column', gap: '6px' }}>
                      <div style={{ fontWeight: 500, fontSize: '14px' }}>{title(t)}</div>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 10px', alignItems: 'center' }}>
                        {p.columns.status ? <span {...stop}>{status(t)}</span> : null}
                        {p.columns.project && t.projectName ? <span>{t.projectName}</span> : null}
                        {p.columns.assignee ? <span>{assigneeSummary(t, p.me)}</span> : null}
                        {p.columns.due ? due(t) : null}
                        {p.columns.priority && t.priority !== 'none' ? <span style={PRIORITY_STYLE[t.priority]}>{TASK_PRIORITY_LABELS[t.priority]}</span> : null}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>
      ) : (
        <div {...keys} data-testid="task-list">
          <table className="cw-list-table" role="grid" aria-multiselectable="true" aria-label="Tasks">
            <thead>
              <tr>
                <th style={{ width: '40px' }}><span className="cw-sr-only">Done</span></th>
                <th>Task title</th>
                {heads.map((c) => <th key={c} style={{ width: width[c] }}>{{ status: 'Status', project: 'Project', assignee: 'Assignee', due: 'Due', priority: 'Priority' }[c]}</th>)}
              </tr>
            </thead>
            {p.groups.map((group) => (
              <tbody key={group.key} data-testid="task-group" aria-label={group.label} {...p.dropOn(group.key)}>
                {p.showLabels ? (
                  <tr className="cw-list-group"><th colSpan={heads.length + 2} scope="rowgroup">{group.label} <span>{group.tasks.length}</span></th></tr>
                ) : null}
                {group.tasks.length === 0 ? <tr><td colSpan={heads.length + 2} className="cw-menu-note">Drop here</td></tr> : null}
                {group.tasks.map((t) => (
                  <tr key={t.id} {...rowProps(t)}>
                    <td><DoneCheck task={t} onChange={(s) => p.onStatusChange(t, s)} /></td>
                    <td style={{ fontWeight: 500 }}>{title(t)}</td>
                    {heads.map((c) => (
                      <td key={c}>
                        {c === 'status' ? <span {...stop}>{status(t)}</span>
                          : c === 'project' ? t.projectName
                            : c === 'assignee' ? assigneeSummary(t, p.me)
                              : c === 'due' ? due(t)
                                : <span style={PRIORITY_STYLE[t.priority]}>{TASK_PRIORITY_LABELS[t.priority]}</span>}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            ))}
          </table>
        </div>
      )}
      <ContextMenu
        open={Boolean(menuTask)}
        x={contextMenu?.x ?? 0}
        y={contextMenu?.y ?? 0}
        ariaLabel={menuTask ? `Task context actions for ${menuTask.title}` : 'Task context menu'}
        onClose={() => setContextMenu(null)}
        items={menuTask ? menuItems(menuTask) : []}
      />
    </>
  );
};

const TrashedTasks: React.FC<{
  tasks: TaskSummaryRecord[];
  todayIso: string;
  isOffline: boolean;
  onRestore: (taskId: string) => void;
}> = ({ tasks, todayIso, isOffline, onRestore }) => (
  <section aria-label="Trash">
    {tasks.length === 0 ? (
      <ContextualState kind="empty" title="Trash is empty" message="Deleted Tasks stay here for 30 days. You can restore them until then." />
    ) : (
      <ul className="cw-person-list">
        {tasks.map((t) => (
          <li key={t.id} className="cw-person-row">
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontWeight: 500, overflowWrap: 'anywhere' }}>{t.title}</div>
              {t.trashedAt ? (
                <div style={{ color: 'var(--cw-text-secondary)', fontSize: '12px' }}>
                  Deleted {formatTaskDate(localDay(t.trashedAt), todayIso)} · kept until{' '}
                  {formatTaskDate(localDay(t.trashedAt, TRASH_RETENTION_DAYS), todayIso)}
                </div>
              ) : null}
            </div>
            {t.permissions.canRestore ? (
              <Button size="row" disabled={isOffline} onClick={() => onRestore(t.id)}>
                Restore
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
          <Button disabled={disabled} onClick={() => onResolve('local')}>
            Use mine
          </Button>
          <Button disabled={disabled} onClick={() => onResolve('authoritative')}>
            Keep current
          </Button>
        </div>
      </Notice>
    </div>
  );
};

const emptyTask = (scope: 'my_work' | 'project', projectId?: string): TaskCreateInput => ({
  idempotencyKey: crypto.randomUUID(),
  title: '',
  status: 'open',
  priority: 'none',
  projectId: scope === 'project' ? (projectId ?? null) : null,
  assigneeMembershipIds: [],
  assigneeTeamIds: [],
  startDate: null,
  dueDate: null,
  description: ''
});

/** Also used by Chat, so a Task made from a message goes through the same review form. */
export const CreatePanel: React.FC<{
  scope: 'my_work' | 'project';
  projectId?: string;
  projectName?: string;
  members: TaskMemberOption[];
  teams: TaskTeamOption[];
  projects: TaskProjectOption[];
  onCancel: () => void;
  /** With `another` the panel stays open for the next Task. */
  onCreate: (input: TaskCreateInput, another: boolean) => Promise<void>;
  initial?: Partial<Pick<TaskCreateInput, 'title' | 'description' | 'projectId' | 'assigneeMembershipIds'>>;
  /** One Task comes from this form, so it does not offer the next one. */
  single?: boolean;
}> = ({ scope, projectId, projectName, members, teams, projects, onCancel, onCreate, initial, single }) => {
  const [form, setForm] = useState<TaskCreateInput>(() => ({ ...emptyTask(scope, projectId), ...initial }));
  const [more, setMore] = useState(Boolean(initial?.description));
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const formId = useId();
  const titleField = useRef<InputRef>(null);
  const set = (patch: Partial<TaskCreateInput>) => setForm((prev) => ({ ...prev, ...patch }));

  const submit = async (another: boolean) => {
    if (saving) return;
    if (!form.title.trim()) {
      setError('Title is required.');
      titleField.current?.focus();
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
      await onCreate({ ...form, title: form.title.trim() }, another);
      // My Work lists what a person is part of, so an unassigned Project Task would seem to be lost.
      const elsewhere = scope === 'my_work' && !single && form.projectId && !form.assigneeMembershipIds.length && !form.assigneeTeamIds.length;
      if (another || elsewhere) showToast(`“${form.title.trim()}” created${elsewhere ? '. It is in the Project’s Tasks, because nobody is assigned.' : ''}`);
      if (!another) return;
      // The Project, people and Due date usually repeat. The words belong to one Task.
      setForm((prev) => ({ ...prev, idempotencyKey: crypto.randomUUID(), title: '', description: '' }));
      setSaving(false);
      titleField.current?.focus();
    } catch (err) {
      // Everything typed stays, and the same key makes a retry safe.
      setError(errorText(err, 'The Task could not be created'));
      setSaving(false);
    }
  };

  return (
    <SidePanel title="New Task" testId="new-task-panel" onClose={onCancel} dirty={Boolean(form.title.trim() || form.description.trim())}
      footer={(
        <>
          {single ? null : <Button disabled={saving} onClick={() => void submit(true)}>Create and add another</Button>}
          <Button variant="primary" type="submit" form={formId} disabled={saving}>{saving ? 'Creating…' : 'Create'}</Button>
        </>
      )}>
      <form id={formId} aria-label="New Task" noValidate onSubmit={(e) => { e.preventDefault(); void submit(false); }} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-3)' }}>
        {error ? <Notice kind="error">{error}</Notice> : null}
        <Field label="Title *">
          <Input ref={titleField} autoFocus required maxLength={300} value={form.title} onChange={(e) => set({ title: e.target.value })} style={fieldStyle} />
        </Field>
        <Field label="Project">
          {scope === 'project' ? (
            <Input readOnly value={projectName ?? ''} style={fieldStyle} />
          ) : (
            <Select showSearch optionFilterProp="label" value={form.projectId ?? ''} onChange={(value: string) => set({ projectId: value || null })} style={fieldStyle}
              options={[{ value: '', label: 'No Project' }, ...projects.filter((p) => p.canEdit).map((p) => ({ value: p.projectId, label: p.name }))]} />
          )}
        </Field>
        <Field label="Assignee">
          <AssigneePicker members={members} teams={teams} memberIds={form.assigneeMembershipIds} teamIds={form.assigneeTeamIds}
            onChange={(next) => set({ assigneeMembershipIds: next.memberIds, assigneeTeamIds: next.teamIds })} />
        </Field>
        <Field label="Due"><DateInput value={form.dueDate} onChange={(dueDate) => set({ dueDate })} /></Field>
        <div>
          <Button variant="ghost" aria-expanded={more} onClick={() => setMore(!more)}>{more ? 'Fewer fields' : 'More fields'}</Button>
        </div>
        {more ? (
          <>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
              <Field label="Status">
                <Select value={form.status} onChange={(value: string) => set({ status: value as TaskStatus })} style={fieldStyle}
                  options={TASK_STATUS_ORDER.map((s) => ({ value: s, label: TASK_STATUS_LABELS[s] }))} />
              </Field>
              <Field label="Priority"><PrioritySelect value={form.priority} onChange={(priority) => set({ priority })} /></Field>
            </div>
            <Field label="Start"><DateInput value={form.startDate} onChange={(startDate) => set({ startDate })} /></Field>
            <Field label="Description">
              <Input.TextArea rows={4} maxLength={10000} value={form.description} onChange={(e) => set({ description: e.target.value })} style={{ ...fieldStyle, resize: 'vertical' }} />
            </Field>
          </>
        ) : null}
      </form>
    </SidePanel>
  );
};
