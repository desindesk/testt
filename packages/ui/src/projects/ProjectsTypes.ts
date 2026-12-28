export type ProjectLifecycleState = 'active' | 'archived' | 'trashed';

export interface ProjectBrowserItem {
  id: string;
  name: string;
  sectionId?: string | null;
  subsectionId?: string | null;
  thumbnailUrl?: string | null;
  /** The first words of About. */
  description?: string | null;
  lifecycle?: ProjectLifecycleState;
  trashedAt?: string | null;
  scheduledPurgeAt?: string | null;
  previousSectionId?: string | null;
  previousSubsectionId?: string | null;
  createdAt?: string | null;
  updatedAt?: string | null;
  effectiveAccess?: 'view' | 'edit' | 'full';
  personallyInvolved?: boolean;
  hierarchyRevision?: number;
  syncState?: string;
}

export interface ProjectSectionModel {
  id: string;
  name: string;
  sortOrder: number;
  rowRevision: number;
}

export interface ProjectSubsectionModel {
  id: string;
  sectionId: string;
  /** Optional parent Level 2 Subsection ID when this record is a Level 3 Nested Subsection (max depth = 3). */
  parentSubsectionId?: string | null;
  name: string;
  sortOrder: number;
  rowRevision: number;
}

export interface ProjectTeamMemberView {
  membershipId: string;
  accountId: string;
  displayName: string;
  email: string | null;
  orgRole: string;
  effectiveAccess: 'view' | 'edit' | 'full';
  directGrantLevel: 'view' | 'edit' | 'full' | null;
  grantOrigin: string | null;
  orgTeams: Array<{ id: string; name: string }>;
}

export interface ProjectLinkedTeamView {
  teamId: string;
  name: string;
  description: string;
  level: 'view' | 'edit';
  memberCount: number;
  members: Array<{
    membershipId: string;
    accountId: string;
    displayName: string;
    email: string | null;
  }>;
}

export interface ProjectGroupView {
  id: string;
  name: string;
  participants: Array<{
    membershipId: string;
    displayName: string;
    email: string | null;
  }>;
}

export interface ProjectAccessGrantRow {
  membershipId: string;
  accountId: string;
  displayName: string;
  email: string | null;
  orgRole: string;
  isPrimaryOwner: boolean;
  isOrgAdminOrOwner: boolean;
  effectiveAccess: 'view' | 'edit' | 'full' | 'none';
  provenance: string;
  directGrantLevel: 'view' | 'edit' | 'full' | null;
  grantOrigin: string | null;
  isProjectTeamParticipant: boolean;
  orgTeams: Array<{ id: string; name: string }>;
}

export interface ProjectTeamViewData {
  projectId: string;
  effectiveAccess: 'view' | 'edit' | 'full';
  creatorMembershipId: string | null;
  members: ProjectTeamMemberView[];
  linkedTeams: ProjectLinkedTeamView[];
  groups: ProjectGroupView[];
  projectTeamParticipants: Array<{
    membershipId: string;
    displayName: string;
    email: string | null;
  }>;
  accessGrants: ProjectAccessGrantRow[];
  availableOrgMembers: Array<{
    membershipId: string;
    displayName: string;
    email: string | null;
    orgRole: string;
  }>;
  availableOrgTeams: Array<{
    teamId: string;
    name: string;
    description: string;
    memberCount: number;
  }>;
}

export interface RemoveProjectTeamMemberImpact {
  membershipId: string;
  displayName: string;
  willLoseProjectAccess: boolean;
  remainingAccessSources: {
    directAccessLevel: 'view' | 'edit' | 'full' | null;
    activeLinkedTeams: Array<{ teamId: string; name: string; level: 'view' | 'edit' }>;
    orgRoleInherent: boolean;
  };
  groupMembershipsToRemove: Array<{ id: string; name: string }>;
}
