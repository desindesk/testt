import type { OrganisationLifecycle, OrganisationRole } from '../types.js';

export type CreatorManagedRecordKind =
  | 'project'
  | 'folder'
  | 'group'
  | 'subgroup'
  | 'section'
  | 'personal_board';

export interface CreatorDeletionActor {
  accountId: string;
  membershipId: string;
  role: OrganisationRole;
  membershipActive: boolean;
  organisationId: string;
  organisationLifecycle: OrganisationLifecycle;
}

export interface CreatorTrackedRecord {
  id: string;
  kind: CreatorManagedRecordKind;
  organisationId: string;
  /** Trusted backend-assigned creator account ID; null/undefined for unattributed legacy records. */
  createdByAccountId: string | null | undefined;
  /** Optional trusted backend-assigned creator membership ID. */
  createdByMembershipId?: string | null | undefined;
  /** True when the record is private personal content (e.g. personal Board or personal workspace). */
  isPersonalPrivate?: boolean;
  /** True when the operation permanently deletes physical storage content. */
  isPhysicalStorage?: boolean;
  /** Actual OS or cloud storage provider delete authority (required for physical deletion). */
  providerCanDelete?: boolean;
}

export type CreatorDeletionDenialReason =
  | 'membership_inactive'
  | 'organisation_restricted'
  | 'cross_organisation'
  | 'private_personal_boundary'
  | 'legacy_unattributed'
  | 'not_creator'
  | 'nested_protected_descendant'
  | 'provider_delete_denied';

export interface CreatorDeletionDecision {
  allowed: boolean;
  reason?: CreatorDeletionDenialReason;
  message?: string;
  blockedDescendantIds?: string[];
}

const KIND_LABELS: Record<CreatorManagedRecordKind, string> = {
  project: 'project',
  folder: 'folder',
  group: 'group',
  subgroup: 'subgroup',
  section: 'section',
  personal_board: 'personal board',
};

/**
 * Universal Creator-Based Deletion Policy (Product Amendment).
 *
 * - Members may delete eligible projects, folders, groups, subgroups, and sections
 *   they personally created. Being assigned to a project or holding Project Edit/Full
 *   Access does NOT override creator-based deletion restrictions.
 * - Unattributed legacy records (unknown creator) are restricted to Admins/Owners.
 * - Admins and Owners may manage eligible shared organisational records regardless of
 *   creator, but NEVER bypass private personal boundaries or physical storage permissions.
 */
export function evaluateCreatorDeletion(
  actor: CreatorDeletionActor,
  record: CreatorTrackedRecord
): CreatorDeletionDecision {
  if (!actor.membershipActive) {
    return {
      allowed: false,
      reason: 'membership_inactive',
      message: 'Your organisation membership is not active.',
    };
  }

  if (actor.organisationId !== record.organisationId) {
    return {
      allowed: false,
      reason: 'cross_organisation',
      message: 'Cross-organisation deletion is not permitted.',
    };
  }

  if (actor.organisationLifecycle !== 'active') {
    return {
      allowed: false,
      reason: 'organisation_restricted',
      message: 'This organisation is read-only. Destructive actions are disabled.',
    };
  }

  // Private personal records belong strictly to their creator; Admins/Owners never bypass this.
  if (record.isPersonalPrivate || record.kind === 'personal_board') {
    if (!record.createdByAccountId || record.createdByAccountId !== actor.accountId) {
      return {
        allowed: false,
        reason: 'private_personal_boundary',
        message: 'Private personal content can only be deleted by its owner.',
      };
    }
  }

  // Physical storage authority is independent and never bypassed by Admin/Owner roles.
  if (record.isPhysicalStorage && record.providerCanDelete !== true) {
    return {
      allowed: false,
      reason: 'provider_delete_denied',
      message: 'Your storage provider or operating system does not allow deleting this physical item.',
    };
  }

  if (actor.role === 'owner' || actor.role === 'admin') {
    return { allowed: true };
  }

  // Member role: strictly creator-based.
  if (!record.createdByAccountId) {
    return {
      allowed: false,
      reason: 'legacy_unattributed',
      message: `Only an Admin or Owner can delete this ${KIND_LABELS[record.kind]} because its original creator is unknown.`,
    };
  }

  if (record.createdByAccountId !== actor.accountId) {
    return {
      allowed: false,
      reason: 'not_creator',
      message: `Only the creator, an Admin or an Owner can delete this ${KIND_LABELS[record.kind]}.`,
    };
  }

  return { allowed: true };
}

/**
 * Nested Ownership & Deletion Protection.
 *
 * Validates the parent record AND every affected descendant before allowing recursive
 * deletion. A Member cannot recursively delete another member's protected content
 * merely because they created the parent container.
 */
export function evaluateNestedDeletion(
  actor: CreatorDeletionActor,
  parent: CreatorTrackedRecord,
  descendants: readonly CreatorTrackedRecord[]
): CreatorDeletionDecision {
  const parentDecision = evaluateCreatorDeletion(actor, parent);
  if (!parentDecision.allowed) return parentDecision;

  const blockedDescendantIds: string[] = [];
  for (const child of descendants) {
    const childDecision = evaluateCreatorDeletion(actor, child);
    if (!childDecision.allowed) {
      blockedDescendantIds.push(child.id);
    }
  }

  if (blockedDescendantIds.length > 0) {
    return {
      allowed: false,
      reason: 'nested_protected_descendant',
      blockedDescendantIds,
      message: `Cannot delete this ${KIND_LABELS[parent.kind]} because it contains protected items created by another member or restricted by storage permissions.`,
    };
  }

  return { allowed: true };
}
