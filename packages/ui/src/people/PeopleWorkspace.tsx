import { LoadingRows } from '../components/Loading';
import React, { useCallback, useEffect, useState } from 'react';
import { Button } from '../components/Button';
import { StatusPill, TextField } from '../components/InputsAndPills';
import { ConfirmDialog, Dialog } from '../components/Overlays';
import { SegmentedControl } from '../components/SegmentedControl';
import { ContextualState, StructuredFormWrapper, Tabs } from '../components/StructureAndForms';
import {
  ActiveMemberItem,
  FormerMemberItem,
  ManageInvitationItem,
  ManageMemberItem,
  MemberDetailsViewModel,
  OffboardingImpactSummaryView,
  OrgTeamDetailsViewModel,
  OrgTeamSummary,
  PeopleWorkspaceProps,
  TeamImpactSummaryView
} from './PeopleTypes';

function initialsFor(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0]![0] ?? ''}${parts[1]![0] ?? ''}`.toUpperCase();
  }
  return name.slice(0, 2).toUpperCase();
}

function getErrMessage(err: unknown): string {
  if (err instanceof Error && err.message) return err.message;
  return 'Request could not be completed. Please try again.';
}

export const PeopleWorkspace: React.FC<PeopleWorkspaceProps> = ({
  orgName,
  orgLifecycle,
  currentMembershipId,
  currentUserRole,
  isOffline,
  actions,
  onMyProfileUpdated
}) => {
  const isAdminOrOwner = currentUserRole === 'admin' || currentUserRole === 'owner';
  const isRestricted = orgLifecycle === 'restricted';

  const [mainTab, setMainTab] = useState<'members' | 'teams' | 'manage'>('members');
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [noticeBanner, setNoticeBanner] = useState<string | null>(null);

  // Active Members tab state
  const [memberSearch, setMemberSearch] = useState('');
  const [members, setMembers] = useState<ActiveMemberItem[]>([]);
  const [membersLoading, setMembersLoading] = useState(false);
  const [selectedMemberId, setSelectedMemberId] = useState<string | null>(null);
  const [memberDetails, setMemberDetails] = useState<MemberDetailsViewModel | null>(null);
  const [editingMember, setEditingMember] = useState(false);
  const [savingMember, setSavingMember] = useState(false);
  const [draftDisplayName, setDraftDisplayName] = useState('');
  const [draftDesignation, setDraftDesignation] = useState('');
  const [draftPhone, setDraftPhone] = useState('');
  const [draftExtension, setDraftExtension] = useState('');
  const [draftEmployeeId, setDraftEmployeeId] = useState('');

  // Manage Members tab state (Owner/Admin only)
  const [manageSubTab, setManageSubTab] = useState<'members' | 'invitations' | 'former'>('members');
  const [manageSearch, setManageSearch] = useState('');
  const [manageMembers, setManageMembers] = useState<ManageMemberItem[]>([]);
  const [manageInvites, setManageInvites] = useState<ManageInvitationItem[]>([]);
  const [formerMembers, setFormerMembers] = useState<FormerMemberItem[]>([]);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteEmail, setInviteEmail] = useState('');
  const [offboardTarget, setOffboardTarget] = useState<{
    member: ManageMemberItem;
    impact: OffboardingImpactSummaryView;
  } | null>(null);

  // Teams tab state
  const [teamsSearch, setTeamsSearch] = useState('');
  const [showArchivedTeams, setShowArchivedTeams] = useState(false);
  const [teams, setTeams] = useState<OrgTeamSummary[]>([]);
  const [selectedTeamId, setSelectedTeamId] = useState<string | null>(null);
  const [teamDetails, setTeamDetails] = useState<OrgTeamDetailsViewModel | null>(null);
  const [newTeamOpen, setNewTeamOpen] = useState(false);
  const [newTeamName, setNewTeamName] = useState('');
  const [renameTeamOpen, setRenameTeamOpen] = useState(false);
  const [renameTeamValue, setRenameTeamValue] = useState('');

  const [addMembersOpen, setAddMembersOpen] = useState(false);
  const [selectedAddMemberIds, setSelectedAddMemberIds] = useState<string[]>([]);
  const [addImpactPreview, setAddImpactPreview] = useState<TeamImpactSummaryView | null>(null);

  const [removeMemberTarget, setRemoveMemberTarget] = useState<{
    membershipId: string;
    displayName: string;
    impact: TeamImpactSummaryView;
  } | null>(null);
  const [retainProjectIds, setRetainProjectIds] = useState<string[]>([]);

  const [archiveTeamImpact, setArchiveTeamImpact] = useState<TeamImpactSummaryView | null>(null);

  const loadActiveMembers = useCallback(
    async (q?: string) => {
      setMembersLoading(true);
      try {
        const res = await actions.listActiveMembers(q);
        setMembers(res.members);
      } catch (err) {
        setErrorBanner(getErrMessage(err));
      } finally {
        setMembersLoading(false);
      }
    },
    [actions]
  );

  const loadMemberDetails = useCallback(
    async (membershipId: string) => {
      try {
        const detail = await actions.getMemberDetails(membershipId);
        setMemberDetails(detail);
        setEditingMember(false);
        setDraftDisplayName(detail.displayName);
        setDraftDesignation(detail.designation ?? '');
        setDraftPhone(detail.phone ?? '');
        setDraftExtension(detail.extension ?? '');
        setDraftEmployeeId(detail.employeeId ?? '');
      } catch (err) {
        setErrorBanner(getErrMessage(err));
      }
    },
    [actions]
  );

  const loadManageData = useCallback(
    async (q?: string) => {
      if (!isAdminOrOwner) return;
      try {
        const [mRes, iRes, fRes] = await Promise.all([
          actions.listManageMembers(q),
          actions.listManageInvitations(q),
          actions.listFormerMembers(q)
        ]);
        setManageMembers(mRes.members);
        setManageInvites(iRes.invitations);
        setFormerMembers(fRes.formerMembers);
      } catch (err) {
        setErrorBanner(getErrMessage(err));
      }
    },
    [actions, isAdminOrOwner]
  );

  const loadTeams = useCallback(
    async (archived: boolean, q?: string) => {
      try {
        const res = await actions.listTeams({ archived, q });
        setTeams(res.teams);
      } catch (err) {
        setErrorBanner(getErrMessage(err));
      }
    },
    [actions]
  );

  const loadTeamDetails = useCallback(
    async (teamId: string) => {
      try {
        const detail = await actions.getTeamDetails(teamId);
        setTeamDetails(detail);
      } catch (err) {
        setErrorBanner(getErrMessage(err));
      }
    },
    [actions]
  );

  useEffect(() => {
    if (mainTab === 'manage' && !isAdminOrOwner) {
      setMainTab('members');
    }
  }, [mainTab, isAdminOrOwner]);

  useEffect(() => {
    if (mainTab === 'members') {
      void loadActiveMembers(memberSearch);
    } else if (mainTab === 'teams') {
      void loadTeams(showArchivedTeams, teamsSearch);
    } else if (mainTab === 'manage' && isAdminOrOwner) {
      void loadManageData(manageSearch);
    }
  }, [
    mainTab,
    memberSearch,
    showArchivedTeams,
    teamsSearch,
    manageSearch,
    isAdminOrOwner,
    loadActiveMembers,
    loadTeams,
    loadManageData
  ]);

  useEffect(() => {
    if (selectedMemberId) {
      void loadMemberDetails(selectedMemberId);
    } else {
      setMemberDetails(null);
      setEditingMember(false);
    }
  }, [selectedMemberId, loadMemberDetails]);

  useEffect(() => {
    if (selectedTeamId) {
      void loadTeamDetails(selectedTeamId);
    } else {
      setTeamDetails(null);
    }
  }, [selectedTeamId, loadTeamDetails]);

  const handleSaveMemberDetails = async () => {
    if (!memberDetails || isOffline || isRestricted) return;
    setSavingMember(true);
    setErrorBanner(null);
    setNoticeBanner(null);
    try {
      const payload: Record<string, unknown> = {
        expectedProfileRevision: memberDetails.profileRevision,
        expectedMembershipRevision: memberDetails.membershipRevision
      };
      if (memberDetails.capabilities.canEditSelfFields) {
        payload.displayName = draftDisplayName.trim() || null;
        payload.designation = draftDesignation.trim() || null;
        payload.phone = draftPhone.trim() || null;
      }
      if (memberDetails.capabilities.canEditOrgManagedFields) {
        payload.extension = draftExtension.trim() || null;
        payload.employeeId = draftEmployeeId.trim() || null;
      }

      const updated = await actions.updateMemberProfile(memberDetails.membershipId, payload);
      setMemberDetails(updated);
      setEditingMember(false);
      setNoticeBanner('Member details saved.');
      if (updated.membershipId === currentMembershipId && onMyProfileUpdated) {
        onMyProfileUpdated(updated);
      }
      await loadActiveMembers(memberSearch);
    } catch (err) {
      // Preserve draft inputs for correction/retry per UX §14.1
      setErrorBanner(getErrMessage(err));
    } finally {
      setSavingMember(false);
    }
  };

  const handleInviteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteEmail.trim() || isOffline) return;
    setErrorBanner(null);
    setNoticeBanner(null);
    try {
      const res = await actions.inviteMember(inviteEmail.trim());
      setInviteEmail('');
      setInviteOpen(false);
      setNoticeBanner(
        res.alreadyPending
          ? `Invitation is already pending for ${res.invitedEmail}.`
          : `Invitation sent to ${res.invitedEmail}.`
      );
      await loadManageData(manageSearch);
    } catch (err) {
      setErrorBanner(getErrMessage(err));
    }
  };

  const handleCreateTeamSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTeamName.trim() || isOffline || isRestricted) return;
    setErrorBanner(null);
    setNoticeBanner(null);
    try {
      const created = await actions.createTeam(newTeamName.trim());
      setNewTeamName('');
      setNewTeamOpen(false);
      setShowArchivedTeams(false);
      await loadTeams(false, teamsSearch);
      setSelectedTeamId(created.teamId);
      setNoticeBanner(`Team "${created.name}" created.`);
    } catch (err) {
      setErrorBanner(getErrMessage(err));
    }
  };

  const handleRenameTeamSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!teamDetails || !renameTeamValue.trim() || isOffline || isRestricted) return;
    setErrorBanner(null);
    try {
      const renamed = await actions.renameTeam(
        teamDetails.teamId,
        renameTeamValue.trim(),
        teamDetails.rowRevision
      );
      setRenameTeamOpen(false);
      await loadTeams(showArchivedTeams, teamsSearch);
      await loadTeamDetails(renamed.teamId);
      setNoticeBanner(`Team renamed to "${renamed.name}".`);
    } catch (err) {
      setErrorBanner(getErrMessage(err));
    }
  };

  const openAddMembersPicker = async () => {
    if (!teamDetails || isOffline || isRestricted) return;
    setErrorBanner(null);
    try {
      const allActive = await actions.listActiveMembers();
      setMembers(allActive.members);
      setSelectedAddMemberIds([]);
      setAddImpactPreview(null);
      setAddMembersOpen(true);
    } catch (err) {
      setErrorBanner(getErrMessage(err));
    }
  };

  const toggleAddMemberSelection = async (membershipId: string) => {
    if (!teamDetails) return;
    const next = selectedAddMemberIds.includes(membershipId)
      ? selectedAddMemberIds.filter((id) => id !== membershipId)
      : [...selectedAddMemberIds, membershipId];
    setSelectedAddMemberIds(next);
    if (next.length > 0) {
      const impact = await actions
        .previewTeamImpact(teamDetails.teamId, { operation: 'add_members', membershipIds: next })
        .catch(() => null);
      setAddImpactPreview(impact);
    } else {
      setAddImpactPreview(null);
    }
  };

  const confirmAddTeamMembers = async () => {
    if (!teamDetails || selectedAddMemberIds.length === 0 || isOffline || isRestricted) return;
    setErrorBanner(null);
    try {
      await actions.addTeamMembers(teamDetails.teamId, selectedAddMemberIds);
      setAddMembersOpen(false);
      setSelectedAddMemberIds([]);
      setAddImpactPreview(null);
      await loadTeams(false, teamsSearch);
      await loadTeamDetails(teamDetails.teamId);
      setNoticeBanner('Members added to Team.');
    } catch (err) {
      setErrorBanner(getErrMessage(err));
    }
  };

  const requestRemoveTeamMember = async (membershipId: string, displayName: string) => {
    if (!teamDetails || isOffline || isRestricted) return;
    setErrorBanner(null);
    try {
      const impact = await actions.previewTeamImpact(teamDetails.teamId, {
        operation: 'remove_member',
        membershipIds: [membershipId]
      });
      setRetainProjectIds([]);
      setRemoveMemberTarget({ membershipId, displayName, impact });
    } catch (err) {
      setErrorBanner(getErrMessage(err));
    }
  };

  const confirmRemoveTeamMember = async () => {
    if (!teamDetails || !removeMemberTarget) return;
    setErrorBanner(null);
    try {
      await actions.removeTeamMember(
        teamDetails.teamId,
        removeMemberTarget.membershipId,
        retainProjectIds
      );
      setRemoveMemberTarget(null);
      setRetainProjectIds([]);
      await loadTeams(false, teamsSearch);
      await loadTeamDetails(teamDetails.teamId);
      setNoticeBanner('Member removed from Team.');
    } catch (err) {
      setErrorBanner(getErrMessage(err));
    }
  };

  const requestArchiveTeam = async () => {
    if (!teamDetails || isOffline || isRestricted) return;
    setErrorBanner(null);
    try {
      const impact = await actions.previewTeamImpact(teamDetails.teamId, {
        operation: 'archive_team'
      });
      setArchiveTeamImpact(impact);
    } catch (err) {
      setErrorBanner(getErrMessage(err));
    }
  };

  const confirmArchiveTeam = async () => {
    if (!teamDetails) return;
    setErrorBanner(null);
    try {
      await actions.archiveTeam(teamDetails.teamId);
      setArchiveTeamImpact(null);
      setSelectedTeamId(null);
      await loadTeams(showArchivedTeams, teamsSearch);
      setNoticeBanner(`Team "${teamDetails.name}" archived.`);
    } catch (err) {
      setErrorBanner(getErrMessage(err));
    }
  };

  const isMemberDirty =
    memberDetails !== null &&
    (draftDisplayName !== memberDetails.displayName ||
      draftDesignation !== (memberDetails.designation ?? '') ||
      draftPhone !== (memberDetails.phone ?? '') ||
      draftExtension !== (memberDetails.extension ?? '') ||
      draftEmployeeId !== (memberDetails.employeeId ?? ''));

  const currentTeamMemberIds = new Set(teamDetails?.members.map((m) => m.membershipId) ?? []);
  const eligibleAddMembers = members.filter((m) => !currentTeamMemberIds.has(m.membershipId));

  return (
    <section style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-4)' }}>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 'var(--cw-space-3)',
          flexWrap: 'wrap'
        }}
      >
        <div>
          <h1 style={{ margin: 0, fontSize: '20px' }}>People</h1>
          <p style={{ margin: '4px 0 0', fontSize: '13px', color: 'var(--cw-text-secondary)' }}>
            Internal {orgName} Members and Organisation Teams. External Contacts live in Contacts.
          </p>
        </div>

        {isAdminOrOwner ? (
          mainTab === 'manage' ? (
            <Button
              variant="secondary"
              data-testid="back-to-people-btn"
              onClick={() => setMainTab('members')}
            >
              ← Back to People
            </Button>
          ) : (
            <Button
              variant="secondary"
              data-testid="manage-members-btn"
              onClick={() => {
                setManageSubTab('members');
                setManageSearch('');
                setMainTab('manage');
              }}
            >
              Manage Members
            </Button>
          )
        ) : null}
      </div>

      {isOffline ? (
        <ContextualState
          kind="partial"
          title="Offline mode"
          message="Sensitive membership, Team, invitation, and role changes require an online connection."
        />
      ) : null}

      {isRestricted ? (
        <ContextualState
          kind="restricted"
          title="Organisation is in Restricted mode"
          message="Profile, Team, and role edits are read-only while commercial access is suspended. Sending and accepting invitations remain available."
        />
      ) : null}

      {errorBanner ? (
        <div
          role="alert"
          style={{
            padding: '10px 12px',
            borderRadius: 'var(--cw-radius-md)',
            background: 'var(--cw-status-danger-bg)',
            border: '1px solid var(--cw-status-danger-border)',
            color: 'var(--cw-status-danger-text)',
            fontSize: '13px'
          }}
        >
          {errorBanner}
        </div>
      ) : null}

      {noticeBanner ? (
        <div
          role="status"
          style={{
            padding: '10px 12px',
            borderRadius: 'var(--cw-radius-md)',
            background: 'var(--cw-status-success-bg)',
            border: '1px solid var(--cw-status-success-border)',
            color: 'var(--cw-status-success-text)',
            fontSize: '13px'
          }}
        >
          {noticeBanner}
        </div>
      ) : null}

      {mainTab !== 'manage' ? (
        <Tabs
          ariaLabel="People sections"
          items={[
            { id: 'members', label: 'Members' },
            { id: 'teams', label: 'Teams' }
          ]}
          activeId={mainTab}
          onSelect={(id) => {
            setErrorBanner(null);
            setMainTab(id as 'members' | 'teams');
          }}
        />
      ) : null}

      {mainTab === 'members' ? (
        <div style={{ display: 'grid', gridTemplateColumns: selectedMemberId ? '1fr 1.2fr' : '1fr', gap: 'var(--cw-space-4)' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-3)' }}>
            <TextField
              label="Search Members"
              placeholder="Search by name or designation"
              value={memberSearch}
              onChange={(e) => setMemberSearch(e.target.value)}
            />
            {membersLoading && members.length === 0 ? (
              <LoadingRows label="Loading Members" rowHeight={44} />
            ) : members.length === 0 ? (
              <ContextualState
                kind="empty"
                title="No active Members match"
                message="Try clearing your search filter or invite team members from Manage Members."
              />
            ) : (
              <div
                style={{
                  border: '1px solid var(--cw-border-subtle)',
                  borderRadius: 'var(--cw-radius-lg)',
                  background: 'var(--cw-bg-surface)',
                  overflow: 'hidden'
                }}
              >
                {members.map((m) => {
                  const selected = m.membershipId === selectedMemberId;
                  return (
                    <button
                      key={m.membershipId}
                      type="button"
                      data-testid={`member-row-${m.membershipId}`}
                      onClick={() => setSelectedMemberId(m.membershipId)}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 'var(--cw-space-3)',
                        width: '100%',
                        padding: '10px 14px',
                        border: 'none',
                        borderBottom: '1px solid var(--cw-border-subtle)',
                        background: selected ? 'var(--cw-bg-active-soft)' : 'transparent',
                        color: 'var(--cw-text-primary)',
                        textAlign: 'left',
                        font: 'inherit',
                        cursor: 'pointer'
                      }}
                    >
                      <span
                        aria-hidden="true"
                        style={{
                          width: '30px',
                          height: '30px',
                          borderRadius: 'var(--cw-radius-pill)',
                          background: 'var(--cw-bg-subtle)',
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontSize: '12px',
                          fontWeight: 600,
                          flexShrink: 0
                        }}
                      >
                        {initialsFor(m.displayName)}
                      </span>
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div style={{ fontWeight: 500, fontSize: '14px' }}>{m.displayName}</div>
                        {m.designation ? (
                          <div style={{ fontSize: '12px', color: 'var(--cw-text-secondary)' }}>
                            {m.designation}
                          </div>
                        ) : null}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {memberDetails ? (
            <div data-testid="member-details-panel">
              <StructuredFormWrapper
                title="Member Details"
                editing={editingMember}
                dirty={isMemberDirty}
                saving={savingMember}
                canEdit={
                  !isOffline &&
                  !isRestricted &&
                  (memberDetails.capabilities.canEditSelfFields ||
                    memberDetails.capabilities.canEditOrgManagedFields)
                }
                onStartEdit={() => {
                  if (
                    (!memberDetails.capabilities.canEditSelfFields &&
                      !memberDetails.capabilities.canEditOrgManagedFields) ||
                    isOffline ||
                    isRestricted
                  ) {
                    return;
                  }
                  setDraftDisplayName(memberDetails.displayName);
                  setDraftDesignation(memberDetails.designation ?? '');
                  setDraftPhone(memberDetails.phone ?? '');
                  setDraftExtension(memberDetails.extension ?? '');
                  setDraftEmployeeId(memberDetails.employeeId ?? '');
                  setEditingMember(true);
                }}
                onSave={() => void handleSaveMemberDetails()}
                onCancel={() => {
                  setDraftDisplayName(memberDetails.displayName);
                  setDraftDesignation(memberDetails.designation ?? '');
                  setDraftPhone(memberDetails.phone ?? '');
                  setDraftExtension(memberDetails.extension ?? '');
                  setDraftEmployeeId(memberDetails.employeeId ?? '');
                  setEditingMember(false);
                }}
              >
                {editingMember ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-3)' }}>
                    {memberDetails.capabilities.canEditSelfFields ? (
                      <>
                        <TextField
                          label="Name"
                          value={draftDisplayName}
                          onChange={(e) => setDraftDisplayName(e.target.value)}
                        />
                        <TextField
                          label="Designation"
                          value={draftDesignation}
                          onChange={(e) => setDraftDesignation(e.target.value)}
                        />
                        <TextField
                          label="Phone"
                          value={draftPhone}
                          onChange={(e) => setDraftPhone(e.target.value)}
                        />
                      </>
                    ) : null}
                    <div style={{ fontSize: '13px', color: 'var(--cw-text-secondary)' }}>
                      <strong>Email:</strong> {memberDetails.canonicalEmail} (account holder only; changed in Profile → Account & Security)
                    </div>
                    {memberDetails.capabilities.canEditOrgManagedFields ? (
                      <>
                        <TextField
                          label="Extension"
                          value={draftExtension}
                          onChange={(e) => setDraftExtension(e.target.value)}
                        />
                        <TextField
                          label="Employee ID"
                          value={draftEmployeeId}
                          onChange={(e) => setDraftEmployeeId(e.target.value)}
                        />
                      </>
                    ) : null}
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-2)', fontSize: '14px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <strong style={{ fontSize: '16px' }}>{memberDetails.displayName}</strong>
                      <Button variant="ghost" size="sm" onClick={() => setSelectedMemberId(null)}>
                        Close
                      </Button>
                    </div>
                    <div>
                      <strong>Email:</strong> {memberDetails.canonicalEmail}
                    </div>
                    {memberDetails.designation ? (
                      <div>
                        <strong>Designation:</strong> {memberDetails.designation}
                      </div>
                    ) : null}
                    {memberDetails.phone ? (
                      <div>
                        <strong>Phone:</strong> {memberDetails.phone}
                      </div>
                    ) : null}
                    {memberDetails.extension ? (
                      <div>
                        <strong>Extension:</strong> {memberDetails.extension}
                      </div>
                    ) : null}
                    {memberDetails.employeeId ? (
                      <div>
                        <strong>Employee ID:</strong> {memberDetails.employeeId}
                      </div>
                    ) : null}
                    <div>
                      <strong>Teams:</strong>{' '}
                      {memberDetails.teams.length > 0
                        ? memberDetails.teams.map((t) => t.name).join(', ')
                        : 'None'}
                    </div>
                    {!memberDetails.capabilities.canEditSelfFields &&
                    !memberDetails.capabilities.canEditOrgManagedFields ? (
                      <p style={{ margin: '4px 0 0', fontSize: '12px', color: 'var(--cw-text-muted)' }}>
                        Read-only view. Only this Member or an Organisation Admin/Owner can update permitted fields when online and active.
                      </p>
                    ) : null}
                  </div>
                )}
              </StructuredFormWrapper>
            </div>
          ) : null}
        </div>
      ) : null}

      {mainTab === 'manage' && isAdminOrOwner ? (
        <section data-testid="manage-members-panel" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-4)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 'var(--cw-space-3)' }}>
            <Tabs
              ariaLabel="Manage Members sections"
              items={[
                { id: 'members', label: 'Members' },
                { id: 'invitations', label: 'Invitations' },
                { id: 'former', label: 'Former Members' }
              ]}
              activeId={manageSubTab}
              onSelect={(id) => setManageSubTab(id as 'members' | 'invitations' | 'former')}
            />
            <Button
              variant="primary"
              data-testid="open-invite-member-btn"
              disabled={isOffline}
              onClick={() => {
                setInviteEmail('');
                setInviteOpen(true);
              }}
            >
              Invite Member
            </Button>
          </div>

          <TextField
            label="Filter"
            placeholder="Search by name or email"
            value={manageSearch}
            onChange={(e) => setManageSearch(e.target.value)}
          />

          {manageSubTab === 'members' ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-2)' }}>
              {manageMembers.map((m) => (
                <div
                  key={m.membershipId}
                  data-testid={`manage-member-row-${m.membershipId}`}
                  style={{
                    border: '1px solid var(--cw-border-subtle)',
                    borderRadius: 'var(--cw-radius-md)',
                    padding: '10px 14px',
                    background: 'var(--cw-bg-surface)',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 'var(--cw-space-3)',
                    flexWrap: 'wrap'
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 500, fontSize: '14px' }}>{m.displayName}</div>
                    <div style={{ fontSize: '12px', color: 'var(--cw-text-secondary)' }}>
                      {m.canonicalEmail}
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--cw-space-2)', flexWrap: 'wrap' }}>
                    <StatusPill tone={m.role === 'owner' ? 'accent' : m.role === 'admin' ? 'success' : 'neutral'}>
                      {m.isPrimaryOwner
                        ? 'Primary Owner'
                        : m.role === 'owner'
                          ? 'Owner'
                          : m.role === 'admin'
                            ? 'Admin'
                            : 'Member'}
                    </StatusPill>
                    {m.role === 'owner' ? (
                      <span style={{ fontSize: '12px', color: 'var(--cw-text-muted)' }}>
                        Managed in Organisation Management
                      </span>
                    ) : (
                      <>
                        <Button
                          size="sm"
                          variant="secondary"
                          disabled={isOffline || isRestricted}
                          onClick={() => {
                            const nextRole = m.role === 'member' ? 'admin' : 'member';
                            void actions
                              .changeMemberRole(m.membershipId, nextRole)
                              .then(() => {
                                setNoticeBanner(`${m.displayName} is now ${nextRole}.`);
                                return loadManageData(manageSearch);
                              })
                              .catch((err) => setErrorBanner(getErrMessage(err)));
                          }}
                        >
                          {m.role === 'member' ? 'Promote to Admin' : 'Demote to Member'}
                        </Button>
                        {m.membershipId !== currentMembershipId ? (
                          <Button
                            size="sm"
                            variant="danger"
                            disabled={isOffline || isRestricted}
                            onClick={() => {
                              void actions
                                .previewOffboarding(m.membershipId)
                                .then((impact) => setOffboardTarget({ member: m, impact }))
                                .catch((err) => setErrorBanner(getErrMessage(err)));
                            }}
                          >
                            Remove from Organisation
                          </Button>
                        ) : null}
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          ) : manageSubTab === 'invitations' ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-2)' }}>
              <p style={{ margin: 0, fontSize: '12px', color: 'var(--cw-text-secondary)' }}>
                Pending invitees join as Member once verified and do not consume paid seats until accepted.
              </p>
              {manageInvites.length === 0 ? (
                <ContextualState
                  kind="empty"
                  title="No pending invitations"
                  message="Use Invite Member to send a Member invitation by email."
                />
              ) : (
                manageInvites.map((inv) => (
                  <div
                    key={inv.id}
                    data-testid={`manage-invite-row-${inv.id}`}
                    style={{
                      border: '1px solid var(--cw-border-subtle)',
                      borderRadius: 'var(--cw-radius-md)',
                      padding: '10px 14px',
                      background: 'var(--cw-bg-surface)',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 'var(--cw-space-3)',
                      flexWrap: 'wrap'
                    }}
                  >
                    <div>
                      <div style={{ fontWeight: 500, fontSize: '14px' }}>{inv.invitedEmail}</div>
                      <div style={{ fontSize: '12px', color: 'var(--cw-text-secondary)' }}>
                        Sent {inv.resendCount + 1} time(s) · Expires {new Date(inv.expiresAt).toLocaleDateString()}
                      </div>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--cw-space-2)' }}>
                      <StatusPill tone={inv.state === 'expired' ? 'warning' : 'neutral'}>
                        {inv.state === 'expired' ? 'Expired' : 'Pending'}
                      </StatusPill>
                      <Button
                        size="sm"
                        variant="secondary"
                        disabled={isOffline}
                        onClick={() => {
                          void actions
                            .resendInvitation(inv.id)
                            .then(() => {
                              setNoticeBanner(`Resent invitation to ${inv.invitedEmail}.`);
                              return loadManageData(manageSearch);
                            })
                            .catch((err) => setErrorBanner(getErrMessage(err)));
                        }}
                      >
                        Resend
                      </Button>
                      <Button
                        size="sm"
                        variant="danger"
                        disabled={isOffline}
                        onClick={() => {
                          void actions
                            .cancelInvitation(inv.id)
                            .then(() => {
                              setNoticeBanner(`Cancelled invitation for ${inv.invitedEmail}.`);
                              return loadManageData(manageSearch);
                            })
                            .catch((err) => setErrorBanner(getErrMessage(err)));
                        }}
                      >
                        Cancel
                      </Button>
                    </div>
                  </div>
                ))
              )}
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-2)' }}>
              {formerMembers.length === 0 ? (
                <ContextualState
                  kind="empty"
                  title="No Former Members"
                  message="Former Members remain visible here for administrative provenance and reinvitation."
                />
              ) : (
                formerMembers.map((fm) => (
                  <div
                    key={fm.membershipId}
                    data-testid={`former-member-row-${fm.membershipId}`}
                    style={{
                      border: '1px solid var(--cw-border-subtle)',
                      borderRadius: 'var(--cw-radius-md)',
                      padding: '10px 14px',
                      background: 'var(--cw-bg-surface)',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 'var(--cw-space-3)',
                      flexWrap: 'wrap'
                    }}
                  >
                    <div>
                      <div style={{ fontWeight: 500, fontSize: '14px' }}>{fm.displayName}</div>
                      <div style={{ fontSize: '12px', color: 'var(--cw-text-secondary)' }}>
                        {fm.canonicalEmail}
                        {fm.employeeId ? ` · Employee ID: ${fm.employeeId}` : ''}
                      </div>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--cw-space-2)' }}>
                      {fm.hasPendingReinvite ? (
                        <StatusPill tone="warning">Reinvite pending</StatusPill>
                      ) : (
                        <Button
                          size="sm"
                          variant="secondary"
                          disabled={isOffline}
                          onClick={() => {
                            void actions
                              .reinviteFormerMember(fm.membershipId)
                              .then(() => {
                                setNoticeBanner(
                                  `Reinvitation sent to ${fm.canonicalEmail}. Rejoining returns as Member without restoring prior Teams or Project grants.`
                                );
                                return loadManageData(manageSearch);
                              })
                              .catch((err) => setErrorBanner(getErrMessage(err)));
                          }}
                        >
                          Reinvite
                        </Button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </section>
      ) : null}

      {mainTab === 'teams' ? (
        <section style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-4)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 'var(--cw-space-3)', flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', gap: 'var(--cw-space-2)', alignItems: 'center', flex: 1 }}>
              <div style={{ flex: 1, maxWidth: '340px' }}>
                <TextField
                  label="Search Teams"
                  placeholder="Filter Teams by name"
                  value={teamsSearch}
                  onChange={(e) => setTeamsSearch(e.target.value)}
                />
              </div>
              <SegmentedControl
                mode="group"
                size="sm"
                ariaLabel="Teams lifecycle filter"
                value={showArchivedTeams ? 'archived' : 'active'}
                onChange={(next) => {
                  setSelectedTeamId(null);
                  setShowArchivedTeams(next === 'archived');
                }}
                options={[
                  { id: 'active', label: 'Active' },
                  { id: 'archived', label: 'Archived', testId: 'toggle-archived-teams-btn' }
                ]}
              />
            </div>
            {isAdminOrOwner ? (
              <Button
                variant="primary"
                data-testid="new-team-btn"
                disabled={isOffline || isRestricted}
                onClick={() => {
                  setNewTeamName('');
                  setNewTeamOpen(true);
                }}
              >
                + New Team
              </Button>
            ) : null}
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: selectedTeamId ? '1fr 1.3fr' : '1fr', gap: 'var(--cw-space-4)' }}>
            {teams.length === 0 ? (
              <ContextualState
                kind="empty"
                title={showArchivedTeams ? 'No archived Teams' : 'No Organisation Teams yet'}
                message={
                  showArchivedTeams
                    ? 'Archived Organisation Teams stay preserved here without auto-reactivating former Project links on Restore.'
                    : 'Create reusable Teams such as Architecture or Interiors to link live across Projects.'
                }
              />
            ) : (
              <div
                style={{
                  border: '1px solid var(--cw-border-subtle)',
                  borderRadius: 'var(--cw-radius-lg)',
                  background: 'var(--cw-bg-surface)',
                  overflow: 'hidden'
                }}
              >
                {teams.map((t) => {
                  const selected = t.teamId === selectedTeamId;
                  return (
                    <div
                      key={t.teamId}
                      data-testid={`team-row-${t.teamId}`}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        padding: '10px 14px',
                        borderBottom: '1px solid var(--cw-border-subtle)',
                        background: selected ? 'var(--cw-bg-active-soft)' : 'transparent'
                      }}
                    >
                      <button
                        type="button"
                        onClick={() => setSelectedTeamId(t.teamId)}
                        style={{
                          flex: 1,
                          border: 'none',
                          background: 'transparent',
                          textAlign: 'left',
                          font: 'inherit',
                          color: 'var(--cw-text-primary)',
                          cursor: 'pointer',
                          padding: 0
                        }}
                      >
                        <div style={{ fontWeight: 500, fontSize: '14px' }}>{t.name}</div>
                        <div style={{ fontSize: '12px', color: 'var(--cw-text-secondary)' }}>
                          {t.activeMemberCount} Member{t.activeMemberCount === 1 ? '' : 's'}
                        </div>
                      </button>
                      {showArchivedTeams && isAdminOrOwner ? (
                        <Button
                          size="sm"
                          variant="secondary"
                          disabled={isOffline || isRestricted}
                          onClick={() => {
                            void actions
                              .restoreTeam(t.teamId)
                              .then(() => {
                                setNoticeBanner(
                                  `Restored "${t.name}". Previous Project links and Task/Schedule assignments stay inactive until deliberately relinked.`
                                );
                                return loadTeams(true, teamsSearch);
                              })
                              .catch((err) => setErrorBanner(getErrMessage(err)));
                          }}
                        >
                          Restore
                        </Button>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            )}

            {teamDetails ? (
              <section
                data-testid="team-details-panel"
                style={{
                  border: '1px solid var(--cw-border-subtle)',
                  borderRadius: 'var(--cw-radius-lg)',
                  background: 'var(--cw-bg-surface)',
                  padding: 'var(--cw-space-5)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 'var(--cw-space-4)'
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 'var(--cw-space-2)', flexWrap: 'wrap' }}>
                  <div>
                    <h2 style={{ margin: 0, fontSize: '16px' }}>{teamDetails.name}</h2>
                    {teamDetails.archivedAt ? <StatusPill tone="warning">Archived</StatusPill> : null}
                  </div>
                  <div style={{ display: 'flex', gap: 'var(--cw-space-2)', flexWrap: 'wrap' }}>
                    {isAdminOrOwner && !teamDetails.archivedAt ? (
                      <>
                        <Button
                          size="sm"
                          variant="secondary"
                          disabled={isOffline || isRestricted}
                          onClick={() => {
                            setRenameTeamValue(teamDetails.name);
                            setRenameTeamOpen(true);
                          }}
                        >
                          Rename
                        </Button>
                        <Button
                          size="sm"
                          variant="primary"
                          data-testid="team-add-members-btn"
                          disabled={isOffline || isRestricted}
                          onClick={() => void openAddMembersPicker()}
                        >
                          + Add Members
                        </Button>
                        <Button
                          size="sm"
                          variant="danger"
                          data-testid="archive-team-btn"
                          disabled={isOffline || isRestricted}
                          onClick={() => void requestArchiveTeam()}
                        >
                          Archive Team
                        </Button>
                      </>
                    ) : null}
                    <Button size="sm" variant="ghost" onClick={() => setSelectedTeamId(null)}>
                      Close
                    </Button>
                  </div>
                </div>

                <div>
                  <strong style={{ fontSize: '13px' }}>Members ({teamDetails.members.length})</strong>
                  {teamDetails.members.length === 0 ? (
                    <p style={{ margin: '6px 0 0', fontSize: '13px', color: 'var(--cw-text-secondary)' }}>
                      Zero Members. Active Members can be added now or later.
                    </p>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginTop: 'var(--cw-space-2)' }}>
                      {teamDetails.members.map((tm) => (
                        <div
                          key={tm.membershipId}
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            padding: '6px 10px',
                            border: '1px solid var(--cw-border-subtle)',
                            borderRadius: 'var(--cw-radius-sm)'
                          }}
                        >
                          <div style={{ fontSize: '13px' }}>
                            <strong>{tm.displayName}</strong>
                            {tm.designation ? ` · ${tm.designation}` : ''}
                          </div>
                          {isAdminOrOwner && !teamDetails.archivedAt ? (
                            <Button
                              size="sm"
                              variant="ghost"
                              disabled={isOffline || isRestricted}
                              onClick={() => void requestRemoveTeamMember(tm.membershipId, tm.displayName)}
                            >
                              Remove
                            </Button>
                          ) : null}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {teamDetails.linkedProjects.length > 0 ? (
                  <div>
                    <strong style={{ fontSize: '13px' }}>Linked Projects</strong>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', marginTop: '6px', fontSize: '13px' }}>
                      {teamDetails.linkedProjects.map((lp) => (
                        <div key={lp.projectId}>
                          {lp.projectName} · <span>{lp.level === 'edit' ? 'Edit' : 'View'}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : null}
              </section>
            ) : null}
          </div>
        </section>
      ) : null}

      {/* Email-only Invite Member Dialog */}
      <Dialog
        open={inviteOpen}
        title="Invite Member"
        description="Invitees join as Member once verified. No Teams or Projects are assigned before acceptance."
        onClose={() => setInviteOpen(false)}
      >
        <form onSubmit={(e) => void handleInviteSubmit(e)} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-3)' }}>
          <TextField
            label="Work or Studio Email"
            type="email"
            required
            value={inviteEmail}
            onChange={(e) => setInviteEmail(e.target.value)}
            placeholder="teammate@studio.example"
          />
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 'var(--cw-space-2)' }}>
            <Button variant="secondary" onClick={() => setInviteOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" data-testid="confirm-send-invite">
              Send Invitation
            </Button>
          </div>
        </form>
      </Dialog>

      {/* Impact-aware Remove from Organisation Confirm */}
      <ConfirmDialog
        open={offboardTarget !== null}
        title={`Remove ${offboardTarget?.member.displayName ?? ''} from ${orgName}?`}
        consequence={
          offboardTarget
            ? `Ends active Organisation & Project access without deleting their Creative Work OS account or shared work. Impact: ${offboardTarget.impact.affectedProjectCount} Project path(s), ${offboardTarget.impact.unassignedTaskCount} sole-assignee Task(s) becoming Unassigned (${offboardTarget.impact.preservedMultiAssigneeTaskCount} multi-assignee/Team Task(s) preserved), and ${offboardTarget.impact.flaggedFutureScheduleCount} future Schedule item(s) flagged for manual review.`
            : ''
        }
        confirmLabel="Remove from Organisation"
        destructive
        onCancel={() => setOffboardTarget(null)}
        onConfirm={() => {
          if (!offboardTarget) return;
          const targetId = offboardTarget.member.membershipId;
          setOffboardTarget(null);
          void actions
            .offboardMember(targetId)
            .then(() => {
              setNoticeBanner('Member removed from Organisation; historical attribution preserved.');
              return loadManageData(manageSearch);
            })
            .catch((err) => setErrorBanner(getErrMessage(err)));
        }}
      />

      {/* Name-only New Team Dialog */}
      <Dialog
        open={newTeamOpen}
        title="New Team"
        description="Only Team Name is required; zero Members is valid."
        onClose={() => setNewTeamOpen(false)}
      >
        <form onSubmit={(e) => void handleCreateTeamSubmit(e)} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-3)' }}>
          <TextField
            label="Team Name"
            required
            value={newTeamName}
            onChange={(e) => setNewTeamName(e.target.value)}
            placeholder="Architecture"
          />
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 'var(--cw-space-2)' }}>
            <Button variant="secondary" onClick={() => setNewTeamOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" data-testid="confirm-create-team">
              Create Team
            </Button>
          </div>
        </form>
      </Dialog>

      {/* Rename Team Dialog */}
      <Dialog
        open={renameTeamOpen}
        title="Rename Team"
        description="Renaming updates display across People and linked Projects without breaking Project links or history."
        onClose={() => setRenameTeamOpen(false)}
      >
        <form onSubmit={(e) => void handleRenameTeamSubmit(e)} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-3)' }}>
          <TextField
            label="Team Name"
            required
            value={renameTeamValue}
            onChange={(e) => setRenameTeamValue(e.target.value)}
          />
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 'var(--cw-space-2)' }}>
            <Button variant="secondary" onClick={() => setRenameTeamOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary">
              Save
            </Button>
          </div>
        </form>
      </Dialog>

      {/* Multi-select Add Members Dialog */}
      <Dialog
        open={addMembersOpen}
        title={`Add Members to ${teamDetails?.name ?? ''}`}
        description="Select one or more active Organisation Members. Pending invitees and Former Members cannot be added."
        onClose={() => setAddMembersOpen(false)}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', maxHeight: '280px', overflowY: 'auto' }}>
          {eligibleAddMembers.length === 0 ? (
            <p style={{ margin: 0, fontSize: '13px', color: 'var(--cw-text-secondary)' }}>
              All active Organisation Members are already in this Team.
            </p>
          ) : (
            eligibleAddMembers.map((m) => (
              <label key={m.membershipId} style={{ display: 'flex', alignItems: 'center', gap: 'var(--cw-space-2)', fontSize: '13px', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={selectedAddMemberIds.includes(m.membershipId)}
                  onChange={() => void toggleAddMemberSelection(m.membershipId)}
                />
                <span>
                  <strong>{m.displayName}</strong>
                  {m.designation ? ` · ${m.designation}` : ''}
                </span>
              </label>
            ))
          )}
        </div>
        {addImpactPreview && addImpactPreview.affectedProjectCount > 0 ? (
          <div
            style={{
              padding: '8px 10px',
              borderRadius: 'var(--cw-radius-sm)',
              background: 'var(--cw-status-neutral-bg)',
              fontSize: '12px'
            }}
          >
            {addImpactPreview.summaryText}
          </div>
        ) : null}
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 'var(--cw-space-2)' }}>
          <Button variant="secondary" onClick={() => setAddMembersOpen(false)}>
            Cancel
          </Button>
          <Button
            variant="primary"
            disabled={selectedAddMemberIds.length === 0}
            onClick={() => void confirmAddTeamMembers()}
          >
            Add Selected ({selectedAddMemberIds.length})
          </Button>
        </div>
      </Dialog>

      {/* Consolidated Team Member Removal Impact & Retention Dialog */}
      <Dialog
        open={removeMemberTarget !== null}
        title={`Remove ${removeMemberTarget?.displayName ?? ''} from ${teamDetails?.name ?? ''}?`}
        description={removeMemberTarget?.impact.summaryText}
        onClose={() => setRemoveMemberTarget(null)}
      >
        {removeMemberTarget && removeMemberTarget.impact.accessChanges.length > 0 ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-2)', fontSize: '13px' }}>
            {removeMemberTarget.impact.accessChanges.map((delta) => (
              <div
                key={`${delta.projectId}:${delta.membershipId}`}
                style={{
                  border: '1px solid var(--cw-border-subtle)',
                  borderRadius: 'var(--cw-radius-sm)',
                  padding: '8px 10px'
                }}
              >
                <div>
                  <strong>{delta.projectName ?? 'Linked Project'}</strong>: {delta.beforeLevel} → {delta.afterLevel}
                </div>
                <div style={{ fontSize: '12px', color: 'var(--cw-text-secondary)' }}>
                  {delta.preservedReason}
                </div>
                {delta.canRetainAsIndividualWithFullAccess ? (
                  <label style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '6px', fontSize: '12px', cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={retainProjectIds.includes(delta.projectId)}
                      onChange={(e) => {
                        setRetainProjectIds((prev) =>
                          e.target.checked
                            ? [...prev, delta.projectId]
                            : prev.filter((id) => id !== delta.projectId)
                        );
                      }}
                    />
                    <span>Retain individually as Project Team Member (Full Access action)</span>
                  </label>
                ) : null}
              </div>
            ))}
          </div>
        ) : null}
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 'var(--cw-space-2)' }}>
          <Button variant="secondary" onClick={() => setRemoveMemberTarget(null)}>
            Cancel
          </Button>
          <Button variant="danger" onClick={() => void confirmRemoveTeamMember()}>
            Confirm Remove
          </Button>
        </div>
      </Dialog>

      {/* Consolidated Archive Team Confirm */}
      <ConfirmDialog
        open={archiveTeamImpact !== null}
        title={`Archive Team "${teamDetails?.name ?? ''}"?`}
        consequence={
          archiveTeamImpact
            ? `${archiveTeamImpact.summaryText} Restoring later makes the Team available again without automatically reinstating prior Project links, Tasks, or Schedule assignments.`
            : ''
        }
        confirmLabel="Archive Team"
        destructive
        onCancel={() => setArchiveTeamImpact(null)}
        onConfirm={() => void confirmArchiveTeam()}
      />
    </section>
  );
};
