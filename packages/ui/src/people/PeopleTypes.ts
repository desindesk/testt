import { OrganisationLifecycle, OrganisationRole, ProjectAccessLevel } from '@cwos/domain';

export interface PeopleTeamRef {
  teamId: string;
  name: string;
}

export interface ActiveMemberItem {
  membershipId: string;
  accountId: string;
  displayName: string;
  canonicalEmail: string;
  designation: string | null;
  phone?: string | null;
  avatarUrl: string | null;
  role: OrganisationRole;
  isPrimaryOwner: boolean;
}

export interface MemberDetailsViewModel {
  membershipId: string;
  accountId: string;
  displayName: string;
  canonicalEmail: string;
  designation: string | null;
  phone: string | null;
  extension: string | null;
  employeeId: string | null;
  avatarUrl: string | null;
  role: OrganisationRole;
  isPrimaryOwner: boolean;
  state: 'active' | 'former';
  activationGeneration: number;
  profileRevision: number;
  membershipRevision: number;
  teams: PeopleTeamRef[];
  capabilities: {
    canEditSelfFields: boolean;
    canEditOrgManagedFields: boolean;
    editableFields: string[];
    emailChangeAllowedHere: false;
  };
}

export interface UpdateMemberProfilePayload {
  displayName?: string | null;
  designation?: string | null;
  phone?: string | null;
  avatarUrl?: string | null;
  extension?: string | null;
  employeeId?: string | null;
  expectedProfileRevision?: number;
  expectedMembershipRevision?: number;
}

export interface ManageMemberItem {
  membershipId: string;
  accountId: string;
  displayName: string;
  canonicalEmail: string;
  designation: string | null;
  role: OrganisationRole;
  isPrimaryOwner: boolean;
  joinedAt: string;
  rowRevision: number;
}

export interface ManageInvitationItem {
  id: string;
  invitedEmail: string;
  state: 'pending' | 'expired' | 'accepted' | 'cancelled';
  deliveryStatus?: string;
  resendCount: number;
  expiresAt: string;
  lastSentAt: string;
  createdAt: string;
  inviterName?: string | null;
}

export interface FormerMemberItem {
  membershipId: string;
  accountId: string;
  displayName: string;
  canonicalEmail: string;
  employeeId: string | null;
  endedAt: string | null;
  activationGeneration: number;
  hasPendingReinvite: boolean;
}

export interface OffboardingImpactSummaryView {
  membershipId: string;
  affectedProjectCount: number;
  removedDirectGrantCount: number;
  removedTeamMembershipCount: number;
  unassignedTaskCount: number;
  preservedMultiAssigneeTaskCount: number;
  flaggedFutureScheduleCount: number;
  privateRecordCountUntouched: number;
}

export interface OrgTeamSummary {
  teamId: string;
  name: string;
  activeMemberCount: number;
  archivedAt: string | null;
  restoredAt: string | null;
  rowRevision: number;
}

export interface OrgTeamDetailsViewModel {
  teamId: string;
  name: string;
  archivedAt: string | null;
  restoredAt: string | null;
  rowRevision: number;
  members: Array<{
    membershipId: string;
    accountId: string;
    displayName: string;
    canonicalEmail: string;
    designation: string | null;
    role: OrganisationRole;
  }>;
  linkedProjects: Array<{
    projectId: string;
    projectName: string;
    level: 'view' | 'edit';
  }>;
}

export interface TeamImpactDeltaItem {
  membershipId: string;
  displayName: string;
  projectId: string;
  projectName: string | null;
  beforeLevel: ProjectAccessLevel | 'none';
  afterLevel: ProjectAccessLevel | 'none';
  accessLost: boolean;
  preservedViaOtherPath: boolean;
  preservedReason: string;
  canRetainAsIndividualWithFullAccess: boolean;
  ceasesProjectTeamInvolvement: boolean;
}

export interface TeamImpactSummaryView {
  teamId: string;
  teamName: string;
  operation: 'add_members' | 'remove_member' | 'archive_team';
  affectedProjectCount: number;
  accessChanges: TeamImpactDeltaItem[];
  activeTeamTaskCount: number;
  futureTeamScheduleCount: number;
  requiresConfirmation: boolean;
  summaryText: string;
}

export interface PeopleWorkspaceActions {
  listActiveMembers: (q?: string) => Promise<{ members: ActiveMemberItem[] }>;
  getMemberDetails: (membershipId: string) => Promise<MemberDetailsViewModel>;
  updateMemberProfile: (
    membershipId: string,
    payload: UpdateMemberProfilePayload
  ) => Promise<MemberDetailsViewModel>;
  listManageMembers: (q?: string) => Promise<{ members: ManageMemberItem[] }>;
  listManageInvitations: (q?: string) => Promise<{ invitations: ManageInvitationItem[] }>;
  listFormerMembers: (q?: string) => Promise<{ formerMembers: FormerMemberItem[] }>;
  /** The account a person uses in Windows, by membership. */
  listWindowsAccounts?: () => Promise<{ accounts: Record<string, string> }>;
  setWindowsAccount?: (membershipId: string, account: string | null) => Promise<unknown>;
  inviteMember: (email: string, delivery?: 'email' | 'link') => Promise<{ invitationId: string; invitedEmail: string; alreadyPending?: boolean; emailOff?: boolean }>;
  invitationShareLink: (inviteId: string) => Promise<string>;
  resendInvitation: (inviteId: string) => Promise<{ invitationId: string; resent: true; emailOff?: boolean }>;
  cancelInvitation: (inviteId: string) => Promise<{ invitationId: string; cancelled: true }>;
  reinviteFormerMember: (membershipId: string) => Promise<{ invitationId: string; invitedEmail: string; alreadyPending?: boolean; emailOff?: boolean }>;
  changeMemberRole: (membershipId: string, role: 'member' | 'admin') => Promise<{ membershipId: string; role: 'member' | 'admin' }>;
  previewOffboarding: (membershipId: string) => Promise<OffboardingImpactSummaryView>;
  offboardMember: (membershipId: string) => Promise<{ offboarded: true; nextGeneration: number }>;
  listTeams: (opts: { archived?: boolean; q?: string }) => Promise<{ teams: OrgTeamSummary[] }>;
  getTeamDetails: (teamId: string) => Promise<OrgTeamDetailsViewModel>;
  createTeam: (name: string) => Promise<{ teamId: string; name: string }>;
  renameTeam: (teamId: string, name: string, expectedRevision?: number) => Promise<{ teamId: string; name: string; rowRevision: number }>;
  previewTeamImpact: (
    teamId: string,
    body: { operation: 'add_members' | 'remove_member' | 'archive_team'; membershipIds?: string[] }
  ) => Promise<TeamImpactSummaryView>;
  addTeamMembers: (teamId: string, membershipIds: string[]) => Promise<{ added: true; addedCount: number }>;
  removeTeamMember: (
    teamId: string,
    membershipId: string,
    retainProjectIds?: string[]
  ) => Promise<{ removed: true }>;
  archiveTeam: (teamId: string) => Promise<{ archived: true }>;
  restoreTeam: (teamId: string) => Promise<{ restored: true }>;
}

export interface PeopleWorkspaceProps {
  orgId: string;
  orgName: string;
  orgLifecycle: OrganisationLifecycle;
  currentMembershipId: string;
  currentUserRole: OrganisationRole;
  isOffline: boolean;
  /** The open list and record, from the address. */
  list: 'members' | 'teams' | 'manage';
  openId: string | null;
  onOpen: (list: 'members' | 'teams' | 'manage', id: string | null) => void;
  /** Opens the chat with this person. */
  onMessage?: (accountId: string) => Promise<void>;
  actions: PeopleWorkspaceActions;
  onMyProfileUpdated?: (updated: MemberDetailsViewModel) => void;
}
