import { Body, Controller, Get, Injectable, Module, Param, Post, UseGuards } from '@nestjs/common';
import crypto from 'node:crypto';
import {
  AuthoriseFileOperationRequest,
  AuthoriseFileOperationRequestSchema,
  CreateSourceInclusionRequest,
  CreateSourceInclusionRequestSchema,
  RegisterSourceRequest,
  RegisterSourceRequestSchema
} from '@cwos/api-contracts';
import {
  DomainError,
  PhysicalSourceIdentityId,
  SourceConnectionId,
  SourceInclusionId,
  deduplicateSectionInclusions,
  asBrand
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
  ): Promise<{ connectionId: string }> {
    const actor = this.policy.toActorContext(auth);
    if (auth.activeMembership!.orgLifecycle === 'restricted') {
      throw new DomainError('RESTRICTED_READ_ONLY', 'Cannot create new storage connections in Restricted mode');
    }

    const connectionId = crypto.randomUUID();
    await this.db.withTransaction(async (tx) => {
      await tx.query(
        `INSERT INTO storage_connections (id, org_id, owner_account_id, provider_kind, display_name, provider_account_ref, connection_state)
         VALUES ($1, $2, $3, $4, $5, $6, 'connected')`,
        [
          connectionId,
          actor.orgId,
          actor.accountId,
          input.providerKind,
          input.displayName,
          input.providerAccountRef
        ]
      );

      if (input.deviceLocalPathHint) {
        await tx.query(
          `INSERT INTO device_source_mappings (org_id, connection_id, device_id, account_id, local_path_hint)
           VALUES ($1, $2, $3, $4, $5)`,
          [actor.orgId, connectionId, input.deviceId, actor.accountId, input.deviceLocalPathHint]
        );
      }

      await this.auditJobs.appendAudit(tx, {
        orgId: actor.orgId,
        actorAccountId: actor.accountId,
        targetKind: 'storage_connection',
        targetId: connectionId,
        action: 'source_connection_registered',
        metadata: { providerKind: input.providerKind }
      });
    });

    return { connectionId };
  }

  async createInclusion(auth: AuthenticatedRequestContext, input: CreateSourceInclusionRequest) {
    const actor = this.policy.toActorContext(auth);
    if (input.projectId) {
      await this.policy.assertProjectAction(null, auth, input.projectId, 'manage_sources');
    } else {
      this.policy.assertOrgAction(auth, actor.orgId, 'manage_org_library');
    }

    const inclusionId = crypto.randomUUID();
    await this.db.query(
      `INSERT INTO source_inclusions (id, org_id, connection_id, project_id, section_scope, physical_identity_id, is_folder_root)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [
        inclusionId,
        actor.orgId,
        input.connectionId,
        input.projectId ?? null,
        input.sectionScope,
        input.physicalIdentityId,
        input.isFolderRoot
      ]
    );
    return { inclusionId };
  }

  async listDeduplicatedProjectSection(
    auth: AuthenticatedRequestContext,
    projectId: string,
    sectionScope: 'work_space' | 'project_documents' | 'project_library'
  ) {
    const actor = this.policy.toActorContext(auth);
    await this.policy.assertProjectAction(null, auth, projectId, 'view_project');

    const res = await this.db.query<{
      inclusion_id: string;
      connection_id: string;
      physical_identity_id: string;
      section_scope: 'work_space' | 'project_documents' | 'project_library';
      is_folder_root: boolean;
      last_verified_name: string;
      hidden_from_section: boolean;
      disconnected_at: string | null;
      connection_state: string;
    }>(
      `SELECT si.id AS inclusion_id, si.connection_id, si.physical_identity_id, si.section_scope,
              si.is_folder_root, psi.last_verified_name, si.hidden_from_section,
              si.disconnected_at::text, sc.connection_state
         FROM source_inclusions si
         JOIN physical_source_identities psi ON psi.id = si.physical_identity_id AND psi.org_id = si.org_id
         JOIN storage_connections sc ON sc.id = si.connection_id AND sc.org_id = si.org_id
        WHERE si.org_id = $1 AND si.project_id = $2 AND si.section_scope = $3`,
      [actor.orgId, projectId, sectionScope]
    );

    const records = res.rows.map((r) => ({
      inclusionId: asBrand<SourceInclusionId>(r.inclusion_id),
      connectionId: asBrand<SourceConnectionId>(r.connection_id),
      physicalIdentityId: asBrand<PhysicalSourceIdentityId>(r.physical_identity_id),
      sectionScope: r.section_scope,
      isFolderRoot: r.is_folder_root,
      displayName: r.last_verified_name,
      availability: (r.connection_state === 'connected' ? 'available' : 'temporarily_unavailable') as
        | 'available'
        | 'temporarily_unavailable',
      hiddenFromSection: r.hidden_from_section,
      isDisconnected: r.disconnected_at !== null
    }));

    return {
      entries: deduplicateSectionInclusions(records, sectionScope)
    };
  }

  async authorisePhysicalOperation(
    auth: AuthenticatedRequestContext,
    input: AuthoriseFileOperationRequest,
    providerAuthority: { providerConnected: boolean; canRead: boolean; canWrite: boolean; canDelete: boolean }
  ) {
    const { effective } = await this.policy.resolveEffectiveProjectAccess(
      null,
      auth,
      input.projectId
    );
    this.policy.assertPhysicalAction(
      effective.level,
      auth.activeMembership!.orgLifecycle,
      providerAuthority,
      input.operation
    );
    return {
      authorised: true,
      authorisationId: crypto.randomUUID(),
      operation: input.operation,
      collisionPolicy: input.collisionPolicy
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

  @Post('inclusions')
  include(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Body(new ZodValidationPipe(CreateSourceInclusionRequestSchema)) body: CreateSourceInclusionRequest
  ) {
    return this.sourcesService.createInclusion(auth, body);
  }

  @Get('projects/:projectId/work-space')
  listWorkSpace(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Param('projectId') projectId: string
  ) {
    return this.sourcesService.listDeduplicatedProjectSection(auth, projectId, 'work_space');
  }

  @Post('operations/authorise')
  authorise(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Body(new ZodValidationPipe(AuthoriseFileOperationRequestSchema)) body: AuthoriseFileOperationRequest
  ) {
    // Live provider capability proof is verified by client/adapter; default fail-closed if unverified
    return this.sourcesService.authorisePhysicalOperation(auth, body, {
      providerConnected: true,
      canRead: true,
      canWrite: false,
      canDelete: false
    });
  }
}

@Module({
  imports: [PolicyModule, AuditJobsModule],
  controllers: [SourcesController],
  providers: [SourcesService],
  exports: [SourcesService]
})
export class SourcesModule {}
