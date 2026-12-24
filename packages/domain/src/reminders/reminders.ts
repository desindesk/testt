import { RecurrenceRule } from '../schedule/schedule';

/**
 * Phase 15 — Reminders, Recurrence & Time-Triggered Attention Domain Rules
 * Authority: Product §§17.8, 20.1-20.2, 22-24; UX §§24.6, 25.8, 25.13, 40, 42; Tech §§9, 20, 25.2, 25.4, 28
 */

export type ReminderSourceKind = 'standalone' | 'task' | 'event' | 'meeting' | 'project';
export type ReminderTimingKind = 'fixed' | 'relative';
export type ReminderBucket = 'overdue' | 'upcoming' | 'past';
export type DstResolutionMode = 'shift_forward' | 'earlier' | 'later';
export type ReminderDeliveryStatus =
  | 'pending'
  | 'queued'
  | 'delivered'
  | 'delivered_late'
  | 'failed'
  | 'suppressed';

export interface ReminderOccurrenceView {
  occurrenceId: string;
  reminderId: string;
  occurrenceKey: string;
  description: string;
  sourceKind: ReminderSourceKind;
  sourceId: string | null;
  sourceTitle: string | null;
  sourceAccessible: boolean;
  projectId: string | null;
  scheduledAt: string;
  timezone: string;
  isRecurring: boolean;
  recurrenceRule: RecurrenceRule | null;
  ownerAccountId: string;
  isAddressedByOther: boolean;
  dismissedAt: string | null;
  cancelledAt: string | null;
  deliveryStatus: ReminderDeliveryStatus;
  deliveredAt: string | null;
  bucket: ReminderBucket;
  /** Present only for the person's own standalone reminders. Reminders on a record are changed on that record. */
  edit?: { localDate: string; localTime: string; revision: number; recipientMembershipIds: string[]; recipientTeamIds: string[] } | null;
}

function getZonedParts(utcMs: number, timeZone: string) {
  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23'
  });
  const parts = fmt.formatToParts(new Date(utcMs));
  const map: Record<string, string> = {};
  for (const p of parts) {
    if (p.type !== 'literal') map[p.type] = p.value;
  }
  const hour = map.hour === '24' ? '00' : map.hour!;
  return {
    date: `${map.year}-${map.month}-${map.day}`,
    time: `${hour}:${map.minute}`
  };
}

/** The wall-clock date and time of an instant in a time zone. */
export const localDateTimeInZone = (instant: string, timeZone: string) => getZonedParts(Date.parse(instant), timeZone);

/**
 * Deterministically resolves a wall-clock local date + HH:MM in an explicit IANA timezone to a UTC ISO instant:
 * - Normal time: exact single UTC instant.
 * - DST spring-forward gap (nonexistent local time): deterministically shifts forward to the first valid instant.
 * - DST fall-back fold (ambiguous local time): deterministically picks 'earlier' or 'later' offset (never fires twice!).
 */
export function resolveZonedLocalDateTimeToUtc(
  localDate: string,
  localTime: string,
  timeZone: string,
  dstResolution: DstResolutionMode = 'shift_forward'
): { utcIso: string; dstKind: 'normal' | 'gap_shifted' | 'fold_earlier' | 'fold_later' } {
  // Validate IANA timezone
  Intl.DateTimeFormat(undefined, { timeZone });

  const [y, m, d] = localDate.split('-').map(Number);
  const [hh, mm] = localTime.split(':').map(Number);
  const approxUtcMs = Date.UTC(y!, m! - 1, d!, hh!, mm!, 0, 0);

  // Probe hourly offsets across [-14h, +14h] around approxUtcMs to find exact wall-clock matches
  const matches: number[] = [];
  for (let offsetMin = -14 * 60; offsetMin <= 14 * 60; offsetMin += 15) {
    const candidate = approxUtcMs + offsetMin * 60_000;
    const p = getZonedParts(candidate, timeZone);
    if (p.date === localDate && p.time === localTime) {
      matches.push(candidate);
    }
  }

  if (matches.length === 1) {
    return { utcIso: new Date(matches[0]!).toISOString(), dstKind: 'normal' };
  }
  if (matches.length >= 2) {
    matches.sort((a, b) => a - b);
    if (dstResolution === 'later') {
      return { utcIso: new Date(matches[matches.length - 1]!).toISOString(), dstKind: 'fold_later' };
    }
    return { utcIso: new Date(matches[0]!).toISOString(), dstKind: 'fold_earlier' };
  }

  // Spring-forward gap (nonexistent wall-clock time): advance by 60 minutes to the valid post-transition instant
  const shiftedMinutes = (hh! + 1) % 24;
  const shiftedTime = `${String(shiftedMinutes).padStart(2, '0')}:${String(mm!).padStart(2, '0')}`;
  for (let offsetMin = -14 * 60; offsetMin <= 14 * 60; offsetMin += 15) {
    const candidate = approxUtcMs + offsetMin * 60_000;
    const p = getZonedParts(candidate, timeZone);
    if (p.date === localDate && p.time === shiftedTime) {
      return { utcIso: new Date(candidate).toISOString(), dstKind: 'gap_shifted' };
    }
  }
  return { utcIso: new Date(approxUtcMs).toISOString(), dstKind: 'gap_shifted' };
}

/**
 * Classifies a Reminder occurrence into Overdue / Upcoming / Past (Product §17.8; UX §25.13):
 * - Overdue depends ONLY on scheduledAt <= now and undismissed — NEVER on verified delivery!
 */
export function classifyReminderOccurrence(
  occ: Pick<ReminderOccurrenceView, 'scheduledAt' | 'dismissedAt' | 'cancelledAt'>,
  nowIso: string
): ReminderBucket {
  if (occ.dismissedAt !== null || occ.cancelledAt !== null) return 'past';
  return Date.parse(occ.scheduledAt) <= Date.parse(nowIso) ? 'overdue' : 'upcoming';
}

export function partitionRemindersChronologically<
  T extends Pick<ReminderOccurrenceView, 'scheduledAt' | 'dismissedAt' | 'cancelledAt'>
>(items: readonly T[], nowIso: string): { overdue: T[]; upcoming: T[]; past: T[] } {
  const overdue: T[] = [];
  const upcoming: T[] = [];
  const past: T[] = [];

  for (const item of items) {
    const bucket = classifyReminderOccurrence(item, nowIso);
    if (bucket === 'overdue') overdue.push(item);
    else if (bucket === 'upcoming') upcoming.push(item);
    else past.push(item);
  }

  overdue.sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt));
  upcoming.sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt));
  past.sort((a, b) => b.scheduledAt.localeCompare(a.scheduledAt));

  return { overdue, upcoming, past };
}

/**
 * Ask/Search Reminder confirmation contract (Product §17.8):
 * - Requires explicit user confirmation (`confirmed === true`) and explicit date/time/timezone.
 * - Never permits autonomous unconfirmed Reminder creation.
 */
export function validateAskReminderConfirmation(input: {
  description?: string;
  localDate?: string;
  localTime?: string;
  timezone?: string;
  confirmed?: boolean;
}): { readyToCreate: boolean; reason?: string } {
  if (input.confirmed !== true) {
    return { readyToCreate: false, reason: 'Explicit user confirmation is required before creating a Reminder' };
  }
  if (!input.description?.trim()) {
    return { readyToCreate: false, reason: 'Description is required' };
  }
  if (!input.localDate || !/^\d{4}-\d{2}-\d{2}$/.test(input.localDate)) {
    return { readyToCreate: false, reason: 'Explicit Date (YYYY-MM-DD) is required' };
  }
  if (!input.localTime || !/^\d{2}:\d{2}$/.test(input.localTime)) {
    return { readyToCreate: false, reason: 'Explicit Time (HH:MM) is required' };
  }
  if (!input.timezone?.trim()) {
    return { readyToCreate: false, reason: 'Explicit IANA timezone is required' };
  }
  return { readyToCreate: true };
}
