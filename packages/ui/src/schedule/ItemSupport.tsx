import React, { useCallback, useEffect, useState } from 'react';
import dayjs from 'dayjs';
import { DatePicker, Select } from 'antd';
import { Button } from '../components/Button';
import { formatDateTime } from '../components/dateTime';
import { SemanticBanner } from '../components/DesignSystemPrimitives';
import { RemindWhom, reminderPeople } from '../components/RemindWhom';
import { REMINDER_CHOICES } from './ScheduleEditor';
import { ReferencePickerDialog } from './ScheduleDialogs';
import { messageOf, type ScheduleAttachment, type ScheduleItemActions, type ScheduleReminder } from './scheduleActions';

const list: React.CSSProperties = { listStyle: 'none', margin: '4px 0', padding: 0, display: 'flex', flexDirection: 'column', gap: '4px' };
const line: React.CSSProperties = { display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' };

function describeOffset(minutes: number) {
  const known = REMINDER_CHOICES.find((choice) => choice.value === minutes);
  return known ? known.label : minutes === 0 ? 'At the start' : `${Math.abs(minutes)} minutes ${minutes < 0 ? 'before' : 'after'}`;
}

/** The reminders someone has or set, and the linked files of one Event or Meeting. */
export const ItemSupport: React.FC<{
  itemId: string;
  startsAt: string;
  canEdit: boolean;
  readOnly: boolean;
  show: { reminders: boolean; attachments: boolean };
  actions: ScheduleItemActions;
}> = ({ itemId, startsAt, canEdit, readOnly, show, actions }) => {
  const [data, setData] = useState<{ reminders: ScheduleReminder[]; attachments: ScheduleAttachment[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [custom, setCustom] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);
  const [whom, setWhom] = useState(['me']);
  const latest = React.useRef(actions);
  latest.current = actions;
  const load = useCallback(() => latest.current.loadDetails(itemId).then(setData, (cause: unknown) => setError(messageOf(cause, 'Reminders and files could not be loaded.'))), [itemId]);
  useEffect(() => { setData(null); setError(null); setAdding(false); setCustom(null); void load(); }, [load]);
  const act = (work: Promise<void>) => { setError(null); work.then(load).catch((cause: unknown) => setError(messageOf(cause, 'That did not work. Try again.'))); };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
      {error ? <SemanticBanner tone="error" announce title={error} /> : null}
      {show.reminders ? (
        <section aria-label="Reminders">
          <strong>Reminders</strong>
          <ul style={list}>
            {data?.reminders.map((r) => {
              const label = r.reminderKind === 'relative' ? describeOffset(r.relativeOffsetMinutes ?? 0) : r.remindAt ? formatDateTime(r.remindAt) : 'Reminder';
              return (
                <li key={r.id} style={line}>
                  <span>{label}{r.status === 'active' ? '' : r.status === 'dismissed' ? ' · Dismissed' : ' · Stopped'}{reminderPeople(r)}</span>
                  {readOnly ? null : <Button variant="ghost" aria-label={`Remove reminder ${label}${reminderPeople(r)}`} onClick={() => act(actions.removeReminder(itemId, r.id))}>Remove</Button>}
                </li>
              );
            })}
          </ul>
          {readOnly || !data ? null : adding ? (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
              {canEdit ? <RemindWhom load={() => actions.loadPeople(itemId)} value={whom} onChange={setWhom} /> : null}
              <Select autoFocus defaultOpen={!canEdit} aria-label="Remind me" placeholder="Choose when" value={custom === null ? undefined : 'custom'} style={{ minWidth: 170 }}
                options={[...REMINDER_CHOICES, { value: 'custom', label: 'Custom' }]}
                onChange={(next: number | 'custom') => {
                  if (next === 'custom') return setCustom(dayjs(startsAt).subtract(2, 'hour').format('YYYY-MM-DDTHH:mm'));
                  setAdding(false);
                  act(actions.addReminder(itemId, { reminderKind: 'relative', relativeOffsetMinutes: next, forMembershipIds: whom }));
                }} />
              {custom !== null ? (
                <>
                  <DatePicker aria-label="Reminder time" allowClear={false} showTime={{ format: 'HH:mm' }} format="D MMM YYYY, HH:mm" value={dayjs(custom)} onChange={(next) => next && setCustom(next.format('YYYY-MM-DDTHH:mm'))} />
                  <Button variant="primary" onClick={() => { setAdding(false); setCustom(null); act(actions.addReminder(itemId, { reminderKind: 'fixed', remindAt: new Date(custom).toISOString(), forMembershipIds: whom })); }}>Add</Button>
                </>
              ) : null}
              <Button variant="ghost" onClick={() => { setAdding(false); setCustom(null); }}>Cancel</Button>
            </div>
          ) : <Button variant="secondary" onClick={() => { setWhom(['me']); setAdding(true); }}>+ Add reminder</Button>}
        </section>
      ) : null}
      {show.attachments ? (
        <section aria-label="Attachments" data-testid="item-attachments">
          <strong>Attachments</strong>
          <ul style={list}>
            {data?.attachments.map((file) => (
              <li key={file.id} style={line}>
                {file.target ? <Button variant="ghost" onClick={() => actions.openReference(file.target!)}>{file.displayName}</Button> : <span style={{ color: 'var(--cw-text-secondary)' }}>A file you cannot open</span>}
                {canEdit && !readOnly ? <Button variant="ghost" aria-label={`Remove attachment ${file.displayName ?? 'you cannot open'}`} onClick={() => act(actions.detach(itemId, file.id))}>Remove</Button> : null}
              </li>
            ))}
          </ul>
          {data && !data.attachments.length && (!canEdit || readOnly) ? <span style={{ color: 'var(--cw-text-secondary)' }}>No files.</span> : null}
          {canEdit && !readOnly ? <Button variant="secondary" data-testid="add-attachment-btn" onClick={() => setPicking(true)}>+ Add attachment</Button> : null}
          <ReferencePickerDialog open={picking} title="Add attachment" find={(query) => actions.findReferences(itemId, query, false)} onClose={() => setPicking(false)}
            onPick={async (target) => { await actions.attach(itemId, target.targetId); await load(); }} />
        </section>
      ) : null}
    </div>
  );
};
