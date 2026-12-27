import { openFiles } from '../../common/files/open-files';
import { Controller, Delete, Get, Injectable, Module, Param, ParseUUIDPipe, Put, UseGuards } from '@nestjs/common';
import { DomainError } from '@cwos/domain';
import { AuthContextGuard, AuthenticatedRequestContext, CurrentAuth } from '../../common/auth/auth-context.guard';
import { DatabaseService } from '../../common/database/database.service';
import { PolicyModule, PolicyService } from '../policy/policy.module';

const kindOf = (value: string) => {
  if (value !== 'note' && value !== 'document') throw new DomainError('VALIDATION_ERROR', 'Only Notes and Documents can be kept at the top');
  return value;
};

/** Notes and Documents kept at the head of a Project's lists. Everyone who can edit the Project shares one choice. */
@Injectable()
export class KeptItemsService {
  constructor(private readonly db: DatabaseService, private readonly policy: PolicyService) {}

  async list(auth: AuthenticatedRequestContext, projectId: string) {
    const actor = this.policy.toActorContext(auth);
    await this.policy.assertProjectAction(null, auth, projectId, 'view_project');
    const { rows } = await this.db.query<{ kind: string; id: string }>(
      `SELECT target_kind AS kind, target_id AS id FROM project_kept_items WHERE org_id = $1 AND project_id = $2 ORDER BY created_at`, [actor.orgId, projectId]);
    return { items: rows };
  }

  async keep(auth: AuthenticatedRequestContext, projectId: string, kind: string, targetId: string) {
    const actor = this.policy.toActorContext(auth);
    await this.db.withTransaction(async (tx) => {
      await this.policy.assertProjectAction(tx, auth, projectId, 'edit_content');
      const found = await tx.query(
        kindOf(kind) === 'note'
          ? `SELECT 1 FROM project_notes WHERE id = $1 AND org_id = $2 AND project_id = $3 AND lifecycle = 'active'`
          : `SELECT 1 FROM ${openFiles(auth)} WHERE id = $1 AND org_id = $2 AND project_id = $3 AND section_scope = 'project_documents' AND disconnected_at IS NULL`,
        [targetId, actor.orgId, projectId]);
      if (!found.rows.length) throw new DomainError('NOT_FOUND', 'This item is not in the Project');
      await tx.query(
        `INSERT INTO project_kept_items (org_id, project_id, target_kind, target_id, kept_by_account_id) VALUES ($1, $2, $3, $4, $5) ON CONFLICT DO NOTHING`,
        [actor.orgId, projectId, kind, targetId, actor.accountId]);
    });
    return this.list(auth, projectId);
  }

  async release(auth: AuthenticatedRequestContext, projectId: string, kind: string, targetId: string) {
    const actor = this.policy.toActorContext(auth);
    await this.policy.assertProjectAction(null, auth, projectId, 'edit_content');
    await this.db.query(`DELETE FROM project_kept_items WHERE org_id = $1 AND project_id = $2 AND target_kind = $3 AND target_id = $4`,
      [actor.orgId, projectId, kindOf(kind), targetId]);
    return this.list(auth, projectId);
  }
}

@Controller('v1/projects/:projectId/kept')
@UseGuards(AuthContextGuard)
export class KeptItemsController {
  constructor(private readonly kept: KeptItemsService) {}

  @Get()
  list(@CurrentAuth() auth: AuthenticatedRequestContext, @Param('projectId', ParseUUIDPipe) projectId: string) { return this.kept.list(auth, projectId); }

  @Put(':kind/:targetId')
  keep(@CurrentAuth() auth: AuthenticatedRequestContext, @Param('projectId', ParseUUIDPipe) projectId: string, @Param('kind') kind: string, @Param('targetId', ParseUUIDPipe) targetId: string) {
    return this.kept.keep(auth, projectId, kind, targetId);
  }

  @Delete(':kind/:targetId')
  release(@CurrentAuth() auth: AuthenticatedRequestContext, @Param('projectId', ParseUUIDPipe) projectId: string, @Param('kind') kind: string, @Param('targetId', ParseUUIDPipe) targetId: string) {
    return this.kept.release(auth, projectId, kind, targetId);
  }
}

@Module({ imports: [PolicyModule], controllers: [KeptItemsController], providers: [KeptItemsService] })
export class KeptItemsModule {}
