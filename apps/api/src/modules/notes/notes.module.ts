import { openFiles } from '../../common/files/open-files';
import crypto from 'node:crypto';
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
  Put,
  Query,
  UseGuards
} from '@nestjs/common';
import {
  CreateNoteCategoryRequest,
  CreateNoteCategoryRequestSchema,
  CreateProjectNoteRequest,
  CreateProjectNoteRequestSchema,
  AttachFileToNoteRequest,
  AttachFileToNoteRequestSchema,
  LinkNoteAttachmentRequest,
  LinkNoteAttachmentRequestSchema,
  RenameNoteCategoryRequest,
  RenameNoteCategoryRequestSchema,
  UpdateNoteAttachmentDefaultRequest,
  UpdateNoteAttachmentDefaultRequestSchema,
  UpdateNotesOrderRequest,
  UpdateNotesOrderRequestSchema,
  UpdateNotesViewPreferencesRequest,
  UpdateNotesViewPreferencesRequestSchema,
  UpdateProjectNoteRequest,
  UpdateProjectNoteRequestSchema,
  UploadNoteAttachmentRequest,
  UploadNoteAttachmentRequestSchema
} from '@cwos/api-contracts';
import {
  DEFAULT_NOTES_VIEW_PREFERENCES,
  DomainError,
  MAX_PERSONAL_NOTES_ORDER,
  NOTES_SORT_OPTIONS,
  NotesViewPreferences,
  StorageProviderKind,
  evaluateAttachmentCollaboratorWarning,
  sanitizeRichTextHtml,
  selectOverviewDocumentsPreview,
  selectOverviewNotesPreview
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
import { SourcesModule, SourcesService } from '../sources/sources.module';

export interface NoteCategoryDto {
  id: string;
  projectId: string;
  name: string;
  noteCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface NoteAttachmentDto {
  /** The entry that shows this file now, and its section. Null when no list of the Project holds it any more. */
  fileInclusionId?: string | null;
  fileScope?: string | null;
  id: string;
  noteId: string;
  projectId: string;
  sourceInclusionId: string;
  physicalIdentityId: string;
  connectionId: string;
  connectionDisplayName: string;
  providerKind: StorageProviderKind;
  attachmentMode: 'linked' | 'uploaded';
  operationId: string | null;
  displayName: string;
  relativePath: string;
  availability:
    | 'available'
    | 'temporarily_unavailable'
    | 'reauth_required'
    | 'permission_revoked'
    | 'disconnected';
  collaboratorWarning: string | null;
  createdAt: string;
}

export interface ProjectNoteDto {
  id: string;
  orgId: string;
  projectId: string;
  title: string;
  content: string;
  categoryId: string | null;
  categoryName: string | null;
  lifecycle: 'active' | 'trashed';
  rowRevision: number;
  contentRevisionId: string;
  updatedByAccountId: string;
  /** Who changed it last. Null when that account has no name. */
  updatedByName?: string | null;
  updatedAt: string;
  trashedAt: string | null;
  attachmentCount: number;
}

@Injectable()
export class NotesService {
  constructor(
    private readonly db: DatabaseService,
    private readonly policy: PolicyService,
    private readonly auditJobs: AuditJobsService,
    private readonly sourcesService: SourcesService
  ) {}

  async getNotesViewPreferences(auth: AuthenticatedRequestContext): Promise<NotesViewPreferences> {
    const actor = this.policy.toActorContext(auth);
    const res = await this.db.query<{ preferences_json: Record<string, unknown> }>(
      `SELECT preferences_json FROM user_workspace_preferences WHERE account_id = $1 AND org_id = $2`,
      [actor.accountId, actor.orgId]
    );
    const raw = res.rows[0]?.preferences_json?.notesView as Partial<NotesViewPreferences> | undefined;
    return {
      sortBy: raw?.sortBy && NOTES_SORT_OPTIONS.includes(raw.sortBy) ? raw.sortBy : DEFAULT_NOTES_VIEW_PREFERENCES.sortBy,
      showCategory: typeof raw?.showCategory === 'boolean' ? raw.showCategory : DEFAULT_NOTES_VIEW_PREFERENCES.showCategory,
      showLastEdited:
        typeof raw?.showLastEdited === 'boolean' ? raw.showLastEdited : DEFAULT_NOTES_VIEW_PREFERENCES.showLastEdited
    };
  }

  async updateNotesViewPreferences(
    auth: AuthenticatedRequestContext,
    input: UpdateNotesViewPreferencesRequest
  ): Promise<NotesViewPreferences> {
    const actor = this.policy.toActorContext(auth);
    const current = await this.getNotesViewPreferences(auth);
    const next: NotesViewPreferences = {
      sortBy: input.sortBy ?? current.sortBy,
      showCategory: input.showCategory ?? current.showCategory,
      showLastEdited: input.showLastEdited ?? current.showLastEdited
    };

    await this.db.query(
      `INSERT INTO user_workspace_preferences (account_id, org_id, preferences_json, updated_at)
       VALUES ($1, $2, jsonb_build_object('notesView', $3::jsonb), now())
       ON CONFLICT (account_id, org_id) DO UPDATE
         SET preferences_json = jsonb_set(
               coalesce(user_workspace_preferences.preferences_json, '{}'::jsonb),
               '{notesView}',
               $3::jsonb,
               true
             ),
             updated_at = now()`,
      [actor.accountId, actor.orgId, JSON.stringify(next)]
    );

    return next;
  }

  /** The person's own order of this Project's Notes. Needs only View access, because it changes nothing shared. */
  async getNotesOrder(auth: AuthenticatedRequestContext, projectId: string): Promise<{ noteIds: string[] }> {
    const actor = this.policy.toActorContext(auth);
    await this.policy.assertProjectAction(null, auth, projectId, 'view_project');
    const res = await this.db.query<{ ids: unknown }>(
      `SELECT preferences_json -> 'notesOrder' -> $3::text AS ids
         FROM user_workspace_preferences WHERE account_id = $1 AND org_id = $2`,
      [actor.accountId, actor.orgId, projectId]
    );
    const ids = res.rows[0]?.ids;
    return { noteIds: Array.isArray(ids) ? ids.filter((id): id is string => typeof id === 'string') : [] };
  }

  async updateNotesOrder(
    auth: AuthenticatedRequestContext,
    projectId: string,
    input: UpdateNotesOrderRequest
  ): Promise<{ noteIds: string[] }> {
    const actor = this.policy.toActorContext(auth);
    await this.policy.assertProjectAction(null, auth, projectId, 'view_project');
    // Keep only this Project's Notes, so the stored order names nothing from elsewhere.
    const known = await this.db.query<{ id: string }>(
      `SELECT id FROM project_notes WHERE org_id = $1 AND project_id = $2 AND id = ANY($3::uuid[])`,
      [actor.orgId, projectId, input.noteIds]
    );
    const allowed = new Set(known.rows.map((r) => r.id));
    const noteIds = [...new Set(input.noteIds)].filter((id) => allowed.has(id)).slice(0, MAX_PERSONAL_NOTES_ORDER);
    await this.db.query(
      `INSERT INTO user_workspace_preferences (account_id, org_id, preferences_json, updated_at)
       VALUES ($1, $2, jsonb_build_object('notesOrder', jsonb_build_object($3::text, $4::jsonb)), now())
       ON CONFLICT (account_id, org_id) DO UPDATE
         SET preferences_json = coalesce(user_workspace_preferences.preferences_json, '{}'::jsonb)
               || jsonb_build_object('notesOrder',
                    coalesce(user_workspace_preferences.preferences_json -> 'notesOrder', '{}'::jsonb)
                      || jsonb_build_object($3::text, $4::jsonb)),
             updated_at = now()`,
      [actor.accountId, actor.orgId, projectId, JSON.stringify(noteIds)]
    );
    return { noteIds };
  }

  async getProjectOverview(auth: AuthenticatedRequestContext, projectId: string) {
    const actor = this.policy.toActorContext(auth);
    const effective = await this.policy.assertProjectAction(
      null,
      auth,
      projectId,
      'view_project'
    );

    const projRes = await this.db.query<{
      id: string;
      name: string;
      about_content: string;
      about_revision: string;
      about_updated_at: string | null;
      lifecycle: 'active' | 'archived' | 'trashed';
    }>(
      `SELECT id, name, about_content, about_revision::text, about_updated_at::text, lifecycle
         FROM projects
        WHERE id = $1 AND org_id = $2`,
      [projectId, actor.orgId]
    );
    if (projRes.rows.length === 0) {
      throw new DomainError('NOT_FOUND', 'Project not found');
    }
    const proj = projRes.rows[0]!;

    const [notesList, categories, documentsSection, preferences, attachmentDefault] = await Promise.all([
      this.listProjectNotes(auth, projectId, 'active'),
      this.listNoteCategories(auth, projectId),
      this.sourcesService.listDeduplicatedProjectSection(auth, projectId, 'project_documents', false),
      this.getNotesViewPreferences(auth),
      this.getNoteAttachmentDefault(auth, projectId)
    ]);

    const notesPreview = selectOverviewNotesPreview(notesList.notes);
    const documentsPreview = selectOverviewDocumentsPreview(
      documentsSection.entries.map((e) => ({
        inclusionId: e.primaryInclusionId,
        physicalIdentityId: e.physicalIdentityId,
        connectionId: e.connectionId,
        connectionDisplayName: e.connectionDisplayName,
        providerKind: e.providerKind,
        sectionScope: 'project_documents' as const,
        displayName: e.displayName,
        isDirectory: e.isDirectory,
        isFolderRoot: e.isFolderRoot,
        relativePath: e.relativePath,
        parentRelativePath: e.parentRelativePath,
        availability: e.availability,
        hiddenFromSection: e.hiddenFromSection,
        isDisconnected: false,
        storageLocationLabel: e.storageLocationLabel
      }))
    );

    return {
      project: {
        id: proj.id,
        name: proj.name,
        aboutContent: proj.about_content,
        aboutRevision: Number(proj.about_revision),
        aboutUpdatedAt: proj.about_updated_at,
        lifecycle: proj.lifecycle,
        effectiveAccess: effective.level
      },
      notesPreview,
      totalActiveNotes: notesList.notes.length,
      /** Who changed each Note last, at which revision. The app keeps the Notes themselves in its own store. */
      noteEditors: notesList.notes.map(({ id, rowRevision, updatedByName }) => ({ id, rowRevision, name: updatedByName ?? null })),
      categories: categories.categories,
      documentsPreview,
      totalDocumentsEntries: documentsSection.entries.length,
      preferences,
      attachmentDefault
    };
  }

  async listNoteCategories(auth: AuthenticatedRequestContext, projectId: string): Promise<{ categories: NoteCategoryDto[] }> {
    const actor = this.policy.toActorContext(auth);
    await this.policy.assertProjectAction(null, auth, projectId, 'view_project');

    const res = await this.db.query<{
      id: string;
      project_id: string;
      name: string;
      note_count: string;
      created_at: string;
      updated_at: string;
    }>(
      `SELECT c.id, c.project_id, c.name, c.created_at::text, c.updated_at::text,
              COUNT(n.id) FILTER (WHERE n.lifecycle = 'active')::text AS note_count
         FROM project_note_categories c
         LEFT JOIN project_notes n
           ON n.category_id = c.id AND n.org_id = c.org_id AND n.project_id = c.project_id
        WHERE c.org_id = $1 AND c.project_id = $2
        GROUP BY c.id
        ORDER BY lower(c.name) ASC, c.created_at ASC`,
      [actor.orgId, projectId]
    );

    return {
      categories: res.rows.map((r) => ({
        id: r.id,
        projectId: r.project_id,
        name: r.name,
        noteCount: Number(r.note_count),
        createdAt: r.created_at,
        updatedAt: r.updated_at
      }))
    };
  }

  async createNoteCategory(
    auth: AuthenticatedRequestContext,
    projectId: string,
    input: CreateNoteCategoryRequest
  ): Promise<NoteCategoryDto> {
    const actor = this.policy.toActorContext(auth);
    const trimmed = input.name.trim();
    if (!trimmed) {
      throw new DomainError('VALIDATION_ERROR', 'Category name is required');
    }

    return this.db.withTransaction(async (tx) => {
      await this.policy.assertProjectAction(tx, auth, projectId, 'edit_content');

      const dup = await tx.query<{ id: string }>(
        `SELECT id FROM project_note_categories
          WHERE org_id = $1 AND project_id = $2 AND lower(btrim(name)) = lower($3)`,
        [actor.orgId, projectId, trimmed]
      );
      if (dup.rows.length > 0) {
        throw new DomainError('CONFLICT', 'A Category with this name already exists in this Project');
      }

      const id = crypto.randomUUID();
      const inserted = await tx.query<{ created_at: string; updated_at: string }>(
        `INSERT INTO project_note_categories (id, org_id, project_id, name, created_by_account_id)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING created_at::text, updated_at::text`,
        [id, actor.orgId, projectId, trimmed, actor.accountId]
      );

      await this.auditJobs.appendAudit(tx, {
        orgId: actor.orgId,
        actorAccountId: actor.accountId,
        targetKind: 'project_note_category',
        targetId: id,
        action: 'note_category_created',
        metadata: { projectId, name: trimmed }
      });

      return {
        id,
        projectId,
        name: trimmed,
        noteCount: 0,
        createdAt: inserted.rows[0]!.created_at,
        updatedAt: inserted.rows[0]!.updated_at
      };
    });
  }

  /**
   * Renaming a Category preserves its stable relationship and NEVER revises Note Last edited (Product §9).
   */
  async renameNoteCategory(
    auth: AuthenticatedRequestContext,
    projectId: string,
    categoryId: string,
    input: RenameNoteCategoryRequest
  ): Promise<NoteCategoryDto> {
    const actor = this.policy.toActorContext(auth);
    const trimmed = input.name.trim();
    if (!trimmed) {
      throw new DomainError('VALIDATION_ERROR', 'Category name is required');
    }

    return this.db.withTransaction(async (tx) => {
      await this.policy.assertProjectAction(tx, auth, projectId, 'edit_content');

      const existing = await tx.query<{ id: string; created_at: string }>(
        `SELECT id, created_at::text FROM project_note_categories
          WHERE id = $1 AND org_id = $2 AND project_id = $3 FOR UPDATE`,
        [categoryId, actor.orgId, projectId]
      );
      if (existing.rows.length === 0) {
        throw new DomainError('NOT_FOUND', 'Note Category not found');
      }

      const dup = await tx.query<{ id: string }>(
        `SELECT id FROM project_note_categories
          WHERE org_id = $1 AND project_id = $2 AND id <> $3 AND lower(btrim(name)) = lower($4)`,
        [actor.orgId, projectId, categoryId, trimmed]
      );
      if (dup.rows.length > 0) {
        throw new DomainError('CONFLICT', 'A Category with this name already exists in this Project');
      }

      const updated = await tx.query<{ updated_at: string }>(
        `UPDATE project_note_categories
            SET name = $1, updated_at = now()
          WHERE id = $2 AND org_id = $3 AND project_id = $4
          RETURNING updated_at::text`,
        [trimmed, categoryId, actor.orgId, projectId]
      );

      const countRes = await tx.query<{ count: string }>(
        `SELECT COUNT(*)::text AS count FROM project_notes
          WHERE org_id = $1 AND project_id = $2 AND category_id = $3 AND lifecycle = 'active'`,
        [actor.orgId, projectId, categoryId]
      );

      await this.auditJobs.appendAudit(tx, {
        orgId: actor.orgId,
        actorAccountId: actor.accountId,
        targetKind: 'project_note_category',
        targetId: categoryId,
        action: 'note_category_renamed',
        metadata: { projectId, name: trimmed }
      });

      return {
        id: categoryId,
        projectId,
        name: trimmed,
        noteCount: Number(countRes.rows[0]?.count ?? '0'),
        createdAt: existing.rows[0]!.created_at,
        updatedAt: updated.rows[0]!.updated_at
      };
    });
  }

  /**
   * Deleting a Category preserves all assigned Notes (setting them uncategorised) and never deletes attachments.
   */
  async deleteNoteCategory(
    auth: AuthenticatedRequestContext,
    projectId: string,
    categoryId: string
  ): Promise<{ deletedCategoryId: string; uncategorisedNotesCount: number }> {
    const actor = this.policy.toActorContext(auth);

    return this.db.withTransaction(async (tx) => {
      await this.policy.assertProjectAction(tx, auth, projectId, 'edit_content');

      const existing = await tx.query<{ id: string; name: string }>(
        `SELECT id, name FROM project_note_categories
          WHERE id = $1 AND org_id = $2 AND project_id = $3 FOR UPDATE`,
        [categoryId, actor.orgId, projectId]
      );
      if (existing.rows.length === 0) {
        throw new DomainError('NOT_FOUND', 'Note Category not found');
      }

      // Explicitly unlink notes (preserving notes, bodies, attachments, and updated_at)
      const unlinked = await tx.query<{ id: string }>(
        `UPDATE project_notes
            SET category_id = NULL
          WHERE org_id = $1 AND project_id = $2 AND category_id = $3
          RETURNING id`,
        [actor.orgId, projectId, categoryId]
      );

      await tx.query(
        `DELETE FROM project_note_categories WHERE id = $1 AND org_id = $2 AND project_id = $3`,
        [categoryId, actor.orgId, projectId]
      );

      await this.auditJobs.appendAudit(tx, {
        orgId: actor.orgId,
        actorAccountId: actor.accountId,
        targetKind: 'project_note_category',
        targetId: categoryId,
        action: 'note_category_deleted',
        metadata: {
          projectId,
          categoryName: existing.rows[0]!.name,
          uncategorisedNotesCount: unlinked.rows.length
        }
      });

      return {
        deletedCategoryId: categoryId,
        uncategorisedNotesCount: unlinked.rows.length
      };
    });
  }

  async listProjectNotes(
    auth: AuthenticatedRequestContext,
    projectId: string,
    lifecycle: 'active' | 'trashed' = 'active'
  ): Promise<{ notes: ProjectNoteDto[] }> {
    const actor = this.policy.toActorContext(auth);
    await this.policy.assertProjectAction(null, auth, projectId, 'view_project');

    const res = await this.db.query<{
      id: string;
      org_id: string;
      project_id: string;
      title: string;
      content: string;
      category_id: string | null;
      category_name: string | null;
      lifecycle: 'active' | 'trashed';
      row_revision: string;
      content_revision_id: string;
      updated_by_account_id: string;
      updated_by_name: string | null;
      updated_at: string;
      trashed_at: string | null;
      attachment_count: string;
    }>(
      `SELECT n.id, n.org_id, n.project_id, n.title, n.content,
              n.category_id, c.name AS category_name, n.lifecycle,
              n.row_revision::text, n.content_revision_id,
              n.updated_by_account_id, NULLIF(btrim(u.display_name), '') AS updated_by_name, n.updated_at::text, n.trashed_at::text,
              COUNT(a.id)::text AS attachment_count
         FROM project_notes n
         JOIN accounts u ON u.id = n.updated_by_account_id
         LEFT JOIN project_note_categories c
           ON c.id = n.category_id AND c.org_id = n.org_id
         LEFT JOIN project_note_attachments a
           ON a.note_id = n.id AND a.org_id = n.org_id
        WHERE n.org_id = $1 AND n.project_id = $2 AND n.lifecycle = $3
        GROUP BY n.id, c.name, u.display_name
        ORDER BY n.updated_at DESC, n.title ASC`,
      [actor.orgId, projectId, lifecycle]
    );

    return {
      notes: res.rows.map((r) => ({
        id: r.id,
        orgId: r.org_id,
        projectId: r.project_id,
        title: r.title,
        content: r.content,
        categoryId: r.category_id,
        categoryName: r.category_name,
        lifecycle: r.lifecycle,
        rowRevision: Number(r.row_revision),
        contentRevisionId: r.content_revision_id,
        updatedByAccountId: r.updated_by_account_id,
        updatedByName: r.updated_by_name,
        updatedAt: r.updated_at,
        trashedAt: r.trashed_at,
        attachmentCount: Number(r.attachment_count)
      }))
    };
  }

  async getProjectNote(auth: AuthenticatedRequestContext, projectId: string, noteId: string) {
    const actor = this.policy.toActorContext(auth);
    await this.policy.assertProjectAction(null, auth, projectId, 'view_project');

    const res = await this.db.query<{
      id: string;
      org_id: string;
      project_id: string;
      title: string;
      content: string;
      category_id: string | null;
      category_name: string | null;
      lifecycle: 'active' | 'trashed';
      row_revision: string;
      content_revision_id: string;
      updated_by_account_id: string;
      updated_at: string;
      trashed_at: string | null;
    }>(
      `SELECT n.id, n.org_id, n.project_id, n.title, n.content,
              n.category_id, c.name AS category_name, n.lifecycle,
              n.row_revision::text, n.content_revision_id,
              n.updated_by_account_id, n.updated_at::text, n.trashed_at::text
         FROM project_notes n
         LEFT JOIN project_note_categories c
           ON c.id = n.category_id AND c.org_id = n.org_id
        WHERE n.id = $1 AND n.org_id = $2 AND n.project_id = $3`,
      [noteId, actor.orgId, projectId]
    );
    if (res.rows.length === 0) {
      throw new DomainError('NOT_FOUND', 'Project Note not found');
    }
    const r = res.rows[0]!;
    const attachments = await this.listNoteAttachments(auth, projectId, noteId);
    return {
      note: {
        id: r.id,
        orgId: r.org_id,
        projectId: r.project_id,
        title: r.title,
        content: r.content,
        categoryId: r.category_id,
        categoryName: r.category_name,
        lifecycle: r.lifecycle,
        rowRevision: Number(r.row_revision),
        contentRevisionId: r.content_revision_id,
        updatedByAccountId: r.updated_by_account_id,
        updatedAt: r.updated_at,
        trashedAt: r.trashed_at,
        attachmentCount: attachments.attachments.length
      },
      attachments: attachments.attachments
    };
  }

  async createProjectNote(
    auth: AuthenticatedRequestContext,
    projectId: string,
    input: CreateProjectNoteRequest
  ): Promise<ProjectNoteDto> {
    const actor = this.policy.toActorContext(auth);
    const trimmedTitle = input.title.trim();
    if (!trimmedTitle) {
      throw new DomainError('VALIDATION_ERROR', 'Add a title to save this Note');
    }
    const sanitizedContent = sanitizeRichTextHtml(input.content ?? '');

    return this.db.withTransaction(async (tx) => {
      await this.policy.assertProjectAction(tx, auth, projectId, 'edit_content');

      let categoryName: string | null = null;
      const categoryId = input.categoryId ?? null;
      if (categoryId) {
        const catRes = await tx.query<{ id: string; name: string }>(
          `SELECT id, name FROM project_note_categories
            WHERE id = $1 AND org_id = $2 AND project_id = $3`,
          [categoryId, actor.orgId, projectId]
        );
        if (catRes.rows.length === 0) {
          throw new DomainError('VALIDATION_ERROR', 'Selected Note Category does not belong to this Project');
        }
        categoryName = catRes.rows[0]!.name;
      }

      const noteId = input.id ?? crypto.randomUUID();
      const contentRevisionId = crypto.randomUUID();
      const inserted = await tx.query<{ updated_at: string }>(
        `INSERT INTO project_notes (
           id, org_id, project_id, title, content, category_id, lifecycle,
           row_revision, content_revision_id, updated_by_account_id
         ) VALUES ($1, $2, $3, $4, $5, $6, 'active', 1, $7, $8)
         RETURNING updated_at::text`,
        [noteId, actor.orgId, projectId, trimmedTitle, sanitizedContent, categoryId, contentRevisionId, actor.accountId]
      );

      await tx.query(
        `INSERT INTO project_note_revisions (org_id, note_id, author_account_id, base_revision, title, content, is_conflict_copy)
         VALUES ($1, $2, $3, 0, $4, $5, false)`,
        [actor.orgId, noteId, actor.accountId, trimmedTitle, sanitizedContent]
      );

      await tx.query(
        `INSERT INTO sync_change_log (org_id, stream_scope, record_kind, record_id, row_revision, change_kind, delta_payload)
         VALUES ($1, 'org_shared', 'project_note', $2, 1, 'upsert', $3::jsonb)`,
        [
          actor.orgId,
          noteId,
          JSON.stringify({
            id: noteId,
            projectId,
            title: trimmedTitle,
            content: sanitizedContent,
            categoryId,
            contentRevisionId
          })
        ]
      );

      await this.auditJobs.enqueueOutbox(tx, {
        orgId: actor.orgId,
        topic: 'index_project_note_fts',
        idempotencyKey: `note:${noteId}:rev:1`,
        payload: { orgId: actor.orgId, projectId, noteId, rowRevision: 1 }
      });

      return {
        id: noteId,
        orgId: actor.orgId,
        projectId,
        title: trimmedTitle,
        content: sanitizedContent,
        categoryId,
        categoryName,
        lifecycle: 'active',
        rowRevision: 1,
        contentRevisionId,
        updatedByAccountId: actor.accountId,
        updatedAt: inserted.rows[0]!.updated_at,
        trashedAt: null,
        attachmentCount: 0
      };
    });
  }

  async updateProjectNote(
    auth: AuthenticatedRequestContext,
    projectId: string,
    noteId: string,
    input: UpdateProjectNoteRequest
  ): Promise<ProjectNoteDto> {
    const actor = this.policy.toActorContext(auth);

    return this.db.withTransaction(async (tx) => {
      await this.policy.assertProjectAction(tx, auth, projectId, 'edit_content');

      const curRes = await tx.query<{
        id: string;
        title: string;
        content: string;
        category_id: string | null;
        lifecycle: 'active' | 'trashed';
        row_revision: string;
        content_revision_id: string;
      }>(
        `SELECT id, title, content, category_id, lifecycle, row_revision::text, content_revision_id
           FROM project_notes
          WHERE id = $1 AND org_id = $2 AND project_id = $3
          FOR UPDATE`,
        [noteId, actor.orgId, projectId]
      );
      if (curRes.rows.length === 0) {
        throw new DomainError('NOT_FOUND', 'Project Note not found');
      }
      const current = curRes.rows[0]!;
      if (current.lifecycle === 'trashed') {
        throw new DomainError('CONFLICT', 'This Note is in Trash. Restore it before you change it.');
      }

      if (input.title !== undefined && input.title.trim().length === 0) {
        throw new DomainError(
          'VALIDATION_ERROR',
          'Note title cannot be blank; last valid saved title preserved',
          { details: { preservedTitle: current.title } }
        );
      }

      const nextTitle = input.title !== undefined ? input.title.trim() : current.title;
      const nextContent =
        input.content !== undefined ? sanitizeRichTextHtml(input.content) : current.content;
      const nextCategoryId = input.categoryId !== undefined ? input.categoryId : current.category_id;

      let nextCategoryName: string | null = null;
      if (nextCategoryId) {
        const catRes = await tx.query<{ id: string; name: string }>(
          `SELECT id, name FROM project_note_categories
            WHERE id = $1 AND org_id = $2 AND project_id = $3`,
          [nextCategoryId, actor.orgId, projectId]
        );
        if (catRes.rows.length === 0) {
          throw new DomainError('VALIDATION_ERROR', 'Selected Note Category does not belong to this Project');
        }
        nextCategoryName = catRes.rows[0]!.name;
      }

      const curRev = Number(current.row_revision);
      if (input.expectedRevision !== curRev) {
        const recoverableRevId = crypto.randomUUID();
        const conflictId = crypto.randomUUID();
        await tx.query(
          `INSERT INTO project_note_revisions (id, org_id, note_id, author_account_id, base_revision, title, content, is_conflict_copy)
           VALUES ($1, $2, $3, $4, $5, $6, $7, true)`,
          [recoverableRevId, actor.orgId, noteId, actor.accountId, input.expectedRevision, nextTitle, nextContent]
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
            crypto.randomUUID(),
            actor.accountId,
            crypto.randomUUID(),
            noteId,
            projectId,
            curRev,
            JSON.stringify({
              title: current.title,
              content: current.content,
              categoryId: current.category_id,
              contentRevisionId: current.content_revision_id
            }),
            input.expectedRevision,
            JSON.stringify({ title: nextTitle, content: nextContent, categoryId: nextCategoryId, projectId }),
            recoverableRevId
          ]
        );
        throw new DomainError('CONFLICT', 'Someone else changed this Note meanwhile. Your text is kept.', {
          details: {
            conflictId,
            authoritativeRevision: curRev,
            authoritativeContent: {
              title: current.title,
              content: current.content,
              categoryId: current.category_id
            },
            recoverableLocalRevisionId: recoverableRevId
          }
        });
      }

      const nextRev = curRev + 1;
      const contentRevisionId = crypto.randomUUID();
      const updated = await tx.query<{ updated_at: string }>(
        `UPDATE project_notes
            SET title = $1,
                content = $2,
                category_id = $3,
                row_revision = $4,
                content_revision_id = $5,
                updated_by_account_id = $6,
                updated_at = now()
          WHERE id = $7 AND org_id = $8 AND project_id = $9
          RETURNING updated_at::text`,
        [nextTitle, nextContent, nextCategoryId, nextRev, contentRevisionId, actor.accountId, noteId, actor.orgId, projectId]
      );

      await tx.query(
        `INSERT INTO project_note_revisions (org_id, note_id, author_account_id, base_revision, title, content, is_conflict_copy)
         VALUES ($1, $2, $3, $4, $5, $6, false)`,
        [actor.orgId, noteId, actor.accountId, curRev, nextTitle, nextContent]
      );

      await tx.query(
        `INSERT INTO sync_change_log (org_id, stream_scope, record_kind, record_id, row_revision, change_kind, delta_payload)
         VALUES ($1, 'org_shared', 'project_note', $2, $3, 'upsert', $4::jsonb)`,
        [
          actor.orgId,
          noteId,
          nextRev,
          JSON.stringify({
            id: noteId,
            projectId,
            title: nextTitle,
            content: nextContent,
            categoryId: nextCategoryId,
            contentRevisionId
          })
        ]
      );

      await this.auditJobs.enqueueOutbox(tx, {
        orgId: actor.orgId,
        topic: 'index_project_note_fts',
        idempotencyKey: `note:${noteId}:rev:${nextRev}`,
        payload: { orgId: actor.orgId, projectId, noteId, rowRevision: nextRev }
      });

      const attachCount = await tx.query<{ count: string }>(
        `SELECT COUNT(*)::text AS count FROM project_note_attachments WHERE org_id = $1 AND note_id = $2`,
        [actor.orgId, noteId]
      );

      return {
        id: noteId,
        orgId: actor.orgId,
        projectId,
        title: nextTitle,
        content: nextContent,
        categoryId: nextCategoryId,
        categoryName: nextCategoryName,
        lifecycle: 'active',
        rowRevision: nextRev,
        contentRevisionId,
        updatedByAccountId: actor.accountId,
        updatedAt: updated.rows[0]!.updated_at,
        trashedAt: null,
        attachmentCount: Number(attachCount.rows[0]?.count ?? '0')
      };
    });
  }

  /**
   * Moves Note to native Trash. Never deletes physical attachment files (Product §9, §24).
   */
  async trashProjectNote(
    auth: AuthenticatedRequestContext,
    projectId: string,
    noteId: string
  ): Promise<{ noteId: string; lifecycle: 'trashed'; trashedAt: string }> {
    const actor = this.policy.toActorContext(auth);

    return this.db.withTransaction(async (tx) => {
      await this.policy.assertProjectAction(tx, auth, projectId, 'edit_content');

      const cur = await tx.query<{ id: string; row_revision: string; lifecycle: string }>(
        `SELECT id, row_revision::text, lifecycle
           FROM project_notes
          WHERE id = $1 AND org_id = $2 AND project_id = $3
          FOR UPDATE`,
        [noteId, actor.orgId, projectId]
      );
      if (cur.rows.length === 0) {
        throw new DomainError('NOT_FOUND', 'Project Note not found');
      }

      const nextRev = Number(cur.rows[0]!.row_revision) + 1;
      const updated = await tx.query<{ trashed_at: string }>(
        `UPDATE project_notes
            SET lifecycle = 'trashed',
                trashed_at = now(),
                row_revision = $1,
                updated_by_account_id = $2
          WHERE id = $3 AND org_id = $4 AND project_id = $5
          RETURNING trashed_at::text`,
        [nextRev, actor.accountId, noteId, actor.orgId, projectId]
      );

      await tx.query(
        `INSERT INTO sync_change_log (org_id, stream_scope, record_kind, record_id, row_revision, change_kind, delta_payload)
         VALUES ($1, 'org_shared', 'project_note', $2, $3, 'tombstone', $4::jsonb)`,
        [actor.orgId, noteId, nextRev, JSON.stringify({ id: noteId, projectId, lifecycle: 'trashed' })]
      );

      await this.auditJobs.appendAudit(tx, {
        orgId: actor.orgId,
        actorAccountId: actor.accountId,
        targetKind: 'project_note',
        targetId: noteId,
        action: 'project_note_trashed',
        metadata: { projectId }
      });

      return {
        noteId,
        lifecycle: 'trashed',
        trashedAt: updated.rows[0]!.trashed_at
      };
    });
  }

  /**
   * Restores a trashed Note, retaining its stable identity and surviving authorised attachment references.
   * If parent Project is trashed, requires restoring the Project first (Product §24.1).
   */
  async restoreProjectNote(
    auth: AuthenticatedRequestContext,
    projectId: string,
    noteId: string
  ): Promise<ProjectNoteDto> {
    const actor = this.policy.toActorContext(auth);

    return this.db.withTransaction(async (tx) => {
      const { projectLifecycle } = await this.policy.resolveEffectiveProjectAccess(tx, auth, projectId);
      if (projectLifecycle === 'trashed') {
        throw new DomainError(
          'CONFLICT',
          'Restore the parent Project before restoring a Note inside it'
        );
      }
      await this.policy.assertProjectAction(tx, auth, projectId, 'edit_content');

      const cur = await tx.query<{
        id: string;
        title: string;
        content: string;
        category_id: string | null;
        lifecycle: string;
        row_revision: string;
        content_revision_id: string;
      }>(
        `SELECT id, title, content, category_id, lifecycle, row_revision::text, content_revision_id
           FROM project_notes
          WHERE id = $1 AND org_id = $2 AND project_id = $3
          FOR UPDATE`,
        [noteId, actor.orgId, projectId]
      );
      if (cur.rows.length === 0) {
        throw new DomainError('NOT_FOUND', 'Project Note not found');
      }
      const row = cur.rows[0]!;
      const nextRev = Number(row.row_revision) + 1;

      const updated = await tx.query<{ updated_at: string }>(
        `UPDATE project_notes
            SET lifecycle = 'active',
                trashed_at = NULL,
                row_revision = $1,
                updated_by_account_id = $2,
                updated_at = now()
          WHERE id = $3 AND org_id = $4 AND project_id = $5
          RETURNING updated_at::text`,
        [nextRev, actor.accountId, noteId, actor.orgId, projectId]
      );

      let categoryName: string | null = null;
      if (row.category_id) {
        const catRes = await tx.query<{ name: string }>(
          `SELECT name FROM project_note_categories WHERE id = $1 AND org_id = $2`,
          [row.category_id, actor.orgId]
        );
        categoryName = catRes.rows[0]?.name ?? null;
      }

      const attachCount = await tx.query<{ count: string }>(
        `SELECT COUNT(*)::text AS count FROM project_note_attachments WHERE org_id = $1 AND note_id = $2`,
        [actor.orgId, noteId]
      );

      await tx.query(
        `INSERT INTO sync_change_log (org_id, stream_scope, record_kind, record_id, row_revision, change_kind, delta_payload)
         VALUES ($1, 'org_shared', 'project_note', $2, $3, 'upsert', $4::jsonb)`,
        [
          actor.orgId,
          noteId,
          nextRev,
          JSON.stringify({
            id: noteId,
            projectId,
            title: row.title,
            content: row.content,
            categoryId: row.category_id,
            lifecycle: 'active',
            contentRevisionId: row.content_revision_id
          })
        ]
      );

      await this.auditJobs.appendAudit(tx, {
        orgId: actor.orgId,
        actorAccountId: actor.accountId,
        targetKind: 'project_note',
        targetId: noteId,
        action: 'project_note_restored',
        metadata: { projectId }
      });

      return {
        id: noteId,
        orgId: actor.orgId,
        projectId,
        title: row.title,
        content: row.content,
        categoryId: row.category_id,
        categoryName,
        lifecycle: 'active',
        rowRevision: nextRev,
        contentRevisionId: row.content_revision_id,
        updatedByAccountId: actor.accountId,
        updatedAt: updated.rows[0]!.updated_at,
        trashedAt: null,
        attachmentCount: Number(attachCount.rows[0]?.count ?? '0')
      };
    });
  }

  async listNoteAttachments(
    auth: AuthenticatedRequestContext,
    projectId: string,
    noteId: string
  ): Promise<{ attachments: NoteAttachmentDto[] }> {
    const actor = this.policy.toActorContext(auth);
    await this.policy.assertProjectAction(null, auth, projectId, 'view_project');

    const res = await this.db.query<{
      id: string;
      note_id: string;
      project_id: string;
      source_inclusion_id: string;
      physical_identity_id: string;
      connection_id: string;
      connection_display_name: string;
      provider_kind: StorageProviderKind;
      scope_ownership: 'personal' | 'organisation';
      connection_state: string;
      connection_disconnected_at: string | null;
      inclusion_disconnected_at: string | null;
      attachment_mode: 'linked' | 'uploaded';
      operation_id: string | null;
      display_name_snapshot: string;
      relative_path: string;
      created_at: string;
      file_inclusion_id: string | null;
      file_scope: string | null;
    }>(
      `SELECT a.id, a.note_id, a.project_id, a.source_inclusion_id, a.physical_identity_id,
              a.connection_id, sc.display_name AS connection_display_name, sc.provider_kind,
              sc.scope_ownership, sc.connection_state,
              sc.disconnected_at::text AS connection_disconnected_at,
              si.disconnected_at::text AS inclusion_disconnected_at,
              a.attachment_mode, a.operation_id, COALESCE(NULLIF(here.display_name_snapshot, ''), a.display_name_snapshot) AS display_name_snapshot, COALESCE(here.relative_path, a.relative_path) AS relative_path,
              a.created_at::text, here.id AS file_inclusion_id, here.section_scope AS file_scope
         FROM project_note_attachments a
         -- Where the file is listed now, with its present name and place. It is what the desktop app opens.
         LEFT JOIN LATERAL (
           SELECT f.id, f.section_scope, f.relative_path, f.display_name_snapshot FROM ${openFiles(auth)} f JOIN storage_connections fc ON fc.id = f.connection_id
            WHERE f.org_id = a.org_id AND f.physical_identity_id = a.physical_identity_id AND f.disconnected_at IS NULL AND fc.disconnected_at IS NULL AND (f.project_id = a.project_id OR f.section_scope = 'organisation_library')
              AND NOT EXISTS (SELECT 1 FROM project_note_attachments o WHERE o.source_inclusion_id = f.id)
            ORDER BY f.connection_id = a.connection_id DESC LIMIT 1
         ) here ON true
         JOIN ${openFiles(auth)} si ON si.id = a.source_inclusion_id AND si.org_id = a.org_id
         JOIN storage_connections sc ON sc.id = a.connection_id AND sc.org_id = a.org_id
        WHERE a.org_id = $1 AND a.project_id = $2 AND a.note_id = $3
        ORDER BY a.created_at ASC`,
      [actor.orgId, projectId, noteId]
    );

    return {
      attachments: res.rows.map((r) => {
        const availability: NoteAttachmentDto['availability'] =
          r.connection_disconnected_at !== null || r.inclusion_disconnected_at !== null
            ? 'disconnected'
            : r.connection_state === 'connected'
              ? 'available'
              : r.connection_state === 'permission_revoked'
                ? 'permission_revoked'
                : r.connection_state === 'reauth_required'
                  ? 'reauth_required'
                  : 'temporarily_unavailable';

        // Permission-safe: do not leak path details if provider permission was revoked
        const safeRelativePath = availability === 'permission_revoked' ? '' : r.relative_path;

        return {
          id: r.id,
          noteId: r.note_id,
          projectId: r.project_id,
          sourceInclusionId: r.source_inclusion_id,
          physicalIdentityId: r.physical_identity_id,
          connectionId: r.connection_id,
          connectionDisplayName: r.connection_display_name,
          providerKind: r.provider_kind,
          fileInclusionId: r.file_inclusion_id,
          fileScope: r.file_scope,
          attachmentMode: r.attachment_mode,
          operationId: r.operation_id,
          displayName: availability === 'permission_revoked' ? 'Inaccessible attachment' : r.display_name_snapshot,
          relativePath: safeRelativePath,
          availability,
          collaboratorWarning: evaluateAttachmentCollaboratorWarning({
            providerKind: r.provider_kind,
            scopeOwnership: r.scope_ownership
          }),
          createdAt: r.created_at
        };
      })
    };
  }

  /**
   * Attaches a registered file by its own id. The person must be able to see it where it is registered, and everything
   * about it (storage, name, place) comes from there and never from the request.
   */
  async attachFile(auth: AuthenticatedRequestContext, projectId: string, noteId: string, input: AttachFileToNoteRequest): Promise<{ attachments: NoteAttachmentDto[] }> {
    const actor = this.policy.toActorContext(auth);
    await this.db.withTransaction(async (tx) => {
      await this.policy.assertProjectAction(tx, auth, projectId, 'edit_content');
      const note = (await tx.query<{ title: string }>(`SELECT title FROM project_notes WHERE id = $1 AND org_id = $2 AND project_id = $3 AND lifecycle = 'active' FOR UPDATE`, [noteId, actor.orgId, projectId])).rows[0];
      if (!note?.title.trim()) throw new DomainError('VALIDATION_ERROR', 'Give the Note a title first. Then you can attach files.');
      const file = (await tx.query<{ connection_id: string; physical_identity_id: string; relative_path: string; name: string }>(
        `SELECT si.connection_id, si.physical_identity_id, si.relative_path, COALESCE(NULLIF(si.display_name_snapshot, ''), psi.last_verified_name) AS name
           FROM ${openFiles(auth)} si JOIN physical_source_identities psi ON psi.id = si.physical_identity_id JOIN storage_connections sc ON sc.id = si.connection_id
          WHERE si.id = $1 AND si.org_id = $2 AND NOT si.is_directory AND si.disconnected_at IS NULL AND sc.disconnected_at IS NULL
            AND ((si.project_id = $3 AND (si.section_scope IN ('work_space', 'project_documents', 'project_library') OR (si.section_scope = 'note_attachment' AND sc.owner_account_id = $4)))
              OR si.section_scope = 'organisation_library')`,
        [input.inclusionId, actor.orgId, projectId, actor.accountId]
      )).rows[0];
      if (!file) throw new DomainError('NOT_FOUND', 'This file is not in the Project any more');
      const known = await tx.query(`SELECT 1 FROM project_note_attachments WHERE note_id = $1 AND physical_identity_id = $2`, [noteId, file.physical_identity_id]);
      if (known.rows.length) return;
      const ownId = crypto.randomUUID(), attachmentId = crypto.randomUUID();
      await tx.query(
        `INSERT INTO source_inclusions (id, org_id, connection_id, project_id, section_scope, physical_identity_id, is_folder_root, relative_path, parent_relative_path, is_directory, display_name_snapshot)
         VALUES ($1, $2, $3, $4, 'note_attachment', $5, false, $6, '', false, $7)`,
        [ownId, actor.orgId, file.connection_id, projectId, file.physical_identity_id, file.relative_path || file.name, file.name]
      );
      await tx.query(
        `INSERT INTO project_note_attachments (id, org_id, project_id, note_id, source_inclusion_id, physical_identity_id, connection_id, attachment_mode, display_name_snapshot, relative_path, created_by_account_id)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
        [attachmentId, actor.orgId, projectId, noteId, ownId, file.physical_identity_id, file.connection_id, input.copied ? 'uploaded' : 'linked', file.name, file.relative_path, actor.accountId]
      );
      await this.auditJobs.appendAudit(tx, {
        orgId: actor.orgId, actorAccountId: actor.accountId, targetKind: 'project_note_attachment', targetId: attachmentId, action: input.copied ? 'note_attachment_uploaded' : 'note_attachment_linked',
        metadata: { projectId, noteId, connectionId: file.connection_id, physicalIdentityId: file.physical_identity_id }
      });
    });
    return this.listNoteAttachments(auth, projectId, noteId);
  }

  /**
   * Links an existing accessible real file to a titled Note without copying/moving it
   * and without enrolling it in Work Space or Project Documents.
   */
  async linkExistingAttachment(
    auth: AuthenticatedRequestContext,
    projectId: string,
    noteId: string,
    input: LinkNoteAttachmentRequest
  ): Promise<NoteAttachmentDto> {
    const actor = this.policy.toActorContext(auth);

    return this.db.withTransaction(async (tx) => {
      await this.policy.assertProjectAction(tx, auth, projectId, 'edit_content');

      const noteRes = await tx.query<{ id: string; title: string; lifecycle: string }>(
        `SELECT id, title, lifecycle FROM project_notes
          WHERE id = $1 AND org_id = $2 AND project_id = $3`,
        [noteId, actor.orgId, projectId]
      );
      if (noteRes.rows.length === 0 || noteRes.rows[0]!.lifecycle !== 'active') {
        throw new DomainError('NOT_FOUND', 'This Note is not there any more.');
      }
      if (!noteRes.rows[0]!.title.trim()) {
        throw new DomainError('VALIDATION_ERROR', 'Add a title to save this Note before attaching files');
      }

      const connRes = await tx.query<{
        id: string;
        display_name: string;
        provider_kind: StorageProviderKind;
        scope_ownership: 'personal' | 'organisation';
        connection_state: string;
        disconnected_at: string | null;
      }>(
        `SELECT id, display_name, provider_kind, scope_ownership, connection_state, disconnected_at::text
           FROM storage_connections
          WHERE id = $1 AND org_id = $2 AND (scope_ownership = 'organisation' OR owner_account_id = $3)`,
        [input.connectionId, actor.orgId, actor.accountId]
      );
      if (connRes.rows.length === 0) {
        throw new DomainError('NOT_FOUND', 'Storage connection not found');
      }
      const conn = connRes.rows[0]!;
      if (conn.disconnected_at !== null || conn.connection_state === 'permission_revoked') {
        throw new DomainError('FORBIDDEN', 'This storage is disconnected, or you can no longer open it.');
      }

      const identRes = await tx.query<{ id: string; is_directory: boolean }>(
        `SELECT id, is_directory FROM physical_source_identities
          WHERE id = $1 AND org_id = $2 AND provider_kind = $3`,
        [input.physicalIdentityId, actor.orgId, conn.provider_kind]
      );
      if (identRes.rows.length === 0) {
        throw new DomainError('NOT_FOUND', 'This file was not found in the storage you chose.');
      }
      if (identRes.rows[0]!.is_directory) {
        throw new DomainError('VALIDATION_ERROR', 'Note attachments must reference a file, not a folder');
      }

      const inclusionId = crypto.randomUUID();
      await tx.query(
        `INSERT INTO source_inclusions (
           id, org_id, connection_id, project_id, section_scope, physical_identity_id,
           is_folder_root, relative_path, parent_relative_path, is_directory, display_name_snapshot
         ) VALUES ($1, $2, $3, $4, 'note_attachment', $5, false, $6, '', false, $7)`,
        [
          inclusionId,
          actor.orgId,
          input.connectionId,
          projectId,
          input.physicalIdentityId,
          input.relativePath,
          input.displayName.trim()
        ]
      );

      const attachmentId = crypto.randomUUID();
      const inserted = await tx.query<{ created_at: string }>(
        `INSERT INTO project_note_attachments (
           id, org_id, project_id, note_id, source_inclusion_id, physical_identity_id,
           connection_id, attachment_mode, display_name_snapshot, relative_path, created_by_account_id
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, 'linked', $8, $9, $10)
         RETURNING created_at::text`,
        [
          attachmentId,
          actor.orgId,
          projectId,
          noteId,
          inclusionId,
          input.physicalIdentityId,
          input.connectionId,
          input.displayName.trim(),
          input.relativePath,
          actor.accountId
        ]
      );

      await this.auditJobs.appendAudit(tx, {
        orgId: actor.orgId,
        actorAccountId: actor.accountId,
        targetKind: 'project_note_attachment',
        targetId: attachmentId,
        action: 'note_attachment_linked',
        metadata: { projectId, noteId, connectionId: input.connectionId, physicalIdentityId: input.physicalIdentityId }
      });

      return {
        id: attachmentId,
        noteId,
        projectId,
        sourceInclusionId: inclusionId,
        physicalIdentityId: input.physicalIdentityId,
        connectionId: input.connectionId,
        connectionDisplayName: conn.display_name,
        providerKind: conn.provider_kind,
        attachmentMode: 'linked',
        operationId: null,
        displayName: input.displayName.trim(),
        relativePath: input.relativePath,
        availability: conn.connection_state === 'connected' ? 'available' : 'temporarily_unavailable',
        collaboratorWarning: evaluateAttachmentCollaboratorWarning({
          providerKind: conn.provider_kind,
          scopeOwnership: conn.scope_ownership
        }),
        createdAt: inserted.rows[0]!.created_at
      };
    });
  }

  /**
   * Commits a verified Upload New File attachment reference using an idempotent operationId
   * so reconciliation retries never create duplicate attachments.
   * Requires a valid existing titled Note and verified physical transfer before establishing the reference.
   */
  async commitUploadedAttachment(
    auth: AuthenticatedRequestContext,
    projectId: string,
    noteId: string,
    input: UploadNoteAttachmentRequest
  ): Promise<NoteAttachmentDto> {
    const actor = this.policy.toActorContext(auth);
    if (!input.transferVerified) {
      throw new DomainError(
        'VALIDATION_ERROR',
        'A queued or unverified file transfer cannot be committed as a saved Note attachment'
      );
    }

    return this.db.withTransaction(async (tx) => {
      await this.policy.assertProjectAction(tx, auth, projectId, 'edit_content');

      const noteRes = await tx.query<{ id: string; title: string; lifecycle: string }>(
        `SELECT id, title, lifecycle FROM project_notes
          WHERE id = $1 AND org_id = $2 AND project_id = $3`,
        [noteId, actor.orgId, projectId]
      );
      if (noteRes.rows.length === 0 || noteRes.rows[0]!.lifecycle !== 'active') {
        throw new DomainError('VALIDATION_ERROR', 'Add a title to save this Note before committing an attachment upload');
      }

      // Idempotent reconciliation by operationId
      const existingOp = await tx.query<{
        id: string;
        source_inclusion_id: string;
        physical_identity_id: string;
        connection_id: string;
        display_name_snapshot: string;
        relative_path: string;
        created_at: string;
        connection_display_name: string;
        provider_kind: StorageProviderKind;
        scope_ownership: 'personal' | 'organisation';
      }>(
        `SELECT a.id, a.source_inclusion_id, a.physical_identity_id, a.connection_id,
                a.display_name_snapshot, a.relative_path, a.created_at::text,
                sc.display_name AS connection_display_name, sc.provider_kind, sc.scope_ownership
           FROM project_note_attachments a
           JOIN storage_connections sc ON sc.id = a.connection_id AND sc.org_id = a.org_id
          WHERE a.org_id = $1 AND a.note_id = $2 AND a.operation_id = $3`,
        [actor.orgId, noteId, input.operationId]
      );
      if (existingOp.rows.length > 0) {
        const prev = existingOp.rows[0]!;
        return {
          id: prev.id,
          noteId,
          projectId,
          sourceInclusionId: prev.source_inclusion_id,
          physicalIdentityId: prev.physical_identity_id,
          connectionId: prev.connection_id,
          connectionDisplayName: prev.connection_display_name,
          providerKind: prev.provider_kind,
          attachmentMode: 'uploaded',
          operationId: input.operationId,
          displayName: prev.display_name_snapshot,
          relativePath: prev.relative_path,
          availability: 'available',
          collaboratorWarning: evaluateAttachmentCollaboratorWarning({
            providerKind: prev.provider_kind,
            scopeOwnership: prev.scope_ownership
          }),
          createdAt: prev.created_at
        };
      }

      const connRes = await tx.query<{
        id: string;
        display_name: string;
        provider_kind: StorageProviderKind;
        scope_ownership: 'personal' | 'organisation';
        connection_state: string;
        disconnected_at: string | null;
      }>(
        `SELECT id, display_name, provider_kind, scope_ownership, connection_state, disconnected_at::text
           FROM storage_connections
          WHERE id = $1 AND org_id = $2 AND (scope_ownership = 'organisation' OR owner_account_id = $3)`,
        [input.connectionId, actor.orgId, actor.accountId]
      );
      if (connRes.rows.length === 0) {
        throw new DomainError('NOT_FOUND', 'Chosen storage destination connection not found');
      }
      const conn = connRes.rows[0]!;
      if (conn.disconnected_at !== null || conn.connection_state !== 'connected') {
        throw new DomainError(
          'FORBIDDEN',
          'Chosen storage destination is unavailable; select another valid destination without losing the Note'
        );
      }

      const identRes = await tx.query<{ id: string }>(
        `SELECT id FROM physical_source_identities
          WHERE id = $1 AND org_id = $2 AND provider_kind = $3`,
        [input.physicalIdentityId, actor.orgId, conn.provider_kind]
      );
      if (identRes.rows.length === 0) {
        throw new DomainError('NOT_FOUND', 'The copy was not found at its new place, so it was not attached.');
      }

      const inclusionId = crypto.randomUUID();
      await tx.query(
        `INSERT INTO source_inclusions (
           id, org_id, connection_id, project_id, section_scope, physical_identity_id,
           is_folder_root, relative_path, parent_relative_path, is_directory, display_name_snapshot
         ) VALUES ($1, $2, $3, $4, 'note_attachment', $5, false, $6, '', false, $7)`,
        [
          inclusionId,
          actor.orgId,
          input.connectionId,
          projectId,
          input.physicalIdentityId,
          input.destinationRelativePath,
          input.displayName.trim()
        ]
      );

      const attachmentId = crypto.randomUUID();
      const inserted = await tx.query<{ created_at: string }>(
        `INSERT INTO project_note_attachments (
           id, org_id, project_id, note_id, source_inclusion_id, physical_identity_id,
           connection_id, attachment_mode, operation_id, display_name_snapshot, relative_path, created_by_account_id
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, 'uploaded', $8, $9, $10, $11)
         RETURNING created_at::text`,
        [
          attachmentId,
          actor.orgId,
          projectId,
          noteId,
          inclusionId,
          input.physicalIdentityId,
          input.connectionId,
          input.operationId,
          input.displayName.trim(),
          input.destinationRelativePath,
          actor.accountId
        ]
      );

      if (input.rememberAsProjectDefault) {
        await tx.query(
          `INSERT INTO project_note_attachment_defaults (org_id, project_id, connection_id, destination_relative_path, updated_by_account_id, updated_at)
           VALUES ($1, $2, $3, $4, $5, now())
           ON CONFLICT (org_id, project_id) DO UPDATE
             SET connection_id = EXCLUDED.connection_id,
                 destination_relative_path = EXCLUDED.destination_relative_path,
                 updated_by_account_id = EXCLUDED.updated_by_account_id,
                 updated_at = now()`,
          [actor.orgId, projectId, input.connectionId, input.destinationRelativePath, actor.accountId]
        );
      }

      await this.auditJobs.appendAudit(tx, {
        orgId: actor.orgId,
        actorAccountId: actor.accountId,
        targetKind: 'project_note_attachment',
        targetId: attachmentId,
        action: 'note_attachment_uploaded',
        metadata: {
          projectId,
          noteId,
          operationId: input.operationId,
          connectionId: input.connectionId,
          physicalIdentityId: input.physicalIdentityId
        }
      });

      return {
        id: attachmentId,
        noteId,
        projectId,
        sourceInclusionId: inclusionId,
        physicalIdentityId: input.physicalIdentityId,
        connectionId: input.connectionId,
        connectionDisplayName: conn.display_name,
        providerKind: conn.provider_kind,
        attachmentMode: 'uploaded',
        operationId: input.operationId,
        displayName: input.displayName.trim(),
        relativePath: input.destinationRelativePath,
        availability: 'available',
        collaboratorWarning: evaluateAttachmentCollaboratorWarning({
          providerKind: conn.provider_kind,
          scopeOwnership: conn.scope_ownership
        }),
        createdAt: inserted.rows[0]!.created_at
      };
    });
  }

  /**
   * Removes only the Note-file relationship; NEVER physically deletes the source file.
   */
  async removeNoteAttachment(
    auth: AuthenticatedRequestContext,
    projectId: string,
    noteId: string,
    attachmentId: string
  ): Promise<{ removedAttachmentId: string; physicalFileDeleted: false }> {
    const actor = this.policy.toActorContext(auth);

    return this.db.withTransaction(async (tx) => {
      await this.policy.assertProjectAction(tx, auth, projectId, 'edit_content');

      const existing = await tx.query<{ id: string; source_inclusion_id: string }>(
        `SELECT id, source_inclusion_id FROM project_note_attachments
          WHERE id = $1 AND org_id = $2 AND project_id = $3 AND note_id = $4`,
        [attachmentId, actor.orgId, projectId, noteId]
      );
      if (existing.rows.length === 0) {
        throw new DomainError('NOT_FOUND', 'Note attachment relationship not found');
      }

      await tx.query(
        `DELETE FROM project_note_attachments WHERE id = $1 AND org_id = $2`,
        [attachmentId, actor.orgId]
      );
      await tx.query(
        `DELETE FROM source_inclusions WHERE id = $1 AND org_id = $2 AND section_scope = 'note_attachment'`,
        [existing.rows[0]!.source_inclusion_id, actor.orgId]
      );

      await this.auditJobs.appendAudit(tx, {
        orgId: actor.orgId,
        actorAccountId: actor.accountId,
        targetKind: 'project_note_attachment',
        targetId: attachmentId,
        action: 'note_attachment_removed',
        metadata: { projectId, noteId, physicalFileDeleted: false }
      });

      return { removedAttachmentId: attachmentId, physicalFileDeleted: false };
    });
  }

  async getNoteAttachmentDefault(auth: AuthenticatedRequestContext, projectId: string) {
    const actor = this.policy.toActorContext(auth);
    await this.policy.assertProjectAction(null, auth, projectId, 'view_project');

    const res = await this.db.query<{
      connection_id: string;
      destination_relative_path: string;
      display_name: string;
      provider_kind: StorageProviderKind;
    }>(
      `SELECT d.connection_id, d.destination_relative_path, sc.display_name, sc.provider_kind
         FROM project_note_attachment_defaults d
         JOIN storage_connections sc ON sc.id = d.connection_id AND sc.org_id = d.org_id
        WHERE d.org_id = $1 AND d.project_id = $2`,
      [actor.orgId, projectId]
    );
    if (res.rows.length === 0) {
      return null;
    }
    const r = res.rows[0]!;
    return {
      connectionId: r.connection_id,
      destinationRelativePath: r.destination_relative_path,
      connectionDisplayName: r.display_name,
      providerKind: r.provider_kind
    };
  }

  async setNoteAttachmentDefault(
    auth: AuthenticatedRequestContext,
    projectId: string,
    input: UpdateNoteAttachmentDefaultRequest
  ) {
    const actor = this.policy.toActorContext(auth);

    return this.db.withTransaction(async (tx) => {
      await this.policy.assertProjectAction(tx, auth, projectId, 'edit_content');

      const conn = await tx.query<{ display_name: string; provider_kind: StorageProviderKind }>(
        `SELECT display_name, provider_kind FROM storage_connections WHERE id = $1 AND org_id = $2 AND (scope_ownership = 'organisation' OR owner_account_id = $3)`,
        [input.connectionId, actor.orgId, actor.accountId]
      );
      if (conn.rows.length === 0) {
        throw new DomainError('NOT_FOUND', 'Storage connection not found');
      }

      await tx.query(
        `INSERT INTO project_note_attachment_defaults (org_id, project_id, connection_id, destination_relative_path, updated_by_account_id, updated_at)
         VALUES ($1, $2, $3, $4, $5, now())
         ON CONFLICT (org_id, project_id) DO UPDATE
           SET connection_id = EXCLUDED.connection_id,
               destination_relative_path = EXCLUDED.destination_relative_path,
               updated_by_account_id = EXCLUDED.updated_by_account_id,
               updated_at = now()`,
        [actor.orgId, projectId, input.connectionId, input.destinationRelativePath, actor.accountId]
      );

      return {
        connectionId: input.connectionId,
        destinationRelativePath: input.destinationRelativePath,
        connectionDisplayName: conn.rows[0]!.display_name,
        providerKind: conn.rows[0]!.provider_kind
      };
    });
  }
}

@Controller('v1')
@UseGuards(AuthContextGuard)
export class NotesController {
  constructor(private readonly notesService: NotesService) {}

  @Get('preferences/notes-view')
  getNotesViewPreferences(@CurrentAuth() auth: AuthenticatedRequestContext) {
    return this.notesService.getNotesViewPreferences(auth);
  }

  @Patch('preferences/notes-view')
  updateNotesViewPreferences(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Body(new ZodValidationPipe(UpdateNotesViewPreferencesRequestSchema))
    body: UpdateNotesViewPreferencesRequest
  ) {
    return this.notesService.updateNotesViewPreferences(auth, body);
  }

  @Get('projects/:projectId/notes-order')
  getNotesOrder(@CurrentAuth() auth: AuthenticatedRequestContext, @Param('projectId') projectId: string) {
    return this.notesService.getNotesOrder(auth, projectId);
  }

  @Put('projects/:projectId/notes-order')
  updateNotesOrder(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Param('projectId') projectId: string,
    @Body(new ZodValidationPipe(UpdateNotesOrderRequestSchema)) body: UpdateNotesOrderRequest
  ) {
    return this.notesService.updateNotesOrder(auth, projectId, body);
  }

  @Get('projects/:projectId/overview')
  getProjectOverview(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Param('projectId') projectId: string
  ) {
    return this.notesService.getProjectOverview(auth, projectId);
  }

  @Get('projects/:projectId/note-categories')
  listCategories(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Param('projectId') projectId: string
  ) {
    return this.notesService.listNoteCategories(auth, projectId);
  }

  @Post('projects/:projectId/note-categories')
  createCategory(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Param('projectId') projectId: string,
    @Body(new ZodValidationPipe(CreateNoteCategoryRequestSchema)) body: CreateNoteCategoryRequest
  ) {
    return this.notesService.createNoteCategory(auth, projectId, body);
  }

  @Patch('projects/:projectId/note-categories/:categoryId')
  renameCategory(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Param('projectId') projectId: string,
    @Param('categoryId') categoryId: string,
    @Body(new ZodValidationPipe(RenameNoteCategoryRequestSchema)) body: RenameNoteCategoryRequest
  ) {
    return this.notesService.renameNoteCategory(auth, projectId, categoryId, body);
  }

  @Delete('projects/:projectId/note-categories/:categoryId')
  deleteCategory(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Param('projectId') projectId: string,
    @Param('categoryId') categoryId: string
  ) {
    return this.notesService.deleteNoteCategory(auth, projectId, categoryId);
  }

  @Get('projects/:projectId/notes')
  listNotes(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Param('projectId') projectId: string,
    @Query('lifecycle') lifecycle?: string
  ) {
    return this.notesService.listProjectNotes(
      auth,
      projectId,
      lifecycle === 'trashed' ? 'trashed' : 'active'
    );
  }

  @Get('projects/:projectId/notes/:noteId')
  getNote(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Param('projectId') projectId: string,
    @Param('noteId') noteId: string
  ) {
    return this.notesService.getProjectNote(auth, projectId, noteId);
  }

  @Post('projects/:projectId/notes')
  createNote(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Param('projectId') projectId: string,
    @Body(new ZodValidationPipe(CreateProjectNoteRequestSchema)) body: CreateProjectNoteRequest
  ) {
    return this.notesService.createProjectNote(auth, projectId, body);
  }

  @Patch('projects/:projectId/notes/:noteId')
  updateNote(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Param('projectId') projectId: string,
    @Param('noteId') noteId: string,
    @Body(new ZodValidationPipe(UpdateProjectNoteRequestSchema)) body: UpdateProjectNoteRequest
  ) {
    return this.notesService.updateProjectNote(auth, projectId, noteId, body);
  }

  @Post('projects/:projectId/notes/:noteId/trash')
  trashNote(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Param('projectId') projectId: string,
    @Param('noteId') noteId: string
  ) {
    return this.notesService.trashProjectNote(auth, projectId, noteId);
  }

  @Post('projects/:projectId/notes/:noteId/restore')
  restoreNote(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Param('projectId') projectId: string,
    @Param('noteId') noteId: string
  ) {
    return this.notesService.restoreProjectNote(auth, projectId, noteId);
  }

  @Get('projects/:projectId/notes/:noteId/attachments')
  listAttachments(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Param('projectId') projectId: string,
    @Param('noteId') noteId: string
  ) {
    return this.notesService.listNoteAttachments(auth, projectId, noteId);
  }

  @Post('projects/:projectId/notes/:noteId/attachments/file')
  attachFile(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Param('projectId') projectId: string,
    @Param('noteId') noteId: string,
    @Body(new ZodValidationPipe(AttachFileToNoteRequestSchema)) body: AttachFileToNoteRequest
  ) {
    return this.notesService.attachFile(auth, projectId, noteId, body);
  }

  @Post('projects/:projectId/notes/:noteId/attachments/link')
  linkAttachment(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Param('projectId') projectId: string,
    @Param('noteId') noteId: string,
    @Body(new ZodValidationPipe(LinkNoteAttachmentRequestSchema)) body: LinkNoteAttachmentRequest
  ) {
    return this.notesService.linkExistingAttachment(auth, projectId, noteId, body);
  }

  @Post('projects/:projectId/notes/:noteId/attachments/upload')
  uploadAttachment(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Param('projectId') projectId: string,
    @Param('noteId') noteId: string,
    @Body(new ZodValidationPipe(UploadNoteAttachmentRequestSchema)) body: UploadNoteAttachmentRequest
  ) {
    return this.notesService.commitUploadedAttachment(auth, projectId, noteId, body);
  }

  @Delete('projects/:projectId/notes/:noteId/attachments/:attachmentId')
  removeAttachment(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Param('projectId') projectId: string,
    @Param('noteId') noteId: string,
    @Param('attachmentId') attachmentId: string
  ) {
    return this.notesService.removeNoteAttachment(auth, projectId, noteId, attachmentId);
  }

  @Get('projects/:projectId/note-attachment-default')
  getAttachmentDefault(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Param('projectId') projectId: string
  ) {
    return this.notesService.getNoteAttachmentDefault(auth, projectId);
  }

  @Put('projects/:projectId/note-attachment-default')
  setAttachmentDefault(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Param('projectId') projectId: string,
    @Body(new ZodValidationPipe(UpdateNoteAttachmentDefaultRequestSchema))
    body: UpdateNoteAttachmentDefaultRequest
  ) {
    return this.notesService.setNoteAttachmentDefault(auth, projectId, body);
  }
}

@Module({
  imports: [PolicyModule, AuditJobsModule, SourcesModule],
  controllers: [NotesController],
  providers: [NotesService],
  exports: [NotesService]
})
export class NotesModule {}
