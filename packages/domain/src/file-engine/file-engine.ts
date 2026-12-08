import {
  PhysicalSourceIdentityId,
  SourceConnectionId,
  SourceInclusionId
} from '../identities';
import {
  SectionScopeKind,
  SourceAvailabilityState,
  StorageProviderKind,
  WorkSpaceProgress
} from '../types';

export interface PhysicalIdentityEvidence {
  providerKind: StorageProviderKind;
  providerObjectId?: string;
  osDeviceId?: string;
  osInode?: string;
  sizeBytes?: number;
  headerSha256?: string;
  observedName: string;
}

export interface SourceInclusionRecord {
  inclusionId: SourceInclusionId;
  connectionId: SourceConnectionId;
  physicalIdentityId: PhysicalSourceIdentityId;
  sectionScope: SectionScopeKind;
  isFolderRoot: boolean;
  displayName: string;
  availability: SourceAvailabilityState;
  hiddenFromSection: boolean;
  isDisconnected: boolean;
}

export interface SectionFileContextRecord {
  inclusionId: SourceInclusionId;
  sectionScope: SectionScopeKind;
  description?: string;
  stage?: string;
  progress?: WorkSpaceProgress;
  referenceNumber?: string;
  detectedApplication?: string;
}

export interface DeduplicatedSectionEntry {
  physicalIdentityId: PhysicalSourceIdentityId;
  primaryInclusionId: SourceInclusionId;
  overlappingInclusionIds: SourceInclusionId[];
  displayName: string;
  isFolderRoot: boolean;
  availability: SourceAvailabilityState;
  hiddenFromSection: boolean;
}

/**
 * Verifies whether newly observed physical file evidence confidently matches prior identity.
 * Path, filename, or mtime alone NEVER qualifies as 'certain' (Product §15; Tech §7.2).
 */
export function evaluatePhysicalIdentityConfidence(
  previous: PhysicalIdentityEvidence,
  observed: PhysicalIdentityEvidence
): 'certain' | 'ambiguous' {
  if (previous.providerKind !== observed.providerKind) {
    return 'ambiguous';
  }

  if (previous.providerObjectId && observed.providerObjectId) {
    return previous.providerObjectId === observed.providerObjectId ? 'certain' : 'ambiguous';
  }

  if (previous.osDeviceId && previous.osInode && observed.osDeviceId && observed.osInode) {
    const sameInode =
      previous.osDeviceId === observed.osDeviceId && previous.osInode === observed.osInode;
    if (!sameInode) {
      return 'ambiguous';
    }
    if (
      previous.headerSha256 &&
      observed.headerSha256 &&
      previous.headerSha256 !== observed.headerSha256 &&
      previous.sizeBytes === observed.sizeBytes
    ) {
      return 'ambiguous';
    }
    return 'certain';
  }

  return 'ambiguous';
}

/**
 * Visually deduplicates overlapping source inclusions within a single section without
 * discarding any underlying inclusion rows (Product §14.3, §15.1; Tech §5.2).
 */
export function deduplicateSectionInclusions(
  inclusions: readonly SourceInclusionRecord[],
  sectionScope: SectionScopeKind
): DeduplicatedSectionEntry[] {
  const byPhysical = new Map<PhysicalSourceIdentityId, DeduplicatedSectionEntry>();

  for (const inc of inclusions) {
    if (inc.sectionScope !== sectionScope || inc.isDisconnected) {
      continue;
    }
    const existing = byPhysical.get(inc.physicalIdentityId);
    if (!existing) {
      byPhysical.set(inc.physicalIdentityId, {
        physicalIdentityId: inc.physicalIdentityId,
        primaryInclusionId: inc.inclusionId,
        overlappingInclusionIds: [inc.inclusionId],
        displayName: inc.displayName,
        isFolderRoot: inc.isFolderRoot,
        availability: inc.availability,
        hiddenFromSection: inc.hiddenFromSection
      });
    } else {
      existing.overlappingInclusionIds.push(inc.inclusionId);
      if (inc.availability === 'available' && existing.availability !== 'available') {
        existing.availability = 'available';
      }
      existing.hiddenFromSection = existing.hiddenFromSection && inc.hiddenFromSection;
    }
  }

  return Array.from(byPhysical.values());
}

/**
 * Enforces Library master transfer constraints (Product §§11–12; UX §34.4):
 * - No direct Project Library -> Organisation Library transfer
 * - No direct Project Library -> another Project Library transfer
 */
export function isLibraryTransferAllowed(params: {
  sourceSection: SectionScopeKind;
  destinationSection: SectionScopeKind;
  sourceProjectId?: string;
  destinationProjectId?: string;
  operation: 'copy' | 'move';
}): { allowed: boolean; reason?: string } {
  const { sourceSection, destinationSection, sourceProjectId, destinationProjectId, operation } = params;

  if (sourceSection === 'organisation_library' && operation === 'move') {
    return {
      allowed: false,
      reason: 'Organisation Library masters must be copied physically, not moved into Project work'
    };
  }

  if (sourceSection === 'project_library' && destinationSection === 'organisation_library') {
    return {
      allowed: false,
      reason: 'Direct Project Library to Organisation Library transfer is not permitted in MVP'
    };
  }

  if (
    sourceSection === 'project_library' &&
    destinationSection === 'project_library' &&
    sourceProjectId &&
    destinationProjectId &&
    sourceProjectId !== destinationProjectId
  ) {
    return {
      allowed: false,
      reason: 'Direct cross-Project Library transfer is not permitted in MVP'
    };
  }

  return { allowed: true };
}
