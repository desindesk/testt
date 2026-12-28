import React, { useMemo, useRef, useState } from 'react';
import { TaskCommentRecord, TaskStatus, formatTaskDate, isTaskOverdue, validateTaskDates } from '@cwos/domain';
import { RemindWhom, reminderPeople, whomChoices, type WhomChoice } from '../components/RemindWhom';
import { useRecordTools } from '../components/RecordTools';
import { Button } from '../components/Button';
import { formatDateTime } from '../components/dateTime';
import { ConfirmDialog, PopoverMenu } from '../components/Overlays';
import { DeleteIcon } from '../components/Icons';
import { DateInput, TimeInput } from '../components/DateInput';
import { SidePanel } from '../components/SidePanel';
import {
  AssigneePicker,
  DateField,
  Field,
  InlineText,
  Notice,
  PrioritySelect,
  StatusControl,
  TaskDetailsPayload,
  TaskFieldPatch,
  TaskMemberOption,
  TaskMentionable,
  TaskProjectOption,
  TaskReminderItem,
  TaskTeamOption,
  assigneeSummary,
  errorText,
  fieldStyle
} from './TaskParts';
import { Input, Select } from 'antd';
import { usePinItem } from '../components/PinRecords';

export interface TaskCommentInput {
  idempotencyKey: string;
  body: string;
  parentCommentId: string | null;
  mentionMembershipIds: string[];
  mentionTeamIds: string[];
}

export interface TaskReminderInput {
  reminderKind: 'fixed' | 'relative';
  remindAt?: string;
  relativeField?: 'start_date' | 'due_date';
  relativeOffsetDays?: number;
  wallTime?: string;
  timeZone: string;
  forMembershipIds?: string[];
}

export interface TaskDetailActions {
  onAddComment: (taskId: string, input: TaskCommentInput) => Promise<void>;
  onUpdateComment: (taskId: string, commentId: string, body: string) => Promise<void>;
  onDeleteComment: (taskId: string, commentId: string) => Promise<void>;
  onToggleFollow: (taskId: string, isFollowing: boolean) => Promise<void>;
  onRequestReassignment: (taskId: string, note: string) => Promise<void>;
  onAddReminder: (taskId: string, input: TaskReminderInput) => Promise<void>;
  onDismissReminder: (taskId: string, reminderId: string) => Promise<void>;
  onLoadMentionable: (taskId: string) => Promise<TaskMentionable>;
  onCopyLink?: (taskId: string) => Promise<void>;
  onAddToBoard?: (task: { id: string; title: string; projectId: string | null }) => void;
}

interface TaskDetailPanelProps extends TaskDetailActions {
  details: TaskDetailsPayload;
  todayIso: string;
  isOffline: boolean;
  isPending: boolean;
  currentAccountId: string;
  members: TaskMemberOption[];
  teams: TaskTeamOption[];
  projects: TaskProjectOption[];
  /** Resolves true when saved; the list owns Undo and revision handling. */
  onPatch: (patch: TaskFieldPatch) => Promise<boolean>;
  onStatusChange: (next: TaskStatus) => Promise<void>;
  onDelete: () => void;
  onClose: () => void;
}

const deviceZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

function reminderSummary(r: TaskReminderItem): string {
  if (r.reminderKind === 'fixed') return r.remindAt ? formatDateTime(r.remindAt) : 'Reminder';
  const days = -(r.relativeOffsetDays ?? 0);
  const field = r.relativeField === 'start_date' ? 'Start' : 'Due';
  const when = days <= 0 ? `On the ${field} date` : `${days} ${days === 1 ? 'day' : 'days'} before ${field}`;
  const zone = r.timeZone && r.timeZone !== deviceZone() ? ` (${r.timeZone})` : '';
  return r.remindAt
    ? `${when}, ${r.wallTime}${zone} · ${formatDateTime(r.remindAt)}`
    : `${when}, ${r.wallTime}${zone} · waiting for a ${field} date`;
}

export const TaskDetailPanel: React.FC<TaskDetailPanelProps> = (props) => {
  const pinItem = usePinItem();
  const recordTools = useRecordTools();
  const { details, todayIso, isOffline, isPending, members, teams, projects, onPatch } = props;
  const { task } = details;
  const perms = task.permissions;
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [assigning, setAssigning] = useState<{ memberIds: string[]; teamIds: string[] } | null>(null);
  const [requesting, setRequesting] = useState(false);
  const [requestNote, setRequestNote] = useState('');
  const [suggested, setSuggested] = useState<string | null>(null);
  const [comment, setComment] = useState('');
  const [addingReminder, setAddingReminder] = useState(false);

  const run = async (action: () => Promise<void>, fallback: string): Promise<boolean> => {
    setError(null);
    setInfo(null);
    setBusy(true);
    try {
      await action();
      return true;
    } catch (err) {
      setError(errorText(err, fallback));
      return false;
    } finally {
      setBusy(false);
    }
  };

  const saveDate = (field: 'startDate' | 'dueDate', next: string | null) => {
    if (next === task[field]) return;
    const check = validateTaskDates(
      field === 'startDate' ? next : task.startDate,
      field === 'dueDate' ? next : task.dueDate
    );
    if (!check.valid) {
      setError(check.reason ?? 'Invalid dates');
      return;
    }
    setError(null);
    void onPatch({ [field]: next });
  };

  const finished = task.status === 'completed' || task.status === 'cancelled';
  const reminders = details.reminders.filter((r) => r.status === 'active');
  const ownRequestOpen = perms.canRequestReassignment && details.reassignmentRequests.length > 0;
  const showProject = perms.canSeeProjectRelationship || perms.canEditProject;

  return (
    <SidePanel title="Task" testId="task-detail" onClose={props.onClose} dirty={Boolean(comment.trim() || requestNote.trim())} actions={(
      <PopoverMenu
        triggerLabel="⋯"
        ariaLabel="Task actions"
        items={[
          ...(props.onCopyLink
            ? [
                {
                  id: 'copy',
                  label: 'Copy link',
                  onSelect: () =>
                    void run(async () => {
                      await props.onCopyLink!(task.id);
                      setInfo('Link copied. It opens only for people who already have access.');
                    }, 'The link could not be copied')
                }
              ]
            : []),
          ...pinItem({ kind: 'task', id: task.id, projectId: task.projectId ?? null, label: task.title }),
          ...(props.onAddToBoard && !isOffline ? [{ id: 'board', label: 'Add to Board', onSelect: () => props.onAddToBoard!(task) }] : []),
          ...recordTools({ kind: 'task', id: task.id, title: task.title }),
          ...(perms.canDelete ? [{ id: 'delete', label: 'Delete Task', danger: true, icon: <DeleteIcon size={14} />, disabled: isOffline, onSelect: props.onDelete }] : [])
        ]}
      />
    )}>
      {error ? (
        <Notice kind="error" onDismiss={() => setError(null)}>
          {error}
        </Notice>
      ) : null}
      {info ? (
        <Notice kind="info" onDismiss={() => setInfo(null)}>
          {info}
        </Notice>
      ) : null}
      {isPending ? <Notice kind="info">Saved on this device. It is sent when you are online.</Notice> : null}

      <InlineText
        label="Task title"
        value={task.title}
        required
        maxLength={300}
        disabled={!perms.canEditCoreFields}
        onCommit={(title) => onPatch({ title })}
        style={{ fontSize: '16px', fontWeight: 600 }}
      />
      <div>
        <StatusControl task={task} label="Task status" onChange={(s) => void props.onStatusChange(s)} />
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
        <span style={{ color: 'var(--cw-text-secondary)', fontSize: '12px' }}>Assignee</span>
        {assigning ? (
          <>
            <AssigneePicker
              members={members}
              teams={teams}
              memberIds={assigning.memberIds}
              teamIds={assigning.teamIds}
              onChange={setAssigning}
            />
            <div style={{ display: 'flex', gap: '6px', justifyContent: 'flex-end' }}>
              <Button variant="ghost" onClick={() => setAssigning(null)}>
                Cancel
              </Button>
              <Button
                variant="primary"
                onClick={async () => {
                  const saved = await onPatch({
                    assigneeMembershipIds: assigning.memberIds,
                    assigneeTeamIds: assigning.teamIds
                  });
                  if (saved) setAssigning(null);
                }}
              >
                Save assignees
              </Button>
            </div>
          </>
        ) : (
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 'var(--cw-space-2)' }}>
            <span data-testid="task-assignees" style={{ overflowWrap: 'anywhere' }}>
              {assigneeSummary(task)}
            </span>
            {perms.canEditAssignees ? (
              <Button
                variant="ghost"
                disabled={isOffline}
                onClick={() =>
                  setAssigning({
                    memberIds: task.directAssignees.map((m) => m.membershipId),
                    teamIds: task.assignedTeams.map((t) => t.teamId)
                  })
                }
              >
                Change
              </Button>
            ) : perms.canRequestReassignment ? (
              <Button
                variant="ghost"
                disabled={isOffline || ownRequestOpen}
                onClick={() => setRequesting(true)}
              >
                {ownRequestOpen ? 'Reassignment requested' : 'Ask to reassign'}
              </Button>
            ) : null}
          </div>
        )}
        {requesting ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void run(
                () => props.onRequestReassignment(task.id, [suggested ? `Suggested: ${suggested}.` : '', requestNote.trim()].filter(Boolean).join(' ')),
                'The request could not be sent'
              ).then((ok) => {
                if (!ok) return;
                setRequesting(false);
                setRequestNote('');
                setSuggested(null);
              });
            }}
            style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}
          >
            <Select showSearch allowClear aria-label="Suggest someone" placeholder="Suggest someone (optional)" value={suggested} onChange={(name?: string) => setSuggested(name ?? null)}
              style={fieldStyle} options={members.filter((m) => !task.directAssignees.some((a) => a.membershipId === m.membershipId)).map((m) => ({ value: m.displayName, label: m.displayName, key: m.membershipId }))} />
            <Input
              aria-label="Note for reassignment request"
              placeholder="Optional note"
              maxLength={1000}
              value={requestNote}
              onChange={(e) => setRequestNote(e.target.value)}
              style={fieldStyle}
            />
            <div style={{ display: 'flex', gap: '6px', justifyContent: 'flex-end' }}>
              <Button variant="ghost" onClick={() => setRequesting(false)}>
                Cancel
              </Button>
              <Button variant="primary" type="submit" disabled={busy}>
                Send request
              </Button>
            </div>
          </form>
        ) : null}
        {perms.canEditAssignees
          ? details.reassignmentRequests.map((r) => (
              <Notice key={r.id} kind="info">
                {r.requesterDisplayName} asked for this Task to be reassigned{r.note ? `: ${r.note}` : '.'}
              </Notice>
            ))
          : null}
      </div>

      {showProject ? (
        <Field label="Project">
          <Select
            disabled={!perms.canEditProject || isOffline}
            value={task.projectId ?? ''}
            onChange={(value: string) => void onPatch({ projectId: value || null })}
            style={fieldStyle}
          >
            <Select.Option value="">No Project</Select.Option>
            {task.projectId && !projects.some((p) => p.projectId === task.projectId) ? (
              <Select.Option value={task.projectId}>{task.projectName}</Select.Option>
            ) : null}
            {projects
              .filter((p) => p.canEdit || p.projectId === task.projectId)
              .map((p) => (
                <Select.Option key={p.projectId} value={p.projectId}>
                  {p.name}
                </Select.Option>
              ))}
          </Select>
        </Field>
      ) : null}

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
        <DateField
          label="Start"
          value={task.startDate}
          disabled={!perms.canEditCoreFields}
          onCommit={(d) => saveDate('startDate', d)}
        />
        <DateField
          label="Due"
          value={task.dueDate}
          disabled={!perms.canEditCoreFields}
          onCommit={(d) => saveDate('dueDate', d)}
        />
      </div>
      {isTaskOverdue(task, todayIso) && task.dueDate ? (
        <span style={{ color: 'var(--cw-status-danger-text)', fontWeight: 600 }}>
          Overdue · {formatTaskDate(task.dueDate, todayIso)}
        </span>
      ) : null}

      <div data-testid="task-reminders" style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
        {reminders.map((r) => (
          <div key={r.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 'var(--cw-space-2)' }}>
            <span>Reminder: {reminderSummary(r)}{reminderPeople(r)}</span>
            <Button
              variant="ghost"
              disabled={isOffline || busy}
              onClick={() =>
                void run(() => props.onDismissReminder(task.id, r.id), 'The reminder could not be dismissed')
              }
            >
              Dismiss
            </Button>
          </div>
        ))}
        {addingReminder ? (
          <ReminderForm
            hasStart={Boolean(task.startDate)}
            hasDue={Boolean(task.dueDate)}
            busy={busy}
            onCancel={() => setAddingReminder(false)}
            loadPeople={perms.canEditCoreFields ? async () => { const { members, teams } = await props.onLoadMentionable(task.id); return whomChoices(members, teams); } : undefined}
            onSave={(input) =>
              void run(() => props.onAddReminder(task.id, input), 'The reminder could not be saved').then(
                (ok) => ok && setAddingReminder(false)
              )
            }
          />
        ) : perms.canManageReminders && !finished ? (
          <div>
            <Button variant="ghost" disabled={isOffline} onClick={() => setAddingReminder(true)}>
              + Add reminder
            </Button>
          </div>
        ) : null}
      </div>

      <Field label="Priority">
        <PrioritySelect
          value={task.priority}
          disabled={!perms.canEditCoreFields}
          onChange={(priority) => void onPatch({ priority })}
        />
      </Field>

      {perms.canEditCoreFields || task.description ? (
        <Field label="Description">
          <InlineText
            label="Task description"
            value={task.description}
            multiline
            maxLength={10000}
            disabled={!perms.canEditCoreFields}
            placeholder="Optional instructions or context"
            onCommit={(description) => onPatch({ description })}
          />
        </Field>
      ) : null}

      <Comments
        details={details}
        isOffline={isOffline}
        currentAccountId={props.currentAccountId}
        busy={busy}
        run={run}
        actions={props}
        draft={comment}
        setDraft={setComment}
      />
    </SidePanel>
  );
};

const ReminderForm: React.FC<{
  hasStart: boolean;
  hasDue: boolean;
  busy: boolean;
  onCancel: () => void;
  onSave: (input: TaskReminderInput) => void;
  /** Left out for someone who may only remind themselves. */
  loadPeople?: () => Promise<WhomChoice[]>;
}> = ({ hasStart, hasDue, busy, onCancel, onSave, loadPeople }) => {
  const [whom, setWhom] = useState(['me']);
  const [kind, setKind] = useState<'due_date' | 'start_date' | 'fixed'>(
    hasDue ? 'due_date' : hasStart ? 'start_date' : 'fixed'
  );
  const [daysBefore, setDaysBefore] = useState(1);
  const [wallTime, setWallTime] = useState('');
  const [fixedAt, setFixedAt] = useState('');
  const timeZone = deviceZone();
  return (
    <form
      aria-label="Add reminder"
      onSubmit={(e) => {
        e.preventDefault();
        onSave({
          forMembershipIds: whom,
          ...(kind === 'fixed'
            ? { reminderKind: 'fixed', remindAt: new Date(fixedAt).toISOString(), timeZone }
            : {
                reminderKind: 'relative',
                relativeField: kind,
                relativeOffsetDays: daysBefore === 0 ? 0 : -daysBefore,
                wallTime,
                timeZone
              })
        });
      }}
      style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-2)' }}
    >
      {loadPeople ? <RemindWhom load={loadPeople} value={whom} onChange={setWhom} /> : null}
      <Field label="Remind">
        <Select value={kind} onChange={(value: string) => setKind(value as typeof kind)} style={fieldStyle}>
          {hasDue ? <Select.Option value="due_date">Relative to Due</Select.Option> : null}
          {hasStart ? <Select.Option value="start_date">Relative to Start</Select.Option> : null}
          <Select.Option value="fixed">At a fixed date and time</Select.Option>
        </Select>
      </Field>
      {kind === 'fixed' ? (
        <Field label={`Date and time (${timeZone})`}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--cw-space-2)' }}>
            <DateInput aria-label="Reminder date" required value={fixedAt.split('T')[0] || null} onChange={(day) => setFixedAt(`${day ?? ''}T${fixedAt.split('T')[1] ?? ''}`)} />
            <TimeInput aria-label="Reminder time" required value={fixedAt.split('T')[1] || null} onChange={(time) => setFixedAt(`${fixedAt.split('T')[0]}T${time}`)} />
          </div>
        </Field>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--cw-space-2)' }}>
          <Field label="When">
            <Select value={daysBefore} onChange={(value: number) => setDaysBefore(value)} style={fieldStyle}>
              <Select.Option value={0}>On the day</Select.Option>
              <Select.Option value={1}>1 day before</Select.Option>
              <Select.Option value={2}>2 days before</Select.Option>
              <Select.Option value={7}>1 week before</Select.Option>
            </Select>
          </Field>
          <Field label={`Time (${timeZone})`}>
            <TimeInput aria-label="Reminder time" required value={wallTime || null} onChange={setWallTime} />
          </Field>
        </div>
      )}
      <div style={{ display: 'flex', gap: '6px', justifyContent: 'flex-end' }}>
        <Button variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
        <Button variant="primary" type="submit" disabled={busy || (kind === 'fixed' ? !/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(fixedAt) : !wallTime)}>
          Save reminder
        </Button>
      </div>
    </form>
  );
};

type Mention = { kind: 'member' | 'team'; id: string; name: string };

const Comments: React.FC<{
  details: TaskDetailsPayload;
  isOffline: boolean;
  currentAccountId: string;
  busy: boolean;
  run: (action: () => Promise<void>, fallback: string) => Promise<boolean>;
  actions: TaskDetailActions;
  draft: string;
  setDraft: (next: string) => void;
}> = ({ details, isOffline, currentAccountId, busy, run, actions, draft, setDraft }) => {
  const { task, commentThreads } = details;
  const perms = task.permissions;
  const textarea = useRef<HTMLTextAreaElement>(null);
  const sendKey = useRef<string>(crypto.randomUUID());
  const [mentions, setMentions] = useState<Mention[]>([]);
  const [replyTo, setReplyTo] = useState<TaskCommentRecord | null>(null);
  const [editing, setEditing] = useState<{ id: string; body: string } | null>(null);
  const [deletingCommentId, setDeletingCommentId] = useState<string | null>(null);
  const [options, setOptions] = useState<Mention[] | null>(null);
  const [query, setQuery] = useState<string | null>(null);
  const [active, setActive] = useState(0);

  const suggestions = useMemo(
    () =>
      query === null || !options
        ? []
        : options.filter((o) => o.name.toLowerCase().includes(query.toLowerCase())).slice(0, 8),
    [options, query]
  );

  const trackMention = (text: string, caret: number) => {
    const match = /(?:^|\s)@([^\s@]*)$/.exec(text.slice(0, caret));
    setQuery(match ? match[1]! : null);
    setActive(0);
    if (match && !options) {
      setOptions([]);
      actions
        .onLoadMentionable(task.id)
        .then((m) =>
          setOptions([
            ...m.teams.map((t) => ({ kind: 'team' as const, id: t.teamId, name: t.name })),
            ...m.members.map((p) => ({ kind: 'member' as const, id: p.membershipId, name: p.displayName }))
          ])
        )
        .catch(() => setOptions(null));
    }
  };

  const insertMention = (m: Mention) => {
    const caret = textarea.current?.selectionStart ?? draft.length;
    const start = draft.slice(0, caret).lastIndexOf('@');
    setDraft(`${draft.slice(0, start)}@${m.name} ${draft.slice(caret)}`);
    setMentions((prev) => (prev.some((p) => p.id === m.id) ? prev : [...prev, m]));
    setQuery(null);
    textarea.current?.focus();
  };

  const submit = async () => {
    const body = draft.trim();
    if (!body) return;
    // Only mentions still written in the text are sent.
    const kept = mentions.filter((m) => body.includes(`@${m.name}`));
    const ok = await run(
      () =>
        actions.onAddComment(task.id, {
          idempotencyKey: sendKey.current,
          body,
          parentCommentId: replyTo?.id ?? null,
          mentionMembershipIds: kept.filter((m) => m.kind === 'member').map((m) => m.id),
          mentionTeamIds: kept.filter((m) => m.kind === 'team').map((m) => m.id)
        }),
      'The comment could not be added'
    );
    if (!ok) return;
    sendKey.current = crypto.randomUUID();
    setDraft('');
    setMentions([]);
    setReplyTo(null);
  };

  const renderComment = (c: TaskCommentRecord, isReply: boolean) => (
    <div
      key={c.id}
      data-testid={isReply ? 'task-comment-reply' : 'task-comment'}
      style={{
        marginLeft: isReply ? '20px' : 0,
        padding: '8px 10px',
        borderRadius: 'var(--cw-radius-md)',
        background: 'var(--cw-bg-subtle)'
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 'var(--cw-space-2)' }}>
        <span style={{ fontSize: '12px' }}>
          {c.deletedAt ? null : <strong>{c.authorDisplayName} </strong>}
          <span style={{ color: 'var(--cw-text-muted)' }}>
            {formatDateTime(c.createdAt)}
            {!c.deletedAt && c.updatedAt !== c.createdAt ? ' · edited' : ''}
          </span>
        </span>
        {!c.deletedAt && perms.canComment && !isOffline && c.authorAccountId === currentAccountId ? (
          <PopoverMenu
            triggerLabel="⋯"
            ariaLabel="Comment actions"
            items={[
              { id: 'edit', label: 'Edit', onSelect: () => setEditing({ id: c.id, body: c.body }) },
              {
                id: 'delete',
                label: 'Delete',
                danger: true,
                icon: <DeleteIcon size={14} />,
                onSelect: () => setDeletingCommentId(c.id)
              }
            ]}
          />
        ) : null}
      </div>
      {editing?.id === c.id ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!editing.body.trim()) return;
            void run(
              () => actions.onUpdateComment(task.id, c.id, editing.body.trim()),
              'The comment could not be saved'
            ).then((ok) => ok && setEditing(null));
          }}
          style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}
        >
          <Input.TextArea
            aria-label="Edit comment"
            rows={2}
            maxLength={5000}
            value={editing.body}
            onChange={(e) => setEditing({ id: c.id, body: e.target.value })}
            style={fieldStyle}
          />
          <div style={{ display: 'flex', gap: '6px', justifyContent: 'flex-end' }}>
            <Button variant="ghost" onClick={() => setEditing(null)}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" disabled={busy}>
              Save
            </Button>
          </div>
        </form>
      ) : (
        <div
          style={{
            whiteSpace: 'pre-wrap',
            overflowWrap: 'anywhere',
            color: c.deletedAt ? 'var(--cw-text-muted)' : undefined
          }}
        >
          {c.body}
        </div>
      )}
      {!c.deletedAt && perms.canComment && !isOffline ? (
        <Button
          variant="ghost"
          style={{ padding: '2px 0' }}
          onClick={() => {
            setReplyTo(c);
            textarea.current?.focus();
          }}
        >
          Reply
        </Button>
      ) : null}
    </div>
  );

  return (
    <section
      aria-label="Comments"
      style={{
        borderTop: '1px solid var(--cw-border-subtle)',
        paddingTop: '12px',
        display: 'flex',
        flexDirection: 'column',
        gap: 'var(--cw-space-2)'
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <strong>Comments</strong>
        {perms.canFollow ? (
          <Button
            variant="ghost"
            disabled={isOffline || busy}
            aria-pressed={task.isFollowing}
            onClick={() =>
              void run(() => actions.onToggleFollow(task.id, !task.isFollowing), 'Following could not be changed')
            }
          >
            {task.isFollowing ? 'Unfollow' : 'Follow'}
          </Button>
        ) : null}
      </div>
      {isOffline ? (
        <span style={{ color: 'var(--cw-text-secondary)' }}>Comments and reminders need a connection.</span>
      ) : commentThreads.length === 0 ? (
        <span style={{ color: 'var(--cw-text-muted)' }}>No comments yet.</span>
      ) : (
        commentThreads.map((t) => (
          <React.Fragment key={t.root.id}>
            {renderComment(t.root, false)}
            {t.replies.map((r) => renderComment(r, true))}
          </React.Fragment>
        ))
      )}

      {perms.canComment && !isOffline ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
          style={{ display: 'flex', flexDirection: 'column', gap: '6px', position: 'relative' }}
        >
          {replyTo ? (
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ color: 'var(--cw-text-secondary)' }}>Replying to {replyTo.authorDisplayName}</span>
              <Button variant="ghost" onClick={() => setReplyTo(null)}>
                Cancel reply
              </Button>
            </div>
          ) : null}
          {suggestions.length > 0 ? (
            <ul
              id="task-mention-options"
              role="listbox"
              aria-label="Mention a Member or Team"
              style={{
                listStyle: 'none',
                margin: 0,
                padding: '4px',
                position: 'absolute',
                bottom: '100%',
                left: 0,
                right: 0,
                zIndex: 20,
                background: 'var(--cw-bg-surface)',
                border: '1px solid var(--cw-border-strong)',
                borderRadius: 'var(--cw-radius-md)',
                boxShadow: 'var(--cw-shadow-md)'
              }}
            >
              {suggestions.map((s, i) => (
                <li
                  key={s.id}
                  id={`task-mention-${s.id}`}
                  role="option"
                  aria-selected={i === active}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    insertMention(s);
                  }}
                  style={{
                    padding: '6px 8px',
                    borderRadius: 'var(--cw-radius-sm)',
                    cursor: 'pointer',
                    background: i === active ? 'var(--cw-bg-active-soft)' : undefined
                  }}
                >
                  {s.name}
                  {s.kind === 'team' ? <span style={{ color: 'var(--cw-text-muted)' }}> · Team</span> : null}
                </li>
              ))}
            </ul>
          ) : null}
          <Input.TextArea
            ref={(field) => { textarea.current = field?.resizableTextArea?.textArea ?? null; }}
            rows={2}
            maxLength={5000}
            data-escape={suggestions.length > 0 ? 'self' : undefined}
            aria-label="Write a comment"
            aria-controls={suggestions.length > 0 ? 'task-mention-options' : undefined}
            aria-activedescendant={suggestions[active] ? `task-mention-${suggestions[active].id}` : undefined}
            placeholder="Write a comment. Type @ to mention."
            value={draft}
            onChange={(e) => {
              setDraft(e.target.value);
              trackMention(e.target.value, e.target.selectionStart);
            }}
            onBlur={() => setQuery(null)}
            onKeyDown={(e) => {
              if (suggestions.length === 0) return;
              if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                e.preventDefault();
                const step = e.key === 'ArrowDown' ? 1 : -1;
                setActive((active + step + suggestions.length) % suggestions.length);
              } else if (e.key === 'Enter' || e.key === 'Tab') {
                e.preventDefault();
                insertMention(suggestions[active]!);
              } else if (e.key === 'Escape') {
                e.stopPropagation();
                setQuery(null);
              }
            }}
            style={{ ...fieldStyle, resize: 'vertical' }}
          />
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <Button variant="primary" type="submit" disabled={busy || !draft.trim()}>
              Comment
            </Button>
          </div>
        </form>
      ) : null}
      <ConfirmDialog
        open={deletingCommentId !== null}
        title="Delete comment?"
        consequence="This comment will be permanently removed and cannot be undone."
        confirmLabel="Confirm"
        destructive
        onCancel={() => setDeletingCommentId(null)}
        onConfirm={async () => {
          if (!deletingCommentId) return;
          const id = deletingCommentId;
          const ok = await run(() => actions.onDeleteComment(task.id, id), 'The comment could not be deleted');
          if (ok) setDeletingCommentId(null);
        }}
      />
    </section>
  );
};
