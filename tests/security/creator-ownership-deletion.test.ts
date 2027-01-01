import { describe, expect, it } from 'vitest';
import {
  evaluateCreatorDeletion,
  evaluateNestedDeletion,
  type CreatorDeletionActor,
  type CreatorTrackedRecord,
} from '@cwos/domain';

const ORG_A = 'org-a';
const ORG_B = 'org-b';

const actor = (role: CreatorDeletionActor['role'], id: string, overrides: Partial<CreatorDeletionActor> = {}): CreatorDeletionActor => ({
  accountId: `acc-${id}`,
  membershipId: `mem-${id}`,
  role,
  membershipActive: true,
  organisationId: ORG_A,
  organisationLifecycle: 'active',
  ...overrides,
});

const primaryOwner = actor('owner', 'owner-1');
const admin = actor('admin', 'admin-1');
const memberA = actor('member', 'member-a');
const memberB = actor('member', 'member-b');
const formerMember = actor('member', 'member-a', { membershipActive: false });

describe('Universal Creator-Based Deletion & Nested Ownership Protection', () => {
  it('allows Member A to delete their own project, folder, group, and subgroup', () => {
    for (const kind of ['project', 'folder', 'group', 'subgroup', 'section'] as const) {
      const rec: CreatorTrackedRecord = { id: `${kind}-1`, kind, organisationId: ORG_A, createdByAccountId: memberA.accountId };
      expect(evaluateCreatorDeletion(memberA, rec).allowed).toBe(true);
    }
  });

  it('denies Member B from deleting Member A project, folder, group, or subgroup', () => {
    for (const kind of ['project', 'folder', 'group', 'subgroup'] as const) {
      const rec: CreatorTrackedRecord = { id: `${kind}-1`, kind, organisationId: ORG_A, createdByAccountId: memberA.accountId };
      const res = evaluateCreatorDeletion(memberB, rec);
      expect(res.allowed).toBe(false);
      expect(res.reason).toBe('not_creator');
    }
  });

  it('allows Admin and Owner to delete eligible shared records created by any Member', () => {
    const proj: CreatorTrackedRecord = { id: 'proj-1', kind: 'project', organisationId: ORG_A, createdByAccountId: memberA.accountId };
    expect(evaluateCreatorDeletion(admin, proj).allowed).toBe(true);
    expect(evaluateCreatorDeletion(primaryOwner, proj).allowed).toBe(true);
  });

  it('blocks Member A from recursively deleting a parent folder containing Member B protected subfolder', () => {
    const parentFolder: CreatorTrackedRecord = { id: 'folder-a', kind: 'folder', organisationId: ORG_A, createdByAccountId: memberA.accountId };
    const childFolderB: CreatorTrackedRecord = { id: 'folder-b', kind: 'folder', organisationId: ORG_A, createdByAccountId: memberB.accountId };
    const res = evaluateNestedDeletion(memberA, parentFolder, [childFolderB]);
    expect(res.allowed).toBe(false);
    expect(res.reason).toBe('nested_protected_descendant');
    expect(res.blockedDescendantIds).toEqual(['folder-b']);
  });

  it('blocks Admin/Owner from bypassing physical storage provider permissions', () => {
    const physicalFolder: CreatorTrackedRecord = {
      id: 'phys-1',
      kind: 'folder',
      organisationId: ORG_A,
      createdByAccountId: memberA.accountId,
      isPhysicalStorage: true,
      providerCanDelete: false,
    };
    expect(evaluateCreatorDeletion(admin, physicalFolder).allowed).toBe(false);
    expect(evaluateCreatorDeletion(admin, physicalFolder).reason).toBe('provider_delete_denied');
    expect(evaluateCreatorDeletion(primaryOwner, physicalFolder).allowed).toBe(false);
  });

  it('restricts unattributed legacy records to Admins and Owners', () => {
    const legacy: CreatorTrackedRecord = { id: 'legacy-1', kind: 'project', organisationId: ORG_A, createdByAccountId: null };
    expect(evaluateCreatorDeletion(memberA, legacy).allowed).toBe(false);
    expect(evaluateCreatorDeletion(memberA, legacy).reason).toBe('legacy_unattributed');
    expect(evaluateCreatorDeletion(admin, legacy).allowed).toBe(true);
    expect(evaluateCreatorDeletion(primaryOwner, legacy).allowed).toBe(true);
  });

  it('blocks former/inactive members, cross-organisation access, and Admin access to private personal Boards', () => {
    const ownProj: CreatorTrackedRecord = { id: 'p1', kind: 'project', organisationId: ORG_A, createdByAccountId: memberA.accountId };
    expect(evaluateCreatorDeletion(formerMember, ownProj).allowed).toBe(false);
    expect(evaluateCreatorDeletion(formerMember, ownProj).reason).toBe('membership_inactive');

    const otherOrgProj: CreatorTrackedRecord = { id: 'p2', kind: 'project', organisationId: ORG_B, createdByAccountId: memberA.accountId };
    expect(evaluateCreatorDeletion(primaryOwner, otherOrgProj).allowed).toBe(false);
    expect(evaluateCreatorDeletion(primaryOwner, otherOrgProj).reason).toBe('cross_organisation');

    const privateBoard: CreatorTrackedRecord = {
      id: 'board-1',
      kind: 'personal_board',
      organisationId: ORG_A,
      createdByAccountId: memberA.accountId,
      isPersonalPrivate: true,
    };
    expect(evaluateCreatorDeletion(admin, privateBoard).allowed).toBe(false);
    expect(evaluateCreatorDeletion(admin, privateBoard).reason).toBe('private_personal_boundary');
    expect(evaluateCreatorDeletion(memberA, privateBoard).allowed).toBe(true);
  });
});
