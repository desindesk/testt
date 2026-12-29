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
export const AuthEntryMethodSchema = z.enum(['google', 'microsoft', 'apple', 'email']);
export type AuthEntryMethodDto = z.infer<typeof AuthEntryMethodSchema>;

export const AuthProviderKindSchema = z.enum(['email_password', 'google', 'microsoft', 'apple']);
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
      authorizationEpoch: z.number().int().optional(),
      orgLogoUrl: z.string().nullable().optional(),
      showOrgNameOnHome: z.boolean().optional(),
    entitlementVerifiedThrough: z.string().nullable().optional(),
    trialEndsAt: z.string().nullable().optional(),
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
  'terms_required',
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

export const TermsDocumentSchema = z.object({
  version: z.string(),
  termsUrl: z.string().nullable(),
  privacyUrl: z.string().nullable()
});
export type TermsDocument = z.infer<typeof TermsDocumentSchema>;

export const AcceptTermsRequestSchema = z.object({ termsVersion: z.string().trim().min(1).max(64) });
export type AcceptTermsRequest = z.infer<typeof AcceptTermsRequestSchema>;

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
  /** Present only when the person must still accept these terms. */
  terms: TermsDocumentSchema.nullable().optional(),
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
  /** The version of the terms the sign-up page showed. Without it, or with an older one, the person is asked after signing in. */
  shownTermsVersion: z.string().max(64).optional(),
  marketingOptIn: z.boolean().optional()
});
export type PkceCallbackRequest = z.infer<typeof PkceCallbackRequestSchema>;

export const EstablishSessionRequestSchema = z.object({
  bearerToken: z.string().min(10),
  mode: z.enum(['signin', 'signup']).default('signin'),
  providerKind: AuthProviderKindSchema.optional(),
  deviceId: z.string().uuid().optional(),
  deepLinkPath: z.string().max(500).optional(),
  /** The version of the terms the sign-up page showed. Without it, or with an older one, the person is asked after signing in. */
  shownTermsVersion: z.string().max(64).optional(),
  marketingOptIn: z.boolean().optional()
});
export type EstablishSessionRequest = z.infer<typeof EstablishSessionRequestSchema>;

export const EmailSignupRequestSchema = z.object({
  email: z.string().trim().email('Enter a valid email address'),
  password: z.string().min(8, 'Password must satisfy identity provider security requirements').max(256),
  displayName: z.string().trim().max(120).optional(),
  termsAccepted: z.literal(true, {
    errorMap: () => ({ message: 'Accept the Terms and Conditions and acknowledge the Privacy Policy to continue' })
  }),
  privacyAcknowledged: z.literal(true, {
    errorMap: () => ({ message: 'Accept the Terms and Conditions and acknowledge the Privacy Policy to continue' })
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

export const ChangePasswordRequestSchema = ResetPasswordRequestSchema.pick({ newPassword: true });
export type ChangePasswordRequest = z.infer<typeof ChangePasswordRequestSchema>;

const PkceProofSchema = z.object({
  code: z.string().min(1).max(2048),
  codeVerifier: z.string().min(20).max(256),
  redirectUri: z.string().url()
});

/** Proof that the signed-in person is present: their password, or a fresh provider sign-in. */
export const ReauthenticateRequestSchema = z.union([
  z.object({ password: z.string().min(1).max(256) }).strict(),
  PkceProofSchema.strict()
]);
export type ReauthenticateRequest = z.infer<typeof ReauthenticateRequestSchema>;

/** The new method is always proven to the server. A bare issuer or subject is never accepted. */
export const LinkAuthMethodRequestSchema = z.object({
  providerKind: AuthProviderKindSchema.optional(),
  newProviderToken: z.string().min(10).optional(),
  newProviderCode: PkceProofSchema.optional(),
  /** Adds email and password sign-in for the account's own verified Email. */
  newPassword: z.string().min(8, 'Use at least 8 characters').max(256).optional(),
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
  orgLogoUrl: z.string().optional(),
  inviterName: z.string().optional(),
  invitedEmail: z.string().email().optional(),
  signedInEmail: z.string().email().optional(),
  expiresAt: z.string().datetime().optional(),
  message: z.string()
});
export type InvitationLookupResponse = z.infer<typeof InvitationLookupResponseSchema>;

export const InviteMemberRequestSchema = z.object({
  email: z.string().trim().email(),
  delivery: z.enum(['email', 'link']).optional()
});
export type InviteMemberRequest = z.infer<typeof InviteMemberRequestSchema>;

export const InvitationLinkLookupRequestSchema = z.object({ token: z.string().trim().min(10).max(256) });

export const OFFICE_DESKTOP_CALLBACK_PORT = 47824;

export const TransferPrimaryOwnerRequestSchema = z.object({
  targetMembershipId: z.string().uuid(),
  reauthAssertion: z.string().min(1)
});
export type TransferPrimaryOwnerRequest = z.infer<typeof TransferPrimaryOwnerRequestSchema>;

// Projects & Access Grants
export const CreateProjectRequestSchema = z.object({
  projectId: z.string().uuid().optional(),
  idempotencyKey: z.string().uuid(),
  name: z.string().trim().min(1, 'Project name is required').max(180),
  sectionId: z.string().uuid().optional(),
  subsectionId: z.string().uuid().optional()
});
export type CreateProjectRequest = z.infer<typeof CreateProjectRequestSchema>;

export const ReorderProjectHierarchyRequestSchema = z
  .object({
    sectionIds: z.array(z.string().uuid()).min(1).optional(),
    sectionId: z.string().uuid().optional(),
    subsectionIds: z.array(z.string().uuid()).min(1).optional()
  })
  .refine(
    (d) =>
      (Array.isArray(d.sectionIds) && d.sectionIds.length > 0 && !d.sectionId && !d.subsectionIds) ||
      (Boolean(d.sectionId) && Array.isArray(d.subsectionIds) && d.subsectionIds.length > 0 && !d.sectionIds),
    'Provide either sectionIds OR (sectionId + subsectionIds)'
  );
export type ReorderProjectHierarchyRequest = z.infer<typeof ReorderProjectHierarchyRequestSchema>;

export const SetProjectDirectGrantRequestSchema = z.object({
  level: z.enum(['view', 'edit', 'full'])
});
export type SetProjectDirectGrantRequest = z.infer<typeof SetProjectDirectGrantRequestSchema>;

export const SetProjectLinkedTeamRequestSchema = z.object({
  level: z.enum(['view', 'edit']) // Teams never receive Full Access
});
export type SetProjectLinkedTeamRequest = z.infer<typeof SetProjectLinkedTeamRequestSchema>;

export const AddProjectTeamMembersRequestSchema = z.object({
  membershipIds: z.array(z.string().uuid()).min(1).max(200),
  level: z.enum(['view', 'edit', 'full']).default('edit'),
  preserveExistingDirectGrants: z.boolean().default(true)
});
export type AddProjectTeamMembersRequest = z.infer<typeof AddProjectTeamMembersRequestSchema>;

export const CreateProjectGroupRequestSchema = z.object({
  name: z.string().trim().min(1, 'Group name is required').max(120),
  memberIds: z.array(z.string().uuid()).max(200).optional()
});
export type CreateProjectGroupRequest = z.infer<typeof CreateProjectGroupRequestSchema>;

export const UpdateProjectGroupRequestSchema = z.object({
  name: z.string().trim().min(1, 'Group name is required').max(120)
});
export type UpdateProjectGroupRequest = z.infer<typeof UpdateProjectGroupRequestSchema>;

// Source Registry & Physical Operations
export const RegisterSourceRequestSchema = z.object({
  providerKind: z.enum(['local_fs', 'nas_smb', 'google_drive', 'onedrive', 'dropbox']),
  displayName: z.string().trim().min(1).max(200),
  providerAccountRef: z.string().min(1).max(200),
  deviceId: z.string().uuid(),
  deviceLocalPathHint: z.string().min(1).max(512).optional(),
  scopeOwnership: z.enum(['personal', 'organisation']).default('organisation')
});
export type RegisterSourceRequest = z.infer<typeof RegisterSourceRequestSchema>;

export const RegisterDeviceMappingRequestSchema = z.object({
  deviceId: z.string().uuid(),
  localPathHint: z.string().min(1).max(512),
  verifiedFingerprint: z.string().max(128).optional()
});
export type RegisterDeviceMappingRequest = z.infer<typeof RegisterDeviceMappingRequestSchema>;

export const CreatePhysicalIdentityRequestSchema = z.object({
  providerKind: z.enum(['local_fs', 'nas_smb', 'google_drive', 'onedrive', 'dropbox']),
  providerObjectId: z.string().max(255).optional(),
  osDeviceId: z.string().max(128).optional(),
  osInode: z.string().max(128).optional(),
  sizeBytes: z.number().int().nonnegative().optional(),
  headerSha256: z.string().length(64).optional(),
  lastVerifiedName: z.string().trim().min(1).max(255),
  isDirectory: z.boolean().default(false)
});
export type CreatePhysicalIdentityRequest = z.infer<typeof CreatePhysicalIdentityRequestSchema>;

export const CreateSourceInclusionRequestSchema = z.object({
  connectionId: z.string().uuid(),
  projectId: z.string().uuid().optional(),
  sectionScope: z.enum([
    'work_space',
    'project_documents',
    'organisation_library',
    'project_library',
    'note_attachment',
    'meeting_attachment',
    'personal_workspace'
  ]),
  /** The id this item already has on the computer, so both sides name it the same and a repeated request adds nothing. */
  id: z.string().uuid().toLowerCase().optional(),
  physicalIdentityId: z.string().uuid().optional(),
  /** The same for one file in every section of one person. Used instead of physicalIdentityId. */
  localIdentityId: z.string().uuid().toLowerCase().optional(),
  isFolderRoot: z.boolean(),
  relativePath: z.string().max(1000).default(''),
  parentRelativePath: z.string().max(1000).default(''),
  isDirectory: z.boolean().optional(),
  displayNameSnapshot: z.string().max(255).optional(),
  modifiedAtSource: z.string().datetime().optional(),
  sizeBytes: z.number().int().nonnegative().optional()
}).refine((value) => value.physicalIdentityId || value.localIdentityId, 'The file is not named');
export type CreateSourceInclusionRequest = z.infer<typeof CreateSourceInclusionRequestSchema>;

/** What is in a registered folder: names and places inside the folder, never where the folder is on the computer. */
export const FolderContentsRequestSchema = z.object({
  items: z.array(z.object({
    id: z.string().uuid().toLowerCase(),
    /** The same for one file in two registered folders of one person. */
    identityId: z.string().uuid().toLowerCase(),
    relativePath: z.string().min(1).max(1000).refine(
      (value) => !/^[a-z]:[\\/]/i.test(value) && value.split('/').every((part) => part !== '' && part !== '.' && part !== '..'),
      'Use a path inside the folder'
    ),
    isDirectory: z.boolean(),
    sizeBytes: z.number().int().nonnegative().optional(),
    modifiedAt: z.string().datetime().optional(),
    hidden: z.boolean().default(false)
  })).max(1000).refine((items) => new Set(items.map((item) => item.id)).size === items.length, 'An item is listed twice'),
  /** The items are everything with an id after the first and up to the second. Null means from the start or to the end. */
  after: z.string().uuid().toLowerCase().nullable(),
  upTo: z.string().uuid().toLowerCase().nullable()
});
export type FolderContentsRequest = z.infer<typeof FolderContentsRequestSchema>;

/** The name and cover of a Project. The real folder keeps its own name. */
export const UpdateProjectDetailsRequestSchema = z.object({
  name: z.string().trim().min(1).max(200).optional(),
  /** A small picture made on the person's device, or null for none. Never an address, which would tell its server who looks. */
  coverUrl: z.string().max(700_000).regex(/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/, 'Choose a PNG, JPEG or WebP image').nullable().optional()
}).refine((value) => value.name !== undefined || value.coverUrl !== undefined, 'Nothing to change');
export type UpdateProjectDetailsRequest = z.infer<typeof UpdateProjectDetailsRequestSchema>;

/** Shows a registered file or folder in one more Project. The file itself stays where it is. */
export const AddToProjectRequestSchema = z.object({ projectId: z.string().uuid() });
export type AddToProjectRequest = z.infer<typeof AddToProjectRequestSchema>;

export const RenameOrgWorkSpaceStageRequestSchema = z.object({
  expectedLabel: z.string().trim().min(1).max(80),
  label: z.string().trim().min(1).max(80)
});
export type RenameOrgWorkSpaceStageRequest = z.infer<typeof RenameOrgWorkSpaceStageRequestSchema>;

export const UpdateOrgWorkSpaceStagesRequestSchema = z.object({
  stages: z
    .array(
      z.object({
        label: z.string().trim().min(1).max(80),
        sortOrder: z.number().int().min(0).max(10_000).optional(),
        isActive: z.boolean().default(true)
      })
    )
    .max(50)
});
export type UpdateOrgWorkSpaceStagesRequest = z.infer<typeof UpdateOrgWorkSpaceStagesRequestSchema>;

const WorkSpaceColumnSchema = z.enum(['description', 'stage', 'progress', 'application', 'referenceNumber', 'storage']);
/** Choices saved before some columns and sort fields were removed must still load. */
const known = <T extends z.ZodTypeAny>(item: T) => z.array(z.unknown()).transform((list) => list.flatMap((one) => { const kept = item.safeParse(one); return kept.success ? [kept.data as z.output<T>] : []; }));
const FileSortSchema = z.enum(['name', 'stage', 'progress']);
const ColumnWidthsSchema = z.record(z.number().int().min(60).max(600));

const WorkspaceSubViewSchema = z.object({
  viewMode: z.enum(['details', 'tiles']),
  sortBy: FileSortSchema,
  sortDirection: z.enum(['asc', 'desc']),
  hiddenColumns: known(WorkSpaceColumnSchema),
  showStorage: z.boolean(),
  columnWidths: ColumnWidthsSchema,
  columnOrder: known(WorkSpaceColumnSchema),
  hideFolderCounts: z.boolean(),
  expandedFolderKeys: z.array(z.string().max(500)).max(4000)
}).partial();

const ProjectsSubViewSchema = z.preprocess(
  (val) => {
    if (!val || typeof val !== 'object') return val;
    const next = { ...(val as Record<string, unknown>) };
    if (next.sortBy !== undefined && !['name', 'created_at', 'modified_at', 'storage'].includes(String(next.sortBy))) {
      delete next.sortBy;
    }
    if (next.trashSortBy !== undefined && !['name', 'deleted_at', 'remaining'].includes(String(next.trashSortBy))) {
      delete next.trashSortBy;
    }
    return next;
  },
  z.object({
    viewMode: z.enum(['details', 'tiles']),
    /** Both are off until a person asks for them. */
    showDescription: z.boolean(),
    showStorage: z.boolean(),
    sortBy: z.enum(['name', 'created_at', 'modified_at', 'storage']),
    sortDirection: z.enum(['asc', 'desc']),
    /** Folded Sections and Subsections. */
    collapsed: z.array(z.string().max(80)).max(2000),
    trashViewMode: z.enum(['details', 'tiles']),
    trashSortBy: z.enum(['name', 'deleted_at', 'remaining']),
    trashSortDirection: z.enum(['asc', 'desc']),
    trashShowDescription: z.boolean(),
    trashShowStorage: z.boolean(),
    trashShowOriginalSection: z.boolean()
  }).partial()
);

const OthersSectionItemSchema = z.object({
  id: z.string().min(1).max(80),
  name: z.string().trim().min(1).max(120),
  parentId: z.string().min(1).max(80).nullable().default(null),
  sortOrder: z.number().int().min(0).max(10_000).default(0)
});

export const UserWorkSpacePreferencesSchema = z.object({
  viewMode: z.enum(['details', 'tiles']).default('details'),
  sortBy: FileSortSchema.catch('name').default('name'),
  sortDirection: z.enum(['asc', 'desc']).default('asc'),
  hiddenColumns: known(WorkSpaceColumnSchema).default([]),
  /** Storage is off until a person asks for it. */
  showStorage: z.boolean().default(false),
  columnWidths: ColumnWidthsSchema.default({}),
  /** The columns after the name, in the order this person wants. What is missing follows in the usual order. */
  columnOrder: known(WorkSpaceColumnSchema).default([]),
  hideFolderCounts: z.boolean().default(false),
  expandedFolderKeys: z.array(z.string().max(500)).default([]),
  /** Standalone Others page (/workspace/others) keeps its own independent choices. */
  workspaceView: WorkspaceSubViewSchema.default({}),
  /** Standalone Projects page (/projects) keeps its own independent choices. */
  projectsView: ProjectsSubViewSchema.default({}),
  /** Projects section inside All / My Work (/workspace) keeps its own independent choices. */
  myWorkProjectsView: ProjectsSubViewSchema.default({}),
  /** Others section inside All / My Work (/workspace) keeps its own independent choices. */
  myWorkOthersView: WorkspaceSubViewSchema.default({}),
  /** Personal organisational Sections & Subsections (up to 3 levels) for Others. Physical storage is never modified. */
  othersSections: z.array(OthersSectionItemSchema).max(200).default([]),
  /** Maps an Others inclusionId to a personal Section/Subsection id. */
  othersSectionAssignments: z.record(z.string().min(1).max(80)).default({})
});
export type UserWorkSpacePreferences = z.infer<typeof UserWorkSpacePreferencesSchema>;

export const LocateSourceInclusionRequestSchema = z.object({
  physicalIdentityId: z.string().uuid(),
  observedName: z.string().trim().min(1).max(255),
  providerKind: z.enum(['local_fs', 'nas_smb', 'google_drive', 'onedrive', 'dropbox']),
  providerObjectId: z.string().max(255).optional(),
  osDeviceId: z.string().max(128).optional(),
  osInode: z.string().max(128).optional(),
  sizeBytes: z.number().int().nonnegative().optional(),
  headerSha256: z.string().length(64).optional(),
  confirmUseAsReplacement: z.boolean().default(false)
});
export type LocateSourceInclusionRequest = z.infer<typeof LocateSourceInclusionRequestSchema>;

export const ObserveSourceBackendRequestSchema = z.object({
  deviceId: z.string().uuid(),
  checkpoint: z.string().max(128).optional(),
  providerKind: z.enum(['local_fs', 'nas_smb', 'google_drive', 'onedrive', 'dropbox']),
  connectionReachable: z.boolean(),
  unavailableState: z
    .enum([
      'temporarily_unavailable',
      'storage_unavailable',
      'reauth_required',
      'permission_revoked'
    ])
    .optional(),
  observations: z
    .array(
      z.object({
        physicalIdentityId: z.string().uuid(),
        providerObjectId: z.string().max(255).optional(),
        osDeviceId: z.string().max(128).optional(),
        osInode: z.string().max(128).optional(),
        sizeBytes: z.number().int().nonnegative().optional(),
        headerSha256: z.string().length(64).optional(),
        observedName: z.string().trim().min(1).max(255),
        isDirectory: z.boolean().default(false)
      })
    )
    .default([])
});
export type ObserveSourceBackendRequest = z.infer<typeof ObserveSourceBackendRequestSchema>;

export const UpdateSectionMetadataRequestSchema = z.object({
  description: z.string().max(4000).nullable().optional(),
  stage: z.string().max(120).nullable().optional(),
  progress: z.enum(['Not Started', 'In Progress', 'Nearly Complete', 'Complete']).nullable().optional(),
  referenceNumber: z.string().max(120).nullable().optional(),
  detectedApplication: z.string().max(120).nullable().optional(),
  expectedRevision: z.number().int().nonnegative().optional(),
  baseFieldRevisions: z.record(z.number().int().nonnegative()).optional()
});
export type UpdateSectionMetadataRequest = z.infer<typeof UpdateSectionMetadataRequestSchema>;

export const DisconnectSourceBackendRequestSchema = z.object({
  confirmDisconnect: z.literal(true)
});
export type DisconnectSourceBackendRequest = z.infer<typeof DisconnectSourceBackendRequestSchema>;

export const SetInclusionVisibilityBackendRequestSchema = z.object({
  hiddenFromSection: z.boolean()
});
export type SetInclusionVisibilityBackendRequest = z.infer<typeof SetInclusionVisibilityBackendRequestSchema>;

export const AuthoriseFileOperationRequestSchema = z.object({
  operation: z.enum(['open', 'create_folder', 'rename', 'copy', 'move', 'delete_from_storage']),
  projectId: z.string().uuid(),
  sourceInclusionId: z.string().uuid(),
  destinationConnectionId: z.string().uuid().optional(),
  destinationProjectId: z.string().uuid().optional(),
  destinationSectionScope: z
    .enum([
      'work_space',
      'project_documents',
      'organisation_library',
      'project_library',
      'note_attachment',
      'meeting_attachment'
    ])
    .optional(),
  targetName: z
    .string()
    .trim()
    .min(1)
    .max(200)
    .refine((val) => !val.includes('\0') && !val.includes('..') && !val.includes('/') && !val.includes('\\'), 'Unsafe target name')
    .default('Untitled'),
  collisionPolicy: z.enum(['keep_both', 'skip', 'replace']).default('keep_both'),
  deviceId: z.string().uuid().optional(),
  confirmReplace: z.boolean().optional(),
  confirmDeleteFromStorage: z.boolean().optional(),
  crossProviderApproved: z.boolean().optional(),
  providerAuthority: z
    .object({
      providerConnected: z.boolean(),
      canRead: z.boolean(),
      canWrite: z.boolean(),
      canDelete: z.boolean()
    })
    .optional()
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
  entitlementVerifiedThrough: z.string().datetime().nullable(),
  subscriptionStatus: z.string().nullable(),
  cancelAtPeriodEnd: z.boolean(),
  /** Plan, card and invoices open at the payment provider. False until this installation and this Organisation have one. */
  onlinePaymentReady: z.boolean(),
  /** The periods someone can subscribe for now. Empty when there is a subscription already or online payment is not set up. */
  subscribeFor: z.array(z.enum(['month', 'year'])),
  billingInterval: z.enum(['month', 'year']).nullable(),
  /** When a read-only Organisation goes to deletion. Null while it is active. */
  retentionEndsAt: z.string().datetime().nullable(),
  aiUse: z.object({
    questionsThisMonth: z.number().int().nonnegative(),
    /** First day of the counted month, in UTC. */
    monthStart: z.string(),
    renewsAt: z.string().nullable()
  })
});
export type BillingStatusResponse = z.infer<typeof BillingStatusResponseSchema>;

export const StartSubscriptionRequestSchema = z.object({ interval: z.enum(['month', 'year']) });
export type StartSubscriptionRequest = z.infer<typeof StartSubscriptionRequestSchema>;

// Native Export Manifest (Tech Spec §27.2 & CWOS .cwos Package)
export const RequestExportSchema = z.object({
  scope: z.enum(['project', 'organisation', 'personal']),
  projectId: z.string().uuid().optional(),
  projectIds: z.array(z.string().uuid()).min(1).max(200).optional(),
  format: z.enum(['cwos', 'zip']).optional()
});
export type RequestExportRequest = z.infer<typeof RequestExportSchema>;

export const InspectCwosPackageRequestSchema = z.object({
  packageBase64: z.string().min(16).max(64_000_000)
});
export type InspectCwosPackageRequest = z.infer<typeof InspectCwosPackageRequestSchema>;

export const ExportManifestSchema = z.object({
  export_version: z.string(),
  export_format: z.enum(['cwos', 'zip']).optional(),
  scope: z.enum(['project', 'organisation', 'personal']),
  principal_account_id: z.string().uuid(),
  created_at: z.string().datetime(),
  project_ids: z.array(z.string().uuid()).optional(),
  estimated_bytes: z.number().int().nonnegative().optional(),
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
  phone: z.string().nullable(),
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
  avatarUrl: z
    .string()
    .trim()
    .max(2_800_000)
    .refine(
      (val) =>
        val === '' ||
        /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(val) ||
        /^https?:\/\/[^\s]+$/.test(val),
      'Profile photo must be a valid PNG, JPEG, or WebP image'
    )
    .nullable()
    .optional(),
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

export const UpsertBoardPlacementRequestSchema = z.object({
  sectionName: z.string().max(120).default(''),
  targetKind: z.enum(['project', 'project_note', 'task', 'source_inclusion']),
  targetId: z.string().uuid(),
  projectId: z.string().uuid().optional(),
  sortOrder: z.number().int().min(0).optional()
});
export type UpsertBoardPlacementRequest = z.infer<typeof UpsertBoardPlacementRequestSchema>;

export const SetUserPinRequestSchema = z.object({
  targetKind: z.enum(['project', 'project_note', 'board', 'task', 'source_inclusion']),
  targetId: z.string().uuid(),
  projectId: z.string().uuid().optional()
});
export type SetUserPinRequest = z.infer<typeof SetUserPinRequestSchema>;

export const AuthorizeSourceConnectionRequestSchema = z.object({
  providerAccountRef: z.string().trim().min(1).max(320)
});
export type AuthorizeSourceConnectionRequest = z.infer<typeof AuthorizeSourceConnectionRequestSchema>;

// Phase 08 â€” Overview, About, Project Notes, Categories, Attachments & Personal Preferences
export const CreateNoteCategoryRequestSchema = z.object({
  name: z.string().trim().min(1, 'Category name is required').max(120)
});
export type CreateNoteCategoryRequest = z.infer<typeof CreateNoteCategoryRequestSchema>;

export const RenameNoteCategoryRequestSchema = z.object({
  name: z.string().trim().min(1, 'Category name is required').max(120)
});
export type RenameNoteCategoryRequest = z.infer<typeof RenameNoteCategoryRequestSchema>;

export const CreateProjectNoteRequestSchema = z.object({
  id: z.string().uuid().optional(),
  title: z.string().trim().min(1, 'Note title is required').max(240),
  content: z.string().max(250_000).default(''),
  categoryId: z.string().uuid().nullable().optional()
});
export type CreateProjectNoteRequest = z.infer<typeof CreateProjectNoteRequestSchema>;

export const UpdateProjectNoteRequestSchema = z.object({
  title: z.string().max(240).optional(),
  content: z.string().max(250_000).optional(),
  categoryId: z.string().uuid().nullable().optional(),
  expectedRevision: z.number().int().positive()
});
export type UpdateProjectNoteRequest = z.infer<typeof UpdateProjectNoteRequestSchema>;

export const LinkNoteAttachmentRequestSchema = z.object({
  connectionId: z.string().uuid(),
  physicalIdentityId: z.string().uuid(),
  displayName: z.string().trim().min(1).max(260),
  relativePath: z.string().max(1024).default('')
});
export type LinkNoteAttachmentRequest = z.infer<typeof LinkNoteAttachmentRequestSchema>;

/** Attaches a file that is already registered in this Project, in the Library, or by the person for their Notes. */
export const AttachFileToNoteRequestSchema = z.object({ inclusionId: z.string().uuid(), copied: z.boolean().default(false) });
export type AttachFileToNoteRequest = z.infer<typeof AttachFileToNoteRequestSchema>;

export const UploadNoteAttachmentRequestSchema = z.object({
  operationId: z.string().uuid(),
  connectionId: z.string().uuid(),
  physicalIdentityId: z.string().uuid(),
  displayName: z.string().trim().min(1).max(260),
  destinationRelativePath: z.string().max(1024).default(''),
  rememberAsProjectDefault: z.boolean().default(false),
  transferVerified: z.boolean().default(false)
});
export type UploadNoteAttachmentRequest = z.infer<typeof UploadNoteAttachmentRequestSchema>;

export const UpdateNoteAttachmentDefaultRequestSchema = z.object({
  connectionId: z.string().uuid(),
  destinationRelativePath: z.string().max(1024).default('')
});
export type UpdateNoteAttachmentDefaultRequest = z.infer<typeof UpdateNoteAttachmentDefaultRequestSchema>;

export const UpdateNotesViewPreferencesRequestSchema = z.object({
  sortBy: z.enum(['last_edited_desc', 'name_asc', 'category_asc', 'manual']).optional(),
  showCategory: z.boolean().optional(),
  showLastEdited: z.boolean().optional()
});
export type UpdateNotesViewPreferencesRequest = z.infer<typeof UpdateNotesViewPreferencesRequestSchema>;

/** A person's own order of one Project's Notes. Personal only; it changes nothing for anyone else. */
export const UpdateNotesOrderRequestSchema = z.object({
  noteIds: z.array(z.string().uuid()).max(5000)
});
export type UpdateNotesOrderRequest = z.infer<typeof UpdateNotesOrderRequestSchema>;

// Phase 09 â€” Project Documents personal Sort & folder expansion preferences
export const UpdateProjectDocumentsPreferencesRequestSchema = z.object({
  sortBy: z.enum(['name_asc', 'name_za', 'last_modified_desc']).optional(),
  expandedFolderKeys: z.array(z.string().max(500)).max(2000).optional()
});
export type UpdateProjectDocumentsPreferencesRequest = z.infer<
  typeof UpdateProjectDocumentsPreferencesRequestSchema
>;

// Phase 10 â€” Organisation Library & Project Library personal view preferences & copy-first metadata
export const UpdateLibraryPreferencesRequestSchema = z.object({
  layout: z.enum(['list', 'gallery']).optional(),
  sortBy: z.enum(['name_asc', 'name_za', 'date_modified', 'file_type']).optional(),
  showDescriptions: z.boolean().optional(),
  expandedFolderKeys: z.array(z.string().max(500)).max(2000).optional()
});
export type UpdateLibraryPreferencesRequest = z.infer<typeof UpdateLibraryPreferencesRequestSchema>;

export const CopyLibraryToProjectRequestSchema = z.object({
  sourceInclusionId: z.string().uuid(),
  destinationProjectId: z.string().uuid(),
  destinationSectionScope: z.enum(['project_library', 'work_space']),
  destinationConnectionId: z.string().uuid(),
  newPhysicalIdentityId: z.string().uuid(),
  displayName: z.string().trim().min(1).max(260),
  relativePath: z.string().max(1024).default(''),
  parentRelativePath: z.string().max(1024).default('')
});
export type CopyLibraryToProjectRequest = z.infer<typeof CopyLibraryToProjectRequestSchema>;

// Phase 11 â€” Organisation Contacts & Project Contacts
export const CreateCompanyContactRequestSchema = z.object({
  name: z.string().trim().min(1, 'Company Name is required').max(200),
  description: z.string().max(4000).default(''),
  website: z.string().max(400).default(''),
  generalEmail: z.string().max(320).default(''),
  phone: z.string().max(80).default(''),
  address: z.string().max(1000).default(''),
  addToProject: z
    .object({
      projectId: z.string().uuid(),
      projectRole: z.string().max(160).default('')
    })
    .optional()
});
export type CreateCompanyContactRequest = z.infer<typeof CreateCompanyContactRequestSchema>;

export const UpdateCompanyContactRequestSchema = z.object({
  name: z.string().trim().min(1, 'Company Name is required').max(200).optional(),
  description: z.string().max(4000).optional(),
  website: z.string().max(400).optional(),
  generalEmail: z.string().max(320).optional(),
  phone: z.string().max(80).optional(),
  address: z.string().max(1000).optional(),
  expectedRevision: z.number().int().positive()
});
export type UpdateCompanyContactRequest = z.infer<typeof UpdateCompanyContactRequestSchema>;

export const CreatePersonContactRequestSchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(200),
  designation: z.string().max(160).default(''),
  companyId: z.string().uuid().nullable().optional(),
  provisionalCompany: z
    .object({
      name: z.string().trim().min(1, 'Company Name is required').max(200),
      description: z.string().max(4000).default(''),
      website: z.string().max(400).default(''),
      generalEmail: z.string().max(320).default(''),
      phone: z.string().max(80).default(''),
      address: z.string().max(1000).default('')
    })
    .optional(),
  emails: z.array(z.string().trim().max(320)).max(20).default([]),
  phones: z.array(z.string().trim().max(80)).max(20).default([]),
  addToProject: z
    .object({
      projectId: z.string().uuid(),
      projectRole: z.string().max(160).default('')
    })
    .optional()
});
export type CreatePersonContactRequest = z.infer<typeof CreatePersonContactRequestSchema>;

export const UpdatePersonContactRequestSchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(200).optional(),
  designation: z.string().max(160).optional(),
  companyId: z.string().uuid().nullable().optional(),
  emails: z.array(z.string().trim().max(320)).max(20).optional(),
  phones: z.array(z.string().trim().max(80)).max(20).optional(),
  expectedRevision: z.number().int().positive()
});
export type UpdatePersonContactRequest = z.infer<typeof UpdatePersonContactRequestSchema>;

export const AddProjectContactRequestSchema = z.object({
  contactKind: z.enum(['person', 'company']),
  contactId: z.string().uuid(),
  projectRole: z.string().max(160).default('')
});
export type AddProjectContactRequest = z.infer<typeof AddProjectContactRequestSchema>;

export const UpdateProjectContactRoleRequestSchema = z.object({
  projectRole: z.string().max(160)
});
export type UpdateProjectContactRoleRequest = z.infer<typeof UpdateProjectContactRoleRequestSchema>;

export const FlagDuplicateContactRequestSchema = z.object({
  contactKind: z.enum(['person', 'company']),
  primaryContactId: z.string().uuid(),
  duplicateContactId: z.string().uuid(),
  reason: z.string().max(500).default('')
});
export type FlagDuplicateContactRequest = z.infer<typeof FlagDuplicateContactRequestSchema>;

export const MergeContactsRequestSchema = z.object({
  contactKind: z.enum(['person', 'company']),
  primaryContactId: z.string().uuid(),
  duplicateContactId: z.string().uuid(),
  /** Optional explicit role reconciliation when both Contacts occur in the same Project: { [projectId]: resolvedRole } */
  resolvedProjectRoles: z.record(z.string().max(160)).default({}),
  /** Optional explicit field overrides for conflicting ordinary fields */
  resolvedFields: z.record(z.unknown()).default({})
});
export type MergeContactsRequest = z.infer<typeof MergeContactsRequestSchema>;

// ============================================================================
// Phase 12 â€” Tasks (Single Task Identity, Comments, Following, Reminders, Prefs)
// ============================================================================

export const TaskStatusSchema = z.enum(['open', 'in_progress', 'completed', 'cancelled']);
/** Clients built before Phase 12 may still send the retired values; they map onto the accepted four. */
export const TaskPrioritySchema = z.preprocess(
  (value) => (value === 'normal' ? 'none' : value === 'urgent' ? 'high' : value),
  z.enum(['none', 'low', 'medium', 'high'])
);

export const CreateWorkTaskRequestSchema = z.object({
  idempotencyKey: z.string().trim().min(1).max(120).optional(),
  title: z.string().trim().min(1, 'Title is required').max(300),
  status: TaskStatusSchema.default('open'),
  priority: TaskPrioritySchema.default('none'),
  projectId: z.string().uuid().nullable().optional(),
  assigneeMembershipIds: z.array(z.string().uuid()).max(50).default([]),
  assigneeTeamIds: z.array(z.string().uuid()).max(20).default([]),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  description: z.string().max(10000).default('')
});
export type CreateWorkTaskRequest = z.infer<typeof CreateWorkTaskRequestSchema>;

export const UpdateTaskRequestSchema = z.object({
  title: z.string().trim().min(1, 'Title is required').max(300).optional(),
  status: TaskStatusSchema.optional(),
  priority: TaskPrioritySchema.optional(),
  projectId: z.string().uuid().nullable().optional(),
  assigneeMembershipIds: z.array(z.string().uuid()).max(50).optional(),
  assigneeTeamIds: z.array(z.string().uuid()).max(20).optional(),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  description: z.string().max(10000).optional(),
  expectedRevision: z.number().int().positive(),
  /** Lets unrelated concurrent field edits merge; Project and Assignee changes still need the exact revision. */
  baseFieldRevisions: z.record(z.number().int().positive()).optional()
});
export type UpdateTaskRequest = z.infer<typeof UpdateTaskRequestSchema>;

/** Several Tasks changed in one action. Undo sends each Task's earlier values the same way. */
export const BulkUpdateTasksRequestSchema = z.object({
  changes: z.array(
    UpdateTaskRequestSchema.pick({
      status: true, priority: true, dueDate: true, assigneeMembershipIds: true, assigneeTeamIds: true, expectedRevision: true, baseFieldRevisions: true
    }).extend({ taskId: z.string().uuid() })
  ).min(1).max(100)
    .refine((changes) => new Set(changes.map((c) => c.taskId)).size === changes.length, 'Each Task can appear once')
});
export type BulkUpdateTasksRequest = z.infer<typeof BulkUpdateTasksRequestSchema>;

/** Fields an offline Task edit may carry through sync; Project and Assignee changes need live authority. */
export const SyncTaskPatchSchema = UpdateTaskRequestSchema.pick({
  title: true,
  status: true,
  priority: true,
  startDate: true,
  dueDate: true,
  description: true
});

export const CreateTaskCommentRequestSchema = z.object({
  idempotencyKey: z.string().uuid().optional(),
  body: z.string().trim().min(1, 'Comment cannot be empty').max(5000),
  parentCommentId: z.string().uuid().nullable().optional(),
  mentionMembershipIds: z.array(z.string().uuid()).max(30).default([]),
  mentionTeamIds: z.array(z.string().uuid()).max(15).default([])
});
export type CreateTaskCommentRequest = z.infer<typeof CreateTaskCommentRequestSchema>;

export const UpdateTaskCommentRequestSchema = z.object({
  body: z.string().trim().min(1, 'Comment cannot be empty').max(5000)
});
export type UpdateTaskCommentRequest = z.infer<typeof UpdateTaskCommentRequestSchema>;

export const ToggleTaskFollowRequestSchema = z.object({
  isFollowing: z.boolean()
});
export type ToggleTaskFollowRequest = z.infer<typeof ToggleTaskFollowRequestSchema>;

export const CreateTaskReminderRequestSchema = z.object({
  reminderKind: z.enum(['fixed', 'relative']),
  remindAt: z.string().datetime().optional(),
  relativeField: z.enum(['start_date', 'due_date']).optional(),
  relativeOffsetDays: z.number().int().min(-365).max(365).optional(),
  /** Task dates have no clock time, so a relative reminder always states one, with its zone. */
  wallTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).optional(),
  timeZone: z.string().min(1).max(80).optional(),
  /** Whom to remind: people who can open the record already. Left out, the person who asks. */
  forMembershipIds: z.array(z.union([z.literal('me'), z.string().uuid()])).min(1).max(30).optional()
});
export type CreateTaskReminderRequest = z.infer<typeof CreateTaskReminderRequestSchema>;

export const RequestTaskReassignmentSchema = z.object({
  note: z.string().trim().max(1000).default('')
});
export type RequestTaskReassignmentRequest = z.infer<typeof RequestTaskReassignmentSchema>;

export const UpdateTaskViewPreferencesSchema = z.object({
  scope: z.enum(['my_work', 'project']),
  groupBy: z.enum(['due', 'status', 'project', 'assignee', 'priority', 'none']).optional(),
  sortBy: z.enum(['due_date', 'priority', 'updated_at', 'title']).optional(),
  showCompleted: z.boolean().optional(),
  visibleColumns: z
    .object({
      status: z.boolean(),
      project: z.boolean(),
      assignee: z.boolean(),
      due: z.boolean(),
      priority: z.boolean()
    })
    .optional(),
  filters: z
    .object({
      assigneeIds: z.array(z.string().max(80)).max(50),
      projectIds: z.array(z.string().max(80)).max(50),
      priorities: z.array(z.enum(['none', 'low', 'medium', 'high'])),
      due: z.enum(['all', 'overdue', 'due_today', 'due_this_week', 'upcoming', 'no_due']),
      statuses: z.array(TaskStatusSchema)
    })
    .optional()
});
export type UpdateTaskViewPreferencesRequest = z.infer<typeof UpdateTaskViewPreferencesSchema>;

// ============================================================================
// Phase 13 â€” Schedule, Calendar, Events & Invitation Infrastructure
// ============================================================================

export const RecurrenceRuleSchema = z.object({
  frequency: z.enum(['never', 'daily', 'weekly', 'monthly', 'yearly', 'custom']),
  interval: z.number().int().min(1).max(365).default(1),
  byWeekday: z.array(z.number().int().min(0).max(6)).max(7).optional(),
  endKind: z.enum(['never', 'until', 'count']).default('never'),
  untilDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  count: z.number().int().min(1).max(500).nullable().optional()
});

export const ScheduleParticipantInputSchema = z.object({
  kind: z.enum(['member', 'team', 'external']),
  membershipId: z.string().uuid().optional(),
  teamId: z.string().uuid().optional(),
  contactPersonId: z.string().uuid().nullable().optional(),
  email: z.string().trim().email().max(320).optional(),
  displayName: z.string().trim().max(200).optional(),
  role: z.enum(['required', 'optional']).default('required')
});

export const CreateScheduleItemRequestSchema = z.object({
  itemKind: z.enum(['event', 'meeting']).default('event'),
  title: z.string().trim().min(1, 'Title is required').max(300),
  startsAt: z.string().datetime(),
  endsAt: z.string().datetime(),
  isAllDay: z.boolean().default(false),
  allDayStartDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  allDayEndDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  timezone: z.string().trim().min(1).max(100).default('UTC'),
  description: z.string().max(10000).default(''),
  location: z.string().max(500).default(''),
  linkUrl: z.string().max(2000).default(''),
  projectId: z.string().uuid().nullable().optional(),
  isOrgWide: z.boolean().default(false),
  recurrenceRule: RecurrenceRuleSchema.nullable().optional(),
  participants: z.array(ScheduleParticipantInputSchema).max(100).default([])
});
export type CreateScheduleItemRequest = z.infer<typeof CreateScheduleItemRequestSchema>;

export const UpdateScheduleItemRequestSchema = z.object({
  title: z.string().trim().min(1).max(300).optional(),
  startsAt: z.string().datetime().optional(),
  endsAt: z.string().datetime().optional(),
  isAllDay: z.boolean().optional(),
  allDayStartDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  allDayEndDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  timezone: z.string().trim().min(1).max(100).optional(),
  description: z.string().max(10000).optional(),
  location: z.string().max(500).optional(),
  linkUrl: z.string().max(2000).optional(),
  projectId: z.string().uuid().nullable().optional(),
  recurrenceRule: RecurrenceRuleSchema.nullable().optional(),
  participants: z.array(ScheduleParticipantInputSchema).max(100).optional(),
  /** One occurrence unless the person chose more, so a missing choice can never change a whole series. */
  recurrenceScope: z.enum(['this', 'this_and_future', 'entire_series']).default('this'),
  occurrenceDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  expectedRevision: z.number().int().positive()
});
export type UpdateScheduleItemRequest = z.infer<typeof UpdateScheduleItemRequestSchema>;

/** Which occurrences of a repeating item an action covers. Items that do not repeat ignore it. */
const RecurrenceScopeSchema = z.enum(['this', 'this_and_future', 'entire_series']);
export const ScheduleScopeRequestSchema = z.object({ recurrenceScope: RecurrenceScopeSchema.optional() });
export type ScheduleScopeRequest = z.infer<typeof ScheduleScopeRequestSchema>;

export const ScheduleConflictsRequestSchema = z.object({
  membershipIds: z.array(z.string().uuid()).max(100),
  startsAt: z.string().datetime(),
  endsAt: z.string().datetime(),
  excludeItemId: z.string().uuid().optional()
});
export type ScheduleConflictsRequest = z.infer<typeof ScheduleConflictsRequestSchema>;

export const SendScheduleInvitationsRequestSchema = z.object({
  operationId: z.string().trim().min(1).max(120).optional(),
  recurrenceScope: RecurrenceScopeSchema.optional()
});
export type SendScheduleInvitationsRequest = z.infer<typeof SendScheduleInvitationsRequestSchema>;

export const UpdateScheduleRsvpRequestSchema = z.object({
  rsvpStatus: z.enum(['accepted', 'tentative', 'declined', 'no_response']),
  recurrenceScope: RecurrenceScopeSchema.optional()
});
export type UpdateScheduleRsvpRequest = z.infer<typeof UpdateScheduleRsvpRequestSchema>;

export const ExternalScheduleRsvpRequestSchema = z.object({
  token: z.string().trim().min(16).max(256),
  rsvpStatus: z.enum(['accepted', 'tentative', 'declined'])
});
export type ExternalScheduleRsvpRequest = z.infer<typeof ExternalScheduleRsvpRequestSchema>;

export const CreateScheduleReminderRequestSchema = z.object({
  reminderKind: z.enum(['fixed', 'relative']),
  remindAt: z.string().datetime().optional(),
  relativeOffsetMinutes: z.number().int().min(-43200).max(43200).optional(),
  /** Whom to remind: people who can open the record already. Left out, the person who asks. */
  forMembershipIds: z.array(z.union([z.literal('me'), z.string().uuid()])).min(1).max(30).optional()
});
export type CreateScheduleReminderRequest = z.infer<typeof CreateScheduleReminderRequestSchema>;

export const UpdateScheduleViewPreferencesSchema = z.object({
  scope: z.enum(['my_work', 'project']),
  calendarView: z.enum(['month', 'week', 'agenda']).optional(),
  showCancelled: z.boolean().optional(),
  hideDeclined: z.boolean().optional()
});
export type UpdateScheduleViewPreferencesRequest = z.infer<typeof UpdateScheduleViewPreferencesSchema>;

// ============================================================================
// Phase 14 â€” Meetings, Agenda, Minutes & Related Tasks
// ============================================================================

export const UpdateMeetingContentRequestSchema = z.object({
  docKind: z.enum(['agenda', 'minutes']),
  contentHtml: z.string().max(250_000),
  expectedRevision: z.number().int().positive(),
  mentionMembershipIds: z.array(z.string().uuid()).max(30).default([])
});
export type UpdateMeetingContentRequest = z.infer<typeof UpdateMeetingContentRequestSchema>;

export const LinkMeetingTaskRequestSchema = z.object({
  taskId: z.string().uuid()
});
export type LinkMeetingTaskRequest = z.infer<typeof LinkMeetingTaskRequestSchema>;

export const AddMeetingRelatedItemRequestSchema = z.object({
  targetKind: z.enum([
    'work_space_file',
    'project_library_item',
    'organisation_library_item',
    'project_document',
    'schedule_event'
  ]),
  targetId: z.string().uuid()
});
export type AddMeetingRelatedItemRequest = z.infer<typeof AddMeetingRelatedItemRequestSchema>;

export const AddMeetingAttachmentRequestSchema = z.object({
  /** A file already registered in a Project or the Library. A name on its own is not a file. */
  inclusionId: z.string().uuid()
});
export type AddMeetingAttachmentRequest = z.infer<typeof AddMeetingAttachmentRequestSchema>;

// ============================================================================
// Phase 15 — Reminders, Recurrence & Time-Triggered Attention
// ============================================================================

export const CreateReminderRequestSchema = z.object({
  description: z.string().trim().min(1, 'Description is required').max(500),
  sourceKind: z.enum(['standalone', 'task', 'event', 'meeting', 'project']).default('standalone'),
  sourceId: z.string().uuid().nullable().optional(),
  projectId: z.string().uuid().nullable().optional(),
  timingKind: z.enum(['fixed', 'relative']).default('fixed'),
  localDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  localTime: z.string().regex(/^\d{2}:\d{2}$/),
  timezone: z.string().trim().min(1).max(100),
  dstResolution: z.enum(['shift_forward', 'earlier', 'later']).default('shift_forward'),
  relativeField: z.enum(['start_date', 'due_date', 'starts_at']).nullable().optional(),
  relativeOffsetMinutes: z.number().int().min(-43200).max(43200).nullable().optional(),
  recurrenceRule: RecurrenceRuleSchema.nullable().optional(),
  recipientMembershipIds: z.array(z.string().uuid()).max(50).optional(),
  recipientTeamIds: z.array(z.string().uuid()).max(20).optional()
});
export type CreateReminderRequest = z.infer<typeof CreateReminderRequestSchema>;

export const UpdateReminderRequestSchema = z.object({
  description: z.string().trim().min(1).max(500).optional(),
  localDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  localTime: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  timezone: z.string().trim().min(1).max(100).optional(),
  dstResolution: z.enum(['shift_forward', 'earlier', 'later']).optional(),
  recurrenceRule: RecurrenceRuleSchema.nullable().optional(),
  recipientMembershipIds: z.array(z.string().uuid()).max(50).optional(),
  recipientTeamIds: z.array(z.string().uuid()).max(20).optional(),
  expectedRevision: z.number().int().positive()
});
export type UpdateReminderRequest = z.infer<typeof UpdateReminderRequestSchema>;

export const ConfirmAskReminderRequestSchema = CreateReminderRequestSchema.extend({
  confirmed: z.boolean()
});
export type ConfirmAskReminderRequest = z.infer<typeof ConfirmAskReminderRequestSchema>;

// ============================================================================
// Phase 16 — Personal Boards & Pinned
// ============================================================================

export const CreatePersonalBoardRequestSchema = z.object({
  name: z.string().trim().min(1, 'Board name is required').max(200),
  description: z.string().max(2000).default(''),
  layout: z.enum(['stacked', 'grid']).default('stacked')
});
export type CreatePersonalBoardRequest = z.infer<typeof CreatePersonalBoardRequestSchema>;

export const UpdatePersonalBoardRequestSchema = z.object({
  name: z.string().trim().min(1).max(200).optional(),
  description: z.string().max(2000).optional(),
  layout: z.enum(['stacked', 'grid']).optional(),
  expectedRevision: z.number().int().positive()
});
export type UpdatePersonalBoardRequest = z.infer<typeof UpdatePersonalBoardRequestSchema>;

export const CreateBoardSectionRequestSchema = z.object({
  name: z.string().trim().min(1, 'Section name is required').max(160)
});
export type CreateBoardSectionRequest = z.infer<typeof CreateBoardSectionRequestSchema>;

export const UpdateBoardSectionRequestSchema = z.object({
  name: z.string().trim().min(1).max(160).optional(),
  isCollapsed: z.boolean().optional(),
  sortOrder: z.number().int().min(0).optional()
});
export type UpdateBoardSectionRequest = z.infer<typeof UpdateBoardSectionRequestSchema>;

export const AddBoardPlacementRequestSchema = z.object({
  sectionId: z.string().uuid().nullable().default(null),
  targetKind: z.enum([
    'project',
    'work_space_file',
    'work_space_folder',
    'project_document',
    'project_note',
    'task',
    'schedule_event',
    'meeting',
    'project_library_item',
    'organisation_library_item',
    'member',
    'team',
    'contact_person',
    'contact_company'
  ]),
  targetId: z.string().uuid(),
  projectId: z.string().uuid().nullable().optional(),
  labelSnapshot: z.string().trim().min(1).max(300)
});
export type AddBoardPlacementRequest = z.infer<typeof AddBoardPlacementRequestSchema>;

export const MoveBoardPlacementRequestSchema = z.object({
  targetSectionId: z.string().uuid().nullable(),
  sortOrder: z.number().int().min(0).default(0)
});
export type MoveBoardPlacementRequest = z.infer<typeof MoveBoardPlacementRequestSchema>;

export const CreatePersonalPinRequestSchema = z.object({
  targetKind: z.enum([
    'project',
    'work_space_file',
    'work_space_folder',
    'project_library_item',
    'organisation_library_item',
    'project_document',
    'project_note',
    'task',
    'board',
    'meeting'
  ]),
  targetId: z.string().uuid(),
  projectId: z.string().uuid().nullable().optional(),
  labelSnapshot: z.string().trim().min(1).max(300),
  /** The desktop app lists this file from the person's own computer, and the server holds no registration of it. */
  onDevice: z.boolean().optional()
});
export type CreatePersonalPinRequest = z.infer<typeof CreatePersonalPinRequestSchema>;

export const ReorderPersonalPinsRequestSchema = z.object({
  pinIds: z.array(z.string().uuid())
});
export type ReorderPersonalPinsRequest = z.infer<typeof ReorderPersonalPinsRequestSchema>;

// ============================================================================
// Visual Boards (Milanote-style Infinite Canvas) Contracts
// ============================================================================

export const BoardCanvasItemKindSchema = z.enum([
  'note',
  'sticky_note',
  'text',
  'link',
  'todo_list',
  'nested_board',
  'board_shortcut',
  'column',
  'image',
  'file_ref',
  'folder_ref',
  'shape',
  'drawing',
  'swatch',
  'table',
  'document',
  'video',
  'audio',
  'map',
  'comment_pin',
  'cwos_record',
  'divider'
]);

export const CreateCanvasItemRequestSchema = z.object({
  kind: BoardCanvasItemKindSchema,
  x: z.number().default(120),
  y: z.number().default(120),
  width: z.number().min(80).max(4000).default(260),
  height: z.number().min(40).max(4000).nullable().optional(),
  zIndex: z.number().int().optional(),
  rotation: z.number().optional().default(0),
  locked: z.boolean().optional().default(false),
  groupId: z.string().uuid().nullable().optional(),
  parentColumnId: z.string().uuid().nullable().optional(),
  columnSortOrder: z.number().int().min(0).optional().default(0),
  inUnsorted: z.boolean().optional().default(false),
  syncedNoteGroupId: z.string().uuid().nullable().optional(),
  linkedBoardId: z.string().uuid().nullable().optional(),
  sourceTargetKind: z.string().max(80).nullable().optional(),
  sourceTargetId: z.string().uuid().nullable().optional(),
  sourceProjectId: z.string().uuid().nullable().optional(),
  payload: z.record(z.unknown()).default({})
});
export type CreateCanvasItemRequest = z.infer<typeof CreateCanvasItemRequestSchema>;

export const UpdateCanvasItemRequestSchema = z.object({
  x: z.number().optional(),
  y: z.number().optional(),
  width: z.number().min(80).max(4000).optional(),
  height: z.number().min(40).max(4000).nullable().optional(),
  zIndex: z.number().int().optional(),
  rotation: z.number().optional(),
  locked: z.boolean().optional(),
  groupId: z.string().uuid().nullable().optional(),
  parentColumnId: z.string().uuid().nullable().optional(),
  columnSortOrder: z.number().int().min(0).optional(),
  inUnsorted: z.boolean().optional(),
  syncedNoteGroupId: z.string().uuid().nullable().optional(),
  payload: z.record(z.unknown()).optional(),
  expectedRevision: z.number().int().positive().optional()
});
export type UpdateCanvasItemRequest = z.infer<typeof UpdateCanvasItemRequestSchema>;

export const BatchUpdateCanvasItemsRequestSchema = z.object({
  updates: z.array(
    z.object({
      id: z.string().uuid(),
      x: z.number().optional(),
      y: z.number().optional(),
      width: z.number().min(80).max(4000).optional(),
      height: z.number().min(40).max(4000).nullable().optional(),
      zIndex: z.number().int().optional(),
      locked: z.boolean().optional(),
      groupId: z.string().uuid().nullable().optional(),
      parentColumnId: z.string().uuid().nullable().optional(),
      columnSortOrder: z.number().int().min(0).optional(),
      inUnsorted: z.boolean().optional()
    })
  )
});
export type BatchUpdateCanvasItemsRequest = z.infer<typeof BatchUpdateCanvasItemsRequestSchema>;

export const CreateBoardConnectorRequestSchema = z.object({
  sourceItemId: z.string().uuid().nullable().optional(),
  targetItemId: z.string().uuid().nullable().optional(),
  sourceAnchor: z.string().max(32).optional().default('auto'),
  targetAnchor: z.string().max(32).optional().default('auto'),
  x1: z.number().default(0),
  y1: z.number().default(0),
  x2: z.number().default(180),
  y2: z.number().default(80),
  curveType: z.enum(['straight', 'curved', 'elbow']).optional().default('curved'),
  strokeColor: z.string().max(32).optional().default('#182137'),
  strokeWidth: z.number().min(1).max(12).optional().default(2),
  lineStyle: z.enum(['solid', 'dashed', 'dotted']).optional().default('solid'),
  startHead: z.enum(['none', 'arrow', 'dot']).optional().default('none'),
  endHead: z.enum(['none', 'arrow', 'dot']).optional().default('arrow'),
  label: z.string().max(120).optional().default('')
});
export type CreateBoardConnectorRequest = z.infer<typeof CreateBoardConnectorRequestSchema>;

export const UpdateBoardConnectorRequestSchema = CreateBoardConnectorRequestSchema.partial();
export type UpdateBoardConnectorRequest = z.infer<typeof UpdateBoardConnectorRequestSchema>;

export const UpsertBoardShareRequestSchema = z.object({
  accountId: z.string().uuid(),
  accessLevel: z.enum(['view', 'comment', 'edit'])
});
export type UpsertBoardShareRequest = z.infer<typeof UpsertBoardShareRequestSchema>;

export const CreateBoardCommentRequestSchema = z.object({
  itemId: z.string().uuid().nullable().optional(),
  parentCommentId: z.string().uuid().nullable().optional(),
  body: z.string().trim().min(1).max(4000)
});
export type CreateBoardCommentRequest = z.infer<typeof CreateBoardCommentRequestSchema>;

export const ToggleBoardCommentReactionRequestSchema = z.object({
  emoji: z.string().trim().min(1).max(16)
});
export type ToggleBoardCommentReactionRequest = z.infer<typeof ToggleBoardCommentReactionRequestSchema>;

export const InstantiateBoardTemplateRequestSchema = z.object({
  templateId: z.string().min(1).max(120),
  name: z.string().trim().min(1).max(160).optional(),
  parentBoardId: z.string().uuid().nullable().optional()
});
export type InstantiateBoardTemplateRequest = z.infer<typeof InstantiateBoardTemplateRequestSchema>;

export const SaveBoardAsTemplateRequestSchema = z.object({
  name: z.string().trim().min(1).max(160),
  category: z.string().trim().min(1).max(80).optional().default('Studio'),
  description: z.string().max(500).optional().default('')
});
export type SaveBoardAsTemplateRequest = z.infer<typeof SaveBoardAsTemplateRequestSchema>;

// ============================================================================
// Phase 18 — Organisation Settings & Ownership Governance
// ============================================================================

export const UpdateOrgGeneralSettingsSchema = z.object({
  displayName: z.string().trim().min(1, 'Organisation Name is required').max(200),
  website: z.string().trim().max(500).default(''),
  contactEmail: z.string().trim().max(320).default(''),
  phoneNumber: z.string().trim().max(80).default(''),
  address: z.string().trim().max(1000).default(''),
  logoUrl: z
    .string()
    .trim()
    .max(2_800_000)
    .refine(
      (val) =>
        val === '' ||
        /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(val) ||
        /^https?:\/\/[^\s]+$/.test(val),
      'Organisation logo must be a valid PNG, JPEG, or WebP image'
    )
    .nullable()
    .optional(),
  showOrgNameOnHome: z.boolean().optional()
});
export type UpdateOrgGeneralSettingsRequest = z.infer<typeof UpdateOrgGeneralSettingsSchema>;

export const UpdateOrgBillingDetailsSchema = z.object({
  billingName: z.string().trim().max(200).default(''),
  billingAddress: z.string().trim().max(1000).default(''),
  billingTaxId: z.string().trim().max(100).default(''),
  billingInvoiceEmail: z.string().trim().max(320).default('')
});
export type UpdateOrgBillingDetailsRequest = z.infer<typeof UpdateOrgBillingDetailsSchema>;

export const DeleteOrganisationRequestSchema = z.object({
  confirmOrganisationName: z.string().trim().min(1, 'Type the exact Organisation Name to confirm')
});
export type DeleteOrganisationRequest = z.infer<typeof DeleteOrganisationRequestSchema>;

// ============================================================================
// Phase 19 — Profile & Account Settings
// ============================================================================

export const OnboardingStateSchema = z.object({
  enabled: z.boolean(),
  guide: z.enum(['new', 'active', 'skipped', 'done']),
  step: z.number().int().min(0).max(20),
  tipsSeen: z.array(z.string().max(40)).max(40)
});
export type OnboardingStateDto = z.infer<typeof OnboardingStateSchema>;

export const UpdateAccountPreferencesSchema = z.object({
  onboarding: OnboardingStateSchema.partial().optional(),
  appearanceMode: z.enum(['light', 'dark', 'system']).optional(),
  notificationInApp: z
    .object({
      tasks: z.boolean().optional(),
      comments: z.boolean().optional(),
      mentions: z.boolean().optional(),
      schedule: z.boolean().optional(),
      reminders: z.boolean().optional()
    })
    .optional(),
  notificationEmail: z
    .object({
      tasks: z.boolean().optional(),
      comments: z.boolean().optional(),
      mentions: z.boolean().optional(),
      schedule: z.boolean().optional(),
      reminders: z.boolean().optional()
    })
    .optional()
});
export type UpdateAccountPreferencesRequest = z.infer<typeof UpdateAccountPreferencesSchema>;

export const DeletePersonalAccountSchema = z.object({
  confirmDelete: z.literal(true)
});
export type DeletePersonalAccountRequest = z.infer<typeof DeletePersonalAccountSchema>;

// Integrated Chat
const ChatIdSchema = z.string().uuid();
export const CreateChatConversationRequestSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('direct'), accountId: ChatIdSchema }),
  z.object({ kind: z.literal('group'), title: z.string().trim().min(1).max(120), accountIds: z.array(ChatIdSchema).min(1).max(249) }),
  z.object({ kind: z.literal('project'), projectId: ChatIdSchema }),
  z.object({ kind: z.literal('team'), teamId: ChatIdSchema })
]);
export type CreateChatConversationRequest = z.infer<typeof CreateChatConversationRequestSchema>;

export const SendChatMessageRequestSchema = z.object({
  id: ChatIdSchema,
  body: z.string().max(8000).default(''),
  replyToId: ChatIdSchema.nullish(),
  forwardMessageId: ChatIdSchema.nullish(),
  mentions: z.array(ChatIdSchema).max(50).default([]),
  attachmentIds: z.array(ChatIdSchema).max(10).default([]),
  references: z.array(z.object({
    kind: z.enum(['project', 'task', 'meeting', 'note', 'project_file', 'library_document']),
    id: ChatIdSchema
  })).max(10).default([])
});
export type SendChatMessageRequest = z.infer<typeof SendChatMessageRequestSchema>;

export const EditChatMessageRequestSchema = z.object({
  body: z.string().trim().min(1).max(8000),
  mentions: z.array(ChatIdSchema).max(50).default([])
});
export type EditChatMessageRequest = z.infer<typeof EditChatMessageRequestSchema>;

export const ChatReactionRequestSchema = z.object({ emoji: z.string().min(1).max(32), active: z.boolean() });
export type ChatReactionRequest = z.infer<typeof ChatReactionRequestSchema>;

export const ChatReceiptRequestSchema = z.object({
  deliveredSeq: z.number().int().nonnegative().optional(),
  readSeq: z.number().int().nonnegative().optional()
});
export type ChatReceiptRequest = z.infer<typeof ChatReceiptRequestSchema>;

export const ChatPersonalStateRequestSchema = z.object({
  muted: z.boolean().optional(), pinned: z.boolean().optional(), archived: z.boolean().optional()
});
export type ChatPersonalStateRequest = z.infer<typeof ChatPersonalStateRequestSchema>;

export const ChatGroupUpdateRequestSchema = z.object({
  title: z.string().trim().min(1).max(120).optional(),
  addAccountIds: z.array(ChatIdSchema).max(249).default([]),
  removeAccountIds: z.array(ChatIdSchema).max(249).default([])
});
export type ChatGroupUpdateRequest = z.infer<typeof ChatGroupUpdateRequestSchema>;

export const ChatSettingsRequestSchema = z.object({
  shareReadReceipts: z.boolean().optional(),
  notify: z.enum(['all', 'mentions', 'none']).optional()
});
export type ChatSettingsRequest = z.infer<typeof ChatSettingsRequestSchema>;

export const ChatOrgSettingsRequestSchema = z.object({
  uploadsEnabled: z.boolean().optional(),
  retentionDays: z.number().int().min(30).max(3650).nullable().optional()
});
export type ChatOrgSettingsRequest = z.infer<typeof ChatOrgSettingsRequestSchema>;

export const ChatSummariseRequestSchema = z.object({
  messageIds: z.array(ChatIdSchema).min(1).max(100),
  mode: z.enum(['summary', 'tasks']),
  requestId: ChatIdSchema.optional()
});
export type ChatSummariseRequest = z.infer<typeof ChatSummariseRequestSchema>;

// Personal layouts
const PanelIdsSchema = z.array(z.string().regex(/^[a-z0-9_]{1,40}$/)).max(40);
const PanelIdKeySchema = z.string().regex(/^[a-z0-9_]{1,40}$/);
export const PanelLayoutSchema = z.object({
  order: PanelIdsSchema, hidden: PanelIdsSchema, collapsed: PanelIdsSchema, half: PanelIdsSchema,
  spans: z.record(PanelIdKeySchema, z.union([z.literal(4), z.literal(6), z.literal(8), z.literal(12)])).optional()
    .refine((v) => !v || Object.keys(v).length <= 40, 'Too many panels'),
  heights: z.record(PanelIdKeySchema, z.number().int().min(120).max(1600)).optional()
    .refine((v) => !v || Object.keys(v).length <= 40, 'Too many panels')
});
