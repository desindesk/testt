import type {
  ActiveMemberItem,
  FormerMemberItem,
  ManageInvitationItem,
  ManageMemberItem,
  MemberDetailsViewModel,
  OffboardingImpactSummaryView,
  OrgTeamDetailsViewModel,
  OrgTeamSummary,
  TeamImpactSummaryView,
  UpdateMemberProfilePayload
} from '@cwos/ui';
import {
  AcceptInvitationRequest,
  CreateOrganisationRequest,
  EmailLoginRequest,
  EmailSignupRequest,
  EvaluateDeepLinkResponse,
  ForgotPasswordRequest,
  InvitationLookupResponse,
  PkceCallbackRequest,
  PkceStartRequest,
  PostAuthBootstrapResponse,
  ResendVerificationRequest,
  ResetPasswordRequest,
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

export interface EstablishSessionApiResponse {
  sessionToken: string;
  expiresAt: string;
  bootstrap: PostAuthBootstrapResponse;
}

async function apiFetch<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    credentials: 'include',
    ...init,
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      ...(init?.headers ?? {})
    }
  });

  if (!response.ok) {
    let payload: { code?: string; message?: string; details?: Record<string, unknown> } = {};
    try {
      payload = (await response.json()) as typeof payload;
    } catch {
      payload = {};
    }
    throw new ApiClientError(
      response.status,
      payload.code ?? `HTTP_${response.status}`,
      payload.message ?? 'Request failed. Please try again.',
      payload.details
    );
  }

  return (await response.json()) as T;
}

export const webApiClient = {
  queryWorkspace(query: string, projectId: string | undefined, ask: boolean, signal: AbortSignal) {
    return apiFetch<{ answer?: string; evidence: Array<{ sourceRecordId: string; citableExcerptOrField?: string }> }>(
      ask ? '/v1/search/ask' : '/v1/search',
      { method: 'POST', body: JSON.stringify({ query, projectId }), signal }
    );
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
    return apiFetch(`/v1/invitations/lookup?token=${encodeURIComponent(token)}`, { method: 'GET' });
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
      aboutContent?: string;
      aboutRevision?: number;
      hierarchyRevision?: number;
      lifecycle: string;
      rowRevision?: number;
      effectiveAccess?: 'view' | 'edit' | 'full';
    }>;
  }> {
    return apiFetch('/v1/projects', { method: 'GET' });
  },

  createProject(body: {
    idempotencyKey: string;
    name: string;
    sectionId?: string;
    subsectionId?: string;
  }): Promise<{
    projectId: string;
    name: string;
    sectionId: string | null;
    subsectionId: string | null;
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

  inviteMember(
    orgId: string,
    email: string
  ): Promise<{ invitationId: string; invitedEmail: string; alreadyPending?: boolean }> {
    return apiFetch(`/v1/orgs/${encodeURIComponent(orgId)}/invite`, {
      method: 'POST',
      body: JSON.stringify({ email })
    });
  },

  resendInvitation(orgId: string, inviteId: string): Promise<{ invitationId: string; resent: true }> {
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
  ): Promise<{ invitationId: string; invitedEmail: string; alreadyPending?: boolean }> {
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

  resolveSyncConflict(conflictId: string, body: ResolveSyncConflictRequest): Promise<unknown> {
    return apiFetch(`/v1/sync/conflicts/${encodeURIComponent(conflictId)}/resolve`, {
      method: 'POST',
      body: JSON.stringify(body)
    });
  },

  getProjectHierarchy(): Promise<{
    sections: Array<{ id: string; name: string; sortOrder: number; rowRevision: number }>;
    subsections: Array<{ id: string; sectionId: string; name: string; sortOrder: number; rowRevision: number }>;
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

  deleteProjectSection(sectionId: string): Promise<{ deleted: true; movedToUngroupedCount: number }> {
    return apiFetch(`/v1/projects/hierarchy/sections/${encodeURIComponent(sectionId)}`, {
      method: 'DELETE'
    });
  },

  createProjectSubsection(
    sectionId: string,
    name: string
  ): Promise<{ id: string; sectionId: string; name: string; sortOrder: number; rowRevision: number }> {
    return apiFetch('/v1/projects/hierarchy/subsections', {
      method: 'POST',
      body: JSON.stringify({ sectionId, name })
    });
  },

  deleteProjectSubsection(subsectionId: string): Promise<{ deleted: true; movedToParentSectionCount: number }> {
    return apiFetch(`/v1/projects/hierarchy/subsections/${encodeURIComponent(subsectionId)}`, {
      method: 'DELETE'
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
  }
};
