import { ScheduleItemSummary } from '../schedule/schedule';

/**
 * Phase 14 — Meetings, Agenda, Minutes & Related Tasks Domain Rules
 * Authority: Product §§17.2-17.6, 18, 20, 22-24; UX §§14.1, 20C, 25, 26; Tech §§5.3, 9, 20, 24-25
 */

export type MeetingContentTab = 'agenda' | 'minutes' | 'related_tasks';

export const MEETING_AGENDA_PLACEHOLDER = 'Add topics, questions, or decisions to discuss…';
export const MEETING_MINUTES_PLACEHOLDER = 'Record key discussion and decisions…';

export const ALLOWED_MEETING_RELATED_KINDS = [
  'work_space_file',
  'project_library_item',
  'organisation_library_item',
  'project_document',
  'schedule_event'
] as const;

export type MeetingRelatedTargetKind = (typeof ALLOWED_MEETING_RELATED_KINDS)[number];

export function isAllowedMeetingRelatedKind(kind: string): kind is MeetingRelatedTargetKind {
  return (ALLOWED_MEETING_RELATED_KINDS as readonly string[]).includes(kind);
}

/**
 * Default Meeting content tab selection (Product §18; UX §26):
 * - Direct deep-link tab overrides time-based default.
 * - Before Meeting start -> Agenda.
 * - At or after Meeting start -> Minutes.
 * - Related Tasks is NEVER the automatic default.
 */
export function resolveDefaultMeetingTab(
  startsAtIso: string,
  nowIso: string,
  deepLinkTab?: MeetingContentTab | null
): MeetingContentTab {
  if (deepLinkTab === 'agenda' || deepLinkTab === 'minutes' || deepLinkTab === 'related_tasks') {
    return deepLinkTab;
  }
  return Date.parse(nowIso) < Date.parse(startsAtIso) ? 'agenda' : 'minutes';
}

/**
 * Partitions Meetings into Upcoming (nearest first) and Past (most recent first)
 * derived strictly from When (no Meeting Status / Complete / Closed fields).
 */
export function partitionAndSortMeetings<
  T extends Pick<ScheduleItemSummary, 'startsAt' | 'status' | 'lifecycle'>
>(
  meetings: readonly T[],
  nowIso: string,
  includeCancelled = false
): { upcoming: T[]; past: T[] } {
  const nowMs = Date.parse(nowIso);
  const eligible = meetings.filter(
    (m) => m.lifecycle === 'active' && (includeCancelled || m.status !== 'cancelled')
  );

  const upcoming = eligible
    .filter((m) => Date.parse(m.startsAt) >= nowMs)
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt));

  const past = eligible
    .filter((m) => Date.parse(m.startsAt) < nowMs)
    .sort((a, b) => b.startsAt.localeCompare(a.startsAt));

  return { upcoming, past };
}

/**
 * Restrained Project Meetings orientation line (UX §26):
 * e.g. "2 upcoming · Next: Client Review 2026-12-12 11:00"
 */
export function computeProjectMeetingsOrientation(
  meetings: readonly Pick<ScheduleItemSummary, 'title' | 'startsAt' | 'status' | 'lifecycle'>[],
  nowIso: string,
  format: (iso: string) => string = (iso) => iso.slice(0, 16).replace('T', ' ')
): string {
  const { upcoming } = partitionAndSortMeetings(meetings, nowIso, false);
  if (upcoming.length === 0) return '0 upcoming';
  const next = upcoming[0]!;
  const whenShort = format(next.startsAt);
  return `${upcoming.length} upcoming · Next: ${next.title} ${whenShort}`;
}
