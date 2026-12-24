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
  describeRecurrence,
  resolveDefaultMeetingTab
} from '@cwos/domain';
import { Button } from '../components/Button';
import { formatDate, formatDateTime, localDateTime } from '../components/dateTime';
import { ListStatus, type ListLoadState } from '../components/Loading';
import { SemanticBanner } from '../components/DesignSystemPrimitives';
import { SegmentedControl } from '../components/SegmentedControl';
import { OverflowMenu } from '../components/OverflowMenu';
import { RichTextEditor, RichTextView } from '../projects/RichTextEditor';
import { ItemSupport } from '../schedule/ItemSupport';
import { ScheduleEditor } from '../schedule/ScheduleEditor';
import { RecentlyDeletedDialog, ReferencePickerDialog, ScheduleActionDialog, SendReviewDialog, type PendingAction } from '../schedule/ScheduleDialogs';
import { ParticipantList, RsvpButtons, describeWhen, linkOf, removalActions } from '../schedule/ScheduleItemDetails';
import { messageOf, repeats, type ScheduleItemActions, type SchedulePeople } from '../schedule/scheduleActions';
import { Input, Select, Checkbox } from 'antd';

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
  canCreate: boolean;
  isRestricted: boolean;
  orientationSummary?: string;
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
    expectedRevision: number
  ) => Promise<{ revision: number }>;
  onCreateRelatedTask: (meetingId: string, title: string, projectId: string | null) => Promise<void>;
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
  label: string; placeholder: string; html: string; revision: number; readOnly: boolean; onSave: (html: string, revision: number) => Promise<{ revision: number }>;
}> = ({ label, placeholder, html, revision, readOnly, onSave }) => {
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
    const sending = w.draft;
    try {
      w.revision = (await save.current(sending, w.revision)).revision;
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
      <RichTextEditor ariaLabel={label} placeholder={placeholder} value={draft} minHeightPx={200} onBlur={() => void flush.current()}
        onChange={(next) => { work.current.draft = next; setDraft(next); setState('waiting'); }} />
      {state === 'failed' ? (
        <SemanticBanner tone="error" announce title={failure}><Button size="sm" variant="secondary" onClick={() => void flush.current()}>Try again</Button></SemanticBanner>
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
  canCreate,
  isRestricted,
  orientationSummary,
  upcoming,
  past,
  activeMeeting,
  projects,
  onSelectMeeting,
  people,
  actions,
  onSaveContent,
  onCreateRelatedTask,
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
  const [creating, setCreating] = useState(false);
  const [filterTime, setFilterTime] = useState<'all' | 'upcoming' | 'past'>('all');
  const [filterProjectId, setFilterProjectId] = useState('');
  const [filterPerson, setFilterPerson] = useState('');
  const [editing, setEditing] = useState(false);
  const [sending, setSending] = useState(false);
  const [pendingAction, setPendingAction] = useState<PendingAction | null>(null);
  const [deletedOpen, setDeletedOpen] = useState(false);
  const [picking, setPicking] = useState<'related' | 'task' | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [showCancelled, setShowCancelled] = useState(false);

  // Active workspace tab (initialized once per opened Meeting; never auto-switched while working)
  const [tabByMeeting, setTabByMeeting] = useState<Record<string, MeetingContentTab>>({});
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [showCompletedTasks, setShowCompletedTasks] = useState(false);
  const [undoUnlinkedTask, setUndoUnlinkedTask] = useState<{ meetingId: string; taskId: string } | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  const matches = (m: ScheduleItemSummary) =>
    (scope !== 'my_work' || !filterProjectId || m.projectId === filterProjectId) &&
    (!filterPerson || m.organizerMembershipId === filterPerson || m.participants.some((p) => p.membershipId === filterPerson || p.teamId === filterPerson));
  const filteredUpcoming = upcoming.filter(matches);
  const filteredPast = past.filter(matches);
  const openId = activeMeeting?.meeting.id ?? null;
  useEffect(() => { setEditing(false); setSending(false); setPicking(null); setErrorBanner(null); setNotice(null); }, [openId]);
  const attempt = (work: Promise<unknown>, fallback: string) => { setErrorBanner(null); work.catch((error: unknown) => setErrorBanner(messageOf(error, fallback))); };
  const fixedProject = scope === 'project' && currentProjectId ? { projectId: currentProjectId, name: currentProjectName ?? 'This Project' } : undefined;

  // Full Create Mode
  const [newStart, setNewStart] = useState('');
  const openNewMeeting = () => {
    setNewStart(localDateTime(new Date(`${localDateTime(Date.now()).slice(0, 13)}:00`).getTime() + 3_600_000));
    setCreating(true);
  };
  useWorkspaceShortcut('createMeeting', canCreate && !isRestricted && !creating && !activeMeeting, openNewMeeting);

  if (creating) {
    return (
      <section style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-3)', maxWidth: '640px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h1 style={{ margin: 0, fontSize: '20px' }}>New Meeting</h1>
          <Button variant="secondary" size="sm" onClick={() => setCreating(false)}>
            Back to Meetings
          </Button>
        </div>
        <ScheduleEditor
          item={null} kind="meeting" start={newStart} end={localDateTime(new Date(newStart).getTime() + 3_600_000)} people={people} projects={projects} fixedProject={fixedProject}
          canCreateOrgWide={false} compact={false} findConflicts={actions.findConflicts} onCancel={() => setCreating(false)}
          onSave={async (input, _changed, offsets) => {
            const created = await actions.create(input);
            for (const relativeOffsetMinutes of offsets) await actions.addReminder(created.id, { reminderKind: 'relative', relativeOffsetMinutes }).catch(() => undefined);
            setCreating(false);
            await onSelectMeeting(created.id);
          }}
        />
      </section>
    );
  }

  // Full Main-Area Meeting Workspace
  if (activeMeeting) {
    const { meeting } = activeMeeting;
    const mayEdit = meeting.permissions.canEdit && !isRestricted;
    const removal = removalActions(meeting, actions, (action) => { if (action === 'trash') void onSelectMeeting(null); });
    const meetingActions = [
      { id: 'copy-link', label: 'Copy link', onSelect: () => void onCopyLink(meeting.id).then(() => setNotice('Link copied. It opens only for people who can already see this Meeting.'), () => setErrorBanner('The link could not be copied.')) },
      ...(!isRestricted ? [{ id: 'board', label: 'Add to Board', onSelect: () => onAddToBoard(meeting) }] : []),
      ...(!isRestricted && meeting.permissions.canTakeOverOrganiser ? [{ id: 'take-over', label: 'Become organiser', onSelect: () => attempt(actions.takeOver(meeting.id), 'You could not become the organiser.') }] : []),
      ...(!isRestricted && meeting.permissions.canCancel && meeting.status !== 'cancelled' ? [{ id: 'cancel', label: 'Cancel Meeting', onSelect: () => setPendingAction(removal.cancel) }] : []),
      ...(!isRestricted && meeting.permissions.canDelete ? [{ id: 'delete', label: 'Delete', destructive: true, onSelect: () => setPendingAction(removal.trash) }] : [])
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
          <Button variant="ghost" size="sm" onClick={() => void onSelectMeeting(null)}>
            ← Back to Meetings
          </Button>
          <div style={{ display: 'flex', gap: 'var(--cw-space-2)' }}>
            {mayEdit && meeting.status !== 'cancelled' && !editing ? <Button variant="secondary" size="sm" onClick={() => setEditing(true)}>Edit details</Button> : null}
            {!isRestricted && meeting.permissions.canSendInvitations && meeting.hasPendingSend ? (
              <Button variant="primary" size="sm" onClick={() => setSending(true)}>
                Send…
              </Button>
            ) : null}
            {onOpenInSchedule ? (
              <Button variant="secondary" size="sm" onClick={onOpenInSchedule}>
                Open in Schedule
              </Button>
            ) : null}
            {meetingActions.length > 0 ? <OverflowMenu label="Meeting actions" actions={meetingActions} /> : null}
          </div>
        </div>

        {errorBanner ? <SemanticBanner tone="error" announce title={errorBanner} /> : null}
        {notice ? <SemanticBanner tone="success" announce title={notice} /> : null}
        {editing ? (
          <section aria-label="Meeting details" style={{ maxWidth: '640px' }}>
            <ScheduleEditor
              key={meeting.id} item={meeting} kind="meeting" start="" end="" people={people} projects={projects} canCreateOrgWide={false} compact={false}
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
          </section>
        ) : null}

        <header style={{ borderBottom: '1px solid var(--cw-border-subtle)', paddingBottom: '10px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <h1 style={{ margin: 0, fontSize: '20px', overflowWrap: 'anywhere' }}>{meeting.title}{meeting.status === 'cancelled' ? ' (Cancelled)' : ''}</h1>
          <div style={{ fontSize: '13px', color: 'var(--cw-text-secondary)', display: 'flex', gap: 'var(--cw-space-3)', flexWrap: 'wrap', overflowWrap: 'anywhere' }}>
            <span>{describeWhen(meeting)}{repeats(meeting) ? ` · ${describeRecurrence(meeting.recurrenceRule, formatDate)}` : ''}</span>
            {meeting.permissions.canSeeProjectRelationship && meeting.projectName ? <span>Project: {meeting.projectName}</span> : null}
            {meeting.location ? <span>Location: {meeting.location}</span> : null}
            {meeting.linkUrl ? <span>Link: {linkOf(meeting.linkUrl)}</span> : null}
          </div>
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
            { id: 'agenda', label: 'Agenda' },
            { id: 'minutes', label: 'Minutes' },
            { id: 'related_tasks', label: 'Related Tasks' }
          ]}
        />

        {activeTab !== 'related_tasks' ? (
          <>
            <MeetingDocument
              key={`${meeting.id}-${activeTab}`} label={activeTab === 'agenda' ? 'Agenda' : 'Minutes'} placeholder={activeTab === 'agenda' ? MEETING_AGENDA_PLACEHOLDER : MEETING_MINUTES_PLACEHOLDER}
              html={activeTab === 'agenda' ? activeMeeting.agendaHtml : activeMeeting.minutesHtml} revision={activeTab === 'agenda' ? activeMeeting.agendaRevision : activeMeeting.minutesRevision}
              readOnly={!mayEdit} onSave={(html, revision) => onSaveContent(meeting.id, activeTab, html, revision)}
            />
            {activeMeeting.conflictRevisions.filter((copy) => copy.docKind === activeTab).map((copy) => (
              <details key={copy.id} style={{ fontSize: '13px' }}>
                <summary>Unsaved copy from {formatDateTime(copy.createdAt)}. Someone else saved first, so this text was kept here.</summary>
                <RichTextView html={copy.contentHtml} />
              </details>
            ))}
            {mayEdit ? <div><Button variant="ghost" size="sm" onClick={() => setTabByMeeting((prev) => ({ ...prev, [meeting.id]: 'related_tasks' }))}>+ Create Task</Button></div> : null}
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
                <Button type="submit" variant="primary" size="sm">
                  + Create Task
                </Button>
                <Button variant="secondary" size="sm" onClick={() => setPicking('task')}>Add existing Task</Button>
              </form>
            ) : null}

            {undoUnlinkedTask ? (
              <div role="status" style={{ padding: '6px 10px', background: 'var(--cw-bg-daylight)', border: '1px solid var(--cw-border-subtle)', borderRadius: 'var(--cw-radius-sm)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span>Removed from Related Tasks</span>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={async () => {
                    const u = undoUnlinkedTask;
                    setUndoUnlinkedTask(null);
                    await onRelinkRelatedTask(u.meetingId, u.taskId);
                  }}
                >
                  Undo
                </Button>
              </div>
            ) : null}

            {activeTasks.length === 0 ? (
              <div style={{ color: 'var(--cw-text-secondary)' }}>No active Related Tasks.</div>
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
                            size="sm"
                            onClick={async () => {
                              await onUnlinkRelatedTask(meeting.id, t.id);
                              setUndoUnlinkedTask({ meetingId: meeting.id, taskId: t.id });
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
                <Button variant="ghost" size="sm" onClick={() => setShowCompletedTasks((v) => !v)}>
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
              {mayEdit ? <Button variant="secondary" size="sm" data-testid="meeting-add-related-btn" onClick={() => setPicking('related')}>+ Add</Button> : null}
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
                      <Button variant="ghost" size="sm" onClick={() => actions.openReference({ targetKind: r.targetKind, targetId: r.targetId, label: r.displayLabel, detail: r.detail, projectId: r.projectId })}>{r.displayLabel}</Button>
                      <span style={{ fontSize: '11px', color: 'var(--cw-text-secondary)' }}>{r.detail}</span>
                    </span>
                    {mayEdit ? <Button variant="ghost" size="sm" aria-label={`Remove related ${r.displayLabel}`} onClick={() => attempt(onRemoveRelatedItem(meeting.id, r.id), 'It could not be removed.')}>Remove</Button> : null}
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
      </section>
    );
  }

  // Meetings List View (Upcoming nearest first, Past most recent first)
  const renderRows = (list: ScheduleItemSummary[]) =>
    list.map((m) => (
      <div
        key={m.id}
        role="button"
        tabIndex={0}
        onClick={() => void onSelectMeeting(m.id)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') void onSelectMeeting(m.id);
        }}
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          padding: '10px 12px',
          border: '1px solid var(--cw-border-subtle)',
          borderRadius: 'var(--cw-radius-sm)',
          background: 'var(--cw-bg-surface)',
          cursor: 'pointer',
          fontSize: '13px',
          textDecoration: m.status === 'cancelled' ? 'line-through' : 'none'
        }}
      >
        <div>
          <strong style={{ color: 'var(--cw-text-primary)' }}>{m.title}</strong>
          {m.recurrenceRule && m.recurrenceRule.frequency !== 'never' ? (
            <span aria-label="Repeats" style={{ marginLeft: '6px', fontSize: '11px', color: 'var(--cw-ai)', fontWeight: 600 }}>
              ↻
            </span>
          ) : null}
          <div style={{ fontSize: '12px', color: 'var(--cw-text-secondary)' }}>
            {describeWhen(m)}
            {scope === 'my_work' && m.permissions.canSeeProjectRelationship && m.projectName
              ? ` · ${m.projectName}`
              : ''}
          </div>
        </div>
        <div style={{ fontSize: '12px', color: 'var(--cw-text-secondary)' }}>
          {m.participants.length + 1} participant{m.participants.length === 0 ? '' : 's'}
        </div>
      </div>
    ));

  return (
    <section style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-3)' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 'var(--cw-space-2)' }}>
        <div>
          <h1 style={{ margin: 0, fontSize: '20px', fontWeight: 600 }}>
            {scope === 'project' ? 'Project Meetings' : 'Meetings'}
          </h1>
          {scope === 'project' && orientationSummary ? (
            <p
              data-testid="project-meetings-orientation"
              style={{ margin: '4px 0 0', fontSize: '13px', color: 'var(--cw-text-secondary)' }}
            >
              {orientationSummary}
            </p>
          ) : null}
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--cw-space-2)', alignItems: 'center', fontSize: '13px', minWidth: 0 }}>
          <Select style={{ minWidth: 120 }} aria-label="Filter by time" value={filterTime} onChange={(value: string) => setFilterTime(value as 'all' | 'upcoming' | 'past')}>
            <Select.Option value="all">Upcoming &amp; Past</Select.Option>
            <Select.Option value="upcoming">Upcoming</Select.Option>
            <Select.Option value="past">Past</Select.Option>
          </Select>
          {scope === 'my_work' ? (
            <Select style={{ minWidth: 120 }} aria-label="Filter by Project" value={filterProjectId} onChange={(value: string) => setFilterProjectId(value)}>
              <Select.Option value="">All Projects</Select.Option>
              {projects.map((p) => (
                <Select.Option key={p.projectId} value={p.projectId}>
                  {p.name}
                </Select.Option>
              ))}
            </Select>
          ) : null}
          {people.members.length ? (
            <Select showSearch optionFilterProp="label" style={{ minWidth: 140 }} aria-label="Filter by Participant" value={filterPerson} onChange={setFilterPerson}
              options={[{ value: '', label: 'All Participants' }, ...people.members.map((m) => ({ value: m.membershipId, label: m.displayName })), ...people.teams.map((t) => ({ value: t.teamId, label: `Team: ${t.name}` }))]} />
          ) : null}
          <Button variant="ghost" size="sm" disabled={isRestricted} onClick={() => setDeletedOpen(true)}>Recently deleted</Button>
          <Checkbox checked={showCancelled} onChange={(e) => {
                setShowCancelled(e.target.checked);
                onToggleShowCancelled?.(e.target.checked);
              }} style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '12px', color: 'var(--cw-text-primary)' }}>Show cancelled</Checkbox>
          {canCreate && !isRestricted ? (
            <Button variant="primary" size="sm" title={workspaceShortcutLabel('createMeeting')} onClick={openNewMeeting}>
              + New Meeting
            </Button>
          ) : null}
        </div>
      </div>

      {loadState !== 'ready' ? <ListStatus state={loadState} label="Meetings" rowHeight={52} onRetry={onReload} /> : null}

      {loadState === 'ready' && filterTime !== 'past' ? (
        <div className="cw-meeting-section" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-2)' }}>
          <h2 style={{ margin: 0, fontSize: '13px', color: 'var(--cw-text-strong)', textTransform: 'uppercase' }}>
            Upcoming ({filteredUpcoming.length})
          </h2>
          {filteredUpcoming.length === 0 ? (
            <div style={{ fontSize: '13px', color: 'var(--cw-text-secondary)' }}>No upcoming Meetings.</div>
          ) : (
            renderRows(filteredUpcoming)
          )}
        </div>
      ) : null}

      {loadState === 'ready' && filterTime !== 'upcoming' ? (
        <div className="cw-meeting-section cw-meeting-section--past" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-2)' }}>
          <h2 style={{ margin: 0, fontSize: '13px', color: 'var(--cw-text-strong)', textTransform: 'uppercase' }}>
            Past ({filteredPast.length})
          </h2>
          {filteredPast.length === 0 ? (
            <div style={{ fontSize: '13px', color: 'var(--cw-text-secondary)' }}>No past Meetings.</div>
          ) : (
            renderRows(filteredPast)
          )}
        </div>
      ) : null}
      <RecentlyDeletedDialog open={deletedOpen} kind="meeting" actions={actions} onClose={() => setDeletedOpen(false)} />
    </section>
  );
};
