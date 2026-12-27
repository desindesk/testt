import { openFiles } from '../../common/files/open-files';
import {
  Body,
  Controller,
  Delete,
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
  FolderContentsRequest,
  FolderContentsRequestSchema,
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
  UserWorkSpacePreferencesSchema,
  AddToProjectRequest,
  AddToProjectRequestSchema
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
import { FolderAccessController, FolderAccessService } from './folder-access';

@Injectable()
export class SourcesService {
  constructor(
    private readonly db: DatabaseService,
    private readonly policy: PolicyService,
    private readonly auditJobs: AuditJobsService
  ) {}

  /** Another person's own storage connection is as good as missing. */
  private async findConnection(auth: AuthenticatedRequestContext, connectionId: string) {
    const actor = this.policy.toActorContext(auth);
    const connection = (await this.db.query<{ id: string; owner_account_id: string; scope_ownership: 'personal' | 'organisation'; provider_kind: StorageProviderKind }>(
      `SELECT id, owner_account_id, scope_ownership, provider_kind FROM storage_connections WHERE id = $1 AND org_id = $2`,
      [connectionId, actor.orgId]
    )).rows[0];
    if (!connection || (connection.scope_ownership === 'personal' && connection.owner_account_id !== actor.accountId)) {
      throw new DomainError('NOT_FOUND', 'Storage connection not found in current organisation');
    }
    return connection;
  }

  /** Disconnecting reaches everyone who uses the folder, so it needs the right to manage every place that shows it. */
  private async assertCanManageConnection(auth: AuthenticatedRequestContext, connectionId: string) {
    const actor = this.policy.toActorContext(auth);
    const connection = await this.findConnection(auth, connectionId);
    if (connection.owner_account_id === actor.accountId || actor.role === 'admin' || actor.role === 'owner') return;
    const places = await this.db.query<{ project_id: string | null }>(
      `SELECT DISTINCT project_id FROM source_inclusions WHERE connection_id = $1 AND org_id = $2`, [connectionId, actor.orgId]
    );
    if (!places.rows.length || places.rows.some((place) => !place.project_id)) {
      throw new DomainError('FORBIDDEN', 'You cannot change this storage connection');
    }
    for (const place of places.rows) await this.policy.assertProjectAction(null, auth, place.project_id!, 'manage_sources');
  }

  private assertPersonalWrites(auth: AuthenticatedRequestContext) {
    if (auth.activeMembership!.orgLifecycle !== 'active') throw new DomainError('RESTRICTED_READ_ONLY', 'This Organisation is read-only');
  }

  /** What this person took out in a browser. Their desktop app still sees the real files, so it has to be told. */
  private async removedByOwner(actor: { orgId: string; accountId: string }, sectionScope: SectionScopeKind, projectId: string | null): Promise<string[]> {
    const rows = await this.db.query<{ id: string }>(
      `SELECT si.id FROM source_inclusions si JOIN storage_connections sc ON sc.id = si.connection_id
        WHERE si.org_id = $1 AND si.section_scope = $2 AND si.project_id IS NOT DISTINCT FROM $3 AND sc.owner_account_id = $4
          AND si.disconnected_at IS NOT NULL AND NOT si.gone_from_storage AND sc.disconnected_at IS NULL`,
      [actor.orgId, sectionScope, projectId, actor.accountId]
    );
    return rows.rows.map((row) => row.id);
  }

  /** The one rule for changing a registration. Anything it does not know is refused. */
  private async assertCanManageInclusion(auth: AuthenticatedRequestContext, inc: { project_id: string | null; section_scope: SectionScopeKind; owner_account_id: string }) {
    const actor = this.policy.toActorContext(auth);
    if (inc.section_scope === 'organisation_library') this.policy.assertOrgAction(auth, actor.orgId, 'manage_org_library');
    else if (inc.project_id) await this.policy.assertProjectAction(null, auth, inc.project_id, 'manage_sources');
    else if (inc.section_scope === 'personal_workspace' && inc.owner_account_id === actor.accountId) this.assertPersonalWrites(auth);
    else throw new DomainError('NOT_FOUND', 'This file is no longer listed here.');
  }

  /**
   * Add to Projects. The Project gets its own registration of the same physical file, under a connection of its own, so
   * disconnecting one place never breaks the other and the Project never learns the name of the person's folder above it.
   * Personal Descriptions, Stages and Progress stay personal.
   */
  async addToProject(auth: AuthenticatedRequestContext, inclusionId: string, projectId: string): Promise<{ status: 'added' | 'already'; inclusionId: string; connectionId: string }> {
    const actor = this.policy.toActorContext(auth);
    const source = (await this.db.query<{
      project_id: string | null; section_scope: SectionScopeKind; owner_account_id: string; connection_id: string; physical_identity_id: string; relative_path: string; is_directory: boolean;
      name: string; provider_kind: StorageProviderKind; connection_state: string; disconnected_at: string | null; hidden: boolean;
    }>(
      `SELECT si.project_id, si.section_scope, sc.owner_account_id, si.connection_id, si.physical_identity_id, si.relative_path, COALESCE(si.is_directory, psi.is_directory) AS is_directory,
              COALESCE(NULLIF(si.display_name_snapshot, ''), psi.last_verified_name) AS name, sc.provider_kind, sc.connection_state,
              COALESCE(si.disconnected_at, sc.disconnected_at)::text AS disconnected_at, si.hidden_from_section AS hidden
         FROM ${openFiles(auth)} si
         JOIN physical_source_identities psi ON psi.id = si.physical_identity_id AND psi.org_id = si.org_id
         JOIN storage_connections sc ON sc.id = si.connection_id AND sc.org_id = si.org_id
        WHERE si.id = $1 AND si.org_id = $2`,
      [inclusionId, actor.orgId]
    )).rows[0];
    if (!source || !['personal_workspace', 'work_space'].includes(source.section_scope)) throw new DomainError('NOT_FOUND', 'This file is no longer listed here.');
    // Passing a file on needs the right to manage it where it comes from, not only to see it.
    await this.assertCanManageInclusion(auth, source);
    try {
      await this.policy.assertProjectAction(null, auth, projectId, 'manage_sources');
    } catch (cause) {
      if (cause instanceof DomainError && cause.code === 'FORBIDDEN') throw new DomainError('FORBIDDEN', 'You do not have permission to add files here.');
      throw cause;
    }
    if (source.project_id === projectId) return { status: 'already', inclusionId, connectionId: source.connection_id };
    if (source.disconnected_at !== null || source.connection_state !== 'connected') throw new DomainError('PRECONDITION_FAILED', 'Storage is currently unavailable.');

    return this.db.withTransaction(async (tx) => {
      // Two clicks at once must not register the file twice.
      await tx.query('SELECT id FROM projects WHERE id = $1 AND org_id = $2 FOR UPDATE', [projectId, actor.orgId]);
      const there = await tx.query<{ id: string; connection_id: string }>(
        `SELECT si.id, si.connection_id FROM source_inclusions si JOIN storage_connections sc ON sc.id = si.connection_id
          WHERE si.org_id = $1 AND si.project_id = $2 AND si.section_scope = 'work_space' AND si.physical_identity_id = $3 AND si.disconnected_at IS NULL AND sc.disconnected_at IS NULL
          LIMIT 1`,
        [actor.orgId, projectId, source.physical_identity_id]
      );
      if (there.rows[0]) return { status: 'already' as const, inclusionId: there.rows[0].id, connectionId: there.rows[0].connection_id };
      const connectionId = crypto.randomUUID();
      const addedId = crypto.randomUUID();
      await tx.query(
        `INSERT INTO storage_connections (id, org_id, owner_account_id, provider_kind, display_name, provider_account_ref, connection_state, scope_ownership)
         VALUES ($1, $2, $3, $4, $5, 'added-from-workspace', $6, 'organisation')`,
        [connectionId, actor.orgId, actor.accountId, source.provider_kind, source.name, source.connection_state]
      );
      await tx.query(
        `INSERT INTO source_inclusions (id, org_id, connection_id, project_id, section_scope, physical_identity_id, is_folder_root, relative_path, parent_relative_path, is_directory, display_name_snapshot, modified_at_source)
         SELECT $1, org_id, $2, $3, 'work_space', physical_identity_id, $5, '', '', $5, $6, modified_at_source FROM source_inclusions WHERE id = $4`,
        [addedId, connectionId, projectId, inclusionId, source.is_directory, source.name]
      );
      if (source.is_directory) {
        // What is inside follows, with paths that start at the added folder. Hidden and disconnected items stay behind.
        const above = source.relative_path ? `${source.relative_path}/` : '';
        await tx.query(
          `INSERT INTO source_inclusions (id, org_id, connection_id, project_id, section_scope, physical_identity_id, is_folder_root, relative_path, parent_relative_path, is_directory, display_name_snapshot, modified_at_source)
           SELECT gen_random_uuid(), org_id, $1, $2, 'work_space', physical_identity_id, false, substr(relative_path, $5 + 1),
                  CASE WHEN length(parent_relative_path) > $5 THEN substr(parent_relative_path, $5 + 1) ELSE '' END, is_directory, display_name_snapshot, modified_at_source
             FROM source_inclusions
            WHERE org_id = $3 AND connection_id = $4 AND section_scope = $7 AND project_id IS NOT DISTINCT FROM $8 AND id <> $9
              AND left(relative_path, $5) = $6 AND length(relative_path) > $5 AND disconnected_at IS NULL AND NOT hidden_from_section`,
          [connectionId, projectId, actor.orgId, source.connection_id, above.length, above, source.section_scope, source.project_id, inclusionId]
        );
      }
      await this.auditJobs.appendAudit(tx, {
        orgId: actor.orgId, actorAccountId: actor.accountId, targetKind: 'project', targetId: projectId, action: 'source_added_from_workspace',
        metadata: { inclusionId: addedId, isDirectory: source.is_directory }
      });
      return { status: 'added' as const, inclusionId: addedId, connectionId };
    });
  }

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
        'This Organisation is read-only, so no storage can be added.'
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
      throw new DomainError('RESTRICTED_READ_ONLY', 'This Organisation is read-only, so storage cannot be changed.');
    }

    await this.findConnection(auth, connectionId);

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
    await this.findConnection(auth, connectionId);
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
    const connection = await this.findConnection(auth, input.connectionId);
    const identityId = input.localIdentityId ? this.identityOf(actor, input.localIdentityId) : input.physicalIdentityId!;
    if (input.sectionScope === 'personal_workspace') {
      this.assertPersonalWrites(auth);
      if (input.projectId) throw new DomainError('VALIDATION_ERROR', 'A Workspace file belongs to no Project');
      if (connection.scope_ownership !== 'personal') throw new DomainError('FORBIDDEN', 'Workspace files need your own storage connection');
      const known = await this.db.query<{ id: string }>(
        `SELECT si.id FROM source_inclusions si JOIN storage_connections sc ON sc.id = si.connection_id
          WHERE si.org_id = $1 AND sc.owner_account_id = $2 AND si.section_scope = 'personal_workspace' AND si.physical_identity_id = $3 AND si.disconnected_at IS NULL
          LIMIT 1`,
        [actor.orgId, actor.accountId, identityId]
      );
      if (known.rows[0] && !input.id) return { inclusionId: known.rows[0].id };
    } else if (input.sectionScope === 'organisation_library') {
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
        [actor.orgId, identityId]
      );
      if (masterCheck.rows.length > 0) {
        throw new DomainError(
          'CONFLICT',
          'Selected file is a protected Organisation Library master; use Copy to… to create an independent Project copy instead',
          { details: { protectedOrgMaster: true } }
        );
      }
    }

    const inclusionId = input.id ?? crypto.randomUUID();
    if (input.id) {
      const known = (await this.db.query<{ connection_id: string }>('SELECT connection_id FROM source_inclusions WHERE id = $1', [input.id])).rows[0];
      if (known && known.connection_id !== input.connectionId) throw new DomainError('CONFLICT', 'An item belongs to another folder');
      if (known) return { inclusionId };
    }
    if (input.localIdentityId) {
      await this.db.query(
        `INSERT INTO physical_source_identities (id, org_id, provider_kind, size_bytes, last_verified_name, is_directory) VALUES ($1, $2, $3, $4, $5, $6)
         ON CONFLICT (id) DO UPDATE SET size_bytes = EXCLUDED.size_bytes, last_verified_name = EXCLUDED.last_verified_name, last_verified_at = now()`,
        [identityId, actor.orgId, connection.provider_kind, input.sizeBytes ?? null, input.displayNameSnapshot ?? 'File', input.isDirectory ?? input.isFolderRoot]
      );
    }
    await this.db.query(
      `INSERT INTO source_inclusions (
         id, org_id, connection_id, project_id, section_scope, physical_identity_id, is_folder_root,
         relative_path, parent_relative_path, is_directory, display_name_snapshot, modified_at_source
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12) ON CONFLICT (id) DO NOTHING`,
      [
        inclusionId,
        actor.orgId,
        input.connectionId,
        input.projectId ?? null,
        input.sectionScope,
        identityId,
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
      throw new DomainError('RESTRICTED_READ_ONLY', 'This Organisation is read-only, so storage cannot be changed.');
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
      field_revisions: Record<string, number> | null;
      description_updated_at: string | null;
      description_updated_by: string | null;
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
              sfc.description, sfc.row_revision::text, sfc.field_revisions, sfc.updated_at::text AS description_updated_at,
              (SELECT a.display_name FROM accounts a WHERE a.id = sfc.updated_by_account_id) AS description_updated_by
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
              // Without it the next change of the same description would look like someone else's.
              ...(r.field_revisions ? { fieldRevisions: r.field_revisions } : {}),
              updatedAt: r.description_updated_at,
              updatedBy: r.description_updated_by
            }
      };
    });

    const attentionConnections = new Set(
      res.rows
        .filter((r) => r.connection_state !== 'connected' && r.disconnected_at === null)
        .map((r) => r.connection_id)
    );

    return {
      removedIds: await this.removedByOwner(actor, 'organisation_library', null),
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
    await this.findConnection(auth, connectionId);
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
    /** Null for the person's own Workspace. */
    projectId: string | null,
    sectionScope: 'work_space' | 'project_documents' | 'project_library' | 'personal_workspace',
    includeHidden = false
  ) {
    const actor = this.policy.toActorContext(auth);
    if (projectId) await this.policy.assertProjectAction(null, auth, projectId, 'view_project');
    else if (sectionScope === 'personal_workspace') this.policy.assertOrgAction(auth, actor.orgId, 'view_workspace');
    else throw new DomainError('PRECONDITION_FAILED', 'This section needs a Project');

    const res = await this.db.query<{
      inclusion_id: string;
      connection_id: string;
      connection_display_name: string;
      provider_kind: StorageProviderKind;
      physical_identity_id: string;
      section_scope: typeof sectionScope;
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
      details_updated_at: string | null;
      details_updated_by: string | null;
      is_pinned: boolean;
      is_locked: boolean;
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
              sfc.detected_application, sfc.row_revision::text, sfc.field_revisions, sfc.updated_at::text AS details_updated_at,
              (SELECT a.display_name FROM accounts a WHERE a.id = sfc.updated_by_account_id) AS details_updated_by,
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
              ) AS is_pinned,
              EXISTS (SELECT 1 FROM folder_locks fl WHERE fl.inclusion_id = si.id) AS is_locked
         FROM ${openFiles(auth)} si
         JOIN physical_source_identities psi ON psi.id = si.physical_identity_id AND psi.org_id = si.org_id
         JOIN storage_connections sc ON sc.id = si.connection_id AND sc.org_id = si.org_id
         LEFT JOIN section_file_contexts sfc ON sfc.inclusion_id = si.id AND sfc.org_id = si.org_id
        WHERE si.org_id = $1 AND si.section_scope = $3
          AND (si.project_id = $2 OR (si.section_scope = 'personal_workspace' AND sc.owner_account_id = $4))`,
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
              updatedAt: r.details_updated_at,
              updatedBy: r.details_updated_by,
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
        /** Open to chosen people only, and this reader is one of them. */
        locked: r.is_locked,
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
      removedIds: await this.removedByOwner(actor, sectionScope, projectId),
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
      throw new DomainError('RESTRICTED_READ_ONLY', 'This Organisation is read-only, so file details cannot be changed.');
    }

    const incRes = await this.db.query<{
      id: string;
      project_id: string | null;
      section_scope: SectionScopeKind;
      owner_account_id: string;
      is_directory: boolean;
    }>(
      `SELECT id, project_id, section_scope, (SELECT sc.owner_account_id FROM storage_connections sc WHERE sc.id = connection_id) AS owner_account_id, COALESCE(is_directory, false) AS is_directory
         FROM ${openFiles(auth)}
        WHERE id = $1 AND org_id = $2`,
      [inclusionId, actor.orgId]
    );
    const inc = incRes.rows[0];
    if (!inc) {
      throw new DomainError('NOT_FOUND', 'This file is no longer listed here.');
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
    await this.assertCanManageInclusion(auth, inc);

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
        // A change that names no revision is meant for the record as it is now.
        baseFieldRevisions: (input.baseFieldRevisions ?? (input.expectedRevision === undefined ? curFieldRevs : {})) as Partial<Record<SafeWorkSpaceMetaField, number>>,
        fallbackBaseRevision: input.expectedRevision ?? curRev
      });

      if (merge.outcome === 'conflict') {
        throw new DomainError(
          'CONFLICT',
          `Someone else changed the ${merge.conflictingFields.map((field) => (field === 'referenceNumber' ? 'reference number' : field)).join(' and ')} at the same time. Look at it again, then save your change.`,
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
           row_revision, field_revisions, updated_at, updated_by_account_id
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, now(), $10)
         ON CONFLICT (inclusion_id) DO UPDATE SET
           description = EXCLUDED.description,
           stage = EXCLUDED.stage,
           progress = EXCLUDED.progress,
           reference_number = EXCLUDED.reference_number,
           detected_application = COALESCE(EXCLUDED.detected_application, section_file_contexts.detected_application),
           row_revision = EXCLUDED.row_revision,
           field_revisions = EXCLUDED.field_revisions,
           updated_at = now(), updated_by_account_id = EXCLUDED.updated_by_account_id`,
        [
          actor.orgId,
          inclusionId,
          nextState.description,
          nextState.stage,
          nextState.progress,
          nextState.referenceNumber,
          input.detectedApplication ?? cur?.detected_application ?? null,
          nextRev,
          JSON.stringify(nextState.fieldRevisions),
          actor.accountId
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
      section_scope: SectionScopeKind;
      owner_account_id: string;
      physical_identity_id: string;
      provider_kind: StorageProviderKind;
      provider_object_id: string | null;
      os_device_id: string | null;
      os_inode: string | null;
      size_bytes: string | null;
      header_sha256: string | null;
      last_verified_name: string;
    }>(
      `SELECT si.project_id, si.section_scope, (SELECT sc.owner_account_id FROM storage_connections sc WHERE sc.id = si.connection_id) AS owner_account_id,
              si.physical_identity_id, psi.provider_kind, psi.provider_object_id,
              psi.os_device_id, psi.os_inode, psi.size_bytes::text, psi.header_sha256, psi.last_verified_name
         FROM ${openFiles(auth)} si
         JOIN physical_source_identities psi ON psi.id = si.physical_identity_id AND psi.org_id = si.org_id
        WHERE si.id = $1 AND si.org_id = $2`,
      [inclusionId, actor.orgId]
    );
    const row = incRes.rows[0];
    if (!row) throw new DomainError('NOT_FOUND', 'This file is no longer listed here.');
    await this.assertCanManageInclusion(auth, row);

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
    await this.assertCanManageConnection(auth, connectionId);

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
          WHERE connection_id = $1 AND org_id = $2 AND NOT gone_from_storage`,
        [connectionId, actor.orgId]
      );
    });
    return { reconnected: true, connectionId };
  }

  /**
   * Deletes what the app knows about a disconnected folder or file: its place, its contents, everything written about them and
   * whatever pointed there. The files are in the customer's storage and stay. Adding the folder again starts afresh.
   */
  async forgetConnection(auth: AuthenticatedRequestContext, connectionId: string): Promise<{ forgotten: boolean; physicalFilesDeleted: false }> {
    const actor = this.policy.toActorContext(auth);
    const connection = await this.findConnection(auth, connectionId);
    if (auth.activeMembership!.orgLifecycle !== 'active') throw new DomainError('RESTRICTED_READ_ONLY', 'This Organisation is read-only, so storage cannot be changed.');
    await this.db.withTransaction(async (tx) => {
      const state = (await tx.query<{ disconnected_at: string | null; provider_account_ref: string }>(
        `SELECT disconnected_at::text, provider_account_ref FROM storage_connections WHERE id = $1 AND org_id = $2 FOR UPDATE`, [connectionId, actor.orgId])).rows[0];
      if (!state) throw new DomainError('NOT_FOUND', 'Storage connection not found in current organisation');
      if (!state.disconnected_at) throw new DomainError('PRECONDITION_FAILED', 'Disconnect the folder first. Its details can be deleted after that.');
      const listed = (await tx.query<{ id: string; physical_identity_id: string; project_id: string | null; section_scope: SectionScopeKind }>(
        `SELECT id, physical_identity_id, project_id, section_scope FROM source_inclusions WHERE connection_id = $1 AND org_id = $2`, [connectionId, actor.orgId])).rows;
      // Everyone who uses a place loses what was written there, so the right is needed in each.
      for (const place of new Map(listed.map((row) => [`${row.section_scope}:${row.project_id}`, row])).values()) {
        if (place.project_id) await this.policy.assertProjectAction(tx, auth, place.project_id, 'discard_disconnected_metadata');
        else await this.assertCanManageInclusion(auth, { ...place, owner_account_id: connection.owner_account_id });
      }
      if (!listed.length) await this.assertCanManageConnection(auth, connectionId);
      const inclusions = listed.map((row) => row.id);
      const gone = (table: string, column: string, ids: string[], also = '') => (ids.length ? tx.query(`DELETE FROM ${table} WHERE org_id = $1 AND ${column} = ANY($2::uuid[]) ${also}`, [actor.orgId, ids]) : null);
      await gone('project_note_attachments', 'source_inclusion_id', inclusions);
      await gone('section_file_contexts', 'inclusion_id', inclusions);
      for (const table of ['user_pins', 'board_placements', 'project_kept_items', 'meeting_related_items']) await gone(table, 'target_id', inclusions);
      await gone('source_inclusions', 'id', inclusions);
      await gone('project_note_attachment_defaults', 'connection_id', [connectionId]);
      // A cloud or network account of the Organisation is managed in Connections. Only the folder it showed is forgotten.
      if (!listed.length || state.provider_account_ref === 'project-folder') {
        for (const table of ['ai_source_consents', 'device_source_mappings']) await gone(table, 'connection_id', [connectionId]);
        await gone('storage_connections', 'id', [connectionId]);
      }
      await gone('physical_source_identities', 'id', [...new Set(listed.map((row) => row.physical_identity_id))],
        `AND NOT EXISTS (SELECT 1 FROM source_inclusions WHERE physical_identity_id = physical_source_identities.id) AND NOT EXISTS (SELECT 1 FROM schedule_attachments WHERE source_identity_id = physical_source_identities.id)
         AND NOT EXISTS (SELECT 1 FROM project_note_attachments WHERE physical_identity_id = physical_source_identities.id)`);
      await this.auditJobs.appendAudit(tx, { orgId: actor.orgId, actorAccountId: actor.accountId, targetKind: 'storage_connection', targetId: connectionId, action: 'source_connection_forgotten', metadata: { items: inclusions.length } });
    });
    return { forgotten: true, physicalFilesDeleted: false };
  }

  async discardInclusionMetadata(auth: AuthenticatedRequestContext, inclusionId: string) {
    const actor = this.policy.toActorContext(auth);
    const incRes = await this.db.query<{
      project_id: string | null;
      section_scope: SectionScopeKind;
      owner_account_id: string;
      disconnected_at: string | null;
    }>(
      `SELECT project_id, section_scope, (SELECT sc.owner_account_id FROM storage_connections sc WHERE sc.id = connection_id) AS owner_account_id, disconnected_at::text FROM ${openFiles(auth)} WHERE id = $1 AND org_id = $2`,
      [inclusionId, actor.orgId]
    );
    const inc = incRes.rows[0];
    if (!inc) throw new DomainError('NOT_FOUND', 'This file is no longer listed here.');
    if (inc.project_id) {
      await this.policy.assertProjectAction(null, auth, inc.project_id, 'discard_disconnected_metadata');
    } else await this.assertCanManageInclusion(auth, inc);
    if (inc.disconnected_at === null) {
      throw new DomainError('PRECONDITION_FAILED', 'The details of a file can be deleted only after its folder is disconnected.');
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
      owner_account_id: string;
    }>(
      `SELECT project_id, section_scope, (SELECT sc.owner_account_id FROM storage_connections sc WHERE sc.id = connection_id) AS owner_account_id FROM ${openFiles(auth)} WHERE id = $1 AND org_id = $2`,
      [inclusionId, actor.orgId]
    );
    const inc = incRes.rows[0];
    if (!inc) throw new DomainError('NOT_FOUND', 'This file is no longer listed here.');

    await this.assertCanManageInclusion(auth, inc);

    await this.db.query(
      `UPDATE source_inclusions SET hidden_from_section = $3 WHERE id = $1 AND org_id = $2`,
      [inclusionId, actor.orgId, input.hiddenFromSection]
    );
    return { inclusionId, hiddenFromSection: input.hiddenFromSection };
  }

  /** The account is part of the key, so nobody can point at an identity of someone else. */
  private identityOf(actor: { orgId: string; accountId: string }, localIdentityId: string): string {
    const key = crypto.createHash('sha256').update(`${actor.orgId}:${actor.accountId}:${localIdentityId}`).digest('hex');
    return `${key.slice(0, 8)}-${key.slice(8, 12)}-5${key.slice(13, 16)}-a${key.slice(17, 20)}-${key.slice(20, 32)}`;
  }

  private async inclusionToManage(auth: AuthenticatedRequestContext, inclusionId: string) {
    const actor = this.policy.toActorContext(auth);
    const inc = (await this.db.query<{ project_id: string | null; section_scope: SectionScopeKind; owner_account_id: string; connection_id: string; relative_path: string; is_directory: boolean }>(
      `SELECT si.project_id, si.section_scope, sc.owner_account_id, si.connection_id, si.relative_path, COALESCE(si.is_directory, false) AS is_directory
         FROM ${openFiles(auth)} si JOIN storage_connections sc ON sc.id = si.connection_id WHERE si.id = $1 AND si.org_id = $2`,
      [inclusionId, actor.orgId]
    )).rows[0];
    if (!inc) throw new DomainError('NOT_FOUND', 'This file is no longer listed here.');
    await this.assertCanManageInclusion(auth, inc);
    const closedInside = await this.db.query(
      `SELECT 1 FROM closed_folders($1) WHERE connection_id = $2 AND ($3 = '' OR left(path, length($3) + 1) = $3 || '/') LIMIT 1`, [actor.membershipId, inc.connection_id, inc.relative_path]);
    if (inc.is_directory && closedInside.rows.length) throw new DomainError('FORBIDDEN', 'There is something in this folder that you cannot open, so you cannot remove the folder. Someone with Full Access can.');
    return { ...inc, orgId: actor.orgId };
  }

  /** Takes the entry out of its section. What is inside a folder goes with it, under the same time, so Undo finds exactly those. */
  async removeInclusion(
    auth: AuthenticatedRequestContext,
    inclusionId: string
  ): Promise<{ removed: boolean; physicalFilesDeleted: false }> {
    const inc = await this.inclusionToManage(auth, inclusionId);
    const inside = inc.relative_path ? `${inc.relative_path}/` : '';
    await this.db.query(
      `UPDATE source_inclusions SET disconnected_at = now()
        WHERE org_id = $2 AND connection_id = $3 AND disconnected_at IS NULL
          AND (id = $1 OR ($4 AND project_id IS NOT DISTINCT FROM $6 AND section_scope = $7 AND left(relative_path, length($5)) = $5))`,
      [inclusionId, inc.orgId, inc.connection_id, inc.is_directory, inside, inc.project_id, inc.section_scope]
    );
    return { removed: true, physicalFilesDeleted: false };
  }

  /** Undo of a removal: brings back what went at that moment, with its details. */
  async restoreInclusion(auth: AuthenticatedRequestContext, inclusionId: string): Promise<{ restored: boolean }> {
    const inc = await this.inclusionToManage(auth, inclusionId);
    const back = await this.db.query<{ id: string }>(
      `UPDATE source_inclusions si SET disconnected_at = NULL
         FROM source_inclusions removed, storage_connections sc
        WHERE removed.id = $1 AND removed.org_id = $2 AND NOT removed.gone_from_storage AND sc.id = removed.connection_id AND sc.disconnected_at IS NULL
          AND si.org_id = $2 AND si.connection_id = removed.connection_id AND si.disconnected_at = removed.disconnected_at AND NOT si.gone_from_storage
        RETURNING si.id`,
      [inclusionId, inc.orgId]
    );
    return { restored: back.rows.length > 0 };
  }

  /**
   * The desktop app of the person who registered a folder tells what is in it, a range of ids at a time, so each request
   * stands on its own and can be sent again. Only names and places inside the folder arrive here, never file contents.
   */
  async receiveFolderContents(auth: AuthenticatedRequestContext, connectionId: string, input: FolderContentsRequest): Promise<{ count: number }> {
    const actor = this.policy.toActorContext(auth);
    const connection = await this.findConnection(auth, connectionId);
    if (connection.owner_account_id !== actor.accountId || !['local_fs', 'nas_smb'].includes(connection.provider_kind)) {
      throw new DomainError('FORBIDDEN', 'Only the person who added this folder can update its contents');
    }
    const root = (await this.db.query<{ project_id: string | null; section_scope: SectionScopeKind; physical_identity_id: string }>(
      `SELECT si.project_id, si.section_scope, si.physical_identity_id FROM source_inclusions si JOIN storage_connections sc ON sc.id = si.connection_id
        WHERE si.connection_id = $1 AND si.org_id = $2 AND si.is_folder_root AND si.relative_path = '' AND si.section_scope IN ('work_space', 'project_documents', 'project_library', 'organisation_library', 'personal_workspace')
          AND si.disconnected_at IS NULL AND sc.disconnected_at IS NULL LIMIT 1`,
      [connectionId, actor.orgId]
    )).rows[0];
    if (!root) throw new DomainError('PRECONDITION_FAILED', 'This folder is not connected');
    await this.assertCanManageInclusion(auth, { ...root, owner_account_id: connection.owner_account_id });

    const ids = input.items.map((item) => item.id);
    const rows = JSON.stringify(input.items.map((item) => {
      const cut = item.relativePath.lastIndexOf('/');
      return {
        id: item.id, identity_id: this.identityOf(actor, item.identityId),
        path: item.relativePath, parent: cut < 0 ? '' : item.relativePath.slice(0, cut), name: item.relativePath.slice(cut + 1),
        is_directory: item.isDirectory, size_bytes: item.sizeBytes ?? null, modified_at: item.modifiedAt ?? null, hidden: item.hidden
      };
    }));
    const RECORDS = `jsonb_to_recordset($1::jsonb) AS r(id uuid, identity_id uuid, path text, parent text, name text, is_directory boolean, size_bytes bigint, modified_at timestamptz, hidden boolean)`;
    await this.db.withTransaction(async (tx) => {
      await tx.query('SELECT id FROM storage_connections WHERE id = $1 FOR UPDATE', [connectionId]);
      const foreign = await tx.query(`SELECT 1 FROM source_inclusions WHERE id = ANY($1::uuid[]) AND connection_id <> $2 LIMIT 1`, [ids, connectionId]);
      if (foreign.rows.length) throw new DomainError('CONFLICT', 'An item belongs to another folder');
      await tx.query(
        `INSERT INTO physical_source_identities (id, org_id, provider_kind, size_bytes, last_verified_name, is_directory)
         SELECT DISTINCT ON (identity_id) identity_id, $2, $3, size_bytes, name, is_directory FROM ${RECORDS}
         ON CONFLICT (id) DO UPDATE SET size_bytes = EXCLUDED.size_bytes, last_verified_name = EXCLUDED.last_verified_name, is_directory = EXCLUDED.is_directory, last_verified_at = now()`,
        [rows, actor.orgId, connection.provider_kind]
      );
      await tx.query(
        `INSERT INTO source_inclusions AS si (id, org_id, connection_id, project_id, section_scope, physical_identity_id, is_folder_root, relative_path, parent_relative_path, is_directory, display_name_snapshot, modified_at_source, hidden_from_section)
         SELECT id, $2, $3, $4, $5, identity_id, false, path, parent, is_directory, name, modified_at, hidden FROM ${RECORDS}
         ON CONFLICT (id) DO UPDATE SET physical_identity_id = EXCLUDED.physical_identity_id, relative_path = EXCLUDED.relative_path, parent_relative_path = EXCLUDED.parent_relative_path,
           is_directory = EXCLUDED.is_directory, display_name_snapshot = EXCLUDED.display_name_snapshot, modified_at_source = EXCLUDED.modified_at_source,
           disconnected_at = CASE WHEN si.gone_from_storage THEN NULL ELSE si.disconnected_at END, gone_from_storage = false
         WHERE si.connection_id = $3`,
        [rows, actor.orgId, connectionId, root.project_id, root.section_scope]
      );
      await tx.query(
        `UPDATE source_inclusions SET disconnected_at = now(), gone_from_storage = true
          WHERE connection_id = $1 AND org_id = $2 AND relative_path <> '' AND disconnected_at IS NULL
            AND ($3::uuid IS NULL OR id > $3::uuid) AND ($4::uuid IS NULL OR id <= $4::uuid) AND NOT (id = ANY($5::uuid[]))
            -- Windows hides a closed folder from this person's app, so its silence says nothing about what is in there.
            AND id IN (SELECT o.id FROM ${openFiles(auth)} o WHERE o.connection_id = $1)`,
        [connectionId, actor.orgId, input.after, input.upTo, ids]
      );
    });
    if (input.upTo === null) await this.updateAddedCopies(auth, connectionId);
    return { count: ids.length };
  }

  /** Folders this person passed on with Add to Projects follow the folder they came from. Hidden items still stay behind. */
  private async updateAddedCopies(auth: AuthenticatedRequestContext, connectionId: string) {
    const actor = this.policy.toActorContext(auth);
    const copies = await this.db.query<{ connection_id: string; project_id: string; above: string }>(
      `SELECT copy.connection_id, copy.project_id, CASE WHEN origin.relative_path = '' THEN '' ELSE origin.relative_path || '/' END AS above
         FROM source_inclusions origin
         JOIN source_inclusions copy ON copy.physical_identity_id = origin.physical_identity_id AND copy.org_id = origin.org_id AND copy.connection_id <> origin.connection_id
          AND copy.is_folder_root AND copy.relative_path = '' AND copy.section_scope = 'work_space' AND copy.disconnected_at IS NULL
         JOIN storage_connections sc ON sc.id = copy.connection_id AND sc.provider_account_ref = 'added-from-workspace' AND sc.owner_account_id = $3 AND sc.disconnected_at IS NULL
        WHERE origin.connection_id = $1 AND origin.org_id = $2 AND origin.is_directory AND origin.disconnected_at IS NULL`,
      [connectionId, actor.orgId, actor.accountId]
    );
    for (const copy of copies.rows) {
      try {
        await this.policy.assertProjectAction(null, auth, copy.project_id, 'manage_sources');
      } catch {
        continue; // Without the right to add files there, the Project keeps what it has.
      }
      const INSIDE = `SELECT physical_identity_id, substr(relative_path, length($3) + 1) AS path, CASE WHEN length(parent_relative_path) > length($3) THEN substr(parent_relative_path, length($3) + 1) ELSE '' END AS parent,
                             is_directory, display_name_snapshot, modified_at_source
                        FROM source_inclusions WHERE connection_id = $1 AND left(relative_path, length($3)) = $3 AND length(relative_path) > length($3) AND disconnected_at IS NULL AND NOT hidden_from_section`;
      await this.db.withTransaction(async (tx) => {
        await tx.query('SELECT id FROM storage_connections WHERE id = $1 FOR UPDATE', [copy.connection_id]);
        const args = [connectionId, copy.connection_id, copy.above];
        await tx.query(
          `UPDATE source_inclusions si SET disconnected_at = now(), gone_from_storage = true
            WHERE si.connection_id = $2 AND si.relative_path <> '' AND si.disconnected_at IS NULL AND si.physical_identity_id NOT IN (SELECT physical_identity_id FROM (${INSIDE}) f)`, args);
        await tx.query(
          `UPDATE source_inclusions si SET relative_path = f.path, parent_relative_path = f.parent, display_name_snapshot = f.display_name_snapshot, modified_at_source = f.modified_at_source,
                  disconnected_at = CASE WHEN si.gone_from_storage THEN NULL ELSE si.disconnected_at END, gone_from_storage = false
             FROM (${INSIDE}) f WHERE si.connection_id = $2 AND si.relative_path <> '' AND si.physical_identity_id = f.physical_identity_id`, args);
        await tx.query(
          `INSERT INTO source_inclusions (id, org_id, connection_id, project_id, section_scope, physical_identity_id, is_folder_root, relative_path, parent_relative_path, is_directory, display_name_snapshot, modified_at_source)
           SELECT gen_random_uuid(), $4, $2, $5, 'work_space', f.physical_identity_id, false, f.path, f.parent, f.is_directory, f.display_name_snapshot, f.modified_at_source
             FROM (${INSIDE}) f WHERE NOT EXISTS (SELECT 1 FROM source_inclusions si WHERE si.connection_id = $2 AND si.physical_identity_id = f.physical_identity_id)`,
          [...args, actor.orgId, copy.project_id]);
      });
    }
  }

  async disconnectConnection(
    auth: AuthenticatedRequestContext,
    connectionId: string,
    input: DisconnectSourceBackendRequest
  ): Promise<{ disconnected: boolean; physicalFilesDeleted: false }> {
    const actor = this.policy.toActorContext(auth);
    await this.assertCanManageConnection(auth, connectionId);

    if (auth.activeMembership!.orgLifecycle !== 'active') {
      throw new DomainError('FORBIDDEN', 'This Organisation is read-only, so storage cannot be changed.');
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
         FROM ${openFiles(auth)} si
         JOIN storage_connections sc ON sc.id = si.connection_id AND sc.org_id = si.org_id
        WHERE si.id = $1 AND si.org_id = $2`,
      [input.sourceInclusionId, actor.orgId]
    );
    const src = srcRes.rows[0];
    if (!src) {
      throw new DomainError('NOT_FOUND', 'This file is no longer listed here.');
    }
    if (src.disconnected_at !== null) {
      throw new DomainError('PRECONDITION_FAILED', 'The folder of this file is disconnected.');
    }
    if (src.section_scope === 'personal_workspace') {
      // These files are opened and changed by the desktop app alone, on the person's own computer.
      throw new DomainError('NOT_FOUND', 'This file is no longer listed here.');
    }
    if (src.project_id && src.project_id !== input.projectId) {
      throw new DomainError('FORBIDDEN', 'This file is not in this Project.');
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

  @Post('connections/:connectionId/forget')
  forgetConnection(@CurrentAuth() auth: AuthenticatedRequestContext, @Param('connectionId') connectionId: string) {
    return this.sourcesService.forgetConnection(auth, connectionId);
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

  @Post('inclusions/:inclusionId/restore')
  restoreInclusion(@CurrentAuth() auth: AuthenticatedRequestContext, @Param('inclusionId') inclusionId: string) {
    return this.sourcesService.restoreInclusion(auth, inclusionId);
  }

  @Post('connections/:connectionId/contents')
  receiveFolderContents(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Param('connectionId') connectionId: string,
    @Body(new ZodValidationPipe(FolderContentsRequestSchema)) body: FolderContentsRequest
  ) {
    return this.sourcesService.receiveFolderContents(auth, connectionId, body);
  }

  @Post('inclusions/:inclusionId/add-to-project')
  addToProject(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Param('inclusionId') inclusionId: string,
    @Body(new ZodValidationPipe(AddToProjectRequestSchema)) body: AddToProjectRequest
  ) {
    return this.sourcesService.addToProject(auth, inclusionId, body.projectId);
  }

  @Get('personal')
  listPersonal(@CurrentAuth() auth: AuthenticatedRequestContext, @Query('includeHidden') includeHidden?: string) {
    return this.sourcesService.listDeduplicatedProjectSection(auth, null, 'personal_workspace', includeHidden === 'true');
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
}

@Module({
  imports: [PolicyModule, AuditJobsModule],
  controllers: [SourcesController, FolderAccessController],
  providers: [SourcesService, FolderAccessService],
  exports: [SourcesService]
})
export class SourcesModule {}
