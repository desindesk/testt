import { PhysicalSourceIdentityId, SourceInclusionId } from '../identities';
import {
  AiConsentMode,
  EvidenceCoverageStatus,
  OrganisationLifecycle,
  ProjectAccessLevel,
  StorageProviderKind
} from '../types';

export type SearchSourceType =
  | 'task'
  | 'project'
  | 'project_about'
  | 'project_note'
  | 'note_attachment'
  | 'file_metadata'
  | 'file_content'
  | 'meeting'
  | 'event'
  | 'reminder'
  | 'member'
  | 'team'
  | 'person_contact'
  | 'company_contact'
  | 'personal_board';

export interface SearchEvidenceRecord {
  sourceType: SearchSourceType;
  sourceRecordId: string;
  projectId?: string;
  sourceTitle?: string;
  referenceNumber?: string | null;
  sourceInclusionId?: SourceInclusionId;
  physicalSourceIdentityId?: PhysicalSourceIdentityId;
  sourceVersion: string;
  indexedAt: string;
  coverageStatus: EvidenceCoverageStatus;
  authorizationCheckedAt: string;
  citableExcerptOrField: string | null;
  /** Where a file is listed, so it can be opened there. */
  section?: 'work_space' | 'project_documents' | 'project_library' | 'organisation_library';
  /** A folder, which is listed among the files. */
  isFolder?: boolean;
  /** Folder path of a file, inside its Project folder. */
  path?: string | null;
  /** An instant, or a plain date for all day. Shown in the reader's own time zone. */
  startsAt?: string;
  matchReason?: string;
  redactionReason?: string;
  openActionIfCurrentlyAuthorized?: string | null;
  isStale?: boolean;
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
      reason: 'You do not have access to this file.'
    };
  }

  if (!providerReadable) {
    return {
      metadataAllowed: true,
      cloudContentExtractionAllowed: false,
      llmGenerationAllowed: orgLifecycle === 'active',
      coverageStatus: 'unavailable',
      reason: 'The storage of this file cannot be reached now.'
    };
  }

  const llmGenerationAllowed = orgLifecycle === 'active';

  if (!supportedContentFormat) {
    return {
      metadataAllowed: true,
      cloudContentExtractionAllowed: false,
      llmGenerationAllowed,
      coverageStatus: 'unsupported',
      reason: 'Only the name and details of this kind of file can be read (metadata-only).'
    };
  }

  if (providerKind === 'nas_smb' && aiConsentMode !== 'cloud_content_authorised') {
    return {
      metadataAllowed: true,
      cloudContentExtractionAllowed: false,
      llmGenerationAllowed,
      coverageStatus: 'partial',
      reason: 'Files on a network drive are metadata-only until an Owner or Admin allows more.'
    };
  }

  if (aiConsentMode !== 'cloud_content_authorised') {
    return {
      metadataAllowed: true,
      cloudContentExtractionAllowed: false,
      llmGenerationAllowed,
      coverageStatus: 'partial',
      reason: 'An Owner or Admin has to allow AI to read these files first.'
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

const SUPPORTED_TEXT_EXTRACTION_EXTENSIONS = new Set([
  '.txt',
  '.md',
  '.markdown',
  '.pdf',
  '.docx',
  '.csv',
  '.json',
  '.rtf'
]);

/**
 * Phase 22 §14: Format-aware extraction gate.
 * CAD/BIM/binary formats (.dwg, .rvt, .ifc, .skp, .3dm, etc.) remain metadata-searchable only;
 * recognising an extension never claims geometry or content was understood.
 */
export function isSupportedContentExtractionExtension(filename: string): boolean {
  const trimmed = filename.trim().toLowerCase();
  const dotIdx = trimmed.lastIndexOf('.');
  if (dotIdx <= 0 || dotIdx === trimmed.length - 1) {
    return false;
  }
  return SUPPORTED_TEXT_EXTRACTION_EXTENSIONS.has(trimmed.slice(dotIdx));
}

/**
 * Phase 22 §16: Detect stale derived index entries when source version changes after indexing.
 */
export function evaluateIndexFreshness(params: {
  indexedSourceVersion: string;
  currentSourceVersion: string;
  indexedAt: string;
  sourceUpdatedAt?: string | null;
}): { isStale: boolean; reason: string } {
  if (params.indexedSourceVersion !== params.currentSourceVersion) {
    return {
      isStale: true,
      reason: `Source version changed (${params.indexedSourceVersion} -> ${params.currentSourceVersion})`
    };
  }
  if (params.sourceUpdatedAt) {
    const indexedMs = Date.parse(params.indexedAt);
    const updatedMs = Date.parse(params.sourceUpdatedAt);
    if (!Number.isNaN(indexedMs) && !Number.isNaN(updatedMs) && updatedMs > indexedMs) {
      return {
        isStale: true,
        reason: 'Source modified after last index timestamp'
      };
    }
  }
  return { isStale: false, reason: 'Index matches current source version' };
}

/**
 * Phase 22 §11: Deterministic ranking prioritising exact Reference Number and exact title matches
 * above prefix, substring, and semantic/excerpt matches.
 */
export function rankSearchEvidence(
  query: string,
  records: SearchEvidenceRecord[]
): SearchEvidenceRecord[] {
  const q = query.trim().toLowerCase();
  if (!q) return [...records];

  const scoreRecord = (rec: SearchEvidenceRecord): number => {
    const ref = (rec.referenceNumber ?? '').trim().toLowerCase();
    const title = (rec.sourceTitle ?? '').trim().toLowerCase();
    const excerpt = (rec.citableExcerptOrField ?? '').trim().toLowerCase();

    if (ref && ref === q) return 1000;
    if (title && title === q) return 900;
    if (ref && ref.startsWith(q)) return 800;
    if (title && title.startsWith(q)) return 700;
    if (ref && ref.includes(q)) return 600;
    if (title && title.includes(q)) return 500;
    if (excerpt.includes(q)) return 300;
    return 100;
  };

  return [...records].sort((a, b) => {
    const diff = scoreRecord(b) - scoreRecord(a);
    if (diff !== 0) return diff;
    return b.indexedAt.localeCompare(a.indexedAt);
  });
}

/**
 * Phase 22 §19: Explicit coverage limitation disclosures for offline, restricted,
 * partial, unsupported, stale, or unavailable sources.
 */
export function evaluateSearchCoverageLimitations(params: {
  offline: boolean;
  orgLifecycle: OrganisationLifecycle;
  records: SearchEvidenceRecord[];
  unavailableProviderCount?: number;
}): string[] {
  const limitations: string[] = [];
  if (params.offline) {
    limitations.push('You are offline. Only what this device keeps was searched.');
  }
  if (params.orgLifecycle === 'restricted') {
    limitations.push('This Organisation is read-only. Search works, AI does not.');
  }
  if ((params.unavailableProviderCount ?? 0) > 0) {
    limitations.push(params.unavailableProviderCount === 1 ? 'One storage place cannot be reached now, so its files may be missing here.' : `${params.unavailableProviderCount} storage places cannot be reached now, so their files may be missing here.`);
  }
  if (params.records.some((r) => r.coverageStatus === 'unsupported' || r.coverageStatus === 'partial')) {
    limitations.push('Files were found by their name and details. What is written or drawn inside them was not read.');
  }
  if (params.records.some((r) => r.isStale)) {
    limitations.push('Some of these results may have changed since they were read.');
  }
  return limitations;
}

export interface DeterministicAttentionTaskInput {
  id: string;
  title: string;
  projectId: string | null;
  status: 'not_started' | 'in_progress' | 'done' | 'cancelled';
  lifecycle: 'active' | 'trashed';
  /** Date-only YYYY-MM-DD in viewer's local calendar */
  dueDate: string | null;
  /** Effective assignees across direct + live Team paths (may contain duplicates) */
  effectiveAssigneeAccountIds: string[];
}

export interface DeterministicAttentionResult {
  scope: 'my_work' | 'project';
  todayLocalDate: string;
  /** Category A: Active assigned tasks overdue */
  overdueAssigned: DeterministicAttentionTaskInput[];
  /** Category B: Active assigned tasks due today or within next 7 calendar days */
  dueWithinSevenDaysAssigned: DeterministicAttentionTaskInput[];
  /** Category C: Unassigned active tasks in Project scope only when viewer can act on assignment */
  unassignedProjectTasks: DeterministicAttentionTaskInput[];
  /** Category D: Verified action-required native exceptions (e.g. unsent Meeting changes) */
  actionRequiredNativeExceptions: Array<{ kind: 'unsent_meeting_change'; recordId: string; title: string }>;
}

function addCalendarDaysYmd(ymd: string, days: number): string {
  const [y, m, d] = ymd.split('-').map(Number);
  const dt = new Date(Date.UTC(y ?? 1970, (m ?? 1) - 1, (d ?? 1) + days));
  return dt.toISOString().slice(0, 10);
}

/**
 * Phase 23 §17: Deterministic "What Needs Attention?" rule-query service.
 * - Deduplicates individual + Team assignment paths.
 * - Excludes Done, Cancelled, and Trashed tasks.
 * - My Work never scans all Admin-visible Projects or treats unassigned tasks as personal obligations.
 */
export function computeDeterministicAttention(params: {
  viewerAccountId: string;
  scope: 'my_work' | 'project';
  todayLocalDate: string;
  canAssignInProject: boolean;
  tasks: DeterministicAttentionTaskInput[];
  unsentMeetingChanges?: Array<{ recordId: string; title: string }>;
}): DeterministicAttentionResult {
  const sevenDaysAhead = addCalendarDaysYmd(params.todayLocalDate, 7);
  const seenIds = new Set<string>();
  const overdueAssigned: DeterministicAttentionTaskInput[] = [];
  const dueWithinSevenDaysAssigned: DeterministicAttentionTaskInput[] = [];
  const unassignedProjectTasks: DeterministicAttentionTaskInput[] = [];

  for (const task of params.tasks) {
    if (seenIds.has(task.id)) continue;
    seenIds.add(task.id);

    if (task.lifecycle !== 'active' || task.status === 'done' || task.status === 'cancelled') {
      continue;
    }

    const uniqueAssignees = Array.from(new Set(task.effectiveAssigneeAccountIds));
    const assignedToViewer = uniqueAssignees.includes(params.viewerAccountId);

    if (assignedToViewer && task.dueDate) {
      if (task.dueDate < params.todayLocalDate) {
        overdueAssigned.push({ ...task, effectiveAssigneeAccountIds: uniqueAssignees });
      } else if (task.dueDate >= params.todayLocalDate && task.dueDate <= sevenDaysAhead) {
        dueWithinSevenDaysAssigned.push({ ...task, effectiveAssigneeAccountIds: uniqueAssignees });
      }
    } else if (
      params.scope === 'project' &&
      params.canAssignInProject &&
      uniqueAssignees.length === 0
    ) {
      unassignedProjectTasks.push({ ...task, effectiveAssigneeAccountIds: [] });
    }
  }

  return {
    scope: params.scope,
    todayLocalDate: params.todayLocalDate,
    overdueAssigned,
    dueWithinSevenDaysAssigned,
    unassignedProjectTasks,
    actionRequiredNativeExceptions: (params.unsentMeetingChanges ?? []).map((m) => ({
      kind: 'unsent_meeting_change',
      recordId: m.recordId,
      title: m.title
    }))
  };
}

export interface DeterministicBriefingEventInput {
  id: string;
  title: string;
  kind: 'event' | 'meeting';
  localDate: string;
  cancelled: boolean;
  invitationSent: boolean;
  isOrganiser: boolean;
}

export interface DeterministicBriefingResult {
  todayLocalDate: string;
  viewerTimezone: string;
  todayTasks: DeterministicAttentionTaskInput[];
  nextSevenDaysTasks: DeterministicAttentionTaskInput[];
  todaySchedule: DeterministicBriefingEventInput[];
  nextSevenDaysSchedule: DeterministicBriefingEventInput[];
  isPartialBriefing: boolean;
  coverageLimitations: string[];
  summaryNotice: string;
}

/**
 * Phase 23 §§18–20: Deterministic "Brief Me" current-state MVP.
 * - Separates Today from Next 7 Calendar Days in viewer's local timezone.
 * - Never infers attendance from an unsent invitation or treats unassigned tasks as personal obligations.
 * - Labels partial coverage explicitly and never emits a fabricated global all-clear.
 */
export function computeDeterministicBriefing(params: {
  viewerAccountId: string;
  todayLocalDate: string;
  viewerTimezone: string;
  tasks: DeterministicAttentionTaskInput[];
  scheduleItems: DeterministicBriefingEventInput[];
  coverageLimitations?: string[];
}): DeterministicBriefingResult {
  const sevenDaysAhead = addCalendarDaysYmd(params.todayLocalDate, 7);
  const todayTasks: DeterministicAttentionTaskInput[] = [];
  const nextSevenDaysTasks: DeterministicAttentionTaskInput[] = [];

  for (const task of params.tasks) {
    if (task.lifecycle !== 'active' || task.status === 'done' || task.status === 'cancelled') {
      continue;
    }
    const uniqueAssignees = Array.from(new Set(task.effectiveAssigneeAccountIds));
    if (!uniqueAssignees.includes(params.viewerAccountId) || !task.dueDate) {
      continue;
    }
    if (task.dueDate === params.todayLocalDate) {
      todayTasks.push({ ...task, effectiveAssigneeAccountIds: uniqueAssignees });
    } else if (task.dueDate > params.todayLocalDate && task.dueDate <= sevenDaysAhead) {
      nextSevenDaysTasks.push({ ...task, effectiveAssigneeAccountIds: uniqueAssignees });
    }
  }

  const todaySchedule: DeterministicBriefingEventInput[] = [];
  const nextSevenDaysSchedule: DeterministicBriefingEventInput[] = [];

  for (const item of params.scheduleItems) {
    if (item.cancelled) continue;
    // Do not infer attendance from an unsent invitation
    if (!item.isOrganiser && !item.invitationSent) continue;

    if (item.localDate === params.todayLocalDate) {
      todaySchedule.push(item);
    } else if (item.localDate > params.todayLocalDate && item.localDate <= sevenDaysAhead) {
      nextSevenDaysSchedule.push(item);
    }
  }

  const limitations = params.coverageLimitations ?? [];
  const isPartialBriefing = limitations.length > 0;
  const summaryNotice = isPartialBriefing
    ? 'Partial briefing: some sources or coverage are unavailable; this is not a complete workspace all-clear.'
    : 'Current-state briefing based on verified accessible records.';

  return {
    todayLocalDate: params.todayLocalDate,
    viewerTimezone: params.viewerTimezone,
    todayTasks,
    nextSevenDaysTasks,
    todaySchedule,
    nextSevenDaysSchedule,
    isPartialBriefing,
    coverageLimitations: limitations,
    summaryNotice
  };
}

/**
 * Phase 23 §14: Redact revoked source titles, excerpts, and citations from historical answers
 * so protected content never remains in retained prose or exports.
 */
export function redactRevokedSourcesFromAnswer(params: {
  answerProse: string;
  citations: SearchEvidenceRecord[];
  revokedRecordIds: Set<string>;
}): { answerProse: string; citations: SearchEvidenceRecord[]; redactedCount: number } {
  let prose = params.answerProse;
  let redactedCount = 0;

  const updatedCitations: SearchEvidenceRecord[] = params.citations.map((cit) => {
    if (!params.revokedRecordIds.has(cit.sourceRecordId)) {
      return cit;
    }
    redactedCount += 1;
    if (cit.sourceTitle && cit.sourceTitle.trim().length > 0) {
      prose = prose.split(cit.sourceTitle).join('[redacted source]');
    }
    if (cit.citableExcerptOrField && cit.citableExcerptOrField.trim().length > 0) {
      prose = prose.split(cit.citableExcerptOrField).join('[redacted content]');
    }
    prose = prose.split(cit.sourceRecordId).join('[redacted]');
    return {
      ...cit,
      sourceTitle: '[Redacted — access revoked]',
      citableExcerptOrField: null,
      redactionReason: 'Access revoked',
      openActionIfCurrentlyAuthorized: null
    };
  });

  return { answerProse: prose, citations: updatedCitations, redactedCount };
}

export type AllowedMvpAiActionKind = 'prefill_new_project' | 'propose_reminder';

/**
 * Phase 23 §§22–24: Server-side action allowlist independent of model behaviour.
 * Only user-confirmed New Project prefill and Simple Reminder proposals are permitted in MVP.
 */
export function validateMvpAiActionProposal(proposal: {
  kind: string;
  requiresExplicitUserConfirmation: boolean;
}): { allowed: boolean; reason: string } {
  if (!proposal.requiresExplicitUserConfirmation) {
    return {
      allowed: false,
      reason: 'AI actions must require explicit user confirmation through the normal workflow'
    };
  }
  if (proposal.kind === 'prefill_new_project' || proposal.kind === 'propose_reminder') {
    return { allowed: true, reason: 'Permitted MVP user-confirmed assistance action' };
  }
  return {
    allowed: false,
    reason: `Action "${proposal.kind}" is outside the permitted MVP AI allowlist`
  };
}

/**
 * Phase 23 §25: Honestly disclose deferred historical/predictive capabilities
 * instead of simulating history from modification timestamps.
 */
export function detectDeferredAiCapability(query: string): {
  deferred: boolean;
  capability?: string;
  disclosure?: string;
} {
  const q = query.trim().toLowerCase();
  if (q.includes('catch me up') || q.includes('since my last visit')) {
    return {
      deferred: true,
      capability: 'Catch Me Up',
      disclosure: 'Catch Me Up is not available in MVP. I can provide a current-state Brief Me instead.'
    };
  }
  if (q.includes('what changed') || q.includes('changes since')) {
    return {
      deferred: true,
      capability: 'What Changed?',
      disclosure: 'Historical change summaries ("What Changed?") are not available in MVP; file timestamps are not treated as change history.'
    };
  }
  return { deferred: false };
}
