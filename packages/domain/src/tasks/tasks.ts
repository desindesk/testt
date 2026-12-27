import { getEndOfCurrentWeekIso } from '../dashboard/project-dashboard';
import { OrganisationLifecycle, ProjectAccessLevel } from '../types';

export type TaskProjectAccess = ProjectAccessLevel | 'none';

/**
 * Phase 12 — Tasks Domain Rules (Single Task Identity, Permissions, Grouping/Sorting, Comments, Notifications)
 * Authority: Product §§16, 20, 22-24; UX §§14.1, 20C, 24; Tech §§4.2, 5.3, 20-23, 25, 33-36, 38
 */

export type TaskStatus = 'open' | 'in_progress' | 'completed' | 'cancelled';
export type TaskPriority = 'none' | 'low' | 'medium' | 'high';
export type TaskLifecycle = 'active' | 'archived' | 'trashed';

export type TaskGroupBy = 'due' | 'status' | 'project' | 'assignee' | 'priority' | 'none';
export type TaskSortBy = 'due_date' | 'priority' | 'updated_at' | 'title';
export type TaskDueFilter = 'all' | 'overdue' | 'due_today' | 'due_this_week' | 'upcoming' | 'no_due';

export const TASK_STATUS_LABELS: Record<TaskStatus, string> = {
  open: 'Not Started',
  in_progress: 'In Progress',
  completed: 'Done',
  cancelled: 'Cancelled'
};

export const TASK_PRIORITY_LABELS: Record<TaskPriority, string> = {
  none: 'No Priority',
  low: 'Low',
  medium: 'Medium',
  high: 'High'
};

export const TASK_PRIORITY_RANK: Record<TaskPriority, number> = {
  high: 0,
  medium: 1,
  low: 2,
  none: 3
};

export function normalizeTaskPriority(raw: string | null | undefined): TaskPriority {
  if (raw === 'high' || raw === 'urgent') return 'high';
  if (raw === 'medium') return 'medium';
  if (raw === 'low') return 'low';
  return 'none';
}

export interface TaskAssigneeMember {
  membershipId: string;
  accountId: string;
  displayName: string;
  viaDirect: boolean;
  viaTeamIds: string[];
}

export interface TaskAssigneeTeam {
  teamId: string;
  teamName: string;
}

export interface TaskSummaryRecord {
  id: string;
  title: string;
  status: TaskStatus;
  priority: TaskPriority;
  description: string;
  projectId: string | null;
  projectName: string | null;
  startDate: string | null;
  dueDate: string | null;
  isPrivate: boolean;
  ownerAccountId: string;
  lifecycle: TaskLifecycle;
  trashedAt: string | null;
  rowRevision: number;
  /** Per-field revisions used for field-level optimistic concurrency (Tech §35.5). */
  fieldRevisions: Record<string, number>;
  updatedAt: string;
  directAssignees: Array<{ membershipId: string; accountId: string; displayName: string }>;
  assignedTeams: TaskAssigneeTeam[];
  effectiveAssignees: TaskAssigneeMember[];
  /**
   * Names kept only for attribution on Done/Cancelled Tasks (departed Members, archived Teams).
   * They carry no responsibility and never come back when the Task reopens (Product §6.1.2).
   */
  historicalAssigneeNames: string[];
  isFollowing: boolean;
  permissions: TaskPermissionMatrix;
}

export interface TaskPermissionMatrix {
  canView: boolean;
  canSeeProjectRelationship: boolean;
  canEditCoreFields: boolean;
  canEditAssignees: boolean;
  canEditProject: boolean;
  canProgressStatus: boolean;
  canCancel: boolean;
  canDelete: boolean;
  canRestore: boolean;
  canComment: boolean;
  canFollow: boolean;
  canRequestReassignment: boolean;
  canManageReminders: boolean;
  allowedStatuses: TaskStatus[];
}

export interface TaskCommentRecord {
  id: string;
  taskId: string;
  parentCommentId: string | null;
  authorAccountId: string;
  authorMembershipId: string;
  authorDisplayName: string;
  body: string;
  mentionMembershipIds: string[];
  mentionTeamIds: string[];
  deletedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface TaskCommentThread {
  root: TaskCommentRecord;
  replies: TaskCommentRecord[];
}

export interface TaskSavedFilters {
  /** Membership ids, Team ids, or `__unassigned__`. */
  assigneeIds: string[];
  /** Project ids or `__standalone__`; ignored in Project Tasks. */
  projectIds: string[];
  priorities: TaskPriority[];
  due: TaskDueFilter;
  statuses: TaskStatus[];
}

export const EMPTY_TASK_FILTERS: TaskSavedFilters = {
  assigneeIds: [],
  projectIds: [],
  priorities: [],
  due: 'all',
  statuses: []
};

export interface TaskViewPreferences {
  groupBy: TaskGroupBy;
  sortBy: TaskSortBy;
  showCompleted: boolean;
  visibleColumns: {
    status: boolean;
    project: boolean;
    assignee: boolean;
    due: boolean;
    priority: boolean;
  };
  filters: TaskSavedFilters;
}

export const DEFAULT_TASK_VIEW_PREFERENCES: TaskViewPreferences = {
  groupBy: 'status',
  sortBy: 'due_date',
  showCompleted: false,
  visibleColumns: {
    status: true,
    project: true,
    assignee: true,
    due: true,
    priority: true
  },
  filters: EMPTY_TASK_FILTERS
};

/** A person's own Tasks start by day, because the question there is what to do today. A Project starts by Status. */
export const defaultTaskView = (scope: 'my_work' | 'project'): TaskViewPreferences =>
  scope === 'my_work' ? { ...DEFAULT_TASK_VIEW_PREFERENCES, groupBy: 'due' } : DEFAULT_TASK_VIEW_PREFERENCES;

function isCalendarDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

/** Task dates are date-only and compared with the viewer's own calendar date (Tech §§23, 28.2). */
export function viewerCalendarDate(now: Date = new Date()): string {
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${month}-${day}`;
}

export function formatTaskDate(dateIso: string, todayIso: string): string {
  const [year, month, day] = dateIso.split('-').map(Number);
  const names = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const base = `${day} ${names[(month ?? 1) - 1]}`;
  return dateIso.slice(0, 4) === todayIso.slice(0, 4) ? base : `${base} ${year}`;
}

/** "Today", "Tomorrow", or the date. */
export function taskDay(dateIso: string, todayIso: string): string {
  const away = (Date.parse(`${dateIso}T00:00:00Z`) - Date.parse(`${todayIso}T00:00:00Z`)) / 86_400_000;
  return away === 0 ? 'Today' : away === 1 ? 'Tomorrow' : formatTaskDate(dateIso, todayIso);
}

function zoneOffsetMs(instantMs: number, timeZone: string): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit'
  }).formatToParts(new Date(instantMs));
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? '0');
  const asUtc = Date.UTC(
    get('year'),
    get('month') - 1,
    get('day'),
    get('hour'),
    get('minute'),
    get('second')
  );
  return asUtc - Math.floor(instantMs / 1000) * 1000;
}

export function isValidTimeZone(timeZone: string): boolean {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone });
    return true;
  } catch {
    return false;
  }
}

/**
 * Resolves a Task-relative reminder to one instant. Task dates carry no clock time, so the wall time
 * and IANA zone are always the ones the person chose (Product §20.2; Tech §25.2). Skipped DST times
 * move forward by the gap; repeated times use the first occurrence.
 */
export function resolveTaskReminderInstant(params: {
  baseDate: string | null;
  offsetDays: number;
  wallTime: string;
  timeZone: string;
}): string | null {
  if (!params.baseDate) return null;
  const wallAsUtc = Date.parse(`${params.baseDate}T${params.wallTime}:00.000Z`);
  if (Number.isNaN(wallAsUtc)) return null;
  const target = wallAsUtc + params.offsetDays * 86_400_000;
  const before = zoneOffsetMs(target - 86_400_000, params.timeZone);
  const after = zoneOffsetMs(target + 86_400_000, params.timeZone);
  for (const offset of [before, after]) {
    const instant = target - offset;
    if (zoneOffsetMs(instant, params.timeZone) === offset) return new Date(instant).toISOString();
  }
  return new Date(target - before).toISOString();
}

/**
 * Validates Start and Due dates (Product §16):
 * - Start may exist without Due and vice versa.
 * - When both exist, Start must be on or before Due (YYYY-MM-DD lexicographical ISO date comparison).
 */
export function validateTaskDates(
  startDate: string | null | undefined,
  dueDate: string | null | undefined
): { valid: boolean; reason?: string } {
  const s = startDate?.trim() || null;
  const d = dueDate?.trim() || null;
  if (s && !isCalendarDate(s)) {
    return { valid: false, reason: 'Start date must be a valid YYYY-MM-DD date' };
  }
  if (d && !isCalendarDate(d)) {
    return { valid: false, reason: 'Due date must be a valid YYYY-MM-DD date' };
  }
  if (s && d && s > d) {
    return { valid: false, reason: 'Start date must be on or before Due date' };
  }
  return { valid: true };
}

/**
 * Overdue is a calculated condition, NEVER a Status (Product §16).
 * Only active (non-trashed, non-Done, non-Cancelled) Tasks with dueDate < todayIso are overdue.
 */
export function isTaskOverdue(
  task: Pick<TaskSummaryRecord, 'status' | 'dueDate' | 'lifecycle'>,
  todayIso: string
): boolean {
  if (task.lifecycle !== 'active') return false;
  if (task.status === 'completed' || task.status === 'cancelled') return false;
  if (!task.dueDate) return false;
  return task.dueDate < todayIso;
}

export function isTaskDueToday(
  task: Pick<TaskSummaryRecord, 'status' | 'dueDate' | 'lifecycle'>,
  todayIso: string
): boolean {
  if (task.lifecycle !== 'active') return false;
  if (task.status === 'completed' || task.status === 'cancelled') return false;
  return task.dueDate === todayIso;
}

/**
 * Project Tasks restrained orientation line (UX §24.1):
 * e.g. "12 active · 3 overdue · 2 due today"
 * Excludes Done, Cancelled, and Trashed tasks.
 */
export function computeProjectTasksOrientation(
  tasks: readonly Pick<TaskSummaryRecord, 'status' | 'dueDate' | 'lifecycle'>[],
  todayIso: string
): { activeCount: number; overdueCount: number; dueTodayCount: number; summaryText: string } {
  let activeCount = 0;
  let overdueCount = 0;
  let dueTodayCount = 0;

  for (const t of tasks) {
    if (t.lifecycle !== 'active') continue;
    if (t.status === 'completed' || t.status === 'cancelled') continue;
    activeCount += 1;
    if (t.dueDate && t.dueDate < todayIso) overdueCount += 1;
    if (t.dueDate && t.dueDate === todayIso) dueTodayCount += 1;
  }

  const parts = [`${activeCount} active`];
  if (overdueCount > 0) parts.push(`${overdueCount} overdue`);
  if (dueTodayCount > 0) parts.push(`${dueTodayCount} due today`);

  return {
    activeCount,
    overdueCount,
    dueTodayCount,
    summaryText: parts.join(' · ')
  };
}

/**
 * Dynamically resolves effective assignees and deduplicates overlapping direct + Team responsibility.
 */
export function resolveEffectiveAssignees(params: {
  directMembers: readonly { membershipId: string; accountId: string; displayName: string }[];
  teamMembers: readonly {
    teamId: string;
    membershipId: string;
    accountId: string;
    displayName: string;
  }[];
}): TaskAssigneeMember[] {
  const byMembership = new Map<string, TaskAssigneeMember>();

  for (const m of params.directMembers) {
    byMembership.set(m.membershipId, {
      membershipId: m.membershipId,
      accountId: m.accountId,
      displayName: m.displayName,
      viaDirect: true,
      viaTeamIds: []
    });
  }

  for (const tm of params.teamMembers) {
    const existing = byMembership.get(tm.membershipId);
    if (existing) {
      if (!existing.viaTeamIds.includes(tm.teamId)) {
        existing.viaTeamIds.push(tm.teamId);
      }
    } else {
      byMembership.set(tm.membershipId, {
        membershipId: tm.membershipId,
        accountId: tm.accountId,
        displayName: tm.displayName,
        viaDirect: false,
        viaTeamIds: [tm.teamId]
      });
    }
  }

  return Array.from(byMembership.values()).sort((a, b) =>
    a.displayName.localeCompare(b.displayName, undefined, { sensitivity: 'base' })
  );
}

/**
 * Authoritative Task Participation & Permission Matrix (Product §§16, 16.2; UX §24.8):
 * - Private standalone Tasks are NEVER disclosed to unrelated Members or Admin/Owner.
 * - Assignment does NOT grant Project access; if assigned user lacks Project access,
 *   canSeeProjectRelationship is false so the UI omits the Project relationship entirely.
 * - Assigned View users can comment, progress Not Started / In Progress / Done (and reopen to In Progress),
 *   follow/unfollow, and Request reassignment — NEVER edit core fields, reassign others, cancel, or delete.
 * - Restricted org blocks all writes/comments while preserving authorised read access.
 */
export function evaluateTaskPermissions(params: TaskPermissionInput): TaskPermissionMatrix {
  const matrix = evaluateActiveTaskPermissions(params);
  if (params.taskLifecycle !== 'trashed') return matrix;

  // Recently deleted is visible only to people who may lawfully manage the Task (UX §20C).
  // Management authority is judged as if the Organisation were active so Restricted stays readable.
  const manager = evaluateActiveTaskPermissions({ ...params, orgLifecycle: 'active' });
  const readOnly = evaluateActiveTaskPermissions({ ...params, orgLifecycle: 'restricted' });
  return {
    ...readOnly,
    canView: manager.canDelete,
    canRestore: matrix.canDelete
  };
}

export interface TaskPermissionInput {
  orgLifecycle: OrganisationLifecycle;
  actorAccountId: string;
  taskOwnerAccountId: string;
  taskProjectId: string | null;
  projectAccess: TaskProjectAccess;
  isEffectiveAssignee: boolean;
  projectLifecycle?: 'active' | 'archived' | 'trashed' | null;
  taskStatus?: TaskStatus;
  taskLifecycle?: TaskLifecycle;
}

function evaluateActiveTaskPermissions(params: TaskPermissionInput): TaskPermissionMatrix {
  const noAccess: TaskPermissionMatrix = {
    canView: false,
    canSeeProjectRelationship: false,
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

  const isStandalone = params.taskProjectId === null;
  const isOwner = params.actorAccountId === params.taskOwnerAccountId;
  const isRestricted = params.orgLifecycle === 'restricted';
  const projectLocked = !isStandalone && params.projectLifecycle === 'archived';
  // Only an Editor cancels a Task, so only an Editor can bring a Cancelled one back.
  const participantMayProgress = params.taskStatus !== 'cancelled';
  const participantStatuses: TaskStatus[] = participantMayProgress
    ? ['open', 'in_progress', 'completed']
    : [];

  // Children of a trashed Project are recovered with the Project, never reached on their own.
  if (!isStandalone && params.projectLifecycle === 'trashed') return noAccess;

  if (isStandalone) {
    if (!isOwner && !params.isEffectiveAssignee) {
      return noAccess;
    }
    if (isRestricted) {
      return { ...noAccess, canView: true };
    }
    if (isOwner) {
      return {
        canView: true,
        canSeeProjectRelationship: false,
        canEditCoreFields: true,
        canEditAssignees: true,
        canEditProject: true,
        canProgressStatus: true,
        canCancel: true,
        canDelete: true,
        canRestore: false,
        canComment: true,
        canFollow: true,
        canRequestReassignment: false,
        canManageReminders: true,
        allowedStatuses: ['open', 'in_progress', 'completed', 'cancelled']
      };
    }
    // Assigned participant on a standalone Task
    return {
      canView: true,
      canSeeProjectRelationship: false,
      canEditCoreFields: false,
      canEditAssignees: false,
      canEditProject: false,
      canProgressStatus: participantMayProgress,
      canCancel: false,
      canDelete: false,
      canRestore: false,
      canComment: true,
      canFollow: true,
      canRequestReassignment: true,
      canManageReminders: true,
      allowedStatuses: participantStatuses
    };
  }

  // Project-scoped Task
  const hasProjectAccess = params.projectAccess !== 'none';
  if (!hasProjectAccess && !params.isEffectiveAssignee) {
    return noAccess;
  }

  const canSeeProjectRelationship = hasProjectAccess;

  if (isRestricted || projectLocked) {
    return {
      ...noAccess,
      canView: true,
      canSeeProjectRelationship
    };
  }

  if (params.projectAccess === 'edit' || params.projectAccess === 'full') {
    return {
      canView: true,
      canSeeProjectRelationship: true,
      canEditCoreFields: true,
      canEditAssignees: true,
      canEditProject: true,
      canProgressStatus: true,
      canCancel: true,
      canDelete: true,
      canRestore: false,
      canComment: true,
      canFollow: true,
      canRequestReassignment: false,
      canManageReminders: true,
      allowedStatuses: ['open', 'in_progress', 'completed', 'cancelled']
    };
  }

  // Assigned View user OR Assigned narrow participant without Project access
  if (params.isEffectiveAssignee) {
    return {
      canView: true,
      canSeeProjectRelationship,
      canEditCoreFields: false,
      canEditAssignees: false,
      canEditProject: false,
      canProgressStatus: participantMayProgress,
      canCancel: false,
      canDelete: false,
      canRestore: false,
      canComment: true,
      canFollow: true,
      canRequestReassignment: true,
      canManageReminders: true,
      allowedStatuses: participantStatuses
    };
  }

  // Unassigned Project View user — strictly read-only (can still follow/unfollow if authorised to view)
  return {
    ...noAccess,
    canView: true,
    canSeeProjectRelationship: true,
    canFollow: true
  };
}

export interface TaskGroupBucket {
  key: string;
  label: string;
  tasks: TaskSummaryRecord[];
}

export function groupAndSortTasks(
  tasks: readonly TaskSummaryRecord[],
  params: {
    scope: 'my_work' | 'project';
    groupBy?: TaskGroupBy;
    sortBy?: TaskSortBy;
    showCompleted?: boolean;
    todayIso: string;
    filters?: {
      /** Membership ids, Team ids, or `__unassigned__`. */
      assigneeIds?: readonly string[];
      projectIds?: readonly string[];
      priorities?: readonly TaskPriority[];
      dueFilter?: TaskDueFilter;
      statuses?: readonly TaskStatus[];
    };
  }
): TaskGroupBucket[] {
  const showCompleted = params.showCompleted ?? false;
  const requestedGroupBy = params.groupBy ?? 'status';
  const groupBy: TaskGroupBy =
    params.scope === 'project' && requestedGroupBy === 'project' ? 'status' : requestedGroupBy;
  const sortBy: TaskSortBy = params.sortBy ?? 'due_date';
  const f = params.filters ?? {};

  const filtered = tasks.filter((t) => {
    if (t.lifecycle !== 'active') return false;
    if (!showCompleted && (t.status === 'completed' || t.status === 'cancelled')) {
      if (!f.statuses || f.statuses.length === 0) return false;
    }
    if (f.statuses && f.statuses.length > 0 && !f.statuses.includes(t.status)) return false;
    if (f.priorities && f.priorities.length > 0 && !f.priorities.includes(t.priority)) return false;
    if (params.scope === 'my_work' && f.projectIds && f.projectIds.length > 0) {
      const pid = t.projectId ?? '__standalone__';
      if (!f.projectIds.includes(pid)) return false;
    }
    if (f.assigneeIds && f.assigneeIds.length > 0) {
      const ids = [
        ...t.effectiveAssignees.map((m) => m.membershipId),
        ...t.assignedTeams.map((team) => team.teamId)
      ];
      const matched =
        (f.assigneeIds.includes('__unassigned__') && isTaskUnassigned(t)) ||
        ids.some((id) => f.assigneeIds!.includes(id));
      if (!matched) return false;
    }
    if (f.dueFilter && f.dueFilter !== 'all') {
      if (f.dueFilter === 'overdue' && !isTaskOverdue(t, params.todayIso)) return false;
      if (f.dueFilter === 'due_today' && !isTaskDueToday(t, params.todayIso)) return false;
      if (f.dueFilter === 'due_this_week' && (!t.dueDate || t.dueDate < params.todayIso || t.dueDate > getEndOfCurrentWeekIso(params.todayIso))) return false;
      if (f.dueFilter === 'no_due' && t.dueDate !== null) return false;
      if (f.dueFilter === 'upcoming' && (!t.dueDate || t.dueDate <= params.todayIso)) return false;
    }
    return true;
  });

  const sortTasks = (a: TaskSummaryRecord, b: TaskSummaryRecord): number => {
    if (sortBy === 'due_date') {
      if (a.dueDate && b.dueDate) {
        if (a.dueDate !== b.dueDate) return a.dueDate.localeCompare(b.dueDate);
      } else if (a.dueDate && !b.dueDate) {
        return -1;
      } else if (!a.dueDate && b.dueDate) {
        return 1;
      }
      return a.title.localeCompare(b.title, undefined, { sensitivity: 'base' });
    }
    if (sortBy === 'priority') {
      const diff = TASK_PRIORITY_RANK[a.priority] - TASK_PRIORITY_RANK[b.priority];
      if (diff !== 0) return diff;
      return a.title.localeCompare(b.title, undefined, { sensitivity: 'base' });
    }
    if (sortBy === 'updated_at') {
      return b.updatedAt.localeCompare(a.updatedAt);
    }
    return a.title.localeCompare(b.title, undefined, { sensitivity: 'base' });
  };

  if (groupBy === 'none') {
    return [{ key: 'all', label: 'All Tasks', tasks: [...filtered].sort(sortTasks) }];
  }

  if (groupBy === 'due') {
    const weekEnd = getEndOfCurrentWeekIso(params.todayIso);
    const place = (t: TaskSummaryRecord) => (t.status === 'completed' || t.status === 'cancelled' ? t.status
      : !t.dueDate ? 'none' : t.dueDate < params.todayIso ? 'overdue' : t.dueDate === params.todayIso ? 'today' : t.dueDate <= weekEnd ? 'week' : 'later');
    return ([['overdue', 'Overdue'], ['today', 'Today'], ['week', 'This week'], ['later', 'Later'], ['none', 'No date'], ['completed', TASK_STATUS_LABELS.completed], ['cancelled', TASK_STATUS_LABELS.cancelled]] as const)
      .map(([key, label]) => ({ key, label, tasks: filtered.filter((t) => place(t) === key).sort(sortTasks) }));
  }

  if (groupBy === 'status') {
    const order: TaskStatus[] = showCompleted
      ? ['in_progress', 'open', 'completed', 'cancelled']
      : ['in_progress', 'open'];
    const map = new Map<TaskStatus, TaskSummaryRecord[]>();
    for (const s of order) map.set(s, []);
    for (const t of filtered) {
      if (!map.has(t.status)) map.set(t.status, []);
      map.get(t.status)!.push(t);
    }
    return Array.from(map.entries())
      .map(([status, list]) => ({
        key: status,
        label: TASK_STATUS_LABELS[status],
        tasks: list.sort(sortTasks)
      }));
  }

  if (groupBy === 'priority') {
    const order: TaskPriority[] = ['high', 'medium', 'low', 'none'];
    return order
      .map((prio) => ({
        key: prio,
        label: TASK_PRIORITY_LABELS[prio],
        tasks: filtered.filter((t) => t.priority === prio).sort(sortTasks)
      }))
      .filter((g) => g.tasks.length > 0);
  }

  if (groupBy === 'project') {
    const buckets = new Map<string, { label: string; tasks: TaskSummaryRecord[] }>();
    for (const t of filtered) {
      const key = t.projectId ?? '__standalone__';
      const label = t.projectName ?? 'Standalone';
      if (!buckets.has(key)) buckets.set(key, { label, tasks: [] });
      buckets.get(key)!.tasks.push(t);
    }
    return Array.from(buckets.entries())
      .sort(([kA, a], [kB, b]) => {
        if (kA === '__standalone__') return 1;
        if (kB === '__standalone__') return -1;
        return a.label.localeCompare(b.label, undefined, { sensitivity: 'base' });
      })
      .map(([key, v]) => ({ key, label: v.label, tasks: v.tasks.sort(sortTasks) }));
  }

  // groupBy === 'assignee': one bucket per distinct set of assignment entities, so a Task appears
  // exactly once and a Team Task stays under its Team instead of being fanned out to Members.
  const buckets = new Map<string, { label: string; tasks: TaskSummaryRecord[] }>();
  for (const t of filtered) {
    const entities = [
      ...t.assignedTeams.map((team) => ({ id: team.teamId, name: team.teamName })),
      ...t.directAssignees.map((m) => ({ id: m.membershipId, name: m.displayName }))
    ].sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }) || a.id.localeCompare(b.id));
    const key = entities.length === 0 ? '__unassigned__' : entities.map((e) => e.id).join('+');
    const label = entities.length === 0 ? 'Unassigned' : entities.map((e) => e.name).join(', ');
    if (!buckets.has(key)) buckets.set(key, { label, tasks: [] });
    buckets.get(key)!.tasks.push(t);
  }
  return Array.from(buckets.entries())
    .sort(([kA, a], [kB, b]) => {
      if (kA === '__unassigned__') return 1;
      if (kB === '__unassigned__') return -1;
      return a.label.localeCompare(b.label, undefined, { sensitivity: 'base' });
    })
    .map(([key, v]) => ({ key, label: v.label, tasks: v.tasks.sort(sortTasks) }));
}

/** A Team assignment still counts as assigned while the Team has no Members (Tech §23). */
export function isTaskUnassigned(
  task: Pick<TaskSummaryRecord, 'assignedTeams' | 'directAssignees'>
): boolean {
  return task.assignedTeams.length === 0 && task.directAssignees.length === 0;
}

/** My Work shows personal involvement, never every Task the viewer's Project access reaches. */
export function isMyWorkTask(
  task: Pick<TaskSummaryRecord, 'projectId' | 'ownerAccountId' | 'effectiveAssignees'>,
  viewer: { accountId: string; membershipId: string }
): boolean {
  return (
    task.effectiveAssignees.some((a) => a.membershipId === viewer.membershipId) ||
    (task.projectId === null && task.ownerAccountId === viewer.accountId)
  );
}

export interface TaskScalarPatch {
  title?: string;
  description?: string;
  status?: TaskStatus;
  priority?: TaskPriority;
  startDate?: string | null;
  dueDate?: string | null;
}

export const TASK_SCALAR_FIELDS = [
  'title',
  'description',
  'status',
  'priority',
  'startDate',
  'dueDate'
] as const;

export function changedTaskScalarFields(
  current: Required<TaskScalarPatch>,
  patch: TaskScalarPatch
): Array<(typeof TASK_SCALAR_FIELDS)[number]> {
  return TASK_SCALAR_FIELDS.filter((f) => patch[f] !== undefined && patch[f] !== current[f]);
}

/**
 * Applies an edit to the device's cached copy, predicting the field revisions the server will assign.
 * A later local edit of the same field therefore builds on the earlier one instead of conflicting with it.
 */
export function applyLocalTaskPatch(
  task: TaskSummaryRecord,
  patch: TaskScalarPatch,
  nowIso: string
): { task: TaskSummaryRecord; payload: TaskScalarPatch; baseFieldRevisions: Record<string, number> } {
  const changed = changedTaskScalarFields(task, patch);
  const payload: TaskScalarPatch = Object.fromEntries(changed.map((f) => [f, patch[f]]));
  const baseFieldRevisions: Record<string, number> = {};
  const fieldRevisions = { ...task.fieldRevisions };
  for (const field of changed) {
    baseFieldRevisions[field] = fieldRevisions[field] ?? 1;
    fieldRevisions[field] = (fieldRevisions[field] ?? 1) + 1;
  }
  return {
    task: { ...task, ...payload, fieldRevisions, updatedAt: changed.length > 0 ? nowIso : task.updatedAt },
    payload,
    baseFieldRevisions
  };
}

/**
 * Organises Task comments into chronological (oldest -> newest) 1-level threads.
 * Replies to replies stay under the original root parent; soft-deleted parents with replies stay as placeholders.
 */
export function buildOneLevelCommentThreads(comments: readonly TaskCommentRecord[]): TaskCommentThread[] {
  const sorted = [...comments].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const byId = new Map<string, TaskCommentRecord>();
  for (const c of sorted) byId.set(c.id, c);

  const resolveRootId = (c: TaskCommentRecord): string | null => {
    if (!c.parentCommentId) return null;
    const parent = byId.get(c.parentCommentId);
    if (!parent) return null;
    return parent.parentCommentId ?? parent.id;
  };

  const roots = new Map<string, TaskCommentThread>();
  for (const c of sorted) {
    if (!c.parentCommentId) {
      roots.set(c.id, { root: c, replies: [] });
    }
  }
  for (const c of sorted) {
    if (c.parentCommentId) {
      const rootId = resolveRootId(c);
      if (rootId && roots.has(rootId)) {
        roots.get(rootId)!.replies.push(c);
      } else {
        roots.set(c.id, { root: c, replies: [] });
      }
    }
  }

  return Array.from(roots.values()).filter(
    (thread) => thread.root.deletedAt === null || thread.replies.some((r) => r.deletedAt === null)
  );
}

/**
 * Computes deduplicated Task notification recipients (Product §§16.1, 16.3):
 * - Never notifies the actor about their own action.
 * - Unfollowing suppresses general follower activity, but NEVER suppresses direct @mentions or assignment changes.
 * - Individual + Team overlap produces at most one notification per recipient.
 */
export function computeTaskNotificationRecipients(params: {
  actorAccountId: string;
  eventKind: 'activity' | 'assignment' | 'mention';
  followerAccountIds: readonly string[];
  explicitlyUnfollowedAccountIds: readonly string[];
  directTargetAccountIds?: readonly string[];
  /** Accounts already alerted about this same event through a more specific notification. */
  alreadyNotifiedAccountIds?: readonly string[];
}): string[] {
  const unfollowed = new Set(params.explicitlyUnfollowedAccountIds);
  const recipients = new Set<string>();

  if (params.eventKind === 'activity') {
    for (const accId of params.followerAccountIds) {
      if (accId !== params.actorAccountId && !unfollowed.has(accId)) {
        recipients.add(accId);
      }
    }
  } else {
    for (const accId of params.directTargetAccountIds ?? []) {
      if (accId !== params.actorAccountId) {
        recipients.add(accId);
      }
    }
  }

  for (const accId of params.alreadyNotifiedAccountIds ?? []) recipients.delete(accId);
  return Array.from(recipients);
}
