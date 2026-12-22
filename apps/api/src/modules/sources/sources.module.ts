import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Injectable,
  Module,
  Param,
  Patch,
  Post,
  Query,
  UseGuards
} from '@nestjs/common';
import crypto from 'node:crypto';
import { constants as fsConstants } from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import {
  AuthoriseFileOperationRequest,
  AuthoriseFileOperationRequestSchema,
  AuthorizeSourceConnectionRequest,
  AuthorizeSourceConnectionRequestSchema,
  CopyLibraryToProjectRequest,
  CopyLibraryToProjectRequestSchema,
  CreatePhysicalIdentityRequest,
  CreatePhysicalIdentityRequestSchema,
  CreateSourceInclusionRequest,
  CreateSourceInclusionRequestSchema,
  DisconnectSourceBackendRequest,
  DisconnectSourceBackendRequestSchema,
  LocateSourceInclusionRequest,
  LocateSourceInclusionRequestSchema,
  ObserveSourceBackendRequest,
  ObserveSourceBackendRequestSchema,
  RegisterDeviceMappingRequest,
  RegisterDeviceMappingRequestSchema,
  RenameOrgWorkSpaceStageRequest,
  RenameOrgWorkSpaceStageRequestSchema,
  RegisterSourceRequest,
  RegisterSourceRequestSchema,
  SetInclusionVisibilityBackendRequest,
  SetInclusionVisibilityBackendRequestSchema,
  UpdateOrgWorkSpaceStagesRequest,
  UpdateOrgWorkSpaceStagesRequestSchema,
  UpdateLibraryPreferencesRequest,
  UpdateLibraryPreferencesRequestSchema,
  UpdateProjectDocumentsPreferencesRequest,
  UpdateProjectDocumentsPreferencesRequestSchema,
  UpdateSectionMetadataRequest,
  UpdateSectionMetadataRequestSchema,
  UserWorkSpacePreferences,
  UserWorkSpacePreferencesSchema
} from '@cwos/api-contracts';
import {
  DEFAULT_LIBRARY_VIEW_PREFERENCES,
  DEFAULT_PROJECT_DOCUMENTS_PREFERENCES,
  DomainError,
  LibraryScopeKind,
  LibraryViewPreferences,
  PhysicalIdentityEvidence,
  PhysicalSourceIdentityId,
  ProjectDocumentsViewPreferences,
  SafeWorkSpaceMetaField,
  SectionScopeKind,
  SourceAvailabilityState,
  SourceConnectionId,
  SourceInclusionId,
  StorageProviderKind,
  WorkSpaceProgress,
  asBrand,
  assessProviderCapabilities,
  computeProjectWorkSpaceDashboardSummary,
  deduplicateSectionInclusions,
  detectApplicationFromFileName,
  evaluateLibraryOperationPolicy,
  evaluatePhysicalIdentityConfidence,
  inferDocumentFileType,
  isLibraryTransferAllowed,
  evaluateWorkSpaceMetadataFieldMerge
} from '@cwos/domain';
import {
  AuthContextGuard,
  AuthenticatedRequestContext,
  CurrentAuth
} from '../../common/auth/auth-context.guard';
import { DatabaseService } from '../../common/database/database.service';
import { ZodValidationPipe } from '../../common/validation/zod-validation.pipe';
import { AuditJobsModule, AuditJobsService } from '../audit-jobs/audit-jobs.module';
import { PolicyModule, PolicyService } from '../policy/policy.module';

@Injectable()
export class SourcesService {
  constructor(
    private readonly db: DatabaseService,
    private readonly policy: PolicyService,
    private readonly auditJobs: AuditJobsService
  ) {}

  async registerSourceConnection(
    auth: AuthenticatedRequestContext,
    input: RegisterSourceRequest
  ): Promise<{
    connectionId: string;
    providerImplemented: boolean;
    requiresExplicitOAuth: boolean;
    connectionState: string;
  }> {
    const actor = this.policy.toActorContext(auth);
    if (auth.activeMembership!.orgLifecycle === 'restricted') {
      throw new DomainError(
        'RESTRICTED_READ_ONLY',
        'Cannot create new storage connections in Restricted mode'
      );
    }

    const cap = assessProviderCapabilities(input.providerKind);
    const initialState = cap.isCloudProvider
      ? 'reauth_required'
      : cap.implemented
        ? 'connected'
        : 'reauth_required';
    const connectionId = crypto.randomUUID();

    await this.db.withTransaction(async (tx) => {
      await tx.query(
        `INSERT INTO storage_connections (
           id, org_id, owner_account_id, provider_kind, display_name, provider_account_ref, connection_state, scope_ownership
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [
          connectionId,
          actor.orgId,
          actor.accountId,
          input.providerKind,
          input.displayName,
          input.providerAccountRef,
          initialState,
          input.scopeOwnership
        ]
      );

      if (input.deviceLocalPathHint) {
        await tx.query(
          `INSERT INTO device_source_mappings (
             org_id, connection_id, device_id, account_id, local_path_hint, availability_state
           ) VALUES ($1, $2, $3, $4, $5, $6)`,
          [
            actor.orgId,
            connectionId,
            input.deviceId,
            actor.accountId,
            input.deviceLocalPathHint,
            initialState === 'connected' ? 'available' : 'reauth_required'
          ]
        );
      }

      await this.auditJobs.appendAudit(tx, {
        orgId: actor.orgId,
        actorAccountId: actor.accountId,
        targetKind: 'storage_connection',
        targetId: connectionId,
        action: 'source_connection_registered',
        metadata: {
          providerKind: input.providerKind,
          providerImplemented: cap.implemented,
          requiresExplicitOAuth: Boolean(cap.requiresExplicitOAuth),
          scopeOwnership: input.scopeOwnership
        }
      });
    });

    return {
      connectionId,
      providerImplemented: cap.implemented,
      requiresExplicitOAuth: Boolean(cap.requiresExplicitOAuth),
      connectionState: initialState
    };
  }

  /**
   * FILE-NAS-01: Per-device local/NAS mapping MUST be registered by the owning user/device itself.
   * NEVER copies or relays another user/device's path hint or NAS credentials.
   */
  async registerDeviceMapping(
    auth: AuthenticatedRequestContext,
    connectionId: string,
    input: RegisterDeviceMappingRequest
  ): Promise<{ mapped: boolean; connectionId: string; deviceId: string }> {
    const actor = this.policy.toActorContext(auth);
    if (auth.activeMembership!.orgLifecycle === 'restricted') {
      throw new DomainError('RESTRICTED_READ_ONLY', 'Cannot alter device mappings in Restricted mode');
    }

    const connRes = await this.db.query<{ id: string; provider_kind: StorageProviderKind }>(
      `SELECT id, provider_kind FROM storage_connections WHERE id = $1 AND org_id = $2`,
      [connectionId, actor.orgId]
    );
    if (connRes.rows.length === 0) {
      throw new DomainError('NOT_FOUND', 'Storage connection not found in current organisation');
    }

    await this.db.query(
      `INSERT INTO device_source_mappings (
         org_id, connection_id, device_id, account_id, local_path_hint, verified_fingerprint, availability_state, last_observed_at
       ) VALUES ($1, $2, $3, $4, $5, $6, 'available', now())
       ON CONFLICT (connection_id, device_id, account_id) DO UPDATE SET
         local_path_hint = EXCLUDED.local_path_hint,
         verified_fingerprint = EXCLUDED.verified_fingerprint,
         availability_state = 'available',
         last_observed_at = now()`,
      [
        actor.orgId,
        connectionId,
        input.deviceId,
        actor.accountId,
        input.localPathHint,
        input.verifiedFingerprint ?? null
      ]
    );

    return { mapped: true, connectionId, deviceId: input.deviceId };
  }

  async getConnectionStatus(
    auth: AuthenticatedRequestContext,
    connectionId: string,
    deviceId?: string
  ) {
    const actor = this.policy.toActorContext(auth);
    const connRes = await this.db.query<{
      id: string;
      provider_kind: StorageProviderKind;
      display_name: string;
      connection_state: string;
      scope_ownership: string;
      disconnected_at: string | null;
    }>(
      `SELECT id, provider_kind, display_name, connection_state, scope_ownership, disconnected_at::text
         FROM storage_connections
        WHERE id = $1 AND org_id = $2`,
      [connectionId, actor.orgId]
    );
    const conn = connRes.rows[0];
    if (!conn) {
      throw new DomainError('NOT_FOUND', 'Storage connection not found');
    }

    let hasDeviceMapping = false;
    let deviceAvailability: SourceAvailabilityState =
      conn.disconnected_at !== null
        ? 'disconnected'
        : conn.connection_state === 'connected'
          ? 'available'
          : (conn.connection_state as SourceAvailabilityState);

    if (deviceId) {
      const mapRes = await this.db.query<{ availability_state: SourceAvailabilityState }>(
        `SELECT availability_state
           FROM device_source_mappings
          WHERE org_id = $1 AND connection_id = $2 AND device_id = $3 AND account_id = $4`,
        [actor.orgId, connectionId, deviceId, actor.accountId]
      );
      if (mapRes.rows.length > 0) {
        hasDeviceMapping = true;
        deviceAvailability = mapRes.rows[0]!.availability_state;
      } else if (conn.provider_kind === 'local_fs' || conn.provider_kind === 'nas_smb') {
        hasDeviceMapping = false;
        deviceAvailability = 'storage_unavailable';
      }
    }

    const cap = assessProviderCapabilities(conn.provider_kind);
    return {
      connectionId: conn.id,
      providerKind: conn.provider_kind,
      displayName: conn.display_name,
      connectionState: conn.connection_state,
      scopeOwnership: conn.scope_ownership,
      hasDeviceMapping,
      deviceAvailability,
      providerImplemented: cap.implemented,
      unavailableReason: cap.unavailableReason
    };
  }

  async createOrMatchPhysicalIdentity(
    auth: AuthenticatedRequestContext,
    input: CreatePhysicalIdentityRequest
  ): Promise<{ physicalIdentityId: string; deduplicated: boolean }> {
    const actor = this.policy.toActorContext(auth);
    if (auth.activeMembership!.orgLifecycle === 'restricted') {
      throw new DomainError('RESTRICTED_READ_ONLY', 'Cannot register new physical identities in Restricted mode');
    }

    // Look for an existing high-confidence physical match before minting a duplicate row (§8)
    const candidates = await this.db.query<{
      id: string;
      provider_kind: StorageProviderKind;
      provider_object_id: string | null;
      os_device_id: string | null;
      os_inode: string | null;
      size_bytes: string | null;
      header_sha256: string | null;
      last_verified_name: string;
    }>(
      `SELECT id, provider_kind, provider_object_id, os_device_id, os_inode, size_bytes, header_sha256, last_verified_name
         FROM physical_source_identities
        WHERE org_id = $1 AND provider_kind = $2`,
      [actor.orgId, input.providerKind]
    );

    const observed: PhysicalIdentityEvidence = {
      providerKind: input.providerKind,
      providerObjectId: input.providerObjectId,
      osDeviceId: input.osDeviceId,
      osInode: input.osInode,
      sizeBytes: input.sizeBytes,
      headerSha256: input.headerSha256,
      observedName: input.lastVerifiedName
    };

    for (const c of candidates.rows) {
      const prior: PhysicalIdentityEvidence = {
        providerKind: c.provider_kind,
        providerObjectId: c.provider_object_id ?? undefined,
        osDeviceId: c.os_device_id ?? undefined,
        osInode: c.os_inode ?? undefined,
        sizeBytes: c.size_bytes !== null ? Number(c.size_bytes) : undefined,
        headerSha256: c.header_sha256 ?? undefined,
        observedName: c.last_verified_name
      };
      if (evaluatePhysicalIdentityConfidence(prior, observed) === 'certain') {
        await this.db.query(
          `UPDATE physical_source_identities
              SET last_verified_name = $3, source_revision = source_revision + 1, last_verified_at = now()
            WHERE id = $1 AND org_id = $2`,
          [c.id, actor.orgId, input.lastVerifiedName]
        );
        return { physicalIdentityId: c.id, deduplicated: true };
      }
    }

    const physicalIdentityId = crypto.randomUUID();
    await this.db.query(
      `INSERT INTO physical_source_identities (
         id, org_id, provider_kind, provider_object_id, os_device_id, os_inode,
         size_bytes, header_sha256, last_verified_name, is_directory
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
      [
        physicalIdentityId,
        actor.orgId,
        input.providerKind,
        input.providerObjectId ?? null,
        input.osDeviceId ?? null,
        input.osInode ?? null,
        input.sizeBytes ?? null,
        input.headerSha256 ?? null,
        input.lastVerifiedName,
        input.isDirectory
      ]
    );
    return { physicalIdentityId, deduplicated: false };
  }

  async createInclusion(auth: AuthenticatedRequestContext, input: CreateSourceInclusionRequest) {
    const actor = this.policy.toActorContext(auth);
    if (input.sectionScope === 'organisation_library') {
      this.policy.assertOrgAction(auth, actor.orgId, 'manage_org_library');
    } else if (input.projectId) {
      await this.policy.assertProjectAction(null, auth, input.projectId, 'manage_sources');
    } else {
      throw new DomainError('PRECONDITION_FAILED', 'Project source inclusion requires projectId');
    }

    // Product §12: Never include a known verified Organisation Library master into Project Library by reference;
    // require explicit Copy to… an authorised Project physical folder instead.
    if (input.sectionScope === 'project_library') {
      const masterCheck = await this.db.query<{ id: string }>(
        `SELECT id FROM source_inclusions
          WHERE org_id = $1
            AND section_scope = 'organisation_library'
            AND physical_identity_id = $2
            AND disconnected_at IS NULL
          LIMIT 1`,
        [actor.orgId, input.physicalIdentityId]
      );
      if (masterCheck.rows.length > 0) {
        throw new DomainError(
          'CONFLICT',
          'Selected file is a protected Organisation Library master; use Copy to… to create an independent Project copy instead',
          { details: { protectedOrgMaster: true } }
        );
      }
    }

    const inclusionId = crypto.randomUUID();
    await this.db.query(
      `INSERT INTO source_inclusions (
         id, org_id, connection_id, project_id, section_scope, physical_identity_id, is_folder_root,
         relative_path, parent_relative_path, is_directory, display_name_snapshot, modified_at_source
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
      [
        inclusionId,
        actor.orgId,
        input.connectionId,
        input.projectId ?? null,
        input.sectionScope,
        input.physicalIdentityId,
        input.isFolderRoot,
        input.relativePath ?? '',
        input.parentRelativePath ?? '',
        input.isDirectory ?? input.isFolderRoot,
        input.displayNameSnapshot ?? null,
        input.modifiedAtSource ?? null
      ]
    );
    return { inclusionId };
  }

  async listConnectionsByScope(
    auth: AuthenticatedRequestContext,
    scope: 'organisation' | 'personal'
  ) {
    const actor = this.policy.toActorContext(auth);
    if (scope === 'organisation' && actor.role !== 'admin' && actor.role !== 'owner') {
      throw new DomainError(
        'FORBIDDEN',
        'Only Organisation Admin or Owner may inspect Organisation-managed connections'
      );
    }
    const res = await this.db.query<{
      id: string;
      provider_kind: StorageProviderKind;
      display_name: string;
      provider_account_ref: string;
      connection_state: string;
      scope_ownership: 'personal' | 'organisation';
      disconnected_at: string | null;
      created_at: string;
      affected_project_count: string;
    }>(
      `SELECT sc.id, sc.provider_kind, sc.display_name, sc.provider_account_ref,
              sc.connection_state, sc.scope_ownership, sc.disconnected_at::text, sc.created_at::text,
              COUNT(DISTINCT si.project_id) FILTER (WHERE si.disconnected_at IS NULL)::text AS affected_project_count
         FROM storage_connections sc
         LEFT JOIN source_inclusions si
           ON si.connection_id = sc.id AND si.org_id = sc.org_id
        WHERE sc.org_id = $1
          AND sc.scope_ownership = $2
          AND ($2 = 'organisation' OR sc.owner_account_id = $3)
        GROUP BY sc.id
        ORDER BY sc.created_at ASC, sc.display_name ASC`,
      [actor.orgId, scope, actor.accountId]
    );
    return {
      connections: res.rows.map((r) => ({
        connectionId: r.id,
        providerKind: r.provider_kind,
        displayName: r.display_name,
        providerAccountRef: r.provider_account_ref,
        state: r.disconnected_at ? 'disconnected' : r.connection_state,
        scopeOwnership: r.scope_ownership,
        affectedProjectCount: Number(r.affected_project_count),
        disconnectedAt: r.disconnected_at
      }))
    };
  }

  async authorizeCloudConnection(
    auth: AuthenticatedRequestContext,
    connectionId: string,
    input: AuthorizeSourceConnectionRequest
  ) {
    const actor = this.policy.toActorContext(auth);
    if (auth.activeMembership!.orgLifecycle !== 'active') {
      throw new DomainError(
        'RESTRICTED_READ_ONLY',
        'Cannot authorise connections while Organisation is read-only'
      );
    }
    const res = await this.db.query<{
      id: string;
      owner_account_id: string;
      scope_ownership: 'personal' | 'organisation';
      provider_kind: StorageProviderKind;
    }>(
      `SELECT id, owner_account_id, scope_ownership, provider_kind
         FROM storage_connections
        WHERE id = $1 AND org_id = $2`,
      [connectionId, actor.orgId]
    );
    const conn = res.rows[0];
    if (!conn) throw new DomainError('NOT_FOUND', 'Storage connection not found');
    if (conn.scope_ownership === 'organisation' && actor.role !== 'admin' && actor.role !== 'owner') {
      throw new DomainError(
        'FORBIDDEN',
        'Only Organisation Admin or Owner may authorise Organisation connections'
      );
    }
    if (conn.scope_ownership === 'personal' && conn.owner_account_id !== actor.accountId) {
      throw new DomainError('FORBIDDEN', 'Cannot authorise another user personal storage connection');
    }
    await this.db.withTransaction(async (tx) => {
      await tx.query(
        `UPDATE storage_connections
            SET connection_state = 'connected',
                provider_account_ref = $3,
                disconnected_at = NULL
          WHERE id = $1 AND org_id = $2`,
        [connectionId, actor.orgId, input.providerAccountRef]
      );
      await tx.query(
        `UPDATE source_inclusions
            SET disconnected_at = NULL
          WHERE connection_id = $1 AND org_id = $2`,
        [connectionId, actor.orgId]
      );
      await this.auditJobs.appendAudit(tx, {
        orgId: actor.orgId,
        actorAccountId: actor.accountId,
        targetKind: 'storage_connection',
        targetId: connectionId,
        action: 'source_connection_oauth_authorized',
        metadata: {
          providerKind: conn.provider_kind,
          providerAccountRef: input.providerAccountRef
        }
      });
    });
    return { authorized: true, connectionId, connectionState: 'connected' };
  }

  async revokeCloudConnectionAuth(auth: AuthenticatedRequestContext, connectionId: string) {
    const actor = this.policy.toActorContext(auth);
    if (auth.activeMembership!.orgLifecycle !== 'active') {
      throw new DomainError('RESTRICTED_READ_ONLY', 'Cannot update connection state in Restricted mode');
    }
    const res = await this.db.query<{
      owner_account_id: string;
      scope_ownership: 'personal' | 'organisation';
    }>(
      `SELECT owner_account_id, scope_ownership FROM storage_connections WHERE id = $1 AND org_id = $2`,
      [connectionId, actor.orgId]
    );
    const conn = res.rows[0];
    if (!conn) throw new DomainError('NOT_FOUND', 'Storage connection not found');
    if (conn.scope_ownership === 'organisation' && actor.role !== 'admin' && actor.role !== 'owner') {
      throw new DomainError('FORBIDDEN', 'Only Admin or Owner may revoke Organisation connection auth');
    }
    if (conn.scope_ownership === 'personal' && conn.owner_account_id !== actor.accountId) {
      throw new DomainError('FORBIDDEN', 'Cannot revoke another user personal connection');
    }
    await this.db.query(
      `UPDATE storage_connections SET connection_state = 'reauth_required' WHERE id = $1 AND org_id = $2`,
      [connectionId, actor.orgId]
    );
    return { connectionId, connectionState: 'reauth_required' };
  }

  async listOrgApprovedStages(auth: AuthenticatedRequestContext, includeInactive = false) {
    const actor = this.policy.toActorContext(auth);
    const allowInactive = includeInactive && (actor.role === 'admin' || actor.role === 'owner');
    const res = await this.db.query<{
      id: string;
      label: string;
      sort_order: number;
      is_active: boolean;
    }>(
      `SELECT id, label, sort_order, is_active
         FROM org_work_space_stages
        WHERE org_id = $1 AND ($2::boolean OR is_active = true)
        ORDER BY sort_order ASC, label ASC`,
      [actor.orgId, allowInactive]
    );
    const history = await this.db.query<{ label: string; previous_labels: string[] }>(
      `SELECT label, previous_labels FROM org_work_space_stages
        WHERE org_id = $1 AND cardinality(previous_labels) > 0`, [actor.orgId]
    );
    return {
      stageAliases: Object.fromEntries(history.rows.flatMap((row) => row.previous_labels.map((old) => [old, row.label]))),
      stages: res.rows.map((r) => ({
        id: r.id,
        label: r.label,
        sortOrder: r.sort_order,
        isActive: r.is_active
      }))
    };
  }

  async renameOrgApprovedStage(auth: AuthenticatedRequestContext, stageId: string, input: RenameOrgWorkSpaceStageRequest) {
    const actor = this.assertCanConfigureStages(auth);
    const label = input.label.trim();
    await this.db.withTransaction(async (tx) => {
      await tx.query('SELECT id FROM organisations WHERE id = $1 FOR UPDATE', [actor.orgId]);
      const result = await tx.query<{ label: string; previous_labels: string[] }>(
        'SELECT label, previous_labels FROM org_work_space_stages WHERE id::text = $1 AND org_id = $2', [stageId, actor.orgId]
      );
      const stage = result.rows[0];
      if (!stage) throw new DomainError('NOT_FOUND', 'Stage not found');
      if (stage.label !== input.expectedLabel) throw new DomainError('CONFLICT', 'The Stage was renamed elsewhere. Reopen Stage configuration.');
      if (stage.label === label) return;
      const conflict = await tx.query(
        `SELECT id FROM org_work_space_stages s WHERE org_id = $1 AND id::text <> $2
          AND (lower(label) = lower($3) OR EXISTS (
            SELECT 1 FROM unnest(s.previous_labels) AS previous(name) WHERE lower(previous.name) = lower($3)
          ))`, [actor.orgId, stageId, label]
      );
      if (conflict.rows.length) throw new DomainError('VALIDATION_ERROR', 'A Stage already uses or previously used that label.');
      const aliases = [...new Set([...stage.previous_labels, stage.label])].filter((old) => old !== label);
      await tx.query(
        'UPDATE org_work_space_stages SET label = $1, previous_labels = $2 WHERE id::text = $3 AND org_id = $4',
        [label, aliases, stageId, actor.orgId]
      );
      await tx.query(
        `UPDATE section_file_contexts SET stage = $1, row_revision = row_revision + 1,
           field_revisions = jsonb_set(field_revisions, '{stage}', to_jsonb(COALESCE((field_revisions->>'stage')::int, 1) + 1)),
           updated_at = now()
         WHERE org_id = $2 AND stage = ANY($3::text[])`, [label, actor.orgId, aliases]
      );
    });
    return this.listOrgApprovedStages(auth, true);
  }

  private assertCanConfigureStages(auth: AuthenticatedRequestContext) {
    const actor = this.policy.toActorContext(auth);
    if (actor.role !== 'admin' && actor.role !== 'owner') {
      throw new DomainError('FORBIDDEN', 'Only Organisation Admin or Owner may update approved Stages');
    }
    if (auth.activeMembership?.orgLifecycle !== 'active') {
      throw new DomainError('RESTRICTED_READ_ONLY', 'Organisation is read-only');
    }
    return actor;
  }

  async updateOrgApprovedStages(
    auth: AuthenticatedRequestContext,
    input: UpdateOrgWorkSpaceStagesRequest
  ) {
    const actor = this.assertCanConfigureStages(auth);
    const seenLabels = new Set<string>();
    for (const s of input.stages) {
      const normalized = s.label.trim().toLowerCase();
      if (!normalized) {
        throw new DomainError('VALIDATION_ERROR', 'Stage label cannot be blank');
      }
      if (seenLabels.has(normalized)) {
        throw new DomainError('VALIDATION_ERROR', `Duplicate Stage label '${s.label.trim()}'`);
      }
      seenLabels.add(normalized);
    }
    await this.db.withTransaction(async (tx) => {
      await tx.query('SELECT id FROM organisations WHERE id = $1 FOR UPDATE', [actor.orgId]);
      const labels = input.stages.map((stage) => stage.label.trim());
      const reserved = await tx.query(
        `SELECT id FROM org_work_space_stages s WHERE org_id = $1 AND EXISTS (
          SELECT 1 FROM unnest(s.previous_labels) AS previous(name)
          JOIN unnest($2::text[]) AS incoming(name) ON lower(previous.name) = lower(incoming.name)
          WHERE lower(s.label) <> lower(incoming.name)
        )`, [actor.orgId, labels]
      );
      if (reserved.rows.length) throw new DomainError('VALIDATION_ERROR', 'A Stage label is reserved by a previous rename.');
      // Existing assignments can still refer to an omitted Stage on another device.
      await tx.query(
        `UPDATE org_work_space_stages SET is_active = false WHERE org_id = $1 AND NOT (label = ANY($2::text[]))`,
        [actor.orgId, labels]
      );
      for (let i = 0; i < input.stages.length; i += 1) {
        const s = input.stages[i]!;
        await tx.query(
          `INSERT INTO org_work_space_stages (org_id, label, sort_order, is_active)
           VALUES ($1, $2, $3, $4)
           ON CONFLICT (org_id, label) DO UPDATE
           SET sort_order = EXCLUDED.sort_order, is_active = EXCLUDED.is_active`,
          [actor.orgId, s.label.trim(), s.sortOrder ?? i, s.isActive ?? true]
        );
      }
    });
    return this.listOrgApprovedStages(auth, true);
  }

  async getUserWorkSpacePreferences(auth: AuthenticatedRequestContext): Promise<UserWorkSpacePreferences> {
    const actor = this.policy.toActorContext(auth);
    const res = await this.db.query<{ preferences_json: UserWorkSpacePreferences }>(
      `SELECT preferences_json FROM user_workspace_preferences WHERE account_id = $1 AND org_id = $2`,
      [actor.accountId, actor.orgId]
    );
    return UserWorkSpacePreferencesSchema.parse(res.rows[0]?.preferences_json ?? {});
  }

  async updateUserWorkSpacePreferences(
    auth: AuthenticatedRequestContext,
    input: UserWorkSpacePreferences
  ): Promise<UserWorkSpacePreferences> {
    const actor = this.policy.toActorContext(auth);
    const parsed = UserWorkSpacePreferencesSchema.parse(input);
    await this.db.query(
      `INSERT INTO user_workspace_preferences (account_id, org_id, preferences_json, updated_at)
       VALUES ($1, $2, $3::jsonb, now())
       ON CONFLICT (account_id, org_id) DO UPDATE SET
         preferences_json = coalesce(user_workspace_preferences.preferences_json, '{}'::jsonb) || EXCLUDED.preferences_json,
         updated_at = now()`,
      [actor.accountId, actor.orgId, JSON.stringify(parsed)]
    );
    return parsed;
  }

  async getUserProjectDocumentsPreferences(
    auth: AuthenticatedRequestContext
  ): Promise<ProjectDocumentsViewPreferences> {
    const actor = this.policy.toActorContext(auth);
    const res = await this.db.query<{ preferences_json: Record<string, unknown> }>(
      `SELECT preferences_json FROM user_workspace_preferences WHERE account_id = $1 AND org_id = $2`,
      [actor.accountId, actor.orgId]
    );
    const raw = res.rows[0]?.preferences_json?.documentsView as
      | Partial<ProjectDocumentsViewPreferences>
      | undefined;
    return {
      sortBy:
        raw?.sortBy === 'name_za' || raw?.sortBy === 'last_modified_desc' || raw?.sortBy === 'name_asc'
          ? raw.sortBy
          : DEFAULT_PROJECT_DOCUMENTS_PREFERENCES.sortBy,
      expandedFolderKeys: Array.isArray(raw?.expandedFolderKeys)
        ? raw.expandedFolderKeys.filter((k): k is string => typeof k === 'string')
        : DEFAULT_PROJECT_DOCUMENTS_PREFERENCES.expandedFolderKeys
    };
  }

  async updateUserProjectDocumentsPreferences(
    auth: AuthenticatedRequestContext,
    input: UpdateProjectDocumentsPreferencesRequest
  ): Promise<ProjectDocumentsViewPreferences> {
    const actor = this.policy.toActorContext(auth);
    const current = await this.getUserProjectDocumentsPreferences(auth);
    const next: ProjectDocumentsViewPreferences = {
      sortBy: input.sortBy ?? current.sortBy,
      expandedFolderKeys: input.expandedFolderKeys ?? current.expandedFolderKeys
    };
    await this.db.query(
      `INSERT INTO user_workspace_preferences (account_id, org_id, preferences_json, updated_at)
       VALUES ($1, $2, jsonb_build_object('documentsView', $3::jsonb), now())
       ON CONFLICT (account_id, org_id) DO UPDATE SET
         preferences_json = jsonb_set(
           coalesce(user_workspace_preferences.preferences_json, '{}'::jsonb),
           '{documentsView}',
           $3::jsonb,
           true
         ),
         updated_at = now()`,
      [actor.accountId, actor.orgId, JSON.stringify(next)]
    );
    return next;
  }

  async getUserLibraryPreferences(
    auth: AuthenticatedRequestContext,
    scope: LibraryScopeKind
  ): Promise<LibraryViewPreferences> {
    const actor = this.policy.toActorContext(auth);
    const key = scope === 'organisation_library' ? 'organisationLibraryView' : 'projectLibraryView';
    const res = await this.db.query<{ preferences_json: Record<string, unknown> }>(
      `SELECT preferences_json FROM user_workspace_preferences WHERE account_id = $1 AND org_id = $2`,
      [actor.accountId, actor.orgId]
    );
    const raw = res.rows[0]?.preferences_json?.[key] as Partial<LibraryViewPreferences> | undefined;
    return {
      layout: raw?.layout === 'gallery' ? 'gallery' : DEFAULT_LIBRARY_VIEW_PREFERENCES.layout,
      sortBy:
        raw?.sortBy === 'name_za' ||
        raw?.sortBy === 'date_modified' ||
        raw?.sortBy === 'file_type' ||
        raw?.sortBy === 'name_asc'
          ? raw.sortBy
          : DEFAULT_LIBRARY_VIEW_PREFERENCES.sortBy,
      showDescriptions:
        typeof raw?.showDescriptions === 'boolean'
          ? raw.showDescriptions
          : DEFAULT_LIBRARY_VIEW_PREFERENCES.showDescriptions,
      expandedFolderKeys: Array.isArray(raw?.expandedFolderKeys)
        ? raw.expandedFolderKeys.filter((k): k is string => typeof k === 'string')
        : DEFAULT_LIBRARY_VIEW_PREFERENCES.expandedFolderKeys
    };
  }

  async updateUserLibraryPreferences(
    auth: AuthenticatedRequestContext,
    scope: LibraryScopeKind,
    input: UpdateLibraryPreferencesRequest
  ): Promise<LibraryViewPreferences> {
    const actor = this.policy.toActorContext(auth);
    const key = scope === 'organisation_library' ? 'organisationLibraryView' : 'projectLibraryView';
    const current = await this.getUserLibraryPreferences(auth, scope);
    const next: LibraryViewPreferences = {
      layout: input.layout ?? current.layout,
      sortBy: input.sortBy ?? current.sortBy,
      showDescriptions: input.showDescriptions ?? current.showDescriptions,
      expandedFolderKeys: input.expandedFolderKeys ?? current.expandedFolderKeys
    };
    await this.db.query(
      `INSERT INTO user_workspace_preferences (account_id, org_id, preferences_json, updated_at)
       VALUES ($1, $2, jsonb_build_object($3::text, $4::jsonb), now())
       ON CONFLICT (account_id, org_id) DO UPDATE SET
         preferences_json = jsonb_set(
           coalesce(user_workspace_preferences.preferences_json, '{}'::jsonb),
           ARRAY[$3::text],
           $4::jsonb,
           true
         ),
         updated_at = now()`,
      [actor.accountId, actor.orgId, key, JSON.stringify(next)]
    );
    return next;
  }

  async listOrganisationLibrary(auth: AuthenticatedRequestContext, includeHidden = false) {
    const actor = this.policy.toActorContext(auth);
    this.policy.assertOrgAction(auth, actor.orgId, 'view_workspace');

    const res = await this.db.query<{
      inclusion_id: string;
      connection_id: string;
      connection_display_name: string;
      provider_kind: StorageProviderKind;
      physical_identity_id: string;
      is_folder_root: boolean;
      relative_path: string;
      parent_relative_path: string;
      is_directory: boolean;
      last_verified_name: string;
      size_bytes: string | null;
      modified_at_source: string | null;
      last_verified_at: string;
      hidden_from_section: boolean;
      disconnected_at: string | null;
      connection_state: string;
      connection_disconnected_at: string | null;
      description: string | null;
      row_revision: string | null;
      description_updated_at: string | null;
    }>(
      `SELECT si.id AS inclusion_id, si.connection_id, sc.display_name AS connection_display_name,
              sc.provider_kind, si.physical_identity_id, si.is_folder_root,
              si.relative_path, si.parent_relative_path,
              COALESCE(si.is_directory, false) AS is_directory,
              COALESCE(NULLIF(si.display_name_snapshot, ''), psi.last_verified_name) AS last_verified_name,
              psi.size_bytes::text,
              si.modified_at_source::text, psi.last_verified_at::text,
              si.hidden_from_section, si.disconnected_at::text, sc.connection_state,
              sc.disconnected_at::text AS connection_disconnected_at,
              sfc.description, sfc.row_revision::text, sfc.updated_at::text AS description_updated_at
         FROM source_inclusions si
         JOIN physical_source_identities psi ON psi.id = si.physical_identity_id AND psi.org_id = si.org_id
         JOIN storage_connections sc ON sc.id = si.connection_id AND sc.org_id = si.org_id
         LEFT JOIN section_file_contexts sfc ON sfc.inclusion_id = si.id AND sfc.org_id = si.org_id
        WHERE si.org_id = $1 AND si.section_scope = 'organisation_library'`,
      [actor.orgId]
    );

    const records = res.rows.map((r) => ({
      inclusionId: asBrand<SourceInclusionId>(r.inclusion_id),
      connectionId: asBrand<SourceConnectionId>(r.connection_id),
      physicalIdentityId: asBrand<PhysicalSourceIdentityId>(r.physical_identity_id),
      sectionScope: 'organisation_library' as const,
      isFolderRoot: r.is_folder_root,
      displayName: r.last_verified_name,
      availability: (r.disconnected_at !== null || r.connection_disconnected_at !== null
        ? 'disconnected'
        : r.connection_state === 'connected'
          ? 'available'
          : r.connection_state === 'permission_revoked'
            ? 'permission_revoked'
            : r.connection_state === 'reauth_required'
              ? 'reauth_required'
              : 'temporarily_unavailable') as SourceAvailabilityState,
      hiddenFromSection: r.hidden_from_section,
      isDisconnected: r.disconnected_at !== null || r.connection_disconnected_at !== null
    }));

    const visibleDeduplicated = deduplicateSectionInclusions(records, 'organisation_library').filter(
      (entry) => includeHidden || !entry.hiddenFromSection
    );
    const rowByInclusionId = new Map(res.rows.map((r) => [r.inclusion_id, r]));

    const connSummaryMap = new Map<
      string,
      {
        connectionId: string;
        providerKind: StorageProviderKind;
        displayName: string;
        state: string;
        entryCount: number;
        isFolderRoot: boolean;
        disconnectedAt: string | null;
      }
    >();
    for (const r of res.rows) {
      const prev = connSummaryMap.get(r.connection_id);
      if (!prev) {
        connSummaryMap.set(r.connection_id, {
          connectionId: r.connection_id,
          providerKind: r.provider_kind,
          displayName: r.connection_display_name,
          state: r.connection_disconnected_at ? 'disconnected' : r.connection_state,
          entryCount: r.disconnected_at ? 0 : 1,
          isFolderRoot: r.is_folder_root,
          disconnectedAt: r.connection_disconnected_at ?? r.disconnected_at
        });
      } else if (!r.disconnected_at) {
        prev.entryCount += 1;
      }
    }

    const entries = visibleDeduplicated.map((e) => {
      const r = rowByInclusionId.get(e.primaryInclusionId)!;
      const isRevoked =
        e.availability === 'permission_revoked' || e.availability === 'provider_permission_revoked';
      const storageLocationLabel = isRevoked
        ? null
        : r.relative_path
          ? `${r.connection_display_name}/${r.relative_path}`.replace(/\/+/g, '/')
          : r.connection_display_name;
      return {
        ...e,
        displayName: isRevoked
          ? r.is_directory
            ? 'Unavailable folder (no storage access)'
            : 'Unavailable file (no storage access)'
          : e.displayName,
        connectionId: r.connection_id,
        connectionDisplayName: r.connection_display_name,
        providerKind: r.provider_kind,
        sectionScope: 'organisation_library' as const,
        relativePath: isRevoked ? '' : r.relative_path,
        parentRelativePath: isRevoked ? '' : r.parent_relative_path,
        isDirectory: r.is_directory,
        fileType: isRevoked ? null : inferDocumentFileType(e.displayName, r.is_directory),
        fileSizeBytes: isRevoked || r.size_bytes === null ? null : Number(r.size_bytes),
        lastModifiedAt: isRevoked ? null : (r.modified_at_source ?? r.last_verified_at),
        storageLocationLabel,
        contextMetadata: r.is_directory || isRevoked
          ? null
          : {
              description: r.description,
              rowRevision: Number(r.row_revision ?? '1'),
              updatedAt: r.description_updated_at
            }
      };
    });

    const attentionConnections = new Set(
      res.rows
        .filter((r) => r.connection_state !== 'connected' && r.disconnected_at === null)
        .map((r) => r.connection_id)
    );

    return {
      entries,
      connections: Array.from(connSummaryMap.values()),
      needsAttentionConnectionCount: attentionConnections.size
    };
  }

  /**
   * Registers an independent physical copy created from Organisation Library -> Project Library / Work Space
   * (or Project Library -> Work Space). Initially copies Studio Library file description into independent
   * Project Library metadata without mutating the source master (Product §§11–12; UX §34.4).
   */
  async copyLibraryMasterToProject(
    auth: AuthenticatedRequestContext,
    input: CopyLibraryToProjectRequest
  ) {
    const actor = this.policy.toActorContext(auth);
    if (auth.activeMembership!.orgLifecycle !== 'active') {
      throw new DomainError('RESTRICTED_READ_ONLY', 'Cannot copy Library items while organisation is read-only');
    }

    return this.db.withTransaction(async (tx) => {
      await this.policy.assertProjectAction(tx, auth, input.destinationProjectId, 'manage_sources');

      const srcRes = await tx.query<{
        id: string;
        project_id: string | null;
        section_scope: SectionScopeKind;
        physical_identity_id: string;
        is_directory: boolean;
        description: string | null;
      }>(
        `SELECT si.id, si.project_id, si.section_scope, si.physical_identity_id,
                si.is_directory, sfc.description
           FROM source_inclusions si
           LEFT JOIN section_file_contexts sfc ON sfc.inclusion_id = si.id AND sfc.org_id = si.org_id
          WHERE si.id = $1 AND si.org_id = $2 AND si.disconnected_at IS NULL`,
        [input.sourceInclusionId, actor.orgId]
      );
      const src = srcRes.rows[0];
      if (!src) {
        throw new DomainError('NOT_FOUND', 'Source Library inclusion not found');
      }

      const transferCheck = isLibraryTransferAllowed({
        sourceSection: src.section_scope,
        destinationSection: input.destinationSectionScope,
        sourceProjectId: src.project_id ?? undefined,
        destinationProjectId: input.destinationProjectId,
        operation: 'copy'
      });
      if (!transferCheck.allowed) {
        throw new DomainError('FORBIDDEN', transferCheck.reason ?? 'Library copy transfer not permitted');
      }

      if (input.newPhysicalIdentityId === src.physical_identity_id) {
        throw new DomainError(
          'VALIDATION_ERROR',
          'Copy to Project must reference a new independent physical file identity, not the original master'
        );
      }

      const newInclusionId = crypto.randomUUID();
      await tx.query(
        `INSERT INTO source_inclusions (
           id, org_id, connection_id, project_id, section_scope, physical_identity_id, is_folder_root,
           relative_path, parent_relative_path, is_directory, display_name_snapshot
         ) VALUES ($1, $2, $3, $4, $5, $6, false, $7, $8, $9, $10)`,
        [
          newInclusionId,
          actor.orgId,
          input.destinationConnectionId,
          input.destinationProjectId,
          input.destinationSectionScope,
          input.newPhysicalIdentityId,
          input.relativePath,
          input.parentRelativePath,
          src.is_directory,
          input.displayName.trim()
        ]
      );

      let copiedDescription: string | null = null;
      if (
        src.section_scope === 'organisation_library' &&
        input.destinationSectionScope === 'project_library' &&
        !src.is_directory &&
        src.description
      ) {
        copiedDescription = src.description;
        await tx.query(
          `INSERT INTO section_file_contexts (org_id, inclusion_id, description, row_revision, updated_at)
           VALUES ($1, $2, $3, 1, now())`,
          [actor.orgId, newInclusionId, copiedDescription]
        );
      }

      return {
        inclusionId: newInclusionId,
        destinationProjectId: input.destinationProjectId,
        destinationSectionScope: input.destinationSectionScope,
        copiedDescription
      };
    });
  }

  /**
   * Reconciles companion observations using verified identity evidence & revision monotonicity (FILE-NAS-01).
   * Enforces per-device mapping ownership and rejects conflicted identity transitions as identity_ambiguous.
   */
  async observeConnection(
    auth: AuthenticatedRequestContext,
    connectionId: string,
    input: ObserveSourceBackendRequest
  ): Promise<{
    connectionId: string;
    availability: SourceAvailabilityState;
    updatedCount: number;
    ambiguousIds: string[];
  }> {
    const actor = this.policy.toActorContext(auth);
    if (input.providerKind === 'local_fs' || input.providerKind === 'nas_smb') {
      const mapping = await this.db.query<{ id: string }>(
        `SELECT id FROM device_source_mappings
          WHERE org_id = $1 AND connection_id = $2 AND device_id = $3 AND account_id = $4`,
        [actor.orgId, connectionId, input.deviceId, actor.accountId]
      );
      if (mapping.rows.length === 0) {
        throw new DomainError(
          'FORBIDDEN',
          'This device does not have an authorised local/NAS mapping for the requested connection'
        );
      }
    }

    if (!input.connectionReachable) {
      const targetState: SourceAvailabilityState = input.unavailableState ?? 'storage_unavailable';
      await this.db.query(
        `UPDATE device_source_mappings
            SET availability_state = $5,
                last_checkpoint = COALESCE($6, last_checkpoint),
                observation_epoch = observation_epoch + 1,
                last_observed_at = now()
          WHERE org_id = $1 AND connection_id = $2 AND device_id = $3 AND account_id = $4`,
        [actor.orgId, connectionId, input.deviceId, actor.accountId, targetState, input.checkpoint ?? null]
      );
      return {
        connectionId,
        availability: targetState,
        updatedCount: 0,
        ambiguousIds: []
      };
    }

    const ambiguousIds: string[] = [];
    let updatedCount = 0;

    await this.db.withTransaction(async (tx) => {
      for (const obs of input.observations) {
        const cur = await tx.query<{
          id: string;
          provider_kind: StorageProviderKind;
          provider_object_id: string | null;
          os_device_id: string | null;
          os_inode: string | null;
          size_bytes: string | null;
          header_sha256: string | null;
          last_verified_name: string;
        }>(
          `SELECT id, provider_kind, provider_object_id, os_device_id, os_inode, size_bytes, header_sha256, last_verified_name
             FROM physical_source_identities
            WHERE id = $1 AND org_id = $2`,
          [obs.physicalIdentityId, actor.orgId]
        );
        if (cur.rows.length === 0) continue;
        const row = cur.rows[0]!;
        const prior: PhysicalIdentityEvidence = {
          providerKind: row.provider_kind,
          providerObjectId: row.provider_object_id ?? undefined,
          osDeviceId: row.os_device_id ?? undefined,
          osInode: row.os_inode ?? undefined,
          sizeBytes: row.size_bytes !== null ? Number(row.size_bytes) : undefined,
          headerSha256: row.header_sha256 ?? undefined,
          observedName: row.last_verified_name
        };
        const incoming: PhysicalIdentityEvidence = {
          providerKind: input.providerKind,
          providerObjectId: obs.providerObjectId,
          osDeviceId: obs.osDeviceId,
          osInode: obs.osInode,
          sizeBytes: obs.sizeBytes,
          headerSha256: obs.headerSha256,
          observedName: obs.observedName
        };

        const confidence = evaluatePhysicalIdentityConfidence(prior, incoming);
        // Across distinct NAS mounts (Device A Win vs Device B Mac), osInode differs, so content header/size agreement
        // validates rename/update ONLY if content matches or same inode/providerObjectId!
        const crossDeviceContentMatch =
          input.providerKind === 'nas_smb' &&
          prior.headerSha256 !== undefined &&
          incoming.headerSha256 !== undefined &&
          prior.headerSha256 === incoming.headerSha256 &&
          prior.sizeBytes === incoming.sizeBytes;

        if (confidence === 'certain' || crossDeviceContentMatch) {
          await tx.query(
            `UPDATE physical_source_identities
                SET last_verified_name = $3,
                    provider_object_id = COALESCE($4, provider_object_id),
                    size_bytes = COALESCE($5, size_bytes),
                    header_sha256 = COALESCE($6, header_sha256),
                    source_revision = source_revision + 1,
                    last_verified_at = now()
              WHERE id = $1 AND org_id = $2`,
            [
              obs.physicalIdentityId,
              actor.orgId,
              obs.observedName,
              obs.providerObjectId ?? null,
              obs.sizeBytes ?? null,
              obs.headerSha256 ?? null
            ]
          );
          updatedCount += 1;
        } else {
          ambiguousIds.push(obs.physicalIdentityId);
        }
      }

      const finalAvail: SourceAvailabilityState =
        ambiguousIds.length > 0 ? 'identity_ambiguous' : 'available';

      await tx.query(
        `UPDATE device_source_mappings
            SET availability_state = $5,
                last_checkpoint = COALESCE($6, last_checkpoint),
                observation_epoch = observation_epoch + 1,
                last_observed_at = now()
          WHERE org_id = $1 AND connection_id = $2 AND device_id = $3 AND account_id = $4`,
        [actor.orgId, connectionId, input.deviceId, actor.accountId, finalAvail, input.checkpoint ?? null]
      );
    });

    return {
      connectionId,
      availability: ambiguousIds.length > 0 ? 'identity_ambiguous' : 'available',
      updatedCount,
      ambiguousIds
    };
  }

  async listDeduplicatedProjectSection(
    auth: AuthenticatedRequestContext,
    projectId: string,
    sectionScope: 'work_space' | 'project_documents' | 'project_library',
    includeHidden = false
  ) {
    const actor = this.policy.toActorContext(auth);
    await this.policy.assertProjectAction(null, auth, projectId, 'view_project');

    const res = await this.db.query<{
      inclusion_id: string;
      connection_id: string;
      connection_display_name: string;
      provider_kind: StorageProviderKind;
      physical_identity_id: string;
      section_scope: 'work_space' | 'project_documents' | 'project_library';
      is_folder_root: boolean;
      relative_path: string;
      parent_relative_path: string;
      is_directory: boolean;
      last_verified_name: string;
      size_bytes: string | null;
      modified_at_source: string | null;
      last_verified_at: string;
      hidden_from_section: boolean;
      disconnected_at: string | null;
      connection_state: string;
      connection_disconnected_at: string | null;
      description: string | null;
      stage: string | null;
      progress: WorkSpaceProgress | null;
      reference_number: string | null;
      detected_application: string | null;
      row_revision: string | null;
      field_revisions: Record<string, number> | null;
      is_pinned: boolean;
    }>(
      `SELECT si.id AS inclusion_id, si.connection_id, sc.display_name AS connection_display_name,
              sc.provider_kind, si.physical_identity_id, si.section_scope, si.is_folder_root,
              si.relative_path, si.parent_relative_path,
              COALESCE(si.is_directory, psi.is_directory) AS is_directory,
              COALESCE(NULLIF(si.display_name_snapshot, ''), psi.last_verified_name) AS last_verified_name,
              psi.size_bytes::text,
              si.modified_at_source::text, psi.last_verified_at::text,
              si.hidden_from_section, si.disconnected_at::text, sc.connection_state,
              sc.disconnected_at::text AS connection_disconnected_at,
              sfc.description, sfc.stage, sfc.progress, sfc.reference_number,
              sfc.detected_application, sfc.row_revision::text, sfc.field_revisions,
              EXISTS (
                SELECT 1 FROM user_pins up
                 WHERE up.org_id = si.org_id AND up.owner_account_id = $4
                   AND up.target_kind IN (
                     'source_inclusion',
                     'work_space_file',
                     'work_space_folder',
                     'project_document',
                     'project_library_item',
                     'organisation_library_item'
                   )
                   AND up.target_id = si.id
              ) AS is_pinned
         FROM source_inclusions si
         JOIN physical_source_identities psi ON psi.id = si.physical_identity_id AND psi.org_id = si.org_id
         JOIN storage_connections sc ON sc.id = si.connection_id AND sc.org_id = si.org_id
         LEFT JOIN section_file_contexts sfc ON sfc.inclusion_id = si.id AND sfc.org_id = si.org_id
        WHERE si.org_id = $1 AND si.project_id = $2 AND si.section_scope = $3`,
      [actor.orgId, projectId, sectionScope, actor.accountId]
    );

    const records = res.rows.map((r) => ({
      inclusionId: asBrand<SourceInclusionId>(r.inclusion_id),
      connectionId: asBrand<SourceConnectionId>(r.connection_id),
      physicalIdentityId: asBrand<PhysicalSourceIdentityId>(r.physical_identity_id),
      sectionScope: r.section_scope,
      isFolderRoot: r.is_folder_root,
      displayName: r.last_verified_name,
      availability: (r.disconnected_at !== null || r.connection_disconnected_at !== null
        ? 'disconnected'
        : r.connection_state === 'connected'
          ? 'available'
          : r.connection_state === 'permission_revoked'
            ? 'permission_revoked'
            : r.connection_state === 'reauth_required'
              ? 'reauth_required'
              : 'temporarily_unavailable') as SourceAvailabilityState,
      hiddenFromSection: r.hidden_from_section,
      isDisconnected: r.disconnected_at !== null || r.connection_disconnected_at !== null
    }));

    const visibleDeduplicated = deduplicateSectionInclusions(records, sectionScope).filter(
      (entry) => includeHidden || !entry.hiddenFromSection
    );

    const rowByInclusionId = new Map(res.rows.map((r) => [r.inclusion_id, r]));
    const attentionConnections = new Set(
      res.rows
        .filter((r) => r.connection_state !== 'connected' && r.disconnected_at === null)
        .map((r) => r.connection_id)
    );

    const connSummaryMap = new Map<
      string,
      {
        connectionId: string;
        providerKind: StorageProviderKind;
        displayName: string;
        state: string;
        entryCount: number;
        isFolderRoot: boolean;
        disconnectedAt: string | null;
      }
    >();
    for (const r of res.rows) {
      const prev = connSummaryMap.get(r.connection_id);
      if (!prev) {
        connSummaryMap.set(r.connection_id, {
          connectionId: r.connection_id,
          providerKind: r.provider_kind,
          displayName: r.connection_display_name,
          state: r.connection_disconnected_at ? 'disconnected' : r.connection_state,
          entryCount: r.disconnected_at ? 0 : 1,
          isFolderRoot: r.is_folder_root,
          disconnectedAt: r.connection_disconnected_at ?? r.disconnected_at
        });
      } else if (!r.disconnected_at) {
        prev.entryCount += 1;
      }
    }

    const enrichedEntries = visibleDeduplicated.map((e) => {
      const r = rowByInclusionId.get(e.primaryInclusionId)!;
      const detectedApp = r.is_directory
        ? 'Folder'
        : r.detected_application ?? detectApplicationFromFileName(e.displayName).detectedApplication;
      const storageLocationLabel =
        e.availability === 'permission_revoked' || e.availability === 'provider_permission_revoked'
          ? null
          : r.relative_path
            ? `${r.connection_display_name}/${r.relative_path}`.replace(/\/+/g, '/')
            : r.connection_display_name;

      const contextMetadata =
        sectionScope === 'project_documents'
          ? null
          : {
              description: r.description,
              stage: r.stage,
              progress: r.progress,
              referenceNumber: r.reference_number,
              rowRevision: Number(r.row_revision ?? '1'),
              fieldRevisions: r.field_revisions ?? {
                description: 1,
                stage: 1,
                progress: 1,
                referenceNumber: 1
              }
            };

      const isRevoked =
        e.availability === 'permission_revoked' || e.availability === 'provider_permission_revoked';
      const safeDisplayName = isRevoked
        ? r.is_directory
          ? 'Unavailable folder (no storage access)'
          : 'Unavailable file (no storage access)'
        : e.displayName;

      return {
        ...e,
        displayName: safeDisplayName,
        connectionId: r.connection_id,
        connectionDisplayName: r.connection_display_name,
        providerKind: r.provider_kind,
        relativePath: isRevoked ? '' : r.relative_path,
        parentRelativePath: isRevoked ? '' : r.parent_relative_path,
        isDirectory: r.is_directory,
        detectedApplication: isRevoked ? 'Unavailable' : detectedApp,
        fileType: isRevoked ? null : inferDocumentFileType(e.displayName, r.is_directory),
        fileSizeBytes: isRevoked || r.size_bytes === null ? null : Number(r.size_bytes),
        lastModifiedAt: isRevoked ? null : (r.modified_at_source ?? r.last_verified_at),
        storageLocationLabel,
        pinned: r.is_pinned,
        // Project Documents NEVER exposes Work Space metadata silently (§5)
        contextMetadata
      };
    });

    const { stages, stageAliases } = await this.listOrgApprovedStages(auth);
    const dashboardSummary =
      sectionScope === 'work_space'
        ? computeProjectWorkSpaceDashboardSummary(
            enrichedEntries
              .filter((e) => !e.isDirectory)
              .map((e) => ({
                stage: e.contextMetadata?.stage ?? null,
                progress: e.contextMetadata?.progress ?? null,
                hiddenFromSection: e.hiddenFromSection
              }))
          )
        : undefined;

    return {
      entries: enrichedEntries,
      connections: Array.from(connSummaryMap.values()),
      approvedStages: stages,
      stageAliases,
      dashboardSummary,
      needsAttentionConnectionCount: attentionConnections.size
    };
  }

  async updateSectionMetadata(
    auth: AuthenticatedRequestContext,
    inclusionId: string,
    input: UpdateSectionMetadataRequest
  ): Promise<{
    inclusionId: string;
    updated: boolean;
    rowRevision: number;
    fieldRevisions: Record<string, number>;
  }> {
    const actor = this.policy.toActorContext(auth);
    if (auth.activeMembership!.orgLifecycle !== 'active') {
      throw new DomainError('RESTRICTED_READ_ONLY', 'Cannot edit Work Space metadata in Restricted mode');
    }

    const incRes = await this.db.query<{
      id: string;
      project_id: string | null;
      section_scope: SectionScopeKind;
      is_directory: boolean;
    }>(
      `SELECT id, project_id, section_scope, COALESCE(is_directory, false) AS is_directory
         FROM source_inclusions
        WHERE id = $1 AND org_id = $2`,
      [inclusionId, actor.orgId]
    );
    const inc = incRes.rows[0];
    if (!inc) {
      throw new DomainError('NOT_FOUND', 'Source inclusion not found');
    }
    if (inc.section_scope === 'project_documents') {
      throw new DomainError(
        'FORBIDDEN',
        'Project Documents does not support user-maintained Description, Stage, Progress, or Reference Number metadata'
      );
    }
    if (
      (inc.section_scope === 'organisation_library' || inc.section_scope === 'project_library') &&
      inc.is_directory &&
      typeof input.description === 'string' &&
      input.description.trim().length > 0
    ) {
      throw new DomainError(
        'VALIDATION_ERROR',
        'Library descriptions are file-only; folders cannot have descriptions'
      );
    }
    if (inc.section_scope === 'organisation_library') {
      this.policy.assertOrgAction(auth, actor.orgId, 'manage_org_library');
    } else if (inc.project_id) {
      await this.policy.assertProjectAction(null, auth, inc.project_id, 'manage_sources');
    }

    return this.db.withTransaction(async (tx) => {
      let canonicalStage = input.stage === undefined ? undefined : input.stage?.trim() || null;
      if (canonicalStage) {
        await tx.query('SELECT id FROM organisations WHERE id = $1 FOR SHARE', [actor.orgId]);
        const stageRes = await tx.query<{ label: string }>(
          `SELECT label FROM org_work_space_stages WHERE org_id = $1 AND is_active = true
            AND (label = $2 OR $2 = ANY(previous_labels))`, [actor.orgId, canonicalStage]
        );
        if (!stageRes.rows[0]) throw new DomainError('PRECONDITION_FAILED', `Stage '${input.stage}' is not an active Organisation-approved Stage`);
        canonicalStage = stageRes.rows[0].label;
      }
      const curRes = await tx.query<{
        description: string | null;
        stage: string | null;
        progress: WorkSpaceProgress | null;
        reference_number: string | null;
        detected_application: string | null;
        row_revision: string;
        field_revisions: Record<SafeWorkSpaceMetaField, number>;
      }>(
        `SELECT description, stage, progress, reference_number, detected_application,
                row_revision::text, field_revisions
           FROM section_file_contexts
          WHERE inclusion_id = $1 AND org_id = $2
          FOR UPDATE`,
        [inclusionId, actor.orgId]
      );

      const cur = curRes.rows[0];
      const curRev = Number(cur?.row_revision ?? '1');
      const curFieldRevs: Record<SafeWorkSpaceMetaField, number> = cur?.field_revisions ?? {
        description: 1,
        stage: 1,
        progress: 1,
        referenceNumber: 1
      };

      const merge = evaluateWorkSpaceMetadataFieldMerge({
        current: {
          description: cur?.description ?? null,
          stage: cur?.stage ?? null,
          progress: cur?.progress ?? null,
          referenceNumber: cur?.reference_number ?? null,
          fieldRevisions: curFieldRevs
        },
        patch: {
          description: input.description,
          stage: canonicalStage,
          progress: input.progress,
          referenceNumber: input.referenceNumber
        },
        baseFieldRevisions: (input.baseFieldRevisions ?? {}) as Partial<Record<SafeWorkSpaceMetaField, number>>,
        fallbackBaseRevision: input.expectedRevision ?? curRev
      });

      if (merge.outcome === 'conflict') {
        throw new DomainError(
          'CONFLICT',
          `Conflicting concurrent Work Space edits on: ${merge.conflictingFields.join(', ')}`,
          {
            details: {
              conflictKind: 'work_space_metadata_conflict',
              authoritativeRevision: curRev,
              conflictingFields: merge.conflictingFields,
              authoritativeContent: {
                description: cur?.description ?? null,
                stage: cur?.stage ?? null,
                progress: cur?.progress ?? null,
                referenceNumber: cur?.reference_number ?? null,
                fieldRevisions: curFieldRevs
              }
            }
          }
        );
      }

      const nextRev = cur ? curRev + 1 : 1;
      const nextState = merge.mergedState;
      await tx.query(
        `INSERT INTO section_file_contexts (
           org_id, inclusion_id, description, stage, progress, reference_number, detected_application,
           row_revision, field_revisions, updated_at
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, now())
         ON CONFLICT (inclusion_id) DO UPDATE SET
           description = EXCLUDED.description,
           stage = EXCLUDED.stage,
           progress = EXCLUDED.progress,
           reference_number = EXCLUDED.reference_number,
           detected_application = COALESCE(EXCLUDED.detected_application, section_file_contexts.detected_application),
           row_revision = EXCLUDED.row_revision,
           field_revisions = EXCLUDED.field_revisions,
           updated_at = now()`,
        [
          actor.orgId,
          inclusionId,
          nextState.description,
          nextState.stage,
          nextState.progress,
          nextState.referenceNumber,
          input.detectedApplication ?? cur?.detected_application ?? null,
          nextRev,
          JSON.stringify(nextState.fieldRevisions)
        ]
      );

      return {
        inclusionId,
        updated: true,
        rowRevision: nextRev,
        fieldRevisions: nextState.fieldRevisions
      };
    });
  }

  async locateInclusion(
    auth: AuthenticatedRequestContext,
    inclusionId: string,
    input: LocateSourceInclusionRequest
  ) {
    const actor = this.policy.toActorContext(auth);
    const incRes = await this.db.query<{
      project_id: string | null;
      physical_identity_id: string;
      provider_kind: StorageProviderKind;
      provider_object_id: string | null;
      os_device_id: string | null;
      os_inode: string | null;
      size_bytes: string | null;
      header_sha256: string | null;
      last_verified_name: string;
    }>(
      `SELECT si.project_id, si.physical_identity_id, psi.provider_kind, psi.provider_object_id,
              psi.os_device_id, psi.os_inode, psi.size_bytes::text, psi.header_sha256, psi.last_verified_name
         FROM source_inclusions si
         JOIN physical_source_identities psi ON psi.id = si.physical_identity_id AND psi.org_id = si.org_id
        WHERE si.id = $1 AND si.org_id = $2`,
      [inclusionId, actor.orgId]
    );
    const row = incRes.rows[0];
    if (!row) throw new DomainError('NOT_FOUND', 'Source inclusion not found');
    if (row.project_id) {
      await this.policy.assertProjectAction(null, auth, row.project_id, 'manage_sources');
    }

    const confidence = evaluatePhysicalIdentityConfidence(
      {
        providerKind: row.provider_kind,
        providerObjectId: row.provider_object_id ?? undefined,
        osDeviceId: row.os_device_id ?? undefined,
        osInode: row.os_inode ?? undefined,
        sizeBytes: row.size_bytes !== null ? Number(row.size_bytes) : undefined,
        headerSha256: row.header_sha256 ?? undefined,
        observedName: row.last_verified_name
      },
      {
        providerKind: input.providerKind,
        providerObjectId: input.providerObjectId,
        osDeviceId: input.osDeviceId,
        osInode: input.osInode,
        sizeBytes: input.sizeBytes,
        headerSha256: input.headerSha256,
        observedName: input.observedName
      }
    );

    if (confidence === 'ambiguous' && !input.confirmUseAsReplacement) {
      return {
        resolved: false,
        identityMatch: 'ambiguous' as const,
        availability: 'identity_ambiguous' as const
      };
    }

    await this.db.query(
      `UPDATE physical_source_identities
          SET provider_object_id = COALESCE($3, provider_object_id),
              os_device_id = COALESCE($4, os_device_id),
              os_inode = COALESCE($5, os_inode),
              size_bytes = COALESCE($6, size_bytes),
              header_sha256 = COALESCE($7, header_sha256),
              last_verified_name = $8,
              source_revision = source_revision + 1,
              last_verified_at = now()
        WHERE id = $1 AND org_id = $2`,
      [
        row.physical_identity_id,
        actor.orgId,
        input.providerObjectId ?? null,
        input.osDeviceId ?? null,
        input.osInode ?? null,
        input.sizeBytes ?? null,
        input.headerSha256 ?? null,
        input.observedName
      ]
    );
    return {
      resolved: true,
      identityMatch: confidence,
      availability: 'available' as const
    };
  }

  async reconnectConnection(auth: AuthenticatedRequestContext, connectionId: string) {
    const actor = this.policy.toActorContext(auth);
    if (auth.activeMembership!.orgLifecycle !== 'active') {
      throw new DomainError('RESTRICTED_READ_ONLY', 'Cannot reconnect source while Restricted');
    }
    const connRes = await this.db.query<{ id: string }>(
      `SELECT id FROM storage_connections WHERE id = $1 AND org_id = $2`,
      [connectionId, actor.orgId]
    );
    if (connRes.rows.length === 0) throw new DomainError('NOT_FOUND', 'Storage connection not found');

    await this.db.withTransaction(async (tx) => {
      await tx.query(
        `UPDATE storage_connections
            SET connection_state = 'connected', disconnected_at = NULL
          WHERE id = $1 AND org_id = $2`,
        [connectionId, actor.orgId]
      );
      await tx.query(
        `UPDATE source_inclusions
            SET disconnected_at = NULL
          WHERE connection_id = $1 AND org_id = $2`,
        [connectionId, actor.orgId]
      );
    });
    return { reconnected: true, connectionId };
  }

  async discardInclusionMetadata(auth: AuthenticatedRequestContext, inclusionId: string) {
    const actor = this.policy.toActorContext(auth);
    const incRes = await this.db.query<{
      project_id: string | null;
      disconnected_at: string | null;
    }>(
      `SELECT project_id, disconnected_at::text FROM source_inclusions WHERE id = $1 AND org_id = $2`,
      [inclusionId, actor.orgId]
    );
    const inc = incRes.rows[0];
    if (!inc) throw new DomainError('NOT_FOUND', 'Source inclusion not found');
    if (inc.project_id) {
      await this.policy.assertProjectAction(null, auth, inc.project_id, 'discard_disconnected_metadata');
    }
    if (inc.disconnected_at === null) {
      throw new DomainError('PRECONDITION_FAILED', 'Only disconnected inclusion metadata can be discarded');
    }
    await this.db.query(
      `DELETE FROM section_file_contexts WHERE inclusion_id = $1 AND org_id = $2`,
      [inclusionId, actor.orgId]
    );
    return { discarded: true };
  }

  async setInclusionVisibility(
    auth: AuthenticatedRequestContext,
    inclusionId: string,
    input: SetInclusionVisibilityBackendRequest
  ): Promise<{ inclusionId: string; hiddenFromSection: boolean }> {
    const actor = this.policy.toActorContext(auth);
    const incRes = await this.db.query<{
      project_id: string | null;
      section_scope: SectionScopeKind;
    }>(
      `SELECT project_id, section_scope FROM source_inclusions WHERE id = $1 AND org_id = $2`,
      [inclusionId, actor.orgId]
    );
    const inc = incRes.rows[0];
    if (!inc) throw new DomainError('NOT_FOUND', 'Source inclusion not found');

    if (inc.section_scope === 'organisation_library') {
      this.policy.assertOrgAction(auth, actor.orgId, 'manage_org_library');
    } else if (inc.project_id) {
      await this.policy.assertProjectAction(null, auth, inc.project_id, 'manage_sources');
    }

    await this.db.query(
      `UPDATE source_inclusions SET hidden_from_section = $3 WHERE id = $1 AND org_id = $2`,
      [inclusionId, actor.orgId, input.hiddenFromSection]
    );
    return { inclusionId, hiddenFromSection: input.hiddenFromSection };
  }

  async removeInclusion(
    auth: AuthenticatedRequestContext,
    inclusionId: string
  ): Promise<{ removed: boolean; physicalFilesDeleted: false }> {
    const actor = this.policy.toActorContext(auth);
    const incRes = await this.db.query<{
      project_id: string | null;
      section_scope: SectionScopeKind;
    }>(
      `SELECT project_id, section_scope FROM source_inclusions WHERE id = $1 AND org_id = $2`,
      [inclusionId, actor.orgId]
    );
    const inc = incRes.rows[0];
    if (!inc) throw new DomainError('NOT_FOUND', 'Source inclusion not found');

    if (inc.section_scope === 'organisation_library') {
      this.policy.assertOrgAction(auth, actor.orgId, 'manage_org_library');
    } else if (inc.project_id) {
      await this.policy.assertProjectAction(null, auth, inc.project_id, 'manage_sources');
    }

    await this.db.query(
      `UPDATE source_inclusions SET disconnected_at = now() WHERE id = $1 AND org_id = $2`,
      [inclusionId, actor.orgId]
    );
    return { removed: true, physicalFilesDeleted: false };
  }

  async disconnectConnection(
    auth: AuthenticatedRequestContext,
    connectionId: string,
    input: DisconnectSourceBackendRequest
  ): Promise<{ disconnected: boolean; physicalFilesDeleted: false }> {
    const actor = this.policy.toActorContext(auth);
    const connRes = await this.db.query<{ id: string }>(
      `SELECT id FROM storage_connections WHERE id = $1 AND org_id = $2`,
      [connectionId, actor.orgId]
    );
    if (connRes.rows.length === 0) throw new DomainError('NOT_FOUND', 'Storage connection not found');

    if (auth.activeMembership!.orgLifecycle !== 'active') {
      throw new DomainError('FORBIDDEN', 'Disconnecting storage requires active workspace writes');
    }

    await this.db.withTransaction(async (tx) => {
      await tx.query(
        `UPDATE storage_connections
            SET connection_state = 'disconnected', disconnected_at = now()
          WHERE id = $1 AND org_id = $2`,
        [connectionId, actor.orgId]
      );
      await tx.query(
        `UPDATE source_inclusions
            SET disconnected_at = COALESCE(disconnected_at, now())
          WHERE connection_id = $1 AND org_id = $2`,
        [connectionId, actor.orgId]
      );
      await this.auditJobs.appendAudit(tx, {
        orgId: actor.orgId,
        actorAccountId: actor.accountId,
        targetKind: 'storage_connection',
        targetId: connectionId,
        action: 'source_connection_disconnected',
        metadata: { confirmDisconnect: input.confirmDisconnect }
      });
    });

    return { disconnected: true, physicalFilesDeleted: false };
  }

  async authorisePhysicalOperation(
    auth: AuthenticatedRequestContext,
    input: AuthoriseFileOperationRequest,
    fallbackProviderAuthority?: {
      providerConnected: boolean;
      canRead: boolean;
      canWrite: boolean;
      canDelete: boolean;
    }
  ) {
    const actor = this.policy.toActorContext(auth);
    const providerAuthority = input.providerAuthority ??
      fallbackProviderAuthority ?? {
        providerConnected: true,
        canRead: input.operation === 'open',
        canWrite: false,
        canDelete: false
      };

    const srcRes = await this.db.query<{
      inclusion_id: string;
      connection_id: string;
      project_id: string | null;
      section_scope: SectionScopeKind;
      physical_identity_id: string;
      provider_kind: StorageProviderKind;
      connection_state: string;
      disconnected_at: string | null;
    }>(
      `SELECT si.id AS inclusion_id, si.connection_id, si.project_id, si.section_scope,
              si.physical_identity_id, sc.provider_kind, sc.connection_state, si.disconnected_at::text
         FROM source_inclusions si
         JOIN storage_connections sc ON sc.id = si.connection_id AND sc.org_id = si.org_id
        WHERE si.id = $1 AND si.org_id = $2`,
      [input.sourceInclusionId, actor.orgId]
    );
    const src = srcRes.rows[0];
    if (!src) {
      throw new DomainError('NOT_FOUND', 'Source inclusion not found');
    }
    if (src.disconnected_at !== null) {
      throw new DomainError('PRECONDITION_FAILED', 'Source inclusion is disconnected');
    }
    if (src.project_id && src.project_id !== input.projectId) {
      throw new DomainError('FORBIDDEN', 'Source inclusion does not belong to requested Project');
    }

    const cap = assessProviderCapabilities(src.provider_kind);
    if (!cap.implemented) {
      throw new DomainError(
        'PRECONDITION_FAILED',
        cap.unavailableReason ?? `Storage provider '${src.provider_kind}' is not implemented`
      );
    }
    if (src.connection_state === 'reauth_required') {
      throw new DomainError(
        'PRECONDITION_FAILED',
        `Cloud storage provider '${src.provider_kind}' requires explicit OAuth authorisation`
      );
    }

    // FILE-NAS-01: enforce caller's device owns a verified mapping when deviceId is provided
    if (input.deviceId && (src.provider_kind === 'local_fs' || src.provider_kind === 'nas_smb')) {
      const mapping = await this.db.query<{ id: string }>(
        `SELECT id FROM device_source_mappings
          WHERE org_id = $1 AND connection_id = $2 AND device_id = $3 AND account_id = $4`,
        [actor.orgId, src.connection_id, input.deviceId, actor.accountId]
      );
      if (mapping.rows.length === 0) {
        throw new DomainError(
          'FORBIDDEN',
          'Current device has no local/NAS storage mapping for this source'
        );
      }
    }

    const destProjectId = input.destinationProjectId ?? input.projectId;
    const destSectionScope = input.destinationSectionScope ?? src.section_scope;

    if (input.operation !== 'open') {
      const libDecision = evaluateLibraryOperationPolicy({
        actorRole: actor.role,
        sourceSection: src.section_scope,
        destinationSection: destSectionScope,
        sourceProjectId: src.project_id ?? undefined,
        destinationProjectId: destProjectId,
        operation: input.operation
      });
      if (!libDecision.allowed) {
        throw new DomainError('FORBIDDEN', libDecision.reason ?? 'Library transfer policy rejected');
      }
    }

    const { effective: srcEffective } = await this.policy.resolveEffectiveProjectAccess(
      null,
      auth,
      input.projectId
    );
    this.policy.assertPhysicalAction(
      srcEffective.level,
      auth.activeMembership!.orgLifecycle,
      providerAuthority,
      input.operation
    );

    if (destProjectId !== input.projectId) {
      const { effective: destEffective } = await this.policy.resolveEffectiveProjectAccess(
        null,
        auth,
        destProjectId
      );
      this.policy.assertPhysicalAction(
        destEffective.level,
        auth.activeMembership!.orgLifecycle,
        providerAuthority,
        input.operation
      );
    }

    if (input.operation === 'delete_from_storage' && input.confirmDeleteFromStorage !== true) {
      throw new DomainError(
        'PRECONDITION_FAILED',
        'Delete from Storage requires explicit physical-deletion confirmation'
      );
    }
    if (input.collisionPolicy === 'replace' && input.confirmReplace === false) {
      throw new DomainError(
        'PRECONDITION_FAILED',
        'Replace collision policy requires explicit destructive confirmation'
      );
    }

    let isCrossProvider = false;
    const destConnId = input.destinationConnectionId ?? src.connection_id;
    if (input.destinationConnectionId && input.destinationConnectionId !== src.connection_id) {
      const destConnRes = await this.db.query<{ provider_kind: StorageProviderKind }>(
        `SELECT provider_kind FROM storage_connections WHERE id = $1 AND org_id = $2`,
        [input.destinationConnectionId, actor.orgId]
      );
      if (destConnRes.rows.length === 0) {
        throw new DomainError('NOT_FOUND', 'Destination connection not found');
      }
      isCrossProvider = destConnRes.rows[0]!.provider_kind !== src.provider_kind;
    }

    if (isCrossProvider && input.operation === 'move') {
      if (srcEffective.level !== 'full') {
        throw new DomainError(
          'FORBIDDEN',
          'Cross-provider Move requires Project Full Access on source; use Copy instead'
        );
      }
      if (!providerAuthority.canDelete) {
        throw new DomainError('FORBIDDEN', 'Source provider delete authority required for cross-provider Move');
      }
      if (input.crossProviderApproved !== true) {
        throw new DomainError('PRECONDITION_FAILED', 'Cross-provider Move requires explicit approval');
      }
    }

    const authorisationId = crypto.randomUUID();
    if (input.operation !== 'open') {
      await this.db.query(
        `INSERT INTO physical_file_operations (
           id, org_id, actor_account_id, device_id, operation_kind, source_identity_id,
           source_connection_id, destination_connection_id, source_context_id, destination_context_id,
           target_name, collision_policy, is_cross_provider, state, diagnostic_message
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, 'approved', $14)`,
        [
          authorisationId,
          actor.orgId,
          actor.accountId,
          input.deviceId ?? actor.accountId,
          input.operation,
          src.physical_identity_id,
          src.connection_id,
          destConnId,
          input.projectId,
          destProjectId,
          input.targetName,
          input.collisionPolicy,
          isCrossProvider,
          'Authorised by backend Policy Engine'
        ]
      );
    }

    return {
      authorised: true,
      authorisationId,
      operation: input.operation,
      collisionPolicy: input.collisionPolicy,
      isCrossProvider
    };
  }
}

@Controller('v1/sources')
@UseGuards(AuthContextGuard)
export class SourcesController {
  constructor(private readonly sourcesService: SourcesService) {}

  @Post()
  register(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Body(new ZodValidationPipe(RegisterSourceRequestSchema)) body: RegisterSourceRequest
  ) {
    return this.sourcesService.registerSourceConnection(auth, body);
  }

  @Post('connections/:connectionId/device-mappings')
  registerDeviceMapping(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Param('connectionId') connectionId: string,
    @Body(new ZodValidationPipe(RegisterDeviceMappingRequestSchema)) body: RegisterDeviceMappingRequest
  ) {
    return this.sourcesService.registerDeviceMapping(auth, connectionId, body);
  }

  @Get('connections/:connectionId/status')
  getConnectionStatus(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Param('connectionId') connectionId: string,
    @Query('deviceId') deviceId?: string
  ) {
    return this.sourcesService.getConnectionStatus(auth, connectionId, deviceId);
  }

  @Post('connections/:connectionId/observe')
  observeConnection(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Param('connectionId') connectionId: string,
    @Body(new ZodValidationPipe(ObserveSourceBackendRequestSchema)) body: ObserveSourceBackendRequest
  ) {
    return this.sourcesService.observeConnection(auth, connectionId, body);
  }

  @Get('connections')
  listConnections(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Query('scope') scope?: string
  ) {
    const resolvedScope = scope === 'personal' ? 'personal' : 'organisation';
    return this.sourcesService.listConnectionsByScope(auth, resolvedScope);
  }

  @Post('connections/:connectionId/authorize')
  authorizeCloudConnection(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Param('connectionId') connectionId: string,
    @Body(new ZodValidationPipe(AuthorizeSourceConnectionRequestSchema))
    body: AuthorizeSourceConnectionRequest
  ) {
    return this.sourcesService.authorizeCloudConnection(auth, connectionId, body);
  }

  @Post('connections/:connectionId/revoke-auth')
  revokeCloudConnection(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Param('connectionId') connectionId: string
  ) {
    return this.sourcesService.revokeCloudConnectionAuth(auth, connectionId);
  }

  @Get('orgs/stages')
  listOrgStages(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Query('includeInactive') includeInactive?: string
  ) {
    return this.sourcesService.listOrgApprovedStages(auth, includeInactive === 'true');
  }

  @Post('orgs/stages')
  updateOrgStages(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Body(new ZodValidationPipe(UpdateOrgWorkSpaceStagesRequestSchema)) body: UpdateOrgWorkSpaceStagesRequest
  ) {
    return this.sourcesService.updateOrgApprovedStages(auth, body);
  }

  @Patch('orgs/stages/:stageId')
  renameOrgStage(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Param('stageId') stageId: string,
    @Body(new ZodValidationPipe(RenameOrgWorkSpaceStageRequestSchema)) body: RenameOrgWorkSpaceStageRequest
  ) {
    return this.sourcesService.renameOrgApprovedStage(auth, stageId, body);
  }

  @Get('preferences/work-space')
  getWorkSpacePrefs(@CurrentAuth() auth: AuthenticatedRequestContext) {
    return this.sourcesService.getUserWorkSpacePreferences(auth);
  }

  @Patch('preferences/work-space')
  saveWorkSpacePrefs(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Body(new ZodValidationPipe(UserWorkSpacePreferencesSchema)) body: UserWorkSpacePreferences
  ) {
    return this.sourcesService.updateUserWorkSpacePreferences(auth, body);
  }

  @Get('preferences/project-documents')
  getProjectDocumentsPrefs(@CurrentAuth() auth: AuthenticatedRequestContext) {
    return this.sourcesService.getUserProjectDocumentsPreferences(auth);
  }

  @Patch('preferences/project-documents')
  saveProjectDocumentsPrefs(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Body(new ZodValidationPipe(UpdateProjectDocumentsPreferencesRequestSchema))
    body: UpdateProjectDocumentsPreferencesRequest
  ) {
    return this.sourcesService.updateUserProjectDocumentsPreferences(auth, body);
  }

  @Get('preferences/organisation-library')
  getOrgLibraryPrefs(@CurrentAuth() auth: AuthenticatedRequestContext) {
    return this.sourcesService.getUserLibraryPreferences(auth, 'organisation_library');
  }

  @Patch('preferences/organisation-library')
  saveOrgLibraryPrefs(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Body(new ZodValidationPipe(UpdateLibraryPreferencesRequestSchema))
    body: UpdateLibraryPreferencesRequest
  ) {
    return this.sourcesService.updateUserLibraryPreferences(auth, 'organisation_library', body);
  }

  @Get('preferences/project-library')
  getProjectLibraryPrefs(@CurrentAuth() auth: AuthenticatedRequestContext) {
    return this.sourcesService.getUserLibraryPreferences(auth, 'project_library');
  }

  @Patch('preferences/project-library')
  saveProjectLibraryPrefs(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Body(new ZodValidationPipe(UpdateLibraryPreferencesRequestSchema))
    body: UpdateLibraryPreferencesRequest
  ) {
    return this.sourcesService.updateUserLibraryPreferences(auth, 'project_library', body);
  }

  @Get('organisation-library')
  listOrganisationLibrary(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Query('includeHidden') includeHidden?: string
  ) {
    return this.sourcesService.listOrganisationLibrary(auth, includeHidden === 'true');
  }

  @Post('library/copy-to-project')
  copyLibraryToProject(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Body(new ZodValidationPipe(CopyLibraryToProjectRequestSchema))
    body: CopyLibraryToProjectRequest
  ) {
    return this.sourcesService.copyLibraryMasterToProject(auth, body);
  }

  @Post('connections/:connectionId/disconnect')
  disconnectConnection(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Param('connectionId') connectionId: string,
    @Body(new ZodValidationPipe(DisconnectSourceBackendRequestSchema)) body: DisconnectSourceBackendRequest
  ) {
    return this.sourcesService.disconnectConnection(auth, connectionId, body);
  }

  @Post('connections/:connectionId/reconnect')
  reconnectConnection(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Param('connectionId') connectionId: string
  ) {
    return this.sourcesService.reconnectConnection(auth, connectionId);
  }

  @Post('identities')
  createIdentity(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Body(new ZodValidationPipe(CreatePhysicalIdentityRequestSchema)) body: CreatePhysicalIdentityRequest
  ) {
    return this.sourcesService.createOrMatchPhysicalIdentity(auth, body);
  }

  @Post('inclusions')
  include(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Body(new ZodValidationPipe(CreateSourceInclusionRequestSchema)) body: CreateSourceInclusionRequest
  ) {
    return this.sourcesService.createInclusion(auth, body);
  }

  @Patch('inclusions/:inclusionId/metadata')
  updateMetadata(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Param('inclusionId') inclusionId: string,
    @Body(new ZodValidationPipe(UpdateSectionMetadataRequestSchema)) body: UpdateSectionMetadataRequest
  ) {
    return this.sourcesService.updateSectionMetadata(auth, inclusionId, body);
  }

  @Delete('inclusions/:inclusionId/metadata')
  discardMetadata(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Param('inclusionId') inclusionId: string
  ) {
    return this.sourcesService.discardInclusionMetadata(auth, inclusionId);
  }

  @Post('inclusions/:inclusionId/locate')
  locateInclusion(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Param('inclusionId') inclusionId: string,
    @Body(new ZodValidationPipe(LocateSourceInclusionRequestSchema)) body: LocateSourceInclusionRequest
  ) {
    return this.sourcesService.locateInclusion(auth, inclusionId, body);
  }

  @Patch('inclusions/:inclusionId/visibility')
  setVisibility(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Param('inclusionId') inclusionId: string,
    @Body(new ZodValidationPipe(SetInclusionVisibilityBackendRequestSchema)) body: SetInclusionVisibilityBackendRequest
  ) {
    return this.sourcesService.setInclusionVisibility(auth, inclusionId, body);
  }

  @Delete('inclusions/:inclusionId')
  removeInclusion(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Param('inclusionId') inclusionId: string
  ) {
    return this.sourcesService.removeInclusion(auth, inclusionId);
  }

  @Get('projects/:projectId/work-space')
  listWorkSpace(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Param('projectId') projectId: string,
    @Query('includeHidden') includeHidden?: string
  ) {
    return this.sourcesService.listDeduplicatedProjectSection(
      auth,
      projectId,
      'work_space',
      includeHidden === 'true'
    );
  }

  @Get('projects/:projectId/documents')
  listProjectDocuments(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Param('projectId') projectId: string,
    @Query('includeHidden') includeHidden?: string
  ) {
    return this.sourcesService.listDeduplicatedProjectSection(
      auth,
      projectId,
      'project_documents',
      includeHidden === 'true'
    );
  }

  @Get('projects/:projectId/library')
  listProjectLibrary(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Param('projectId') projectId: string,
    @Query('includeHidden') includeHidden?: string
  ) {
    return this.sourcesService.listDeduplicatedProjectSection(
      auth,
      projectId,
      'project_library',
      includeHidden === 'true'
    );
  }

  @Post('operations/authorise')
  authorise(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Body(new ZodValidationPipe(AuthoriseFileOperationRequestSchema)) body: AuthoriseFileOperationRequest
  ) {
    return this.sourcesService.authorisePhysicalOperation(auth, body);
  }

  @Post('storage/verify')
  async verifyStorage(
    @CurrentAuth() _auth: AuthenticatedRequestContext,
    @Body() body: { kind?: string; location?: string; providerLabel?: string }
  ) {
    const kind = body?.kind;
    const rawLocation = typeof body?.location === 'string' ? body.location.trim() : '';
    if (kind !== 'local' && kind !== 'nas' && kind !== 'cloud') {
      throw new BadRequestException('Storage kind must be local, nas, or cloud.');
    }
    if (!rawLocation) {
      return {
        status: 'not_connected',
        writable: false,
        resolvedPath: null,
        message: 'Enter an authorised storage directory path.'
      };
    }
    if (rawLocation.split(/[\\/]/).includes('..') || !path.isAbsolute(rawLocation)) {
      return {
        status: 'failed',
        writable: false,
        resolvedPath: null,
        message: 'Storage path must be an absolute path without parent-directory traversal.'
      };
    }
    try {
      const stat = await fs.stat(rawLocation);
      if (!stat.isDirectory()) {
        return {
          status: 'failed',
          writable: false,
          resolvedPath: null,
          message: 'The specified path is not a directory.'
        };
      }
      const resolvedPath = await fs.realpath(rawLocation);
      await fs.access(resolvedPath, fsConstants.R_OK);
      let writable = false;
      try {
        await fs.access(resolvedPath, fsConstants.W_OK);
        writable = true;
      } catch {
        writable = false;
      }
      return {
        status: writable ? 'connected' : 'read_only',
        writable,
        resolvedPath,
        message: writable ? 'Verified read and write access.' : 'Directory is readable but read-only.'
      };
    } catch (err) {
      const code = (err as NodeJS.ErrnoException)?.code;
      if (kind === 'cloud' && code === 'ENOENT') {
        return {
          status: 'auth_required',
          writable: false,
          resolvedPath: null,
          message:
            'Cloud provider OAuth is not configured on this host; select an existing OS-synchronised folder or authenticate the provider.'
        };
      }
      if (code === 'EACCES' || code === 'EPERM') {
        return {
          status: 'permission_denied',
          writable: false,
          resolvedPath: null,
          message: 'Permission denied when accessing this storage location.'
        };
      }
      return {
        status: 'unavailable',
        writable: false,
        resolvedPath: null,
        message: 'Storage location is unavailable or does not exist.'
      };
    }
  }

  @Post('storage/create-project-dir')
  async createProjectDirectory(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Body() body: { rootPath?: string; projectName?: string }
  ) {
    if (!auth.accountId) {
      throw new ForbiddenException('Authenticated account is required to create physical Project directories.');
    }
    const rawRoot = typeof body?.rootPath === 'string' ? body.rootPath.trim() : '';
    const rawName = typeof body?.projectName === 'string' ? body.projectName.trim() : '';
    if (!rawRoot || !path.isAbsolute(rawRoot) || rawRoot.split(/[\\/]/).includes('..')) {
      throw new BadRequestException('A valid, verified absolute storage root path is required.');
    }
    if (!rawName || /[<>:"/\\|?*]/.test(rawName) || rawName === '.' || rawName === '..' || /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\.|$)/i.test(rawName)) {
      throw new BadRequestException('Project name contains invalid or reserved filesystem characters.');
    }
    let realRoot: string;
    try {
      const stat = await fs.stat(rawRoot);
      if (!stat.isDirectory()) {
        throw new BadRequestException('Storage root is not a directory.');
      }
      realRoot = await fs.realpath(rawRoot);
      await fs.access(realRoot, fsConstants.R_OK | fsConstants.W_OK);
    } catch (err) {
      if (err instanceof BadRequestException) throw err;
      throw new ForbiddenException('Storage root is unavailable or not writable.');
    }
    const targetPath = path.join(realRoot, rawName);
    if (path.dirname(targetPath) !== realRoot || path.basename(targetPath) !== rawName) {
      throw new ForbiddenException('Target directory escapes the authorised storage root.');
    }
    try {
      await fs.access(targetPath);
      throw new ConflictException(
        `Directory "${rawName}" already exists at ${realRoot}. Choose a different name or register the existing folder explicitly.`
      );
    } catch (err) {
      if (err instanceof ConflictException) throw err;
    }
    await fs.mkdir(targetPath, { recursive: false });
    const createdStat = await fs.stat(targetPath);
    if (!createdStat.isDirectory()) {
      throw new BadRequestException('Failed to verify created Project directory.');
    }
    return {
      created: true,
      directoryPath: targetPath,
      rootPath: realRoot
    };
  }

  @Post('storage/browse')
  async browseStorage(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Body() body: { rootPath?: string; relativePath?: string; limit?: number }
  ) {
    if (!auth.accountId) {
      throw new ForbiddenException('Authenticated account is required to browse storage.');
    }
    const rawRoot = typeof body?.rootPath === 'string' ? body.rootPath.trim() : '';
    const rawRel = typeof body?.relativePath === 'string' ? body.relativePath.trim().replace(/^[\\/]+/, '') : '';
    const limit = Math.min(Math.max(Number(body?.limit ?? 200), 1), 1000);

    if (!rawRoot || !path.isAbsolute(rawRoot) || rawRoot.split(/[\\/]/).includes('..')) {
      throw new BadRequestException('A valid absolute storage root path is required.');
    }
    if (rawRel && rawRel.split(/[\\/]/).includes('..')) {
      throw new ForbiddenException('Relative path cannot escape the authorised storage root.');
    }

    let realRoot: string;
    try {
      const rootStat = await fs.stat(rawRoot);
      if (!rootStat.isDirectory()) {
        throw new BadRequestException('Storage root is not a directory.');
      }
      realRoot = await fs.realpath(rawRoot);
      await fs.access(realRoot, fsConstants.R_OK);
    } catch (err) {
      if (err instanceof BadRequestException) throw err;
      throw new ForbiddenException('Storage location is unavailable or access denied.');
    }

    const candidate = rawRel ? path.resolve(realRoot, rawRel) : realRoot;
    let realTarget: string;
    try {
      realTarget = await fs.realpath(candidate);
      const relCheck = path.relative(realRoot, realTarget);
      if (relCheck.startsWith('..') || path.isAbsolute(relCheck)) {
        throw new ForbiddenException('Target directory escapes the authorised storage root.');
      }
      const targetStat = await fs.stat(realTarget);
      if (!targetStat.isDirectory()) {
        throw new BadRequestException('Target path is not a directory.');
      }
    } catch (err) {
      if (err instanceof ForbiddenException || err instanceof BadRequestException) throw err;
      throw new BadRequestException('Directory is unavailable or does not exist.');
    }

    const dirents = await fs.readdir(realTarget, { withFileTypes: true });
    const entries: Array<{
      name: string;
      relativePath: string;
      fullPath: string;
      isDirectory: boolean;
      sizeBytes: number | null;
      extension: string;
      modifiedAt: string | null;
      inaccessible?: boolean;
    }> = [];

    for (const d of dirents) {
      if (entries.length >= limit) break;
      const entryFull = path.join(realTarget, d.name);
      const entryRel = path.relative(realRoot, entryFull).replace(/\\/g, '/');
      let sizeBytes: number | null = null;
      let modifiedAt: string | null = null;
      let inaccessible = false;
      try {
        const st = await fs.stat(entryFull);
        sizeBytes = st.isDirectory() ? null : st.size;
        modifiedAt = st.mtime.toISOString();
      } catch {
        inaccessible = true;
      }
      entries.push({
        name: d.name,
        relativePath: entryRel,
        fullPath: entryFull,
        isDirectory: d.isDirectory(),
        sizeBytes,
        extension: d.isDirectory() ? '' : path.extname(d.name).slice(1).toLowerCase(),
        modifiedAt,
        ...(inaccessible ? { inaccessible: true } : {})
      });
    }

    entries.sort((a, b) => {
      if (a.isDirectory !== b.isDirectory) return a.isDirectory ? -1 : 1;
      return a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
    });

    const normalizedRel = path.relative(realRoot, realTarget).replace(/\\/g, '/');
    const parentRel =
      normalizedRel === ''
        ? null
        : normalizedRel.includes('/')
          ? normalizedRel.slice(0, normalizedRel.lastIndexOf('/'))
          : '';

    return {
      rootPath: realRoot,
      currentPath: realTarget,
      relativePath: normalizedRel,
      parentRelativePath: parentRel,
      totalEntries: dirents.length,
      truncated: dirents.length > limit,
      entries
    };
  }
}

@Module({
  imports: [PolicyModule, AuditJobsModule],
  controllers: [SourcesController],
  providers: [SourcesService],
  exports: [SourcesService]
})
export class SourcesModule {}
