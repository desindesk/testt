import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Injectable,
  Module,
  Param,
  Patch,
  Post,
  Put,
  UseGuards
} from '@nestjs/common';
import crypto from 'node:crypto';
import {
  CreateProjectRequest,
  CreateProjectRequestSchema,
  CreateProjectSectionRequest,
  CreateProjectSectionRequestSchema,
  CreateProjectSubsectionRequest,
  CreateProjectSubsectionRequestSchema,
  CreateTaskRequest,
  CreateTaskRequestSchema,
  MoveProjectHierarchyRequest,
  MoveProjectHierarchyRequestSchema,
  SetProjectDirectGrantRequest,
  SetProjectDirectGrantRequestSchema,
  SetProjectLinkedTeamRequest,
  SetProjectLinkedTeamRequestSchema,
  UpdateProjectAboutRequest,
  UpdateProjectAboutRequestSchema,
  UpdateProjectSectionRequest,
  UpdateProjectSectionRequestSchema,
  UpdateProjectSubsectionRequest,
  UpdateProjectSubsectionRequestSchema
} from '@cwos/api-contracts';
import { DomainError, computeProjectRestoreHierarchyTarget } from '@cwos/domain';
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
export class ProjectsService {
  constructor(
    private readonly db: DatabaseService,
    private readonly policy: PolicyService,
    private readonly auditJobs: AuditJobsService
  ) {}

  async createProject(
    auth: AuthenticatedRequestContext,
    input: CreateProjectRequest
  ): Promise<{
    projectId: string;
    name: string;
    sectionId: string | null;
    subsectionId: string | null;
    rowRevision: number;
    hierarchyRevision: number;
    effectiveAccess: 'full';
  }> {
    const actor = this.policy.toActorContext(auth);
    this.policy.assertOrgAction(auth, actor.orgId, 'create_project');

    if (input.subsectionId && !input.sectionId) {
      throw new DomainError('VALIDATION_ERROR', 'subsectionId requires sectionId');
    }

    return this.db.withTransaction(async (tx) => {
      const existing = await tx.query<{
        id: string;
        name: string;
        section_id: string | null;
        subsection_id: string | null;
        row_revision: string;
        hierarchy_revision: string;
      }>(
        `SELECT id, name, section_id, subsection_id, row_revision::text, hierarchy_revision::text
           FROM projects
          WHERE org_id = $1 AND create_idempotency_key = $2`,
        [actor.orgId, input.idempotencyKey]
      );
      if (existing.rows.length > 0) {
        const row = existing.rows[0]!;
        return {
          projectId: row.id,
          name: row.name,
          sectionId: row.section_id,
          subsectionId: row.subsection_id,
          rowRevision: Number(row.row_revision),
          hierarchyRevision: Number(row.hierarchy_revision),
          effectiveAccess: 'full'
        };
      }

      if (input.sectionId) {
        const secRes = await tx.query<{ id: string }>(
          `SELECT id FROM project_sections WHERE id = $1 AND org_id = $2 AND deleted_at IS NULL`,
          [input.sectionId, actor.orgId]
        );
        if (secRes.rows.length === 0) {
          throw new DomainError('NOT_FOUND', 'Target Project Section not found');
        }
      }
      if (input.subsectionId) {
        const subRes = await tx.query<{ id: string }>(
          `SELECT id FROM project_subsections
            WHERE id = $1 AND section_id = $2 AND org_id = $3 AND deleted_at IS NULL`,
          [input.subsectionId, input.sectionId!, actor.orgId]
        );
        if (subRes.rows.length === 0) {
          throw new DomainError('NOT_FOUND', 'Target Project Subsection not found in Section');
        }
      }

      const projectId = crypto.randomUUID();
      const name = input.name.trim();
      await tx.query(
        `INSERT INTO projects (
           id, org_id, name, section_id, subsection_id, lifecycle, creator_membership_id, create_idempotency_key, row_revision
         ) VALUES ($1, $2, $3, $4, $5, 'active', $6, $7, 1)`,
        [
          projectId,
          actor.orgId,
          name,
          input.sectionId ?? null,
          input.subsectionId ?? null,
          actor.membershipId,
          input.idempotencyKey
        ]
      );

      // Creator automatically receives explicit Full Access (Product §8, §22.2)
      await tx.query(
        `INSERT INTO project_direct_grants (org_id, project_id, membership_id, member_generation, level, is_active)
         VALUES ($1, $2, $3, $4, 'full', true)`,
        [actor.orgId, projectId, actor.membershipId, actor.activationGeneration]
      );

      await tx.query(
        `INSERT INTO sync_change_log (org_id, stream_scope, record_kind, record_id, row_revision, change_kind, delta_payload)
         VALUES ($1, 'org_shared', 'project', $2, 1, 'upsert', $3::jsonb)`,
        [
          actor.orgId,
          projectId,
          JSON.stringify({
            id: projectId,
            name,
            sectionId: input.sectionId ?? null,
            subsectionId: input.subsectionId ?? null,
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
        targetId: projectId,
        action: 'project_created',
        rowRevision: 1
      });

      return {
        projectId,
        name,
        sectionId: input.sectionId ?? null,
        subsectionId: input.subsectionId ?? null,
        rowRevision: 1,
        hierarchyRevision: 1,
        effectiveAccess: 'full'
      };
    });
  }

  async listAccessibleProjects(auth: AuthenticatedRequestContext) {
    const actor = this.policy.toActorContext(auth);
    const res = await this.db.query<{
      id: string;
      org_id: string;
      name: string;
      section_id: string | null;
      subsection_id: string | null;
      about_content: string;
      about_revision: string;
      hierarchy_revision: string;
      lifecycle: string;
      row_revision: string;
    }>(
      `SELECT id, org_id, name, section_id, subsection_id, about_content,
              about_revision::text, hierarchy_revision::text, lifecycle, row_revision::text
         FROM projects
        WHERE org_id = $1
        ORDER BY created_at DESC`,
      [actor.orgId]
    );

    const accessible = [];
    for (const row of res.rows) {
      const { effective } = await this.policy.resolveEffectiveProjectAccess(null, auth, row.id);
      if (effective.level !== 'none') {
        accessible.push({
          id: row.id,
          projectId: row.id,
          orgId: row.org_id,
          name: row.name,
          sectionId: row.section_id,
          subsectionId: row.subsection_id,
          aboutContent: row.about_content,
          aboutRevision: Number(row.about_revision),
          hierarchyRevision: Number(row.hierarchy_revision),
          lifecycle: row.lifecycle,
          rowRevision: Number(row.row_revision),
          effectiveAccess: effective.level,
          personallyInvolved: effective.personallyInvolved,
          provenance: effective.provenance
        });
      }
    }
    return { projects: accessible };
  }

  async getSharedHierarchy(auth: AuthenticatedRequestContext) {
    const actor = this.policy.toActorContext(auth);
    const secRes = await this.db.query<{
      id: string;
      name: string;
      sort_order: number;
      row_revision: string;
    }>(
      `SELECT id, name, sort_order, row_revision::text
         FROM project_sections
        WHERE org_id = $1 AND deleted_at IS NULL
        ORDER BY sort_order ASC, name ASC`,
      [actor.orgId]
    );
    const subRes = await this.db.query<{
      id: string;
      section_id: string;
      name: string;
      sort_order: number;
      row_revision: string;
    }>(
      `SELECT id, section_id, name, sort_order, row_revision::text
         FROM project_subsections
        WHERE org_id = $1 AND deleted_at IS NULL
        ORDER BY sort_order ASC, name ASC`,
      [actor.orgId]
    );
    const { projects } = await this.listAccessibleProjects(auth);

    return {
      sections: secRes.rows.map((s) => ({
        id: s.id,
        name: s.name,
        sortOrder: s.sort_order,
        rowRevision: Number(s.row_revision)
      })),
      subsections: subRes.rows.map((s) => ({
        id: s.id,
        sectionId: s.section_id,
        name: s.name,
        sortOrder: s.sort_order,
        rowRevision: Number(s.row_revision)
      })),
      projects: projects.filter((p) => p.lifecycle !== 'trashed')
    };
  }

  async createSection(auth: AuthenticatedRequestContext, input: CreateProjectSectionRequest) {
    const actor = this.policy.toActorContext(auth);
    this.policy.assertOrgAction(auth, actor.orgId, 'manage_project_hierarchy');

    return this.db.withTransaction(async (tx) => {
      const id = crypto.randomUUID();
      const sortRes = await tx.query<{ next_sort: number }>(
        `SELECT COALESCE(MAX(sort_order) + 1, 0)::int AS next_sort
           FROM project_sections WHERE org_id = $1 AND deleted_at IS NULL`,
        [actor.orgId]
      );
      const sortOrder = input.sortOrder ?? sortRes.rows[0]?.next_sort ?? 0;
      const name = input.name.trim();

      await tx.query(
        `INSERT INTO project_sections (id, org_id, name, sort_order, row_revision)
         VALUES ($1, $2, $3, $4, 1)`,
        [id, actor.orgId, name, sortOrder]
      );

      await tx.query(
        `INSERT INTO sync_change_log (org_id, stream_scope, record_kind, record_id, row_revision, change_kind, delta_payload)
         VALUES ($1, 'org_shared', 'project_section', $2, 1, 'upsert', $3::jsonb)`,
        [actor.orgId, id, JSON.stringify({ id, name, sortOrder })]
      );

      await this.auditJobs.appendAudit(tx, {
        orgId: actor.orgId,
        actorAccountId: actor.accountId,
        targetKind: 'project_section',
        targetId: id,
        action: 'project_section_created',
        rowRevision: 1
      });

      return { id, name, sortOrder, rowRevision: 1 };
    });
  }

  async updateSection(
    auth: AuthenticatedRequestContext,
    sectionId: string,
    input: UpdateProjectSectionRequest
  ) {
    const actor = this.policy.toActorContext(auth);
    this.policy.assertOrgAction(auth, actor.orgId, 'manage_project_hierarchy');

    return this.db.withTransaction(async (tx) => {
      const existing = await tx.query<{
        id: string;
        name: string;
        sort_order: number;
        row_revision: string;
        deleted_at: string | null;
      }>(
        `SELECT id, name, sort_order, row_revision::text, deleted_at::text
           FROM project_sections WHERE id = $1 AND org_id = $2 FOR UPDATE`,
        [sectionId, actor.orgId]
      );
      if (existing.rows.length === 0 || existing.rows[0]!.deleted_at !== null) {
        throw new DomainError('NOT_FOUND', 'Project Section not found');
      }
      const cur = existing.rows[0]!;
      const curRev = Number(cur.row_revision);
      if (input.expectedRevision !== undefined && input.expectedRevision !== curRev) {
        throw new DomainError('CONFLICT', 'Project Section was modified concurrently');
      }

      const nextName = input.name !== undefined ? input.name.trim() : cur.name;
      const nextSort = input.sortOrder !== undefined ? input.sortOrder : cur.sort_order;
      const nextRev = curRev + 1;

      await tx.query(
        `UPDATE project_sections
            SET name = $1, sort_order = $2, row_revision = $3, updated_at = now()
          WHERE id = $4 AND org_id = $5`,
        [nextName, nextSort, nextRev, sectionId, actor.orgId]
      );

      await tx.query(
        `INSERT INTO sync_change_log (org_id, stream_scope, record_kind, record_id, row_revision, change_kind, delta_payload)
         VALUES ($1, 'org_shared', 'project_section', $2, $3, 'upsert', $4::jsonb)`,
        [actor.orgId, sectionId, nextRev, JSON.stringify({ id: sectionId, name: nextName, sortOrder: nextSort })]
      );

      return { id: sectionId, name: nextName, sortOrder: nextSort, rowRevision: nextRev };
    });
  }

  async deleteSection(auth: AuthenticatedRequestContext, sectionId: string) {
    const actor = this.policy.toActorContext(auth);
    this.policy.assertOrgAction(auth, actor.orgId, 'manage_project_hierarchy');

    return this.db.withTransaction(async (tx) => {
      const existing = await tx.query<{ id: string; row_revision: string; deleted_at: string | null }>(
        `SELECT id, row_revision::text, deleted_at::text
           FROM project_sections WHERE id = $1 AND org_id = $2 FOR UPDATE`,
        [sectionId, actor.orgId]
      );
      if (existing.rows.length === 0 || existing.rows[0]!.deleted_at !== null) {
        throw new DomainError('NOT_FOUND', 'Project Section not found');
      }

      // Product §8.3: Removing a Section moves its Projects to Ungrouped without deleting Projects or altering access
      const movedProjects = await tx.query<{ id: string; name: string; row_revision: string }>(
        `UPDATE projects
            SET section_id = NULL,
                subsection_id = NULL,
                hierarchy_revision = hierarchy_revision + 1,
                row_revision = row_revision + 1,
                updated_at = now()
          WHERE org_id = $1 AND section_id = $2
          RETURNING id, name, row_revision::text`,
        [actor.orgId, sectionId]
      );

      await tx.query(
        `UPDATE project_subsections
            SET deleted_at = now(), row_revision = row_revision + 1, updated_at = now()
          WHERE org_id = $1 AND section_id = $2 AND deleted_at IS NULL`,
        [actor.orgId, sectionId]
      );

      const nextRev = Number(existing.rows[0]!.row_revision) + 1;
      await tx.query(
        `UPDATE project_sections
            SET deleted_at = now(), row_revision = $1, updated_at = now()
          WHERE id = $2 AND org_id = $3`,
        [nextRev, sectionId, actor.orgId]
      );

      await tx.query(
        `INSERT INTO sync_change_log (org_id, stream_scope, record_kind, record_id, row_revision, change_kind, delta_payload)
         VALUES ($1, 'org_shared', 'project_section', $2, $3, 'tombstone', $4::jsonb)`,
        [actor.orgId, sectionId, nextRev, JSON.stringify({ id: sectionId, deleted: true })]
      );

      for (const proj of movedProjects.rows) {
        await tx.query(
          `INSERT INTO sync_change_log (org_id, stream_scope, record_kind, record_id, row_revision, change_kind, delta_payload)
           VALUES ($1, 'org_shared', 'project', $2, $3, 'upsert', $4::jsonb)`,
          [
            actor.orgId,
            proj.id,
            Number(proj.row_revision),
            JSON.stringify({ id: proj.id, name: proj.name, sectionId: null, subsectionId: null })
          ]
        );
      }

      return { deleted: true as const, movedToUngroupedCount: movedProjects.rows.length };
    });
  }

  async createSubsection(auth: AuthenticatedRequestContext, input: CreateProjectSubsectionRequest) {
    const actor = this.policy.toActorContext(auth);
    this.policy.assertOrgAction(auth, actor.orgId, 'manage_project_hierarchy');

    return this.db.withTransaction(async (tx) => {
      const secRes = await tx.query<{ id: string }>(
        `SELECT id FROM project_sections WHERE id = $1 AND org_id = $2 AND deleted_at IS NULL`,
        [input.sectionId, actor.orgId]
      );
      if (secRes.rows.length === 0) {
        throw new DomainError('NOT_FOUND', 'Parent Project Section not found');
      }

      const sortRes = await tx.query<{ next_sort: number }>(
        `SELECT COALESCE(MAX(sort_order) + 1, 0)::int AS next_sort
           FROM project_subsections WHERE org_id = $1 AND section_id = $2 AND deleted_at IS NULL`,
        [actor.orgId, input.sectionId]
      );
      const sortOrder = input.sortOrder ?? sortRes.rows[0]?.next_sort ?? 0;
      const id = crypto.randomUUID();
      const name = input.name.trim();

      await tx.query(
        `INSERT INTO project_subsections (id, org_id, section_id, name, sort_order, row_revision)
         VALUES ($1, $2, $3, $4, $5, 1)`,
        [id, actor.orgId, input.sectionId, name, sortOrder]
      );

      await tx.query(
        `INSERT INTO sync_change_log (org_id, stream_scope, record_kind, record_id, row_revision, change_kind, delta_payload)
         VALUES ($1, 'org_shared', 'project_subsection', $2, 1, 'upsert', $3::jsonb)`,
        [actor.orgId, id, JSON.stringify({ id, sectionId: input.sectionId, name, sortOrder })]
      );

      return { id, sectionId: input.sectionId, name, sortOrder, rowRevision: 1 };
    });
  }

  async updateSubsection(
    auth: AuthenticatedRequestContext,
    subsectionId: string,
    input: UpdateProjectSubsectionRequest
  ) {
    const actor = this.policy.toActorContext(auth);
    this.policy.assertOrgAction(auth, actor.orgId, 'manage_project_hierarchy');

    return this.db.withTransaction(async (tx) => {
      const existing = await tx.query<{
        id: string;
        section_id: string;
        name: string;
        sort_order: number;
        row_revision: string;
        deleted_at: string | null;
      }>(
        `SELECT id, section_id, name, sort_order, row_revision::text, deleted_at::text
           FROM project_subsections WHERE id = $1 AND org_id = $2 FOR UPDATE`,
        [subsectionId, actor.orgId]
      );
      if (existing.rows.length === 0 || existing.rows[0]!.deleted_at !== null) {
        throw new DomainError('NOT_FOUND', 'Project Subsection not found');
      }
      const cur = existing.rows[0]!;
      const curRev = Number(cur.row_revision);
      if (input.expectedRevision !== undefined && input.expectedRevision !== curRev) {
        throw new DomainError('CONFLICT', 'Project Subsection was modified concurrently');
      }

      const nextName = input.name !== undefined ? input.name.trim() : cur.name;
      const nextSort = input.sortOrder !== undefined ? input.sortOrder : cur.sort_order;
      const nextRev = curRev + 1;

      await tx.query(
        `UPDATE project_subsections
            SET name = $1, sort_order = $2, row_revision = $3, updated_at = now()
          WHERE id = $4 AND org_id = $5`,
        [nextName, nextSort, nextRev, subsectionId, actor.orgId]
      );

      await tx.query(
        `INSERT INTO sync_change_log (org_id, stream_scope, record_kind, record_id, row_revision, change_kind, delta_payload)
         VALUES ($1, 'org_shared', 'project_subsection', $2, $3, 'upsert', $4::jsonb)`,
        [
          actor.orgId,
          subsectionId,
          nextRev,
          JSON.stringify({ id: subsectionId, sectionId: cur.section_id, name: nextName, sortOrder: nextSort })
        ]
      );

      return { id: subsectionId, sectionId: cur.section_id, name: nextName, sortOrder: nextSort, rowRevision: nextRev };
    });
  }

  async deleteSubsection(auth: AuthenticatedRequestContext, subsectionId: string) {
    const actor = this.policy.toActorContext(auth);
    this.policy.assertOrgAction(auth, actor.orgId, 'manage_project_hierarchy');

    return this.db.withTransaction(async (tx) => {
      const existing = await tx.query<{
        id: string;
        section_id: string;
        row_revision: string;
        deleted_at: string | null;
      }>(
        `SELECT id, section_id, row_revision::text, deleted_at::text
           FROM project_subsections WHERE id = $1 AND org_id = $2 FOR UPDATE`,
        [subsectionId, actor.orgId]
      );
      if (existing.rows.length === 0 || existing.rows[0]!.deleted_at !== null) {
        throw new DomainError('NOT_FOUND', 'Project Subsection not found');
      }

      // Product §8.3: Removing a Subsection moves its Projects into the parent Section (preserves grants!)
      const movedProjects = await tx.query<{
        id: string;
        name: string;
        section_id: string | null;
        row_revision: string;
      }>(
        `UPDATE projects
            SET subsection_id = NULL,
                hierarchy_revision = hierarchy_revision + 1,
                row_revision = row_revision + 1,
                updated_at = now()
          WHERE org_id = $1 AND subsection_id = $2
          RETURNING id, name, section_id, row_revision::text`,
        [actor.orgId, subsectionId]
      );

      const nextRev = Number(existing.rows[0]!.row_revision) + 1;
      await tx.query(
        `UPDATE project_subsections
            SET deleted_at = now(), row_revision = $1, updated_at = now()
          WHERE id = $2 AND org_id = $3`,
        [nextRev, subsectionId, actor.orgId]
      );

      await tx.query(
        `INSERT INTO sync_change_log (org_id, stream_scope, record_kind, record_id, row_revision, change_kind, delta_payload)
         VALUES ($1, 'org_shared', 'project_subsection', $2, $3, 'tombstone', $4::jsonb)`,
        [actor.orgId, subsectionId, nextRev, JSON.stringify({ id: subsectionId, sectionId: existing.rows[0]!.section_id, deleted: true })]
      );

      for (const proj of movedProjects.rows) {
        await tx.query(
          `INSERT INTO sync_change_log (org_id, stream_scope, record_kind, record_id, row_revision, change_kind, delta_payload)
           VALUES ($1, 'org_shared', 'project', $2, $3, 'upsert', $4::jsonb)`,
          [
            actor.orgId,
            proj.id,
            Number(proj.row_revision),
            JSON.stringify({ id: proj.id, name: proj.name, sectionId: proj.section_id, subsectionId: null })
          ]
        );
      }

      return { deleted: true as const, movedToParentSectionCount: movedProjects.rows.length };
    });
  }

  async moveProjectHierarchy(
    auth: AuthenticatedRequestContext,
    projectId: string,
    input: MoveProjectHierarchyRequest
  ) {
    const actor = this.policy.toActorContext(auth);
    await this.policy.assertProjectAction(null, auth, projectId, 'move_project_hierarchy');

    return this.db.withTransaction(async (tx) => {
      const projRes = await tx.query<{
        id: string;
        name: string;
        hierarchy_revision: string;
        row_revision: string;
      }>(
        `SELECT id, name, hierarchy_revision::text, row_revision::text
           FROM projects WHERE id = $1 AND org_id = $2 FOR UPDATE`,
        [projectId, actor.orgId]
      );
      if (projRes.rows.length === 0) {
        throw new DomainError('NOT_FOUND', 'Project not found');
      }
      const proj = projRes.rows[0]!;
      const curHierarchyRev = Number(proj.hierarchy_revision);
      if (
        input.expectedHierarchyRevision !== undefined &&
        input.expectedHierarchyRevision !== curHierarchyRev
      ) {
        throw new DomainError('CONFLICT', 'Project hierarchy position changed concurrently');
      }

      if (input.sectionId) {
        const secRes = await tx.query<{ id: string }>(
          `SELECT id FROM project_sections WHERE id = $1 AND org_id = $2 AND deleted_at IS NULL`,
          [input.sectionId, actor.orgId]
        );
        if (secRes.rows.length === 0) {
          throw new DomainError('NOT_FOUND', 'Target Project Section not found');
        }
      }
      if (input.subsectionId) {
        const subRes = await tx.query<{ id: string }>(
          `SELECT id FROM project_subsections
            WHERE id = $1 AND section_id = $2 AND org_id = $3 AND deleted_at IS NULL`,
          [input.subsectionId, input.sectionId!, actor.orgId]
        );
        if (subRes.rows.length === 0) {
          throw new DomainError('NOT_FOUND', 'Target Project Subsection not found in Section');
        }
      }

      const nextHierarchyRev = curHierarchyRev + 1;
      const nextRowRev = Number(proj.row_revision) + 1;
      await tx.query(
        `UPDATE projects
            SET section_id = $1,
                subsection_id = $2,
                hierarchy_revision = $3,
                row_revision = $4,
                updated_at = now()
          WHERE id = $5 AND org_id = $6`,
        [input.sectionId, input.subsectionId, nextHierarchyRev, nextRowRev, projectId, actor.orgId]
      );

      await tx.query(
        `INSERT INTO sync_change_log (org_id, stream_scope, record_kind, record_id, row_revision, change_kind, delta_payload)
         VALUES ($1, 'org_shared', 'project', $2, $3, 'upsert', $4::jsonb)`,
        [
          actor.orgId,
          projectId,
          nextRowRev,
          JSON.stringify({
            id: projectId,
            name: proj.name,
            sectionId: input.sectionId,
            subsectionId: input.subsectionId,
            hierarchyRevision: nextHierarchyRev
          })
        ]
      );

      await this.auditJobs.appendAudit(tx, {
        orgId: actor.orgId,
        actorAccountId: actor.accountId,
        targetKind: 'project',
        targetId: projectId,
        action: 'project_moved_hierarchy',
        rowRevision: nextRowRev,
        metadata: { sectionId: input.sectionId, subsectionId: input.subsectionId }
      });

      return {
        projectId,
        sectionId: input.sectionId,
        subsectionId: input.subsectionId,
        hierarchyRevision: nextHierarchyRev,
        rowRevision: nextRowRev
      };
    });
  }

  async updateProjectAbout(
    auth: AuthenticatedRequestContext,
    projectId: string,
    input: UpdateProjectAboutRequest
  ) {
    const actor = this.policy.toActorContext(auth);
    await this.policy.assertProjectAction(null, auth, projectId, 'edit_content');

    return this.db.withTransaction(async (tx) => {
      const projRes = await tx.query<{
        id: string;
        about_content: string;
        about_revision: string;
        row_revision: string;
      }>(
        `SELECT id, about_content, about_revision::text, row_revision::text
           FROM projects WHERE id = $1 AND org_id = $2 FOR UPDATE`,
        [projectId, actor.orgId]
      );
      if (projRes.rows.length === 0) {
        throw new DomainError('NOT_FOUND', 'Project not found');
      }
      const cur = projRes.rows[0]!;
      const curAboutRev = Number(cur.about_revision);

      if (input.expectedAboutRevision !== curAboutRev) {
        const conflictCopyId = crypto.randomUUID();
        await tx.query(
          `INSERT INTO project_about_revisions (id, org_id, project_id, author_account_id, base_revision, content, is_conflict_copy)
           VALUES ($1, $2, $3, $4, $5, $6, true)`,
          [conflictCopyId, actor.orgId, projectId, actor.accountId, input.expectedAboutRevision, input.content]
        );
        throw new DomainError('CONFLICT', 'Project About updated concurrently; conflicting draft preserved', {
          details: {
            authoritativeRevision: curAboutRev,
            authoritativeContent: cur.about_content,
            recoverableLocalRevisionId: conflictCopyId
          }
        });
      }

      const nextAboutRev = curAboutRev + 1;
      const nextRowRev = Number(cur.row_revision) + 1;
      await tx.query(
        `UPDATE projects
            SET about_content = $1,
                about_revision = $2,
                about_updated_by_account_id = $3,
                about_updated_at = now(),
                row_revision = $4,
                updated_at = now()
          WHERE id = $5 AND org_id = $6`,
        [input.content, nextAboutRev, actor.accountId, nextRowRev, projectId, actor.orgId]
      );
      await tx.query(
        `INSERT INTO project_about_revisions (org_id, project_id, author_account_id, base_revision, content, is_conflict_copy)
         VALUES ($1, $2, $3, $4, $5, false)`,
        [actor.orgId, projectId, actor.accountId, curAboutRev, input.content]
      );
      await tx.query(
        `INSERT INTO sync_change_log (org_id, stream_scope, record_kind, record_id, row_revision, change_kind, delta_payload)
         VALUES ($1, 'org_shared', 'project_about', $2, $3, 'upsert', $4::jsonb)`,
        [
          actor.orgId,
          projectId,
          nextRowRev,
          JSON.stringify({ projectId, content: input.content, aboutRevision: nextAboutRev })
        ]
      );

      return { projectId, aboutContent: input.content, aboutRevision: nextAboutRev };
    });
  }

  async createProjectTask(auth: AuthenticatedRequestContext, projectId: string, input: CreateTaskRequest) {
    const actor = this.policy.toActorContext(auth);
    await this.policy.assertProjectAction(null, auth, projectId, 'edit_content');

    return this.db.withTransaction(async (tx) => {
      const id = crypto.randomUUID();
      const title = input.title.trim();
      const fieldRevisions = { title: 1, description: 1, status: 1, dueDate: 1, priority: 1 };
      await tx.query(
        `INSERT INTO continuity_task_records (
           id, org_id, project_id, title, description, due_date, priority, status,
           is_private, owner_account_id, assignment_state, lifecycle, row_revision, field_revisions
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, 'open', false, $8, 'unassigned', 'active', 1, $9::jsonb)`,
        [
          id,
          actor.orgId,
          projectId,
          title,
          input.description ?? '',
          input.dueDate ?? null,
          input.priority ?? 'normal',
          actor.accountId,
          JSON.stringify(fieldRevisions)
        ]
      );
      await tx.query(
        `INSERT INTO sync_change_log (org_id, stream_scope, record_kind, record_id, row_revision, change_kind, delta_payload)
         VALUES ($1, 'org_shared', 'task', $2, 1, 'upsert', $3::jsonb)`,
        [
          actor.orgId,
          id,
          JSON.stringify({
            id,
            projectId,
            title,
            description: input.description ?? '',
            dueDate: input.dueDate ?? null,
            priority: input.priority ?? 'normal',
            status: 'open',
            fieldRevisions
          })
        ]
      );

      return {
        id,
        projectId,
        title,
        description: input.description ?? '',
        dueDate: input.dueDate ?? null,
        priority: input.priority ?? 'normal',
        status: 'open' as const,
        rowRevision: 1,
        fieldRevisions
      };
    });
  }

  async listProjectTasks(auth: AuthenticatedRequestContext, projectId: string) {
    const actor = this.policy.toActorContext(auth);
    await this.policy.assertProjectAction(null, auth, projectId, 'view_project');

    const res = await this.db.query<{
      id: string;
      project_id: string;
      title: string;
      description: string;
      due_date: string | null;
      priority: 'low' | 'normal' | 'high' | 'urgent';
      status: 'open' | 'in_progress' | 'completed' | 'cancelled';
      lifecycle: string;
      row_revision: string;
      field_revisions: Record<string, number>;
    }>(
      `SELECT id, project_id, title, description, due_date::text, priority, status,
              lifecycle, row_revision::text, field_revisions
         FROM continuity_task_records
        WHERE org_id = $1 AND project_id = $2 AND is_private = false
        ORDER BY created_at DESC`,
      [actor.orgId, projectId]
    );
    return {
      tasks: res.rows.map((t) => ({
        id: t.id,
        projectId: t.project_id,
        title: t.title,
        description: t.description,
        dueDate: t.due_date,
        priority: t.priority,
        status: t.status,
        lifecycle: t.lifecycle,
        rowRevision: Number(t.row_revision),
        fieldRevisions: t.field_revisions
      }))
    };
  }

  async getProject(auth: AuthenticatedRequestContext, projectId: string) {
    const effective = await this.policy.assertProjectAction(null, auth, projectId, 'view_project');
    const res = await this.db.query<{
      id: string;
      org_id: string;
      name: string;
      section_id: string | null;
      subsection_id: string | null;
      about_content: string;
      about_revision: string;
      hierarchy_revision: string;
      lifecycle: string;
      row_revision: string;
    }>(
      `SELECT id, org_id, name, section_id, subsection_id, about_content,
              about_revision::text, hierarchy_revision::text, lifecycle, row_revision::text
         FROM projects WHERE id = $1`,
      [projectId]
    );
    const row = res.rows[0]!;
    return {
      id: row.id,
      orgId: row.org_id,
      name: row.name,
      sectionId: row.section_id,
      subsectionId: row.subsection_id,
      aboutContent: row.about_content,
      aboutRevision: Number(row.about_revision),
      hierarchyRevision: Number(row.hierarchy_revision),
      lifecycle: row.lifecycle,
      rowRevision: Number(row.row_revision),
      effectiveAccess: effective.level,
      provenance: effective.provenance
    };
  }

  async setDirectGrant(
    auth: AuthenticatedRequestContext,
    projectId: string,
    targetMembershipId: string,
    input: SetProjectDirectGrantRequest
  ): Promise<{ granted: true; level: string }> {
    const actor = this.policy.toActorContext(auth);
    await this.policy.assertProjectAction(null, auth, projectId, 'manage_project_access');

    return this.db.withTransaction(async (tx) => {
      const memRes = await tx.query<{ activation_generation: string; state: string }>(
        `SELECT activation_generation::text, state
           FROM memberships
          WHERE id = $1 AND org_id = $2
          FOR UPDATE`,
        [targetMembershipId, actor.orgId]
      );
      if (memRes.rows.length === 0 || memRes.rows[0]!.state !== 'active') {
        throw new DomainError('PRECONDITION_FAILED', 'Target membership must be active in this Organisation');
      }
      const gen = Number(memRes.rows[0]!.activation_generation);

      await tx.query(
        `INSERT INTO project_direct_grants (org_id, project_id, membership_id, member_generation, level, is_active)
         VALUES ($1, $2, $3, $4, $5, true)
         ON CONFLICT (project_id, membership_id, member_generation)
         DO UPDATE SET level = EXCLUDED.level, is_active = true, updated_at = now()`,
        [actor.orgId, projectId, targetMembershipId, gen, input.level]
      );

      await tx.query(
        `UPDATE organisations SET authorization_epoch = authorization_epoch + 1, updated_at = now() WHERE id = $1`,
        [actor.orgId]
      );

      await this.policy.reconcileAccessInvalidationInTx(tx, {
        orgId: actor.orgId,
        projectIds: [projectId],
        membershipIds: [targetMembershipId],
        reason: 'direct_grant_updated'
      });

      await this.auditJobs.appendAudit(tx, {
        orgId: actor.orgId,
        actorAccountId: actor.accountId,
        targetKind: 'project_direct_grant',
        targetId: projectId,
        action: 'direct_grant_updated',
        metadata: { targetMembershipId, level: input.level, generation: gen }
      });

      return { granted: true as const, level: input.level };
    });
  }

  async removeDirectGrant(
    auth: AuthenticatedRequestContext,
    projectId: string,
    targetMembershipId: string
  ): Promise<{ revoked: true }> {
    const actor = this.policy.toActorContext(auth);
    await this.policy.assertProjectAction(null, auth, projectId, 'manage_project_access');

    return this.db.withTransaction(async (tx) => {
      await tx.query(
        `UPDATE project_direct_grants
            SET is_active = false, updated_at = now()
          WHERE org_id = $1 AND project_id = $2 AND membership_id = $3 AND is_active = true`,
        [actor.orgId, projectId, targetMembershipId]
      );

      await tx.query(
        `UPDATE organisations SET authorization_epoch = authorization_epoch + 1, updated_at = now() WHERE id = $1`,
        [actor.orgId]
      );

      await this.policy.reconcileAccessInvalidationInTx(tx, {
        orgId: actor.orgId,
        projectIds: [projectId],
        membershipIds: [targetMembershipId],
        reason: 'direct_grant_revoked'
      });

      await this.auditJobs.appendAudit(tx, {
        orgId: actor.orgId,
        actorAccountId: actor.accountId,
        targetKind: 'project_direct_grant',
        targetId: projectId,
        action: 'direct_grant_revoked',
        metadata: { targetMembershipId }
      });

      return { revoked: true as const };
    });
  }

  async setLinkedTeam(
    auth: AuthenticatedRequestContext,
    projectId: string,
    teamId: string,
    input: SetProjectLinkedTeamRequest
  ): Promise<{ linked: true; level: 'view' | 'edit' }> {
    const actor = this.policy.toActorContext(auth);
    await this.policy.assertProjectAction(null, auth, projectId, 'manage_project_team');

    return this.db.withTransaction(async (tx) => {
      const teamRes = await tx.query<{ id: string; archived_at: string | null }>(
        'SELECT id, archived_at::text FROM org_teams WHERE id = $1 AND org_id = $2',
        [teamId, actor.orgId]
      );
      if (teamRes.rows.length === 0 || teamRes.rows[0]!.archived_at !== null) {
        throw new DomainError('PRECONDITION_FAILED', 'Active Organisation Team required');
      }

      await tx.query(
        `INSERT INTO project_linked_teams (org_id, project_id, team_id, level, is_active)
         VALUES ($1, $2, $3, $4, true)
         ON CONFLICT (project_id, team_id)
         DO UPDATE SET level = EXCLUDED.level, is_active = true`,
        [actor.orgId, projectId, teamId, input.level]
      );

      await tx.query(
        `UPDATE organisations SET authorization_epoch = authorization_epoch + 1, updated_at = now() WHERE id = $1`,
        [actor.orgId]
      );

      await this.policy.reconcileAccessInvalidationInTx(tx, {
        orgId: actor.orgId,
        projectIds: [projectId],
        reason: 'linked_team_updated'
      });

      await this.auditJobs.appendAudit(tx, {
        orgId: actor.orgId,
        actorAccountId: actor.accountId,
        targetKind: 'project_linked_team',
        targetId: projectId,
        action: 'linked_team_updated',
        metadata: { teamId, level: input.level }
      });

      return { linked: true as const, level: input.level };
    });
  }

  async unlinkTeam(auth: AuthenticatedRequestContext, projectId: string, teamId: string) {
    const actor = this.policy.toActorContext(auth);
    await this.policy.assertProjectAction(null, auth, projectId, 'manage_project_team');

    return this.db.withTransaction(async (tx) => {
      await tx.query(
        `UPDATE project_linked_teams
            SET is_active = false
          WHERE org_id = $1 AND project_id = $2 AND team_id = $3 AND is_active = true`,
        [actor.orgId, projectId, teamId]
      );

      await tx.query(
        `UPDATE organisations SET authorization_epoch = authorization_epoch + 1, updated_at = now() WHERE id = $1`,
        [actor.orgId]
      );

      await this.policy.reconcileAccessInvalidationInTx(tx, {
        orgId: actor.orgId,
        projectIds: [projectId],
        reason: 'linked_team_removed'
      });

      await this.auditJobs.appendAudit(tx, {
        orgId: actor.orgId,
        actorAccountId: actor.accountId,
        targetKind: 'project_linked_team',
        targetId: projectId,
        action: 'linked_team_removed',
        metadata: { teamId }
      });

      return { unlinked: true as const };
    });
  }

  async transitionLifecycle(
    auth: AuthenticatedRequestContext,
    projectId: string,
    target: 'archived' | 'trashed' | 'active'
  ): Promise<{
    projectId: string;
    lifecycle: string;
    rowRevision: number;
    sectionId: string | null;
    subsectionId: string | null;
  }> {
    const actor = this.policy.toActorContext(auth);
    const requiredAction = target === 'active' ? 'restore_project' : 'archive_or_delete_project';
    await this.policy.assertProjectAction(null, auth, projectId, requiredAction);

    return this.db.withTransaction(async (tx) => {
      const currentRes = await tx.query<{
        name: string;
        section_id: string | null;
        subsection_id: string | null;
        previous_section_id: string | null;
        previous_subsection_id: string | null;
        lifecycle: string;
      }>(
        `SELECT name, section_id, subsection_id, previous_section_id, previous_subsection_id, lifecycle
           FROM projects WHERE id = $1 AND org_id = $2 FOR UPDATE`,
        [projectId, actor.orgId]
      );
      const current = currentRes.rows[0]!;

      let nextSectionId = current.section_id;
      let nextSubsectionId = current.subsection_id;
      let nextPrevSectionId = current.previous_section_id;
      let nextPrevSubsectionId = current.previous_subsection_id;

      if (target === 'trashed') {
        nextPrevSectionId = current.section_id;
        nextPrevSubsectionId = current.subsection_id;
        nextSectionId = null;
        nextSubsectionId = null;
      } else if (target === 'active' && current.lifecycle === 'trashed') {
        // Product §8.3: Return to previous hierarchy location if it exists; else nearest surviving parent; else Ungrouped
        const secRows = await tx.query<{ id: string }>(
          `SELECT id FROM project_sections WHERE org_id = $1 AND deleted_at IS NULL`,
          [actor.orgId]
        );
        const subRows = await tx.query<{ id: string; section_id: string }>(
          `SELECT id, section_id FROM project_subsections WHERE org_id = $1 AND deleted_at IS NULL`,
          [actor.orgId]
        );
        const targetLoc = computeProjectRestoreHierarchyTarget({
          previousSectionId: current.previous_section_id,
          previousSubsectionId: current.previous_subsection_id,
          survivingSections: new Set(secRows.rows.map((r) => r.id)),
          survivingSubsections: new Map(subRows.rows.map((r) => [r.id, r.section_id]))
        });
        nextSectionId = targetLoc.sectionId;
        nextSubsectionId = targetLoc.subsectionId;
        nextPrevSectionId = null;
        nextPrevSubsectionId = null;
      }

      const res = await tx.query<{ row_revision: string }>(
        `UPDATE projects
            SET lifecycle = $1,
                section_id = $2,
                subsection_id = $3,
                previous_section_id = $4,
                previous_subsection_id = $5,
                trashed_at = CASE WHEN $1 = 'trashed' THEN now() ELSE NULL END,
                row_revision = row_revision + 1,
                updated_at = now()
          WHERE id = $6 AND org_id = $7
          RETURNING row_revision::text`,
        [target, nextSectionId, nextSubsectionId, nextPrevSectionId, nextPrevSubsectionId, projectId, actor.orgId]
      );
      const rev = Number(res.rows[0]!.row_revision);

      await tx.query(
        `INSERT INTO sync_change_log (org_id, stream_scope, record_kind, record_id, row_revision, change_kind, delta_payload)
         VALUES ($1, 'org_shared', 'project', $2, $3, $4, $5::jsonb)`,
        [
          actor.orgId,
          projectId,
          rev,
          target === 'trashed' ? 'tombstone' : 'upsert',
          JSON.stringify({
            id: projectId,
            name: current.name,
            sectionId: nextSectionId,
            subsectionId: nextSubsectionId,
            lifecycle: target
          })
        ]
      );

      await this.policy.reconcileAccessInvalidationInTx(tx, {
        orgId: actor.orgId,
        projectIds: [projectId],
        reason: target === 'trashed' ? 'project_trashed' : `project_${target}`
      });

      // Never cascades into deleting customer-controlled physical files (Product §24.1)
      await this.auditJobs.appendAudit(tx, {
        orgId: actor.orgId,
        actorAccountId: actor.accountId,
        targetKind: 'project',
        targetId: projectId,
        action: `project_${target}`,
        rowRevision: rev
      });

      return {
        projectId,
        lifecycle: target,
        rowRevision: rev,
        sectionId: nextSectionId,
        subsectionId: nextSubsectionId
      };
    });
  }
}

@Controller('v1/projects')
@UseGuards(AuthContextGuard)
export class ProjectsController {
  constructor(private readonly projectsService: ProjectsService) {}

  @Post()
  create(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Body(new ZodValidationPipe(CreateProjectRequestSchema)) body: CreateProjectRequest
  ) {
    return this.projectsService.createProject(auth, body);
  }

  @Get()
  list(@CurrentAuth() auth: AuthenticatedRequestContext) {
    return this.projectsService.listAccessibleProjects(auth);
  }

  @Get('hierarchy')
  getHierarchy(@CurrentAuth() auth: AuthenticatedRequestContext) {
    return this.projectsService.getSharedHierarchy(auth);
  }

  @Post('hierarchy/sections')
  createSection(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Body(new ZodValidationPipe(CreateProjectSectionRequestSchema)) body: CreateProjectSectionRequest
  ) {
    return this.projectsService.createSection(auth, body);
  }

  @Patch('hierarchy/sections/:sectionId')
  updateSection(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Param('sectionId') sectionId: string,
    @Body(new ZodValidationPipe(UpdateProjectSectionRequestSchema)) body: UpdateProjectSectionRequest
  ) {
    return this.projectsService.updateSection(auth, sectionId, body);
  }

  @Delete('hierarchy/sections/:sectionId')
  @HttpCode(HttpStatus.OK)
  deleteSection(@CurrentAuth() auth: AuthenticatedRequestContext, @Param('sectionId') sectionId: string) {
    return this.projectsService.deleteSection(auth, sectionId);
  }

  @Post('hierarchy/subsections')
  createSubsection(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Body(new ZodValidationPipe(CreateProjectSubsectionRequestSchema))
    body: CreateProjectSubsectionRequest
  ) {
    return this.projectsService.createSubsection(auth, body);
  }

  @Patch('hierarchy/subsections/:subsectionId')
  updateSubsection(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Param('subsectionId') subsectionId: string,
    @Body(new ZodValidationPipe(UpdateProjectSubsectionRequestSchema))
    body: UpdateProjectSubsectionRequest
  ) {
    return this.projectsService.updateSubsection(auth, subsectionId, body);
  }

  @Delete('hierarchy/subsections/:subsectionId')
  @HttpCode(HttpStatus.OK)
  deleteSubsection(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Param('subsectionId') subsectionId: string
  ) {
    return this.projectsService.deleteSubsection(auth, subsectionId);
  }

  @Get(':projectId')
  getOne(@CurrentAuth() auth: AuthenticatedRequestContext, @Param('projectId') projectId: string) {
    return this.projectsService.getProject(auth, projectId);
  }

  @Post(':projectId/hierarchy/move')
  @HttpCode(HttpStatus.OK)
  moveHierarchy(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Param('projectId') projectId: string,
    @Body(new ZodValidationPipe(MoveProjectHierarchyRequestSchema)) body: MoveProjectHierarchyRequest
  ) {
    return this.projectsService.moveProjectHierarchy(auth, projectId, body);
  }

  @Put(':projectId/about')
  updateAbout(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Param('projectId') projectId: string,
    @Body(new ZodValidationPipe(UpdateProjectAboutRequestSchema)) body: UpdateProjectAboutRequest
  ) {
    return this.projectsService.updateProjectAbout(auth, projectId, body);
  }

  @Post(':projectId/tasks')
  createTask(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Param('projectId') projectId: string,
    @Body(new ZodValidationPipe(CreateTaskRequestSchema)) body: CreateTaskRequest
  ) {
    return this.projectsService.createProjectTask(auth, projectId, { ...body, projectId });
  }

  @Get(':projectId/tasks')
  listTasks(@CurrentAuth() auth: AuthenticatedRequestContext, @Param('projectId') projectId: string) {
    return this.projectsService.listProjectTasks(auth, projectId);
  }

  @Put(':projectId/direct-grants/:membershipId')
  setDirectGrant(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Param('projectId') projectId: string,
    @Param('membershipId') membershipId: string,
    @Body(new ZodValidationPipe(SetProjectDirectGrantRequestSchema)) body: SetProjectDirectGrantRequest
  ) {
    return this.projectsService.setDirectGrant(auth, projectId, membershipId, body);
  }

  @Delete(':projectId/direct-grants/:membershipId')
  @HttpCode(HttpStatus.OK)
  removeDirectGrant(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Param('projectId') projectId: string,
    @Param('membershipId') membershipId: string
  ) {
    return this.projectsService.removeDirectGrant(auth, projectId, membershipId);
  }

  @Put(':projectId/linked-teams/:teamId')
  setLinkedTeam(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Param('projectId') projectId: string,
    @Param('teamId') teamId: string,
    @Body(new ZodValidationPipe(SetProjectLinkedTeamRequestSchema)) body: SetProjectLinkedTeamRequest
  ) {
    return this.projectsService.setLinkedTeam(auth, projectId, teamId, body);
  }

  @Delete(':projectId/linked-teams/:teamId')
  @HttpCode(HttpStatus.OK)
  unlinkTeam(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Param('projectId') projectId: string,
    @Param('teamId') teamId: string
  ) {
    return this.projectsService.unlinkTeam(auth, projectId, teamId);
  }

  @Post(':projectId/archive')
  archive(@CurrentAuth() auth: AuthenticatedRequestContext, @Param('projectId') projectId: string) {
    return this.projectsService.transitionLifecycle(auth, projectId, 'archived');
  }

  @Post(':projectId/trash')
  trash(@CurrentAuth() auth: AuthenticatedRequestContext, @Param('projectId') projectId: string) {
    return this.projectsService.transitionLifecycle(auth, projectId, 'trashed');
  }

  @Post(':projectId/restore')
  restore(@CurrentAuth() auth: AuthenticatedRequestContext, @Param('projectId') projectId: string) {
    return this.projectsService.transitionLifecycle(auth, projectId, 'active');
  }
}

@Module({
  imports: [PolicyModule, AuditJobsModule],
  controllers: [ProjectsController],
  providers: [ProjectsService],
  exports: [ProjectsService]
})
export class ProjectsModule {}
