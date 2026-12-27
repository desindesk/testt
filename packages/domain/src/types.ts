export const LIFECYCLE_CONSTANTS = {
  TRIAL_DURATION_DAYS: 30,
  NATIVE_TRASH_RETENTION_DAYS: 30,
  ORG_PENDING_DELETION_WINDOW_DAYS: 30,
  RESTRICTED_RETENTION_RECOMMENDED_DAYS: 90,
  OFFLINE_LEASE_TTL_DAYS: 14,
  EXPIRY_WARNING_CADENCE_DAYS: [14, 7, 3, 1, 0] as readonly number[],
  DASHBOARD_STAGE_PIE_MAX_BUCKETS: 6,
  DASHBOARD_UP_NEXT_LIMIT: 3,
  OVERVIEW_NOTES_PREVIEW_LIMIT: 5,
  OVERVIEW_DOCUMENTS_PREVIEW_LIMIT: 5,
  SELF_SERVICE_MAX_MEMBERS: 50,
  CONTACT_US_MEMBER_THRESHOLD: 51
} as const;

export type AccountStatus = 'active' | 'pending_deletion' | 'deleted';

export type AuthProviderKind = 'email_password' | 'google' | 'microsoft' | 'apple';

export type OrganisationRole = 'member' | 'admin' | 'owner';

export type MembershipState = 'active' | 'former';

export type OrganisationLifecycle = 'active' | 'restricted' | 'pending_deletion' | 'deleted';

export type ProjectAccessLevel = 'view' | 'edit' | 'full';

export type TeamGrantLevel = 'view' | 'edit';

export type ProjectLifecycle = 'active' | 'archived' | 'trashed';

export type RecordLifecycle = 'active' | 'archived' | 'trashed';

export type StorageProviderKind = 'local_fs' | 'nas_smb' | 'google_drive' | 'onedrive' | 'dropbox';

export type SectionScopeKind =
  | 'work_space'
  | 'project_documents'
  | 'organisation_library'
  | 'project_library'
  | 'note_attachment'
  | 'meeting_attachment'
  /** Files a person registered outside a Project. Only that account opens them. */
  | 'personal_workspace';

export type SourceConnectionState =
  | 'connected'
  | 'temporarily_unavailable'
  | 'reauth_required'
  | 'permission_revoked'
  | 'disconnected';

export type SourceAvailabilityState =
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

export type PhysicalOperationKind =
  | 'open'
  | 'create_folder'
  | 'rename'
  | 'copy'
  | 'move'
  | 'delete_from_storage';

export type PhysicalOperationState =
  | 'proposed'
  | 'precondition_checked'
  | 'approved'
  | 'executing'
  | 'verifying'
  | 'confirmed'
  | 'partial_requires_review'
  | 'uncertain'
  | 'needs_reconciliation'
  | 'blocked'
  | 'failed_precondition'
  | 'cancelled';

export type CollisionPolicy = 'keep_both' | 'skip' | 'replace';

export type WorkSpaceProgress =
  | 'Not Started'
  | 'In Progress'
  | 'Nearly Complete'
  | 'Complete';

export type PrivateRecordKind =
  | 'board'
  | 'ai_conversation'
  | 'private_standalone_task'
  | 'personal_reminder';

export type ExportScopeKind = 'project' | 'organisation' | 'personal';

export type AiConsentMode = 'metadata_only' | 'cloud_content_authorised';

export type EvidenceCoverageStatus =
  | 'complete'
  | 'partial'
  | 'unindexed'
  | 'unsupported'
  | 'unavailable';

export type BillingCycle = 'monthly' | 'annual';

export type SubscriptionStatus =
  | 'trialing'
  | 'active'
  | 'cancellation_scheduled'
  | 'restricted'
  | 'pending_deletion';

export type BillingBand =
  | 'band_1'
  | 'band_5'
  | 'band_10'
  | 'band_20'
  | 'band_21_50'
  | 'contact_us_51_plus';
