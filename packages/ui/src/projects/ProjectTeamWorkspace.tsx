import React, { useMemo, useState } from 'react';
import { PageHead } from '../components/PageHead';
import { LearnMore } from '../components/LearnMore';
import { Button } from '../components/Button';
import { CloseIcon, ChevronIcon } from '../components/Icons';
import { StatusPill, TextField } from '../components/InputsAndPills';
import { ConfirmDialog, Dialog } from '../components/Overlays';
import { Avatar } from '../chat/ChatParts';
import { ContextualState } from '../components/StructureAndForms';
import {
  ProjectGroupView,
  ProjectLinkedTeamView,
  ProjectTeamViewData,
  RemoveProjectTeamMemberImpact
} from './ProjectsTypes';
import { Select, Checkbox, Button as AntButton } from 'antd';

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
  if (provenance === 'org_role_inherent') return 'Admin or Owner, always full access';
  if (grantOrigin === 'project_creator') return 'Made this Project';
  if (grantOrigin === 'project_team') return 'In the Project Team';
  if (provenance === 'explicit_direct_grant') return 'Set for this person';
  if (provenance === 'linked_org_team') return 'Through their Team';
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
  const [removeGroupMemberTarget, setRemoveGroupMemberTarget] = useState<{ groupId: string; groupName: string; membershipId: string; displayName: string } | null>(null);
  const [removeDirectGrantTarget, setRemoveDirectGrantTarget] = useState<{ membershipId: string; displayName: string } | null>(null);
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
      setLocalError(err instanceof Error ? err.message : 'That did not work. Try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-4)' }}>
      <PageHead level={2} title="Project Team" about="project_team" note={<LearnMore topic="people_permissions" about="access" />}
        primaryAction={isFull ? (
          <Button
            variant="primary"
            data-testid="add-project-team-members-btn"
            onClick={() => {
              setSelectedMemberIds([]);
              setAddMemberDefaultLevel('edit');
              setAddMembersOpen(true);
            }}
          >
            + Add Members
          </Button>
        ) : null}
        secondaryTools={(isFull || canManageGroups) ? (
          <>
            {isFull ? (
              <Button
                variant="secondary"
                data-testid="add-project-linked-team-btn"
                onClick={() => {
                  setSelectedTeamId(data.availableOrgTeams[0]?.teamId ?? '');
                  setAddTeamLevel('view');
                  setAddTeamOpen(true);
                }}
              >
                + Add Team
              </Button>
            ) : null}

            {canManageGroups ? (
              <Button
                variant="secondary"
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
                data-testid="manage-project-access-btn"
                onClick={() => setAccessDialogOpen(true)}
              >
                Manage Project Access
              </Button>
            ) : null}
          </>
        ) : undefined} />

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

      <section aria-label="Project Team Members" className="cw-list-part" data-testid="project-team-members-section">
        <h3>Members ({data.members.length})</h3>

        {data.members.length === 0 ? (
          <ContextualState
            kind="empty"
            title={data.linkedTeams.length ? 'Nobody added one by one' : 'Nobody added yet'}
            message={data.linkedTeams.length ? 'The people of the Teams below can open this Project. Choose Add Members for anyone else.' : 'Choose Add Members to bring people of your Organisation into this Project.'}
          />
        ) : (
          <div className="cw-person-list">
            {data.members.map((member) => (
              <div
                key={member.membershipId}
                data-testid={`project-team-member-${member.membershipId}`}
                className="cw-person-row"
                style={{ justifyContent: 'space-between' }}
              >
                <Avatar name={member.displayName} size={32} />
                <div style={{ display: 'flex', flex: 1, flexDirection: 'column', gap: '4px', minWidth: 0, overflowWrap: 'anywhere' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--cw-space-2)', flexWrap: 'wrap' }}>
                    <strong style={{ fontSize: '14px' }}>{member.displayName}</strong>
                    <StatusPill tone="neutral">{ACCESS_LABELS[member.effectiveAccess]}</StatusPill>
                  </div>
                  <div style={{ fontSize: '12px', color: 'var(--cw-text-secondary)', display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                    {member.email ? <span>{member.email}</span> : null}
                    {member.orgTeams.length > 0 ? (
                      <span>{member.orgTeams.length === 1 ? 'Team' : 'Teams'}: {member.orgTeams.map((t) => t.name).join(', ')}</span>
                    ) : null}
                  </div>
                </div>

                {isFull ? (
                  <Button
                    variant="ghost"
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

      <section aria-label="Linked Organisation Teams" className="cw-list-part" data-testid="project-team-linked-teams-section">
        <h3>Teams ({data.linkedTeams.length})</h3>

        {data.linkedTeams.length === 0 ? (
          <ContextualState
            kind="empty"
            title="No Teams added yet"
            message="Choose Add Team to give a whole Team access at once."
          />
        ) : (
          <div className="cw-person-list">
            {data.linkedTeams.map((team) => {
              const isOpen = expandedTeams[team.teamId] ?? false;
              return (
                <div
                  key={team.teamId}
                  data-testid={`project-linked-team-${team.teamId}`}
                  className="cw-person-row"
                  style={{ flexDirection: 'column', alignItems: 'stretch', justifyContent: 'center' }}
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
                      {/* Who may change it sees it in the field beside this. */}
                      {isFull ? null : <StatusPill tone="accent">{ACCESS_LABELS[team.level]}</StatusPill>}
                    </button>

                    {isFull ? (
                      <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--cw-space-2)' }}>
                        <Select
                          aria-label={`Access level for team ${team.name}`}
                          value={team.level}
                          disabled={busy}
                          onChange={(value: string) => {
                            const next = value as 'view' | 'edit';
                            void runAction(() => onUpdateLinkedTeamLevel(team.teamId, next));
                          }}
                          style={{ minWidth: 120 }}
                        >
                          <Select.Option value="view">View</Select.Option>
                          <Select.Option value="edit">Edit</Select.Option>
                        </Select>
                        <Button
                          variant="ghost"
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
                          Nobody is in this Team right now.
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
        <section aria-label="Project Groups" className="cw-list-part" data-testid="project-team-groups-section">
          <h3>Groups ({data.groups.length})</h3>
          <p className="cw-note">
            Groups sort the people of this Project. They change nobody's access.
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
                          onClick={() => {
                            setRenameGroupTarget(grp);
                            setRenameGroupValue(grp.name);
                          }}
                        >
                          Rename
                        </Button>
                        <Button
                          variant="ghost"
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
                            <AntButton type="text" danger aria-label={`Remove ${p.displayName} from ${grp.name}`} onClick={() => setRemoveGroupMemberTarget({ groupId: grp.id, groupName: grp.name, membershipId: p.membershipId, displayName: p.displayName })}>
                              <CloseIcon size={12} />
                            </AntButton>
                          ) : null}
                        </span>
                      ))
                    )}
                  </div>

                  {canManageGroups && addableParticipants.length > 0 ? (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--cw-space-2)', alignItems: 'center' }}>
                      <Select
                        aria-label={`Add Project Team participant to ${grp.name}`}
                        value={pickedId}
                        onChange={(value: string) => setGroupPickerByGroup((prev) => ({ ...prev, [grp.id]: value }))
                        }
                        style={{ minWidth: 120 }}
                      >
                        {addableParticipants.map((p) => (
                          <Select.Option key={p.membershipId} value={p.membershipId}>
                            {p.displayName}
                          </Select.Option>
                        ))}
                      </Select>
                      <Button
                        variant="secondary"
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
        description="New people get Edit, unless you choose otherwise. Access they have already stays."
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
                <Select
                  id="cw-add-member-level"
                  value={addMemberDefaultLevel}
                  onChange={(value: string) => setAddMemberDefaultLevel(value as 'view' | 'edit' | 'full')
                  }
                  style={{ minWidth: 120 }}
                >
                  <Select.Option value="view">View</Select.Option>
                  <Select.Option value="edit">Edit (default)</Select.Option>
                  <Select.Option value="full">Full Access</Select.Option>
                </Select>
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
                    <Checkbox checked={checked} onChange={(e) => {
                          setSelectedMemberIds((prev) =>
                            e.target.checked
                              ? [...prev, mem.membershipId]
                              : prev.filter((id) => id !== mem.membershipId)
                          );
                        }} key={mem.membershipId} style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 'var(--cw-space-2)',
                        fontSize: '13px',
                        cursor: 'pointer'
                      }}><span>
                        {mem.displayName}
                        {mem.email ? ` (${mem.email})` : ''}
                      </span></Checkbox>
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
        description="Everyone in the Team gets the access you choose. People who join or leave the Team later get or lose it by themselves."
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
                <Select
                  id="cw-link-team-select"
                  value={selectedTeamId}
                  onChange={(value: string) => setSelectedTeamId(value)}
                  style={{ minWidth: 120 }}
                >
                  {data.availableOrgTeams.map((t) => (
                    <Select.Option key={t.teamId} value={t.teamId}>
                      {t.name} ({t.memberCount} {t.memberCount === 1 ? 'member' : 'members'})
                    </Select.Option>
                  ))}
                </Select>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                <label htmlFor="cw-link-team-level" style={{ fontSize: '13px', fontWeight: 500 }}>
                  Team Project access level
                </label>
                <Select
                  id="cw-link-team-level"
                  value={addTeamLevel}
                  onChange={(value: string) => setAddTeamLevel(value as 'view' | 'edit')}
                  style={{ minWidth: 120 }}
                >
                  <Select.Option value="view">View (default)</Select.Option>
                  <Select.Option value="edit">Edit</Select.Option>
                </Select>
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
        description="Choose what each person may do in this Project. What you set for a person counts more than what their Team gets, even when it is less. Admins and Owners always have full access."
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
                  <StatusPill tone="accent">Full Access ({row.orgRole === 'owner' ? 'Owner' : 'Admin'})</StatusPill>
                ) : (
                  <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                    <Select
                      aria-label={`Project access for ${row.displayName}`}
                      value={row.directGrantLevel ?? 'none'}
                      disabled={busy}
                      onChange={(value: string) => {
                        const val = value;
                        if (val === 'none') {
                          setRemoveDirectGrantTarget({ membershipId: row.membershipId, displayName: row.displayName });
                        } else {
                          void runAction(() =>
                            onSetDirectGrant(row.membershipId, val as 'view' | 'edit' | 'full')
                          );
                        }
                      }}
                      style={{ minWidth: 120 }}
                    >
                      <Select.Option value="none">{row.directGrantLevel ? 'Nothing for this person' : row.effectiveAccess === 'none' ? 'No access' : `${ACCESS_LABELS[row.effectiveAccess]}, through their Team`}</Select.Option>
                      <Select.Option value="view">View</Select.Option>
                      <Select.Option value="edit">Edit</Select.Option>
                      <Select.Option value="full">Full Access</Select.Option>
                    </Select>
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
        description="Groups sort the people of this Project. They change nobody's access."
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
                  <Checkbox checked={newGroupMemberIds.includes(p.membershipId)} onChange={(e) => {
                        setNewGroupMemberIds((prev) =>
                          e.target.checked
                            ? [...prev, p.membershipId]
                            : prev.filter((id) => id !== p.membershipId)
                        );
                      }} key={p.membershipId} style={{ display: 'flex', alignItems: 'center', gap: 'var(--cw-space-2)', fontSize: '13px' }}><span>{p.displayName}</span></Checkbox>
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
                  ? `${removeImpact.displayName} loses access to this Project.`
                  : `${removeImpact.displayName} keeps access to this Project through ${
                      [
                        removeImpact.remainingAccessSources.orgRoleInherent
                          ? 'being an Admin or Owner'
                          : null,
                        removeImpact.remainingAccessSources.directAccessLevel
                          ? `the ${ACCESS_LABELS[removeImpact.remainingAccessSources.directAccessLevel]} access set for them`
                          : null,
                        removeImpact.remainingAccessSources.activeLinkedTeams.length > 0
                          ? `their Teams: ${removeImpact.remainingAccessSources.activeLinkedTeams
                              .map((t) => `${t.name} (${ACCESS_LABELS[t.level]})`)
                              .join(', ')}`
                          : null
                      ]
                        .filter(Boolean)
                        .join('; ')
                    }.`,
                removeImpact.groupMembershipsToRemove.length > 0
                  ? `They also leave these Groups: ${removeImpact.groupMembershipsToRemove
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
        consequence="People who are in this Project only through this Team lose access to it and leave its Groups. People you added yourself keep their access."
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
        consequence="Only the Group goes. Its people stay in the Project and keep their access."
        confirmLabel="Delete Group"
        destructive
        onCancel={() => setDeleteGroupTarget(null)}
        onConfirm={() => {
          if (!deleteGroupTarget) return;
          return runAction(async () => {
            await onDeleteGroup(deleteGroupTarget.id);
            setDeleteGroupTarget(null);
          });
        }}
      />

      <ConfirmDialog
        open={Boolean(removeGroupMemberTarget)}
        title={removeGroupMemberTarget ? `Remove “${removeGroupMemberTarget.displayName}” from “${removeGroupMemberTarget.groupName}”?` : 'Remove from Group?'}
        consequence="This person will be removed from the Group. Their Project access will remain unchanged."
        confirmLabel="Confirm"
        destructive
        onCancel={() => setRemoveGroupMemberTarget(null)}
        onConfirm={() => {
          if (!removeGroupMemberTarget) return;
          return runAction(async () => {
            await onRemoveGroupMember(removeGroupMemberTarget.groupId, removeGroupMemberTarget.membershipId);
            setRemoveGroupMemberTarget(null);
          });
        }}
      />

      <ConfirmDialog
        open={Boolean(removeDirectGrantTarget)}
        title={removeDirectGrantTarget ? `Remove direct Project access for “${removeDirectGrantTarget.displayName}”?` : 'Remove Project access?'}
        consequence="Their explicit Project grant will be removed. If they have no linked Team access, they will lose access to this Project."
        confirmLabel="Confirm"
        destructive
        onCancel={() => setRemoveDirectGrantTarget(null)}
        onConfirm={() => {
          if (!removeDirectGrantTarget) return;
          return runAction(async () => {
            await onRemoveDirectGrant(removeDirectGrantTarget.membershipId);
            setRemoveDirectGrantTarget(null);
          });
        }}
      />
    </div>
  );
};
