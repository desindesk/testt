import { MembershipId, OrgTeamId, OrganisationId, ProjectId } from '../identities';
import {
  LinkedTeamGrantInput,
  PolicyActorContext,
  PolicyDecision,
  ProjectDirectGrantInput,
  TeamMembershipInput,
  evaluateEffectiveProjectAccess
} from '../policy/policy-engine';
import { OrganisationLifecycle, OrganisationRole, ProjectAccessLevel } from '../types';

export type EditableProfileField =
  | 'displayName'
  | 'designation'
  | 'phone'
  | 'avatarUrl'
  | 'extension'
  | 'employeeId';

export interface ProfileEditCapability {
  canEditSelfFields: boolean;
  canEditOrgManagedFields: boolean;
  editableFields: EditableProfileField[];
  emailChangeAllowedHere: false;
  emailChangeSurface: 'profile_account_security_only';
}

/**
 * Computes field-level editing rights shared between Home -> People -> Member Details
 * and Profile -> Profile Information (Product §§3A.7, 6.1; UX §§35.1, 39.1).
 * Never permits Admin/Owner or Member Details to mutate another user's canonical Email.
 */
export function resolveProfileEditCapability(params: {
  actor: PolicyActorContext;
  targetMembershipId: MembershipId;
  targetState: 'active' | 'former';
  orgLifecycle: OrganisationLifecycle;
}): ProfileEditCapability {
  const { actor, targetMembershipId, targetState, orgLifecycle } = params;

  if (
    actor.membershipState !== 'active' ||
    targetState !== 'active' ||
    orgLifecycle === 'restricted' ||
    orgLifecycle === 'pending_deletion' ||
    orgLifecycle === 'deleted'
  ) {
    return {
      canEditSelfFields: false,
      canEditOrgManagedFields: false,
      editableFields: [],
      emailChangeAllowedHere: false,
      emailChangeSurface: 'profile_account_security_only'
    };
  }

  const isSelf = actor.membershipId === targetMembershipId;
  const isOrgAdmin = actor.role === 'admin' || actor.role === 'owner';

  const canEditSelfFields = isSelf || isOrgAdmin;
  const canEditOrgManagedFields = isOrgAdmin;

  const editableFields: EditableProfileField[] = [];
  if (canEditSelfFields) {
    editableFields.push('displayName', 'designation', 'phone');
    if (isSelf) {
      editableFields.push('avatarUrl');
    }
  }
  if (canEditOrgManagedFields) {
    editableFields.push('extension', 'employeeId');
  }

  return {
    canEditSelfFields,
    canEditOrgManagedFields,
    editableFields,
    emailChangeAllowedHere: false,
    emailChangeSurface: 'profile_account_security_only'
  };
}

/**
 * Authorises Member <-> Admin role management inside People -> Manage Members.
 * Owners are strictly managed via Owner-only Organisation Management, never here.
 */
export function canChangeMemberRole(params: {
  actor: PolicyActorContext;
  targetOrgId: OrganisationId;
  targetMembershipId: MembershipId;
  targetState: 'active' | 'former';
  targetCurrentRole: OrganisationRole;
  targetIsPrimaryOwner: boolean;
  nextRole: 'member' | 'admin';
  orgLifecycle: OrganisationLifecycle;
}): PolicyDecision {
  const {
    actor,
    targetOrgId,
    targetState,
    targetCurrentRole,
    targetIsPrimaryOwner,
    nextRole,
    orgLifecycle
  } = params;

  if (actor.orgId !== targetOrgId) {
    return { allowed: false, code: 'DENY_CROSS_ORG', reason: 'Cross-organisation access denied' };
  }
  if (actor.membershipState !== 'active') {
    return { allowed: false, code: 'DENY_INACTIVE_MEMBERSHIP', reason: 'Actor membership is inactive' };
  }
  if (orgLifecycle === 'deleted') {
    return { allowed: false, code: 'DENY_ORG_DELETED', reason: 'Organisation is deleted' };
  }
  if (orgLifecycle === 'pending_deletion') {
    return {
      allowed: false,
      code: 'DENY_ORG_PENDING_DELETION',
      reason: 'Role changes are suspended while Organisation deletion is pending'
    };
  }
  if (orgLifecycle === 'restricted') {
    return {
      allowed: false,
      code: 'DENY_RESTRICTED_READ_ONLY',
      reason: 'Restricted Organisation blocks role changes'
    };
  }
  if (actor.role !== 'admin' && actor.role !== 'owner') {
    return {
      allowed: false,
      code: 'DENY_INSUFFICIENT_ROLE',
      reason: 'Only Organisation Admin or Owner may change Member/Admin roles'
    };
  }
  if (targetState !== 'active') {
    return {
      allowed: false,
      code: 'DENY_INACTIVE_MEMBERSHIP',
      reason: 'Former Members must be reinvited as Member before role changes apply'
    };
  }
  if (targetIsPrimaryOwner || targetCurrentRole === 'owner') {
    return {
      allowed: false,
      code: 'DENY_PRIMARY_OWNER_ONLY',
      reason: 'Owner roles are governed exclusively under Organisation Management by Primary Owner rules'
    };
  }
  if (nextRole !== 'member' && nextRole !== 'admin') {
    return {
      allowed: false,
      code: 'DENY_INSUFFICIENT_ROLE',
      reason: 'Only Member <-> Admin transitions are permitted in People'
    };
  }

  return { allowed: true, code: 'ALLOWED', reason: `Permitted Member/Admin role update (${nextRole})` };
}

export interface TeamLinkedProjectInput {
  projectId: ProjectId;
  projectName: string;
  teamLinkLevel: 'view' | 'edit';
  hasViewerAccess?: boolean;
}

export interface AffectedMemberProjectDelta {
  membershipId: MembershipId;
  displayName: string;
  projectId: ProjectId;
  projectName: string | null;
  beforeLevel: ProjectAccessLevel | 'none';
  afterLevel: ProjectAccessLevel | 'none';
  accessLost: boolean;
  preservedViaOtherPath: boolean;
  preservedReason: string;
  canRetainAsIndividualWithFullAccess: boolean;
  ceasesProjectTeamInvolvement: boolean;
}

export interface TeamMembershipChangeImpactSummary {
  teamId: OrgTeamId;
  teamName: string;
  operation: 'add_members' | 'remove_member' | 'archive_team';
  affectedProjectCount: number;
  accessChanges: AffectedMemberProjectDelta[];
  activeTeamTaskCount: number;
  futureTeamScheduleCount: number;
  requiresConfirmation: boolean;
  summaryText: string;
}

/**
 * Pure Team Impact calculator (Product §§6.2, 8.2; UX §35.4).
 * Reuses evaluateEffectiveProjectAccess BEFORE and AFTER the change so explicit direct grants
 * and surviving linked Teams are honored accurately without guessing or over-claiming loss.
 */
export function computeTeamMembershipChangeImpact(params: {
  orgId: OrganisationId;
  orgLifecycle: OrganisationLifecycle;
  teamId: OrgTeamId;
  teamName: string;
  operation: 'add_members' | 'remove_member' | 'archive_team';
  affectedMembers: ReadonlyArray<{
    membershipId: MembershipId;
    displayName: string;
    role: OrganisationRole;
    activationGeneration: number;
    isPrimaryOwner: boolean;
    hasIndividualProjectTeamEntryOnProjects?: ReadonlySet<ProjectId>;
  }>;
  linkedProjects: readonly TeamLinkedProjectInput[];
  projectDirectGrantsByProject: ReadonlyMap<ProjectId, readonly ProjectDirectGrantInput[]>;
  projectLinkedTeamsByProject: ReadonlyMap<ProjectId, readonly LinkedTeamGrantInput[]>;
  teamMembershipsByMember: ReadonlyMap<MembershipId, readonly TeamMembershipInput[]>;
  activeTeamTaskCount: number;
  futureTeamScheduleCount: number;
}): TeamMembershipChangeImpactSummary {
  const {
    orgId,
    orgLifecycle,
    teamId,
    teamName,
    operation,
    affectedMembers,
    linkedProjects,
    projectDirectGrantsByProject,
    projectLinkedTeamsByProject,
    teamMembershipsByMember,
    activeTeamTaskCount,
    futureTeamScheduleCount
  } = params;

  const deltas: AffectedMemberProjectDelta[] = [];

  for (const member of affectedMembers) {
    const actor: PolicyActorContext = {
      accountId: member.membershipId as never,
      orgId,
      membershipId: member.membershipId,
      role: member.role,
      membershipState: 'active',
      activationGeneration: member.activationGeneration,
      isPrimaryOwner: member.isPrimaryOwner,
      recentlyReauthenticated: false
    };

    const currentTeamMemberships = teamMembershipsByMember.get(member.membershipId) ?? [];

    for (const proj of linkedProjects) {
      const directGrants = projectDirectGrantsByProject.get(proj.projectId) ?? [];
      const linkedTeams = projectLinkedTeamsByProject.get(proj.projectId) ?? [];

      let beforeTeamMemberships = currentTeamMemberships;
      let afterTeamMemberships = currentTeamMemberships;
      let afterLinkedTeams = linkedTeams;

      if (operation === 'add_members') {
        const exists = currentTeamMemberships.some(
          (tm) => tm.teamId === teamId && tm.memberGeneration === member.activationGeneration && tm.isActive
        );
        if (!exists) {
          afterTeamMemberships = [
            ...currentTeamMemberships,
            {
              orgId,
              teamId,
              membershipId: member.membershipId,
              memberGeneration: member.activationGeneration,
              isActive: true
            }
          ];
        }
      } else if (operation === 'remove_member') {
        if (
          !currentTeamMemberships.some(
            (tm) => tm.teamId === teamId && tm.memberGeneration === member.activationGeneration && tm.isActive
          )
        ) {
          beforeTeamMemberships = [
            ...currentTeamMemberships,
            {
              orgId,
              teamId,
              membershipId: member.membershipId,
              memberGeneration: member.activationGeneration,
              isActive: true
            }
          ];
        }
        afterTeamMemberships = beforeTeamMemberships.map((tm) =>
          tm.teamId === teamId ? { ...tm, isActive: false } : tm
        );
      } else if (operation === 'archive_team') {
        afterLinkedTeams = linkedTeams.map((lt) =>
          lt.teamId === teamId ? { ...lt, isActive: false, teamArchived: true } : lt
        );
      }

      const before = evaluateEffectiveProjectAccess({
        actor,
        orgLifecycle,
        projectId: proj.projectId,
        projectOrgId: orgId,
        directGrants,
        linkedTeams,
        teamMemberships: beforeTeamMemberships
      });

      const after = evaluateEffectiveProjectAccess({
        actor,
        orgLifecycle,
        projectId: proj.projectId,
        projectOrgId: orgId,
        directGrants,
        linkedTeams: afterLinkedTeams,
        teamMemberships: afterTeamMemberships
      });

      const hasIndividualPT =
        member.hasIndividualProjectTeamEntryOnProjects?.has(proj.projectId) ?? false;
      const otherLinkedTeamActive = afterLinkedTeams.some(
        (lt) =>
          lt.isActive &&
          !lt.teamArchived &&
          afterTeamMemberships.some(
            (tm) =>
              tm.isActive &&
              tm.teamId === lt.teamId &&
              tm.memberGeneration === member.activationGeneration
          )
      );

      const accessLost = before.level !== 'none' && after.level === 'none';
      const ceasesProjectTeamInvolvement =
        operation !== 'add_members' && !hasIndividualPT && !otherLinkedTeamActive;

      const preservedViaOtherPath =
        operation !== 'add_members' && after.level !== 'none';

      let preservedReason = after.level === 'none' ? 'Cannot open this Project any more' : after.reason;
      if (operation === 'add_members' && before.level === after.level && before.provenance === 'explicit_direct_grant') {
        preservedReason = `Has access of their own (${before.level}), and that counts before the Team (${proj.teamLinkLevel})`;
      } else if (operation !== 'add_members' && after.provenance === 'org_role_inherent') {
        preservedReason = `Keeps Full Access as ${member.role === 'owner' ? 'an Owner' : 'an Admin'}`;
      } else if (operation !== 'add_members' && after.provenance === 'explicit_direct_grant') {
        preservedReason = `Keeps access of their own (${after.level})`;
      } else if (operation !== 'add_members' && after.provenance === 'linked_org_team') {
        preservedReason = `Keeps access through another Team (${after.level})`;
      }

      deltas.push({
        membershipId: member.membershipId,
        displayName: member.displayName,
        projectId: proj.projectId,
        projectName: proj.hasViewerAccess === false ? null : proj.projectName,
        beforeLevel: before.level,
        afterLevel: after.level,
        accessLost,
        preservedViaOtherPath,
        preservedReason,
        canRetainAsIndividualWithFullAccess:
          operation === 'remove_member' && (accessLost || ceasesProjectTeamInvolvement),
        ceasesProjectTeamInvolvement
      });
    }
  }

  const lossCount = deltas.filter((d) => d.accessLost).length;
  const downgradeCount = deltas.filter(
    (d) =>
      !d.accessLost &&
      d.beforeLevel !== d.afterLevel &&
      operation !== 'add_members'
  ).length;
  const gainCount = deltas.filter(
    (d) => operation === 'add_members' && d.beforeLevel !== d.afterLevel
  ).length;

  const many = (n: number, noun: string) => `${n} ${noun}${n === 1 ? '' : 's'}`;
  const sentence = (...parts: string[]) => { const text = parts.filter(Boolean).join(', '); return `${text}.`; };
  const teamWork = [activeTeamTaskCount ? many(activeTeamTaskCount, 'Task') : '', futureTeamScheduleCount ? many(futureTeamScheduleCount, 'coming Schedule item') : ''].filter(Boolean).join(' and ');
  let summaryText: string;
  if (operation === 'archive_team') {
    summaryText = sentence(linkedProjects.length ? `“${teamName}” is no longer linked to ${many(linkedProjects.length, 'Project')}` : `“${teamName}” is linked to no Project`, lossCount ? `${lossCount === 1 ? '1 person loses' : `${lossCount} people lose`} access` : '', teamWork ? `${teamWork} will have no Team` : '') + ' You can restore the Team later, and link its Projects again then.';
  } else if (operation === 'remove_member') {
    summaryText = linkedProjects.length ? sentence(`“${teamName}” is linked to ${many(linkedProjects.length, 'Project')}`, lossCount ? `access to ${many(lossCount, 'Project')} ends` : 'nobody loses access', downgradeCount ? `access to ${many(downgradeCount, 'Project')} changes` : '') : `“${teamName}” is linked to no Project, so access does not change.`;
  } else {
    summaryText = sentence(`“${teamName}” is linked to ${many(linkedProjects.length, 'Project')}`, gainCount ? `this gives new access ${gainCount} ${gainCount === 1 ? 'time' : 'times'}` : 'access does not change');
  }

  return {
    teamId,
    teamName,
    operation,
    affectedProjectCount: linkedProjects.length,
    accessChanges: deltas,
    activeTeamTaskCount,
    futureTeamScheduleCount,
    requiresConfirmation:
      linkedProjects.length > 0 || activeTeamTaskCount > 0 || futureTeamScheduleCount > 0,
    summaryText
  };
}
