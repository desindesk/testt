import { OrganisationLifecycle, ProjectAccessLevel } from '../types';

export const NATIVE_TRASH_RETENTION_DAYS = 30;
export const ORG_PENDING_DELETION_RETENTION_DAYS = 30;
export const COMMERCIAL_RESTRICTED_RETENTION_DAYS = 90;

export type RetentionClockKind =
  | 'native_trash'
  | 'org_pending_deletion'
  | 'commercial_restricted';

/**
 * Phase 24 §§19–21: Keep native-record Trash (30d), voluntary Organisation deletion (30d),
 * and commercial Restricted retention (90d) as strictly distinct clocks.
 */
export function computeScheduledRemovalIso(
  clockStartedAtIso: string,
  kind: RetentionClockKind
): string {
  const days =
    kind === 'commercial_restricted'
      ? COMMERCIAL_RESTRICTED_RETENTION_DAYS
      : kind === 'org_pending_deletion'
        ? ORG_PENDING_DELETION_RETENTION_DAYS
        : NATIVE_TRASH_RETENTION_DAYS;
  const startMs = Date.parse(clockStartedAtIso);
  return new Date(startMs + days * 24 * 60 * 60 * 1000).toISOString();
}

export interface ProjectRestoreChildCandidate {
  id: string;
  kind: 'note' | 'task' | 'event' | 'meeting' | 'source_inclusion' | 'project_contact_link';
  deletedWithParent: boolean;
  dependencyStillValid: boolean;
  missingDependencyReason?: string;
}

export interface ProjectRestorePlan {
  allowed: boolean;
  reason: string;
  projectId: string;
  restoredParentGroupId: string | null;
  restorableChildIds: string[];
  skippedIndependentChildIds: string[];
  missingDependencies: Array<{ childId: string; reason: string }>;
  isPartialRestore: boolean;
  physicalFilesUntouched: true;
  neverResendsInvitations: true;
  neverReplaysSkippedReminders: true;
}

/**
 * Phase 24 §§9–10: Dependency-aware Project Restore planner.
 * - Requires current Full Access, active Organisation, trashed Project, and unexpired recovery window.
 * - Restores valid children trashed with the parent; never recreates independently deleted children.
 * - Returns an explicit partial-restore summary when any dependency cannot be restored.
 * - Never touches customer-controlled physical files.
 */
export function buildProjectRestorePlan(params: {
  projectId: string;
  orgLifecycle: OrganisationLifecycle;
  projectLifecycle: 'active' | 'archived' | 'trashed';
  actorProjectAccess: ProjectAccessLevel | 'none';
  deletedAtIso: string;
  nowIso: string;
  previousParentGroupId: string | null;
  survivingPermittedGroupIds: Set<string>;
  children: ProjectRestoreChildCandidate[];
}): ProjectRestorePlan {
  const baseFail = (reason: string): ProjectRestorePlan => ({
    allowed: false,
    reason,
    projectId: params.projectId,
    restoredParentGroupId: null,
    restorableChildIds: [],
    skippedIndependentChildIds: [],
    missingDependencies: [],
    isPartialRestore: false,
    physicalFilesUntouched: true,
    neverResendsInvitations: true,
    neverReplaysSkippedReminders: true
  });

  if (params.orgLifecycle !== 'active') {
    return baseFail('Organisation must be active to restore a Project');
  }
  if (params.actorProjectAccess !== 'full') {
    return baseFail('Current Project Full Access is required to restore a Project');
  }
  if (params.projectLifecycle !== 'trashed') {
    return baseFail('Project is not currently in Trash');
  }

  const deadlineIso = computeScheduledRemovalIso(params.deletedAtIso, 'native_trash');
  if (Date.parse(params.nowIso) > Date.parse(deadlineIso)) {
    return baseFail('Project Trash recovery window has expired');
  }

  const restoredParentGroupId =
    params.previousParentGroupId &&
    params.survivingPermittedGroupIds.has(params.previousParentGroupId)
      ? params.previousParentGroupId
      : null;

  const restorableChildIds: string[] = [];
  const skippedIndependentChildIds: string[] = [];
  const missingDependencies: Array<{ childId: string; reason: string }> = [];

  for (const child of params.children) {
    if (!child.deletedWithParent) {
      skippedIndependentChildIds.push(child.id);
      continue;
    }
    if (!child.dependencyStillValid) {
      missingDependencies.push({
        childId: child.id,
        reason: child.missingDependencyReason ?? 'Required dependency no longer valid'
      });
      continue;
    }
    restorableChildIds.push(child.id);
  }

  const isPartialRestore = missingDependencies.length > 0;
  return {
    allowed: true,
    reason: isPartialRestore
      ? 'Project can be restored with partial child/dependency recovery'
      : 'Project and all valid dependencies can be restored',
    projectId: params.projectId,
    restoredParentGroupId,
    restorableChildIds,
    skippedIndependentChildIds,
    missingDependencies,
    isPartialRestore,
    physicalFilesUntouched: true,
    neverResendsInvitations: true,
    neverReplaysSkippedReminders: true
  };
}

/**
 * Phase 24 §11: A Project-owned child cannot be independently restored while its parent Project
 * remains trashed; current online authority and recovery window must also be valid.
 */
export function evaluateChildRestoreEligibility(params: {
  orgLifecycle: OrganisationLifecycle;
  parentProjectLifecycle: 'active' | 'archived' | 'trashed' | null;
  childLifecycle: 'active' | 'trashed';
  hasCurrentAuthority: boolean;
  deletedAtIso: string;
  nowIso: string;
}): {
  allowed: boolean;
  reason: string;
  neverResendsInvitations: true;
  neverReplaysSkippedReminders: true;
  neverRecreatesPhysicalFiles: true;
} {
  const flags = {
    neverResendsInvitations: true as const,
    neverReplaysSkippedReminders: true as const,
    neverRecreatesPhysicalFiles: true as const
  };

  if (params.orgLifecycle !== 'active') {
    return { allowed: false, reason: 'Organisation is not active', ...flags };
  }
  if (params.parentProjectLifecycle === 'trashed') {
    return {
      allowed: false,
      reason: 'Parent Project is trashed; restore the Project first',
      ...flags
    };
  }
  if (params.childLifecycle !== 'trashed') {
    return { allowed: false, reason: 'Record is not in Trash', ...flags };
  }
  if (!params.hasCurrentAuthority) {
    return { allowed: false, reason: 'Current authority is required to restore this record', ...flags };
  }
  const deadlineIso = computeScheduledRemovalIso(params.deletedAtIso, 'native_trash');
  if (Date.parse(params.nowIso) > Date.parse(deadlineIso)) {
    return { allowed: false, reason: 'Recovery window has expired', ...flags };
  }
  return { allowed: true, reason: 'Eligible for authoritative restore', ...flags };
}

/**
 * Phase 24 §23: A stale offline edit arriving after its target or parent is trashed
 * must never resurrect the record; hold it in protected account-isolated quarantine.
 */
export function evaluateOfflineMutationAgainstLifecycle(params: {
  targetLifecycle: 'active' | 'archived' | 'trashed';
  parentLifecycle?: 'active' | 'archived' | 'trashed' | null;
}): { accepted: boolean; action: 'apply' | 'quarantine_protected_draft'; reason: string } {
  if (params.parentLifecycle === 'trashed') {
    return {
      accepted: false,
      action: 'quarantine_protected_draft',
      reason: 'Stale offline mutation cannot resurrect a trashed parent Project'
    };
  }
  if (params.targetLifecycle === 'trashed') {
    return {
      accepted: false,
      action: 'quarantine_protected_draft',
      reason: 'Stale offline mutation cannot resurrect a trashed record'
    };
  }
  return { accepted: true, action: 'apply', reason: 'Target and parent lifecycle allow mutation' };
}

/**
 * Phase 24 §27: Idempotent, lifecycle-aware permanent purge guard.
 * A recovered record or Organisation must never be purged by a stale scheduled job.
 */
export function evaluatePurgeEligibility(params: {
  currentLifecycle: 'active' | 'archived' | 'trashed' | 'pending_deletion';
  scheduledPurgeAtIso: string;
  nowIso: string;
  retentionPolicyApproved: boolean;
}): { eligible: boolean; reason: string } {
  if (params.currentLifecycle === 'active' || params.currentLifecycle === 'archived') {
    return {
      eligible: false,
      reason: 'Record or Organisation has been recovered; stale purge job aborted'
    };
  }
  if (!params.retentionPolicyApproved) {
    return {
      eligible: false,
      reason: 'Approved retention/legal purge policy is required before permanent purge'
    };
  }
  if (Date.parse(params.nowIso) < Date.parse(params.scheduledPurgeAtIso)) {
    return {
      eligible: false,
      reason: 'Scheduled retention deadline has not elapsed'
    };
  }
  return { eligible: true, reason: 'Eligible for idempotent permanent purge' };
}
