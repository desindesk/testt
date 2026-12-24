import React, { useState } from 'react';
import dayjs from 'dayjs';
import { DatePicker, Input, Select, TimePicker } from 'antd';
import { describeRecurrence, resolveZonedLocalDateTimeToUtc, type RecurrenceRule, type ReminderOccurrenceView } from '@cwos/domain';
import { Button } from '../components/Button';
import { formatDate, formatDateTime, formatTime } from '../components/dateTime';
import { SemanticBanner } from '../components/DesignSystemPrimitives';
import { ListStatus, type ListLoadState } from '../components/Loading';
import { ConfirmDialog, Dialog } from '../components/Overlays';
import { OverflowMenu } from '../components/OverflowMenu';
import { workspaceShortcutLabel } from '../components/workspaceShortcuts';
import { Field } from '../tasks/TaskParts';
import { RepeatFields } from './RepeatFields';
import { VIEWER_ZONE } from './ScheduleEditor';
import { messageOf, type SchedulePeople } from './scheduleActions';

export interface ReminderInput {
  description: string;
  localDate: string;
  localTime: string;
  timezone: string;
  projectId: string | null;
  recurrenceRule: RecurrenceRule | null;
  recipientMembershipIds: string[];
  recipientTeamIds: string[];
}
export interface ReminderActions {
  create: (input: ReminderInput) => Promise<void>;
  update: (reminderId: string, input: Omit<ReminderInput, 'projectId'> & { expectedRevision: number }) => Promise<void>;
  dismiss: (occurrenceId: string) => Promise<void>;
  remove: (reminderId: string) => Promise<void>;
  openSource: (reminder: ReminderOccurrenceView) => void;
}
const SOURCE = { standalone: '', task: 'Task', event: 'Event', meeting: 'Meeting', project: 'Project' } as const;
const ZONES = [...new Set([VIEWER_ZONE, 'UTC', ...Intl.supportedValuesOf('timeZone')])].map((zone) => ({ value: zone, label: zone.replaceAll('_', ' ') }));

/** Details taken from a written request. Anything that was unclear is null and has to be chosen. */
export interface ReminderDraft { description: string; localDate: string | null; localTime: string | null; projectId: string | null }

export const ReminderEditor: React.FC<{
  reminder: ReminderOccurrenceView | null;
  draft?: ReminderDraft;
  people: SchedulePeople;
  projects: Array<{ projectId: string; name: string }>;
  fixedProjectId: string | null;
  actions: ReminderActions;
  onClose: () => void;
}> = ({ reminder, draft, people, projects, fixedProjectId, actions, onClose }) => {
  const edit = reminder?.edit ?? null;
  const me = people.myMembershipId;
  const [description, setDescription] = useState(reminder?.description ?? draft?.description ?? '');
  const [date, setDate] = useState(edit?.localDate ?? (draft ? draft.localDate ?? '' : dayjs().format('YYYY-MM-DD')));
  const [time, setTime] = useState(edit?.localTime ?? draft?.localTime ?? '');
  const [zone, setZone] = useState(reminder?.timezone ?? VIEWER_ZONE);
  const [rule, setRule] = useState<RecurrenceRule | null>(reminder?.recurrenceRule ?? null);
  const [projectId, setProjectId] = useState(reminder?.projectId ?? fixedProjectId ?? draft?.projectId ?? '');
  const [recipients, setRecipients] = useState<string[]>([
    ...(edit?.recipientMembershipIds ?? (me ? [me] : [])).map((id) => `m:${id}`), ...(edit?.recipientTeamIds ?? []).map((id) => `t:${id}`)
  ]);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const resolved = date && time ? resolveZonedLocalDateTimeToUtc(date, time, zone) : null;
  return (
    <Dialog open title={reminder ? 'Edit reminder' : 'New Reminder'} onClose={onClose}>
      <form data-testid="reminder-editor" style={{ display: 'flex', flexDirection: 'column', gap: '10px', fontSize: '13px' }} onSubmit={(e) => {
        e.preventDefault();
        if (!description.trim() || !date || !time) return setError('Enter a description, a date and a time.');
        if (!recipients.length) return setError('Choose at least one person or Team.');
        const input = {
          description: description.trim(), localDate: date, localTime: time, timezone: zone, recurrenceRule: rule,
          recipientMembershipIds: recipients.flatMap((r) => (r.startsWith('m:') ? [r.slice(2)] : [])), recipientTeamIds: recipients.flatMap((r) => (r.startsWith('t:') ? [r.slice(2)] : []))
        };
        setSaving(true);
        (reminder && edit ? actions.update(reminder.reminderId, { ...input, expectedRevision: edit.revision }) : actions.create({ ...input, projectId: projectId || null }))
          .then(onClose, (cause: unknown) => { setSaving(false); setError(messageOf(cause, 'It could not be saved. Your changes are still here.')); });
      }}>
        {error ? <SemanticBanner tone="error" announce title={error} /> : null}
        <Field label="Description *"><Input autoFocus maxLength={500} value={description} onChange={(e) => setDescription(e.target.value)} /></Field>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: '8px' }}>
          <Field label="Date *"><DatePicker aria-label="Date" allowClear={false} format="D MMM YYYY" value={date ? dayjs(date) : null} onChange={(next) => next && setDate(next.format('YYYY-MM-DD'))} /></Field>
          <Field label="Time *"><TimePicker aria-label="Time" format="HH:mm" needConfirm={false} value={time ? dayjs(time, 'HH:mm') : null} onChange={(next) => setTime(next ? next.format('HH:mm') : '')} /></Field>
        </div>
        {resolved?.dstKind === 'gap_shifted' ? <SemanticBanner tone="advisory" title={`The clocks change at this time. The reminder comes at ${formatDateTime(resolved.utcIso, zone)}.`} />
          : resolved && resolved.dstKind !== 'normal' ? <SemanticBanner tone="advisory" title="This time happens twice, because the clocks change. The reminder comes once, the first time." /> : null}
        <RepeatFields value={rule} startDate={date || dayjs().format('YYYY-MM-DD')} onChange={setRule} />
        <Field label="Recipients">
          <Select mode="multiple" aria-label="Recipients" value={recipients} onChange={setRecipients} optionFilterProp="label" options={[
            { label: 'Members', options: people.members.map((m) => ({ value: `m:${m.membershipId}`, label: m.membershipId === me ? `Me (${m.displayName})` : m.displayName })) },
            ...(people.teams.length ? [{ label: 'Teams', options: people.teams.map((t) => ({ value: `t:${t.teamId}`, label: t.name })) }] : [])
          ]} />
        </Field>
        {!reminder ? (
          <Field label="Project">
            <Select aria-label="Project" disabled={Boolean(fixedProjectId)} value={projectId} onChange={setProjectId} showSearch optionFilterProp="label"
              options={[{ value: '', label: 'No Project' }, ...projects.map((p) => ({ value: p.projectId, label: p.name }))]} />
          </Field>
        ) : null}
        <Field label="Time zone"><Select showSearch aria-label="Time zone" value={zone} options={ZONES} optionFilterProp="label" onChange={setZone} /></Field>
        {reminder?.isRecurring ? <span style={{ fontSize: '12px', color: 'var(--cw-text-secondary)' }}>Changes apply to this and all later dates.</span> : null}
        <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" disabled={saving}>{saving ? 'Saving…' : 'Save'}</Button>
        </div>
      </form>
    </Dialog>
  );
};

/** The Reminders tab of Schedule (UX §25.13). */
export const RemindersPanel: React.FC<{
  reminders: { overdue: ReminderOccurrenceView[]; upcoming: ReminderOccurrenceView[]; past: ReminderOccurrenceView[] };
  loadState: ListLoadState;
  onReload?: () => void;
  canCreate: boolean;
  isRestricted: boolean;
  people: SchedulePeople;
  projects: Array<{ projectId: string; name: string }>;
  fixedProjectId: string | null;
  actions: ReminderActions;
  /** Raised by the shell to open the form from a shortcut. */
  creating: boolean;
  onCreatingChange: (creating: boolean) => void;
}> = ({ reminders, loadState, onReload, canCreate, isRestricted, people, projects, fixedProjectId, actions, creating, onCreatingChange }) => {
  const [editing, setEditing] = useState<ReminderOccurrenceView | null>(null);
  const [removing, setRemoving] = useState<ReminderOccurrenceView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const act = (work: Promise<void>) => { setError(null); work.catch((cause: unknown) => setError(messageOf(cause, 'That did not work. Try again.'))); };
  const total = reminders.overdue.length + reminders.upcoming.length + reminders.past.length;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', fontSize: '13px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
        <h2 style={{ margin: 0, fontSize: '15px' }}>Reminders</h2>
        {canCreate && !isRestricted ? <Button variant="primary" size="sm" title={workspaceShortcutLabel('createReminder')} onClick={() => onCreatingChange(true)}>+ New Reminder</Button> : null}
      </div>
      {error ? <SemanticBanner tone="error" announce title={error} /> : null}
      {loadState !== 'ready' ? <ListStatus state={loadState} label="Reminders" onRetry={onReload} /> : null}
      {loadState === 'ready' && total === 0 ? <div className="cw-empty-state" style={{ textAlign: 'center', color: 'var(--cw-text-secondary)' }}>Your reminders will appear here.</div> : null}
      {loadState === 'ready' ? ([['Overdue', reminders.overdue], ['Upcoming', reminders.upcoming], ['Past', reminders.past]] as const).filter(([, rows]) => rows.length).map(([label, rows]) => (
        <section key={label} aria-label={label} style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
          <h3 style={{ margin: 0, fontSize: '12px', color: 'var(--cw-text-secondary)' }}>{label} ({rows.length})</h3>
          {rows.map((r) => {
            const menu = [
              ...(r.sourceAccessible && r.sourceId && r.sourceKind !== 'standalone' ? [{ id: 'open', label: `Open ${SOURCE[r.sourceKind]}`, onSelect: () => actions.openSource(r) }] : []),
              ...(r.edit && !isRestricted && label !== 'Past' ? [{ id: 'edit', label: 'Edit', onSelect: () => setEditing(r) }] : []),
              ...(!r.isAddressedByOther && !isRestricted ? [{ id: 'remove', label: 'Remove', destructive: true, onSelect: () => setRemoving(r) }] : [])
            ];
            return (
              <div key={r.occurrenceId} data-testid="reminder-row" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', padding: '8px 10px', border: '1px solid var(--cw-border-subtle)', borderRadius: 'var(--cw-radius-sm)', background: 'var(--cw-bg-surface)' }}>
                <div style={{ minWidth: 0, overflowWrap: 'anywhere' }}>
                  <div style={{ fontWeight: 500 }}>{r.description}</div>
                  <div style={{ fontSize: '12px', color: 'var(--cw-text-secondary)' }}>
                    {[
                      r.deliveryStatus === 'delivered_late' ? `Scheduled for ${formatDateTime(r.scheduledAt)}` : formatDateTime(r.scheduledAt),
                      formatTime(r.scheduledAt) !== formatTime(r.scheduledAt, r.timezone) ? `${formatTime(r.scheduledAt, r.timezone)} in ${r.timezone.replaceAll('_', ' ')}` : '',
                      SOURCE[r.sourceKind], r.isRecurring ? describeRecurrence(r.recurrenceRule, formatDate) : '', r.isAddressedByOther ? 'Set by someone else' : '',
                      r.deliveryStatus === 'delivered_late' && r.deliveredAt ? `Delivered late ${formatDateTime(r.deliveredAt)}` : '', r.cancelledAt ? 'Stopped' : r.dismissedAt ? 'Dismissed' : ''
                    ].filter(Boolean).join(' · ')}
                  </div>
                </div>
                <div style={{ display: 'flex', gap: '6px' }}>
                  {/* A date still to come has nothing to acknowledge yet. */}
                  {label === 'Overdue' && !isRestricted ? <Button variant="secondary" size="sm" aria-label={`Dismiss ${r.description}`} onClick={() => act(actions.dismiss(r.occurrenceId))}>Dismiss</Button> : null}
                  {menu.length ? <OverflowMenu label={`Actions for ${r.description}`} actions={menu} /> : null}
                </div>
              </div>
            );
          })}
        </section>
      )) : null}
      {creating || editing ? (
        <ReminderEditor key={editing?.reminderId ?? 'new'} reminder={editing} people={people} projects={projects} fixedProjectId={fixedProjectId} actions={actions} onClose={() => { setEditing(null); onCreatingChange(false); }} />
      ) : null}
      <ConfirmDialog open={removing !== null} destructive title="Remove this reminder?" confirmLabel="Remove"
        consequence={removing?.isRecurring ? 'All later dates are removed for everyone it was set for.' : removing?.sourceKind === 'standalone' ? 'It will not remind anyone.' : 'Only the reminder is removed. The item it belongs to stays.'}
        onCancel={() => setRemoving(null)} onConfirm={() => { act(actions.remove(removing!.reminderId)); setRemoving(null); }} />
    </div>
  );
};
