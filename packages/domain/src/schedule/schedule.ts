import { OrganisationLifecycle, OrganisationRole, ProjectAccessLevel } from '../types';

/**
 * Phase 13 — Schedule, Calendar, Events & Invitation Infrastructure Domain Rules
 * Authority: Product §§17, 18.4-18.5, 20, 22-24; UX §§14.1, 20C, 25.1-25.12; Tech §§9, 20, 25
 */

export type ScheduleItemKind = 'event' | 'meeting';
export type ScheduleItemStatus = 'scheduled' | 'cancelled' | 'completed';
export type ScheduleViewMode = 'month' | 'week' | 'agenda';
export type ScheduleTabMode = 'calendar' | 'reminders';
export type ParticipantRole = 'organizer' | 'required' | 'optional';
export type InvitationState = 'not_sent' | 'sent' | 'cancelled';
export type RsvpStatus = 'not_sent' | 'no_response' | 'accepted' | 'tentative' | 'declined';
export type RecurrenceFrequency = 'never' | 'daily' | 'weekly' | 'monthly' | 'yearly' | 'custom';
export type RecurrenceScope = 'this' | 'this_and_future' | 'entire_series';

export interface RecurrenceRule {
  frequency: RecurrenceFrequency;
  interval: number;
  byWeekday?: number[]; // 0=Sun..6=Sat
  endKind: 'never' | 'until' | 'count';
  untilDate?: string | null; // YYYY-MM-DD
  count?: number | null;
}

export interface ScheduleParticipantView {
  id: string;
  kind: 'member' | 'team' | 'external';
  membershipId?: string | null;
  accountId?: string | null;
  teamId?: string | null;
  contactPersonId?: string | null;
  email?: string | null;
  displayName: string;
  role: ParticipantRole;
  invitationState: InvitationState;
  rsvpStatus: RsvpStatus;
  deliveryStatus?: 'pending' | 'queued' | 'sent' | 'failed';
}

export interface SchedulePermissionMatrix {
  canView: boolean;
  canSeeProjectRelationship: boolean;
  canEdit: boolean;
  canSendInvitations: boolean;
  canCancel: boolean;
  canDelete: boolean;
  canRsvp: boolean;
  canConvertToMeeting: boolean;
  canTakeOverOrganiser: boolean;
}

export interface ScheduleItemSummary {
  id: string;
  itemKind: ScheduleItemKind;
  title: string;
  startsAt: string;
  endsAt: string;
  isAllDay: boolean;
  allDayStartDate: string | null;
  allDayEndDate: string | null;
  timezone: string;
  status: ScheduleItemStatus;
  description: string;
  agendaText: string;
  location: string;
  linkUrl: string;
  projectId: string | null;
  projectName: string | null;
  isOrgWide: boolean;
  organizerMembershipId: string;
  organizerDisplayName: string;
  recurrenceRule: RecurrenceRule | null;
  seriesId: string | null;
  occurrenceDate: string | null;
  icalUid: string;
  icalSequence: number;
  communicationRevision: number;
  lastSentRevision: number;
  hasPendingSend: boolean;
  lifecycle: 'active' | 'archived' | 'trashed';
  rowRevision: number;
  participants: ScheduleParticipantView[];
  attachmentCount: number;
  myRsvpStatus: RsvpStatus | null;
  permissions: SchedulePermissionMatrix;
}

export interface ScheduleViewPreferences {
  calendarView: ScheduleViewMode;
  showCancelled: boolean;
  hideDeclined: boolean;
}

export const DEFAULT_SCHEDULE_VIEW_PREFERENCES: ScheduleViewPreferences = {
  calendarView: 'week',
  showCancelled: false,
  hideDeclined: false
};

export function validateScheduleWhen(params: {
  isAllDay: boolean;
  startsAt: string;
  endsAt: string;
  allDayStartDate?: string | null;
  allDayEndDate?: string | null;
  timezone?: string;
}): { valid: boolean; reason?: string } {
  if (params.timezone) {
    try {
      Intl.DateTimeFormat(undefined, { timeZone: params.timezone });
    } catch {
      return { valid: false, reason: `Invalid IANA timezone: ${params.timezone}` };
    }
  }
  if (params.isAllDay) {
    const s = params.allDayStartDate?.trim() || params.startsAt.slice(0, 10);
    const e = params.allDayEndDate?.trim() || params.endsAt.slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(s) || !/^\d{4}-\d{2}-\d{2}$/.test(e)) {
      return { valid: false, reason: 'All-day dates must be valid YYYY-MM-DD dates' };
    }
    if (e < s) {
      return { valid: false, reason: 'End date may not precede Start date' };
    }
    return { valid: true };
  }
  const sMs = Date.parse(params.startsAt);
  const eMs = Date.parse(params.endsAt);
  if (Number.isNaN(sMs) || Number.isNaN(eMs)) {
    return { valid: false, reason: 'Start and End must be valid timestamps' };
  }
  if (eMs < sMs) {
    return { valid: false, reason: 'End may not precede Start' };
  }
  return { valid: true };
}

/**
 * Preserves existing duration when Start changes unless End is explicitly modified (UX §25).
 */
export function preserveDurationOnStartChange(
  oldStartIso: string,
  oldEndIso: string,
  newStartIso: string
): string {
  const durationMs = Math.max(0, Date.parse(oldEndIso) - Date.parse(oldStartIso));
  const newStartMs = Date.parse(newStartIso);
  if (Number.isNaN(newStartMs)) return oldEndIso;
  return new Date(newStartMs + durationMs).toISOString();
}

export interface ExpandedOccurrence {
  occurrenceKey: string;
  itemId: string;
  occurrenceDate: string; // YYYY-MM-DD
  startsAt: string;
  endsAt: string;
  isRecurringInstance: boolean;
}

/**
 * Expands recurrence occurrences within [rangeStartIso, rangeEndIso].
 * - All-day dates advance purely by calendar date (never shifted by timezone).
 * - Timed items advance by calendar interval while preserving UTC duration.
 */
export function expandRecurrenceOccurrences(
  item: Pick<
    ScheduleItemSummary,
    'id' | 'startsAt' | 'endsAt' | 'isAllDay' | 'allDayStartDate' | 'allDayEndDate' | 'recurrenceRule'
  >,
  rangeStartIso: string,
  rangeEndIso: string,
  maxInstances = 120
): ExpandedOccurrence[] {
  const rule = item.recurrenceRule;
  const startMs = Date.parse(item.startsAt);
  const endMs = Date.parse(item.endsAt);
  const durationMs = Math.max(0, endMs - startMs);
  const rangeStartMs = Date.parse(rangeStartIso);
  const rangeEndMs = Date.parse(rangeEndIso);

  if (!rule || rule.frequency === 'never') {
    if (endMs < rangeStartMs || startMs > rangeEndMs) return [];
    return [
      {
        occurrenceKey: `${item.id}:${item.startsAt.slice(0, 10)}`,
        itemId: item.id,
        occurrenceDate: item.allDayStartDate ?? item.startsAt.slice(0, 10),
        startsAt: item.startsAt,
        endsAt: item.endsAt,
        isRecurringInstance: false
      }
    ];
  }

  const interval = Math.max(1, rule.interval || 1);
  const untilMs =
    rule.endKind === 'until' && rule.untilDate
      ? Date.parse(`${rule.untilDate}T23:59:59.999Z`)
      : Number.POSITIVE_INFINITY;
  const maxCount = rule.endKind === 'count' && rule.count ? rule.count : maxInstances;

  const out: ExpandedOccurrence[] = [];
  const cursor = new Date(startMs);
  let generated = 0;

  while (generated < maxCount && out.length < maxInstances) {
    const curStartMs = cursor.getTime();
    if (curStartMs > untilMs || curStartMs > rangeEndMs) break;
    const curEndMs = curStartMs + durationMs;
    const occDate = cursor.toISOString().slice(0, 10);

    if (curEndMs >= rangeStartMs) {
      out.push({
        occurrenceKey: `${item.id}:${occDate}`,
        itemId: item.id,
        occurrenceDate: occDate,
        startsAt: new Date(curStartMs).toISOString(),
        endsAt: new Date(curEndMs).toISOString(),
        isRecurringInstance: generated > 0
      });
    }

    generated += 1;
    if (rule.frequency === 'daily') {
      cursor.setUTCDate(cursor.getUTCDate() + interval);
    } else if (rule.frequency === 'weekly' || rule.frequency === 'custom') {
      cursor.setUTCDate(cursor.getUTCDate() + 7 * interval);
    } else if (rule.frequency === 'monthly') {
      cursor.setUTCMonth(cursor.getUTCMonth() + interval);
    } else if (rule.frequency === 'yearly') {
      cursor.setUTCFullYear(cursor.getUTCFullYear() + interval);
    } else {
      break;
    }
  }

  return out;
}

/**
 * Person-specific non-blocking conflict detection (Product §17):
 * - Ignores cancelled, trashed, and declined items.
 * - Never includes Tasks or Reminders.
 */
export function detectPersonScheduleConflicts(
  items: readonly Pick<
    ScheduleItemSummary,
    'id' | 'title' | 'startsAt' | 'endsAt' | 'isAllDay' | 'status' | 'lifecycle' | 'myRsvpStatus'
  >[]
): Map<string, string[]> {
  const active = items
    .filter(
      (i) =>
        i.lifecycle === 'active' &&
        i.status !== 'cancelled' &&
        !i.isAllDay &&
        i.myRsvpStatus !== 'declined'
    )
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt));

  const conflicts = new Map<string, string[]>();
  for (let i = 0; i < active.length; i += 1) {
    const a = active[i]!;
    const aStart = Date.parse(a.startsAt);
    const aEnd = Date.parse(a.endsAt);
    for (let j = i + 1; j < active.length; j += 1) {
      const b = active[j]!;
      const bStart = Date.parse(b.startsAt);
      const bEnd = Date.parse(b.endsAt);
      if (bStart < aEnd && aStart < bEnd) {
        if (!conflicts.has(a.id)) conflicts.set(a.id, []);
        if (!conflicts.has(b.id)) conflicts.set(b.id, []);
        conflicts.get(a.id)!.push(b.id);
        conflicts.get(b.id)!.push(a.id);
      }
    }
  }
  return conflicts;
}

/**
 * Restrained Project Schedule orientation line (UX §25.1):
 * e.g. "Next: Client Review 2026-12-12 11:00 · 3 items this week"
 * Counts authorised Events & Meetings only (never Reminders or Tasks).
 */
export function computeProjectScheduleOrientation(
  items: readonly Pick<ScheduleItemSummary, 'title' | 'startsAt' | 'status' | 'lifecycle'>[],
  nowIso: string
): string {
  const nowMs = Date.parse(nowIso);
  const weekEndMs = nowMs + 7 * 24 * 60 * 60 * 1000;
  const upcoming = items
    .filter((i) => i.lifecycle === 'active' && i.status !== 'cancelled' && Date.parse(i.startsAt) >= nowMs)
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt));

  const thisWeekCount = upcoming.filter((i) => Date.parse(i.startsAt) <= weekEndMs).length;
  const next = upcoming[0];
  if (!next) {
    return `${thisWeekCount} items this week`;
  }
  const whenShort = next.startsAt.slice(0, 16).replace('T', ' ');
  return `Next: ${next.title} ${whenShort} · ${thisWeekCount} items this week`;
}

/**
 * Authoritative Schedule Item Permission Matrix (Product §§17, 17.4; UX §25):
 * - Before Send, selecting a participant does NOT grant participant-derived access.
 * - Project View can read and update ONLY their own RSVP when invited.
 * - Invited participant without Project access sees the item, NOT the Project relationship.
 * - Org-wide Event is viewable by active Members, editable by Owner/Admin only.
 */
export function evaluateScheduleItemPermissions(params: {
  orgLifecycle: OrganisationLifecycle;
  actorRole: OrganisationRole;
  actorMembershipId: string;
  organizerMembershipId: string;
  organizerIsFormer?: boolean;
  itemKind: ScheduleItemKind;
  isOrgWide: boolean;
  projectId: string | null;
  projectAccess: ProjectAccessLevel | 'none';
  projectLifecycle?: 'active' | 'archived' | 'trashed' | null;
  hasSentInvitation: boolean;
}): SchedulePermissionMatrix {
  const none: SchedulePermissionMatrix = {
    canView: false,
    canSeeProjectRelationship: false,
    canEdit: false,
    canSendInvitations: false,
    canCancel: false,
    canDelete: false,
    canRsvp: false,
    canConvertToMeeting: false,
    canTakeOverOrganiser: false
  };

  const isOrganizer = params.actorMembershipId === params.organizerMembershipId;
  const isOrgAdmin = params.actorRole === 'owner' || params.actorRole === 'admin';
  const isRestricted = params.orgLifecycle === 'restricted';
  const projectLocked =
    params.projectId !== null &&
    (params.projectLifecycle === 'archived' || params.projectLifecycle === 'trashed');

  // Organisation-wide Event
  if (params.isOrgWide) {
    if (isRestricted) return { ...none, canView: true };
    if (isOrgAdmin) {
      return {
        canView: true,
        canSeeProjectRelationship: false,
        canEdit: true,
        canSendInvitations: true,
        canCancel: true,
        canDelete: true,
        canRsvp: false,
        canConvertToMeeting: false, // Org-wide Events do not auto-convert to Org-wide Meetings
        canTakeOverOrganiser: Boolean(params.organizerIsFormer)
      };
    }
    return { ...none, canView: true, canRsvp: params.hasSentInvitation };
  }

  // Standalone Event / Meeting
  if (params.projectId === null) {
    if (!isOrganizer && !params.hasSentInvitation) {
      return none;
    }
    if (isRestricted) return { ...none, canView: true };
    if (isOrganizer) {
      return {
        canView: true,
        canSeeProjectRelationship: false,
        canEdit: true,
        canSendInvitations: true,
        canCancel: true,
        canDelete: true,
        canRsvp: false, // Organizer is shown as Organizer, never self-RSVP
        canConvertToMeeting: params.itemKind === 'event',
        canTakeOverOrganiser: false
      };
    }
    // Sent participant on standalone item
    return {
      ...none,
      canView: true,
      canRsvp: true,
      canTakeOverOrganiser: Boolean(params.organizerIsFormer)
    };
  }

  // Project-scoped Event / Meeting
  const hasProjectAccess = params.projectAccess !== 'none';
  if (!hasProjectAccess && !params.hasSentInvitation) {
    return none;
  }
  const canSeeProjectRelationship = hasProjectAccess;
  if (isRestricted || projectLocked) {
    return { ...none, canView: true, canSeeProjectRelationship };
  }

  const isProjectEditor = params.projectAccess === 'edit' || params.projectAccess === 'full';
  if (isProjectEditor) {
    return {
      canView: true,
      canSeeProjectRelationship: true,
      canEdit: true,
      canSendInvitations: true,
      canCancel: true,
      canDelete: true,
      canRsvp: !isOrganizer && params.hasSentInvitation,
      canConvertToMeeting: params.itemKind === 'event',
      canTakeOverOrganiser: Boolean(params.organizerIsFormer)
    };
  }

  // Project View or narrow invited non-Project participant
  return {
    ...none,
    canView: true,
    canSeeProjectRelationship,
    canRsvp: !isOrganizer && params.hasSentInvitation
  };
}

export interface CalendarMonthCell {
  dateIso: string; // YYYY-MM-DD
  dayNumber: number;
  isCurrentMonth: boolean;
  isToday: boolean;
}

export interface CalendarMonthGrid {
  year: number;
  monthIndex: number; // 0-based (0 = January .. 11 = December)
  monthLabel: string;
  weekdayLabels: string[];
  weeks: CalendarMonthCell[][];
}

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December'
];

const SHORT_MONTH_NAMES = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec'
];

function toUtcDateIso(d: Date): string {
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/**
 * Builds a real 7-column calendar-month grid with dynamic 4, 5, or 6 week rows.
 * - Handles 28-day Feb, 29-day leap Feb, 30-day and 31-day months.
 * - Includes leading/trailing adjacent-month dates cleanly across Dec <-> Jan year boundaries.
 * - Never drops days or hardcodes 5 rows.
 */
export function buildCalendarMonthGrid(
  year: number,
  monthIndex: number,
  todayIso: string,
  weekStartsOn: 0 | 1 = 1
): CalendarMonthGrid {
  const firstOfMonth = new Date(Date.UTC(year, monthIndex, 1));
  const normYear = firstOfMonth.getUTCFullYear();
  const normMonth = firstOfMonth.getUTCMonth();
  const daysInMonth = new Date(Date.UTC(normYear, normMonth + 1, 0)).getUTCDate();
  const firstDow = firstOfMonth.getUTCDay(); // 0=Sun..6=Sat
  const leadingDays = (firstDow - weekStartsOn + 7) % 7;

  const totalCells = Math.ceil((leadingDays + daysInMonth) / 7) * 7;
  const startDate = new Date(Date.UTC(normYear, normMonth, 1 - leadingDays));

  const weeks: CalendarMonthCell[][] = [];
  for (let i = 0; i < totalCells; i += 7) {
    const row: CalendarMonthCell[] = [];
    for (let j = 0; j < 7; j += 1) {
      const cellDate = new Date(startDate.getTime());
      cellDate.setUTCDate(startDate.getUTCDate() + i + j);
      const dateIso = toUtcDateIso(cellDate);
      row.push({
        dateIso,
        dayNumber: cellDate.getUTCDate(),
        isCurrentMonth: cellDate.getUTCMonth() === normMonth && cellDate.getUTCFullYear() === normYear,
        isToday: dateIso === todayIso
      });
    }
    weeks.push(row);
  }

  const weekdayLabels =
    weekStartsOn === 1
      ? ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
      : ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

  return {
    year: normYear,
    monthIndex: normMonth,
    monthLabel: `${MONTH_NAMES[normMonth]} ${normYear}`,
    weekdayLabels,
    weeks
  };
}

/**
 * View-aware calendar date navigation:
 * - month: moves by exact calendar month (clamped to day 1 so Jan 31 + 1 month = Feb 1, never March)
 * - week / agenda: moves by 7 days
 * - today: resets to nowDate
 */
export function navigateCalendarCursor(
  cursorDate: Date,
  viewMode: ScheduleViewMode,
  direction: 'prev' | 'next' | 'today',
  nowDate: Date = new Date()
): Date {
  if (direction === 'today') {
    return new Date(nowDate.getTime());
  }
  const delta = direction === 'next' ? 1 : -1;
  if (viewMode === 'month') {
    return new Date(Date.UTC(cursorDate.getUTCFullYear(), cursorDate.getUTCMonth() + delta, 1));
  }
  const d = new Date(
    Date.UTC(cursorDate.getUTCFullYear(), cursorDate.getUTCMonth(), cursorDate.getUTCDate())
  );
  d.setUTCDate(d.getUTCDate() + delta * 7);
  return d;
}

/**
 * Formats the visible date/range header label for Month, Week, or Agenda view.
 */
export function formatCalendarRangeLabel(
  cursorDate: Date,
  viewMode: ScheduleViewMode,
  weekDays: readonly string[]
): string {
  if (viewMode === 'month') {
    return `${MONTH_NAMES[cursorDate.getUTCMonth()]} ${cursorDate.getUTCFullYear()}`;
  }
  if (viewMode === 'agenda') {
    return `Agenda · ${SHORT_MONTH_NAMES[cursorDate.getUTCMonth()]} ${cursorDate.getUTCFullYear()}`;
  }
  const first = weekDays[0] ?? toUtcDateIso(cursorDate);
  const last = weekDays[6] ?? first;
  const fParts = first.split('-').map(Number);
  const lParts = last.split('-').map(Number);
  const fLabel = `${SHORT_MONTH_NAMES[(fParts[1] ?? 1) - 1]} ${fParts[2] ?? 1}`;
  const lLabel = `${SHORT_MONTH_NAMES[(lParts[1] ?? 1) - 1]} ${lParts[2] ?? 1}, ${lParts[0] ?? cursorDate.getUTCFullYear()}`;
  return `${fLabel} – ${lLabel}`;
}

/**
 * Returns true if a scheduled item covers the given YYYY-MM-DD calendar date
 * (supports single-day, all-day, and multi-day spans across week/month/year boundaries).
 */
export function scheduleItemSpansDate(
  item: Pick<ScheduleItemSummary, 'isAllDay' | 'allDayStartDate' | 'allDayEndDate' | 'startsAt' | 'endsAt'>,
  dateIso: string
): boolean {
  const startDate = item.isAllDay
    ? (item.allDayStartDate ?? item.startsAt.slice(0, 10))
    : item.startsAt.slice(0, 10);
  const endDate = item.isAllDay
    ? (item.allDayEndDate ?? item.allDayStartDate ?? item.endsAt.slice(0, 10))
    : item.endsAt.slice(0, 10);
  const effectiveEnd = endDate >= startDate ? endDate : startDate;
  return dateIso >= startDate && dateIso <= effectiveEnd;
}
