import { LearnMore } from '../components/LearnMore';
import { LoadingRows } from '../components/Loading';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Button } from '../components/Button';
import { formatDate } from '../components/dateTime';
import { StatusPill, TextField } from '../components/InputsAndPills';
import { Avatar, ChatMark } from '../chat/ChatParts';
import { Reach } from '../contacts/ContactsWorkspace';
import { PageHead } from '../components/PageHead';
import { useProvideHeaderSearch } from '../shell/headerSearch';
import { ConfirmDialog, ContextMenu, Dialog, isEditableContextTarget, PopoverMenu, triggerUniversalRefresh } from '../components/Overlays';
import { SidePanel } from '../components/SidePanel';
import { showToast } from '../components/Toast';
import { useRemembered } from '../components/useRemembered';
import { ChatIcon } from '../components/Icons';
import { useRowKeys } from '../components/useRowKeys';
import { SegmentedControl } from '../components/SegmentedControl';
import { ContextualState, Facts, StructuredFormWrapper, Tabs } from '../components/StructureAndForms';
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
import { BILLING_BAND_NAMES, evaluateBillingBand } from '@cwos/domain';
import { Button as AntButton, Checkbox, Select } from 'antd';

const roleName = (m: { role: string; isPrimaryOwner: boolean }) => (m.isPrimaryOwner ? 'Primary Owner' : m.role === 'owner' ? 'Owner' : m.role === 'admin' ? 'Admin' : 'Member');
const count = (n: number, noun: string) => `${n} ${noun}${n === 1 ? '' : 's'}`;
const LEVEL: Record<string, string> = { none: 'no access', view: 'View', edit: 'Edit', full: 'Full Access' };
const INVITATION_STATE = { pending: 'Waiting', expired: 'Expired', accepted: 'Accepted', cancelled: 'Revoked' };
const DELIVERY_STATUS: Record<string, string> = {
  queued: 'Email queued', sent: 'Accepted by email provider', delivered: 'Delivered to mail server',
  deferred: 'Delivery delayed', bounced: 'Email bounced', complained: 'Spam complaint received',
  rejected: 'Email rejected', failed: 'Email failed', recorded_boundary: 'Email recorded locally',
  not_requested: 'No email requested', skipped: 'Email skipped'
};
const deliveryFailed = (status?: string) => ['failed', 'rejected', 'bounced'].includes(status ?? '');
const Problem: React.FC<{ text: string | null }> = ({ text }) => (text ? <p role="alert" className="cw-error-text" style={{ margin: 0 }}>{text}</p> : null);

function getErrMessage(err: unknown): string {
  if (err instanceof Error && err.message) return err.message;
  return 'Request could not be completed. Please try again.';
}

const noEmailWords = (email: string) => `${email} is invited, but no email was sent. Use Copy Invitation Link to share it directly.`;

export const PeopleWorkspace: React.FC<PeopleWorkspaceProps> = ({
  orgName,
  orgLifecycle,
  currentMembershipId,
  currentUserRole,
  isOffline,
  list,
  openId,
  onOpen,
  onMessage,
  actions,
  onMyProfileUpdated
}) => {
  const isAdminOrOwner = currentUserRole === 'admin' || currentUserRole === 'owner';
  const isRestricted = orgLifecycle === 'restricted';

  const memberKeys = useRowKeys();
  const mainTab = list;
  const setMainTab = (tab: 'members' | 'teams' | 'manage') => onOpen(tab, null);
  // The address says which person or Team is open.
  const selectedMemberId = mainTab === 'members' ? openId : null;
  const selectedTeamId = mainTab === 'teams' ? openId : null;
  const setSelectedMemberId = (id: string | null) => onOpen('members', id);
  const setSelectedTeamId = (id: string | null) => onOpen('teams', id);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  // Active Members tab state
  const [memberSearch, setMemberSearch] = useRemembered('people:search', '');
  const [members, setMembers] = useState<ActiveMemberItem[]>([]);
  const [membersLoading, setMembersLoading] = useState(false);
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
  const [invitationFilter, setInvitationFilter] = useState('all');
  const [manageSearch, setManageSearch] = useState('');
  const [manageMembers, setManageMembers] = useState<ManageMemberItem[]>([]);
  const [manageInvites, setManageInvites] = useState<ManageInvitationItem[]>([]);
  const visibleInvites = manageInvites.filter((invite) => invitationFilter === 'all' ||
    invite.state === invitationFilter || (invitationFilter === 'failed' && deliveryFailed(invite.deliveryStatus)));
  const [formerMembers, setFormerMembers] = useState<FormerMemberItem[]>([]);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [linkToShare, setLinkToShare] = useState<string | null>(null);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviting, setInviting] = useState(false);
  const closeInvite = () => { setErrorBanner(null); setInviteOpen(false); };
  const openInvite = () => { setErrorBanner(null); setInviteEmail(''); setInviteOpen(true); };
  /** What it means for the bill when everyone invited joins. Counted when the dialog opens. */
  const [seatNote, setSeatNote] = useState('');
  useEffect(() => {
    if (!inviteOpen) return;
    let current = true;
    setSeatNote('');
    Promise.all([actions.listManageMembers(), actions.listManageInvitations()]).then(([{ members: now }, { invitations }]) => {
      if (!current) return;
      const before = evaluateBillingBand(now.length).band, after = evaluateBillingBand(now.length + invitations.filter((invite) => invite.state === 'pending').length + 1).band;
      setSeatNote(`This costs nothing until they join. ${before === after && after !== 'band_21_50' ? `Your plan size stays ${BILLING_BAND_NAMES[after]}.` : `When everyone you invited joins, your plan becomes “${BILLING_BAND_NAMES[after]}” from the next bill.`}`);
    }, () => undefined);
    return () => { current = false; };
  }, [inviteOpen, actions]);
  /** Accounts of Windows, so a folder there can follow the access of the app. Read only on the page where they are set. */
  const [windowsAccounts, setWindowsAccounts] = useState<Record<string, string> | null>(null);
  const [windowsFor, setWindowsFor] = useState<{ membershipId: string; displayName: string } | null>(null);
  const [windowsValue, setWindowsValue] = useState('');
  const [windowsError, setWindowsError] = useState('');
  const windowsMenu = (m: { membershipId: string; displayName: string }) => (windowsAccounts && actions.setWindowsAccount
    ? [{ id: 'windows', label: 'Windows account…', onSelect: () => { setWindowsError(''); setWindowsValue(windowsAccounts[m.membershipId] ?? ''); setWindowsFor(m); } }] : []);
  const saveWindowsAccount = async (event: React.FormEvent) => {
    event.preventDefault();
    const account = windowsValue.trim() || null;
    try {
      await actions.setWindowsAccount!(windowsFor!.membershipId, account);
      setWindowsAccounts((now) => { const next = { ...now }; if (account) next[windowsFor!.membershipId] = account; else delete next[windowsFor!.membershipId]; return next; });
      showToast(account ? `${windowsFor!.displayName} is ${account} in Windows.` : `${windowsFor!.displayName} has no Windows account here any more.`);
      setWindowsFor(null);
    } catch (cause) { setWindowsError(getErrMessage(cause)); }
  };
  /** Someone who has just invited a person looks for them here, where only Members stand. */
  const [waiting, setWaiting] = useState(0);
  const latestActions = useRef(actions);
  latestActions.current = actions;
  useEffect(() => {
    if (!isAdminOrOwner || isOffline || mainTab !== 'manage') return;
    let current = true;
    latestActions.current.listWindowsAccounts?.().then(({ accounts }) => { if (current) setWindowsAccounts(accounts); }, () => undefined);
    return () => { current = false; };
  }, [isAdminOrOwner, isOffline, mainTab]);
  useEffect(() => {
    if (!isAdminOrOwner || isOffline || inviteOpen || mainTab !== 'members') return;
    let current = true;
    latestActions.current.listManageInvitations().then(({ invitations }) => { if (current) setWaiting(invitations.filter((invite) => invite.state === 'pending').length); }, () => undefined);
    return () => { current = false; };
  }, [inviteOpen, isAdminOrOwner, isOffline, mainTab]);
  const [offboardTarget, setOffboardTarget] = useState<{
    member: ManageMemberItem;
    impact: OffboardingImpactSummaryView;
  } | null>(null);

  // Teams tab state
  const [teamsSearch, setTeamsSearch] = useState('');
  const [showArchivedTeams, setShowArchivedTeams] = useState(false);
  const [teams, setTeams] = useState<OrgTeamSummary[]>([]);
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
      showToast('Member details saved.');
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

  const copyInvitation = async (inviteId: string) => {
    const link = await actions.invitationShareLink(inviteId);
    try {
      await navigator.clipboard.writeText(link);
      showToast('Invitation link copied.');
    } catch {
      setLinkToShare(link);
    }
  };

  const handleInviteSubmit = async (delivery: 'email' | 'link') => {
    const emails = [...new Set(inviteEmail.split(/[\s,;]+/).filter(Boolean))];
    if (!emails.length || (delivery === 'link' && emails.length !== 1) || isOffline || inviting) return;
    setErrorBanner(null);
    setInviting(true);
    const failed: Array<{ email: string; reason: string }> = [];
    let last = '';
    // One after the other, so one address that is refused does not stop the rest.
    for (const email of emails) {
      try {
        const res = await actions.inviteMember(email, delivery);
        if (delivery === 'link') await copyInvitation(res.invitationId);
        last = res.emailOff ? noEmailWords(res.invitedEmail) : res.alreadyPending ? `Invitation is already pending for ${res.invitedEmail}.` : `Invitation created for ${res.invitedEmail}. Email delivery is queued.`;
      } catch (err) {
        failed.push({ email, reason: getErrMessage(err) });
      }
    }
    setInviting(false);
    const sent = emails.length - failed.length;
    if (sent && delivery === 'email') showToast(sent === 1 ? last : `${sent} invitations created. See Invitations for sharing options.`);
    if (failed.length) {
      // The ones that did not go stay in the field, to correct and send again.
      setInviteEmail(failed.map((one) => one.email).join(', '));
      setErrorBanner(failed.map((one) => (emails.length > 1 ? `${one.email}: ${one.reason}` : one.reason)).join(' '));
    } else {
      setInviteEmail('');
      setInviteOpen(false);
    }
    await loadManageData(manageSearch);
  };

  const handleCreateTeamSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTeamName.trim() || isOffline || isRestricted) return;
    setErrorBanner(null);
    try {
      const created = await actions.createTeam(newTeamName.trim());
      setNewTeamName('');
      setNewTeamOpen(false);
      setShowArchivedTeams(false);
      await loadTeams(false, teamsSearch);
      setSelectedTeamId(created.teamId);
      showToast(`Team "${created.name}" created.`);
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
      showToast(`Team renamed to "${renamed.name}".`);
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
      showToast('Members added to Team.');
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
      showToast('Member removed from Team.');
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
      showToast(`Team "${teamDetails.name}" archived.`);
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

  useProvideHeaderSearch(mainTab === 'manage' ? { label: 'Search by name or email', testId: 'people-search', value: manageSearch, onChange: setManageSearch }
    : mainTab === 'teams' ? { label: 'Search Teams', testId: 'teams-search', value: teamsSearch, onChange: setTeamsSearch }
      : { label: 'Search Members', testId: 'members-search', value: memberSearch, onChange: setMemberSearch });

  const [workspaceMenu, setWorkspaceMenu] = useState<{ x: number; y: number } | null>(null);

  return (
    <section
      style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-3)', flex: 1 }}
      onContextMenu={(event) => {
        if (event.defaultPrevented || isEditableContextTarget(event.target)) return;
        if (event.target instanceof Element && event.target.closest('button, a, [data-row], [role="listitem"]')) return;
        event.preventDefault();
        event.stopPropagation();
        setWorkspaceMenu({ x: event.clientX, y: event.clientY });
      }}
    >
      <ContextMenu
        open={Boolean(workspaceMenu)}
        x={workspaceMenu?.x ?? 0}
        y={workspaceMenu?.y ?? 0}
        ariaLabel="People workspace actions"
        onClose={() => setWorkspaceMenu(null)}
        items={[
          ...(isAdminOrOwner && !isOffline ? [
            { id: 'people-ctx-invite', group: 'create', label: 'Invite Member', onSelect: () => { setWorkspaceMenu(null); openInvite(); } },
            ...(!isRestricted ? [{ id: 'people-ctx-team', group: 'create', label: 'New Team', onSelect: () => { setWorkspaceMenu(null); setErrorBanner(null); setNewTeamName(''); setNewTeamOpen(true); } }] : [])
          ] : []),
          { id: 'people-ctx-refresh', group: 'refresh', label: 'Refresh', hint: 'F5', onSelect: () => { setWorkspaceMenu(null); triggerUniversalRefresh(); } }
        ]}
      />
      {mainTab === 'manage' && isAdminOrOwner ? (
        <PageHead title="Manage Members" note={<>Invitations, roles and former Members. <LearnMore topic="invite_people" about="inviting people" /></>}
          tools={<Button variant="primary" data-testid="open-invite-member-btn" disabled={isOffline} onClick={openInvite}>+ Invite Member</Button>}>
          <Tabs ariaLabel="Manage Members sections" items={[{ id: 'members', label: 'Members', about: 'members' }, { id: 'invitations', label: 'Invitations', about: 'invitations' }, { id: 'former', label: 'Former Members', about: 'former' }]}
            activeId={manageSubTab} onSelect={(id) => setManageSubTab(id as 'members' | 'invitations' | 'former')} />
        </PageHead>
      ) : (
        <PageHead title="People" about={mainTab === 'teams' ? 'teams' : 'people'}
          tools={isAdminOrOwner ? (
            mainTab === 'teams'
              ? <Button variant="primary" data-testid="new-team-btn" disabled={isOffline || isRestricted} onClick={() => { setErrorBanner(null); setNewTeamName(''); setNewTeamOpen(true); }}>+ New Team</Button>
              : <Button variant="primary" data-testid="invite-member-btn" disabled={isOffline} onClick={openInvite}>+ Invite Member</Button>
          ) : null}
          secondaryTools={(isAdminOrOwner || mainTab === 'teams') ? (
            <>
              {mainTab === 'teams' ? (
                <SegmentedControl mode="group" ariaLabel="Teams lifecycle filter" value={showArchivedTeams ? 'archived' : 'active'}
                  onChange={(next) => { setSelectedTeamId(null); setShowArchivedTeams(next === 'archived'); }}
                  options={[{ id: 'active', label: 'Active' }, { id: 'archived', label: 'Archived', testId: 'toggle-archived-teams-btn' }]} />
              ) : null}
              {isAdminOrOwner ? (
                <Button variant="secondary" data-testid="manage-members-btn" onClick={() => { setManageSubTab('members'); setManageSearch(''); setMainTab('manage'); }}>Manage Members</Button>
              ) : null}
            </>
          ) : null}>
          <Tabs ariaLabel="People sections" items={[{ id: 'members', label: 'Members', about: 'members' }, { id: 'teams', label: 'Teams', about: 'teams' }]} activeId={mainTab}
            onSelect={(id) => { setErrorBanner(null); setMainTab(id as 'members' | 'teams'); }} />
        </PageHead>
      )}

      {isOffline ? (
        <ContextualState
          kind="partial"
          title="You are offline"
          message="You can look. Invitations, roles and Teams are changed when you are online again."
        />
      ) : null}

      {isRestricted ? (
        <ContextualState
          kind="restricted"
          title="This Organisation is read-only"
          message="Details, Teams and roles cannot be changed now. You can still send and accept invitations."
        />
      ) : null}

      {errorBanner && !inviteOpen && !newTeamOpen && !renameTeamOpen && !addMembersOpen && !removeMemberTarget ? (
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

      {mainTab === 'members' ? (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: 'var(--cw-space-4)' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-3)' }}>
            {membersLoading && members.length === 0 ? (
              <LoadingRows label="Loading Members" rowHeight={44} />
            ) : members.length === 0 ? (
              <ContextualState
                kind="empty"
                title="No active Members match"
                message="Nobody matches your search."
                action={memberSearch ? <Button onClick={() => setMemberSearch('')}>Clear search</Button> : undefined}
              />
            ) : (
              <div {...memberKeys}>
                <table className="cw-list-table" aria-label="Members">
                  <thead>
                    <tr>
                      <th>Name</th>
                      <th className="cw-wide-only" style={{ width: '30%' }}>Email</th>
                      <th className="cw-wide-only" style={{ width: 156 }}>Phone</th>
                      <th style={{ width: 84 }}><span className="cw-sr-only">Role</span></th>
                      <th style={{ width: 56 }}><span className="cw-sr-only">Chat</span></th>
                    </tr>
                  </thead>
                  <tbody>
                    {members.map((m) => (
                      <tr key={m.membershipId} data-row={m.membershipId} data-testid={`member-row-${m.membershipId}`} className="cw-task-row" data-selected={m.membershipId === selectedMemberId} aria-label={m.displayName}
                        onClick={() => setSelectedMemberId(m.membershipId)} onKeyDown={(e) => { if (e.target === e.currentTarget && e.key === 'Enter') { e.preventDefault(); setSelectedMemberId(m.membershipId); } }}>
                        <td style={{ height: 56 }}>
                          <span className="cw-cell-line" style={{ gap: 12 }}>
                            <Avatar name={m.displayName} size={32} photo={m.avatarUrl} />
                            <span className="cw-person-text"><strong>{m.displayName}{m.membershipId === currentMembershipId ? ' (you)' : ''}</strong>{m.designation ? <span>{m.designation}</span> : null}</span>
                          </span>
                        </td>
                        <td className="cw-wide-only"><Reach kind="email" value={m.canonicalEmail} /></td>
                        <td className="cw-wide-only"><Reach kind="phone" value={m.phone ?? undefined} /></td>
                        {/* Whom to ask, when something says "ask your Owner or Admin". */}
                        <td>{m.role === 'member' ? null : <StatusPill tone="neutral">{m.role === 'owner' ? 'Owner' : 'Admin'}</StatusPill>}</td>
                        <td>{onMessage && m.membershipId !== currentMembershipId && !isOffline && !isRestricted ? (
                          <AntButton type="text" className="cw-row-action" data-testid={`member-chat-${m.membershipId}`} aria-label={`Message ${m.displayName}`} title={`Message ${m.displayName}`} icon={<ChatIcon size={16} />}
                            onClick={(e) => { e.stopPropagation(); setErrorBanner(null); onMessage(m.accountId).catch((err) => setErrorBanner(getErrMessage(err))); }} />
                        ) : null}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {isAdminOrOwner && waiting && !memberSearch ? (
              <p className="cw-note" data-testid="people-waiting">
                {waiting === 1 ? '1 invitation is waiting for an answer.' : `${waiting} invitations are waiting for an answer.`}{' '}
                <Button variant="ghost" onClick={() => { setManageSubTab('invitations'); setManageSearch(''); setMainTab('manage'); }}>See invitations</Button>
              </p>
            ) : null}
          </div>

          {memberDetails ? (
            <SidePanel title={memberDetails.displayName} testId="member-details-panel" onClose={() => setSelectedMemberId(null)} dirty={editingMember && isMemberDirty}>
              <StructuredFormWrapper
                title="Details"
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
                      <strong>Email:</strong> {memberDetails.canonicalEmail}. Only {memberDetails.membershipId === currentMembershipId ? 'you' : memberDetails.displayName} can change it, in Settings, Account & Security.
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
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-3)' }}>
                    <Avatar name={memberDetails.displayName} size={56} photo={memberDetails.avatarUrl} />
                    <Facts rows={[
                      ['Role', roleName(memberDetails)],
                      ['Designation', memberDetails.designation],
                      ['Email', <Reach key="email" kind="email" value={memberDetails.canonicalEmail} />],
                      ['Phone', memberDetails.phone ? <Reach key="phone" kind="phone" value={memberDetails.phone} /> : null],
                      ['Extension', memberDetails.extension],
                      ['Employee ID', memberDetails.employeeId],
                      ['Teams', memberDetails.teams.length ? memberDetails.teams.map((t) => <AntButton key={t.teamId} type="link" style={{ marginInlineEnd: 10 }} onClick={() => onOpen('teams', t.teamId)}>{t.name}</AntButton>) : 'In no Team']
                    ]} />
                    {onMessage && memberDetails.membershipId !== currentMembershipId && !isOffline && !isRestricted ? (
                      <div><Button variant="secondary" data-testid="member-message-btn" onClick={() => { setErrorBanner(null); onMessage(memberDetails.accountId).catch((err) => setErrorBanner(getErrMessage(err))); }}>Message</Button></div>
                    ) : null}
                    {!memberDetails.capabilities.canEditSelfFields && !memberDetails.capabilities.canEditOrgManagedFields ? (
                      <p className="cw-note" style={{ margin: 0 }}>{memberDetails.displayName}, an Admin or an Owner can change these details.</p>
                    ) : null}
                  </div>
                )}
              </StructuredFormWrapper>
            </SidePanel>
          ) : null}
        </div>
      ) : null}

      {mainTab === 'manage' && isAdminOrOwner ? (
        <section data-testid="manage-members-panel" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-4)' }}>
          {manageSubTab === 'members' ? (
            <div className="cw-person-list">
              {manageMembers.map((m) => (
                <div
                  key={m.membershipId}
                  data-testid={`manage-member-row-${m.membershipId}`}
                  className="cw-person-row"
                >
                  <Avatar name={m.displayName} size={32} />
                  <span className="cw-person-text"><strong>{m.displayName}{m.membershipId === currentMembershipId ? ' (you)' : ''}</strong><span>{m.canonicalEmail}</span></span>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--cw-space-2)', flexWrap: 'wrap' }}>
                    <StatusPill tone={m.role === 'owner' ? 'accent' : m.role === 'admin' ? 'success' : 'neutral'}>
                      {roleName(m)}
                    </StatusPill>
                    {windowsAccounts?.[m.membershipId] ? <StatusPill tone="neutral">{windowsAccounts[m.membershipId]}</StatusPill> : null}
                    {m.role === 'owner' ? (
                      <>
                        <span style={{ fontSize: '12px', color: 'var(--cw-text-muted)' }}>
                          Changed in Organisation Settings
                        </span>
                        {windowsMenu(m).length ? <PopoverMenu triggerLabel="⋯" inRow ariaLabel={`Actions for ${m.displayName}`} disabled={isOffline || isRestricted} items={windowsMenu(m)} /> : null}
                      </>
                    ) : (
                      <>
                        <PopoverMenu triggerLabel="⋯" inRow ariaLabel={`Actions for ${m.displayName}`} disabled={isOffline || isRestricted} items={[
                          {
                            id: 'role', label: m.role === 'member' ? 'Promote to Admin' : 'Demote to Member', onSelect: () => {
                              const nextRole = m.role === 'member' ? 'admin' : 'member';
                              void actions
                                .changeMemberRole(m.membershipId, nextRole)
                                .then(() => {
                                  showToast(`${m.displayName} is now ${nextRole === 'admin' ? 'an Admin' : 'a Member'}.`, () => actions.changeMemberRole(m.membershipId, m.role as 'admin' | 'member').then(() => loadManageData(manageSearch)));
                                  return loadManageData(manageSearch);
                                })
                                .catch((err) => setErrorBanner(getErrMessage(err)));
                            }
                          },
                          ...windowsMenu(m),
                          ...(m.membershipId !== currentMembershipId ? [{
                            id: 'remove', label: 'Remove from Organisation…', onSelect: () => {
                              void actions
                                .previewOffboarding(m.membershipId)
                                .then((impact) => setOffboardTarget({ member: m, impact }))
                                .catch((err) => setErrorBanner(getErrMessage(err)));
                            }
                          }] : [])
                        ]} />
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          ) : manageSubTab === 'invitations' ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-2)' }}>
              <div>
                <Select aria-label="Invitation status" value={invitationFilter} onChange={setInvitationFilter} options={[
                  { value: 'all', label: 'All invitations' }, { value: 'pending', label: 'Pending' },
                  { value: 'accepted', label: 'Accepted' }, { value: 'expired', label: 'Expired' },
                  { value: 'cancelled', label: 'Revoked' }, { value: 'failed', label: 'Delivery failed' }
                ]} />
              </div>
              {visibleInvites.length === 0 ? (
                <ContextualState
                  kind="empty"
                  title="No invitations to show"
                  message="Try a different status or search term."
                />
              ) : (
                <div className="cw-person-list">{visibleInvites.map((inv) => (
                  <div
                    key={inv.id}
                    data-testid={`manage-invite-row-${inv.id}`}
                    className="cw-person-row"
                  >
                    <div className="cw-person-text">
                      <strong>{inv.invitedEmail}</strong>
                      <span>Member · Invited {formatDate(inv.createdAt)}{inv.state === 'pending' ? ` · Open until ${formatDate(inv.expiresAt)}` : ''}</span>
                      {inv.inviterName ? <span>Invited by {inv.inviterName}</span> : null}
                      {inv.deliveryStatus ? <span>{DELIVERY_STATUS[inv.deliveryStatus]}</span> : null}
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--cw-space-2)' }}>
                      <StatusPill tone={inv.state === 'expired' ? 'warning' : 'neutral'}>
                        {INVITATION_STATE[inv.state]}
                      </StatusPill>
                      {(inv.state === 'pending' || inv.state === 'expired') && <PopoverMenu triggerLabel="⋯" inRow ariaLabel={`Actions for the invitation to ${inv.invitedEmail}`} disabled={isOffline} items={[
                        ...(inv.state === 'pending' ? [{
                          id: 'copy-link', label: 'Copy New Invitation Link',
                          onSelect: () => void copyInvitation(inv.id).catch((err) => setErrorBanner(getErrMessage(err)))
                        }] : []),
                        {
                          id: 'resend', label: 'Send again', onSelect: () => void actions.resendInvitation(inv.id)
                            .then((res) => { showToast(res.emailOff ? noEmailWords(inv.invitedEmail) : `Invitation email queued for ${inv.invitedEmail}.`); return loadManageData(manageSearch); })
                            .catch((err) => setErrorBanner(getErrMessage(err)))
                        },
                        {
                          id: 'cancel', label: 'Cancel invitation', onSelect: () => void actions.cancelInvitation(inv.id)
                            .then(() => { showToast(`Invitation to ${inv.invitedEmail} cancelled.`); return loadManageData(manageSearch); })
                            .catch((err) => setErrorBanner(getErrMessage(err)))
                        }
                      ]} />}
                    </div>
                  </div>
                ))}</div>
              )}
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-2)' }}>
              {formerMembers.length === 0 ? (
                <ContextualState
                  kind="empty"
                  title="No Former Members"
                  message="Former Members stay listed here so you can review their history or invite them again."
                />
              ) : (
                <div className="cw-person-list">{formerMembers.map((fm) => (
                  <div
                    key={fm.membershipId}
                    data-testid={`former-member-row-${fm.membershipId}`}
                    className="cw-person-row"
                  >
                    <Avatar name={fm.displayName} size={32} />
                    <span className="cw-person-text"><strong>{fm.displayName}</strong><span>{fm.canonicalEmail}{fm.employeeId ? ` · Employee ID: ${fm.employeeId}` : ''}</span></span>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--cw-space-2)' }}>
                      {fm.hasPendingReinvite ? (
                        <StatusPill tone="neutral">Invited again</StatusPill>
                      ) : (
                        <Button
                          variant="secondary"
                          disabled={isOffline}
                          onClick={() => {
                            void actions
                              .reinviteFormerMember(fm.membershipId)
                              .then((res) => {
                                showToast(
                                  `${res.emailOff ? noEmailWords(fm.canonicalEmail) : `Reinvitation email queued for ${fm.canonicalEmail}.`} They come back as a Member, without their earlier Teams and Projects.`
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
                ))}</div>
              )}
            </div>
          )}
        </section>
      ) : null}

      {mainTab === 'teams' ? (
        <section style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-4)' }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: 'var(--cw-space-4)' }}>
            {teams.length === 0 ? (
              <ContextualState
                kind="empty"
                title={teamsSearch.trim() ? 'No Team matches' : showArchivedTeams ? 'No archived Teams' : 'No Teams yet'}
                action={teamsSearch.trim() ? <Button onClick={() => setTeamsSearch('')}>Clear search</Button> : undefined}
                message={
                  teamsSearch.trim() ? `Nothing found for “${teamsSearch.trim()}”.` : showArchivedTeams
                    ? 'Teams you archive are kept here. A restored Team is not linked to its former Projects again.'
                    : `A Team is a group such as Architecture or Interiors. Link it to a Project, and everyone in it can open that Project.${isAdminOrOwner ? '' : ' An Admin or Owner makes Teams.'}`
                }
              />
            ) : (
              <div className="cw-person-list">
                {teams.map((t) => (
                    <div key={t.teamId} className="cw-person-row" data-testid={`team-row-${t.teamId}`} data-open={t.teamId === selectedTeamId} style={{ padding: showArchivedTeams ? undefined : 0 }}>
                      <button type="button" className="cw-person-row" style={{ borderBottom: 0, ...(showArchivedTeams ? { padding: 0 } : {}) }} onClick={() => setSelectedTeamId(t.teamId)}>
                        <ChatMark kind="team" name={t.name} size={32} />
                        <span className="cw-person-text"><strong>{t.name}</strong><span>{t.activeMemberCount} {t.activeMemberCount === 1 ? 'person' : 'people'}</span></span>
                      </button>
                      {showArchivedTeams && isAdminOrOwner ? (
                        <Button
                          variant="secondary"
                          disabled={isOffline || isRestricted}
                          onClick={() => {
                            void actions
                              .restoreTeam(t.teamId)
                              .then(() => {
                                showToast(
                                  `Restored "${t.name}". Link it to its Projects again where you need it.`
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
                ))}
              </div>
            )}

            {teamDetails ? (
              <SidePanel title={teamDetails.name} testId="team-details-panel" onClose={() => setSelectedTeamId(null)} actions={isAdminOrOwner && !teamDetails.archivedAt ? (
                <PopoverMenu triggerLabel="⋯" ariaLabel={`Actions for ${teamDetails.name}`} disabled={isOffline || isRestricted} items={[
                  { id: 'rename', label: 'Rename', onSelect: () => { setRenameTeamValue(teamDetails.name); setRenameTeamOpen(true); } },
                  { id: 'archive', label: 'Archive Team…', testId: 'archive-team-btn', onSelect: () => void requestArchiveTeam() }
                ]} />
              ) : undefined}>
                {teamDetails.archivedAt ? <div><StatusPill tone="warning">Archived</StatusPill></div> : null}
                {isAdminOrOwner && !teamDetails.archivedAt ? (
                  <div><Button variant="primary" data-testid="team-add-members-btn" disabled={isOffline || isRestricted} onClick={() => void openAddMembersPicker()}>+ Add Members</Button></div>
                ) : null}

                <div>
                  <strong style={{ fontSize: '13px' }}>Members ({teamDetails.members.length})</strong>
                  {teamDetails.members.length === 0 ? (
                    <p style={{ margin: '6px 0 0', fontSize: '13px', color: 'var(--cw-text-secondary)' }}>
                      No Members yet.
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
              </SidePanel>
            ) : null}
          </div>
        </section>
      ) : null}

      {/* Email-only Invite Member Dialog */}
      <Dialog
        open={inviteOpen}
        title="Invite Member"
        description="They join as a Member. You can add them to Teams and Projects after they join."
        onClose={closeInvite}
      >
        <form onSubmit={(event) => { event.preventDefault(); void handleInviteSubmit('email'); }} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-3)' }}>
          <TextField
            label="Work or Studio Email"
            type="email"
            multiple
            required
            value={inviteEmail}
            onChange={(e) => setInviteEmail(e.target.value)}
            placeholder="name@studio.example"
            hint="Several people? Put a comma between the addresses."
          />
          <Problem text={errorBanner} />
          {seatNote ? <p className="cw-note" data-testid="invite-seat-note">{seatNote}</p> : null}
          <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'flex-end', gap: 'var(--cw-space-2)' }}>
            <Button variant="secondary" onClick={closeInvite}>
              Cancel
            </Button>
            <Button variant="secondary" data-testid="copy-invitation-link" disabled={inviting || !/^[^\s,;]+$/.test(inviteEmail.trim())} onClick={() => void handleInviteSubmit('link')}>
              Copy Invitation Link
            </Button>
            <Button type="submit" variant="primary" data-testid="confirm-send-invite" disabled={inviting || !inviteEmail.trim()}>
              {inviting ? 'Sending…' : 'Send Invitation'}
            </Button>
          </div>
        </form>
      </Dialog>

      <Dialog open={linkToShare !== null} title="Invitation Link" description="Copy this link and share it privately with the person you invited." onClose={() => setLinkToShare(null)}>
        <TextField label="Invitation link" value={linkToShare ?? ''} readOnly onFocus={(event) => event.target.select()} />
      </Dialog>

      <Dialog open={windowsFor !== null} title={`Windows account of ${windowsFor?.displayName ?? ''}`} description="The name this person signs in to Windows with. Then a folder of a Project can give the same access in Windows as in the app." onClose={() => setWindowsFor(null)}>
        <form onSubmit={(e) => void saveWindowsAccount(e)} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-3)' }}>
          <TextField label="Windows account" value={windowsValue} onChange={(e) => setWindowsValue(e.target.value)} placeholder="STUDIO\anna" hint="The name of the server or domain, a backslash and the user name. Leave it empty to take it away." />
          <Problem text={windowsError} />
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 'var(--cw-space-2)' }}>
            <Button variant="secondary" onClick={() => setWindowsFor(null)}>Cancel</Button>
            <Button type="submit" variant="primary" data-testid="save-windows-account">Save</Button>
          </div>
        </form>
      </Dialog>

      {/* Impact-aware Remove from Organisation Confirm */}
      <ConfirmDialog
        open={offboardTarget !== null}
        title={`Remove ${offboardTarget?.member.displayName ?? ''} from ${orgName}?`}
        consequence={
          offboardTarget
            ? [`They lose access to ${orgName} at once${offboardTarget.impact.affectedProjectCount ? `, with ${count(offboardTarget.impact.affectedProjectCount, 'Project')}` : ''}. Their own account and everything they wrote stay.`,
                offboardTarget.impact.unassignedTaskCount ? `${count(offboardTarget.impact.unassignedTaskCount, 'Task')} will have nobody.` : '',
                offboardTarget.impact.flaggedFutureScheduleCount ? `${count(offboardTarget.impact.flaggedFutureScheduleCount, 'coming Schedule item')} should be checked.` : ''].filter(Boolean).join(' ')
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
              showToast('Member removed from Organisation. What they wrote stays.');
              return loadManageData(manageSearch);
            })
            .catch((err) => setErrorBanner(getErrMessage(err)));
        }}
      />

      {/* Name-only New Team Dialog */}
      <Dialog
        open={newTeamOpen}
        title="New Team"
        description="Give it a name. You add people next."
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
          <Problem text={errorBanner} />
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
        description="The new name shows everywhere. Projects and people stay linked."
        onClose={() => setRenameTeamOpen(false)}
      >
        <form onSubmit={(e) => void handleRenameTeamSubmit(e)} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-3)' }}>
          <TextField
            label="Team Name"
            required
            value={renameTeamValue}
            onChange={(e) => setRenameTeamValue(e.target.value)}
          />
          <Problem text={errorBanner} />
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
        description="People who were invited show here after they join."
        onClose={() => setAddMembersOpen(false)}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', maxHeight: '280px', overflowY: 'auto' }}>
          {eligibleAddMembers.length === 0 ? (
            <p style={{ margin: 0, fontSize: '13px', color: 'var(--cw-text-secondary)' }}>
              Everyone in {orgName} is in this Team already.
            </p>
          ) : (
            eligibleAddMembers.map((m) => (
              <Checkbox checked={selectedAddMemberIds.includes(m.membershipId)} onChange={() => void toggleAddMemberSelection(m.membershipId)} key={m.membershipId} style={{ display: 'flex', alignItems: 'center', gap: 'var(--cw-space-2)', fontSize: '13px', cursor: 'pointer' }}><span>
                  <strong>{m.displayName}</strong>
                  {m.designation ? ` · ${m.designation}` : ''}
                </span></Checkbox>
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
        <Problem text={addMembersOpen ? errorBanner : null} />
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
                  <strong>{delta.projectName ?? 'Linked Project'}</strong>: {LEVEL[delta.beforeLevel] ?? delta.beforeLevel} to {LEVEL[delta.afterLevel] ?? delta.afterLevel}
                </div>
                <div style={{ fontSize: '12px', color: 'var(--cw-text-secondary)' }}>
                  {delta.preservedReason}
                </div>
                {delta.canRetainAsIndividualWithFullAccess ? (
                  <Checkbox checked={retainProjectIds.includes(delta.projectId)} onChange={(e) => {
                        setRetainProjectIds((prev) =>
                          e.target.checked
                            ? [...prev, delta.projectId]
                            : prev.filter((id) => id !== delta.projectId)
                        );
                      }} style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '6px', fontSize: '12px', cursor: 'pointer' }}><span>Keep them in this Project on their own</span></Checkbox>
                ) : null}
              </div>
            ))}
          </div>
        ) : null}
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 'var(--cw-space-2)' }}>
          <Button variant="secondary" onClick={() => setRemoveMemberTarget(null)}>
            Cancel
          </Button>
          <Button variant="primary" onClick={() => void confirmRemoveTeamMember()}>
            Remove from Team
          </Button>
        </div>
      </Dialog>

      {/* Consolidated Archive Team Confirm */}
      <ConfirmDialog
        open={archiveTeamImpact !== null}
        title={`Archive Team "${teamDetails?.name ?? ''}"?`}
        consequence={
          archiveTeamImpact
            ? archiveTeamImpact.summaryText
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
