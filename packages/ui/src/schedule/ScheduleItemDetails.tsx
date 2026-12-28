import React, { useState } from 'react';
import { Alert } from 'antd';
import { describeRecurrence, taskDay, viewerCalendarDate, type RecurrenceScope, type ScheduleItemSummary } from '@cwos/domain';
import { Button } from '../components/Button';
import { formatDate, formatTime, localDateTime } from '../components/dateTime';
import { SemanticBanner, StatusTag } from '../components/DesignSystemPrimitives';
import { PopoverMenu } from '../components/Overlays';
import { DeleteIcon } from '../components/Icons';
import { SidePanel } from '../components/SidePanel';
import { showToast } from '../components/Toast';
import { ItemSupport } from './ItemSupport';
import { SendReviewDialog, type PendingAction } from './ScheduleDialogs';
import { messageOf, repeats, type ScheduleItemActions } from './scheduleActions';

const RSVP = { not_sent: 'Not sent', no_response: 'No response', accepted: 'Accepted', tentative: 'Tentative', declined: 'Declined' } as const;

/** "Today" and "Tomorrow" when it is that near, otherwise the date. */
const dayOf = (at: string) => {
  const day = localDateTime(at.length === 10 ? `${at}T00:00` : at).slice(0, 10);
  const near = taskDay(day, viewerCalendarDate());
  return near === 'Today' || near === 'Tomorrow' ? near : formatDate(day);
};
/** "Today, Friday 25 December". Another year is named. */
export const dayHeading = (dayIso: string, todayIso: string) => {
  const day = new Date(`${dayIso}T00:00`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', ...(dayIso.slice(0, 4) === todayIso.slice(0, 4) ? {} : { year: 'numeric' }) }).replace(',', '');
  const near = taskDay(dayIso, todayIso);
  return near === 'Today' || near === 'Tomorrow' ? `${near}, ${day}` : day;
};
/** The day something begins, as the reader's calendar has it. */
export const startDay = (item: Pick<ScheduleItemSummary, 'isAllDay' | 'startsAt' | 'allDayStartDate'>) => (item.isAllDay && item.allDayStartDate) || localDateTime(item.startsAt).slice(0, 10);
/** Only the time, for a list that names the day above. */
export function describeTime(item: Pick<ScheduleItemSummary, 'isAllDay' | 'startsAt' | 'endsAt' | 'allDayStartDate' | 'allDayEndDate'>): string {
  if (item.isAllDay) return item.allDayEndDate && item.allDayEndDate !== item.allDayStartDate ? `All day, until ${dayOf(item.allDayEndDate)}` : 'All day';
  const to = dayOf(item.endsAt);
  return `${formatTime(item.startsAt)} – ${to === dayOf(item.startsAt) ? '' : `${to}, `}${formatTime(item.endsAt)}`;
}
export function describeWhen(item: Pick<ScheduleItemSummary, 'isAllDay' | 'startsAt' | 'endsAt' | 'allDayStartDate' | 'allDayEndDate'>): string {
  if (item.isAllDay) {
    const from = item.allDayStartDate ?? item.startsAt;
    return `${dayOf(from)}${item.allDayEndDate && item.allDayEndDate !== item.allDayStartDate ? ` – ${dayOf(item.allDayEndDate)}` : ''}, all day`;
  }
  const [from, to] = [dayOf(item.startsAt), dayOf(item.endsAt)];
  return `${from}, ${formatTime(item.startsAt)} – ${from === to ? '' : `${to}, `}${formatTime(item.endsAt)}`;
}

/** People and Teams that were added and have not been told. Saving tells nobody. */
const notInvited = (item: ScheduleItemSummary) => item.participants.filter((p) => p.role !== 'organizer' && !p.viaTeam && p.invitationState === 'not_sent');
export const sendLabel = (item: ScheduleItemSummary) => (notInvited(item).length ? 'Send invitations…' : 'Send changes…');
/** What is still to be sent, in one sentence. Null when everybody knows. */
export function owedText(item: ScheduleItemSummary): string | null {
  if (!item.permissions.canSendInvitations || !item.hasPendingSend || item.status === 'cancelled') return null;
  const waiting = notInvited(item);
  if (!waiting.length) return 'The people in it have not been told about your last changes.';
  const who = waiting.some((p) => p.kind === 'team') ? (waiting.length === 1 ? '1 Team has' : `${waiting.length} people and Teams have`) : waiting.length === 1 ? '1 person has' : `${waiting.length} people have`;
  return `${who} not been invited yet.`;
}

/** Someone it depends on has left the studio. Nothing was cancelled or changed, so a person has to look at it. */
export const SomeoneLeft: React.FC<{ item: ScheduleItemSummary; actions: Pick<ScheduleItemActions, 'takeOver' | 'markReviewed'>; onError: (message: string) => void }> = ({ item, actions, onError }) => {
  if (!item.review) return null;
  const run = (doing: Promise<void>) => void doing.catch((cause: unknown) => onError(messageOf(cause, 'That did not work. Try again.')));
  return item.review === 'organiser_left' ? (
    <Alert type="warning" showIcon data-testid="someone-left" title="The organiser has left the studio" description="It still takes place, and nobody was told anything. Someone has to take it over."
      action={item.permissions.canTakeOverOrganiser ? <Button onClick={() => run(actions.takeOver(item.id))}>Become organiser</Button> : undefined} />
  ) : (
    <Alert type="warning" showIcon data-testid="someone-left" title="Someone who was needed here has left" description="Check who takes part. Nothing was changed, and nobody was told."
      action={item.permissions.canEdit ? <Button onClick={() => run(actions.markReviewed(item.id))}>It is fine as it is</Button> : undefined} />
  );
};

export function linkOf(url: string): React.ReactNode {
  return /^https?:\/\//i.test(url) ? <a href={url} target="_blank" rel="noreferrer noopener">{url}</a> : url;
}

/** Who is invited, and what each person answered. */
export const ParticipantList: React.FC<{ item: ScheduleItemSummary }> = ({ item }) => (
  <ul aria-label="Participants" style={{ listStyle: 'none', margin: '4px 0', padding: 0, display: 'flex', flexDirection: 'column', gap: '2px' }}>
    <li>{item.organizerDisplayName} · Organiser</li>
    {item.participants.filter((p) => p.role !== 'organizer').map((p) => (
      <li key={p.id}>
        {p.displayName}{p.kind === 'team' ? ' (Team)' : ''}{p.role === 'optional' ? ' · Optional' : ''}
        {p.kind === 'team' ? (p.invitationState === 'sent' ? '' : ' · Not sent') : ` · ${p.invitationState === 'sent' ? RSVP[p.rsvpStatus] : 'Not sent'}`}
        {p.deliveryStatus === 'failed' ? ' · Email not delivered' : ''}
      </li>
    ))}
  </ul>
);

export const RsvpButtons: React.FC<{ item: ScheduleItemSummary; actions: Pick<ScheduleItemActions, 'rsvp'>; onError: (message: string) => void }> = ({ item, actions, onError }) => {
  const [busy, setBusy] = useState(false);
  const answer = (status: 'accepted' | 'tentative' | 'declined', scope: RecurrenceScope) => {
    setBusy(true);
    actions.rsvp(item.id, status, scope).catch((cause: unknown) => onError(messageOf(cause, 'Your answer was not saved.'))).finally(() => setBusy(false));
  };
  return (
    <div role="group" aria-label="Your answer" style={{ display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap' }}>
      {([['accepted', 'Accept'], ['tentative', 'Tentative'], ['declined', 'Decline']] as const).map(([status, label]) => (
        <Button key={status} disabled={busy} variant={item.myRsvpStatus === status ? 'primary' : 'secondary'} aria-pressed={item.myRsvpStatus === status}
          onClick={() => answer(status, repeats(item) ? 'entire_series' : 'this')}>{label}</Button>
      ))}
    </div>
  );
};

/** What Cancel and Delete ask before they run, in Schedule and in Meetings. */
export function removalActions(item: ScheduleItemSummary, actions: ScheduleItemActions, done: (action: 'cancel' | 'trash') => void): { cancel: PendingAction; trash: PendingAction } {
  const base = { repeating: repeats(item), kind: item.itemKind, destructive: true };
  const invited = item.participants.some((p) => p.invitationState === 'sent');
  const noun = item.itemKind === 'meeting' ? 'Meeting' : 'Event';
  return {
    cancel: {
      ...base, title: `Cancel ${item.title}?`, confirmLabel: `Cancel ${noun}`,
      consequence: invited ? 'It stays visible as cancelled, and its reminders stop. People you invited are told only when you choose Send.' : 'It stays visible as cancelled, and its reminders stop.',
      run: async (scope) => { await actions.cancel(item.id, scope); done('cancel'); }
    },
    trash: {
      ...base, title: `Move “${item.title}” to Trash?`, confirmLabel: 'Confirm',
      consequence: `This ${noun} will remain in Trash for 30 days before permanent deletion. Linked files in your storage will remain untouched.${invited && item.status !== 'cancelled' ? ' To tell the people you invited, cancel it and send first.' : ''}`,
      run: async (scope) => {
        await actions.trash(item.id, scope);
        done('trash');
        showToast(`“${item.title}” moved to Trash`, () => actions.restore(item.id).catch(() => showToast('It could not be restored. It is in Trash.')));
      }
    }
  };
}

/** Always asks for confirmation before deleting an Event or Meeting, and offers Undo afterwards. */
export function deleteScheduleItem(_item: ScheduleItemSummary, _actions: ScheduleItemActions, onAsk: (action: PendingAction) => void, ask: PendingAction, _onDone: () => void, _onError: (cause: unknown) => void) {
  return onAsk(ask);
}

/** The panel for an existing Event or Meeting (UX §25.3). */
export const ScheduleItemDetails: React.FC<{
  item: ScheduleItemSummary;
  conflict: boolean;
  isRestricted: boolean;
  actions: ScheduleItemActions;
  onEdit: () => void;
  onAsk: (action: PendingAction) => void;
  onConverted: () => void;
  onAddToBoard: () => void;
  onCopyLink: () => void;
  onOpenInMeetings?: () => void;
  onClose: () => void;
}> = ({ item, conflict, isRestricted, actions, onEdit, onAsk, onConverted, onAddToBoard, onCopyLink, onOpenInMeetings, onClose }) => {
  const [expanded, setExpanded] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fail = (fallback: string) => (cause: unknown) => setError(messageOf(cause, fallback));
  const { permissions: may } = item;
  const removal = removalActions(item, actions, (action) => { if (action === 'trash') onClose(); });
  return (
    <SidePanel title={item.title} testId="schedule-details" onClose={onClose} actions={(
      <PopoverMenu triggerLabel="⋯" ariaLabel={`Actions for ${item.title}`} items={isRestricted ? [{ id: 'copy-link', label: 'Copy Link', onSelect: onCopyLink }] : [
        { id: 'copy-link', label: 'Copy Link', onSelect: onCopyLink },
        { id: 'board', label: 'Add to Board', onSelect: onAddToBoard },
        ...(may.canTakeOverOrganiser ? [{ id: 'organiser', label: 'Become organiser', onSelect: () => void actions.takeOver(item.id).catch(fail('You could not become the organiser.')) }] : []),
        ...(may.canConvertToMeeting && item.status !== 'cancelled' ? [{ id: 'convert', label: 'Convert to meeting', onSelect: () => void actions.convertToMeeting(item.id).then(onConverted, fail('It could not be converted.')) }] : []),
        ...(may.canCancel && item.status !== 'cancelled' ? [{ id: 'cancel', label: `Cancel ${item.itemKind === 'meeting' ? 'Meeting' : 'Event'}`, danger: true, onSelect: () => onAsk(removal.cancel) }] : []),
        ...(may.canDelete ? [{ id: 'delete', label: 'Delete', danger: true, icon: <DeleteIcon size={14} />, onSelect: () => deleteScheduleItem(item, actions, onAsk, removal.trash, onClose, fail('It could not be deleted.')) }] : [])
      ]} />
    )}>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
        {item.itemKind === 'meeting' ? <StatusTag tone="information">Meeting</StatusTag> : null}
        {item.status === 'cancelled' ? <StatusTag tone="error">Cancelled</StatusTag> : null}
        {conflict ? <StatusTag tone="warning">Conflict</StatusTag> : null}
      </div>
      {error ? <SemanticBanner tone="error" announce title={error} /> : null}
      <div>
        {describeWhen(item)}
        {repeats(item) ? <div style={{ color: 'var(--cw-text-secondary)' }}>{describeRecurrence(item.recurrenceRule, formatDate)}</div> : null}
      </div>
      {item.location ? <div>Location: {item.location}</div> : null}
      {may.canSeeProjectRelationship && item.projectName ? <div>Project: {item.projectName}</div> : null}
      {item.itemKind === 'event' && item.linkUrl ? <div style={{ overflowWrap: 'anywhere' }}>Link: {linkOf(item.linkUrl)}</div> : null}
      {!expanded && item.itemKind === 'event' && item.description ? <div style={{ color: 'var(--cw-text-secondary)' }}>{item.description.length > 140 ? `${item.description.slice(0, 140)}…` : item.description}</div> : null}
      {!expanded && item.participants.length ? <div>{item.participants.length + 1} participants</div> : null}
      {!expanded && item.attachmentCount ? <div>{item.attachmentCount} {item.attachmentCount === 1 ? 'attachment' : 'attachments'}</div> : null}
      {may.canRsvp && item.status !== 'cancelled' && !isRestricted ? <RsvpButtons item={item} actions={actions} onError={setError} /> : null}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
        {may.canSendInvitations && item.hasPendingSend && !isRestricted ? <Button variant="primary" onClick={() => setSending(true)}>{sendLabel(item)}</Button> : null}
        {may.canEdit && item.status !== 'cancelled' && !isRestricted ? <Button variant="secondary" onClick={onEdit}>Edit</Button> : null}
        {item.itemKind === 'meeting' && onOpenInMeetings ? <Button variant="secondary" onClick={onOpenInMeetings}>Open in Meetings</Button> : null}
        <Button variant="ghost" aria-expanded={expanded} onClick={() => setExpanded((v) => !v)}>{expanded ? 'Show less' : 'Show more'}</Button>
      </div>
      {isRestricted ? null : <SomeoneLeft item={item} actions={actions} onError={setError} />}
      {owedText(item) ? <Alert type="warning" showIcon title={owedText(item)} /> : null}
      {expanded ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', borderTop: '1px solid var(--cw-border-subtle)', paddingTop: '10px' }}>
          <div><strong>Participants</strong><ParticipantList item={item} /></div>
          {item.itemKind === 'event' && item.description ? <div style={{ whiteSpace: 'pre-wrap' }}><strong>Description</strong><br />{item.description}</div> : null}
          <ItemSupport itemId={item.id} startsAt={item.startsAt} canEdit={may.canEdit} readOnly={isRestricted} show={{ reminders: item.status !== 'cancelled', attachments: item.itemKind === 'event' }} actions={actions} />
        </div>
      ) : null}
      <SendReviewDialog item={sending ? item : null} repeating={repeats(item)} actions={actions} onClose={() => setSending(false)} />
    </SidePanel>
  );
};
