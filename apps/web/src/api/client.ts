import { SERVER_AWAY, isKept, lastSeen } from '../offline/lastSeen';
import type { FolderAccess, FolderAccessChoice } from '@cwos/ui';
import type { ProjectFacts, SavedViewPreferences } from '@cwos/ui';
import type {
  ActiveMemberItem,
  BillingStatusViewModel,
  DeletedScheduleItem,
  DuplicateFlag,
  MeetingWorkspaceData,
  NewScheduleReminder,
  RecordReference,
  ScheduleAttachment,
  ScheduleReminder,
  SendPreview,
  FormerMemberItem,
  ManageInvitationItem,
  ManageMemberItem,
  MemberDetailsViewModel,
  OffboardingImpactSummaryView,
  OnboardingState,
  OrgTeamDetailsViewModel,
  OrgTeamSummary,
  TeamImpactSummaryView,
  UpdateMemberProfilePayload
} from '@cwos/ui';
import type {
  BoardCanvasItem,
  CwosInspectResponse,
  BoardConnectorItem,
  BoardPlacementItem,
  BoardSectionItem,
  BoardSummaryItem,
  BoardTemplateDefinition,
  PanelLayout,
  ReminderOccurrenceView,
  RecurrenceScope,
  ScheduleItemSummary,
  ScheduleViewPreferences,
  TaskSummaryRecord,
  TaskViewPreferences,
  UserPinItem,
  VisualBoardMeta,
  VisualBoardWorkspacePayload
} from '@cwos/domain';
import type { DemoPeople, ProjectKeptItem, TaskDetailsPayload, TaskMentionable } from '@cwos/ui';
import {
  AcceptInvitationRequest,
  CreateOrganisationRequest,
  EmailLoginRequest,
  EmailSignupRequest,
  EvaluateDeepLinkResponse,
  ExportManifest,
  ForgotPasswordRequest,
  InvitationLookupResponse,
  PkceCallbackRequest,
  PkceStartRequest,
  PostAuthBootstrapResponse,
  ResendVerificationRequest,
  ResetPasswordRequest,
  TermsDocument,
  VerifyEmailRequest
} from '@cwos/api-contracts';
import type {
  OfflineLeaseDto,
  ResolveSyncConflictRequest,
  SyncBootstrapResponse,
  SyncPullResponse,
  SyncPushRequest,
  SyncPushResponse
} from '@cwos/sync-contracts';

export class ApiClientError extends Error {
  constructor(
    public readonly statusCode: number,
    public readonly code: string,
    message: string,
    public readonly details?: Record<string, unknown>
  ) {
    super(message);
    this.name = 'ApiClientError';
  }
}

export interface ProviderProof { code: string; codeVerifier: string; redirectUri: string }

export interface SearchEvidence {
  sourceType?: string;
  sourceRecordId: string;
  projectId?: string;
  sourceTitle?: string;
  citableExcerptOrField?: string | null;
  section?: 'work_space' | 'project_documents' | 'project_library' | 'organisation_library';
  startsAt?: string;
  isFolder?: boolean;
  /** Folder path of a file, inside its Project folder. */
  path?: string | null;
  /** The real file behind it, by which the desktop app can read it. */
  physicalSourceIdentityId?: string;
}
/** A record attached to a question. The server reads it, the app only names it. */
export interface AttachedRef { kind: string; id: string }
export interface WorkOverview {
  from: string;
  to: string;
  timeZone: string;
  /** `key` names the lists of Brief Me that Home reads. */
  sections: Array<{ key?: string; label: string; total: number; items: SearchEvidence[] }>;
}

export interface SavedConversation {
  id: string;
  scopeKey: string;
  title: string;
  pinned: boolean;
  updatedAt: string;
  turns: Array<{
    id: string; query: string; askedAt?: string; answer?: string; fileNames?: string[]; redacted?: boolean; attached?: SearchEvidence[];
    evidence: SearchEvidence[];
  }>;
}

export interface GovernanceSummary {
  owners: Array<{ membershipId: string; displayName: string; canonicalEmail: string; isPrimaryOwner: boolean }>;
  pendingRequests: Array<{ id: string; requestKind: 'add_owner' | 'transfer_primary_ownership'; targetMembershipId: string; targetDisplayName: string; expiresAt: string }>;
  recoveryRequests: Array<{ id: string; status: string; createdAt: string }>;
}

export interface MyOwnershipRequest { id: string; requestKind: 'add_owner' | 'transfer_primary_ownership'; initiatedByName: string; expiresAt: string }

export interface EstablishSessionApiResponse {
  sessionToken: string;
  expiresAt: string;
  bootstrap: PostAuthBootstrapResponse;
}

export async function apiFetch<T>(url: string, init?: RequestInit): Promise<T> {
  const kept = (init?.method ?? 'GET') === 'GET' && isKept(url);
  /** Without a connection a page shows what this device saw last. */
  const fromDevice = async (failure: unknown): Promise<T> => {
    const seen = kept ? await lastSeen.read(url) : undefined;
    if (seen === undefined) throw failure;
    window.dispatchEvent(new Event(SERVER_AWAY));
    return seen as T;
  };
  let response: Response;
  try {
    response = await fetch(url, {
    credentials: 'include',
    ...init,
    headers: {
      // The browser sets the multipart boundary itself.
      ...(init?.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
      Accept: 'application/json',
      ...(init?.headers ?? {})
    }
    });
  } catch (cause) {
    if (init?.signal?.aborted) throw cause;
    return fromDevice(cause);
  }

  if (!response.ok) {
    let payload: { code?: string; message?: string; details?: Record<string, unknown> } = {};
    try {
      payload = (await response.json()) as typeof payload;
    } catch {
      payload = {};
    }
    const failure = new ApiClientError(
      response.status,
      payload.code ?? `HTTP_${response.status}`,
      payload.message ?? 'Request failed. Please try again.',
      payload.details
    );
    // The desktop app and a proxy in front of the server answer like this when the server cannot be reached.
    if ([502, 503, 504].includes(response.status)) return fromDevice(failure);
    if (kept && [401, 403, 404].includes(response.status)) lastSeen.forget(url);
    throw failure;
  }

  const data = (await response.json()) as T;
  if (kept) lastSeen.write(url, data);
  return data;
}

/** The real folder last used for copies made from the Notes of a Project. */
export interface NoteAttachmentDefault { connectionId: string; destinationRelativePath: string; connectionDisplayName: string; providerKind: 'local_fs' | 'nas_smb' | 'google_drive' | 'onedrive' | 'dropbox' }

export const webApiClient = {
  getLayouts() {
    return apiFetch<{ layouts: Record<string, PanelLayout> }>('/v1/preferences/layouts');
  },

  saveLayout(key: string, layout: PanelLayout) {
    return apiFetch(`/v1/preferences/layouts/${encodeURIComponent(key)}`, { method: 'PUT', body: JSON.stringify(layout) });
  },

  resetLayout(key: string) {
    return apiFetch(`/v1/preferences/layouts/${encodeURIComponent(key)}`, { method: 'DELETE' });
  },

  getSearchCapabilities() {
    return apiFetch<{
      attachments: {
        enabled: boolean; reason: string | null; providerName: string; accept: string[];
        maxFiles: number; maxFileBytes: number; maxTotalBytes: number;
      };
    }>('/v1/search/capabilities');
  },

  askWithFiles(query: string, projectId: string | undefined, files: Array<{ file: File; inclusionId?: string }>, attached: AttachedRef[], signal: AbortSignal, requestId: string) {
    const data = new FormData();
    data.append('query', query);
    if (projectId) data.append('projectId', projectId);
    const sources = files.flatMap((f, index) => (f.inclusionId ? [{ index, inclusionId: f.inclusionId }] : []));
    data.append('requestId', requestId);
    if (attached.length) data.append('attached', JSON.stringify(attached));
    if (sources.length) data.append('sources', JSON.stringify(sources));
    for (const { file } of files) data.append('files', file);
    return apiFetch<{
      answer?: string;
      coverageLimitations?: string[];
      evidence: Array<{ sourceType: string; sourceRecordId: string; projectId?: string; sourceTitle?: string; citableExcerptOrField?: string | null }>;
    }>('/v1/search/ask-files', { method: 'POST', body: data, signal });
  },

  queryWorkspace(query: string, projectId: string | undefined, ask: boolean, signal: AbortSignal, requestId?: string, attached: AttachedRef[] = [], conversationId?: string) {
    return apiFetch<{
      answer?: string;
      coverageLimitations?: string[];
      evidence: SearchEvidence[];
    }>(
      ask ? '/v1/search/ask' : '/v1/search',
      { method: 'POST', body: JSON.stringify({ query, projectId, requestId: ask ? requestId : undefined, ...(ask && attached.length ? { attached } : {}), ...(ask && conversationId ? { conversationId } : {}) }), signal }
    );
  },

  /** What this person can open and attach to a question. No words list the latest of each kind. */
  listAttachable(query: string, signal: AbortSignal) {
    return apiFetch<{ evidence: SearchEvidence[] }>('/v1/search/attachable', { method: 'POST', body: JSON.stringify({ query }), signal });
  },

  getWorkOverview(kind: 'brief' | 'attention', projectId: string | undefined, signal: AbortSignal) {
    const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
    return apiFetch<WorkOverview>('/v1/search/overview', { method: 'POST', body: JSON.stringify({ kind, projectId, timeZone }), signal });
  },

  summariseRecord(body: { kind: string; id: string; requestId: string }) {
    return apiFetch<{ answer: string; note: string | null }>('/v1/search/summarise', { method: 'POST', body: JSON.stringify(body) });
  },

  findRelated(body: { kind: string; id: string }, signal: AbortSignal) {
    return apiFetch<Pick<WorkOverview, 'sections'>>('/v1/search/related', { method: 'POST', body: JSON.stringify(body), signal });
  },

  getEntryConfig(): Promise<{ terms: TermsDocument; webAddress?: string | null; desktopDownload?: string | null; demo?: DemoPeople; officeServer?: boolean; auth0Configured?: boolean }> {
    return apiFetch('/v1/auth/entry-config', { method: 'GET' });
  },

  acceptTerms(termsVersion: string): Promise<{ accepted: true }> {
    return apiFetch('/v1/auth/accept-terms', { method: 'POST', body: JSON.stringify({ termsVersion }) });
  },

  getOnboarding(): Promise<OnboardingState> {
    return apiFetch<{ onboarding: OnboardingState }>('/v1/profile/preferences').then((r) => r.onboarding);
  },

  updateOnboarding(onboarding: Partial<OnboardingState>): Promise<unknown> {
    return apiFetch('/v1/profile/preferences', { method: 'PATCH', body: JSON.stringify({ onboarding }) });
  },

  getBootstrap(deepLink?: string): Promise<PostAuthBootstrapResponse> {
    const q = deepLink ? `?deepLink=${encodeURIComponent(deepLink)}` : '';
    return apiFetch(`/v1/auth/bootstrap${q}`, { method: 'GET' });
  },

  startPkce(body: PkceStartRequest): Promise<{
    authorizationUrl: string;
    codeVerifier: string;
    state: string;
    nonce: string;
    sanitizedDeepLink: string | null;
  }> {
    return apiFetch('/v1/auth/pkce/start', { method: 'POST', body: JSON.stringify(body) });
  },

  completePkceCallback(body: PkceCallbackRequest): Promise<EstablishSessionApiResponse> {
    return apiFetch('/v1/auth/pkce/callback', { method: 'POST', body: JSON.stringify(body) });
  },

  signupEmail(body: EmailSignupRequest): Promise<EstablishSessionApiResponse> {
    return apiFetch('/v1/auth/signup/email', { method: 'POST', body: JSON.stringify(body) });
  },

  loginEmail(body: EmailLoginRequest): Promise<EstablishSessionApiResponse> {
    return apiFetch('/v1/auth/login/email', { method: 'POST', body: JSON.stringify(body) });
  },

  verifyEmail(body: VerifyEmailRequest): Promise<{
    verified: boolean;
    status: 'verified' | 'already_verified' | 'expired' | 'invalid';
    message: string;
  }> {
    return apiFetch('/v1/auth/verify-email', { method: 'POST', body: JSON.stringify(body) });
  },

  resendVerification(body: ResendVerificationRequest): Promise<{ accepted: true; message: string }> {
    return apiFetch('/v1/auth/resend-verification', { method: 'POST', body: JSON.stringify(body) });
  },

  forgotPassword(body: ForgotPasswordRequest): Promise<{ accepted: true; message: string }> {
    return apiFetch('/v1/auth/forgot-password', { method: 'POST', body: JSON.stringify(body) });
  },

  resetPassword(body: ResetPasswordRequest): Promise<{ reset: boolean; message: string }> {
    return apiFetch('/v1/auth/reset-password', { method: 'POST', body: JSON.stringify(body) });
  },

  signOut(): Promise<{ signedOut: true }> {
    return apiFetch('/v1/auth/sign-out', { method: 'POST', body: '{}' });
  },

  createOrganisation(body: CreateOrganisationRequest): Promise<{
    orgId: string;
    membershipId: string;
    displayName: string;
    role: 'owner';
    isPrimaryOwner: true;
    trialEndsAt: string;
  }> {
    return apiFetch('/v1/orgs', { method: 'POST', body: JSON.stringify(body) });
  },

  lookupInvitation(token: string): Promise<InvitationLookupResponse> {
    return apiFetch('/v1/invitations/lookup', { method: 'POST', body: JSON.stringify({ token }) });
  },

  acceptInvitation(body: AcceptInvitationRequest): Promise<{
    membershipId: string;
    orgId: string;
    orgLifecycle: string;
    activationGeneration: number;
    role: 'member';
  }> {
    return apiFetch('/v1/invitations/accept', { method: 'POST', body: JSON.stringify(body) });
  },

  listProjects(): Promise<{
    projects: Array<{
      personallyInvolved?: boolean;
      id?: string;
      projectId: string;
      name: string;
      sectionId?: string | null;
      subsectionId?: string | null;
      thumbnailUrl?: string | null;
      aboutContent?: string;
      aboutRevision?: number;
      hierarchyRevision?: number;
      lifecycle: string;
      trashedAt?: string | null;
      scheduledPurgeAt?: string | null;
      previousSectionId?: string | null;
      previousSubsectionId?: string | null;
      rowRevision?: number;
      createdAt?: string | null;
      updatedAt?: string | null;
      effectiveAccess?: 'view' | 'edit' | 'full';
    }>;
  }> {
    return apiFetch('/v1/projects', { method: 'GET' });
  },

  getProject(projectId: string): Promise<{
    id: string;
    orgId: string;
    name: string;
    sectionId: string | null;
    subsectionId: string | null;
    thumbnailUrl?: string | null;
    aboutContent: string;
    aboutRevision: number;
    hierarchyRevision: number;
    lifecycle: string;
    trashedAt?: string | null;
    scheduledPurgeAt?: string | null;
    rowRevision: number;
    effectiveAccess: 'view' | 'edit' | 'full';
    personallyInvolved?: boolean;
    provenance: string;
  }> {
    return apiFetch(`/v1/projects/${encodeURIComponent(projectId)}`, { method: 'GET' });
  },

  createProject(body: {
    idempotencyKey: string;
    projectId?: string;
    name: string;
    sectionId?: string;
    subsectionId?: string;
  }): Promise<{
    projectId: string;
    name: string;
    sectionId: string | null;
    subsectionId: string | null;
    thumbnailUrl?: string | null;
    rowRevision: number;
    hierarchyRevision: number;
  }> {
    return apiFetch('/v1/projects', { method: 'POST', body: JSON.stringify(body) });
  },

  evaluateDeepLink(path: string): Promise<EvaluateDeepLinkResponse> {
    return apiFetch('/v1/navigation/evaluate-deep-link', {
      method: 'POST',
      body: JSON.stringify({ path })
    });
  },

  // Phase 02: People, Shared Profile, Teams, Leave & Notifications
  getMyProfile(): Promise<MemberDetailsViewModel> {
    return apiFetch('/v1/profile/me', { method: 'GET' });
  },

  updateMyProfile(payload: UpdateMemberProfilePayload): Promise<MemberDetailsViewModel> {
    return apiFetch('/v1/profile/me', { method: 'PATCH', body: JSON.stringify(payload) });
  },

  listActiveMembers(q?: string): Promise<{ members: ActiveMemberItem[] }> {
    const query = q?.trim() ? `?q=${encodeURIComponent(q.trim())}` : '';
    return apiFetch(`/v1/people/members${query}`, { method: 'GET' });
  },

  getMemberDetails(membershipId: string): Promise<MemberDetailsViewModel> {
    return apiFetch(`/v1/people/members/${encodeURIComponent(membershipId)}`, { method: 'GET' });
  },

  updateMemberProfile(
    membershipId: string,
    payload: UpdateMemberProfilePayload
  ): Promise<MemberDetailsViewModel> {
    return apiFetch(`/v1/people/members/${encodeURIComponent(membershipId)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload)
    });
  },

  listManageMembers(q?: string): Promise<{ members: ManageMemberItem[] }> {
    const query = q?.trim() ? `?q=${encodeURIComponent(q.trim())}` : '';
    return apiFetch(`/v1/people/manage/members${query}`, { method: 'GET' });
  },

  listManageInvitations(q?: string): Promise<{ invitations: ManageInvitationItem[] }> {
    const query = q?.trim() ? `?q=${encodeURIComponent(q.trim())}` : '';
    return apiFetch(`/v1/people/manage/invitations${query}`, { method: 'GET' });
  },

  listFormerMembers(q?: string): Promise<{ formerMembers: FormerMemberItem[] }> {
    const query = q?.trim() ? `?q=${encodeURIComponent(q.trim())}` : '';
    return apiFetch(`/v1/people/manage/former-members${query}`, { method: 'GET' });
  },

  /** Who can open one folder of a Project. Needs Full Access. */
  getFolderAccess(inclusionId: string): Promise<FolderAccess> { return apiFetch(`/v1/sources/inclusions/${encodeURIComponent(inclusionId)}/access`, { method: 'GET' }); },
  setFolderAccess(inclusionId: string, choice: FolderAccessChoice): Promise<FolderAccess> {
    return apiFetch(`/v1/sources/inclusions/${encodeURIComponent(inclusionId)}/access`, { method: 'PUT', body: JSON.stringify(choice) });
  },
  listWindowsAccounts(): Promise<{ accounts: Record<string, string> }> { return apiFetch('/v1/sources/windows-accounts', { method: 'GET' }); },
  setWindowsAccount(membershipId: string, account: string | null): Promise<{ account: string | null }> {
    return apiFetch(`/v1/sources/windows-accounts/${encodeURIComponent(membershipId)}`, { method: 'PUT', body: JSON.stringify({ account }) });
  },

  inviteMember(
    orgId: string,
    email: string,
    delivery?: 'email' | 'link'
  ): Promise<{ invitationId: string; invitedEmail: string; alreadyPending?: boolean; emailOff?: boolean }> {
    return apiFetch(`/v1/orgs/${encodeURIComponent(orgId)}/invite`, {
      method: 'POST',
      body: JSON.stringify({ email, delivery })
    });
  },

  createInvitationShareLink(orgId: string, inviteId: string): Promise<{ token: string }> {
    return apiFetch(`/v1/orgs/${encodeURIComponent(orgId)}/invitations/${encodeURIComponent(inviteId)}/share-link`, {
      method: 'POST', body: '{}'
    });
  },

  resendInvitation(orgId: string, inviteId: string): Promise<{ invitationId: string; resent: true; emailOff?: boolean }> {
    return apiFetch(
      `/v1/orgs/${encodeURIComponent(orgId)}/invitations/${encodeURIComponent(inviteId)}/resend`,
      { method: 'POST', body: '{}' }
    );
  },

  cancelInvitation(orgId: string, inviteId: string): Promise<{ invitationId: string; cancelled: true }> {
    return apiFetch(
      `/v1/orgs/${encodeURIComponent(orgId)}/invitations/${encodeURIComponent(inviteId)}/cancel`,
      { method: 'POST', body: '{}' }
    );
  },

  reinviteFormerMember(
    orgId: string,
    membershipId: string
  ): Promise<{ invitationId: string; invitedEmail: string; alreadyPending?: boolean; emailOff?: boolean }> {
    return apiFetch(
      `/v1/orgs/${encodeURIComponent(orgId)}/members/${encodeURIComponent(membershipId)}/reinvite`,
      { method: 'POST', body: '{}' }
    );
  },

  changeMemberRole(
    orgId: string,
    membershipId: string,
    nextRole: 'member' | 'admin'
  ): Promise<{ membershipId: string; role: 'member' | 'admin' }> {
    return apiFetch(
      `/v1/orgs/${encodeURIComponent(orgId)}/members/${encodeURIComponent(membershipId)}/role`,
      { method: 'POST', body: JSON.stringify({ role: nextRole }) }
    );
  },

  previewOffboarding(orgId: string, membershipId: string): Promise<OffboardingImpactSummaryView> {
    return apiFetch(
      `/v1/orgs/${encodeURIComponent(orgId)}/members/${encodeURIComponent(membershipId)}/offboard-preview`,
      { method: 'GET' }
    );
  },

  offboardMember(orgId: string, membershipId: string): Promise<{ offboarded: true; nextGeneration: number }> {
    return apiFetch(
      `/v1/orgs/${encodeURIComponent(orgId)}/members/${encodeURIComponent(membershipId)}/offboard`,
      { method: 'POST', body: JSON.stringify({ confirm: true }) }
    );
  },

  leaveOrganisation(orgId: string): Promise<{ left: true; orgId: string; nextGeneration: number }> {
    return apiFetch(`/v1/orgs/${encodeURIComponent(orgId)}/leave`, {
      method: 'POST',
      body: JSON.stringify({ confirm: true })
    });
  },

  listTeams(opts: { archived?: boolean; q?: string }): Promise<{ teams: OrgTeamSummary[] }> {
    const path = opts.archived ? '/v1/teams/archived' : '/v1/teams';
    const query = opts.q?.trim() ? `?q=${encodeURIComponent(opts.q.trim())}` : '';
    return apiFetch(`${path}${query}`, { method: 'GET' });
  },

  getTeamDetails(teamId: string): Promise<OrgTeamDetailsViewModel> {
    return apiFetch(`/v1/teams/${encodeURIComponent(teamId)}`, { method: 'GET' });
  },

  createTeam(name: string): Promise<{ teamId: string; name: string }> {
    return apiFetch('/v1/teams', { method: 'POST', body: JSON.stringify({ name }) });
  },

  renameTeam(
    teamId: string,
    name: string,
    expectedRevision?: number
  ): Promise<{ teamId: string; name: string; rowRevision: number }> {
    return apiFetch(`/v1/teams/${encodeURIComponent(teamId)}`, {
      method: 'PATCH',
      body: JSON.stringify({ name, expectedRevision })
    });
  },

  previewTeamImpact(
    teamId: string,
    body: { operation: 'add_members' | 'remove_member' | 'archive_team'; membershipIds?: string[] }
  ): Promise<TeamImpactSummaryView> {
    return apiFetch(`/v1/teams/${encodeURIComponent(teamId)}/impact`, {
      method: 'POST',
      body: JSON.stringify(body)
    });
  },

  addTeamMembers(teamId: string, membershipIds: string[]): Promise<{ added: true; addedCount: number }> {
    return apiFetch(`/v1/teams/${encodeURIComponent(teamId)}/members`, {
      method: 'POST',
      body: JSON.stringify({ membershipIds })
    });
  },

  removeTeamMember(
    teamId: string,
    membershipId: string,
    retainProjectIds?: string[]
  ): Promise<{ removed: true }> {
    return apiFetch(
      `/v1/teams/${encodeURIComponent(teamId)}/members/${encodeURIComponent(membershipId)}/remove`,
      {
        method: 'POST',
        body: JSON.stringify({ retainProjectIds })
      }
    );
  },

  archiveTeam(teamId: string): Promise<{ archived: true }> {
    return apiFetch(`/v1/teams/${encodeURIComponent(teamId)}/archive`, { method: 'POST', body: '{}' });
  },

  restoreTeam(teamId: string): Promise<{ restored: true }> {
    return apiFetch(`/v1/teams/${encodeURIComponent(teamId)}/restore`, { method: 'POST', body: '{}' });
  },

  listConsolidatedNotifications(): Promise<{
    notifications: Array<{
      id: string;
      category: string;
      title: string;
      body: string;
      targetKind: string | null;
      targetId: string | null;
      projectId: string | null;
      metadata: Record<string, unknown>;
      readAt: string | null;
      createdAt: string;
    }>;
  }> {
    return apiFetch('/v1/notifications/consolidated', { method: 'GET' });
  },

  markNotificationRead(notificationId: string): Promise<{ read: true }> {
    return apiFetch(`/v1/notifications/${encodeURIComponent(notificationId)}/read`, {
      method: 'POST',
      body: '{}'
    });
  },

  markAllNotificationsRead(): Promise<{ updatedCount: number }> {
    return apiFetch('/v1/notifications/read-all', {
      method: 'POST',
      body: '{}'
    });
  },

  clearReadNotifications(): Promise<{ clearedCount: number }> {
    return apiFetch('/v1/notifications/clear-read', {
      method: 'POST',
      body: '{}'
    });
  },

  // Phase 03: Local-first Sync, Shared Project Hierarchy, Conflicts & Offline Lease
  syncPush(body: SyncPushRequest): Promise<SyncPushResponse> {
    return apiFetch('/v1/sync/push', { method: 'POST', body: JSON.stringify(body) });
  },

  syncPull(cursor?: string): Promise<SyncPullResponse> {
    const qs = cursor ? `?cursor=${encodeURIComponent(cursor)}` : '';
    return apiFetch(`/v1/sync/pull${qs}`, { method: 'GET' });
  },

  syncBootstrap(): Promise<SyncBootstrapResponse> {
    return apiFetch('/v1/sync/bootstrap', { method: 'GET' });
  },

  issueOfflineLease(deviceId: string, orgId: string): Promise<OfflineLeaseDto> {
    return apiFetch('/v1/sync/lease', {
      method: 'POST',
      body: JSON.stringify({ deviceId, orgId })
    });
  },

  listSyncConflicts(): Promise<{
    conflicts: Array<{
      conflictId: string;
      opId: string;
      recordKind: string;
      recordId: string;
      projectId: string | null;
      conflictKind: string;
      authoritativeRevision: number;
      authoritativeSnapshot: Record<string, unknown>;
      localBaseRevision: number;
      localSnapshot: Record<string, unknown>;
      recoverableRevisionId: string | null;
      createdAt: string;
    }>;
  }> {
    return apiFetch('/v1/sync/conflicts', { method: 'GET' });
  },

  resolveSyncConflict(
    conflictId: string,
    body: ResolveSyncConflictRequest
  ): Promise<{ resolved: boolean; result?: { rejectionReason?: string } }> {
    return apiFetch(`/v1/sync/conflicts/${encodeURIComponent(conflictId)}/resolve`, {
      method: 'POST',
      body: JSON.stringify(body)
    });
  },

  getProjectHierarchy(): Promise<{
    sections: Array<{ id: string; name: string; sortOrder: number; rowRevision: number }>;
    subsections: Array<{ id: string; sectionId: string; parentSubsectionId?: string | null; name: string; sortOrder: number; rowRevision: number }>;
    projects: Array<{
      projectId: string;
      name: string;
      sectionId: string | null;
      subsectionId: string | null;
      hierarchyRevision: number;
      rowRevision: number;
      effectiveAccess: 'view' | 'edit' | 'full';
    }>;
  }> {
    return apiFetch('/v1/projects/hierarchy', { method: 'GET' });
  },

  createProjectSection(name: string): Promise<{ id: string; name: string; sortOrder: number; rowRevision: number }> {
    return apiFetch('/v1/projects/hierarchy/sections', {
      method: 'POST',
      body: JSON.stringify({ name })
    });
  },

  updateProjectSection(
    sectionId: string,
    body: { name?: string; sortOrder?: number; expectedRevision?: number }
  ): Promise<{ id: string; name: string; sortOrder: number; rowRevision: number }> {
    return apiFetch(`/v1/projects/hierarchy/sections/${encodeURIComponent(sectionId)}`, {
      method: 'PATCH',
      body: JSON.stringify(body)
    });
  },

  deleteProjectSection(sectionId: string): Promise<{ deleted: true; movedToUngroupedCount: number }> {
    return apiFetch(`/v1/projects/hierarchy/sections/${encodeURIComponent(sectionId)}`, {
      method: 'DELETE'
    });
  },

  createProjectSubsection(
    sectionId: string,
    name: string,
    parentSubsectionId?: string | null
  ): Promise<{ id: string; sectionId: string; parentSubsectionId: string | null; name: string; sortOrder: number; rowRevision: number }> {
    return apiFetch('/v1/projects/hierarchy/subsections', {
      method: 'POST',
      body: JSON.stringify({ sectionId, name, ...(parentSubsectionId ? { parentSubsectionId } : {}) })
    });
  },

  updateProjectSubsection(
    subsectionId: string,
    body: { name?: string; parentSubsectionId?: string | null; sortOrder?: number; expectedRevision?: number }
  ): Promise<{ id: string; sectionId: string; parentSubsectionId: string | null; name: string; sortOrder: number; rowRevision: number }> {
    return apiFetch(`/v1/projects/hierarchy/subsections/${encodeURIComponent(subsectionId)}`, {
      method: 'PATCH',
      body: JSON.stringify(body)
    });
  },

  deleteProjectSubsection(subsectionId: string): Promise<{ deleted: true; movedToParentSectionCount: number }> {
    return apiFetch(`/v1/projects/hierarchy/subsections/${encodeURIComponent(subsectionId)}`, {
      method: 'DELETE'
    });
  },

  reorderProjectHierarchy(body: {
    sectionIds?: string[];
    sectionId?: string;
    subsectionIds?: string[];
  }): Promise<{ reordered: true }> {
    return apiFetch('/v1/projects/hierarchy/reorder', {
      method: 'POST',
      body: JSON.stringify(body)
    });
  },

  moveProjectHierarchy(
    projectId: string,
    body: { sectionId: string | null; subsectionId: string | null; expectedHierarchyRevision?: number }
  ): Promise<{
    projectId: string;
    sectionId: string | null;
    subsectionId: string | null;
    hierarchyRevision: number;
  }> {
    return apiFetch(`/v1/projects/${encodeURIComponent(projectId)}/hierarchy/move`, {
      method: 'POST',
      body: JSON.stringify(body)
    });
  },

  updateProjectAbout(
    projectId: string,
    body: { content: string; expectedAboutRevision: number }
  ): Promise<{ projectId: string; aboutContent: string; aboutRevision: number }> {
    return apiFetch(`/v1/projects/${encodeURIComponent(projectId)}/about`, {
      method: 'PUT',
      body: JSON.stringify(body)
    });
  },

  archiveProject(projectId: string): Promise<{
    projectId: string;
    lifecycle: string;
    rowRevision: number;
    sectionId: string | null;
    subsectionId: string | null;
  }> {
    return apiFetch(`/v1/projects/${encodeURIComponent(projectId)}/archive`, { method: 'POST' });
  },

  trashProject(projectId: string): Promise<{
    projectId: string;
    lifecycle: string;
    rowRevision: number;
    sectionId: string | null;
    subsectionId: string | null;
  }> {
    return apiFetch(`/v1/projects/${encodeURIComponent(projectId)}/trash`, { method: 'POST' });
  },

  restoreProject(projectId: string): Promise<{
    projectId: string;
    lifecycle: string;
    rowRevision: number;
    sectionId: string | null;
    subsectionId: string | null;
  }> {
    return apiFetch(`/v1/projects/${encodeURIComponent(projectId)}/restore`, { method: 'POST' });
  },

  permanentlyDeleteProject(projectId: string): Promise<{ deleted: true; projectId: string }> {
    return apiFetch(`/v1/projects/${encodeURIComponent(projectId)}/permanent`, { method: 'DELETE' });
  },

  getProjectTeam(projectId: string): Promise<{
    projectId: string;
    effectiveAccess: 'view' | 'edit' | 'full';
    creatorMembershipId: string | null;
    members: Array<{
      membershipId: string;
      accountId: string;
      displayName: string;
      email: string | null;
      orgRole: string;
      effectiveAccess: 'view' | 'edit' | 'full';
      directGrantLevel: 'view' | 'edit' | 'full' | null;
      grantOrigin: string | null;
      orgTeams: Array<{ id: string; name: string }>;
    }>;
    linkedTeams: Array<{
      teamId: string;
      name: string;
      description: string;
      level: 'view' | 'edit';
      memberCount: number;
      members: Array<{
        membershipId: string;
        accountId: string;
        displayName: string;
        email: string | null;
      }>;
    }>;
    groups: Array<{
      id: string;
      name: string;
      participants: Array<{
        membershipId: string;
        displayName: string;
        email: string | null;
      }>;
    }>;
    projectTeamParticipants: Array<{
      membershipId: string;
      displayName: string;
      email: string | null;
    }>;
    accessGrants: Array<{
      membershipId: string;
      accountId: string;
      displayName: string;
      email: string | null;
      orgRole: string;
      isPrimaryOwner: boolean;
      isOrgAdminOrOwner: boolean;
      effectiveAccess: 'view' | 'edit' | 'full' | 'none';
      provenance: string;
      directGrantLevel: 'view' | 'edit' | 'full' | null;
      grantOrigin: string | null;
      isProjectTeamParticipant: boolean;
      orgTeams: Array<{ id: string; name: string }>;
    }>;
    availableOrgMembers: Array<{
      membershipId: string;
      displayName: string;
      email: string | null;
      orgRole: string;
    }>;
    availableOrgTeams: Array<{
      teamId: string;
      name: string;
      description: string;
      memberCount: number;
    }>;
  }> {
    return apiFetch(`/v1/projects/${encodeURIComponent(projectId)}/team`, { method: 'GET' });
  },

  addProjectTeamMembers(
    projectId: string,
    body: { membershipIds: string[]; level?: 'view' | 'edit' | 'full'; preserveExistingDirectGrants?: boolean }
  ): Promise<{ addedMembershipIds: string[]; skippedExistingGrants: string[] }> {
    return apiFetch(`/v1/projects/${encodeURIComponent(projectId)}/team/members`, {
      method: 'POST',
      body: JSON.stringify(body)
    });
  },

  previewRemoveProjectTeamMemberImpact(
    projectId: string,
    membershipId: string
  ): Promise<{
    membershipId: string;
    displayName: string;
    willLoseProjectAccess: boolean;
    remainingAccessSources: {
      directAccessLevel: 'view' | 'edit' | 'full' | null;
      activeLinkedTeams: Array<{ teamId: string; name: string; level: 'view' | 'edit' }>;
      orgRoleInherent: boolean;
    };
    groupMembershipsToRemove: Array<{ id: string; name: string }>;
  }> {
    return apiFetch(
      `/v1/projects/${encodeURIComponent(projectId)}/team/members/${encodeURIComponent(membershipId)}/remove-impact`,
      { method: 'GET' }
    );
  },

  removeProjectTeamMember(projectId: string, membershipId: string): Promise<{ removed: true }> {
    return apiFetch(
      `/v1/projects/${encodeURIComponent(projectId)}/team/members/${encodeURIComponent(membershipId)}`,
      { method: 'DELETE' }
    );
  },

  setProjectDirectGrant(
    projectId: string,
    membershipId: string,
    level: 'view' | 'edit' | 'full'
  ): Promise<{ granted: true; level: string }> {
    return apiFetch(`/v1/projects/${encodeURIComponent(projectId)}/direct-grants/${encodeURIComponent(membershipId)}`, {
      method: 'PUT',
      body: JSON.stringify({ level })
    });
  },

  removeProjectDirectGrant(projectId: string, membershipId: string): Promise<{ revoked: true }> {
    return apiFetch(`/v1/projects/${encodeURIComponent(projectId)}/direct-grants/${encodeURIComponent(membershipId)}`, {
      method: 'DELETE'
    });
  },

  setProjectLinkedTeam(
    projectId: string,
    teamId: string,
    level: 'view' | 'edit'
  ): Promise<{ linked: true; level: 'view' | 'edit' }> {
    return apiFetch(`/v1/projects/${encodeURIComponent(projectId)}/linked-teams/${encodeURIComponent(teamId)}`, {
      method: 'PUT',
      body: JSON.stringify({ level })
    });
  },

  unlinkProjectTeam(projectId: string, teamId: string): Promise<{ unlinked: true }> {
    return apiFetch(`/v1/projects/${encodeURIComponent(projectId)}/linked-teams/${encodeURIComponent(teamId)}`, {
      method: 'DELETE'
    });
  },

  createProjectGroup(
    projectId: string,
    body: { name: string; memberIds?: string[] }
  ): Promise<{ id: string; projectId: string; name: string }> {
    return apiFetch(`/v1/projects/${encodeURIComponent(projectId)}/groups`, {
      method: 'POST',
      body: JSON.stringify(body)
    });
  },

  renameProjectGroup(
    projectId: string,
    groupId: string,
    name: string
  ): Promise<{ id: string; projectId: string; name: string }> {
    return apiFetch(`/v1/projects/${encodeURIComponent(projectId)}/groups/${encodeURIComponent(groupId)}`, {
      method: 'PATCH',
      body: JSON.stringify({ name })
    });
  },

  deleteProjectGroup(projectId: string, groupId: string): Promise<{ deleted: true }> {
    return apiFetch(`/v1/projects/${encodeURIComponent(projectId)}/groups/${encodeURIComponent(groupId)}`, {
      method: 'DELETE'
    });
  },

  addProjectGroupMember(projectId: string, groupId: string, membershipId: string): Promise<{ added: true }> {
    return apiFetch(
      `/v1/projects/${encodeURIComponent(projectId)}/groups/${encodeURIComponent(groupId)}/members/${encodeURIComponent(membershipId)}`,
      { method: 'PUT' }
    );
  },

  removeProjectGroupMember(projectId: string, groupId: string, membershipId: string): Promise<{ removed: true }> {
    return apiFetch(
      `/v1/projects/${encodeURIComponent(projectId)}/groups/${encodeURIComponent(groupId)}/members/${encodeURIComponent(membershipId)}`,
      { method: 'DELETE' }
    );
  },

  // Phase 07 Work Space, Sources, Stage & Preferences
  getProjectWorkSpace(projectId: string, includeHidden = false) {
    const q = includeHidden ? '?includeHidden=true' : '';
    return apiFetch<{
      entries: Array<{
        primaryInclusionId: string;
        physicalIdentityId: string;
        overlappingInclusionIds: string[];
        connectionId: string;
        connectionDisplayName: string;
        providerKind: 'local_fs' | 'nas_smb' | 'google_drive' | 'onedrive' | 'dropbox';
        relativePath: string;
        parentRelativePath: string;
        isDirectory: boolean;
        isFolderRoot: boolean;
        displayName: string;
        availability:
          | 'available'
          | 'temporarily_unavailable'
          | 'storage_unavailable'
          | 'reauth_required'
          | 'permission_revoked'
          | 'provider_permission_revoked'
          | 'disconnected'
          | 'physically_deleted'
          | 'identity_ambiguous'
          | 'unindexed_unsupported';
        hiddenFromSection: boolean;
        detectedApplication: string;
        fileSizeBytes: number | null;
        lastModifiedAt: string | null;
        storageLocationLabel: string | null;
        pinned: boolean;
        contextMetadata: {
          description: string | null;
          stage: string | null;
          progress: 'Not Started' | 'In Progress' | 'Nearly Complete' | 'Complete' | null;
          referenceNumber: string | null;
          rowRevision: number;
          fieldRevisions: Record<string, number>;
        } | null;
      }>;
      connections: Array<{
        connectionId: string;
        providerKind: 'local_fs' | 'nas_smb' | 'google_drive' | 'onedrive' | 'dropbox';
        displayName: string;
        state: string;
        entryCount: number;
        isFolderRoot: boolean;
        disconnectedAt: string | null;
      }>;
      approvedStages: Array<{ id: string; label: string; sortOrder: number }>;
      stageAliases?: Record<string, string>;
      dashboardSummary?: {
        totalVisibleFiles: number;
        byStage: Array<{ label: string; count: number }>;
        byProgress: Array<{
          label: 'Not set' | 'Not Started' | 'In Progress' | 'Nearly Complete' | 'Complete';
          count: number;
        }>;
      };
      needsAttentionConnectionCount: number;
    }>(`/v1/sources/projects/${encodeURIComponent(projectId)}/work-space${q}`, { method: 'GET' });
  },

  updateInclusionMetadata(
    inclusionId: string,
    body: {
      description?: string | null;
      stage?: string | null;
      progress?: 'Not Started' | 'In Progress' | 'Nearly Complete' | 'Complete' | null;
      referenceNumber?: string | null;
      expectedRevision?: number;
      baseFieldRevisions?: Record<string, number>;
    }
  ) {
    return apiFetch<{
      inclusionId: string;
      updated: boolean;
      rowRevision: number;
      fieldRevisions: Record<string, number>;
    }>(`/v1/sources/inclusions/${encodeURIComponent(inclusionId)}/metadata`, {
      method: 'PATCH',
      body: JSON.stringify(body)
    });
  },

  setInclusionVisibility(inclusionId: string, hiddenFromSection: boolean) {
    return apiFetch<{ inclusionId: string; hiddenFromSection: boolean }>(
      `/v1/sources/inclusions/${encodeURIComponent(inclusionId)}/visibility`,
      { method: 'PATCH', body: JSON.stringify({ hiddenFromSection }) }
    );
  },

  removeSourceInclusion(inclusionId: string) {
    return apiFetch<{ removed: boolean; physicalFilesDeleted: false }>(
      `/v1/sources/inclusions/${encodeURIComponent(inclusionId)}`,
      { method: 'DELETE' }
    );
  },

  restoreSourceInclusion(inclusionId: string) {
    return apiFetch<{ restored: boolean }>(`/v1/sources/inclusions/${encodeURIComponent(inclusionId)}/restore`, { method: 'POST' });
  },

  disconnectSourceConnection(connectionId: string) {
    return apiFetch<{ disconnected: boolean; physicalFilesDeleted: false }>(
      `/v1/sources/connections/${encodeURIComponent(connectionId)}/disconnect`,
      { method: 'POST', body: JSON.stringify({ confirmDisconnect: true }) }
    );
  },

  reconnectSourceConnection(connectionId: string) {
    return apiFetch<{ reconnected: boolean; connectionId: string }>(
      `/v1/sources/connections/${encodeURIComponent(connectionId)}/reconnect`,
      { method: 'POST' }
    );
  },

  /** Deletes what is known about a disconnected folder. The files stay in the storage. */
  forgetSourceConnection(connectionId: string) {
    return apiFetch<{ forgotten: boolean }>(`/v1/sources/connections/${encodeURIComponent(connectionId)}/forget`, { method: 'POST' });
  },

  discardInclusionMetadata(inclusionId: string) {
    return apiFetch<{ discarded: boolean }>(
      `/v1/sources/inclusions/${encodeURIComponent(inclusionId)}/metadata`,
      { method: 'DELETE' }
    );
  },

  /** The person's own files outside Projects, in the same form as those of a Project. */
  getWorkspaceFiles(includeHidden = false) {
    return apiFetch<Awaited<ReturnType<typeof this.getProjectWorkSpace>>>(`/v1/sources/personal${includeHidden ? '?includeHidden=true' : ''}`, { method: 'GET' });
  },

  addSourceToProject(inclusionId: string, projectId: string) {
    return apiFetch<{ status: 'added' | 'already'; inclusionId: string; connectionId: string }>(`/v1/sources/inclusions/${encodeURIComponent(inclusionId)}/add-to-project`, { method: 'POST', body: JSON.stringify({ projectId }) });
  },

  updateProjectDetails(projectId: string, body: { name?: string; coverUrl?: string | null }) {
    return apiFetch<{ projectId: string; name: string; thumbnailUrl: string | null; rowRevision: number }>(`/v1/projects/${encodeURIComponent(projectId)}`, { method: 'PATCH', body: JSON.stringify(body) });
  },

  getProjectFacts() {
    return apiFetch<{ facts: Array<ProjectFacts & { projectId: string }> }>('/v1/projects/facts', { method: 'GET' });
  },

  getWorkSpacePreferences() {
    return apiFetch<SavedViewPreferences>('/v1/sources/preferences/work-space', { method: 'GET' });
  },

  saveWorkSpacePreferences(body: SavedViewPreferences) {
    return apiFetch<typeof body>('/v1/sources/preferences/work-space', {
      method: 'PATCH',
      body: JSON.stringify(body)
    });
  },

  setUserPin(body: {
    targetKind: 'project' | 'project_note' | 'board' | 'task' | 'source_inclusion';
    targetId: string;
    projectId?: string;
  }) {
    return apiFetch<{ pinned: true; targetKind: string; targetId: string }>('/v1/my-work/pins', {
      method: 'PUT',
      body: JSON.stringify(body)
    });
  },

  removeUserPin(targetKind: string, targetId: string) {
    return apiFetch<{ removed: true }>(
      `/v1/my-work/pins/${encodeURIComponent(targetKind)}/${encodeURIComponent(targetId)}`,
      { method: 'DELETE' }
    );
  },

  listUserPins() {
    return apiFetch<{
      pins: Array<{
        id: string;
        targetKind: string;
        targetId: string;
        projectId: string | null;
        labelSnapshot: string;
        status?: 'active' | 'unavailable';
        createdAt: string;
      }>;
    }>('/v1/my-work/pins', { method: 'GET' });
  },

  getOrgWorkSpaceStages(includeInactive = false) {
    const q = includeInactive ? '?includeInactive=true' : '';
    return apiFetch<{
      stages: Array<{ id: string; label: string; sortOrder: number; isActive: boolean }>;
    }>(`/v1/sources/orgs/stages${q}`, { method: 'GET' });
  },

  renameOrgWorkSpaceStage(id: string, expectedLabel: string, label: string) {
    return apiFetch<{
      stages: Array<{ id: string; label: string; sortOrder: number; isActive: boolean }>;
      stageAliases: Record<string, string>;
    }>(`/v1/sources/orgs/stages/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify({ expectedLabel, label })
    });
  },

  updateOrgWorkSpaceStages(stages: Array<{ label: string; sortOrder: number; isActive: boolean }>) {
    return apiFetch<{
      stages: Array<{ id: string; label: string; sortOrder: number; isActive: boolean }>;
    }>('/v1/sources/orgs/stages', {
      method: 'POST',
      body: JSON.stringify({ stages })
    });
  },

  listConnectionsByScope(scope: 'organisation' | 'personal' = 'organisation') {
    return apiFetch<{
      connections: Array<{
        connectionId: string;
        providerKind: 'local_fs' | 'nas_smb' | 'google_drive' | 'onedrive' | 'dropbox';
        displayName: string;
        providerAccountRef: string;
        state: string;
        scopeOwnership: 'personal' | 'organisation';
        affectedProjectCount: number;
        disconnectedAt: string | null;
      }>;
    }>(`/v1/sources/connections?scope=${scope}`, { method: 'GET' });
  },

  authorizeCloudConnection(connectionId: string, providerAccountRef: string) {
    return apiFetch<{ authorized: boolean; connectionId: string; connectionState: string }>(
      `/v1/sources/connections/${encodeURIComponent(connectionId)}/authorize`,
      {
        method: 'POST',
        body: JSON.stringify({ providerAccountRef })
      }
    );
  },

  // Phase 08 — Overview, About, Project Notes, Categories, Attachments & Preferences
  getProjectOverview(projectId: string) {
    return apiFetch<{
      project: {
        id: string;
        name: string;
        aboutContent: string;
        aboutRevision: number;
        aboutUpdatedAt: string | null;
        lifecycle: 'active' | 'archived' | 'trashed';
        effectiveAccess: 'view' | 'edit' | 'full';
      };
      notesPreview: Array<{
        id: string;
        projectId: string;
        title: string;
        content: string;
        categoryId: string | null;
        categoryName: string | null;
        lifecycle: 'active' | 'trashed';
        rowRevision: number;
        updatedAt: string;
        trashedAt: string | null;
        attachmentCount: number;
      }>;
      totalActiveNotes: number;
      noteEditors: Array<{ id: string; rowRevision: number; name: string | null }>;
      categories: Array<{ id: string; projectId: string; name: string; noteCount: number }>;
      documentsPreview: Array<{
        inclusionId: string;
        physicalIdentityId: string;
        connectionId: string;
        connectionDisplayName: string;
        providerKind: 'local_fs' | 'nas_smb' | 'google_drive' | 'onedrive' | 'dropbox';
        displayName: string;
        isDirectory: boolean;
        relativePath: string;
        availability:
          | 'available'
          | 'temporarily_unavailable'
          | 'storage_unavailable'
          | 'reauth_required'
          | 'permission_revoked'
          | 'provider_permission_revoked'
          | 'disconnected'
          | 'physically_deleted'
          | 'identity_ambiguous'
          | 'unindexed_unsupported';
        storageLocationLabel: string | null;
        hasDuplicateName: boolean;
      }>;
      totalDocumentsEntries: number;
      preferences: {
        sortBy: 'last_edited_desc' | 'name_asc' | 'category_asc' | 'manual';
        showCategory: boolean;
        showLastEdited: boolean;
      };
      attachmentDefault: NoteAttachmentDefault | null;
    }>(`/v1/projects/${encodeURIComponent(projectId)}/overview`, { method: 'GET' });
  },

  listProjectNotes(projectId: string, lifecycle: 'active' | 'trashed' = 'active') {
    return apiFetch<{
      notes: Array<{
        id: string;
        orgId: string;
        projectId: string;
        title: string;
        content: string;
        categoryId: string | null;
        categoryName: string | null;
        lifecycle: 'active' | 'trashed';
        rowRevision: number;
        contentRevisionId: string;
        updatedByAccountId: string;
        updatedAt: string;
        trashedAt: string | null;
        attachmentCount: number;
      }>;
    }>(`/v1/projects/${encodeURIComponent(projectId)}/notes?lifecycle=${lifecycle}`, { method: 'GET' });
  },

  createProjectNote(
    projectId: string,
    body: { id?: string; title: string; content: string; categoryId?: string | null }
  ) {
    return apiFetch<{
      id: string;
      orgId: string;
      projectId: string;
      title: string;
      content: string;
      categoryId: string | null;
      categoryName: string | null;
      lifecycle: 'active' | 'trashed';
      rowRevision: number;
      updatedAt: string;
      trashedAt: string | null;
      attachmentCount: number;
    }>(`/v1/projects/${encodeURIComponent(projectId)}/notes`, {
      method: 'POST',
      body: JSON.stringify(body)
    });
  },

  updateProjectNote(
    projectId: string,
    noteId: string,
    body: { title?: string; content?: string; categoryId?: string | null; expectedRevision: number }
  ) {
    return apiFetch<{
      id: string;
      orgId: string;
      projectId: string;
      title: string;
      content: string;
      categoryId: string | null;
      categoryName: string | null;
      lifecycle: 'active' | 'trashed';
      rowRevision: number;
      updatedAt: string;
      trashedAt: string | null;
      attachmentCount: number;
    }>(`/v1/projects/${encodeURIComponent(projectId)}/notes/${encodeURIComponent(noteId)}`, {
      method: 'PATCH',
      body: JSON.stringify(body)
    });
  },

  trashProjectNote(projectId: string, noteId: string) {
    return apiFetch<{ noteId: string; lifecycle: 'trashed'; trashedAt: string }>(
      `/v1/projects/${encodeURIComponent(projectId)}/notes/${encodeURIComponent(noteId)}/trash`,
      { method: 'POST' }
    );
  },

  restoreProjectNote(projectId: string, noteId: string) {
    return apiFetch<{
      id: string;
      projectId: string;
      title: string;
      content: string;
      categoryId: string | null;
      categoryName: string | null;
      lifecycle: 'active' | 'trashed';
      rowRevision: number;
      updatedAt: string;
      trashedAt: string | null;
      attachmentCount: number;
    }>(`/v1/projects/${encodeURIComponent(projectId)}/notes/${encodeURIComponent(noteId)}/restore`, {
      method: 'POST'
    });
  },

  listNoteCategories(projectId: string) {
    return apiFetch<{
      categories: Array<{ id: string; projectId: string; name: string; noteCount: number }>;
    }>(`/v1/projects/${encodeURIComponent(projectId)}/note-categories`, { method: 'GET' });
  },

  createNoteCategory(projectId: string, name: string) {
    return apiFetch<{ id: string; projectId: string; name: string; noteCount: number }>(
      `/v1/projects/${encodeURIComponent(projectId)}/note-categories`,
      { method: 'POST', body: JSON.stringify({ name }) }
    );
  },

  renameNoteCategory(projectId: string, categoryId: string, name: string) {
    return apiFetch<{ id: string; projectId: string; name: string; noteCount: number }>(
      `/v1/projects/${encodeURIComponent(projectId)}/note-categories/${encodeURIComponent(categoryId)}`,
      { method: 'PATCH', body: JSON.stringify({ name }) }
    );
  },

  deleteNoteCategory(projectId: string, categoryId: string) {
    return apiFetch<{ deletedCategoryId: string; uncategorisedNotesCount: number }>(
      `/v1/projects/${encodeURIComponent(projectId)}/note-categories/${encodeURIComponent(categoryId)}`,
      { method: 'DELETE' }
    );
  },

  listNoteAttachments(projectId: string, noteId: string) {
    return apiFetch<{
      attachments: Array<{
        id: string;
        noteId: string;
        projectId: string;
        sourceInclusionId: string;
        physicalIdentityId: string;
        connectionId: string;
        connectionDisplayName: string;
        providerKind: 'local_fs' | 'nas_smb' | 'google_drive' | 'onedrive' | 'dropbox';
        fileInclusionId?: string | null;
        fileScope?: string | null;
        attachmentMode: 'linked' | 'uploaded';
        operationId: string | null;
        displayName: string;
        relativePath: string;
        availability:
          | 'available'
          | 'temporarily_unavailable'
          | 'reauth_required'
          | 'permission_revoked'
          | 'disconnected';
        collaboratorWarning: string | null;
        createdAt: string;
      }>;
    }>(`/v1/projects/${encodeURIComponent(projectId)}/notes/${encodeURIComponent(noteId)}/attachments`, {
      method: 'GET'
    });
  },

  /** Points a Note to a file the server already knows. */
  attachFileToNote(projectId: string, noteId: string, body: { inclusionId: string; copied: boolean }) {
    return apiFetch<Awaited<ReturnType<typeof webApiClient.listNoteAttachments>>>(`/v1/projects/${encodeURIComponent(projectId)}/notes/${encodeURIComponent(noteId)}/attachments/file`, { method: 'POST', body: JSON.stringify(body) });
  },

  setNoteAttachmentDefault(projectId: string, body: { connectionId: string; destinationRelativePath: string }) {
    return apiFetch<NoteAttachmentDefault>(`/v1/projects/${encodeURIComponent(projectId)}/note-attachment-default`, { method: 'PUT', body: JSON.stringify(body) });
  },

  removeNoteAttachment(projectId: string, noteId: string, attachmentId: string) {
    return apiFetch<{ removedAttachmentId: string; physicalFileDeleted: false }>(
      `/v1/projects/${encodeURIComponent(projectId)}/notes/${encodeURIComponent(noteId)}/attachments/${encodeURIComponent(attachmentId)}`,
      { method: 'DELETE' }
    );
  },

  getNotesOrder(projectId: string) {
    return apiFetch<{ noteIds: string[] }>(`/v1/projects/${encodeURIComponent(projectId)}/notes-order`, { method: 'GET' });
  },

  saveNotesOrder(projectId: string, noteIds: string[]) {
    return apiFetch<{ noteIds: string[] }>(`/v1/projects/${encodeURIComponent(projectId)}/notes-order`, {
      method: 'PUT',
      body: JSON.stringify({ noteIds })
    });
  },

  getNotesViewPreferences() {
    return apiFetch<{
      sortBy: 'last_edited_desc' | 'name_asc' | 'category_asc' | 'manual';
      showCategory: boolean;
      showLastEdited: boolean;
    }>('/v1/preferences/notes-view', { method: 'GET' });
  },

  updateNotesViewPreferences(body: {
    sortBy?: 'last_edited_desc' | 'name_asc' | 'category_asc' | 'manual';
    showCategory?: boolean;
    showLastEdited?: boolean;
  }) {
    return apiFetch<{
      sortBy: 'last_edited_desc' | 'name_asc' | 'category_asc' | 'manual';
      showCategory: boolean;
      showLastEdited: boolean;
    }>('/v1/preferences/notes-view', {
      method: 'PATCH',
      body: JSON.stringify(body)
    });
  },

  getProjectDocuments(projectId: string, includeHidden = false) {
    const q = includeHidden ? '?includeHidden=true' : '';
    return apiFetch<{
      entries: Array<{
        primaryInclusionId: string;
        physicalIdentityId: string;
        overlappingInclusionIds: string[];
        connectionId: string;
        connectionDisplayName: string;
        providerKind: 'local_fs' | 'nas_smb' | 'google_drive' | 'onedrive' | 'dropbox';
        relativePath: string;
        parentRelativePath: string;
        isDirectory: boolean;
        isFolderRoot: boolean;
        displayName: string;
        availability:
          | 'available'
          | 'temporarily_unavailable'
          | 'storage_unavailable'
          | 'reauth_required'
          | 'permission_revoked'
          | 'provider_permission_revoked'
          | 'disconnected'
          | 'physically_deleted'
          | 'identity_ambiguous'
          | 'unindexed_unsupported';
        hiddenFromSection: boolean;
        fileSizeBytes: number | null;
        fileType: string | null;
        lastModifiedAt: string | null;
        storageLocationLabel: string | null;
      }>;
      connections: Array<{
        connectionId: string;
        providerKind: 'local_fs' | 'nas_smb' | 'google_drive' | 'onedrive' | 'dropbox';
        displayName: string;
        state: string;
        entryCount: number;
        isFolderRoot: boolean;
        disconnectedAt: string | null;
      }>;
    }>(`/v1/sources/projects/${encodeURIComponent(projectId)}/documents${q}`, { method: 'GET' });
  },

  getProjectDocumentsPreferences() {
    return apiFetch<{
      sortBy: 'name_asc' | 'name_za' | 'last_modified_desc';
      expandedFolderKeys: string[];
    }>('/v1/sources/preferences/project-documents', { method: 'GET' });
  },

  updateProjectDocumentsPreferences(body: {
    sortBy?: 'name_asc' | 'name_za' | 'last_modified_desc';
    expandedFolderKeys?: string[];
  }) {
    return apiFetch<{
      sortBy: 'name_asc' | 'name_za' | 'last_modified_desc';
      expandedFolderKeys: string[];
    }>('/v1/sources/preferences/project-documents', {
      method: 'PATCH',
      body: JSON.stringify(body)
    });
  },

  // Phase 10 — Organisation Library & Project Library
  getOrganisationLibrary(includeHidden = false) {
    const q = includeHidden ? '?includeHidden=true' : '';
    return apiFetch<{
      entries: Array<{
        primaryInclusionId: string;
        physicalIdentityId: string;
        overlappingInclusionIds: string[];
        connectionId: string;
        connectionDisplayName: string;
        providerKind: 'local_fs' | 'nas_smb' | 'google_drive' | 'onedrive' | 'dropbox';
        relativePath: string;
        parentRelativePath: string;
        isDirectory: boolean;
        isFolderRoot: boolean;
        displayName: string;
        availability:
          | 'available'
          | 'temporarily_unavailable'
          | 'storage_unavailable'
          | 'reauth_required'
          | 'permission_revoked'
          | 'provider_permission_revoked'
          | 'disconnected'
          | 'physically_deleted'
          | 'identity_ambiguous'
          | 'unindexed_unsupported';
        hiddenFromSection: boolean;
        fileSizeBytes: number | null;
        fileType: string | null;
        lastModifiedAt: string | null;
        storageLocationLabel: string | null;
        contextMetadata: {
          description: string | null;
          rowRevision: number;
          updatedAt?: string | null;
        } | null;
      }>;
      connections: Array<{
        connectionId: string;
        providerKind: 'local_fs' | 'nas_smb' | 'google_drive' | 'onedrive' | 'dropbox';
        displayName: string;
        state: string;
        entryCount: number;
        isFolderRoot: boolean;
        disconnectedAt: string | null;
      }>;
      needsAttentionConnectionCount: number;
    }>(`/v1/sources/organisation-library${q}`, { method: 'GET' });
  },

  getProjectLibrary(projectId: string, includeHidden = false) {
    const q = includeHidden ? '?includeHidden=true' : '';
    return apiFetch<{
      entries: Array<{
        primaryInclusionId: string;
        physicalIdentityId: string;
        overlappingInclusionIds: string[];
        connectionId: string;
        connectionDisplayName: string;
        providerKind: 'local_fs' | 'nas_smb' | 'google_drive' | 'onedrive' | 'dropbox';
        relativePath: string;
        parentRelativePath: string;
        isDirectory: boolean;
        isFolderRoot: boolean;
        displayName: string;
        availability:
          | 'available'
          | 'temporarily_unavailable'
          | 'storage_unavailable'
          | 'reauth_required'
          | 'permission_revoked'
          | 'provider_permission_revoked'
          | 'disconnected'
          | 'physically_deleted'
          | 'identity_ambiguous'
          | 'unindexed_unsupported';
        hiddenFromSection: boolean;
        fileSizeBytes: number | null;
        fileType: string | null;
        lastModifiedAt: string | null;
        storageLocationLabel: string | null;
        contextMetadata: {
          description: string | null;
          rowRevision: number;
          updatedAt?: string | null;
        } | null;
      }>;
      connections: Array<{
        connectionId: string;
        providerKind: 'local_fs' | 'nas_smb' | 'google_drive' | 'onedrive' | 'dropbox';
        displayName: string;
        state: string;
        entryCount: number;
        isFolderRoot: boolean;
        disconnectedAt: string | null;
      }>;
    }>(`/v1/sources/projects/${encodeURIComponent(projectId)}/library${q}`, { method: 'GET' });
  },

  getLibraryPreferences(scope: 'organisation_library' | 'project_library') {
    const seg = scope === 'organisation_library' ? 'organisation-library' : 'project-library';
    return apiFetch<{
      layout: 'list' | 'gallery';
      sortBy: 'name_asc' | 'name_za' | 'date_modified' | 'file_type';
      showDescriptions: boolean;
      expandedFolderKeys: string[];
    }>(`/v1/sources/preferences/${seg}`, { method: 'GET' });
  },

  updateLibraryPreferences(
    scope: 'organisation_library' | 'project_library',
    body: {
      layout?: 'list' | 'gallery';
      sortBy?: 'name_asc' | 'name_za' | 'date_modified' | 'file_type';
      showDescriptions?: boolean;
      expandedFolderKeys?: string[];
    }
  ) {
    const seg = scope === 'organisation_library' ? 'organisation-library' : 'project-library';
    return apiFetch<{
      layout: 'list' | 'gallery';
      sortBy: 'name_asc' | 'name_za' | 'date_modified' | 'file_type';
      showDescriptions: boolean;
      expandedFolderKeys: string[];
    }>(`/v1/sources/preferences/${seg}`, {
      method: 'PATCH',
      body: JSON.stringify(body)
    });
  },

  async listDuplicateFlags(): Promise<DuplicateFlag[]> {
    const { flags } = await apiFetch<{ flags: Array<{ id: string; contact_kind: 'person' | 'company'; primary_contact_id: string; duplicate_contact_id: string; reason: string }> }>('/v1/contacts/duplicate-flags');
    return flags.map((f) => ({ id: f.id, contactKind: f.contact_kind, primaryContactId: f.primary_contact_id, duplicateContactId: f.duplicate_contact_id, reason: f.reason }));
  },
  flagDuplicateContact(body: { contactKind: 'person' | 'company'; primaryContactId: string; duplicateContactId: string; reason: string }) {
    return apiFetch<{ id: string }>('/v1/contacts/duplicate-flags', { method: 'POST', body: JSON.stringify(body) });
  },
  dismissDuplicateFlag(flagId: string) {
    return apiFetch<{ id: string }>(`/v1/contacts/duplicate-flags/${encodeURIComponent(flagId)}/dismiss`, { method: 'POST', body: '{}' });
  },
  mergeContacts(body: Record<string, unknown>) {
    return apiFetch<unknown>('/v1/contacts/merge', { method: 'POST', body: JSON.stringify(body) });
  },

  // Phase 11 — Organisation Contacts & Project Contacts
  listContactPeople(lifecycle: 'active' | 'archived' = 'active') {
    return apiFetch<{
      people: Array<{
        id: string;
        name: string;
        designation: string;
        companyId: string | null;
        companyName: string | null;
        companyLifecycle: 'active' | 'archived' | null;
        emails: string[];
        phones: string[];
        lifecycle: 'active' | 'archived';
        rowRevision: number;
      }>;
    }>(`/v1/contacts/people?lifecycle=${lifecycle}`, { method: 'GET' });
  },

  getPersonContactDetails(personId: string) {
    return apiFetch<{
      person: {
        id: string;
        name: string;
        designation: string;
        companyId: string | null;
        companyName: string | null;
        companyLifecycle: 'active' | 'archived' | null;
        emails: string[];
        phones: string[];
        lifecycle: 'active' | 'archived';
        archivedAt: string | null;
        rowRevision: number;
        updatedAt: string;
      };
      projectsAssociated: Array<{
        associationId: string;
        projectId: string;
        projectName: string;
        projectRole: string;
      }>;
      totalDirectProjectLinks: number;
    }>(`/v1/contacts/people/${encodeURIComponent(personId)}`, { method: 'GET' });
  },

  createPersonContact(body: {
    name: string;
    designation?: string;
    companyId?: string | null;
    provisionalCompany?: {
      name: string;
      description?: string;
      website?: string;
      generalEmail?: string;
      phone?: string;
      address?: string;
    };
    emails?: string[];
    phones?: string[];
    addToProject?: { projectId: string; projectRole?: string };
  }) {
    return apiFetch<{
      person: { id: string; name: string };
      createdCompanyId: string | null;
      projectAssociationId: string | null;
    }>('/v1/contacts/people', { method: 'POST', body: JSON.stringify(body) });
  },

  updatePersonContact(
    personId: string,
    body: {
      name?: string;
      designation?: string;
      companyId?: string | null;
      emails?: string[];
      phones?: string[];
      expectedRevision: number;
    }
  ) {
    return apiFetch<{ id: string; rowRevision: number }>(
      `/v1/contacts/people/${encodeURIComponent(personId)}`,
      { method: 'PATCH', body: JSON.stringify(body) }
    );
  },

  archivePersonContact(personId: string) {
    return apiFetch<{ id: string; lifecycle: 'archived' }>(
      `/v1/contacts/people/${encodeURIComponent(personId)}/archive`,
      { method: 'POST' }
    );
  },

  restorePersonContact(personId: string) {
    return apiFetch<{ id: string; lifecycle: 'active' }>(
      `/v1/contacts/people/${encodeURIComponent(personId)}/restore`,
      { method: 'POST' }
    );
  },

  deletePersonContact(personId: string) {
    return apiFetch<{ deletedId: string }>(
      `/v1/contacts/people/${encodeURIComponent(personId)}`,
      { method: 'DELETE' }
    );
  },

  listContactCompanies(lifecycle: 'active' | 'archived' = 'active') {
    return apiFetch<{
      companies: Array<{
        id: string;
        name: string;
        description: string;
        website: string;
        generalEmail: string;
        phone: string;
        address: string;
        lifecycle: 'active' | 'archived';
        rowRevision: number;
      }>;
    }>(`/v1/contacts/companies?lifecycle=${lifecycle}`, { method: 'GET' });
  },

  getCompanyContactDetails(companyId: string) {
    return apiFetch<{
      company: {
        id: string;
        name: string;
        description: string;
        website: string;
        generalEmail: string;
        phone: string;
        address: string;
        lifecycle: 'active' | 'archived';
        archivedAt: string | null;
        rowRevision: number;
        updatedAt: string;
      };
      linkedPeople: Array<{
        id: string;
        name: string;
        designation: string;
        lifecycle: 'active' | 'archived';
      }>;
      projectsAssociated: Array<{
        associationId: string;
        projectId: string;
        projectName: string;
        projectRole: string;
      }>;
      totalDirectProjectLinks: number;
    }>(`/v1/contacts/companies/${encodeURIComponent(companyId)}`, { method: 'GET' });
  },

  createCompanyContact(body: {
    name: string;
    description?: string;
    website?: string;
    generalEmail?: string;
    phone?: string;
    address?: string;
    addToProject?: { projectId: string; projectRole?: string };
  }) {
    return apiFetch<{ company: { id: string; name: string }; projectAssociationId: string | null }>(
      '/v1/contacts/companies',
      { method: 'POST', body: JSON.stringify(body) }
    );
  },

  updateCompanyContact(
    companyId: string,
    body: {
      name?: string;
      description?: string;
      website?: string;
      generalEmail?: string;
      phone?: string;
      address?: string;
      expectedRevision: number;
    }
  ) {
    return apiFetch<{ id: string; rowRevision: number }>(
      `/v1/contacts/companies/${encodeURIComponent(companyId)}`,
      { method: 'PATCH', body: JSON.stringify(body) }
    );
  },

  archiveCompanyContact(companyId: string) {
    return apiFetch<{ id: string; lifecycle: 'archived' }>(
      `/v1/contacts/companies/${encodeURIComponent(companyId)}/archive`,
      { method: 'POST' }
    );
  },

  restoreCompanyContact(companyId: string) {
    return apiFetch<{ id: string; lifecycle: 'active' }>(
      `/v1/contacts/companies/${encodeURIComponent(companyId)}/restore`,
      { method: 'POST' }
    );
  },

  deleteCompanyContact(companyId: string) {
    return apiFetch<{ deletedId: string }>(
      `/v1/contacts/companies/${encodeURIComponent(companyId)}`,
      { method: 'DELETE' }
    );
  },

  listProjectContacts(projectId: string) {
    return apiFetch<{
      people: Array<{
        associationId: string;
        projectId: string;
        contactKind: 'person';
        contactId: string;
        name: string;
        projectRole: string;
        designation: string;
        companyId: string | null;
        companyName: string | null;
        companyLifecycle: 'active' | 'archived' | null;
        contactLifecycle: 'active' | 'archived';
      }>;
      companies: Array<{
        associationId: string;
        projectId: string;
        contactKind: 'company';
        contactId: string;
        name: string;
        projectRole: string;
        designation: string;
        companyId: string | null;
        companyName: string | null;
        companyLifecycle: 'active' | 'archived' | null;
        contactLifecycle: 'active' | 'archived';
      }>;
      roleSuggestions: string[];
    }>(`/v1/projects/${encodeURIComponent(projectId)}/contacts`, { method: 'GET' });
  },

  addProjectContact(
    projectId: string,
    body: { contactKind: 'person' | 'company'; contactId: string; projectRole?: string }
  ) {
    return apiFetch<{ associationId: string }>(
      `/v1/projects/${encodeURIComponent(projectId)}/contacts`,
      { method: 'POST', body: JSON.stringify(body) }
    );
  },

  updateProjectContactRole(projectId: string, associationId: string, projectRole: string) {
    return apiFetch<{ associationId: string; projectRole: string }>(
      `/v1/projects/${encodeURIComponent(projectId)}/contacts/${encodeURIComponent(associationId)}`,
      { method: 'PATCH', body: JSON.stringify({ projectRole }) }
    );
  },

  removeProjectContact(projectId: string, associationId: string) {
    return apiFetch<{ removedAssociationId: string; organisationContactPreserved: true }>(
      `/v1/projects/${encodeURIComponent(projectId)}/contacts/${encodeURIComponent(associationId)}`,
      { method: 'DELETE' }
    );
  },

  // ===== Phase 12 — Tasks =====
  listMyWorkTasks(includeTrashed = false) {
    return apiFetch<{ tasks: TaskSummaryRecord[] }>(
      `/v1/tasks${includeTrashed ? '?includeTrashed=true' : ''}`,
      { method: 'GET' }
    );
  },

  listProjectTasks(projectId: string, includeTrashed = false) {
    return apiFetch<{ tasks: TaskSummaryRecord[] }>(
      `/v1/projects/${encodeURIComponent(projectId)}/tasks${includeTrashed ? '?includeTrashed=true' : ''}`,
      { method: 'GET' }
    );
  },

  getTaskDetails(taskId: string) {
    return apiFetch<TaskDetailsPayload>(`/v1/tasks/${encodeURIComponent(taskId)}`, { method: 'GET' });
  },

  listTaskMentionable(taskId: string) {
    return apiFetch<TaskMentionable>(`/v1/tasks/${encodeURIComponent(taskId)}/mentionable`, { method: 'GET' });
  },

  createTask(body: Record<string, unknown>) {
    return apiFetch<{ task: TaskSummaryRecord; idempotentReplay: boolean }>('/v1/tasks', {
      method: 'POST',
      body: JSON.stringify(body)
    });
  },

  updateTask(taskId: string, body: Record<string, unknown>) {
    return apiFetch<{ task: TaskSummaryRecord | null; accessEnded: boolean }>(`/v1/tasks/${encodeURIComponent(taskId)}`, {
      method: 'PATCH',
      body: JSON.stringify(body)
    });
  },

  listKeptItems(projectId: string) {
    return apiFetch<{ items: ProjectKeptItem[] }>(`/v1/projects/${encodeURIComponent(projectId)}/kept`);
  },

  keepItem(projectId: string, item: ProjectKeptItem) {
    return apiFetch<{ items: ProjectKeptItem[] }>(`/v1/projects/${encodeURIComponent(projectId)}/kept/${item.kind}/${encodeURIComponent(item.id)}`, { method: 'PUT' });
  },

  releaseItem(projectId: string, item: ProjectKeptItem) {
    return apiFetch<{ items: ProjectKeptItem[] }>(`/v1/projects/${encodeURIComponent(projectId)}/kept/${item.kind}/${encodeURIComponent(item.id)}`, { method: 'DELETE' });
  },

  updateTasks(changes: Array<Record<string, unknown> & { taskId: string }>) {
    return apiFetch<{ results: Array<{ taskId: string; task: TaskSummaryRecord | null; error: string | null }> }>('/v1/tasks/bulk', {
      method: 'POST',
      body: JSON.stringify({ changes })
    });
  },

  trashTask(taskId: string) {
    return apiFetch<{ id: string }>(`/v1/tasks/${encodeURIComponent(taskId)}`, { method: 'DELETE' });
  },

  restoreTask(taskId: string) {
    return apiFetch<{ id: string }>(`/v1/tasks/${encodeURIComponent(taskId)}/restore`, {
      method: 'POST',
      body: '{}'
    });
  },

  addTaskComment(taskId: string, body: Record<string, unknown>) {
    return apiFetch<{ id: string }>(`/v1/tasks/${encodeURIComponent(taskId)}/comments`, {
      method: 'POST',
      body: JSON.stringify(body)
    });
  },

  updateTaskComment(taskId: string, commentId: string, body: string) {
    return apiFetch<{ id: string }>(
      `/v1/tasks/${encodeURIComponent(taskId)}/comments/${encodeURIComponent(commentId)}`,
      { method: 'PATCH', body: JSON.stringify({ body }) }
    );
  },

  deleteTaskComment(taskId: string, commentId: string) {
    return apiFetch<{ id: string }>(
      `/v1/tasks/${encodeURIComponent(taskId)}/comments/${encodeURIComponent(commentId)}`,
      { method: 'DELETE' }
    );
  },

  setTaskFollowing(taskId: string, isFollowing: boolean) {
    return apiFetch<{ taskId: string; isFollowing: boolean }>(
      `/v1/tasks/${encodeURIComponent(taskId)}/follow`,
      { method: 'PUT', body: JSON.stringify({ isFollowing }) }
    );
  },

  requestTaskReassignment(taskId: string, note: string) {
    return apiFetch<{ id: string }>(
      `/v1/tasks/${encodeURIComponent(taskId)}/request-reassignment`,
      { method: 'POST', body: JSON.stringify({ note }) }
    );
  },

  addTaskReminder(taskId: string, body: Record<string, unknown>) {
    return apiFetch<{ id: string }>(`/v1/tasks/${encodeURIComponent(taskId)}/reminders`, {
      method: 'POST',
      body: JSON.stringify(body)
    });
  },

  dismissTaskReminder(taskId: string, reminderId: string) {
    return apiFetch<{ id: string }>(
      `/v1/tasks/${encodeURIComponent(taskId)}/reminders/${encodeURIComponent(reminderId)}/dismiss`,
      { method: 'POST', body: '{}' }
    );
  },

  getTaskViewPreferences(scope: 'my_work' | 'project') {
    return apiFetch<TaskViewPreferences>(`/v1/tasks/preferences/${scope}`, { method: 'GET' });
  },

  updateTaskViewPreferences(body: Record<string, unknown>) {
    return apiFetch<TaskViewPreferences>('/v1/tasks/preferences', {
      method: 'PATCH',
      body: JSON.stringify(body)
    });
  },

  // ===== Phase 13 — Schedule, Calendar & Invitations =====
  listMyWorkSchedule(includeCancelled = false) {
    return apiFetch<{ items: ScheduleItemSummary[] }>(
      `/v1/schedule${includeCancelled ? '?includeCancelled=true' : ''}`,
      { method: 'GET' }
    );
  },

  listProjectSchedule(projectId: string, includeCancelled = false) {
    return apiFetch<{ items: ScheduleItemSummary[]; orientation: string }>(
      `/v1/projects/${encodeURIComponent(projectId)}/schedule${includeCancelled ? '?includeCancelled=true' : ''}`,
      { method: 'GET' }
    );
  },

  createScheduleItem(body: Record<string, unknown>) {
    return apiFetch<{ item: ScheduleItemSummary }>('/v1/schedule', {
      method: 'POST',
      body: JSON.stringify(body)
    });
  },

  updateScheduleItem(itemId: string, body: Record<string, unknown>) {
    return apiFetch<{ item: ScheduleItemSummary }>(`/v1/schedule/${encodeURIComponent(itemId)}`, {
      method: 'PATCH',
      body: JSON.stringify(body)
    });
  },

  getScheduleItem(itemId: string) {
    return apiFetch<{ item: ScheduleItemSummary; reminders: ScheduleReminder[] }>(`/v1/schedule/${encodeURIComponent(itemId)}`);
  },

  previewScheduleSend(itemId: string, recurrenceScope: RecurrenceScope) {
    return apiFetch<SendPreview>(`/v1/schedule/${encodeURIComponent(itemId)}/send-preview?recurrenceScope=${recurrenceScope}`);
  },

  sendScheduleInvitations(itemId: string, recurrenceScope: RecurrenceScope) {
    return apiFetch<{ operationId: string }>(`/v1/schedule/${encodeURIComponent(itemId)}/send`, { method: 'POST', body: JSON.stringify({ recurrenceScope }) });
  },

  updateScheduleRsvp(itemId: string, rsvpStatus: string, recurrenceScope: RecurrenceScope) {
    return apiFetch<{ itemId: string; rsvpStatus: string }>(`/v1/schedule/${encodeURIComponent(itemId)}/rsvp`, { method: 'PUT', body: JSON.stringify({ rsvpStatus, recurrenceScope }) });
  },

  findScheduleConflicts(body: { membershipIds: string[]; startsAt: string; endsAt: string; excludeItemId?: string }) {
    return apiFetch<{ busyMembershipIds: string[] }>('/v1/schedule/conflicts', { method: 'POST', body: JSON.stringify(body) });
  },

  listDeletedScheduleItems(projectId: string | null) {
    return apiFetch<{ items: DeletedScheduleItem[] }>(`/v1/schedule/trash${projectId ? `?projectId=${encodeURIComponent(projectId)}` : ''}`);
  },

  restoreScheduleItem(itemId: string) {
    return apiFetch<{ restoredCount: number }>(`/v1/schedule/${encodeURIComponent(itemId)}/restore`, { method: 'POST', body: '{}' });
  },

  undoConvertToMeeting(itemId: string) {
    return apiFetch<{ item: ScheduleItemSummary }>(`/v1/schedule/${encodeURIComponent(itemId)}/undo-convert`, { method: 'POST', body: '{}' });
  },

  markScheduleItemReviewed(itemId: string) {
    return apiFetch<{ id: string }>(`/v1/schedule/${encodeURIComponent(itemId)}/reviewed`, { method: 'POST', body: '{}' });
  },
  takeOverOrganiser(itemId: string) {
    return apiFetch<{ id: string }>(`/v1/schedule/${encodeURIComponent(itemId)}/take-over-organiser`, { method: 'POST', body: '{}' });
  },

  listSchedulePeople(itemId: string) {
    return apiFetch<{ members: Array<{ membershipId: string; displayName: string }>; teams: Array<{ teamId: string; name: string; membershipIds: string[] }> }>(`/v1/schedule/${encodeURIComponent(itemId)}/people`);
  },

  addScheduleReminder(itemId: string, body: NewScheduleReminder) {
    return apiFetch<{ id: string }>(`/v1/schedule/${encodeURIComponent(itemId)}/reminders`, { method: 'POST', body: JSON.stringify(body) });
  },

  removeScheduleReminder(itemId: string, reminderId: string) {
    return apiFetch<unknown>(`/v1/schedule/${encodeURIComponent(itemId)}/reminders/${encodeURIComponent(reminderId)}`, { method: 'DELETE' });
  },

  listItemAttachments(itemId: string) {
    return apiFetch<{ attachments: ScheduleAttachment[] }>(`/v1/schedule/${encodeURIComponent(itemId)}/attachments`);
  },

  findItemReferences(itemId: string, query: string, withEvents: boolean) {
    return apiFetch<{ items: RecordReference[] }>(`/v1/schedule/${encodeURIComponent(itemId)}/reference-candidates?q=${encodeURIComponent(query)}${withEvents ? '&events=true' : ''}`);
  },

  addItemAttachment(itemId: string, inclusionId: string) {
    return apiFetch<{ id: string }>(`/v1/schedule/${encodeURIComponent(itemId)}/attachments`, { method: 'POST', body: JSON.stringify({ inclusionId }) });
  },

  removeItemAttachment(itemId: string, attachmentId: string) {
    return apiFetch<unknown>(`/v1/schedule/${encodeURIComponent(itemId)}/attachments/${encodeURIComponent(attachmentId)}`, { method: 'DELETE' });
  },

  convertEventToMeeting(itemId: string) {
    return apiFetch<{ item: ScheduleItemSummary }>(
      `/v1/schedule/${encodeURIComponent(itemId)}/convert-to-meeting`,
      { method: 'POST', body: '{}' }
    );
  },

  cancelScheduleItem(itemId: string, recurrenceScope: RecurrenceScope) {
    return apiFetch<{ id: string }>(`/v1/schedule/${encodeURIComponent(itemId)}/cancel`, { method: 'POST', body: JSON.stringify({ recurrenceScope }) });
  },

  trashScheduleItem(itemId: string, recurrenceScope: RecurrenceScope) {
    return apiFetch<{ id: string }>(`/v1/schedule/${encodeURIComponent(itemId)}?recurrenceScope=${recurrenceScope}`, { method: 'DELETE' });
  },

  getScheduleViewPreferences(scope: 'my_work' | 'project') {
    return apiFetch<ScheduleViewPreferences>(`/v1/schedule/preferences/${scope}`, { method: 'GET' });
  },

  updateScheduleViewPreferences(body: Record<string, unknown>) {
    return apiFetch<ScheduleViewPreferences>('/v1/schedule/preferences', {
      method: 'PATCH',
      body: JSON.stringify(body)
    });
  },

  // ===== Phase 14 — Meetings, Agenda, Minutes & Related Tasks =====
  listMyWorkMeetings(includeCancelled = false) {
    return apiFetch<{ upcoming: ScheduleItemSummary[]; past: ScheduleItemSummary[] }>(
      `/v1/meetings${includeCancelled ? '?includeCancelled=true' : ''}`,
      { method: 'GET' }
    );
  },

  listProjectMeetings(projectId: string, includeCancelled = false) {
    return apiFetch<{
      upcoming: ScheduleItemSummary[];
      past: ScheduleItemSummary[];
      orientation: string;
    }>(
      `/v1/projects/${encodeURIComponent(projectId)}/meetings${includeCancelled ? '?includeCancelled=true' : ''}`,
      { method: 'GET' }
    );
  },

  getMeetingWorkspace(meetingId: string) {
    return apiFetch<MeetingWorkspaceData>(`/v1/meetings/${encodeURIComponent(meetingId)}`, { method: 'GET' });
  },

  updateMeetingContent(
    meetingId: string,
    body: { docKind: 'agenda' | 'minutes'; contentHtml: string; expectedRevision: number; mentionMembershipIds?: string[] }
  ) {
    return apiFetch<{ meetingId: string; revision: number }>(
      `/v1/meetings/${encodeURIComponent(meetingId)}/content`,
      { method: 'PATCH', body: JSON.stringify(body) }
    );
  },

  linkMeetingTask(meetingId: string, taskId: string) {
    return apiFetch<{ meetingId: string; taskId: string }>(
      `/v1/meetings/${encodeURIComponent(meetingId)}/related-tasks`,
      { method: 'POST', body: JSON.stringify({ taskId }) }
    );
  },

  unlinkMeetingTask(meetingId: string, taskId: string) {
    return apiFetch<{ removedTaskId: string }>(
      `/v1/meetings/${encodeURIComponent(meetingId)}/related-tasks/${encodeURIComponent(taskId)}`,
      { method: 'DELETE' }
    );
  },

  addMeetingRelatedItem(
    meetingId: string,
    body: { targetKind: string; targetId: string }
  ) {
    return apiFetch<{ id: string }>(
      `/v1/meetings/${encodeURIComponent(meetingId)}/related-items`,
      { method: 'POST', body: JSON.stringify(body) }
    );
  },

  removeMeetingRelatedItem(meetingId: string, relatedId: string) {
    return apiFetch<{ removedId: string }>(
      `/v1/meetings/${encodeURIComponent(meetingId)}/related-items/${encodeURIComponent(relatedId)}`,
      { method: 'DELETE' }
    );
  },

  // ===== Phase 15 — Reminders =====
  listReminders(projectId?: string) {
    const qs = projectId ? `?projectId=${encodeURIComponent(projectId)}` : '';
    return apiFetch<{
      overdue: ReminderOccurrenceView[];
      upcoming: ReminderOccurrenceView[];
      past: ReminderOccurrenceView[];
    }>(`/v1/reminders${qs}`, { method: 'GET' });
  },

  createReminder(body: Record<string, unknown>) {
    return apiFetch<{ reminderId: string }>('/v1/reminders', {
      method: 'POST',
      body: JSON.stringify(body)
    });
  },

  updateReminder(reminderId: string, body: Record<string, unknown>) {
    return apiFetch<{ reminderId: string }>(`/v1/reminders/${encodeURIComponent(reminderId)}`, { method: 'PATCH', body: JSON.stringify(body) });
  },

  dismissReminderOccurrence(occurrenceId: string) {
    return apiFetch<{ occurrenceId: string }>(
      `/v1/reminders/occurrences/${encodeURIComponent(occurrenceId)}/dismiss`,
      { method: 'POST', body: '{}' }
    );
  },

  deleteReminder(reminderId: string) {
    return apiFetch<{ reminderId: string }>(`/v1/reminders/${encodeURIComponent(reminderId)}`, {
      method: 'DELETE'
    });
  },

  // ===== Phase 16 — Personal Boards & Pinned =====
  listPersonalBoards() {
    return apiFetch<{ boards: BoardSummaryItem[] }>('/v1/boards', { method: 'GET' });
  },

  getPersonalBoard(boardId: string) {
    return apiFetch<{
      board: BoardSummaryItem;
      sections: BoardSectionItem[];
      placements: BoardPlacementItem[];
    }>(`/v1/boards/${encodeURIComponent(boardId)}`, { method: 'GET' });
  },

  createPersonalBoard(body: { name: string; description?: string; layout?: 'stacked' | 'grid' }) {
    return apiFetch<{
      board: BoardSummaryItem;
      sections: BoardSectionItem[];
      placements: BoardPlacementItem[];
    }>('/v1/boards', { method: 'POST', body: JSON.stringify(body) });
  },

  updatePersonalBoard(boardId: string, body: Record<string, unknown>) {
    return apiFetch<{
      board: BoardSummaryItem;
      sections: BoardSectionItem[];
      placements: BoardPlacementItem[];
    }>(`/v1/boards/${encodeURIComponent(boardId)}`, {
      method: 'PATCH',
      body: JSON.stringify(body)
    });
  },

  duplicatePersonalBoard(boardId: string) {
    return apiFetch<{ board: BoardSummaryItem }>(
      `/v1/boards/${encodeURIComponent(boardId)}/duplicate`,
      { method: 'POST', body: '{}' }
    );
  },

  deletePersonalBoard(boardId: string) {
    return apiFetch<{ boardId: string }>(`/v1/boards/${encodeURIComponent(boardId)}`, {
      method: 'DELETE'
    });
  },

  createBoardSection(boardId: string, name: string) {
    return apiFetch<{ id: string }>(`/v1/boards/${encodeURIComponent(boardId)}/sections`, {
      method: 'POST',
      body: JSON.stringify({ name })
    });
  },

  updateBoardSection(boardId: string, sectionId: string, body: Record<string, unknown>) {
    return apiFetch<{ id: string }>(
      `/v1/boards/${encodeURIComponent(boardId)}/sections/${encodeURIComponent(sectionId)}`,
      { method: 'PATCH', body: JSON.stringify(body) }
    );
  },

  removeBoardSection(boardId: string, sectionId: string) {
    return apiFetch<{ removedSectionId: string }>(
      `/v1/boards/${encodeURIComponent(boardId)}/sections/${encodeURIComponent(sectionId)}`,
      { method: 'DELETE' }
    );
  },

  addBoardPlacement(boardId: string, body: Record<string, unknown>) {
    return apiFetch<{ id: string }>(`/v1/boards/${encodeURIComponent(boardId)}/placements`, {
      method: 'POST',
      body: JSON.stringify(body)
    });
  },

  removeBoardPlacement(boardId: string, placementId: string) {
    return apiFetch<{ removedPlacementId: string }>(
      `/v1/boards/${encodeURIComponent(boardId)}/placements/${encodeURIComponent(placementId)}`,
      { method: 'DELETE' }
    );
  },

  updateBoardPlacementProgress(boardId: string, placementId: string, value: string) {
    return apiFetch<{
      placementId: string;
      targetKind: string;
      targetId: string;
      projectId: string | null;
      progress: string;
    }>(
      `/v1/boards/${encodeURIComponent(boardId)}/placements/${encodeURIComponent(placementId)}/progress`,
      {
        method: 'PATCH',
        body: JSON.stringify({ value })
      }
    );
  },

  listTrashedBoards() {
    return apiFetch<{ boards: BoardSummaryItem[] }>('/v1/boards/trash', { method: 'GET' });
  },

  restorePersonalBoard(boardId: string) {
    return apiFetch<{ boardId: string; lifecycle: 'active' }>(
      `/v1/boards/${encodeURIComponent(boardId)}/restore`,
      { method: 'POST' }
    );
  },

  reorderPersonalBoards(boardIds: string[]) {
    return apiFetch<{ reordered: boolean }>('/v1/boards/reorder', {
      method: 'POST',
      body: JSON.stringify({ boardIds })
    });
  },

  reorderBoardSections(boardId: string, sectionIds: string[]) {
    return apiFetch<{ reordered: boolean }>(
      `/v1/boards/${encodeURIComponent(boardId)}/sections/reorder`,
      { method: 'POST', body: JSON.stringify({ sectionIds }) }
    );
  },

  moveBoardPlacement(
    boardId: string,
    placementId: string,
    body: { targetSectionId: string | null; sortOrder: number }
  ) {
    return apiFetch<{ id: string; sectionId: string | null }>(
      `/v1/boards/${encodeURIComponent(boardId)}/placements/${encodeURIComponent(placementId)}/move`,
      { method: 'PATCH', body: JSON.stringify(body) }
    );
  },

  restoreBoardSection(
    boardId: string,
    body: {
      name: string;
      sortOrder: number;
      isCollapsed: boolean;
      placements: Array<{
        targetKind: string;
        targetId: string;
        projectId?: string | null;
        labelSnapshot: string;
        sortOrder: number;
      }>;
    }
  ) {
    return apiFetch<{
      board: BoardSummaryItem;
      sections: BoardSectionItem[];
      placements: BoardPlacementItem[];
    }>(`/v1/boards/${encodeURIComponent(boardId)}/restore-section`, {
      method: 'POST',
      body: JSON.stringify(body)
    });
  },

  browseBoardPickerItems(params: { category?: string; q?: string }) {
    const qs = new URLSearchParams();
    if (params.category) qs.set('category', params.category);
    if (params.q) qs.set('q', params.q);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiFetch<{
      items: Array<{
        category: string;
        targetKind: string;
        targetId: string;
        projectId: string | null;
        label: string;
        subtitle: string;
        groupLabel: string;
      }>;
    }>(`/v1/boards/picker-browse${suffix}`, { method: 'GET' });
  },

  listPersonalPins() {
    return apiFetch<{ pins: UserPinItem[] }>('/v1/pins', { method: 'GET' });
  },

  createPersonalPin(body: Record<string, unknown>) {
    return apiFetch<{ id: string; duplicate?: boolean }>('/v1/pins', {
      method: 'POST',
      body: JSON.stringify(body)
    });
  },

  reorderPersonalPins(pinIds: string[]) {
    return apiFetch<{ reordered: boolean }>('/v1/pins/reorder', {
      method: 'POST',
      body: JSON.stringify({ pinIds })
    });
  },

  removePersonalPin(pinId: string) {
    return apiFetch<{ removedPinId: string }>(`/v1/pins/${encodeURIComponent(pinId)}`, {
      method: 'DELETE'
    });
  },

  removePersonalPinByTarget(targetKind: string, targetId: string) {
    return apiFetch<{ removedTargetId: string }>(
      `/v1/pins/by-target/${encodeURIComponent(targetKind)}/${encodeURIComponent(targetId)}`,
      { method: 'DELETE' }
    );
  },

  // ===== Visual Boards (Milanote-style Infinite Canvas) =====
  listVisualBoards() {
    return apiFetch<{ boards: VisualBoardMeta[] }>('/v1/visual-boards', { method: 'GET' });
  },

  listBoardTemplates() {
    return apiFetch<{ templates: BoardTemplateDefinition[] }>('/v1/visual-boards/templates', {
      method: 'GET'
    });
  },

  instantiateBoardTemplate(body: { templateId: string; name?: string; parentBoardId?: string | null }) {
    return apiFetch<VisualBoardWorkspacePayload>('/v1/visual-boards/templates/instantiate', {
      method: 'POST',
      body: JSON.stringify(body)
    });
  },

  searchVisualBoards(q: string) {
    return apiFetch<{
      results: Array<{
        boardId: string;
        boardName: string;
        itemId: string | null;
        kind: string;
        title: string;
        snippet: string;
      }>;
    }>(`/v1/visual-boards/search?q=${encodeURIComponent(q)}`, { method: 'GET' });
  },

  getVisualBoardWorkspace(boardId: string) {
    return apiFetch<VisualBoardWorkspacePayload>(
      `/v1/visual-boards/${encodeURIComponent(boardId)}/workspace`,
      { method: 'GET' }
    );
  },

  updateVisualBoardMeta(boardId: string, body: Record<string, unknown>) {
    return apiFetch<VisualBoardWorkspacePayload>(
      `/v1/visual-boards/${encodeURIComponent(boardId)}/meta`,
      { method: 'PATCH', body: JSON.stringify(body) }
    );
  },

  createVisualBoardItem(boardId: string, body: Record<string, unknown>) {
    return apiFetch<BoardCanvasItem>(
      `/v1/visual-boards/${encodeURIComponent(boardId)}/items`,
      { method: 'POST', body: JSON.stringify(body) }
    );
  },

  updateVisualBoardItem(boardId: string, itemId: string, body: Record<string, unknown>) {
    return apiFetch<{ updated: boolean; id: string }>(
      `/v1/visual-boards/${encodeURIComponent(boardId)}/items/${encodeURIComponent(itemId)}`,
      { method: 'PATCH', body: JSON.stringify(body) }
    );
  },

  batchUpdateVisualBoardItems(boardId: string, updates: Array<Record<string, unknown>>) {
    return apiFetch<{ updatedCount: number }>(
      `/v1/visual-boards/${encodeURIComponent(boardId)}/items/batch`,
      { method: 'POST', body: JSON.stringify({ updates }) }
    );
  },

  moveVisualBoardItemsToBoard(boardId: string, targetBoardId: string, itemIds: string[]) {
    return apiFetch<{ movedCount: number; targetBoardId: string }>(
      `/v1/visual-boards/${encodeURIComponent(boardId)}/items/move-to-board`,
      { method: 'POST', body: JSON.stringify({ targetBoardId, itemIds }) }
    );
  },

  deleteVisualBoardItem(boardId: string, itemId: string) {
    return apiFetch<{ deletedId: string; sourcePreserved: boolean }>(
      `/v1/visual-boards/${encodeURIComponent(boardId)}/items/${encodeURIComponent(itemId)}`,
      { method: 'DELETE' }
    );
  },

  createVisualBoardConnector(boardId: string, body: Record<string, unknown>) {
    return apiFetch<BoardConnectorItem>(
      `/v1/visual-boards/${encodeURIComponent(boardId)}/connectors`,
      { method: 'POST', body: JSON.stringify(body) }
    );
  },

  updateVisualBoardConnector(boardId: string, connectorId: string, body: Record<string, unknown>) {
    return apiFetch<{ updated: boolean; id: string }>(
      `/v1/visual-boards/${encodeURIComponent(boardId)}/connectors/${encodeURIComponent(connectorId)}`,
      { method: 'PATCH', body: JSON.stringify(body) }
    );
  },

  deleteVisualBoardConnector(boardId: string, connectorId: string) {
    return apiFetch<{ deletedId: string }>(
      `/v1/visual-boards/${encodeURIComponent(boardId)}/connectors/${encodeURIComponent(connectorId)}`,
      { method: 'DELETE' }
    );
  },

  upsertVisualBoardShare(boardId: string, accountId: string, accessLevel: 'view' | 'comment' | 'edit') {
    return apiFetch<VisualBoardWorkspacePayload>(
      `/v1/visual-boards/${encodeURIComponent(boardId)}/shares`,
      { method: 'POST', body: JSON.stringify({ accountId, accessLevel }) }
    );
  },

  removeVisualBoardShare(boardId: string, accountId: string) {
    return apiFetch<VisualBoardWorkspacePayload>(
      `/v1/visual-boards/${encodeURIComponent(boardId)}/shares/${encodeURIComponent(accountId)}`,
      { method: 'DELETE' }
    );
  },

  createVisualBoardComment(boardId: string, body: { itemId?: string | null; parentCommentId?: string | null; body: string }) {
    return apiFetch<VisualBoardWorkspacePayload>(
      `/v1/visual-boards/${encodeURIComponent(boardId)}/comments`,
      { method: 'POST', body: JSON.stringify(body) }
    );
  },

  toggleVisualBoardCommentReaction(boardId: string, commentId: string, emoji: string) {
    return apiFetch<VisualBoardWorkspacePayload>(
      `/v1/visual-boards/${encodeURIComponent(boardId)}/comments/${encodeURIComponent(commentId)}/reactions`,
      { method: 'POST', body: JSON.stringify({ emoji }) }
    );
  },

  saveVisualBoardAsTemplate(boardId: string, body: { name: string; category?: string; description?: string }) {
    return apiFetch<{ id: string; name: string }>(
      `/v1/visual-boards/${encodeURIComponent(boardId)}/save-template`,
      { method: 'POST', body: JSON.stringify(body) }
    );
  },

  // ===== Phase 17 — Project Dashboard =====
  getProjectDashboard(projectId: string) {
    return apiFetch<Record<string, unknown>>(
      `/v1/projects/${encodeURIComponent(projectId)}/dashboard`,
      { method: 'GET' }
    );
  },

  // ===== Phase 18 — Organisation Settings & Ownership Governance =====
  getOrgSettings(orgId: string) {
    return apiFetch<Record<string, unknown>>(`/v1/orgs/${encodeURIComponent(orgId)}/settings`, {
      method: 'GET'
    });
  },

  updateOrgGeneralSettings(orgId: string, body: Record<string, unknown>) {
    return apiFetch<Record<string, unknown>>(
      `/v1/orgs/${encodeURIComponent(orgId)}/settings/general`,
      { method: 'PATCH', body: JSON.stringify(body) }
    );
  },

  updateOrgBillingDetails(orgId: string, body: Record<string, unknown>) {
    return apiFetch<Record<string, unknown>>(
      `/v1/orgs/${encodeURIComponent(orgId)}/settings/billing-details`,
      { method: 'PATCH', body: JSON.stringify(body) }
    );
  },

  cancelOrgSubscription(orgId: string) {
    return apiFetch<{ orgId: string; cancelAtPeriodEnd: boolean }>(
      `/v1/orgs/${encodeURIComponent(orgId)}/settings/cancel-subscription`,
      { method: 'POST', body: '{}' }
    );
  },

  keepOrgSubscription(orgId: string) {
    return apiFetch<{ orgId: string; cancelAtPeriodEnd: boolean }>(`/v1/orgs/${encodeURIComponent(orgId)}/settings/keep-subscription`, { method: 'POST', body: '{}' });
  },

  startSubscription(interval: 'month' | 'year') {
    return apiFetch<{ url: string }>('/v1/billing/subscribe', { method: 'POST', body: JSON.stringify({ interval }) });
  },

  deleteOrganisation(orgId: string, confirmOrganisationName: string) {
    return apiFetch<{ orgId: string; lifecycle: string; recoveryDeadline: string | null }>(
      `/v1/orgs/${encodeURIComponent(orgId)}/settings/delete-organisation`,
      { method: 'POST', body: JSON.stringify({ confirmOrganisationName }) }
    );
  },

  recoverOrganisation(orgId: string) {
    return apiFetch<{ orgId: string; lifecycle: string }>(
      `/v1/orgs/${encodeURIComponent(orgId)}/settings/recover-organisation`,
      { method: 'POST', body: '{}' }
    );
  },

  getBillingStatus() {
    return apiFetch<BillingStatusViewModel>('/v1/billing/status');
  },

  openBillingPortal() {
    return apiFetch<{ url: string }>('/v1/billing/portal', { method: 'POST', body: '{}' });
  },

  // ===== Phase 19 — Profile & Account Settings =====
  listActiveSessions() {
    return apiFetch<{
      sessions: Array<{
        sessionId: string;
        deviceId: string;
        clientLabel: string;
        isCurrent: boolean;
        createdAt: string;
        lastSeenAt: string;
      }>;
    }>('/v1/profile/sessions', { method: 'GET' });
  },

  getAccountPreferences() {
    return apiFetch<{
      appearanceMode: 'light' | 'dark' | 'system';
      notificationInApp: Record<string, boolean>;
      notificationEmail: Record<string, boolean>;
      mandatoryNoticesLocked: true;
    }>('/v1/profile/preferences', { method: 'GET' });
  },

  updateAccountPreferences(body: Record<string, unknown>) {
    return apiFetch<Record<string, unknown>>('/v1/profile/preferences', {
      method: 'PATCH',
      body: JSON.stringify(body)
    });
  },

  reauthenticate(proof: { password: string } | ProviderProof) {
    return apiFetch<{ reauthenticated: true }>('/v1/auth/reauthenticate', { method: 'POST', body: JSON.stringify(proof) });
  },

  requireReauthentication() {
    return apiFetch<{ reauthenticated: true }>('/v1/auth/reauthenticate');
  },

  /** The session itself carries the confirmation, so the assertion only marks a deliberate request. */
  linkSignInMethod(method: { newProviderCode: ProviderProof; providerKind: 'google' | 'microsoft' | 'apple' } | { newPassword: string }) {
    return apiFetch<{ linked: true }>('/v1/auth/link-method', {
      method: 'POST', body: JSON.stringify({ ...method, reauthAssertion: 'session', explicitUserConfirmation: true })
    });
  },

  changePassword(newPassword: string) {
    return apiFetch<{ changed: boolean; emailed: boolean }>('/v1/auth/change-password', { method: 'POST', body: JSON.stringify({ newPassword }) });
  },

  requestEmailChange(newEmail: string) {
    return apiFetch<{ pendingVerification: true; proposedEmail: string }>('/v1/auth/change-email', {
      method: 'POST', body: JSON.stringify({ newEmail, reauthAssertion: 'session' })
    });
  },

  confirmEmailChange(token: string) {
    return apiFetch<{ changed: true; canonicalEmail: string }>('/v1/auth/change-email/confirm', { method: 'POST', body: JSON.stringify({ token }) });
  },

  revokeSession(target: { sessionId: string } | { revokeAllOtherSessions: true }) {
    return apiFetch<{ revokedCount: number }>('/v1/auth/revoke-session', { method: 'POST', body: JSON.stringify(target) });
  },

  prepareExport(
    scope: ExportManifest['scope'],
    projectId?: string,
    options?: { projectIds?: string[]; format?: 'cwos' | 'zip' }
  ) {
    return apiFetch<{ exportJobId: string; manifest: ExportManifest }>('/v1/exports', {
      method: 'POST',
      body: JSON.stringify({ scope, projectId, projectIds: options?.projectIds, format: options?.format })
    });
  },

  inspectCwosPackage(packageBase64: string): Promise<CwosInspectResponse> {
    return apiFetch<CwosInspectResponse>('/v1/exports/cwos/inspect', {
      method: 'POST',
      body: JSON.stringify({ packageBase64 })
    });
  },

  async downloadExport(jobId: string): Promise<Blob> {
    const response = await fetch(`/v1/exports/${encodeURIComponent(jobId)}/download`, { credentials: 'include' });
    if (!response.ok) {
      const body = (await response.json().catch(() => ({}))) as { code?: string; message?: string };
      throw new ApiClientError(response.status, body.code ?? `HTTP_${response.status}`, body.message ?? 'The download failed. Try again.');
    }
    return response.blob();
  },

  listAskConversations() {
    return apiFetch<{ conversations: SavedConversation[] }>('/v1/search/conversations');
  },

  saveAskConversation(id: string, conversation: Omit<SavedConversation, 'id' | 'updatedAt'>) {
    return apiFetch<{ id: string }>(`/v1/search/conversations/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify(conversation) });
  },

  deleteAskConversation(id: string) {
    return apiFetch<{ id: string }>(`/v1/search/conversations/${encodeURIComponent(id)}`, { method: 'DELETE' });
  },

  getGovernance(orgId: string) {
    return apiFetch<GovernanceSummary>(`/v1/orgs/${encodeURIComponent(orgId)}/governance`);
  },

  listMyOwnershipRequests(orgId: string) {
    return apiFetch<{ requests: MyOwnershipRequest[] }>(`/v1/orgs/${encodeURIComponent(orgId)}/governance/my-requests`);
  },

  governanceAction(orgId: string, path: string, body: Record<string, unknown>) {
    return apiFetch<Record<string, unknown>>(`/v1/orgs/${encodeURIComponent(orgId)}/governance/${path}`, {
      method: 'POST', body: JSON.stringify({ ...body, reauthAssertion: 'session' })
    });
  },

  deletePersonalAccount() {
    return apiFetch<{ accountId: string; status: string }>('/v1/profile/delete-account', {
      method: 'POST',
      body: JSON.stringify({ confirmDelete: true })
    });
  }
};
