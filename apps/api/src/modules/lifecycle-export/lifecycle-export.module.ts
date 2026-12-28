import { Body, Controller, Get, Injectable, Module, Param, Post, Res, UseGuards } from '@nestjs/common';
import crypto from 'node:crypto';
import JSZip from 'jszip';
import { Response } from 'express';
import {
  ExportManifest,
  InspectCwosPackageRequest,
  InspectCwosPackageRequestSchema,
  RequestExportRequest,
  RequestExportSchema
} from '@cwos/api-contracts';
import {
  CWOS_PACKAGE_MIME,
  DomainError,
  type CwosInspectResponse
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
import { AskConversationsModule, AskConversationsService } from '../search-ai/ask-conversations.module';
import { decodeAndVerifyCwosPackage, encodeCwosPackage } from './cwos-package';
import { ExportCollector } from './export-collector';

const safeFileSlug = (name: string) =>
  Array.from(name, (ch) => (ch.charCodeAt(0) < 32 ? ' ' : ch))
    .join('')
    .replace(/[<>:"/\\|?*]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80) || 'Creative Work OS Export';

@Injectable()
export class LifecycleExportService {
  constructor(
    private readonly db: DatabaseService,
    private readonly policy: PolicyService,
    private readonly auditJobs: AuditJobsService,
    private readonly conversations: AskConversationsService
  ) {}

  private resolveTargetProjectIds(input: { scope: ExportManifest['scope']; projectId?: string | null; projectIds?: string[] | null }): string[] {
    if (input.scope !== 'project') return [];
    const ids = input.projectIds?.length
      ? [...new Set(input.projectIds)]
      : input.projectId
        ? [input.projectId]
        : [];
    if (ids.length === 0) {
      throw new DomainError('VALIDATION_ERROR', 'At least one projectId is required for Project export');
    }
    return ids;
  }

  private async assertAccessToAllProjects(auth: AuthenticatedRequestContext, projectIds: string[]): Promise<void> {
    for (const pid of projectIds) {
      const resolved = await this.policy.resolveEffectiveProjectAccess(null, auth, pid);
      this.policy.assertExportAccess(auth, 'project', auth.accountId, resolved.effective.level);
    }
  }

  async requestExport(auth: AuthenticatedRequestContext, input: RequestExportRequest) {
    const actor = this.policy.toActorContext(auth);
    const targetProjectIds = this.resolveTargetProjectIds(input);
    // Preserve ZIP default when format is omitted for single-project legacy callers; default to `.cwos` for multi-project or explicit format='cwos'.
    const exportFormat: 'cwos' | 'zip' =
      input.format ?? (input.scope === 'project' && input.projectIds && input.projectIds.length > 0 ? 'cwos' : 'zip');

    if (input.scope === 'project') {
      await this.assertAccessToAllProjects(auth, targetProjectIds);
    } else {
      this.policy.assertExportAccess(auth, input.scope, auth.accountId, 'none');
    }

    const jobId = crypto.randomUUID();
    const { manifest } =
      exportFormat === 'cwos' && input.scope === 'project'
        ? await this.collectCwos(auth, targetProjectIds)
        : await this.collectZip(auth, input.scope, targetProjectIds);

    await this.db.withTransaction(async (tx) => {
      await tx.query(
        `INSERT INTO export_jobs (id, org_id, requested_by_account_id, scope, project_id, status, manifest, expires_at)
         VALUES ($1, $2, $3, $4, $5, 'ready', $6::jsonb, now() + interval '24 hours')`,
        [
          jobId,
          actor.orgId,
          actor.accountId,
          input.scope,
          targetProjectIds.length === 1 ? targetProjectIds[0] : null,
          JSON.stringify(manifest)
        ]
      );
      await this.auditJobs.appendAudit(tx, {
        orgId: actor.orgId,
        actorAccountId: actor.accountId,
        targetKind: 'export_job',
        targetId: jobId,
        action: 'export_requested',
        metadata: { scope: input.scope, format: exportFormat, projectCount: targetProjectIds.length }
      });
    });

    return { exportJobId: jobId, status: 'ready', manifest };
  }

  private async collectCwos(auth: AuthenticatedRequestContext, projectIds: string[]) {
    const actor = this.policy.toActorContext(auth);
    const collector = new ExportCollector(this.db, this.policy, this.conversations, auth, actor.orgId);
    const { payload, counts, sources, unavailable } = await collector.cwosProjects(projectIds);
    const encoded = encodeCwosPackage(payload, counts);
    // Verify integrity of the generated package before reporting success (§15.2)
    decodeAndVerifyCwosPackage(encoded, actor.orgId);

    const manifest: ExportManifest = {
      export_version: '1.0.0',
      export_format: 'cwos',
      scope: 'project',
      principal_account_id: actor.accountId,
      created_at: payload.exportedAt,
      project_ids: payload.projects.map((p) => p.id),
      estimated_bytes: encoded.length,
      native_record_types: Object.keys(counts).sort(),
      counts,
      record_id_mapping: {},
      source_reference_list: sources,
      permission_omissions: ['chat', 'personal_reminders', 'private_workspace_files'],
      source_unavailable: unavailable,
      indexing_coverage: 'native_records_and_file_references',
      excluded_physical_binaries: true,
      redactions: ['sign_in_credentials', 'storage_credentials', 'payment_details', 'smtp_credentials', 'database_credentials', 'private_encryption_keys'],
      partial_or_complete_status: unavailable.length ? 'partial' : 'complete'
    };
    const fileLabel =
      payload.projects.length === 1
        ? `${safeFileSlug(payload.projects[0]!.name)}.cwos`
        : `${safeFileSlug(payload.orgName)} Projects.cwos`;
    return { buffer: encoded, manifest, filename: fileLabel };
  }

  private async collectZip(auth: AuthenticatedRequestContext, scope: ExportManifest['scope'], projectIds: string[]) {
    const actor = this.policy.toActorContext(auth);
    const collector = new ExportCollector(this.db, this.policy, this.conversations, auth, actor.orgId);
    if (scope === 'personal') await collector.personal();
    else if (scope === 'organisation') await collector.organisation();
    else if (projectIds.length === 1) await collector.project(projectIds[0]!);
    else {
      for (const pid of projectIds) {
        await collector.project(pid, `projects/${pid.slice(0, 8)}/`);
      }
    }
    const { files, counts, sources, unavailable, redactions } = collector.result();
    const manifest: ExportManifest = {
      export_version: '1.0.0',
      export_format: 'zip',
      scope,
      principal_account_id: actor.accountId,
      created_at: new Date().toISOString(),
      ...(projectIds.length ? { project_ids: projectIds } : {}),
      native_record_types: Object.keys(counts).sort(),
      counts,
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
   * Revalidates current access at DOWNLOAD time too (Tech Spec §27.2 & §15.2):
   * Losing Project Full Access or Org Admin/Owner between prepare and download blocks download!
   */
  async buildVerifiedExportPackage(
    auth: AuthenticatedRequestContext,
    jobId: string
  ): Promise<{ buffer: Buffer; manifest: ExportManifest; contentType: string; filename: string }> {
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
    if (job.requested_by_account_id !== actor.accountId) {
      throw new DomainError('NOT_FOUND', 'Export job not found');
    }
    if (Date.parse(job.expires_at) <= Date.now()) {
      throw new DomainError('PRECONDITION_FAILED', 'Export download window has expired');
    }

    const storedIds = job.manifest?.project_ids?.length
      ? job.manifest.project_ids
      : job.project_id
        ? [job.project_id]
        : [];
    const format: 'cwos' | 'zip' = job.manifest?.export_format ?? 'zip';

    if (job.scope === 'project') {
      await this.assertAccessToAllProjects(auth, storedIds);
    } else {
      this.policy.assertExportAccess(auth, job.scope, job.requested_by_account_id, 'none');
    }

    if (format === 'cwos' && job.scope === 'project') {
      const { buffer, manifest, filename } = await this.collectCwos(auth, storedIds);
      return { buffer, manifest, contentType: CWOS_PACKAGE_MIME, filename };
    }

    const { files, manifest } = await this.collectZip(auth, job.scope, storedIds);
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
    return {
      buffer,
      manifest,
      contentType: 'application/zip',
      filename: `cwos-export-${jobId}.zip`
    };
  }

  /** Backward-compatible alias for existing callers/tests. */
  async buildVerifiedExportZip(auth: AuthenticatedRequestContext, jobId: string) {
    const { buffer, manifest } = await this.buildVerifiedExportPackage(auth, jobId);
    return { buffer, manifest };
  }

  /**
   * Verifies, decrypts and authorises a `.cwos` package for read-only viewing (§14.3–14.5).
   * - Validates magic header, format version, AES-256-GCM authentication tag & SHA-256 payload digest.
   * - Enforces Organisation boundary and live Project access via PolicyService.
   * - Never modifies any live database records.
   */
  async inspectCwosPackage(auth: AuthenticatedRequestContext, packageBuffer: Buffer): Promise<CwosInspectResponse> {
    const actor = this.policy.toActorContext(auth);
    const { header, payload } = decodeAndVerifyCwosPackage(packageBuffer, actor.orgId);

    const permittedProjects = [];
    let omittedCount = 0;

    for (const proj of payload.projects) {
      // Org Owners & Admins inherently have full visibility; others must have live access to each Project
      if (actor.role === 'owner' || actor.role === 'admin') {
        permittedProjects.push(proj);
        continue;
      }
      const resolved = await this.policy.resolveEffectiveProjectAccess(null, auth, proj.id).catch(() => null);
      if (resolved && resolved.effective.level !== 'none') {
        permittedProjects.push(proj);
      } else {
        omittedCount += 1;
      }
    }

    if (payload.projects.length > 0 && permittedProjects.length === 0) {
      throw new DomainError(
        'FORBIDDEN',
        'Access denied. You do not currently have permission to view the Projects inside this .cwos package.'
      );
    }

    return {
      verified: true,
      readOnlySnapshot: true,
      header,
      payload: {
        ...payload,
        projects: permittedProjects
      },
      omittedUnauthorizedProjectCount: omittedCount
    };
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
    const { buffer, contentType, filename } = await this.exportService.buildVerifiedExportPackage(auth, jobId);
    res.setHeader('Content-Type', contentType);
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Content-Disposition', `attachment; filename="${filename.replace(/"/g, '')}"`);
    res.send(buffer);
  }

  @Post('cwos/inspect')
  async inspectCwos(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Body(new ZodValidationPipe(InspectCwosPackageRequestSchema)) body: InspectCwosPackageRequest
  ) {
    const buffer = Buffer.from(body.packageBase64, 'base64');
    return this.exportService.inspectCwosPackage(auth, buffer);
  }
}

@Module({
  imports: [PolicyModule, AuditJobsModule, AskConversationsModule],
  controllers: [LifecycleExportController],
  providers: [LifecycleExportService],
  exports: [LifecycleExportService]
})
export class LifecycleExportModule {}
