import { ScheduleItemSummary } from '../schedule/schedule';
import { TaskSummaryRecord } from '../tasks/tasks';

/**
 * Phase 17 — Project Dashboard Domain Aggregation Rules
 * Authority: Product §§8.5.1-8.5.8, 21-23; UX §§21.1, 21.4-21.12; Tech §§4.2-4.3, 23, 30, 35
 */

export type DashboardChartType = 'pie' | 'horizontal_bar';

export interface DashboardUpNextItem {
  id: string;
  itemKind: 'event' | 'meeting';
  title: string;
  startsAt: string;
  endsAt: string;
  isAllDay: boolean;
}

export interface DashboardTasksMetrics {
  activeCount: number;
  overdueCount: number;
  dueThisWeekCount: number;
  unassignedCount: number;
  highPriorityCount: number;
}

export interface DashboardResponsibilityEntity {
  entityKind: 'member' | 'team';
  entityId: string;
  displayName: string;
  activeTaskCount: number;
}

export interface DashboardResponsibilitySummary {
  projectTeamMemberCount: number;
  visibleEntities: DashboardResponsibilityEntity[];
  omittedAssigneeCount: number;
}

export interface DashboardNeedsAttentionItem {
  id: string;
  kind: 'unsent_invitation' | 'someone_left';
  title: string;
  summary: string;
  targetKind: 'schedule_item';
  targetId: string;
}

/**
 * Shared chart rule (Product §8.5; UX §21.7):
 * - Both Progress and Stage ALWAYS use the same chart type simultaneously.
 * - <= 6 displayed Stage buckets (including Not set) -> 'pie'
 * - > 6 displayed Stage buckets -> 'horizontal_bar'
 */
export function resolveDashboardChartType(stageBucketCount: number): DashboardChartType {
  return stageBucketCount <= 6 ? 'pie' : 'horizontal_bar';
}

/**
 * Up Next (Product §8.5.3; UX §21.6):
 * - Next 3 future active Project Event/Meeting occurrences, chronological order.
 * - Excludes cancelled, trashed, and past items. Never includes Tasks or Reminders.
 */
export function computeDashboardUpNext(
  items: readonly Pick<
    ScheduleItemSummary,
    'id' | 'itemKind' | 'title' | 'startsAt' | 'endsAt' | 'isAllDay' | 'status' | 'lifecycle'
  >[],
  nowIso: string
): DashboardUpNextItem[] {
  const nowMs = Date.parse(nowIso);
  const seen = new Set<string>();
  return items
    .filter((i) => {
      if (i.lifecycle !== 'active' || i.status === 'cancelled') return false;
      if (Date.parse(i.startsAt) < nowMs) return false;
      if (seen.has(i.id)) return false;
      seen.add(i.id);
      return true;
    })
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt))
    .slice(0, 3)
    .map((i) => ({
      id: i.id,
      itemKind: i.itemKind,
      title: i.title,
      startsAt: i.startsAt,
      endsAt: i.endsAt,
      isAllDay: i.isAllDay
    }));
}

export function getEndOfCurrentWeekIso(todayIso: string): string {
  const d = new Date(`${todayIso}T00:00:00.000Z`);
  const day = d.getUTCDay(); // 0=Sun..6=Sat; week ends Sunday
  const daysUntilSunday = day === 0 ? 0 : 7 - day;
  d.setUTCDate(d.getUTCDate() + daysUntilSunday);
  return d.toISOString().slice(0, 10);
}

/**
 * Tasks metrics (Product §8.5.5; UX §21.9):
 * - Active = Not Started ('open') or In Progress ('in_progress'), excluding Done/Cancelled/Trash.
 * - Date-only comparisons (no invented UTC deadlines).
 * - An assigned active Team with 0 current Members STILL counts as an assignment entity (not unassigned!).
 */
export function computeDashboardTasksSummary(
  tasks: readonly Pick<
    TaskSummaryRecord,
    'status' | 'priority' | 'dueDate' | 'lifecycle' | 'directAssignees' | 'assignedTeams'
  >[],
  todayIso: string
): DashboardTasksMetrics {
  const endOfWeekIso = getEndOfCurrentWeekIso(todayIso);
  let activeCount = 0;
  let overdueCount = 0;
  let dueThisWeekCount = 0;
  let unassignedCount = 0;
  let highPriorityCount = 0;

  for (const t of tasks) {
    if (t.lifecycle !== 'active') continue;
    if (t.status !== 'open' && t.status !== 'in_progress') continue;
    activeCount += 1;

    if (t.dueDate && t.dueDate < todayIso) {
      overdueCount += 1;
    } else if (t.dueDate && t.dueDate >= todayIso && t.dueDate <= endOfWeekIso) {
      dueThisWeekCount += 1;
    }

    if (t.directAssignees.length === 0 && t.assignedTeams.length === 0) {
      unassignedCount += 1;
    }
    if (t.priority === 'high') {
      highPriorityCount += 1;
    }
  }

  return {
    activeCount,
    overdueCount,
    dueThisWeekCount,
    unassignedCount,
    highPriorityCount
  };
}

/**
 * Responsibility summary (Product §8.5.6; UX §21.10):
 * - Team-assigned Tasks stay under the Team entity (NEVER distributed among individual Team Members).
 * - Multi-assignee Tasks contribute to each valid assigned entity (counts may exceed activeCount).
 * - Never repeats Unassigned here.
 * - Bounds resting rows to maxVisibleRows with "+ N other assignees with active Tasks".
 */
export function computeDashboardResponsibility(
  tasks: readonly Pick<
    TaskSummaryRecord,
    'status' | 'lifecycle' | 'directAssignees' | 'assignedTeams'
  >[],
  projectTeamMemberCount: number,
  maxVisibleRows = 6
): DashboardResponsibilitySummary {
  const byKey = new Map<string, DashboardResponsibilityEntity>();

  for (const t of tasks) {
    if (t.lifecycle !== 'active') continue;
    if (t.status !== 'open' && t.status !== 'in_progress') continue;

    for (const m of t.directAssignees) {
      const key = `member:${m.membershipId}`;
      const existing = byKey.get(key);
      if (existing) existing.activeTaskCount += 1;
      else {
        byKey.set(key, {
          entityKind: 'member',
          entityId: m.membershipId,
          displayName: m.displayName,
          activeTaskCount: 1
        });
      }
    }

    for (const tm of t.assignedTeams) {
      const key = `team:${tm.teamId}`;
      const existing = byKey.get(key);
      if (existing) existing.activeTaskCount += 1;
      else {
        byKey.set(key, {
          entityKind: 'team',
          entityId: tm.teamId,
          displayName: tm.teamName,
          activeTaskCount: 1
        });
      }
    }
  }

  const sorted = Array.from(byKey.values()).sort(
    (a, b) => b.activeTaskCount - a.activeTaskCount || a.displayName.localeCompare(b.displayName)
  );

  return {
    projectTeamMemberCount,
    visibleEntities: sorted.slice(0, maxVisibleRows),
    omittedAssigneeCount: Math.max(0, sorted.length - maxVisibleRows)
  };
}

/**
 * Residual Needs Attention (Product §8.5.7; UX §21.11):
 * - Only verified actionable Project exceptions without a clearer Dashboard home
 *   (e.g. prepared Event/Meeting invitation or update not yet sent).
 * - Never duplicates Task metrics or Work Space source issues.
 */
export function computeDashboardNeedsAttention(
  scheduleItems: readonly Pick<
    ScheduleItemSummary,
    'id' | 'title' | 'status' | 'lifecycle' | 'hasPendingSend' | 'review'
  >[]
): DashboardNeedsAttentionItem[] {
  const out: DashboardNeedsAttentionItem[] = [];
  for (const item of scheduleItems) {
    if (item.lifecycle !== 'active' || item.status === 'cancelled') continue;
    if (item.hasPendingSend) {
      out.push({
        id: `unsent:${item.id}`,
        kind: 'unsent_invitation',
        title: item.title,
        summary: 'Prepared invitation or update has not been sent',
        targetKind: 'schedule_item',
        targetId: item.id
      });
    }
    if (item.review) {
      out.push({
        id: `left:${item.id}`,
        kind: 'someone_left',
        title: item.title,
        summary: item.review === 'organiser_left' ? 'The organiser has left. Someone has to take it over.' : 'Someone who was needed has left',
        targetKind: 'schedule_item',
        targetId: item.id
      });
    }
  }
  return out;
}
