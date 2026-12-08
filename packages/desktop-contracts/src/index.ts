import { z } from 'zod';
import { SyncOperationStateSchema } from '@cwos/sync-contracts';

/**
 * Exact allowlisted Electron IPC channel constants.
 * NEVER add a generic `invoke(channel, ...)` bridge or raw path execution command.
 */
export const DESKTOP_IPC_CHANNELS = {
  SELECT_SOURCE_FOLDER: 'cwos:source:select-folder',
  CONNECT_SOURCE: 'cwos:source:connect',
  GET_SOURCE_STATUS: 'cwos:source:get-status',
  OPEN_VERIFIED_SOURCE: 'cwos:source:open-verified',
  OBSERVE_SOURCE: 'cwos:source:observe',
  PREPARE_FILE_ACTION: 'cwos:file-op:prepare',
  EXECUTE_FILE_ACTION: 'cwos:file-op:execute',
  GET_LOCAL_SYNC_STATUS: 'cwos:sync:get-status',
  GET_OFFLINE_LEASE_STATE: 'cwos:auth:get-offline-lease',
  START_DESKTOP_AUTH: 'cwos:auth:start',
  CANCEL_DESKTOP_AUTH: 'cwos:auth:cancel',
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
  RUN_SYNC_NOW: 'cwos:sync:run-now'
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

export const ConnectSourceInputSchema = z.object({
  selectionToken: SafeNonEmptyIdSchema,
  contextId: SafeNonEmptyIdSchema,
  sectionScope: z.enum([
    'work_space',
    'project_documents',
    'organisation_library',
    'project_library'
  ])
});
export type ConnectSourceInput = z.infer<typeof ConnectSourceInputSchema>;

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
  destinationConnectionId: SafeNonEmptyIdSchema,
  targetName: SafeLabelSchema.refine(
    (name) => !name.includes('/') && !name.includes('\\'),
    'Target name must not contain path separators'
  ),
  collisionPolicy: z.enum(['keep_both', 'skip', 'replace']).default('keep_both')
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

export const SaveLocalDraftAndEnqueueInputSchema = z.object({
  recordKind: z.enum(['project', 'project_note', 'project_about', 'task']),
  recordId: SafeNonEmptyIdSchema,
  orgId: SafeNonEmptyIdSchema.optional(),
  projectId: SafeNonEmptyIdSchema,
  title: z.string().trim().min(1).max(240),
  content: z.string().max(250_000).default(''),
  sectionId: SafeNonEmptyIdSchema.nullable().optional(),
  subsectionId: SafeNonEmptyIdSchema.nullable().optional(),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  priority: z.enum(['low', 'normal', 'high', 'urgent']).optional(),
  status: z.enum(['open', 'in_progress', 'completed', 'cancelled']).optional(),
  baseRevision: z.number().int().nonnegative(),
  baseFieldRevisions: z.record(z.number().int().nonnegative()).optional(),
  dependsOn: z.array(SafeNonEmptyIdSchema).default([])
});
export type SaveLocalDraftAndEnqueueInput = z.infer<typeof SaveLocalDraftAndEnqueueInputSchema>;

export interface SourceSelectionTicket {
  selectionToken: string;
  label: string;
  providerKind: 'local_fs' | 'nas_smb';
  cancelled: boolean;
}

export interface DesktopSourceStatus {
  connectionId: string;
  state: 'connected' | 'temporarily_unavailable' | 'permission_revoked' | 'disconnected';
  observedEntryCount: number;
  lastCheckedAt: string;
  diagnosticMessage?: string;
}

export interface PreparedFileActionResult {
  preparedActionId: string;
  confirmationId: string;
  operation: 'create_folder' | 'rename' | 'copy' | 'move' | 'delete_from_storage';
  collisionDetected: boolean;
  resolvedCollisionPolicy: 'keep_both' | 'skip' | 'replace';
  summary: string;
}

export interface ExecutedFileActionResult {
  preparedActionId: string;
  state: 'confirmed' | 'partial_requires_review' | 'failed_precondition';
  verifiedIdentityMatch: boolean;
  message: string;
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
  dueDate?: string | null;
  priority?: 'low' | 'normal' | 'high' | 'urgent';
  status?: 'open' | 'in_progress' | 'completed' | 'cancelled';
  fieldRevisions?: Record<string, number>;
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
  projectAccess: Array<{ projectId: string; effectiveAccess: 'view' | 'edit' | 'full'; isProvisional: boolean }>;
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
    targetKind: 'project' | 'project_note' | 'board' | 'task';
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
  provider: z.enum(['google', 'microsoft', 'email']),
  mode: z.enum(['signin', 'signup']).default('signin'),
  deepLinkPath: z
    .string()
    .max(500)
    .refine((val) => !val.includes('\0') && !val.includes('..') && val.startsWith('/'), 'Invalid deep-link path')
    .optional(),
  inviteToken: z.string().max(256).optional(),
  promptLogin: z.boolean().optional()
});
export type StartDesktopAuthInput = z.infer<typeof StartDesktopAuthInputSchema>;

export interface DesktopAuthStateSummary {
  status: 'idle' | 'awaiting_browser' | 'authenticated' | 'cancelled' | 'expired' | 'error';
  authenticated: boolean;
  accountId: string | null;
  canonicalEmail: string | null;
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
export interface CreativeWorkDesktopApi {
  selectSourceFolder(contextId: string): Promise<SourceSelectionTicket>;
  connectSource(input: ConnectSourceInput): Promise<{ connectionId: string }>;
  getSourceStatus(connectionId: string): Promise<DesktopSourceStatus>;
  openVerifiedSource(input: { sourceIdentityId: string; contextId: string }): Promise<{ opened: boolean; reason?: string }>;
  observeSource(input: { connectionId: string; checkpoint?: string }): Promise<{ jobId: string; entryCount: number; ambiguousCount: number }>;
  prepareFileAction(input: PrepareFileActionInput): Promise<PreparedFileActionResult>;
  executeFileAction(input: { preparedActionId: string; confirmationId: string }): Promise<ExecutedFileActionResult>;
  getLocalSyncStatus(): Promise<LocalSyncStatusSummary>;
  getOfflineLeaseState(): Promise<OfflineLeaseUiSummary>;
  startDesktopAuth(input: StartDesktopAuthInput): Promise<DesktopAuthStateSummary>;
  cancelDesktopAuth(): Promise<DesktopAuthStateSummary>;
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
}
