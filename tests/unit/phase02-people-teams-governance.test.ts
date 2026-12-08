import { describe, expect, it } from 'vitest';
import {
  AccountId,
  MembershipId,
  OrgTeamId,
  OrganisationId,
  PolicyActorContext,
  ProjectId,
  asBrand,
  canChangeMemberRole,
  canPerformOrgAction,
  computeTeamMembershipChangeImpact,
  resolveProfileEditCapability
} from '@cwos/domain';

const ORG_ID = asBrand<OrganisationId>('11111111-1111-4111-8111-111111111111');
const ADMIN_M_ID = asBrand<MembershipId>('33333333-3333-4333-8333-333333333331');
const MEMBER_M_ID = asBrand<MembershipId>('33333333-3333-4333-8333-333333333332');
const OTHER_M_ID = asBrand<MembershipId>('33333333-3333-4333-8333-333333333333');
const OWNER_M_ID = asBrand<MembershipId>('33333333-3333-4333-8333-333333333334');

function actor(overrides: Partial<PolicyActorContext>): PolicyActorContext {
  return {
    accountId: asBrand<AccountId>('22222222-2222-4222-8222-222222222221'),
    orgId: ORG_ID,
    membershipId: MEMBER_M_ID,
    role: 'member',
    membershipState: 'active',
    activationGeneration: 1,
    isPrimaryOwner: false,
    recentlyReauthenticated: false,
    ...overrides
  };
}

describe('Phase 02 Domain Rules — Profile Field Capabilities, Role Transitions, Exit & Team Impact', () => {
  it('enforces single-source Member Details vs Profile Information field capabilities', () => {
    // Ordinary Member editing own profile: self fields yes, org-managed Extension/EmployeeID no, Email NEVER
    const selfCap = resolveProfileEditCapability({
      actor: actor({ membershipId: MEMBER_M_ID, role: 'member' }),
      targetMembershipId: MEMBER_M_ID,
      targetState: 'active',
      orgLifecycle: 'active'
    });
    expect(selfCap.canEditSelfFields).toBe(true);
    expect(selfCap.canEditOrgManagedFields).toBe(false);
    expect(selfCap.editableFields).toEqual(['displayName', 'designation', 'phone', 'avatarUrl']);
    expect(selfCap.emailChangeAllowedHere).toBe(false);

    // Ordinary Member viewing colleague: read-only
    const peerCap = resolveProfileEditCapability({
      actor: actor({ membershipId: MEMBER_M_ID, role: 'member' }),
      targetMembershipId: OTHER_M_ID,
      targetState: 'active',
      orgLifecycle: 'active'
    });
    expect(peerCap.editableFields).toEqual([]);

    // Admin editing another Member: allowed professional + org-managed fields, never avatar or email
    const adminEditOther = resolveProfileEditCapability({
      actor: actor({ membershipId: ADMIN_M_ID, role: 'admin' }),
      targetMembershipId: MEMBER_M_ID,
      targetState: 'active',
      orgLifecycle: 'active'
    });
    expect(adminEditOther.canEditSelfFields).toBe(true);
    expect(adminEditOther.canEditOrgManagedFields).toBe(true);
    expect(adminEditOther.editableFields).toEqual([
      'displayName',
      'designation',
      'phone',
      'extension',
      'employeeId'
    ]);
    expect(adminEditOther.emailChangeAllowedHere).toBe(false);

    // Restricted Org disables edits cleanly
    const restrictedSelf = resolveProfileEditCapability({
      actor: actor({ membershipId: MEMBER_M_ID, role: 'member' }),
      targetMembershipId: MEMBER_M_ID,
      targetState: 'active',
      orgLifecycle: 'restricted'
    });
    expect(restrictedSelf.editableFields).toEqual([]);
  });

  it('governs Member <-> Admin role management and strictly excludes Owners', () => {
    expect(
      canChangeMemberRole({
        actor: actor({ membershipId: ADMIN_M_ID, role: 'admin' }),
        targetOrgId: ORG_ID,
        targetMembershipId: MEMBER_M_ID,
        targetState: 'active',
        targetCurrentRole: 'member',
        targetIsPrimaryOwner: false,
        nextRole: 'admin',
        orgLifecycle: 'active'
      }).allowed
    ).toBe(true);

    // Admin cannot touch Owner roles via Manage Members
    const adminTouchesOwner = canChangeMemberRole({
      actor: actor({ membershipId: ADMIN_M_ID, role: 'admin' }),
      targetOrgId: ORG_ID,
      targetMembershipId: OWNER_M_ID,
      targetState: 'active',
      targetCurrentRole: 'owner',
      targetIsPrimaryOwner: false,
      nextRole: 'admin',
      orgLifecycle: 'active'
    });
    expect(adminTouchesOwner.allowed).toBe(false);
    expect(adminTouchesOwner.code).toBe('DENY_PRIMARY_OWNER_ONLY');

    // Member cannot promote anyone
    const memberPromote = canChangeMemberRole({
      actor: actor({ membershipId: MEMBER_M_ID, role: 'member' }),
      targetOrgId: ORG_ID,
      targetMembershipId: OTHER_M_ID,
      targetState: 'active',
      targetCurrentRole: 'member',
      targetIsPrimaryOwner: false,
      nextRole: 'admin',
      orgLifecycle: 'active'
    });
    expect(memberPromote.allowed).toBe(false);
    expect(memberPromote.code).toBe('DENY_INSUFFICIENT_ROLE');

    // Restricted mode blocks role transitions
    const restrictedRole = canChangeMemberRole({
      actor: actor({ membershipId: OWNER_M_ID, role: 'owner' }),
      targetOrgId: ORG_ID,
      targetMembershipId: MEMBER_M_ID,
      targetState: 'active',
      targetCurrentRole: 'member',
      targetIsPrimaryOwner: false,
      nextRole: 'admin',
      orgLifecycle: 'restricted'
    });
    expect(restrictedRole.allowed).toBe(false);
    expect(restrictedRole.code).toBe('DENY_RESTRICTED_READ_ONLY');
  });

  it('governs Leave Organisation (including Restricted allowlist) and Primary Owner safeguard', () => {
    // Member can leave even during Restricted mode
    expect(
      canPerformOrgAction({
        actor: actor({ role: 'member' }),
        targetOrgId: ORG_ID,
        orgLifecycle: 'restricted',
        action: 'leave_organisation'
      }).allowed
    ).toBe(true);

    // Primary Owner cannot leave before transfer
    const poLeave = canPerformOrgAction({
      actor: actor({ role: 'owner', isPrimaryOwner: true, recentlyReauthenticated: true }),
      targetOrgId: ORG_ID,
      orgLifecycle: 'active',
      action: 'leave_organisation'
    });
    expect(poLeave.allowed).toBe(false);
    expect(poLeave.code).toBe('DENY_PRIMARY_OWNER_ONLY');

    // Non-Primary Owner leaving requires fresh reauthentication
    const nonPoLeaveNoReauth = canPerformOrgAction({
      actor: actor({ role: 'owner', isPrimaryOwner: false, recentlyReauthenticated: false }),
      targetOrgId: ORG_ID,
      orgLifecycle: 'active',
      action: 'leave_organisation'
    });
    expect(nonPoLeaveNoReauth.allowed).toBe(false);
    expect(nonPoLeaveNoReauth.code).toBe('DENY_REAUTH_REQUIRED');

    expect(
      canPerformOrgAction({
        actor: actor({ role: 'owner', isPrimaryOwner: false, recentlyReauthenticated: true }),
        targetOrgId: ORG_ID,
        orgLifecycle: 'active',
        action: 'voluntary_step_down_owner'
      }).allowed
    ).toBe(true);
  });

  it('computes consolidated Team Impact accurately across multi-Team fallback, direct-lower override & Archive', () => {
    const teamA = asBrand<OrgTeamId>('55555555-5555-4555-8555-555555555551');
    const teamB = asBrand<OrgTeamId>('55555555-5555-4555-8555-555555555552');
    const proj1 = asBrand<ProjectId>('44444444-4444-4444-8444-444444444441');
    const proj2 = asBrand<ProjectId>('44444444-4444-4444-8444-444444444442');

    // Proj1: Team A (view) + Team B (edit) -> removing Member from Team A retains 'edit' via Team B
    // Proj2: Team A (edit) + Explicit direct 'view' grant -> removing Member from Team A retains 'view' via direct grant,
    //        but ceases Project Team participation if no direct Project Team row exists!
    const impact = computeTeamMembershipChangeImpact({
      orgId: ORG_ID,
      orgLifecycle: 'active',
      teamId: teamA,
      teamName: 'Architecture',
      operation: 'remove_member',
      affectedMembers: [
        {
          membershipId: MEMBER_M_ID,
          displayName: 'Maya',
          role: 'member',
          activationGeneration: 1,
          isPrimaryOwner: false
        }
      ],
      linkedProjects: [
        { projectId: proj1, projectName: 'Civic Museum', teamLinkLevel: 'view', hasViewerAccess: true },
        { projectId: proj2, projectName: 'Studio Loft', teamLinkLevel: 'edit', hasViewerAccess: true }
      ],
      projectDirectGrantsByProject: new Map([
        [proj1, []],
        [
          proj2,
          [
            {
              projectId: proj2,
              orgId: ORG_ID,
              membershipId: MEMBER_M_ID,
              memberGeneration: 1,
              level: 'view',
              isActive: true
            }
          ]
        ]
      ]),
      projectLinkedTeamsByProject: new Map([
        [
          proj1,
          [
            { projectId: proj1, orgId: ORG_ID, teamId: teamA, teamArchived: false, level: 'view', isActive: true },
            { projectId: proj1, orgId: ORG_ID, teamId: teamB, teamArchived: false, level: 'edit', isActive: true }
          ]
        ],
        [
          proj2,
          [{ projectId: proj2, orgId: ORG_ID, teamId: teamA, teamArchived: false, level: 'edit', isActive: true }]
        ]
      ]),
      teamMembershipsByMember: new Map([
        [
          MEMBER_M_ID,
          [
            { orgId: ORG_ID, teamId: teamA, membershipId: MEMBER_M_ID, memberGeneration: 1, isActive: true },
            { orgId: ORG_ID, teamId: teamB, membershipId: MEMBER_M_ID, memberGeneration: 1, isActive: true }
          ]
        ]
      ]),
      activeTeamTaskCount: 2,
      futureTeamScheduleCount: 1
    });

    expect(impact.affectedProjectCount).toBe(2);
    expect(impact.requiresConfirmation).toBe(true);
    expect(impact.activeTeamTaskCount).toBe(2);
    expect(impact.futureTeamScheduleCount).toBe(1);

    const p1Delta = impact.accessChanges.find((d) => d.projectId === proj1)!;
    expect(p1Delta.beforeLevel).toBe('edit');
    expect(p1Delta.afterLevel).toBe('edit');
    expect(p1Delta.accessLost).toBe(false);
    expect(p1Delta.preservedViaOtherPath).toBe(true);
    expect(p1Delta.ceasesProjectTeamInvolvement).toBe(false);

    const p2Delta = impact.accessChanges.find((d) => d.projectId === proj2)!;
    expect(p2Delta.beforeLevel).toBe('view');
    expect(p2Delta.afterLevel).toBe('view');
    expect(p2Delta.accessLost).toBe(false);
    expect(p2Delta.ceasesProjectTeamInvolvement).toBe(true);
    expect(p2Delta.canRetainAsIndividualWithFullAccess).toBe(true);
  });
});
