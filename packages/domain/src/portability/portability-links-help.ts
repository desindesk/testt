import {
  ExportScopeKind,
  OrganisationLifecycle,
  OrganisationRole,
  ProjectAccessLevel
} from '../types';

export type ExportJobStatus =
  | 'preparing'
  | 'ready'
  | 'failed'
  | 'interrupted'
  | 'expired'
  | 'revoked';

/**
 * Phase 25 §§4, 6, 8, 19: Authoritative export scope & permission checks.
 * - Project export requires current Project Full Access (View/Edit rejected).
 * - Organisation export requires Owner/Admin (active or Restricted), or Primary Owner ONLY during pending_deletion.
 * - Personal export is strictly account-holder only (Admin/Owner cannot export another user's private data).
 */
export function evaluateExportRequestAuthority(params: {
  scope: ExportScopeKind;
  actorAccountId: string;
  targetAccountId?: string;
  orgLifecycle: OrganisationLifecycle;
  orgRole: OrganisationRole | null;
  isPrimaryOwner?: boolean;
  projectAccess?: ProjectAccessLevel | 'none';
}): { allowed: boolean; reason: string } {
  if (params.orgLifecycle === 'deleted') {
    return { allowed: false, reason: 'Organisation has been permanently deleted' };
  }

  if (params.scope === 'personal') {
    if (!params.targetAccountId || params.actorAccountId !== params.targetAccountId) {
      return {
        allowed: false,
        reason: 'Only the account holder may request their own personal data export'
      };
    }
    return { allowed: true, reason: 'Account holder authorised for personal export' };
  }

  if (params.orgLifecycle === 'pending_deletion') {
    if (params.scope === 'organisation' && params.isPrimaryOwner === true) {
      return {
        allowed: true,
        reason: 'Primary Owner authorised for protected pending-deletion Organisation export'
      };
    }
    return {
      allowed: false,
      reason: 'During pending Organisation deletion, only the Primary Owner recovery/export route is permitted'
    };
  }

  if (params.scope === 'organisation') {
    if (params.orgRole === 'owner' || params.orgRole === 'admin') {
      return {
        allowed: true,
        reason: 'Owner/Admin authorised for Organisation-native shared export'
      };
    }
    return {
      allowed: false,
      reason: 'Organisation export requires Owner or Admin role'
    };
  }

  // scope === 'project'
  if (params.projectAccess === 'full') {
    return { allowed: true, reason: 'Project Full Access authorised for Project export' };
  }
  return {
    allowed: false,
    reason: 'Whole-Project export requires current Project Full Access'
  };
}

export interface ExportManifest {
  export_version: '1.0';
  scope: ExportScopeKind;
  principal_account_id: string;
  created_at: string;
  native_record_types: string[];
  counts: Record<string, number>;
  source_reference_count: number;
  permission_omissions_count: number;
  source_unavailable_count: number;
  excluded_physical_binaries: true;
  excluded_secrets_and_credentials: true;
  redactions_count: number;
  partial_or_complete_status: 'complete' | 'partial';
}

/**
 * Phase 25 §§11–12, 17–18: Build Technical §27.2 export manifest.
 * Never discloses protected identities in omissions, never includes physical binaries or secrets,
 * and marks partial status whenever eligible sources are unavailable or omitted.
 */
export function buildExportManifest(params: {
  scope: ExportScopeKind;
  principalAccountId: string;
  createdAtIso: string;
  counts: Record<string, number>;
  sourceReferenceCount: number;
  permissionOmissionsCount: number;
  sourceUnavailableCount: number;
  redactionsCount: number;
}): ExportManifest {
  const isPartial = params.permissionOmissionsCount > 0 || params.sourceUnavailableCount > 0;
  return {
    export_version: '1.0',
    scope: params.scope,
    principal_account_id: params.principalAccountId,
    created_at: params.createdAtIso,
    native_record_types: Object.keys(params.counts).sort(),
    counts: { ...params.counts },
    source_reference_count: params.sourceReferenceCount,
    permission_omissions_count: params.permissionOmissionsCount,
    source_unavailable_count: params.sourceUnavailableCount,
    excluded_physical_binaries: true,
    excluded_secrets_and_credentials: true,
    redactions_count: params.redactionsCount,
    partial_or_complete_status: isPartial ? 'partial' : 'complete'
  };
}

/**
 * Phase 25 §§15–16: Revalidate account ownership, package readiness, expiry, and current authority at download.
 */
export function evaluateExportDownloadAuthorization(params: {
  requestingAccountId: string;
  packageOwnerAccountId: string;
  packageStatus: ExportJobStatus;
  expiresAtIso: string;
  nowIso: string;
  currentAuthorityStillValid: boolean;
}): { allowed: boolean; reason: string } {
  if (params.requestingAccountId !== params.packageOwnerAccountId) {
    return { allowed: false, reason: 'Export package belongs to another account' };
  }
  if (!params.currentAuthorityStillValid) {
    return { allowed: false, reason: 'Export authority was revoked after packaging' };
  }
  if (params.packageStatus !== 'ready') {
    return {
      allowed: false,
      reason: `Export package is not downloadable (status: ${params.packageStatus})`
    };
  }
  if (Date.parse(params.nowIso) > Date.parse(params.expiresAtIso)) {
    return { allowed: false, reason: 'Export download package has expired' };
  }
  return { allowed: true, reason: 'Authorised for limited-lifetime download' };
}

export type DeepLinkTargetKind =
  | 'project'
  | 'task'
  | 'meeting'
  | 'note'
  | 'file_reference';

const SAFE_ID_PATTERN = /^[a-zA-Z0-9_-]{4,64}$/;

/**
 * Phase 25 §§20–21: Stable product deep links using IDs only (never confidential titles or filenames).
 */
export function buildStableProductDeepLink(params: {
  orgId: string;
  targetKind: DeepLinkTargetKind;
  recordId: string;
  projectId?: string;
}): string {
  if (!SAFE_ID_PATTERN.test(params.orgId) || !SAFE_ID_PATTERN.test(params.recordId)) {
    throw new Error('Invalid identifier for stable deep link');
  }
  if (params.projectId && !SAFE_ID_PATTERN.test(params.projectId)) {
    throw new Error('Invalid project identifier for stable deep link');
  }

  switch (params.targetKind) {
    case 'project':
      return `/app/orgs/${params.orgId}/projects/${params.recordId}`;
    case 'task':
      return `/app/orgs/${params.orgId}/tasks/${params.recordId}`;
    case 'meeting':
      return `/app/orgs/${params.orgId}/meetings/${params.recordId}`;
    case 'note':
      return `/app/orgs/${params.orgId}/projects/${params.projectId ?? 'unknown'}/notes/${params.recordId}`;
    case 'file_reference':
      return `/app/orgs/${params.orgId}/files/${params.recordId}`;
  }
}

/**
 * Phase 25 §24: Strict allowlist parser for web and Electron (`cwos://`) deep links.
 * Rejects arbitrary commands, path traversal, or non-allowlisted schemes.
 */
export function parseAndValidateProductDeepLink(rawUrl: string): {
  valid: boolean;
  normalizedPath?: string;
  reason?: string;
} {
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.includes('..') || trimmed.includes('\\')) {
    return { valid: false, reason: 'Invalid or unsafe deep-link path' };
  }

  let pathname = trimmed;
  if (trimmed.startsWith('cwos://')) {
    pathname = '/' + trimmed.slice('cwos://'.length).replace(/^\/+/, '');
  } else if (trimmed.startsWith('https://')) {
    try {
      const parsed = new URL(trimmed);
      pathname = parsed.pathname;
    } catch {
      return { valid: false, reason: 'Malformed URL' };
    }
  } else if (!trimmed.startsWith('/app/')) {
    return { valid: false, reason: 'Unsupported deep-link scheme or path' };
  }

  const allowedPattern =
    /^\/app\/orgs\/[a-zA-Z0-9_-]{4,64}\/(projects\/[a-zA-Z0-9_-]{4,64}(\/notes\/[a-zA-Z0-9_-]{4,64})?|tasks\/[a-zA-Z0-9_-]{4,64}|meetings\/[a-zA-Z0-9_-]{4,64}|files\/[a-zA-Z0-9_-]{4,64})$/;

  if (!allowedPattern.test(pathname)) {
    return { valid: false, reason: 'Deep link does not match any allowlisted product route' };
  }
  return { valid: true, normalizedPath: pathname };
}

/**
 * Phase 25 §§22–23: Deep-link entry evaluation without disclosing confidential titles before auth or on denial.
 */
export function evaluateDeepLinkAccess(params: {
  authenticated: boolean;
  targetExists: boolean;
  targetTrashed: boolean;
  actorHasTargetAccess: boolean;
  normalizedPath: string;
}): {
  outcome: 'require_auth' | 'open_target' | 'neutral_unavailable';
  discloseTitle: boolean;
  redirectTo: string;
} {
  if (!params.authenticated) {
    return {
      outcome: 'require_auth',
      discloseTitle: false,
      redirectTo: `/login?next=${encodeURIComponent(params.normalizedPath)}`
    };
  }
  if (!params.targetExists || params.targetTrashed || !params.actorHasTargetAccess) {
    return {
      outcome: 'neutral_unavailable',
      discloseTitle: false,
      redirectTo: '/app/home'
    };
  }
  return {
    outcome: 'open_target',
    discloseTitle: true,
    redirectTo: params.normalizedPath
  };
}

export interface HelpGuideArticle {
  id: string;
  title: string;
  category:
    | 'getting_started'
    | 'projects_workspace'
    | 'tasks_schedule_reminders'
    | 'people_permissions'
    | 'files_storage'
    | 'search_ai';
  audience: 'creator' | 'member' | 'all';
  publicSignedOutVisible: boolean;
  summary: string;
  version: string;
}

/**
 * Phase 25 §§28–33: Maintained, version-appropriate MVP Help & Guides catalog.
 * Never advertises deferred features (Catch Me Up, What Changed?, external mailbox capture, autonomous AI edits).
 */
export const MVP_HELP_GUIDES: readonly HelpGuideArticle[] = [
  {
    id: 'quick-start-creator',
    title: 'Quick Start for Organisation Creators',
    category: 'getting_started',
    audience: 'creator',
    publicSignedOutVisible: true,
    summary:
      'Create your Organisation, set up your first Project, connect authorised storage, and invite Members.',
    version: '1.0'
  },
  {
    id: 'quick-start-member',
    title: 'Quick Start for Team Members',
    category: 'getting_started',
    audience: 'member',
    publicSignedOutVisible: true,
    summary:
      'Use Workspace for your own files outside Projects, and for your Boards, Tasks, Schedule, Meetings and Reminders. All Projects are on the Projects page.',
    version: '1.0'
  },
  {
    id: 'projects-and-workspace',
    title: 'Projects, Project Work Space & Project Documents',
    category: 'projects_workspace',
    audience: 'all',
    publicSignedOutVisible: false,
    summary:
      'Organise real customer-controlled files in Project Work Space and formal files in Project Documents without copying binaries.',
    version: '1.0'
  },
  {
    id: 'people-teams-permissions',
    title: 'People, Teams & Project Access Levels',
    category: 'people_permissions',
    audience: 'all',
    publicSignedOutVisible: false,
    summary:
      'Understand Organisation roles, Project View/Edit/Full Access, and how storage-provider permissions remain independent.',
    version: '1.0'
  },
  {
    id: 'search-and-ai-boundaries',
    title: 'Unified Search, Grounded AI & Coverage Limits',
    category: 'search_ai',
    audience: 'all',
    publicSignedOutVisible: true,
    summary:
      'Use Ask / Search for deterministic retrieval, Brief Me, and What Needs Attention with explicit citations and NAS metadata-only defaults.',
    version: '1.0'
  }
];

/**
 * Phase 25 §§29, 31–32: Deterministic Help guide search that works without AI
 * and restricts signed-out queries strictly to public non-confidential guides.
 */
export function searchHelpGuides(
  query: string,
  options?: { publicOnly?: boolean }
): HelpGuideArticle[] {
  const q = query.trim().toLowerCase();
  const pool = options?.publicOnly
    ? MVP_HELP_GUIDES.filter((g) => g.publicSignedOutVisible)
    : [...MVP_HELP_GUIDES];

  if (!q) return pool;
  return pool.filter(
    (g) =>
      g.title.toLowerCase().includes(q) ||
      g.summary.toLowerCase().includes(q) ||
      g.category.toLowerCase().includes(q)
  );
}
