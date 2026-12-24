import type { RecurrenceRule } from './schedule';

const DAY_MS = 86_400_000;
const at = (date: string) => Date.parse(`${date}T00:00:00Z`);
const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/** How far ahead occurrences of a series without an end exist. The scheduler keeps this much ahead as time passes. */
export const SERIES_HORIZON_DAYS = 400;
export const SERIES_MAX_OCCURRENCES = 500;

export const isRepeating = (rule: RecurrenceRule | null | undefined): rule is RecurrenceRule => Boolean(rule && rule.frequency !== 'never');

/**
 * Calendar dates of a series, from `startDate` to `lastDate` at the latest. Dates only: the caller adds the wall-clock time,
 * so a 10:00 Meeting stays at 10:00 when clocks change. A month or year without that date is skipped, as calendars do.
 */
export function recurrenceDates(rule: RecurrenceRule, startDate: string, lastDate: string): string[] {
  const interval = Math.max(1, rule.interval || 1);
  const stop = Math.min(at(lastDate), rule.endKind === 'until' && rule.untilDate ? at(rule.untilDate) : Infinity);
  const wanted = rule.endKind === 'count' && rule.count ? Math.min(rule.count, SERIES_MAX_OCCURRENCES) : SERIES_MAX_OCCURRENCES;
  const start = at(startDate);
  const out: string[] = [];
  const push = (ms: number) => {
    if (ms >= start && ms <= stop && out.length < wanted) out.push(iso(ms));
    return ms <= stop && out.length < wanted;
  };

  if (rule.frequency === 'daily') {
    for (let ms = start; push(ms); ms += interval * DAY_MS);
  } else if (rule.frequency === 'weekly' || rule.frequency === 'custom') {
    const startDay = new Date(start).getUTCDay();
    const days = (rule.byWeekday?.length ? [...new Set(rule.byWeekday)] : [startDay]).map((day) => (day + 6) % 7).sort((a, b) => a - b);
    const monday = start - ((startDay + 6) % 7) * DAY_MS;
    for (let week = monday, more = true; more && week <= stop; week += interval * 7 * DAY_MS) {
      for (const day of days) {
        const ms = week + day * DAY_MS;
        if (ms >= start && !push(ms)) { more = false; break; }
      }
    }
  } else if (rule.frequency === 'monthly' || rule.frequency === 'yearly') {
    const first = new Date(start);
    const step = rule.frequency === 'monthly' ? interval : interval * 12;
    // Feb 29 every year comes round every fourth step, so the loop is bounded by the stop date, not by a number of steps.
    for (let months = 0; ; months += step) {
      const ms = Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + months, first.getUTCDate());
      if (Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + months, 1) > stop || out.length >= wanted) break;
      if (new Date(ms).getUTCDate() === first.getUTCDate()) push(ms);
    }
  }
  return out;
}

const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const UNITS = { daily: 'day', weekly: 'week', custom: 'week', monthly: 'month', yearly: 'year' } as const;

export function describeRecurrence(rule: RecurrenceRule | null | undefined, formatDate: (date: string) => string = (d) => d): string {
  if (!isRepeating(rule)) return 'Does not repeat';
  const unit = UNITS[rule.frequency as keyof typeof UNITS];
  const every = rule.interval > 1 ? `Every ${rule.interval} ${unit}s` : `Every ${unit}`;
  const days = unit === 'week' && rule.byWeekday?.length ? ` on ${[...rule.byWeekday].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7)).map((d) => DAY_NAMES[d]).join(', ')}` : '';
  const end = rule.endKind === 'until' && rule.untilDate ? `, until ${formatDate(rule.untilDate)}` : rule.endKind === 'count' && rule.count ? `, ${rule.count} times` : '';
  return `${every}${days}${end}`;
}

/** RFC 5545 RRULE value for the same series. */
export function toRRule(rule: RecurrenceRule, untilUtcIso?: string): string {
  const frequency = rule.frequency === 'custom' ? 'WEEKLY' : rule.frequency.toUpperCase();
  return [
    `FREQ=${frequency}`,
    ...(rule.interval > 1 ? [`INTERVAL=${rule.interval}`] : []),
    ...(frequency === 'WEEKLY' && rule.byWeekday?.length ? [`BYDAY=${rule.byWeekday.map((d) => DAY_NAMES[d]!.slice(0, 2).toUpperCase()).join(',')}`] : []),
    ...(rule.endKind === 'count' && rule.count ? [`COUNT=${rule.count}`] : []),
    ...(rule.endKind === 'until' && untilUtcIso ? [`UNTIL=${untilUtcIso.replace(/[-:]/g, '').replace(/\.\d{3}/, '')}`] : [])
  ].join(';');
}
