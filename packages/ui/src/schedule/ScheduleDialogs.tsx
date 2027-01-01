import React, { useEffect, useState } from 'react';
import { Input, Radio } from 'antd';
import type { RecurrenceScope, ScheduleItemKind } from '@cwos/domain';
import { Button } from '../components/Button';
import { ArrowLeft, DeleteIcon } from '../components/Icons';
import { PageHead } from '../components/PageHead';
import { formatDate, formatDateTime } from '../components/dateTime';
import { SemanticBanner } from '../components/DesignSystemPrimitives';
import { Dialog } from '../components/Overlays';
import { messageOf, type DeletedScheduleItem, type RecordReference, type ScheduleItemActions, type SendPreview } from './scheduleActions';

const footer: React.CSSProperties = { display: 'flex', justifyContent: 'flex-end', flexWrap: 'wrap', gap: '8px' };
const list: React.CSSProperties = { listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: '6px' };
const row: React.CSSProperties = { display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' };
const quiet: React.CSSProperties = { fontSize: '12px', color: 'var(--cw-text-secondary)' };

/** One question for a change to a repeating item, and one confirmation when the action removes something. */
export interface PendingAction {
  title: string;
  consequence?: string;
  confirmLabel: string;
  destructive?: boolean;
  repeating: boolean;
  kind: ScheduleItemKind;
  /** A changed pattern has no meaning for a single date. */
  wholePatternOnly?: boolean;
  run: (scope: RecurrenceScope) => Promise<void>;
}

export const ScheduleActionDialog: React.FC<{ action: PendingAction | null; onClose: () => void }> = ({ action, onClose }) => {
  const [scope, setScope] = useState<RecurrenceScope>('this');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { setScope(action?.wholePatternOnly ? 'this_and_future' : 'this'); setError(null); setBusy(false); }, [action]);
  if (!action) return null;
  const noun = action.kind === 'meeting' ? 'meeting' : 'event';
  return (
    <Dialog open title={action.title} description={action.consequence} onClose={onClose}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
        {action.repeating ? (
          <Radio.Group aria-label="Which dates" value={scope} onChange={(e) => setScope(e.target.value as RecurrenceScope)} style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}
            options={[
              ...(action.wholePatternOnly ? [] : [{ value: 'this', label: `This ${noun}` }]),
              { value: 'this_and_future', label: `This and future ${noun}s` },
              { value: 'entire_series', label: 'Entire series' }
            ]} />
        ) : null}
        {error ? <SemanticBanner tone="error" announce title={error} /> : null}
        <div style={footer}>
          <Button variant="secondary" disabled={busy} onClick={onClose}>Cancel</Button>
          <Button variant={action.destructive ? 'danger' : 'primary'} loading={busy} disabled={busy} onClick={() => {
            if (busy) return;
            setBusy(true);
            setError(null);
            action.run(action.repeating ? scope : 'this').then(onClose, (cause: unknown) => { setBusy(false); setError(messageOf(cause, 'That did not work. Try again.')); });
          }}>{action.destructive ? 'Confirm' : action.confirmLabel}</Button>
        </div>
      </div>
    </Dialog>
  );
};

/** The review before anything is sent (UX §25.6). */
export const SendReviewDialog: React.FC<{
  item: { id: string; title: string; itemKind: ScheduleItemKind } | null;
  repeating: boolean;
  actions: Pick<ScheduleItemActions, 'previewSend' | 'send'>;
  onClose: () => void;
}> = ({ item, repeating, actions, onClose }) => {
  const [scope, setScope] = useState<RecurrenceScope>('entire_series');
  const [preview, setPreview] = useState<SendPreview | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const itemId = item?.id;
  const previewSend = actions.previewSend;
  const wanted: RecurrenceScope = repeating ? scope : 'this';
  const previewRef = React.useRef(previewSend);
  previewRef.current = previewSend;
  useEffect(() => {
    if (!itemId) return;
    let current = true;
    setPreview(null);
    setError(null);
    previewRef.current(itemId, wanted).then((next) => { if (current) setPreview(next); }, (cause: unknown) => { if (current) setError(messageOf(cause, 'The recipients could not be loaded.')); });
    return () => { current = false; };
  }, [itemId, wanted]);
  if (!item) return null;
  const groups = preview ? ([['New invitations', preview.newInvitations], ['Updates', preview.updates], ['Removed or cancelled', preview.cancellations]] as const).filter(([, people]) => people.length) : [];
  return (
    <Dialog open title={`Send ${item.title}`} onClose={onClose}>
      <div data-testid="send-review" style={{ display: 'flex', flexDirection: 'column', gap: '12px', fontSize: '13px' }}>
        {repeating ? (
          <Radio.Group aria-label="Which dates to send" value={scope} onChange={(e) => setScope(e.target.value as RecurrenceScope)}
            options={[{ value: 'entire_series', label: 'Entire series' }, { value: 'this', label: `Only this ${item.itemKind}` }]} />
        ) : null}
        {!preview && !error ? <span role="status">Loading recipients…</span> : null}
        {groups.map(([label, people]) => (
          <section key={label} aria-label={label}>
            <strong>{label}</strong>
            <ul style={{ ...list, marginTop: '4px' }}>{people.map((person) => <li key={`${person.kind}:${person.name}`}>{person.name}{person.kind === 'team' ? ' (Team)' : ''}</li>)}</ul>
          </section>
        ))}
        {preview && !groups.length ? <span>Everyone already has the latest details.</span> : null}
        {error ? <SemanticBanner tone="error" announce title={error} /> : null}
        <div style={footer}>
          <Button variant="secondary" onClick={onClose}>Not now</Button>
          <Button variant="primary" disabled={busy || !groups.length} onClick={() => {
            setBusy(true);
            actions.send(item.id, wanted).then(onClose, (cause: unknown) => setError(messageOf(cause, 'Nothing was sent. Try again.'))).finally(() => setBusy(false));
          }}>{busy ? 'Sending…' : 'Send'}</Button>
        </div>
      </div>
    </Dialog>
  );
};

export const RecentlyDeletedPage: React.FC<{
  title: string;
  backLabel: string;
  level?: 1 | 2;
  kind?: ScheduleItemKind;
  actions: Pick<ScheduleItemActions, 'listDeleted' | 'restore'>;
  onBack: () => void;
}> = ({ title, backLabel, level = 1, kind, actions, onBack }) => {
  const [items, setItems] = useState<DeletedScheduleItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const latest = React.useRef(actions);
  latest.current = actions;
  const load = React.useCallback(() => latest.current.listDeleted().then(setItems, (cause: unknown) => setError(messageOf(cause, 'Deleted items could not be loaded.'))), []);
  useEffect(() => { setItems(null); setError(null); void load(); }, [load]);
  const shown = items?.filter((item) => !kind || item.itemKind === kind);
  return (
    <section data-testid="schedule-recently-deleted" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-3)', flex: 1 }}>
      <PageHead
        level={level}
        title={
          <span className="cw-trash-heading">
            <DeleteIcon size={20} />
            <span>{title}</span>
            {shown ? <span className="cw-section-badge">{shown.length}</span> : null}
          </span>
        }
        note="Items stay here for 30 days. Restoring sends nothing."
        tools={
          <Button variant="secondary" onClick={onBack}>
            <ArrowLeft size={14} /> {backLabel}
          </Button>
        }
      />
      {error ? <SemanticBanner tone="error" announce title={error} /> : null}
      {!shown && !error ? <span role="status" className="cw-quiet">Loading…</span> : null}
      {shown?.length === 0 ? (
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 8, padding: '48px 16px', color: 'var(--cw-text-secondary)' }}>
          <DeleteIcon size={24} />
          <span style={{ fontSize: 14, fontWeight: 500 }}>Trash is empty</span>
        </div>
      ) : null}
      {shown && shown.length > 0 ? (
        <div className="cw-person-list" role="list" aria-label={title}>
          {shown.map((item) => (
            <div key={item.id} role="listitem" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: '10px 14px', borderBottom: '1px solid var(--cw-border-subtle)' }}>
              <span>
                <strong>{item.title}</strong>{item.occurrenceCount > 1 ? ` · ${item.occurrenceCount} dates` : ''}
                <br />
                <span style={quiet}>{item.isAllDay ? formatDate(item.allDayStartDate ?? item.startsAt) : formatDateTime(item.startsAt)}{item.projectName ? ` · ${item.projectName}` : ''} · Removed on {formatDate(item.removesAt)}</span>
              </span>
              <Button variant="secondary" disabled={busyId !== null} aria-label={`Restore ${item.title}`} onClick={() => {
                setBusyId(item.id);
                setError(null);
                actions.restore(item.id).then(load).catch((cause: unknown) => setError(messageOf(cause, 'It could not be restored.'))).finally(() => setBusyId(null));
              }}>Restore</Button>
            </div>
          ))}
        </div>
      ) : null}
    </section>
  );
};

export const RecentlyDeletedDialog: React.FC<{ open: boolean; kind?: ScheduleItemKind; actions: Pick<ScheduleItemActions, 'listDeleted' | 'restore'>; onClose: () => void }> = ({ open, kind, actions, onClose }) => {
  const [items, setItems] = useState<DeletedScheduleItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const latest = React.useRef(actions);
  latest.current = actions;
  const load = React.useCallback(() => latest.current.listDeleted().then(setItems, (cause: unknown) => setError(messageOf(cause, 'Deleted items could not be loaded.'))), []);
  useEffect(() => { if (open) { setItems(null); setError(null); void load(); } }, [open, load]);
  const shown = items?.filter((item) => !kind || item.itemKind === kind);
  return (
    <Dialog open={open} title="Trash" description="Items stay here for 30 days. Restoring sends nothing." onClose={onClose}>
      <div data-testid="schedule-recently-deleted" style={{ display: 'flex', flexDirection: 'column', gap: '12px', fontSize: '13px' }}>
        {error ? <SemanticBanner tone="error" announce title={error} /> : null}
        {!shown && !error ? <span role="status">Loading…</span> : null}
        {shown?.length === 0 ? <span>Trash is empty. Nothing was deleted in the last 30 days.</span> : null}
        <ul style={list}>
          {shown?.map((item) => (
            <li key={item.id} style={row}>
              <span>
                <strong>{item.title}</strong>{item.occurrenceCount > 1 ? ` · ${item.occurrenceCount} dates` : ''}
                <br /><span style={quiet}>{item.isAllDay ? formatDate(item.allDayStartDate ?? item.startsAt) : formatDateTime(item.startsAt)}{item.projectName ? ` · ${item.projectName}` : ''} · Removed on {formatDate(item.removesAt)}</span>
              </span>
              <Button variant="secondary" disabled={busyId !== null} aria-label={`Restore ${item.title}`} onClick={() => {
                setBusyId(item.id);
                setError(null);
                actions.restore(item.id).then(load).catch((cause: unknown) => setError(messageOf(cause, 'It could not be restored.'))).finally(() => setBusyId(null));
              }}>Restore</Button>
            </li>
          ))}
        </ul>
        <div style={footer}><Button variant="secondary" onClick={onClose}>Close</Button></div>
      </div>
    </Dialog>
  );
};

/** Chooses from files and records the person can already open. Nothing is uploaded or copied. */
export const ReferencePickerDialog: React.FC<{
  open: boolean; title: string; description?: string; find: (query: string) => Promise<RecordReference[]>; onPick: (target: RecordReference) => Promise<void>; onClose: () => void;
}> = ({ open, title, description = 'Choose a file that is already in a Project or the Library. Only a link is added.', find, onPick, onClose }) => {
  const [query, setQuery] = useState('');
  const [found, setFound] = useState<RecordReference[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const findRef = React.useRef(find);
  findRef.current = find;
  useEffect(() => { if (open) { setQuery(''); setFound(null); setError(null); } }, [open]);
  useEffect(() => {
    if (!open) return;
    let current = true;
    const timer = setTimeout(() => {
      findRef.current(query).then((next) => { if (current) { setFound(next); setError(null); } }, (cause: unknown) => { if (current) setError(messageOf(cause, 'The list could not be loaded.')); });
    }, query ? 250 : 0);
    return () => { current = false; clearTimeout(timer); };
  }, [open, query]);
  return (
    <Dialog open={open} title={title} description={description} onClose={onClose}>
      <div data-testid="reference-picker" style={{ display: 'flex', flexDirection: 'column', gap: '12px', fontSize: '13px' }}>
        <Input aria-label="Search" placeholder="Search by name" value={query} onChange={(e) => setQuery(e.target.value)} />
        {error ? <SemanticBanner tone="error" announce title={error} /> : null}
        {!found && !error ? <span role="status">Loading…</span> : null}
        {found?.length === 0 ? <span>{query ? 'Nothing you can open matches this name.' : 'Nothing to choose from yet.'}</span> : null}
        <ul style={{ ...list, maxHeight: '280px', overflowY: 'auto' }}>
          {found?.map((target) => (
            <li key={`${target.targetKind}:${target.targetId}`} style={row}>
              <span style={{ minWidth: 0, overflowWrap: 'anywhere' }}><strong>{target.label}</strong><br /><span style={quiet}>{target.detail}</span></span>
              <Button variant="secondary" disabled={busy} aria-label={`Add ${target.label}`} onClick={() => {
                setBusy(true);
                onPick(target).then(onClose, (cause: unknown) => setError(messageOf(cause, 'It could not be added.'))).finally(() => setBusy(false));
              }}>Add</Button>
            </li>
          ))}
        </ul>
        <div style={footer}><Button variant="secondary" onClick={onClose}>Close</Button></div>
      </div>
    </Dialog>
  );
};
