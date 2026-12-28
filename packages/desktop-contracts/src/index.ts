import { z } from 'zod';
import type { TaskSummaryRecord } from '@cwos/domain';
import { SyncOperationStateSchema } from '@cwos/sync-contracts';

/**
 * Exact allowlisted Electron IPC channel constants.
 * NEVER add a generic `invoke(channel, ...)` bridge or raw path execution command.
 */
export const DESKTOP_IPC_CHANNELS = {
  SELECT_SOURCE_FOLDER: 'cwos:source:select-folder',
  SELECT_SOURCE_FILES: 'cwos:source:select-files',
  CONNECT_SOURCE: 'cwos:source:connect',
  AUTHORIZE_CLOUD_PROVIDER: 'cwos:source:authorize-cloud',
  CONNECT_CLOUD_SOURCE: 'cwos:source:connect-cloud',
  REVOKE_CLOUD_PROVIDER: 'cwos:source:revoke-cloud',
  DISCONNECT_SOURCE: 'cwos:source:disconnect',
  RECONNECT_SOURCE: 'cwos:source:reconnect',
  FORGET_SOURCE: 'cwos:source:forget',
  REMOVE_INCLUSION: 'cwos:source:remove-inclusion',
  RESTORE_INCLUSION: 'cwos:source:restore-inclusion',
  SHARE_SOURCES: 'cwos:source:share',
  GET_WINDOWS_ACCESS: 'cwos:source:get-windows-access',
  SET_WINDOWS_ACCESS: 'cwos:source:set-windows-access',
  READ_LAST_SEEN: 'cwos:seen:read',
  SAVE_LAST_SEEN: 'cwos:seen:save',
  LIST_LAST_SEEN: 'cwos:seen:list',
  FORGET_LAST_SEEN: 'cwos:seen:forget',
  SET_SOURCE_VISIBILITY: 'cwos:source:set-visibility',
  LOCATE_SOURCE: 'cwos:source:locate',
  LIST_SOURCE_ENTRIES: 'cwos:source:list-entries',
  LIST_SOURCE_CONNECTIONS: 'cwos:source:list-connections',
  UPDATE_SOURCE_METADATA: 'cwos:source:update-metadata',
  SHOW_IN_FOLDER: 'cwos:source:show-in-folder',
  DISCARD_SOURCE_METADATA: 'cwos:source:discard-metadata',
  GET_SOURCE_STATUS: 'cwos:source:get-status',
  OPEN_VERIFIED_SOURCE: 'cwos:source:open-verified',
  READ_SOURCE_FOR_ATTACHMENT: 'cwos:source:read-for-attachment',
  PREVIEW_SOURCE: 'cwos:source:preview',
  OBSERVE_SOURCE: 'cwos:source:observe',
  PREPARE_FILE_ACTION: 'cwos:file-op:prepare',
  EXECUTE_FILE_ACTION: 'cwos:file-op:execute',
  CANCEL_FILE_ACTION: 'cwos:file-op:cancel',
  GET_PHYSICAL_OP_STATE: 'cwos:file-op:get-state',
  ADD_SOURCE_TO_PROJECT: 'cwos:source:add-to-project',
  SET_FILE_CLIPBOARD: 'cwos:file-op:set-clipboard',
  CLEAR_FILE_CLIPBOARD: 'cwos:file-op:clear-clipboard',
  GET_LOCAL_SYNC_STATUS: 'cwos:sync:get-status',
  GET_OFFLINE_LEASE_STATE: 'cwos:auth:get-offline-lease',
  START_DESKTOP_AUTH: 'cwos:auth:start',
  CANCEL_DESKTOP_AUTH: 'cwos:auth:cancel',
  PROVE_DESKTOP_IDENTITY: 'cwos:auth:prove',
  GET_DESKTOP_AUTH_STATE: 'cwos:auth:get-state',
  SIGN_OUT_DESKTOP: 'cwos:auth:sign-out',
  SAVE_LOCAL_DRAFT_AND_ENQUEUE: 'cwos:local:save-draft-and-enqueue',
  LIST_LOCAL_RECORDS: 'cwos:local:list-records',
  LOCK_LOCAL_SESSION: 'cwos:auth:lock-session',
  GET_QUARANTINED_SUMMARY: 'cwos:local:get-quarantined-summary',
  RETRY_QUARANTINED_OP: 'cwos:local:retry-quarantined-op',
  DISCARD_QUARANTINED_OP: 'cwos:local:discard-quarantined-op',
  LIST_LOCAL_CONFLICTS: 'cwos:local:list-conflicts',
  LIST_LOCAL_HIERARCHY: 'cwos:local:list-hierarchy',
  LIST_LOCAL_BOARDS_AND_PINS: 'cwos:local:list-boards-and-pins',
  RUN_SYNC_NOW: 'cwos:sync:run-now',
  GET_STORAGE_OVERVIEW: 'cwos:storage:overview',
  CHOOSE_PROJECT_FOLDER: 'cwos:storage:choose-folder',
  CONNECT_STORAGE: 'cwos:storage:connect',
  SIGN_IN_TO_CLOUD: 'cwos:storage:sign-in',
  LIST_CLOUD_FOLDERS: 'cwos:storage:cloud-folders',
  CONNECT_CLOUD_FOLDER: 'cwos:storage:connect-cloud-folder',
  RECHECK_STORAGE: 'cwos:storage:recheck',
  DISCONNECT_STORAGE: 'cwos:storage:disconnect',
  CREATE_PROJECT_IN_FOLDER: 'cwos:storage:create-project',
  OPEN_PROJECT_LOCATION: 'cwos:storage:open-project-location',
  CONSUME_PENDING_CWOS_PACKAGE: 'cwos:export:consume-pending-package'
} as const;

export type DesktopIpcChannel = (typeof DESKTOP_IPC_CHANNELS)[keyof typeof DESKTOP_IPC_CHANNELS];

const SafeNonEmptyIdSchema = z
  .string()
  .uuid()
  .refine((val) => !val.includes('..') && !val.includes('\0'), 'Invalid identifier');

const SafeLabelSchema = z
  .string()
  .trim()
  .min(1)
  .max(200)
  .refine((val) => !val.includes('\0') && !val.includes('..'), 'Unsafe characters rejected');

/** Local Disk is built into the desktop app. The others are optional connections. */
export type StorageProvider = 'local_disk' | ExternalStorageProvider;
export const ExternalStorageProviderSchema = z.enum(['nas', 'google_drive', 'onedrive', 'dropbox']);
export type ExternalStorageProvider = z.infer<typeof ExternalStorageProviderSchema>;
export type StorageLocationState = 'connected' | 'read_only' | 'unavailable';

/** A folder a person authorised on this device. `path` is for display on this device and is never sent to the server. */
export interface StorageLocationSummary {
  locationId: string;
  provider: StorageProvider;
  name: string;
  path: string;
  state: StorageLocationState;
  /** An account that was signed in here. Its folders are chosen in the app, because this computer has no copy of them. */
  account?: boolean;
}

/** One folder of a cloud account. An empty id is the top. */
export interface CloudFolder { id: string; name: string }

export interface StorageOverview {
  localDisk: { state: 'connected' };
  /** Folders used for earlier Projects. Choices, not connections. */
  recentFolders: StorageLocationSummary[];
  connections: StorageLocationSummary[];
  /** Cloud storage that can be signed in to from this installation. */
  signInTo?: Array<'google_drive' | 'onedrive' | 'dropbox'>;
}

export type StorageFolderChoice = { cancelled: true } | { cancelled: false; folder: StorageLocationSummary };

export const ConnectStorageInputSchema = z.object({ provider: ExternalStorageProviderSchema });
export const SignInToCloudInputSchema = z.object({ provider: z.enum(['google_drive', 'onedrive', 'dropbox']) });
const CloudFolderIdSchema = z.string().max(500).refine((id) => !id.includes('\0') && !id.includes('..'), 'Unsafe folder');
export const ListCloudFoldersInputSchema = z.object({ locationId: SafeNonEmptyIdSchema, folderId: CloudFolderIdSchema.default('') });
export const ConnectCloudFolderInputSchema = z.object({
  locationId: SafeNonEmptyIdSchema, folderId: CloudFolderIdSchema.default(''), name: SafeLabelSchema, contextId: SafeNonEmptyIdSchema,
  sectionScope: z.enum(['work_space', 'project_documents', 'organisation_library', 'project_library', 'personal_workspace'])
});
export const StorageLocationInputSchema = z.object({ locationId: SafeNonEmptyIdSchema });

const ProjectFolderModeSchema = z.enum(['create_new', 'use_existing']);
export const ChooseProjectFolderInputSchema = z.object({
  mode: ProjectFolderModeSchema,
  /** Limits the choice to one connected network or cloud location. */
  connectionId: SafeNonEmptyIdSchema.optional()
});
export type ChooseProjectFolderInput = z.infer<typeof ChooseProjectFolderInputSchema>;

export const CreateProjectInFolderInputSchema = z.object({
  projectId: SafeNonEmptyIdSchema,
  name: z.string().trim().min(1).max(200),
  mode: ProjectFolderModeSchema,
  locationId: SafeNonEmptyIdSchema,
  sectionId: SafeNonEmptyIdSchema.nullish(),
  subsectionId: SafeNonEmptyIdSchema.nullish()
});
export type CreateProjectInFolderInput = z.infer<typeof CreateProjectInFolderInputSchema>;

export const SelectSourceFilesInputSchema = z.object({
  contextId: SafeNonEmptyIdSchema
});

export const ConnectSourceInputSchema = z.object({
  selectionToken: SafeNonEmptyIdSchema,
  contextId: SafeNonEmptyIdSchema,
  sectionScope: z.enum([
    'work_space',
    'project_documents',
    'organisation_library',
    'project_library',
    'note_attachment',
    'personal_workspace'
  ]),
  scopeOwnership: z.enum(['personal', 'organisation']).default('organisation'),
  /** The person says that this is the folder a colleague added on another computer, which the server knows by this id. */
  mapsConnectionId: SafeNonEmptyIdSchema.optional(),
  /** Only the source of a copy that is made next. It is never shared, and disconnecting it leaves no trace. */
  temporary: z.boolean().optional()
});
export type ConnectSourceInput = z.infer<typeof ConnectSourceInputSchema>;

export const AddSourceToProjectInputSchema = z.object({ inclusionId: SafeNonEmptyIdSchema, contextId: SafeNonEmptyIdSchema, projectId: SafeNonEmptyIdSchema });
export type AddSourceToProjectInput = z.infer<typeof AddSourceToProjectInputSchema>;

export const DisconnectSourceInputSchema = z.object({
  connectionId: SafeNonEmptyIdSchema,
  confirmDisconnect: z.boolean()
});

/** Without a selection it goes back to the folder it had. */
export const ReconnectSourceInputSchema = z.object({
  connectionId: SafeNonEmptyIdSchema,
  selectionToken: SafeNonEmptyIdSchema.optional()
});

export const ForgetSourceInputSchema = z.object({ connectionId: SafeNonEmptyIdSchema });

export const RemoveInclusionInputSchema = z.object({
  inclusionId: SafeNonEmptyIdSchema,
  contextId: SafeNonEmptyIdSchema
});

export const SetSourceVisibilityInputSchema = z.object({
  inclusionId: SafeNonEmptyIdSchema,
  contextId: SafeNonEmptyIdSchema,
  hiddenFromSection: z.boolean()
});

export const LocateSourceInputSchema = z.object({
  sourceIdentityId: SafeNonEmptyIdSchema,
  selectionToken: SafeNonEmptyIdSchema,
  confirmUseAsReplacement: z.boolean().default(false)
});

export const ListSourceEntriesInputSchema = z.object({
  contextId: SafeNonEmptyIdSchema,
  sectionScope: z.enum([
    'work_space',
    'project_documents',
    'organisation_library',
    'project_library',
    'note_attachment',
    'personal_workspace'
  ]),
  includeHidden: z.boolean().default(false),
  offset: z.number().int().nonnegative().default(0),
  limit: z.number().int().min(1).max(500).default(200)
});

export const DiscardSourceMetadataInputSchema = z.object({
  inclusionId: SafeNonEmptyIdSchema,
  contextId: SafeNonEmptyIdSchema
});

export const UpdateSourceMetadataInputSchema = z.object({
  inclusionId: SafeNonEmptyIdSchema,
  contextId: SafeNonEmptyIdSchema,
  description: z.string().max(4000).nullable().optional(),
  stage: z.string().max(120).nullable().optional(),
  progress: z.enum(['Not Started', 'In Progress', 'Nearly Complete', 'Complete']).nullable().optional(),
  referenceNumber: z.string().max(120).nullable().optional(),
  expectedRevision: z.number().int().nonnegative().optional(),
  baseFieldRevisions: z.record(z.number().int().nonnegative()).optional(),
  /** Set when the server accepted these values, with the revisions it gave them. */
  serverFieldRevisions: z.record(z.number().int().nonnegative()).optional()
});
export type UpdateSourceMetadataInput = z.infer<typeof UpdateSourceMetadataInputSchema>;

const SeenUrlSchema = z.string().max(2000).startsWith('/v1/');
export const ReadLastSeenInputSchema = z.object({ url: SeenUrlSchema });
export const SaveLastSeenInputSchema = z.object({ url: SeenUrlSchema, body: z.string().max(5_000_000) });
export const ForgetLastSeenInputSchema = z.object({ urls: z.array(SeenUrlSchema).max(2000) });

export const ListSourceConnectionsInputSchema = z.object({
  contextId: SafeNonEmptyIdSchema,
  sectionScope: z.enum([
    'work_space',
    'project_documents',
    'organisation_library',
    'project_library',
    'note_attachment',
    'personal_workspace'
  ])
});

export const ShowInFolderInputSchema = z.object({
  sourceIdentityId: SafeNonEmptyIdSchema,
  contextId: SafeNonEmptyIdSchema
});

export const OpenProjectLocationInputSchema = z.object({
  projectId: SafeNonEmptyIdSchema
});

export const AuthorizeCloudProviderInputSchema = z.object({
  connectionId: SafeNonEmptyIdSchema,
  providerKind: z.enum(['google_drive', 'onedrive', 'dropbox']),
  providerAccountRef: SafeLabelSchema,
  accessToken: z.string().min(8).max(4096),
  refreshToken: z.string().min(8).max(4096).optional(),
  scope: z.string().max(1000).optional(),
  expiresAt: z.string().datetime().nullable().optional()
});
export type AuthorizeCloudProviderInput = z.infer<typeof AuthorizeCloudProviderInputSchema>;

export const ConnectCloudSourceInputSchema = z.object({
  connectionId: SafeNonEmptyIdSchema,
  contextId: SafeNonEmptyIdSchema,
  providerKind: z.enum(['google_drive', 'onedrive', 'dropbox']),
  rootObjectId: SafeLabelSchema.refine(
    (v) => !v.includes('\0') && !v.includes('..'),
    'Unsafe cloud object identifier'
  ),
  displayName: SafeLabelSchema,
  providerAccountRef: SafeLabelSchema,
  sectionScope: z.enum([
    'work_space',
    'project_documents',
    'organisation_library',
    'project_library',
    'note_attachment',
    'personal_workspace'
  ]),
  scopeOwnership: z.enum(['personal', 'organisation']).default('organisation'),
  isFolderRoot: z.boolean().default(true)
});
export type ConnectCloudSourceInput = z.infer<typeof ConnectCloudSourceInputSchema>;

export const RevokeCloudProviderInputSchema = z.object({
  connectionId: SafeNonEmptyIdSchema
});

export const SetFileClipboardInputSchema = z.object({
  intent: z.enum(['cut', 'copy']),
  sourceIdentityId: SafeNonEmptyIdSchema,
  sourceConnectionId: SafeNonEmptyIdSchema,
  sourceContextId: SafeNonEmptyIdSchema
});

export const CancelFileActionInputSchema = z.object({
  preparedActionId: SafeNonEmptyIdSchema
});

export const GetPhysicalOpStateInputSchema = z.object({
  preparedActionId: SafeNonEmptyIdSchema
});

export const GetSourceStatusInputSchema = z.object({
  connectionId: SafeNonEmptyIdSchema
});

export const OpenVerifiedSourceInputSchema = z.object({
  sourceIdentityId: SafeNonEmptyIdSchema,
  contextId: SafeNonEmptyIdSchema
});

export const ObserveSourceInputSchema = z.object({
  connectionId: SafeNonEmptyIdSchema,
  checkpoint: z.string().max(128).optional()
});

export const PrepareFileActionInputSchema = z.object({
  operation: z.enum(['create_folder', 'rename', 'copy', 'move', 'delete_from_storage']),
  sourceIdentityId: SafeNonEmptyIdSchema,
  /** The Project or Workspace the file is used from. */
  sourceContextId: SafeNonEmptyIdSchema.optional(),
  destinationConnectionId: SafeNonEmptyIdSchema,
  targetName: SafeLabelSchema.refine(
    (name) => !name.includes('/') && !name.includes('\\'),
    'Target name must not contain path separators'
  ),
  collisionPolicy: z.enum(['keep_both', 'skip', 'replace']).default('keep_both'),
  confirmReplace: z.boolean().optional(),
  confirmDeleteFromStorage: z.boolean().optional(),
  crossProviderApproved: z.boolean().optional(),
  /** A folder inside the destination connection. Without it, files go to the connection's top folder. */
  destinationFolderIdentityId: SafeNonEmptyIdSchema.optional(),
  bulkApplyToAll: z.boolean().optional()
});
export type PrepareFileActionInput = z.infer<typeof PrepareFileActionInputSchema>;

export const ExecuteFileActionInputSchema = z.object({
  preparedActionId: SafeNonEmptyIdSchema,
  confirmationId: SafeNonEmptyIdSchema
});

export const QuarantineOpInputSchema = z.object({
  opId: SafeNonEmptyIdSchema
});
export type QuarantineOpInput = z.infer<typeof QuarantineOpInputSchema>;

const LocalTaskDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable();

/** The exact Task fields a device may queue offline; the server validates and authorises them again. */
export const LocalTaskPayloadSchema = z
  .object({
    title: z.string().trim().min(1).max(300).optional(),
    description: z.string().max(10_000).optional(),
    status: z.enum(['open', 'in_progress', 'completed', 'cancelled']).optional(),
    priority: z.enum(['none', 'low', 'medium', 'high']).optional(),
    startDate: LocalTaskDateSchema.optional(),
    dueDate: LocalTaskDateSchema.optional(),
    projectId: SafeNonEmptyIdSchema.nullable().optional(),
    assigneeMembershipIds: z.array(SafeNonEmptyIdSchema).max(50).optional(),
    assigneeTeamIds: z.array(SafeNonEmptyIdSchema).max(20).optional()
  })
  .strict();

export const SaveLocalDraftAndEnqueueInputSchema = z.object({
  recordKind: z.enum(['project', 'project_note', 'project_about', 'task']),
  recordId: SafeNonEmptyIdSchema,
  orgId: SafeNonEmptyIdSchema.optional(),
  projectId: SafeNonEmptyIdSchema,
  title: z.string().trim().min(1).max(300),
  content: z.string().max(250_000).default(''),
  /** Tasks: the queued change and the resulting local copy. A standalone Task uses its own id as projectId. */
  task: z
    .object({
      payload: LocalTaskPayloadSchema,
      summary: z.custom<TaskSummaryRecord>(
        (v) => typeof v === 'object' && v !== null && typeof (v as { id?: unknown }).id === 'string'
      )
    })
    .optional(),
  categoryId: SafeNonEmptyIdSchema.nullable().optional(),
  sectionId: SafeNonEmptyIdSchema.nullable().optional(),
  subsectionId: SafeNonEmptyIdSchema.nullable().optional(),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  priority: z.enum(['none', 'low', 'medium', 'high']).optional(),
  status: z.enum(['open', 'in_progress', 'completed', 'cancelled']).optional(),
  baseRevision: z.number().int().nonnegative(),
  baseFieldRevisions: z.record(z.number().int().nonnegative()).optional(),
  dependsOn: z.array(SafeNonEmptyIdSchema).default([])
});
export type SaveLocalDraftAndEnqueueInput = z.infer<typeof SaveLocalDraftAndEnqueueInputSchema>;

export interface SourceSelectionTicket {
  selectionToken: string;
  label: string;
  resolvedPath?: string;
  selectionKind?: 'folder' | 'files';
  providerKind: 'local_fs' | 'nas_smb';
  cancelled: boolean;
}

export interface MultiFileSelectionTicketResult {
  tickets: SourceSelectionTicket[];
  cancelled: boolean;
}

export interface DesktopSourceStatus {
  connectionId: string;
  state:
    | 'connected'
    | 'temporarily_unavailable'
    | 'storage_unavailable'
    | 'reauth_required'
    | 'permission_revoked'
    | 'disconnected'
    | 'physically_deleted'
    | 'identity_ambiguous'
    | 'unindexed_unsupported';
  observedEntryCount: number;
  lastCheckedAt: string;
  diagnosticMessage?: string;
}

export interface DesktopSourceEntrySummary {
  sourceIdentityId: string;
  primaryInclusionId: string;
  overlappingInclusionIds: string[];
  connectionId: string;
  connectionRootName?: string;
  displayName: string;
  relativePath: string;
  parentRelativePath?: string;
  isDirectory: boolean;
  isFolderRoot?: boolean;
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
  sizeBytes?: number;
  lastModifiedAt?: string | null;
  textIndexSupported: boolean;
  description?: string | null;
  stage?: string | null;
  progress?: 'Not Started' | 'In Progress' | 'Nearly Complete' | 'Complete' | null;
  referenceNumber?: string | null;
  detectedApplication?: string;
  storageLocationLabel?: string;
  rowRevision?: number;
  fieldRevisions?: Record<string, number>;
  /** Details changed on this computer that the server has not accepted yet, and the revisions they are based on. */
  unsentDetails?: Array<'description' | 'stage' | 'progress' | 'referenceNumber'>;
  serverFieldRevisions?: Record<string, number>;
}

export interface DesktopSourceConnectionSummary {
  connectionId: string;
  providerKind: 'local_fs' | 'nas_smb' | 'google_drive' | 'onedrive' | 'dropbox';
  displayName: string;
  sectionScope: 'work_space' | 'project_documents' | 'organisation_library' | 'project_library' | 'note_attachment' | 'personal_workspace';
  isFolderRoot: boolean;
  state: DesktopSourceStatus['state'];
  entryCount: number;
  /** What the server calls this folder or file, once it knows it. */
  serverConnectionId?: string;
  /** The server was told that it is disconnected, and not yet that it is back. */
  withdrawn?: boolean;
  /** It holds more than the app reads, so the list is not complete. */
  partlyRead?: boolean;
  /** Where the folder is on this computer. Never sent to the server. */
  storageLocationLabel?: string;
  lastCheckedAt: string;
  createdAt?: string;
  connectedAt?: string;
  diagnosticMessage?: string;
}

export interface ListSourceEntriesResult {
  entries: DesktopSourceEntrySummary[];
  totalCount: number;
  nextOffset: number | null;
}

export interface PreparedFileActionResult {
  preparedActionId: string;
  confirmationId: string;
  operation: 'create_folder' | 'rename' | 'copy' | 'move' | 'delete_from_storage';
  collisionDetected: boolean;
  resolvedCollisionPolicy: 'keep_both' | 'skip' | 'replace';
  isCrossProvider?: boolean;
  requiresDestructiveConfirm?: boolean;
  summary: string;
}

export interface ExecutedFileActionResult {
  preparedActionId: string;
  state:
    | 'confirmed'
    | 'partial_requires_review'
    | 'failed_precondition'
    | 'uncertain'
    | 'needs_reconciliation'
    | 'cancelled'
    | 'blocked';
  verifiedIdentityMatch: boolean;
  /** The new or moved file, as the lists of this computer name it. */
  destinationIdentityId?: string;
  destinationInclusionId?: string;
  reconciliationRequired?: boolean;
  usedTrash?: boolean;
  message: string;
}

export interface PhysicalOpStateSummary {
  preparedActionId: string;
  operation: 'create_folder' | 'rename' | 'copy' | 'move' | 'delete_from_storage';
  state:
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
  diagnosticMessage?: string;
  updatedAt: string;
}

export interface LocalSyncStatusSummary {
  pendingCount: number;
  sendingCount: number;
  conflictCount: number;
  quarantinedCount: number;
  lastCommittedAt: string | null;
}

export interface LocalRecordSummary {
  recordKind: 'project' | 'project_note' | 'project_about' | 'task';
  recordId: string;
  projectId: string;
  title: string;
  content: string;
  sectionId?: string | null;
  subsectionId?: string | null;
  /** Notes only. */
  categoryId?: string | null;
  dueDate?: string | null;
  priority?: 'none' | 'low' | 'medium' | 'high';
  status?: 'open' | 'in_progress' | 'completed' | 'cancelled';
  fieldRevisions?: Record<string, number>;
  lifecycle?: 'active' | 'archived' | 'trashed';
  personallyInvolved?: boolean;
  effectiveAccess?: 'view' | 'edit' | 'full';
  thumbnailUrl?: string | null;
  /** Present on Tasks: the permission-filtered copy used to show them offline. */
  summary?: TaskSummaryRecord;
  rowRevision: number;
  syncState: z.infer<typeof SyncOperationStateSchema>;
  updatedAt: string;
}

export interface LocalConflictSummary {
  conflictId: string;
  opId: string;
  recordKind: string;
  recordId: string;
  projectId: string;
  conflictKind: string;
  authoritativeRevision: number;
  authoritativeContent: Record<string, unknown>;
  localContent: Record<string, unknown>;
  conflictingFields?: string[];
  recoverableLocalRevisionId: string;
  createdAt: string;
}

export interface LocalHierarchySummary {
  sections: Array<{ id: string; name: string; sortOrder: number; rowRevision: number }>;
  subsections: Array<{ id: string; sectionId: string; name: string; sortOrder: number; rowRevision: number }>;
  projectAccess: Array<{
    projectId: string;
    effectiveAccess: 'view' | 'edit' | 'full';
    personallyInvolved?: boolean;
    isProvisional: boolean;
  }>;
}

export interface LocalBoardsAndPinsSummary {
  boards: Array<{
    id: string;
    name: string;
    description: string;
    layout: 'stacked' | 'grid';
    placements: Array<{
      id: string;
      sectionName: string;
      targetKind: 'project' | 'project_note' | 'task' | 'source_inclusion';
      targetId: string;
      projectId: string | null;
      labelSnapshot: string;
      status: 'active' | 'unavailable';
      unavailableReason: string | null;
    }>;
  }>;
  pins: Array<{
    id: string;
    targetKind: 'project' | 'project_note' | 'board' | 'task' | 'source_inclusion';
    targetId: string;
    projectId: string | null;
    labelSnapshot: string;
  }>;
}

export interface OfflineLeaseUiSummary {
  valid: boolean;
  reason: string;
  expiresAt: string | null;
  entitlementExpiresAt: string | null;
  locked: boolean;
}

export interface LocalSyncRunSummary {
  pushedCount: number;
  acceptedCount: number;
  conflictCount: number;
  pulledCount: number;
  pendingCount: number;
  nextCursor: string;
  serverTime: string | null;
}

export interface QuarantinedWorkSummary {  count: number;
  items: Array<{
    opId: string;
    recordKind: string;
    recordId: string;
    reason: string;
    quarantinedAt: string;
  }>;
}

export const StartDesktopAuthInputSchema = z.object({
  provider: z.enum(['google', 'microsoft', 'apple', 'email']),
  mode: z.enum(['signin', 'signup']).default('signin'),
  deepLinkPath: z
    .string()
    .max(500)
    .refine((val) => !val.includes('\0') && !val.includes('..') && val.startsWith('/'), 'Invalid deep-link path')
    .optional(),
  inviteToken: z.string().max(256).optional(),
  /** The version of the terms the sign-up page showed. */
  shownTermsVersion: z.string().max(64).optional(),
  promptLogin: z.boolean().optional()
});
/** Confirms the signed-in person, or adds a sign-in method, through the system browser. The session never changes. */
export const ProveDesktopIdentityInputSchema = z.object({
  provider: z.enum(['google', 'microsoft', 'apple']),
  purpose: z.enum(['reauthenticate', 'link'])
}).strict();
export type ProveDesktopIdentityInput = z.infer<typeof ProveDesktopIdentityInputSchema>;
export type ProveDesktopIdentityResult = { proven: true } | { proven: false; message: string };
export type StartDesktopAuthInput = z.infer<typeof StartDesktopAuthInputSchema>;

export interface DesktopAuthStateSummary {
  organisation?: {
    orgId: string;
    membershipId: string;
    orgName: string;
    orgLogoUrl?: string | null;
    orgLifecycle: 'active' | 'restricted' | 'pending_deletion' | 'deleted';
    role?: 'member' | 'admin' | 'owner';
    isPrimaryOwner?: boolean;
  } | null;
  status: 'idle' | 'awaiting_browser' | 'authenticated' | 'cancelled' | 'expired' | 'error';
  authenticated: boolean;
  accountId: string | null;
  canonicalEmail: string | null;
  displayName?: string | null;
  providerIdentity?: string | null;
  emailVerified: boolean;
  expiresAt: string | null;
  pendingDeepLinkPath: string | null;
  pendingInviteToken: string | null;
  errorMessage: string | null;
}

export interface DesktopOfflineAuthFallback {
  reason: string;
}

/**
 * Narrow typed API exposed to the sandboxed React renderer via Electron contextBridge.
 * Conceptually `window.creativeWorkDesktop` (Tech Spec §40.3).
 */
/** `unknown` are accounts this computer does not know, `missing` people without an account. Neither can open the folder in Windows. */
export interface WindowsAccessFolder { connectionId: string; at: string | null; unknown: string[]; missing: string[]; problem: string | null }

export interface CreativeWorkDesktopApi {
  officeConnection(input: { action: 'get' | 'local' } | { action: 'test' | 'save'; address: string }): Promise<{ address: string | null }>;
  /** A link in the browser asked for a page. Returns the way to stop listening. */
  onOpenPage?(open: (page: string) => void): () => void;
  /** Files or folders came or went without a command of this window: a folder was limited, or its place was found. */
  onFilesChanged?(changed: () => void): () => void;
  /** `locationId` starts in, and stays inside, one connected storage. */
  selectSourceFolder(contextId: string, locationId?: string): Promise<SourceSelectionTicket>;
  selectSourceFiles(contextId: string): Promise<MultiFileSelectionTicketResult>;
  /** `already` is true when this place holds the file or folder already. Nothing is registered twice. */
  connectSource(input: ConnectSourceInput): Promise<{ connectionId: string; inclusionId: string; already: boolean }>;
  /** Shows a registered file or folder in one more Project. The file itself stays where it is. */
  addToProject(input: AddSourceToProjectInput): Promise<{ status: 'added' | 'already'; connectionId: string; inclusionId: string }>;
  authorizeCloudProvider(input: AuthorizeCloudProviderInput): Promise<{ authorized: boolean; connectionId: string }>;
  connectCloudSource(input: ConnectCloudSourceInput): Promise<{ connectionId: string; inclusionId: string }>;
  revokeCloudProvider(input: { connectionId: string }): Promise<{ revoked: boolean; connectionId: string }>;
  disconnectSource(input: { connectionId: string; confirmDisconnect: boolean }): Promise<{ disconnected: boolean }>;
  /** `reconnected: false` means that the folder is not where it was, so the person has to choose it. */
  reconnectSource(input: { connectionId: string; selectionToken?: string }): Promise<{ reconnected: boolean; state: DesktopSourceStatus['state'] }>;
  /** Deletes what the app knows about a disconnected folder. The folder itself is not touched. */
  forgetSource(input: { connectionId: string }): Promise<{ forgotten: boolean }>;
  removeInclusion(input: { inclusionId: string; contextId: string }): Promise<{ removed: boolean; survivingInclusionCount: number }>;
  restoreInclusion(input: { inclusionId: string; contextId: string }): Promise<{ restored: boolean }>;
  /** Tells the server about new files now, and resolves when it has them. */
  shareSources(): Promise<{ shared: boolean }>;
  /** Folders of this computer whose permissions in Windows follow the access of the app. `supported` is false outside Windows. */
  getWindowsAccess(): Promise<{ supported: boolean; folders: WindowsAccessFolder[] }>;
  setWindowsAccess(input: { connectionId: string; on: boolean }): Promise<{ on: boolean }>;
  /** The last answer of the server for a page, kept encrypted for this account so it can be read without a connection. */
  readLastSeen(input: { url: string }): Promise<{ url: string; body: string; seenAt: string } | null>;
  saveLastSeen(input: { url: string; body: string }): Promise<{ saved: boolean }>;
  listLastSeen(): Promise<{ urls: string[] }>;
  forgetLastSeen(input: { urls: string[] }): Promise<{ forgotten: number }>;
  setSourceVisibility(input: { inclusionId: string; contextId: string; hiddenFromSection: boolean }): Promise<{ updated: boolean; hiddenFromSection: boolean }>;
  locateSource(input: { sourceIdentityId: string; selectionToken: string; confirmUseAsReplacement?: boolean }): Promise<{ resolved: boolean; identityMatch: 'certain' | 'ambiguous'; availability: DesktopSourceEntrySummary['availability'] }>;
  listSourceEntries(input: { contextId: string; sectionScope: 'note_attachment' | 'work_space' | 'project_documents' | 'organisation_library' | 'project_library' | 'personal_workspace'; includeHidden?: boolean; offset?: number; limit?: number }): Promise<ListSourceEntriesResult>;
  listSourceConnections(input: { contextId: string; sectionScope: 'note_attachment' | 'work_space' | 'project_documents' | 'organisation_library' | 'project_library' | 'personal_workspace' }): Promise<{ connections: DesktopSourceConnectionSummary[] }>;
  updateSourceMetadata(input: UpdateSourceMetadataInput): Promise<{ inclusionId: string; updated: boolean; rowRevision: number; fieldRevisions: Record<string, number> }>;
  showInFolder(input: { sourceIdentityId: string; contextId: string }): Promise<{ shown: boolean; reason?: string }>;
  discardSourceMetadata(input: { inclusionId: string; contextId: string }): Promise<{ discarded: boolean }>;
  getSourceStatus(connectionId: string): Promise<DesktopSourceStatus>;
  /** `readingCopy`: a copy that cannot be written was opened, so the studio's own file stays as it is. */
  openVerifiedSource(input: { sourceIdentityId: string; contextId: string }): Promise<{ opened: boolean; reason?: string; readingCopy?: boolean }>;
  /** Reads one file the person chose to attach, after the same checks as opening it. */
  /** A file for its preview on this device: a picture that is ready, or the bytes to draw one. Neither for a drawing without a picture. */
  previewSource(input: { sourceIdentityId: string; contextId: string }): Promise<{ name: string; bytes?: Uint8Array; picture?: string }>;
  readSourceForAttachment(input: { sourceIdentityId: string; contextId: string }): Promise<{ name: string; bytes: Uint8Array }>;
  observeSource(input: { connectionId: string; checkpoint?: string }): Promise<{ jobId: string; entryCount: number; ambiguousCount: number }>;
  prepareFileAction(input: PrepareFileActionInput): Promise<PreparedFileActionResult>;
  executeFileAction(input: { preparedActionId: string; confirmationId: string }): Promise<ExecutedFileActionResult>;
  cancelFileAction(input: { preparedActionId: string }): Promise<{ cancelled: boolean }>;
  getPhysicalOpState(input: { preparedActionId: string }): Promise<PhysicalOpStateSummary>;
  setFileClipboard(input: { intent: 'cut' | 'copy'; sourceIdentityId: string; sourceConnectionId: string; sourceContextId: string }): Promise<{ set: boolean; intent: 'cut' | 'copy' }>;
  clearFileClipboard(): Promise<{ cleared: boolean }>;
  getLocalSyncStatus(): Promise<LocalSyncStatusSummary>;
  getOfflineLeaseState(): Promise<OfflineLeaseUiSummary>;
  startDesktopAuth(input: StartDesktopAuthInput): Promise<DesktopAuthStateSummary>;
  cancelDesktopAuth(): Promise<DesktopAuthStateSummary>;
  proveDesktopIdentity(input: ProveDesktopIdentityInput): Promise<ProveDesktopIdentityResult>;
  getDesktopAuthState(): Promise<DesktopAuthStateSummary>;
  signOutDesktop(): Promise<{ signedOut: boolean; locked: boolean }>;
  saveLocalDraftAndEnqueueOp(input: SaveLocalDraftAndEnqueueInput): Promise<{ opId: string; savedLocallyAt: string }>;
  listLocalRecords(): Promise<LocalRecordSummary[]>;
  listLocalConflicts(): Promise<LocalConflictSummary[]>;
  listLocalHierarchy(): Promise<LocalHierarchySummary>;
  listLocalBoardsAndPins(): Promise<LocalBoardsAndPinsSummary>;
  syncNow(): Promise<LocalSyncRunSummary>;
  lockLocalSession(): Promise<{ locked: boolean }>;
  getQuarantinedWorkSummary(): Promise<QuarantinedWorkSummary>;
  retryQuarantinedOp(opId: string): Promise<{ requeued: boolean; opId: string }>;
  discardQuarantinedOp(opId: string): Promise<{ discarded: boolean; opId: string }>;
  getStorageOverview(): Promise<StorageOverview>;
  chooseProjectFolder(input: ChooseProjectFolderInput): Promise<StorageFolderChoice>;
  connectStorage(input: { provider: ExternalStorageProvider }): Promise<StorageFolderChoice>;
  /** Opens the provider's own sign-in page in the browser. Cancelled when the person closes it. */
  signInToCloud(input: z.infer<typeof SignInToCloudInputSchema>): Promise<StorageFolderChoice>;
  listCloudFolders(input: { locationId: string; folderId?: string }): Promise<{ folders: CloudFolder[] }>;
  connectCloudFolder(input: { locationId: string; folderId?: string; name: string; contextId: string; sectionScope: z.infer<typeof ConnectCloudFolderInputSchema>['sectionScope'] }): Promise<{ connectionId: string; already: boolean }>;
  recheckStorage(input: { locationId: string }): Promise<StorageLocationSummary>;
  disconnectStorage(input: { locationId: string }): Promise<{ disconnected: boolean }>;
  /** Makes or links the real folder, registers it and saves the Project. A failure leaves none of them behind. */
  createProjectInFolder(input: CreateProjectInFolderInput): Promise<{ projectId: string; connectionId: string; folderPath: string }>;
  /** Opens the canonical registered folder for a Project in Explorer/Finder after verifying access and path existence (§10). */
  openProjectLocation?(input: { projectId: string }): Promise<{ opened: boolean; path?: string; reason?: string }>;
  /** Reads a `.cwos` file opened via OS file association (double-click) without executing or importing it (§14.4). */
  consumePendingCwosPackage?(): Promise<{ fileName: string; packageBase64: string } | null>;
  onCwosPackageOpened?(handler: () => void): () => void;
}
