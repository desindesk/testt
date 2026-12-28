import type { TaskSummaryRecord } from '@cwos/domain';
import { z } from 'zod';

export const SYNC_OPERATION_STATES = [
  'pending_local',
  'sending',
  'server_accepted',
  'conflict',
  'held_restricted',
  'held_revoked',
  'auth_expired',
  'retryable_failure',
  'permanent_validation_failure'
] as const;

export type SyncOperationState = (typeof SYNC_OPERATION_STATES)[number];

export const SyncOperationStateSchema = z.enum(SYNC_OPERATION_STATES);

export const SYNC_RECORD_KINDS = [
  'project',
  'project_about',
  'project_note',
  'project_section',
  'project_subsection',
  'task',
  'board',
  'board_placement',
  'user_pin',
  'section_file_context'
] as const;
export type SyncRecordKind = (typeof SYNC_RECORD_KINDS)[number];
export const SyncRecordKindSchema = z.enum(SYNC_RECORD_KINDS);

export const SYNC_OPERATION_TYPES = [
  'project_create',
  'project_rename',
  'project_about_update',
  'project_about_resolve_conflict',
  'project_move_hierarchy',
  'project_section_upsert',
  'project_section_delete',
  'project_subsection_upsert',
  'project_subsection_delete',
  'project_note_create',
  'project_note_update',
  'project_note_resolve_conflict',
  'task_create',
  'task_update',
  'task_resolve_conflict',
  'board_placement_upsert',
  'board_placement_remove',
  'board_layout_update',
  'board_resolve_conflict',
  'user_pin_set',
  'user_pin_remove',
  'section_file_context_update',
  'section_file_context_resolve_conflict',
  // Explicitly recognized online-only action identifiers so admission fails closed instead of silent schema drop
  'grant_project_access',
  'revoke_project_access',
  'link_org_team',
  'unlink_org_team',
  'change_member_role',
  'add_owner',
  'transfer_primary_ownership',
  'remove_owner',
  'change_billing',
  'request_export',
  'delete_organisation'
] as const;
export type SyncOperationType = (typeof SYNC_OPERATION_TYPES)[number];
export const SyncOperationTypeSchema = z.enum(SYNC_OPERATION_TYPES);

export const SyncOperationEnvelopeSchema = z.object({
  opId: z.string().uuid(),
  deviceId: z.string().uuid(),
  actorAccountId: z.string().uuid(),
  orgId: z.string().uuid(),
  activationGeneration: z.number().int().positive(),
  recordKind: SyncRecordKindSchema,
  recordId: z.string().uuid(),
  baseRevision: z.number().int().nonnegative(),
  baseFieldRevisions: z.record(z.number().int().nonnegative()).optional(),
  operationType: SyncOperationTypeSchema,
  payload: z.record(z.unknown()),
  payloadDigest: z.string().regex(/^[0-9a-f]{64}$/),
  dependsOn: z.array(z.string().uuid()).default([]),
  schemaVersion: z.number().int().positive().default(1),
  clientCreatedAt: z.string().datetime()
});

export type SyncOperationEnvelope = z.infer<typeof SyncOperationEnvelopeSchema>;

export const SyncPushRequestSchema = z.object({
  deviceId: z.string().uuid(),
  orgId: z.string().uuid(),
  leaseId: z.string().uuid().optional(),
  operations: z.array(SyncOperationEnvelopeSchema).min(1).max(100)
});

export type SyncPushRequest = z.infer<typeof SyncPushRequestSchema>;

export const SyncConflictDetailSchema = z.object({
  conflictId: z.string().uuid(),
  recordKind: SyncRecordKindSchema,
  recordId: z.string().uuid(),
  conflictKind: z.string().optional(),
  conflictingFields: z.array(z.string()).optional(),
  authoritativeRevision: z.number().int().nonnegative(),
  authoritativeContent: z.record(z.unknown()),
  localContent: z.record(z.unknown()).optional(),
  recoverableLocalRevisionId: z.string().uuid()
});

export type SyncConflictDetail = z.infer<typeof SyncConflictDetailSchema>;

export const SyncOperationResultSchema = z.object({
  opId: z.string().uuid(),
  status: SyncOperationStateSchema,
  serverRevision: z.number().int().nonnegative().optional(),
  conflict: SyncConflictDetailSchema.optional(),
  mergedFields: z.array(z.string()).optional(),
  resolvedContent: z.record(z.unknown()).optional(),
  rejectionCode: z.string().optional(),
  rejectionReason: z.string().optional(),
  requiresQuarantine: z.boolean().default(false)
});

export type SyncOperationResult = z.infer<typeof SyncOperationResultSchema>;

export const SyncPushResponseSchema = z.object({
  results: z.array(SyncOperationResultSchema),
  serverTime: z.string().datetime(),
  authorizationEpoch: z.number().int().nonnegative(),
  nextPullHint: z.string()
});

export type SyncPushResponse = z.infer<typeof SyncPushResponseSchema>;

export const SyncDeltaEntrySchema = z.object({
  seq: z.number().int().nonnegative(),
  streamScope: z.enum(['org_shared', 'account_private']),
  recordKind: SyncRecordKindSchema,
  recordId: z.string().uuid(),
  rowRevision: z.number().int().nonnegative(),
  changeKind: z.enum(['upsert', 'tombstone', 'redaction_directive']),
  payload: z.record(z.unknown()).nullable(),
  redactionReason: z.string().optional(),
  occurredAt: z.string().datetime()
});

export type SyncDeltaEntry = z.infer<typeof SyncDeltaEntrySchema>;

export const SyncPullResponseSchema = z.object({
  orgId: z.string().uuid(),
  cursor: z.string(),
  nextCursor: z.string(),
  hasMore: z.boolean(),
  authorizationEpoch: z.number().int().nonnegative(),
  entries: z.array(SyncDeltaEntrySchema)
});

export type SyncPullResponse = z.infer<typeof SyncPullResponseSchema>;

export const SyncBootstrapResponseSchema = z.object({
  orgId: z.string().uuid(),
  cursor: z.string(),
  authorizationEpoch: z.number().int().nonnegative(),
  orgLifecycle: z.enum(['active', 'restricted', 'pending_deletion', 'deleted']),
  serverTime: z.string().datetime().optional(),
  entitlementVerifiedThrough: z.string().datetime().nullable().optional(),
  sections: z
    .array(
      z.object({
        id: z.string().uuid(),
        orgId: z.string().uuid(),
        name: z.string(),
        sortOrder: z.number().int(),
        rowRevision: z.number().int().positive()
      })
    )
    .optional(),
  subsections: z
    .array(
      z.object({
        id: z.string().uuid(),
        orgId: z.string().uuid(),
        sectionId: z.string().uuid(),
        parentSubsectionId: z.string().uuid().nullable().optional(),
        name: z.string(),
        sortOrder: z.number().int(),
        rowRevision: z.number().int().positive()
      })
    )
    .optional(),
  projects: z.array(
    z.object({
      id: z.string().uuid(),
      orgId: z.string().uuid(),
      name: z.string(),
      sectionId: z.string().uuid().nullable().optional(),
      subsectionId: z.string().uuid().nullable().optional(),
      aboutContent: z.string().optional(),
      aboutRevision: z.number().int().positive().optional(),
      hierarchyRevision: z.number().int().positive().optional(),
      lifecycle: z.enum(['active', 'archived', 'trashed']),
      trashedAt: z.string().nullable().optional(),
      thumbnailUrl: z.string().nullable().optional(),
      rowRevision: z.number().int().positive(),
      effectiveAccess: z.enum(['view', 'edit', 'full']),
      personallyInvolved: z.boolean().optional(),
      provenance: z.string().optional()
    })
  ),
  notes: z.array(
    z.object({
      id: z.string().uuid(),
      orgId: z.string().uuid(),
      projectId: z.string().uuid(),
      title: z.string(),
      content: z.string(),
      categoryId: z.string().uuid().nullable().optional(),
      categoryName: z.string().nullable().optional(),
      lifecycle: z.enum(['active', 'archived', 'trashed']),
      trashedAt: z.string().nullable().optional(),
      thumbnailUrl: z.string().nullable().optional(),
      rowRevision: z.number().int().positive(),
      contentRevisionId: z.string().uuid(),
      updatedAt: z.string().optional()
    })
  ),
  tasks: z
    .array(
      z.object({
        id: z.string().uuid(),
        orgId: z.string().uuid(),
        projectId: z.string().uuid().nullable(),
        title: z.string(),
        description: z.string(),
        status: z.enum(['open', 'in_progress', 'completed', 'cancelled']),
        startDate: z.string().nullable().optional(),
        dueDate: z.string().nullable(),
        priority: z.enum(['none', 'low', 'medium', 'high']),
        lifecycle: z.enum(['active', 'archived', 'trashed']),
        rowRevision: z.number().int().positive(),
        fieldRevisions: z.record(z.number().int().positive()),
        /** The viewer's permission-filtered TaskSummaryRecord, so cached Tasks render offline. */
        summary: z.custom<TaskSummaryRecord>((v) => typeof v === 'object' && v !== null).optional()
      })
    )
    .optional(),
  boards: z
    .array(
      z.object({
        id: z.string().uuid(),
        orgId: z.string().uuid(),
        name: z.string(),
        description: z.string(),
        layout: z.enum(['stacked', 'grid']),
        rowRevision: z.number().int().positive(),
        placements: z.array(
          z.object({
            id: z.string().uuid(),
            sectionName: z.string(),
            targetKind: z.enum(['project', 'project_note', 'task', 'source_inclusion']),
            targetId: z.string().uuid(),
            projectId: z.string().uuid().nullable(),
            labelSnapshot: z.string(),
            status: z.enum(['active', 'unavailable']),
            unavailableReason: z.string().nullable(),
            rowRevision: z.number().int().positive(),
            sortOrder: z.number().int()
          })
        )
      })
    )
    .optional(),
  pins: z
    .array(
      z.object({
        id: z.string().uuid(),
        targetKind: z.enum(['project', 'project_note', 'board', 'task', 'source_inclusion']),
        targetId: z.string().uuid(),
        projectId: z.string().uuid().nullable(),
        labelSnapshot: z.string(),
        createdAt: z.string().datetime()
      })
    )
    .optional()
});

export type SyncBootstrapResponse = z.infer<typeof SyncBootstrapResponseSchema>;

export const IssueOfflineLeaseRequestSchema = z.object({
  deviceId: z.string().uuid(),
  orgId: z.string().uuid()
});

export const OfflineLeaseDtoSchema = z.object({
  leaseId: z.string().uuid(),
  accountId: z.string().uuid(),
  orgId: z.string().uuid(),
  membershipId: z.string().uuid(),
  activationGeneration: z.number().int().positive(),
  deviceId: z.string().uuid(),
  issuedAt: z.string().datetime(),
  expiresAt: z.string().datetime(),
  entitlementExpiresAt: z.string().datetime(),
  authorizationEpoch: z.number().int().nonnegative(),
  signatureKeyId: z.string(),
  signature: z.string()
});

export type OfflineLeaseDto = z.infer<typeof OfflineLeaseDtoSchema>;

export const ResolveSyncConflictRequestSchema = z.object({
  resolution: z.enum(['keep_authoritative', 'apply_local', 'apply_merged']),
  newOpId: z.string().uuid(),
  deviceId: z.string().uuid(),
  mergedTitle: z.string().trim().min(1).max(240).optional(),
  mergedContent: z.string().max(250_000).optional(),
  mergedTaskPatch: z.record(z.unknown()).optional(),
  mergedWorkSpaceMetadataPatch: z.record(z.unknown()).optional()
});

export type ResolveSyncConflictRequest = z.infer<typeof ResolveSyncConflictRequestSchema>;
