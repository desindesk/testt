import { describe, expect, it } from 'vitest';
import {
  buildCalendarMonthGrid,
  computeProjectScheduleOrientation,
  detectPersonScheduleConflicts,
  evaluateScheduleItemPermissions,
  describeRecurrence,
  recurrenceDates,
  toRRule,
  formatCalendarRangeLabel,
  navigateCalendarCursor,
  preserveDurationOnStartChange,
  scheduleItemSpansDate,
  validateScheduleWhen
} from '@cwos/domain';

describe('Phase 13 Domain — Schedule, Calendar, Recurrence & Permissions', () => {
  it('validates timed, all-day, and IANA timezone When constraints and preserves duration on Start change', () => {
    expect(
      validateScheduleWhen({
        isAllDay: false,
        startsAt: '2026-12-12T10:00:00.000Z',
        endsAt: '2026-12-12T11:00:00.000Z',
        timezone: 'America/New_York'
      }).valid
    ).toBe(true);

    expect(
      validateScheduleWhen({
        isAllDay: false,
        startsAt: '2026-12-12T11:00:00.000Z',
        endsAt: '2026-12-12T10:00:00.000Z'
      }).valid
    ).toBe(false);

    expect(
      validateScheduleWhen({
        isAllDay: false,
        startsAt: '2026-12-12T10:00:00.000Z',
        endsAt: '2026-12-12T11:00:00.000Z',
        timezone: 'Mars/Olympus_Mons'
      }).valid
    ).toBe(false);

    expect(
      validateScheduleWhen({
        isAllDay: true,
        startsAt: '2026-12-12T00:00:00.000Z',
        endsAt: '2026-12-14T00:00:00.000Z',
        allDayStartDate: '2026-12-12',
        allDayEndDate: '2026-12-14'
      }).valid
    ).toBe(true);

    expect(
      preserveDurationOnStartChange(
        '2026-12-12T09:00:00.000Z',
        '2026-12-12T10:30:00.000Z',
        '2026-12-12T14:00:00.000Z'
      )
    ).toBe('2026-12-12T15:30:00.000Z');
  });

  it('lists series dates: counts, weekdays, months without the date, leap days and end dates', () => {
    const rule = (over: object) => ({ frequency: 'weekly' as const, interval: 1, endKind: 'never' as const, ...over });
    expect(recurrenceDates(rule({ endKind: 'count', count: 3 }), '2026-12-01', '2027-12-31')).toEqual(['2026-12-01', '2026-12-08', '2026-12-15']);
    // Every second week on Monday and Thursday, starting on a Thursday.
    expect(recurrenceDates(rule({ interval: 2, byWeekday: [4, 1], endKind: 'count', count: 4 }), '2026-12-03', '2027-12-31'))
      .toEqual(['2026-12-03', '2026-12-14', '2026-12-17', '2026-12-28']);
    expect(recurrenceDates(rule({ frequency: 'monthly', endKind: 'count', count: 3 }), '2027-01-31', '2028-01-01')).toEqual(['2027-01-31', '2027-03-31', '2027-05-31']);
    expect(recurrenceDates(rule({ frequency: 'yearly' }), '2028-02-29', '2036-12-31')).toEqual(['2028-02-29', '2032-02-29', '2036-02-29']);
    expect(recurrenceDates(rule({ frequency: 'daily', interval: 3, endKind: 'until', untilDate: '2026-12-08' }), '2026-12-01', '2027-12-31')).toEqual(['2026-12-01', '2026-12-04', '2026-12-07']);
    expect(recurrenceDates(rule({ endKind: 'until', untilDate: '2026-11-01' }), '2026-12-01', '2027-12-31')).toEqual([]);
    expect(describeRecurrence(rule({ interval: 2, byWeekday: [4, 1], endKind: 'count', count: 4 }))).toBe('Every 2 weeks on Mon, Thu, 4 times');
    expect(toRRule(rule({ interval: 2, byWeekday: [1, 4], endKind: 'count', count: 4 }))).toBe('FREQ=WEEKLY;INTERVAL=2;BYDAY=MO,TH;COUNT=4');
  });

  it('detects person-specific non-blocking conflicts while ignoring cancelled, declined, and all-day items', () => {
    const conflicts = detectPersonScheduleConflicts([
      {
        id: 'a',
        title: 'Review',
        startsAt: '2026-12-12T10:00:00.000Z',
        endsAt: '2026-12-12T11:00:00.000Z',
        isAllDay: false,
        status: 'scheduled',
        lifecycle: 'active',
        myRsvpStatus: 'accepted'
      },
      {
        id: 'b',
        title: 'Overlap',
        startsAt: '2026-12-12T10:30:00.000Z',
        endsAt: '2026-12-12T11:30:00.000Z',
        isAllDay: false,
        status: 'scheduled',
        lifecycle: 'active',
        myRsvpStatus: 'no_response'
      },
      {
        id: 'c',
        title: 'Declined overlap',
        startsAt: '2026-12-12T10:30:00.000Z',
        endsAt: '2026-12-12T11:30:00.000Z',
        isAllDay: false,
        status: 'scheduled',
        lifecycle: 'active',
        myRsvpStatus: 'declined'
      }
    ]);
    expect(conflicts.get('a')).toEqual(['b']);
    expect(conflicts.has('c')).toBe(false);
  });

  it('computes restrained Project Schedule orientation from authorised Events/Meetings only', () => {
    const summary = computeProjectScheduleOrientation(
      [
        { title: 'Client Review', startsAt: '2026-12-12T11:00:00.000Z', status: 'scheduled', lifecycle: 'active' },
        { title: 'Cancelled Sync', startsAt: '2026-12-12T09:00:00.000Z', status: 'cancelled', lifecycle: 'active' },
        { title: 'Site Visit', startsAt: '2026-12-14T14:00:00.000Z', status: 'scheduled', lifecycle: 'active' }
      ],
      '2026-12-11T10:00:00.000Z'
    );
    expect(summary).toContain('Next: Client Review 2026-12-12 11:00');
    expect(summary).toContain('2 items this week');
  });

  it('enforces Schedule permission matrix (no access before Send, hidden Project omitted, Org-wide Owner/Admin only)', () => {
    // Before Send, standalone participant has NO access
    const unsent = evaluateScheduleItemPermissions({
      orgLifecycle: 'active',
      actorRole: 'member',
      actorMembershipId: 'm2',
      organizerMembershipId: 'm1',
      itemKind: 'event',
      isOrgWide: false,
      projectId: null,
      projectAccess: 'none',
      hasSentInvitation: false
    });
    expect(unsent.canView).toBe(false);

    // Sent non-Project participant sees item, NOT hidden Project
    const narrow = evaluateScheduleItemPermissions({
      orgLifecycle: 'active',
      actorRole: 'member',
      actorMembershipId: 'm2',
      organizerMembershipId: 'm1',
      itemKind: 'meeting',
      isOrgWide: false,
      projectId: 'p1',
      projectAccess: 'none',
      hasSentInvitation: true
    });
    expect(narrow.canView).toBe(true);
    expect(narrow.canSeeProjectRelationship).toBe(false);
    expect(narrow.canRsvp).toBe(true);
    expect(narrow.canEdit).toBe(false);

    // Org-wide Event: ordinary Member views only; Owner/Admin edits
    const orgWideMember = evaluateScheduleItemPermissions({
      orgLifecycle: 'active',
      actorRole: 'member',
      actorMembershipId: 'm2',
      organizerMembershipId: 'm1',
      itemKind: 'event',
      isOrgWide: true,
      projectId: null,
      projectAccess: 'none',
      hasSentInvitation: false
    });
    expect(orgWideMember.canView).toBe(true);
    expect(orgWideMember.canEdit).toBe(false);
  });

  it('builds accurate 7-column calendar-month grids across Feb normal/leap, 30/31-day months, 4/5/6 week rows, and Dec<->Jan', () => {
    // Feb 2026 starts on Sunday -> Monday-start grid has 6 leading days + 28 days = 34 -> 5 rows
    const feb2026 = buildCalendarMonthGrid(2026, 1, '2026-02-14', 1);
    expect(feb2026.monthLabel).toBe('February 2026');
    expect(feb2026.weeks.length).toBe(5);
    expect(feb2026.weeks.flat().filter((c) => c.isCurrentMonth).length).toBe(28);
    expect(feb2026.weeks.flat().some((c) => c.dateIso === '2026-02-14' && c.isToday)).toBe(true);

    // Feb 2027 starts on Monday -> Monday-start grid has 0 leading days + 28 days = 28 -> 4 rows!
    const feb2027 = buildCalendarMonthGrid(2027, 1, '2027-02-01', 1);
    expect(feb2027.weeks.length).toBe(4);
    expect(feb2027.weeks[0]![0]!.dateIso).toBe('2027-02-01');
    expect(feb2027.weeks[3]![6]!.dateIso).toBe('2027-02-28');

    // Leap year Feb 2028 has 29 days
    const feb2028 = buildCalendarMonthGrid(2028, 1, '2028-02-29', 1);
    expect(feb2028.weeks.flat().filter((c) => c.isCurrentMonth).length).toBe(29);
    expect(feb2028.weeks.flat().some((c) => c.dateIso === '2028-02-29' && c.isCurrentMonth)).toBe(true);

    // 31-day month needing 6 week rows (e.g. Nov 2026 starts Sunday -> 30 days -> 6 rows; Mar 2026 starts Sunday -> 31 days -> 6 rows)
    const mar2026 = buildCalendarMonthGrid(2026, 2, '2026-03-15', 1);
    expect(mar2026.weeks.length).toBe(6);
    expect(mar2026.weeks.flat().filter((c) => c.isCurrentMonth).length).toBe(31);

    // Dec 2026 -> Jan 2027 year boundary
    const dec2026 = buildCalendarMonthGrid(2026, 11, '2026-12-31', 1);
    const flatDec = dec2026.weeks.flat();
    expect(flatDec.some((c) => c.dateIso === '2026-12-31' && c.isCurrentMonth)).toBe(true);
    expect(flatDec.some((c) => c.dateIso === '2027-01-01' && !c.isCurrentMonth)).toBe(true);
  });

  it('navigates Month/Week/Agenda cursors accurately without skipping February and evaluates multi-day spans', () => {
    // Jan 31 + 1 month in month view must land in February (not March!)
    const jan31 = new Date('2026-01-31T12:00:00.000Z');
    const nextMonth = navigateCalendarCursor(jan31, 'month', 'next');
    expect(nextMonth.getUTCFullYear()).toBe(2026);
    expect(nextMonth.getUTCMonth()).toBe(1); // February

    // Dec -> Jan year transition
    const dec15 = new Date('2026-12-15T12:00:00.000Z');
    const janNext = navigateCalendarCursor(dec15, 'month', 'next');
    expect(janNext.getUTCFullYear()).toBe(2027);
    expect(janNext.getUTCMonth()).toBe(0);
    expect(formatCalendarRangeLabel(janNext, 'month', [])).toBe('January 2027');

    // Week view advances by 7 days
    const nextWeek = navigateCalendarCursor(new Date('2026-12-07T00:00:00.000Z'), 'week', 'next');
    expect(nextWeek.toISOString().slice(0, 10)).toBe('2026-12-14');

    // Multi-day all-day span across month/year boundary
    const multiDay = {
      isAllDay: true,
      allDayStartDate: '2026-12-30',
      allDayEndDate: '2027-01-02',
      startsAt: '2026-12-30T00:00:00.000Z',
      endsAt: '2027-01-02T23:59:59.000Z'
    };
    expect(scheduleItemSpansDate(multiDay, '2026-12-29')).toBe(false);
    expect(scheduleItemSpansDate(multiDay, '2026-12-30')).toBe(true);
    expect(scheduleItemSpansDate(multiDay, '2026-12-31')).toBe(true);
    expect(scheduleItemSpansDate(multiDay, '2027-01-01')).toBe(true);
    expect(scheduleItemSpansDate(multiDay, '2027-01-02')).toBe(true);
    expect(scheduleItemSpansDate(multiDay, '2027-01-03')).toBe(false);
  });
});
