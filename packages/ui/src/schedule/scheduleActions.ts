import type { PersonChoice, WhomChoice } from '../components/RemindWhom';
import type { RecurrenceRule, RecurrenceScope, ScheduleItemKind, ScheduleItemSummary, ScheduleParticipantView } from '@cwos/domain';

export interface ScheduleParticipantInput {
  kind: ScheduleParticipantView['kind'];
  membershipId?: string;
  teamId?: string;
  contactPersonId?: string | null;
  email?: string;
  displayName?: string;
  role: 'required' | 'optional';
}

export interface ScheduleItemInput {
  itemKind: ScheduleItemKind;
  title: string;
  startsAt: string;
  endsAt: string;
  isAllDay: boolean;
  allDayStartDate: string | null;
  allDayEndDate: string | null;
  timezone: string;
  description: string;
  location: string;
  linkUrl: string;
  projectId: string | null;
  isOrgWide: boolean;
  recurrenceRule: RecurrenceRule | null;
  participants: ScheduleParticipantInput[];
}

export interface ScheduleReminder {
  id: string;
  reminderKind: 'fixed' | 'relative';
  remindAt: string | null;
  relativeOffsetMinutes: number | null;
  status: 'active' | 'dismissed' | 'stopped';
  /** Someone else is reminded, or someone else set it. */
  forName?: string | null;
  setByName?: string | null;
}
export type NewScheduleReminder = ({ reminderKind: 'relative'; relativeOffsetMinutes: number } | { reminderKind: 'fixed'; remindAt: string }) & { forMembershipIds?: string[] };

export interface RecordReference { targetKind: string; targetId: string; label: string; detail: string; projectId: string | null }
/** `target` is null when this person cannot open the file. Its name is then unknown to them too. */
export interface ScheduleAttachment { id: string; displayName: string | null; target: RecordReference | null }

export interface SendPreview {
  occurrences: number;
  newInvitations: Array<{ name: string; kind: string }>;
  updates: Array<{ name: string; kind: string }>;
  cancellations: Array<{ name: string; kind: string }>;
}

export interface DeletedScheduleItem {
  id: string;
  itemKind: ScheduleItemKind;
  title: string;
  startsAt: string;
  isAllDay: boolean;
  allDayStartDate: string | null;
  projectName: string | null;
  occurrenceCount: number;
  removesAt: string;
}

export interface SchedulePeople {
  myMembershipId: string | null;
  members: Array<{ membershipId: string; displayName: string }>;
  teams: Array<{ teamId: string; name: string }>;
  contacts: Array<{ contactPersonId: string; name: string; email: string }>;
}

/** Everything a person can do with an Event or Meeting. Schedule and Meetings use the same commands. */
export interface ScheduleItemActions {
  create: (input: ScheduleItemInput) => Promise<ScheduleItemSummary>;
  update: (itemId: string, patch: Partial<ScheduleItemInput> & { expectedRevision: number; recurrenceScope?: RecurrenceScope }) => Promise<void>;
  loadDetails: (itemId: string) => Promise<{ reminders: ScheduleReminder[]; attachments: ScheduleAttachment[] }>;
  findConflicts: (input: { membershipIds: string[]; startsAt: string; endsAt: string; excludeItemId?: string }) => Promise<string[]>;
  previewSend: (itemId: string, scope: RecurrenceScope) => Promise<SendPreview>;
  send: (itemId: string, scope: RecurrenceScope) => Promise<void>;
  rsvp: (itemId: string, status: 'accepted' | 'tentative' | 'declined', scope: RecurrenceScope) => Promise<void>;
  cancel: (itemId: string, scope: RecurrenceScope) => Promise<void>;
  trash: (itemId: string, scope: RecurrenceScope) => Promise<void>;
  listDeleted: () => Promise<DeletedScheduleItem[]>;
  restore: (itemId: string) => Promise<void>;
  convertToMeeting: (itemId: string) => Promise<void>;
  undoConvert: (itemId: string) => Promise<void>;
  /** Nothing has to change after someone left. */
  markReviewed: (itemId: string) => Promise<void>;
  takeOver: (itemId: string) => Promise<void>;
  /** People who can open the item, without the person who asks. */
  loadPeople: (itemId: string) => Promise<PersonChoice[]>;
  /** For a reminder: people, and Teams that stand for the people in them. */
  loadWhom: (itemId: string) => Promise<WhomChoice[]>;
  addReminder: (itemId: string, reminder: NewScheduleReminder) => Promise<void>;
  removeReminder: (itemId: string, reminderId: string) => Promise<void>;
  findReferences: (itemId: string, query: string, withEvents: boolean) => Promise<RecordReference[]>;
  attach: (itemId: string, inclusionId: string) => Promise<void>;
  detach: (itemId: string, attachmentId: string) => Promise<void>;
  openReference: (target: RecordReference) => void;
}

export const repeats = (item: Pick<ScheduleItemSummary, 'seriesId' | 'recurrenceRule'>) => Boolean(item.seriesId && item.recurrenceRule && item.recurrenceRule.frequency !== 'never');
export const messageOf = (error: unknown, fallback: string) => (error instanceof Error && error.message ? error.message : fallback);
