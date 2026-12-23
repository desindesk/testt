import { useItemDrag } from '../components/useItemDrag';
import { formatDate, formatDateTime, formatTime, localDateTime } from '../components/dateTime';
import { ToastUndoBanner } from '../components/StructureAndForms';
import { useWorkspaceShortcut, workspaceShortcutLabel } from '../components/workspaceShortcuts';
import React, { useMemo, useState } from 'react';
import {
  DEFAULT_SCHEDULE_VIEW_PREFERENCES,
  OrganisationRole,
  RecurrenceFrequency,
  ReminderOccurrenceView,
  RsvpStatus,
  ScheduleItemKind,
  ScheduleItemSummary,
  ScheduleTabMode,
  ScheduleViewPreferences,
  buildCalendarMonthGrid,
  detectPersonScheduleConflicts,
  formatCalendarRangeLabel,
  navigateCalendarCursor,
  preserveDurationOnStartChange,
  scheduleItemSpansDate,
  validateScheduleWhen
} from '@cwos/domain';
import { Button } from '../components/Button';
import { ListStatus, type ListLoadState } from '../components/Loading';
import { SemanticBanner, StatusTag } from '../components/DesignSystemPrimitives';
import { SegmentedControl } from '../components/SegmentedControl';
import dayjs from 'dayjs';
import { DatePicker, TimePicker, Input, Select, Checkbox, Button as AntButton } from 'antd';

export interface ScheduleMemberOption {
  membershipId: string;
  displayName: string;
}

export interface ScheduleTeamOption {
  teamId: string;
  name: string;
}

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
  orientationSummary?: string;
  items: ScheduleItemSummary[];
  preferences: ScheduleViewPreferences;
  members: ScheduleMemberOption[];
  teams: ScheduleTeamOption[];
  projects: ScheduleProjectOption[];
  onCreateItem: (input: {
    itemKind: ScheduleItemKind;
    title: string;
    startsAt: string;
    endsAt: string;
    isAllDay: boolean;
    allDayStartDate?: string | null;
    allDayEndDate?: string | null;
    timezone: string;
    description: string;
    location: string;
    linkUrl: string;
    projectId: string | null;
    isOrgWide: boolean;
    recurrenceRule?: {
      frequency: RecurrenceFrequency;
      interval: number;
      endKind: 'never' | 'until' | 'count';
    } | null;
    participants: Array<{
      kind: 'member' | 'team' | 'external';
      membershipId?: string;
      teamId?: string;
      email?: string;
      displayName?: string;
      role: 'required' | 'optional';
    }>;
  }) => Promise<void>;
  onUpdateItem: (itemId: string, patch: Record<string, unknown>) => Promise<void>;
  onSendInvitations: (itemId: string) => Promise<void>;
  onUpdateRsvp: (itemId: string, rsvpStatus: Exclude<RsvpStatus, 'not_sent'>) => Promise<void>;
  onConvertToMeeting: (itemId: string) => Promise<void>;
  onCancelItem: (itemId: string) => Promise<void>;
  onTrashItem: (itemId: string) => Promise<void>;
  onUpdatePreferences: (patch: Partial<ScheduleViewPreferences>) => Promise<void>;
  onOpenInMeetings?: (meetingId: string) => void;
  // Phase 15 — Reminders tab
  reminders?: {
    overdue: ReminderOccurrenceView[];
    upcoming: ReminderOccurrenceView[];
    past: ReminderOccurrenceView[];
  };
  onCreateReminder?: (input: {
    description: string;
    localDate: string;
    localTime: string;
    timezone: string;
    projectId: string | null;
    recurrenceRule?: { frequency: RecurrenceFrequency; interval: number; endKind: 'never' | 'until' | 'count' } | null;
  }) => Promise<void>;
  onDismissReminder?: (occurrenceId: string) => Promise<void>;
  onDeleteReminder?: (reminderId: string) => Promise<void>;
}

/** Calendar cells are keyed by date only, so the cursor is the viewer's local date held at UTC midnight. */
const todayCursor = () => new Date(`${localDateTime(Date.now()).slice(0, 10)}T00:00:00Z`);
const ZONE_LABEL = new Intl.DateTimeFormat('en-GB', { timeZoneName: 'short' }).formatToParts(new Date()).find((part) => part.type === 'timeZoneName')?.value ?? '';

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
  orientationSummary,
  items: storedItems,
  preferences,
  members,
  teams,
  projects,
  onCreateItem,
  onSendInvitations,
  onUpdateItem,
  onUpdateRsvp,
  onConvertToMeeting,
  onCancelItem,
  onTrashItem,
  onUpdatePreferences,
  onOpenInMeetings,
  reminders,
  onCreateReminder,
  onDismissReminder,
  onDeleteReminder
}) => {
  // Stored instants are UTC. Everything below reads the viewer's wall-clock time from these strings.
  const items = useMemo(
    () => storedItems.map((item) => ({ ...item, startsAt: localDateTime(item.startsAt), endsAt: localDateTime(item.endsAt) })),
    [storedItems]
  );
  const prefs = preferences ?? DEFAULT_SCHEDULE_VIEW_PREFERENCES;
  const [activeTab, setActiveTab] = useState<ScheduleTabMode>('calendar');
  const [cursorDate, setCursorDate] = useState<Date>(todayCursor);
  const [typeFilter, setTypeFilter] = useState<'all' | ScheduleItemKind>('all');
  const [projectFilter, setProjectFilter] = useState<string>('');
  const [participantFilter, setParticipantFilter] = useState<string>('');
  const [expandedMonthDays, setExpandedMonthDays] = useState<Record<string, boolean>>({});
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  // Compact New Popover state
  const [newOpen, setNewOpen] = useState(false);
  const [newExpanded, setNewExpanded] = useState(false);
  const [newKind, setNewKind] = useState<ScheduleItemKind>('event');
  const [newTitle, setNewTitle] = useState('');
  const [newIsAllDay, setNewIsAllDay] = useState(false);
  const [newStartsAt, setNewStartsAt] = useState(() => localDateTime(Date.now()));
  const [newEndsAt, setNewEndsAt] = useState(() =>
    localDateTime(Date.now() + 60 * 60 * 1000)
  );
  const [newLocation, setNewLocation] = useState('');
  const [newLinkUrl, setNewLinkUrl] = useState('');
  const [newDescription, setNewDescription] = useState('');
  const [newProjectId, setNewProjectId] = useState<string>(
    scope === 'project' ? (currentProjectId ?? '') : ''
  );
  const [newIsOrgWide, setNewIsOrgWide] = useState(false);
  const [newRepeat, setNewRepeat] = useState<RecurrenceFrequency>('never');
  const [newMemberIds, setNewMemberIds] = useState<string[]>([]);
  const [newTeamIds, setNewTeamIds] = useState<string[]>([]);
  const [newExternalEmail, setNewExternalEmail] = useState('');

  // Existing Item Popover state
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);
  const [selectedExpanded, setSelectedExpanded] = useState(false);

  // Phase 15 New Reminder state
  const [newRemOpen, setNewRemOpen] = useState(false);
  const [newRemDesc, setNewRemDesc] = useState('');
  const [newRemDate, setNewRemDate] = useState(() => localDateTime(Date.now()).slice(0, 10));
  const [newRemTime, setNewRemTime] = useState('');
  const [newRemTz, setNewRemTz] = useState(
    () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
  );
  const [newRemRepeat, setNewRemRepeat] = useState<RecurrenceFrequency>('never');

  const openNewReminder = () => {
    setActiveTab('reminders');
    setNewRemOpen(true);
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

  const conflictMap = useMemo(() => detectPersonScheduleConflicts(visibleItems), [visibleItems]);
  const selectedItem = visibleItems.find((i) => i.id === selectedItemId) ?? null;

  const canQuickCreate = canCreate && !isRestricted && !newOpen && !newRemOpen && !selectedItem;
  // A dragged item keeps its time and length and changes day. Repeating items are edited instead, because a drag
  // cannot say whether it means one date or the whole series.
  const drag = useItemDrag<{ item: ScheduleItemSummary; from: string }>();
  const [moved, setMoved] = useState<{ itemId: string; title: string; days: number } | null>(null);
  const shiftItem = async (item: ScheduleItemSummary, days: number) => {
    const shift = (iso: string) => new Date(Date.parse(iso) + days * 86_400_000).toISOString();
    const shiftDate = (date: string | null) => (date ? shift(`${date}T00:00:00.000Z`).slice(0, 10) : null);
    await onUpdateItem(item.id, {
      startsAt: shift(item.startsAt), endsAt: shift(item.endsAt), expectedRevision: item.rowRevision,
      ...(item.isAllDay ? { allDayStartDate: shiftDate(item.allDayStartDate), allDayEndDate: shiftDate(item.allDayEndDate) } : {})
    });
  };
  const runShift = (item: ScheduleItemSummary, days: number, undoable: boolean) => {
    setErrorBanner(null);
    setMoved(null);
    shiftItem(item, days).then(
      () => { if (undoable) setMoved({ itemId: item.id, title: item.title, days }); },
      (error: unknown) => setErrorBanner(error instanceof Error ? error.message : 'The item could not be moved.'));
  };
  const itemDrag = (item: ScheduleItemSummary, from: string) =>
    drag.source(item.permissions.canEdit && !isRestricted && !item.recurrenceRule && !item.seriesId && item.status !== 'cancelled', () => [{ item, from }]);
  const dayTarget = (key: string, dayIso: string) => drag.target(key, ([held]) => (held && held.from !== dayIso ? 'move' : null),
    ([held]) => { if (held) runShift(held.item, Math.round((Date.parse(dayIso) - Date.parse(held.from)) / 86_400_000), true); });

  useWorkspaceShortcut('createEvent', canQuickCreate, () => openNewPopover('event'));
  useWorkspaceShortcut('createReminder', canQuickCreate && Boolean(onCreateReminder), openNewReminder);

  const todayIso = useMemo(() => localDateTime(Date.now()).slice(0, 10), []);

  const weekDays = useMemo(() => {
    const start = startOfWeekUtc(cursorDate);
    return Array.from({ length: 7 }, (_, idx) => {
      const d = new Date(start.getTime());
      d.setUTCDate(start.getUTCDate() + idx);
      return d.toISOString().slice(0, 10);
    });
  }, [cursorDate]);

  const weekHours = useMemo(() => {
    const starts = visibleItems
      .filter((item) => !item.isAllDay && weekDays.some((day) => scheduleItemSpansDate(item, day)))
      .map((item) => Number(item.startsAt.slice(11, 13)));
    const first = Math.min(8, ...starts);
    return Array.from({ length: Math.max(18, ...starts) - first + 1 }, (_, idx) => first + idx);
  }, [visibleItems, weekDays]);

  const monthGrid = useMemo(
    () => buildCalendarMonthGrid(cursorDate.getUTCFullYear(), cursorDate.getUTCMonth(), todayIso, 1),
    [cursorDate, todayIso]
  );

  const rangeLabel = useMemo(
    () => formatCalendarRangeLabel(cursorDate, prefs.calendarView, weekDays),
    [cursorDate, prefs.calendarView, weekDays]
  );

  const agendaGroups = useMemo(() => {
    const map = new Map<string, ScheduleItemSummary[]>();
    for (const item of visibleItems) {
      const day = item.allDayStartDate ?? item.startsAt.slice(0, 10);
      if (!map.has(day)) map.set(day, []);
      map.get(day)!.push(item);
    }
    return Array.from(map.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, list]) => ({
        date,
        items: list.sort((a, b) => {
          if (a.isAllDay && !b.isAllDay) return -1;
          if (!a.isAllDay && b.isAllDay) return 1;
          return a.startsAt.localeCompare(b.startsAt);
        })
      }));
  }, [visibleItems]);

  const openNewPopover = (kind: ScheduleItemKind, prefillDate?: string, prefillHour?: number) => {
    setErrorBanner(null);
    setSelectedItemId(null);
    setActiveTab('calendar');
    setNewKind(kind);
    setNewTitle('');
    setNewExpanded(false);
    setNewLocation('');
    setNewLinkUrl('');
    setNewDescription('');
    setNewIsOrgWide(false);
    setNewRepeat('never');
    setNewMemberIds([]);
    setNewTeamIds([]);
    setNewExternalEmail('');
    setNewProjectId(scope === 'project' ? (currentProjectId ?? '') : '');
    if (prefillDate) {
      const startHour = prefillHour !== undefined ? String(prefillHour).padStart(2, '0') : '09';
      const endHour = prefillHour !== undefined ? String(Math.min(23, prefillHour + 1)).padStart(2, '0') : '10';
      setNewStartsAt(`${prefillDate}T${startHour}:00`);
      setNewEndsAt(`${prefillDate}T${endHour}:00`);
    }
    setNewOpen(true);
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorBanner(null);
    if (!newTitle.trim()) {
      setErrorBanner('Title is required.');
      return;
    }
    const startsIso = new Date(newStartsAt).toISOString();
    const endsIso = new Date(newEndsAt).toISOString();
    const whenCheck = validateScheduleWhen({
      isAllDay: newIsAllDay,
      startsAt: startsIso,
      endsAt: endsIso,
      allDayStartDate: newIsAllDay ? newStartsAt.slice(0, 10) : null,
      allDayEndDate: newIsAllDay ? newEndsAt.slice(0, 10) : null
    });
    if (!whenCheck.valid) {
      setErrorBanner(whenCheck.reason ?? 'Invalid date/time range');
      return;
    }
    const participants: Parameters<ScheduleWorkspaceProps['onCreateItem']>[0]['participants'] = [
      ...newMemberIds.map((id) => ({ kind: 'member' as const, membershipId: id, role: 'required' as const })),
      ...newTeamIds.map((id) => ({ kind: 'team' as const, teamId: id, role: 'required' as const }))
    ];
    if (newExternalEmail.trim()) {
      participants.push({
        kind: 'external',
        email: newExternalEmail.trim(),
        role: 'required'
      });
    }
    try {
      await onCreateItem({
        itemKind: newKind,
        title: newTitle.trim(),
        startsAt: startsIso,
        endsAt: endsIso,
        isAllDay: newIsAllDay,
        allDayStartDate: newIsAllDay ? newStartsAt.slice(0, 10) : null,
        allDayEndDate: newIsAllDay ? newEndsAt.slice(0, 10) : null,
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
        description: newKind === 'event' ? newDescription : '',
        location: newLocation,
        linkUrl: newLinkUrl,
        projectId: scope === 'project' ? (currentProjectId ?? null) : newProjectId || null,
        isOrgWide: newIsOrgWide,
        recurrenceRule:
          newRepeat === 'never' ? null : { frequency: newRepeat, interval: 1, endKind: 'never' },
        participants
      });
      setNewOpen(false);
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Failed to save scheduled item');
    }
  };

  return (
    <section style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
      {/* Header + Calendar / Reminders Tabs */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <h1 style={{ margin: 0, fontSize: '20px', fontWeight: 600 }}>
            {scope === 'project' ? 'Project Schedule' : 'Schedule'}
          </h1>
          {scope === 'project' && activeTab === 'calendar' && orientationSummary ? (
            <p
              data-testid="project-schedule-orientation"
              style={{ margin: '4px 0 0', fontSize: '13px', color: 'var(--cw-text-secondary)' }}
            >
              {orientationSummary}
            </p>
          ) : null}
        </div>

        <SegmentedControl
          ariaLabel="Schedule tabs"
          value={activeTab}
          onChange={setActiveTab}
          options={[
            { id: 'calendar', label: 'Calendar' },
            { id: 'reminders', label: 'Reminders' }
          ]}
        />
      </div>

      {activeTab === 'reminders' ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', fontSize: '13px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h2 style={{ margin: 0, fontSize: '15px' }}>Reminders</h2>
            {canCreate && !isRestricted && onCreateReminder ? (
              <Button variant="primary" size="sm" title={workspaceShortcutLabel('createReminder')} onClick={openNewReminder}>
                + New Reminder
              </Button>
            ) : null}
          </div>

          {newRemOpen && onCreateReminder ? (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!newRemDesc.trim() || !newRemDate || !newRemTime) return;
                await onCreateReminder({
                  description: newRemDesc.trim(),
                  localDate: newRemDate,
                  localTime: newRemTime,
                  timezone: newRemTz,
                  projectId: scope === 'project' ? (currentProjectId ?? null) : null,
                  recurrenceRule:
                    newRemRepeat === 'never'
                      ? null
                      : { frequency: newRemRepeat, interval: 1, endKind: 'never' }
                });
                setNewRemDesc('');
                setNewRemTime('');
                setNewRemOpen(false);
              }}
              style={{
                border: '1px solid var(--cw-border-subtle)',
                borderRadius: 'var(--cw-radius-md)',
                padding: '12px',
                background: 'var(--cw-bg-surface)',
                display: 'flex',
                flexDirection: 'column',
                gap: '8px',
                maxWidth: '480px'
              }}
            >
              <Input
                required
                placeholder="Reminder description *"
                value={newRemDesc}
                onChange={(e) => setNewRemDesc(e.target.value)}
              />
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                <DatePicker
                  style={{ width: '100%' }}
                  value={newRemDate ? dayjs(newRemDate) : null}
                  onChange={(_date, dateString) => setNewRemDate(typeof dateString === 'string' ? dateString : '')}
                  placeholder="Select Date"
                />
                <TimePicker
                  style={{ width: '100%' }}
                  format="HH:mm"
                  value={newRemTime ? dayjs(newRemTime, 'HH:mm') : null}
                  onChange={(_t, timeStr) => setNewRemTime(typeof timeStr === 'string' ? timeStr : '')}
                  placeholder="Select Time"
                />
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                <Input
                  aria-label="Timezone"
                  value={newRemTz}
                  onChange={(e) => setNewRemTz(e.target.value)}
                  placeholder="IANA timezone (e.g. UTC)"
                />
                <Select style={{ minWidth: 120 }}
                  aria-label="Repeat"
                  value={newRemRepeat}
                  onChange={(value: string) => setNewRemRepeat(value as RecurrenceFrequency)}
                >
                  <Select.Option value="never">Does not repeat</Select.Option>
                  <Select.Option value="daily">Daily</Select.Option>
                  <Select.Option value="weekly">Weekly</Select.Option>
                  <Select.Option value="monthly">Monthly</Select.Option>
                </Select>
              </div>
              <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
                <Button variant="secondary" size="sm" onClick={() => setNewRemOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" variant="primary" size="sm">
                  Save Reminder
                </Button>
              </div>
            </form>
          ) : null}

          {(
            [
              ['Overdue', reminders?.overdue ?? [], true],
              ['Upcoming', reminders?.upcoming ?? [], true],
              ['Past', reminders?.past ?? [], false]
            ] as const
          ).map(([label, list, allowDismiss]) => (
            <div key={label} style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              <h3 style={{ margin: 0, fontSize: '12px', color: 'var(--cw-text-secondary)', textTransform: 'uppercase' }}>
                {label} ({list.length})
              </h3>
              {loadState !== 'ready' ? (
                <ListStatus state={loadState} label="Reminders" onRetry={onReload} />
              ) : list.length === 0 ? (
                <div style={{ color: 'var(--cw-text-secondary)', fontSize: '12px' }}>No {label.toLowerCase()} reminders.</div>
              ) : (
                list.map((r) => (
                  <div
                    key={r.occurrenceId}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      padding: '8px 10px',
                      border: '1px solid var(--cw-border-subtle)',
                      borderRadius: 'var(--cw-radius-sm)',
                      background: 'var(--cw-bg-surface)'
                    }}
                  >
                    <div>
                      <div style={{ fontWeight: 500, color: 'var(--cw-text-primary)' }}>
                        {r.description}
                        {r.isRecurring ? (
                          <span aria-label="Repeats" style={{ marginLeft: '6px', color: 'var(--cw-ai)', fontWeight: 600 }}>
                            ↻
                          </span>
                        ) : null}
                      </div>
                      <div style={{ fontSize: '12px', color: 'var(--cw-text-secondary)' }}>
                        {formatDateTime(r.scheduledAt)}
                        {formatTime(r.scheduledAt) !== formatTime(r.scheduledAt, r.timezone) ? ` (${formatTime(r.scheduledAt, r.timezone)} ${r.timezone})` : ''}
                        {r.sourceKind === 'standalone' ? '' : ` · ${r.sourceKind.charAt(0).toUpperCase()}${r.sourceKind.slice(1).replaceAll('_', ' ')}`}
                        {r.deliveryStatus === 'delivered_late' && r.deliveredAt
                          ? ` · Delivered late ${formatDateTime(r.deliveredAt)}`
                          : ''}
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: '6px' }}>
                      {allowDismiss && onDismissReminder ? (
                        <Button variant="secondary" size="sm" onClick={() => void onDismissReminder(r.occurrenceId)}>
                          Dismiss
                        </Button>
                      ) : null}
                      {!isRestricted && onDeleteReminder ? (
                        <Button
                          variant="danger"
                          size="sm"
                          onClick={() => void onDeleteReminder(r.reminderId)}
                        >
                          Delete
                        </Button>
                      ) : null}
                    </div>
                  </div>
                ))
              )}
            </div>
          ))}
        </div>
      ) : (
        <>
          {/* Calendar Toolbar: Today · Prev/Next · Range · Month/Week/Agenda · Filters · + New */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', fontSize: '13px' }}>
            <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setCursorDate((cur) => navigateCalendarCursor(cur, prefs.calendarView, 'today', todayCursor()))}
              >
                Today
              </Button>
              <Button
                variant="secondary"
                size="sm"
                aria-label="Previous"
                onClick={() => setCursorDate((cur) => navigateCalendarCursor(cur, prefs.calendarView, 'prev'))}
              >
                ‹
              </Button>
              <Button
                variant="secondary"
                size="sm"
                aria-label="Next"
                onClick={() => setCursorDate((cur) => navigateCalendarCursor(cur, prefs.calendarView, 'next'))}
              >
                ›
              </Button>
              <span data-testid="calendar-range-label" style={{ fontWeight: 600, marginLeft: '4px', color: 'var(--cw-text-primary)' }}>
                {rangeLabel}
              </span>
            </div>

            <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap', minWidth: 0, maxWidth: '100%' }}>
              <SegmentedControl
                mode="group"
                size="sm"
                ariaLabel="Calendar view"
                value={prefs.calendarView}
                onChange={(mode) => void onUpdatePreferences({ calendarView: mode })}
                options={[
                  { id: 'month', label: 'Month', testId: 'calendar-view-month' },
                  { id: 'week', label: 'Week', testId: 'calendar-view-week' },
                  { id: 'agenda', label: 'Agenda', testId: 'calendar-view-agenda' }
                ]}
              />

              <Select style={{ minWidth: 120 }}
                aria-label="Filter by Type"
                value={typeFilter}
                onChange={(value: string) => setTypeFilter(value as 'all' | ScheduleItemKind)}
              >
                <Select.Option value="all">All types</Select.Option>
                <Select.Option value="event">Events</Select.Option>
                <Select.Option value="meeting">Meetings</Select.Option>
              </Select>

              {scope === 'my_work' ? (
                <Select style={{ minWidth: 120 }}
                  aria-label="Filter by Project"
                  value={projectFilter}
                  onChange={(value: string) => setProjectFilter(value)}
                >
                  <Select.Option value="">All Projects</Select.Option>
                  <Select.Option value="__standalone__">Standalone</Select.Option>
                  {projects.map((p) => (
                    <Select.Option key={p.projectId} value={p.projectId}>
                      {p.name}
                    </Select.Option>
                  ))}
                </Select>
              ) : null}

              {members.length > 0 || teams.length > 0 ? (
                <Select style={{ minWidth: 120 }}
                  aria-label="Filter by Participant"
                  value={participantFilter}
                  onChange={(value: string) => setParticipantFilter(value)}
                >
                  <Select.Option value="">All Participants</Select.Option>
                  {members.map((m) => (
                    <Select.Option key={m.membershipId} value={m.membershipId}>
                      {m.displayName}
                    </Select.Option>
                  ))}
                  {teams.map((t) => (
                    <Select.Option key={t.teamId} value={t.teamId}>
                      Team: {t.name}
                    </Select.Option>
                  ))}
                </Select>
              ) : null}

              <Checkbox checked={prefs.showCancelled} onChange={(e) => void onUpdatePreferences({ showCancelled: e.target.checked })} style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '12px', color: 'var(--cw-text-primary)' }}>Show cancelled</Checkbox>

              <Checkbox checked={prefs.hideDeclined} onChange={(e) => void onUpdatePreferences({ hideDeclined: e.target.checked })} style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '12px', color: 'var(--cw-text-primary)' }}>Hide declined</Checkbox>

              {canCreate && !isRestricted ? (
                <>
                  <Button variant="primary" size="sm" title={workspaceShortcutLabel('createEvent')} onClick={() => openNewPopover('event')}>
                    + New Event
                  </Button>
                  <Button variant="secondary" size="sm" onClick={() => openNewPopover('meeting')}>
                    + New Meeting
                  </Button>
                </>
              ) : null}
            </div>
          </div>

          {moved ? (
            <ToastUndoBanner message={`Moved "${moved.title}" by ${Math.abs(moved.days)} ${Math.abs(moved.days) === 1 ? 'day' : 'days'}`} onDismiss={() => setMoved(null)}
              onUndo={() => { const current = items.find((i) => i.id === moved.itemId); if (current) runShift(current, -moved.days, false); }} />
          ) : null}
          {errorBanner ? (
            <SemanticBanner tone="error" announce title={errorBanner} />
          ) : null}

          <div style={{ display: 'flex', gap: '16px', alignItems: 'flex-start' }}>
            <div style={{ flex: 1, minWidth: 0 }}>
              {loadState !== 'ready' ? (
                <ListStatus state={loadState} label="Schedule" rowHeight={52} onRetry={onReload} />
              ) : prefs.calendarView === 'agenda' ? (
                <div data-testid="calendar-agenda-view" style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  {agendaGroups.length === 0 ? (
                    <div className="cw-empty-state" style={{ textAlign: 'center', color: 'var(--cw-text-secondary)', fontSize: '13px' }}>
                      No scheduled Events or Meetings in this view.
                    </div>
                  ) : (
                    agendaGroups.map((grp) => (
                      <div key={grp.date} style={{ border: '1px solid var(--cw-border-subtle)', borderRadius: 'var(--cw-radius-md)', padding: '10px 12px', background: 'var(--cw-bg-surface)' }}>
                        <h2 style={{ margin: '0 0 8px', fontSize: '13px', fontWeight: 600, color: 'var(--cw-text-strong)' }}>
                          {formatDate(grp.date)}
                        </h2>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                          {grp.items.map((item) => (
                            <div
                              key={item.id}
                              role="button"
                              tabIndex={0}
                              onClick={() => {
                                setNewOpen(false);
                                setSelectedItemId(item.id);
                                setSelectedExpanded(false);
                              }}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  setNewOpen(false);
                                  setSelectedItemId(item.id);
                                  setSelectedExpanded(false);
                                }
                              }}
                              style={{
                                display: 'flex',
                                justifyContent: 'space-between',
                                alignItems: 'center',
                                padding: '8px 10px',
                                borderRadius: 'var(--cw-radius-sm)',
                                border: `1px solid ${selectedItemId === item.id ? 'var(--cw-selection-border)' : 'var(--cw-border-subtle)'}`,
                                background: selectedItemId === item.id ? 'var(--cw-selection-bg)' : 'var(--cw-bg-daylight)',
                                cursor: 'pointer',
                                fontSize: '13px',
                                textDecoration: item.status === 'cancelled' ? 'line-through' : 'none'
                              }}
                            >
                              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                                <span style={{ color: 'var(--cw-text-secondary)' }}>
                                  {item.isAllDay ? 'All day' : item.startsAt.slice(11, 16)}
                                </span>
                                <strong style={{ color: 'var(--cw-text-primary)' }}>{item.title}</strong>
                                {item.itemKind === 'meeting' ? (
                                  <StatusTag tone="information">Meeting</StatusTag>
                                ) : null}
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
                              style={{
                                minHeight: '104px',
                                padding: '6px',
                                borderRight: cIdx < 6 ? '1px solid var(--cw-border-subtle)' : 'none',
                                background: cell.isToday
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
                                    setNewOpen(false);
                                    setSelectedItemId(item.id);
                                    setSelectedExpanded(false);
                                  }}
                                  style={{
                                    textAlign: 'left',
                                    padding: '2px 5px',
                                    borderRadius: '4px',
                                    border: `1px solid ${item.itemKind === 'meeting' ? 'var(--cw-cal-event-border)' : 'var(--cw-border-subtle)'}`,
                                    borderLeft: `1px solid ${item.itemKind === 'meeting' ? 'var(--cw-cal-event-accent)' : 'var(--cw-border-strong)'}`,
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
                    overflow: 'hidden',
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
                    <div style={{ padding: '8px 6px', fontSize: '11px', color: 'var(--cw-text-secondary)' }}>{ZONE_LABEL}</div>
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
                                setNewOpen(false);
                                setSelectedItemId(item.id);
                                setSelectedExpanded(false);
                              }}
                              style={{
                                textAlign: 'left',
                                padding: '2px 5px',
                                borderRadius: '4px',
                                border: `1px solid ${item.itemKind === 'meeting' ? 'var(--cw-cal-event-border)' : 'var(--cw-border-subtle)'}`,
                                borderLeft: `1px solid ${item.itemKind === 'meeting' ? 'var(--cw-cal-event-accent)' : 'var(--cw-border-strong)'}`,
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
                            minHeight: '42px'
                          }}
                        >
                          <div style={{ padding: '4px 6px', fontSize: '11px', color: 'var(--cw-text-secondary)' }}>
                            {hourLabel}
                          </div>
                          {weekDays.map((dayIso) => {
                            const slotItems = visibleItems.filter((item) => {
                              if (item.isAllDay) return false;
                              if (!scheduleItemSpansDate(item, dayIso)) return false;
                              return Number(item.startsAt.slice(11, 13)) === hour;
                            });
                            return (
                              <div
                                key={`${dayIso}-${hour}`}
                                {...dayTarget(`${dayIso}-${hour}`, dayIso)}
                                onClick={() => {
                                  if (canCreate && !isRestricted) {
                                    openNewPopover('event', dayIso, hour);
                                  }
                                }}
                                style={{
                                  borderLeft: '1px solid var(--cw-border-subtle)',
                                  padding: '2px 4px',
                                  display: 'flex',
                                  flexDirection: 'column',
                                  gap: '2px',
                                  cursor: canCreate && !isRestricted ? 'pointer' : 'default'
                                }}
                              >
                                {slotItems.map((item) => (
                                  <button
                                    key={item.id}
                                    type="button"
                                    className="cw-cal-block"
                                    {...itemDrag(item, dayIso)}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setNewOpen(false);
                                      setSelectedItemId(item.id);
                                      setSelectedExpanded(false);
                                    }}
                                    style={{
                                      textAlign: 'left',
                                      padding: '4px 6px',
                                      borderRadius: '4px',
                                      border: `1px solid ${item.itemKind === 'meeting' ? 'var(--cw-cal-event-border)' : 'var(--cw-border-subtle)'}`,
                                      borderLeft: `1px solid ${item.itemKind === 'meeting' ? 'var(--cw-cal-event-accent)' : 'var(--cw-border-strong)'}`,
                                      background: item.itemKind === 'meeting' ? 'var(--cw-cal-event-bg)' : 'var(--cw-bg-daylight)',
                                      color: item.itemKind === 'meeting' ? 'var(--cw-cal-event-text)' : 'var(--cw-text-primary)',
                                      fontSize: '11px',
                                      cursor: 'pointer',
                                      textDecoration: item.status === 'cancelled' ? 'line-through' : 'none'
                                    }}
                                  >
                                    <div style={{ fontWeight: 600 }}>{item.title}</div>
                                    <div style={{ fontSize: '10px', color: 'var(--cw-text-secondary)' }}>
                                      {item.startsAt.slice(11, 16)}–{item.endsAt.slice(11, 16)}
                                      {item.itemKind === 'meeting' ? ' · Meeting' : ''}
                                      {conflictMap.has(item.id) ? ' · Conflict' : ''}
                                    </div>
                                  </button>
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

            {/* Compact / Expanded New Popover */}
            {newOpen ? (
              <aside
                aria-label="New scheduled item"
                style={{
                  width: '360px',
                  maxWidth: '100%',
                  border: '1px solid var(--cw-border-subtle)',
                  borderRadius: 'var(--cw-radius-md)',
                  padding: '14px',
                  background: 'var(--cw-bg-surface)',
                  boxShadow: 'var(--cw-shadow-md)',
                  fontSize: '13px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '10px'
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <strong>New {newKind === 'meeting' ? 'Meeting' : 'Event'}</strong>
                  <Button variant="ghost" size="sm" onClick={() => setNewOpen(false)}>
                    Close
                  </Button>
                </div>

                <form onSubmit={handleCreateSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <Input
                    required
                    placeholder="Title"
                    value={newTitle}
                    onChange={(e) => setNewTitle(e.target.value)}
                  />

                  <Checkbox checked={newIsAllDay} onChange={(e) => setNewIsAllDay(e.target.checked)} style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>All day</Checkbox>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px' }}>
                    <DatePicker
                      showTime={!newIsAllDay ? { format: 'HH:mm' } : false}
                      format={newIsAllDay ? 'YYYY-MM-DD' : 'YYYY-MM-DD HH:mm'}
                      value={newStartsAt ? dayjs(newStartsAt) : null}
                      onChange={(d) => {
                        if (!d) return;
                        const val = newIsAllDay ? d.format('YYYY-MM-DD') : d.format('YYYY-MM-DDTHH:mm');
                        if (!newIsAllDay) {
                          const nextEnd = preserveDurationOnStartChange(
                            new Date(newStartsAt).toISOString(),
                            new Date(newEndsAt).toISOString(),
                            new Date(val).toISOString()
                          );
                          setNewStartsAt(val);
                          setNewEndsAt(localDateTime(nextEnd));
                        } else {
                          setNewStartsAt(`${val}T09:00`);
                        }
                      }}
                    />
                    <DatePicker
                      showTime={!newIsAllDay ? { format: 'HH:mm' } : false}
                      format={newIsAllDay ? 'YYYY-MM-DD' : 'YYYY-MM-DD HH:mm'}
                      value={newEndsAt ? dayjs(newEndsAt) : null}
                      onChange={(d) => {
                        if (!d) return;
                        setNewEndsAt(newIsAllDay ? `${d.format('YYYY-MM-DD')}T10:00` : d.format('YYYY-MM-DDTHH:mm'));
                      }}
                    />
                  </div>

                  <Input
                    placeholder="Location (optional)"
                    value={newLocation}
                    onChange={(e) => setNewLocation(e.target.value)}
                  />

                  <Select
                    mode="multiple"
                    allowClear
                    style={{ minWidth: 200 }}
                    placeholder="Participants (Members)"
                    aria-label="Participants (Members)"
                    value={newMemberIds}
                    onChange={(values: string[]) => setNewMemberIds(values)}
                  >
                    {members.map((m) => (
                      <Select.Option key={m.membershipId} value={m.membershipId}>
                        {m.displayName}
                      </Select.Option>
                    ))}
                  </Select>

                  <Button variant="ghost" size="sm" onClick={() => setNewExpanded((v) => !v)} style={{ alignSelf: 'flex-start' }}>
                    {newExpanded ? 'Less options' : 'More options'}
                  </Button>

                  {newExpanded ? (
                    <>
                      <Select style={{ minWidth: 120 }}
                        aria-label="Repeat"
                        value={newRepeat}
                        onChange={(value: string) => setNewRepeat(value as RecurrenceFrequency)}
                      >
                        <Select.Option value="never">Does not repeat</Select.Option>
                        <Select.Option value="daily">Daily</Select.Option>
                        <Select.Option value="weekly">Weekly</Select.Option>
                        <Select.Option value="monthly">Monthly</Select.Option>
                        <Select.Option value="yearly">Yearly</Select.Option>
                      </Select>

                      <Select
                    mode="multiple"
                    allowClear
                    style={{ minWidth: 200 }}
                    placeholder="Participants (Teams)"
                    aria-label="Participants (Teams)"
                    value={newTeamIds}
                    onChange={(values: string[]) => setNewTeamIds(values)}
                  >
                        {teams.map((tm) => (
                          <Select.Option key={tm.teamId} value={tm.teamId}>
                            {tm.name}
                          </Select.Option>
                        ))}
                      </Select>

                      <Input
                        type="email"
                        placeholder="External invitee email (optional)"
                        value={newExternalEmail}
                        onChange={(e) => setNewExternalEmail(e.target.value)}
                      />

                      <Input
                        placeholder="Link (optional)"
                        value={newLinkUrl}
                        onChange={(e) => setNewLinkUrl(e.target.value)}
                      />

                      {newKind === 'event' ? (
                        <Input.TextArea
                          rows={2}
                          placeholder="Description (optional)"
                          value={newDescription}
                          onChange={(e) => setNewDescription(e.target.value)}
                        />
                      ) : null}

                      {scope === 'project' ? (
                        <Input readOnly value={currentProjectName ?? 'Current Project'} />
                      ) : (
                        <Select style={{ minWidth: 120 }} value={newProjectId} onChange={(value: string) => setNewProjectId(value)}>
                          <Select.Option value="">No Project (Standalone)</Select.Option>
                          {projects
                            .filter((p) => p.canEdit)
                            .map((p) => (
                              <Select.Option key={p.projectId} value={p.projectId}>
                                {p.name}
                              </Select.Option>
                            ))}
                        </Select>
                      )}

                      {newKind === 'event' && (actorRole === 'owner' || actorRole === 'admin') ? (
                        <Checkbox checked={newIsOrgWide} onChange={(e) => setNewIsOrgWide(e.target.checked)} style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>Organisation-wide Event</Checkbox>
                      ) : null}
                    </>
                  ) : null}

                  <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '4px' }}>
                    <Button variant="secondary" size="sm" onClick={() => setNewOpen(false)}>
                      Cancel
                    </Button>
                    <Button type="submit" variant="primary" size="sm">
                      Save
                    </Button>
                  </div>
                </form>
              </aside>
            ) : null}

            {/* Existing Item Compact / Expanded Popover (Show more / Show less) */}
            {!newOpen && selectedItem ? (
              <aside
                aria-label="Scheduled item details"
                style={{
                  width: '360px',
                  maxWidth: '100%',
                  border: '1px solid var(--cw-border-subtle)',
                  borderRadius: 'var(--cw-radius-md)',
                  padding: '14px',
                  background: 'var(--cw-bg-surface)',
                  boxShadow: 'var(--cw-shadow-md)',
                  fontSize: '13px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '8px'
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <strong>{selectedItem.title}</strong>
                  <Button variant="ghost" size="sm" onClick={() => setSelectedItemId(null)}>
                    Close
                  </Button>
                </div>

                <div style={{ color: 'var(--cw-text-secondary)' }}>
                  {selectedItem.isAllDay
                    ? `All day · ${formatDate(selectedItem.allDayStartDate ?? selectedItem.startsAt)}`
                    : `${formatDateTime(selectedItem.startsAt)} – ${selectedItem.startsAt.slice(0, 10) === selectedItem.endsAt.slice(0, 10) ? formatTime(selectedItem.endsAt) : formatDateTime(selectedItem.endsAt)}`}
                </div>

                {selectedItem.location ? <div>Location: {selectedItem.location}</div> : null}
                {selectedItem.linkUrl ? <div>Link: {selectedItem.linkUrl}</div> : null}
                {selectedItem.permissions.canSeeProjectRelationship && selectedItem.projectName ? (
                  <div>Project: {selectedItem.projectName}</div>
                ) : null}

                {selectedItem.permissions.canRsvp ? (
                  <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                    <span>Your RSVP:</span>
                    {(['accepted', 'tentative', 'declined'] as const).map((st) => (
                      <Button
                        key={st}
                        variant={selectedItem.myRsvpStatus === st ? 'primary' : 'secondary'}
                        size="sm"
                        onClick={() => void onUpdateRsvp(selectedItem.id, st)}
                        style={{ textTransform: 'capitalize' }}
                      >
                        {st}
                      </Button>
                    ))}
                  </div>
                ) : null}

                {selectedItem.permissions.canSendInvitations && selectedItem.hasPendingSend ? (
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => void onSendInvitations(selectedItem.id)}
                  >
                    Send invitations / updates…
                  </Button>
                ) : null}

                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setSelectedExpanded((v) => !v)}
                  style={{ alignSelf: 'flex-start' }}
                >
                  {selectedExpanded ? 'Show less' : 'Show more'}
                </Button>

                {selectedExpanded ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', borderTop: '1px solid var(--cw-border-subtle)', paddingTop: '8px' }}>
                    <div>Organiser: {selectedItem.organizerDisplayName}</div>
                    {selectedItem.itemKind === 'event' && selectedItem.description ? (
                      <div>Description: {selectedItem.description}</div>
                    ) : null}
                    {selectedItem.participants.length > 0 ? (
                      <div>
                        Participants:{' '}
                        {selectedItem.participants
                          .map((p) => `${p.displayName} (${p.invitationState === 'not_sent' ? 'Not sent' : p.rsvpStatus})`)
                          .join(', ')}
                      </div>
                    ) : null}
                    <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: '4px' }}>
                      {selectedItem.itemKind === 'meeting' && onOpenInMeetings ? (
                        <Button variant="secondary" size="sm" onClick={() => onOpenInMeetings(selectedItem.id)}>
                          Open in Meetings
                        </Button>
                      ) : null}
                      {selectedItem.permissions.canConvertToMeeting ? (
                        <Button variant="secondary" size="sm" onClick={() => void onConvertToMeeting(selectedItem.id)}>
                          Convert to meeting
                        </Button>
                      ) : null}
                      {selectedItem.permissions.canCancel && selectedItem.status !== 'cancelled' ? (
                        <Button variant="secondary" size="sm" onClick={() => void onCancelItem(selectedItem.id)}>
                          Cancel item
                        </Button>
                      ) : null}
                      {selectedItem.permissions.canDelete ? (
                        <Button
                          variant="danger"
                          size="sm"
                          onClick={() => void onTrashItem(selectedItem.id)}
                        >
                          Delete
                        </Button>
                      ) : null}
                    </div>
                  </div>
                ) : null}
              </aside>
            ) : null}
          </div>
        </>
      )}
    </section>
  );
};
