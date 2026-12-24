import React, { useEffect, useId, useMemo, useState } from 'react';
import dayjs, { type Dayjs } from 'dayjs';
import { Checkbox, DatePicker, Input, Select } from 'antd';
import {
  localDateTimeInZone, resolveZonedLocalDateTimeToUtc, validateScheduleWhen,
  type RecurrenceRule, type ScheduleItemKind, type ScheduleItemSummary
} from '@cwos/domain';
import { Button } from '../components/Button';
import { SidePanel } from '../components/SidePanel';
import { SemanticBanner, StatusTag } from '../components/DesignSystemPrimitives';
import { SegmentedControl } from '../components/SegmentedControl';
import { Field } from '../tasks/TaskParts';
import { RepeatFields } from './RepeatFields';
import { messageOf, type ScheduleItemActions, type ScheduleItemInput, type ScheduleParticipantInput, type SchedulePeople } from './scheduleActions';

export const VIEWER_ZONE = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
const ZONES = [...new Set([VIEWER_ZONE, 'UTC', ...Intl.supportedValuesOf('timeZone')])].map((zone) => ({ value: zone, label: zone.replaceAll('_', ' ') }));
const WALL = 'YYYY-MM-DDTHH:mm';
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const REMINDER_CHOICES = [
  { value: -10, label: '10 minutes before' }, { value: -30, label: '30 minutes before' }, { value: -60, label: '1 hour before' }, { value: -1440, label: '1 day before' }
];

const wallTime = (instant: string, zone: string) => {
  const { date, time } = localDateTimeInZone(new Date(instant).toISOString(), zone);
  return `${date}T${time}`;
};
const instantOf = (wall: string, zone: string) => resolveZonedLocalDateTimeToUtc(wall.slice(0, 10), wall.slice(11, 16), zone).utcIso;

type Person = ScheduleParticipantInput & { key: string; label: string };
const keyOf = (p: { kind: string; membershipId?: string | null; teamId?: string | null; email?: string | null }) =>
  p.kind === 'member' ? `m:${p.membershipId}` : p.kind === 'team' ? `t:${p.teamId}` : `e:${p.email?.toLowerCase()}`;

export interface ScheduleEditorProps {
  /** Null when creating. */
  item: ScheduleItemSummary | null;
  kind: ScheduleItemKind;
  /** Event or Meeting can be chosen only while creating in Schedule. */
  onKindChange?: (kind: ScheduleItemKind) => void;
  start: string;
  end: string;
  people: SchedulePeople;
  projects: Array<{ projectId: string; name: string; canEdit: boolean }>;
  /** Fixed Project when created inside a Project. */
  fixedProject?: { projectId: string; name: string };
  canCreateOrgWide: boolean;
  findConflicts: ScheduleItemActions['findConflicts'];
  onSave: (input: ScheduleItemInput, changed: Partial<ScheduleItemInput>, reminderOffsets: number[]) => Promise<void>;
  onCancel: () => void;
}

/** The one form for an Event or Meeting, new or existing. Saving sends nothing (UX §25.3 to §25.6). */
export const ScheduleEditor: React.FC<ScheduleEditorProps> = ({
  item, kind, onKindChange, start, end, people, projects, fixedProject, canCreateOrgWide, findConflicts, onSave, onCancel
}) => {
  const [expanded, setExpanded] = useState(Boolean(item));
  const [title, setTitle] = useState(item?.title ?? '');
  const [allDay, setAllDay] = useState(item?.isAllDay ?? false);
  const [zone, setZone] = useState(item?.timezone ?? VIEWER_ZONE);
  const [from, setFrom] = useState(() => (item?.isAllDay ? `${item.allDayStartDate}T09:00` : item ? wallTime(item.startsAt, item.timezone) : start));
  const [to, setTo] = useState(() => (item?.isAllDay ? `${item.allDayEndDate ?? item.allDayStartDate}T10:00` : item ? wallTime(item.endsAt, item.timezone) : end));
  const [rule, setRule] = useState<RecurrenceRule | null>(item?.recurrenceRule?.frequency === 'never' ? null : (item?.recurrenceRule ?? null));
  const [location, setLocation] = useState(item?.location ?? '');
  const [linkUrl, setLinkUrl] = useState(item?.linkUrl ?? '');
  const [description, setDescription] = useState(item?.description ?? '');
  const [projectId, setProjectId] = useState(item ? (item.projectId ?? '') : (fixedProject?.projectId ?? ''));
  const [orgWide, setOrgWide] = useState(item?.isOrgWide ?? false);
  const [offsets, setOffsets] = useState<number[]>([]);
  const [chosen, setChosen] = useState<Person[]>(() => (item?.participants ?? []).filter((p) => !p.viaTeam && p.role !== 'organizer').map((p) => ({
    key: keyOf(p), label: p.displayName, kind: p.kind, membershipId: p.membershipId ?? undefined, teamId: p.teamId ?? undefined, contactPersonId: p.contactPersonId ?? undefined,
    email: p.kind === 'external' ? p.email ?? undefined : undefined, displayName: p.kind === 'external' ? p.displayName : undefined, role: p.role === 'optional' ? 'optional' : 'required'
  })));
  const [peopleTouched, setPeopleTouched] = useState(false);
  const [busyIds, setBusyIds] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const organiserId = item?.organizerMembershipId ?? people.myMembershipId;

  const known = useMemo(() => {
    const map = new Map<string, Person>();
    for (const m of people.members) if (m.membershipId !== organiserId) map.set(`m:${m.membershipId}`, { key: `m:${m.membershipId}`, label: m.displayName, kind: 'member', membershipId: m.membershipId, role: 'required' });
    for (const t of people.teams) map.set(`t:${t.teamId}`, { key: `t:${t.teamId}`, label: t.name, kind: 'team', teamId: t.teamId, role: 'required' });
    for (const c of people.contacts) map.set(`e:${c.email.toLowerCase()}`, { key: `e:${c.email.toLowerCase()}`, label: c.name, kind: 'external', contactPersonId: c.contactPersonId, email: c.email, displayName: c.name, role: 'required' });
    return map;
  }, [people, organiserId]);
  const options = useMemo(() => {
    const group = (label: string, kindOf: string) => ({
      label, options: [...known.values()].filter((p) => p.kind === kindOf).map((p) => ({ value: p.key, label: p.email ? `${p.label} (${p.email})` : p.label }))
    });
    return [group('Members', 'member'), group('Teams', 'team'), group('External Contacts', 'external')].filter((g) => g.options.length);
  }, [known]);

  const when = useMemo(() => ({
    startsAt: instantOf(allDay ? `${from.slice(0, 10)}T00:00` : from, zone), endsAt: instantOf(allDay ? `${to.slice(0, 10)}T23:59` : to, zone),
    allDayStartDate: allDay ? from.slice(0, 10) : null, allDayEndDate: allDay ? to.slice(0, 10) : null
  }), [allDay, from, to, zone]);

  const memberIds = chosen.flatMap((p) => (p.membershipId ? [p.membershipId] : [])).join(',');
  const findRef = React.useRef(findConflicts);
  findRef.current = findConflicts;
  const itemId = item?.id;
  useEffect(() => {
    setBusyIds([]);
    if (allDay || when.endsAt <= when.startsAt) return;
    let current = true;
    const membershipIds = [...memberIds.split(',').filter(Boolean), ...(organiserId ? [organiserId] : [])];
    const timer = setTimeout(() => {
      // Only a hint. When it cannot be checked, nothing is claimed.
      findRef.current({ membershipIds, startsAt: when.startsAt, endsAt: when.endsAt, excludeItemId: itemId }).then((ids) => { if (current) setBusyIds(ids); }, () => undefined);
    }, 300);
    return () => { current = false; clearTimeout(timer); };
  }, [memberIds, organiserId, when, allDay, itemId]);

  const choosePeople = (keys: string[]) => {
    const next: Person[] = [];
    for (const key of keys) {
      const existing = chosen.find((p) => p.key === key) ?? known.get(key);
      if (existing) next.push(existing);
      else if (EMAIL.test(key.trim())) {
        const email = key.trim();
        next.push(known.get(`e:${email.toLowerCase()}`) ?? { key: `e:${email.toLowerCase()}`, label: email, kind: 'external', email, role: 'required' });
      } else setError(`"${key}" is not a name in the list or an email address.`);
    }
    setPeopleTouched(true);
    setChosen([...new Map(next.map((p) => [p.key, p])).values()]);
  };

  const moveStart = (next: Dayjs | null) => {
    if (!next) return;
    setTo(next.add(dayjs(to).diff(dayjs(from)), 'ms').format(WALL));
    setFrom(next.format(WALL));
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    if (!title.trim()) return setError('Enter a title.');
    const check = validateScheduleWhen({ isAllDay: allDay, ...when });
    if (!check.valid) return setError(check.reason ?? 'The end must be after the start.');
    const input: ScheduleItemInput = {
      itemKind: kind, title: title.trim(), ...when, isAllDay: allDay, timezone: zone, description: kind === 'event' ? description : '', location, linkUrl,
      projectId: projectId || null, isOrgWide: orgWide, recurrenceRule: rule,
      participants: chosen.map(({ kind: k, membershipId, teamId, contactPersonId, email, displayName, role }) => ({ kind: k, membershipId, teamId, contactPersonId, email, displayName, role }))
    };
    const changed: Partial<ScheduleItemInput> = {};
    if (item) {
      const same = (a: string, b: string) => Date.parse(a) === Date.parse(b);
      if (input.title !== item.title) changed.title = input.title;
      if (input.location !== item.location) changed.location = input.location;
      if (input.linkUrl !== item.linkUrl) changed.linkUrl = input.linkUrl;
      if (kind === 'event' && input.description !== item.description) changed.description = input.description;
      if (input.projectId !== item.projectId && item.permissions.canSeeProjectRelationship) changed.projectId = input.projectId;
      const timeChanged = allDay !== item.isAllDay || zone !== item.timezone ||
        (allDay ? when.allDayStartDate !== item.allDayStartDate || when.allDayEndDate !== (item.allDayEndDate ?? item.allDayStartDate) : !same(when.startsAt, item.startsAt) || !same(when.endsAt, item.endsAt));
      if (timeChanged) Object.assign(changed, when, { isAllDay: allDay, timezone: zone });
      if (JSON.stringify(rule) !== JSON.stringify(item.recurrenceRule?.frequency === 'never' ? null : item.recurrenceRule)) changed.recurrenceRule = rule;
      if (peopleTouched) changed.participants = input.participants;
    }
    setSaving(true);
    try {
      await onSave(input, changed, offsets);
    } catch (cause) {
      setError(messageOf(cause, 'It could not be saved. Your changes are still here.'));
    } finally {
      setSaving(false);
    }
  };

  const picker = { allowClear: false, style: { width: '100%' }, showTime: allDay ? false as const : { format: 'HH:mm' }, format: allDay ? 'D MMM YYYY' : 'D MMM YYYY, HH:mm' };
  const conflicts = busyIds.map((id) => (id === people.myMembershipId ? 'You' : (people.members.find((m) => m.membershipId === id)?.displayName ?? 'Someone')));
  const formId = useId();
  const typed = JSON.stringify([title, allDay, zone, from, to, rule, location, linkUrl, description, projectId, orgWide, offsets, chosen.map((p) => [p.key, p.role])]);
  const [untouched] = useState(typed);
  return (
    <SidePanel title={`${item ? 'Edit' : 'New'} ${kind === 'meeting' ? 'Meeting' : 'Event'}`} testId="schedule-panel" onClose={onCancel} dirty={typed !== untouched} footer={(
      <>
        <Button variant="secondary" onClick={onCancel}>Cancel</Button>
        <Button type="submit" form={formId} variant="primary" disabled={saving}>{saving ? 'Saving…' : 'Save'}</Button>
      </>
    )}>
    <form id={formId} onSubmit={(e) => void submit(e)} data-testid="schedule-editor" style={{ display: 'flex', flexDirection: 'column', gap: '10px', fontSize: '13px' }}>
      {error ? <SemanticBanner tone="error" announce title={error} /> : null}
      {onKindChange ? (
        <SegmentedControl mode="group" ariaLabel="Type" value={kind} onChange={onKindChange} options={[{ id: 'event', label: 'Event' }, { id: 'meeting', label: 'Meeting' }]} />
      ) : null}
      <Field label="Title *"><Input autoFocus maxLength={300} value={title} onChange={(e) => setTitle(e.target.value)} /></Field>
      <Checkbox checked={allDay} onChange={(e) => setAllDay(e.target.checked)}>All day</Checkbox>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '8px' }}>
        <Field label="Starts"><DatePicker {...picker} aria-label="Starts" value={dayjs(from)} onChange={moveStart} /></Field>
        <Field label="Ends"><DatePicker {...picker} aria-label="Ends" value={dayjs(to)} onChange={(next: Dayjs | null) => next && setTo(next.format(WALL))} /></Field>
      </div>
      {!expanded && zone !== VIEWER_ZONE ? <span style={{ fontSize: '12px', color: 'var(--cw-text-secondary)' }}>Times are in {zone.replaceAll('_', ' ')}.</span> : null}
      <Field label="Participants">
        <Select mode="tags" aria-label="Participants" placeholder="Name, Team, Contact or email" value={chosen.map((p) => p.key)} options={options} optionFilterProp="label" onChange={choosePeople}
          tagRender={({ value, closable, onClose }) => {
            const label = chosen.find((p) => p.key === value)?.label ?? String(value);
            return <span className="cw-person-tag">{label}{closable ? <button type="button" aria-label={`Remove ${label}`} onMouseDown={(e) => e.preventDefault()} onClick={onClose}>×</button> : null}</span>;
          }} />
      </Field>
      {chosen.length ? (
        <ul aria-label="Chosen participants" style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: '4px' }}>
          {chosen.map((person) => (
            <li key={person.key} style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <span style={{ flex: 1, minWidth: 0, overflowWrap: 'anywhere' }}>{person.label}{person.kind === 'team' ? ' (Team)' : ''}</span>
              {person.membershipId && busyIds.includes(person.membershipId) ? <StatusTag tone="warning">Conflict</StatusTag> : null}
              <Checkbox checked={person.role === 'optional'} aria-label={`${person.label} is optional`}
                onChange={(e) => { setPeopleTouched(true); setChosen((all) => all.map((p) => (p.key === person.key ? { ...p, role: e.target.checked ? 'optional' : 'required' } : p))); }}>Optional</Checkbox>
            </li>
          ))}
        </ul>
      ) : null}
      {conflicts.length ? <span role="status" style={{ fontSize: '12px', color: 'var(--cw-text-secondary)' }}>Busy at this time: {conflicts.join(', ')}. You can still save.</span> : null}
      <Field label="Location"><Input maxLength={500} value={location} onChange={(e) => setLocation(e.target.value)} /></Field>

      {expanded ? (
        <>
          <RepeatFields value={rule} startDate={from.slice(0, 10)} onChange={setRule} />
          <Field label="Time zone"><Select showSearch aria-label="Time zone" value={zone} options={ZONES} optionFilterProp="label" onChange={setZone} /></Field>
          <Field label="Link"><Input maxLength={2000} value={linkUrl} onChange={(e) => setLinkUrl(e.target.value)} /></Field>
          {kind === 'event' ? <Field label="Description"><Input.TextArea rows={3} maxLength={10000} value={description} onChange={(e) => setDescription(e.target.value)} /></Field> : null}
          {!item || item.permissions.canSeeProjectRelationship ? (
            <Field label="Project">
              {!item && fixedProject ? <Input readOnly value={fixedProject.name} /> : (
                <Select aria-label="Project" value={projectId} disabled={orgWide} onChange={setProjectId} showSearch optionFilterProp="label"
                  options={[{ value: '', label: 'No Project' }, ...projects.filter((p) => p.canEdit || p.projectId === item?.projectId).map((p) => ({ value: p.projectId, label: p.name }))]} />
              )}
            </Field>
          ) : null}
          {item?.projectId && !projectId ? <SemanticBanner tone="advisory" title="People who see this only through the Project will no longer see it." /> : null}
          {!item ? (
            <Field label="Remind me">
              <Select mode="multiple" aria-label="Remind me" placeholder="No reminder" value={offsets} options={REMINDER_CHOICES} onChange={setOffsets} />
            </Field>
          ) : null}
          {!item && kind === 'event' && canCreateOrgWide && !fixedProject ? (
            <Checkbox checked={orgWide} onChange={(e) => { setOrgWide(e.target.checked); if (e.target.checked) setProjectId(''); }}>Show to everyone in the Organisation</Checkbox>
          ) : null}
        </>
      ) : null}

      <div><Button variant="ghost" aria-expanded={expanded} onClick={() => setExpanded((v) => !v)}>{expanded ? 'Fewer options' : 'More options'}</Button></div>
    </form>
    </SidePanel>
  );
};
