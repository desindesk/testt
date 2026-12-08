import { Body, Controller, Get, Injectable, Module, Param, Post, Res, UseGuards } from '@nestjs/common';
import crypto from 'node:crypto';
import JSZip from 'jszip';
import { Response } from 'express';
import {
  ExportManifest,
  RequestExportRequest,
  RequestExportSchema
} from '@cwos/api-contracts';
import { DomainError } from '@cwos/domain';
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
export class LifecycleExportService {
  constructor(
    private readonly db: DatabaseService,
    private readonly policy: PolicyService,
    private readonly auditJobs: AuditJobsService
  ) {}

  async requestExport(auth: AuthenticatedRequestContext, input: RequestExportRequest) {
    const actor = this.policy.toActorContext(auth);
    let projectAccess: 'view' | 'edit' | 'full' | 'none' = 'none';

    if (input.scope === 'project') {
      if (!input.projectId) {
        throw new DomainError('VALIDATION_ERROR', 'projectId is required for Project export');
      }
      const resolved = await this.policy.resolveEffectiveProjectAccess(null, auth, input.projectId);
      projectAccess = resolved.effective.level;
    }

    this.policy.assertExportAccess(auth, input.scope, auth.accountId, projectAccess);

    const jobId = crypto.randomUUID();
    const manifest: ExportManifest = {
      export_version: '1.0.0',
      scope: input.scope,
      principal_account_id: actor.accountId,
      created_at: new Date().toISOString(),
      native_record_types:
        input.scope === 'personal'
          ? ['profile', 'private_boards']
          : ['projects', 'project_notes', 'source_references'],
      counts: {},
      record_id_mapping: {},
      source_reference_list: [],
      permission_omissions:
        input.scope === 'organisation'
          ? ['other_users_private_boards', 'other_users_ai_conversations', 'private_standalone_tasks']
          : [],
      source_unavailable: [],
      indexing_coverage: 'metadata_and_native_records',
      excluded_physical_binaries: true,
      redactions: ['oauth_credentials', 'payment_secrets', 'nas_credentials'],
      partial_or_complete_status: 'complete'
    };

    await this.db.withTransaction(async (tx) => {
      await tx.query(
        `INSERT INTO export_jobs (id, org_id, requested_by_account_id, scope, project_id, status, manifest, expires_at)
         VALUES ($1, $2, $3, $4, $5, 'ready', $6::jsonb, now() + interval '24 hours')`,
        [
          jobId,
          actor.orgId,
          actor.accountId,
          input.scope,
          input.projectId ?? null,
          JSON.stringify(manifest)
        ]
      );
      await this.auditJobs.appendAudit(tx, {
        orgId: actor.orgId,
        actorAccountId: actor.accountId,
        targetKind: 'export_job',
        targetId: jobId,
        action: 'export_requested',
        metadata: { scope: input.scope }
      });
    });

    return { exportJobId: jobId, status: 'ready', manifest };
  }

  /**
   * Revalidates current access at DOWNLOAD time too (Tech Spec §27.2):
   * Losing Project Full Access or Org Admin/Owner between prepare and download blocks download!
   */
  async buildVerifiedExportZip(
    auth: AuthenticatedRequestContext,
    jobId: string
  ): Promise<{ buffer: Buffer; manifest: ExportManifest }> {
    const actor = this.policy.toActorContext(auth);
    const jobRes = await this.db.query<{
      id: string;
      org_id: string;
      requested_by_account_id: string;
      scope: 'project' | 'organisation' | 'personal';
      project_id: string | null;
      status: string;
      manifest: ExportManifest;
      expires_at: string;
    }>('SELECT * FROM export_jobs WHERE id = $1 AND org_id = $2', [jobId, actor.orgId]);

    if (jobRes.rows.length === 0) {
      throw new DomainError('NOT_FOUND', 'Export job not found');
    }
    const job = jobRes.rows[0]!;
    if (Date.parse(job.expires_at) <= Date.now()) {
      throw new DomainError('PRECONDITION_FAILED', 'Export download window has expired');
    }

    let projectAccess: 'view' | 'edit' | 'full' | 'none' = 'none';
    if (job.scope === 'project' && job.project_id) {
      const resolved = await this.policy.resolveEffectiveProjectAccess(null, auth, job.project_id);
      projectAccess = resolved.effective.level;
    }

    this.policy.assertExportAccess(auth, job.scope, job.requested_by_account_id, projectAccess);

    const zip = new JSZip();
    const nativePayload: Record<string, unknown> = { scope: job.scope, orgId: actor.orgId };

    if (job.scope === 'personal') {
      // Export ONLY the requesting account's private boards, never another member's!
      const boards = await this.db.query(
        'SELECT id, name, description, layout, row_revision FROM private_boards WHERE org_id = $1 AND owner_account_id = $2',
        [actor.orgId, actor.accountId]
      );
      nativePayload.privateBoards = boards.rows;
    } else if (job.scope === 'organisation') {
      const projects = await this.db.query(
        'SELECT id, name, lifecycle, row_revision FROM projects WHERE org_id = $1',
        [actor.orgId]
      );
      nativePayload.projects = projects.rows;
    } else if (job.scope === 'project' && job.project_id) {
      const notes = await this.db.query(
        'SELECT id, title, content, row_revision FROM project_notes WHERE org_id = $1 AND project_id = $2',
        [actor.orgId, job.project_id]
      );
      nativePayload.notes = notes.rows;
    }

    zip.file('manifest.json', JSON.stringify(job.manifest, null, 2));
    zip.file('native-records.json', JSON.stringify(nativePayload, null, 2));
    zip.file('README.md', `# Creative Work OS Export\n\nScope: ${job.scope}\nPhysical binaries excluded: true\n`);

    const buffer = await zip.generateAsync({ type: 'nodebuffer' });
    return { buffer, manifest: job.manifest };
  }
}

@Controller('v1/exports')
@UseGuards(AuthContextGuard)
export class LifecycleExportController {
  constructor(private readonly exportService: LifecycleExportService) {}

  @Post()
  request(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Body(new ZodValidationPipe(RequestExportSchema)) body: RequestExportRequest
  ) {
    return this.exportService.requestExport(auth, body);
  }

  @Get(':jobId/download')
  async download(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Param('jobId') jobId: string,
    @Res() res: Response
  ) {
    const { buffer } = await this.exportService.buildVerifiedExportZip(auth, jobId);
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', `attachment; filename="cwos-export-${jobId}.zip"`);
    res.send(buffer);
  }
}

@Module({
  imports: [PolicyModule, AuditJobsModule],
  controllers: [LifecycleExportController],
  providers: [LifecycleExportService],
  exports: [LifecycleExportService]
})
export class LifecycleExportModule {}
