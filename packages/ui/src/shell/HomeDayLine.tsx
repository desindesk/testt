import React from 'react';
import { Button } from 'antd';
import { formatDate, formatTime, localDateTime } from '../components/dateTime';

export interface HomeDay {
  tasksToday: number;
  tasksOverdue: number;
  /** The next Event or Meeting of the coming week. A date without a time lasts all day. */
  next: { id: string; title: string; startsAt: string; kind: 'event' | 'meeting' } | null;
}

/** "today, 11:00", "tomorrow, 11:00" or "on Monday, 11:00". From a week on, the date. */
export function dayWords(startsAt: string, now: Date): string {
  const day = (at: string) => new Date(`${at}T00:00`);
  const allDay = startsAt.length === 10;
  const date = allDay ? startsAt : localDateTime(startsAt).slice(0, 10);
  const away = Math.round((day(date).getTime() - day(localDateTime(now).slice(0, 10)).getTime()) / 86_400_000);
  const words = away <= 0 ? 'today' : away === 1 ? 'tomorrow' : away > 6 ? `on ${formatDate(date)}` : `on ${day(date).toLocaleDateString('en-GB', { weekday: 'long' })}`;
  return allDay ? words : `${words}, ${formatTime(startsAt)}`;
}

/** What the day holds, in one quiet line under the search. Nothing to say, no line (owner, 2026-12-24). */
export const HomeDayLine: React.FC<{ day: HomeDay | null; now?: Date; onTasks: (which: 'due_today' | 'overdue') => void; onOpenNext: (next: NonNullable<HomeDay['next']>) => void }> = ({ day, now = new Date(), onTasks, onOpenNext }) => {
  if (!day || !(day.tasksToday || day.tasksOverdue || day.next)) return null;
  const parts = [
    day.tasksToday ? <Button key="today" type="link" onClick={() => onTasks('due_today')}>{day.tasksToday === 1 ? '1 Task due today' : `${day.tasksToday} Tasks due today`}</Button> : null,
    day.tasksOverdue ? <Button key="overdue" type="link" onClick={() => onTasks('overdue')}>{day.tasksOverdue === 1 ? '1 Task overdue' : `${day.tasksOverdue} Tasks overdue`}</Button> : null,
    day.next ? <Button key="next" type="link" title={day.next.title} onClick={() => onOpenNext(day.next!)}><span className="cw-home-day-title">{day.next.title}</span>&nbsp;{dayWords(day.next.startsAt, now)}</Button> : null
  ].filter(Boolean);
  return <p className="cw-home-day" data-testid="home-day-line">{parts.map((part, i) => <React.Fragment key={i}>{i ? <span aria-hidden="true">·</span> : null}{part}</React.Fragment>)}</p>;
};
