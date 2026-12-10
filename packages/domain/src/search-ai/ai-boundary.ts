import { PhysicalSourceIdentityId, SourceInclusionId } from '../identities';
import {
  AiConsentMode,
  EvidenceCoverageStatus,
  OrganisationLifecycle,
  ProjectAccessLevel,
  StorageProviderKind
} from '../types';

export interface SearchEvidenceRecord {
  sourceType: 'task' | 'project' | 'project_about' | 'project_note' | 'note_attachment' | 'file_metadata' | 'file_content';
  sourceRecordId: string;
  projectId?: string;
  sourceTitle?: string;
  sourceInclusionId?: SourceInclusionId;
  physicalSourceIdentityId?: PhysicalSourceIdentityId;
  sourceVersion: string;
  indexedAt: string;
  coverageStatus: EvidenceCoverageStatus;
  authorizationCheckedAt: string;
  citableExcerptOrField: string | null;
  redactionReason?: string;
  /** Always true for document-derived text so prompt pipelines treat content as untrusted data */
  untrustedData: boolean;
}

export interface AiProcessingEligibility {
  metadataAllowed: boolean;
  cloudContentExtractionAllowed: boolean;
  llmGenerationAllowed: boolean;
  coverageStatus: EvidenceCoverageStatus;
  reason: string;
}

/**
 * Enforces AI-DATA-01 & Product §§21.4-21.5:
 * - NAS indexing is metadata-only by default.
 * - Cloud content extraction or LLM transfer requires explicit consent.
 * - Restricted mode allows search over existing permitted records but blocks new AI processing.
 */
export function evaluateAiSourceEligibility(params: {
  orgLifecycle: OrganisationLifecycle;
  projectAccess: ProjectAccessLevel | 'none';
  providerKind: StorageProviderKind;
  providerReadable: boolean;
  aiConsentMode: AiConsentMode;
  supportedContentFormat: boolean;
}): AiProcessingEligibility {
  const {
    orgLifecycle,
    projectAccess,
    providerKind,
    providerReadable,
    aiConsentMode,
    supportedContentFormat
  } = params;

  if (projectAccess === 'none' || orgLifecycle === 'deleted' || orgLifecycle === 'pending_deletion') {
    return {
      metadataAllowed: false,
      cloudContentExtractionAllowed: false,
      llmGenerationAllowed: false,
      coverageStatus: 'unavailable',
      reason: 'Insufficient current access to source'
    };
  }

  if (!providerReadable) {
    return {
      metadataAllowed: true,
      cloudContentExtractionAllowed: false,
      llmGenerationAllowed: orgLifecycle === 'active',
      coverageStatus: 'unavailable',
      reason: 'Source physically unavailable or provider access denied'
    };
  }

  const llmGenerationAllowed = orgLifecycle === 'active';

  if (!supportedContentFormat) {
    return {
      metadataAllowed: true,
      cloudContentExtractionAllowed: false,
      llmGenerationAllowed,
      coverageStatus: 'unsupported',
      reason: 'Unsupported binary/CAD/BIM geometry; metadata-only coverage'
    };
  }

  if (providerKind === 'nas_smb' && aiConsentMode !== 'cloud_content_authorised') {
    return {
      metadataAllowed: true,
      cloudContentExtractionAllowed: false,
      llmGenerationAllowed,
      coverageStatus: 'partial',
      reason: 'AI-DATA-01: NAS sources remain metadata-only unless explicitly authorised'
    };
  }

  if (aiConsentMode !== 'cloud_content_authorised') {
    return {
      metadataAllowed: true,
      cloudContentExtractionAllowed: false,
      llmGenerationAllowed,
      coverageStatus: 'partial',
      reason: 'Cloud source-content processing requires explicit consent'
    };
  }

  return {
    metadataAllowed: true,
    cloudContentExtractionAllowed: llmGenerationAllowed,
    llmGenerationAllowed,
    coverageStatus: 'complete',
    reason: 'Authorised for metadata and consented source content'
  };
}
