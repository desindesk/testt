import { linkTo } from '@cwos/ui';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  defaultTaskView,
  EMPTY_TASK_FILTERS,
  OrganisationLifecycle,
  TaskSavedFilters,
  TaskScalarPatch,
  TaskSummaryRecord,
  TaskViewPreferences,
  applyLocalTaskPatch,
  evaluateTaskPermissions,
  isMyWorkTask
} from '@cwos/domain';
import {
  Notice,
  TaskConflictItem,
  TaskCreateInput,
  TaskDetailsPayload,
  TaskFieldPatch,
  TaskMemberOption,
  TaskProjectOption,
  TaskTeamOption,
  TasksWorkspace
} from '@cwos/ui';
import { ApiClientError, webApiClient } from '../api/client';
import { getBrowserDeviceId, markBrowserConflictResolved } from '../offline/indexedDbStore';
import { TaskLocalStore } from './taskLocalStore';

export interface TasksDestinationProps {
  scope: 'my_work' | 'project';
  project?: { id: string; name: string; canEdit: boolean };
  projects: TaskProjectOption[];
  viewer: { accountId: string; membershipId: string; orgId: string; displayName: string };
  orgLifecycle: OrganisationLifecycle;
  isOffline: boolean;
  store: TaskLocalStore;
  /** Pushes queued edits and refreshes the device cache. */
  onSync: () => Promise<void>;
  /** The open Task, from the address. */
  openTaskId: string | null;
  onOpenTask: (taskId: string | null) => void;
  /** Goes up when access may have changed, so the list is read again. */
  accessVersion: number;
  /** The Dashboard number the person chose. */
  drillDown?: { metric?: string; assigneeId?: string } | null;
  onDrillDownEnd?: () => void;
  onAddToBoard?: (task: { id: string; title: string; projectId: string | null }) => void;
}

/** The service could not be reached, as opposed to the service refusing the request. */
const isConnectionFailure = (err: unknown) =>
  !(err instanceof ApiClientError) || [502, 503, 504].includes(err.statusCode);

const isUnavailable = (err: unknown) => err instanceof ApiClientError && [403, 404].includes(err.statusCode);

const offlineDetails = (task: TaskSummaryRecord): TaskDetailsPayload => ({
  task,
  commentThreads: [],
  reminders: [],
  reassignmentRequests: []
});

export const TasksDestination: React.FC<TasksDestinationProps> = ({
  scope,
  project,
  projects,
  viewer,
  orgLifecycle,
  isOffline,
  store,
  onSync,
  openTaskId,
  onOpenTask,
  accessVersion,
  drillDown = null,
  onDrillDownEnd,
  onAddToBoard
}) => {
  // Arriving from a Dashboard number shows exactly those Tasks. The person's own saved filters stay as they are.
  const drillFilters = useMemo<TaskSavedFilters | null>(() => {
    if (!drillDown) return null;
    const active: TaskSavedFilters = { ...EMPTY_TASK_FILTERS, statuses: ['open', 'in_progress'] };
    if (drillDown.assigneeId) return { ...active, assigneeIds: [drillDown.assigneeId] };
    if (drillDown.metric === 'overdue' || drillDown.metric === 'due_this_week' || drillDown.metric === 'due_today') return { ...active, due: drillDown.metric };
    if (drillDown.metric === 'unassigned') return { ...active, assigneeIds: ['__unassigned__'] };
    if (drillDown.metric === 'high_priority') return { ...active, priorities: ['high'] };
    return active;
  }, [drillDown]);
  const projectId = scope === 'project' ? project!.id : null;
  const { accountId, membershipId, orgId } = viewer;
  const prefsKey = `cwos_task_view_v1:${accountId}:${orgId}:${scope}`;

  const [tasks, setTasks] = useState<TaskSummaryRecord[]>([]);
  const [trashed, setTrashed] = useState<TaskSummaryRecord[]>([]);
  const [pending, setPending] = useState<ReadonlySet<string>>(new Set());
  const [conflicts, setConflicts] = useState<TaskConflictItem[]>([]);
  const [details, setDetails] = useState<TaskDetailsPayload | null>(null);
  const [loadState, setLoadState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [members, setMembers] = useState<TaskMemberOption[]>([{ membershipId, displayName: viewer.displayName }]);
  const [teams, setTeams] = useState<TaskTeamOption[]>([]);
  const [prefs, setPrefs] = useState<TaskViewPreferences>(() => {
    try {
      const saved = localStorage.getItem(prefsKey);
      if (saved) return { ...defaultTaskView(scope), ...(JSON.parse(saved) as TaskViewPreferences) };
    } catch {
      // The saved view is a convenience; defaults always work.
    }
    return defaultTaskView(scope);
  });
  const [unavailable, setUnavailable] = useState(false);
  const closeTask = useRef(onOpenTask);
  closeTask.current = onOpenTask;
  const loadSequence = useRef(0);
  const selectedId = useRef<string | null>(null);

  const inScope = useCallback(
    (t: TaskSummaryRecord) =>
      t.lifecycle === 'active' &&
      (projectId ? t.projectId === projectId : isMyWorkTask(t, { accountId, membershipId })),
    [projectId, accountId, membershipId]
  );

  const showLocal = useCallback(
    async (sequence: number) => {
      const local = await store.list();
      if (sequence !== loadSequence.current) return;
      const readOnly = orgLifecycle !== 'active';
      setTasks(
        local
          .map((l) => l.task)
          .filter(inScope)
          .map((t) => (readOnly ? { ...t, permissions: { ...t.permissions, ...READ_ONLY } } : t))
      );
      setPending(new Set(local.filter((l) => l.pending).map((l) => l.task.id)));
      setLoadState('ready');
    },
    [store, inScope, orgLifecycle]
  );

  const reload = useCallback(async () => {
    const sequence = ++loadSequence.current;
    try {
      if (isOffline) {
        await showLocal(sequence);
        return;
      }
      if ((await store.list().catch(() => [])).some((l) => l.pending)) await onSync();
      const [list, open] = await Promise.all([
        projectId ? webApiClient.listProjectTasks(projectId) : webApiClient.listMyWorkTasks(),
        webApiClient.listSyncConflicts()
      ]);
      if (sequence !== loadSequence.current) return;
      setTasks(list.tasks);
      setConflicts(
        open.conflicts
          .filter((c) => c.recordKind === 'task')
          .map((c) => ({
            conflictId: c.conflictId,
            taskId: c.recordId,
            authoritative: c.authoritativeSnapshot,
            local: c.localSnapshot
          }))
      );
      setLoadState('ready');
      await store.cache(list.tasks).catch(() => undefined);
      const local = await store.list().catch(() => []);
      if (sequence === loadSequence.current) {
        setPending(new Set(local.filter((l) => l.pending).map((l) => l.task.id)));
      }
    } catch (err) {
      if (sequence !== loadSequence.current) return;
      if (isUnavailable(err)) {
        setTasks([]);
        setLoadState('error');
        return;
      }
      await showLocal(sequence).catch(() => setLoadState('error'));
    }
  }, [isOffline, onSync, projectId, showLocal, store]);

  const select = useCallback(
    async (taskId: string | null) => {
      selectedId.current = taskId;
      if (!taskId) {
        setDetails(null);
        return;
      }
      try {
        if (isOffline) throw new TypeError('offline');
        const loaded = await webApiClient.getTaskDetails(taskId).catch(async (err: unknown) => {
          // One that is still on its way from this device is not known there yet. It is sent first and asked for once more.
          if (!isUnavailable(err) || !(await store.list().catch(() => [])).some((l) => l.task.id === taskId && l.pending)) throw err;
          await onSync();
          return webApiClient.getTaskDetails(taskId);
        });
        if (selectedId.current === taskId) setDetails(loaded);
      } catch (err) {
        if (isConnectionFailure(err)) {
          const local = (await store.list().catch(() => [])).find((l) => l.task.id === taskId);
          if (local && selectedId.current === taskId) {
            setDetails(offlineDetails(local.task));
            return;
          }
        }
        if (selectedId.current === taskId) {
          selectedId.current = null;
          setDetails(null);
        }
        if (isUnavailable(err)) {
          await store.remove(taskId).catch(() => undefined);
          setTasks((prev) => prev.filter((t) => t.id !== taskId));
          throw new Error('This Task is unavailable or you no longer have access.', { cause: err });
        }
        throw err;
      }
    },
    [isOffline, onSync, store]
  );

  const refreshOpen = useCallback(async () => {
    await reload();
    if (selectedId.current) await select(selectedId.current).catch(() => undefined);
  }, [reload, select]);

  useEffect(() => {
    void refreshOpen();
    const onFocus = () => void refreshOpen();
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [refreshOpen, accessVersion]);

  useEffect(() => {
    if (isOffline) return;
    let refreshing = false;
    const timer = window.setInterval(() => {
      if (refreshing || document.visibilityState !== 'visible') return;
      refreshing = true;
      // Refresh the list without replacing the detail panel while someone is typing.
      void reload().finally(() => { refreshing = false; });
    }, 10000);
    return () => window.clearInterval(timer);
  }, [isOffline, reload]);

  useEffect(() => {
    if (isOffline) return;
    let current = true;
    void webApiClient
      .getTaskViewPreferences(scope)
      .then((remote) => current && setPrefs(remote))
      .catch(() => undefined);
    void Promise.all([webApiClient.listActiveMembers(), webApiClient.listTeams({})])
      .then(([m, t]) => {
        if (!current) return;
        setMembers(m.members.map((x) => ({ membershipId: x.membershipId, displayName: x.displayName })));
        setTeams(t.teams.map((x) => ({ teamId: x.teamId, name: x.name })));
      })
      .catch(() => undefined);
    return () => {
      current = false;
    };
  }, [isOffline, scope]);

  useEffect(() => {
    if (openTaskId) setUnavailable(false);
    void select(openTaskId).catch(() => {
      setUnavailable(true);
      closeTask.current(null);
    });
  }, [openTaskId, select]);

  const showSaved = (task: TaskSummaryRecord, isPending: boolean) => {
    loadSequence.current += 1; // an older list response must not undo what was just saved
    setTasks((prev) => {
      const rest = prev.filter((t) => t.id !== task.id);
      return inScope(task) ? [...rest, task] : rest;
    });
    setDetails((prev) => (prev?.task.id === task.id ? { ...prev, task } : prev));
    setPending((prev) => {
      const next = new Set(prev);
      if (isPending) next.add(task.id);
      else next.delete(task.id);
      return next;
    });
  };

  const createTask = async (input: TaskCreateInput): Promise<TaskSummaryRecord> => {
    if (!isOffline) {
      try {
        const { task } = await webApiClient.createTask({ ...input });
        showSaved(task, false);
        await store.cache([task]).catch(() => undefined);
        return task;
      } catch (err) {
        // The request may have landed; the shared key makes the queued create converge on the same Task.
        if (!isConnectionFailure(err)) throw err;
      }
    }
    const target = projects.find((p) => p.projectId === input.projectId);
    const directAssignees = members
      .filter((m) => input.assigneeMembershipIds.includes(m.membershipId))
      .map((m) => ({ ...m, accountId: m.membershipId === membershipId ? accountId : '' }));
    const assignedTeams = teams
      .filter((t) => input.assigneeTeamIds.includes(t.teamId))
      .map((t) => ({ teamId: t.teamId, teamName: t.name }));
    const { idempotencyKey, assigneeMembershipIds, assigneeTeamIds, ...fields } = input;
    const task: TaskSummaryRecord = {
      ...fields,
      id: idempotencyKey,
      projectName: target?.name ?? null,
      isPrivate: !input.projectId && directAssignees.length + assignedTeams.length === 0,
      ownerAccountId: accountId,
      lifecycle: 'active',
      trashedAt: null,
      rowRevision: 1,
      fieldRevisions: { title: 1, description: 1, status: 1, priority: 1, startDate: 1, dueDate: 1 },
      updatedAt: new Date().toISOString(),
      directAssignees,
      assignedTeams,
      effectiveAssignees: directAssignees.map((m) => ({ ...m, viaDirect: true, viaTeamIds: [] })),
      historicalAssigneeNames: [],
      isFollowing: true,
      permissions: evaluateTaskPermissions({
        orgLifecycle,
        actorAccountId: accountId,
        taskOwnerAccountId: accountId,
        taskProjectId: input.projectId,
        projectAccess: input.projectId ? 'edit' : 'none',
        isEffectiveAssignee: assigneeMembershipIds.includes(membershipId),
        projectLifecycle: 'active'
      })
    };
    await store.save({
      task,
      operationType: 'task_create',
      payload: { ...fields, assigneeMembershipIds, assigneeTeamIds }
    });
    showSaved(task, true);
    return task;
  };

  const updateTask = async (task: TaskSummaryRecord, patch: TaskFieldPatch): Promise<TaskSummaryRecord | null> => {
    const needsConnection =
      patch.projectId !== undefined ||
      patch.assigneeMembershipIds !== undefined ||
      patch.assigneeTeamIds !== undefined;
    // A Task with queued edits keeps its order by going through the same queue.
    const queued = (await store.list().catch(() => [])).find((l) => l.task.id === task.id && l.pending);
    if (!isOffline && !queued) {
      try {
        const res = await webApiClient.updateTask(task.id, {
          ...patch,
          expectedRevision: task.rowRevision,
          baseFieldRevisions: task.fieldRevisions
        });
        if (!res.task) {
          await store.remove(task.id).catch(() => undefined);
          setTasks((prev) => prev.filter((t) => t.id !== task.id));
          return null;
        }
        showSaved(res.task, false);
        await store.cache([res.task]).catch(() => undefined);
        return res.task;
      } catch (err) {
        if (!isConnectionFailure(err)) {
          // Show the latest version beside the unsaved edit, which its field still holds.
          if (err instanceof ApiClientError && [403, 404, 409].includes(err.statusCode)) void refreshOpen();
          throw err;
        }
        if (needsConnection) throw new Error('Connect to change the Project or Assignee.', { cause: err });
      }
    }
    if (needsConnection) throw new Error('Connect to change the Project or Assignee.');
    const local = applyLocalTaskPatch(queued?.task ?? task, patch as TaskScalarPatch, new Date().toISOString());
    if (Object.keys(local.payload).length === 0) return local.task;
    await store.save({
      task: local.task,
      operationType: 'task_update',
      payload: local.payload,
      baseFieldRevisions: local.baseFieldRevisions
    });
    showSaved(local.task, true);
    if (!isOffline) void refreshOpen();
    return local.task;
  };

  const thenRefreshDetail =
    <A extends [string, ...unknown[]]>(action: (...args: A) => Promise<unknown>) =>
    async (...args: A) => {
      await action(...args);
      if (selectedId.current === args[0]) await select(args[0]);
    };

  const writable = orgLifecycle === 'active';
  return (
    <>
      {unavailable ? (
        <Notice kind="info" onDismiss={() => setUnavailable(false)}>
          This Task is unavailable or you no longer have access.
        </Notice>
      ) : null}
      <TasksWorkspace
        scope={scope}
        currentProjectId={project?.id}
        currentProjectName={project?.name}
        canCreateTask={writable && (scope === 'my_work' || project!.canEdit)}
        isOffline={isOffline}
        currentAccountId={accountId}
        currentMembershipId={membershipId}
        loadState={loadState}
        onReload={reload}
        tasks={tasks}
        trashedTasks={trashed}
        pendingTaskIds={pending}
        conflicts={conflicts}
        details={details}
        preferences={drillFilters ? { ...prefs, filters: drillFilters, ...(drillDown?.metric === 'by_assignee' ? { groupBy: 'assignee' as const } : {}) } : prefs}
        members={members}
        teams={teams}
        projects={projects}
        onSelectTask={async (taskId) => onOpenTask(taskId)}
        onUpdateTasks={async (changes) => {
          const { results } = await webApiClient.updateTasks(changes.map(({ task, patch }) => ({ taskId: task.id, ...patch, expectedRevision: task.rowRevision, baseFieldRevisions: task.fieldRevisions })));
          await refreshOpen();
          return results;
        }}
        onCreateTask={createTask}
        onUpdateTask={updateTask}
        onTrashTask={async (taskId) => {
          const target = tasks.find((t) => t.id === taskId) ?? (details?.task.id === taskId ? details.task : null);
          if (target && !target.permissions.canDelete) return;
          await webApiClient.trashTask(taskId);
          if (selectedId.current === taskId) onOpenTask(null);
          await store.remove(taskId).catch(() => undefined);
          await reload();
        }}
        onLoadTrashed={async () => {
          const res = projectId
            ? await webApiClient.listProjectTasks(projectId, true)
            : await webApiClient.listMyWorkTasks(true);
          setTrashed(res.tasks);
        }}
        onRestoreTask={async (taskId) => {
          await webApiClient.restoreTask(taskId);
          setTrashed((prev) => prev.filter((t) => t.id !== taskId));
          await reload();
        }}
        onResolveConflict={async (conflictId, keep) => {
          const res = await webApiClient.resolveSyncConflict(conflictId, {
            resolution: keep === 'local' ? 'apply_local' : 'keep_authoritative',
            newOpId: crypto.randomUUID(),
            deviceId: getBrowserDeviceId()
          });
          if (!res.resolved) {
            throw new Error(res.result?.rejectionReason ?? 'Your version can no longer be applied.');
          }
          await markBrowserConflictResolved(conflictId).catch(() => undefined);
          await onSync();
          await refreshOpen();
        }}
        onAddToBoard={onAddToBoard}
        onUpdatePreferences={async (patch) => {
          if (drillFilters && patch.filters) {
            onDrillDownEnd?.();
            // Clearing returns to the person's own view instead of erasing it.
            if (JSON.stringify(patch.filters) === JSON.stringify(EMPTY_TASK_FILTERS)) return;
          }
          const next = { ...prefs, ...patch };
          setPrefs(next);
          try {
            localStorage.setItem(prefsKey, JSON.stringify(next));
          } catch {
            // Still applied for this visit.
          }
          if (!isOffline) await webApiClient.updateTaskViewPreferences({ scope, ...patch });
        }}
        onAddComment={thenRefreshDetail((id, input) => webApiClient.addTaskComment(id, { ...input }))}
        onUpdateComment={thenRefreshDetail(webApiClient.updateTaskComment)}
        onDeleteComment={thenRefreshDetail(webApiClient.deleteTaskComment)}
        onToggleFollow={async (id, isFollowing) => {
          await webApiClient.setTaskFollowing(id, isFollowing);
          await refreshOpen();
        }}
        onRequestReassignment={thenRefreshDetail(webApiClient.requestTaskReassignment)}
        onAddReminder={thenRefreshDetail((id, input) => webApiClient.addTaskReminder(id, { ...input }))}
        onDismissReminder={thenRefreshDetail(webApiClient.dismissTaskReminder)}
        onLoadMentionable={webApiClient.listTaskMentionable}
        onCopyLink={(id) => navigator.clipboard.writeText(linkTo(`/my-work/tasks/${id}`))}
      />
    </>
  );
};

const READ_ONLY = {
  canEditCoreFields: false,
  canEditAssignees: false,
  canEditProject: false,
  canProgressStatus: false,
  canCancel: false,
  canDelete: false,
  canRestore: false,
  canComment: false,
  canFollow: false,
  canRequestReassignment: false,
  canManageReminders: false,
  allowedStatuses: []
};
