import { PageHead, TrashButton } from '../components/PageHead';
import { ContextMenu, isEditableContextTarget, triggerUniversalRefresh } from '../components/Overlays';
import { useProvideHeaderSearch } from '../shell/headerSearch';
import { useWorkspaceShortcut, workspaceShortcutLabel } from '../components/workspaceShortcuts';
import React, { useEffect, useRef, useState } from 'react';
import {
  MEETING_AGENDA_PLACEHOLDER,
  MEETING_MINUTES_PLACEHOLDER,
  MeetingContentTab,
  ScheduleItemSummary,
  TASK_PRIORITY_LABELS,
  TASK_STATUS_LABELS,
  TaskSummaryRecord,
  computeProjectMeetingsOrientation,
  describeRecurrence,
  resolveDefaultMeetingTab,
  viewerCalendarDate
} from '@cwos/domain';
import { useRecordTools } from '../components/RecordTools';
import { Button } from '../components/Button';
import { formatDate, formatDateTime, localDateTime } from '../components/dateTime';
import { ListStatus, type ListLoadState } from '../components/Loading';
import { EmptyState, SemanticBanner, StatusTag } from '../components/DesignSystemPrimitives';
import { showToast } from '../components/Toast';
import { useRemembered } from '../components/useRemembered';
import { ViewPanel, ViewSelect } from '../components/ViewPanel';
import { ArrowLeft, RepeatIcon } from '../components/Icons';
import { CreatePanel, type TaskCreateInput } from '../tasks/TasksWorkspace';
import { SegmentedControl } from '../components/SegmentedControl';
import { OverflowMenu } from '../components/OverflowMenu';
import type { PersonChoice } from '../components/RemindWhom';
import { RichTextEditor, RichTextView } from '../projects/RichTextEditor';
import { ItemSupport } from '../schedule/ItemSupport';
import { ScheduleEditor } from '../schedule/ScheduleEditor';
import { RecentlyDeletedPage, ReferencePickerDialog, ScheduleActionDialog, SendReviewDialog, type PendingAction } from '../schedule/ScheduleDialogs';
import { SomeoneLeft, ParticipantList, RsvpButtons, deleteScheduleItem, dayHeading, describeTime, describeWhen, startDay, linkOf, owedText, removalActions, sendLabel } from '../schedule/ScheduleItemDetails';
import { messageOf, repeats, type ScheduleItemActions, type SchedulePeople } from '../schedule/scheduleActions';
import { Alert, Input, Checkbox } from 'antd';
import { usePinItem } from '../components/PinRecords';

export interface MeetingWorkspaceData {
  meeting: ScheduleItemSummary;
  agendaHtml: string;
  agendaRevision: number;
  minutesHtml: string;
  minutesRevision: number;
  conflictRevisions: Array<{
    id: string;
    docKind: 'agenda' | 'minutes';
    revision: number;
    contentHtml: string;
    createdAt: string;
  }>;
  relatedTasks: TaskSummaryRecord[];
  relatedItems: Array<{
    id: string;
    targetKind: string;
    targetId: string;
    displayLabel: string;
    detail: string;
    projectId: string | null;
    createdAt: string;
  }>;
}

export interface MeetingsWorkspaceProps {
  loadState?: ListLoadState;
  onReload?: () => void;
  scope: 'my_work' | 'project';
  currentProjectId?: string;
  currentProjectName?: string;
  /** Who is reading, so the list can say "You". */
  viewerMembershipId: string | null;
  canCreate: boolean;
  isRestricted: boolean;
  upcoming: ScheduleItemSummary[];
  past: ScheduleItemSummary[];
  activeMeeting: MeetingWorkspaceData | null;
  projects: Array<{ projectId: string; name: string; canEdit: boolean }>;
  onSelectMeeting: (meetingId: string | null) => void | Promise<void>;
  people: SchedulePeople;
  /** The same commands Schedule uses for the same record. */
  actions: ScheduleItemActions;
  onSaveContent: (
    meetingId: string,
    docKind: 'agenda' | 'minutes',
    contentHtml: string,
    expectedRevision: number,
    mentionMembershipIds: string[]
  ) => Promise<{ revision: number }>;
  onCreateRelatedTask: (meetingId: string, title: string, projectId: string | null) => Promise<void>;
  /** Creates the reviewed Task and links it to the Meeting. */
  onCreateTaskFromLine: (meetingId: string, input: TaskCreateInput) => Promise<void>;
  onUnlinkRelatedTask: (meetingId: string, taskId: string) => Promise<void>;
  onRelinkRelatedTask: (meetingId: string, taskId: string) => Promise<void>;
  /** Tasks the person may link, by name. */
  onFindTasks: (query: string) => Promise<Array<{ id: string; title: string; detail: string }>>;
  onCopyLink: (meetingId: string) => Promise<void>;
  onAddToBoard: (item: ScheduleItemSummary) => void;
  onOpenInSchedule?: () => void;
  onToggleShowCancelled?: (show: boolean) => void;
  onAddRelatedItem: (meetingId: string, input: { targetKind: string; targetId: string }) => Promise<void>;
  onRemoveRelatedItem: (meetingId: string, relatedId: string) => Promise<void>;
}

const SAVE_AFTER_MS = 1200;

/** Agenda or Minutes: saves on its own while someone writes, and keeps the text when saving fails (UX §26.6). */
const MeetingDocument: React.FC<{
  label: string; placeholder: string; html: string; revision: number; readOnly: boolean; onSave: (html: string, revision: number, mentioned: string[]) => Promise<{ revision: number }>;
  onMakeTask?: (line: string) => void;
  loadPeople: () => Promise<PersonChoice[]>;
}> = ({ label, placeholder, html, revision, readOnly, onSave, onMakeTask, loadPeople }) => {
  /** People picked since the last save. The server tells those whose name is really in the text. */
  const named = useRef(new Set<string>());
  const [draft, setDraft] = useState(html);
  const [state, setState] = useState<'idle' | 'waiting' | 'saving' | 'saved' | 'failed'>('idle');
  const [failure, setFailure] = useState('');
  const work = useRef({ draft: html, saved: html, revision, running: false });
  const save = useRef(onSave);
  save.current = onSave;
  const flush = useRef(async () => {
    const w = work.current;
    if (w.running || w.draft === w.saved) return;
    w.running = true;
    setState('saving');
    const sending = w.draft, people = [...named.current];
    try {
      w.revision = (await save.current(sending, w.revision, people)).revision;
      for (const one of people) named.current.delete(one);
      w.saved = sending;
      setState(w.draft === sending ? 'saved' : 'waiting');
    } catch (error) {
      setFailure(messageOf(error, 'It could not be saved.'));
      setState('failed');
    } finally {
      w.running = false;
    }
    if (w.draft !== sending && w.saved === sending) void flush.current();
  });
  useEffect(() => {
    // Take text another person saved, unless this person has unsaved text of their own.
    const w = work.current;
    if (revision <= w.revision || w.running || w.draft !== w.saved) return;
    Object.assign(w, { draft: html, saved: html, revision });
    setDraft(html);
  }, [html, revision]);
  useEffect(() => {
    if (state !== 'waiting') return;
    const timer = setTimeout(() => void flush.current(), SAVE_AFTER_MS);
    return () => clearTimeout(timer);
  }, [state, draft]);
  // Leaving the tab or the Meeting must not lose the last words.
  useEffect(() => { const send = flush.current; return () => { void send(); }; }, []);
  if (readOnly) return html ? <RichTextView html={html} /> : <p style={{ color: 'var(--cw-text-secondary)' }}>No {label} yet.</p>;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-2)' }}>
      <RichTextEditor ariaLabel={label} placeholder={placeholder} value={draft} minHeightPx={200} onBlur={() => void flush.current()} mentions={{ load: loadPeople, onMention: (person) => named.current.add(person.membershipId) }} lineAction={onMakeTask ? { label: 'Make Task', onRun: onMakeTask } : undefined}
        onChange={(next) => { work.current.draft = next; setDraft(next); setState('waiting'); }} />
      {state === 'failed' ? (
        <SemanticBanner tone="error" announce title={failure}><Button variant="secondary" onClick={() => void flush.current()}>Try again</Button></SemanticBanner>
      ) : <span role="status" style={{ fontSize: '12px', color: 'var(--cw-text-secondary)', minHeight: '18px' }}>{state === 'saving' || state === 'waiting' ? 'Saving…' : state === 'saved' ? 'Saved' : ''}</span>}
    </div>
  );
};

export const MeetingsWorkspace: React.FC<MeetingsWorkspaceProps> = ({
  loadState = 'ready',
  onReload,
  scope,
  currentProjectId,
  currentProjectName,
  viewerMembershipId,
  canCreate,
  isRestricted,
  upcoming,
  past,
  activeMeeting,
  projects,
  onSelectMeeting,
  people,
  actions,
  onSaveContent,
  onCreateRelatedTask,
  onCreateTaskFromLine,
  onUnlinkRelatedTask,
  onRelinkRelatedTask,
  onFindTasks,
  onCopyLink,
  onAddToBoard,
  onOpenInSchedule,
  onToggleShowCancelled,
  onAddRelatedItem,
  onRemoveRelatedItem
}) => {
  const pinItem = usePinItem();
  const recordTools = useRecordTools();
  const [creating, setCreating] = useState(false);
  const place = `meetings:${currentProjectId ?? 'my_work'}`;
  const [filterTime, setFilterTime] = useRemembered<'all' | 'upcoming' | 'past'>(`${place}:time`, 'all');
  const [filterProjectId, setFilterProjectId] = useRemembered(`${place}:project`, '');
  const [filterPerson, setFilterPerson] = useRemembered(`${place}:person`, '');
  const [editing, setEditing] = useState(false);
  const [sending, setSending] = useState(false);
  const [pendingAction, setPendingAction] = useState<PendingAction | null>(null);
  const [deletedOpen, setDeletedOpen] = useState(false);
  const [picking, setPicking] = useState<'related' | 'task' | null>(null);
  const [showCancelled, setShowCancelled] = useState(false);

  // Active workspace tab (initialized once per opened Meeting; never auto-switched while working)
  const [tabByMeeting, setTabByMeeting] = useState<Record<string, MeetingContentTab>>({});
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [showCompletedTasks, setShowCompletedTasks] = useState(false);
  /** A line of the Minutes on its way to becoming a Task (UX-129). */
  const [taskLine, setTaskLine] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  const [query, setQuery] = useState('');
  const wanted = query.trim().toLowerCase();
  useProvideHeaderSearch(activeMeeting ? null : { label: 'Search Meetings', testId: 'meetings-search', value: query, onChange: setQuery });
  const matches = (m: ScheduleItemSummary) =>
    (!wanted || `${m.title} ${m.permissions.canSeeProjectRelationship ? m.projectName ?? '' : ''}`.toLowerCase().includes(wanted)) &&
    (scope !== 'my_work' || !filterProjectId || m.projectId === filterProjectId) &&
    (!filterPerson || m.organizerMembershipId === filterPerson || m.participants.some((p) => p.membershipId === filterPerson || p.teamId === filterPerson));
  const filteredUpcoming = upcoming.filter(matches);
  const filteredPast = past.filter(matches);
  const upcomingDays = [...filteredUpcoming.reduce((days, m) => { const day = startDay(m); return days.set(day, [...(days.get(day) ?? []), m]); }, new Map<string, ScheduleItemSummary[]>())].sort(([a], [b]) => a.localeCompare(b));
  const openId = activeMeeting?.meeting.id ?? null;
  useEffect(() => { setEditing(false); setSending(false); setPicking(null); setErrorBanner(null); setTaskLine(null); }, [openId]);
  const attempt = (work: Promise<unknown>, fallback: string) => { setErrorBanner(null); work.catch((error: unknown) => setErrorBanner(messageOf(error, fallback))); };
  const orientationSummary = computeProjectMeetingsOrientation([...upcoming, ...past], new Date().toISOString(), formatDateTime);
  const fixedProject = scope === 'project' && currentProjectId ? { projectId: currentProjectId, name: currentProjectName ?? 'This Project' } : undefined;

  // Full Create Mode
  const [newStart, setNewStart] = useState('');
  const openNewMeeting = () => {
    setNewStart(localDateTime(new Date(`${localDateTime(Date.now()).slice(0, 13)}:00`).getTime() + 3_600_000));
    setCreating(true);
  };
  useWorkspaceShortcut('createMeeting', canCreate && !isRestricted && !creating && !activeMeeting, openNewMeeting);

  const createPanel = creating ? (
    <ScheduleEditor
      item={null} kind="meeting" start={newStart} end={localDateTime(new Date(newStart).getTime() + 3_600_000)} people={people} projects={projects} fixedProject={fixedProject}
      canCreateOrgWide={false} findConflicts={actions.findConflicts} onCancel={() => setCreating(false)}
      onSave={async (input, _changed, offsets) => {
        const created = await actions.create(input);
        for (const relativeOffsetMinutes of offsets) await actions.addReminder(created.id, { reminderKind: 'relative', relativeOffsetMinutes }).catch(() => undefined);
        setCreating(false);
        await onSelectMeeting(created.id);
      }}
    />
  ) : null;

  // Full Main-Area Meeting Workspace
  if (activeMeeting) {
    const { meeting } = activeMeeting;
    const mayEdit = meeting.permissions.canEdit && !isRestricted;
    const removal = removalActions(meeting, actions, (action) => { if (action === 'trash') void onSelectMeeting(null); });
    const over = Date.parse(meeting.endsAt) < Date.now();
    const maySend = !isRestricted && meeting.permissions.canSendInvitations && meeting.hasPendingSend;
    const meetingActions = [
      ...recordTools({ kind: 'meeting', id: meeting.id, title: meeting.title }),
      // After the Meeting it is seldom what somebody came for.
      ...(maySend && over ? [{ id: 'send', label: sendLabel(meeting), onSelect: () => setSending(true) }] : []),
      { id: 'copy-link', label: 'Copy link', onSelect: () => void onCopyLink(meeting.id).then(() => showToast('Link copied. It opens only for people who can already see this Meeting.'), () => setErrorBanner('The link could not be copied.')) },
      ...(isRestricted ? [] : pinItem({ kind: 'meeting', id: meeting.id, projectId: meeting.projectId ?? null, label: meeting.title })),
      ...(!isRestricted ? [{ id: 'board', label: 'Add to Board', onSelect: () => onAddToBoard(meeting) }] : []),
      ...(!isRestricted && meeting.permissions.canTakeOverOrganiser ? [{ id: 'take-over', label: 'Become organiser', onSelect: () => attempt(actions.takeOver(meeting.id), 'You could not become the organiser.') }] : []),
      ...(!isRestricted && meeting.permissions.canCancel && meeting.status !== 'cancelled' ? [{ id: 'cancel', label: 'Cancel Meeting', onSelect: () => setPendingAction(removal.cancel) }] : []),
      ...(!isRestricted && meeting.permissions.canDelete ? [{ id: 'delete', label: 'Delete', onSelect: () => deleteScheduleItem(meeting, actions, setPendingAction, removal.trash, () => void onSelectMeeting(null), (cause) => setErrorBanner(messageOf(cause, 'It could not be deleted.'))) }] : [])
    ];
    const activeTab: MeetingContentTab =
      tabByMeeting[meeting.id] ??
      resolveDefaultMeetingTab(meeting.startsAt, new Date().toISOString());

    const activeTasks = activeMeeting.relatedTasks.filter(
      (t) => t.status !== 'completed' && t.status !== 'cancelled'
    );
    const completedTasks = activeMeeting.relatedTasks.filter(
      (t) => t.status === 'completed' || t.status === 'cancelled'
    );

    return (
      <section style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 'var(--cw-space-2)' }}>
          <Button variant="ghost" onClick={() => void onSelectMeeting(null)}>
            <ArrowLeft size={14} /> Meetings
          </Button>
          <div style={{ display: 'flex', gap: 'var(--cw-space-2)' }}>
            {mayEdit && meeting.status !== 'cancelled' && !editing ? <Button variant="secondary" onClick={() => setEditing(true)}>Edit details</Button> : null}
            {maySend && !over ? (
              <Button variant="primary" onClick={() => setSending(true)}>
                {sendLabel(meeting)}
              </Button>
            ) : null}
            {onOpenInSchedule ? (
              <Button variant="secondary" onClick={onOpenInSchedule}>
                Open in Schedule
              </Button>
            ) : null}
            {meetingActions.length > 0 ? <OverflowMenu label="Meeting actions" actions={meetingActions} /> : null}
          </div>
        </div>

        {errorBanner ? <SemanticBanner tone="error" announce title={errorBanner} /> : null}
        {isRestricted ? null : <SomeoneLeft item={meeting} actions={actions} onError={setErrorBanner} />}
        {editing ? (
            <ScheduleEditor
              key={meeting.id} item={meeting} kind="meeting" start="" end="" people={people} projects={projects} canCreateOrgWide={false}
              findConflicts={actions.findConflicts} onCancel={() => setEditing(false)}
              onSave={async (_input, changed) => {
                if (!Object.keys(changed).length) return setEditing(false);
                const save = async (recurrenceScope: 'this' | 'this_and_future' | 'entire_series') => {
                  await actions.update(meeting.id, { ...changed, expectedRevision: meeting.rowRevision, recurrenceScope });
                  setEditing(false);
                };
                if (repeats(meeting)) setPendingAction({ title: 'Save changes to', confirmLabel: 'Save', repeating: true, kind: 'meeting', wholePatternOnly: 'recurrenceRule' in changed, run: save });
                else await save('this');
              }}
            />
        ) : null}

        <header style={{ borderBottom: '1px solid var(--cw-border-subtle)', paddingBottom: '10px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <h1 style={{ overflowWrap: 'anywhere' }}>{meeting.title}{meeting.status === 'cancelled' ? ' (Cancelled)' : ''}</h1>
          <div style={{ fontSize: '13px', color: 'var(--cw-text-secondary)', display: 'flex', gap: 'var(--cw-space-3)', flexWrap: 'wrap', overflowWrap: 'anywhere' }}>
            <span>{describeWhen(meeting)}{repeats(meeting) ? ` · ${describeRecurrence(meeting.recurrenceRule, formatDate)}` : ''}</span>
            {meeting.permissions.canSeeProjectRelationship && meeting.projectName ? <span>Project: {meeting.projectName}</span> : null}
            {meeting.location ? <span>Location: {meeting.location}</span> : null}
            {meeting.linkUrl ? <span>Link: {linkOf(meeting.linkUrl)}</span> : null}
          </div>
          {!over && !isRestricted && owedText(meeting) ? <Alert type="warning" showIcon data-testid="not-invited" title={owedText(meeting)} /> : null}
          <details style={{ fontSize: '13px' }}>
            <summary>Participants: {[meeting.organizerDisplayName, ...meeting.participants.filter((p) => p.role !== 'organizer').map((p) => p.displayName)].join(', ')}</summary>
            <ParticipantList item={meeting} />
          </details>
          {meeting.permissions.canRsvp && meeting.status !== 'cancelled' && !isRestricted ? <RsvpButtons item={meeting} actions={actions} onError={setErrorBanner} /> : null}
        </header>

        {/* Exactly Three Primary Content Tabs: Agenda · Minutes · Related Tasks */}
        <SegmentedControl
          ariaLabel="Meeting sections"
          value={activeTab}
          onChange={(key) => setTabByMeeting((prev) => ({ ...prev, [meeting.id]: key }))}
          options={[
            { id: 'agenda', label: 'Agenda', about: 'agenda' },
            { id: 'minutes', label: 'Minutes', about: 'minutes' },
            { id: 'related_tasks', label: 'Related Tasks', about: 'related_tasks' }
          ]}
        />

        {activeTab !== 'related_tasks' ? (
          <>
            <MeetingDocument
              key={`${meeting.id}-${activeTab}`} label={activeTab === 'agenda' ? 'Agenda' : 'Minutes'} placeholder={activeTab === 'agenda' ? MEETING_AGENDA_PLACEHOLDER : MEETING_MINUTES_PLACEHOLDER}
              html={activeTab === 'agenda' ? activeMeeting.agendaHtml : activeMeeting.minutesHtml} revision={activeTab === 'agenda' ? activeMeeting.agendaRevision : activeMeeting.minutesRevision}
              readOnly={!mayEdit} loadPeople={() => actions.loadPeople(meeting.id)} onSave={(html, revision, mentioned) => onSaveContent(meeting.id, activeTab, html, revision, mentioned)}
              onMakeTask={(line) => {
                const title = line.trim().slice(0, 300);
                if (title && activeMeeting.relatedTasks.some((t) => t.title.trim().toLowerCase() === title.toLowerCase())) showToast(`“${title}” is already a Task of this Meeting.`);
                else setTaskLine(title);
              }}
            />
            {activeMeeting.conflictRevisions.filter((copy) => copy.docKind === activeTab).map((copy) => (
              <details key={copy.id} style={{ fontSize: '13px' }}>
                <summary>Unsaved copy from {formatDateTime(copy.createdAt)}. Someone else saved first, so this text was kept here.</summary>
                <RichTextView html={copy.contentHtml} />
              </details>
            ))}
          </>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', fontSize: '13px' }}>
            {meeting.permissions.canEdit && !isRestricted ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!newTaskTitle.trim()) return;
                  attempt(onCreateRelatedTask(meeting.id, newTaskTitle.trim(), meeting.projectId).then(() => setNewTaskTitle('')), 'The Task was not created.');
                }}
                style={{ display: 'flex', gap: 'var(--cw-space-2)' }}
              >
                <Input
                  placeholder="New Task title…"
                  value={newTaskTitle}
                  onChange={(e) => setNewTaskTitle(e.target.value)}
                  style={{ flex: 1 }}
                />
                <Button type="submit" variant="primary">
                  + Create Task
                </Button>
                <Button variant="secondary" onClick={() => setPicking('task')}>Add existing Task</Button>
              </form>
            ) : null}

            {activeTasks.length === 0 ? (
              <EmptyState title="No open Tasks" description="Type a title above, or place the cursor on a line in Agenda or Minutes and choose Make Task." />
            ) : (
              <table className="cw-tasks-table" style={{ width: '100%', borderCollapse: 'collapse', border: '1px solid var(--cw-border-subtle)' }}>
                <thead>
                  <tr style={{ textAlign: 'left', borderBottom: '1px solid var(--cw-border-subtle)', color: 'var(--cw-text-secondary)', background: 'var(--cw-bg-daylight)' }}>
                    <th style={{ padding: '6px 8px' }}>Task</th>
                    <th style={{ padding: '6px 8px' }}>Assignee</th>
                    <th style={{ padding: '6px 8px' }}>Due</th>
                    <th style={{ padding: '6px 8px' }}>Status</th>
                    <th style={{ padding: '6px 8px' }}>Priority</th>
                    <th style={{ padding: '6px 8px' }} />
                  </tr>
                </thead>
                <tbody>
                  {activeTasks.map((t) => (
                    <tr key={t.id} style={{ borderBottom: '1px solid var(--cw-border-subtle)' }}>
                      <td style={{ padding: '6px 8px', fontWeight: 500 }}>{t.title}</td>
                      <td style={{ padding: '6px 8px' }}>
                        {t.effectiveAssignees.map((a) => a.displayName).join(', ') || 'Unassigned'}
                      </td>
                      <td style={{ padding: '6px 8px' }}>{t.dueDate ? formatDate(t.dueDate) : ''}</td>
                      <td style={{ padding: '6px 8px' }}>{TASK_STATUS_LABELS[t.status]}</td>
                      <td style={{ padding: '6px 8px' }}>{TASK_PRIORITY_LABELS[t.priority]}</td>
                      <td style={{ padding: '6px 8px' }}>
                        {meeting.permissions.canEdit && !isRestricted ? (
                          <Button
                            variant="ghost"
                            onClick={async () => {
                              await onUnlinkRelatedTask(meeting.id, t.id);
                              showToast('Removed from Related Tasks. The Task itself stays.', () => onRelinkRelatedTask(meeting.id, t.id));
                            }}
                          >
                            Remove from Related Tasks
                          </Button>
                        ) : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}

            {completedTasks.length > 0 ? (
              <div>
                <Button variant="ghost" onClick={() => setShowCompletedTasks((v) => !v)}>
                  {showCompletedTasks ? 'Hide' : 'Show'} Completed ({completedTasks.length})
                </Button>
                {showCompletedTasks ? (
                  <ul style={{ margin: '6px 0 0', paddingLeft: '18px' }}>
                    {completedTasks.map((t) => (
                      <li key={t.id}>
                        {t.title} ({TASK_STATUS_LABELS[t.status]})
                      </li>
                    ))}
                  </ul>
                ) : null}
              </div>
            ) : null}
          </div>
        )}

        {/* Shared Meeting-Level Supporting Sections outside the 3 tabs */}
        <div
          style={{
            borderTop: '1px solid var(--cw-border-subtle)',
            paddingTop: '12px',
            fontSize: '13px',
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
            gap: 'var(--cw-space-4)'
          }}
        >
          <div data-testid="meeting-attachments-section" className="cw-meeting-section">
            <ItemSupport itemId={meeting.id} startsAt={meeting.startsAt} canEdit={meeting.permissions.canEdit} readOnly={isRestricted} show={{ reminders: meeting.status !== 'cancelled', attachments: true }} actions={actions} />
          </div>

          {/* Related (non-Task accessible Creative Work OS records) */}
          <div data-testid="meeting-related-section" className="cw-meeting-section">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 'var(--cw-space-2)' }}>
              <strong>Related ({activeMeeting.relatedItems.length})</strong>
              {mayEdit ? <Button variant="secondary" data-testid="meeting-add-related-btn" onClick={() => setPicking('related')}>+ Add</Button> : null}
            </div>

            {activeMeeting.relatedItems.length === 0 ? (
              <div style={{ color: 'var(--cw-text-secondary)', marginTop: '6px' }}>No related items.</div>
            ) : (
              <ul style={{ margin: '6px 0 0', paddingLeft: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                {activeMeeting.relatedItems.map((r) => (
                  <li
                    key={r.id}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      padding: '5px 8px',
                      border: '1px solid var(--cw-border-subtle)',
                      borderRadius: 'var(--cw-radius-sm)',
                      background: 'var(--cw-bg-daylight)'
                    }}
                  >
                    <span style={{ minWidth: 0, overflowWrap: 'anywhere' }}>
                      <Button variant="ghost" onClick={() => actions.openReference({ targetKind: r.targetKind, targetId: r.targetId, label: r.displayLabel, detail: r.detail, projectId: r.projectId })}>{r.displayLabel}</Button>
                      <span style={{ fontSize: '11px', color: 'var(--cw-text-secondary)' }}>{r.detail}</span>
                    </span>
                    {mayEdit ? <Button variant="ghost" aria-label={`Remove related ${r.displayLabel}`} onClick={() => attempt(onRemoveRelatedItem(meeting.id, r.id), 'It could not be removed.')}>Remove</Button> : null}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
        <ReferencePickerDialog open={picking === 'related'} title="Add related" find={(query) => actions.findReferences(meeting.id, query, true)} onClose={() => setPicking(null)} onPick={(target) => onAddRelatedItem(meeting.id, target)} />
        <ReferencePickerDialog open={picking === 'task'} title="Add existing Task" description="Only a link is added. The Task stays where it is." onClose={() => setPicking(null)}
          find={async (query) => (await onFindTasks(query)).filter((t) => !activeMeeting.relatedTasks.some((r) => r.id === t.id)).map((t) => ({ targetKind: 'task', targetId: t.id, label: t.title, detail: t.detail, projectId: null }))}
          onPick={(target) => onRelinkRelatedTask(meeting.id, target.targetId)} />
        <SendReviewDialog item={sending ? meeting : null} repeating={repeats(meeting)} actions={actions} onClose={() => setSending(false)} />
        <ScheduleActionDialog action={pendingAction} onClose={() => setPendingAction(null)} />
        {taskLine !== null ? (
          <CreatePanel scope="my_work" single members={people.members} teams={people.teams} projects={projects} onCancel={() => setTaskLine(null)}
            initial={{ title: taskLine, projectId: projects.some((p) => p.projectId === meeting.projectId && p.canEdit) ? meeting.projectId : null }}
            onCreate={async (input) => {
              await onCreateTaskFromLine(meeting.id, input);
              setTaskLine(null);
              showToast(`Task “${input.title}” created and linked to this Meeting.`);
            }} />
        ) : null}
      </section>
    );
  }

  // Meetings List View (Upcoming nearest first, Past most recent first)
  const whoIsIn = (m: ScheduleItemSummary) => {
    const people = [{ id: m.organizerMembershipId, name: m.organizerDisplayName }, ...m.participants.filter((p) => p.role !== 'organizer' && !p.viaTeam).map((p) => ({ id: p.membershipId, name: p.displayName }))];
    const others = people.filter((p) => p.id !== viewerMembershipId);
    const first = others.length < people.length ? 'You' : others.shift()!.name;
    return !others.length ? (first === 'You' ? 'Only you' : first) : `${first} and ${others.length === 1 ? others[0]!.name : `${others.length} others`}`;
  };
  const renderRows = (list: ScheduleItemSummary[], past = false) =>
    list.map((m) => (
      <div
        key={m.id}
        role="button"
        tabIndex={0}
        onClick={() => void onSelectMeeting(m.id)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') void onSelectMeeting(m.id);
        }}
        className="cw-person-row"
        style={{ justifyContent: 'space-between', textDecoration: m.status === 'cancelled' ? 'line-through' : 'none' }}
      >
        <div>
          <strong style={{ color: 'var(--cw-text-primary)' }}>{m.title}</strong>
          {m.recurrenceRule && m.recurrenceRule.frequency !== 'never' ? (
            <RepeatIcon size={12} aria-label="Repeats" style={{ marginInlineStart: 6 }} />
          ) : null}
          <div style={{ fontSize: '12px', color: 'var(--cw-text-secondary)' }}>
            {past ? describeWhen(m) : describeTime(m)}
            {/* Not once more what the title says already. */}
            {scope === 'my_work' && m.permissions.canSeeProjectRelationship && m.projectName && !m.title.toLowerCase().includes(m.projectName.toLowerCase())
              ? ` · ${m.projectName}`
              : ''}
          </div>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'flex-end', alignItems: 'center', gap: 8, fontSize: '12px', color: 'var(--cw-text-secondary)', overflowWrap: 'anywhere' }}>
          {whoIsIn(m)}
          {!past && !isRestricted && owedText(m) ? <StatusTag tone="warning">{sendLabel(m).startsWith('Send inv') ? 'Not invited yet' : 'Changes not sent'}</StatusTag> : null}
          {past && m.hasMinutes === false && m.status !== 'cancelled' ? <StatusTag tone="neutral">No minutes yet</StatusTag> : null}
        </div>
      </div>
    ));

  const [workspaceMenu, setWorkspaceMenu] = useState<{ x: number; y: number } | null>(null);

  if (deletedOpen) {
    return (
      <RecentlyDeletedPage
        title={scope === 'project' ? 'Project Meetings Trash' : 'Meetings Trash'}
        backLabel={scope === 'project' ? 'Project Meetings' : 'Meetings'}
        level={scope === 'project' ? 2 : 1}
        kind="meeting"
        actions={actions}
        onBack={() => setDeletedOpen(false)}
      />
    );
  }

  return (
    <section
      style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-3)', flex: 1 }}
      onContextMenu={(e) => {
        if (isEditableContextTarget(e.target)) return;
        if (e.target instanceof Element && e.target.closest('button, a, [role="listitem"], [data-row]')) return;
        if (!canCreate || isRestricted) return;
        e.preventDefault();
        setWorkspaceMenu({ x: e.clientX, y: e.clientY });
      }}
    >
      <PageHead level={scope === 'project' ? 2 : 1} title={scope === 'project' ? 'Project Meetings' : 'Meetings'} noteTestId={scope === 'project' ? 'project-meetings-orientation' : undefined}
        about={scope === 'project' ? 'project_project_meetings' : 'meetings'} note={scope === 'project' && loadState === 'ready' ? orientationSummary : null}
        tools={canCreate && !isRestricted ? (
          <Button variant="primary" title={workspaceShortcutLabel('createMeeting')} onClick={openNewMeeting}>
            + New Meeting
          </Button>
        ) : null}
        secondaryTools={<>
          <ViewPanel label="Filter" ariaLabel="Meeting filters" count={[filterTime !== 'all', scope === 'my_work' && filterProjectId, filterPerson, showCancelled].filter(Boolean).length}>
            <ViewSelect label="Time" value={filterTime} onChange={(value) => setFilterTime(value as 'all' | 'upcoming' | 'past')} options={[['all', 'Upcoming and past'], ['upcoming', 'Upcoming'], ['past', 'Past']]} />
            {scope === 'my_work' ? <ViewSelect label="Project" value={filterProjectId} onChange={setFilterProjectId} options={[['', 'All Projects'], ...projects.map((p) => [p.projectId, p.name] as const)]} /> : null}
            {people.members.length ? (
              <ViewSelect label="Participant" value={filterPerson} onChange={setFilterPerson}
                options={[['', 'Everyone'], ...people.members.map((m) => [m.membershipId, m.displayName] as const), ...people.teams.map((t) => [t.teamId, `Team: ${t.name}`] as const)]} />
            ) : null}
            <Checkbox checked={showCancelled} onChange={(e) => { setShowCancelled(e.target.checked); onToggleShowCancelled?.(e.target.checked); }}>Show cancelled</Checkbox>
          </ViewPanel>
          <TrashButton disabled={isRestricted} onClick={() => setDeletedOpen(true)} />
        </>} />

      {loadState !== 'ready' ? <ListStatus state={loadState} label="Meetings" rowHeight={52} onRetry={onReload} /> : null}

      {loadState === 'ready' && filterTime !== 'past' ? (
        <section aria-label="Upcoming" className="cw-list-part">
          <h2>
            Upcoming ({filteredUpcoming.length})
          </h2>
          {filteredUpcoming.length === 0 && wanted ? <p className="cw-note">No Meeting matches.</p> : filteredUpcoming.length === 0 ? (
            <EmptyState title="No upcoming Meetings" description="Agenda, Minutes and follow-up Tasks stay together in one Meeting." action={canCreate && !isRestricted ? <Button variant="primary" onClick={openNewMeeting}>New Meeting</Button> : undefined} />
          ) : (
            <div className="cw-person-list">
              {upcomingDays.map(([day, list]) => (
                <React.Fragment key={day}>
                  <h3 className="cw-list-day">{dayHeading(day, viewerCalendarDate())} <span>{list.length}</span></h3>
                  {renderRows(list)}
                </React.Fragment>
              ))}
            </div>
          )}
        </section>
      ) : null}

      {loadState === 'ready' && filterTime !== 'upcoming' && (filterTime === 'past' || wanted || filteredPast.length + filteredUpcoming.length > 0) ? (
        <section aria-label="Past" className="cw-list-part">
          <h2>
            Past ({filteredPast.length})
          </h2>
          {filteredPast.length === 0 ? (
            <div style={{ fontSize: '13px', color: 'var(--cw-text-secondary)' }}>{wanted ? 'No Meeting matches.' : 'No past Meetings.'}</div>
          ) : (
            <div className="cw-person-list">{renderRows(filteredPast, true)}</div>
          )}
        </section>
      ) : null}
      {createPanel}
      <ContextMenu
        open={Boolean(workspaceMenu)}
        x={workspaceMenu?.x ?? 0}
        y={workspaceMenu?.y ?? 0}
        ariaLabel="Meetings workspace actions"
        onClose={() => setWorkspaceMenu(null)}
        items={[
          ...(canCreate && !isRestricted ? [{ id: 'meetings-ctx-new', group: 'create', label: 'New Meeting', onSelect: () => { setWorkspaceMenu(null); openNewMeeting(); } }] : []),
          ...(!isRestricted ? [{ id: 'meetings-ctx-trash', group: 'manage', label: 'Trash', onSelect: () => { setWorkspaceMenu(null); setDeletedOpen(true); } }] : []),
          { id: 'meetings-ctx-refresh', group: 'refresh', label: 'Refresh', hint: 'F5', onSelect: () => { setWorkspaceMenu(null); triggerUniversalRefresh(); } }
        ]}
      />
    </section>
  );
};
