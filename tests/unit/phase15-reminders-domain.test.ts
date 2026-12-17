import { describe, expect, it } from 'vitest';
import {
  classifyReminderOccurrence,
  partitionRemindersChronologically,
  resolveZonedLocalDateTimeToUtc,
  validateAskReminderConfirmation
} from '@cwos/domain';

describe('Phase 15 Domain — Reminders, Timezones, DST Gap/Fold & Ask Confirmation', () => {
  it('resolves normal zoned wall-clock times deterministically to UTC', () => {
    const res = resolveZonedLocalDateTimeToUtc('2026-06-15', '09:30', 'America/New_York');
    expect(res.dstKind).toBe('normal');
    // June is EDT (UTC-4) -> 13:30Z
    expect(res.utcIso).toBe('2026-06-15T13:30:00.000Z');
  });

  it('handles DST spring-forward gap (nonexistent local time) deterministically without error', () => {
    // 2026-03-08 02:30 does not exist in America/New_York (clocks jump 02:00 -> 03:00 EDT)
    const res = resolveZonedLocalDateTimeToUtc('2026-03-08', '02:30', 'America/New_York', 'shift_forward');
    expect(res.dstKind).toBe('gap_shifted');
    expect(res.utcIso).toBe('2026-03-08T07:30:00.000Z'); // 03:30 EDT = 07:30Z
  });

  it('handles DST fall-back fold (ambiguous local time) deterministically with single firing', () => {
    // 2026-11-01 01:30 occurs twice in America/New_York (05:30Z EDT and 06:30Z EST)
    const earlier = resolveZonedLocalDateTimeToUtc('2026-11-01', '01:30', 'America/New_York', 'earlier');
    const later = resolveZonedLocalDateTimeToUtc('2026-11-01', '01:30', 'America/New_York', 'later');
    expect(earlier.dstKind).toBe('fold_earlier');
    expect(earlier.utcIso).toBe('2026-11-01T05:30:00.000Z');
    expect(later.dstKind).toBe('fold_later');
    expect(later.utcIso).toBe('2026-11-01T06:30:00.000Z');
  });

  it('classifies Overdue independently of notification delivery and partitions chronologically', () => {
    const now = '2026-12-11T12:00:00.000Z';
    const items = [
      { id: 'over', scheduledAt: '2026-12-11T11:00:00.000Z', dismissedAt: null, cancelledAt: null },
      { id: 'up2', scheduledAt: '2026-12-12T15:00:00.000Z', dismissedAt: null, cancelledAt: null },
      { id: 'up1', scheduledAt: '2026-12-11T14:00:00.000Z', dismissedAt: null, cancelledAt: null },
      { id: 'past', scheduledAt: '2026-12-11T10:00:00.000Z', dismissedAt: '2026-12-11T10:05:00.000Z', cancelledAt: null }
    ];
    expect(classifyReminderOccurrence(items[0]!, now)).toBe('overdue');
    const part = partitionRemindersChronologically(items, now);
    expect(part.overdue.map((x) => x.id)).toEqual(['over']);
    expect(part.upcoming.map((x) => x.id)).toEqual(['up1', 'up2']);
    expect(part.past.map((x) => x.id)).toEqual(['past']);
  });

  it('blocks unconfirmed Ask/Search Reminder creation', () => {
    expect(
      validateAskReminderConfirmation({
        description: 'Call structural engineer',
        localDate: '2026-12-12',
        localTime: '10:00',
        timezone: 'UTC',
        confirmed: false
      }).readyToCreate
    ).toBe(false);

    expect(
      validateAskReminderConfirmation({
        description: 'Call structural engineer',
        localDate: '2026-12-12',
        localTime: '10:00',
        timezone: 'UTC',
        confirmed: true
      }).readyToCreate
    ).toBe(true);
  });
});
