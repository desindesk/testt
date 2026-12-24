/** What a person asked for in the Ask / Search field, when it is one of the few requests handled without a search. */
export type DirectRequest =
  | { kind: 'overview'; overview: 'brief' | 'attention' }
  | { kind: 'reminder'; description: string; localDate: string | null; localTime: string | null }
  | { kind: 'new_project'; name: string };

const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const ymd = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/** `today` is the person's own calendar date. Anything unclear stays null, so the form asks for it instead of guessing. */
export function readDirectRequest(query: string, today: string): DirectRequest | null {
  const text = query.trim().replace(/\s+/g, ' ');
  if (/^brief me[.!?]*$/i.test(text)) return { kind: 'overview', overview: 'brief' };
  if (/^what needs (my )?attention[.!?]*$/i.test(text)) return { kind: 'overview', overview: 'attention' };
  const project = /^(?:create|start|make|new)(?: a| an)?(?: new)? project(?: called| named|:)? (.{1,200})$/i.exec(text);
  if (project) return { kind: 'new_project', name: project[1]!.replace(/^["'“]|["'”.]$/g, '').trim() };
  const reminder = /^remind me (?:to |about |that )?(.+)$/i.exec(text);
  if (!reminder) return null;

  let rest = reminder[1]!;
  let localDate: string | null = null;
  let localTime: string | null = null;
  const start = Date.parse(`${today}T00:00:00Z`);
  const take = (pattern: RegExp, read: (m: RegExpExecArray) => boolean) => {
    const match = pattern.exec(rest);
    if (match && read(match)) rest = `${rest.slice(0, match.index)} ${rest.slice(match.index + match[0].length)}`;
  };
  take(/\bat (\d{1,2})(?::(\d{2}))? ?(am|pm)\b/i, (m) => {
    const hour = Number(m[1]);
    if (hour < 1 || hour > 12 || Number(m[2] ?? 0) > 59) return false;
    localTime = `${String((hour % 12) + (m[3]!.toLowerCase() === 'pm' ? 12 : 0)).padStart(2, '0')}:${m[2] ?? '00'}`;
    return true;
  });
  // "at 5" could be morning or evening, so only a full 24-hour time counts.
  if (!localTime) take(/\bat ([01]?\d|2[0-3]):([0-5]\d)\b/i, (m) => { localTime = `${m[1]!.padStart(2, '0')}:${m[2]}`; return true; });
  take(/\b(today|tomorrow)\b/i, (m) => { localDate = ymd(start + (m[1]!.toLowerCase() === 'tomorrow' ? 86_400_000 : 0)); return true; });
  if (!localDate) take(/\bon (\d{4}-\d{2}-\d{2})\b/, (m) => { if (Number.isNaN(Date.parse(m[1]!)) || ymd(Date.parse(m[1]!)) !== m[1]) return false; localDate = m[1]!; return true; });
  if (!localDate) take(new RegExp(`\\bon (${WEEKDAYS.join('|')})\\b`, 'i'), (m) => {
    const ahead = (WEEKDAYS.indexOf(m[1]!.toLowerCase()) - new Date(start).getUTCDay() + 7) % 7 || 7;
    localDate = ymd(start + ahead * 86_400_000);
    return true;
  });
  if (!localDate) take(new RegExp(`\\bon (\\d{1,2})(?:st|nd|rd|th)? (${MONTHS.join('|')})(?: (\\d{4}))?\\b`, 'i'), (m) => {
    const month = MONTHS.indexOf(m[2]!.toLowerCase());
    const year = new Date(start).getUTCFullYear();
    let ms = Date.UTC(m[3] ? Number(m[3]) : year, month, Number(m[1]));
    if (new Date(ms).getUTCMonth() !== month) return false;
    if (!m[3] && ms < start) ms = Date.UTC(year + 1, month, Number(m[1]));
    localDate = ymd(ms);
    return true;
  });
  const description = rest.replace(/\s+/g, ' ').replace(/[\s,.!]+$/, '').trim();
  return description ? { kind: 'reminder', description, localDate, localTime } : null;
}
