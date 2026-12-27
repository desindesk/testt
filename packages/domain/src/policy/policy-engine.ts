import {
  AccountId,
  MembershipId,
  OrgTeamId,
  OrganisationId,
  ProjectId
} from '../identities';
import {
  ExportScopeKind,
  MembershipState,
  OrganisationLifecycle,
  OrganisationRole,
  PhysicalOperationKind,
  PrivateRecordKind,
  ProjectAccessLevel,
  ProjectLifecycle,
  TeamGrantLevel
} from '../types';

export interface PolicyActorContext {
  accountId: AccountId;
  orgId: OrganisationId;
  membershipId: MembershipId;
  role: OrganisationRole;
  membershipState: MembershipState;
  activationGeneration: number;
  isPrimaryOwner: boolean;
  recentlyReauthenticated: boolean;
}

export interface ProjectDirectGrantInput {
  projectId: ProjectId;
  orgId: OrganisationId;
  membershipId: MembershipId;
  memberGeneration: number;
  level: ProjectAccessLevel;
  isActive: boolean;
}

export interface LinkedTeamGrantInput {
  projectId: ProjectId;
  orgId: OrganisationId;
  teamId: OrgTeamId;
  teamArchived: boolean;
  level: TeamGrantLevel;
  isActive: boolean;
}

export interface TeamMembershipInput {
  orgId: OrganisationId;
  teamId: OrgTeamId;
  membershipId: MembershipId;
  memberGeneration: number;
  isActive: boolean;
}

export type ProjectAccessProvenance =
  | 'denied'
  | 'org_role_inherent'
  | 'explicit_direct_grant'
  | 'linked_org_team';

export type ProjectGrantOrigin = 'direct_access' | 'project_team' | 'project_creator';

export interface MeaningfulProjectInvolvementInput {
  effectiveAccess: ProjectAccessLevel | 'none';
  projectLifecycle: ProjectLifecycle;
  isProjectTeamMember: boolean;
  isViaActiveLinkedTeam: boolean;
  isActiveCreatorWithAccess: boolean;
  hasActiveTaskInvolvement: boolean;
  hasActiveScheduleInvolvement: boolean;
}

/**
 * Evaluates My Projects meaningful involvement strictly per Product §§5, 8.2, 22.2 and UX §20:
 * - Excludes archived and trashed Projects (active only).
 * - Excludes Admin/Owner inherent Full Access and independent general Project access (Manage Project Access).
 * - Excludes Pins and private Boards (resolved outside My Projects inclusion).
 * - Includes: active Project Team membership, active Linked Org Team membership,
 *   active Project creator provenance holding current access, active Project Task responsibility,
 *   and active Project Schedule/Meeting organizer/participant involvement.
 */
export function computeMeaningfulProjectInvolvement(input: MeaningfulProjectInvolvementInput): boolean {
  if (input.projectLifecycle !== 'active' || input.effectiveAccess === 'none') {
    return false;
  }
  return Boolean(
    input.isProjectTeamMember ||
    input.isViaActiveLinkedTeam ||
    input.isActiveCreatorWithAccess ||
    input.hasActiveTaskInvolvement ||
    input.hasActiveScheduleInvolvement
  );
}

export interface EffectiveProjectAccessResult {
  personallyInvolved?: boolean;
  level: ProjectAccessLevel | 'none';
  provenance: ProjectAccessProvenance;
  grantSourceIds: string[];
  reason: string;
}

export interface NarrowParticipationRights {
  isAssignedToTask?: boolean;
  isInvitedToScheduledItem?: boolean;
}

export type OrgAdminAction =
  | 'view_workspace'
  | 'invite_member'
  | 'accept_invitation'
  | 'manage_members'
  | 'promote_or_demote_admin'
  | 'manage_teams'
  | 'leave_organisation'
  | 'voluntary_step_down_owner'
  | 'manage_org_library'
  | 'manage_org_connections'
  | 'manage_billing'
  | 'cancel_subscription'
  | 'add_owner'
  | 'remove_or_demote_owner'
  | 'transfer_primary_ownership'
  | 'delete_organisation'
  | 'recover_pending_deletion'
  | 'manage_project_hierarchy'
  | 'export_organisation_data'
  | 'create_project'
  | 'use_ai_new_processing';

export type ProjectAction =
  | 'view_project'
  | 'edit_content'
  | 'edit_metadata'
  | 'manage_sources'
  | 'manage_project_groups'
  | 'manage_project_access'
  | 'manage_project_team'
  | 'discard_disconnected_metadata'
  | 'archive_or_delete_project'
  | 'restore_project'
  | 'move_project_hierarchy'
  | 'export_project_data'
  | 'progress_assigned_task'
  | 'cancel_or_delete_task'
  | 'manage_own_rsvp'
  | 'delete_from_storage';

export interface ProviderAuthoritySnapshot {
  providerConnected: boolean;
  canRead: boolean;
  canWrite: boolean;
  canDelete: boolean;
}

export interface PolicyDecision {
  allowed: boolean;
  code:
    | 'ALLOWED'
    | 'DENY_INACTIVE_MEMBERSHIP'
    | 'DENY_CROSS_ORG'
    | 'DENY_GENERATION_MISMATCH'
    | 'DENY_ORG_DELETED'
    | 'DENY_ORG_PENDING_DELETION'
    | 'DENY_RESTRICTED_READ_ONLY'
    | 'DENY_REAUTH_REQUIRED'
    | 'DENY_INSUFFICIENT_ROLE'
    | 'DENY_PRIMARY_OWNER_ONLY'
    | 'DENY_PROJECT_ACCESS'
    | 'DENY_PROJECT_TRASHED'
    | 'DENY_PROJECT_ARCHIVED_WRITE'
    | 'DENY_PRIVATE_OWNER_ONLY'
    | 'DENY_PROVIDER_AUTHORITY';
  reason: string;
}

const PROJECT_ACCESS_RANK: Record<ProjectAccessLevel | 'none', number> = {
  none: 0,
  view: 1,
  edit: 2,
  full: 3
};

/**
 * Evaluates Effective Project Access strictly per Product §§6.2, 8.2, 22 and Tech Spec §4.2:
 * 1. Active Organisation Admin/Owner => inherent Full Access (cannot be lowered at Project level).
 * 2. Explicit individual Project grant (matching active generation) overrides linked Team grants even if lower.
 * 3. Highest active linked Organisation Team grant (View or Edit only; Teams never hold Full).
 * 4. Otherwise 'none' (narrow Task/Schedule participation is checked independently without conferring Project access).
 * Project Groups confer ZERO permissions and are deliberately excluded here.
 */
export function evaluateEffectiveProjectAccess(params: {
  actor: PolicyActorContext;
  orgLifecycle: OrganisationLifecycle;
  projectId: ProjectId;
  projectOrgId: OrganisationId;
  directGrants: readonly ProjectDirectGrantInput[];
  linkedTeams: readonly LinkedTeamGrantInput[];
  teamMemberships: readonly TeamMembershipInput[];
}): EffectiveProjectAccessResult {
  const { actor, orgLifecycle, projectId, projectOrgId, directGrants, linkedTeams, teamMemberships } =
    params;

  if (actor.orgId !== projectOrgId) {
    return {
      level: 'none',
      provenance: 'denied',
      grantSourceIds: [],
      reason: 'This is not in your Organisation.'
    };
  }

  if (actor.membershipState !== 'active' || actor.activationGeneration < 1) {
    return {
      level: 'none',
      provenance: 'denied',
      grantSourceIds: [],
      reason: 'You are not in this Organisation any more.'
    };
  }

  if (orgLifecycle === 'deleted') {
    return {
      level: 'none',
      provenance: 'denied',
      grantSourceIds: [],
      reason: 'This Organisation was deleted.'
    };
  }

  if (orgLifecycle === 'pending_deletion') {
    if (actor.isPrimaryOwner && actor.role === 'owner') {
      return {
        level: 'full',
        provenance: 'org_role_inherent',
        grantSourceIds: [actor.membershipId],
        reason: 'Primary Owner narrow recovery/export authority during pending deletion'
      };
    }
    return {
      level: 'none',
      provenance: 'denied',
      grantSourceIds: [],
      reason: 'This Organisation is being deleted. Only its Primary Owner can still open it.'
    };
  }

  // Rule 1: Active Organisation Admin or Owner => inherent Full Access
  if (actor.role === 'admin' || actor.role === 'owner') {
    return {
      level: 'full',
      provenance: 'org_role_inherent',
      grantSourceIds: [actor.membershipId],
      reason: `Active Organisation ${actor.role} inherits Full Access`
    };
  }

  // Rule 2: Explicit individual grant overrides Team-derived access (even if lower, e.g. View < Edit)
  const matchingDirect = directGrants.find(
    (grant) =>
      grant.isActive &&
      grant.orgId === projectOrgId &&
      grant.projectId === projectId &&
      grant.membershipId === actor.membershipId &&
      grant.memberGeneration === actor.activationGeneration
  );

  if (matchingDirect) {
    return {
      level: matchingDirect.level,
      provenance: 'explicit_direct_grant',
      grantSourceIds: [matchingDirect.membershipId],
      reason: `Explicit direct Project grant (${matchingDirect.level}) overrides Team grants`
    };
  }

  // Rule 3: Highest live linked Organisation Team grant (View or Edit only)
  const activeActorTeamIds = new Set(
    teamMemberships
      .filter(
        (tm) =>
          tm.isActive &&
          tm.orgId === projectOrgId &&
          tm.membershipId === actor.membershipId &&
          tm.memberGeneration === actor.activationGeneration
      )
      .map((tm) => tm.teamId)
  );

  let highestTeamLevel: TeamGrantLevel | null = null;
  const matchingTeamIds: string[] = [];

  for (const link of linkedTeams) {
    if (
      !link.isActive ||
      link.teamArchived ||
      link.orgId !== projectOrgId ||
      link.projectId !== projectId ||
      !activeActorTeamIds.has(link.teamId)
    ) {
      continue;
    }

    matchingTeamIds.push(link.teamId);
    if (highestTeamLevel === null || PROJECT_ACCESS_RANK[link.level] > PROJECT_ACCESS_RANK[highestTeamLevel]) {
      highestTeamLevel = link.level;
    }
  }

  if (highestTeamLevel !== null) {
    return {
      level: highestTeamLevel,
      provenance: 'linked_org_team',
      grantSourceIds: matchingTeamIds,
      reason: `Derived from highest live linked Team grant (${highestTeamLevel})`
    };
  }

  return {
    level: 'none',
    provenance: 'denied',
    grantSourceIds: [],
    reason: 'You cannot open this Project.'
  };
}

/**
 * Private-data isolation: Personal Boards, personal AI conversations, private standalone Tasks,
 * and personal Reminders remain strictly owner-only. Admin/Owner roles NEVER grant access.
 */
export function canAccessPrivateRecord(params: {
  actorAccountId: string;
  actorOrgId: string;
  recordOwnerAccountId: string;
  recordOrgId?: string;
  recordKind: PrivateRecordKind;
  orgLifecycle: OrganisationLifecycle;
  action: 'read' | 'write' | 'export';
}): PolicyDecision {
  const { actorAccountId, actorOrgId, recordOwnerAccountId, recordOrgId, recordKind, orgLifecycle, action } =
    params;

  if (actorAccountId !== recordOwnerAccountId) {
    return {
      allowed: false,
      code: 'DENY_PRIVATE_OWNER_ONLY',
      reason: `${recordKind} is strictly account-private; role privileges do not apply`
    };
  }

  if (recordOrgId && recordOrgId !== actorOrgId) {
    return {
      allowed: false,
      code: 'DENY_CROSS_ORG',
      reason: 'This is not in your Organisation.'
    };
  }

  if (orgLifecycle === 'deleted') {
    return {
      allowed: false,
      code: 'DENY_ORG_DELETED',
      reason: 'This Organisation was deleted.'
    };
  }

  if (orgLifecycle === 'pending_deletion' && action !== 'export') {
    return {
      allowed: false,
      code: 'DENY_ORG_PENDING_DELETION',
      reason: 'This Organisation is being deleted. Only its Primary Owner can still open it.'
    };
  }

  if (orgLifecycle === 'restricted' && action === 'write') {
    return {
      allowed: false,
      code: 'DENY_RESTRICTED_READ_ONLY',
      reason: 'This Organisation is read-only now, so nothing can be changed. An Owner can renew it in Subscription & Billing.'
    };
  }

  return { allowed: true, code: 'ALLOWED', reason: 'Permitted by account ownership' };
}

export function canPerformOrgAction(params: {
  actor: PolicyActorContext;
  targetOrgId: OrganisationId;
  orgLifecycle: OrganisationLifecycle;
  action: OrgAdminAction;
}): PolicyDecision {
  const { actor, targetOrgId, orgLifecycle, action } = params;

  if (actor.orgId !== targetOrgId) {
    return { allowed: false, code: 'DENY_CROSS_ORG', reason: 'This is not in your Organisation.' };
  }
  if (actor.membershipState !== 'active') {
    return { allowed: false, code: 'DENY_INACTIVE_MEMBERSHIP', reason: 'You are not in this Organisation any more.' };
  }
  if (orgLifecycle === 'deleted') {
    return { allowed: false, code: 'DENY_ORG_DELETED', reason: 'This Organisation was deleted.' };
  }

  if (orgLifecycle === 'pending_deletion') {
    if (
      (action === 'recover_pending_deletion' || action === 'export_organisation_data') &&
      actor.isPrimaryOwner &&
      actor.role === 'owner'
    ) {
      return actor.recentlyReauthenticated || action === 'export_organisation_data'
        ? { allowed: true, code: 'ALLOWED', reason: 'Primary Owner pending-deletion recovery/export' }
        : { allowed: false, code: 'DENY_REAUTH_REQUIRED', reason: 'Confirm that it is you, then try again.' };
    }
    return {
      allowed: false,
      code: 'DENY_ORG_PENDING_DELETION',
      reason: 'This Organisation is being deleted. Only its Primary Owner can still open it.'
    };
  }

  if (orgLifecycle === 'restricted') {
    const allowedInRestricted = new Set<OrgAdminAction>([
      'view_workspace',
      'invite_member',
      'accept_invitation',
      'leave_organisation',
      'manage_billing',
      'cancel_subscription',
      'export_organisation_data',
      'delete_organisation'
    ]);
    if (!allowedInRestricted.has(action)) {
      return {
        allowed: false,
        code: 'DENY_RESTRICTED_READ_ONLY',
        reason: 'This Organisation is read-only now, so nothing can be changed. An Owner can renew it in Subscription & Billing.'
      };
    }
  }

  switch (action) {
    case 'view_workspace':
    case 'accept_invitation':
    case 'create_project':
      return { allowed: true, code: 'ALLOWED', reason: 'Permitted for active Organisation member' };

    case 'leave_organisation':
      if (actor.isPrimaryOwner) {
        return {
          allowed: false,
          code: 'DENY_PRIMARY_OWNER_ONLY',
          reason: 'You are the Primary Owner. Make someone else Primary Owner before you leave.'
        };
      }
      if (actor.role === 'owner' && !actor.recentlyReauthenticated) {
        return {
          allowed: false,
          code: 'DENY_REAUTH_REQUIRED',
          reason: 'Confirm that it is you, then try again.'
        };
      }
      return { allowed: true, code: 'ALLOWED', reason: 'Active non-Primary Member may leave Organisation' };

    case 'voluntary_step_down_owner':
      if (actor.role !== 'owner') {
        return { allowed: false, code: 'DENY_INSUFFICIENT_ROLE', reason: 'Only an Owner can do this.' };
      }
      if (actor.isPrimaryOwner) {
        return {
          allowed: false,
          code: 'DENY_PRIMARY_OWNER_ONLY',
          reason: 'You are the Primary Owner. Make someone else Primary Owner before you step down.'
        };
      }
      if (!actor.recentlyReauthenticated) {
        return { allowed: false, code: 'DENY_REAUTH_REQUIRED', reason: 'Confirm that it is you, then try again.' };
      }
      return { allowed: true, code: 'ALLOWED', reason: 'Non-Primary Owner may step down' };

    case 'use_ai_new_processing':
      return { allowed: true, code: 'ALLOWED', reason: 'Permitted when Organisation is active' };

    case 'invite_member':
    case 'manage_members':
    case 'promote_or_demote_admin':
    case 'manage_teams':
    case 'manage_org_library':
    case 'manage_org_connections':
    case 'manage_billing':
    case 'manage_project_hierarchy':
    case 'export_organisation_data':
      return actor.role === 'admin' || actor.role === 'owner'
        ? { allowed: true, code: 'ALLOWED', reason: `Permitted for Organisation ${actor.role}` }
        : { allowed: false, code: 'DENY_INSUFFICIENT_ROLE', reason: 'Only an Admin or Owner can do this.' };

    case 'add_owner':
    case 'cancel_subscription':
      if (actor.role !== 'owner') {
        return { allowed: false, code: 'DENY_INSUFFICIENT_ROLE', reason: 'Only an Owner can do this.' };
      }
      if (!actor.recentlyReauthenticated) {
        return { allowed: false, code: 'DENY_REAUTH_REQUIRED', reason: 'Confirm that it is you, then try again.' };
      }
      return { allowed: true, code: 'ALLOWED', reason: 'Permitted for reauthenticated Owner' };

    case 'remove_or_demote_owner':
    case 'transfer_primary_ownership':
    case 'delete_organisation':
    case 'recover_pending_deletion':
      if (actor.role !== 'owner' || !actor.isPrimaryOwner) {
        return {
          allowed: false,
          code: 'DENY_PRIMARY_OWNER_ONLY',
          reason: 'Only the Primary Owner can do this.'
        };
      }
      if (!actor.recentlyReauthenticated) {
        return { allowed: false, code: 'DENY_REAUTH_REQUIRED', reason: 'Confirm that it is you, then try again.' };
      }
      return { allowed: true, code: 'ALLOWED', reason: 'Permitted for reauthenticated Primary Owner' };
  }
}

export function canPerformProjectAction(params: {
  effectiveAccess: ProjectAccessLevel | 'none';
  orgLifecycle: OrganisationLifecycle;
  projectLifecycle: ProjectLifecycle;
  action: ProjectAction;
  narrowParticipation?: NarrowParticipationRights;
}): PolicyDecision {
  const { effectiveAccess, orgLifecycle, projectLifecycle, action, narrowParticipation } = params;

  if (orgLifecycle === 'deleted') {
    return { allowed: false, code: 'DENY_ORG_DELETED', reason: 'This Organisation was deleted.' };
  }

  const isReadOrExport =
    action === 'view_project' || action === 'export_project_data';

  if (orgLifecycle === 'pending_deletion') {
    if (action === 'export_project_data' && effectiveAccess === 'full') {
      return { allowed: true, code: 'ALLOWED', reason: 'Permitted export during pending deletion' };
    }
    return {
      allowed: false,
      code: 'DENY_ORG_PENDING_DELETION',
      reason: 'This Organisation is being deleted. Only its Primary Owner can still open it.'
    };
  }

  if (orgLifecycle === 'restricted' && !isReadOrExport) {
    return {
      allowed: false,
      code: 'DENY_RESTRICTED_READ_ONLY',
      reason: 'This Organisation is read-only now, so nothing can be changed. An Owner can renew it in Subscription & Billing.'
    };
  }

  if (projectLifecycle === 'trashed' && action !== 'restore_project') {
    return {
      allowed: false,
      code: 'DENY_PROJECT_TRASHED',
      reason: 'This Project is in the Trash. Restore it first.'
    };
  }

  if (projectLifecycle === 'archived' && !isReadOrExport && action !== 'restore_project' && action !== 'archive_or_delete_project') {
    return {
      allowed: false,
      code: 'DENY_PROJECT_ARCHIVED_WRITE',
      reason: 'This Project is archived. Restore it to change it.'
    };
  }

  // Narrow Task assignee / Meeting invitee rights (even when Project access is 'none' or 'view')
  if (action === 'progress_assigned_task') {
    if (effectiveAccess === 'edit' || effectiveAccess === 'full') {
      return { allowed: true, code: 'ALLOWED', reason: 'Project Edit/Full access' };
    }
    if (narrowParticipation?.isAssignedToTask) {
      return {
        allowed: true,
        code: 'ALLOWED',
        reason: 'Assigned Task participant may progress own status without Project Edit rights'
      };
    }
    return { allowed: false, code: 'DENY_PROJECT_ACCESS', reason: 'You need Edit access, or this Task has to be given to you.' };
  }

  if (action === 'manage_own_rsvp') {
    if (narrowParticipation?.isInvitedToScheduledItem) {
      return {
        allowed: true,
        code: 'ALLOWED',
        reason: 'Invited participant may manage own RSVP'
      };
    }
    return { allowed: false, code: 'DENY_PROJECT_ACCESS', reason: 'Only someone who was invited can answer.' };
  }

  const rank = PROJECT_ACCESS_RANK[effectiveAccess];

  switch (action) {
    case 'view_project':
      return rank >= 1
        ? { allowed: true, code: 'ALLOWED', reason: 'Project View or higher' }
        : { allowed: false, code: 'DENY_PROJECT_ACCESS', reason: 'You cannot open this Project.' };

    case 'edit_content':
    case 'edit_metadata':
    case 'manage_sources':
    case 'manage_project_groups':
    case 'cancel_or_delete_task':
      return rank >= 2
        ? { allowed: true, code: 'ALLOWED', reason: 'Project Edit or Full Access' }
        : { allowed: false, code: 'DENY_PROJECT_ACCESS', reason: 'You need Edit or Full Access in this Project.' };

    case 'manage_project_access':
    case 'manage_project_team':
    case 'discard_disconnected_metadata':
    case 'archive_or_delete_project':
    case 'restore_project':
    case 'move_project_hierarchy':
    case 'export_project_data':
    case 'delete_from_storage':
      return rank >= 3
        ? { allowed: true, code: 'ALLOWED', reason: 'Project Full Access' }
        : { allowed: false, code: 'DENY_PROJECT_ACCESS', reason: 'You need Full Access in this Project.' };
  }
}

/**
 * Dual-authority enforcement for physical file actions (Product §§10-15, 22; Tech §7.3):
 * Product role/Full Access NEVER overrides missing storage/provider permissions.
 */
export function canPerformPhysicalStorageAction(params: {
  effectiveProjectAccess: ProjectAccessLevel | 'none';
  orgLifecycle: OrganisationLifecycle;
  providerAuthority: ProviderAuthoritySnapshot;
  operation: PhysicalOperationKind;
}): PolicyDecision {
  const { effectiveProjectAccess, orgLifecycle, providerAuthority, operation } = params;

  if (orgLifecycle === 'deleted') {
    return { allowed: false, code: 'DENY_ORG_DELETED', reason: 'This Organisation was deleted.' };
  }
  if (orgLifecycle === 'pending_deletion') {
    return {
      allowed: false,
      code: 'DENY_ORG_PENDING_DELETION',
      reason: 'This Organisation is being deleted. Only its Primary Owner can still open it.'
    };
  }

  // Open File remains permitted in Restricted mode if product view + physical read are both valid!
  if (operation === 'open') {
    if (PROJECT_ACCESS_RANK[effectiveProjectAccess] < 1) {
      return { allowed: false, code: 'DENY_PROJECT_ACCESS', reason: 'You cannot open this Project.' };
    }
    if (!providerAuthority.providerConnected || !providerAuthority.canRead) {
      return {
        allowed: false,
        code: 'DENY_PROVIDER_AUTHORITY',
        reason: 'Your storage does not let you open this.'
      };
    }
    return { allowed: true, code: 'ALLOWED', reason: 'Both product read and provider read verified' };
  }

  if (orgLifecycle === 'restricted') {
    return {
      allowed: false,
      code: 'DENY_RESTRICTED_READ_ONLY',
      reason: 'This Organisation is read-only now, so nothing can be changed. An Owner can renew it in Subscription & Billing.'
    };
  }

  if (operation === 'delete_from_storage') {
    if (effectiveProjectAccess !== 'full') {
      return {
        allowed: false,
        code: 'DENY_PROJECT_ACCESS',
        reason: 'You need Full Access in this Project to delete a file from storage.'
      };
    }
    if (!providerAuthority.providerConnected || !providerAuthority.canDelete) {
      return {
        allowed: false,
        code: 'DENY_PROVIDER_AUTHORITY',
        reason: 'Your storage does not let you delete this.'
      };
    }
    return {
      allowed: true,
      code: 'ALLOWED',
      reason: 'Project Full Access and provider delete authority both verified'
    };
  }

  // create_folder | rename | copy | move
  if (PROJECT_ACCESS_RANK[effectiveProjectAccess] < 2) {
    return {
      allowed: false,
      code: 'DENY_PROJECT_ACCESS',
      reason: 'You need Edit or Full Access in this Project.'
    };
  }
  if (!providerAuthority.providerConnected || !providerAuthority.canWrite) {
    return {
      allowed: false,
      code: 'DENY_PROVIDER_AUTHORITY',
      reason: 'Your storage does not let you change this.'
    };
  }
  return {
    allowed: true,
    code: 'ALLOWED',
    reason: 'Project Edit/Full and provider write authority verified'
  };
}

export function canAccessExport(params: {
  actor: PolicyActorContext;
  orgLifecycle: OrganisationLifecycle;
  scope: ExportScopeKind;
  targetOwnerAccountId?: AccountId;
  effectiveProjectAccess?: ProjectAccessLevel | 'none';
}): PolicyDecision {
  const { actor, orgLifecycle, scope, targetOwnerAccountId, effectiveProjectAccess } = params;

  if (orgLifecycle === 'deleted') {
    return { allowed: false, code: 'DENY_ORG_DELETED', reason: 'This Organisation was deleted.' };
  }

  if (scope === 'personal') {
    if (!targetOwnerAccountId || actor.accountId !== targetOwnerAccountId) {
      return {
        allowed: false,
        code: 'DENY_PRIVATE_OWNER_ONLY',
        reason: 'You can only export your own data.'
      };
    }
    return { allowed: true, code: 'ALLOWED', reason: 'Personal export permitted to account owner' };
  }

  if (scope === 'organisation') {
    if (orgLifecycle === 'pending_deletion') {
      return actor.isPrimaryOwner && actor.role === 'owner'
        ? { allowed: true, code: 'ALLOWED', reason: 'Primary Owner recovery export permitted' }
        : {
            allowed: false,
            code: 'DENY_PRIMARY_OWNER_ONLY',
            reason: 'Only the Primary Owner can do this.'
          };
    }
    return actor.role === 'admin' || actor.role === 'owner'
      ? { allowed: true, code: 'ALLOWED', reason: 'Organisation export permitted for Admin/Owner' }
      : { allowed: false, code: 'DENY_INSUFFICIENT_ROLE', reason: 'Only an Admin or Owner can do this.' };
  }

  // scope === 'project'
  if (effectiveProjectAccess === 'full') {
    if (orgLifecycle === 'pending_deletion' && !actor.isPrimaryOwner) {
      return {
        allowed: false,
        code: 'DENY_ORG_PENDING_DELETION',
        reason: 'Only the Primary Owner can do this.'
      };
    }
    return { allowed: true, code: 'ALLOWED', reason: 'Project export permitted for Project Full Access' };
  }

  return {
    allowed: false,
    code: 'DENY_PROJECT_ACCESS',
    reason: 'You need Full Access in this Project to export it.'
  };
}
