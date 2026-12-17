import { useWorkspaceShortcut, workspaceShortcutLabel } from '../components/workspaceShortcuts';
import React, { useMemo, useState } from 'react';
import {
  MEETING_AGENDA_PLACEHOLDER,
  MEETING_MINUTES_PLACEHOLDER,
  MeetingContentTab,
  ScheduleItemSummary,
  TASK_PRIORITY_LABELS,
  TASK_STATUS_LABELS,
  TaskSummaryRecord,
  resolveDefaultMeetingTab
} from '@cwos/domain';
import { Button } from '../components/Button';
import { ListStatus, type ListLoadState } from '../components/Loading';
import { SemanticBanner } from '../components/DesignSystemPrimitives';
import { SegmentedControl } from '../components/SegmentedControl';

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
  attachments: Array<{
    id: string;
    sourceIdentityId: string;
    displayName: string;
    createdAt: string;
  }>;
  relatedItems: Array<{
    id: string;
    targetKind: string;
    targetId: string;
    displayLabel: string;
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
  onCreateMeeting: (input: {
    title: string;
    startsAt: string;
    endsAt: string;
    location: string;
    linkUrl: string;
    projectId: string | null;
  }) => Promise<ScheduleItemSummary>;
  onSaveContent: (
    meetingId: string,
    docKind: 'agenda' | 'minutes',
    contentHtml: string,
    expectedRevision: number
  ) => Promise<void>;
  onCreateRelatedTask: (meetingId: string, title: string, projectId: string | null) => Promise<void>;
  onUnlinkRelatedTask: (meetingId: string, taskId: string) => Promise<void>;
  onRelinkRelatedTask: (meetingId: string, taskId: string) => Promise<void>;
  onSendInvitations: (meetingId: string) => Promise<void>;
  onCancelMeeting: (meetingId: string) => Promise<void>;
  onDeleteMeeting: (meetingId: string) => Promise<void>;
  onOpenInSchedule?: () => void;
  onToggleShowCancelled?: (show: boolean) => void;
  onAddAttachment?: (
    meetingId: string,
    input: { sourceIdentityId?: string | null; displayName: string; externalUrl?: string | null }
  ) => Promise<void>;
  onRemoveAttachment?: (meetingId: string, attachmentId: string) => Promise<void>;
  onAddRelatedItem?: (
    meetingId: string,
    input: { targetKind: string; targetId: string; displayLabel: string }
  ) => Promise<void>;
  onRemoveRelatedItem?: (meetingId: string, relatedId: string) => Promise<void>;
  onLoadPickerCandidates?: (
    query: string
  ) => Promise<
    Array<{
      targetKind: string;
      targetId: string;
      displayLabel: string;
      subtitle?: string;
      isFile?: boolean;
      sourceIdentityId?: string;
    }>
  >;
}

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
  onCreateMeeting,
  onSaveContent,
  onCreateRelatedTask,
  onUnlinkRelatedTask,
  onRelinkRelatedTask,
  onSendInvitations,
  onCancelMeeting,
  onDeleteMeeting,
  onOpenInSchedule,
  onToggleShowCancelled,
  onAddAttachment,
  onRemoveAttachment,
  onAddRelatedItem,
  onRemoveRelatedItem,
  onLoadPickerCandidates
}) => {
  const [creating, setCreating] = useState(false);
  const [filterTime, setFilterTime] = useState<'all' | 'upcoming' | 'past'>('all');
  const [filterProjectId, setFilterProjectId] = useState('');
  const [showCancelled, setShowCancelled] = useState(false);

  // Meeting-level Attachments & Related pickers (shared across Agenda & Minutes)
  const [attachPickerOpen, setAttachPickerOpen] = useState(false);
  const [attachMode, setAttachMode] = useState<'existing' | 'upload'>('existing');
  const [attachQuery, setAttachQuery] = useState('');
  const [attachDisplayName, setAttachDisplayName] = useState('');
  const [attachExternalUrl, setAttachExternalUrl] = useState('');
  const [attachCandidates, setAttachCandidates] = useState<
    Array<{
      targetKind: string;
      targetId: string;
      displayLabel: string;
      subtitle?: string;
      isFile?: boolean;
      sourceIdentityId?: string;
    }>
  >([]);
  const [relatedPickerOpen, setRelatedPickerOpen] = useState(false);
  const [relatedQuery, setRelatedQuery] = useState('');
  const [relatedCandidates, setRelatedCandidates] = useState<
    Array<{
      targetKind: string;
      targetId: string;
      displayLabel: string;
      subtitle?: string;
      isFile?: boolean;
      sourceIdentityId?: string;
    }>
  >([]);
  const [pickerBusy, setPickerBusy] = useState(false);

  // Create form state (Title + When required; no separate Description field)
  const [newTitle, setNewTitle] = useState('');
  const [newStartsAt, setNewStartsAt] = useState(() => new Date().toISOString().slice(0, 16));
  const [newEndsAt, setNewEndsAt] = useState(() =>
    new Date(Date.now() + 60 * 60 * 1000).toISOString().slice(0, 16)
  );
  const [newLocation, setNewLocation] = useState('');
  const [newLinkUrl, setNewLinkUrl] = useState('');
  const [newProjectId, setNewProjectId] = useState(
    scope === 'project' ? (currentProjectId ?? '') : ''
  );

  // Active workspace tab (initialized once per opened Meeting; never auto-switched while working)
  const [tabByMeeting, setTabByMeeting] = useState<Record<string, MeetingContentTab>>({});
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [showCompletedTasks, setShowCompletedTasks] = useState(false);
  const [undoUnlinkedTask, setUndoUnlinkedTask] = useState<{ meetingId: string; taskId: string } | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  const filteredUpcoming = useMemo(
    () =>
      upcoming.filter((m) =>
        scope === 'my_work' && filterProjectId ? m.projectId === filterProjectId : true
      ),
    [upcoming, scope, filterProjectId]
  );
  const filteredPast = useMemo(
    () =>
      past.filter((m) =>
        scope === 'my_work' && filterProjectId ? m.projectId === filterProjectId : true
      ),
    [past, scope, filterProjectId]
  );

  // Full Create Mode
  const openNewMeeting = () => setCreating(true);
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
        {errorBanner ? (
          <SemanticBanner tone="error" announce title={errorBanner} />
        ) : null}
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setErrorBanner(null);
            if (!newTitle.trim()) {
              setErrorBanner('Title is required.');
              return;
            }
            try {
              const created = await onCreateMeeting({
                title: newTitle.trim(),
                startsAt: new Date(newStartsAt).toISOString(),
                endsAt: new Date(newEndsAt).toISOString(),
                location: newLocation,
                linkUrl: newLinkUrl,
                projectId: scope === 'project' ? (currentProjectId ?? null) : newProjectId || null
              });
              setCreating(false);
              await onSelectMeeting(created.id);
            } catch (err) {
              setErrorBanner(err instanceof Error ? err.message : 'Failed to create Meeting');
            }
          }}
          style={{ display: 'flex', flexDirection: 'column', gap: '10px', fontSize: '13px' }}
        >
          <input required placeholder="Meeting title" value={newTitle} onChange={(e) => setNewTitle(e.target.value)} />
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--cw-space-2)' }}>
            <input type="datetime-local" value={newStartsAt} onChange={(e) => setNewStartsAt(e.target.value)} />
            <input type="datetime-local" value={newEndsAt} onChange={(e) => setNewEndsAt(e.target.value)} />
          </div>
          {scope === 'project' ? (
            <input readOnly value={currentProjectName ?? 'Current Project'} />
          ) : (
            <select value={newProjectId} onChange={(e) => setNewProjectId(e.target.value)}>
              <option value="">No Project (Standalone)</option>
              {projects
                .filter((p) => p.canEdit)
                .map((p) => (
                  <option key={p.projectId} value={p.projectId}>
                    {p.name}
                  </option>
                ))}
            </select>
          )}
          <input placeholder="Location (optional)" value={newLocation} onChange={(e) => setNewLocation(e.target.value)} />
          <input placeholder="Link (optional)" value={newLinkUrl} onChange={(e) => setNewLinkUrl(e.target.value)} />
          <div style={{ display: 'flex', gap: 'var(--cw-space-2)', justifyContent: 'flex-end' }}>
            <Button variant="secondary" size="sm" onClick={() => setCreating(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="sm">
              Create Meeting
            </Button>
          </div>
        </form>
      </section>
    );
  }

  // Full Main-Area Meeting Workspace
  if (activeMeeting) {
    const { meeting } = activeMeeting;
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
            {meeting.permissions.canSendInvitations && meeting.hasPendingSend ? (
              <Button variant="primary" size="sm" onClick={() => void onSendInvitations(meeting.id)}>
                Send…
              </Button>
            ) : null}
            {onOpenInSchedule ? (
              <Button variant="secondary" size="sm" onClick={onOpenInSchedule}>
                Open in Schedule
              </Button>
            ) : null}
            {meeting.permissions.canCancel && meeting.status !== 'cancelled' ? (
              <Button variant="secondary" size="sm" onClick={() => void onCancelMeeting(meeting.id)}>
                Cancel Meeting
              </Button>
            ) : null}
            {meeting.permissions.canDelete ? (
              <Button variant="danger" size="sm" onClick={() => void onDeleteMeeting(meeting.id)}>
                Delete
              </Button>
            ) : null}
          </div>
        </div>

        {/* Lightweight Header */}
        <header style={{ borderBottom: '1px solid var(--cw-border-subtle)', paddingBottom: '10px' }}>
          <h1 style={{ margin: '0 0 4px', fontSize: '20px' }}>{meeting.title}</h1>
          <div style={{ fontSize: '13px', color: 'var(--cw-text-secondary)', display: 'flex', gap: 'var(--cw-space-3)', flexWrap: 'wrap' }}>
            <span>
              {meeting.startsAt.slice(0, 16).replace('T', ' ')} – {meeting.endsAt.slice(11, 16)}
            </span>
            {meeting.permissions.canSeeProjectRelationship && meeting.projectName ? (
              <span>Project: {meeting.projectName}</span>
            ) : null}
            {meeting.location ? <span>Location: {meeting.location}</span> : null}
            {meeting.linkUrl ? <span>Link: {meeting.linkUrl}</span> : null}
            <span>
              Participants: {meeting.organizerDisplayName}
              {meeting.participants.length > 0
                ? `, ${meeting.participants.map((p) => p.displayName).join(', ')}`
                : ''}
            </span>
          </div>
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

        {activeTab === 'agenda' ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-2)' }}>
            <textarea
              aria-label="Agenda"
              rows={8}
              disabled={!meeting.permissions.canEdit || isRestricted}
              placeholder={MEETING_AGENDA_PLACEHOLDER}
              defaultValue={activeMeeting.agendaHtml}
              key={`agenda-${meeting.id}-${activeMeeting.agendaRevision}`}
              onBlur={(e) => {
                if (e.target.value !== activeMeeting.agendaHtml) {
                  void onSaveContent(meeting.id, 'agenda', e.target.value, activeMeeting.agendaRevision);
                }
              }}
              style={{
                width: '100%',
                padding: '10px',
                fontSize: '14px',
                borderRadius: 'var(--cw-radius-sm)',
                border: '1px solid var(--cw-border-strong)',
                background: 'var(--cw-bg-surface)',
                color: 'var(--cw-text-primary)'
              }}
            />
          </div>
        ) : activeTab === 'minutes' ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-2)' }}>
            <textarea
              aria-label="Minutes"
              rows={10}
              disabled={!meeting.permissions.canEdit || isRestricted}
              placeholder={MEETING_MINUTES_PLACEHOLDER}
              defaultValue={activeMeeting.minutesHtml}
              key={`minutes-${meeting.id}-${activeMeeting.minutesRevision}`}
              onBlur={(e) => {
                if (e.target.value !== activeMeeting.minutesHtml) {
                  void onSaveContent(meeting.id, 'minutes', e.target.value, activeMeeting.minutesRevision);
                }
              }}
              style={{
                width: '100%',
                padding: '10px',
                fontSize: '14px',
                borderRadius: 'var(--cw-radius-sm)',
                border: '1px solid var(--cw-border-strong)',
                background: 'var(--cw-bg-surface)',
                color: 'var(--cw-text-primary)'
              }}
            />
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', fontSize: '13px' }}>
            {meeting.permissions.canEdit && !isRestricted ? (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!newTaskTitle.trim()) return;
                  await onCreateRelatedTask(meeting.id, newTaskTitle.trim(), meeting.projectId);
                  setNewTaskTitle('');
                }}
                style={{ display: 'flex', gap: 'var(--cw-space-2)' }}
              >
                <input
                  placeholder="New Task title…"
                  value={newTaskTitle}
                  onChange={(e) => setNewTaskTitle(e.target.value)}
                  style={{ flex: 1 }}
                />
                <Button type="submit" variant="primary" size="sm">
                  + Create Task
                </Button>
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
                      <td style={{ padding: '6px 8px' }}>{t.dueDate ?? ''}</td>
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
          {/* Attachments */}
          <div data-testid="meeting-attachments-section" className="cw-meeting-section">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 'var(--cw-space-2)' }}>
              <strong>Attachments ({activeMeeting.attachments.length})</strong>
              {meeting.permissions.canEdit && !isRestricted && onAddAttachment ? (
                <Button
                  variant="secondary"
                  size="sm"
                  data-testid="meeting-add-attachment-btn"
                  onClick={async () => {
                    const nextOpen = !attachPickerOpen;
                    setAttachPickerOpen(nextOpen);
                    if (nextOpen && onLoadPickerCandidates) {
                      setPickerBusy(true);
                      try {
                        const rows = await onLoadPickerCandidates(attachQuery);
                        setAttachCandidates(rows.filter((r) => r.isFile));
                      } finally {
                        setPickerBusy(false);
                      }
                    }
                  }}
                >
                  + Add attachment
                </Button>
              ) : null}
            </div>

            {attachPickerOpen && meeting.permissions.canEdit && !isRestricted && onAddAttachment ? (
              <div
                data-testid="meeting-attachment-picker"
                style={{
                  marginTop: 'var(--cw-space-2)',
                  padding: '10px',
                  border: '1px solid var(--cw-border-subtle)',
                  borderRadius: 'var(--cw-radius-md)',
                  background: 'var(--cw-bg-daylight)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 'var(--cw-space-2)'
                }}
              >
                <div style={{ display: 'flex', gap: '6px' }}>
                  <button
                    type="button"
                    onClick={() => setAttachMode('existing')}
                    style={{
                      padding: '3px 8px',
                      borderRadius: 'var(--cw-radius-sm)',
                      border: `1px solid ${attachMode === 'existing' ? 'var(--cw-selection-border)' : 'var(--cw-border-strong)'}`,
                      background: attachMode === 'existing' ? 'var(--cw-selection-bg)' : 'var(--cw-bg-surface)',
                      color: attachMode === 'existing' ? 'var(--cw-selection)' : 'var(--cw-text-primary)',
                      fontWeight: attachMode === 'existing' ? 600 : 500,
                      fontSize: '12px',
                      cursor: 'pointer'
                    }}
                  >
                    Link existing file
                  </button>
                  <button
                    type="button"
                    onClick={() => setAttachMode('upload')}
                    style={{
                      padding: '3px 8px',
                      borderRadius: 'var(--cw-radius-sm)',
                      border: `1px solid ${attachMode === 'upload' ? 'var(--cw-selection-border)' : 'var(--cw-border-strong)'}`,
                      background: attachMode === 'upload' ? 'var(--cw-selection-bg)' : 'var(--cw-bg-surface)',
                      color: attachMode === 'upload' ? 'var(--cw-selection)' : 'var(--cw-text-primary)',
                      fontWeight: attachMode === 'upload' ? 600 : 500,
                      fontSize: '12px',
                      cursor: 'pointer'
                    }}
                  >
                    Upload / register file
                  </button>
                </div>

                {attachMode === 'existing' ? (
                  <>
                    <input
                      aria-label="Search files to attach"
                      placeholder="Search authorised project or library files…"
                      value={attachQuery}
                      onChange={async (e) => {
                        const q = e.target.value;
                        setAttachQuery(q);
                        if (onLoadPickerCandidates) {
                          const rows = await onLoadPickerCandidates(q);
                          setAttachCandidates(rows.filter((r) => r.isFile));
                        }
                      }}
                      style={{ padding: '6px 8px', borderRadius: 'var(--cw-radius-sm)', border: '1px solid var(--cw-border-strong)', background: 'var(--cw-bg-surface)', color: 'var(--cw-text-primary)', fontSize: '12px' }}
                    />
                    {pickerBusy ? (
                      <div style={{ fontSize: '12px', color: 'var(--cw-text-secondary)' }}>Loading authorised files…</div>
                    ) : attachCandidates.length === 0 ? (
                      <div style={{ fontSize: '12px', color: 'var(--cw-text-secondary)' }}>
                        No connected files found. Switch to “Upload / register file” to attach a file.
                      </div>
                    ) : (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', maxHeight: '150px', overflowY: 'auto' }}>
                        {attachCandidates.map((cand) => (
                          <button
                            key={`${cand.targetKind}:${cand.targetId}`}
                            type="button"
                            onClick={async () => {
                              await onAddAttachment(meeting.id, {
                                sourceIdentityId: cand.sourceIdentityId ?? cand.targetId,
                                displayName: cand.displayLabel
                              });
                              setAttachPickerOpen(false);
                            }}
                            style={{
                              textAlign: 'left',
                              padding: '5px 8px',
                              borderRadius: 'var(--cw-radius-sm)',
                              border: '1px solid var(--cw-border-subtle)',
                              background: 'var(--cw-bg-surface)',
                              color: 'var(--cw-text-primary)',
                              fontSize: '12px',
                              cursor: 'pointer'
                            }}
                          >
                            <div style={{ fontWeight: 500 }}>{cand.displayLabel}</div>
                            {cand.subtitle ? <div style={{ fontSize: '11px', color: 'var(--cw-text-secondary)' }}>{cand.subtitle}</div> : null}
                          </button>
                        ))}
                      </div>
                    )}
                  </>
                ) : (
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      if (!attachDisplayName.trim()) return;
                      await onAddAttachment(meeting.id, {
                        displayName: attachDisplayName.trim(),
                        externalUrl: attachExternalUrl.trim() || null
                      });
                      setAttachDisplayName('');
                      setAttachExternalUrl('');
                      setAttachPickerOpen(false);
                    }}
                    style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}
                  >
                    <input
                      type="file"
                      aria-label="Choose file to upload"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) setAttachDisplayName(file.name);
                      }}
                      style={{ fontSize: '12px' }}
                    />
                    <input
                      required
                      aria-label="Attachment filename"
                      placeholder="Filename (e.g. Facade-Details-Rev02.pdf)"
                      value={attachDisplayName}
                      onChange={(e) => setAttachDisplayName(e.target.value)}
                      style={{ padding: '6px 8px', borderRadius: 'var(--cw-radius-sm)', border: '1px solid var(--cw-border-strong)', background: 'var(--cw-bg-surface)', color: 'var(--cw-text-primary)', fontSize: '12px' }}
                    />
                    <input
                      aria-label="Authorised storage location URL (optional)"
                      placeholder="Authorised storage URL (optional)"
                      value={attachExternalUrl}
                      onChange={(e) => setAttachExternalUrl(e.target.value)}
                      style={{ padding: '6px 8px', borderRadius: 'var(--cw-radius-sm)', border: '1px solid var(--cw-border-strong)', background: 'var(--cw-bg-surface)', color: 'var(--cw-text-primary)', fontSize: '12px' }}
                    />
                    <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '6px' }}>
                      <Button variant="secondary" size="sm" onClick={() => setAttachPickerOpen(false)}>
                        Cancel
                      </Button>
                      <Button type="submit" variant="primary" size="sm" data-testid="meeting-attachment-submit">
                        Attach file
                      </Button>
                    </div>
                  </form>
                )}
              </div>
            ) : null}

            {activeMeeting.attachments.length === 0 ? (
              <div style={{ color: 'var(--cw-text-secondary)', marginTop: '6px' }}>No attachments.</div>
            ) : (
              <ul style={{ margin: '6px 0 0', paddingLeft: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                {activeMeeting.attachments.map((a) => (
                  <li
                    key={a.id}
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
                    <span>{a.displayName}</span>
                    {meeting.permissions.canEdit && !isRestricted && onRemoveAttachment ? (
                      <Button
                        variant="ghost"
                        size="sm"
                        aria-label={`Remove attachment ${a.displayName}`}
                        onClick={() => void onRemoveAttachment(meeting.id, a.id)}
                      >
                        Remove
                      </Button>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Related (non-Task accessible Creative Work OS records) */}
          <div data-testid="meeting-related-section" className="cw-meeting-section">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 'var(--cw-space-2)' }}>
              <strong>Related ({activeMeeting.relatedItems.length})</strong>
              {meeting.permissions.canEdit && !isRestricted && onAddRelatedItem ? (
                <Button
                  variant="secondary"
                  size="sm"
                  data-testid="meeting-add-related-btn"
                  onClick={async () => {
                    const nextOpen = !relatedPickerOpen;
                    setRelatedPickerOpen(nextOpen);
                    if (nextOpen && onLoadPickerCandidates) {
                      setPickerBusy(true);
                      try {
                        const rows = await onLoadPickerCandidates(relatedQuery);
                        setRelatedCandidates(
                          rows.filter((r) => r.targetKind !== 'task' && r.targetId !== meeting.id)
                        );
                      } finally {
                        setPickerBusy(false);
                      }
                    }
                  }}
                >
                  + Add
                </Button>
              ) : null}
            </div>

            {relatedPickerOpen && meeting.permissions.canEdit && !isRestricted && onAddRelatedItem ? (
              <div
                data-testid="meeting-related-picker"
                style={{
                  marginTop: 'var(--cw-space-2)',
                  padding: '10px',
                  border: '1px solid var(--cw-border-subtle)',
                  borderRadius: 'var(--cw-radius-md)',
                  background: 'var(--cw-bg-daylight)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 'var(--cw-space-2)'
                }}
              >
                <input
                  aria-label="Search related records"
                  placeholder="Search Projects, Notes, Contacts, Files, Meetings…"
                  value={relatedQuery}
                  onChange={async (e) => {
                    const q = e.target.value;
                    setRelatedQuery(q);
                    if (onLoadPickerCandidates) {
                      const rows = await onLoadPickerCandidates(q);
                      setRelatedCandidates(
                        rows.filter((r) => r.targetKind !== 'task' && r.targetId !== meeting.id)
                      );
                    }
                  }}
                  style={{ padding: '6px 8px', borderRadius: 'var(--cw-radius-sm)', border: '1px solid var(--cw-border-strong)', background: 'var(--cw-bg-surface)', color: 'var(--cw-text-primary)', fontSize: '12px' }}
                />
                {pickerBusy ? (
                  <div style={{ fontSize: '12px', color: 'var(--cw-text-secondary)' }}>Loading accessible records…</div>
                ) : relatedCandidates.length === 0 ? (
                  <div style={{ fontSize: '12px', color: 'var(--cw-text-secondary)' }}>No matching records found.</div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', maxHeight: '160px', overflowY: 'auto' }}>
                    {relatedCandidates.map((cand) => (
                      <button
                        key={`${cand.targetKind}:${cand.targetId}`}
                        type="button"
                        data-testid="meeting-related-candidate"
                        onClick={async () => {
                          await onAddRelatedItem(meeting.id, {
                            targetKind: cand.targetKind,
                            targetId: cand.targetId,
                            displayLabel: cand.displayLabel
                          });
                          setRelatedPickerOpen(false);
                        }}
                        style={{
                          textAlign: 'left',
                          padding: '5px 8px',
                          borderRadius: 'var(--cw-radius-sm)',
                          border: '1px solid var(--cw-border-subtle)',
                          background: 'var(--cw-bg-surface)',
                          color: 'var(--cw-text-primary)',
                          fontSize: '12px',
                          cursor: 'pointer'
                        }}
                      >
                        <div style={{ fontWeight: 500 }}>{cand.displayLabel}</div>
                        <div style={{ fontSize: '11px', color: 'var(--cw-text-secondary)' }}>
                          {cand.subtitle || cand.targetKind}
                        </div>
                      </button>
                    ))}
                  </div>
                )}
                <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                  <Button variant="ghost" size="sm" onClick={() => setRelatedPickerOpen(false)}>
                    Close
                  </Button>
                </div>
              </div>
            ) : null}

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
                    <span>
                      {r.displayLabel || r.targetId}{' '}
                      <span style={{ fontSize: '11px', color: 'var(--cw-text-secondary)' }}>({r.targetKind})</span>
                    </span>
                    {meeting.permissions.canEdit && !isRestricted && onRemoveRelatedItem ? (
                      <Button
                        variant="ghost"
                        size="sm"
                        aria-label={`Remove related ${r.displayLabel || r.targetId}`}
                        onClick={() => void onRemoveRelatedItem(meeting.id, r.id)}
                      >
                        Remove
                      </Button>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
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
            <span aria-label="Repeats" style={{ marginLeft: '6px', fontSize: '11px', color: 'var(--cw-ai, #7650A8)', fontWeight: 600 }}>
              ↻
            </span>
          ) : null}
          <div style={{ fontSize: '12px', color: 'var(--cw-text-secondary)' }}>
            {m.startsAt.slice(0, 16).replace('T', ' ')}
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
          <select aria-label="Filter by time" value={filterTime} onChange={(e) => setFilterTime(e.target.value as 'all' | 'upcoming' | 'past')}>
            <option value="all">Upcoming &amp; Past</option>
            <option value="upcoming">Upcoming</option>
            <option value="past">Past</option>
          </select>
          {scope === 'my_work' ? (
            <select aria-label="Filter by Project" value={filterProjectId} onChange={(e) => setFilterProjectId(e.target.value)}>
              <option value="">All Projects</option>
              {projects.map((p) => (
                <option key={p.projectId} value={p.projectId}>
                  {p.name}
                </option>
              ))}
            </select>
          ) : null}
          <label style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '12px', color: 'var(--cw-text-primary)' }}>
            <input
              type="checkbox"
              checked={showCancelled}
              onChange={(e) => {
                setShowCancelled(e.target.checked);
                onToggleShowCancelled?.(e.target.checked);
              }}
            />
            Show cancelled
          </label>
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
    </section>
  );
};
