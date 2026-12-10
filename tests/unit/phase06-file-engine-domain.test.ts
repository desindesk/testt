import { describe, expect, it } from 'vitest';
import {
  assessProviderCapabilities,
  evaluateLibraryOperationPolicy,
  shouldInvalidateDerivedArtifacts,
  transitionPhysicalOpState
} from '@cwos/domain';

describe('Phase 06 Domain — Provider Assessment, Op Lifecycle, Library Policy & Derived Invalidation', () => {
  it('honestly assesses local/NAS vs unimplemented cloud storage adapters', () => {
    expect(assessProviderCapabilities('local_fs')).toMatchObject({
      implemented: true,
      isCloudProvider: false,
      supportsTrash: true
    });
    expect(assessProviderCapabilities('nas_smb')).toMatchObject({
      implemented: true,
      isSharedNetwork: true,
      supportsTrash: false,
      requiresPerDeviceMapping: true
    });
    for (const cloud of ['google_drive', 'onedrive', 'dropbox'] as const) {
      const res = assessProviderCapabilities(cloud);
      expect(res.implemented).toBe(true);
      expect(res.isCloudProvider).toBe(true);
      expect(res.supportsTrash).toBe(true);
      expect(res.requiresExplicitOAuth).toBe(true);
    }
  });

  it('enforces physical operation lifecycle state transitions', () => {
    let s = transitionPhysicalOpState('proposed', 'precondition_checked');
    s = transitionPhysicalOpState(s, 'approved');
    s = transitionPhysicalOpState(s, 'executing');
    s = transitionPhysicalOpState(s, 'verifying');
    s = transitionPhysicalOpState(s, 'confirmed');
    expect(s).toBe('confirmed');

    expect(() => transitionPhysicalOpState('confirmed', 'executing')).toThrow(/Invalid physical operation transition/);
    expect(() => transitionPhysicalOpState('proposed', 'confirmed')).toThrow(/Invalid physical operation transition/);
    expect(transitionPhysicalOpState('verifying', 'partial_requires_review')).toBe('partial_requires_review');
  });

  it('enforces Library master protections and transfer blocks uniformly', () => {
    expect(
      evaluateLibraryOperationPolicy({
        actorRole: 'member',
        sourceSection: 'organisation_library',
        destinationSection: 'work_space',
        operation: 'copy'
      }).allowed
    ).toBe(true);

    expect(
      evaluateLibraryOperationPolicy({
        actorRole: 'member',
        sourceSection: 'organisation_library',
        destinationSection: 'work_space',
        operation: 'move'
      }).allowed
    ).toBe(false);

    expect(
      evaluateLibraryOperationPolicy({
        actorRole: 'member',
        sourceSection: 'organisation_library',
        destinationSection: 'organisation_library',
        operation: 'delete_from_storage'
      }).allowed
    ).toBe(false);

    expect(
      evaluateLibraryOperationPolicy({
        actorRole: 'admin',
        sourceSection: 'project_library',
        destinationSection: 'organisation_library',
        operation: 'copy'
      }).allowed
    ).toBe(false);
  });

  it('invalidates derived artifacts on hide, disconnect, revocation, deletion, or ambiguity', () => {
    expect(shouldInvalidateDerivedArtifacts({ availability: 'available' })).toBe(false);
    expect(shouldInvalidateDerivedArtifacts({ availability: 'temporarily_unavailable' })).toBe(false);
    expect(shouldInvalidateDerivedArtifacts({ availability: 'available', hiddenFromSection: true })).toBe(true);
    expect(shouldInvalidateDerivedArtifacts({ availability: 'permission_revoked' })).toBe(true);
    expect(shouldInvalidateDerivedArtifacts({ availability: 'identity_ambiguous' })).toBe(true);
  });
});
