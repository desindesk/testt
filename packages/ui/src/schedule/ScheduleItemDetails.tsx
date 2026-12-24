import React, { useState } from 'react';
import { describeRecurrence, type RecurrenceScope, type ScheduleItemSummary } from '@cwos/domain';
import { Button } from '../components/Button';
import { formatDate, formatDateTime, formatTime } from '../components/dateTime';
import { SemanticBanner, StatusTag } from '../components/DesignSystemPrimitives';
import { ItemSupport } from './ItemSupport';
import { SendReviewDialog, type PendingAction } from './ScheduleDialogs';
import { messageOf, repeats, type ScheduleItemActions } from './scheduleActions';

const RSVP = { not_sent: 'Not sent', no_response: 'No response', accepted: 'Accepted', tentative: 'Tentative', declined: 'Declined' } as const;

export function describeWhen(item: Pick<ScheduleItemSummary, 'isAllDay' | 'startsAt' | 'endsAt' | 'allDayStartDate' | 'allDayEndDate'>): string {
  if (item.isAllDay) {
    const from = item.allDayStartDate ?? item.startsAt;
    return `${formatDate(from)}${item.allDayEndDate && item.allDayEndDate !== item.allDayStartDate ? ` – ${formatDate(item.allDayEndDate)}` : ''}, all day`;
  }
  return `${formatDateTime(item.startsAt)} – ${formatDate(item.startsAt) === formatDate(item.endsAt) ? formatTime(item.endsAt) : formatDateTime(item.endsAt)}`;
}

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
        <Button key={status} size="sm" disabled={busy} variant={item.myRsvpStatus === status ? 'primary' : 'secondary'} aria-pressed={item.myRsvpStatus === status}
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
      ...base, title: `Delete ${item.title}?`, confirmLabel: 'Delete',
      consequence: `You can restore it from Recently deleted for 30 days. Linked files stay where they are.${invited && item.status !== 'cancelled' ? ' To tell the people you invited, cancel it and send first.' : ''}`,
      run: async (scope) => { await actions.trash(item.id, scope); done('trash'); }
    }
  };
}

/** The popover for an existing Event or Meeting (UX §25.3). */
export const ScheduleItemDetails: React.FC<{
  item: ScheduleItemSummary;
  conflict: boolean;
  isRestricted: boolean;
  actions: ScheduleItemActions;
  onEdit: () => void;
  onAsk: (action: PendingAction) => void;
  onConverted: () => void;
  onAddToBoard: () => void;
  onOpenInMeetings?: () => void;
  onClose: () => void;
}> = ({ item, conflict, isRestricted, actions, onEdit, onAsk, onConverted, onAddToBoard, onOpenInMeetings, onClose }) => {
  const [expanded, setExpanded] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fail = (fallback: string) => (cause: unknown) => setError(messageOf(cause, fallback));
  const { permissions: may } = item;
  const removal = removalActions(item, actions, (action) => { if (action === 'trash') onClose(); });
  return (
    <>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'start', gap: '8px' }}>
        <strong style={{ overflowWrap: 'anywhere' }}>{item.title}</strong>
        <Button variant="ghost" size="sm" onClick={onClose}>Close</Button>
      </div>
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
        {may.canSendInvitations && item.hasPendingSend && !isRestricted ? <Button variant="primary" size="sm" onClick={() => setSending(true)}>Send…</Button> : null}
        {may.canEdit && item.status !== 'cancelled' && !isRestricted ? <Button variant="secondary" size="sm" onClick={onEdit}>Edit</Button> : null}
        {item.itemKind === 'meeting' && onOpenInMeetings ? <Button variant="secondary" size="sm" onClick={onOpenInMeetings}>Open in Meetings</Button> : null}
        <Button variant="ghost" size="sm" aria-expanded={expanded} onClick={() => setExpanded((v) => !v)}>{expanded ? 'Show less' : 'Show more'}</Button>
      </div>
      {may.canSendInvitations && item.hasPendingSend ? <span style={{ fontSize: '12px', color: 'var(--cw-text-secondary)' }}>Saved changes have not been sent.</span> : null}
      {expanded ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', borderTop: '1px solid var(--cw-border-subtle)', paddingTop: '10px' }}>
          <div><strong>Participants</strong><ParticipantList item={item} /></div>
          {item.itemKind === 'event' && item.description ? <div style={{ whiteSpace: 'pre-wrap' }}><strong>Description</strong><br />{item.description}</div> : null}
          <ItemSupport itemId={item.id} startsAt={item.startsAt} canEdit={may.canEdit} readOnly={isRestricted} show={{ reminders: item.status !== 'cancelled', attachments: item.itemKind === 'event' }} actions={actions} />
          {isRestricted ? null : (
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              <Button variant="secondary" size="sm" onClick={onAddToBoard}>Add to Board</Button>
              {may.canTakeOverOrganiser ? <Button variant="secondary" size="sm" onClick={() => void actions.takeOver(item.id).catch(fail('You could not become the organiser.'))}>Become organiser</Button> : null}
              {may.canConvertToMeeting && item.status !== 'cancelled' ? <Button variant="secondary" size="sm" onClick={() => void actions.convertToMeeting(item.id).then(onConverted, fail('It could not be converted.'))}>Convert to meeting</Button> : null}
              {may.canCancel && item.status !== 'cancelled' ? <Button variant="secondary" size="sm" onClick={() => onAsk(removal.cancel)}>Cancel {item.itemKind}</Button> : null}
              {may.canDelete ? <Button variant="danger" size="sm" onClick={() => onAsk(removal.trash)}>Delete</Button> : null}
            </div>
          )}
        </div>
      ) : null}
      <SendReviewDialog item={sending ? item : null} repeating={repeats(item)} actions={actions} onClose={() => setSending(false)} />
    </>
  );
};
