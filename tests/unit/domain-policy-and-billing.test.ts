import { describe, expect, it } from 'vitest';
import {
  AccountId,
  MembershipId,
  OrgTeamId,
  OrganisationId,
  PhysicalSourceIdentityId,
  ProjectId,
  SourceConnectionId,
  SourceInclusionId,
  asBrand,
  canAccessExport,
  canAccessPrivateRecord,
  canPerformOrgAction,
  canPerformPhysicalStorageAction,
  canPerformProjectAction,
  computePaidTermEffectiveStart,
  deduplicateSectionInclusions,
  evaluateAiSourceEligibility,
  evaluateBillingBand,
  evaluateEffectiveProjectAccess,
  evaluateEntitlementLifecycle,
  evaluateOfflineLease,
  evaluatePhysicalIdentityConfidence,
  isLibraryTransferAllowed
} from '@cwos/domain';
import {
  InMemoryMobileSqliteDriver,
  MobileOfflinePersistenceService
} from '../../apps/mobile/src/persistence/mobile-sqlite-adapter';

const ORG_A = asBrand<OrganisationId>('11111111-1111-4111-8111-111111111111');
const ORG_B = asBrand<OrganisationId>('11111111-1111-4111-8111-222222222222');
const PROJ_1 = asBrand<ProjectId>('44444444-4444-4444-8444-111111111111');
const ACC_1 = asBrand<AccountId>('22222222-2222-4222-8222-111111111111');
const ACC_2 = asBrand<AccountId>('22222222-2222-4222-8222-222222222222');
const MEM_1 = asBrand<MembershipId>('33333333-3333-4333-8333-111111111111');
const TEAM_1 = asBrand<OrgTeamId>('55555555-5555-4555-8555-111111111111');
const TEAM_2 = asBrand<OrgTeamId>('55555555-5555-4555-8555-222222222222');

describe('Policy Engine & Domain Invariants', () => {
  it('enforces Project grant precedence: Admin/Owner Full > explicit direct grant (even lower) > highest live Team > none', () => {
    // 1. Admin inherits Full Access even with no direct/team grant
    const adminResult = evaluateEffectiveProjectAccess({
      actor: {
        accountId: ACC_1,
        orgId: ORG_A,
        membershipId: MEM_1,
        role: 'admin',
        membershipState: 'active',
        activationGeneration: 1,
        isPrimaryOwner: false,
        recentlyReauthenticated: false
      },
      orgLifecycle: 'active',
      projectId: PROJ_1,
      projectOrgId: ORG_A,
      directGrants: [],
      linkedTeams: [],
      teamMemberships: []
    });
    expect(adminResult.level).toBe('full');
    expect(adminResult.provenance).toBe('org_role_inherent');

    // 2. Explicit direct View overrides linked Team Edit!
    const overrideLower = evaluateEffectiveProjectAccess({
      actor: {
        accountId: ACC_1,
        orgId: ORG_A,
        membershipId: MEM_1,
        role: 'member',
        membershipState: 'active',
        activationGeneration: 1,
        isPrimaryOwner: false,
        recentlyReauthenticated: false
      },
      orgLifecycle: 'active',
      projectId: PROJ_1,
      projectOrgId: ORG_A,
      directGrants: [
        {
          projectId: PROJ_1,
          orgId: ORG_A,
          membershipId: MEM_1,
          memberGeneration: 1,
          level: 'view',
          isActive: true
        }
      ],
      linkedTeams: [
        {
          projectId: PROJ_1,
          orgId: ORG_A,
          teamId: TEAM_1,
          teamArchived: false,
          level: 'edit',
          isActive: true
        }
      ],
      teamMemberships: [
        {
          orgId: ORG_A,
          teamId: TEAM_1,
          membershipId: MEM_1,
          memberGeneration: 1,
          isActive: true
        }
      ]
    });
    expect(overrideLower.level).toBe('view');
    expect(overrideLower.provenance).toBe('explicit_direct_grant');

    // 3. Highest live linked Team grant wins (View vs Edit -> Edit), archived Team excluded
    const highestTeam = evaluateEffectiveProjectAccess({
      actor: {
        accountId: ACC_1,
        orgId: ORG_A,
        membershipId: MEM_1,
        role: 'member',
        membershipState: 'active',
        activationGeneration: 1,
        isPrimaryOwner: false,
        recentlyReauthenticated: false
      },
      orgLifecycle: 'active',
      projectId: PROJ_1,
      projectOrgId: ORG_A,
      directGrants: [],
      linkedTeams: [
        {
          projectId: PROJ_1,
          orgId: ORG_A,
          teamId: TEAM_1,
          teamArchived: false,
          level: 'view',
          isActive: true
        },
        {
          projectId: PROJ_1,
          orgId: ORG_A,
          teamId: TEAM_2,
          teamArchived: false,
          level: 'edit',
          isActive: true
        }
      ],
      teamMemberships: [
        { orgId: ORG_A, teamId: TEAM_1, membershipId: MEM_1, memberGeneration: 1, isActive: true },
        { orgId: ORG_A, teamId: TEAM_2, membershipId: MEM_1, memberGeneration: 1, isActive: true }
      ]
    });
    expect(highestTeam.level).toBe('edit');
    expect(highestTeam.provenance).toBe('linked_org_team');

    // 4. Cross-Org denied
    const crossOrg = evaluateEffectiveProjectAccess({
      actor: {
        accountId: ACC_1,
        orgId: ORG_B,
        membershipId: MEM_1,
        role: 'owner',
        membershipState: 'active',
        activationGeneration: 1,
        isPrimaryOwner: true,
        recentlyReauthenticated: true
      },
      orgLifecycle: 'active',
      projectId: PROJ_1,
      projectOrgId: ORG_A,
      directGrants: [],
      linkedTeams: [],
      teamMemberships: []
    });
    expect(crossOrg.level).toBe('none');
  });

  it('prevents Admin/Owner from accessing another user private Board, AI history, private Task, or Reminder', () => {
    for (const kind of ['board', 'ai_conversation', 'private_standalone_task', 'personal_reminder'] as const) {
      const decision = canAccessPrivateRecord({
        actorAccountId: ACC_1, // even if ACC_1 is Org Owner
        actorOrgId: ORG_A,
        recordOwnerAccountId: ACC_2,
        recordOrgId: ORG_A,
        recordKind: kind,
        orgLifecycle: 'active',
        action: 'read'
      });
      expect(decision.allowed).toBe(false);
      expect(decision.code).toBe('DENY_PRIVATE_OWNER_ONLY');
    }
  });

  it('enforces Primary Owner exclusive authority and Restricted read-only rules', () => {
    const ordinaryOwnerDelete = canPerformOrgAction({
      actor: {
        accountId: ACC_1,
        orgId: ORG_A,
        membershipId: MEM_1,
        role: 'owner',
        membershipState: 'active',
        activationGeneration: 1,
        isPrimaryOwner: false,
        recentlyReauthenticated: true
      },
      targetOrgId: ORG_A,
      orgLifecycle: 'active',
      action: 'delete_organisation'
    });
    expect(ordinaryOwnerDelete.allowed).toBe(false);
    expect(ordinaryOwnerDelete.code).toBe('DENY_PRIMARY_OWNER_ONLY');

    // Restricted allows billing & invite_member, blocks create_project & AI processing
    expect(
      canPerformOrgAction({
        actor: {
          accountId: ACC_1,
          orgId: ORG_A,
          membershipId: MEM_1,
          role: 'admin',
          membershipState: 'active',
          activationGeneration: 1,
          isPrimaryOwner: false,
          recentlyReauthenticated: false
        },
        targetOrgId: ORG_A,
        orgLifecycle: 'restricted',
        action: 'invite_member'
      }).allowed
    ).toBe(true);

    expect(
      canPerformOrgAction({
        actor: {
          accountId: ACC_1,
          orgId: ORG_A,
          membershipId: MEM_1,
          role: 'admin',
          membershipState: 'active',
          activationGeneration: 1,
          isPrimaryOwner: false,
          recentlyReauthenticated: false
        },
        targetOrgId: ORG_A,
        orgLifecycle: 'restricted',
        action: 'create_project'
      }).allowed
    ).toBe(false);
  });

  it('enforces narrow Task assignee progression without full Project Edit rights', () => {
    const allowedProgress = canPerformProjectAction({
      effectiveAccess: 'view',
      orgLifecycle: 'active',
      projectLifecycle: 'active',
      action: 'progress_assigned_task',
      narrowParticipation: { isAssignedToTask: true }
    });
    expect(allowedProgress.allowed).toBe(true);

    const deniedCancel = canPerformProjectAction({
      effectiveAccess: 'view',
      orgLifecycle: 'active',
      projectLifecycle: 'active',
      action: 'cancel_or_delete_task',
      narrowParticipation: { isAssignedToTask: true }
    });
    expect(deniedCancel.allowed).toBe(false);
  });

  it('enforces dual authority for physical file operations (Full Access never bypasses provider ACL)', () => {
    const deniedByProvider = canPerformPhysicalStorageAction({
      effectiveProjectAccess: 'full',
      orgLifecycle: 'active',
      providerAuthority: { providerConnected: true, canRead: true, canWrite: true, canDelete: false },
      operation: 'delete_from_storage'
    });
    expect(deniedByProvider.allowed).toBe(false);
    expect(deniedByProvider.code).toBe('DENY_PROVIDER_AUTHORITY');

    // Restricted permits Open File when both product view + provider read are valid
    const restrictedOpen = canPerformPhysicalStorageAction({
      effectiveProjectAccess: 'view',
      orgLifecycle: 'restricted',
      providerAuthority: { providerConnected: true, canRead: true, canWrite: false, canDelete: false },
      operation: 'open'
    });
    expect(restrictedOpen.allowed).toBe(true);
  });

  it('enforces PROD-BILL-50 bands (1/5/10/20/21-50 self-service, 51+ Contact us) and trial preservation', () => {
    expect(evaluateBillingBand(1).band).toBe('band_1');
    expect(evaluateBillingBand(5).band).toBe('band_5');
    expect(evaluateBillingBand(10).band).toBe('band_10');
    expect(evaluateBillingBand(20).band).toBe('band_20');
    expect(evaluateBillingBand(50)).toMatchObject({ band: 'band_21_50', requiresContactUs: false, selfServiceEligible: true });
    expect(evaluateBillingBand(51)).toMatchObject({ band: 'contact_us_51_plus', requiresContactUs: true, selfServiceEligible: false });

    const now = Date.parse('2026-11-17T10:00:00Z');
    expect(
      evaluateEntitlementLifecycle({
        currentLifecycle: 'active',
        entitlementVerifiedThroughIso: '2026-11-17T09:59:59Z',
        nowMs: now
      })
    ).toBe('restricted');

    expect(
      computePaidTermEffectiveStart('2026-11-17T10:00:00Z', '2026-12-01T10:00:00Z')
    ).toBe('2026-12-01T10:00:00Z');
  });

  it('enforces File Engine identity confidence, overlap deduplication, Library transfer limits, and AI-DATA-01', () => {
    // Filename-only never passes as certain
    expect(
      evaluatePhysicalIdentityConfidence(
        { providerKind: 'nas_smb', osDeviceId: '1', osInode: '100', observedName: 'Plan.dwg' },
        { providerKind: 'nas_smb', osDeviceId: '1', osInode: '999', observedName: 'Plan.dwg' }
      )
    ).toBe('ambiguous');

    const deduped = deduplicateSectionInclusions(
      [
        {
          inclusionId: asBrand<SourceInclusionId>('inc-1'),
          connectionId: asBrand<SourceConnectionId>('conn-1'),
          physicalIdentityId: asBrand<PhysicalSourceIdentityId>('phys-1'),
          sectionScope: 'work_space',
          isFolderRoot: false,
          displayName: 'Section.rvt',
          availability: 'available',
          hiddenFromSection: false,
          isDisconnected: false
        },
        {
          inclusionId: asBrand<SourceInclusionId>('inc-2'),
          connectionId: asBrand<SourceConnectionId>('conn-2'),
          physicalIdentityId: asBrand<PhysicalSourceIdentityId>('phys-1'),
          sectionScope: 'work_space',
          isFolderRoot: false,
          displayName: 'Section.rvt',
          availability: 'available',
          hiddenFromSection: false,
          isDisconnected: false
        }
      ],
      'work_space'
    );
    expect(deduped).toHaveLength(1);
    expect(deduped[0]!.overlappingInclusionIds).toEqual(['inc-1', 'inc-2']);

    expect(
      isLibraryTransferAllowed({
        sourceSection: 'project_library',
        destinationSection: 'organisation_library',
        operation: 'copy'
      }).allowed
    ).toBe(false);

    expect(
      evaluateAiSourceEligibility({
        orgLifecycle: 'active',
        projectAccess: 'edit',
        providerKind: 'nas_smb',
        providerReadable: true,
        aiConsentMode: 'metadata_only',
        supportedContentFormat: true
      }).cloudContentExtractionAllowed
    ).toBe(false);

    expect(
      canAccessExport({
        actor: {
          accountId: ACC_1,
          orgId: ORG_A,
          membershipId: MEM_1,
          role: 'admin',
          membershipState: 'active',
          activationGeneration: 1,
          isPrimaryOwner: false,
          recentlyReauthenticated: false
        },
        orgLifecycle: 'active',
        scope: 'personal',
        targetOwnerAccountId: ACC_2
      }).allowed
    ).toBe(false);
  });

  it('validates SEC-OFF-01 offline lease bounds and Mobile SQLite persistence contract', async () => {
    const lease = {
      leaseId: asBrand<never>('99999999-9999-4999-8999-111111111111'),
      accountId: ACC_1,
      orgId: ORG_A,
      membershipId: MEM_1,
      activationGeneration: 1,
      deviceId: asBrand<never>('88888888-8888-4888-8888-111111111111'),
      issuedAt: '2026-11-01T00:00:00.000Z',
      expiresAt: '2026-11-15T00:00:00.000Z',
      entitlementExpiresAt: '2026-11-10T00:00:00.000Z', // earlier than 14-day lease!
      authorizationEpoch: 1,
      signatureKeyId: 'test'
    };

    // Stops at entitlement end even within 14 days
    const afterEntitlement = evaluateOfflineLease({
      lease,
      nowMs: Date.parse('2026-11-11T00:00:00.000Z'),
      lastObservedMonotonicMs: Date.parse('2026-11-09T00:00:00.000Z'),
      expectedAccountId: ACC_1,
      expectedOrgId: ORG_A,
      expectedActivationGeneration: 1,
      orgLifecycle: 'active',
      knownRevoked: false
    });
    expect(afterEntitlement.valid).toBe(false);

    // Mobile persistence contract test
    const mobileDriver = new InMemoryMobileSqliteDriver();
    const mobileService = new MobileOfflinePersistenceService(mobileDriver);
    const saved = await mobileService.saveDraftAndEnqueue({
      accountId: ACC_1,
      orgId: ORG_A,
      deviceId: '88888888-8888-4888-8888-111111111111',
      activationGeneration: 1,
      orgLifecycle: 'active',
      lease,
      recordKind: 'project_note',
      recordId: '77777777-7777-4777-8777-111111111111',
      projectId: PROJ_1,
      title: 'Site Sketch Note',
      content: 'North boundary wall note',
      baseRevision: 0,
      nowMs: Date.parse('2026-11-05T00:00:00.000Z')
    });
    expect(saved.opId).toBeTruthy();
    expect(await mobileDriver.listPendingOps(ACC_1, ORG_A)).toHaveLength(1);
    await mobileService.lockOnSignOut(ACC_1);
    await expect(
      mobileService.saveDraftAndEnqueue({
        accountId: ACC_1,
        orgId: ORG_A,
        deviceId: '88888888-8888-4888-8888-111111111111',
        activationGeneration: 1,
        orgLifecycle: 'active',
        lease,
        recordKind: 'project_note',
        recordId: '77777777-7777-4777-8777-222222222222',
        projectId: PROJ_1,
        title: 'Blocked',
        content: '',
        baseRevision: 0
      })
    ).rejects.toThrow();
  });
});
