import { describe, expect, it } from 'vitest';
import {
  AccountId,
  MembershipId,
  OrgTeamId,
  OrganisationId,
  ProjectId,
  asBrand,
  computeMeaningfulProjectInvolvement,
  computeProjectRestoreHierarchyTarget,
  evaluateEffectiveProjectAccess
} from '@cwos/domain';
import {
  AddProjectTeamMembersRequestSchema,
  CreateProjectGroupRequestSchema,
  CreateProjectRequestSchema,
  ReorderProjectHierarchyRequestSchema,
  SetProjectLinkedTeamRequestSchema
} from '@cwos/api-contracts';
import {
  configureSessionPermissions,
  isAllowedSessionPermission
} from '../../apps/desktop/main/lifecycle/window-security';

const ORG_A = asBrand<OrganisationId>('11111111-1111-4111-8111-111111111111');
const PROJ_1 = asBrand<ProjectId>('44444444-4444-4444-8444-111111111111');
const ACC_1 = asBrand<AccountId>('22222222-2222-4222-8222-111111111111');
const MEM_1 = asBrand<MembershipId>('33333333-3333-4333-8333-111111111111');
const TEAM_1 = asBrand<OrgTeamId>('55555555-5555-4555-8555-111111111111');

describe('Phase 05 Domain & Contract Rules — Projects, My Projects, Team & Access', () => {
  it('enforces meaningful involvement for My Projects and excludes Admin inherent or direct-access-only viewers', () => {
    const base = {
      effectiveAccess: 'edit' as const,
      projectLifecycle: 'active' as const,
      isProjectTeamMember: false,
      isViaActiveLinkedTeam: false,
      isActiveCreatorWithAccess: false,
      hasActiveTaskInvolvement: false,
      hasActiveScheduleInvolvement: false
    };

    // Independent Manage Project Access alone -> NOT involved in My Projects
    expect(computeMeaningfulProjectInvolvement(base)).toBe(false);

    // Org Admin / Owner inherent Full Access alone -> NOT involved in My Projects
    expect(
      computeMeaningfulProjectInvolvement({ ...base, effectiveAccess: 'full' })
    ).toBe(false);

    // Each genuine involvement reason qualifies on active Projects with access
    expect(computeMeaningfulProjectInvolvement({ ...base, isProjectTeamMember: true })).toBe(true);
    expect(computeMeaningfulProjectInvolvement({ ...base, isViaActiveLinkedTeam: true })).toBe(true);
    expect(computeMeaningfulProjectInvolvement({ ...base, isActiveCreatorWithAccess: true })).toBe(true);
    expect(computeMeaningfulProjectInvolvement({ ...base, hasActiveTaskInvolvement: true })).toBe(true);
    expect(computeMeaningfulProjectInvolvement({ ...base, hasActiveScheduleInvolvement: true })).toBe(true);

    // Archived or Trashed Projects NEVER appear in My Projects even when involved
    expect(
      computeMeaningfulProjectInvolvement({
        ...base,
        projectLifecycle: 'archived',
        isProjectTeamMember: true
      })
    ).toBe(false);
    expect(
      computeMeaningfulProjectInvolvement({
        ...base,
        projectLifecycle: 'trashed',
        isActiveCreatorWithAccess: true
      })
    ).toBe(false);

    // Zero access excludes from My Projects
    expect(
      computeMeaningfulProjectInvolvement({
        ...base,
        effectiveAccess: 'none',
        hasActiveTaskInvolvement: true
      })
    ).toBe(false);
  });

  it('resolves Project restore hierarchy to previous location, surviving Section, or Ungrouped', () => {
    const survivingSections = new Set(['sec-1']);
    const survivingSubsections = new Map([['sub-1', 'sec-1']]);

    expect(
      computeProjectRestoreHierarchyTarget({
        previousSectionId: 'sec-1',
        previousSubsectionId: 'sub-1',
        survivingSections,
        survivingSubsections
      })
    ).toEqual({ sectionId: 'sec-1', subsectionId: 'sub-1' });

    // Deleted Subsection -> falls back into surviving parent Section
    expect(
      computeProjectRestoreHierarchyTarget({
        previousSectionId: 'sec-1',
        previousSubsectionId: 'sub-deleted',
        survivingSections,
        survivingSubsections
      })
    ).toEqual({ sectionId: 'sec-1', subsectionId: null });

    // Deleted Section -> falls back to Ungrouped
    expect(
      computeProjectRestoreHierarchyTarget({
        previousSectionId: 'sec-deleted',
        previousSubsectionId: 'sub-deleted',
        survivingSections,
        survivingSubsections
      })
    ).toEqual({ sectionId: null, subsectionId: null });
  });

  it('prevents former member generation from inheriting old Project Team or creator grants on reactivation', () => {
    const reactivated = evaluateEffectiveProjectAccess({
      actor: {
        accountId: ACC_1,
        orgId: ORG_A,
        membershipId: MEM_1,
        role: 'member',
        membershipState: 'active',
        activationGeneration: 2,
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
          level: 'full',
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

    expect(reactivated.level).toBe('none');
    expect(reactivated.provenance).toBe('denied');
  });

  it('validates Project creation, Team defaults, and Group/Linked-Team Zod boundaries', () => {
    expect(
      CreateProjectRequestSchema.safeParse({
        idempotencyKey: '11111111-1111-4111-8111-111111111111',
        name: '   '
      }).success
    ).toBe(false);

    expect(
      AddProjectTeamMembersRequestSchema.parse({
        membershipIds: ['33333333-3333-4333-8333-111111111111']
      })
    ).toEqual({
      membershipIds: ['33333333-3333-4333-8333-111111111111'],
      level: 'edit',
      preserveExistingDirectGrants: true
    });

    // Teams can NEVER receive Full Access
    expect(SetProjectLinkedTeamRequestSchema.safeParse({ level: 'full' }).success).toBe(false);

    expect(
      ReorderProjectHierarchyRequestSchema.safeParse({
        sectionIds: ['11111111-1111-4111-8111-111111111111'],
        sectionId: '22222222-2222-4222-8222-222222222222'
      }).success
    ).toBe(false);

    expect(
      CreateProjectGroupRequestSchema.parse({
        name: 'Site Architects',
        memberIds: ['33333333-3333-4333-8333-111111111111']
      }).name
    ).toBe('Site Architects');
  });

  it('enforces default-deny Electron Chromium session permission policy', () => {
    for (const perm of ['media', 'geolocation', 'notifications', 'midi', 'openExternal']) {
      expect(isAllowedSessionPermission(perm)).toBe(false);
    }

    let checkHandler: ((wc: unknown, permission: string) => boolean) | null = null;
    let requestHandler:
      | ((wc: unknown, permission: string, callback: (allowed: boolean) => void) => void)
      | null = null;

    configureSessionPermissions({
      setPermissionCheckHandler: (fn) => {
        checkHandler = fn;
      },
      setPermissionRequestHandler: (fn) => {
        requestHandler = fn;
      }
    });

    expect(checkHandler).not.toBeNull();
    expect(requestHandler).not.toBeNull();
    expect(checkHandler!(null, 'notifications')).toBe(false);

    let granted: boolean | null = null;
    requestHandler!(null, 'media', (allowed) => {
      granted = allowed;
    });
    expect(granted).toBe(false);
  });
});
