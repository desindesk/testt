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
import { AskConversationsModule, AskConversationsService } from '../search-ai/ask-conversations.module';
import { ExportCollector } from './export-collector';

@Injectable()
export class LifecycleExportService {
  constructor(
    private readonly db: DatabaseService,
    private readonly policy: PolicyService,
    private readonly auditJobs: AuditJobsService,
    private readonly conversations: AskConversationsService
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
    const { manifest } = await this.collect(auth, input.scope, input.projectId ?? null);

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

  private async collect(auth: AuthenticatedRequestContext, scope: ExportManifest['scope'], projectId: string | null) {
    const actor = this.policy.toActorContext(auth);
    const collector = new ExportCollector(this.db, this.policy, this.conversations, auth, actor.orgId);
    if (scope === 'personal') await collector.personal();
    else if (scope === 'organisation') await collector.organisation();
    else await collector.project(projectId!);
    const { files, counts, sources, unavailable, redactions } = collector.result();
    const manifest: ExportManifest = {
      export_version: '1.0.0',
      scope,
      principal_account_id: actor.accountId,
      created_at: new Date().toISOString(),
      native_record_types: Object.keys(counts).sort(),
      counts,
      // Records keep their Creative Work OS ids, so there is nothing to map.
      record_id_mapping: {},
      source_reference_list: sources,
      permission_omissions: scope === 'organisation'
        ? ['private_boards', 'ai_conversations', 'private_standalone_tasks', 'personal_reminders', 'direct_and_group_chat']
        : scope === 'project' ? ['chat', 'personal_reminders'] : [],
      source_unavailable: unavailable,
      indexing_coverage: 'native_records_and_file_references',
      excluded_physical_binaries: true,
      redactions: ['sign_in_credentials', 'storage_credentials', 'payment_details', ...(redactions ? [`${redactions}_references_without_current_access`] : [])],
      partial_or_complete_status: unavailable.length || redactions ? 'partial' : 'complete'
    };
    return { files, manifest };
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
    // A package belongs to the person who prepared it, whatever role someone else has.
    if (job.requested_by_account_id !== actor.accountId) throw new DomainError('NOT_FOUND', 'Export job not found');
    if (Date.parse(job.expires_at) <= Date.now()) {
      throw new DomainError('PRECONDITION_FAILED', 'Export download window has expired');
    }

    let projectAccess: 'view' | 'edit' | 'full' | 'none' = 'none';
    if (job.scope === 'project' && job.project_id) {
      const resolved = await this.policy.resolveEffectiveProjectAccess(null, auth, job.project_id);
      projectAccess = resolved.effective.level;
    }

    this.policy.assertExportAccess(auth, job.scope, job.requested_by_account_id, projectAccess);

    // Collected again now, so a right lost after Prepare Export is already gone from the download.
    const { files, manifest } = await this.collect(auth, job.scope, job.project_id);
    const zip = new JSZip();
    zip.file('manifest.json', JSON.stringify(manifest, null, 2));
    for (const file of files) zip.file(file.path, file.text);
    zip.file('README.md', [
      '# Creative Work OS export', '', `Scope: ${job.scope}`, `Created: ${manifest.created_at}`, `Coverage: ${manifest.partial_or_complete_status}`, '',
      'JSON files hold the full records. CSV and Markdown files repeat the readable parts.',
      'Your own files are not included. files.json and files.csv list them by reference only, and give no access to them.',
      ...(manifest.source_unavailable.length ? ['', `${manifest.source_unavailable.length} file references could not be verified, so their names are left out. manifest.json lists their ids.`] : [])
    ].join('\n') + '\n');

    const buffer = await zip.generateAsync({ type: 'nodebuffer' });
    return { buffer, manifest };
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
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Content-Disposition', `attachment; filename="cwos-export-${jobId}.zip"`);
    res.send(buffer);
  }
}

@Module({
  imports: [PolicyModule, AuditJobsModule, AskConversationsModule],
  controllers: [LifecycleExportController],
  providers: [LifecycleExportService],
  exports: [LifecycleExportService]
})
export class LifecycleExportModule {}
