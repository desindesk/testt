import { resolveZonedLocalDateTimeToUtc } from '@cwos/domain';

const pad = (value: number) => String(value).padStart(2, '0');

/** Stored instants arrive as ISO or as Postgres text (`2026-12-22 10:30:00+00`); both name the same moment. */
const toDate = (at: string | number | Date): Date =>
  new Date(typeof at === 'string' ? at.replace(' ', 'T').replace(/([+-]\d{2})$/, '$1:00') : at);

/** The viewer's wall-clock time as `YYYY-MM-DDTHH:mm`, the shape date fields and calendar cells use. */
export function localDateTime(at: string | number | Date): string {
  const d = toDate(at);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

const show = (at: string | number | Date, options: Intl.DateTimeFormatOptions): string => {
  // A bare date is a calendar day, not midnight UTC.
  const d = toDate(typeof at === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(at) ? `${at}T00:00` : at);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleString('en-GB', options);
};

/** `22 Dec 2026` */
export const formatDate = (at: string | number | Date) => show(at, { day: 'numeric', month: 'short', year: 'numeric' });
/** `16:00` */
export const formatTime = (at: string | number | Date, timeZone?: string) => show(at, { hour: '2-digit', minute: '2-digit', timeZone });
/** `22 Dec 2026, 16:00`, in the viewer's zone unless one is named. */
export const formatDateTime = (at: string | number | Date, timeZone?: string) =>
  show(at, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone });

/** "today, 11:00", "tomorrow, 11:00" or "on Monday, 11:00". From a week on, the date. */
export function dayWords(startsAt: string, now: Date): string {
  const day = (at: string) => new Date(`${at}T00:00`);
  const allDay = startsAt.length === 10;
  const date = allDay ? startsAt : localDateTime(startsAt).slice(0, 10);
  const away = Math.round((day(date).getTime() - day(localDateTime(now).slice(0, 10)).getTime()) / 86_400_000);
  const words = away <= 0 ? 'today' : away === 1 ? 'tomorrow' : away > 6 ? `on ${formatDate(date)}` : `on ${day(date).toLocaleDateString('en-GB', { weekday: 'long' })}`;
  return allDay ? words : `${words}, ${formatTime(startsAt)}`;
}

/** "Changed today", "Changed yesterday", or the date. */
export const changedWords = (at: string) => {
  const day = localDateTime(at).slice(0, 10), now = new Date();
  if (day === localDateTime(now).slice(0, 10)) return 'Changed today';
  now.setDate(now.getDate() - 1);
  return day === localDateTime(now).slice(0, 10) ? 'Changed yesterday' : `Changed ${formatDate(day)}`;
};

const dayOfWeek = (at: string | Date) => {
  const date = typeof at === 'string' ? new Date(`${at}T00:00`) : at;
  const year = date.getFullYear() === new Date().getFullYear() ? '' : ` ${date.getFullYear()}`;
  return `${date.toLocaleDateString('en-GB', { weekday: 'short' })} ${show(date, { day: 'numeric', month: 'short' })}${year}`;
};

/** A notice names the time of a Meeting in the Meeting's own zone, `2026-12-31 08:30–10:00 (Asia/Kolkata)`. The reader sees it in theirs: `Thu 31 Dec, 08:30–10:00`. */
export const noticeWords = (text: string): string => text.replace(
  /^(\d+ dates, first )?(\d{4}-\d{2}-\d{2})(?: (\d{2}:\d{2})–(\d{2}:\d{2}) \(([\w/+-]+)\)|, all day| to (\d{4}-\d{2}-\d{2}))/,
  (whole, dates: string | undefined, day: string, from?: string, to?: string, zone?: string, last?: string) => {
    const first = dates ?? '';
    if (last) return `${first}${dayOfWeek(day)} to ${dayOfWeek(last)}`;
    if (!from || !to || !zone) return `${first}${dayOfWeek(day)}, all day`;
    try {
      const start = new Date(resolveZonedLocalDateTimeToUtc(day, from, zone).utcIso);
      const minutes = (at: string) => Number(at.slice(0, 2)) * 60 + Number(at.slice(3));
      const end = new Date(start.getTime() + ((minutes(to) - minutes(from) + 1440) % 1440) * 60_000);
      return `${first}${dayOfWeek(start)}, ${formatTime(start)}–${formatTime(end)}`;
    } catch {
      return whole;
    }
  }
);
