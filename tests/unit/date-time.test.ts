import { describe, expect, it } from 'vitest';
import { formatDate, formatTime, localDateTime } from '../../packages/ui/src/components/dateTime';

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
});
