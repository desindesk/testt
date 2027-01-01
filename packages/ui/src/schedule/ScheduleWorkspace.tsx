import { useProvideHeaderSearch } from '../shell/headerSearch';
import { PageHead, TrashButton } from '../components/PageHead';
import { useItemDrag } from '../components/useItemDrag';
import { formatDateTime, localDateTime } from '../components/dateTime';
import { BellIcon, ChevronLeft, ChevronRight, MeetingsIcon, RepeatIcon, ScheduleIcon, WarningIcon } from '../components/Icons';
import { ContextMenu, isEditableContextTarget, PopoverMenu, triggerUniversalRefresh } from '../components/Overlays';
import { showToast } from '../components/Toast';
import { useRemembered } from '../components/useRemembered';
import { ViewPanel, ViewSelect } from '../components/ViewPanel';
import { useWorkspaceShortcut } from '../components/workspaceShortcuts';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  DEFAULT_SCHEDULE_VIEW_PREFERENCES,
  OrganisationRole,
  ReminderOccurrenceView,
  ScheduleItemKind,
  ScheduleItemSummary,
  ScheduleTabMode,
  ScheduleViewPreferences,
  buildCalendarMonthGrid,
  computeProjectScheduleOrientation,
  detectPersonScheduleConflicts,
  formatCalendarRangeLabel,
  navigateCalendarCursor,
  scheduleItemSpansDate
} from '@cwos/domain';
import { Button } from '../components/Button';
import { ListStatus, type ListLoadState } from '../components/Loading';
import { EmptyState, SemanticBanner, StatusTag } from '../components/DesignSystemPrimitives';
import { SegmentedControl } from '../components/SegmentedControl';
import { Checkbox, Popover, Button as AntButton } from 'antd';
import { RemindersPanel, type ReminderActions } from './RemindersPanel';
import { ScheduleEditor, VIEWER_ZONE } from './ScheduleEditor';
import { RecentlyDeletedPage, ScheduleActionDialog, type PendingAction } from './ScheduleDialogs';
import { dayHeading, ScheduleItemDetails } from './ScheduleItemDetails';
import { messageOf, repeats, type ScheduleItemActions, type SchedulePeople } from './scheduleActions';

export interface ScheduleProjectOption {
  projectId: string;
  name: string;
  canEdit: boolean;
}

export interface ScheduleWorkspaceProps {
  loadState?: ListLoadState;
  onReload?: () => void;
  scope: 'my_work' | 'project';
  currentProjectId?: string;
  currentProjectName?: string;
  actorRole: OrganisationRole;
  canCreate: boolean;
  isRestricted: boolean;
  items: ScheduleItemSummary[];
  preferences: ScheduleViewPreferences;
  people: SchedulePeople;
  projects: ScheduleProjectOption[];
  actions: ScheduleItemActions;
  onUpdatePreferences: (patch: Partial<ScheduleViewPreferences>) => Promise<void>;
  onOpenInMeetings?: (meetingId: string) => void;
  onCopyLink: (itemId: string) => void;
  onAddToBoard: (item: ScheduleItemSummary) => void;
  reminders: { overdue: ReminderOccurrenceView[]; upcoming: ReminderOccurrenceView[]; past: ReminderOccurrenceView[] };
  reminderActions: ReminderActions;
  activeTab: ScheduleTabMode;
  onTabChange: (tab: ScheduleTabMode) => void;
  /** The open item, from the address. */
  openItemId: string | null;
  onOpenItem: (itemId: string | null) => void;
}

const HOUR_PX = 54;
/** Whole lines of a title that fit into a block of this height, above the line with the time. */
const titleLines = (height: number) => Math.max(1, Math.floor((height - 20) / 15));
/** Two items fit beside each other in a day. With more, the others wait behind a “+2” button (UX-126). */
const MORE_PX = 26;
const shownLanes = (lanes: number) => Math.min(lanes, 2);
/** Calendar cells are keyed by date only, so the cursor is the viewer's local date held at UTC midnight. */
const todayCursor = () => new Date(`${localDateTime(Date.now()).slice(0, 10)}T00:00:00Z`);
const ZONE_LABEL = new Intl.DateTimeFormat('en-GB', { timeZoneName: 'short' }).formatToParts(new Date()).find((part) => part.type === 'timeZoneName')?.value ?? '';
/** Browsers still give a few places their former name. */
const FORMER_NAMES: Record<string, string> = { Calcutta: 'Kolkata', Katmandu: 'Kathmandu', Rangoon: 'Yangon', Saigon: 'Ho Chi Minh City' };
/** "Kolkata time" rather than "GMT+5:30". A zone without a place keeps its short name. */
export const placeTime = (zone: string, short: string) => {
  const place = zone.includes('/') && !zone.startsWith('Etc/') ? zone.split('/').at(-1)!.replaceAll('_', ' ') : '';
  return place ? `${FORMER_NAMES[place] ?? place} time` : short;
};
function startOfWeekUtc(date: Date): Date {
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const day = d.getUTCDay();
  const diff = (day + 6) % 7; // Monday start
  d.setUTCDate(d.getUTCDate() - diff);
  return d;
}

export const ScheduleWorkspace: React.FC<ScheduleWorkspaceProps> = ({
  loadState = 'ready',
  onReload,
  scope,
  currentProjectId,
  currentProjectName,
  actorRole,
  canCreate,
  isRestricted,
  items: storedItems,
  preferences,
  people,
  projects,
  actions,
  onUpdatePreferences,
  onOpenInMeetings,
  onAddToBoard,
  onCopyLink,
  reminders,
  reminderActions,
  activeTab,
  onTabChange: setActiveTab,
  openItemId: selectedItemId,
  onOpenItem
}) => {
  const { members, teams } = people;
  // Stored instants are UTC. Everything below reads the viewer's wall-clock time from these strings.
  const items = useMemo(
    () => storedItems.map((item) => ({ ...item, startsAt: localDateTime(item.startsAt), endsAt: localDateTime(item.endsAt) })),
    [storedItems]
  );
  const prefs = preferences ?? DEFAULT_SCHEDULE_VIEW_PREFERENCES;
  const place = `schedule:${currentProjectId ?? 'my_work'}`;
  const [cursorDate, setCursorDate] = useRemembered<Date>(`${place}:date`, todayCursor);
  const [typeFilter, setTypeFilter] = useRemembered<'all' | ScheduleItemKind>(`${place}:type`, 'all');
  const [projectFilter, setProjectFilter] = useRemembered(`${place}:project`, '');
  const [participantFilter, setParticipantFilter] = useRemembered(`${place}:person`, '');
  const [expandedMonthDays, setExpandedMonthDays] = useState<Record<string, boolean>>({});
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  const [creating, setCreating] = useState<{ kind: ScheduleItemKind; start: string; end: string } | null>(null);
  const [editing, setEditing] = useState(false);
  const [creatingReminder, setCreatingReminder] = useState(false);
  const [deletedOpen, setDeletedOpen] = useState(false);
  const [pendingAction, setPendingAction] = useState<PendingAction | null>(null);
  const select = (id: string | null) => { setCreating(null); setEditing(false); onOpenItem(id); };
  const [query, setQuery] = useState('');
  const wanted = query.trim().toLowerCase();
  /** From the results of a search the calendar goes to the day of what was chosen. */
  const openFound = (item: ScheduleItemSummary) => {
    if (query) setCursorDate(new Date(`${item.allDayStartDate ?? item.startsAt.slice(0, 10)}T00:00:00Z`));
    setQuery('');
    select(item.id);
  };
  const notify = (text: string, undo?: () => Promise<void>) =>
    showToast(text, undo ? () => undo().catch((error: unknown) => setErrorBanner(messageOf(error, 'It could not be undone.'))) : undefined);
  const orientationSummary = computeProjectScheduleOrientation(storedItems, new Date().toISOString(), formatDateTime);

  const shownItem = useRef<string | null>(null);
  useEffect(() => {
    if (!selectedItemId) shownItem.current = null;
    const target = selectedItemId ? storedItems.find((item) => item.id === selectedItemId) : null;
    // Once per opening, so the person can then look at another week with the panel open.
    if (!target || shownItem.current === target.id) return;
    shownItem.current = target.id;
    setActiveTab('calendar');
    setCursorDate(new Date(`${target.allDayStartDate ?? localDateTime(target.startsAt).slice(0, 10)}T00:00:00Z`));
    setCreating(null);
    setEditing(false);
  }, [selectedItemId, storedItems, setActiveTab, setCursorDate]);

  const openNewReminder = () => {
    setActiveTab('reminders');
    setCreatingReminder(true);
  };

  const visibleItems = useMemo(() => {
    return items.filter((item) => {
      if (!prefs.showCancelled && item.status === 'cancelled') return false;
      if (prefs.hideDeclined && item.myRsvpStatus === 'declined') return false;
      if (typeFilter !== 'all' && item.itemKind !== typeFilter) return false;
      if (scope === 'my_work' && projectFilter) {
        if (projectFilter === '__standalone__' && item.projectId !== null) return false;
        if (projectFilter !== '__standalone__' && item.projectId !== projectFilter) return false;
      }
      if (participantFilter) {
        const matchesParticipant =
          item.organizerMembershipId === participantFilter ||
          item.participants.some(
            (p) => p.membershipId === participantFilter || p.teamId === participantFilter
          );
        if (!matchesParticipant) return false;
      }
      return true;
    });
  }, [items, prefs.showCancelled, prefs.hideDeclined, typeFilter, scope, projectFilter, participantFilter]);

  useProvideHeaderSearch({ label: 'Search Schedule', testId: 'schedule-search', value: query, onChange: setQuery });
  const fits = (...words: Array<string | null | undefined>) => words.filter(Boolean).join(' ').toLowerCase().includes(wanted);
  /** What is searched for, whatever the day. What is still to come stands first, then the past, the latest first. */
  const foundItems = useMemo(() => (wanted ? visibleItems.filter((item) => fits(item.title, item.location, item.permissions.canSeeProjectRelationship ? item.projectName : null)) : visibleItems), [visibleItems, wanted]);
  const shownReminders = useMemo(() => {
    const of = (list: typeof reminders.upcoming) => (wanted ? list.filter((r) => fits(r.description)) : list);
    return { overdue: of(reminders.overdue), upcoming: of(reminders.upcoming), past: of(reminders.past) };
  }, [reminders, wanted]);

  const conflictMap = useMemo(() => detectPersonScheduleConflicts(visibleItems), [visibleItems]);
  // The panel works with the stored record. Only the calendar needs local times.
  const selectedItem = storedItems.find((i) => i.id === selectedItemId) ?? null;

  const canQuickCreate = canCreate && !isRestricted && !creating && !creatingReminder && !selectedItem;
  // A drag changes the day, and in Week also the hour or the length. A repeating item is asked about first.
  const drag = useItemDrag<{ item: ScheduleItemSummary; from: string; edge?: boolean }>();
  const applyTimes = (item: ScheduleItemSummary, next: { start: string; end: string }) => {
    const original = storedItems.find((i) => i.id === item.id);
    if (!original) return;
    const patch = (start: string, end: string) => item.isAllDay
      ? { allDayStartDate: start.slice(0, 10), allDayEndDate: end.slice(0, 10), startsAt: new Date(start).toISOString(), endsAt: new Date(end).toISOString(), isAllDay: true }
      : { startsAt: new Date(start).toISOString(), endsAt: new Date(end).toISOString() };
    const run = async (recurrenceScope: 'this' | 'this_and_future' | 'entire_series') => {
      setErrorBanner(null);
      await actions.update(item.id, { ...patch(next.start, next.end), expectedRevision: original.rowRevision, recurrenceScope });
      const before = item.isAllDay ? { start: `${item.allDayStartDate}T09:00`, end: `${item.allDayEndDate ?? item.allDayStartDate}T10:00` } : { start: item.startsAt, end: item.endsAt };
      notify(
        `Moved "${item.title}". Nobody was told yet.`.replace(' Nobody was told yet.', original.participants.length ? ' Nobody was told yet.' : ''),
        // Only a single item can be put back with certainty.
        repeats(original) ? undefined : async () => {
          const now = latestItems.current.find((i) => i.id === item.id);
          if (now) await actions.update(item.id, { ...patch(before.start, before.end), expectedRevision: now.rowRevision });
        }
      );
    };
    if (repeats(original)) setPendingAction({ title: `Move ${item.title}`, confirmLabel: 'Move', repeating: true, kind: item.itemKind, run });
    else run('this').catch((error: unknown) => setErrorBanner(messageOf(error, 'The item could not be moved.')));
  };
  const latestItems = useRef(storedItems);
  latestItems.current = storedItems;
  const wall = (value: string, minutes: number) => localDateTime(new Date(value).getTime() + minutes * 60_000);
  /** Same wall-clock time on another day, also across a clock change. */
  const onDay = (value: string, days: number) => { const d = new Date(value); d.setDate(d.getDate() + days); return localDateTime(d); };
  const shiftDays = (item: ScheduleItemSummary, days: number) => applyTimes(item, item.isAllDay
    ? { start: onDay(`${item.allDayStartDate}T09:00`, days), end: onDay(`${item.allDayEndDate ?? item.allDayStartDate}T10:00`, days) }
    : { start: onDay(item.startsAt, days), end: onDay(item.endsAt, days) });
  const mayMove = (item: ScheduleItemSummary) => item.permissions.canEdit && !isRestricted && item.status !== 'cancelled';
  const itemDrag = (item: ScheduleItemSummary, from: string) => ({
    ...drag.source(mayMove(item), () => [{ item, from }]),
    ...(mayMove(item) ? {
      'aria-keyshortcuts': 'Alt+ArrowLeft Alt+ArrowRight Alt+ArrowUp Alt+ArrowDown',
      onKeyDown: (e: React.KeyboardEvent) => {
        if (!e.altKey || !e.key.startsWith('Arrow')) return;
        const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -30, ArrowDown: 30 }[e.key];
        if (!step) return;
        e.preventDefault();
        if (Math.abs(step) === 1) shiftDays(item, step);
        else if (!item.isAllDay) applyTimes(item, { start: wall(item.startsAt, step), end: wall(item.endsAt, step) });
      }
    } : {})
  });
  const daysBetween = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);
  const dayTarget = (key: string, dayIso: string) => drag.target(key, ([held]) => (held && !held.edge && held.from !== dayIso ? 'move' : null),
    ([held]) => { if (held) shiftDays(held.item, daysBetween(held.from, dayIso)); });
  /** An hour in Week. A drop moves the start to that hour, or for the lower edge moves the end. */
  const hourTarget = (dayIso: string, hour: number) => {
    const slot = `${dayIso}T${String(hour).padStart(2, '0')}`;
    const result = (held: { item: ScheduleItemSummary; edge?: boolean }) => {
      if (held.item.isAllDay) return null;
      if (held.edge) {
        const end = wall(`${slot}:00`, 60);
        return end > held.item.startsAt && end !== held.item.endsAt ? { start: held.item.startsAt, end } : null;
      }
      const start = `${slot}:${held.item.startsAt.slice(14, 16)}`;
      return start === held.item.startsAt ? null : { start, end: wall(start, (new Date(held.item.endsAt).getTime() - new Date(held.item.startsAt).getTime()) / 60_000) };
    };
    return drag.target(`${dayIso}-${hour}`, ([held]) => (held && result(held) ? 'move' : null), ([held]) => { const next = held && result(held); if (held && next) applyTimes(held.item, next); });
  };

  const saveChanges = async (item: ScheduleItemSummary, changed: Parameters<ScheduleItemActions['update']>[1] | object) => {
    if (!Object.keys(changed).length) return setEditing(false);
    const save = async (recurrenceScope: 'this' | 'this_and_future' | 'entire_series') => {
      await actions.update(item.id, { ...changed, expectedRevision: item.rowRevision, recurrenceScope });
      setEditing(false);
    };
    if (!repeats(item)) return save('this');
    setPendingAction({ title: 'Save changes to', confirmLabel: 'Save', repeating: true, kind: item.itemKind, wholePatternOnly: 'recurrenceRule' in changed, run: save });
  };

  useWorkspaceShortcut('createEvent', canQuickCreate, () => openNewPopover('event'));
  useWorkspaceShortcut('createReminder', canQuickCreate, openNewReminder);

  // Read once a minute, so the line in Week moves and a page left open overnight knows the new day.
  const [now, setNow] = useState(() => localDateTime(Date.now()));
  useEffect(() => { const timer = window.setInterval(() => setNow(localDateTime(Date.now())), 60_000); return () => window.clearInterval(timer); }, []);
  const todayIso = now.slice(0, 10);

  const weekDays = useMemo(() => {
    const start = startOfWeekUtc(cursorDate);
    return Array.from({ length: 7 }, (_, idx) => {
      const d = new Date(start.getTime());
      d.setUTCDate(start.getUTCDate() + idx);
      return d.toISOString().slice(0, 10);
    });
  }, [cursorDate]);

  /** Timed blocks per day: where each starts and ends that day, and its lane when others overlap it (UX §25.5). */
  const weekSegments = useMemo(() => new Map(weekDays.map((day) => {
    const minutes = (value: string, fallback: number) => (value.slice(0, 10) === day ? Number(value.slice(11, 13)) * 60 + Number(value.slice(14, 16)) : fallback);
    const segments = visibleItems
      .filter((item) => !item.isAllDay && scheduleItemSpansDate(item, day))
      .map((item) => ({ item, from: minutes(item.startsAt, 0), to: minutes(item.endsAt, 1440), lane: 0, lanes: 1 }))
      .filter((segment) => segment.to > segment.from || segment.item.startsAt.slice(0, 10) === day)
      .sort((a, b) => a.from - b.from || b.to - a.to);
    let group: typeof segments = [];
    let groupEnd = -1;
    const close = () => { const lanes = Math.max(0, ...group.map((s) => s.lane)) + 1; for (const s of group) s.lanes = lanes; group = []; };
    for (const segment of segments) {
      if (segment.from >= groupEnd) close();
      const taken = new Set(group.filter((other) => other.to > segment.from).map((other) => other.lane));
      while (taken.has(segment.lane)) segment.lane += 1;
      group.push(segment);
      groupEnd = Math.max(groupEnd, segment.to);
    }
    close();
    return [day, segments] as const;
  })), [visibleItems, weekDays]);

  const weekOverflow = useMemo(() => new Map([...weekSegments].map(([day, segments]) => {
    const groups: Array<{ from: number; to: number; items: typeof segments }> = [];
    for (const segment of segments) {
      if (segment.lane < shownLanes(segment.lanes)) continue;
      const open = groups.find((group) => segment.from < group.to);
      if (open) { open.items.push(segment); open.to = Math.max(open.to, segment.to); }
      else groups.push({ from: segment.from, to: segment.to, items: [segment] });
    }
    return [day, groups] as const;
  })), [weekSegments]);

  const weekHours = useMemo(() => {
    const all = [...weekSegments.values()].flat();
    const first = Math.min(8, ...all.map((s) => Math.floor(s.from / 60)));
    const last = Math.max(18, ...all.map((s) => Math.ceil(s.to / 60) - 1));
    return Array.from({ length: Math.min(23, last) - first + 1 }, (_, idx) => first + idx);
  }, [weekSegments]);

  const monthGrid = useMemo(
    () => buildCalendarMonthGrid(cursorDate.getUTCFullYear(), cursorDate.getUTCMonth(), todayIso, 1),
    [cursorDate, todayIso]
  );

  const shownDays = prefs.calendarView === 'week' ? weekDays : prefs.calendarView === 'month' ? monthGrid.weeks.flat().filter((cell) => cell.isCurrentMonth).map((cell) => cell.dateIso) : null;

  const rangeLabel = useMemo(
    () => formatCalendarRangeLabel(cursorDate, prefs.calendarView, weekDays),
    [cursorDate, prefs.calendarView, weekDays]
  );

  const agendaGroups = useMemo(() => {
    const map = new Map<string, ScheduleItemSummary[]>();
    for (const item of foundItems) {
      const day = item.allDayStartDate ?? item.startsAt.slice(0, 10);
      if (!map.has(day)) map.set(day, []);
      map.get(day)!.push(item);
    }
    return Array.from(map.entries())
      .sort(([a], [b]) => (wanted && (a < todayIso || b < todayIso) ? b.localeCompare(a) : a.localeCompare(b)))
      .map(([date, list]) => ({
        date,
        items: list.sort((a, b) => {
          if (a.isAllDay && !b.isAllDay) return -1;
          if (!a.isAllDay && b.isAllDay) return 1;
          return a.startsAt.localeCompare(b.startsAt);
        })
      }));
  }, [foundItems, wanted, todayIso]);

  /** Hours of one day that are being marked with the mouse for something new. */
  const [drawn, setDrawn] = useState<{ day: string; from: number; to: number } | null>(null);
  useEffect(() => {
    if (!drawn) return;
    const drop = () => setDrawn(null);
    window.addEventListener('pointerup', drop);
    return () => window.removeEventListener('pointerup', drop);
  }, [drawn]);
  const openNewPopover = (kind: ScheduleItemKind, date?: string, hour?: number, hours = 1, minute = 0) => {
    setErrorBanner(null);
    onOpenItem(null);
    setActiveTab('calendar');
    // The next whole hour when no slot was chosen, and never past the end of the chosen day.
    const start = date ? `${date}T${String(hour ?? 9).padStart(2, '0')}:${String(minute).padStart(2, '0')}` : wall(`${localDateTime(Date.now()).slice(0, 13)}:00`, 60);
    setCreating({ kind, start, end: wall(start, hours * 60) });
  };

  const [workspaceMenu, setWorkspaceMenu] = useState<{ x: number; y: number } | null>(null);
  const [slotMenu, setSlotMenu] = useState<{ dateIso: string; hour?: number; minute?: number; allDay?: boolean; x: number; y: number } | null>(null);
  const [itemMenu, setItemMenu] = useState<{ item: (typeof items)[number]; x: number; y: number } | null>(null);

  if (deletedOpen) {
    return (
      <RecentlyDeletedPage
        title={scope === 'project' ? 'Project Schedule Trash' : 'Schedule Trash'}
        backLabel={scope === 'project' ? 'Project Schedule' : 'Schedule'}
        level={scope === 'project' ? 2 : 1}
        actions={actions}
        onBack={() => setDeletedOpen(false)}
      />
    );
  }

  return (
    <section
      style={{ display: 'flex', flexDirection: 'column', gap: '12px', flex: 1 }}
      onContextMenu={(e) => {
        if (isEditableContextTarget(e.target)) return;
        if (e.target instanceof Element && e.target.closest('button, a, [role="listitem"], [data-row]')) return;
        if (!canCreate || isRestricted) return;
        e.preventDefault();
        setWorkspaceMenu({ x: e.clientX, y: e.clientY });
      }}
    >
      <PageHead level={scope === 'project' ? 2 : 1} title={scope === 'project' ? 'Project Schedule' : 'Schedule'} noteTestId={scope === 'project' ? 'project-schedule-orientation' : undefined}
        about={scope === 'project' ? 'project_project_schedule' : 'schedule'} note={scope === 'project' && activeTab === 'calendar' ? orientationSummary : null}
        tools={canCreate && !isRestricted ? (
          <PopoverMenu triggerLabel="+ New" triggerVariant="primary" ariaLabel="New Event, Meeting or Reminder" triggerTestId="schedule-new" menuWidth={270} items={[
            { id: 'event', label: 'Event', note: 'Something at a time, such as a site visit', onSelect: () => openNewPopover('event') },
            { id: 'meeting', label: 'Meeting', note: 'With people, an agenda and minutes', onSelect: () => openNewPopover('meeting') },
            { id: 'reminder', label: 'Reminder', note: 'Tells you something when the time comes', onSelect: openNewReminder }
          ]} />
        ) : null}
        secondaryTools={activeTab === 'calendar' ? (
          <>
            <ViewPanel label="Filter" ariaLabel="Calendar filters" testId="schedule-filter"
              count={[typeFilter !== 'all', scope === 'my_work' && projectFilter, participantFilter, prefs.showCancelled, prefs.hideDeclined].filter(Boolean).length}>
              <ViewSelect label="Type" value={typeFilter} onChange={(value) => setTypeFilter(value as 'all' | ScheduleItemKind)} options={[['all', 'All types'], ['event', 'Events'], ['meeting', 'Meetings']]} />
              {scope === 'my_work' ? (
                <ViewSelect label="Project" value={projectFilter} onChange={setProjectFilter} options={[['', 'All Projects'], ['__standalone__', 'No Project'], ...projects.map((p) => [p.projectId, p.name] as const)]} />
              ) : null}
              {members.length > 0 || teams.length > 0 ? (
                <ViewSelect label="Participant" value={participantFilter} onChange={setParticipantFilter}
                  options={[['', 'Everyone'], ...members.map((m) => [m.membershipId, m.displayName] as const), ...teams.map((t) => [t.teamId, `Team: ${t.name}`] as const)]} />
              ) : null}
              <Checkbox checked={prefs.showCancelled} onChange={(e) => void onUpdatePreferences({ showCancelled: e.target.checked })}>Show cancelled</Checkbox>
              <Checkbox checked={prefs.hideDeclined} onChange={(e) => void onUpdatePreferences({ hideDeclined: e.target.checked })}>Hide declined</Checkbox>
              <Button onClick={() => { setTypeFilter('all'); setProjectFilter(''); setParticipantFilter(''); if (prefs.showCancelled || prefs.hideDeclined) void onUpdatePreferences({ showCancelled: false, hideDeclined: false }); }}>Clear filters</Button>
            </ViewPanel>
            <TrashButton disabled={isRestricted} onClick={() => setDeletedOpen(true)} />
          </>
        ) : null}>
          <SegmentedControl
            ariaLabel="Schedule tabs"
            value={activeTab}
            onChange={setActiveTab}
            options={[
              { id: 'calendar', label: 'Calendar', about: 'calendar' },
              { id: 'reminders', label: 'Reminders', about: 'reminders' }
            ]}
          />
        {activeTab === 'calendar' && !wanted ? (
          <>
            <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
              <Button
                variant="secondary"
                onClick={() => setCursorDate((cur) => navigateCalendarCursor(cur, prefs.calendarView, 'today', todayCursor()))}
              >
                Today
              </Button>
              <Button
                variant="secondary"
                aria-label="Previous"
                onClick={() => setCursorDate((cur) => navigateCalendarCursor(cur, prefs.calendarView, 'prev'))}
              >
                <ChevronLeft size={14} />
              </Button>
              <Button
                variant="secondary"
                aria-label="Next"
                onClick={() => setCursorDate((cur) => navigateCalendarCursor(cur, prefs.calendarView, 'next'))}
              >
                <ChevronRight size={14} />
              </Button>
              <span data-testid="calendar-range-label" style={{ fontWeight: 600, marginLeft: '4px', color: 'var(--cw-text-primary)' }}>
                {rangeLabel}
              </span>
            </div>
              <SegmentedControl
                mode="group"
                ariaLabel="Calendar view"
                value={prefs.calendarView}
                onChange={(mode) => void onUpdatePreferences({ calendarView: mode })}
                options={[
                  { id: 'month', label: 'Month', testId: 'calendar-view-month' },
                  { id: 'week', label: 'Week', testId: 'calendar-view-week' },
                  { id: 'agenda', label: 'Agenda', testId: 'calendar-view-agenda' }
                ]}
              />
          </>
        ) : null}
      </PageHead>

      {activeTab === 'reminders' ? (
        <RemindersPanel
          reminders={shownReminders} searching={Boolean(wanted)} loadState={loadState} onReload={onReload} canCreate={canCreate} isRestricted={isRestricted} people={people} projects={projects}
          fixedProjectId={scope === 'project' ? (currentProjectId ?? null) : null} actions={reminderActions} creating={creatingReminder} onCreatingChange={setCreatingReminder}
        />
      ) : (
        <>
          {errorBanner ? (
            <SemanticBanner tone="error" announce title={errorBanner} />
          ) : null}
          {loadState === 'ready' && !wanted && shownDays && !visibleItems.some((item) => shownDays.some((day) => scheduleItemSpansDate(item, day))) ? (
            <p className="cw-quiet" style={{ margin: 0 }} data-testid="schedule-empty-hint">
              Nothing is planned {prefs.calendarView === 'week' ? 'this week' : 'this month'}.{canCreate && !isRestricted ? ` Choose a ${prefs.calendarView === 'week' ? 'time' : 'day'} to add something.` : ''}
            </p>
          ) : null}

          <div>
            <div>
              {loadState !== 'ready' ? (
                <ListStatus state={loadState} label="Schedule" rowHeight={52} onRetry={onReload} />
              ) : wanted || prefs.calendarView === 'agenda' ? (
                <div data-testid="calendar-agenda-view" style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  {wanted ? <p role="status" className="cw-note">{foundItems.length ? `${foundItems.length} found. Choose one to go to its day.` : `Nothing found for “${query.trim()}”.`}</p> : null}
                  {agendaGroups.length === 0 ? wanted ? null : (
                    <EmptyState title="Nothing scheduled" description="Events and Meetings you can see appear here." action={canCreate && !isRestricted ? <Button variant="primary" onClick={() => openNewPopover('event')}>New Event</Button> : undefined} />
                  ) : (
                    agendaGroups.map((grp) => (
                      <div key={grp.date} className="cw-list-part">
                        <h2>
                          {dayHeading(grp.date, todayIso)}
                        </h2>
                        <div className="cw-person-list">
                          {grp.items.map((item) => (
                            <div
                              key={item.id}
                              className="cw-person-row"
                              data-open={selectedItemId === item.id}
                              role="button"
                              tabIndex={0}
                              onClick={() => openFound(item)}
                              onKeyDown={(e) => { if (e.key === 'Enter') openFound(item); }}
                              style={{ justifyContent: 'space-between', textDecoration: item.status === 'cancelled' ? 'line-through' : 'none' }}
                            >
                              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                                <span style={{ color: 'var(--cw-text-secondary)' }}>
                                  {item.isAllDay ? 'All day' : item.startsAt.slice(11, 16)}
                                </span>
                                <strong style={{ color: 'var(--cw-text-primary)' }}>{item.title}</strong>
                                {item.itemKind === 'meeting' ? (
                                  <StatusTag tone="information">Meeting</StatusTag>
                                ) : null}
                                {repeats(item) ? <RepeatIcon size={12} aria-label="Repeats" /> : null}
                                {item.status === 'cancelled' ? <StatusTag tone="error">Cancelled</StatusTag> : null}
                                {conflictMap.has(item.id) ? (
                                  <StatusTag tone="warning">Conflict</StatusTag>
                                ) : null}
                              </div>
                              <div style={{ fontSize: '12px', color: 'var(--cw-text-secondary)' }}>
                                {[
                                  scope === 'my_work' && item.permissions.canSeeProjectRelationship ? item.projectName : null,
                                  item.location
                                ].filter(Boolean).join(' · ')}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              ) : prefs.calendarView === 'month' ? (
                /* Genuine 7-column Month Calendar Grid (dynamic 4/5/6 week rows) */
                <div
                  data-testid="calendar-month-view"
                  className="cw-month"
                  style={{
                    border: '1px solid var(--cw-border-subtle)',
                    borderRadius: 'var(--cw-radius-md)',
                    overflow: 'hidden',
                    background: 'var(--cw-bg-surface)'
                  }}
                >
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(7, minmax(0, 1fr))',
                      borderBottom: '1px solid var(--cw-border-subtle)',
                      background: 'var(--cw-bg-daylight)'
                    }}
                  >
                    {monthGrid.weekdayLabels.map((lbl) => (
                      <div
                        key={lbl}
                        style={{
                          padding: '8px',
                          fontSize: '11px',
                          fontWeight: 600,
                          color: 'var(--cw-text-secondary)',
                          textTransform: 'uppercase',
                          letterSpacing: '0.03em'
                        }}
                      >
                        {lbl}
                      </div>
                    ))}
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column' }}>
                    {monthGrid.weeks.map((week, wIdx) => (
                      <div
                        key={week[0]?.dateIso ?? wIdx}
                        style={{
                          display: 'grid',
                          gridTemplateColumns: 'repeat(7, minmax(0, 1fr))',
                          borderBottom: wIdx < monthGrid.weeks.length - 1 ? '1px solid var(--cw-border-subtle)' : 'none'
                        }}
                      >
                        {week.map((cell, cIdx) => {
                          const cellItems = visibleItems
                            .filter((it) => scheduleItemSpansDate(it, cell.dateIso))
                            .sort((a, b) => {
                              if (a.isAllDay && !b.isAllDay) return -1;
                              if (!a.isAllDay && b.isAllDay) return 1;
                              return a.startsAt.localeCompare(b.startsAt);
                            });
                          const isExpanded = Boolean(expandedMonthDays[cell.dateIso]);
                          const shownItems = isExpanded ? cellItems : cellItems.slice(0, 3);
                          const hiddenCount = Math.max(0, cellItems.length - shownItems.length);
                          return (
                            <div
                              key={cell.dateIso}
                              data-date={cell.dateIso}
                              className={cell.isToday ? 'cw-month-day is-today' : 'cw-month-day'}
                              {...dayTarget(cell.dateIso, cell.dateIso)}
                              onClick={() => {
                                if (canCreate && !isRestricted) {
                                  openNewPopover('event', cell.dateIso);
                                }
                              }}
                              onContextMenu={(e) => {
                                if (isEditableContextTarget(e.target)) return;
                                e.preventDefault();
                                e.stopPropagation();
                                setWorkspaceMenu(null);
                                setItemMenu(null);
                                setSlotMenu({ dateIso: cell.dateIso, x: e.clientX, y: e.clientY });
                              }}
                              style={{
                                minHeight: '104px',
                                padding: '6px',
                                borderRight: cIdx < 6 ? '1px solid var(--cw-border-subtle)' : 'none',
                                background: slotMenu?.dateIso === cell.dateIso && slotMenu.hour === undefined
                                  ? 'var(--cw-selection-bg)'
                                  : cell.isToday
                                    ? 'var(--cw-selection-bg)'
                                    : cell.isCurrentMonth
                                      ? 'var(--cw-bg-surface)'
                                    : 'var(--cw-bg-daylight)',
                                display: 'flex',
                                flexDirection: 'column',
                                gap: '4px',
                                cursor: canCreate && !isRestricted ? 'pointer' : 'default'
                              }}
                            >
                              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                <span
                                  style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    width: '22px',
                                    height: '22px',
                                    borderRadius: '999px',
                                    fontSize: '12px',
                                    fontWeight: cell.isToday ? 700 : 500,
                                    background: cell.isToday ? 'var(--cw-selection)' : 'transparent',
                                    color: cell.isToday
                                      ? 'var(--cw-text-on-solid)'
                                      : cell.isCurrentMonth
                                        ? 'var(--cw-text-primary)'
                                        : 'var(--cw-text-disabled)'
                                  }}
                                >
                                  {cell.dayNumber}
                                </span>
                              </div>
                              {shownItems.map((item) => (
                                <button
                                  key={`${cell.dateIso}:${item.id}`}
                                  type="button"
                                  className="cw-cal-block"
                                  {...itemDrag(item, cell.dateIso)}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    select(item.id);
                                  }}
                                  style={{
                                    textAlign: 'left',
                                    padding: '2px 5px',
                                    borderRadius: '4px',
                                    border: `1px solid ${item.itemKind === 'meeting' ? 'var(--cw-cal-event-border)' : 'var(--cw-border-subtle)'}`,
                                    background: item.itemKind === 'meeting' ? 'var(--cw-cal-event-bg)' : 'var(--cw-bg-daylight)',
                                    fontSize: '11px',
                                    whiteSpace: 'nowrap',
                                    overflow: 'hidden',
                                    textOverflow: 'ellipsis',
                                    cursor: 'pointer',
                                    textDecoration: item.status === 'cancelled' ? 'line-through' : 'none',
                                    color: item.itemKind === 'meeting' ? 'var(--cw-cal-event-text)' : 'var(--cw-text-primary)'
                                  }}
                                >
                                  {item.isAllDay ? '' : `${item.startsAt.slice(11, 16)} `}
                                  {item.title}
                                </button>
                              ))}
                              {hiddenCount > 0 ? (
                                <AntButton style={{ justifyContent: 'flex-start', textAlign: 'start' }} type="text" onClick={(e) => {
                                    e.stopPropagation();
                                    setExpandedMonthDays((prev) => ({ ...prev, [cell.dateIso]: true }));
                                  }}>
                                  +{hiddenCount} more
                                </AntButton>
                              ) : null}
                            </div>
                          );
                        })}
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                /* Genuine 7-day Timed Week Calendar View (All-day band + hourly time axis) */
                <div
                  data-testid="calendar-week-view"
                  className="cw-week"
                  style={{
                    border: '1px solid var(--cw-border-subtle)',
                    borderRadius: 'var(--cw-radius-md)',
                    overflowX: 'auto',
                    background: 'var(--cw-bg-surface)'
                  }}
                >
                  {/* Day column headers */}
                  <div
                    className="cw-week-head"
                    style={{
                      display: 'grid',
                      gridTemplateColumns: '56px repeat(7, minmax(0, 1fr))',
                      borderBottom: '1px solid var(--cw-border-subtle)',
                      background: 'var(--cw-bg-daylight)'
                    }}
                  >
                    <div style={{ padding: '8px 6px', fontSize: '10px', lineHeight: 1.3, overflowWrap: 'anywhere', color: 'var(--cw-text-secondary)' }} title={`Times are shown in ${placeTime(VIEWER_ZONE, ZONE_LABEL)}`}>{placeTime(VIEWER_ZONE, ZONE_LABEL)}</div>
                    {weekDays.map((dayIso, idx) => {
                      const isToday = dayIso === todayIso;
                      const dayLabel = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'][idx] ?? '';
                      return (
                        <div
                          key={dayIso}
                          className={isToday ? 'is-today' : undefined}
                          style={{
                            padding: '8px 6px',
                            borderLeft: '1px solid var(--cw-border-subtle)',
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            fontSize: '12px',
                            fontWeight: 600,
                            color: isToday ? 'var(--cw-selection-text)' : 'var(--cw-text-strong)',
                            background: isToday ? 'var(--cw-selection-bg)' : 'transparent',
                            boxShadow: isToday ? 'inset 0 -2px 0 var(--cw-selection)' : undefined
                          }}
                        >
                          <span>
                            {dayLabel} {dayIso.slice(8, 10)}
                          </span>
                          {canCreate && !isRestricted ? (
                            <AntButton type="text" aria-label={`Add on ${dayIso}`} onClick={() => openNewPopover('event', dayIso, 9)}>
                              +
                            </AntButton>
                          ) : null}
                        </div>
                      );
                    })}
                  </div>

                  {/* All-day row */}
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: '56px repeat(7, minmax(0, 1fr))',
                      borderBottom: '1px solid var(--cw-border-subtle)',
                      background: 'var(--cw-bg-daylight)'
                    }}
                  >
                    <div style={{ padding: '6px', fontSize: '10px', color: 'var(--cw-text-secondary)' }}>All day</div>
                    {weekDays.map((dayIso) => {
                      const allDayItems = visibleItems.filter(
                        (i) => i.isAllDay && scheduleItemSpansDate(i, dayIso)
                      );
                      return (
                        <div
                          key={`allday-${dayIso}`}
                          {...dayTarget(`allday-${dayIso}`, dayIso)}
                          style={{
                            padding: '4px',
                            borderLeft: '1px solid var(--cw-border-subtle)',
                            minHeight: '28px',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '3px'
                          }}
                        >
                          {allDayItems.map((item) => (
                            <button
                              key={`ad-${dayIso}-${item.id}`}
                              type="button"
                              className="cw-cal-block"
                              {...itemDrag(item, dayIso)}
                              onClick={() => {
                                select(item.id);
                              }}
                              style={{
                                textAlign: 'left',
                                padding: '2px 5px',
                                borderRadius: '4px',
                                border: `1px solid ${item.itemKind === 'meeting' ? 'var(--cw-cal-event-border)' : 'var(--cw-border-subtle)'}`,
                                background: item.itemKind === 'meeting' ? 'var(--cw-cal-event-bg)' : 'var(--cw-bg-subtle)',
                                color: item.itemKind === 'meeting' ? 'var(--cw-cal-event-text)' : 'var(--cw-text-primary)',
                                fontSize: '11px',
                                cursor: 'pointer',
                                whiteSpace: 'nowrap',
                                overflow: 'hidden',
                                textOverflow: 'ellipsis'
                              }}
                            >
                              {item.title}
                            </button>
                          ))}
                        </div>
                      );
                    })}
                  </div>

                  {/* Timed hourly grid: 08:00 to 18:00, extended to reach earlier or later items this week */}
                  <div style={{ display: 'flex', flexDirection: 'column' }}>
                    {weekHours.map((hour) => {
                      const hourLabel = `${String(hour).padStart(2, '0')}:00`;
                      return (
                        <div
                          key={hour}
                          style={{
                            display: 'grid',
                            gridTemplateColumns: '56px repeat(7, minmax(0, 1fr))',
                            borderBottom: hour < weekHours.at(-1)! ? '1px solid var(--cw-border-subtle)' : 'none',
                            height: `${HOUR_PX}px`
                          }}
                        >
                          <div style={{ padding: '4px 6px', fontSize: '11px', color: 'var(--cw-text-secondary)' }}>
                            {hourLabel}
                          </div>
                          {weekDays.map((dayIso) => {
                            const slotItems = weekSegments.get(dayIso)!.filter((segment) => Math.floor(segment.from / 60) === hour);
                            const rest = weekOverflow.get(dayIso)!.filter((group) => Math.floor(group.from / 60) === hour);
                            return (
                              <div
                                key={`${dayIso}-${hour}`}
                                {...hourTarget(dayIso, hour)}
                                data-slot={`${dayIso}-${hour}`}
                                data-drawn={drawn?.day === dayIso && hour >= Math.min(drawn.from, drawn.to) && hour <= Math.max(drawn.from, drawn.to) && drawn.from !== drawn.to ? '' : undefined}
                                onPointerDown={(e) => { if (e.pointerType === 'mouse' && e.button === 0 && e.target === e.currentTarget && canCreate && !isRestricted) setDrawn({ day: dayIso, from: hour, to: hour }); }}
                                onPointerEnter={() => { if (drawn) setDrawn({ ...drawn, to: hour }); }}
                                onPointerUp={() => { if (drawn && drawn.from !== drawn.to) openNewPopover('event', drawn.day, Math.min(drawn.from, drawn.to), Math.abs(drawn.to - drawn.from) + 1); }}
                                onClick={() => {
                                  if (canCreate && !isRestricted) {
                                    openNewPopover('event', dayIso, hour);
                                  }
                                }}
                                onContextMenu={(e) => {
                                  if (isEditableContextTarget(e.target)) return;
                                  e.preventDefault();
                                  e.stopPropagation();
                                  const rect = e.currentTarget.getBoundingClientRect();
                                  const relY = Math.max(0, Math.min(rect.height - 1, e.clientY - rect.top));
                                  const minute = Math.floor((relY / Math.max(1, rect.height)) * 4) * 15;
                                  setWorkspaceMenu(null);
                                  setItemMenu(null);
                                  setSlotMenu({ dateIso: dayIso, hour, minute, x: e.clientX, y: e.clientY });
                                }}
                                style={{
                                  borderLeft: '1px solid var(--cw-border-subtle)',
                                  position: 'relative',
                                  display: 'flex',
                                  flexDirection: 'column',
                                  gap: '2px',
                                  cursor: canCreate && !isRestricted ? 'pointer' : 'default'
                                }}
                              >
                                {slotMenu?.dateIso === dayIso && slotMenu.hour === hour ? (
                                  <div
                                    aria-hidden="true"
                                    data-testid="schedule-slot-highlight"
                                    style={{
                                      position: 'absolute',
                                      insetInline: 0,
                                      top: `${((slotMenu.minute ?? 0) / 60) * 100}%`,
                                      height: '25%',
                                      background: 'var(--cw-selection-bg)',
                                      borderRadius: 3,
                                      pointerEvents: 'none',
                                      zIndex: 0
                                    }}
                                  />
                                ) : null}
                                {dayIso === todayIso && Number(now.slice(11, 13)) === hour ? <span className="cw-week-now" data-testid="week-now" title={now.slice(11, 16)} style={{ top: `${(Number(now.slice(14, 16)) / 60) * HOUR_PX}px` }} /> : null}
                                {slotItems.filter((segment) => segment.lane < shownLanes(segment.lanes)).map(({ item, from, to, lane, lanes }) => (
                                  <button
                                    key={item.id}
                                    type="button"
                                    className="cw-cal-block"
                                    {...itemDrag(item, dayIso)}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      select(item.id);
                                    }}
                                    onContextMenu={(e) => {
                                      e.preventDefault();
                                      e.stopPropagation();
                                      setWorkspaceMenu(null);
                                      setSlotMenu(null);
                                      setItemMenu({ item, x: e.clientX, y: e.clientY });
                                    }}
                                    style={{
                                      textAlign: 'left',
                                      position: 'absolute',
                                      zIndex: 1,
                                      top: `${((from % 60) / 60) * HOUR_PX}px`,
                                      height: `${Math.max(22, ((to - from) / 60) * HOUR_PX - 2)}px`,
                                      left: `calc((100% - ${lanes > shownLanes(lanes) ? MORE_PX : 0}px) * ${lane / shownLanes(lanes)} + 2px)`,
                                      width: `calc((100% - ${lanes > shownLanes(lanes) ? MORE_PX : 0}px) / ${shownLanes(lanes)} - 4px)`,
                                      overflow: 'hidden',
                                      // While something is dragged, the hour below a block has to receive the drop.
                                      pointerEvents: drag.active ? 'none' : undefined,
                                      padding: '2px 6px',
                                      borderRadius: '4px',
                                      border: `1px solid ${item.itemKind === 'meeting' ? 'var(--cw-cal-event-border)' : 'var(--cw-border-subtle)'}`,
                                      background: item.itemKind === 'meeting' ? 'var(--cw-cal-event-bg)' : 'var(--cw-bg-daylight)',
                                      color: item.itemKind === 'meeting' ? 'var(--cw-cal-event-text)' : 'var(--cw-text-primary)',
                                      fontSize: '11px',
                                      cursor: 'pointer',
                                      textDecoration: item.status === 'cancelled' ? 'line-through' : 'none'
                                    }}
                                  >
                                    <div className="cw-cal-title" style={{ WebkitLineClamp: titleLines(((to - from) / 60) * HOUR_PX - 2) }}>{item.title}{repeats(item) ? <> <RepeatIcon size={10} aria-label="Repeats" /></> : null}</div>
                                    <div className="cw-cal-time" hidden={((to - from) / 60) * HOUR_PX < 38}>
                                      {item.startsAt.slice(11, 16)}–{item.endsAt.slice(11, 16)}
                                      {item.itemKind === 'meeting' ? ' · Meeting' : ''}
                                      {conflictMap.has(item.id) ? <> · <WarningIcon size={10} /><span className="cw-sr-only">Conflict</span></> : null}
                                    </div>
                                    {mayMove(item) ? <span className="cw-cal-edge" aria-hidden="true" title="Drag to change the end" {...drag.source(true, () => [{ item, from: dayIso, edge: true }])} /> : null}
                                  </button>
                                ))}
                                {rest.map((group) => (
                                  <Popover key={group.from} trigger="click" title={`${group.items.length} more at this time`} content={(
                                    <div style={{ display: 'flex', flexDirection: 'column', gap: 4, maxWidth: 260 }}>
                                      {group.items.map(({ item }) => <Button key={item.id} variant="ghost" style={{ justifyContent: 'flex-start' }} onClick={() => select(item.id)}>{item.startsAt.slice(11, 16)} {item.title}</Button>)}
                                    </div>
                                  )}>
                                    <button type="button" className="cw-cal-more" aria-label={`${group.items.length} more at ${String(Math.floor(group.from / 60)).padStart(2, '0')}:${String(group.from % 60).padStart(2, '0')}`}
                                      style={{ top: `${((group.from % 60) / 60) * HOUR_PX}px`, width: MORE_PX - 2 }} onClick={(e) => e.stopPropagation()}>+{group.items.length}</button>
                                  </Popover>
                                ))}
                              </div>
                            );
                          })}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

          </div>
        </>
      )}
      {creating ? (
        <ScheduleEditor
          key={creating.start} item={null} kind={creating.kind} onKindChange={(kind) => setCreating({ ...creating, kind })} start={creating.start} end={creating.end}
          people={people} projects={projects} fixedProject={scope === 'project' && currentProjectId ? { projectId: currentProjectId, name: currentProjectName ?? 'This Project' } : undefined}
          canCreateOrgWide={actorRole === 'owner' || actorRole === 'admin'} findConflicts={actions.findConflicts} onCancel={() => setCreating(null)}
          onSave={async (input, _changed, offsets) => {
            const created = await actions.create(input);
            select(created.id);
            // The item is saved whatever happens to its reminders, so a failure here must not look like a failed save.
            for (const relativeOffsetMinutes of offsets) {
              await actions.addReminder(created.id, { reminderKind: 'relative', relativeOffsetMinutes }).catch(() => setErrorBanner('It was saved, but a reminder could not be added.'));
            }
          }}
        />
      ) : selectedItem && editing ? (
        <ScheduleEditor
          key={selectedItem.id} item={selectedItem} kind={selectedItem.itemKind} start="" end="" people={people} projects={projects} canCreateOrgWide={false}
          findConflicts={actions.findConflicts} onCancel={() => setEditing(false)}
          onSave={(_input, changed) => saveChanges(selectedItem, changed)}
        />
      ) : selectedItem ? (
        <ScheduleItemDetails
          key={selectedItem.id} item={selectedItem} conflict={conflictMap.has(selectedItem.id)} isRestricted={isRestricted} actions={actions} onEdit={() => setEditing(true)} onAddToBoard={() => onAddToBoard(selectedItem)} onCopyLink={() => onCopyLink(selectedItem.id)} onAsk={setPendingAction}
          onConverted={() => notify('Converted to meeting', () => actions.undoConvert(selectedItem.id))}
          onOpenInMeetings={onOpenInMeetings ? () => onOpenInMeetings(selectedItem.id) : undefined} onClose={() => select(null)}
        />
      ) : null}
      <ScheduleActionDialog action={pendingAction} onClose={() => setPendingAction(null)} />
      <ContextMenu
        open={Boolean(slotMenu)}
        x={slotMenu?.x ?? 0}
        y={slotMenu?.y ?? 0}
        ariaLabel="Calendar slot actions"
        onClose={() => setSlotMenu(null)}
        items={slotMenu ? [
          ...(canCreate && !isRestricted ? [
            { id: 'slot-ctx-event', group: 'create', label: 'New Event', icon: <ScheduleIcon size={14} />, onSelect: () => { const s = slotMenu; setSlotMenu(null); openNewPopover('event', s.dateIso, s.hour, 1, s.minute ?? 0); } },
            { id: 'slot-ctx-meeting', group: 'create', label: 'New Meeting', icon: <MeetingsIcon size={14} />, onSelect: () => { const s = slotMenu; setSlotMenu(null); openNewPopover('meeting', s.dateIso, s.hour, 1, s.minute ?? 0); } },
            { id: 'slot-ctx-reminder', group: 'create', label: 'New Reminder', icon: <BellIcon size={14} />, onSelect: () => { setSlotMenu(null); openNewReminder(); } }
          ] : []),
          { id: 'slot-ctx-refresh', group: 'refresh', label: 'Refresh', hint: 'F5', onSelect: () => { setSlotMenu(null); triggerUniversalRefresh(); } }
        ] : []}
      />
      <ContextMenu
        open={Boolean(itemMenu)}
        x={itemMenu?.x ?? 0}
        y={itemMenu?.y ?? 0}
        ariaLabel={itemMenu ? `Actions for ${itemMenu.item.title}` : 'Schedule item actions'}
        onClose={() => setItemMenu(null)}
        items={itemMenu ? [
          { id: 'sched-item-open', group: 'open', label: itemMenu.item.itemKind === 'meeting' ? 'Open Meeting' : 'Open Details', onSelect: () => { const id = itemMenu.item.id; setItemMenu(null); select(id); } },
          ...(itemMenu.item.itemKind === 'meeting' && onOpenInMeetings ? [{ id: 'sched-item-meetings', group: 'open', label: 'Open in Meetings', onSelect: () => { const id = itemMenu.item.id; setItemMenu(null); onOpenInMeetings(id); } }] : []),
          ...(!isRestricted && itemMenu.item.permissions.canEdit ? [{ id: 'sched-item-edit', group: 'edit', label: 'Edit', onSelect: () => { const id = itemMenu.item.id; setItemMenu(null); select(id); setEditing(true); } }] : []),
          { id: 'sched-item-board', group: 'share', label: 'Add to Board', onSelect: () => { const it = itemMenu.item; setItemMenu(null); onAddToBoard(it); } },
          { id: 'sched-item-link', group: 'share', label: 'Copy Link', onSelect: () => { const id = itemMenu.item.id; setItemMenu(null); onCopyLink(id); } },
          ...(!isRestricted && itemMenu.item.permissions.canDelete ? [{
            id: 'sched-item-delete',
            group: 'danger',
            label: itemMenu.item.itemKind === 'meeting' ? 'Delete Meeting' : 'Delete Event',
            danger: true,
            onSelect: () => {
              const it = itemMenu.item;
              setItemMenu(null);
              setPendingAction({
                title: `Move “${it.title}” to Trash?`,
                confirmLabel: 'Confirm',
                destructive: true,
                repeating: repeats(it),
                kind: it.itemKind,
                run: (deleteScope) => actions.trash(it.id, deleteScope).then(() => { if (selectedItem?.id === it.id) select(null); })
              });
            }
          }] : [])
        ] : []}
      />
      <ContextMenu
        open={Boolean(workspaceMenu)}
        x={workspaceMenu?.x ?? 0}
        y={workspaceMenu?.y ?? 0}
        ariaLabel={activeTab === 'reminders' ? 'Reminders workspace actions' : 'Schedule workspace actions'}
        onClose={() => setWorkspaceMenu(null)}
        items={activeTab === 'reminders' ? [
          ...(canCreate && !isRestricted ? [{ id: 'rem-ctx-new', group: 'create', label: 'New Reminder', icon: <BellIcon size={14} />, onSelect: () => { setWorkspaceMenu(null); openNewReminder(); } }] : []),
          ...(!isRestricted ? [{ id: 'rem-ctx-trash', group: 'manage', label: 'Trash', onSelect: () => { setWorkspaceMenu(null); setDeletedOpen(true); } }] : []),
          { id: 'rem-ctx-refresh', group: 'refresh', label: 'Refresh', hint: 'F5', onSelect: () => { setWorkspaceMenu(null); triggerUniversalRefresh(); } }
        ] : [
          ...(canCreate && !isRestricted ? [
            { id: 'sched-ctx-event', group: 'create', label: 'New Event', icon: <ScheduleIcon size={14} />, onSelect: () => { setWorkspaceMenu(null); openNewPopover('event'); } },
            { id: 'sched-ctx-meeting', group: 'create', label: 'New Meeting', icon: <MeetingsIcon size={14} />, onSelect: () => { setWorkspaceMenu(null); openNewPopover('meeting'); } },
            { id: 'sched-ctx-reminder', group: 'create', label: 'New Reminder', icon: <BellIcon size={14} />, onSelect: () => { setWorkspaceMenu(null); openNewReminder(); } }
          ] : []),
          { id: 'sched-ctx-today', group: 'nav', label: 'Go to Today', onSelect: () => { setWorkspaceMenu(null); setCursorDate((cur) => navigateCalendarCursor(cur, prefs.calendarView, 'today', todayCursor())); } },
          { id: 'sched-ctx-month', group: 'view', label: prefs.calendarView === 'month' ? 'Month View ✓' : 'Month View', onSelect: () => { setWorkspaceMenu(null); void onUpdatePreferences({ calendarView: 'month' }); } },
          { id: 'sched-ctx-week', group: 'view', label: prefs.calendarView === 'week' ? 'Week View ✓' : 'Week View', onSelect: () => { setWorkspaceMenu(null); void onUpdatePreferences({ calendarView: 'week' }); } },
          { id: 'sched-ctx-agenda', group: 'view', label: prefs.calendarView === 'agenda' ? 'Agenda View ✓' : 'Agenda View', onSelect: () => { setWorkspaceMenu(null); void onUpdatePreferences({ calendarView: 'agenda' }); } },
          ...(!isRestricted ? [{ id: 'sched-ctx-trash', group: 'manage', label: 'Trash', onSelect: () => { setWorkspaceMenu(null); setDeletedOpen(true); } }] : []),
          { id: 'sched-ctx-refresh', group: 'refresh', label: 'Refresh', hint: 'F5', onSelect: () => { setWorkspaceMenu(null); triggerUniversalRefresh(); } }
        ]}
      />
    </section>
  );
};
