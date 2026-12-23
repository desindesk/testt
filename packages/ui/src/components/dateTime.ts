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
