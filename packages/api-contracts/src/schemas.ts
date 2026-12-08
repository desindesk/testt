import { z } from 'zod';

export const ApiErrorEnvelopeSchema = z.object({
  code: z.string(),
  message: z.string(),
  statusCode: z.number().int(),
  retryable: z.boolean().default(false),
  requestId: z.string(),
  details: z.record(z.unknown()).optional()
});
export type ApiErrorEnvelope = z.infer<typeof ApiErrorEnvelopeSchema>;

export const HealthResponseSchema = z.object({
  status: z.enum(['ok', 'degraded']),
  version: z.literal('v1'),
  service: z.enum(['api', 'worker']),
  dbConnected: z.boolean(),
  timestamp: z.string().datetime()
});
export type HealthResponse = z.infer<typeof HealthResponseSchema>;

// Identity, Authentication & Pre-Home (Phase 01)
export const AuthEntryMethodSchema = z.enum(['google', 'microsoft', 'email']);
export type AuthEntryMethodDto = z.infer<typeof AuthEntryMethodSchema>;

export const AuthProviderKindSchema = z.enum(['email_password', 'google', 'microsoft']);
export type AuthProviderKindDto = z.infer<typeof AuthProviderKindSchema>;

export const PendingInvitationSummarySchema = z.object({
  invitationId: z.string().uuid(),
  orgId: z.string().uuid(),
  orgName: z.string(),
  invitedEmail: z.string().email(),
  invitedAt: z.string().datetime(),
  expiresAt: z.string().datetime()
});
export type PendingInvitationSummary = z.infer<typeof PendingInvitationSummarySchema>;

export const SessionInfoResponseSchema = z.object({
  accountId: z.string().uuid(),
  canonicalEmail: z.string().email(),
  emailVerified: z.boolean(),
  displayName: z.string().nullable(),
  providerIdentity: z.string().nullable().optional(),
  primaryAuthMethod: AuthProviderKindSchema.nullable().optional(),
  activeMembership: z
    .object({
      membershipId: z.string().uuid(),
      orgId: z.string().uuid(),
      orgName: z.string(),
      orgLogoUrl: z.string().nullable().optional(),
      orgLifecycle: z.enum(['active', 'restricted', 'pending_deletion', 'deleted']),
      role: z.enum(['member', 'admin', 'owner']),
      isPrimaryOwner: z.boolean(),
      activationGeneration: z.number().int().positive()
    })
    .nullable()
});
export type SessionInfoResponse = z.infer<typeof SessionInfoResponseSchema>;

export const PreHomeRouteDestinationSchema = z.enum([
  'entry',
  'verification_required',
  'no_active_org',
  'workspace_home',
  'workspace_restricted',
  'org_pending_deletion_recovery',
  'org_pending_deletion_blocked',
  'deep_link_authorized',
  'deep_link_unavailable'
]);
export type PreHomeRouteDestinationDto = z.infer<typeof PreHomeRouteDestinationSchema>;

export const PostAuthBootstrapResponseSchema = z.object({
  account: z.object({
    accountId: z.string().uuid(),
    canonicalEmail: z.string().email(),
    emailVerified: z.boolean(),
    displayName: z.string().nullable(),
    providerIdentity: z.string().nullable().optional(),
    primaryAuthMethod: AuthProviderKindSchema.nullable(),
    linkedProviders: z.array(AuthProviderKindSchema)
  }),
  activeMembership: SessionInfoResponseSchema.shape.activeMembership,
  pendingInvitations: z.array(PendingInvitationSummarySchema),
  nextDestination: PreHomeRouteDestinationSchema,
  sanitizedDeepLink: z.string().nullable(),
  deepLinkUnavailableReason: z.string().nullable().optional(),
  trialInfo: z
    .object({
      trialEndsAt: z.string().datetime().nullable(),
      daysRemaining: z.number().int().nonnegative().nullable()
    })
    .nullable()
    .optional(),
  devVerificationHint: z
    .object({
      code: z.string(),
      link: z.string()
    })
    .nullable()
    .optional()
});
export type PostAuthBootstrapResponse = z.infer<typeof PostAuthBootstrapResponseSchema>;

export const PkceStartRequestSchema = z.object({
  provider: AuthEntryMethodSchema,
  mode: z.enum(['signin', 'signup']).default('signin'),
  redirectUri: z.string().url().optional(),
  deepLinkPath: z.string().max(500).optional(),
  inviteToken: z.string().max(256).optional(),
  promptLogin: z.boolean().optional()
});
export type PkceStartRequest = z.infer<typeof PkceStartRequestSchema>;

export const PkceCallbackRequestSchema = z.object({
  code: z.string().min(1).max(2048),
  codeVerifier: z.string().min(16).max(256),
  redirectUri: z.string().url(),
  mode: z.enum(['signin', 'signup']).default('signin'),
  deviceId: z.string().uuid().optional(),
  deepLinkPath: z.string().max(500).optional(),
  termsAccepted: z.boolean().optional(),
  privacyAcknowledged: z.boolean().optional(),
  marketingOptIn: z.boolean().optional()
});
export type PkceCallbackRequest = z.infer<typeof PkceCallbackRequestSchema>;

export const EstablishSessionRequestSchema = z.object({
  bearerToken: z.string().min(10),
  mode: z.enum(['signin', 'signup']).default('signin'),
  providerKind: AuthProviderKindSchema.optional(),
  deviceId: z.string().uuid().optional(),
  deepLinkPath: z.string().max(500).optional(),
  termsAccepted: z.boolean().optional(),
  privacyAcknowledged: z.boolean().optional(),
  marketingOptIn: z.boolean().optional()
});
export type EstablishSessionRequest = z.infer<typeof EstablishSessionRequestSchema>;

export const EmailSignupRequestSchema = z.object({
  email: z.string().trim().email('Enter a valid email address'),
  password: z.string().min(8, 'Password must satisfy identity provider security requirements').max(256),
  termsAccepted: z.literal(true, {
    errorMap: () => ({ message: 'Accept the Terms of Service and acknowledge the Privacy Policy to continue' })
  }),
  privacyAcknowledged: z.literal(true, {
    errorMap: () => ({ message: 'Accept the Terms of Service and acknowledge the Privacy Policy to continue' })
  }),
  marketingOptIn: z.boolean().default(false),
  deviceId: z.string().uuid().optional(),
  deepLinkPath: z.string().max(500).optional()
});
export type EmailSignupRequest = z.infer<typeof EmailSignupRequestSchema>;

export const EmailLoginRequestSchema = z.object({
  email: z.string().trim().email('Enter a valid email address'),
  password: z.string().min(1, 'Password is required').max(256),
  deviceId: z.string().uuid().optional(),
  deepLinkPath: z.string().max(500).optional()
});
export type EmailLoginRequest = z.infer<typeof EmailLoginRequestSchema>;

export const VerifyEmailRequestSchema = z.object({
  token: z.string().trim().min(10).max(512)
});
export type VerifyEmailRequest = z.infer<typeof VerifyEmailRequestSchema>;

export const ResendVerificationRequestSchema = z.object({
  email: z.string().trim().email().optional()
});
export type ResendVerificationRequest = z.infer<typeof ResendVerificationRequestSchema>;

export const ForgotPasswordRequestSchema = z.object({
  email: z.string().trim().email('Enter a valid email address')
});
export type ForgotPasswordRequest = z.infer<typeof ForgotPasswordRequestSchema>;

export const ResetPasswordRequestSchema = z.object({
  token: z.string().trim().min(10).max(512),
  newPassword: z.string().min(8, 'Password must be at least 8 characters').max(256)
});
export type ResetPasswordRequest = z.infer<typeof ResetPasswordRequestSchema>;

export const LinkAuthMethodRequestSchema = z.object({
  issuer: z.string().min(1).optional(),
  providerSubject: z.string().min(1).optional(),
  providerKind: AuthProviderKindSchema.optional(),
  newProviderToken: z.string().min(10).optional(),
  reauthAssertion: z.string().min(1),
  explicitUserConfirmation: z.literal(true)
});
export type LinkAuthMethodRequest = z.infer<typeof LinkAuthMethodRequestSchema>;

export const RequestEmailChangeSchema = z.object({
  newEmail: z.string().trim().email('Enter a valid email address'),
  reauthAssertion: z.string().min(1)
});
export type RequestEmailChangeRequest = z.infer<typeof RequestEmailChangeSchema>;

export const ConfirmEmailChangeSchema = z.object({
  token: z.string().trim().min(10).max(512)
});
export type ConfirmEmailChangeRequest = z.infer<typeof ConfirmEmailChangeSchema>;

export const RevokeSessionRequestSchema = z.object({
  sessionId: z.string().uuid().optional(),
  revokeAllOtherSessions: z.boolean().optional()
});
export type RevokeSessionRequest = z.infer<typeof RevokeSessionRequestSchema>;

export const EvaluateDeepLinkRequestSchema = z.object({
  path: z.string().min(1).max(500)
});
export type EvaluateDeepLinkRequest = z.infer<typeof EvaluateDeepLinkRequestSchema>;

export const EvaluateDeepLinkResponseSchema = z.object({
  authorized: z.boolean(),
  sanitizedPath: z.string().nullable(),
  nextDestination: PreHomeRouteDestinationSchema,
  unavailableReason: z.string().nullable()
});
export type EvaluateDeepLinkResponse = z.infer<typeof EvaluateDeepLinkResponseSchema>;

// Organisations & Governance
export const CreateOrganisationRequestSchema = z.object({
  displayName: z.string().trim().min(1, 'Organisation name is required').max(140),
  idempotencyKey: z.string().uuid().optional()
});
export type CreateOrganisationRequest = z.infer<typeof CreateOrganisationRequestSchema>;

export const AcceptInvitationRequestSchema = z
  .object({
    token: z.string().trim().min(10).max(512).optional(),
    orgId: z.string().uuid().optional(),
    inviteId: z.string().uuid().optional()
  })
  .refine(
    (data) => Boolean(data.token) || (Boolean(data.orgId) && Boolean(data.inviteId)),
    'Either invitation token or (orgId, inviteId) is required'
  );
export type AcceptInvitationRequest = z.infer<typeof AcceptInvitationRequestSchema>;

export const InvitationLookupResponseSchema = z.object({
  status: z.enum([
    'requires_auth',
    'eligible',
    'identity_mismatch',
    'already_active_other_org',
    'already_member',
    'unavailable'
  ]),
  orgId: z.string().uuid().optional(),
  orgName: z.string().optional(),
  invitedEmail: z.string().email().optional(),
  signedInEmail: z.string().email().optional(),
  expiresAt: z.string().datetime().optional(),
  message: z.string()
});
export type InvitationLookupResponse = z.infer<typeof InvitationLookupResponseSchema>;

export const InviteMemberRequestSchema = z.object({
  email: z.string().trim().email()
});
export type InviteMemberRequest = z.infer<typeof InviteMemberRequestSchema>;

export const TransferPrimaryOwnerRequestSchema = z.object({
  targetMembershipId: z.string().uuid(),
  reauthAssertion: z.string().min(1)
});
export type TransferPrimaryOwnerRequest = z.infer<typeof TransferPrimaryOwnerRequestSchema>;

// Projects & Access Grants
export const CreateProjectRequestSchema = z.object({
  idempotencyKey: z.string().uuid(),
  name: z.string().trim().min(1, 'Project name is required').max(180),
  sectionId: z.string().uuid().optional(),
  subsectionId: z.string().uuid().optional()
});
export type CreateProjectRequest = z.infer<typeof CreateProjectRequestSchema>;

export const SetProjectDirectGrantRequestSchema = z.object({
  level: z.enum(['view', 'edit', 'full'])
});
export type SetProjectDirectGrantRequest = z.infer<typeof SetProjectDirectGrantRequestSchema>;

export const SetProjectLinkedTeamRequestSchema = z.object({
  level: z.enum(['view', 'edit']) // Teams never receive Full Access
});
export type SetProjectLinkedTeamRequest = z.infer<typeof SetProjectLinkedTeamRequestSchema>;

// Source Registry & Physical Operations
export const RegisterSourceRequestSchema = z.object({
  providerKind: z.enum(['local_fs', 'nas_smb', 'google_drive', 'onedrive', 'dropbox']),
  displayName: z.string().trim().min(1).max(200),
  providerAccountRef: z.string().min(1).max(200),
  deviceId: z.string().uuid(),
  deviceLocalPathHint: z.string().min(1).max(512).optional()
});
export type RegisterSourceRequest = z.infer<typeof RegisterSourceRequestSchema>;

export const CreateSourceInclusionRequestSchema = z.object({
  connectionId: z.string().uuid(),
  projectId: z.string().uuid().optional(),
  sectionScope: z.enum([
    'work_space',
    'project_documents',
    'organisation_library',
    'project_library',
    'note_attachment',
    'meeting_attachment'
  ]),
  physicalIdentityId: z.string().uuid(),
  isFolderRoot: z.boolean()
});
export type CreateSourceInclusionRequest = z.infer<typeof CreateSourceInclusionRequestSchema>;

export const AuthoriseFileOperationRequestSchema = z.object({
  operation: z.enum(['open', 'create_folder', 'rename', 'copy', 'move', 'delete_from_storage']),
  projectId: z.string().uuid(),
  sourceInclusionId: z.string().uuid(),
  destinationConnectionId: z.string().uuid().optional(),
  collisionPolicy: z.enum(['keep_both', 'skip', 'replace']).default('keep_both')
});
export type AuthoriseFileOperationRequest = z.infer<typeof AuthoriseFileOperationRequestSchema>;

// Billing Status (PROD-BILL-50)
export const BillingStatusResponseSchema = z.object({
  orgId: z.string().uuid(),
  lifecycle: z.enum(['active', 'restricted', 'pending_deletion', 'deleted']),
  activeMemberCount: z.number().int().nonnegative(),
  pendingInvitationsCount: z.number().int().nonnegative(),
  band: z.enum(['band_1', 'band_5', 'band_10', 'band_20', 'band_21_50', 'contact_us_51_plus']),
  requiresContactUs: z.boolean(),
  entitlementVerifiedThrough: z.string().datetime().nullable()
});
export type BillingStatusResponse = z.infer<typeof BillingStatusResponseSchema>;

// Native Export Manifest (Tech Spec §27.2)
export const RequestExportSchema = z.object({
  scope: z.enum(['project', 'organisation', 'personal']),
  projectId: z.string().uuid().optional()
});
export type RequestExportRequest = z.infer<typeof RequestExportSchema>;

export const ExportManifestSchema = z.object({
  export_version: z.string(),
  scope: z.enum(['project', 'organisation', 'personal']),
  principal_account_id: z.string().uuid(),
  created_at: z.string().datetime(),
  native_record_types: z.array(z.string()),
  counts: z.record(z.number().int().nonnegative()),
  record_id_mapping: z.record(z.string()),
  source_reference_list: z.array(
    z.object({
      inclusion_id: z.string().uuid(),
      section_scope: z.string(),
      display_name: z.string(),
      availability: z.string()
    })
  ),
  permission_omissions: z.array(z.string()),
  source_unavailable: z.array(z.string()),
  indexing_coverage: z.string(),
  excluded_physical_binaries: z.boolean(),
  redactions: z.array(z.string()),
  partial_or_complete_status: z.enum(['complete', 'partial', 'failed'])
});
export type ExportManifest = z.infer<typeof ExportManifestSchema>;

// Phase 02: People, Member Details, Shared Profile, Teams & Ownership Governance

export const PeopleTeamSummarySchema = z.object({
  teamId: z.string().uuid(),
  name: z.string()
});
export type PeopleTeamSummary = z.infer<typeof PeopleTeamSummarySchema>;

export const ActiveMemberListItemSchema = z.object({
  membershipId: z.string().uuid(),
  accountId: z.string().uuid(),
  displayName: z.string(),
  canonicalEmail: z.string().email(),
  designation: z.string().nullable(),
  avatarUrl: z.string().nullable(),
  role: z.enum(['member', 'admin', 'owner']),
  isPrimaryOwner: z.boolean()
});
export type ActiveMemberListItem = z.infer<typeof ActiveMemberListItemSchema>;

export const MemberDetailsResponseSchema = z.object({
  membershipId: z.string().uuid(),
  accountId: z.string().uuid(),
  displayName: z.string(),
  canonicalEmail: z.string().email(),
  designation: z.string().nullable(),
  phone: z.string().nullable(),
  extension: z.string().nullable(),
  employeeId: z.string().nullable(),
  avatarUrl: z.string().nullable(),
  role: z.enum(['member', 'admin', 'owner']),
  isPrimaryOwner: z.boolean(),
  state: z.enum(['active', 'former']),
  activationGeneration: z.number().int().positive(),
  profileRevision: z.number().int().positive(),
  membershipRevision: z.number().int().positive(),
  teams: z.array(PeopleTeamSummarySchema),
  capabilities: z.object({
    canEditSelfFields: z.boolean(),
    canEditOrgManagedFields: z.boolean(),
    editableFields: z.array(z.string()),
    emailChangeAllowedHere: z.literal(false)
  })
});
export type MemberDetailsResponse = z.infer<typeof MemberDetailsResponseSchema>;

export const UpdateMemberProfileRequestSchema = z.object({
  displayName: z.string().trim().max(120).nullable().optional(),
  designation: z.string().trim().max(120).nullable().optional(),
  phone: z.string().trim().max(40).nullable().optional(),
  avatarUrl: z.string().trim().max(2048).nullable().optional(),
  extension: z.string().trim().max(24).nullable().optional(),
  employeeId: z.string().trim().max(64).nullable().optional(),
  canonicalEmail: z.never({ message: 'Canonical Email can only be changed in Profile -> Account & Security' }).optional(),
  expectedProfileRevision: z.number().int().positive().optional(),
  expectedMembershipRevision: z.number().int().positive().optional()
});
export type UpdateMemberProfileRequest = z.infer<typeof UpdateMemberProfileRequestSchema>;

export const ChangeMemberRoleRequestSchema = z.object({
  role: z.enum(['member', 'admin'])
});
export type ChangeMemberRoleRequest = z.infer<typeof ChangeMemberRoleRequestSchema>;

export const OffboardMemberBodySchema = z
  .object({
    confirm: z.literal(true).optional()
  })
  .optional();
export type OffboardMemberBody = z.infer<typeof OffboardMemberBodySchema>;

export const LeaveOrganisationRequestSchema = z.object({
  confirm: z.literal(true),
  reauthAssertion: z.string().optional()
});
export type LeaveOrganisationRequest = z.infer<typeof LeaveOrganisationRequestSchema>;

export const CreateTeamRequestSchema = z.object({
  name: z.string().trim().min(1, 'Team name is required').max(120)
});
export type CreateTeamRequest = z.infer<typeof CreateTeamRequestSchema>;

export const RenameTeamRequestSchema = z.object({
  name: z.string().trim().min(1, 'Team name is required').max(120),
  expectedRevision: z.number().int().positive().optional()
});
export type RenameTeamRequest = z.infer<typeof RenameTeamRequestSchema>;

export const AddTeamMembersRequestSchema = z
  .object({
    membershipIds: z.array(z.string().uuid()).min(1).max(200).optional(),
    membershipId: z.string().uuid().optional()
  })
  .refine(
    (data) => Boolean((data.membershipIds && data.membershipIds.length > 0) || data.membershipId),
    'At least one membershipId is required'
  );
export type AddTeamMembersRequest = z.infer<typeof AddTeamMembersRequestSchema>;

export const RemoveTeamMemberRequestSchema = z.object({
  retainProjectIds: z.array(z.string().uuid()).optional()
});
export type RemoveTeamMemberRequest = z.infer<typeof RemoveTeamMemberRequestSchema>;

export const TeamImpactPreviewRequestSchema = z.object({
  operation: z.enum(['add_members', 'remove_member', 'archive_team']),
  membershipIds: z.array(z.string().uuid()).optional()
});
export type TeamImpactPreviewRequest = z.infer<typeof TeamImpactPreviewRequestSchema>;

export const InitiateAddOwnerRequestSchema = z.object({
  targetMembershipId: z.string().uuid(),
  reauthAssertion: z.string().min(1),
  confirm: z.literal(true)
});
export type InitiateAddOwnerRequest = z.infer<typeof InitiateAddOwnerRequestSchema>;

export const InitiatePrimaryTransferRequestSchema = z.object({
  targetMembershipId: z.string().uuid(),
  reauthAssertion: z.string().min(1),
  consequencesReviewed: z.literal(true)
});
export type InitiatePrimaryTransferRequest = z.infer<typeof InitiatePrimaryTransferRequestSchema>;

export const AcceptGovernanceRequestSchema = z.object({
  reauthAssertion: z.string().min(1),
  accept: z.literal(true)
});
export type AcceptGovernanceRequest = z.infer<typeof AcceptGovernanceRequestSchema>;

export const VoluntaryOwnerStepDownRequestSchema = z.object({
  reauthAssertion: z.string().min(1),
  confirm: z.literal(true)
});
export type VoluntaryOwnerStepDownRequest = z.infer<typeof VoluntaryOwnerStepDownRequestSchema>;

export const PrimaryOwnerManageOwnerRequestSchema = z.object({
  targetMembershipId: z.string().uuid(),
  action: z.enum(['demote_to_member', 'remove_from_org']),
  reauthAssertion: z.string().min(1),
  confirm: z.literal(true)
});
export type PrimaryOwnerManageOwnerRequest = z.infer<typeof PrimaryOwnerManageOwnerRequestSchema>;

export const InitiateOwnershipRecoveryRequestSchema = z.object({
  targetUnavailablePoMembershipId: z.string().uuid(),
  reason: z.string().trim().min(10).max(2000)
});
export type InitiateOwnershipRecoveryRequest = z.infer<typeof InitiateOwnershipRecoveryRequestSchema>;

// Phase 03: Shared Project Hierarchy, Project About, Board Placements & Pins
export const CreateProjectSectionRequestSchema = z.object({
  name: z.string().trim().min(1, 'Section name is required').max(120),
  sortOrder: z.number().int().min(0).max(10_000).optional()
});
export type CreateProjectSectionRequest = z.infer<typeof CreateProjectSectionRequestSchema>;

export const UpdateProjectSectionRequestSchema = z.object({
  name: z.string().trim().min(1, 'Section name is required').max(120).optional(),
  sortOrder: z.number().int().min(0).max(10_000).optional(),
  expectedRevision: z.number().int().positive().optional()
});
export type UpdateProjectSectionRequest = z.infer<typeof UpdateProjectSectionRequestSchema>;

export const CreateProjectSubsectionRequestSchema = z.object({
  sectionId: z.string().uuid(),
  name: z.string().trim().min(1, 'Subsection name is required').max(120),
  sortOrder: z.number().int().min(0).max(10_000).optional()
});
export type CreateProjectSubsectionRequest = z.infer<typeof CreateProjectSubsectionRequestSchema>;

export const UpdateProjectSubsectionRequestSchema = z.object({
  name: z.string().trim().min(1, 'Subsection name is required').max(120).optional(),
  sortOrder: z.number().int().min(0).max(10_000).optional(),
  expectedRevision: z.number().int().positive().optional()
});
export type UpdateProjectSubsectionRequest = z.infer<typeof UpdateProjectSubsectionRequestSchema>;

export const MoveProjectHierarchyRequestSchema = z
  .object({
    sectionId: z.string().uuid().nullable(),
    subsectionId: z.string().uuid().nullable(),
    expectedHierarchyRevision: z.number().int().positive().optional()
  })
  .refine(
    (data) => !(data.subsectionId !== null && data.sectionId === null),
    'Subsection cannot be set without a parent Section'
  );
export type MoveProjectHierarchyRequest = z.infer<typeof MoveProjectHierarchyRequestSchema>;

export const UpdateProjectAboutRequestSchema = z.object({
  content: z.string().max(250_000),
  expectedAboutRevision: z.number().int().positive()
});
export type UpdateProjectAboutRequest = z.infer<typeof UpdateProjectAboutRequestSchema>;

export const CreateTaskRequestSchema = z.object({
  projectId: z.string().uuid(),
  title: z.string().trim().min(1, 'Task title is required').max(200),
  description: z.string().max(20_000).default(''),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  priority: z.enum(['low', 'normal', 'high', 'urgent']).default('normal')
});
export type CreateTaskRequest = z.infer<typeof CreateTaskRequestSchema>;

export const UpsertBoardPlacementRequestSchema = z.object({
  sectionName: z.string().max(120).default(''),
  targetKind: z.enum(['project', 'project_note', 'task', 'source_inclusion']),
  targetId: z.string().uuid(),
  projectId: z.string().uuid().optional(),
  sortOrder: z.number().int().min(0).optional()
});
export type UpsertBoardPlacementRequest = z.infer<typeof UpsertBoardPlacementRequestSchema>;

export const SetUserPinRequestSchema = z.object({
  targetKind: z.enum(['project', 'project_note', 'board', 'task']),
  targetId: z.string().uuid(),
  projectId: z.string().uuid().optional()
});
export type SetUserPinRequest = z.infer<typeof SetUserPinRequestSchema>;

