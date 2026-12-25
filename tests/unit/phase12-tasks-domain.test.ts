import { describe, expect, it } from 'vitest';
import {
  TaskCommentRecord,
  TaskSummaryRecord,
  applyLocalTaskPatch,
  buildOneLevelCommentThreads,
  computeProjectTasksOrientation,
  computeTaskNotificationRecipients,
  evaluateTaskPermissions,
  formatTaskDate,
  groupAndSortTasks,
  isMyWorkTask,
  isTaskOverdue,
  resolveEffectiveAssignees,
  taskDay,
  resolveTaskReminderInstant,
  validateTaskDates,
  viewerCalendarDate
} from '@cwos/domain';

const TODAY = '2026-12-10';

function task(overrides: Partial<TaskSummaryRecord>): TaskSummaryRecord {
  return {
    id: overrides.id ?? 't',
    title: 'Task',
    status: 'open',
    priority: 'none',
    description: '',
    projectId: 'p1',
    projectName: 'Project',
    startDate: null,
    dueDate: null,
    isPrivate: false,
    ownerAccountId: 'owner',
    lifecycle: 'active',
    trashedAt: null,
    rowRevision: 1,
    fieldRevisions: { title: 1, description: 1, status: 1, priority: 1, startDate: 1, dueDate: 1 },
    updatedAt: '2026-12-01T00:00:00.000Z',
    directAssignees: [],
    assignedTeams: [],
    effectiveAssignees: [],
    historicalAssigneeNames: [],
    isFollowing: false,
    permissions: {} as TaskSummaryRecord['permissions'],
    ...overrides
  };
}

describe('Phase 12 Domain — Tasks', () => {
  it('validates Start/Due dates and derives Overdue (never a Status)', () => {
    expect(validateTaskDates(null, null).valid).toBe(true);
    expect(validateTaskDates('2026-12-01', null).valid).toBe(true);
    expect(validateTaskDates(null, '2026-12-01').valid).toBe(true);
    expect(validateTaskDates('2026-12-01', '2026-12-01').valid).toBe(true);
    expect(validateTaskDates('2026-12-02', '2026-12-01').valid).toBe(false);

    expect(isTaskOverdue(task({ dueDate: '2026-12-09' }), TODAY)).toBe(true);
    expect(isTaskOverdue(task({ dueDate: '2026-12-10' }), TODAY)).toBe(false);
    expect(isTaskOverdue(task({ dueDate: '2026-12-09', status: 'completed' }), TODAY)).toBe(false);
    expect(isTaskOverdue(task({ dueDate: '2026-12-09', status: 'cancelled' }), TODAY)).toBe(false);
    expect(isTaskOverdue(task({ dueDate: '2026-12-09', lifecycle: 'trashed' }), TODAY)).toBe(false);
  });

  it('computes Project Tasks orientation from active records only', () => {
    const o = computeProjectTasksOrientation(
      [
        task({ id: '1', dueDate: '2026-12-01' }),
        task({ id: '2', dueDate: TODAY, status: 'in_progress' }),
        task({ id: '3' }),
        task({ id: '4', status: 'completed', dueDate: '2026-11-01' }),
        task({ id: '5', status: 'cancelled' }),
        task({ id: '6', lifecycle: 'trashed', dueDate: '2026-11-01' })
      ],
      TODAY
    );
    expect(o.activeCount).toBe(3);
    expect(o.overdueCount).toBe(1);
    expect(o.dueTodayCount).toBe(1);
    expect(o.summaryText).toBe('3 active · 1 overdue · 1 due today');
  });

  it('deduplicates overlapping direct + Team responsibility', () => {
    const out = resolveEffectiveAssignees({
      directMembers: [{ membershipId: 'm1', accountId: 'a1', displayName: 'Ana' }],
      teamMembers: [
        { teamId: 't1', membershipId: 'm1', accountId: 'a1', displayName: 'Ana' },
        { teamId: 't1', membershipId: 'm2', accountId: 'a2', displayName: 'Ben' },
        { teamId: 't2', membershipId: 'm2', accountId: 'a2', displayName: 'Ben' }
      ]
    });
    expect(out.map((a) => a.membershipId)).toEqual(['m1', 'm2']);
    expect(out[0]?.viaDirect).toBe(true);
    expect(out[1]?.viaTeamIds.sort()).toEqual(['t1', 't2']);
  });

  it('implements the participation permission matrix', () => {
    const base = {
      orgLifecycle: 'active' as const,
      actorAccountId: 'me',
      taskOwnerAccountId: 'owner',
      taskProjectId: 'p1' as string | null,
      projectLifecycle: 'active' as const
    };
    const editor = evaluateTaskPermissions({ ...base, projectAccess: 'edit', isEffectiveAssignee: false });
    expect(editor.canEditCoreFields && editor.canCancel && editor.canDelete).toBe(true);

    const assignedView = evaluateTaskPermissions({ ...base, projectAccess: 'view', isEffectiveAssignee: true });
    expect(assignedView.canProgressStatus && assignedView.canComment && assignedView.canRequestReassignment).toBe(true);
    expect(assignedView.canEditCoreFields).toBe(false);
    expect(assignedView.canCancel).toBe(false);
    expect(assignedView.canDelete).toBe(false);
    expect(assignedView.canEditAssignees).toBe(false);
    expect(assignedView.allowedStatuses).not.toContain('cancelled');

    const unassignedView = evaluateTaskPermissions({ ...base, projectAccess: 'view', isEffectiveAssignee: false });
    expect(unassignedView.canView).toBe(true);
    expect(unassignedView.canProgressStatus).toBe(false);
    expect(unassignedView.canComment).toBe(false);

    // Assignee without Project access: Task visible, Project relationship omitted
    const narrow = evaluateTaskPermissions({ ...base, projectAccess: 'none', isEffectiveAssignee: true });
    expect(narrow.canView).toBe(true);
    expect(narrow.canSeeProjectRelationship).toBe(false);

    const stranger = evaluateTaskPermissions({ ...base, projectAccess: 'none', isEffectiveAssignee: false });
    expect(stranger.canView).toBe(false);

    // Private standalone: even a (hypothetical) admin who is not owner/assignee has no access
    const privateOther = evaluateTaskPermissions({
      ...base,
      taskProjectId: null,
      projectAccess: 'none',
      isEffectiveAssignee: false
    });
    expect(privateOther.canView).toBe(false);

    // Restricted: read-only
    const restricted = evaluateTaskPermissions({
      ...base,
      orgLifecycle: 'restricted',
      projectAccess: 'full',
      isEffectiveAssignee: true
    });
    expect(restricted.canView).toBe(true);
    expect(restricted.canEditCoreFields || restricted.canComment || restricted.canProgressStatus).toBe(false);
  });

  it('groups by Status with In Progress first, sorts Due ascending with undated last, hides completed by default', () => {
    const tasks = [
      task({ id: 'a', title: 'A', status: 'open', dueDate: null }),
      task({ id: 'b', title: 'B', status: 'open', dueDate: '2026-12-20' }),
      task({ id: 'c', title: 'C', status: 'open', dueDate: '2026-12-12' }),
      task({ id: 'd', title: 'D', status: 'in_progress', dueDate: '2026-12-30' }),
      task({ id: 'e', title: 'E', status: 'completed' }),
      task({ id: 'f', title: 'F', status: 'cancelled' })
    ];
    const groups = groupAndSortTasks(tasks, { scope: 'my_work', todayIso: TODAY });
    expect(groups.map((g) => g.label)).toEqual(['In Progress', 'Not Started']);
    expect(groups[1]?.tasks.map((t) => t.id)).toEqual(['c', 'b', 'a']);

    const withDone = groupAndSortTasks(tasks, { scope: 'my_work', todayIso: TODAY, showCompleted: true });
    expect(withDone.map((g) => g.label)).toEqual(['In Progress', 'Not Started', 'Done', 'Cancelled']);

    // By day, from the viewer's own date. TODAY is a Thursday, and the week ends on Sunday.
    const days = [['late', '2026-12-09'], ['now', '2026-12-10'], ['soon', '2026-12-13'], ['then', '2026-12-14'], ['open', null]].map(([id, dueDate]) => task({ id: id!, dueDate: dueDate ?? null }));
    const byDay = groupAndSortTasks([...days, task({ id: 'old', status: 'completed', dueDate: '2026-12-01' })], { scope: 'my_work', groupBy: 'due', todayIso: '2026-12-10', showCompleted: true });
    expect(byDay.filter((g) => g.tasks.length).map((g) => [g.label, ...g.tasks.map((t) => t.id)])).toEqual([['Overdue', 'late'], ['Today', 'now'], ['This week', 'soon'], ['Later', 'then'], ['No date', 'open'], ['Done', 'old']]);
    expect(['2026-12-10', '2026-12-11', '2026-12-12'].map((d) => taskDay(d, '2026-12-10'))).toEqual(['Today', 'Tomorrow', '12 Dec']);

    // Project grouping unavailable in Project Tasks -> falls back to Status
    const projScope = groupAndSortTasks(tasks, { scope: 'project', groupBy: 'project', todayIso: TODAY });
    expect(projScope.map((g) => g.label)).toEqual(['In Progress', 'Not Started']);
  });

  it('keeps comment threads one level deep, oldest first, preserving deleted parents with replies', () => {
    const c = (id: string, parent: string | null, at: string, deleted = false): TaskCommentRecord => ({
      id,
      taskId: 't',
      parentCommentId: parent,
      authorAccountId: 'a',
      authorMembershipId: 'm',
      authorDisplayName: 'A',
      body: id,
      mentionMembershipIds: [],
      mentionTeamIds: [],
      deletedAt: deleted ? at : null,
      createdAt: at,
      updatedAt: at
    });
    const threads = buildOneLevelCommentThreads([
      c('r2', 'root', '2026-12-02T00:00:00Z'),
      c('root', null, '2026-12-01T00:00:00Z', true),
      c('r3', 'r2', '2026-12-03T00:00:00Z')
    ]);
    expect(threads).toHaveLength(1);
    expect(threads[0]?.replies.map((r) => r.id)).toEqual(['r2', 'r3']);
  });

  it('never notifies the actor; unfollow suppresses general activity but not direct events', () => {
    expect(
      computeTaskNotificationRecipients({
        actorAccountId: 'actor',
        eventKind: 'activity',
        followerAccountIds: ['actor', 'a', 'b'],
        explicitlyUnfollowedAccountIds: ['b']
      })
    ).toEqual(['a']);
    expect(
      computeTaskNotificationRecipients({
        actorAccountId: 'actor',
        eventKind: 'mention',
        followerAccountIds: [],
        explicitlyUnfollowedAccountIds: ['b'],
        directTargetAccountIds: ['b', 'b', 'actor']
      })
    ).toEqual(['b']);
  });

  it('scopes trashed, cancelled and trashed-Project Tasks to the people who may act on them', () => {
    const base = {
      orgLifecycle: 'active' as const,
      actorAccountId: 'me',
      taskOwnerAccountId: 'owner',
      taskProjectId: 'p1',
      projectLifecycle: 'active' as const
    };
    const trashed = { ...base, taskLifecycle: 'trashed' as const };
    const assignee = { projectAccess: 'view' as const, isEffectiveAssignee: true };
    const editor = { projectAccess: 'edit' as const, isEffectiveAssignee: false };
    expect(evaluateTaskPermissions({ ...trashed, ...assignee }).canView).toBe(false);
    expect(evaluateTaskPermissions({ ...trashed, ...editor })).toMatchObject({
      canView: true,
      canRestore: true,
      canEditCoreFields: false,
      canComment: false
    });
    expect(evaluateTaskPermissions({ ...trashed, ...editor, orgLifecycle: 'restricted' })).toMatchObject({
      canView: true,
      canRestore: false
    });
    expect(evaluateTaskPermissions({ ...base, ...assignee, taskStatus: 'cancelled' })).toMatchObject({
      canComment: true,
      canProgressStatus: false,
      allowedStatuses: []
    });
    for (const who of [assignee, editor]) {
      expect(evaluateTaskPermissions({ ...base, ...who, projectLifecycle: 'trashed' }).canView).toBe(false);
    }
  });

  it('groups by assignment entity without duplicating a Task or fanning out a Team', () => {
    const ana = { membershipId: 'm1', accountId: 'a1', displayName: 'Ana' };
    const team = { teamId: 't1', teamName: 'Facade' };
    const viaTeam = { ...ana, viaDirect: false, viaTeamIds: ['t1'] };
    const tasks = [
      task({ id: 'team', assignedTeams: [team], effectiveAssignees: [viaTeam] }),
      task({ id: 'both', assignedTeams: [team], directAssignees: [ana], effectiveAssignees: [viaTeam] }),
      task({ id: 'empty-team', assignedTeams: [{ teamId: 't2', teamName: 'Empty' }] }),
      task({ id: 'nobody' })
    ];
    const view = (assigneeIds?: string[]) =>
      groupAndSortTasks(tasks, { scope: 'my_work', groupBy: 'assignee', todayIso: TODAY, filters: { assigneeIds } }).map(
        (g) => [g.label, g.tasks.map((t) => t.id)]
      );
    expect(view()).toEqual([
      ['Ana, Facade', ['both']],
      ['Empty', ['empty-team']],
      ['Facade', ['team']],
      ['Unassigned', ['nobody']]
    ]);
    expect(view(['__unassigned__'])).toEqual([['Unassigned', ['nobody']]]);
    expect(view(['m1']).flatMap(([, ids]) => ids)).toEqual(['both', 'team']);
    expect(view(['t2']).flatMap(([, ids]) => ids)).toEqual(['empty-team']);
    const me = { accountId: 'a1', membershipId: 'm1' };
    expect(tasks.filter((t) => isMyWorkTask(t, me)).map((t) => t.id)).toEqual(['team', 'both']);
    expect(isMyWorkTask(task({ projectId: 'p1', ownerAccountId: 'a1' }), me)).toBe(false);
    expect(isMyWorkTask(task({ projectId: null, ownerAccountId: 'a1' }), me)).toBe(true);
  });

  it('predicts field revisions so consecutive offline edits build on each other', () => {
    const first = applyLocalTaskPatch(task({}), { title: 'One', status: 'open' }, 'now');
    expect(first.payload).toEqual({ title: 'One' }); // unchanged Status is not sent
    expect(first.baseFieldRevisions).toEqual({ title: 1 });
    const second = applyLocalTaskPatch(first.task, { title: 'Two', dueDate: '2026-12-31' }, 'later');
    expect(second.baseFieldRevisions).toEqual({ title: 2, dueDate: 1 });
    expect(second.task).toMatchObject({ title: 'Two', dueDate: '2026-12-31' });
  });

  it('keeps dates date-only and resolves reminders in the chosen zone across DST', () => {
    expect(validateTaskDates('2026-02-31', null).valid).toBe(false);
    expect(viewerCalendarDate(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05');
    expect(formatTaskDate('2026-10-18', TODAY)).toBe('18 Oct');
    expect(formatTaskDate('2027-10-18', TODAY)).toBe('18 Oct 2027');
    const at = (baseDate: string | null, wallTime: string, timeZone: string, offsetDays = 0) =>
      resolveTaskReminderInstant({ baseDate, offsetDays, wallTime, timeZone });
    expect(at('2026-07-01', '09:00', 'America/New_York')).toBe('2026-07-01T13:00:00.000Z');
    expect(at('2026-03-30', '09:00', 'Europe/London', -1)).toBe('2026-03-29T08:00:00.000Z');
    expect(at('2026-03-29', '01:30', 'Europe/London')).toBe('2026-03-29T01:30:00.000Z'); // skipped hour moves on
    expect(at('2026-10-25', '01:30', 'Europe/London')).toBe('2026-10-25T00:30:00.000Z'); // first of the repeated hour
    expect(at('2026-01-01', '00:15', 'Asia/Kolkata')).toBe('2025-12-31T18:45:00.000Z');
    expect(at(null, '09:00', 'UTC')).toBeNull();
  });
});
