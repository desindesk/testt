import { describe, expect, it } from 'vitest';
import { formatDate, formatTime, localDateTime, noticeWords } from '../../packages/ui/src/components/dateTime';

describe('Viewer-local date and time text', () => {
  it('reads Postgres and ISO text as the same instant, in the viewer’s own time zone', () => {
    const at = new Date(2026, 11, 22, 16, 0);
    const iso = at.toISOString();
    expect(localDateTime(iso)).toBe('2026-12-22T16:00');
    expect(localDateTime(`${iso.slice(0, 19).replace('T', ' ')}+00`)).toBe('2026-12-22T16:00');
    expect(formatTime(iso)).toBe('16:00');
    expect(formatTime('2026-12-22T10:30:00Z', 'Asia/Kolkata')).toBe('16:00');
  });

  it('keeps a bare calendar date on its own day and leaves unreadable text blank', () => {
    expect(formatDate('2026-12-22')).toBe('22 Dec 2026');
    expect(localDateTime('not a date')).toBe('');
  });

  it('says the time of a notice in the reader’s own zone, and leaves other text alone', () => {
    const start = new Date('2031-12-31T21:30:00Z');
    const day = `${start.toLocaleDateString('en-GB', { weekday: 'short' })} ${start.getDate()} ${start.toLocaleDateString('en-GB', { month: 'short' })} ${start.getFullYear()}`;
    const span = `${formatTime(start)}–${formatTime(start.getTime() + 90 * 60_000)}`;
    expect(noticeWords('2032-01-01 03:00–04:30 (Asia/Kolkata) · Room 2')).toBe(`${day}, ${span} · Room 2`);
    expect(noticeWords('4 dates, first 2032-01-01 03:00–04:30 (Asia/Kolkata)')).toBe(`4 dates, first ${day}, ${span}`);
    expect(noticeWords('2031-12-30 to 2032-01-02')).toBe('Tue 30 Dec 2031 to Fri 2 Jan 2032');
    expect(noticeWords('2031-12-30, all day · Site')).toBe('Tue 30 Dec 2031, all day · Site');
    expect(noticeWords('See 2031-12-30 plan.pdf')).toBe('See 2031-12-30 plan.pdf');
    expect(noticeWords('2031-12-30 08:00–09:00 (Not/AZone)')).toBe('2031-12-30 08:00–09:00 (Not/AZone)');
  });
});
