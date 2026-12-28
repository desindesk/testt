import { isClosedFile, openFiles } from '../../common/files/open-files';
import { Body, Controller, Get, HttpCode, HttpStatus, Injectable, Module, Param, Post, Query, UseGuards } from '@nestjs/common';
import crypto from 'node:crypto';
import { z } from 'zod';
import { CreateWorkTaskRequestSchema, SyncTaskPatchSchema } from '@cwos/api-contracts';
import {
  DomainError,
  SafeScalarTaskField,
  SafeWorkSpaceMetaField,
  TaskScalarState,
  WorkSpaceMetadataScalarState,
  WorkSpaceProgress,
  canPlaceOnBoardSection,
  changedTaskScalarFields,
  computeOfflineLeaseExpiryIso,
  computeProjectRestoreHierarchyTarget,
  evaluateTaskScalarFieldMerge,
  evaluateWorkSpaceMetadataFieldMerge,
  isOnlineOnlySyncOperation,
  sanitizeRichTextHtml,
  validateTaskDates
} from '@cwos/domain';
import { SqlExecutor } from '@cwos/database';
import {
  IssueOfflineLeaseRequestSchema,
  OfflineLeaseDto,
  ResolveSyncConflictRequest,
  ResolveSyncConflictRequestSchema,
  SyncBootstrapResponse,
  SyncOperationEnvelope,
  SyncOperationResult,
  SyncPullResponse,
  SyncPushRequest,
  SyncPushRequestSchema,
  SyncPushResponse,
  canonicalizeJson,
  computePayloadDigest
} from '@cwos/sync-contracts';
import {
  AuthContextGuard,
  AuthenticatedRequestContext,
  CurrentAuth
} from '../../common/auth/auth-context.guard';
import { DatabaseService } from '../../common/database/database.service';
import { ZodValidationPipe } from '../../common/validation/zod-validation.pipe';
import { AuditJobsModule, AuditJobsService } from '../audit-jobs/audit-jobs.module';
import { PolicyModule, PolicyService } from '../policy/policy.module';
import { TaskCoreModule, TaskCoreService } from '../tasks/task-core.service';

const LEASE_HMAC_KEY_ID = 'phase03-lease-hmac-v1';

const CompactLedgerRequestSchema = z.object({
  upToSeq: z.number().int().nonnegative(),
  olderThanDays: z.number().int().min(1).max(3650).default(90)
});

function getLeaseHmacSecret(): string {
  return process.env.CWOS_LEASE_HMAC_SECRET || 'cwos-dev-lease-hmac-secret-change-in-prod';
}

export function signOfflineLeaseBody(body: Omit<OfflineLeaseDto, 'signature'>): string {
  return crypto
    .createHmac('sha256', getLeaseHmacSecret())
    .update(canonicalizeJson(body))
    .digest('hex');
}

export function verifyOfflineLeaseSignature(lease: OfflineLeaseDto): boolean {
  const { signature, ...rest } = lease;
  if (!signature || lease.signatureKeyId !== LEASE_HMAC_KEY_ID) {
    return false;
  }
  const expected = signOfflineLeaseBody(rest);
  if (expected.length !== signature.length) return false;
  return crypto.timingSafeEqual(Buffer.from(expected, 'utf8'), Buffer.from(signature, 'utf8'));
}

function toIsoStringSafe(raw: string | null | undefined, fallbackMs: number): string {
  if (!raw) return new Date(fallbackMs).toISOString();
  const parsed = Date.parse(raw);
  return Number.isFinite(parsed) ? new Date(parsed).toISOString() : new Date(fallbackMs).toISOString();
}

@Injectable()
export class SyncService {
  constructor(
    private readonly db: DatabaseService,
    private readonly policy: PolicyService,
    private readonly auditJobs: AuditJobsService,
    private readonly taskCore: TaskCoreService
  ) {}

  /**
   * Technical Spec §35.2 Complete 8-Step Server Admission Algorithm:
   * 1. Authenticate bearer/session, resolve tenant, active membership & activation_generation
   * 2. Verify canonical payload digest integrity
   * 3. Enforce online-only boundary (reject role/owner/grant/billing/export mutations)
   * 4. Check idempotency ledger (same digest => stored outcome ONLY after current rights check; different digest => reject) & 90d compacted tombstone ledger
   * 5. Enforce org lifecycle (Restricted -> held_restricted, PendingDeletion/Deleted -> held_revoked)
   * 6. Verify causal dependencies (dependsOn)
   * 7. Lock aggregate & apply versioned mutation / safe scalar field merge / conflict preservation
   * 8. Atomically commit row, audit, change log, conflict record, idempotency ledger, and transactional outbox
   */
  async pushOperations(
    auth: AuthenticatedRequestContext,
    request: SyncPushRequest
  ): Promise<SyncPushResponse> {
    const actor = this.policy.toActorContext(auth);
    if (request.orgId !== actor.orgId) {
      throw new DomainError('CROSS_ORG_ISOLATION_VIOLATION', 'Organisation mismatch on sync push', {
        statusCode: 403
      });
    }

    return this.db.withTransaction(async (tx) => {
      let leaseRejectionCode: 'LEASE_STALE_GENERATION' | 'CROSS_ORG_ISOLATION_VIOLATION' | null = null;
      if (request.leaseId) {
        const leaseRes = await tx.query<{
          activation_generation: string;
          org_id: string;
          account_id: string;
        }>(
          `SELECT activation_generation::text, org_id, account_id
             FROM offline_leases
            WHERE lease_id = $1`,
          [request.leaseId]
        );
        if (leaseRes.rows.length > 0) {
          const leaseRow = leaseRes.rows[0]!;
          if (leaseRow.org_id !== actor.orgId || leaseRow.account_id !== actor.accountId) {
            leaseRejectionCode = 'CROSS_ORG_ISOLATION_VIOLATION';
          } else if (Number(leaseRow.activation_generation) !== actor.activationGeneration) {
            leaseRejectionCode = 'LEASE_STALE_GENERATION';
          }
        }
      }

      const results: SyncOperationResult[] = [];
      const inBatchOutcomes = new Map<string, SyncOperationResult>();

      for (const op of request.operations) {
        const res = await this.admitSingleOperation(
          tx,
          auth,
          request.deviceId,
          op,
          inBatchOutcomes,
          leaseRejectionCode
        );
        inBatchOutcomes.set(op.opId, res);
        results.push(res);
      }

      const maxSeqRes = await tx.query<{ max_seq: string }>(
        'SELECT COALESCE(MAX(seq), 0)::text AS max_seq FROM sync_change_log WHERE org_id = $1',
        [actor.orgId]
      );
      const nextPullHint = `seq:${maxSeqRes.rows[0]?.max_seq ?? '0'}:epoch:${auth.activeMembership!.authorizationEpoch}`;

      return {
        results,
        serverTime: new Date().toISOString(),
        authorizationEpoch: auth.activeMembership!.authorizationEpoch,
        nextPullHint
      };
    });
  }

  private async admitSingleOperation(
    tx: SqlExecutor,
    auth: AuthenticatedRequestContext,
    deviceId: string,
    op: SyncOperationEnvelope,
    inBatchOutcomes: ReadonlyMap<string, SyncOperationResult>,
    leaseRejectionCode: 'LEASE_STALE_GENERATION' | 'CROSS_ORG_ISOLATION_VIOLATION' | null = null
  ): Promise<SyncOperationResult> {
    const actor = this.policy.toActorContext(auth);

    // 1. Validate canonical payload digest integrity
    const recomputedDigest = computePayloadDigest(op.payload);
    if (recomputedDigest !== op.payloadDigest) {
      return {
        opId: op.opId,
        status: 'permanent_validation_failure',
        rejectionCode: 'PAYLOAD_DIGEST_MISMATCH',
        rejectionReason: 'Operation payload digest does not match canonical payload',
        requiresQuarantine: false
      };
    }

    // 2. Enforce Online-Only boundary (never accept offline permission/ownership/billing/export mutations)
    if (isOnlineOnlySyncOperation(op.operationType)) {
      await this.auditJobs.appendAudit(tx, {
        orgId: actor.orgId,
        actorAccountId: actor.accountId,
        targetKind: op.recordKind,
        targetId: op.recordId,
        action: 'rejected_online_only_sync_operation',
        metadata: { operationType: op.operationType, opId: op.opId }
      });
      return {
        opId: op.opId,
        status: 'permanent_validation_failure',
        rejectionCode: 'ONLINE_ONLY_OPERATION_FORBIDDEN',
        rejectionReason: `${op.operationType} requires live online authority and cannot execute via sync queue`,
        requiresQuarantine: true
      };
    }

    // 3. Check idempotency ledger BEFORE checking revision conflicts
    const existingLedger = await tx.query<{
      payload_digest: string;
      result_payload: SyncOperationResult;
    }>(
      `SELECT payload_digest, result_payload
         FROM sync_operations
        WHERE issuer_account_id = $1 AND device_id = $2 AND op_id = $3
        FOR UPDATE`,
      [actor.accountId, deviceId, op.opId]
    );

    if (existingLedger.rows.length > 0) {
      const entry = existingLedger.rows[0]!;
      if (entry.payload_digest !== op.payloadDigest) {
        return {
          opId: op.opId,
          status: 'permanent_validation_failure',
          rejectionCode: 'DUPLICATE_OP_TAMPERED',
          rejectionReason: 'op_id reused with different canonical payload',
          requiresQuarantine: true
        };
      }
      if (op.orgId !== actor.orgId || op.activationGeneration !== actor.activationGeneration) {
        return {
          opId: op.opId,
          status: 'held_revoked',
          rejectionCode: 'ACTIVATION_GENERATION_MISMATCH',
          rejectionReason: 'Prior operation belongs to a stale membership generation',
          requiresQuarantine: true
        };
      }
      // Revalidate current access rights before replaying prior acceptance!
      const replayDenied: SyncOperationResult = {
        opId: op.opId,
        status: 'held_revoked',
        rejectionCode: 'ACCESS_REVOKED_SINCE_EXECUTION',
        rejectionReason: 'Current access no longer permits returning the prior accepted result',
        requiresQuarantine: true
      };
      if (op.recordKind === 'task') {
        // Task authority may come from assignment or standalone ownership, not only from a Project.
        const visible = await this.taskCore.getVisible(tx, auth, op.recordId);
        return visible ? entry.result_payload : replayDenied;
      }
      let projectIdForReplay = this.extractTargetProjectId(op);
      if (!projectIdForReplay && op.recordKind === 'project_note') {
        const noteProjRes = await tx.query<{ project_id: string }>(
          `SELECT project_id FROM project_notes WHERE id = $1 AND org_id = $2`,
          [op.recordId, actor.orgId]
        );
        projectIdForReplay = noteProjRes.rows[0]?.project_id ?? null;
      }
      if (projectIdForReplay) {
        try {
          await this.policy.assertProjectAction(tx, auth, projectIdForReplay, 'view_project');
        } catch {
          return replayDenied;
        }
      }
      return entry.result_payload;
    }

    // Check 90d compacted tombstone ledger so expired retries cannot recreate mutations
    const compactedTombstone = await tx.query<{ op_id: string }>(
      `SELECT op_id
         FROM sync_compacted_op_tombstones
        WHERE issuer_account_id = $1 AND device_id = $2 AND op_id = $3`,
      [actor.accountId, deviceId, op.opId]
    );
    if (compactedTombstone.rows.length > 0) {
      return {
        opId: op.opId,
        status: 'permanent_validation_failure',
        rejectionCode: 'LEDGER_COMPACTED_REBOOTSTRAP_REQUIRED',
        rejectionReason: 'Operation idempotency window elapsed after compaction; rebootstrap required',
        requiresQuarantine: false
      };
    }

    // 4. Enforce tenant, actor, and activation_generation invariants (SYNC-06)
    if (op.actorAccountId !== actor.accountId || op.orgId !== actor.orgId) {
      return {
        opId: op.opId,
        status: 'held_revoked',
        rejectionCode: 'CROSS_ORG_ISOLATION_VIOLATION',
        rejectionReason: 'Operation actor or organisation mismatch',
        requiresQuarantine: true
      };
    }

    if (leaseRejectionCode === 'CROSS_ORG_ISOLATION_VIOLATION') {
      return {
        opId: op.opId,
        status: 'held_revoked',
        rejectionCode: 'CROSS_ORG_ISOLATION_VIOLATION',
        rejectionReason: 'Offline lease organisation or account mismatch',
        requiresQuarantine: true
      };
    }

    if (leaseRejectionCode === 'LEASE_STALE_GENERATION') {
      return {
        opId: op.opId,
        status: 'held_revoked',
        rejectionCode: 'LEASE_STALE_GENERATION',
        rejectionReason: 'Offline lease belongs to a stale membership generation',
        requiresQuarantine: true
      };
    }

    if (op.activationGeneration !== actor.activationGeneration) {
      return {
        opId: op.opId,
        status: 'held_revoked',
        rejectionCode: 'ACTIVATION_GENERATION_MISMATCH',
        rejectionReason: 'Membership generation mismatch; stale offline credentials rejected',
        requiresQuarantine: true
      };
    }

    // 5. Enforce Organisation lifecycle (Restricted / Pending Deletion)
    const orgLifecycle = auth.activeMembership!.orgLifecycle;
    if (orgLifecycle === 'restricted') {
      return {
        opId: op.opId,
        status: 'held_restricted',
        rejectionCode: 'RESTRICTED_READ_ONLY',
        rejectionReason: 'Organisation is read-only; pending work held locally',
        requiresQuarantine: true
      };
    }
    if (orgLifecycle === 'pending_deletion' || orgLifecycle === 'deleted') {
      return {
        opId: op.opId,
        status: 'held_revoked',
        rejectionCode: 'ORG_PENDING_DELETION',
        rejectionReason: 'Organisation deletion suspends shared mutations',
        requiresQuarantine: true
      };
    }

    // 6. Verify causal dependencies exist and succeeded
    for (const depOpId of op.dependsOn) {
      const inBatch = inBatchOutcomes.get(depOpId);
      let depStatus: string | null = inBatch?.status ?? null;
      if (!depStatus) {
        const depRes = await tx.query<{ result_status: string }>(
          `SELECT result_status
             FROM sync_operations
            WHERE issuer_account_id = $1 AND device_id = $2 AND op_id = $3`,
          [actor.accountId, deviceId, depOpId]
        );
        depStatus = depRes.rows[0]?.result_status ?? null;
      }

      if (!depStatus || depStatus !== 'server_accepted') {
        const revoked = depStatus === 'held_revoked' || depStatus === 'held_restricted';
        return {
          opId: op.opId,
          status: revoked ? 'held_revoked' : 'retryable_failure',
          rejectionCode: 'DEPENDENCY_NOT_READY',
          rejectionReason: `Dependent operation ${depOpId} is not accepted (${depStatus ?? 'missing'})`,
          requiresQuarantine: revoked
        };
      }
    }

    // 7. Apply aggregate-specific validation, merges & conflict preservation
    const outcome = await this.executeAdmittedOperation(tx, auth, deviceId, op);

    // 8. Persist operation ledger outcome (skip ledger write only on transient retryable failure)
    if (outcome.status !== 'retryable_failure') {
      await tx.query(
        `INSERT INTO sync_operations (
           issuer_account_id, device_id, op_id, org_id, payload_digest,
           record_kind, record_id, operation_type, base_revision, result_status, result_payload
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11::jsonb)`,
        [
          actor.accountId,
          deviceId,
          op.opId,
          actor.orgId,
          op.payloadDigest,
          op.recordKind,
          op.recordId,
          op.operationType,
          op.baseRevision,
          outcome.status,
          JSON.stringify(outcome)
        ]
      );
    }

    return outcome;
  }

  private extractTargetProjectId(op: SyncOperationEnvelope): string | null {
    if (
      op.recordKind === 'project' ||
      op.recordKind === 'project_about'
    ) {
      return op.recordId;
    }
    const candidate = op.payload.projectId;
    return typeof candidate === 'string' && candidate.length > 0 ? candidate : null;
  }

  private async executeAdmittedOperation(
    tx: SqlExecutor,
    auth: AuthenticatedRequestContext,
    deviceId: string,
    op: SyncOperationEnvelope
  ): Promise<SyncOperationResult> {
    switch (op.operationType) {
      case 'project_create':
        return this.handleProjectCreate(tx, auth, op);
      case 'project_rename':
        return this.handleProjectRename(tx, auth, deviceId, op);
      case 'project_about_update':
      case 'project_about_resolve_conflict':
        return this.handleProjectAboutUpdate(tx, auth, deviceId, op);
      case 'project_move_hierarchy':
        return this.handleProjectMoveHierarchy(tx, auth, deviceId, op);
      case 'project_section_upsert':
        return this.handleSectionUpsert(tx, auth, deviceId, op);
      case 'project_section_delete':
        return this.handleSectionDelete(tx, auth, op);
      case 'project_subsection_upsert':
        return this.handleSubsectionUpsert(tx, auth, deviceId, op);
      case 'project_subsection_delete':
        return this.handleSubsectionDelete(tx, auth, op);
      case 'project_note_create':
      case 'project_note_update':
      case 'project_note_resolve_conflict':
        return this.handleProjectNote(tx, auth, deviceId, op);
      case 'task_create':
      case 'task_update':
      case 'task_resolve_conflict':
        return this.handleTaskOperation(tx, auth, deviceId, op);
      case 'board_layout_update':
      case 'board_placement_upsert':
      case 'board_placement_remove':
      case 'board_resolve_conflict':
        return this.handleBoardOperation(tx, auth, deviceId, op);
      case 'user_pin_set':
      case 'user_pin_remove':
        return this.handleUserPinOperation(tx, auth, op);
      case 'section_file_context_update':
      case 'section_file_context_resolve_conflict':
        return this.handleWorkSpaceMetadataOperation(tx, auth, deviceId, op);
      default:
        return {
          opId: op.opId,
          status: 'permanent_validation_failure',
          rejectionCode: 'UNSUPPORTED_OP',
          rejectionReason: `Unsupported sync operation: ${op.operationType}`,
          requiresQuarantine: false
        };
    }
  }

  private async handleProjectCreate(
    tx: SqlExecutor,
    auth: AuthenticatedRequestContext,
    op: SyncOperationEnvelope
  ): Promise<SyncOperationResult> {
    const actor = this.policy.toActorContext(auth);
    try {
      this.policy.assertOrgAction(auth, actor.orgId, 'create_project');
    } catch (err) {
      const domErr = err instanceof DomainError ? err : null;
      return {
        opId: op.opId,
        status: 'held_revoked',
        rejectionCode: domErr?.code ?? 'FORBIDDEN',
        rejectionReason: domErr?.message ?? 'Cannot create Project',
        requiresQuarantine: true
      };
    }

    const name = String(op.payload.name ?? '').trim();
    if (!name) {
      return {
        opId: op.opId,
        status: 'permanent_validation_failure',
        rejectionCode: 'VALIDATION_ERROR',
        rejectionReason: 'Project name is required',
        requiresQuarantine: false
      };
    }

    const requestedSectionId =
      typeof op.payload.sectionId === 'string' && op.payload.sectionId.length > 0
        ? op.payload.sectionId
        : null;
    const requestedSubsectionId =
      typeof op.payload.subsectionId === 'string' && op.payload.subsectionId.length > 0
        ? op.payload.subsectionId
        : null;

    const secRows = await tx.query<{ id: string }>(
      `SELECT id FROM project_sections WHERE org_id = $1 AND deleted_at IS NULL`,
      [actor.orgId]
    );
    const subRows = await tx.query<{ id: string; section_id: string }>(
      `SELECT id, section_id FROM project_subsections WHERE org_id = $1 AND deleted_at IS NULL`,
      [actor.orgId]
    );
    const loc = computeProjectRestoreHierarchyTarget({
      previousSectionId: requestedSectionId,
      previousSubsectionId: requestedSubsectionId,
      survivingSections: new Set(secRows.rows.map((r) => r.id)),
      survivingSubsections: new Map(subRows.rows.map((r) => [r.id, r.section_id]))
    });

    await tx.query(
      `INSERT INTO projects (
         id, org_id, name, section_id, subsection_id, lifecycle, creator_membership_id, create_idempotency_key, row_revision
       ) VALUES ($1, $2, $3, $4, $5, 'active', $6, $7, 1)
       ON CONFLICT (id) DO NOTHING`,
      [op.recordId, actor.orgId, name, loc.sectionId, loc.subsectionId, actor.membershipId, op.opId]
    );

    await tx.query(
      `INSERT INTO project_direct_grants (
         org_id, project_id, membership_id, member_generation, level, grant_origin, is_active
       ) VALUES ($1, $2, $3, $4, 'full', 'project_creator', true)
       ON CONFLICT (project_id, membership_id, member_generation) DO NOTHING`,
      [actor.orgId, op.recordId, actor.membershipId, actor.activationGeneration]
    );

    await tx.query(
      `INSERT INTO sync_change_log (org_id, stream_scope, record_kind, record_id, row_revision, change_kind, delta_payload)
       VALUES ($1, 'org_shared', 'project', $2, 1, 'upsert', $3::jsonb)`,
      [
        actor.orgId,
        op.recordId,
        JSON.stringify({
          id: op.recordId,
          name,
          sectionId: loc.sectionId,
          subsectionId: loc.subsectionId,
          aboutContent: '',
          aboutRevision: 1,
          hierarchyRevision: 1,
          lifecycle: 'active'
        })
      ]
    );

    await this.auditJobs.appendAudit(tx, {
      orgId: actor.orgId,
      actorAccountId: actor.accountId,
      targetKind: 'project',
      targetId: op.recordId,
      action: 'project_synced_create',
      rowRevision: 1
    });

    return {
      opId: op.opId,
      status: 'server_accepted',
      serverRevision: 1,
      resolvedContent: {
        name,
        sectionId: loc.sectionId,
        subsectionId: loc.subsectionId,
        effectiveAccess: 'full'
      },
      requiresQuarantine: false
    };
  }

  private async handleProjectRename(
    tx: SqlExecutor,
    auth: AuthenticatedRequestContext,
    deviceId: string,
    op: SyncOperationEnvelope
  ): Promise<SyncOperationResult> {
    const actor = this.policy.toActorContext(auth);
    const name = String(op.payload.name ?? '').trim();
    if (!name) {
      return {
        opId: op.opId,
        status: 'permanent_validation_failure',
        rejectionCode: 'VALIDATION_ERROR',
        rejectionReason: 'Project name cannot be blank',
        requiresQuarantine: false
      };
    }

    try {
      await this.policy.assertProjectAction(tx, auth, op.recordId, 'edit_metadata');
    } catch (err) {
      const domErr = err instanceof DomainError ? err : null;
      return {
        opId: op.opId,
        status: 'held_revoked',
        rejectionCode: domErr?.code ?? 'FORBIDDEN',
        rejectionReason: domErr?.message ?? 'Project rename denied or trashed',
        requiresQuarantine: true
      };
    }

    const rowRes = await tx.query<{
      id: string;
      name: string;
      name_revision: string;
      row_revision: string;
    }>(
      `SELECT id, name, name_revision::text, row_revision::text
         FROM projects WHERE id = $1 AND org_id = $2 FOR UPDATE`,
      [op.recordId, actor.orgId]
    );
    if (rowRes.rows.length === 0) {
      return {
        opId: op.opId,
        status: 'held_revoked',
        rejectionCode: 'NOT_FOUND',
        rejectionReason: 'Target Project does not exist',
        requiresQuarantine: true
      };
    }
    const current = rowRes.rows[0]!;
    const currentNameRev = Number(current.name_revision);
    const expectedRev = op.baseFieldRevisions?.name ?? op.baseRevision;

    if (expectedRev !== currentNameRev) {
      const conflictId = crypto.randomUUID();
      const recoverableId = crypto.randomUUID();
      await tx.query(
        `INSERT INTO sync_conflicts (
           id, org_id, op_id, actor_account_id, device_id, record_kind, record_id, project_id,
           conflict_kind, authoritative_revision, authoritative_snapshot, local_base_revision,
           local_snapshot, recoverable_revision_id
         ) VALUES ($1, $2, $3, $4, $5, 'project', $6, $6, 'project_name_conflict', $7, $8::jsonb, $9, $10::jsonb, $11)`,
        [
          conflictId,
          actor.orgId,
          op.opId,
          actor.accountId,
          deviceId,
          op.recordId,
          currentNameRev,
          JSON.stringify({ name: current.name }),
          expectedRev,
          JSON.stringify({ name }),
          recoverableId
        ]
      );
      return {
        opId: op.opId,
        status: 'conflict',
        serverRevision: Number(current.row_revision),
        conflict: {
          conflictId,
          recordKind: 'project',
          recordId: op.recordId,
          conflictKind: 'project_name_conflict',
          conflictingFields: ['name'],
          authoritativeRevision: currentNameRev,
          authoritativeContent: { name: current.name },
          localContent: { name },
          recoverableLocalRevisionId: recoverableId
        },
        requiresQuarantine: false
      };
    }

    const nextNameRev = currentNameRev + 1;
    const nextRowRev = Number(current.row_revision) + 1;
    await tx.query(
      `UPDATE projects
          SET name = $1, name_revision = $2, row_revision = $3, updated_at = now()
        WHERE id = $4 AND org_id = $5`,
      [name, nextNameRev, nextRowRev, op.recordId, actor.orgId]
    );
    await tx.query(
      `INSERT INTO sync_change_log (org_id, stream_scope, record_kind, record_id, row_revision, change_kind, delta_payload)
       VALUES ($1, 'org_shared', 'project', $2, $3, 'upsert', $4::jsonb)`,
      [actor.orgId, op.recordId, nextRowRev, JSON.stringify({ id: op.recordId, name, nameRevision: nextNameRev })]
    );
    return {
      opId: op.opId,
      status: 'server_accepted',
      serverRevision: nextRowRev,
      resolvedContent: { name, nameRevision: nextNameRev },
      requiresQuarantine: false
    };
  }

  private async handleProjectAboutUpdate(
    tx: SqlExecutor,
    auth: AuthenticatedRequestContext,
    deviceId: string,
    op: SyncOperationEnvelope
  ): Promise<SyncOperationResult> {
    const actor = this.policy.toActorContext(auth);
    const content = sanitizeRichTextHtml(String(op.payload.content ?? ''));

    try {
      await this.policy.assertProjectAction(tx, auth, op.recordId, 'edit_content');
    } catch (err) {
      const domErr = err instanceof DomainError ? err : null;
      return {
        opId: op.opId,
        status: 'held_revoked',
        rejectionCode: domErr?.code ?? 'FORBIDDEN',
        rejectionReason: domErr?.message ?? 'Project About edit denied or trashed',
        requiresQuarantine: true
      };
    }

    const rowRes = await tx.query<{
      about_content: string;
      about_revision: string;
      row_revision: string;
    }>(
      `SELECT about_content, about_revision::text, row_revision::text
         FROM projects WHERE id = $1 AND org_id = $2 FOR UPDATE`,
      [op.recordId, actor.orgId]
    );
    if (rowRes.rows.length === 0) {
      return {
        opId: op.opId,
        status: 'held_revoked',
        rejectionCode: 'NOT_FOUND',
        rejectionReason: 'Target Project does not exist',
        requiresQuarantine: true
      };
    }
    const current = rowRes.rows[0]!;
    const currentAboutRev = Number(current.about_revision);

    if (op.baseRevision !== currentAboutRev) {
      const recoverableId = crypto.randomUUID();
      const conflictId = crypto.randomUUID();
      await tx.query(
        `INSERT INTO project_about_revisions (id, org_id, project_id, author_account_id, base_revision, content, is_conflict_copy)
         VALUES ($1, $2, $3, $4, $5, $6, true)`,
        [recoverableId, actor.orgId, op.recordId, actor.accountId, op.baseRevision, content]
      );
      await tx.query(
        `INSERT INTO sync_conflicts (
           id, org_id, op_id, actor_account_id, device_id, record_kind, record_id, project_id,
           conflict_kind, authoritative_revision, authoritative_snapshot, local_base_revision,
           local_snapshot, recoverable_revision_id
         ) VALUES ($1, $2, $3, $4, $5, 'project_about', $6, $6, 'about_body_conflict', $7, $8::jsonb, $9, $10::jsonb, $11)`,
        [
          conflictId,
          actor.orgId,
          op.opId,
          actor.accountId,
          deviceId,
          op.recordId,
          currentAboutRev,
          JSON.stringify({ content: current.about_content }),
          op.baseRevision,
          JSON.stringify({ content }),
          recoverableId
        ]
      );
      return {
        opId: op.opId,
        status: 'conflict',
        serverRevision: currentAboutRev,
        conflict: {
          conflictId,
          recordKind: 'project_about',
          recordId: op.recordId,
          conflictKind: 'about_body_conflict',
          conflictingFields: ['content'],
          authoritativeRevision: currentAboutRev,
          authoritativeContent: { content: current.about_content },
          localContent: { content },
          recoverableLocalRevisionId: recoverableId
        },
        requiresQuarantine: false
      };
    }

    const nextAboutRev = currentAboutRev + 1;
    const nextRowRev = Number(current.row_revision) + 1;
    await tx.query(
      `UPDATE projects
          SET about_content = $1, about_revision = $2, about_updated_by_account_id = $3,
              about_updated_at = now(), row_revision = $4, updated_at = now()
        WHERE id = $5 AND org_id = $6`,
      [content, nextAboutRev, actor.accountId, nextRowRev, op.recordId, actor.orgId]
    );
    await tx.query(
      `INSERT INTO project_about_revisions (org_id, project_id, author_account_id, base_revision, content, is_conflict_copy)
       VALUES ($1, $2, $3, $4, $5, false)`,
      [actor.orgId, op.recordId, actor.accountId, currentAboutRev, content]
    );
    if (op.operationType === 'project_about_resolve_conflict') {
      await tx.query(
        `UPDATE sync_conflicts
            SET status = 'resolved_merged', resolved_by_op_id = $1, resolved_at = now()
          WHERE org_id = $2 AND record_id = $3 AND record_kind = 'project_about' AND actor_account_id = $4 AND status = 'open'`,
        [op.opId, actor.orgId, op.recordId, actor.accountId]
      );
    }
    await tx.query(
      `INSERT INTO sync_change_log (org_id, stream_scope, record_kind, record_id, row_revision, change_kind, delta_payload)
       VALUES ($1, 'org_shared', 'project_about', $2, $3, 'upsert', $4::jsonb)`,
      [actor.orgId, op.recordId, nextRowRev, JSON.stringify({ projectId: op.recordId, content, aboutRevision: nextAboutRev })]
    );
    return {
      opId: op.opId,
      status: 'server_accepted',
      serverRevision: nextAboutRev,
      resolvedContent: { content, aboutRevision: nextAboutRev },
      requiresQuarantine: false
    };
  }

  private async handleProjectMoveHierarchy(
    tx: SqlExecutor,
    auth: AuthenticatedRequestContext,
    deviceId: string,
    op: SyncOperationEnvelope
  ): Promise<SyncOperationResult> {
    const actor = this.policy.toActorContext(auth);
    const sectionId =
      typeof op.payload.sectionId === 'string' && op.payload.sectionId.length > 0
        ? op.payload.sectionId
        : null;
    const subsectionId =
      typeof op.payload.subsectionId === 'string' && op.payload.subsectionId.length > 0
        ? op.payload.subsectionId
        : null;

    if (subsectionId && !sectionId) {
      return {
        opId: op.opId,
        status: 'permanent_validation_failure',
        rejectionCode: 'VALIDATION_ERROR',
        rejectionReason: 'Subsection requires parent Section',
        requiresQuarantine: false
      };
    }

    try {
      await this.policy.assertProjectAction(tx, auth, op.recordId, 'move_project_hierarchy');
    } catch (err) {
      const domErr = err instanceof DomainError ? err : null;
      return {
        opId: op.opId,
        status: 'held_revoked',
        rejectionCode: domErr?.code ?? 'FORBIDDEN',
        rejectionReason: domErr?.message ?? 'Moving Project hierarchy requires Project Full Access',
        requiresQuarantine: true
      };
    }

    const rowRes = await tx.query<{
      name: string;
      section_id: string | null;
      subsection_id: string | null;
      hierarchy_revision: string;
      row_revision: string;
    }>(
      `SELECT name, section_id, subsection_id, hierarchy_revision::text, row_revision::text
         FROM projects WHERE id = $1 AND org_id = $2 FOR UPDATE`,
      [op.recordId, actor.orgId]
    );
    if (rowRes.rows.length === 0) {
      return {
        opId: op.opId,
        status: 'held_revoked',
        rejectionCode: 'NOT_FOUND',
        rejectionReason: 'Target Project does not exist',
        requiresQuarantine: true
      };
    }
    const cur = rowRes.rows[0]!;
    const curHierarchyRev = Number(cur.hierarchy_revision);

    // Check target hierarchy parent existence
    if (sectionId) {
      const secCheck = await tx.query<{ id: string }>(
        `SELECT id FROM project_sections WHERE id = $1 AND org_id = $2 AND deleted_at IS NULL`,
        [sectionId, actor.orgId]
      );
      if (secCheck.rows.length === 0) {
        const conflictId = crypto.randomUUID();
        const recId = crypto.randomUUID();
        await tx.query(
          `INSERT INTO sync_conflicts (
             id, org_id, op_id, actor_account_id, device_id, record_kind, record_id, project_id,
             conflict_kind, authoritative_revision, authoritative_snapshot, local_base_revision,
             local_snapshot, recoverable_revision_id
           ) VALUES ($1, $2, $3, $4, $5, 'project', $6, $6, 'hierarchy_target_missing', $7, $8::jsonb, $9, $10::jsonb, $11)`,
          [
            conflictId,
            actor.orgId,
            op.opId,
            actor.accountId,
            deviceId,
            op.recordId,
            curHierarchyRev,
            JSON.stringify({ sectionId: cur.section_id, subsectionId: cur.subsection_id }),
            op.baseRevision,
            JSON.stringify({ sectionId, subsectionId }),
            recId
          ]
        );
        return {
          opId: op.opId,
          status: 'conflict',
          serverRevision: curHierarchyRev,
          conflict: {
            conflictId,
            recordKind: 'project',
            recordId: op.recordId,
            conflictKind: 'hierarchy_target_missing',
            authoritativeRevision: curHierarchyRev,
            authoritativeContent: { sectionId: cur.section_id, subsectionId: cur.subsection_id },
            localContent: { sectionId, subsectionId },
            recoverableLocalRevisionId: recId
          },
          requiresQuarantine: false
        };
      }
    }
    if (subsectionId) {
      const subCheck = await tx.query<{ id: string }>(
        `SELECT id FROM project_subsections WHERE id = $1 AND section_id = $2 AND org_id = $3 AND deleted_at IS NULL`,
        [subsectionId, sectionId!, actor.orgId]
      );
      if (subCheck.rows.length === 0) {
        const conflictId = crypto.randomUUID();
        const recId = crypto.randomUUID();
        return {
          opId: op.opId,
          status: 'conflict',
          serverRevision: curHierarchyRev,
          conflict: {
            conflictId,
            recordKind: 'project',
            recordId: op.recordId,
            conflictKind: 'hierarchy_subsection_missing',
            authoritativeRevision: curHierarchyRev,
            authoritativeContent: { sectionId: cur.section_id, subsectionId: cur.subsection_id },
            localContent: { sectionId, subsectionId },
            recoverableLocalRevisionId: recId
          },
          requiresQuarantine: false
        };
      }
    }

    if (op.baseRevision !== curHierarchyRev) {
      const conflictId = crypto.randomUUID();
      const recId = crypto.randomUUID();
      await tx.query(
        `INSERT INTO sync_conflicts (
           id, org_id, op_id, actor_account_id, device_id, record_kind, record_id, project_id,
           conflict_kind, authoritative_revision, authoritative_snapshot, local_base_revision,
           local_snapshot, recoverable_revision_id
         ) VALUES ($1, $2, $3, $4, $5, 'project', $6, $6, 'hierarchy_move_conflict', $7, $8::jsonb, $9, $10::jsonb, $11)`,
        [
          conflictId,
          actor.orgId,
          op.opId,
          actor.accountId,
          deviceId,
          op.recordId,
          curHierarchyRev,
          JSON.stringify({ sectionId: cur.section_id, subsectionId: cur.subsection_id }),
          op.baseRevision,
          JSON.stringify({ sectionId, subsectionId }),
          recId
        ]
      );
      return {
        opId: op.opId,
        status: 'conflict',
        serverRevision: curHierarchyRev,
        conflict: {
          conflictId,
          recordKind: 'project',
          recordId: op.recordId,
          conflictKind: 'hierarchy_move_conflict',
          conflictingFields: ['sectionId', 'subsectionId'],
          authoritativeRevision: curHierarchyRev,
          authoritativeContent: { sectionId: cur.section_id, subsectionId: cur.subsection_id },
          localContent: { sectionId, subsectionId },
          recoverableLocalRevisionId: recId
        },
        requiresQuarantine: false
      };
    }

    const nextHierarchyRev = curHierarchyRev + 1;
    const nextRowRev = Number(cur.row_revision) + 1;
    await tx.query(
      `UPDATE projects
          SET section_id = $1, subsection_id = $2, hierarchy_revision = $3, row_revision = $4, updated_at = now()
        WHERE id = $5 AND org_id = $6`,
      [sectionId, subsectionId, nextHierarchyRev, nextRowRev, op.recordId, actor.orgId]
    );
    await tx.query(
      `INSERT INTO sync_change_log (org_id, stream_scope, record_kind, record_id, row_revision, change_kind, delta_payload)
       VALUES ($1, 'org_shared', 'project', $2, $3, 'upsert', $4::jsonb)`,
      [
        actor.orgId,
        op.recordId,
        nextRowRev,
        JSON.stringify({ id: op.recordId, name: cur.name, sectionId, subsectionId, hierarchyRevision: nextHierarchyRev })
      ]
    );
    return {
      opId: op.opId,
      status: 'server_accepted',
      serverRevision: nextHierarchyRev,
      resolvedContent: { sectionId, subsectionId, hierarchyRevision: nextHierarchyRev },
      requiresQuarantine: false
    };
  }

  private async handleSectionUpsert(
    tx: SqlExecutor,
    auth: AuthenticatedRequestContext,
    deviceId: string,
    op: SyncOperationEnvelope
  ): Promise<SyncOperationResult> {
    const actor = this.policy.toActorContext(auth);
    try {
      this.policy.assertOrgAction(auth, actor.orgId, 'manage_project_hierarchy');
    } catch (err) {
      const domErr = err instanceof DomainError ? err : null;
      return {
        opId: op.opId,
        status: 'held_revoked',
        rejectionCode: domErr?.code ?? 'FORBIDDEN',
        rejectionReason: domErr?.message ?? 'Hierarchy edit requires Org Admin/Owner',
        requiresQuarantine: true
      };
    }

    const name = String(op.payload.name ?? '').trim();
    const sortOrder = typeof op.payload.sortOrder === 'number' ? op.payload.sortOrder : 0;
    if (!name) {
      return {
        opId: op.opId,
        status: 'permanent_validation_failure',
        rejectionCode: 'VALIDATION_ERROR',
        rejectionReason: 'Section name is required',
        requiresQuarantine: false
      };
    }

    const existing = await tx.query<{ name: string; sort_order: number; row_revision: string; deleted_at: string | null }>(
      `SELECT name, sort_order, row_revision::text, deleted_at::text
         FROM project_sections WHERE id = $1 AND org_id = $2 FOR UPDATE`,
      [op.recordId, actor.orgId]
    );
    if (existing.rows.length === 0) {
      await tx.query(
        `INSERT INTO project_sections (id, org_id, name, sort_order, row_revision) VALUES ($1, $2, $3, $4, 1)`,
        [op.recordId, actor.orgId, name, sortOrder]
      );
      await tx.query(
        `INSERT INTO sync_change_log (org_id, stream_scope, record_kind, record_id, row_revision, change_kind, delta_payload)
         VALUES ($1, 'org_shared', 'project_section', $2, 1, 'upsert', $3::jsonb)`,
        [actor.orgId, op.recordId, JSON.stringify({ id: op.recordId, name, sortOrder })]
      );
      return { opId: op.opId, status: 'server_accepted', serverRevision: 1, requiresQuarantine: false };
    }

    const cur = existing.rows[0]!;
    if (cur.deleted_at !== null) {
      return {
        opId: op.opId,
        status: 'held_revoked',
        rejectionCode: 'RECORD_DELETED',
        rejectionReason: 'Section was already removed',
        requiresQuarantine: true
      };
    }
    const curRev = Number(cur.row_revision);
    if (op.baseRevision !== curRev) {
      const conflictId = crypto.randomUUID();
      const recId = crypto.randomUUID();
      await tx.query(
        `INSERT INTO sync_conflicts (
           id, org_id, op_id, actor_account_id, device_id, record_kind, record_id,
           conflict_kind, authoritative_revision, authoritative_snapshot, local_base_revision,
           local_snapshot, recoverable_revision_id
         ) VALUES ($1, $2, $3, $4, $5, 'project_section', $6, 'section_conflict', $7, $8::jsonb, $9, $10::jsonb, $11)`,
        [
          conflictId,
          actor.orgId,
          op.opId,
          actor.accountId,
          deviceId,
          op.recordId,
          curRev,
          JSON.stringify({ name: cur.name, sortOrder: cur.sort_order }),
          op.baseRevision,
          JSON.stringify({ name, sortOrder }),
          recId
        ]
      );
      return {
        opId: op.opId,
        status: 'conflict',
        serverRevision: curRev,
        conflict: {
          conflictId,
          recordKind: 'project_section',
          recordId: op.recordId,
          authoritativeRevision: curRev,
          authoritativeContent: { name: cur.name, sortOrder: cur.sort_order },
          localContent: { name, sortOrder },
          recoverableLocalRevisionId: recId
        },
        requiresQuarantine: false
      };
    }

    const nextRev = curRev + 1;
    await tx.query(
      `UPDATE project_sections SET name = $1, sort_order = $2, row_revision = $3, updated_at = now() WHERE id = $4 AND org_id = $5`,
      [name, sortOrder, nextRev, op.recordId, actor.orgId]
    );
    await tx.query(
      `INSERT INTO sync_change_log (org_id, stream_scope, record_kind, record_id, row_revision, change_kind, delta_payload)
       VALUES ($1, 'org_shared', 'project_section', $2, $3, 'upsert', $4::jsonb)`,
      [actor.orgId, op.recordId, nextRev, JSON.stringify({ id: op.recordId, name, sortOrder })]
    );
    return { opId: op.opId, status: 'server_accepted', serverRevision: nextRev, requiresQuarantine: false };
  }

  private async handleSectionDelete(
    tx: SqlExecutor,
    auth: AuthenticatedRequestContext,
    op: SyncOperationEnvelope
  ): Promise<SyncOperationResult> {
    const actor = this.policy.toActorContext(auth);
    try {
      this.policy.assertOrgAction(auth, actor.orgId, 'manage_project_hierarchy');
    } catch (err) {
      const domErr = err instanceof DomainError ? err : null;
      return {
        opId: op.opId,
        status: 'held_revoked',
        rejectionCode: domErr?.code ?? 'FORBIDDEN',
        rejectionReason: domErr?.message ?? 'Hierarchy edit requires Org Admin/Owner',
        requiresQuarantine: true
      };
    }

    const existing = await tx.query<{ row_revision: string; deleted_at: string | null }>(
      `SELECT row_revision::text, deleted_at::text FROM project_sections WHERE id = $1 AND org_id = $2 FOR UPDATE`,
      [op.recordId, actor.orgId]
    );
    if (existing.rows.length === 0 || existing.rows[0]!.deleted_at !== null) {
      return { opId: op.opId, status: 'server_accepted', serverRevision: op.baseRevision, requiresQuarantine: false };
    }
    const nextRev = Number(existing.rows[0]!.row_revision) + 1;
    await tx.query(
      `UPDATE projects SET section_id = NULL, subsection_id = NULL, hierarchy_revision = hierarchy_revision + 1, row_revision = row_revision + 1, updated_at = now()
        WHERE org_id = $1 AND section_id = $2`,
      [actor.orgId, op.recordId]
    );
    await tx.query(
      `UPDATE project_subsections SET deleted_at = now(), row_revision = row_revision + 1 WHERE org_id = $1 AND section_id = $2 AND deleted_at IS NULL`,
      [actor.orgId, op.recordId]
    );
    await tx.query(
      `UPDATE project_sections SET deleted_at = now(), row_revision = $1, updated_at = now() WHERE id = $2 AND org_id = $3`,
      [nextRev, op.recordId, actor.orgId]
    );
    await tx.query(
      `INSERT INTO sync_change_log (org_id, stream_scope, record_kind, record_id, row_revision, change_kind, delta_payload)
       VALUES ($1, 'org_shared', 'project_section', $2, $3, 'tombstone', $4::jsonb)`,
      [actor.orgId, op.recordId, nextRev, JSON.stringify({ id: op.recordId, deleted: true })]
    );
    return { opId: op.opId, status: 'server_accepted', serverRevision: nextRev, requiresQuarantine: false };
  }

  private async handleSubsectionUpsert(
    tx: SqlExecutor,
    auth: AuthenticatedRequestContext,
    _deviceId: string,
    op: SyncOperationEnvelope
  ): Promise<SyncOperationResult> {
    const actor = this.policy.toActorContext(auth);
    try {
      this.policy.assertOrgAction(auth, actor.orgId, 'manage_project_hierarchy');
    } catch (err) {
      const domErr = err instanceof DomainError ? err : null;
      return {
        opId: op.opId,
        status: 'held_revoked',
        rejectionCode: domErr?.code ?? 'FORBIDDEN',
        rejectionReason: domErr?.message ?? 'Hierarchy edit requires Org Admin/Owner',
        requiresQuarantine: true
      };
    }

    const sectionId = String(op.payload.sectionId ?? '');
    const parentSubsectionId = typeof op.payload.parentSubsectionId === 'string' && op.payload.parentSubsectionId ? op.payload.parentSubsectionId : null;
    const name = String(op.payload.name ?? '').trim();
    const sortOrder = typeof op.payload.sortOrder === 'number' ? op.payload.sortOrder : 0;
    if (!sectionId || !name) {
      return {
        opId: op.opId,
        status: 'permanent_validation_failure',
        rejectionCode: 'VALIDATION_ERROR',
        rejectionReason: 'Subsection requires sectionId and nonblank name',
        requiresQuarantine: false
      };
    }
    if (parentSubsectionId === op.recordId) {
      return {
        opId: op.opId,
        status: 'permanent_validation_failure',
        rejectionCode: 'VALIDATION_ERROR',
        rejectionReason: 'A Subsection cannot be nested inside itself',
        requiresQuarantine: false
      };
    }

    const secCheck = await tx.query<{ id: string }>(
      `SELECT id FROM project_sections WHERE id = $1 AND org_id = $2 AND deleted_at IS NULL`,
      [sectionId, actor.orgId]
    );
    if (secCheck.rows.length === 0) {
      return {
        opId: op.opId,
        status: 'held_revoked',
        rejectionCode: 'PARENT_SECTION_DELETED',
        rejectionReason: 'Parent Section does not exist or was deleted',
        requiresQuarantine: true
      };
    }
    if (parentSubsectionId) {
      const parentCheck = await tx.query<{ id: string; parent_subsection_id: string | null }>(
        `SELECT id, parent_subsection_id FROM project_subsections WHERE id = $1 AND section_id = $2 AND org_id = $3 AND deleted_at IS NULL`,
        [parentSubsectionId, sectionId, actor.orgId]
      );
      if (parentCheck.rows.length === 0) {
        return {
          opId: op.opId,
          status: 'held_revoked',
          rejectionCode: 'PARENT_SUBSECTION_DELETED',
          rejectionReason: 'Parent Subsection does not exist or was deleted',
          requiresQuarantine: true
        };
      }
      if (parentCheck.rows[0]!.parent_subsection_id !== null) {
        return {
          opId: op.opId,
          status: 'permanent_validation_failure',
          rejectionCode: 'MAX_HIERARCHY_DEPTH',
          rejectionReason: 'Subsections can only be nested up to 3 levels (Section → Subsection → Nested Subsection).',
          requiresQuarantine: false
        };
      }
    }

    const existing = await tx.query<{ row_revision: string; deleted_at: string | null }>(
      `SELECT row_revision::text, deleted_at::text FROM project_subsections WHERE id = $1 AND org_id = $2 FOR UPDATE`,
      [op.recordId, actor.orgId]
    );
    if (existing.rows.length === 0) {
      await tx.query(
        `INSERT INTO project_subsections (id, org_id, section_id, parent_subsection_id, name, sort_order, row_revision) VALUES ($1, $2, $3, $4, $5, $6, 1)`,
        [op.recordId, actor.orgId, sectionId, parentSubsectionId, name, sortOrder]
      );
      await tx.query(
        `INSERT INTO sync_change_log (org_id, stream_scope, record_kind, record_id, row_revision, change_kind, delta_payload)
         VALUES ($1, 'org_shared', 'project_subsection', $2, 1, 'upsert', $3::jsonb)`,
        [actor.orgId, op.recordId, JSON.stringify({ id: op.recordId, sectionId, parentSubsectionId, name, sortOrder })]
      );
      return { opId: op.opId, status: 'server_accepted', serverRevision: 1, requiresQuarantine: false };
    }

    const cur = existing.rows[0]!;
    if (cur.deleted_at !== null) {
      return {
        opId: op.opId,
        status: 'held_revoked',
        rejectionCode: 'RECORD_DELETED',
        rejectionReason: 'Subsection was already removed',
        requiresQuarantine: true
      };
    }
    const nextRev = Number(cur.row_revision) + 1;
    await tx.query(
      `UPDATE project_subsections SET name = $1, parent_subsection_id = $2, sort_order = $3, row_revision = $4, updated_at = now() WHERE id = $5 AND org_id = $6`,
      [name, parentSubsectionId, sortOrder, nextRev, op.recordId, actor.orgId]
    );
    await tx.query(
      `INSERT INTO sync_change_log (org_id, stream_scope, record_kind, record_id, row_revision, change_kind, delta_payload)
       VALUES ($1, 'org_shared', 'project_subsection', $2, $3, 'upsert', $4::jsonb)`,
      [actor.orgId, op.recordId, nextRev, JSON.stringify({ id: op.recordId, sectionId, parentSubsectionId, name, sortOrder })]
    );
    return { opId: op.opId, status: 'server_accepted', serverRevision: nextRev, requiresQuarantine: false };
  }

  private async handleSubsectionDelete(
    tx: SqlExecutor,
    auth: AuthenticatedRequestContext,
    op: SyncOperationEnvelope
  ): Promise<SyncOperationResult> {
    const actor = this.policy.toActorContext(auth);
    try {
      this.policy.assertOrgAction(auth, actor.orgId, 'manage_project_hierarchy');
    } catch (err) {
      const domErr = err instanceof DomainError ? err : null;
      return {
        opId: op.opId,
        status: 'held_revoked',
        rejectionCode: domErr?.code ?? 'FORBIDDEN',
        rejectionReason: domErr?.message ?? 'Hierarchy edit requires Org Admin/Owner',
        requiresQuarantine: true
      };
    }

    const existing = await tx.query<{ section_id: string; parent_subsection_id: string | null; row_revision: string; deleted_at: string | null }>(
      `SELECT section_id, parent_subsection_id, row_revision::text, deleted_at::text FROM project_subsections WHERE id = $1 AND org_id = $2 FOR UPDATE`,
      [op.recordId, actor.orgId]
    );
    if (existing.rows.length === 0 || existing.rows[0]!.deleted_at !== null) {
      return { opId: op.opId, status: 'server_accepted', serverRevision: op.baseRevision, requiresQuarantine: false };
    }
    const nextRev = Number(existing.rows[0]!.row_revision) + 1;
    const survivingParent = existing.rows[0]!.parent_subsection_id;
    await tx.query(
      `UPDATE project_subsections SET parent_subsection_id = NULL, row_revision = row_revision + 1, updated_at = now()
        WHERE org_id = $1 AND parent_subsection_id = $2 AND deleted_at IS NULL`,
      [actor.orgId, op.recordId]
    );
    await tx.query(
      `UPDATE projects SET subsection_id = $1, hierarchy_revision = hierarchy_revision + 1, row_revision = row_revision + 1, updated_at = now()
        WHERE org_id = $2 AND subsection_id = $3`,
      [survivingParent, actor.orgId, op.recordId]
    );
    await tx.query(
      `UPDATE project_subsections SET deleted_at = now(), row_revision = $1, updated_at = now() WHERE id = $2 AND org_id = $3`,
      [nextRev, op.recordId, actor.orgId]
    );
    await tx.query(
      `INSERT INTO sync_change_log (org_id, stream_scope, record_kind, record_id, row_revision, change_kind, delta_payload)
       VALUES ($1, 'org_shared', 'project_subsection', $2, $3, 'tombstone', $4::jsonb)`,
      [actor.orgId, op.recordId, nextRev, JSON.stringify({ id: op.recordId, deleted: true })]
    );
    return { opId: op.opId, status: 'server_accepted', serverRevision: nextRev, requiresQuarantine: false };
  }

  private async handleProjectNote(
    tx: SqlExecutor,
    auth: AuthenticatedRequestContext,
    deviceId: string,
    op: SyncOperationEnvelope
  ): Promise<SyncOperationResult> {
    const actor = this.policy.toActorContext(auth);
    const projectId = String(op.payload.projectId ?? '');
    const title = String(op.payload.title ?? '').trim();
    const content = sanitizeRichTextHtml(String(op.payload.content ?? ''));
    const hasCategoryField = Object.prototype.hasOwnProperty.call(op.payload, 'categoryId');
    const categoryId =
      typeof op.payload.categoryId === 'string' && op.payload.categoryId.length > 0
        ? op.payload.categoryId
        : null;

    if (!projectId || !title) {
      return {
        opId: op.opId,
        status: 'permanent_validation_failure',
        rejectionCode: 'VALIDATION_ERROR',
        rejectionReason: 'Project Note requires valid projectId and nonblank title',
        requiresQuarantine: false
      };
    }

    try {
      await this.policy.assertProjectAction(tx, auth, projectId, 'edit_content');
    } catch (err) {
      const domErr = err instanceof DomainError ? err : null;
      return {
        opId: op.opId,
        status: 'held_revoked',
        rejectionCode: domErr?.code ?? 'FORBIDDEN',
        rejectionReason: domErr?.message ?? 'Project edit access denied or parent trashed',
        requiresQuarantine: true
      };
    }

    const existingNote = await tx.query<{
      id: string;
      title: string;
      content: string;
      lifecycle: string;
      row_revision: string;
      content_revision_id: string;
    }>(
      `SELECT id, title, content, lifecycle, row_revision::text, content_revision_id
         FROM project_notes
        WHERE id = $1 AND org_id = $2
        FOR UPDATE`,
      [op.recordId, actor.orgId]
    );

    if (existingNote.rows.length === 0) {
      if (op.operationType !== 'project_note_create' && op.baseRevision > 0) {
        return {
          opId: op.opId,
          status: 'held_revoked',
          rejectionCode: 'NOT_FOUND',
          rejectionReason: 'Target Project Note does not exist',
          requiresQuarantine: true
        };
      }
      const contentRevisionId = crypto.randomUUID();
      await tx.query(
        `INSERT INTO project_notes (
           id, org_id, project_id, title, content, category_id, lifecycle, row_revision, content_revision_id, updated_by_account_id
         ) VALUES ($1, $2, $3, $4, $5, $6, 'active', 1, $7, $8)`,
        [op.recordId, actor.orgId, projectId, title, content, categoryId, contentRevisionId, actor.accountId]
      );
      await tx.query(
        `INSERT INTO project_note_revisions (org_id, note_id, author_account_id, base_revision, title, content, is_conflict_copy)
         VALUES ($1, $2, $3, 0, $4, $5, false)`,
        [actor.orgId, op.recordId, actor.accountId, title, content]
      );
      await tx.query(
        `INSERT INTO sync_change_log (org_id, stream_scope, record_kind, record_id, row_revision, change_kind, delta_payload)
         VALUES ($1, 'org_shared', 'project_note', $2, 1, 'upsert', $3::jsonb)`,
        [
          actor.orgId,
          op.recordId,
          JSON.stringify({ id: op.recordId, projectId, title, content, contentRevisionId })
        ]
      );
      await this.auditJobs.enqueueOutbox(tx, {
        orgId: actor.orgId,
        topic: 'index_project_note_fts',
        idempotencyKey: `note:${op.recordId}:rev:1`,
        payload: { orgId: actor.orgId, projectId, noteId: op.recordId, rowRevision: 1 }
      });
      return { opId: op.opId, status: 'server_accepted', serverRevision: 1, requiresQuarantine: false };
    }

    const current = existingNote.rows[0]!;
    const currentRev = Number(current.row_revision);
    if (current.lifecycle === 'trashed') {
      return {
        opId: op.opId,
        status: 'held_revoked',
        rejectionCode: 'RECORD_TRASHED',
        rejectionReason: 'Note is trashed; local edit preserved for recovery',
        requiresQuarantine: true
      };
    }

    if (op.baseRevision !== currentRev) {
      const recoverableRevId = crypto.randomUUID();
      const conflictId = crypto.randomUUID();
      await tx.query(
        `INSERT INTO project_note_revisions (id, org_id, note_id, author_account_id, base_revision, title, content, is_conflict_copy)
         VALUES ($1, $2, $3, $4, $5, $6, $7, true)`,
        [recoverableRevId, actor.orgId, op.recordId, actor.accountId, op.baseRevision, title, content]
      );
      await tx.query(
        `INSERT INTO sync_conflicts (
           id, org_id, op_id, actor_account_id, device_id, record_kind, record_id, project_id,
           conflict_kind, authoritative_revision, authoritative_snapshot, local_base_revision,
           local_snapshot, recoverable_revision_id
         ) VALUES ($1, $2, $3, $4, $5, 'project_note', $6, $7, 'note_body_conflict', $8, $9::jsonb, $10, $11::jsonb, $12)`,
        [
          conflictId,
          actor.orgId,
          op.opId,
          actor.accountId,
          deviceId,
          op.recordId,
          projectId,
          currentRev,
          JSON.stringify({
            title: current.title,
            content: current.content,
            contentRevisionId: current.content_revision_id
          }),
          op.baseRevision,
          JSON.stringify({ title, content, projectId }),
          recoverableRevId
        ]
      );
      return {
        opId: op.opId,
        status: 'conflict',
        serverRevision: currentRev,
        conflict: {
          conflictId,
          recordKind: 'project_note',
          recordId: op.recordId,
          conflictKind: 'note_body_conflict',
          conflictingFields: ['title', 'content'],
          authoritativeRevision: currentRev,
          authoritativeContent: {
            title: current.title,
            content: current.content,
            contentRevisionId: current.content_revision_id
          },
          localContent: { title, content, projectId },
          recoverableLocalRevisionId: recoverableRevId
        },
        requiresQuarantine: false
      };
    }

    const nextRev = currentRev + 1;
    const contentRevisionId = crypto.randomUUID();
    if (hasCategoryField) {
      await tx.query(
        `UPDATE project_notes
            SET title = $1,
                content = $2,
                category_id = $3,
                row_revision = $4,
                content_revision_id = $5,
                updated_by_account_id = $6,
                updated_at = now()
          WHERE id = $7 AND org_id = $8`,
        [title, content, categoryId, nextRev, contentRevisionId, actor.accountId, op.recordId, actor.orgId]
      );
    } else {
      await tx.query(
        `UPDATE project_notes
            SET title = $1,
                content = $2,
                row_revision = $3,
                content_revision_id = $4,
                updated_by_account_id = $5,
                updated_at = now()
          WHERE id = $6 AND org_id = $7`,
        [title, content, nextRev, contentRevisionId, actor.accountId, op.recordId, actor.orgId]
      );
    }
    await tx.query(
      `INSERT INTO project_note_revisions (org_id, note_id, author_account_id, base_revision, title, content, is_conflict_copy)
       VALUES ($1, $2, $3, $4, $5, $6, false)`,
      [actor.orgId, op.recordId, actor.accountId, currentRev, title, content]
    );

    if (op.operationType === 'project_note_resolve_conflict') {
      await tx.query(
        `UPDATE sync_conflicts
            SET status = 'resolved_merged', resolved_by_op_id = $1, resolved_at = now()
          WHERE org_id = $2 AND record_id = $3 AND actor_account_id = $4 AND status = 'open'`,
        [op.opId, actor.orgId, op.recordId, actor.accountId]
      );
    }

    await tx.query(
      `INSERT INTO sync_change_log (org_id, stream_scope, record_kind, record_id, row_revision, change_kind, delta_payload)
       VALUES ($1, 'org_shared', 'project_note', $2, $3, 'upsert', $4::jsonb)`,
      [
        actor.orgId,
        op.recordId,
        nextRev,
        JSON.stringify({ id: op.recordId, projectId, title, content, contentRevisionId })
      ]
    );
    await this.auditJobs.enqueueOutbox(tx, {
      orgId: actor.orgId,
      topic: 'index_project_note_fts',
      idempotencyKey: `note:${op.recordId}:rev:${nextRev}`,
      payload: { orgId: actor.orgId, projectId, noteId: op.recordId, rowRevision: nextRev }
    });
    return {
      opId: op.opId,
      status: 'server_accepted',
      serverRevision: nextRev,
      resolvedContent: { title, content, contentRevisionId, rowRevision: nextRev },
      requiresQuarantine: false
    };
  }

  private async handleTaskOperation(
    tx: SqlExecutor,
    auth: AuthenticatedRequestContext,
    deviceId: string,
    op: SyncOperationEnvelope
  ): Promise<SyncOperationResult> {
    const actor = this.policy.toActorContext(auth);
    // Held rather than dropped: the person must still be able to see what did not sync.
    const invalid = (reason: string): SyncOperationResult => ({
      opId: op.opId,
      status: 'permanent_validation_failure',
      rejectionCode: 'VALIDATION_ERROR',
      rejectionReason: reason,
      requiresQuarantine: true
    });
    const held = (code: string, reason: string): SyncOperationResult => ({
      opId: op.opId,
      status: 'held_revoked',
      rejectionCode: code,
      rejectionReason: reason,
      requiresQuarantine: true
    });
    const fromError = (err: unknown): SyncOperationResult => {
      if (!(err instanceof DomainError)) throw err;
      return err.code === 'VALIDATION_ERROR' ? invalid(err.message) : held(err.code, err.message);
    };

    if (op.operationType === 'task_create') {
      // The record id is the creation key, so the same create sent online and through sync is one Task.
      const parsed = CreateWorkTaskRequestSchema.safeParse({
        ...op.payload,
        projectId: op.payload.projectId || null,
        idempotencyKey: op.recordId
      });
      if (!parsed.success) return invalid(parsed.error.issues[0]?.message ?? 'Invalid Task');
      try {
        const { task } = await this.taskCore.create(tx, auth, parsed.data);
        return {
          opId: op.opId,
          status: 'server_accepted',
          serverRevision: task.rowRevision,
          resolvedContent: this.taskCore.toSyncTask(actor.orgId, task),
          requiresQuarantine: false
        };
      } catch (err) {
        return fromError(err);
      }
    }

    const parsed = SyncTaskPatchSchema.safeParse(op.payload);
    if (!parsed.success) return invalid(parsed.error.issues[0]?.message ?? 'Invalid Task change');
    const patch = parsed.data;

    // Authority comes from the stored Task. A projectId in the payload is the client's claim and is ignored.
    const row = await this.taskCore.loadRow(tx, actor.orgId, op.recordId, { lock: true });
    const current = row ? (await this.taskCore.hydrate(tx, auth, [row]))[0] : undefined;
    if (!row || !current) return held('NOT_FOUND', 'This Task is unavailable');
    if (row.lifecycle === 'trashed') {
      return held('RECORD_TRASHED', 'Task is trashed; local edit held for recovery');
    }
    try {
      this.taskCore.assertScalarAuthority(current, patch);
    } catch (err) {
      return fromError(err);
    }

    const currentState: TaskScalarState = {
      title: current.title,
      description: current.description,
      status: current.status,
      startDate: current.startDate,
      dueDate: current.dueDate,
      priority: current.priority,
      fieldRevisions: current.fieldRevisions as Record<SafeScalarTaskField, number>
    };
    const conflict = async (
      conflictKind: string,
      conflictingFields: SafeScalarTaskField[]
    ): Promise<SyncOperationResult> => {
      const conflictId = crypto.randomUUID();
      const recoverableId = crypto.randomUUID();
      await tx.query(
        `INSERT INTO sync_conflicts (
           id, org_id, op_id, actor_account_id, device_id, record_kind, record_id, project_id,
           conflict_kind, authoritative_revision, authoritative_snapshot, local_base_revision,
           local_snapshot, recoverable_revision_id
         ) VALUES ($1, $2, $3, $4, $5, 'task', $6, $7, $8, $9, $10::jsonb, $11, $12::jsonb, $13)`,
        [
          conflictId,
          actor.orgId,
          op.opId,
          actor.accountId,
          deviceId,
          op.recordId,
          current.projectId,
          conflictKind,
          current.rowRevision,
          JSON.stringify(currentState),
          op.baseRevision,
          JSON.stringify(patch),
          recoverableId
        ]
      );
      return {
        opId: op.opId,
        status: 'conflict',
        serverRevision: current.rowRevision,
        conflict: {
          conflictId,
          recordKind: 'task',
          recordId: op.recordId,
          conflictKind,
          conflictingFields,
          authoritativeRevision: current.rowRevision,
          authoritativeContent: currentState as unknown as Record<string, unknown>,
          localContent: patch as unknown as Record<string, unknown>,
          recoverableLocalRevisionId: recoverableId
        },
        requiresQuarantine: false
      };
    };

    let mergedFields: SafeScalarTaskField[];
    if (op.operationType === 'task_resolve_conflict') {
      if (op.baseRevision !== current.rowRevision) return conflict('task_resolve_stale', []);
      mergedFields = changedTaskScalarFields(currentState, patch);
    } else {
      const merge = evaluateTaskScalarFieldMerge({
        current: currentState,
        patch,
        baseFieldRevisions: (op.baseFieldRevisions ?? {}) as Partial<Record<SafeScalarTaskField, number>>,
        fallbackBaseRevision: op.baseRevision
      });
      if (merge.outcome === 'conflict') {
        return conflict('task_field_conflict', merge.conflictingFields);
      }
      mergedFields = merge.bumpedFields;
      // Two separately valid edits can still combine into Start after Due; keep both for a decision.
      const dates = validateTaskDates(merge.mergedState.startDate, merge.mergedState.dueDate);
      if (!dates.valid) {
        if (patch.startDate !== undefined && patch.dueDate !== undefined) {
          return invalid(dates.reason ?? 'Invalid dates');
        }
        return conflict('task_date_conflict', ['startDate', 'dueDate']);
      }
    }

    try {
      const task = await this.taskCore.applyPatch(tx, auth, row, patch);
      if (op.operationType === 'task_resolve_conflict') {
        await tx.query(
          `UPDATE sync_conflicts
              SET status = 'resolved_merged', resolved_by_op_id = $1, resolved_at = now()
            WHERE org_id = $2 AND record_id = $3 AND actor_account_id = $4 AND status = 'open'`,
          [op.opId, actor.orgId, op.recordId, actor.accountId]
        );
      }
      return {
        opId: op.opId,
        status: 'server_accepted',
        serverRevision: task?.rowRevision ?? current.rowRevision,
        mergedFields,
        ...(task ? { resolvedContent: this.taskCore.toSyncTask(actor.orgId, task) } : {}),
        requiresQuarantine: false
      };
    } catch (err) {
      return fromError(err);
    }
  }

  private async handleBoardOperation(
    tx: SqlExecutor,
    auth: AuthenticatedRequestContext,
    deviceId: string,
    op: SyncOperationEnvelope
  ): Promise<SyncOperationResult> {
    const actor = this.policy.toActorContext(auth);
    const boardId = String(op.payload.boardId ?? op.recordId);

    const boardRes = await tx.query<{
      id: string;
      org_id: string;
      owner_account_id: string;
      layout: 'stacked' | 'grid';
      row_revision: string;
    }>(`SELECT id, org_id, owner_account_id, layout, row_revision::text FROM private_boards WHERE id = $1 FOR UPDATE`, [boardId]);

    if (boardRes.rows.length === 0) {
      return {
        opId: op.opId,
        status: 'held_revoked',
        rejectionCode: 'NOT_FOUND',
        rejectionReason: 'Target private Board does not exist',
        requiresQuarantine: true
      };
    }
    const board = boardRes.rows[0]!;
    if (board.owner_account_id !== actor.accountId || board.org_id !== actor.orgId) {
      return {
        opId: op.opId,
        status: 'held_revoked',
        rejectionCode: 'DENY_PRIVATE_OWNER_ONLY',
        rejectionReason: 'Board belongs to another account',
        requiresQuarantine: true
      };
    }

    if (op.operationType === 'board_layout_update') {
      const nextLayout = op.payload.layout === 'grid' ? 'grid' : 'stacked';
      const curRev = Number(board.row_revision);
      if (op.baseRevision !== curRev) {
        const conflictId = crypto.randomUUID();
        const recId = crypto.randomUUID();
        await tx.query(
          `INSERT INTO sync_conflicts (
             id, org_id, op_id, actor_account_id, device_id, record_kind, record_id,
             conflict_kind, authoritative_revision, authoritative_snapshot, local_base_revision,
             local_snapshot, recoverable_revision_id
           ) VALUES ($1, $2, $3, $4, $5, 'board', $6, 'board_arrangement_conflict', $7, $8::jsonb, $9, $10::jsonb, $11)`,
          [
            conflictId,
            actor.orgId,
            op.opId,
            actor.accountId,
            deviceId,
            boardId,
            curRev,
            JSON.stringify({ layout: board.layout }),
            op.baseRevision,
            JSON.stringify({ layout: nextLayout }),
            recId
          ]
        );
        return {
          opId: op.opId,
          status: 'conflict',
          serverRevision: curRev,
          conflict: {
            conflictId,
            recordKind: 'board',
            recordId: boardId,
            conflictKind: 'board_arrangement_conflict',
            conflictingFields: ['layout'],
            authoritativeRevision: curRev,
            authoritativeContent: { layout: board.layout },
            localContent: { layout: nextLayout },
            recoverableLocalRevisionId: recId
          },
          requiresQuarantine: false
        };
      }
      const nextRev = curRev + 1;
      await tx.query(
        `UPDATE private_boards SET layout = $1, row_revision = $2, updated_at = now() WHERE id = $3`,
        [nextLayout, nextRev, boardId]
      );
      await tx.query(
        `INSERT INTO sync_change_log (org_id, owner_account_id, stream_scope, record_kind, record_id, row_revision, change_kind, delta_payload)
         VALUES ($1, $2, 'account_private', 'board', $3, $4, 'upsert', $5::jsonb)`,
        [actor.orgId, actor.accountId, boardId, nextRev, JSON.stringify({ id: boardId, layout: nextLayout })]
      );
      return { opId: op.opId, status: 'server_accepted', serverRevision: nextRev, requiresQuarantine: false };
    }

    if (op.operationType === 'board_placement_remove') {
      await tx.query(
        `DELETE FROM board_placements WHERE id = $1 AND board_id = $2 AND owner_account_id = $3`,
        [op.recordId, boardId, actor.accountId]
      );
      return { opId: op.opId, status: 'server_accepted', serverRevision: 1, requiresQuarantine: false };
    }

    // board_placement_upsert (T-PERS-04 uniqueness)
    const sectionName = String(op.payload.sectionName ?? '');
    const targetKind = String(op.payload.targetKind ?? 'project') as 'project' | 'project_note' | 'task' | 'source_inclusion';
    const targetId = String(op.payload.targetId ?? '');
    const projectId = typeof op.payload.projectId === 'string' ? op.payload.projectId : targetKind === 'project' ? targetId : null;
    const sortOrder = typeof op.payload.sortOrder === 'number' ? op.payload.sortOrder : 0;

    if (projectId) {
      try {
        await this.policy.assertProjectAction(tx, auth, projectId, 'view_project');
      } catch {
        return {
          opId: op.opId,
          status: 'held_revoked',
          rejectionCode: 'ACCESS_REVOKED',
          rejectionReason: 'Target Project access no longer permits placing item',
          requiresQuarantine: true
        };
      }
    }

    const existing = await tx.query<{
      id: string;
      section_name: string;
      target_kind: 'project' | 'project_note' | 'task' | 'source_inclusion';
      target_id: string;
    }>(
      `SELECT id, section_name, target_kind, target_id FROM board_placements WHERE board_id = $1 AND owner_account_id = $2 FOR UPDATE`,
      [boardId, actor.accountId]
    );
    const check = canPlaceOnBoardSection({
      existingPlacements: existing.rows.map((r) => ({
        id: r.id,
        sectionName: r.section_name,
        targetKind: r.target_kind,
        targetId: r.target_id
      })),
      sectionName,
      targetKind,
      targetId,
      movingFromPlacementId: op.recordId
    });
    if (!check.allowed) {
      return {
        opId: op.opId,
        status: 'permanent_validation_failure',
        rejectionCode: 'DUPLICATE_BOARD_SECTION_PLACEMENT',
        rejectionReason: 'Item already placed in target Board section',
        requiresQuarantine: false
      };
    }

    const labelSnapshot = String(op.payload.labelSnapshot ?? targetKind);
    await tx.query(
      `INSERT INTO board_placements (
         id, org_id, board_id, owner_account_id, section_name, target_kind,
         target_id, project_id, label_snapshot, status, row_revision, sort_order
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'active', 1, $10)
       ON CONFLICT (id) DO UPDATE SET
         section_name = EXCLUDED.section_name,
         sort_order = EXCLUDED.sort_order,
         row_revision = board_placements.row_revision + 1,
         updated_at = now()`,
      [op.recordId, actor.orgId, boardId, actor.accountId, sectionName.trim(), targetKind, targetId, projectId, labelSnapshot, sortOrder]
    );
    return { opId: op.opId, status: 'server_accepted', serverRevision: 1, requiresQuarantine: false };
  }

  private async handleUserPinOperation(
    tx: SqlExecutor,
    auth: AuthenticatedRequestContext,
    op: SyncOperationEnvelope
  ): Promise<SyncOperationResult> {
    const actor = this.policy.toActorContext(auth);
    const targetKind = String(op.payload.targetKind ?? 'project');
    const targetId = String(op.payload.targetId ?? op.recordId);
    const projectId = typeof op.payload.projectId === 'string' ? op.payload.projectId : targetKind === 'project' ? targetId : null;

    if (op.operationType === 'user_pin_remove') {
      await tx.query(
        `DELETE FROM user_pins WHERE org_id = $1 AND owner_account_id = $2 AND target_kind = $3 AND target_id = $4`,
        [actor.orgId, actor.accountId, targetKind, targetId]
      );
      return { opId: op.opId, status: 'server_accepted', serverRevision: 1, requiresQuarantine: false };
    }

    if (projectId) {
      try {
        await this.policy.assertProjectAction(tx, auth, projectId, 'view_project');
      } catch {
        return {
          opId: op.opId,
          status: 'held_revoked',
          rejectionCode: 'ACCESS_REVOKED',
          rejectionReason: 'Target Project access revoked; Pin cannot be created',
          requiresQuarantine: true
        };
      }
    }

    const labelSnapshot = String(op.payload.labelSnapshot ?? targetKind);
    await tx.query(
      `INSERT INTO user_pins (id, org_id, owner_account_id, target_kind, target_id, project_id, label_snapshot)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       ON CONFLICT (org_id, owner_account_id, target_kind, target_id) DO UPDATE SET label_snapshot = EXCLUDED.label_snapshot`,
      [op.recordId, actor.orgId, actor.accountId, targetKind, targetId, projectId, labelSnapshot]
    );
    return { opId: op.opId, status: 'server_accepted', serverRevision: 1, requiresQuarantine: false };
  }

  private async handleWorkSpaceMetadataOperation(
    tx: SqlExecutor,
    auth: AuthenticatedRequestContext,
    deviceId: string,
    op: SyncOperationEnvelope
  ): Promise<SyncOperationResult> {
    const actor = this.policy.toActorContext(auth);
    const incRes = await tx.query<{
      id: string;
      project_id: string | null;
      section_scope: string;
    }>(
      // A Workspace file of another person is as good as missing.
      `SELECT si.id, si.project_id, si.section_scope FROM ${openFiles(auth)} si JOIN storage_connections sc ON sc.id = si.connection_id
        WHERE si.id = $1 AND si.org_id = $2 AND (si.project_id IS NOT NULL OR si.section_scope = 'organisation_library' OR sc.owner_account_id = $3)`,
      [op.recordId, actor.orgId, actor.accountId]
    );
    const inc = incRes.rows[0];
    if (!inc || (inc.section_scope === 'organisation_library' && actor.role === 'member')) {
      return {
        opId: op.opId,
        status: 'permanent_validation_failure',
        rejectionCode: 'NOT_FOUND',
        rejectionReason: 'Work Space source inclusion not found',
        requiresQuarantine: false
      };
    }

    if (inc.project_id) {
      try {
        await this.policy.assertProjectAction(tx, auth, inc.project_id, 'manage_sources');
      } catch (err) {
        const domErr = err instanceof DomainError ? err : null;
        return {
          opId: op.opId,
          status: 'held_revoked',
          rejectionCode: domErr?.code ?? 'ACCESS_REVOKED',
          rejectionReason: domErr?.message ?? 'Work Space edit permission revoked',
          requiresQuarantine: true
        };
      }
    }

    if (typeof op.payload.stage === 'string' && op.payload.stage.trim()) {
      await tx.query('SELECT id FROM organisations WHERE id = $1 FOR SHARE', [actor.orgId]);
    }
    const curRes = await tx.query<{
      description: string | null;
      stage: string | null;
      progress: WorkSpaceProgress | null;
      reference_number: string | null;
      row_revision: string;
      field_revisions: Record<SafeWorkSpaceMetaField, number>;
    }>(
      `SELECT description, stage, progress, reference_number, row_revision::text, field_revisions
         FROM section_file_contexts
        WHERE inclusion_id = $1 AND org_id = $2
        FOR UPDATE`,
      [op.recordId, actor.orgId]
    );

    const cur = curRes.rows[0];
    const curRev = Number(cur?.row_revision ?? '1');
    const currentState: WorkSpaceMetadataScalarState = {
      description: cur?.description ?? null,
      stage: cur?.stage ?? null,
      progress: cur?.progress ?? null,
      referenceNumber: cur?.reference_number ?? null,
      fieldRevisions: cur?.field_revisions ?? {
        description: 1,
        stage: 1,
        progress: 1,
        referenceNumber: 1
      }
    };

    const patch: Partial<Omit<WorkSpaceMetadataScalarState, 'fieldRevisions'>> = {};
    if (op.payload.description !== undefined) {
      patch.description = op.payload.description === null ? null : String(op.payload.description);
    }
    if (op.payload.stage !== undefined) {
      let cleanStage = op.payload.stage === null ? null : String(op.payload.stage).trim() || null;
      if (cleanStage) {
        const validStage = await tx.query<{ label: string }>(
          `SELECT label FROM org_work_space_stages WHERE org_id = $1 AND is_active = true AND (label = $2 OR $2 = ANY(previous_labels))`,
          [actor.orgId, cleanStage]
        );
        if (validStage.rows.length === 0) {
          return {
            opId: op.opId,
            status: 'permanent_validation_failure',
            rejectionCode: 'INVALID_STAGE',
            rejectionReason: `Stage '${cleanStage}' is not approved by the Organisation`,
            requiresQuarantine: false
          };
        }
        cleanStage = validStage.rows[0]!.label;
      }
      patch.stage = cleanStage;
    }
    if (op.payload.progress !== undefined) {
      patch.progress = (op.payload.progress ?? null) as WorkSpaceProgress | null;
    }
    if (op.payload.referenceNumber !== undefined) {
      patch.referenceNumber =
        op.payload.referenceNumber === null ? null : String(op.payload.referenceNumber);
    }

    if (op.operationType === 'section_file_context_resolve_conflict') {
      const nextRev = cur ? curRev + 1 : 1;
      const resolvedState: WorkSpaceMetadataScalarState = {
        description: patch.description !== undefined ? patch.description : currentState.description,
        stage: patch.stage !== undefined ? patch.stage : currentState.stage,
        progress: patch.progress !== undefined ? patch.progress : currentState.progress,
        referenceNumber:
          patch.referenceNumber !== undefined ? patch.referenceNumber : currentState.referenceNumber,
        fieldRevisions: {
          description: currentState.fieldRevisions.description + 1,
          stage: currentState.fieldRevisions.stage + 1,
          progress: currentState.fieldRevisions.progress + 1,
          referenceNumber: currentState.fieldRevisions.referenceNumber + 1
        }
      };
      await tx.query(
        `INSERT INTO section_file_contexts (
           org_id, inclusion_id, description, stage, progress, reference_number, row_revision, field_revisions, updated_at, updated_by_account_id
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, now(), $9)
         ON CONFLICT (inclusion_id) DO UPDATE SET
           description = EXCLUDED.description,
           stage = EXCLUDED.stage,
           progress = EXCLUDED.progress,
           reference_number = EXCLUDED.reference_number,
           row_revision = EXCLUDED.row_revision,
           field_revisions = EXCLUDED.field_revisions,
           updated_at = now(), updated_by_account_id = EXCLUDED.updated_by_account_id`,
        [
          actor.orgId,
          op.recordId,
          resolvedState.description,
          resolvedState.stage,
          resolvedState.progress,
          resolvedState.referenceNumber,
          nextRev,
          JSON.stringify(resolvedState.fieldRevisions),
          actor.accountId
        ]
      );
      return {
        opId: op.opId,
        status: 'server_accepted',
        serverRevision: nextRev,
        resolvedContent: { ...resolvedState, rowRevision: nextRev },
        requiresQuarantine: false
      };
    }

    const mergeRes = evaluateWorkSpaceMetadataFieldMerge({
      current: currentState,
      patch,
      baseFieldRevisions: (op.baseFieldRevisions ?? {}) as Partial<Record<SafeWorkSpaceMetaField, number>>,
      fallbackBaseRevision: op.baseRevision
    });

    if (mergeRes.outcome === 'conflict') {
      const conflictId = crypto.randomUUID();
      const recoverableId = crypto.randomUUID();
      await tx.query(
        `INSERT INTO sync_conflicts (
           id, org_id, op_id, actor_account_id, device_id, record_kind, record_id, project_id,
           conflict_kind, authoritative_revision, authoritative_snapshot, local_base_revision,
           local_snapshot, recoverable_revision_id
         ) VALUES ($1, $2, $3, $4, $5, 'section_file_context', $6, $7, 'work_space_metadata_conflict', $8, $9::jsonb, $10, $11::jsonb, $12)`,
        [
          conflictId,
          actor.orgId,
          op.opId,
          actor.accountId,
          deviceId,
          op.recordId,
          inc.project_id,
          curRev,
          JSON.stringify(currentState),
          op.baseRevision,
          JSON.stringify({ ...patch, conflictingFields: mergeRes.conflictingFields }),
          recoverableId
        ]
      );
      return {
        opId: op.opId,
        status: 'conflict',
        serverRevision: curRev,
        conflict: {
          conflictId,
          recordKind: 'section_file_context',
          recordId: op.recordId,
          conflictKind: 'work_space_metadata_conflict',
          conflictingFields: mergeRes.conflictingFields,
          authoritativeRevision: curRev,
          authoritativeContent: currentState as unknown as Record<string, unknown>,
          localContent: patch as unknown as Record<string, unknown>,
          recoverableLocalRevisionId: recoverableId
        },
        requiresQuarantine: false
      };
    }

    const nextRev = cur ? curRev + 1 : 1;
    const merged = mergeRes.mergedState;
    await tx.query(
      `INSERT INTO section_file_contexts (
         org_id, inclusion_id, description, stage, progress, reference_number, row_revision, field_revisions, updated_at, updated_by_account_id
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, now(), $9)
       ON CONFLICT (inclusion_id) DO UPDATE SET
         description = EXCLUDED.description,
         stage = EXCLUDED.stage,
         progress = EXCLUDED.progress,
         reference_number = EXCLUDED.reference_number,
         row_revision = EXCLUDED.row_revision,
         field_revisions = EXCLUDED.field_revisions,
         updated_at = now(), updated_by_account_id = EXCLUDED.updated_by_account_id`,
      [
        actor.orgId,
        op.recordId,
        merged.description,
        merged.stage,
        merged.progress,
        merged.referenceNumber,
        nextRev,
        JSON.stringify(merged.fieldRevisions),
        actor.accountId
      ]
    );
    return {
      opId: op.opId,
      status: 'server_accepted',
      serverRevision: nextRev,
      mergedFields: mergeRes.bumpedFields,
      resolvedContent: { ...merged, rowRevision: nextRev },
      requiresQuarantine: false
    };
  }

  async pullDeltas(
    auth: AuthenticatedRequestContext,
    cursorRaw: string | undefined,
    limitRaw: number
  ): Promise<SyncPullResponse> {
    const actor = this.policy.toActorContext(auth);
    const limit = Math.min(Math.max(limitRaw || 50, 1), 200);

    const watermarkRes = await this.db.query<{ earliest_valid_seq: string }>(
      `SELECT earliest_valid_seq::text FROM sync_stream_watermarks WHERE org_id = $1`,
      [actor.orgId]
    );
    const earliestValidSeq = Number(watermarkRes.rows[0]?.earliest_valid_seq ?? '0');

    let sinceSeq = 0;
    if (cursorRaw) {
      const match = /^seq:(\d+):epoch:(\d+)$/.exec(cursorRaw);
      if (!match) {
        throw new DomainError('CURSOR_REBOOTSTRAP_REQUIRED', 'Invalid sync cursor; rebootstrap required');
      }
      sinceSeq = Number(match[1]);
      const cursorEpoch = Number(match[2]);
      if (cursorEpoch !== auth.activeMembership!.authorizationEpoch) {
        throw new DomainError(
          'CURSOR_REBOOTSTRAP_REQUIRED',
          'Authorization epoch changed; client must rebootstrap scoped state'
        );
      }
      if (sinceSeq < earliestValidSeq) {
        throw new DomainError(
          'CURSOR_REBOOTSTRAP_REQUIRED',
          'Sync cursor compacted past retention window; client must rebootstrap scoped state'
        );
      }
    }

    const rowsRes = await this.db.query<{
      seq: string;
      stream_scope: 'org_shared' | 'account_private';
      owner_account_id: string | null;
      record_kind: SyncPushRequest['operations'][number]['recordKind'];
      record_id: string;
      row_revision: string;
      change_kind: 'upsert' | 'tombstone' | 'redaction_directive';
      delta_payload: Record<string, unknown> | null;
      redaction_reason: string | null;
      created_at: string;
    }>(
      `SELECT seq::text, stream_scope, owner_account_id, record_kind, record_id,
              row_revision::text, change_kind, delta_payload, redaction_reason, created_at::text
         FROM sync_change_log
        WHERE org_id = $1
          AND seq > $2
          AND (stream_scope = 'org_shared' OR owner_account_id = $3)
        -- With the table named, or the text of the answer is sorted: 1, 10, 100, 2. A page then skips changes for good.
        ORDER BY sync_change_log.seq ASC
        LIMIT $4`,
      [actor.orgId, sinceSeq, actor.accountId, limit + 1]
    );

    const hasMore = rowsRes.rows.length > limit;
    const sliced = rowsRes.rows.slice(0, limit);
    const permittedEntries: SyncPullResponse['entries'] = [];
    let lastSeq = sinceSeq;

    for (const row of sliced) {
      lastSeq = Number(row.seq);
      if (row.record_kind === 'task' && row.change_kind === 'upsert') {
        // Send the Task as this person may see it now, never the copy that was current when it changed.
        const task = await this.taskCore.getVisible(null, auth, row.record_id);
        const visible = task?.lifecycle === 'active';
        permittedEntries.push({
          seq: lastSeq,
          streamScope: row.stream_scope,
          recordKind: 'task',
          recordId: row.record_id,
          rowRevision: visible ? task.rowRevision : 0,
          changeKind: visible ? 'upsert' : 'redaction_directive',
          payload: visible ? this.taskCore.toSyncTask(actor.orgId, task) : null,
          ...(visible ? {} : { redactionReason: 'task_unavailable' }),
          occurredAt: toIsoStringSafe(row.created_at, Date.now())
        });
        continue;
      }
      let payload = row.delta_payload;
      if (row.change_kind !== 'redaction_directive') {
        const targetProjectId =
          row.record_kind === 'project' || row.record_kind === 'project_about'
            ? row.record_id
            : row.record_kind === 'project_note'
              ? String((row.delta_payload as { projectId?: string } | null)?.projectId ?? '')
              : '';

        if (targetProjectId) {
          const { effective } = await this.policy.resolveEffectiveProjectAccess(
            null,
            auth,
            targetProjectId
          );
          if (effective.level === 'none') {
            permittedEntries.push({
              seq: lastSeq,
              streamScope: row.stream_scope,
              recordKind: row.record_kind,
              recordId: row.record_id,
              rowRevision: 0,
              changeKind: 'redaction_directive',
              payload: null,
              redactionReason: 'project_access_revoked',
              occurredAt: toIsoStringSafe(row.created_at, Date.now())
            });
            continue;
          }
          // Access differs per reader, so it is added here and never stored in the shared log entry.
          if (row.record_kind === 'project' && row.change_kind === 'upsert' && (payload?.lifecycle ?? 'active') === 'active') {
            payload = { ...payload, effectiveAccess: effective.level, provenance: effective.provenance };
          }
        }
      }

      permittedEntries.push({
        seq: lastSeq,
        streamScope: row.stream_scope,
        recordKind: row.record_kind,
        recordId: row.record_id,
        rowRevision: Number(row.row_revision),
        changeKind: row.change_kind,
        payload,
        ...(row.redaction_reason ? { redactionReason: row.redaction_reason } : {}),
        occurredAt: toIsoStringSafe(row.created_at, Date.now())
      });
    }

    const nextCursor = `seq:${lastSeq}:epoch:${auth.activeMembership!.authorizationEpoch}`;
    return {
      orgId: actor.orgId,
      cursor: cursorRaw ?? `seq:0:epoch:${auth.activeMembership!.authorizationEpoch}`,
      nextCursor,
      hasMore,
      authorizationEpoch: auth.activeMembership!.authorizationEpoch,
      entries: permittedEntries
    };
  }

  async bootstrap(auth: AuthenticatedRequestContext): Promise<SyncBootstrapResponse> {
    const actor = this.policy.toActorContext(auth);
    const nowIso = new Date().toISOString();
    const maxSeqRes = await this.db.query<{ max_seq: string }>(
      'SELECT COALESCE(MAX(seq), 0)::text AS max_seq FROM sync_change_log WHERE org_id = $1',
      [actor.orgId]
    );
    const seq = maxSeqRes.rows[0]?.max_seq ?? '0';

    const secRes = await this.db.query<{ id: string; org_id: string; name: string; sort_order: number; row_revision: string }>(
      `SELECT id, org_id, name, sort_order, row_revision::text
         FROM project_sections WHERE org_id = $1 AND deleted_at IS NULL ORDER BY sort_order ASC, name ASC`,
      [actor.orgId]
    );
    const subRes = await this.db.query<{ id: string; org_id: string; section_id: string; parent_subsection_id: string | null; name: string; sort_order: number; row_revision: string }>(
      `SELECT id, org_id, section_id, parent_subsection_id, name, sort_order, row_revision::text
         FROM project_subsections WHERE org_id = $1 AND deleted_at IS NULL ORDER BY sort_order ASC, name ASC`,
      [actor.orgId]
    );

    const projRes = await this.db.query<{
      id: string;
      org_id: string;
      name: string;
      section_id: string | null;
      subsection_id: string | null;
      thumbnail_url: string | null;
      about_content: string;
      about_revision: string;
      hierarchy_revision: string;
      lifecycle: 'active' | 'archived' | 'trashed';
      trashed_at: string | null;
      row_revision: string;
    }>(
      `SELECT id, org_id, name, section_id, subsection_id, thumbnail_url, about_content,
              about_revision::text, hierarchy_revision::text, lifecycle, trashed_at::text, row_revision::text
         FROM projects WHERE org_id = $1`,
      [actor.orgId]
    );

    const projects: SyncBootstrapResponse['projects'] = [];
    const allowedProjectIds: string[] = [];

    for (const p of projRes.rows) {
      const { effective } = await this.policy.resolveEffectiveProjectAccess(null, auth, p.id);
      if (effective.level === 'none') {
        continue;
      }
      if (p.lifecycle === 'trashed' && effective.level !== 'full') {
        continue;
      }
      if (p.lifecycle !== 'trashed') {
        allowedProjectIds.push(p.id);
      }
      projects.push({
        id: p.id,
        orgId: p.org_id,
        name: p.name,
        sectionId: p.section_id,
        subsectionId: p.subsection_id,
        thumbnailUrl: p.thumbnail_url,
        aboutContent: p.about_content,
        aboutRevision: Number(p.about_revision),
        hierarchyRevision: Number(p.hierarchy_revision),
        lifecycle: p.lifecycle,
        trashedAt: p.trashed_at,
        rowRevision: Number(p.row_revision),
        effectiveAccess: effective.level,
        personallyInvolved: effective.personallyInvolved,
        provenance: effective.provenance
      });
    }

    const notes: SyncBootstrapResponse['notes'] = [];
    const tasks = await this.taskCore.listForSync(auth, allowedProjectIds);
    if (allowedProjectIds.length > 0) {
      const noteRes = await this.db.query<{
        id: string;
        org_id: string;
        project_id: string;
        title: string;
        content: string;
        category_id: string | null;
        category_name: string | null;
        lifecycle: 'active' | 'trashed';
        trashed_at: string | null;
        row_revision: string;
        content_revision_id: string;
        updated_at: string;
      }>(
        `SELECT n.id, n.org_id, n.project_id, n.title, n.content,
                n.category_id, c.name AS category_name, n.lifecycle, n.trashed_at::text,
                n.row_revision::text, n.content_revision_id, n.updated_at::text
           FROM project_notes n
           LEFT JOIN project_note_categories c ON c.id = n.category_id AND c.org_id = n.org_id
          WHERE n.org_id = $1 AND n.project_id = ANY($2::uuid[])`,
        [actor.orgId, allowedProjectIds]
      );
      for (const n of noteRes.rows) {
        notes.push({
          id: n.id,
          orgId: n.org_id,
          projectId: n.project_id,
          title: n.title,
          content: n.content,
          categoryId: n.category_id,
          categoryName: n.category_name,
          lifecycle: n.lifecycle,
          trashedAt: n.trashed_at,
          rowRevision: Number(n.row_revision),
          contentRevisionId: n.content_revision_id,
          updatedAt: n.updated_at
        });
      }
    }

    const boardRes = await this.db.query<{
      id: string;
      org_id: string;
      name: string;
      description: string;
      layout: 'stacked' | 'grid';
      row_revision: string;
    }>(
      `SELECT id, org_id, name, description, layout, row_revision::text
         FROM private_boards
        WHERE org_id = $1 AND owner_account_id = $2`,
      [actor.orgId, actor.accountId]
    );
    const placementRes = await this.db.query<{
      id: string;
      board_id: string;
      section_name: string;
      target_kind: 'project' | 'project_note' | 'task' | 'source_inclusion';
      target_id: string;
      project_id: string | null;
      label_snapshot: string;
      status: 'active' | 'unavailable';
      unavailable_reason: string | null;
      row_revision: string;
      sort_order: number;
    }>(
      `SELECT id, board_id, section_name, target_kind, target_id, project_id, label_snapshot,
              status, unavailable_reason, row_revision::text, sort_order
         FROM board_placements
        WHERE org_id = $1 AND owner_account_id = $2 AND NOT ${isClosedFile(auth, 'target_id')}
        ORDER BY section_name ASC, sort_order ASC`,
      [actor.orgId, actor.accountId]
    );
    const placementsByBoard = new Map<string, NonNullable<SyncBootstrapResponse['boards']>[number]['placements']>();
    for (const bp of placementRes.rows) {
      const list = placementsByBoard.get(bp.board_id) ?? [];
      list.push({
        id: bp.id,
        sectionName: bp.section_name,
        targetKind: bp.target_kind,
        targetId: bp.target_id,
        projectId: bp.project_id,
        labelSnapshot: bp.status === 'unavailable' ? 'Unavailable item' : bp.label_snapshot,
        status: bp.status,
        unavailableReason: bp.unavailable_reason,
        rowRevision: Number(bp.row_revision),
        sortOrder: bp.sort_order
      });
      placementsByBoard.set(bp.board_id, list);
    }

    const pinRes = await this.db.query<{
      id: string;
      target_kind: 'project' | 'project_note' | 'board' | 'task' | 'source_inclusion';
      target_id: string;
      project_id: string | null;
      label_snapshot: string;
      created_at: string;
    }>(
      `SELECT id, target_kind, target_id, project_id, label_snapshot, created_at::text
         FROM user_pins WHERE org_id = $1 AND owner_account_id = $2 AND NOT ${isClosedFile(auth, 'target_id')} ORDER BY created_at DESC`,
      [actor.orgId, actor.accountId]
    );

    const entitlementVerifiedThrough = auth.activeMembership!.entitlementVerifiedThrough
      ? toIsoStringSafe(auth.activeMembership!.entitlementVerifiedThrough, Date.now())
      : null;

    return {
      orgId: actor.orgId,
      cursor: `seq:${seq}:epoch:${auth.activeMembership!.authorizationEpoch}`,
      authorizationEpoch: auth.activeMembership!.authorizationEpoch,
      orgLifecycle: auth.activeMembership!.orgLifecycle,
      serverTime: nowIso,
      entitlementVerifiedThrough,
      sections: secRes.rows.map((s) => ({
        id: s.id,
        orgId: s.org_id,
        name: s.name,
        sortOrder: s.sort_order,
        rowRevision: Number(s.row_revision)
      })),
      subsections: subRes.rows.map((s) => ({
        id: s.id,
        orgId: s.org_id,
        sectionId: s.section_id,
        parentSubsectionId: s.parent_subsection_id,
        name: s.name,
        sortOrder: s.sort_order,
        rowRevision: Number(s.row_revision)
      })),
      projects,
      notes,
      tasks,
      boards: boardRes.rows.map((b) => ({
        id: b.id,
        orgId: b.org_id,
        name: b.name,
        description: b.description,
        layout: b.layout,
        rowRevision: Number(b.row_revision),
        placements: placementsByBoard.get(b.id) ?? []
      })),
      pins: pinRes.rows.map((p) => ({
        id: p.id,
        targetKind: p.target_kind,
        targetId: p.target_id,
        projectId: p.project_id,
        labelSnapshot: p.label_snapshot,
        createdAt: toIsoStringSafe(p.created_at, Date.now())
      }))
    };
  }

  async listOpenConflicts(auth: AuthenticatedRequestContext) {
    const actor = this.policy.toActorContext(auth);
    const res = await this.db.query<{
      id: string;
      op_id: string;
      record_kind: string;
      record_id: string;
      project_id: string | null;
      conflict_kind: string;
      authoritative_revision: string;
      authoritative_snapshot: Record<string, unknown>;
      local_base_revision: string;
      local_snapshot: Record<string, unknown>;
      recoverable_revision_id: string | null;
      created_at: string;
    }>(
      `SELECT id, op_id, record_kind, record_id, project_id, conflict_kind,
              authoritative_revision::text, authoritative_snapshot, local_base_revision::text,
              local_snapshot, recoverable_revision_id, created_at::text
         FROM sync_conflicts
        WHERE org_id = $1 AND actor_account_id = $2 AND status = 'open'
        ORDER BY created_at DESC`,
      [actor.orgId, actor.accountId]
    );

    const visible = [];
    for (const c of res.rows) {
      if (c.record_kind === 'task') {
        if (!(await this.taskCore.getVisible(null, auth, c.record_id))) continue;
      } else if (c.project_id) {
        try {
          await this.policy.assertProjectAction(null, auth, c.project_id, 'view_project');
        } catch {
          continue; // Never leak conflict snapshots after Project access revocation!
        }
      }
      visible.push({
        conflictId: c.id,
        opId: c.op_id,
        recordKind: c.record_kind,
        recordId: c.record_id,
        projectId: c.project_id,
        conflictKind: c.conflict_kind,
        authoritativeRevision: Number(c.authoritative_revision),
        authoritativeSnapshot: c.authoritative_snapshot,
        localBaseRevision: Number(c.local_base_revision),
        localSnapshot: c.local_snapshot,
        recoverableRevisionId: c.recoverable_revision_id,
        createdAt: toIsoStringSafe(c.created_at, Date.now())
      });
    }
    return { conflicts: visible };
  }

  async resolveConflict(
    auth: AuthenticatedRequestContext,
    conflictId: string,
    input: ResolveSyncConflictRequest
  ) {
    const actor = this.policy.toActorContext(auth);
    return this.db.withTransaction(async (tx) => {
      const cRes = await tx.query<{
        id: string;
        record_kind: string;
        record_id: string;
        project_id: string | null;
        status: string;
        authoritative_revision: string;
        local_snapshot: Record<string, unknown>;
      }>(
        `SELECT id, record_kind, record_id, project_id, status, authoritative_revision::text, local_snapshot
           FROM sync_conflicts
          WHERE id = $1 AND org_id = $2 AND actor_account_id = $3
          FOR UPDATE`,
        [conflictId, actor.orgId, actor.accountId]
      );
      if (cRes.rows.length === 0) {
        throw new DomainError('NOT_FOUND', 'Conflict record not found');
      }
      const conflict = cRes.rows[0]!;
      if (conflict.status !== 'open') {
        throw new DomainError('CONFLICT', 'This was decided already.');
      }
      if (conflict.record_kind === 'task') {
        // Applying a local version is authorised field by field in handleTaskOperation.
        if (!(await this.taskCore.getVisible(tx, auth, conflict.record_id))) {
          throw new DomainError('FORBIDDEN', 'This Task is unavailable');
        }
      } else if (conflict.project_id) {
        await this.policy.assertProjectAction(tx, auth, conflict.project_id, 'edit_content');
      }

      if (input.resolution === 'keep_authoritative') {
        await tx.query(
          `UPDATE sync_conflicts SET status = 'resolved_authoritative', resolved_by_op_id = $1, resolved_at = now() WHERE id = $2`,
          [input.newOpId, conflictId]
        );
        if (conflict.record_kind === 'task') {
          await this.taskCore.announce(tx, actor.orgId, conflict.record_id);
        }
        return {
          resolved: true as const,
          status: 'resolved_authoritative' as const,
          recordRevision: Number(conflict.authoritative_revision)
        };
      }

      const targetStatus =
        input.resolution === 'apply_local'
          ? ('resolved_local' as const)
          : ('resolved_merged' as const);

      // apply_local or apply_merged -> construct resolved operation with new opId
      const localSnap = conflict.local_snapshot as { title?: string; content?: string; projectId?: string };
      if (conflict.record_kind === 'project_about') {
        const projRes = await tx.query<{ about_revision: string }>(
          `SELECT about_revision::text FROM projects WHERE id = $1 AND org_id = $2`,
          [conflict.record_id, actor.orgId]
        );
        const curRev = Number(projRes.rows[0]?.about_revision ?? conflict.authoritative_revision);
        const payload = {
          projectId: conflict.record_id,
          content: input.mergedContent ?? localSnap.content ?? ''
        };
        const op: SyncOperationEnvelope = {
          opId: input.newOpId,
          deviceId: input.deviceId,
          actorAccountId: actor.accountId,
          orgId: actor.orgId,
          activationGeneration: actor.activationGeneration,
          recordKind: 'project_about',
          recordId: conflict.record_id,
          baseRevision: curRev,
          operationType: 'project_about_resolve_conflict',
          payload,
          payloadDigest: computePayloadDigest(payload),
          dependsOn: [],
          schemaVersion: 1,
          clientCreatedAt: new Date().toISOString()
        };
        const result = await this.admitSingleOperation(tx, auth, input.deviceId, op, new Map());
        if (result.status === 'server_accepted') {
          await tx.query(
            `UPDATE sync_conflicts
                SET status = $1, resolved_by_op_id = $2, resolved_at = now()
              WHERE id = $3`,
            [targetStatus, input.newOpId, conflictId]
          );
        }
        return {
          resolved: result.status === 'server_accepted',
          status: result.status === 'server_accepted' ? targetStatus : ('open' as const),
          recordRevision: result.serverRevision ?? null,
          result
        };
      }

      if (conflict.record_kind === 'project_note') {
        const noteRes = await tx.query<{ row_revision: string }>(
          `SELECT row_revision::text FROM project_notes WHERE id = $1 AND org_id = $2`,
          [conflict.record_id, actor.orgId]
        );
        const curRev = Number(noteRes.rows[0]?.row_revision ?? conflict.authoritative_revision);
        const payload = {
          projectId: conflict.project_id ?? localSnap.projectId,
          title: input.mergedTitle ?? localSnap.title ?? 'Resolved Note',
          content: input.mergedContent ?? localSnap.content ?? ''
        };
        const op: SyncOperationEnvelope = {
          opId: input.newOpId,
          deviceId: input.deviceId,
          actorAccountId: actor.accountId,
          orgId: actor.orgId,
          activationGeneration: actor.activationGeneration,
          recordKind: 'project_note',
          recordId: conflict.record_id,
          baseRevision: curRev,
          operationType: 'project_note_resolve_conflict',
          payload,
          payloadDigest: computePayloadDigest(payload),
          dependsOn: [],
          schemaVersion: 1,
          clientCreatedAt: new Date().toISOString()
        };
        const result = await this.admitSingleOperation(tx, auth, input.deviceId, op, new Map());
        if (result.status === 'server_accepted') {
          await tx.query(
            `UPDATE sync_conflicts
                SET status = $1, resolved_by_op_id = $2, resolved_at = now()
              WHERE id = $3`,
            [targetStatus, input.newOpId, conflictId]
          );
        }
        return {
          resolved: result.status === 'server_accepted',
          status: result.status === 'server_accepted' ? targetStatus : ('open' as const),
          recordRevision: result.serverRevision ?? null,
          result
        };
      }

      if (conflict.record_kind === 'task') {
        const taskRes = await tx.query<{ row_revision: string }>(
          `SELECT row_revision::text FROM continuity_task_records WHERE id = $1 AND org_id = $2`,
          [conflict.record_id, actor.orgId]
        );
        const curRev = Number(taskRes.rows[0]?.row_revision ?? conflict.authoritative_revision);
        const payload = { ...conflict.local_snapshot, ...(input.mergedTaskPatch ?? {}) };
        const op: SyncOperationEnvelope = {
          opId: input.newOpId,
          deviceId: input.deviceId,
          actorAccountId: actor.accountId,
          orgId: actor.orgId,
          activationGeneration: actor.activationGeneration,
          recordKind: 'task',
          recordId: conflict.record_id,
          baseRevision: curRev,
          operationType: 'task_resolve_conflict',
          payload,
          payloadDigest: computePayloadDigest(payload),
          dependsOn: [],
          schemaVersion: 1,
          clientCreatedAt: new Date().toISOString()
        };
        const result = await this.admitSingleOperation(tx, auth, input.deviceId, op, new Map());
        if (result.status === 'server_accepted') {
          await tx.query(
            `UPDATE sync_conflicts
                SET status = $1, resolved_by_op_id = $2, resolved_at = now()
              WHERE id = $3`,
            [targetStatus, input.newOpId, conflictId]
          );
        }
        return {
          resolved: result.status === 'server_accepted',
          status: result.status === 'server_accepted' ? targetStatus : ('open' as const),
          recordRevision: result.serverRevision ?? null,
          result
        };
      }

      if (conflict.record_kind === 'section_file_context') {
        const metaRes = await tx.query<{ row_revision: string }>(
          `SELECT row_revision::text FROM section_file_contexts WHERE inclusion_id = $1 AND org_id = $2`,
          [conflict.record_id, actor.orgId]
        );
        const curRev = Number(metaRes.rows[0]?.row_revision ?? conflict.authoritative_revision);
        const payload = {
          projectId: conflict.project_id,
          ...conflict.local_snapshot,
          ...(input.mergedWorkSpaceMetadataPatch ?? {})
        };
        const op: SyncOperationEnvelope = {
          opId: input.newOpId,
          deviceId: input.deviceId,
          actorAccountId: actor.accountId,
          orgId: actor.orgId,
          activationGeneration: actor.activationGeneration,
          recordKind: 'section_file_context',
          recordId: conflict.record_id,
          baseRevision: curRev,
          operationType: 'section_file_context_resolve_conflict',
          payload,
          payloadDigest: computePayloadDigest(payload),
          dependsOn: [],
          schemaVersion: 1,
          clientCreatedAt: new Date().toISOString()
        };
        const result = await this.admitSingleOperation(tx, auth, input.deviceId, op, new Map());
        if (result.status === 'server_accepted') {
          await tx.query(
            `UPDATE sync_conflicts
                SET status = $1, resolved_by_op_id = $2, resolved_at = now()
              WHERE id = $3`,
            [targetStatus, input.newOpId, conflictId]
          );
        }
        return {
          resolved: result.status === 'server_accepted',
          status: result.status === 'server_accepted' ? targetStatus : ('open' as const),
          recordRevision: result.serverRevision ?? null,
          result
        };
      }

      await tx.query(
        `UPDATE sync_conflicts SET status = $1, resolved_by_op_id = $2, resolved_at = now() WHERE id = $3`,
        [targetStatus, input.newOpId, conflictId]
      );
      return {
        resolved: true as const,
        status: targetStatus,
        recordRevision: Number(conflict.authoritative_revision)
      };
    });
  }

  /**
   * Moves old sync_operations entries into compact tombstones and advances earliest_valid_seq
   * so expired sync cursors deterministically receive CURSOR_REBOOTSTRAP_REQUIRED (Tech §35.4).
   */
  async compactSyncLedger(auth: AuthenticatedRequestContext, upToSeq: number) {
    const actor = this.policy.toActorContext(auth);
    this.policy.assertOrgAction(auth, actor.orgId, 'manage_members');

    return this.db.withTransaction(async (tx) => {
      await tx.query(
        `INSERT INTO sync_stream_watermarks (org_id, earliest_valid_seq, compacted_at)
         VALUES ($1, $2, now())
         ON CONFLICT (org_id) DO UPDATE SET
           earliest_valid_seq = GREATEST(sync_stream_watermarks.earliest_valid_seq, EXCLUDED.earliest_valid_seq),
           compacted_at = now()`,
        [actor.orgId, upToSeq]
      );

      const archived = await tx.query<{ op_id: string }>(
        `INSERT INTO sync_compacted_op_tombstones (issuer_account_id, device_id, op_id, org_id)
         SELECT issuer_account_id, device_id, op_id, org_id
           FROM sync_operations
          WHERE org_id = $1 AND expires_at < now()
         ON CONFLICT DO NOTHING
         RETURNING op_id`,
        [actor.orgId]
      );

      await tx.query(
        `DELETE FROM sync_operations WHERE org_id = $1 AND expires_at < now()`,
        [actor.orgId]
      );

      return { earliestValidSeq: upToSeq, compactedOpsCount: archived.rows.length };
    });
  }

  async issueOfflineLease(
    auth: AuthenticatedRequestContext,
    deviceId: string,
    orgId: string
  ): Promise<OfflineLeaseDto> {
    const actor = this.policy.toActorContext(auth);
    if (orgId !== actor.orgId) {
      throw new DomainError('CROSS_ORG_ISOLATION_VIOLATION', 'Organisation mismatch');
    }
    const orgLifecycle = auth.activeMembership!.orgLifecycle;
    if (orgLifecycle === 'pending_deletion' || orgLifecycle === 'deleted') {
      throw new DomainError('ORG_PENDING_DELETION', 'Offline leases cannot be issued during deletion');
    }

    const nowMs = Date.now();
    const issuedAt = new Date(nowMs).toISOString();
    const entitlementExpiresAt = toIsoStringSafe(auth.activeMembership!.entitlementVerifiedThrough, nowMs);
    const expiresAt = computeOfflineLeaseExpiryIso(nowMs, entitlementExpiresAt);
    const leaseId = crypto.randomUUID();
    const leaseBody: Omit<OfflineLeaseDto, 'signature'> = {
      leaseId,
      accountId: actor.accountId,
      orgId: actor.orgId,
      membershipId: actor.membershipId,
      activationGeneration: actor.activationGeneration,
      deviceId,
      issuedAt,
      expiresAt,
      entitlementExpiresAt,
      authorizationEpoch: auth.activeMembership!.authorizationEpoch,
      signatureKeyId: LEASE_HMAC_KEY_ID
    };
    const signature = signOfflineLeaseBody(leaseBody);

    await this.db.query(
      `INSERT INTO offline_leases (
         lease_id, account_id, org_id, membership_id, activation_generation, device_id,
         issued_at, expires_at, entitlement_expires_at, authorization_epoch, signature_key_id, signature
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
      [
        leaseId,
        actor.accountId,
        actor.orgId,
        actor.membershipId,
        actor.activationGeneration,
        deviceId,
        issuedAt,
        expiresAt,
        entitlementExpiresAt,
        auth.activeMembership!.authorizationEpoch,
        LEASE_HMAC_KEY_ID,
        signature
      ]
    );

    return { ...leaseBody, signature };
  }
}

@Controller('v1/sync')
@UseGuards(AuthContextGuard)
export class SyncController {
  constructor(private readonly syncService: SyncService) {}

  @Post('push')
  push(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Body(new ZodValidationPipe(SyncPushRequestSchema)) body: SyncPushRequest
  ) {
    return this.syncService.pushOperations(auth, body);
  }

  @Get('pull')
  pull(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Query('cursor') cursor?: string,
    @Query('limit') limit?: string
  ) {
    return this.syncService.pullDeltas(auth, cursor, Number(limit ?? 50));
  }

  @Get('bootstrap')
  bootstrap(@CurrentAuth() auth: AuthenticatedRequestContext) {
    return this.syncService.bootstrap(auth);
  }

  @Get('conflicts')
  listConflicts(@CurrentAuth() auth: AuthenticatedRequestContext) {
    return this.syncService.listOpenConflicts(auth);
  }

  @Post('conflicts/:conflictId/resolve')
  resolveConflict(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Param('conflictId') conflictId: string,
    @Body(new ZodValidationPipe(ResolveSyncConflictRequestSchema)) body: ResolveSyncConflictRequest
  ) {
    return this.syncService.resolveConflict(auth, conflictId, body);
  }

  @Post('compact')
  @HttpCode(HttpStatus.OK)
  compact(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Body(new ZodValidationPipe(CompactLedgerRequestSchema)) body: { upToSeq: number }
  ) {
    return this.syncService.compactSyncLedger(auth, body.upToSeq);
  }

  @Post('lease')
  issueLease(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Body(new ZodValidationPipe(IssueOfflineLeaseRequestSchema))
    body: { deviceId: string; orgId: string }
  ) {
    return this.syncService.issueOfflineLease(auth, body.deviceId, body.orgId);
  }
}

@Module({
  imports: [PolicyModule, AuditJobsModule, TaskCoreModule],
  controllers: [SyncController],
  providers: [SyncService],
  exports: [SyncService]
})
export class SyncModule {}
