import React, { useEffect, useRef, useState } from 'react';
import {
  TASK_PRIORITY_LABELS,
  TASK_STATUS_LABELS,
  TaskCommentThread,
  TaskPriority,
  TaskStatus,
  TaskSummaryRecord
} from '@cwos/domain';
import dayjs from 'dayjs';
import { DatePicker, Input, Select, Checkbox, Alert } from 'antd';

export interface TaskReminderItem {
  id: string;
  reminderKind: 'fixed' | 'relative';
  remindAt: string | null;
  relativeField: 'start_date' | 'due_date' | null;
  relativeOffsetDays: number | null;
  wallTime: string | null;
  timeZone: string | null;
  status: 'active' | 'dismissed' | 'stopped';
}

export interface TaskReassignmentRequestItem {
  id: string;
  requesterMembershipId: string;
  requesterDisplayName: string;
  note: string;
  createdAt: string;
}

export interface TaskDetailsPayload {
  task: TaskSummaryRecord;
  commentThreads: TaskCommentThread[];
  reminders: TaskReminderItem[];
  reassignmentRequests: TaskReassignmentRequestItem[];
}

export interface TaskMentionable {
  members: Array<{ membershipId: string; displayName: string }>;
  teams: Array<{ teamId: string; name: string }>;
}

export interface TaskMemberOption {
  membershipId: string;
  displayName: string;
}

export interface TaskTeamOption {
  teamId: string;
  name: string;
}

export interface TaskProjectOption {
  projectId: string;
  name: string;
  canEdit: boolean;
}

export interface TaskFieldPatch {
  title?: string;
  status?: TaskStatus;
  priority?: TaskPriority;
  projectId?: string | null;
  assigneeMembershipIds?: string[];
  assigneeTeamIds?: string[];
  startDate?: string | null;
  dueDate?: string | null;
  description?: string;
}

export const TASK_STATUS_ORDER: TaskStatus[] = ['open', 'in_progress', 'completed', 'cancelled'];
export const TASK_PRIORITY_ORDER: TaskPriority[] = ['none', 'low', 'medium', 'high'];

export const PRIORITY_STYLE: Record<TaskPriority, React.CSSProperties> = {
  none: { color: 'var(--cw-text-muted)' },
  low: { color: 'var(--cw-text-secondary)' },
  medium: { color: 'var(--cw-status-warning-text)' },
  high: { color: 'var(--cw-status-danger-text)', fontWeight: 600 }
};

/** Fields fill their column; their look is Ant Design's own. */
export const fieldStyle: React.CSSProperties = { width: '100%' };

export const errorText = (err: unknown, fallback: string) =>
  err instanceof Error && err.message ? err.message : fallback;

export const Field: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => (
  <label style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '13px', minWidth: 0 }}>
    <span style={{ color: 'var(--cw-text-secondary)', fontSize: '12px' }}>{label}</span>
    {children}
  </label>
);

export const Notice: React.FC<{
  kind: 'error' | 'info';
  children: React.ReactNode;
  onDismiss?: () => void;
}> = ({ kind, children, onDismiss }) => (
  <Alert
    role={kind === 'error' ? 'alert' : 'status'}
    type={kind}
    showIcon
    title={children}
    closable={onDismiss ? { 'aria-label': 'Dismiss message', onClose: onDismiss } : false}
  />
);

/** Explicit labelled Status control offering only the values this person may choose. */
export const StatusControl: React.FC<{
  task: TaskSummaryRecord;
  label: string;
  disabled?: boolean;
  onChange: (next: TaskStatus) => void;
}> = ({ task, label, disabled, onChange }) => (
  <Select
    aria-label={label}
    disabled={disabled || !task.permissions.canProgressStatus}
    value={task.status}
    onChange={(value: string) => onChange(value as TaskStatus)}
    style={{ minWidth: 120 }}
  >
    {TASK_STATUS_ORDER.filter((s) => s === task.status || task.permissions.allowedStatuses.includes(s)).map((s) => (
      <Select.Option key={s} value={s} style={{ color: 'var(--cw-text-primary)', background: 'var(--cw-bg-surface)' }}>
        {TASK_STATUS_LABELS[s]}
      </Select.Option>
    ))}
  </Select>
);

export const PrioritySelect: React.FC<{
  value: TaskPriority;
  disabled?: boolean;
  onChange: (next: TaskPriority) => void;
}> = ({ value, disabled, onChange }) => (
  <Select
    value={value}
    disabled={disabled}
    onChange={(value: string) => onChange(value as TaskPriority)}
    style={fieldStyle}
  >
    {TASK_PRIORITY_ORDER.map((p) => (
      <Select.Option key={p} value={p}>
        {TASK_PRIORITY_LABELS[p]}
      </Select.Option>
    ))}
  </Select>
);

export function assigneeSummary(task: TaskSummaryRecord): string {
  const current = [
    ...task.assignedTeams.map((t) => t.teamName),
    ...task.directAssignees.map((m) => m.displayName)
  ];
  const former = task.historicalAssigneeNames.map((n) => `${n} (former)`);
  return [...current, ...former].join(', ') || 'Unassigned';
}

/**
 * Inline text that saves on blur (or Enter on one line) and cancels on Escape. A failed save keeps what was
 * typed; a newer server value replaces the field only while it holds no unsaved edit.
 */
export const InlineText: React.FC<{
  label: string;
  value: string;
  disabled?: boolean;
  multiline?: boolean;
  required?: boolean;
  maxLength: number;
  placeholder?: string;
  style?: React.CSSProperties;
  onCommit: (next: string) => Promise<boolean>;
}> = ({ label, value, disabled, multiline, required, maxLength, placeholder, style, onCommit }) => {
  const [draft, setDraft] = useState(value);
  const base = useRef(value);
  const cancelling = useRef(false);

  useEffect(() => {
    const previous = base.current;
    base.current = value;
    setDraft((current) => (current === previous ? value : current));
  }, [value]);

  const commit = async () => {
    if (cancelling.current) {
      cancelling.current = false;
      setDraft(value);
      return;
    }
    const next = multiline ? draft : draft.trim();
    if (next === value) return;
    if (required && !next) {
      setDraft(value);
      return;
    }
    await onCommit(next);
  };

  const common = {
    'aria-label': label,
    value: draft,
    disabled,
    maxLength,
    placeholder,
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setDraft(e.target.value),
    onBlur: () => void commit(),
    onKeyDown: (e: React.KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        cancelling.current = true;
        e.currentTarget.blur();
      } else if (e.key === 'Enter' && !multiline) {
        e.preventDefault();
        e.currentTarget.blur();
      }
    }
  };
  return multiline ? (
    <Input.TextArea rows={4} {...common} style={{ ...fieldStyle, resize: 'vertical', ...style }} />
  ) : (
    <Input {...common} style={{ ...fieldStyle, ...style }} />
  );
};

/** Commits a date once its year is complete, so typing 2026 never saves year 0002. */
export const DateField: React.FC<{
  label: string;
  value: string | null;
  disabled?: boolean;
  onCommit: (next: string | null) => void;
}> = ({ label, value, disabled, onCommit }) => {
  const [draft, setDraft] = useState(value ?? '');
  useEffect(() => setDraft(value ?? ''), [value]);
  return (
    <Field label={label}>
      <DatePicker
        value={draft ? dayjs(draft) : null}
        disabled={disabled}
        onChange={(_date, dateString) => {
          const next = typeof dateString === 'string' ? dateString : '';
          setDraft(next);
          onCommit(next || null);
        }}
        style={{ ...fieldStyle, width: '100%' }}
        placeholder="Select Date"
      />
    </Field>
  );
};

export const AssigneePicker: React.FC<{
  members: TaskMemberOption[];
  teams: TaskTeamOption[];
  memberIds: string[];
  teamIds: string[];
  onChange: (next: { memberIds: string[]; teamIds: string[] }) => void;
}> = ({ members, teams, memberIds, teamIds, onChange }) => {
  const [query, setQuery] = useState('');
  const matches = (name: string) => name.toLowerCase().includes(query.trim().toLowerCase());
  const toggle = (list: string[], id: string) =>
    list.includes(id) ? list.filter((x) => x !== id) : [...list, id];
  const option = (key: string, name: string, checked: boolean, onToggle: () => void) => (
    <Checkbox checked={checked} onChange={onToggle} key={key} style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '4px 2px' }}><span style={{ overflowWrap: 'anywhere' }}>{name}</span></Checkbox>
  );
  const heading = (text: string) => (
    <div style={{ fontSize: '11px', fontWeight: 600, color: 'var(--cw-text-muted)', marginTop: '4px' }}>{text}</div>
  );
  const shownTeams = teams.filter((t) => matches(t.name));
  const shownMembers = members.filter((m) => matches(m.displayName));
  return (
    <div
      role="group"
      aria-label="Assignees"
      style={{
        border: '1px solid var(--cw-border-strong)',
        borderRadius: 'var(--cw-radius-md)',
        padding: '8px',
        fontSize: '13px'
      }}
    >
      {members.length + teams.length > 8 ? (
        <Input
          aria-label="Find a Member or Team"
          placeholder="Find a Member or Team"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          style={fieldStyle}
        />
      ) : null}
      <div style={{ maxHeight: '180px', overflowY: 'auto' }}>
        {shownTeams.length > 0 ? heading('Teams') : null}
        {shownTeams.map((t) =>
          option(t.teamId, t.name, teamIds.includes(t.teamId), () =>
            onChange({ memberIds, teamIds: toggle(teamIds, t.teamId) })
          )
        )}
        {shownMembers.length > 0 ? heading('Members') : null}
        {shownMembers.map((m) =>
          option(m.membershipId, m.displayName, memberIds.includes(m.membershipId), () =>
            onChange({ memberIds: toggle(memberIds, m.membershipId), teamIds })
          )
        )}
      </div>
    </div>
  );
};
