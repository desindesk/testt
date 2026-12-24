import { describe, expect, it } from 'vitest';
import {
  buildProjectRestorePlan,
  computeScheduledRemovalIso,
  evaluateChildRestoreEligibility,
  evaluateOfflineMutationAgainstLifecycle,
  evaluatePurgeEligibility
} from '@cwos/domain';

describe('Phase 24 — Archive, Trash, Restore, Lifecycle & Recovery domain rules', () => {
  it('keeps native Trash (30d), voluntary Org deletion (30d), and commercial Restricted (90d) clocks distinct', () => {
    const start = '2026-11-01T00:00:00.000Z';
    expect(computeScheduledRemovalIso(start, 'native_trash')).toBe('2026-12-01T00:00:00.000Z');
    expect(computeScheduledRemovalIso(start, 'org_pending_deletion')).toBe('2026-12-01T00:00:00.000Z');
    expect(computeScheduledRemovalIso(start, 'commercial_restricted')).toBe('2027-01-30T00:00:00.000Z');
  });

  it('builds a dependency-aware Project Restore plan without recreating independently deleted children or touching physical files', () => {
    const plan = buildProjectRestorePlan({
      projectId: 'proj-1',
      orgLifecycle: 'active',
      projectLifecycle: 'trashed',
      actorProjectAccess: 'full',
      deletedAtIso: '2026-11-10T00:00:00.000Z',
      nowIso: '2026-11-18T00:00:00.000Z',
      previousParentGroupId: 'group-deleted',
      survivingPermittedGroupIds: new Set(['group-other']),
      children: [
        { id: 'note-1', kind: 'note', deletedWithParent: true, dependencyStillValid: true },
        { id: 'task-old', kind: 'task', deletedWithParent: false, dependencyStillValid: true },
        {
          id: 'contact-link-1',
          kind: 'project_contact_link',
          deletedWithParent: true,
          dependencyStillValid: false,
          missingDependencyReason: 'External Contact was permanently deleted'
        }
      ]
    });

    expect(plan.allowed).toBe(true);
    expect(plan.restoredParentGroupId).toBeNull(); // falls back to Ungrouped
    expect(plan.restorableChildIds).toEqual(['note-1']);
    expect(plan.skippedIndependentChildIds).toEqual(['task-old']);
    expect(plan.isPartialRestore).toBe(true);
    expect(plan.missingDependencies).toHaveLength(1);
    expect(plan.physicalFilesUntouched).toBe(true);
    expect(plan.neverResendsInvitations).toBe(true);
    expect(plan.neverReplaysSkippedReminders).toBe(true);
  });

  it('rejects Project Restore when actor lacks current Full Access', () => {
    const plan = buildProjectRestorePlan({
      projectId: 'proj-1',
      orgLifecycle: 'active',
      projectLifecycle: 'trashed',
      actorProjectAccess: 'edit',
      deletedAtIso: '2026-11-10T00:00:00.000Z',
      nowIso: '2026-11-18T00:00:00.000Z',
      previousParentGroupId: null,
      survivingPermittedGroupIds: new Set(),
      children: []
    });
    expect(plan.allowed).toBe(false);
    expect(plan.reason).toContain('Full Access');
  });

  it('blocks independent child restore while parent Project remains trashed', () => {
    const blocked = evaluateChildRestoreEligibility({
      orgLifecycle: 'active',
      parentProjectLifecycle: 'trashed',
      childLifecycle: 'trashed',
      hasCurrentAuthority: true,
      deletedAtIso: '2026-11-10T00:00:00.000Z',
      nowIso: '2026-11-18T00:00:00.000Z'
    });
    expect(blocked.allowed).toBe(false);
    expect(blocked.reason).toContain('restore the Project first');

    const allowed = evaluateChildRestoreEligibility({
      orgLifecycle: 'active',
      parentProjectLifecycle: 'active',
      childLifecycle: 'trashed',
      hasCurrentAuthority: true,
      deletedAtIso: '2026-11-10T00:00:00.000Z',
      nowIso: '2026-11-18T00:00:00.000Z'
    });
    expect(allowed.allowed).toBe(true);
    expect(allowed.neverRecreatesPhysicalFiles).toBe(true);
  });

  it('quarantines stale offline edits targeting a trashed record or trashed parent', () => {
    const res = evaluateOfflineMutationAgainstLifecycle({
      targetLifecycle: 'active',
      parentLifecycle: 'trashed'
    });
    expect(res.accepted).toBe(false);
    expect(res.action).toBe('quarantine_protected_draft');
  });

  it('prevents stale purge jobs from purging recovered records or unapproved retention policies', () => {
    const recovered = evaluatePurgeEligibility({
      currentLifecycle: 'active',
      scheduledPurgeAtIso: '2026-11-10T00:00:00.000Z',
      nowIso: '2026-11-18T00:00:00.000Z',
      retentionPolicyApproved: true
    });
    expect(recovered.eligible).toBe(false);
    expect(recovered.reason).toContain('recovered');

    const unapproved = evaluatePurgeEligibility({
      currentLifecycle: 'trashed',
      scheduledPurgeAtIso: '2026-11-10T00:00:00.000Z',
      nowIso: '2026-11-18T00:00:00.000Z',
      retentionPolicyApproved: false
    });
    expect(unapproved.eligible).toBe(false);

    const eligible = evaluatePurgeEligibility({
      currentLifecycle: 'trashed',
      scheduledPurgeAtIso: '2026-11-10T00:00:00.000Z',
      nowIso: '2026-11-18T00:00:00.000Z',
      retentionPolicyApproved: true
    });
    expect(eligible.eligible).toBe(true);
  });
});
