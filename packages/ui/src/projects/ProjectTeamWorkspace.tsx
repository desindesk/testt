import React, { useMemo, useState } from 'react';
import { Button } from '../components/Button';
import { ChevronIcon } from '../components/Icons';
import { StatusPill, TextField } from '../components/InputsAndPills';
import { ConfirmDialog, Dialog } from '../components/Overlays';
import { ContextualState } from '../components/StructureAndForms';
import {
  ProjectGroupView,
  ProjectLinkedTeamView,
  ProjectTeamViewData,
  RemoveProjectTeamMemberImpact
} from './ProjectsTypes';

export interface ProjectTeamWorkspaceProps {
  projectName: string;
  data: ProjectTeamViewData | null;
  loading?: boolean;
  error?: string | null;
  readOnlyProject: boolean;
  onAddMembers: (input: { membershipIds: string[]; level: 'view' | 'edit' | 'full' }) => Promise<void>;
  onPreviewRemoveMember: (membershipId: string) => Promise<RemoveProjectTeamMemberImpact>;
  onConfirmRemoveMember: (membershipId: string) => Promise<void>;
  onLinkTeam: (teamId: string, level: 'view' | 'edit') => Promise<void>;
  onUpdateLinkedTeamLevel: (teamId: string, level: 'view' | 'edit') => Promise<void>;
  onUnlinkTeam: (teamId: string) => Promise<void>;
  onCreateGroup: (name: string, memberIds: string[]) => Promise<void>;
  onRenameGroup: (groupId: string, name: string) => Promise<void>;
  onDeleteGroup: (groupId: string) => Promise<void>;
  onAddGroupMember: (groupId: string, membershipId: string) => Promise<void>;
  onRemoveGroupMember: (groupId: string, membershipId: string) => Promise<void>;
  onSetDirectGrant: (membershipId: string, level: 'view' | 'edit' | 'full') => Promise<void>;
  onRemoveDirectGrant: (membershipId: string) => Promise<void>;
}

const ACCESS_LABELS: Record<'view' | 'edit' | 'full' | 'none', string> = {
  full: 'Full Access',
  edit: 'Edit',
  view: 'View',
  none: 'No access'
};

function describeProvenance(provenance: string, grantOrigin: string | null): string {
  if (provenance === 'org_role_inherent') return 'Organisation Admin / Owner (inherent Full Access)';
  if (grantOrigin === 'project_creator') return 'Project creator grant';
  if (grantOrigin === 'project_team') return 'Project Team relationship';
  if (provenance === 'explicit_direct_grant') return 'Direct Project access grant';
  if (provenance === 'linked_org_team') return 'Via linked Organisation Team';
  return 'No access';
}

export const ProjectTeamWorkspace: React.FC<ProjectTeamWorkspaceProps> = ({
  projectName,
  data,
  loading,
  error,
  readOnlyProject,
  onAddMembers,
  onPreviewRemoveMember,
  onConfirmRemoveMember,
  onLinkTeam,
  onUpdateLinkedTeamLevel,
  onUnlinkTeam,
  onCreateGroup,
  onRenameGroup,
  onDeleteGroup,
  onAddGroupMember,
  onRemoveGroupMember,
  onSetDirectGrant,
  onRemoveDirectGrant
}) => {
  const [expandedTeams, setExpandedTeams] = useState<Record<string, boolean>>({});
  const [busy, setBusy] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const [addMembersOpen, setAddMembersOpen] = useState(false);
  const [selectedMemberIds, setSelectedMemberIds] = useState<string[]>([]);
  const [addMemberDefaultLevel, setAddMemberDefaultLevel] = useState<'view' | 'edit' | 'full'>('edit');

  const [addTeamOpen, setAddTeamOpen] = useState(false);
  const [selectedTeamId, setSelectedTeamId] = useState('');
  const [addTeamLevel, setAddTeamLevel] = useState<'view' | 'edit'>('view');

  const [removeImpact, setRemoveImpact] = useState<RemoveProjectTeamMemberImpact | null>(null);
  const [unlinkTarget, setUnlinkTarget] = useState<ProjectLinkedTeamView | null>(null);

  const [accessDialogOpen, setAccessDialogOpen] = useState(false);

  const [createGroupOpen, setCreateGroupOpen] = useState(false);
  const [newGroupName, setNewGroupName] = useState('');
  const [newGroupMemberIds, setNewGroupMemberIds] = useState<string[]>([]);
  const [renameGroupTarget, setRenameGroupTarget] = useState<ProjectGroupView | null>(null);
  const [renameGroupValue, setRenameGroupValue] = useState('');
  const [deleteGroupTarget, setDeleteGroupTarget] = useState<ProjectGroupView | null>(null);
  const [groupPickerByGroup, setGroupPickerByGroup] = useState<Record<string, string>>({});

  const isFull = data?.effectiveAccess === 'full' && !readOnlyProject;
  const canManageGroups =
    (data?.effectiveAccess === 'full' || data?.effectiveAccess === 'edit') && !readOnlyProject;

  const participantMap = useMemo(
    () => new Map((data?.projectTeamParticipants ?? []).map((p) => [p.membershipId, p])),
    [data]
  );

  if (loading && !data) {
    return (
      <ContextualState
        kind="loading"
        title="Loading Project Team"
        message={`Loading Project Team and access settings for ${projectName}.`}
      />
    );
  }

  if (error || !data) {
    return (
      <ContextualState
        kind="error"
        title="Unable to load Project Team"
        message={error ?? 'Project Team details could not be loaded.'}
      />
    );
  }

  const runAction = async (fn: () => Promise<void>) => {
    setBusy(true);
    setLocalError(null);
    try {
      await fn();
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Operation failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-5)' }}>
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 'var(--cw-space-3)'
        }}
      >
        <div>
          <h2 style={{ margin: 0, fontSize: '17px', fontWeight: 600 }}>Project Team</h2>
          <p style={{ margin: '4px 0 0', fontSize: '13px', color: 'var(--cw-text-secondary)' }}>
            Manage individually added Members, linked Organisation Teams, and access separation for {projectName}.
          </p>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--cw-space-2)' }}>
          {isFull ? (
            <>
              <Button
                variant="primary"
                size="sm"
                data-testid="add-project-team-members-btn"
                onClick={() => {
                  setSelectedMemberIds([]);
                  setAddMemberDefaultLevel('edit');
                  setAddMembersOpen(true);
                }}
              >
                + Add Members
              </Button>
              <Button
                variant="secondary"
                size="sm"
                data-testid="add-project-linked-team-btn"
                onClick={() => {
                  setSelectedTeamId(data.availableOrgTeams[0]?.teamId ?? '');
                  setAddTeamLevel('view');
                  setAddTeamOpen(true);
                }}
              >
                + Add Team
              </Button>
            </>
          ) : null}

          {canManageGroups ? (
            <Button
              variant="secondary"
              size="sm"
              data-testid="new-project-group-btn"
              onClick={() => {
                setNewGroupName('');
                setNewGroupMemberIds([]);
                setCreateGroupOpen(true);
              }}
            >
              + New Group
            </Button>
          ) : null}

          {isFull ? (
            <Button
              variant="secondary"
              size="sm"
              data-testid="manage-project-access-btn"
              onClick={() => setAccessDialogOpen(true)}
            >
              Manage Project Access
            </Button>
          ) : null}
        </div>
      </div>

      {localError ? (
        <div
          role="alert"
          style={{
            padding: '10px 12px',
            borderRadius: 'var(--cw-radius-md)',
            border: '1px solid var(--cw-status-danger-border)',
            background: 'var(--cw-status-danger-bg)',
            color: 'var(--cw-status-danger-text)',
            fontSize: '13px'
          }}
        >
          {localError}
        </div>
      ) : null}

      <section aria-label="Project Team Members" data-testid="project-team-members-section">
        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--cw-space-2)', marginBottom: '10px' }}>
          <h3 style={{ margin: 0, fontSize: '15px', fontWeight: 600 }}>Members</h3>
          <StatusPill tone="neutral">{data.members.length}</StatusPill>
        </div>

        {data.members.length === 0 ? (
          <ContextualState
            kind="empty"
            title="No individually added Members yet"
            message="Use + Add Members to invite active Organisation Members directly to this Project Team. Linked Organisation Teams remain separate under Teams."
          />
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-2)' }}>
            {data.members.map((member) => (
              <div
                key={member.membershipId}
                data-testid={`project-team-member-${member.membershipId}`}
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '10px',
                  padding: '10px 12px',
                  borderRadius: 'var(--cw-radius-md)',
                  border: '1px solid var(--cw-border-subtle)',
                  background: 'var(--cw-bg-surface)'
                }}
              >
                <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--cw-space-2)', flexWrap: 'wrap' }}>
                    <strong style={{ fontSize: '14px' }}>{member.displayName}</strong>
                    <StatusPill tone="neutral">{ACCESS_LABELS[member.effectiveAccess]}</StatusPill>
                  </div>
                  <div style={{ fontSize: '12px', color: 'var(--cw-text-secondary)', display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                    {member.email ? <span>{member.email}</span> : null}
                    {member.orgTeams.length > 0 ? (
                      <span>Org Teams: {member.orgTeams.map((t) => t.name).join(', ')}</span>
                    ) : null}
                  </div>
                </div>

                {isFull ? (
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={busy}
                    data-testid={`remove-team-member-${member.membershipId}`}
                    onClick={() => {
                      void runAction(async () => {
                        const impact = await onPreviewRemoveMember(member.membershipId);
                        setRemoveImpact(impact);
                      });
                    }}
                  >
                    Remove
                  </Button>
                ) : null}
              </div>
            ))}
          </div>
        )}
      </section>

      <section aria-label="Linked Organisation Teams" data-testid="project-team-linked-teams-section">
        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--cw-space-2)', marginBottom: '10px' }}>
          <h3 style={{ margin: 0, fontSize: '15px', fontWeight: 600 }}>Teams</h3>
          <StatusPill tone="neutral">{data.linkedTeams.length}</StatusPill>
        </div>

        {data.linkedTeams.length === 0 ? (
          <ContextualState
            kind="empty"
            title="No linked Organisation Teams"
            message="Use + Add Team to link an active Organisation Team with View or Edit access. Team membership updates automatically as Organisation Teams change."
          />
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-2)' }}>
            {data.linkedTeams.map((team) => {
              const isOpen = expandedTeams[team.teamId] ?? false;
              return (
                <div
                  key={team.teamId}
                  data-testid={`project-linked-team-${team.teamId}`}
                  style={{
                    borderRadius: 'var(--cw-radius-md)',
                    border: '1px solid var(--cw-border-subtle)',
                    background: 'var(--cw-bg-surface)',
                    padding: '10px 12px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 'var(--cw-space-2)'
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '10px'
                    }}
                  >
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      onClick={() =>
                        setExpandedTeams((prev) => ({ ...prev, [team.teamId]: !isOpen }))
                      }
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 'var(--cw-space-2)',
                        border: 'none',
                        background: 'transparent',
                        color: 'var(--cw-text-primary)',
                        font: 'inherit',
                        cursor: 'pointer',
                        padding: 0
                      }}
                    >
                      <ChevronIcon expanded={isOpen} />
                      <strong style={{ fontSize: '14px' }}>{team.name}</strong>
                      <StatusPill tone="neutral">
                        {team.memberCount} {team.memberCount === 1 ? 'member' : 'members'}
                      </StatusPill>
                      <StatusPill tone="accent">{ACCESS_LABELS[team.level]}</StatusPill>
                    </button>

                    {isFull ? (
                      <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--cw-space-2)' }}>
                        <select
                          aria-label={`Access level for team ${team.name}`}
                          value={team.level}
                          disabled={busy}
                          onChange={(e) => {
                            const next = e.target.value as 'view' | 'edit';
                            void runAction(() => onUpdateLinkedTeamLevel(team.teamId, next));
                          }}
                          style={{
                            padding: '5px 8px',
                            borderRadius: 'var(--cw-radius-sm)',
                            border: '1px solid var(--cw-border-strong)',
                            background: 'var(--cw-bg-surface)',
                            color: 'var(--cw-text-primary)',
                            font: 'inherit',
                            fontSize: '12px'
                          }}
                        >
                          <option value="view">View</option>
                          <option value="edit">Edit</option>
                        </select>
                        <Button
                          variant="ghost"
                          size="sm"
                          disabled={busy}
                          onClick={() => setUnlinkTarget(team)}
                        >
                          Remove
                        </Button>
                      </div>
                    ) : null}
                  </div>

                  {isOpen ? (
                    <div
                      style={{
                        paddingLeft: '22px',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '4px'
                      }}
                    >
                      {team.members.length === 0 ? (
                        <span style={{ fontSize: '12px', color: 'var(--cw-text-muted)' }}>
                          No active members in this Organisation Team.
                        </span>
                      ) : (
                        team.members.map((tm) => (
                          <div key={tm.membershipId} style={{ fontSize: '13px', color: 'var(--cw-text-secondary)' }}>
                            {tm.displayName}
                            {tm.email ? ` (${tm.email})` : ''}
                          </div>
                        ))
                      )}
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {data.groups.length > 0 ? (
        <section aria-label="Project Groups" data-testid="project-team-groups-section">
          <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--cw-space-2)', marginBottom: '6px' }}>
            <h3 style={{ margin: 0, fontSize: '15px', fontWeight: 600 }}>Groups</h3>
            <StatusPill tone="neutral">{data.groups.length}</StatusPill>
          </div>
          <p style={{ margin: '0 0 10px', fontSize: '12px', color: 'var(--cw-text-secondary)' }}>
            Lightweight visual groups for Project Team participants. Groups never grant or modify Project permissions.
          </p>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {data.groups.map((grp) => {
              const existingIds = new Set(grp.participants.map((p) => p.membershipId));
              const addableParticipants = data.projectTeamParticipants.filter(
                (p) => !existingIds.has(p.membershipId)
              );
              const pickedId = groupPickerByGroup[grp.id] ?? addableParticipants[0]?.membershipId ?? '';

              return (
                <div
                  key={grp.id}
                  data-testid={`project-group-${grp.id}`}
                  style={{
                    borderRadius: 'var(--cw-radius-md)',
                    border: '1px solid var(--cw-border-subtle)',
                    background: 'var(--cw-bg-surface)',
                    padding: 'var(--cw-space-3)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '10px'
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 'var(--cw-space-2)'
                    }}
                  >
                    <strong style={{ fontSize: '14px' }}>{grp.name}</strong>
                    {canManageGroups ? (
                      <div style={{ display: 'flex', gap: '6px' }}>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            setRenameGroupTarget(grp);
                            setRenameGroupValue(grp.name);
                          }}
                        >
                          Rename
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setDeleteGroupTarget(grp)}
                        >
                          Delete
                        </Button>
                      </div>
                    ) : null}
                  </div>

                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                    {grp.participants.length === 0 ? (
                      <span style={{ fontSize: '12px', color: 'var(--cw-text-muted)' }}>
                        No participants assigned yet.
                      </span>
                    ) : (
                      grp.participants.map((p) => (
                        <span
                          key={p.membershipId}
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '6px',
                            padding: '3px 8px',
                            borderRadius: 'var(--cw-radius-pill)',
                            border: '1px solid var(--cw-border-subtle)',
                            background: 'var(--cw-bg-subtle)',
                            fontSize: '12px'
                          }}
                        >
                          <span>{p.displayName}</span>
                          {canManageGroups ? (
                            <button
                              type="button"
                              aria-label={`Remove ${p.displayName} from ${grp.name}`}
                              onClick={() => void runAction(() => onRemoveGroupMember(grp.id, p.membershipId))}
                              style={{
                                border: 'none',
                                background: 'transparent',
                                cursor: 'pointer',
                                color: 'var(--cw-text-secondary)',
                                padding: 0,
                                font: 'inherit'
                              }}
                            >
                              ×
                            </button>
                          ) : null}
                        </span>
                      ))
                    )}
                  </div>

                  {canManageGroups && addableParticipants.length > 0 ? (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--cw-space-2)', alignItems: 'center' }}>
                      <select
                        aria-label={`Add Project Team participant to ${grp.name}`}
                        value={pickedId}
                        onChange={(e) =>
                          setGroupPickerByGroup((prev) => ({ ...prev, [grp.id]: e.target.value }))
                        }
                        style={{
                          padding: '6px 8px',
                          borderRadius: 'var(--cw-radius-sm)',
                          border: '1px solid var(--cw-border-strong)',
                          background: 'var(--cw-bg-surface)',
                          color: 'var(--cw-text-primary)',
                          font: 'inherit',
                          fontSize: '12px'
                        }}
                      >
                        {addableParticipants.map((p) => (
                          <option key={p.membershipId} value={p.membershipId}>
                            {p.displayName}
                          </option>
                        ))}
                      </select>
                      <Button
                        variant="secondary"
                        size="sm"
                        disabled={busy || !pickedId || !participantMap.has(pickedId)}
                        onClick={() => void runAction(() => onAddGroupMember(grp.id, pickedId))}
                      >
                        Add to Group
                      </Button>
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        </section>
      ) : null}

      <Dialog
        open={addMembersOpen}
        title="Add Members to Project Team"
        description="Adding individual Members defaults to Edit and preserves any existing independent Project access grants."
        onClose={() => setAddMembersOpen(false)}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-3)' }}>
          {data.availableOrgMembers.length === 0 ? (
            <p style={{ margin: 0, fontSize: '13px', color: 'var(--cw-text-secondary)' }}>
              All active Organisation Members are already individually listed on this Project Team.
            </p>
          ) : (
            <>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                <label htmlFor="cw-add-member-level" style={{ fontSize: '13px', fontWeight: 500 }}>
                  Default Project access for newly added Members
                </label>
                <select
                  id="cw-add-member-level"
                  value={addMemberDefaultLevel}
                  onChange={(e) =>
                    setAddMemberDefaultLevel(e.target.value as 'view' | 'edit' | 'full')
                  }
                  style={{
                    padding: '8px 10px',
                    borderRadius: 'var(--cw-radius-md)',
                    border: '1px solid var(--cw-border-strong)',
                    background: 'var(--cw-bg-surface)',
                    color: 'var(--cw-text-primary)',
                    font: 'inherit'
                  }}
                >
                  <option value="view">View</option>
                  <option value="edit">Edit (default)</option>
                  <option value="full">Full Access</option>
                </select>
              </div>

              <div
                style={{
                  maxHeight: '220px',
                  overflowY: 'auto',
                  border: '1px solid var(--cw-border-subtle)',
                  borderRadius: 'var(--cw-radius-md)',
                  padding: 'var(--cw-space-2)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '6px'
                }}
              >
                {data.availableOrgMembers.map((mem) => {
                  const checked = selectedMemberIds.includes(mem.membershipId);
                  return (
                    <label
                      key={mem.membershipId}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 'var(--cw-space-2)',
                        fontSize: '13px',
                        cursor: 'pointer'
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) => {
                          setSelectedMemberIds((prev) =>
                            e.target.checked
                              ? [...prev, mem.membershipId]
                              : prev.filter((id) => id !== mem.membershipId)
                          );
                        }}
                      />
                      <span>
                        {mem.displayName}
                        {mem.email ? ` (${mem.email})` : ''}
                      </span>
                    </label>
                  );
                })}
              </div>
            </>
          )}

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 'var(--cw-space-2)' }}>
            <Button variant="secondary" onClick={() => setAddMembersOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              disabled={busy || selectedMemberIds.length === 0}
              data-testid="confirm-add-project-team-members"
              onClick={() => {
                void runAction(async () => {
                  await onAddMembers({
                    membershipIds: selectedMemberIds,
                    level: addMemberDefaultLevel
                  });
                  setAddMembersOpen(false);
                });
              }}
            >
              Add Members
            </Button>
          </div>
        </div>
      </Dialog>

      <Dialog
        open={addTeamOpen}
        title="Add Organisation Team"
        description="Linking an Organisation Team grants View or Edit access dynamically to its current members and never grants Full Access."
        onClose={() => setAddTeamOpen(false)}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-3)' }}>
          {data.availableOrgTeams.length === 0 ? (
            <p style={{ margin: 0, fontSize: '13px', color: 'var(--cw-text-secondary)' }}>
              No unlinked active Organisation Teams available.
            </p>
          ) : (
            <>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                <label htmlFor="cw-link-team-select" style={{ fontSize: '13px', fontWeight: 500 }}>
                  Organisation Team
                </label>
                <select
                  id="cw-link-team-select"
                  value={selectedTeamId}
                  onChange={(e) => setSelectedTeamId(e.target.value)}
                  style={{
                    padding: '8px 10px',
                    borderRadius: 'var(--cw-radius-md)',
                    border: '1px solid var(--cw-border-strong)',
                    background: 'var(--cw-bg-surface)',
                    color: 'var(--cw-text-primary)',
                    font: 'inherit'
                  }}
                >
                  {data.availableOrgTeams.map((t) => (
                    <option key={t.teamId} value={t.teamId}>
                      {t.name} ({t.memberCount} {t.memberCount === 1 ? 'member' : 'members'})
                    </option>
                  ))}
                </select>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                <label htmlFor="cw-link-team-level" style={{ fontSize: '13px', fontWeight: 500 }}>
                  Team Project access level
                </label>
                <select
                  id="cw-link-team-level"
                  value={addTeamLevel}
                  onChange={(e) => setAddTeamLevel(e.target.value as 'view' | 'edit')}
                  style={{
                    padding: '8px 10px',
                    borderRadius: 'var(--cw-radius-md)',
                    border: '1px solid var(--cw-border-strong)',
                    background: 'var(--cw-bg-surface)',
                    color: 'var(--cw-text-primary)',
                    font: 'inherit'
                  }}
                >
                  <option value="view">View (default)</option>
                  <option value="edit">Edit</option>
                </select>
              </div>
            </>
          )}

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 'var(--cw-space-2)' }}>
            <Button variant="secondary" onClick={() => setAddTeamOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              disabled={busy || !selectedTeamId}
              data-testid="confirm-add-project-linked-team"
              onClick={() => {
                void runAction(async () => {
                  await onLinkTeam(selectedTeamId, addTeamLevel);
                  setAddTeamOpen(false);
                });
              }}
            >
              Add Team
            </Button>
          </div>
        </div>
      </Dialog>

      <Dialog
        open={accessDialogOpen}
        title="Manage Project Access"
        description="Manage independent Project permissions separately from Project Team visibility and Groups. Explicit direct access overrides linked Team levels even if lower. Organisation Admins and Owners always retain Full Access."
        onClose={() => setAccessDialogOpen(false)}
      >
        <div
          style={{
            maxHeight: '340px',
            overflowY: 'auto',
            display: 'flex',
            flexDirection: 'column',
            gap: 'var(--cw-space-2)'
          }}
        >
          {data.accessGrants.map((row) => (
            <div
              key={row.membershipId}
              data-testid={`project-access-row-${row.membershipId}`}
              style={{
                padding: '10px',
                borderRadius: 'var(--cw-radius-md)',
                border: '1px solid var(--cw-border-subtle)',
                display: 'flex',
                flexDirection: 'column',
                gap: '6px'
              }}
            >
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 'var(--cw-space-2)',
                  flexWrap: 'wrap'
                }}
              >
                <div>
                  <strong style={{ fontSize: '13px' }}>{row.displayName}</strong>
                  <div style={{ fontSize: '12px', color: 'var(--cw-text-secondary)' }}>
                    {describeProvenance(row.provenance, row.grantOrigin)}
                    {!row.isProjectTeamParticipant && row.effectiveAccess !== 'none'
                      ? ' · Not in Project Team'
                      : ''}
                  </div>
                </div>

                {row.isOrgAdminOrOwner ? (
                  <StatusPill tone="accent">Full Access (Org {row.orgRole})</StatusPill>
                ) : (
                  <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                    <select
                      aria-label={`Project access for ${row.displayName}`}
                      value={row.directGrantLevel ?? 'none'}
                      disabled={busy}
                      onChange={(e) => {
                        const val = e.target.value;
                        if (val === 'none') {
                          void runAction(() => onRemoveDirectGrant(row.membershipId));
                        } else {
                          void runAction(() =>
                            onSetDirectGrant(row.membershipId, val as 'view' | 'edit' | 'full')
                          );
                        }
                      }}
                      style={{
                        padding: '5px 8px',
                        borderRadius: 'var(--cw-radius-sm)',
                        border: '1px solid var(--cw-border-strong)',
                        background: 'var(--cw-bg-surface)',
                        color: 'var(--cw-text-primary)',
                        font: 'inherit',
                        fontSize: '12px'
                      }}
                    >
                      <option value="none">No direct grant (effective: {ACCESS_LABELS[row.effectiveAccess]})</option>
                      <option value="view">Direct: View</option>
                      <option value="edit">Direct: Edit</option>
                      <option value="full">Direct: Full Access</option>
                    </select>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <Button variant="primary" onClick={() => setAccessDialogOpen(false)}>
            Done
          </Button>
        </div>
      </Dialog>

      <Dialog
        open={createGroupOpen}
        title="New Project Group"
        description="Groups help organize Project Team participants and do not grant or alter Project access."
        onClose={() => setCreateGroupOpen(false)}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-3)' }}>
          <TextField
            label="Group name"
            value={newGroupName}
            onChange={(e) => setNewGroupName(e.target.value)}
            required
          />
          {data.projectTeamParticipants.length > 0 ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              <span style={{ fontSize: '13px', fontWeight: 500 }}>
                Project Team participants (optional)
              </span>
              <div
                style={{
                  maxHeight: '160px',
                  overflowY: 'auto',
                  border: '1px solid var(--cw-border-subtle)',
                  borderRadius: 'var(--cw-radius-md)',
                  padding: 'var(--cw-space-2)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '6px'
                }}
              >
                {data.projectTeamParticipants.map((p) => (
                  <label
                    key={p.membershipId}
                    style={{ display: 'flex', alignItems: 'center', gap: 'var(--cw-space-2)', fontSize: '13px' }}
                  >
                    <input
                      type="checkbox"
                      checked={newGroupMemberIds.includes(p.membershipId)}
                      onChange={(e) => {
                        setNewGroupMemberIds((prev) =>
                          e.target.checked
                            ? [...prev, p.membershipId]
                            : prev.filter((id) => id !== p.membershipId)
                        );
                      }}
                    />
                    <span>{p.displayName}</span>
                  </label>
                ))}
              </div>
            </div>
          ) : null}

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 'var(--cw-space-2)' }}>
            <Button variant="secondary" onClick={() => setCreateGroupOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              disabled={busy || !newGroupName.trim()}
              data-testid="confirm-create-project-group"
              onClick={() => {
                if (!newGroupName.trim()) return;
                void runAction(async () => {
                  await onCreateGroup(newGroupName.trim(), newGroupMemberIds);
                  setCreateGroupOpen(false);
                });
              }}
            >
              Create Group
            </Button>
          </div>
        </div>
      </Dialog>

      <Dialog
        open={Boolean(renameGroupTarget)}
        title="Rename Project Group"
        onClose={() => setRenameGroupTarget(null)}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-3)' }}>
          <TextField
            label="Group name"
            value={renameGroupValue}
            onChange={(e) => setRenameGroupValue(e.target.value)}
            required
          />
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 'var(--cw-space-2)' }}>
            <Button variant="secondary" onClick={() => setRenameGroupTarget(null)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              disabled={busy || !renameGroupValue.trim()}
              onClick={() => {
                if (!renameGroupTarget || !renameGroupValue.trim()) return;
                void runAction(async () => {
                  await onRenameGroup(renameGroupTarget.id, renameGroupValue.trim());
                  setRenameGroupTarget(null);
                });
              }}
            >
              Save
            </Button>
          </div>
        </div>
      </Dialog>

      <ConfirmDialog
        open={Boolean(removeImpact)}
        title={removeImpact ? `Remove ${removeImpact.displayName} from Project Team?` : 'Remove Member'}
        consequence={
          removeImpact
            ? [
                removeImpact.willLoseProjectAccess
                  ? `${removeImpact.displayName} will lose access to this Project and any Project-Team-derived access will be revoked.`
                  : `${removeImpact.displayName} will keep Project access through ${
                      [
                        removeImpact.remainingAccessSources.orgRoleInherent
                          ? 'their Organisation Admin/Owner role'
                          : null,
                        removeImpact.remainingAccessSources.directAccessLevel
                          ? `an independent ${ACCESS_LABELS[removeImpact.remainingAccessSources.directAccessLevel]} direct grant`
                          : null,
                        removeImpact.remainingAccessSources.activeLinkedTeams.length > 0
                          ? `linked Organisation Team(s): ${removeImpact.remainingAccessSources.activeLinkedTeams
                              .map((t) => `${t.name} (${ACCESS_LABELS[t.level]})`)
                              .join(', ')}`
                          : null
                      ]
                        .filter(Boolean)
                        .join('; ')
                    }.`,
                removeImpact.groupMembershipsToRemove.length > 0
                  ? `They will also be removed from Project Group(s): ${removeImpact.groupMembershipsToRemove
                      .map((g) => g.name)
                      .join(', ')}.`
                  : null
              ]
                .filter(Boolean)
                .join(' ')
            : ''
        }
        confirmLabel="Remove from Project Team"
        destructive
        onCancel={() => setRemoveImpact(null)}
        onConfirm={() => {
          if (!removeImpact) return;
          void runAction(async () => {
            await onConfirmRemoveMember(removeImpact.membershipId);
            setRemoveImpact(null);
          });
        }}
      />

      <ConfirmDialog
        open={Boolean(unlinkTarget)}
        title={unlinkTarget ? `Remove Team "${unlinkTarget.name}" from Project?` : 'Remove Linked Team'}
        consequence="Team members who only accessed this Project through this linked Organisation Team will lose Project access and any Group participation tied solely to this link. Independent direct grants and individually added Project Team memberships remain intact."
        confirmLabel="Remove Team"
        destructive
        onCancel={() => setUnlinkTarget(null)}
        onConfirm={() => {
          if (!unlinkTarget) return;
          void runAction(async () => {
            await onUnlinkTeam(unlinkTarget.teamId);
            setUnlinkTarget(null);
          });
        }}
      />

      <ConfirmDialog
        open={Boolean(deleteGroupTarget)}
        title={deleteGroupTarget ? `Delete Group "${deleteGroupTarget.name}"?` : 'Delete Group'}
        consequence="Deleting this Project Group removes only the group organization. Project Team memberships and Project access permissions are not altered."
        confirmLabel="Delete Group"
        destructive
        onCancel={() => setDeleteGroupTarget(null)}
        onConfirm={() => {
          if (!deleteGroupTarget) return;
          void runAction(async () => {
            await onDeleteGroup(deleteGroupTarget.id);
            setDeleteGroupTarget(null);
          });
        }}
      />
    </div>
  );
};
