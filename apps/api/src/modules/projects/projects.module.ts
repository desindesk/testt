import { openFiles } from '../../common/files/open-files';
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
import { groupBy } from '../../common/group-by';
import {
  AddProjectTeamMembersRequest,
  AddProjectTeamMembersRequestSchema,
  CreateProjectGroupRequest,
  CreateProjectGroupRequestSchema,
  CreateProjectRequest,
  CreateProjectRequestSchema,
  CreateProjectSectionRequest,
  CreateProjectSectionRequestSchema,
  CreateProjectSubsectionRequest,
  CreateProjectSubsectionRequestSchema,
  MoveProjectHierarchyRequest,
  MoveProjectHierarchyRequestSchema,
  ReorderProjectHierarchyRequest,
  ReorderProjectHierarchyRequestSchema,
  SetProjectDirectGrantRequest,
  SetProjectDirectGrantRequestSchema,
  SetProjectLinkedTeamRequest,
  SetProjectLinkedTeamRequestSchema,
  UpdateProjectAboutRequest,
  UpdateProjectAboutRequestSchema,
  UpdateProjectDetailsRequest,
  UpdateProjectDetailsRequestSchema,
  UpdateProjectGroupRequest,
  UpdateProjectGroupRequestSchema,
  UpdateProjectSectionRequest,
  UpdateProjectSectionRequestSchema,
  UpdateProjectSubsectionRequest,
  UpdateProjectSubsectionRequestSchema
} from '@cwos/api-contracts';
import {
  AccountId,
  DomainError,
  LinkedTeamGrantInput,
  sanitizeRichTextHtml,
  MembershipId,
  OrgTeamId,
  OrganisationId,
  OrganisationRole,
  ProjectAccessLevel,
  ProjectDirectGrantInput,
  ProjectId,
  TeamMembershipInput,
  asBrand,
  computeProjectRestoreHierarchyTarget,
  evaluateEffectiveProjectAccess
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

const TRASH_RETENTION_MS = 30 * 24 * 60 * 60 * 1000;

function computeScheduledPurgeAt(trashedAt: string | null): string | null {
  if (!trashedAt) {
    return null;
  }
  const ms = new Date(trashedAt).getTime();
  return Number.isNaN(ms) ? null : new Date(ms + TRASH_RETENTION_MS).toISOString();
}

function isPgUniqueViolation(err: unknown): boolean {
  return typeof err === 'object' && err !== null && 'code' in err && (err as { code?: unknown }).code === '23505';
}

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
    thumbnailUrl: string | null;
    rowRevision: number;
    hierarchyRevision: number;
    effectiveAccess: 'full';
  }> {
    const actor = this.policy.toActorContext(auth);
    this.policy.assertOrgAction(auth, actor.orgId, 'create_project');

    if (input.subsectionId && !input.sectionId) {
      throw new DomainError('VALIDATION_ERROR', 'subsectionId requires sectionId');
    }

    const executeCreate = () =>
      this.db.withTransaction(async (tx) => {
        const existing = await tx.query<{
          id: string;
          name: string;
          section_id: string | null;
          subsection_id: string | null;
          thumbnail_url: string | null;
          row_revision: string;
          hierarchy_revision: string;
          create_idempotency_key: string | null;
        }>(
          `SELECT id, name, section_id, subsection_id, thumbnail_url, row_revision::text, hierarchy_revision::text, create_idempotency_key
             FROM projects
            WHERE org_id = $1 AND (create_idempotency_key = $2 OR ($3::uuid IS NOT NULL AND id = $3::uuid))`,
          [actor.orgId, input.idempotencyKey, input.projectId ?? null]
        );
        if (existing.rows.length > 0) {
          const row = existing.rows[0]!;
          if (row.create_idempotency_key !== input.idempotencyKey && input.projectId === row.id) {
            throw new DomainError('CONFLICT', 'Project identifier already exists with a different operation');
          }
          return {
            projectId: row.id,
            name: row.name,
            sectionId: row.section_id,
            subsectionId: row.subsection_id,
            thumbnailUrl: row.thumbnail_url,
            rowRevision: Number(row.row_revision),
            hierarchyRevision: Number(row.hierarchy_revision),
            effectiveAccess: 'full' as const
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

        const projectId = input.projectId ?? crypto.randomUUID();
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

        // Creator automatically receives explicit Full Access with creator provenance (Product §8, §22.2)
        await tx.query(
          `INSERT INTO project_direct_grants (org_id, project_id, membership_id, member_generation, level, grant_origin, is_active)
           VALUES ($1, $2, $3, $4, 'full', 'project_creator', true)
           ON CONFLICT (project_id, membership_id, member_generation)
           DO UPDATE SET level = 'full', grant_origin = 'project_creator', is_active = true, updated_at = now()`,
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
              thumbnailUrl: null,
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
          thumbnailUrl: null,
          rowRevision: 1,
          hierarchyRevision: 1,
          effectiveAccess: 'full' as const
        };
      });

    try {
      return await executeCreate();
    } catch (err) {
      if (!isPgUniqueViolation(err)) {
        throw err;
      }
      const existing = await this.db.query<{
        id: string;
        name: string;
        section_id: string | null;
        subsection_id: string | null;
        thumbnail_url: string | null;
        row_revision: string;
        hierarchy_revision: string;
      }>(
        `SELECT id, name, section_id, subsection_id, thumbnail_url, row_revision::text, hierarchy_revision::text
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
          thumbnailUrl: row.thumbnail_url,
          rowRevision: Number(row.row_revision),
          hierarchyRevision: Number(row.hierarchy_revision),
          effectiveAccess: 'full'
        };
      }
      throw err;
    }
  }

  async listAccessibleProjects(auth: AuthenticatedRequestContext) {
    const actor = this.policy.toActorContext(auth);
    const res = await this.db.query<{
      id: string;
      org_id: string;
      name: string;
      section_id: string | null;
      subsection_id: string | null;
      thumbnail_url: string | null;
      about_content: string;
      about_revision: string;
      hierarchy_revision: string;
      lifecycle: string;
      trashed_at: string | null;
      previous_section_id: string | null;
      previous_subsection_id: string | null;
      row_revision: string;
      created_at: string;
      updated_at: string;
    }>(
      `SELECT id, org_id, name, section_id, subsection_id, thumbnail_url, about_content,
              about_revision::text, hierarchy_revision::text, lifecycle,
              trashed_at::text, previous_section_id, previous_subsection_id, row_revision::text,
              created_at::text, updated_at::text
         FROM projects
        WHERE org_id = $1
        ORDER BY created_at DESC`,
      [actor.orgId]
    );

    const accessible = [];
    for (const row of res.rows) {
      const { effective } = await this.policy.resolveEffectiveProjectAccess(null, auth, row.id);
      if (effective.level === 'none') {
        continue;
      }
      if (row.lifecycle === 'trashed' && effective.level !== 'full') {
        continue;
      }
      accessible.push({
        id: row.id,
        projectId: row.id,
        orgId: row.org_id,
        name: row.name,
        sectionId: row.section_id,
        subsectionId: row.subsection_id,
        thumbnailUrl: row.thumbnail_url,
        aboutContent: row.about_content,
        aboutRevision: Number(row.about_revision),
        hierarchyRevision: Number(row.hierarchy_revision),
        lifecycle: row.lifecycle,
        trashedAt: row.trashed_at,
        scheduledPurgeAt: computeScheduledPurgeAt(row.trashed_at),
        previousSectionId: row.previous_section_id,
        previousSubsectionId: row.previous_subsection_id,
        rowRevision: Number(row.row_revision),
        createdAt: new Date(row.created_at).toISOString(),
        updatedAt: new Date(row.updated_at).toISOString(),
        effectiveAccess: effective.level,
        personallyInvolved: effective.personallyInvolved,
        provenance: effective.provenance
      });
    }
    return { projects: accessible };
  }

  /**
   * What the Projects page shows beside each name. A Project has no Stage or Progress of its own, so these are counts of
   * its Work Space files. Hidden and disconnected files are left out, as on the Dashboard, and a file listed twice counts once.
   */
  async listProjectFacts(auth: AuthenticatedRequestContext) {
    const actor = this.policy.toActorContext(auth);
    const ids = (await this.listAccessibleProjects(auth)).projects.map((project) => project.id);
    const [owners, files, storage, changes] = await Promise.all([
      this.db.query<{ id: string; name: string }>(
        `SELECT p.id, a.display_name AS name FROM projects p
           JOIN memberships m ON m.id = p.creator_membership_id AND m.org_id = p.org_id
           JOIN accounts a ON a.id = m.account_id
          WHERE p.org_id = $1 AND p.id = ANY($2::uuid[])`, [actor.orgId, ids]),
      this.db.query<{ project_id: string; stage: string | null; complete: boolean; count: number }>(
        `SELECT project_id, stage, complete, count(*)::int AS count FROM (
           SELECT DISTINCT ON (si.project_id, si.physical_identity_id) si.project_id, NULLIF(btrim(c.stage), '') AS stage, COALESCE(c.progress = 'Complete', false) AS complete
             FROM ${openFiles(auth)} si
             JOIN physical_source_identities psi ON psi.id = si.physical_identity_id AND psi.org_id = si.org_id
             JOIN storage_connections sc ON sc.id = si.connection_id AND sc.org_id = si.org_id AND sc.disconnected_at IS NULL
             LEFT JOIN section_file_contexts c ON c.inclusion_id = si.id AND c.org_id = si.org_id
            WHERE si.org_id = $1 AND si.project_id = ANY($2::uuid[]) AND si.section_scope = 'work_space'
              AND si.disconnected_at IS NULL AND NOT si.hidden_from_section AND NOT COALESCE(si.is_directory, psi.is_directory)
            ORDER BY si.project_id, si.physical_identity_id, c.stage NULLS LAST) f
          GROUP BY project_id, stage, complete`, [actor.orgId, ids]),
      this.db.query<{ project_id: string; kind: string; state: string }>(
        `SELECT DISTINCT si.project_id, sc.provider_kind AS kind, sc.connection_state AS state
           FROM source_inclusions si JOIN storage_connections sc ON sc.id = si.connection_id AND sc.org_id = si.org_id
          WHERE si.org_id = $1 AND si.project_id = ANY($2::uuid[]) AND si.section_scope = 'work_space'
            AND si.disconnected_at IS NULL AND sc.disconnected_at IS NULL`, [actor.orgId, ids]),
      // A file whose own date lies in the future counts as changed now.
      this.db.query<{ id: string; changed_at: string }>(
        `SELECT id, LEAST(now(), max(at))::text AS changed_at FROM (
           SELECT id, updated_at AS at FROM projects WHERE org_id = $1 AND id = ANY($2::uuid[])
           UNION ALL SELECT project_id, max(updated_at) FROM continuity_task_records WHERE org_id = $1 AND project_id = ANY($2::uuid[]) GROUP BY project_id
           UNION ALL SELECT project_id, max(updated_at) FROM project_notes WHERE org_id = $1 AND project_id = ANY($2::uuid[]) GROUP BY project_id
           UNION ALL SELECT project_id, max(updated_at) FROM continuity_schedule_items WHERE org_id = $1 AND project_id = ANY($2::uuid[]) GROUP BY project_id
           UNION ALL SELECT si.project_id, max(GREATEST(si.modified_at_source, c.updated_at)) FROM source_inclusions si LEFT JOIN section_file_contexts c ON c.inclusion_id = si.id AND c.org_id = si.org_id
                      WHERE si.org_id = $1 AND si.project_id = ANY($2::uuid[]) AND NOT si.hidden_from_section GROUP BY si.project_id) x
          GROUP BY id`, [actor.orgId, ids])
    ]);
    const changedOf = new Map(changes.rows.map((row) => [row.id, new Date(row.changed_at).toISOString()]));
    const ownerOf = new Map(owners.rows.map((row) => [row.id, row.name]));
    const filesOf = groupBy(files.rows, (row) => row.project_id);
    const storageOf = groupBy(storage.rows, (row) => row.project_id);
    return {
      facts: ids.map((projectId) => {
        const rows = filesOf.get(projectId) ?? [];
        const places = storageOf.get(projectId) ?? [];
        const stages = new Map<string, number>();
        for (const row of rows) if (row.stage) stages.set(row.stage, (stages.get(row.stage) ?? 0) + row.count);
        return {
          projectId,
          createdBy: ownerOf.get(projectId) ?? null,
          files: rows.reduce((sum, row) => sum + row.count, 0),
          complete: rows.reduce((sum, row) => sum + (row.complete ? row.count : 0), 0),
          stages: [...stages].map(([label, count]) => ({ label, count })).sort((a, b) => b.count - a.count || a.label.localeCompare(b.label)),
          changedAt: changedOf.get(projectId) ?? null,
          storage: [...new Set(places.map((row) => row.kind))].sort(),
          storageReady: places.every((row) => row.state === 'connected')
        };
      })
    };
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
      parent_subsection_id: string | null;
      name: string;
      sort_order: number;
      row_revision: string;
    }>(
      `SELECT id, section_id, parent_subsection_id, name, sort_order, row_revision::text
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
        parentSubsectionId: s.parent_subsection_id,
        name: s.name,
        sortOrder: s.sort_order,
        rowRevision: Number(s.row_revision)
      })),
      projects: projects.filter((p) => p.lifecycle !== 'trashed')
    };
  }

  async reorderHierarchy(
    auth: AuthenticatedRequestContext,
    input: ReorderProjectHierarchyRequest
  ): Promise<{ reordered: true }> {
    const actor = this.policy.toActorContext(auth);
    this.policy.assertOrgAction(auth, actor.orgId, 'manage_project_hierarchy');

    return this.db.withTransaction(async (tx) => {
      if (input.sectionIds && input.sectionIds.length > 0) {
        for (let idx = 0; idx < input.sectionIds.length; idx += 1) {
          const secId = input.sectionIds[idx]!;
          const updated = await tx.query<{ id: string; name: string; row_revision: string }>(
            `UPDATE project_sections
                SET sort_order = $1, row_revision = row_revision + 1, updated_at = now()
              WHERE id = $2 AND org_id = $3 AND deleted_at IS NULL
              RETURNING id, name, row_revision::text`,
            [idx, secId, actor.orgId]
          );
          if (updated.rows.length === 0) {
            throw new DomainError('NOT_FOUND', 'Project Section not found for reorder');
          }
          const row = updated.rows[0]!;
          await tx.query(
            `INSERT INTO sync_change_log (org_id, stream_scope, record_kind, record_id, row_revision, change_kind, delta_payload)
             VALUES ($1, 'org_shared', 'project_section', $2, $3, 'upsert', $4::jsonb)`,
            [
              actor.orgId,
              row.id,
              Number(row.row_revision),
              JSON.stringify({ id: row.id, name: row.name, sortOrder: idx })
            ]
          );
        }
      }

      if (input.sectionId && input.subsectionIds && input.subsectionIds.length > 0) {
        for (let idx = 0; idx < input.subsectionIds.length; idx += 1) {
          const subId = input.subsectionIds[idx]!;
          const updated = await tx.query<{ id: string; name: string; section_id: string; row_revision: string }>(
            `UPDATE project_subsections
                SET sort_order = $1, row_revision = row_revision + 1, updated_at = now()
              WHERE id = $2 AND section_id = $3 AND org_id = $4 AND deleted_at IS NULL
              RETURNING id, name, section_id, row_revision::text`,
            [idx, subId, input.sectionId, actor.orgId]
          );
          if (updated.rows.length === 0) {
            throw new DomainError('NOT_FOUND', 'Project Subsection not found for reorder');
          }
          const row = updated.rows[0]!;
          await tx.query(
            `INSERT INTO sync_change_log (org_id, stream_scope, record_kind, record_id, row_revision, change_kind, delta_payload)
             VALUES ($1, 'org_shared', 'project_subsection', $2, $3, 'upsert', $4::jsonb)`,
            [
              actor.orgId,
              row.id,
              Number(row.row_revision),
              JSON.stringify({ id: row.id, sectionId: row.section_id, name: row.name, sortOrder: idx })
            ]
          );
        }
      }

      return { reordered: true as const };
    });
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
        throw new DomainError('CONFLICT', 'Someone else changed this Section meanwhile. Look again and try once more.');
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

      // Safe Section Removal (§21): promote Level 2 Subsections to top-level Sections, promote Level 3 Nested Subsections
      // to Level 2 Subsections under the newly promoted Section, and move direct Projects to Ungrouped.
      // Never deletes Projects, folders, permissions, Tasks, Notes, Boards, Meetings, Pins or physical storage.
      const childSubs = await tx.query<{
        id: string;
        parent_subsection_id: string | null;
        name: string;
        sort_order: number;
        row_revision: string;
      }>(
        `SELECT id, parent_subsection_id, name, sort_order, row_revision::text
           FROM project_subsections
          WHERE org_id = $1 AND section_id = $2 AND deleted_at IS NULL
          ORDER BY parent_subsection_id NULLS FIRST, sort_order ASC, name ASC
          FOR UPDATE`,
        [actor.orgId, sectionId]
      );

      let promotedSubsectionCount = 0;
      const level2Subs = childSubs.rows.filter((s) => s.parent_subsection_id === null);
      const level3Subs = childSubs.rows.filter((s) => s.parent_subsection_id !== null);
      if (level2Subs.length > 0) {
        const nextSortRes = await tx.query<{ next_sort: number }>(
          `SELECT COALESCE(MAX(sort_order) + 1, 0)::int AS next_sort
             FROM project_sections WHERE org_id = $1 AND deleted_at IS NULL`,
          [actor.orgId]
        );
        let nextSort = nextSortRes.rows[0]?.next_sort ?? 0;

        for (const sub of level2Subs) {
          const promotedId = crypto.randomUUID();
          await tx.query(
            `INSERT INTO project_sections (id, org_id, name, sort_order, row_revision)
             VALUES ($1, $2, $3, $4, 1)`,
            [promotedId, actor.orgId, sub.name, nextSort]
          );
          await tx.query(
            `INSERT INTO sync_change_log (org_id, stream_scope, record_kind, record_id, row_revision, change_kind, delta_payload)
             VALUES ($1, 'org_shared', 'project_section', $2, 1, 'upsert', $3::jsonb)`,
            [actor.orgId, promotedId, JSON.stringify({ id: promotedId, name: sub.name, sortOrder: nextSort })]
          );
          nextSort += 1;
          promotedSubsectionCount += 1;

          // Promote any Level 3 Nested Subsections under this Level 2 Subsection to Level 2 under promotedId
          const nestedChildren = level3Subs.filter((n) => n.parent_subsection_id === sub.id);
          for (const nested of nestedChildren) {
            const promotedSubId = crypto.randomUUID();
            await tx.query(
              `INSERT INTO project_subsections (id, org_id, section_id, parent_subsection_id, name, sort_order, row_revision)
               VALUES ($1, $2, $3, NULL, $4, $5, 1)`,
              [promotedSubId, actor.orgId, promotedId, nested.name, nested.sort_order]
            );
            await tx.query(
              `INSERT INTO sync_change_log (org_id, stream_scope, record_kind, record_id, row_revision, change_kind, delta_payload)
               VALUES ($1, 'org_shared', 'project_subsection', $2, 1, 'upsert', $3::jsonb)`,
              [actor.orgId, promotedSubId, JSON.stringify({ id: promotedSubId, sectionId: promotedId, parentSubsectionId: null, name: nested.name, sortOrder: nested.sort_order })]
            );
            const nestedProjects = await tx.query<{ id: string; name: string; row_revision: string }>(
              `UPDATE projects
                  SET section_id = $1,
                      subsection_id = $2,
                      hierarchy_revision = hierarchy_revision + 1,
                      row_revision = row_revision + 1,
                      updated_at = now()
                WHERE org_id = $3 AND subsection_id = $4
                RETURNING id, name, row_revision::text`,
              [promotedId, promotedSubId, actor.orgId, nested.id]
            );
            for (const proj of nestedProjects.rows) {
              await tx.query(
                `INSERT INTO sync_change_log (org_id, stream_scope, record_kind, record_id, row_revision, change_kind, delta_payload)
                 VALUES ($1, 'org_shared', 'project', $2, $3, 'upsert', $4::jsonb)`,
                [actor.orgId, proj.id, Number(proj.row_revision), JSON.stringify({ id: proj.id, name: proj.name, sectionId: promotedId, subsectionId: promotedSubId })]
              );
            }
            const nestedNextRev = Number(nested.row_revision) + 1;
            await tx.query(
              `UPDATE project_subsections SET deleted_at = now(), row_revision = $1, updated_at = now() WHERE id = $2 AND org_id = $3`,
              [nestedNextRev, nested.id, actor.orgId]
            );
            await tx.query(
              `INSERT INTO sync_change_log (org_id, stream_scope, record_kind, record_id, row_revision, change_kind, delta_payload)
               VALUES ($1, 'org_shared', 'project_subsection', $2, $3, 'tombstone', $4::jsonb)`,
              [actor.orgId, nested.id, nestedNextRev, JSON.stringify({ id: nested.id, sectionId, deleted: true })]
            );
          }

          const promotedProjects = await tx.query<{ id: string; name: string; row_revision: string }>(
            `UPDATE projects
                SET section_id = $1,
                    subsection_id = NULL,
                    hierarchy_revision = hierarchy_revision + 1,
                    row_revision = row_revision + 1,
                    updated_at = now()
              WHERE org_id = $2 AND subsection_id = $3
              RETURNING id, name, row_revision::text`,
            [promotedId, actor.orgId, sub.id]
          );

          for (const proj of promotedProjects.rows) {
            await tx.query(
              `INSERT INTO sync_change_log (org_id, stream_scope, record_kind, record_id, row_revision, change_kind, delta_payload)
               VALUES ($1, 'org_shared', 'project', $2, $3, 'upsert', $4::jsonb)`,
              [
                actor.orgId,
                proj.id,
                Number(proj.row_revision),
                JSON.stringify({ id: proj.id, name: proj.name, sectionId: promotedId, subsectionId: null })
              ]
            );
          }

          const subNextRev = Number(sub.row_revision) + 1;
          await tx.query(
            `UPDATE project_subsections
                SET deleted_at = now(), row_revision = $1, updated_at = now()
              WHERE id = $2 AND org_id = $3`,
            [subNextRev, sub.id, actor.orgId]
          );
          await tx.query(
            `INSERT INTO sync_change_log (org_id, stream_scope, record_kind, record_id, row_revision, change_kind, delta_payload)
             VALUES ($1, 'org_shared', 'project_subsection', $2, $3, 'tombstone', $4::jsonb)`,
            [actor.orgId, sub.id, subNextRev, JSON.stringify({ id: sub.id, sectionId, deleted: true })]
          );
        }
      }

      // Direct Projects in this Section move to Ungrouped without deleting Projects or altering access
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

      return { deleted: true as const, movedToUngroupedCount: movedProjects.rows.length, promotedSubsectionCount };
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

      const parentSubsectionId = input.parentSubsectionId ?? null;
      if (parentSubsectionId) {
        const parentSubRes = await tx.query<{ id: string; parent_subsection_id: string | null }>(
          `SELECT id, parent_subsection_id
             FROM project_subsections
            WHERE id = $1 AND section_id = $2 AND org_id = $3 AND deleted_at IS NULL`,
          [parentSubsectionId, input.sectionId, actor.orgId]
        );
        if (parentSubRes.rows.length === 0) {
          throw new DomainError('NOT_FOUND', 'Parent Subsection not found in this Section');
        }
        // Maximum 3-level hierarchy: Section (1) -> Subsection (2) -> Nested Subsection (3). No 4th level!
        if (parentSubRes.rows[0]!.parent_subsection_id !== null) {
          throw new DomainError(
            'VALIDATION_ERROR',
            'Subsections can only be nested up to 3 levels (Section → Subsection → Nested Subsection).'
          );
        }
      }

      const sortRes = await tx.query<{ next_sort: number }>(
        `SELECT COALESCE(MAX(sort_order) + 1, 0)::int AS next_sort
           FROM project_subsections
          WHERE org_id = $1 AND section_id = $2 AND parent_subsection_id IS NOT DISTINCT FROM $3 AND deleted_at IS NULL`,
        [actor.orgId, input.sectionId, parentSubsectionId]
      );
      const sortOrder = input.sortOrder ?? sortRes.rows[0]?.next_sort ?? 0;
      const id = crypto.randomUUID();
      const name = input.name.trim();

      await tx.query(
        `INSERT INTO project_subsections (id, org_id, section_id, parent_subsection_id, name, sort_order, row_revision)
         VALUES ($1, $2, $3, $4, $5, $6, 1)`,
        [id, actor.orgId, input.sectionId, parentSubsectionId, name, sortOrder]
      );

      await tx.query(
        `INSERT INTO sync_change_log (org_id, stream_scope, record_kind, record_id, row_revision, change_kind, delta_payload)
         VALUES ($1, 'org_shared', 'project_subsection', $2, 1, 'upsert', $3::jsonb)`,
        [actor.orgId, id, JSON.stringify({ id, sectionId: input.sectionId, parentSubsectionId, name, sortOrder })]
      );

      return { id, sectionId: input.sectionId, parentSubsectionId, name, sortOrder, rowRevision: 1 };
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
        parent_subsection_id: string | null;
        name: string;
        sort_order: number;
        row_revision: string;
        deleted_at: string | null;
      }>(
        `SELECT id, section_id, parent_subsection_id, name, sort_order, row_revision::text, deleted_at::text
           FROM project_subsections WHERE id = $1 AND org_id = $2 FOR UPDATE`,
        [subsectionId, actor.orgId]
      );
      if (existing.rows.length === 0 || existing.rows[0]!.deleted_at !== null) {
        throw new DomainError('NOT_FOUND', 'Project Subsection not found');
      }
      const cur = existing.rows[0]!;
      const curRev = Number(cur.row_revision);
      if (input.expectedRevision !== undefined && input.expectedRevision !== curRev) {
        throw new DomainError('CONFLICT', 'Someone else changed this Subsection meanwhile. Look again and try once more.');
      }

      let nextParentSubId = cur.parent_subsection_id;
      if (input.parentSubsectionId !== undefined) {
        if (input.parentSubsectionId === subsectionId) {
          throw new DomainError('VALIDATION_ERROR', 'A Subsection cannot be nested inside itself.');
        }
        if (input.parentSubsectionId !== null) {
          const targetParent = await tx.query<{ id: string; parent_subsection_id: string | null }>(
            `SELECT id, parent_subsection_id
               FROM project_subsections
              WHERE id = $1 AND section_id = $2 AND org_id = $3 AND deleted_at IS NULL`,
            [input.parentSubsectionId, cur.section_id, actor.orgId]
          );
          if (targetParent.rows.length === 0) {
            throw new DomainError('NOT_FOUND', 'Target parent Subsection not found in this Section');
          }
          if (targetParent.rows[0]!.parent_subsection_id !== null) {
            throw new DomainError(
              'VALIDATION_ERROR',
              'Subsections can only be nested up to 3 levels (Section → Subsection → Nested Subsection).'
            );
          }
          const childCheck = await tx.query<{ id: string }>(
            `SELECT id FROM project_subsections
              WHERE org_id = $1 AND parent_subsection_id = $2 AND deleted_at IS NULL LIMIT 1`,
            [actor.orgId, subsectionId]
          );
          if (childCheck.rows.length > 0) {
            throw new DomainError(
              'VALIDATION_ERROR',
              'Cannot nest a Subsection that already contains Nested Subsections (maximum 3 levels).'
            );
          }
        }
        nextParentSubId = input.parentSubsectionId;
      }

      const nextName = input.name !== undefined ? input.name.trim() : cur.name;
      const nextSort = input.sortOrder !== undefined ? input.sortOrder : cur.sort_order;
      const nextRev = curRev + 1;

      await tx.query(
        `UPDATE project_subsections
            SET name = $1, parent_subsection_id = $2, sort_order = $3, row_revision = $4, updated_at = now()
          WHERE id = $5 AND org_id = $6`,
        [nextName, nextParentSubId, nextSort, nextRev, subsectionId, actor.orgId]
      );

      await tx.query(
        `INSERT INTO sync_change_log (org_id, stream_scope, record_kind, record_id, row_revision, change_kind, delta_payload)
         VALUES ($1, 'org_shared', 'project_subsection', $2, $3, 'upsert', $4::jsonb)`,
        [
          actor.orgId,
          subsectionId,
          nextRev,
          JSON.stringify({ id: subsectionId, sectionId: cur.section_id, parentSubsectionId: nextParentSubId, name: nextName, sortOrder: nextSort })
        ]
      );

      return { id: subsectionId, sectionId: cur.section_id, parentSubsectionId: nextParentSubId, name: nextName, sortOrder: nextSort, rowRevision: nextRev };
    });
  }

  async deleteSubsection(auth: AuthenticatedRequestContext, subsectionId: string) {
    const actor = this.policy.toActorContext(auth);
    this.policy.assertOrgAction(auth, actor.orgId, 'manage_project_hierarchy');

    return this.db.withTransaction(async (tx) => {
      const existing = await tx.query<{
        id: string;
        section_id: string;
        parent_subsection_id: string | null;
        row_revision: string;
        deleted_at: string | null;
      }>(
        `SELECT id, section_id, parent_subsection_id, row_revision::text, deleted_at::text
           FROM project_subsections WHERE id = $1 AND org_id = $2 FOR UPDATE`,
        [subsectionId, actor.orgId]
      );
      if (existing.rows.length === 0 || existing.rows[0]!.deleted_at !== null) {
        throw new DomainError('NOT_FOUND', 'Project Subsection not found');
      }
      const cur = existing.rows[0]!;

      // Promote any Level 3 Nested Subsections under this Subsection up to Level 2 (parent_subsection_id = NULL)
      const promotedNested = await tx.query<{ id: string; name: string; sort_order: number; row_revision: string }>(
        `UPDATE project_subsections
            SET parent_subsection_id = NULL, row_revision = row_revision + 1, updated_at = now()
          WHERE org_id = $1 AND parent_subsection_id = $2 AND deleted_at IS NULL
          RETURNING id, name, sort_order, row_revision::text`,
        [actor.orgId, subsectionId]
      );
      for (const child of promotedNested.rows) {
        await tx.query(
          `INSERT INTO sync_change_log (org_id, stream_scope, record_kind, record_id, row_revision, change_kind, delta_payload)
           VALUES ($1, 'org_shared', 'project_subsection', $2, $3, 'upsert', $4::jsonb)`,
          [actor.orgId, child.id, Number(child.row_revision), JSON.stringify({ id: child.id, sectionId: cur.section_id, parentSubsectionId: null, name: child.name, sortOrder: child.sort_order })]
        );
      }

      // Move direct Projects to immediate surviving parent (parent Level 2 Subsection if removing Level 3, else parent Section)
      const survivingParentSubId = cur.parent_subsection_id;
      const movedProjects = await tx.query<{
        id: string;
        name: string;
        section_id: string | null;
        row_revision: string;
      }>(
        `UPDATE projects
            SET subsection_id = $1,
                hierarchy_revision = hierarchy_revision + 1,
                row_revision = row_revision + 1,
                updated_at = now()
          WHERE org_id = $2 AND subsection_id = $3
          RETURNING id, name, section_id, row_revision::text`,
        [survivingParentSubId, actor.orgId, subsectionId]
      );

      const nextRev = Number(cur.row_revision) + 1;
      await tx.query(
        `UPDATE project_subsections
            SET deleted_at = now(), row_revision = $1, updated_at = now()
          WHERE id = $2 AND org_id = $3`,
        [nextRev, subsectionId, actor.orgId]
      );

      await tx.query(
        `INSERT INTO sync_change_log (org_id, stream_scope, record_kind, record_id, row_revision, change_kind, delta_payload)
         VALUES ($1, 'org_shared', 'project_subsection', $2, $3, 'tombstone', $4::jsonb)`,
        [actor.orgId, subsectionId, nextRev, JSON.stringify({ id: subsectionId, sectionId: cur.section_id, deleted: true })]
      );

      for (const proj of movedProjects.rows) {
        await tx.query(
          `INSERT INTO sync_change_log (org_id, stream_scope, record_kind, record_id, row_revision, change_kind, delta_payload)
           VALUES ($1, 'org_shared', 'project', $2, $3, 'upsert', $4::jsonb)`,
          [
            actor.orgId,
            proj.id,
            Number(proj.row_revision),
            JSON.stringify({ id: proj.id, name: proj.name, sectionId: proj.section_id, subsectionId: survivingParentSubId })
          ]
        );
      }

      return {
        deleted: true as const,
        movedToParentSectionCount: movedProjects.rows.length,
        promotedNestedCount: promotedNested.rows.length
      };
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
        throw new DomainError('CONFLICT', 'Someone else moved this Project meanwhile. Look again and try once more.');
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
      const sanitizedContent = sanitizeRichTextHtml(input.content);

      if (input.expectedAboutRevision !== curAboutRev) {
        const conflictCopyId = crypto.randomUUID();
        const conflictId = crypto.randomUUID();
        await tx.query(
          `INSERT INTO project_about_revisions (id, org_id, project_id, author_account_id, base_revision, content, is_conflict_copy)
           VALUES ($1, $2, $3, $4, $5, $6, true)`,
          [conflictCopyId, actor.orgId, projectId, actor.accountId, input.expectedAboutRevision, sanitizedContent]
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
            crypto.randomUUID(),
            actor.accountId,
            crypto.randomUUID(),
            projectId,
            curAboutRev,
            JSON.stringify({ content: cur.about_content }),
            input.expectedAboutRevision,
            JSON.stringify({ content: sanitizedContent }),
            conflictCopyId
          ]
        );
        throw new DomainError('CONFLICT', 'Someone else changed About meanwhile. Your text is kept.', {
          details: {
            conflictId,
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
        [sanitizedContent, nextAboutRev, actor.accountId, nextRowRev, projectId, actor.orgId]
      );
      await tx.query(
        `INSERT INTO project_about_revisions (org_id, project_id, author_account_id, base_revision, content, is_conflict_copy)
         VALUES ($1, $2, $3, $4, $5, false)`,
        [actor.orgId, projectId, actor.accountId, curAboutRev, sanitizedContent]
      );
      await tx.query(
        `INSERT INTO sync_change_log (org_id, stream_scope, record_kind, record_id, row_revision, change_kind, delta_payload)
         VALUES ($1, 'org_shared', 'project_about', $2, $3, 'upsert', $4::jsonb)`,
        [
          actor.orgId,
          projectId,
          nextRowRev,
          JSON.stringify({ projectId, content: sanitizedContent, aboutRevision: nextAboutRev })
        ]
      );

      return { projectId, aboutContent: sanitizedContent, aboutRevision: nextAboutRev };
    });
  }

  async getProject(auth: AuthenticatedRequestContext, projectId: string) {
    const effective = await this.policy.assertProjectAction(null, auth, projectId, 'view_project');
    const res = await this.db.query<{
      id: string;
      org_id: string;
      name: string;
      section_id: string | null;
      subsection_id: string | null;
      thumbnail_url: string | null;
      about_content: string;
      about_revision: string;
      hierarchy_revision: string;
      lifecycle: string;
      trashed_at: string | null;
      row_revision: string;
    }>(
      `SELECT id, org_id, name, section_id, subsection_id, thumbnail_url, about_content,
              about_revision::text, hierarchy_revision::text, lifecycle, trashed_at::text, row_revision::text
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
      thumbnailUrl: row.thumbnail_url,
      aboutContent: row.about_content,
      aboutRevision: Number(row.about_revision),
      hierarchyRevision: Number(row.hierarchy_revision),
      lifecycle: row.lifecycle,
      trashedAt: row.trashed_at,
      scheduledPurgeAt: computeScheduledPurgeAt(row.trashed_at),
      rowRevision: Number(row.row_revision),
      effectiveAccess: effective.level,
      personallyInvolved: effective.personallyInvolved ?? false,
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
      const memRes = await tx.query<{
        activation_generation: string;
        state: string;
        role: OrganisationRole;
        is_primary_owner: boolean;
      }>(
        `SELECT m.activation_generation::text, m.state, m.role,
                (o.primary_owner_membership_id = m.id) AS is_primary_owner
           FROM memberships m
           JOIN organisations o ON o.id = m.org_id
          WHERE m.id = $1 AND m.org_id = $2
          FOR UPDATE OF m`,
        [targetMembershipId, actor.orgId]
      );
      if (memRes.rows.length === 0 || memRes.rows[0]!.state !== 'active') {
        throw new DomainError('PRECONDITION_FAILED', 'This person is not a Member of the Organisation any more.');
      }
      const targetMem = memRes.rows[0]!;
      if (
        (targetMem.role === 'admin' || targetMem.role === 'owner' || targetMem.is_primary_owner) &&
        input.level !== 'full'
      ) {
        throw new DomainError(
          'VALIDATION_ERROR',
          'Organisation Admins and Owners retain Full Access and cannot be lowered'
        );
      }
      const gen = Number(targetMem.activation_generation);

      await tx.query(
        `INSERT INTO project_direct_grants (
           org_id, project_id, membership_id, member_generation, level, grant_origin, is_active
         ) VALUES ($1, $2, $3, $4, $5, 'direct_access', true)
         ON CONFLICT (project_id, membership_id, member_generation)
         DO UPDATE SET
           level = EXCLUDED.level,
           grant_origin = CASE
             WHEN project_direct_grants.grant_origin = 'project_creator' THEN 'project_creator'
             ELSE 'direct_access'
           END,
           is_active = true,
           updated_at = now()`,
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
        throw new DomainError('PRECONDITION_FAILED', 'This Team is not active any more.');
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

      // Removing a Team link removes Project Group participation for members with no remaining Project Team path.
      await tx.query(
        `DELETE FROM project_group_members pgm
          WHERE pgm.org_id = $1 AND pgm.project_id = $2
            AND NOT EXISTS (
              SELECT 1 FROM project_team_members ptm
              JOIN memberships m ON m.id = ptm.membership_id AND m.org_id = ptm.org_id
               WHERE ptm.org_id = $1 AND ptm.project_id = $2
                 AND ptm.membership_id = pgm.membership_id
                 AND ptm.member_generation = m.activation_generation
                 AND ptm.is_active = true AND m.state = 'active'
            )
            AND NOT EXISTS (
              SELECT 1 FROM project_linked_teams plt
              JOIN org_teams ot ON ot.id = plt.team_id AND ot.org_id = plt.org_id
              JOIN team_memberships tm ON tm.org_id = plt.org_id AND tm.team_id = plt.team_id
              JOIN memberships m ON m.id = tm.membership_id AND m.org_id = tm.org_id
               WHERE plt.org_id = $1 AND plt.project_id = $2 AND plt.is_active = true
                 AND ot.archived_at IS NULL
                 AND tm.membership_id = pgm.membership_id
                 AND tm.member_generation = m.activation_generation
                 AND tm.is_active = true AND m.state = 'active'
            )`,
        [actor.orgId, projectId]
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

  async getProjectTeam(auth: AuthenticatedRequestContext, projectId: string) {
    const actor = this.policy.toActorContext(auth);
    const effective = await this.policy.assertProjectAction(null, auth, projectId, 'view_project');

    const projMetaRes = await this.db.query<{ creator_membership_id: string | null }>(
      `SELECT creator_membership_id FROM projects WHERE id = $1 AND org_id = $2`,
      [projectId, actor.orgId]
    );
    const creatorMembershipId = projMetaRes.rows[0]?.creator_membership_id ?? null;

    const orgMemRes = await this.db.query<{
      membership_id: string;
      account_id: string;
      display_name: string | null;
      canonical_email: string;
      role: OrganisationRole;
      activation_generation: string;
      is_primary_owner: boolean;
    }>(
      `SELECT m.id AS membership_id, m.account_id,
              a.display_name, a.canonical_email::text AS canonical_email,
              m.role, m.activation_generation::text,
              (o.primary_owner_membership_id = m.id) AS is_primary_owner
         FROM memberships m
         JOIN organisations o ON o.id = m.org_id
         JOIN accounts a ON a.id = m.account_id
        WHERE m.org_id = $1 AND m.state = 'active'
        ORDER BY COALESCE(NULLIF(btrim(a.display_name), ''), a.canonical_email::text) ASC`,
      [actor.orgId]
    );

    const ptmRes = await this.db.query<{ membership_id: string; member_generation: string }>(
      `SELECT membership_id, member_generation::text
         FROM project_team_members
        WHERE org_id = $1 AND project_id = $2 AND is_active = true`,
      [actor.orgId, projectId]
    );
    const ptmByMem = new Map(ptmRes.rows.map((r) => [r.membership_id, Number(r.member_generation)]));

    const directGrantRes = await this.db.query<{
      membership_id: string;
      member_generation: string;
      level: ProjectAccessLevel;
      grant_origin: string;
      is_active: boolean;
    }>(
      `SELECT membership_id, member_generation::text, level, grant_origin, is_active
         FROM project_direct_grants
        WHERE org_id = $1 AND project_id = $2`,
      [actor.orgId, projectId]
    );

    const linkedTeamRes = await this.db.query<{
      team_id: string;
      name: string;
      level: 'view' | 'edit';
      archived_at: string | null;
      is_active: boolean;
    }>(
      `SELECT plt.team_id, ot.name, plt.level, ot.archived_at::text, plt.is_active
         FROM project_linked_teams plt
         JOIN org_teams ot ON ot.id = plt.team_id AND ot.org_id = plt.org_id
        WHERE plt.org_id = $1 AND plt.project_id = $2`,
      [actor.orgId, projectId]
    );

    const allTeamMemRes = await this.db.query<{
      team_id: string;
      team_name: string;
      archived_at: string | null;
      membership_id: string;
      member_generation: string;
    }>(
      `SELECT tm.team_id, ot.name AS team_name, ot.archived_at::text, tm.membership_id, tm.member_generation::text
         FROM team_memberships tm
         JOIN org_teams ot ON ot.id = tm.team_id AND ot.org_id = tm.org_id
        WHERE tm.org_id = $1 AND tm.is_active = true AND ot.archived_at IS NULL`,
      [actor.orgId]
    );

    const orgTeamsRes = await this.db.query<{ id: string; name: string }>(
      `SELECT id, name
         FROM org_teams
        WHERE org_id = $1 AND archived_at IS NULL
        ORDER BY name ASC`,
      [actor.orgId]
    );

    const directGrantsInput: ProjectDirectGrantInput[] = directGrantRes.rows.map((r) => ({
      projectId: asBrand<ProjectId>(projectId),
      orgId: asBrand<OrganisationId>(actor.orgId),
      membershipId: asBrand<MembershipId>(r.membership_id),
      memberGeneration: Number(r.member_generation),
      level: r.level,
      isActive: r.is_active
    }));

    const linkedTeamsInput: LinkedTeamGrantInput[] = linkedTeamRes.rows.map((r) => ({
      projectId: asBrand<ProjectId>(projectId),
      orgId: asBrand<OrganisationId>(actor.orgId),
      teamId: asBrand<OrgTeamId>(r.team_id),
      teamArchived: r.archived_at !== null,
      level: r.level,
      isActive: r.is_active
    }));

    const activeOrgTeamsByMember = new Map<string, Array<{ id: string; name: string }>>();
    const teamMembershipsByMember = new Map<string, TeamMembershipInput[]>();
    const activeMembersByTeam = new Map<string, Array<{
      membershipId: string;
      accountId: string;
      displayName: string;
      email: string | null;
    }>>();

    const activeMemberById = new Map(orgMemRes.rows.map((m) => [m.membership_id, m]));
    const memberDisplayName = (m: (typeof orgMemRes.rows)[number]): string =>
      m.display_name?.trim() || m.canonical_email || 'Member';

    for (const tm of allTeamMemRes.rows) {
      const mem = activeMemberById.get(tm.membership_id);
      if (!mem || Number(tm.member_generation) !== Number(mem.activation_generation)) {
        continue;
      }
      const orgList = activeOrgTeamsByMember.get(tm.membership_id) ?? [];
      orgList.push({ id: tm.team_id, name: tm.team_name });
      activeOrgTeamsByMember.set(tm.membership_id, orgList);

      const tmInputs = teamMembershipsByMember.get(tm.membership_id) ?? [];
      tmInputs.push({
        orgId: asBrand<OrganisationId>(actor.orgId),
        teamId: asBrand<OrgTeamId>(tm.team_id),
        membershipId: asBrand<MembershipId>(tm.membership_id),
        memberGeneration: Number(tm.member_generation),
        isActive: true
      });
      teamMembershipsByMember.set(tm.membership_id, tmInputs);

      const teamList = activeMembersByTeam.get(tm.team_id) ?? [];
      teamList.push({
        membershipId: mem.membership_id,
        accountId: mem.account_id,
        displayName: memberDisplayName(mem),
        email: mem.canonical_email
      });
      activeMembersByTeam.set(tm.team_id, teamList);
    }

    const activeLinkedTeamIds = new Set(
      linkedTeamRes.rows.filter((lt) => lt.is_active && lt.archived_at === null).map((lt) => lt.team_id)
    );
    const activeDirectGrantByMem = new Map(
      directGrantRes.rows
        .filter((g) => {
          const m = activeMemberById.get(g.membership_id);
          return g.is_active && m && Number(g.member_generation) === Number(m.activation_generation);
        })
        .map((g) => [g.membership_id, g])
    );

    const projectTeamParticipantIds = new Set<string>();
    const members: Array<{
      membershipId: string;
      accountId: string;
      displayName: string;
      email: string | null;
      orgRole: OrganisationRole;
      effectiveAccess: ProjectAccessLevel;
      directGrantLevel: ProjectAccessLevel | null;
      grantOrigin: string | null;
      orgTeams: Array<{ id: string; name: string }>;
    }> = [];

    const resolveMemberAccess = (m: (typeof orgMemRes.rows)[number]) =>
      evaluateEffectiveProjectAccess({
        actor: {
          accountId: asBrand<AccountId>(m.account_id),
          orgId: asBrand<OrganisationId>(actor.orgId),
          membershipId: asBrand<MembershipId>(m.membership_id),
          role: m.role,
          membershipState: 'active',
          activationGeneration: Number(m.activation_generation),
          isPrimaryOwner: m.is_primary_owner,
          recentlyReauthenticated: false
        },
        orgLifecycle: auth.activeMembership!.orgLifecycle,
        projectId: asBrand<ProjectId>(projectId),
        projectOrgId: asBrand<OrganisationId>(actor.orgId),
        directGrants: directGrantsInput.filter((g) => g.membershipId === m.membership_id),
        linkedTeams: linkedTeamsInput,
        teamMemberships: teamMembershipsByMember.get(m.membership_id) ?? []
      });

    for (const m of orgMemRes.rows) {
      const gen = Number(m.activation_generation);
      const isIndividualTeamMember = ptmByMem.get(m.membership_id) === gen;
      const memberOrgTeams = activeOrgTeamsByMember.get(m.membership_id) ?? [];
      const isViaLinkedTeam = memberOrgTeams.some((t) => activeLinkedTeamIds.has(t.id));
      if (isIndividualTeamMember || isViaLinkedTeam) {
        projectTeamParticipantIds.add(m.membership_id);
      }
      if (!isIndividualTeamMember) {
        continue;
      }
      const eff = resolveMemberAccess(m);
      const activeGrant = activeDirectGrantByMem.get(m.membership_id);
      members.push({
        membershipId: m.membership_id,
        accountId: m.account_id,
        displayName: memberDisplayName(m),
        email: m.canonical_email,
        orgRole: m.role,
        effectiveAccess: eff.level === 'none' ? 'view' : eff.level,
        directGrantLevel: activeGrant?.level ?? null,
        grantOrigin: activeGrant?.grant_origin ?? null,
        orgTeams: memberOrgTeams
      });
    }

    const linkedTeams = linkedTeamRes.rows
      .filter((lt) => lt.is_active && lt.archived_at === null)
      .map((lt) => {
        const teamMembers = activeMembersByTeam.get(lt.team_id) ?? [];
        return {
          teamId: lt.team_id,
          name: lt.name,
          description: '',
          level: lt.level,
          memberCount: teamMembers.length,
          members: teamMembers
        };
      });

    const groupsRes = await this.db.query<{ id: string; name: string }>(
      `SELECT id, name FROM project_groups WHERE org_id = $1 AND project_id = $2 ORDER BY name ASC`,
      [actor.orgId, projectId]
    );
    const groupMembersRes = await this.db.query<{ group_id: string; membership_id: string }>(
      `SELECT group_id, membership_id FROM project_group_members WHERE org_id = $1 AND project_id = $2`,
      [actor.orgId, projectId]
    );

    const groups = groupsRes.rows.map((g) => {
      const participants = groupMembersRes.rows
        .filter((gm) => gm.group_id === g.id && projectTeamParticipantIds.has(gm.membership_id))
        .map((gm) => {
          const mem = activeMemberById.get(gm.membership_id)!;
          return {
            membershipId: mem.membership_id,
            displayName: memberDisplayName(mem),
            email: mem.canonical_email
          };
        });
      return {
        id: g.id,
        name: g.name,
        participants
      };
    });

    const projectTeamParticipants = orgMemRes.rows
      .filter((m) => projectTeamParticipantIds.has(m.membership_id))
      .map((m) => ({
        membershipId: m.membership_id,
        displayName: memberDisplayName(m),
        email: m.canonical_email
      }));

    const isFull = effective.level === 'full';
    const accessGrants = isFull
      ? orgMemRes.rows.map((m) => {
          const eff = resolveMemberAccess(m);
          const grant = activeDirectGrantByMem.get(m.membership_id);
          return {
            membershipId: m.membership_id,
            accountId: m.account_id,
            displayName: memberDisplayName(m),
            email: m.canonical_email,
            orgRole: m.role,
            isPrimaryOwner: m.is_primary_owner,
            isOrgAdminOrOwner: m.role === 'admin' || m.role === 'owner' || m.is_primary_owner,
            effectiveAccess: eff.level,
            provenance: eff.provenance,
            directGrantLevel: grant?.level ?? null,
            grantOrigin: grant?.grant_origin ?? null,
            isProjectTeamParticipant: projectTeamParticipantIds.has(m.membership_id),
            orgTeams: activeOrgTeamsByMember.get(m.membership_id) ?? []
          };
        })
      : [];

    const availableOrgMembers = isFull
      ? orgMemRes.rows
          .filter((m) => ptmByMem.get(m.membership_id) !== Number(m.activation_generation))
          .map((m) => ({
            membershipId: m.membership_id,
            displayName: memberDisplayName(m),
            email: m.canonical_email,
            orgRole: m.role
          }))
      : [];

    const availableOrgTeams = isFull
      ? orgTeamsRes.rows
          .filter((t) => !activeLinkedTeamIds.has(t.id))
          .map((t) => ({
            teamId: t.id,
            name: t.name,
            description: '',
            memberCount: (activeMembersByTeam.get(t.id) ?? []).length
          }))
      : [];

    return {
      projectId,
      effectiveAccess: effective.level,
      creatorMembershipId,
      members,
      linkedTeams,
      groups,
      projectTeamParticipants,
      accessGrants,
      availableOrgMembers,
      availableOrgTeams
    };
  }

  async addProjectTeamMembers(
    auth: AuthenticatedRequestContext,
    projectId: string,
    input: AddProjectTeamMembersRequest
  ): Promise<{ addedMembershipIds: string[]; skippedExistingGrants: string[] }> {
    const actor = this.policy.toActorContext(auth);
    await this.policy.assertProjectAction(null, auth, projectId, 'manage_project_team');

    const uniqueIds = [...new Set(input.membershipIds)];
    return this.db.withTransaction(async (tx) => {
      const addedMembershipIds: string[] = [];
      const skippedExistingGrants: string[] = [];

      for (const targetId of uniqueIds) {
        const memRes = await tx.query<{
          activation_generation: string;
          state: string;
          role: OrganisationRole;
          is_primary_owner: boolean;
        }>(
          `SELECT m.activation_generation::text, m.state, m.role,
                  (o.primary_owner_membership_id = m.id) AS is_primary_owner
             FROM memberships m
             JOIN organisations o ON o.id = m.org_id
            WHERE m.id = $1 AND m.org_id = $2
            FOR UPDATE OF m`,
          [targetId, actor.orgId]
        );
        if (memRes.rows.length === 0 || memRes.rows[0]!.state !== 'active') {
          throw new DomainError(
            'PRECONDITION_FAILED',
            'Only active Organisation Members can be added to a Project Team'
          );
        }
        const gen = Number(memRes.rows[0]!.activation_generation);

        await tx.query(
          `INSERT INTO project_team_members (org_id, project_id, membership_id, member_generation, is_active)
           VALUES ($1, $2, $3, $4, true)
           ON CONFLICT (project_id, membership_id, member_generation)
           DO UPDATE SET is_active = true`,
          [actor.orgId, projectId, targetId, gen]
        );

        const existingGrantRes = await tx.query<{
          level: ProjectAccessLevel;
          grant_origin: string;
          is_active: boolean;
        }>(
          `SELECT level, grant_origin, is_active
             FROM project_direct_grants
            WHERE org_id = $1 AND project_id = $2 AND membership_id = $3 AND member_generation = $4`,
          [actor.orgId, projectId, targetId, gen]
        );
        const existingGrant = existingGrantRes.rows[0];
        if (existingGrant && existingGrant.is_active && input.preserveExistingDirectGrants !== false) {
          skippedExistingGrants.push(targetId);
        } else {
          await tx.query(
            `INSERT INTO project_direct_grants (
               org_id, project_id, membership_id, member_generation, level, grant_origin, is_active
             ) VALUES ($1, $2, $3, $4, $5, 'project_team', true)
             ON CONFLICT (project_id, membership_id, member_generation)
             DO UPDATE SET
               level = EXCLUDED.level,
               grant_origin = CASE
                 WHEN project_direct_grants.grant_origin = 'project_creator' THEN 'project_creator'
                 ELSE 'project_team'
               END,
               is_active = true,
               updated_at = now()`,
            [actor.orgId, projectId, targetId, gen, input.level ?? 'edit']
          );
        }
        addedMembershipIds.push(targetId);
      }

      await tx.query(
        `UPDATE organisations SET authorization_epoch = authorization_epoch + 1, updated_at = now() WHERE id = $1`,
        [actor.orgId]
      );

      await this.policy.reconcileAccessInvalidationInTx(tx, {
        orgId: actor.orgId,
        projectIds: [projectId],
        membershipIds: addedMembershipIds,
        reason: 'project_team_members_added'
      });

      await this.auditJobs.appendAudit(tx, {
        orgId: actor.orgId,
        actorAccountId: actor.accountId,
        targetKind: 'project_team',
        targetId: projectId,
        action: 'project_team_members_added',
        metadata: { membershipIds: addedMembershipIds, level: input.level ?? 'edit' }
      });

      return { addedMembershipIds, skippedExistingGrants };
    });
  }

  async getRemoveProjectTeamMemberImpact(
    auth: AuthenticatedRequestContext,
    projectId: string,
    targetMembershipId: string
  ) {
    const actor = this.policy.toActorContext(auth);
    await this.policy.assertProjectAction(null, auth, projectId, 'manage_project_team');

    const memRes = await this.db.query<{
      display_name: string | null;
      canonical_email: string;
      role: OrganisationRole;
      activation_generation: string;
      is_primary_owner: boolean;
    }>(
      `SELECT a.display_name, a.canonical_email::text AS canonical_email,
              m.role, m.activation_generation::text,
              (o.primary_owner_membership_id = m.id) AS is_primary_owner
         FROM memberships m
         JOIN organisations o ON o.id = m.org_id
         JOIN accounts a ON a.id = m.account_id
        WHERE m.id = $1 AND m.org_id = $2`,
      [targetMembershipId, actor.orgId]
    );
    if (memRes.rows.length === 0) {
      throw new DomainError('NOT_FOUND', 'Organisation Member not found');
    }
    const mem = memRes.rows[0]!;
    const gen = Number(mem.activation_generation);
    const displayName = mem.display_name?.trim() || mem.canonical_email || 'Member';

    const directRes = await this.db.query<{ level: ProjectAccessLevel; grant_origin: string }>(
      `SELECT level, grant_origin
         FROM project_direct_grants
        WHERE org_id = $1 AND project_id = $2 AND membership_id = $3 AND member_generation = $4 AND is_active = true`,
      [actor.orgId, projectId, targetMembershipId, gen]
    );
    const directGrant = directRes.rows[0];
    const remainingDirectAccess =
      directGrant && directGrant.grant_origin !== 'project_team' ? directGrant.level : null;

    const remainingLinkedTeamsRes = await this.db.query<{ team_id: string; name: string; level: 'view' | 'edit' }>(
      `SELECT plt.team_id, ot.name, plt.level
         FROM project_linked_teams plt
         JOIN org_teams ot ON ot.id = plt.team_id AND ot.org_id = plt.org_id
         JOIN team_memberships tm ON tm.org_id = plt.org_id AND tm.team_id = plt.team_id
        WHERE plt.org_id = $1 AND plt.project_id = $2 AND plt.is_active = true
          AND ot.archived_at IS NULL
          AND tm.membership_id = $3 AND tm.member_generation = $4 AND tm.is_active = true`,
      [actor.orgId, projectId, targetMembershipId, gen]
    );

    const groupsToRemoveRes =
      remainingLinkedTeamsRes.rows.length > 0
        ? { rows: [] as Array<{ id: string; name: string }> }
        : await this.db.query<{ id: string; name: string }>(
            `SELECT pg.id, pg.name
               FROM project_group_members pgm
               JOIN project_groups pg ON pg.id = pgm.group_id AND pg.org_id = pgm.org_id
              WHERE pgm.org_id = $1 AND pgm.project_id = $2 AND pgm.membership_id = $3`,
            [actor.orgId, projectId, targetMembershipId]
          );

    const orgRoleInherent = mem.role === 'admin' || mem.role === 'owner' || mem.is_primary_owner;
    const willLoseProjectAccess =
      !orgRoleInherent && !remainingDirectAccess && remainingLinkedTeamsRes.rows.length === 0;

    return {
      membershipId: targetMembershipId,
      displayName,
      willLoseProjectAccess,
      remainingAccessSources: {
        directAccessLevel: remainingDirectAccess,
        activeLinkedTeams: remainingLinkedTeamsRes.rows.map((t) => ({
          teamId: t.team_id,
          name: t.name,
          level: t.level
        })),
        orgRoleInherent
      },
      groupMembershipsToRemove: groupsToRemoveRes.rows
    };
  }

  async removeProjectTeamMember(
    auth: AuthenticatedRequestContext,
    projectId: string,
    targetMembershipId: string
  ): Promise<{ removed: true }> {
    const actor = this.policy.toActorContext(auth);
    await this.policy.assertProjectAction(null, auth, projectId, 'manage_project_team');

    return this.db.withTransaction(async (tx) => {
      await tx.query(
        `UPDATE project_team_members
            SET is_active = false
          WHERE org_id = $1 AND project_id = $2 AND membership_id = $3 AND is_active = true`,
        [actor.orgId, projectId, targetMembershipId]
      );

      // Clear only Project-Team-derived grants; preserve independent direct_access / project_creator grants and Org Teams.
      await tx.query(
        `UPDATE project_direct_grants
            SET is_active = false, updated_at = now()
          WHERE org_id = $1 AND project_id = $2 AND membership_id = $3
            AND grant_origin = 'project_team' AND is_active = true`,
        [actor.orgId, projectId, targetMembershipId]
      );

      await tx.query(
        `DELETE FROM project_group_members pgm
          WHERE pgm.org_id = $1 AND pgm.project_id = $2 AND pgm.membership_id = $3
            AND NOT EXISTS (
              SELECT 1 FROM project_linked_teams plt
              JOIN org_teams ot ON ot.id = plt.team_id AND ot.org_id = plt.org_id
              JOIN team_memberships tm ON tm.org_id = plt.org_id AND tm.team_id = plt.team_id
              JOIN memberships m ON m.id = tm.membership_id AND m.org_id = tm.org_id
               WHERE plt.org_id = $1 AND plt.project_id = $2 AND plt.is_active = true
                 AND ot.archived_at IS NULL
                 AND tm.membership_id = pgm.membership_id
                 AND tm.member_generation = m.activation_generation
                 AND tm.is_active = true AND m.state = 'active'
            )`,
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
        reason: 'project_team_member_removed'
      });

      await this.auditJobs.appendAudit(tx, {
        orgId: actor.orgId,
        actorAccountId: actor.accountId,
        targetKind: 'project_team',
        targetId: projectId,
        action: 'project_team_member_removed',
        metadata: { targetMembershipId }
      });

      return { removed: true as const };
    });
  }

  private async assertProjectTeamParticipantInTx(
    tx: Parameters<Parameters<DatabaseService['withTransaction']>[0]>[0],
    orgId: string,
    projectId: string,
    membershipId: string
  ): Promise<void> {
    const res = await tx.query<{ eligible: boolean }>(
      `SELECT (
         EXISTS (
           SELECT 1 FROM project_team_members ptm
           JOIN memberships m ON m.id = ptm.membership_id AND m.org_id = ptm.org_id
            WHERE ptm.org_id = $1 AND ptm.project_id = $2 AND ptm.membership_id = $3
              AND ptm.member_generation = m.activation_generation
              AND ptm.is_active = true AND m.state = 'active'
         )
         OR EXISTS (
           SELECT 1 FROM project_linked_teams plt
           JOIN org_teams ot ON ot.id = plt.team_id AND ot.org_id = plt.org_id
           JOIN team_memberships tm ON tm.org_id = plt.org_id AND tm.team_id = plt.team_id
           JOIN memberships m ON m.id = tm.membership_id AND m.org_id = tm.org_id
            WHERE plt.org_id = $1 AND plt.project_id = $2 AND plt.is_active = true
              AND ot.archived_at IS NULL
              AND tm.membership_id = $3 AND tm.member_generation = m.activation_generation
              AND tm.is_active = true AND m.state = 'active'
         )
       ) AS eligible`,
      [orgId, projectId, membershipId]
    );
    if (!res.rows[0]?.eligible) {
      throw new DomainError(
        'PRECONDITION_FAILED',
        'Only current Project Team participants can be added to a Project Group'
      );
    }
  }

  async createProjectGroup(
    auth: AuthenticatedRequestContext,
    projectId: string,
    input: CreateProjectGroupRequest
  ) {
    const actor = this.policy.toActorContext(auth);
    await this.policy.assertProjectAction(null, auth, projectId, 'manage_project_groups');

    return this.db.withTransaction(async (tx) => {
      const id = crypto.randomUUID();
      const name = input.name.trim();
      await tx.query(
        `INSERT INTO project_groups (id, org_id, project_id, name) VALUES ($1, $2, $3, $4)`,
        [id, actor.orgId, projectId, name]
      );

      for (const memberId of [...new Set(input.memberIds ?? [])]) {
        await this.assertProjectTeamParticipantInTx(tx, actor.orgId, projectId, memberId);
        await tx.query(
          `INSERT INTO project_group_members (org_id, project_id, group_id, membership_id)
           VALUES ($1, $2, $3, $4)
           ON CONFLICT (group_id, membership_id) DO NOTHING`,
          [actor.orgId, projectId, id, memberId]
        );
      }

      await this.auditJobs.appendAudit(tx, {
        orgId: actor.orgId,
        actorAccountId: actor.accountId,
        targetKind: 'project_group',
        targetId: id,
        action: 'project_group_created',
        metadata: { projectId, name }
      });

      return { id, projectId, name };
    });
  }

  async updateProjectGroup(
    auth: AuthenticatedRequestContext,
    projectId: string,
    groupId: string,
    input: UpdateProjectGroupRequest
  ) {
    const actor = this.policy.toActorContext(auth);
    await this.policy.assertProjectAction(null, auth, projectId, 'manage_project_groups');

    const name = input.name.trim();
    const res = await this.db.query<{ id: string }>(
      `UPDATE project_groups SET name = $1 WHERE id = $2 AND project_id = $3 AND org_id = $4 RETURNING id`,
      [name, groupId, projectId, actor.orgId]
    );
    if (res.rows.length === 0) {
      throw new DomainError('NOT_FOUND', 'Project Group not found');
    }
    return { id: groupId, projectId, name };
  }

  async deleteProjectGroup(auth: AuthenticatedRequestContext, projectId: string, groupId: string) {
    const actor = this.policy.toActorContext(auth);
    await this.policy.assertProjectAction(null, auth, projectId, 'manage_project_groups');

    return this.db.withTransaction(async (tx) => {
      await tx.query(
        `DELETE FROM project_group_members WHERE group_id = $1 AND project_id = $2 AND org_id = $3`,
        [groupId, projectId, actor.orgId]
      );
      const del = await tx.query<{ id: string }>(
        `DELETE FROM project_groups WHERE id = $1 AND project_id = $2 AND org_id = $3 RETURNING id`,
        [groupId, projectId, actor.orgId]
      );
      if (del.rows.length === 0) {
        throw new DomainError('NOT_FOUND', 'Project Group not found');
      }
      return { deleted: true as const };
    });
  }

  async addProjectGroupMember(
    auth: AuthenticatedRequestContext,
    projectId: string,
    groupId: string,
    targetMembershipId: string
  ) {
    const actor = this.policy.toActorContext(auth);
    await this.policy.assertProjectAction(null, auth, projectId, 'manage_project_groups');

    return this.db.withTransaction(async (tx) => {
      const grp = await tx.query<{ id: string }>(
        `SELECT id FROM project_groups WHERE id = $1 AND project_id = $2 AND org_id = $3`,
        [groupId, projectId, actor.orgId]
      );
      if (grp.rows.length === 0) {
        throw new DomainError('NOT_FOUND', 'Project Group not found');
      }
      await this.assertProjectTeamParticipantInTx(tx, actor.orgId, projectId, targetMembershipId);
      await tx.query(
        `INSERT INTO project_group_members (org_id, project_id, group_id, membership_id)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (group_id, membership_id) DO NOTHING`,
        [actor.orgId, projectId, groupId, targetMembershipId]
      );
      return { added: true as const };
    });
  }

  async removeProjectGroupMember(
    auth: AuthenticatedRequestContext,
    projectId: string,
    groupId: string,
    targetMembershipId: string
  ) {
    const actor = this.policy.toActorContext(auth);
    await this.policy.assertProjectAction(null, auth, projectId, 'manage_project_groups');

    await this.db.query(
      `DELETE FROM project_group_members
        WHERE group_id = $1 AND project_id = $2 AND org_id = $3 AND membership_id = $4`,
      [groupId, projectId, actor.orgId, targetMembershipId]
    );
    return { removed: true as const };
  }

  async updateDetails(auth: AuthenticatedRequestContext, projectId: string, input: UpdateProjectDetailsRequest): Promise<{ projectId: string; name: string; thumbnailUrl: string | null; rowRevision: number }> {
    const actor = this.policy.toActorContext(auth);
    return this.db.withTransaction(async (tx) => {
      await this.policy.assertProjectAction(tx, auth, projectId, 'edit_metadata');
      const row = (await tx.query<{ name: string; thumbnail_url: string | null; section_id: string | null; subsection_id: string | null; lifecycle: string; row_revision: string }>(
        `UPDATE projects SET name = COALESCE($3, name), thumbnail_url = CASE WHEN $4 THEN $5 ELSE thumbnail_url END, row_revision = row_revision + 1, updated_at = now()
          WHERE id = $1 AND org_id = $2 RETURNING name, thumbnail_url, section_id, subsection_id, lifecycle, row_revision::text`,
        [projectId, actor.orgId, input.name ?? null, input.coverUrl !== undefined, input.coverUrl ?? null]
      )).rows[0]!;
      await tx.query(
        `INSERT INTO sync_change_log (org_id, stream_scope, record_kind, record_id, row_revision, change_kind, delta_payload)
         VALUES ($1, 'org_shared', 'project', $2, $3, 'upsert', $4::jsonb)`,
        [actor.orgId, projectId, Number(row.row_revision), JSON.stringify({ id: projectId, name: row.name, sectionId: row.section_id, subsectionId: row.subsection_id, lifecycle: row.lifecycle })]
      );
      await this.auditJobs.appendAudit(tx, { orgId: actor.orgId, actorAccountId: actor.accountId, targetKind: 'project', targetId: projectId, action: 'project_details_updated', metadata: { renamed: input.name !== undefined, coverChanged: input.coverUrl !== undefined } });
      return { projectId, name: row.name, thumbnailUrl: row.thumbnail_url, rowRevision: Number(row.row_revision) };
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
        over: boolean;
      }>(
        `SELECT name, section_id, subsection_id, previous_section_id, previous_subsection_id, lifecycle,
                lifecycle = 'trashed' AND trashed_at <= now() - interval '30 days' AS over
           FROM projects WHERE id = $1 AND org_id = $2 FOR UPDATE`,
        [projectId, actor.orgId]
      );
      const current = currentRes.rows[0];
      if (!current) throw new DomainError('NOT_FOUND', 'This Project no longer exists.');
      if (current.over) throw new DomainError('CONFLICT', 'This Project was deleted more than 30 days ago and cannot be restored.');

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

      await tx.query(
        `UPDATE organisations SET authorization_epoch = authorization_epoch + 1, updated_at = now() WHERE id = $1`,
        [actor.orgId]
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

  /**
   * Permanently removes a Project that is already in Trash.
   * Requires Full Access + active Organisation; revalidates immediately before execution.
   * Deletes CWOS native metadata only — customer physical storage files are NEVER touched.
   */
  async permanentlyDeleteTrashedProject(
    auth: AuthenticatedRequestContext,
    projectId: string
  ): Promise<{ deleted: true; projectId: string }> {
    const actor = this.policy.toActorContext(auth);
    await this.policy.assertProjectAction(null, auth, projectId, 'restore_project');

    return this.db.withTransaction(async (tx) => {
      const currentRes = await tx.query<{ id: string; name: string; lifecycle: string }>(
        `SELECT id, name, lifecycle FROM projects WHERE id = $1 AND org_id = $2 FOR UPDATE`,
        [projectId, actor.orgId]
      );
      const current = currentRes.rows[0];
      if (!current) {
        throw new DomainError('NOT_FOUND', 'This Project no longer exists.');
      }
      if (current.lifecycle !== 'trashed') {
        throw new DomainError('PRECONDITION_FAILED', 'Move this Project to Trash before permanently deleting it.');
      }

      const ids = async (sql: string) => (await tx.query<{ id: string }>(sql, [projectId])).rows.map((row) => row.id);
      const tasks = await ids(`SELECT id FROM continuity_task_records WHERE project_id = $1`);
      const items = await ids(`SELECT id FROM continuity_schedule_items WHERE project_id = $1`);
      const notes = await ids(`SELECT id FROM project_notes WHERE project_id = $1`);
      const inclusions = await ids(`SELECT id FROM source_inclusions WHERE project_id = $1`);
      const connections = await ids(`SELECT DISTINCT connection_id AS id FROM source_inclusions WHERE project_id = $1`);
      const files = await ids(`SELECT DISTINCT physical_identity_id AS id FROM source_inclusions WHERE project_id = $1`);
      const gone = async (table: string, column: string, of: string[]) => {
        if (of.length) await tx.query(`DELETE FROM ${table} WHERE ${column} = ANY($1::uuid[])`, [of]);
      };

      await gone('project_note_attachments', 'project_id', [projectId]);
      await gone('project_note_revisions', 'note_id', notes);
      await gone('section_file_contexts', 'inclusion_id', inclusions);
      await gone('continuity_task_assignees', 'task_id', tasks);
      await gone('continuity_schedule_participants', 'schedule_item_id', items);
      await tx.query(`UPDATE chat_messages SET linked_project_id = NULL WHERE linked_project_id = $1`, [projectId]);
      await tx.query(`UPDATE export_jobs SET project_id = NULL WHERE project_id = $1`, [projectId]);
      for (const table of [
        'project_notes', 'project_note_categories', 'project_note_attachment_defaults', 'project_about_revisions',
        'source_inclusions', 'continuity_task_records', 'continuity_schedule_items', 'reminders',
        'chat_conversations', 'board_placements', 'user_pins', 'in_app_notifications', 'offboarding_review_flags',
        'sync_conflicts', 'project_group_members', 'project_groups', 'project_direct_grants',
        'project_linked_teams', 'project_team_members', 'project_contacts', 'project_kept_items'
      ]) {
        await tx.query('SAVEPOINT perm_del_tbl');
        try {
          await gone(table, 'project_id', [projectId]);
          await tx.query('RELEASE SAVEPOINT perm_del_tbl');
        } catch (err) {
          await tx.query('ROLLBACK TO SAVEPOINT perm_del_tbl');
          const code = (err as { code?: string })?.code;
          if (code !== '42P01' && code !== '42703') throw err;
        }
      }

      const unused = (await tx.query<{ id: string }>(
        `SELECT id FROM storage_connections c WHERE id = ANY($1::uuid[])
           AND NOT EXISTS (SELECT 1 FROM source_inclusions WHERE connection_id = c.id)
           AND NOT EXISTS (SELECT 1 FROM project_note_attachment_defaults WHERE connection_id = c.id)`,
        [connections]
      )).rows.map((row) => row.id);
      for (const table of ['ai_source_consents', 'device_source_mappings']) {
        await gone(table, 'connection_id', unused);
      }
      await gone('storage_connections', 'id', unused);
      await tx.query(
        `DELETE FROM physical_source_identities p WHERE id = ANY($1::uuid[])
           AND NOT EXISTS (SELECT 1 FROM source_inclusions WHERE physical_identity_id = p.id)
           AND NOT EXISTS (SELECT 1 FROM schedule_attachments WHERE source_identity_id = p.id)`,
        [files]
      );
      await tx.query(
        `UPDATE sync_change_log SET change_kind = 'tombstone', delta_payload = NULL WHERE org_id = $1 AND record_id = ANY($2::uuid[])`,
        [actor.orgId, [projectId, ...tasks, ...items, ...notes]]
      );
      await gone('projects', 'id', [projectId]);

      await tx.query(
        `UPDATE organisations SET authorization_epoch = authorization_epoch + 1, updated_at = now() WHERE id = $1`,
        [actor.orgId]
      );
      await this.auditJobs.appendAudit(tx, {
        orgId: actor.orgId,
        actorAccountId: actor.accountId,
        targetKind: 'project',
        targetId: projectId,
        action: 'project_permanently_deleted',
        metadata: { projectName: current.name }
      });
      return { deleted: true as const, projectId };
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

  @Get('facts')
  facts(@CurrentAuth() auth: AuthenticatedRequestContext) {
    return this.projectsService.listProjectFacts(auth);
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

  @Post('hierarchy/reorder')
  @HttpCode(HttpStatus.OK)
  reorderHierarchy(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Body(new ZodValidationPipe(ReorderProjectHierarchyRequestSchema)) body: ReorderProjectHierarchyRequest
  ) {
    return this.projectsService.reorderHierarchy(auth, body);
  }

  @Get(':projectId')
  getOne(@CurrentAuth() auth: AuthenticatedRequestContext, @Param('projectId') projectId: string) {
    return this.projectsService.getProject(auth, projectId);
  }

  @Get(':projectId/team')
  getProjectTeam(@CurrentAuth() auth: AuthenticatedRequestContext, @Param('projectId') projectId: string) {
    return this.projectsService.getProjectTeam(auth, projectId);
  }

  @Post(':projectId/team/members')
  addTeamMembers(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Param('projectId') projectId: string,
    @Body(new ZodValidationPipe(AddProjectTeamMembersRequestSchema)) body: AddProjectTeamMembersRequest
  ) {
    return this.projectsService.addProjectTeamMembers(auth, projectId, body);
  }

  @Get(':projectId/team/members/:membershipId/remove-impact')
  getRemoveTeamMemberImpact(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Param('projectId') projectId: string,
    @Param('membershipId') membershipId: string
  ) {
    return this.projectsService.getRemoveProjectTeamMemberImpact(auth, projectId, membershipId);
  }

  @Delete(':projectId/team/members/:membershipId')
  @HttpCode(HttpStatus.OK)
  removeTeamMember(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Param('projectId') projectId: string,
    @Param('membershipId') membershipId: string
  ) {
    return this.projectsService.removeProjectTeamMember(auth, projectId, membershipId);
  }

  @Post(':projectId/groups')
  createGroup(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Param('projectId') projectId: string,
    @Body(new ZodValidationPipe(CreateProjectGroupRequestSchema)) body: CreateProjectGroupRequest
  ) {
    return this.projectsService.createProjectGroup(auth, projectId, body);
  }

  @Patch(':projectId/groups/:groupId')
  updateGroup(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Param('projectId') projectId: string,
    @Param('groupId') groupId: string,
    @Body(new ZodValidationPipe(UpdateProjectGroupRequestSchema)) body: UpdateProjectGroupRequest
  ) {
    return this.projectsService.updateProjectGroup(auth, projectId, groupId, body);
  }

  @Delete(':projectId/groups/:groupId')
  @HttpCode(HttpStatus.OK)
  deleteGroup(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Param('projectId') projectId: string,
    @Param('groupId') groupId: string
  ) {
    return this.projectsService.deleteProjectGroup(auth, projectId, groupId);
  }

  @Put(':projectId/groups/:groupId/members/:membershipId')
  addGroupMember(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Param('projectId') projectId: string,
    @Param('groupId') groupId: string,
    @Param('membershipId') membershipId: string
  ) {
    return this.projectsService.addProjectGroupMember(auth, projectId, groupId, membershipId);
  }

  @Delete(':projectId/groups/:groupId/members/:membershipId')
  @HttpCode(HttpStatus.OK)
  removeGroupMember(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Param('projectId') projectId: string,
    @Param('groupId') groupId: string,
    @Param('membershipId') membershipId: string
  ) {
    return this.projectsService.removeProjectGroupMember(auth, projectId, groupId, membershipId);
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

  @Patch(':projectId')
  updateDetails(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Param('projectId') projectId: string,
    @Body(new ZodValidationPipe(UpdateProjectDetailsRequestSchema)) body: UpdateProjectDetailsRequest
  ) {
    return this.projectsService.updateDetails(auth, projectId, body);
  }

  @Put(':projectId/about')
  updateAbout(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Param('projectId') projectId: string,
    @Body(new ZodValidationPipe(UpdateProjectAboutRequestSchema)) body: UpdateProjectAboutRequest
  ) {
    return this.projectsService.updateProjectAbout(auth, projectId, body);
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

  @Delete(':projectId/permanent')
  @HttpCode(HttpStatus.OK)
  permanentlyDelete(@CurrentAuth() auth: AuthenticatedRequestContext, @Param('projectId') projectId: string) {
    return this.projectsService.permanentlyDeleteTrashedProject(auth, projectId);
  }
}

@Module({
  imports: [PolicyModule, AuditJobsModule],
  controllers: [ProjectsController],
  providers: [ProjectsService],
  exports: [ProjectsService]
})
export class ProjectsModule {}
