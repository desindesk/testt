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
  Query,
  UseGuards
} from '@nestjs/common';
import {
  AddBoardPlacementRequest,
  AddBoardPlacementRequestSchema,
  CreateBoardSectionRequest,
  CreateBoardSectionRequestSchema,
  CreatePersonalBoardRequest,
  CreatePersonalBoardRequestSchema,
  CreatePersonalPinRequest,
  CreatePersonalPinRequestSchema,
  MoveBoardPlacementRequest,
  MoveBoardPlacementRequestSchema,
  ReorderPersonalPinsRequest,
  ReorderPersonalPinsRequestSchema,
  UpdateBoardSectionRequest,
  UpdateBoardSectionRequestSchema,
  UpdatePersonalBoardRequest,
  UpdatePersonalBoardRequestSchema
} from '@cwos/api-contracts';
import {
  BOARD_TASK_STATUS_VALUES,
  BOARD_WORK_SPACE_PROGRESS_VALUES,
  BoardLayout,
  BoardPlacementItem,
  BoardSectionItem,
  BoardSummaryItem,
  DomainError,
  UserPinItem,
  computeDuplicateBoardName,
  isEligibleProgressTargetKind,
  validatePlacementMove
} from '@cwos/domain';
import {
  AuthContextGuard,
  AuthenticatedRequestContext,
  CurrentAuth
} from '../../common/auth/auth-context.guard';
import { DatabaseService } from '../../common/database/database.service';
import { ZodValidationPipe } from '../../common/validation/zod-validation.pipe';
import { MeetingsModule, MeetingsService } from '../meetings/meetings.module';
import { PolicyModule, PolicyService } from '../policy/policy.module';
import { TasksModule, TasksService } from '../tasks/tasks.module';
import { VisualBoardsController, VisualBoardsService } from './visual-boards.service';

const ELIGIBLE_QUICK_ACCESS_PIN_KINDS = new Set([
  'project',
  'work_space_file',
  'work_space_folder',
  'project_library_item',
  'organisation_library_item',
  'project_document',
  'source_inclusion',
  'project_note',
  'task',
  'board',
  'meeting'
]);

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

@Injectable()
export class BoardsPinsService {
  constructor(
    private readonly db: DatabaseService,
    private readonly policy: PolicyService,
    private readonly visualBoards: VisualBoardsService,
    private readonly tasks: TasksService,
    private readonly meetings: MeetingsService
  ) {}

  /** Each record answers for itself, with the same rule as when it is opened. Null when this person cannot open it. */
  private async recordName(auth: AuthenticatedRequestContext, kind: string, id: string, projectId: string | null): Promise<string | null> {
    try {
      if (kind === 'task') {
        const { task } = await this.tasks.getTaskDetails(auth, id);
        return task.lifecycle === 'trashed' ? null : task.title;
      }
      if (kind === 'meeting') return (await this.meetings.getMeetingWorkspace(auth, id)).meeting.title;
      if (kind === 'board') return await this.visualBoards.nameForReader(auth, id);
      const { orgId } = this.policy.toActorContext(auth);
      const note = (await this.db.query<{ title: string }>(
        `SELECT title FROM project_notes WHERE id = $1 AND org_id = $2 AND project_id = $3 AND lifecycle = 'active'`, [id, orgId, projectId])).rows[0];
      return note?.title ?? null;
    } catch (cause) {
      // Refused or gone. A failure of the server itself must not remove the Pin.
      if (cause instanceof DomainError) return null;
      throw cause;
    }
  }

  private assertActiveMember(auth: AuthenticatedRequestContext) {
    const actor = this.policy.toActorContext(auth);
    this.policy.assertOrgAction(auth, actor.orgId, 'view_workspace');
    return {
      orgId: actor.orgId,
      accountId: actor.accountId,
      membershipId: actor.membershipId,
      orgLifecycle: auth.activeMembership!.orgLifecycle
    };
  }

  private async isSourceCurrentlyAccessible(
    auth: AuthenticatedRequestContext,
    orgId: string,
    targetKind: string,
    targetId: string,
    projectId: string | null,
    options?: { allowLegacyUnlinkedSourceInclusion?: boolean; checkRecords?: boolean; onDevice?: boolean }
  ): Promise<{
    accessible: boolean;
    liveLabel?: string;
    resolvedKind?: string;
    sectionScope?: string | null;
    isFolder?: boolean;
    temporarilyUnavailable?: boolean;
  }> {
    const effectiveProjectId = targetKind === 'project' ? targetId : projectId;
    if (effectiveProjectId) {
      try {
        const { effective, projectLifecycle } = await this.policy.resolveEffectiveProjectAccess(
          null,
          auth,
          effectiveProjectId
        );
        if (effective.level === 'none' || projectLifecycle === 'trashed') {
          return { accessible: false };
        }
        if (targetKind === 'project') {
          const pRes = await this.db.query<{ name: string }>(
            `SELECT name FROM projects WHERE id = $1 AND org_id = $2 AND lifecycle <> 'trashed'`,
            [targetId, orgId]
          );
          if (!pRes.rows[0]) return { accessible: false };
          return { accessible: true, liveLabel: pRes.rows[0].name, resolvedKind: 'project' };
        }
      } catch {
        return { accessible: false };
      }
    }

    const sourceBackedKinds = new Set([
      'source_inclusion',
      'work_space_file',
      'work_space_folder',
      'project_document',
      'project_library_item',
      'organisation_library_item'
    ]);
    if (sourceBackedKinds.has(targetKind)) {
      try {
        const sRes = await this.db.query<{
          project_id: string | null;
          owner_account_id: string;
          section_scope: string;
          is_folder_root: boolean;
          hidden_from_section: boolean;
          disconnected_at: string | null;
          last_verified_name: string;
        }>(
          `SELECT si.project_id, si.section_scope, COALESCE(si.is_directory, psi.is_directory) AS is_folder_root, si.hidden_from_section,
                  si.disconnected_at::text, (SELECT sc.owner_account_id FROM storage_connections sc WHERE sc.id = si.connection_id) AS owner_account_id,
                  COALESCE(NULLIF(si.display_name_snapshot, ''), psi.last_verified_name) AS last_verified_name
             FROM source_inclusions si
             JOIN physical_source_identities psi ON psi.id = si.physical_identity_id AND psi.org_id = si.org_id
            WHERE si.id = $1 AND si.org_id = $2`,
          [targetId, orgId]
        );
        const row = sRes.rows[0];
        if (!row) {
          if (options?.onDevice && (targetKind === 'work_space_file' || targetKind === 'work_space_folder')) {
            return { accessible: true, resolvedKind: targetKind, sectionScope: projectId ? 'work_space' : 'personal_workspace', isFolder: targetKind === 'work_space_folder' };
          }
          if (
            options?.allowLegacyUnlinkedSourceInclusion &&
            targetKind === 'source_inclusion' &&
            effectiveProjectId
          ) {
            return { accessible: true };
          }
          return { accessible: false };
        }
        if (projectId && row.project_id && row.project_id !== projectId) {
          return { accessible: false };
        }
        const resolvedProjectId = row.project_id ?? projectId;
        if (resolvedProjectId) {
          const { effective, projectLifecycle } = await this.policy.resolveEffectiveProjectAccess(
            null,
            auth,
            resolvedProjectId
          );
          if (effective.level === 'none' || projectLifecycle === 'trashed') {
            return { accessible: false };
          }
          if (row.hidden_from_section && effective.level === 'view') {
            return { accessible: false };
          }
        } else if (row.section_scope === 'personal_workspace' ? row.owner_account_id !== auth.accountId : row.section_scope !== 'organisation_library') {
          return { accessible: false };
        }

        let resolvedKind = targetKind;
        if (targetKind === 'source_inclusion') {
          if (row.section_scope === 'project_documents') resolvedKind = 'project_document';
          else if (row.section_scope === 'project_library') resolvedKind = 'project_library_item';
          else if (row.section_scope === 'organisation_library') resolvedKind = 'organisation_library_item';
          else resolvedKind = row.is_folder_root ? 'work_space_folder' : 'work_space_file';
        }
        return {
          accessible: true,
          liveLabel: row.last_verified_name,
          resolvedKind,
          sectionScope: row.section_scope,
          isFolder: row.is_folder_root,
          temporarilyUnavailable: row.disconnected_at !== null
        };
      } catch {
        // Non-UUID local-only desktop inclusion: allow only when parent project access succeeded
        if (effectiveProjectId && !UUID_PATTERN.test(targetId)) {
          return { accessible: true };
        }
        return { accessible: false };
      }
    }

    if (options?.checkRecords && ['task', 'meeting', 'board', 'project_note'].includes(targetKind)) {
      const name = await this.recordName(auth, targetKind, targetId, projectId);
      return name === null ? { accessible: false } : { accessible: true, liveLabel: name, resolvedKind: targetKind };
    }
    if (targetKind === 'project' || !effectiveProjectId) {
      return { accessible: false };
    }
    return { accessible: true };
  }

  // ===== BOARDS =====

  async listBoards(auth: AuthenticatedRequestContext): Promise<{ boards: BoardSummaryItem[] }> {
    const actor = this.assertActiveMember(auth);
    const res = await this.db.query<{
      id: string;
      name: string;
      description: string;
      layout: BoardLayout;
      sort_order: number;
      row_revision: string;
      lifecycle: 'active' | 'trashed';
      updated_at: string;
    }>(
      `SELECT id, name, description, layout, sort_order, row_revision::text, lifecycle, updated_at::text
         FROM private_boards
        WHERE org_id = $1 AND owner_account_id = $2 AND lifecycle = 'active'
        ORDER BY sort_order ASC, lower(name) ASC`,
      [actor.orgId, actor.accountId]
    );
    return {
      boards: res.rows.map((r) => ({
        id: r.id,
        name: r.name,
        description: r.description,
        layout: r.layout,
        sortOrder: r.sort_order,
        rowRevision: Number(r.row_revision),
        lifecycle: r.lifecycle,
        updatedAt: r.updated_at
      }))
    };
  }

  async listTrashedBoards(auth: AuthenticatedRequestContext): Promise<{ boards: BoardSummaryItem[] }> {
    const actor = this.assertActiveMember(auth);
    const res = await this.db.query<{
      id: string;
      name: string;
      description: string;
      layout: BoardLayout;
      sort_order: number;
      row_revision: string;
      lifecycle: 'active' | 'trashed';
      updated_at: string;
    }>(
      `SELECT id, name, description, layout, sort_order, row_revision::text, lifecycle, updated_at::text
         FROM private_boards
        WHERE org_id = $1 AND owner_account_id = $2 AND lifecycle = 'trashed'
        ORDER BY updated_at DESC`,
      [actor.orgId, actor.accountId]
    );
    return {
      boards: res.rows.map((r) => ({
        id: r.id,
        name: r.name,
        description: r.description,
        layout: r.layout,
        sortOrder: r.sort_order,
        rowRevision: Number(r.row_revision),
        lifecycle: r.lifecycle,
        updatedAt: r.updated_at
      }))
    };
  }

  async reorderBoards(auth: AuthenticatedRequestContext, boardIds: string[]) {
    const actor = this.assertActiveMember(auth);
    if (actor.orgLifecycle === 'restricted') {
      throw new DomainError('RESTRICTED_READ_ONLY', 'Cannot reorder Boards while organisation is read-only');
    }
    await this.db.withTransaction(async (tx) => {
      for (let i = 0; i < boardIds.length; i += 1) {
        await tx.query(
          `UPDATE private_boards SET sort_order = $1
            WHERE id = $2 AND org_id = $3 AND owner_account_id = $4`,
          [i, boardIds[i], actor.orgId, actor.accountId]
        );
      }
    });
    return { reordered: true };
  }

  async reorderSections(auth: AuthenticatedRequestContext, boardId: string, sectionIds: string[]) {
    const actor = this.assertActiveMember(auth);
    if (actor.orgLifecycle === 'restricted') {
      throw new DomainError('RESTRICTED_READ_ONLY', 'Cannot reorder Sections while organisation is read-only');
    }
    await this.getBoardDetails(auth, boardId);
    await this.db.withTransaction(async (tx) => {
      for (let i = 0; i < sectionIds.length; i += 1) {
        await tx.query(
          `UPDATE board_sections SET sort_order = $1, updated_at = now()
            WHERE id = $2 AND board_id = $3 AND owner_account_id = $4`,
          [i, sectionIds[i], boardId, actor.accountId]
        );
      }
      await tx.query(`UPDATE private_boards SET updated_at = now() WHERE id = $1`, [boardId]);
    });
    return { reordered: true };
  }

  async restoreSectionWithPlacements(
    auth: AuthenticatedRequestContext,
    boardId: string,
    input: {
      name: string;
      sortOrder: number;
      isCollapsed: boolean;
      placements: Array<{
        targetKind: string;
        targetId: string;
        projectId?: string | null;
        labelSnapshot: string;
        sortOrder: number;
      }>;
    }
  ) {
    const actor = this.assertActiveMember(auth);
    if (actor.orgLifecycle === 'restricted') {
      throw new DomainError('RESTRICTED_READ_ONLY', 'Cannot restore Section in read-only mode');
    }
    await this.getBoardDetails(auth, boardId);
    const secId = crypto.randomUUID();
    await this.db.withTransaction(async (tx) => {
      await tx.query(
        `INSERT INTO board_sections (id, org_id, board_id, owner_account_id, name, sort_order, is_collapsed)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [secId, actor.orgId, boardId, actor.accountId, input.name.trim(), input.sortOrder, input.isCollapsed]
      );
      for (const pl of input.placements) {
        await tx.query(
          `INSERT INTO board_placements (
             id, org_id, board_id, owner_account_id, section_id, section_name,
             target_kind, target_id, project_id, label_snapshot, status, sort_order
           ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 'active', $11)`,
          [
            crypto.randomUUID(),
            actor.orgId,
            boardId,
            actor.accountId,
            secId,
            secId,
            pl.targetKind,
            pl.targetId,
            pl.projectId ?? null,
            pl.labelSnapshot,
            pl.sortOrder
          ]
        );
      }
      await tx.query(`UPDATE private_boards SET updated_at = now() WHERE id = $1`, [boardId]);
    });
    return this.getBoardDetails(auth, boardId);
  }

  async browsePickerItems(
    auth: AuthenticatedRequestContext,
    params: { category?: string; q?: string }
  ): Promise<{
    items: Array<{
      category: string;
      targetKind: string;
      targetId: string;
      projectId: string | null;
      label: string;
      subtitle: string;
      groupLabel: string;
    }>;
  }> {
    const actor = this.assertActiveMember(auth);
    const cat = params.category?.trim() || '';
    const q = params.q?.trim().toLowerCase() || '';
    const items: Array<{
      category: string;
      targetKind: string;
      targetId: string;
      projectId: string | null;
      label: string;
      subtitle: string;
      groupLabel: string;
    }> = [];

    const wants = (name: string) => (!cat && q.length > 0) || cat === name;
    const matchesQ = (text: string) => !q || text.toLowerCase().includes(q);

    // Pre-fetch accessible projects once
    const projRes = await this.db.query<{ id: string; name: string }>(
      `SELECT id, name FROM projects WHERE org_id = $1 AND lifecycle = 'active' ORDER BY lower(name) ASC`,
      [actor.orgId]
    );
    const accessibleProjects = new Map<string, string>();
    for (const p of projRes.rows) {
      try {
        const { effective, projectLifecycle } = await this.policy.resolveEffectiveProjectAccess(
          null,
          auth,
          p.id
        );
        if (effective.level !== 'none' && projectLifecycle !== 'trashed') {
          accessibleProjects.set(p.id, p.name);
        }
      } catch {
        // skip inaccessible
      }
    }

    if (wants('Projects')) {
      for (const [id, name] of accessibleProjects.entries()) {
        if (matchesQ(name)) {
          items.push({
            category: 'Projects',
            targetKind: 'project',
            targetId: id,
            projectId: id,
            label: name,
            subtitle: 'Project',
            groupLabel: 'Active Projects'
          });
        }
      }
    }

    const loadSourceScope = async (
      categoryName: string,
      sectionScope: string,
      fileKind: string,
      folderKind: string
    ) => {
      if (!wants(categoryName)) return;
      const rows = await this.db.query<{
        id: string;
        project_id: string | null;
        display_name: string;
        relative_path: string;
        is_directory: boolean;
      }>(
        `SELECT si.id,
                si.project_id,
                COALESCE(NULLIF(si.display_name_snapshot, ''), psi.last_verified_name) AS display_name,
                si.relative_path,
                si.is_folder_root AS is_directory
           FROM source_inclusions si
           JOIN physical_source_identities psi ON psi.id = si.physical_identity_id AND psi.org_id = si.org_id
           JOIN storage_connections sc ON sc.id = si.connection_id AND sc.org_id = si.org_id
          WHERE si.org_id = $1
            AND si.section_scope = $2
            AND si.hidden_from_section = false
            AND si.disconnected_at IS NULL
            AND sc.disconnected_at IS NULL
          ORDER BY si.is_folder_root DESC, lower(COALESCE(NULLIF(si.display_name_snapshot, ''), psi.last_verified_name)) ASC
          LIMIT 60`,
        [actor.orgId, sectionScope]
      );
      for (const r of rows.rows) {
        if (r.project_id && !accessibleProjects.has(r.project_id)) continue;
        if (!matchesQ(`${r.display_name} ${r.relative_path}`)) continue;
        items.push({
          category: categoryName,
          targetKind: r.is_directory ? folderKind : fileKind,
          targetId: r.id,
          projectId: r.project_id,
          label: r.display_name,
          subtitle: r.relative_path || (r.is_directory ? 'Folder' : 'File'),
          groupLabel: r.project_id ? (accessibleProjects.get(r.project_id) ?? categoryName) : 'Organisation Library'
        });
      }
    };

    await loadSourceScope('Project Work Space', 'work_space', 'work_space_file', 'work_space_folder');
    await loadSourceScope('Project Documents', 'project_documents', 'project_document', 'project_document');
    await loadSourceScope('Project Library', 'project_library', 'project_library_item', 'project_library_item');
    await loadSourceScope('Library', 'organisation_library', 'organisation_library_item', 'organisation_library_item');

    if (wants('Project Notes')) {
      const noteRows = await this.db.query<{
        id: string;
        project_id: string;
        title: string;
        category_name: string | null;
      }>(
        `SELECT n.id, n.project_id, n.title, c.name AS category_name
           FROM project_notes n
           LEFT JOIN project_note_categories c ON c.id = n.category_id AND c.org_id = n.org_id
          WHERE n.org_id = $1 AND n.lifecycle = 'active'
          ORDER BY n.updated_at DESC LIMIT 60`,
        [actor.orgId]
      );
      for (const n of noteRows.rows) {
        if (!accessibleProjects.has(n.project_id)) continue;
        const projName = accessibleProjects.get(n.project_id) ?? 'Project';
        if (!matchesQ(`${n.title} ${n.category_name ?? ''} ${projName}`)) continue;
        items.push({
          category: 'Project Notes',
          targetKind: 'project_note',
          targetId: n.id,
          projectId: n.project_id,
          label: n.title || 'Untitled Note',
          subtitle: n.category_name ? `${projName} · ${n.category_name}` : projName,
          groupLabel: projName
        });
      }
    }

    if (wants('Tasks')) {
      const taskRows = await this.db.query<{
        id: string;
        project_id: string | null;
        title: string;
        status: string;
        updated_by_account_id: string;
      }>(
        `SELECT id, project_id, title, status, updated_by_account_id
           FROM continuity_task_records
          WHERE org_id = $1 AND lifecycle = 'active'
          ORDER BY updated_at DESC LIMIT 60`,
        [actor.orgId]
      );
      for (const t of taskRows.rows) {
        if (t.project_id) {
          if (!accessibleProjects.has(t.project_id)) continue;
        } else if (t.updated_by_account_id !== actor.accountId) {
          continue;
        }
        const projName = t.project_id ? (accessibleProjects.get(t.project_id) ?? 'Project') : 'Standalone Task';
        if (!matchesQ(`${t.title} ${t.status} ${projName}`)) continue;
        items.push({
          category: 'Tasks',
          targetKind: 'task',
          targetId: t.id,
          projectId: t.project_id,
          label: t.title,
          subtitle: `${t.status.replace(/_/g, ' ')} · ${projName}`,
          groupLabel: projName
        });
      }
    }

    if (wants('Schedule') || wants('Meetings')) {
      const schedRows = await this.db.query<{
        id: string;
        item_kind: 'event' | 'meeting';
        project_id: string | null;
        title: string;
        starts_at: string;
        organizer_membership_id: string;
      }>(
        `SELECT id, item_kind, project_id, title, starts_at::text, organizer_membership_id
           FROM continuity_schedule_items
          WHERE org_id = $1 AND lifecycle = 'active'
          ORDER BY starts_at ASC LIMIT 60`,
        [actor.orgId]
      );
      for (const s of schedRows.rows) {
        if (s.project_id && !accessibleProjects.has(s.project_id)) continue;
        if (!s.project_id && s.organizer_membership_id !== actor.membershipId) continue;
        const isMeeting = s.item_kind === 'meeting';
        if (isMeeting && !wants('Meetings')) continue;
        if (!isMeeting && !wants('Schedule')) continue;
        if (!matchesQ(s.title)) continue;
        items.push({
          category: isMeeting ? 'Meetings' : 'Schedule',
          targetKind: isMeeting ? 'meeting' : 'schedule_event',
          targetId: s.id,
          projectId: s.project_id,
          label: s.title,
          subtitle: s.starts_at.slice(0, 16).replace('T', ' '),
          groupLabel: s.project_id ? (accessibleProjects.get(s.project_id) ?? 'Project') : 'Personal'
        });
      }
    }

    if (wants('Members')) {
      const memRows = await this.db.query<{
        membership_id: string;
        display_name: string | null;
        canonical_email: string;
        role: string;
      }>(
        `SELECT m.id AS membership_id, a.display_name, a.canonical_email, m.role
           FROM memberships m
           JOIN accounts a ON a.id = m.account_id
          WHERE m.org_id = $1 AND m.state = 'active'
          ORDER BY lower(COALESCE(NULLIF(a.display_name, ''), a.canonical_email)) ASC LIMIT 60`,
        [actor.orgId]
      );
      for (const m of memRows.rows) {
        const label = m.display_name?.trim() || m.canonical_email;
        if (!matchesQ(`${label} ${m.canonical_email} ${m.role}`)) continue;
        items.push({
          category: 'Members',
          targetKind: 'member',
          targetId: m.membership_id,
          projectId: null,
          label,
          subtitle: `${m.role} · ${m.canonical_email}`,
          groupLabel: 'Organisation Members'
        });
      }
    }

    if (wants('Teams')) {
      const teamRows = await this.db.query<{ id: string; name: string }>(
        `SELECT id, name FROM org_teams WHERE org_id = $1 AND archived_at IS NULL ORDER BY lower(name) ASC LIMIT 60`,
        [actor.orgId]
      );
      for (const t of teamRows.rows) {
        if (!matchesQ(t.name)) continue;
        items.push({
          category: 'Teams',
          targetKind: 'team',
          targetId: t.id,
          projectId: null,
          label: t.name,
          subtitle: 'Organisation Team',
          groupLabel: 'Organisation Teams'
        });
      }
    }

    if (wants('Contacts')) {
      const [peopleRows, compRows] = await Promise.all([
        this.db.query<{ id: string; name: string; designation: string; company_name: string | null }>(
          `SELECT p.id, p.name, p.designation, c.name AS company_name
             FROM person_contacts p
             LEFT JOIN company_contacts c ON c.id = p.company_id AND c.org_id = p.org_id
            WHERE p.org_id = $1 AND p.lifecycle = 'active'
            ORDER BY lower(p.name) ASC LIMIT 40`,
          [actor.orgId]
        ),
        this.db.query<{ id: string; name: string }>(
          `SELECT id, name FROM company_contacts
            WHERE org_id = $1 AND lifecycle = 'active'
            ORDER BY lower(name) ASC LIMIT 40`,
          [actor.orgId]
        )
      ]);
      for (const p of peopleRows.rows) {
        const sub = [p.designation, p.company_name].filter(Boolean).join(' · ') || 'Person Contact';
        if (!matchesQ(`${p.name} ${sub}`)) continue;
        items.push({
          category: 'Contacts',
          targetKind: 'contact_person',
          targetId: p.id,
          projectId: null,
          label: p.name,
          subtitle: sub,
          groupLabel: 'People'
        });
      }
      for (const c of compRows.rows) {
        if (!matchesQ(c.name)) continue;
        items.push({
          category: 'Contacts',
          targetKind: 'contact_company',
          targetId: c.id,
          projectId: null,
          label: c.name,
          subtitle: 'Company Contact',
          groupLabel: 'Companies'
        });
      }
    }

    return { items };
  }

  async createBoard(auth: AuthenticatedRequestContext, input: CreatePersonalBoardRequest) {
    const actor = this.assertActiveMember(auth);
    if (actor.orgLifecycle === 'restricted') {
      throw new DomainError('RESTRICTED_READ_ONLY', 'Cannot create Boards while organisation is read-only');
    }
    const id = crypto.randomUUID();
    await this.db.query(
      `INSERT INTO private_boards (id, org_id, owner_account_id, name, description, layout, row_revision, lifecycle)
       VALUES ($1, $2, $3, $4, $5, $6, 1, 'active')`,
      [id, actor.orgId, actor.accountId, input.name.trim(), input.description, input.layout]
    );
    return this.getBoardDetails(auth, id);
  }

  async getBoardDetails(auth: AuthenticatedRequestContext, boardId: string) {
    const actor = this.assertActiveMember(auth);
    const bRes = await this.db.query<{
      id: string;
      org_id: string;
      owner_account_id: string;
      name: string;
      description: string;
      layout: BoardLayout;
      sort_order: number;
      row_revision: string;
      lifecycle: 'active' | 'trashed';
      updated_at: string;
    }>(
      `SELECT id, org_id, owner_account_id, name, description, layout, sort_order, row_revision::text, lifecycle, updated_at::text
         FROM private_boards WHERE id = $1 AND org_id = $2`,
      [boardId, actor.orgId]
    );
    const board = bRes.rows[0];
    if (!board) throw new DomainError('NOT_FOUND', 'Board not found');
    // Strict account privacy: even Admin/Owner CANNOT access another user's private Board!
    if (board.owner_account_id !== actor.accountId) {
      throw new DomainError('FORBIDDEN', 'Boards are strictly private to their owner');
    }

    const [secRes, placeRes] = await Promise.all([
      this.db.query<{
        id: string;
        board_id: string;
        name: string;
        sort_order: number;
        is_collapsed: boolean;
      }>(
        `SELECT id, board_id, name, sort_order, is_collapsed
           FROM board_sections
          WHERE board_id = $1 AND org_id = $2 AND owner_account_id = $3
          ORDER BY sort_order ASC, updated_at ASC`,
        [boardId, actor.orgId, actor.accountId]
      ),
      this.db.query<{
        id: string;
        board_id: string;
        section_id: string | null;
        target_kind: string;
        target_id: string;
        project_id: string | null;
        label_snapshot: string;
        status: 'active' | 'unavailable';
        unavailable_reason: string | null;
        sort_order: number;
      }>(
        `SELECT id, board_id, section_id, target_kind, target_id, project_id,
                label_snapshot, status, unavailable_reason, sort_order
           FROM board_placements
          WHERE board_id = $1 AND org_id = $2 AND owner_account_id = $3
          ORDER BY sort_order ASC, updated_at ASC`,
        [boardId, actor.orgId, actor.accountId]
      )
    ]);

    const placements: BoardPlacementItem[] = [];
    for (const p of placeRes.rows) {
      const access = await this.isSourceCurrentlyAccessible(
        auth,
        actor.orgId,
        p.target_kind,
        p.target_id,
        p.project_id
      );
      if (!access.accessible) {
        // Retain placement with neutral redacted placeholder (Product §5.1; UX §20A.7)
        placements.push({
          id: p.id,
          boardId: p.board_id,
          sectionId: p.section_id,
          targetKind: p.target_kind,
          targetId: p.target_id,
          projectId: null,
          label: 'Unavailable item',
          status: 'unavailable',
          unavailableReason: 'Access revoked or source unavailable',
          sortOrder: p.sort_order
        });
      } else {
        placements.push({
          id: p.id,
          boardId: p.board_id,
          sectionId: p.section_id,
          targetKind: p.target_kind,
          targetId: p.target_id,
          projectId: p.project_id,
          label: access.liveLabel ?? p.label_snapshot,
          status: p.status,
          unavailableReason: p.unavailable_reason,
          sortOrder: p.sort_order
        });
      }
    }

    const sections: BoardSectionItem[] = secRes.rows.map((s) => ({
      id: s.id,
      boardId: s.board_id,
      name: s.name,
      sortOrder: s.sort_order,
      isCollapsed: s.is_collapsed
    }));

    return {
      board: {
        id: board.id,
        name: board.name,
        description: board.description,
        layout: board.layout,
        sortOrder: board.sort_order,
        rowRevision: Number(board.row_revision),
        lifecycle: board.lifecycle,
        updatedAt: board.updated_at
      },
      sections,
      placements
    };
  }

  async updateBoard(
    auth: AuthenticatedRequestContext,
    boardId: string,
    input: UpdatePersonalBoardRequest
  ) {
    const actor = this.assertActiveMember(auth);
    if (actor.orgLifecycle === 'restricted') {
      throw new DomainError('RESTRICTED_READ_ONLY', 'Cannot edit Boards while organisation is read-only');
    }
    const existing = await this.getBoardDetails(auth, boardId);
    if (existing.board.rowRevision !== input.expectedRevision) {
      throw new DomainError('CONFLICT', 'Board was updated concurrently');
    }
    await this.db.query(
      `UPDATE private_boards
          SET name = $1, description = $2, layout = $3,
              row_revision = row_revision + 1, updated_at = now()
        WHERE id = $4 AND org_id = $5 AND owner_account_id = $6`,
      [
        input.name?.trim() ?? existing.board.name,
        input.description ?? existing.board.description,
        input.layout ?? existing.board.layout,
        boardId,
        actor.orgId,
        actor.accountId
      ]
    );
    return this.getBoardDetails(auth, boardId);
  }

  async duplicateBoard(auth: AuthenticatedRequestContext, boardId: string) {
    const actor = this.assertActiveMember(auth);
    if (actor.orgLifecycle === 'restricted') {
      throw new DomainError('RESTRICTED_READ_ONLY', 'Cannot duplicate Boards while organisation is read-only');
    }
    const source = await this.getBoardDetails(auth, boardId);
    const { boards } = await this.listBoards(auth);
    const newName = computeDuplicateBoardName(
      source.board.name,
      boards.map((b) => b.name)
    );

    const newBoardId = crypto.randomUUID();
    await this.db.withTransaction(async (tx) => {
      await tx.query(
        `INSERT INTO private_boards (id, org_id, owner_account_id, name, description, layout, row_revision, lifecycle)
         VALUES ($1, $2, $3, $4, $5, $6, 1, 'active')`,
        [newBoardId, actor.orgId, actor.accountId, newName, source.board.description, source.board.layout]
      );

      const sectionIdMap = new Map<string, string>();
      for (const sec of source.sections) {
        const newSecId = crypto.randomUUID();
        sectionIdMap.set(sec.id, newSecId);
        await tx.query(
          `INSERT INTO board_sections (id, org_id, board_id, owner_account_id, name, sort_order, is_collapsed)
           VALUES ($1, $2, $3, $4, $5, $6, $7)`,
          [newSecId, actor.orgId, newBoardId, actor.accountId, sec.name, sec.sortOrder, sec.isCollapsed]
        );
      }

      for (const pl of source.placements) {
        const newSecId = pl.sectionId ? (sectionIdMap.get(pl.sectionId) ?? null) : null;
        await tx.query(
          `INSERT INTO board_placements (
             id, org_id, board_id, owner_account_id, section_id, section_name,
             target_kind, target_id, project_id, label_snapshot, status, sort_order
           ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
          [
            crypto.randomUUID(),
            actor.orgId,
            newBoardId,
            actor.accountId,
            newSecId,
            newSecId ?? '',
            pl.targetKind,
            pl.targetId,
            pl.projectId,
            pl.label,
            pl.status,
            pl.sortOrder
          ]
        );
      }
    });

    return this.getBoardDetails(auth, newBoardId);
  }

  async trashBoard(auth: AuthenticatedRequestContext, boardId: string) {
    const actor = this.assertActiveMember(auth);
    if (actor.orgLifecycle === 'restricted') {
      throw new DomainError('RESTRICTED_READ_ONLY', 'Cannot delete Boards while organisation is read-only');
    }
    await this.getBoardDetails(auth, boardId);
    await this.db.query(
      `UPDATE private_boards SET lifecycle = 'trashed', trashed_at = now(), updated_at = now()
        WHERE id = $1 AND org_id = $2 AND owner_account_id = $3`,
      [boardId, actor.orgId, actor.accountId]
    );
    return { boardId, lifecycle: 'trashed' as const, referencedRecordsPreserved: true };
  }

  async restoreBoard(auth: AuthenticatedRequestContext, boardId: string) {
    const actor = this.assertActiveMember(auth);
    await this.getBoardDetails(auth, boardId);
    await this.db.query(
      `UPDATE private_boards SET lifecycle = 'active', trashed_at = NULL, updated_at = now()
        WHERE id = $1 AND org_id = $2 AND owner_account_id = $3`,
      [boardId, actor.orgId, actor.accountId]
    );
    return { boardId, lifecycle: 'active' as const };
  }

  async createSection(
    auth: AuthenticatedRequestContext,
    boardId: string,
    input: CreateBoardSectionRequest
  ) {
    const actor = this.assertActiveMember(auth);
    if (actor.orgLifecycle === 'restricted') {
      throw new DomainError('RESTRICTED_READ_ONLY', 'Cannot add Section in read-only mode');
    }
    const details = await this.getBoardDetails(auth, boardId);
    const id = crypto.randomUUID();
    const nextOrder = details.sections.length;
    await this.db.query(
      `INSERT INTO board_sections (id, org_id, board_id, owner_account_id, name, sort_order)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [id, actor.orgId, boardId, actor.accountId, input.name.trim(), nextOrder]
    );
    await this.db.query(`UPDATE private_boards SET updated_at = now() WHERE id = $1`, [boardId]);
    return { id, boardId, name: input.name.trim(), sortOrder: nextOrder, isCollapsed: false };
  }

  async updateSection(
    auth: AuthenticatedRequestContext,
    boardId: string,
    sectionId: string,
    input: UpdateBoardSectionRequest
  ) {
    const actor = this.assertActiveMember(auth);
    await this.getBoardDetails(auth, boardId);
    const res = await this.db.query<{ name: string; is_collapsed: boolean; sort_order: number }>(
      `SELECT name, is_collapsed, sort_order FROM board_sections
        WHERE id = $1 AND board_id = $2 AND owner_account_id = $3`,
      [sectionId, boardId, actor.accountId]
    );
    const cur = res.rows[0];
    if (!cur) throw new DomainError('NOT_FOUND', 'Section not found');
    await this.db.query(
      `UPDATE board_sections SET name = $1, is_collapsed = $2, sort_order = $3, updated_at = now()
        WHERE id = $4`,
      [
        input.name?.trim() ?? cur.name,
        input.isCollapsed ?? cur.is_collapsed,
        input.sortOrder ?? cur.sort_order,
        sectionId
      ]
    );
    await this.db.query(`UPDATE private_boards SET updated_at = now() WHERE id = $1`, [boardId]);
    return { id: sectionId, updated: true };
  }

  async removeSection(auth: AuthenticatedRequestContext, boardId: string, sectionId: string) {
    const actor = this.assertActiveMember(auth);
    await this.getBoardDetails(auth, boardId);
    await this.db.query(
      `DELETE FROM board_sections WHERE id = $1 AND board_id = $2 AND owner_account_id = $3`,
      [sectionId, boardId, actor.accountId]
    );
    await this.db.query(`UPDATE private_boards SET updated_at = now() WHERE id = $1`, [boardId]);
    return { removedSectionId: sectionId };
  }

  async addPlacement(
    auth: AuthenticatedRequestContext,
    boardId: string,
    input: AddBoardPlacementRequest
  ) {
    const actor = this.assertActiveMember(auth);
    if (actor.orgLifecycle === 'restricted') {
      throw new DomainError('RESTRICTED_READ_ONLY', 'Cannot add items in read-only mode');
    }
    const details = await this.getBoardDetails(auth, boardId);
    const dup = details.placements.some(
      (p) =>
        p.sectionId === (input.sectionId ?? null) &&
        p.targetKind === input.targetKind &&
        p.targetId === input.targetId
    );
    if (dup) {
      throw new DomainError(
        'CONFLICT',
        input.sectionId
          ? 'This section already contains this item.'
          : 'This board area already contains this item.'
      );
    }
    const id = crypto.randomUUID();
    await this.db.query(
      `INSERT INTO board_placements (
         id, org_id, board_id, owner_account_id, section_id, section_name,
         target_kind, target_id, project_id, label_snapshot, status, sort_order
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 'active', $11)`,
      [
        id,
        actor.orgId,
        boardId,
        actor.accountId,
        input.sectionId ?? null,
        input.sectionId ?? '',
        input.targetKind,
        input.targetId,
        input.projectId ?? null,
        input.labelSnapshot,
        details.placements.length
      ]
    );
    await this.db.query(`UPDATE private_boards SET updated_at = now() WHERE id = $1`, [boardId]);
    return { id, boardId, sectionId: input.sectionId ?? null };
  }

  async movePlacement(
    auth: AuthenticatedRequestContext,
    boardId: string,
    placementId: string,
    input: MoveBoardPlacementRequest
  ) {
    const actor = this.assertActiveMember(auth);
    const details = await this.getBoardDetails(auth, boardId);
    const check = validatePlacementMove(details.placements, placementId, input.targetSectionId);
    if (!check.allowed) {
      throw new DomainError('CONFLICT', check.reason ?? 'Duplicate item in destination');
    }
    await this.db.query(
      `UPDATE board_placements SET section_id = $1, sort_order = $2
        WHERE id = $3 AND board_id = $4 AND owner_account_id = $5`,
      [input.targetSectionId, input.sortOrder, placementId, boardId, actor.accountId]
    );
    await this.db.query(`UPDATE private_boards SET updated_at = now() WHERE id = $1`, [boardId]);
    return { id: placementId, sectionId: input.targetSectionId };
  }

  async removePlacement(auth: AuthenticatedRequestContext, boardId: string, placementId: string) {
    const actor = this.assertActiveMember(auth);
    await this.getBoardDetails(auth, boardId);
    await this.db.query(
      `DELETE FROM board_placements WHERE id = $1 AND board_id = $2 AND owner_account_id = $3`,
      [placementId, boardId, actor.accountId]
    );
    await this.db.query(`UPDATE private_boards SET updated_at = now() WHERE id = $1`, [boardId]);
    return { removedPlacementId: placementId, sourcePreserved: true };
  }

  // ===== PINNED =====

  async listPins(auth: AuthenticatedRequestContext): Promise<{ pins: UserPinItem[] }> {
    const actor = this.assertActiveMember(auth);
    const res = await this.db.query<{
      id: string;
      target_kind: string;
      target_id: string;
      project_id: string | null;
      label_snapshot: string;
      sort_order: number;
      created_at: string;
      on_device: boolean;
    }>(
      `SELECT id, target_kind, target_id, project_id, label_snapshot, sort_order, created_at::text, on_device
         FROM user_pins
        WHERE org_id = $1 AND owner_account_id = $2
        ORDER BY sort_order ASC, created_at DESC`,
      [actor.orgId, actor.accountId]
    );

    const activePins: UserPinItem[] = [];
    for (const p of res.rows) {
      const access = await this.isSourceCurrentlyAccessible(
        auth,
        actor.orgId,
        p.target_kind,
        p.target_id,
        p.project_id,
        { allowLegacyUnlinkedSourceInclusion: true, checkRecords: true, onDevice: p.on_device }
      );
      if (!access.accessible) {
        // Distinct from Boards: confirmed revocation/trash PERMANENTLY removes the Pin!
        await this.db.query(`DELETE FROM user_pins WHERE id = $1`, [p.id]);
        continue;
      }
      const canonicalKind = access.resolvedKind ?? p.target_kind;
      if (!ELIGIBLE_QUICK_ACCESS_PIN_KINDS.has(canonicalKind)) {
        continue;
      }
      activePins.push({
        id: p.id,
        targetKind: canonicalKind,
        targetId: p.target_id,
        projectId: p.project_id,
        label: access.liveLabel ?? p.label_snapshot,
        sortOrder: p.sort_order,
        createdAt: p.created_at,
        status: access.temporarilyUnavailable ? 'unavailable' : 'active',
        sectionScope: access.sectionScope ?? null,
        isFolder: access.isFolder ?? canonicalKind === 'work_space_folder'
      });
    }

    return { pins: activePins };
  }

  async createPin(auth: AuthenticatedRequestContext, input: CreatePersonalPinRequest) {
    const actor = this.assertActiveMember(auth);
    if (actor.orgLifecycle === 'restricted') {
      throw new DomainError('RESTRICTED_READ_ONLY', 'Cannot pin items while organisation is read-only');
    }
    if (!ELIGIBLE_QUICK_ACCESS_PIN_KINDS.has(input.targetKind)) {
      throw new DomainError('VALIDATION_ERROR', 'This item type cannot be pinned');
    }
    const access = await this.isSourceCurrentlyAccessible(
      auth,
      actor.orgId,
      input.targetKind,
      input.targetId,
      input.projectId ?? null,
      { allowLegacyUnlinkedSourceInclusion: false, checkRecords: true, onDevice: input.onDevice }
    );
    if (!access.accessible) {
      throw new DomainError('FORBIDDEN', 'You do not have access to pin this item');
    }
    // Prevent duplicates even across legacy source_inclusion rows for the same targetId
    const existingRes = await this.db.query<{ id: string; target_kind: string; target_id: string }>(
      `SELECT id, target_kind, target_id FROM user_pins
        WHERE org_id = $1 AND owner_account_id = $2 AND target_id = $3
          AND (target_kind = $4 OR target_kind = 'source_inclusion')
        LIMIT 1`,
      [actor.orgId, actor.accountId, input.targetId, input.targetKind]
    );
    if (existingRes.rows[0]) {
      return {
        id: existingRes.rows[0].id,
        targetKind: input.targetKind,
        targetId: input.targetId,
        duplicate: true
      };
    }
    const minRes = await this.db.query<{ min_order: string | null }>(
      `SELECT MIN(sort_order)::text AS min_order FROM user_pins WHERE org_id = $1 AND owner_account_id = $2`,
      [actor.orgId, actor.accountId]
    );
    const nextTopOrder = minRes.rows[0]?.min_order !== null ? Number(minRes.rows[0]!.min_order) - 1 : 0;
    const id = crypto.randomUUID();
    await this.db.query(
      `INSERT INTO user_pins (id, org_id, owner_account_id, target_kind, target_id, project_id, label_snapshot, sort_order, on_device)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       ON CONFLICT (org_id, owner_account_id, target_kind, target_id) DO NOTHING`,
      [
        id,
        actor.orgId,
        actor.accountId,
        input.targetKind,
        input.targetId,
        input.projectId ?? null,
        access.liveLabel ?? input.labelSnapshot,
        nextTopOrder,
        Boolean(input.onDevice)
      ]
    );
    return { id, targetKind: input.targetKind, targetId: input.targetId, duplicate: false };
  }

  async reorderPins(auth: AuthenticatedRequestContext, pinIds: string[]) {
    const actor = this.assertActiveMember(auth);
    if (actor.orgLifecycle === 'restricted') {
      throw new DomainError('RESTRICTED_READ_ONLY', 'Cannot reorder Quick Access while organisation is read-only');
    }
    await this.db.withTransaction(async (tx) => {
      for (let i = 0; i < pinIds.length; i += 1) {
        await tx.query(
          `UPDATE user_pins SET sort_order = $1
            WHERE id = $2 AND org_id = $3 AND owner_account_id = $4`,
          [i, pinIds[i], actor.orgId, actor.accountId]
        );
      }
    });
    return { reordered: true };
  }

  async removePin(auth: AuthenticatedRequestContext, pinId: string) {
    const actor = this.assertActiveMember(auth);
    if (actor.orgLifecycle === 'restricted') {
      throw new DomainError('RESTRICTED_READ_ONLY', 'Cannot unpin items while organisation is read-only');
    }
    await this.db.query(
      `DELETE FROM user_pins WHERE id = $1 AND org_id = $2 AND owner_account_id = $3`,
      [pinId, actor.orgId, actor.accountId]
    );
    return { removedPinId: pinId };
  }

  async updatePlacementProgress(
    auth: AuthenticatedRequestContext,
    boardId: string,
    placementId: string,
    body: { value?: string }
  ) {
    const actor = this.assertActiveMember(auth);
    if (actor.orgLifecycle === 'restricted') {
      throw new DomainError('RESTRICTED_READ_ONLY', 'Cannot update source Progress while organisation is read-only');
    }
    const nextValue = typeof body?.value === 'string' ? body.value.trim() : '';
    if (!nextValue) {
      throw new DomainError('VALIDATION_ERROR', 'A valid Progress or Task status value is required');
    }

    const placementRes = await this.db.query<{
      id: string;
      board_id: string;
      target_kind: string;
      target_id: string;
      project_id: string | null;
    }>(
      `SELECT bp.id, bp.board_id, bp.target_kind, bp.target_id, bp.project_id
         FROM board_placements bp
         JOIN private_boards pb ON pb.id = bp.board_id
        WHERE bp.id = $1 AND bp.board_id = $2
          AND pb.org_id = $3 AND pb.owner_account_id = $4 AND pb.lifecycle = 'active'`,
      [placementId, boardId, actor.orgId, actor.accountId]
    );
    const placement = placementRes.rows[0];
    if (!placement) {
      throw new DomainError('NOT_FOUND', 'Board placement not found');
    }
    if (!isEligibleProgressTargetKind(placement.target_kind)) {
      throw new DomainError(
        'VALIDATION_ERROR',
        'Direct Progress editing is only permitted for eligible Work Space files and Tasks'
      );
    }

    if (placement.target_kind === 'work_space_file') {
      if (!(BOARD_WORK_SPACE_PROGRESS_VALUES as readonly string[]).includes(nextValue)) {
        throw new DomainError('VALIDATION_ERROR', `Invalid Work Space Progress value: ${nextValue}`);
      }
      if (!placement.project_id) {
        throw new DomainError('FORBIDDEN', 'Source Project context could not be established');
      }
      const access = await this.policy.resolveEffectiveProjectAccess(
        null,
        auth,
        placement.project_id
      );
      if (
        access.projectLifecycle !== 'active' ||
        (access.effective.level !== 'edit' && access.effective.level !== 'full')
      ) {
        throw new DomainError('FORBIDDEN', 'Edit or Full Access on the active source Project is required to update Progress');
      }
      // Update authoritative Work Space metadata without touching physical file bytes or Board updated_at
      await this.db.query(
        `UPDATE source_inclusions
            SET progress = $1, updated_at = NOW(), row_revision = row_revision + 1
          WHERE id = $2 AND org_id = $3 AND project_id = $4 AND section_scope = 'work_space'`,
        [nextValue, placement.target_id, actor.orgId, placement.project_id]
      );
      return {
        placementId: placement.id,
        targetKind: placement.target_kind,
        targetId: placement.target_id,
        projectId: placement.project_id,
        progress: nextValue
      };
    }

    // target_kind === 'task'
    if (!(BOARD_TASK_STATUS_VALUES as readonly string[]).includes(nextValue)) {
      throw new DomainError('VALIDATION_ERROR', `Invalid Task status value: ${nextValue}`);
    }
    const taskRes = await this.db.query<{
      id: string;
      project_id: string | null;
      created_by_account_id: string;
      lifecycle: string;
    }>(
      `SELECT id, project_id, created_by_account_id, lifecycle
         FROM tasks
        WHERE id = $1 AND org_id = $2`,
      [placement.target_id, actor.orgId]
    );
    const task = taskRes.rows[0];
    if (!task || task.lifecycle !== 'active') {
      throw new DomainError('NOT_FOUND', 'Active source Task not found');
    }
    if (task.project_id) {
      const access = await this.policy.resolveEffectiveProjectAccess(
        null,
        auth,
        task.project_id
      );
      if (
        access.projectLifecycle !== 'active' ||
        (access.effective.level !== 'edit' && access.effective.level !== 'full')
      ) {
        throw new DomainError('FORBIDDEN', 'Edit or Full Access on the active source Project is required to update Task status');
      }
    } else if (task.created_by_account_id !== actor.accountId) {
      throw new DomainError('FORBIDDEN', 'Only the Task owner may update this personal Task');
    }
    // Update authoritative Task status without touching Board updated_at
    await this.db.query(
      `UPDATE tasks
          SET status = $1, updated_at = NOW(), row_revision = row_revision + 1
        WHERE id = $2 AND org_id = $3`,
      [nextValue, task.id, actor.orgId]
    );
    return {
      placementId: placement.id,
      targetKind: placement.target_kind,
      targetId: task.id,
      projectId: task.project_id,
      progress: nextValue
    };
  }

  async removePinByTarget(auth: AuthenticatedRequestContext, targetKind: string, targetId: string) {
    const actor = this.assertActiveMember(auth);
    if (actor.orgLifecycle === 'restricted') {
      throw new DomainError('RESTRICTED_READ_ONLY', 'Cannot unpin items while organisation is read-only');
    }
    await this.db.query(
      `DELETE FROM user_pins
        WHERE org_id = $1 AND owner_account_id = $2 AND target_id = $3
          AND (target_kind = $4 OR target_kind = 'source_inclusion')`,
      [actor.orgId, actor.accountId, targetId, targetKind]
    );
    return { removedTargetId: targetId };
  }
}

@Controller('v1/boards')
@UseGuards(AuthContextGuard)
export class BoardsController {
  constructor(private readonly service: BoardsPinsService) {}

  @Get()
  list(@CurrentAuth() auth: AuthenticatedRequestContext) {
    return this.service.listBoards(auth);
  }

  @Get('trash')
  listTrashed(@CurrentAuth() auth: AuthenticatedRequestContext) {
    return this.service.listTrashedBoards(auth);
  }

  @Get('picker-browse')
  pickerBrowse(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Query('category') category?: string,
    @Query('q') q?: string
  ) {
    return this.service.browsePickerItems(auth, { category, q });
  }

  @Post('reorder')
  reorder(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Body() body: { boardIds: string[] }
  ) {
    return this.service.reorderBoards(auth, Array.isArray(body?.boardIds) ? body.boardIds : []);
  }

  @Post(':boardId/sections/reorder')
  reorderSections(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Param('boardId') boardId: string,
    @Body() body: { sectionIds: string[] }
  ) {
    return this.service.reorderSections(
      auth,
      boardId,
      Array.isArray(body?.sectionIds) ? body.sectionIds : []
    );
  }

  @Post(':boardId/restore-section')
  restoreSection(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Param('boardId') boardId: string,
    @Body()
    body: {
      name: string;
      sortOrder: number;
      isCollapsed: boolean;
      placements: Array<{
        targetKind: string;
        targetId: string;
        projectId?: string | null;
        labelSnapshot: string;
        sortOrder: number;
      }>;
    }
  ) {
    return this.service.restoreSectionWithPlacements(auth, boardId, body);
  }

  @Post()
  create(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Body(new ZodValidationPipe(CreatePersonalBoardRequestSchema)) body: CreatePersonalBoardRequest
  ) {
    return this.service.createBoard(auth, body);
  }

  @Get(':boardId')
  get(@CurrentAuth() auth: AuthenticatedRequestContext, @Param('boardId') boardId: string) {
    return this.service.getBoardDetails(auth, boardId);
  }

  @Patch(':boardId')
  update(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Param('boardId') boardId: string,
    @Body(new ZodValidationPipe(UpdatePersonalBoardRequestSchema)) body: UpdatePersonalBoardRequest
  ) {
    return this.service.updateBoard(auth, boardId, body);
  }

  @Post(':boardId/duplicate')
  duplicate(@CurrentAuth() auth: AuthenticatedRequestContext, @Param('boardId') boardId: string) {
    return this.service.duplicateBoard(auth, boardId);
  }

  @Delete(':boardId')
  trash(@CurrentAuth() auth: AuthenticatedRequestContext, @Param('boardId') boardId: string) {
    return this.service.trashBoard(auth, boardId);
  }

  @Post(':boardId/restore')
  restore(@CurrentAuth() auth: AuthenticatedRequestContext, @Param('boardId') boardId: string) {
    return this.service.restoreBoard(auth, boardId);
  }

  @Post(':boardId/sections')
  createSection(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Param('boardId') boardId: string,
    @Body(new ZodValidationPipe(CreateBoardSectionRequestSchema)) body: CreateBoardSectionRequest
  ) {
    return this.service.createSection(auth, boardId, body);
  }

  @Patch(':boardId/sections/:sectionId')
  updateSection(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Param('boardId') boardId: string,
    @Param('sectionId') sectionId: string,
    @Body(new ZodValidationPipe(UpdateBoardSectionRequestSchema)) body: UpdateBoardSectionRequest
  ) {
    return this.service.updateSection(auth, boardId, sectionId, body);
  }

  @Delete(':boardId/sections/:sectionId')
  removeSection(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Param('boardId') boardId: string,
    @Param('sectionId') sectionId: string
  ) {
    return this.service.removeSection(auth, boardId, sectionId);
  }

  @Post(':boardId/placements')
  addPlacement(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Param('boardId') boardId: string,
    @Body(new ZodValidationPipe(AddBoardPlacementRequestSchema)) body: AddBoardPlacementRequest
  ) {
    return this.service.addPlacement(auth, boardId, body);
  }

  @Patch(':boardId/placements/:placementId/move')
  movePlacement(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Param('boardId') boardId: string,
    @Param('placementId') placementId: string,
    @Body(new ZodValidationPipe(MoveBoardPlacementRequestSchema)) body: MoveBoardPlacementRequest
  ) {
    return this.service.movePlacement(auth, boardId, placementId, body);
  }

  @Patch(':boardId/placements/:placementId/progress')
  updatePlacementProgress(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Param('boardId') boardId: string,
    @Param('placementId') placementId: string,
    @Body() body: { value?: string }
  ) {
    return this.service.updatePlacementProgress(auth, boardId, placementId, body);
  }

  @Delete(':boardId/placements/:placementId')
  removePlacement(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Param('boardId') boardId: string,
    @Param('placementId') placementId: string
  ) {
    return this.service.removePlacement(auth, boardId, placementId);
  }
}

@Controller('v1/pins')
@UseGuards(AuthContextGuard)
export class PinsController {
  constructor(private readonly service: BoardsPinsService) {}

  @Get()
  list(@CurrentAuth() auth: AuthenticatedRequestContext) {
    return this.service.listPins(auth);
  }

  @Post()
  create(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Body(new ZodValidationPipe(CreatePersonalPinRequestSchema)) body: CreatePersonalPinRequest
  ) {
    return this.service.createPin(auth, body);
  }

  @Post('reorder')
  reorder(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Body(new ZodValidationPipe(ReorderPersonalPinsRequestSchema)) body: ReorderPersonalPinsRequest
  ) {
    return this.service.reorderPins(auth, body.pinIds);
  }

  @Delete('by-target/:targetKind/:targetId')
  removeByTarget(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Param('targetKind') targetKind: string,
    @Param('targetId') targetId: string
  ) {
    return this.service.removePinByTarget(auth, targetKind, targetId);
  }

  @Delete(':pinId')
  remove(@CurrentAuth() auth: AuthenticatedRequestContext, @Param('pinId') pinId: string) {
    return this.service.removePin(auth, pinId);
  }
}

@Module({
  imports: [PolicyModule, TasksModule, MeetingsModule],
  controllers: [BoardsController, PinsController, VisualBoardsController],
  providers: [BoardsPinsService, VisualBoardsService],
  exports: [BoardsPinsService, VisualBoardsService]
})
export class BoardsPinsModule {}
