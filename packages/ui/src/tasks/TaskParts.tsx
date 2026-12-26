import React, { useEffect, useRef, useState } from 'react';
import {
  TASK_PRIORITY_LABELS,
  TASK_STATUS_LABELS,
  TaskCommentThread,
  TaskPriority,
  TaskStatus,
  TaskSummaryRecord
} from '@cwos/domain';
import { DateInput } from '../components/DateInput';
import { Input, Select, Alert } from 'antd';

export interface TaskReminderItem {
  id: string;
  reminderKind: 'fixed' | 'relative';
  remindAt: string | null;
  relativeField: 'start_date' | 'due_date' | null;
  relativeOffsetDays: number | null;
  wallTime: string | null;
  timeZone: string | null;
  status: 'active' | 'dismissed' | 'stopped';
  forName?: string | null;
  setByName?: string | null;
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
  teams: Array<{ teamId: string; name: string; membershipIds?: string[] }>;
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

/** Red is for what is late. A Priority speaks by weight only. */
export const PRIORITY_STYLE: Record<TaskPriority, React.CSSProperties> = {
  none: { color: 'var(--cw-text-muted)' },
  low: { color: 'var(--cw-text-secondary)' },
  medium: { color: 'var(--cw-text-primary)' },
  high: { color: 'var(--cw-text-primary)', fontWeight: 600 }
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

/** With the membership of the reader, their own name is “You” and comes first. */
export function assigneeSummary(task: TaskSummaryRecord, me?: string): string {
  const own = task.directAssignees.some((m) => m.membershipId === me);
  const current = [
    ...(own ? ['You'] : []),
    ...task.assignedTeams.map((t) => t.teamName),
    ...task.directAssignees.filter((m) => m.membershipId !== me).map((m) => m.displayName)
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
    // Escape cancels this edit before it can close the panel around it.
    'data-escape': 'self',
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

export const DateField: React.FC<{
  label: string;
  value: string | null;
  disabled?: boolean;
  onCommit: (next: string | null) => void;
}> = ({ label, value, disabled, onCommit }) => <Field label={label}><DateInput value={value} disabled={disabled} onChange={onCommit} /></Field>;

/** Members and Teams in one closed list that filters as you type. */
export const AssigneePicker: React.FC<{
  members: TaskMemberOption[];
  teams: TaskTeamOption[];
  memberIds: string[];
  teamIds: string[];
  onChange: (next: { memberIds: string[]; teamIds: string[] }) => void;
}> = ({ members, teams, memberIds, teamIds, onChange }) => (
  <Select
    mode="multiple"
    aria-label="Assignee"
    placeholder="Unassigned"
    optionFilterProp="label"
    value={[...teamIds, ...memberIds]}
    onChange={(ids: string[]) => onChange({ teamIds: ids.filter((id) => teams.some((t) => t.teamId === id)), memberIds: ids.filter((id) => !teams.some((t) => t.teamId === id)) })}
    options={[
      ...(teams.length ? [{ label: 'Teams', options: teams.map((t) => ({ value: t.teamId, label: t.name })) }] : []),
      { label: 'Members', options: members.map((m) => ({ value: m.membershipId, label: m.displayName })) }
    ]}
    style={fieldStyle}
  />
);
