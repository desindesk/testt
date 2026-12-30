import { isClosedFile, openFiles } from '../../common/files/open-files';
import { groupBy } from '../../common/group-by';
import crypto from 'node:crypto';
import {
  Body,
  Controller,
  Delete,
  Get,
  Injectable,
  Param,
  Patch,
  Post,
  Query,
  UseGuards
} from '@nestjs/common';
import {
  BatchUpdateCanvasItemsRequest,
  BatchUpdateCanvasItemsRequestSchema,
  CreateBoardCommentRequest,
  CreateBoardCommentRequestSchema,
  CreateBoardConnectorRequest,
  CreateBoardConnectorRequestSchema,
  CreateCanvasItemRequest,
  CreateCanvasItemRequestSchema,
  InstantiateBoardTemplateRequest,
  InstantiateBoardTemplateRequestSchema,
  SaveBoardAsTemplateRequest,
  SaveBoardAsTemplateRequestSchema,
  ToggleBoardCommentReactionRequest,
  ToggleBoardCommentReactionRequestSchema,
  UpdateBoardConnectorRequest,
  UpdateBoardConnectorRequestSchema,
  UpdateCanvasItemRequest,
  UpdateCanvasItemRequestSchema,
  UpsertBoardShareRequest,
  UpsertBoardShareRequestSchema
} from '@cwos/api-contracts';
import {
  BUILT_IN_BOARD_TEMPLATES,
  BoardBackgroundStyle,
  BoardBreadcrumbItem,
  BoardCanvasItem,
  BoardCanvasItemKind,
  BOARD_WORK_SPACE_PROGRESS_VALUES,
  BoardConnectorItem,
  BoardRecordProgress,
  BoardShareAccessLevel,
  BoardTemplateDefinition,
  ConnectorCurveType,
  ConnectorHeadStyle,
  ConnectorLineStyle,
  DomainError,
  VisualBoardMeta,
  VisualBoardWorkspacePayload,
  wouldCreateBoardCycle
} from '@cwos/domain';
import {
  AuthContextGuard,
  AuthenticatedRequestContext,
  CurrentAuth
} from '../../common/auth/auth-context.guard';
import { DatabaseService } from '../../common/database/database.service';
import { ZodValidationPipe } from '../../common/validation/zod-validation.pipe';
import { PolicyService } from '../policy/policy.module';
import { NotifyService } from '../notifications/notify.module';
import { TaskCoreService } from '../tasks/task-core.service';

/** In the small picture of a Board these are plain boxes. What they point to may be closed to someone the Board is shared with. */
const POINTS_ELSEWHERE = new Set<BoardCanvasItemKind>(['cwos_record', 'file_ref', 'folder_ref', 'nested_board']);

@Injectable()
export class VisualBoardsService {
  constructor(
    private readonly db: DatabaseService,
    private readonly policy: PolicyService,
    private readonly tasks: TaskCoreService,
    private readonly notify: NotifyService
  ) {}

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

  private async resolveBoardAccess(
    auth: AuthenticatedRequestContext,
    boardId: string
  ): Promise<{
    actor: ReturnType<VisualBoardsService['assertActiveMember']>;
    boardRow: {
      id: string;
      org_id: string;
      owner_account_id: string;
      name: string;
      description: string;
      parent_board_id: string | null;
      project_id: string | null;
      icon: string;
      cover_color: string;
      background_style: BoardBackgroundStyle;
      sharing_mode: 'private' | 'shared';
      sort_order: number;
      row_revision: string;
      lifecycle: 'active' | 'trashed';
      migrated_to_canvas: boolean;
      updated_at: string;
    };
    accessLevel: 'owner' | BoardShareAccessLevel;
  }> {
    const actor = this.assertActiveMember(auth);
    const bRes = await this.db.query<{
      id: string;
      org_id: string;
      owner_account_id: string;
      name: string;
      description: string;
      parent_board_id: string | null;
      project_id: string | null;
      icon: string;
      cover_color: string;
      background_style: BoardBackgroundStyle;
      sharing_mode: 'private' | 'shared';
      sort_order: number;
      row_revision: string;
      lifecycle: 'active' | 'trashed';
      migrated_to_canvas: boolean;
      updated_at: string;
    }>(
      `SELECT id, org_id, owner_account_id, name, description, parent_board_id, project_id,
              icon, cover_color, background_style, sharing_mode, sort_order,
              row_revision::text, lifecycle, migrated_to_canvas, updated_at::text
         FROM private_boards
        WHERE id = $1 AND org_id = $2`,
      [boardId, actor.orgId]
    );
    const boardRow = bRes.rows[0];
    if (!boardRow) throw new DomainError('NOT_FOUND', 'Board not found');

    if (boardRow.owner_account_id === actor.accountId) {
      return { actor, boardRow, accessLevel: 'owner' };
    }

    const shareRes = await this.db.query<{ access_level: BoardShareAccessLevel }>(
      `SELECT access_level FROM board_shares
        WHERE board_id = $1 AND org_id = $2 AND shared_with_account_id = $3`,
      [boardId, actor.orgId, actor.accountId]
    );
    const share = shareRes.rows[0];
    if (!share) {
      throw new DomainError('FORBIDDEN', 'This Board is private');
    }
    return { actor, boardRow, accessLevel: share.access_level };
  }

  /** The name of a Board this person may open. Refused otherwise. */
  async nameForReader(auth: AuthenticatedRequestContext, boardId: string): Promise<string | null> {
    const { boardRow } = await this.resolveBoardAccess(auth, boardId);
    return boardRow.lifecycle === 'active' ? boardRow.name : null;
  }

  private assertCanEdit(
    actor: ReturnType<VisualBoardsService['assertActiveMember']>,
    accessLevel: 'owner' | BoardShareAccessLevel
  ) {
    if (actor.orgLifecycle === 'restricted') {
      throw new DomainError('RESTRICTED_READ_ONLY', 'Board editing is disabled while organisation is read-only');
    }
    if (accessLevel !== 'owner' && accessLevel !== 'edit') {
      throw new DomainError('FORBIDDEN', 'You do not have edit access to this Board');
    }
  }

  private async isSourceCurrentlyAccessible(
    auth: AuthenticatedRequestContext,
    orgId: string,
    targetKind: string | null,
    targetId: string | null,
    projectId: string | null
  ): Promise<{ accessible: boolean; liveLabel?: string }> {
    if (!targetKind || !targetId) return { accessible: true };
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
          return { accessible: true, liveLabel: pRes.rows[0].name };
        }
      } catch {
        return { accessible: false };
      }
    }
    if (!effectiveProjectId && ['source_inclusion', 'work_space_file', 'work_space_folder'].includes(targetKind)) {
      // A Workspace file on a shared Board opens, and shows its name, for its owner only.
      const file = (await this.db.query<{ section_scope: string; owner_account_id: string }>(
        `SELECT si.section_scope, sc.owner_account_id FROM source_inclusions si JOIN storage_connections sc ON sc.id = si.connection_id WHERE si.id = $1 AND si.org_id = $2`, [targetId, orgId])).rows[0];
      if (file?.section_scope === 'personal_workspace' && file.owner_account_id !== auth.accountId) return { accessible: false };
    }
    if (/^[0-9a-f-]{36}$/i.test(targetId) && (await this.db.query<{ closed: boolean }>(`SELECT ${isClosedFile(auth, '$1::uuid')} AS closed`, [targetId])).rows[0]?.closed) return { accessible: false };
    return { accessible: true };
  }

  /** Progress of the files and status of the Tasks on a Board, as this reader may see them. A record they cannot open is left out. */
  private async progressOfRecords(auth: AuthenticatedRequestContext, orgId: string, records: ReadonlyArray<{ kind: string | null | undefined; id: string | null | undefined }>): Promise<Map<string, BoardRecordProgress>> {
    const idsOf = (kind: string) => [...new Set(records.flatMap((one) => (one.kind === kind && one.id ? [one.id] : [])))];
    const found = new Map<string, BoardRecordProgress>();
    for (const task of await this.tasks.listVisibleByIds(auth, idsOf('task'))) {
      found.set(task.id, { value: task.status, options: task.permissions.canProgressStatus ? [...new Set([task.status, ...task.permissions.allowedStatuses])] : [], rowRevision: task.rowRevision, fieldRevisions: task.fieldRevisions });
    }
    const fileIds = idsOf('work_space_file');
    if (!fileIds.length) return found;
    const files = await this.db.query<{ id: string; project_id: string | null; section_scope: string; owner_account_id: string; progress: string | null; row_revision: string | null; field_revisions: Record<string, number> | null }>(
      `SELECT si.id, si.project_id, si.section_scope, sc.owner_account_id, sfc.progress, sfc.row_revision::text, sfc.field_revisions
         FROM ${openFiles(auth)} si JOIN storage_connections sc ON sc.id = si.connection_id LEFT JOIN section_file_contexts sfc ON sfc.inclusion_id = si.id
        WHERE si.org_id = $1 AND si.id = ANY($2::uuid[]) AND si.section_scope IN ('work_space', 'personal_workspace') AND NOT si.is_directory AND si.disconnected_at IS NULL AND sc.disconnected_at IS NULL`,
      [orgId, fileIds]
    );
    const active = auth.activeMembership!.orgLifecycle === 'active';
    const access = new Map<string, 'none' | 'view' | 'edit'>();
    for (const projectId of new Set(files.rows.flatMap((file) => (file.project_id ? [file.project_id] : [])))) {
      const { effective, projectLifecycle } = await this.policy.resolveEffectiveProjectAccess(null, auth, projectId);
      access.set(projectId, effective.level === 'none' || projectLifecycle === 'trashed' ? 'none' : active && projectLifecycle === 'active' && effective.level !== 'view' ? 'edit' : 'view');
    }
    for (const file of files.rows) {
      const level = file.project_id ? access.get(file.project_id)! : file.section_scope === 'personal_workspace' && file.owner_account_id === auth.accountId ? (active ? 'edit' : 'view') : 'none';
      if (level === 'none') continue;
      found.set(file.id, {
        value: file.progress, options: level === 'edit' ? [...BOARD_WORK_SPACE_PROGRESS_VALUES] : [], rowRevision: Number(file.row_revision ?? '1'),
        fieldRevisions: file.field_revisions ?? { description: 1, stage: 1, progress: 1, referenceNumber: 1 }
      });
    }
    return found;
  }

  /**
   * Automatically migrates legacy Phase 16 Sections & Placements into freeform canvas Columns & CWOS Record cards
   * while preserving all legacy rows untouched for reversibility and backward compatibility.
   */
  private async ensureMigratedToCanvas(
    orgId: string,
    ownerAccountId: string,
    boardId: string,
    alreadyMigrated: boolean
  ) {
    if (alreadyMigrated) return;
    const [secRes, placeRes, existingCanvas] = await Promise.all([
      this.db.query<{ id: string; name: string; sort_order: number; is_collapsed: boolean }>(
        `SELECT id, name, sort_order, is_collapsed
           FROM board_sections WHERE board_id = $1 ORDER BY sort_order ASC`,
        [boardId]
      ),
      this.db.query<{
        id: string;
        section_id: string | null;
        target_kind: string;
        target_id: string;
        project_id: string | null;
        label_snapshot: string;
        sort_order: number;
      }>(
        `SELECT id, section_id, target_kind, target_id, project_id, label_snapshot, sort_order
           FROM board_placements WHERE board_id = $1 ORDER BY sort_order ASC`,
        [boardId]
      ),
      this.db.query<{ cnt: string }>(
        `SELECT count(*)::text AS cnt FROM board_canvas_items WHERE board_id = $1`,
        [boardId]
      )
    ]);

    await this.db.withTransaction(async (tx) => {
      if (Number(existingCanvas.rows[0]?.cnt ?? '0') === 0 && (secRes.rows.length > 0 || placeRes.rows.length > 0)) {
        const sectionToColumnId = new Map<string, string>();
        let z = 1;

        for (let i = 0; i < secRes.rows.length; i += 1) {
          const sec = secRes.rows[i]!;
          const colId = crypto.randomUUID();
          sectionToColumnId.set(sec.id, colId);
          await tx.query(
            `INSERT INTO board_canvas_items (
               id, org_id, board_id, created_by_account_id, kind, x, y, width, z_index, payload
             ) VALUES ($1, $2, $3, $4, 'column', $5, 60, 290, $6, $7::jsonb)`,
            [
              colId,
              orgId,
              boardId,
              ownerAccountId,
              60 + i * 330,
              z++,
              JSON.stringify({ title: sec.name, color: '#F7F8FA', collapsed: sec.is_collapsed })
            ]
          );
        }

        let unsectionedIdx = 0;
        for (const pl of placeRes.rows) {
          const colId = pl.section_id ? sectionToColumnId.get(pl.section_id) ?? null : null;
          const x = colId ? 0 : 60 + (unsectionedIdx % 3) * 290;
          const y = colId ? 0 : (secRes.rows.length > 0 ? 440 : 60) + Math.floor(unsectionedIdx / 3) * 140;
          if (!colId) unsectionedIdx += 1;

          await tx.query(
            `INSERT INTO board_canvas_items (
               id, org_id, board_id, created_by_account_id, kind, x, y, width, z_index,
               parent_column_id, column_sort_order, source_target_kind, source_target_id, source_project_id, payload
             ) VALUES ($1, $2, $3, $4, 'cwos_record', $5, $6, 260, $7, $8, $9, $10, $11, $12, $13::jsonb)`,
            [
              crypto.randomUUID(),
              orgId,
              boardId,
              ownerAccountId,
              x,
              y,
              z++,
              colId,
              pl.sort_order,
              pl.target_kind,
              pl.target_id,
              pl.project_id,
              JSON.stringify({ label: pl.label_snapshot, targetKind: pl.target_kind })
            ]
          );
        }
      }
      await tx.query(`UPDATE private_boards SET migrated_to_canvas = true WHERE id = $1`, [boardId]);
    });
  }

  async listVisualBoards(auth: AuthenticatedRequestContext): Promise<{ boards: VisualBoardMeta[] }> {
    const actor = this.assertActiveMember(auth);
    const res = await this.db.query<{
      id: string;
      owner_account_id: string;
      name: string;
      description: string;
      parent_board_id: string | null;
      project_id: string | null;
      icon: string;
      cover_color: string;
      background_style: BoardBackgroundStyle;
      sharing_mode: 'private' | 'shared';
      sort_order: number;
      row_revision: string;
      lifecycle: 'active' | 'trashed';
      updated_at: string;
      shared_level: BoardShareAccessLevel | null;
      owner_name: string | null;
      item_count: string;
    }>(
      `SELECT b.id, b.owner_account_id, b.name, b.description, b.parent_board_id, b.project_id,
              b.icon, b.cover_color, b.background_style, b.sharing_mode, b.sort_order,
              b.row_revision::text, b.lifecycle, b.updated_at::text,
              bs.access_level AS shared_level, NULLIF(btrim(o.display_name), '') AS owner_name,
              (SELECT count(*)::text FROM board_canvas_items ci WHERE ci.board_id = b.id) AS item_count
         FROM private_boards b
         JOIN accounts o ON o.id = b.owner_account_id
         LEFT JOIN board_shares bs
           ON bs.board_id = b.id AND bs.org_id = b.org_id AND bs.shared_with_account_id = $2
        WHERE b.org_id = $1
          AND b.lifecycle = 'active'
          AND (b.owner_account_id = $2 OR bs.id IS NOT NULL)
        ORDER BY b.sort_order ASC, b.updated_at DESC`,
      [actor.orgId, actor.accountId]
    );
    const shapes = await this.db.query<{ board_id: string; kind: BoardCanvasItemKind; x: number; y: number; width: number; height: number | null; color: string | null }>(
      `SELECT board_id, kind, x::float8, y::float8, width::float8, height::float8, color
         FROM (SELECT board_id, kind, x, y, width, height, z_index,
                      COALESCE(payload->>'color', payload->>'hex', payload->>'fillColor') AS color,
                      row_number() OVER (PARTITION BY board_id ORDER BY z_index) AS n
                 FROM board_canvas_items
                WHERE board_id = ANY($1::uuid[]) AND parent_column_id IS NULL AND NOT in_unsorted AND kind <> 'comment_pin') first_items
        WHERE n <= 30
        ORDER BY board_id, z_index`,
      [res.rows.map((r) => r.id)]
    );
    const preview = groupBy(shapes.rows, (row) => row.board_id);

    return {
      boards: res.rows.map((r) => ({
        preview: (preview.get(r.id) ?? []).map(({ kind, x, y, width, height, color }) => (POINTS_ELSEWHERE.has(kind) ? { kind: 'shape' as const, x, y, width, height: height ?? 120, color: null } : { kind, x, y, width, height: height ?? 120, color: color && /^#[0-9a-f]{3,8}$/i.test(color) ? color : null })),
        id: r.id,
        name: r.name,
        description: r.description,
        parentBoardId: r.parent_board_id,
        projectId: r.project_id,
        icon: r.icon,
        coverColor: r.cover_color,
        backgroundStyle: r.background_style,
        sharingMode: r.sharing_mode,
        accessLevel: r.owner_account_id === actor.accountId ? 'owner' : (r.shared_level ?? 'view'),
        sharedBy: r.owner_account_id === actor.accountId ? null : r.owner_name,
        sortOrder: r.sort_order,
        rowRevision: Number(r.row_revision),
        lifecycle: r.lifecycle,
        updatedAt: r.updated_at,
        itemCount: Number(r.item_count)
      }))
    };
  }

  async getBoardWorkspace(
    auth: AuthenticatedRequestContext,
    boardId: string
  ): Promise<VisualBoardWorkspacePayload> {
    const { actor, boardRow, accessLevel } = await this.resolveBoardAccess(auth, boardId);
    await this.ensureMigratedToCanvas(
      actor.orgId,
      boardRow.owner_account_id,
      boardRow.id,
      boardRow.migrated_to_canvas
    );

    // Build breadcrumbs walking parent_board_id safely
    const breadcrumbs: BoardBreadcrumbItem[] = [];
    const visited = new Set<string>();
    let curId: string | null = boardRow.id;
    while (curId && !visited.has(curId) && breadcrumbs.length < 16) {
      visited.add(curId);
      const bRes: { rows: Array<{ id: string; name: string; parent_board_id: string | null }> } =
        await this.db.query<{ id: string; name: string; parent_board_id: string | null }>(
          `SELECT id, name, parent_board_id FROM private_boards WHERE id = $1 AND org_id = $2`,
          [curId, actor.orgId]
        );
      const row = bRes.rows[0];
      if (!row) break;
      breadcrumbs.unshift({ id: row.id, name: row.name });
      curId = row.parent_board_id;
    }

    const [itemsRes, connRes, shareRes, commentRes] = await Promise.all([
      this.db.query<{
        id: string;
        board_id: string;
        kind: BoardCanvasItemKind;
        x: number;
        y: number;
        width: number;
        height: number | null;
        z_index: number;
        rotation: number;
        locked: boolean;
        group_id: string | null;
        parent_column_id: string | null;
        column_sort_order: number;
        in_unsorted: boolean;
        synced_note_group_id: string | null;
        linked_board_id: string | null;
        source_target_kind: string | null;
        source_target_id: string | null;
        source_project_id: string | null;
        payload: Record<string, unknown>;
        row_revision: string;
        updated_at: string;
      }>(
        `SELECT id, board_id, kind, x, y, width, height, z_index, rotation, locked,
                group_id, parent_column_id, column_sort_order, in_unsorted,
                synced_note_group_id, linked_board_id,
                source_target_kind, source_target_id, source_project_id,
                payload, row_revision::text, updated_at::text
           FROM board_canvas_items
          WHERE board_id = $1 AND org_id = $2
          ORDER BY z_index ASC, column_sort_order ASC, created_at ASC`,
        [boardId, actor.orgId]
      ),
      this.db.query<{
        id: string;
        board_id: string;
        source_item_id: string | null;
        target_item_id: string | null;
        source_anchor: string;
        target_anchor: string;
        x1: number;
        y1: number;
        x2: number;
        y2: number;
        curve_type: ConnectorCurveType;
        stroke_color: string;
        stroke_width: number;
        line_style: ConnectorLineStyle;
        start_head: ConnectorHeadStyle;
        end_head: ConnectorHeadStyle;
        label: string;
      }>(
        `SELECT id, board_id, source_item_id, target_item_id, source_anchor, target_anchor,
                x1, y1, x2, y2, curve_type, stroke_color, stroke_width, line_style,
                start_head, end_head, label
           FROM board_connectors WHERE board_id = $1 AND org_id = $2 ORDER BY created_at ASC`,
        [boardId, actor.orgId]
      ),
      this.db.query<{
        id: string;
        board_id: string;
        shared_with_account_id: string;
        canonical_email: string;
        display_name: string | null;
        access_level: BoardShareAccessLevel;
        created_at: string;
      }>(
        `SELECT bs.id, bs.board_id, bs.shared_with_account_id, a.canonical_email, a.display_name,
                bs.access_level, bs.created_at::text
           FROM board_shares bs
           JOIN accounts a ON a.id = bs.shared_with_account_id
          WHERE bs.board_id = $1 AND bs.org_id = $2
          ORDER BY bs.created_at ASC`,
        [boardId, actor.orgId]
      ),
      this.db.query<{
        id: string;
        board_id: string;
        item_id: string | null;
        parent_comment_id: string | null;
        author_account_id: string;
        display_name: string | null;
        canonical_email: string;
        body: string;
        reactions: Record<string, string[]>;
        resolved: boolean;
        created_at: string;
      }>(
        `SELECT c.id, c.board_id, c.item_id, c.parent_comment_id, c.author_account_id,
                a.display_name, a.canonical_email, c.body, c.reactions, c.resolved, c.created_at::text
           FROM board_comments c
           JOIN accounts a ON a.id = c.author_account_id
          WHERE c.board_id = $1 AND c.org_id = $2
          ORDER BY c.created_at ASC`,
        [boardId, actor.orgId]
      )
    ]);

    // Revalidate source access for CWOS record / file / folder cards independently of Board access!
    const progress = await this.progressOfRecords(auth, actor.orgId, itemsRes.rows.map((row) => ({ kind: row.source_target_kind, id: row.source_target_id })));
    const items: BoardCanvasItem[] = [];
    for (const row of itemsRes.rows) {
      let sourceStatus: 'active' | 'unavailable' = 'active';
      let payload = { ...(row.payload ?? {}) };
      if (row.source_target_kind && row.source_target_id) {
        const access = await this.isSourceCurrentlyAccessible(
          auth,
          actor.orgId,
          row.source_target_kind,
          row.source_target_id,
          row.source_project_id
        );
        if (!access.accessible) {
          sourceStatus = 'unavailable';
          payload = { label: 'Unavailable item', redacted: true };
        } else if (access.liveLabel) {
          payload.label = access.liveLabel;
        }
      }
      // Refresh nested board / board shortcut live title
      if ((row.kind === 'nested_board' || row.kind === 'board_shortcut') && row.linked_board_id) {
        const lbRes = await this.db.query<{ name: string; icon: string; cover_color: string; lifecycle: string }>(
          `SELECT name, icon, cover_color, lifecycle FROM private_boards WHERE id = $1 AND org_id = $2`,
          [row.linked_board_id, actor.orgId]
        );
        const lb = lbRes.rows[0];
        if (!lb || lb.lifecycle === 'trashed') {
          sourceStatus = 'unavailable';
          payload = { title: 'Unavailable board', redacted: true };
        } else {
          payload.title = lb.name;
          payload.icon = lb.icon;
          payload.coverColor = lb.cover_color;
        }
      }
      items.push({
        id: row.id,
        boardId: row.board_id,
        kind: row.kind,
        x: row.x,
        y: row.y,
        width: row.width,
        height: row.height,
        zIndex: row.z_index,
        rotation: row.rotation,
        locked: row.locked,
        groupId: row.group_id,
        parentColumnId: row.parent_column_id,
        columnSortOrder: row.column_sort_order,
        inUnsorted: row.in_unsorted,
        syncedNoteGroupId: row.synced_note_group_id,
        linkedBoardId: row.linked_board_id,
        sourceTargetKind: row.source_target_kind,
        sourceTargetId: row.source_target_id,
        sourceProjectId: row.source_project_id,
        sourceStatus,
        ...(sourceStatus === 'active' && row.source_target_id && progress.has(row.source_target_id) ? { recordProgress: progress.get(row.source_target_id) } : {}),
        payload,
        rowRevision: Number(row.row_revision),
        updatedAt: row.updated_at
      });
    }

    return {
      board: {
        id: boardRow.id,
        name: boardRow.name,
        description: boardRow.description,
        parentBoardId: boardRow.parent_board_id,
        projectId: boardRow.project_id,
        icon: boardRow.icon,
        coverColor: boardRow.cover_color,
        backgroundStyle: boardRow.background_style,
        sharingMode: boardRow.sharing_mode,
        accessLevel,
        sortOrder: boardRow.sort_order,
        rowRevision: Number(boardRow.row_revision),
        lifecycle: boardRow.lifecycle,
        updatedAt: boardRow.updated_at,
        itemCount: items.length
      },
      breadcrumbs,
      items,
      connectors: connRes.rows.map((c) => ({
        id: c.id,
        boardId: c.board_id,
        sourceItemId: c.source_item_id,
        targetItemId: c.target_item_id,
        sourceAnchor: c.source_anchor,
        targetAnchor: c.target_anchor,
        x1: c.x1,
        y1: c.y1,
        x2: c.x2,
        y2: c.y2,
        curveType: c.curve_type,
        strokeColor: c.stroke_color,
        strokeWidth: c.stroke_width,
        lineStyle: c.line_style,
        startHead: c.start_head,
        endHead: c.end_head,
        label: c.label
      })),
      shares: shareRes.rows.map((s) => ({
        id: s.id,
        boardId: s.board_id,
        accountId: s.shared_with_account_id,
        email: s.canonical_email,
        displayName: s.display_name?.trim() || s.canonical_email,
        accessLevel: s.access_level,
        createdAt: s.created_at
      })),
      comments: commentRes.rows.map((c) => ({
        id: c.id,
        boardId: c.board_id,
        itemId: c.item_id,
        parentCommentId: c.parent_comment_id,
        authorAccountId: c.author_account_id,
        authorName: c.display_name?.trim() || c.canonical_email,
        body: c.body,
        reactions: c.reactions ?? {},
        resolved: c.resolved,
        createdAt: c.created_at
      }))
    };
  }

  async updateBoardMeta(
    auth: AuthenticatedRequestContext,
    boardId: string,
    patch: {
      name?: string;
      description?: string;
      icon?: string;
      coverColor?: string;
      backgroundStyle?: BoardBackgroundStyle;
      parentBoardId?: string | null;
      projectId?: string | null;
    }
  ) {
    const { actor, boardRow, accessLevel } = await this.resolveBoardAccess(auth, boardId);
    this.assertCanEdit(actor, accessLevel);

    if (patch.parentBoardId !== undefined && patch.parentBoardId !== null) {
      const allBoards = await this.db.query<{ id: string; parent_board_id: string | null }>(
        `SELECT id, parent_board_id FROM private_boards WHERE org_id = $1`,
        [actor.orgId]
      );
      const map = new Map(allBoards.rows.map((b) => [b.id, b.parent_board_id]));
      if (wouldCreateBoardCycle(boardId, patch.parentBoardId, map)) {
        throw new DomainError('CONFLICT', 'Cannot nest a Board inside itself or one of its descendants');
      }
    }

    await this.db.query(
      `UPDATE private_boards
          SET name = COALESCE($1, name),
              description = COALESCE($2, description),
              icon = COALESCE($3, icon),
              cover_color = COALESCE($4, cover_color),
              background_style = COALESCE($5, background_style),
              parent_board_id = CASE WHEN $6::boolean THEN $7 ELSE parent_board_id END,
              project_id = CASE WHEN $8::boolean THEN $9 ELSE project_id END,
              row_revision = row_revision + 1,
              updated_at = now()
        WHERE id = $10 AND org_id = $11`,
      [
        patch.name?.trim() || null,
        patch.description !== undefined ? patch.description : null,
        patch.icon ?? null,
        patch.coverColor ?? null,
        patch.backgroundStyle ?? null,
        patch.parentBoardId !== undefined,
        patch.parentBoardId ?? null,
        patch.projectId !== undefined,
        patch.projectId ?? null,
        boardRow.id,
        actor.orgId
      ]
    );
    return this.getBoardWorkspace(auth, boardId);
  }

  async createCanvasItem(
    auth: AuthenticatedRequestContext,
    boardId: string,
    input: CreateCanvasItemRequest
  ): Promise<BoardCanvasItem> {
    const { actor, boardRow, accessLevel } = await this.resolveBoardAccess(auth, boardId);
    this.assertCanEdit(actor, accessLevel);

    let linkedBoardId = input.linkedBoardId ?? null;
    const payload = { ...(input.payload ?? {}) };

    // Creating a nested_board card automatically creates an actual child Board row!
    if (input.kind === 'nested_board' && !linkedBoardId) {
      const childId = crypto.randomUUID();
      const childName = String(payload.title ?? 'Untitled Sub-Board').trim() || 'Untitled Sub-Board';
      const childIcon = String(payload.icon ?? 'board');
      const childColor = String(payload.coverColor ?? '#5046C8');
      await this.db.query(
        `INSERT INTO private_boards (
           id, org_id, owner_account_id, parent_board_id, name, description, icon, cover_color, migrated_to_canvas
         ) VALUES ($1, $2, $3, $4, $5, '', $6, $7, true)`,
        [childId, actor.orgId, boardRow.owner_account_id, boardId, childName, childIcon, childColor]
      );
      linkedBoardId = childId;
      payload.title = childName;
      payload.icon = childIcon;
      payload.coverColor = childColor;
    }

    if (input.kind === 'board_shortcut' && linkedBoardId) {
      if (linkedBoardId === boardId) {
        throw new DomainError('CONFLICT', 'Cannot create a shortcut to the same Board');
      }
      const targetAccess = await this.resolveBoardAccess(auth, linkedBoardId);
      payload.title = targetAccess.boardRow.name;
      payload.icon = targetAccess.boardRow.icon;
      payload.coverColor = targetAccess.boardRow.cover_color;
    }

    const maxZRes = await this.db.query<{ max_z: string | null }>(
      `SELECT MAX(z_index)::text AS max_z FROM board_canvas_items WHERE board_id = $1`,
      [boardId]
    );
    const nextZ = input.zIndex ?? Number(maxZRes.rows[0]?.max_z ?? '0') + 1;
    const id = crypto.randomUUID();

    await this.db.query(
      `INSERT INTO board_canvas_items (
         id, org_id, board_id, created_by_account_id, kind, x, y, width, height, z_index,
         rotation, locked, group_id, parent_column_id, column_sort_order, in_unsorted,
         synced_note_group_id, linked_board_id, source_target_kind, source_target_id, source_project_id, payload
       ) VALUES (
         $1, $2, $3, $4, $5, $6, $7, $8, $9, $10,
         $11, $12, $13, $14, $15, $16,
         $17, $18, $19, $20, $21, $22::jsonb
       )`,
      [
        id,
        actor.orgId,
        boardId,
        actor.accountId,
        input.kind,
        input.x,
        input.y,
        input.width,
        input.height ?? null,
        nextZ,
        input.rotation ?? 0,
        input.locked ?? false,
        input.groupId ?? null,
        input.parentColumnId ?? null,
        input.columnSortOrder ?? 0,
        input.inUnsorted ?? false,
        input.syncedNoteGroupId ?? null,
        linkedBoardId,
        input.sourceTargetKind ?? null,
        input.sourceTargetId ?? null,
        input.sourceProjectId ?? null,
        JSON.stringify(payload)
      ]
    );
    await this.db.query(`UPDATE private_boards SET updated_at = now() WHERE id = $1`, [boardId]);
    const progress = input.sourceTargetId ? (await this.progressOfRecords(auth, actor.orgId, [{ kind: input.sourceTargetKind, id: input.sourceTargetId }])).get(input.sourceTargetId) : undefined;

    return {
      ...(progress ? { recordProgress: progress } : {}),
      id,
      boardId,
      kind: input.kind,
      x: input.x,
      y: input.y,
      width: input.width,
      height: input.height ?? null,
      zIndex: nextZ,
      rotation: input.rotation ?? 0,
      locked: input.locked ?? false,
      groupId: input.groupId ?? null,
      parentColumnId: input.parentColumnId ?? null,
      columnSortOrder: input.columnSortOrder ?? 0,
      inUnsorted: input.inUnsorted ?? false,
      syncedNoteGroupId: input.syncedNoteGroupId ?? null,
      linkedBoardId,
      sourceTargetKind: input.sourceTargetKind ?? null,
      sourceTargetId: input.sourceTargetId ?? null,
      sourceProjectId: input.sourceProjectId ?? null,
      sourceStatus: 'active',
      payload,
      rowRevision: 1,
      updatedAt: new Date().toISOString()
    };
  }

  async updateCanvasItem(
    auth: AuthenticatedRequestContext,
    boardId: string,
    itemId: string,
    patch: UpdateCanvasItemRequest
  ) {
    const { actor, boardRow, accessLevel } = await this.resolveBoardAccess(auth, boardId);
    this.assertCanEdit(actor, accessLevel);

    const existingRes = await this.db.query<{
      id: string;
      synced_note_group_id: string | null;
      linked_board_id: string | null;
      kind: string;
      payload: Record<string, unknown>;
    }>(
      `SELECT id, synced_note_group_id, linked_board_id, kind, payload
         FROM board_canvas_items WHERE id = $1 AND board_id = $2 AND org_id = $3`,
      [itemId, boardId, actor.orgId]
    );
    const cur = existingRes.rows[0];
    if (!cur) throw new DomainError('NOT_FOUND', 'Canvas item not found');

    const mergedPayload = patch.payload !== undefined ? { ...(cur.payload ?? {}), ...patch.payload } : cur.payload;

    await this.db.query(
      `UPDATE board_canvas_items
          SET x = COALESCE($1, x),
              y = COALESCE($2, y),
              width = COALESCE($3, width),
              height = CASE WHEN $4::boolean THEN $5 ELSE height END,
              z_index = COALESCE($6, z_index),
              rotation = COALESCE($7, rotation),
              locked = COALESCE($8, locked),
              group_id = CASE WHEN $9::boolean THEN $10 ELSE group_id END,
              parent_column_id = CASE WHEN $11::boolean THEN $12 ELSE parent_column_id END,
              column_sort_order = COALESCE($13, column_sort_order),
              in_unsorted = COALESCE($14, in_unsorted),
              synced_note_group_id = CASE WHEN $15::boolean THEN $16 ELSE synced_note_group_id END,
              payload = $17::jsonb,
              row_revision = row_revision + 1,
              updated_at = now()
        WHERE id = $18 AND board_id = $19 AND org_id = $20`,
      [
        patch.x ?? null,
        patch.y ?? null,
        patch.width ?? null,
        patch.height !== undefined,
        patch.height ?? null,
        patch.zIndex ?? null,
        patch.rotation ?? null,
        patch.locked ?? null,
        patch.groupId !== undefined,
        patch.groupId ?? null,
        patch.parentColumnId !== undefined,
        patch.parentColumnId ?? null,
        patch.columnSortOrder ?? null,
        patch.inUnsorted ?? null,
        patch.syncedNoteGroupId !== undefined,
        patch.syncedNoteGroupId ?? null,
        JSON.stringify(mergedPayload),
        itemId,
        boardId,
        actor.orgId
      ]
    );

    // Synced Note propagation across all intentionally linked note copies!
    const syncGroupId = patch.syncedNoteGroupId !== undefined ? patch.syncedNoteGroupId : cur.synced_note_group_id;
    if (syncGroupId && patch.payload !== undefined) {
      await this.db.query(
        `UPDATE board_canvas_items
            SET payload = $1::jsonb, row_revision = row_revision + 1, updated_at = now()
          WHERE org_id = $2 AND synced_note_group_id = $3 AND id <> $4`,
        [JSON.stringify(mergedPayload), actor.orgId, syncGroupId, itemId]
      );
    }

    // Renaming a nested_board card also updates its linked child board name
    if (cur.kind === 'nested_board' && cur.linked_board_id && typeof patch.payload?.title === 'string') {
      const nextTitle = patch.payload.title.trim();
      if (nextTitle) {
        await this.db.query(
          `UPDATE private_boards SET name = $1, updated_at = now() WHERE id = $2 AND org_id = $3`,
          [nextTitle, cur.linked_board_id, actor.orgId]
        );
      }
    }

    await this.db.query(`UPDATE private_boards SET updated_at = now() WHERE id = $1`, [boardId]);
    return { updated: true, id: itemId };
  }

  async batchUpdateCanvasItems(
    auth: AuthenticatedRequestContext,
    boardId: string,
    input: BatchUpdateCanvasItemsRequest
  ) {
    const { actor, boardRow, accessLevel } = await this.resolveBoardAccess(auth, boardId);
    this.assertCanEdit(actor, accessLevel);

    await this.db.withTransaction(async (tx) => {
      for (const u of input.updates) {
        await tx.query(
          `UPDATE board_canvas_items
              SET x = COALESCE($1, x),
                  y = COALESCE($2, y),
                  width = COALESCE($3, width),
                  height = CASE WHEN $4::boolean THEN $5 ELSE height END,
                  z_index = COALESCE($6, z_index),
                  locked = COALESCE($7, locked),
                  group_id = CASE WHEN $8::boolean THEN $9 ELSE group_id END,
                  parent_column_id = CASE WHEN $10::boolean THEN $11 ELSE parent_column_id END,
                  column_sort_order = COALESCE($12, column_sort_order),
                  in_unsorted = COALESCE($13, in_unsorted),
                  row_revision = row_revision + 1,
                  updated_at = now()
            WHERE id = $14 AND board_id = $15 AND org_id = $16`,
          [
            u.x ?? null,
            u.y ?? null,
            u.width ?? null,
            u.height !== undefined,
            u.height ?? null,
            u.zIndex ?? null,
            u.locked ?? null,
            u.groupId !== undefined,
            u.groupId ?? null,
            u.parentColumnId !== undefined,
            u.parentColumnId ?? null,
            u.columnSortOrder ?? null,
            u.inUnsorted ?? null,
            u.id,
            boardId,
            actor.orgId
          ]
        );
      }
      await tx.query(`UPDATE private_boards SET updated_at = now() WHERE id = $1`, [boardId]);
    });
    return { updatedCount: input.updates.length };
  }

  async deleteCanvasItem(auth: AuthenticatedRequestContext, boardId: string, itemId: string) {
    const { actor, boardRow, accessLevel } = await this.resolveBoardAccess(auth, boardId);
    this.assertCanEdit(actor, accessLevel);
    // Deleting a Board card NEVER modifies or deletes physical files or underlying CWOS records!
    await this.db.query(
      `DELETE FROM board_canvas_items WHERE id = $1 AND board_id = $2 AND org_id = $3`,
      [itemId, boardId, actor.orgId]
    );
    await this.db.query(`UPDATE private_boards SET updated_at = now() WHERE id = $1`, [boardId]);
    return { deletedId: itemId, sourcePreserved: true };
  }

  async moveItemsToBoard(
    auth: AuthenticatedRequestContext,
    sourceBoardId: string,
    targetBoardId: string,
    itemIds: string[]
  ) {
    const src = await this.resolveBoardAccess(auth, sourceBoardId);
    this.assertCanEdit(src.actor, src.accessLevel);
    const dst = await this.resolveBoardAccess(auth, targetBoardId);
    this.assertCanEdit(dst.actor, dst.accessLevel);

    await this.db.withTransaction(async (tx) => {
      for (const itemId of itemIds) {
        await tx.query(
          `UPDATE board_canvas_items
              SET board_id = $1, parent_column_id = NULL, in_unsorted = false, updated_at = now()
            WHERE id = $2 AND board_id = $3 AND org_id = $4`,
          [targetBoardId, itemId, sourceBoardId, src.actor.orgId]
        );
      }
      await tx.query(`UPDATE private_boards SET updated_at = now() WHERE id IN ($1, $2)`, [sourceBoardId, targetBoardId]);
    });
    return { movedCount: itemIds.length, targetBoardId };
  }

  // ===== Connectors =====

  async createConnector(
    auth: AuthenticatedRequestContext,
    boardId: string,
    input: CreateBoardConnectorRequest
  ): Promise<BoardConnectorItem> {
    const { actor, boardRow, accessLevel } = await this.resolveBoardAccess(auth, boardId);
    this.assertCanEdit(actor, accessLevel);
    const id = crypto.randomUUID();
    await this.db.query(
      `INSERT INTO board_connectors (
         id, org_id, board_id, source_item_id, target_item_id, source_anchor, target_anchor,
         x1, y1, x2, y2, curve_type, stroke_color, stroke_width, line_style, start_head, end_head, label
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18)`,
      [
        id,
        actor.orgId,
        boardId,
        input.sourceItemId ?? null,
        input.targetItemId ?? null,
        input.sourceAnchor ?? 'auto',
        input.targetAnchor ?? 'auto',
        input.x1,
        input.y1,
        input.x2,
        input.y2,
        input.curveType ?? 'curved',
        input.strokeColor ?? '#182137',
        input.strokeWidth ?? 2,
        input.lineStyle ?? 'solid',
        input.startHead ?? 'none',
        input.endHead ?? 'arrow',
        input.label ?? ''
      ]
    );
    return {
      id,
      boardId,
      sourceItemId: input.sourceItemId ?? null,
      targetItemId: input.targetItemId ?? null,
      sourceAnchor: input.sourceAnchor ?? 'auto',
      targetAnchor: input.targetAnchor ?? 'auto',
      x1: input.x1,
      y1: input.y1,
      x2: input.x2,
      y2: input.y2,
      curveType: input.curveType ?? 'curved',
      strokeColor: input.strokeColor ?? '#182137',
      strokeWidth: input.strokeWidth ?? 2,
      lineStyle: input.lineStyle ?? 'solid',
      startHead: input.startHead ?? 'none',
      endHead: input.endHead ?? 'arrow',
      label: input.label ?? ''
    };
  }

  async updateConnector(
    auth: AuthenticatedRequestContext,
    boardId: string,
    connectorId: string,
    patch: UpdateBoardConnectorRequest
  ) {
    const { actor, boardRow, accessLevel } = await this.resolveBoardAccess(auth, boardId);
    this.assertCanEdit(actor, accessLevel);
    await this.db.query(
      `UPDATE board_connectors
          SET source_item_id = CASE WHEN $1::boolean THEN $2 ELSE source_item_id END,
              target_item_id = CASE WHEN $3::boolean THEN $4 ELSE target_item_id END,
              x1 = COALESCE($5, x1), y1 = COALESCE($6, y1),
              x2 = COALESCE($7, x2), y2 = COALESCE($8, y2),
              curve_type = COALESCE($9, curve_type),
              stroke_color = COALESCE($10, stroke_color),
              stroke_width = COALESCE($11, stroke_width),
              line_style = COALESCE($12, line_style),
              start_head = COALESCE($13, start_head),
              end_head = COALESCE($14, end_head),
              label = COALESCE($15, label),
              updated_at = now()
        WHERE id = $16 AND board_id = $17 AND org_id = $18`,
      [
        patch.sourceItemId !== undefined,
        patch.sourceItemId ?? null,
        patch.targetItemId !== undefined,
        patch.targetItemId ?? null,
        patch.x1 ?? null,
        patch.y1 ?? null,
        patch.x2 ?? null,
        patch.y2 ?? null,
        patch.curveType ?? null,
        patch.strokeColor ?? null,
        patch.strokeWidth ?? null,
        patch.lineStyle ?? null,
        patch.startHead ?? null,
        patch.endHead ?? null,
        patch.label ?? null,
        connectorId,
        boardId,
        actor.orgId
      ]
    );
    return { updated: true, id: connectorId };
  }

  async deleteConnector(auth: AuthenticatedRequestContext, boardId: string, connectorId: string) {
    const { actor, boardRow, accessLevel } = await this.resolveBoardAccess(auth, boardId);
    this.assertCanEdit(actor, accessLevel);
    await this.db.query(
      `DELETE FROM board_connectors WHERE id = $1 AND board_id = $2 AND org_id = $3`,
      [connectorId, boardId, actor.orgId]
    );
    return { deletedId: connectorId };
  }

  // ===== Explicit Sharing (Private by default; never grants Project or physical storage access) =====

  async upsertShare(
    auth: AuthenticatedRequestContext,
    boardId: string,
    input: UpsertBoardShareRequest
  ) {
    const { actor, boardRow, accessLevel } = await this.resolveBoardAccess(auth, boardId);
    if (accessLevel !== 'owner') {
      throw new DomainError('FORBIDDEN', 'Only the Board owner can manage sharing');
    }
    if (actor.orgLifecycle === 'restricted') {
      throw new DomainError('RESTRICTED_READ_ONLY', 'Cannot change sharing while organisation is read-only');
    }
    // Verify target user is an active member of the same organisation
    const memCheck = await this.db.query<{ id: string }>(
      `SELECT id FROM memberships WHERE org_id = $1 AND account_id = $2 AND state = 'active'`,
      [actor.orgId, input.accountId]
    );
    if (!memCheck.rows[0]) {
      throw new DomainError('NOT_FOUND', 'Target member not found in this organisation');
    }
    await this.db.query(
      `INSERT INTO board_shares (id, org_id, board_id, shared_with_account_id, granted_by_account_id, access_level)
       VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (board_id, shared_with_account_id)
       DO UPDATE SET access_level = EXCLUDED.access_level, updated_at = now()`,
      [crypto.randomUUID(), actor.orgId, boardId, input.accountId, actor.accountId, input.accessLevel]
    );
    await this.db.query(`UPDATE private_boards SET sharing_mode = 'shared', updated_at = now() WHERE id = $1`, [boardId]);
    if (input.accountId !== actor.accountId) {
      await this.notify.send(this.db, {
        orgId: actor.orgId,
        membershipId: memCheck.rows[0].id,
        accountId: input.accountId,
        category: 'board_share',
        dedupeKey: `board-share:${boardId}:${input.accountId}:${input.accessLevel}`,
        title: `Shared Board: ${boardRow.name}`,
        body: `You now have ${input.accessLevel} access to this Board.`,
        targetKind: 'board',
        targetId: boardId,
        projectId: boardRow.project_id
      });
    }
    return this.getBoardWorkspace(auth, boardId);
  }

  async removeShare(auth: AuthenticatedRequestContext, boardId: string, targetAccountId: string) {
    const { actor, boardRow, accessLevel } = await this.resolveBoardAccess(auth, boardId);
    if (accessLevel !== 'owner') {
      throw new DomainError('FORBIDDEN', 'Only the Board owner can revoke sharing');
    }
    await this.db.query(
      `DELETE FROM board_shares WHERE board_id = $1 AND org_id = $2 AND shared_with_account_id = $3`,
      [boardId, actor.orgId, targetAccountId]
    );
    const rem = await this.db.query<{ cnt: string }>(
      `SELECT count(*)::text AS cnt FROM board_shares WHERE board_id = $1`,
      [boardId]
    );
    if (Number(rem.rows[0]?.cnt ?? '0') === 0) {
      await this.db.query(`UPDATE private_boards SET sharing_mode = 'private', updated_at = now() WHERE id = $1`, [boardId]);
    }
    return this.getBoardWorkspace(auth, boardId);
  }

  // ===== Comments, Replies & Reactions =====

  async createComment(
    auth: AuthenticatedRequestContext,
    boardId: string,
    input: CreateBoardCommentRequest
  ) {
    const { actor, boardRow, accessLevel } = await this.resolveBoardAccess(auth, boardId);
    if (actor.orgLifecycle === 'restricted') {
      throw new DomainError('RESTRICTED_READ_ONLY', 'Cannot post comments while organisation is read-only');
    }
    if (accessLevel === 'view') {
      throw new DomainError('FORBIDDEN', 'View-only collaborators cannot comment on this Board');
    }
    const id = crypto.randomUUID();
    await this.db.query(
      `INSERT INTO board_comments (id, org_id, board_id, item_id, parent_comment_id, author_account_id, body)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [id, actor.orgId, boardId, input.itemId ?? null, input.parentCommentId ?? null, actor.accountId, input.body]
    );
    // Notify Board owner and other shared collaborators (never self-notify)
    const recipients = await this.db.query<{ membership_id: string; account_id: string }>(
      `SELECT DISTINCT m.id AS membership_id, m.account_id
         FROM memberships m
        WHERE m.org_id = $1
          AND m.state = 'active'
          AND m.account_id <> $2
          AND (
            m.account_id = $3
            OR EXISTS (
              SELECT 1 FROM board_shares bs
               WHERE bs.board_id = $4 AND bs.org_id = $1 AND bs.shared_with_account_id = m.account_id
            )
          )`,
      [actor.orgId, actor.accountId, boardRow.owner_account_id, boardId]
    );
    for (const rec of recipients.rows) {
      await this.notify.send(this.db, {
        orgId: actor.orgId,
        membershipId: rec.membership_id,
        accountId: rec.account_id,
        category: 'board_comment',
        dedupeKey: `board-comment:${boardId}:${id}`,
        title: `New comment on ${boardRow.name}`,
        body: input.body.trim().slice(0, 140),
        targetKind: 'board',
        targetId: boardId,
        projectId: boardRow.project_id
      });
    }
    return this.getBoardWorkspace(auth, boardId);
  }

  async toggleCommentReaction(
    auth: AuthenticatedRequestContext,
    boardId: string,
    commentId: string,
    input: ToggleBoardCommentReactionRequest
  ) {
    const { actor, boardRow, accessLevel } = await this.resolveBoardAccess(auth, boardId);
    if (accessLevel === 'view' || actor.orgLifecycle === 'restricted') {
      throw new DomainError('FORBIDDEN', 'Cannot react on this Board');
    }
    const res = await this.db.query<{ reactions: Record<string, string[]> }>(
      `SELECT reactions FROM board_comments WHERE id = $1 AND board_id = $2 AND org_id = $3`,
      [commentId, boardId, actor.orgId]
    );
    const cur = res.rows[0];
    if (!cur) throw new DomainError('NOT_FOUND', 'Comment not found');
    const reactions: Record<string, string[]> = { ...(cur.reactions ?? {}) };
    const list = new Set<string>(reactions[input.emoji] ?? []);
    if (list.has(actor.accountId)) list.delete(actor.accountId);
    else list.add(actor.accountId);
    if (list.size === 0) delete reactions[input.emoji];
    else reactions[input.emoji] = [...list];

    await this.db.query(
      `UPDATE board_comments SET reactions = $1::jsonb, updated_at = now() WHERE id = $2`,
      [JSON.stringify(reactions), commentId]
    );
    return this.getBoardWorkspace(auth, boardId);
  }

  // ===== Templates =====

  async listTemplates(auth: AuthenticatedRequestContext): Promise<{ templates: BoardTemplateDefinition[] }> {
    const actor = this.assertActiveMember(auth);
    const customRes = await this.db.query<{
      id: string;
      name: string;
      category: string;
      description: string;
      snapshot: { items?: BoardTemplateDefinition['items']; connectors?: BoardTemplateDefinition['connectors'] };
    }>(
      `SELECT id, name, category, description, snapshot
         FROM board_templates
        WHERE org_id = $1 AND created_by_account_id = $2
        ORDER BY created_at DESC`,
      [actor.orgId, actor.accountId]
    );
    const custom: BoardTemplateDefinition[] = customRes.rows.map((r) => ({
      id: r.id,
      name: r.name,
      category: r.category,
      description: r.description,
      icon: 'template',
      isCustom: true,
      items: Array.isArray(r.snapshot?.items) ? r.snapshot.items : [],
      connectors: Array.isArray(r.snapshot?.connectors) ? r.snapshot.connectors : []
    }));
    return { templates: [...custom, ...BUILT_IN_BOARD_TEMPLATES] };
  }

  async instantiateTemplate(
    auth: AuthenticatedRequestContext,
    input: InstantiateBoardTemplateRequest
  ): Promise<VisualBoardWorkspacePayload> {
    const actor = this.assertActiveMember(auth);
    if (actor.orgLifecycle === 'restricted') {
      throw new DomainError('RESTRICTED_READ_ONLY', 'Cannot create Boards while organisation is read-only');
    }
    const { templates } = await this.listTemplates(auth);
    const tpl = templates.find((t) => t.id === input.templateId);
    if (!tpl) throw new DomainError('NOT_FOUND', 'Board template not found');

    const boardId = crypto.randomUUID();
    const boardName = input.name?.trim() || tpl.name;
    await this.db.withTransaction(async (tx) => {
      await tx.query(
        `INSERT INTO private_boards (
           id, org_id, owner_account_id, parent_board_id, name, description, icon, migrated_to_canvas
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, true)`,
        [boardId, actor.orgId, actor.accountId, input.parentBoardId ?? null, boardName, tpl.description, tpl.icon]
      );
      const keyToId = new Map<string, string>();
      let z = 1;
      for (const item of tpl.items) {
        const id = crypto.randomUUID();
        if (item.key) keyToId.set(item.key, id);
        const parentColId = item.parentColumnKey ? keyToId.get(item.parentColumnKey) ?? null : null;
        await tx.query(
          `INSERT INTO board_canvas_items (
             id, org_id, board_id, created_by_account_id, kind, x, y, width, height, z_index,
             parent_column_id, column_sort_order, payload
           ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13::jsonb)`,
          [
            id,
            actor.orgId,
            boardId,
            actor.accountId,
            item.kind,
            item.x,
            item.y,
            item.width,
            item.height ?? null,
            z++,
            parentColId,
            z,
            JSON.stringify(item.payload ?? {})
          ]
        );
      }
      for (const conn of tpl.connectors ?? []) {
        const srcId = keyToId.get(conn.sourceKey) ?? null;
        const dstId = keyToId.get(conn.targetKey) ?? null;
        await tx.query(
          `INSERT INTO board_connectors (
             id, org_id, board_id, source_item_id, target_item_id, curve_type, stroke_color, label
           ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
          [
            crypto.randomUUID(),
            actor.orgId,
            boardId,
            srcId,
            dstId,
            conn.curveType ?? 'curved',
            conn.strokeColor ?? '#182137',
            conn.label ?? ''
          ]
        );
      }
    });
    return this.getBoardWorkspace(auth, boardId);
  }

  async saveBoardAsTemplate(
    auth: AuthenticatedRequestContext,
    boardId: string,
    input: SaveBoardAsTemplateRequest
  ) {
    const { actor } = await this.resolveBoardAccess(auth, boardId);
    if (actor.orgLifecycle === 'restricted') {
      throw new DomainError('RESTRICTED_READ_ONLY', 'Cannot save templates while organisation is read-only');
    }
    const ws = await this.getBoardWorkspace(auth, boardId);
    // Strip protected references so templates NEVER leak confidential files or grant access!
    const safeItems = ws.items.filter(
      (i) => !i.inUnsorted && i.kind !== 'cwos_record' && i.kind !== 'file_ref' && i.kind !== 'folder_ref' && i.kind !== 'nested_board' && i.kind !== 'board_shortcut'
    );
    const idToKey = new Map(safeItems.map((i, idx) => [i.id, `k${idx}`]));
    const blueprintItems = safeItems.map((i) => ({
      key: idToKey.get(i.id),
      kind: i.kind,
      x: i.x,
      y: i.y,
      width: i.width,
      height: i.height,
      parentColumnKey: i.parentColumnId ? idToKey.get(i.parentColumnId) : undefined,
      payload: i.payload
    }));
    const blueprintConnectors = ws.connectors
      .filter((c) => c.sourceItemId && c.targetItemId && idToKey.has(c.sourceItemId) && idToKey.has(c.targetItemId))
      .map((c) => ({
        sourceKey: idToKey.get(c.sourceItemId!)!,
        targetKey: idToKey.get(c.targetItemId!)!,
        label: c.label,
        strokeColor: c.strokeColor,
        curveType: c.curveType
      }));

    const tplId = crypto.randomUUID();
    await this.db.query(
      `INSERT INTO board_templates (id, org_id, created_by_account_id, name, category, description, snapshot)
       VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb)`,
      [
        tplId,
        actor.orgId,
        actor.accountId,
        input.name,
        input.category ?? 'Studio',
        input.description ?? '',
        JSON.stringify({ items: blueprintItems, connectors: blueprintConnectors })
      ]
    );
    return { id: tplId, name: input.name };
  }

  // ===== Board Search (private + explicitly shared only) =====

  async searchBoards(auth: AuthenticatedRequestContext, rawQuery: string) {
    const actor = this.assertActiveMember(auth);
    const q = rawQuery.trim().toLowerCase();
    if (!q) return { results: [] };

    const { boards } = await this.listVisualBoards(auth);
    const accessibleIds = boards.map((b) => b.id);
    if (accessibleIds.length === 0) return { results: [] };

    const results: Array<{
      boardId: string;
      boardName: string;
      itemId: string | null;
      kind: string;
      title: string;
      snippet: string;
    }> = [];

    for (const b of boards) {
      if (b.name.toLowerCase().includes(q) || b.description.toLowerCase().includes(q)) {
        results.push({
          boardId: b.id,
          boardName: b.name,
          itemId: null,
          kind: 'board',
          title: b.name,
          snippet: b.description || 'Visual Board'
        });
      }
    }

    const itemRows = await this.db.query<{
      id: string;
      board_id: string;
      kind: string;
      payload: Record<string, unknown>;
    }>(
      `SELECT id, board_id, kind, payload
         FROM board_canvas_items
        WHERE org_id = $1 AND board_id = ANY($2::uuid[])`,
      [actor.orgId, accessibleIds]
    );
    const boardNameById = new Map(boards.map((b) => [b.id, b.name]));

    for (const row of itemRows.rows) {
      const serialized = JSON.stringify(row.payload ?? {}).toLowerCase();
      if (!serialized.includes(q)) continue;
      const p = row.payload ?? {};
      const title = String(p.title ?? p.label ?? p.fileName ?? p.name ?? p.text ?? row.kind).slice(0, 80);
      results.push({
        boardId: row.board_id,
        boardName: boardNameById.get(row.board_id) ?? 'Board',
        itemId: row.id,
        kind: row.kind,
        title,
        snippet: String(p.content ?? p.text ?? p.description ?? p.url ?? title).slice(0, 140)
      });
    }

    return { results: results.slice(0, 50) };
  }
}

@Controller('v1/visual-boards')
@UseGuards(AuthContextGuard)
export class VisualBoardsController {
  constructor(private readonly service: VisualBoardsService) {}

  @Get()
  list(@CurrentAuth() auth: AuthenticatedRequestContext) {
    return this.service.listVisualBoards(auth);
  }

  @Get('templates')
  listTemplates(@CurrentAuth() auth: AuthenticatedRequestContext) {
    return this.service.listTemplates(auth);
  }

  @Post('templates/instantiate')
  instantiateTemplate(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Body(new ZodValidationPipe(InstantiateBoardTemplateRequestSchema)) body: InstantiateBoardTemplateRequest
  ) {
    return this.service.instantiateTemplate(auth, body);
  }

  @Get('search')
  search(@CurrentAuth() auth: AuthenticatedRequestContext, @Query('q') q = '') {
    return this.service.searchBoards(auth, q);
  }

  @Get(':boardId/workspace')
  getWorkspace(@CurrentAuth() auth: AuthenticatedRequestContext, @Param('boardId') boardId: string) {
    return this.service.getBoardWorkspace(auth, boardId);
  }

  @Patch(':boardId/meta')
  updateMeta(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Param('boardId') boardId: string,
    @Body() body: {
      name?: string;
      description?: string;
      icon?: string;
      coverColor?: string;
      backgroundStyle?: BoardBackgroundStyle;
      parentBoardId?: string | null;
      projectId?: string | null;
    }
  ) {
    return this.service.updateBoardMeta(auth, boardId, body ?? {});
  }

  @Post(':boardId/items')
  createItem(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Param('boardId') boardId: string,
    @Body(new ZodValidationPipe(CreateCanvasItemRequestSchema)) body: CreateCanvasItemRequest
  ) {
    return this.service.createCanvasItem(auth, boardId, body);
  }

  @Post(':boardId/items/batch')
  batchUpdateItems(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Param('boardId') boardId: string,
    @Body(new ZodValidationPipe(BatchUpdateCanvasItemsRequestSchema)) body: BatchUpdateCanvasItemsRequest
  ) {
    return this.service.batchUpdateCanvasItems(auth, boardId, body);
  }

  @Post(':boardId/items/move-to-board')
  moveItemsToBoard(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Param('boardId') boardId: string,
    @Body() body: { targetBoardId: string; itemIds: string[] }
  ) {
    return this.service.moveItemsToBoard(
      auth,
      boardId,
      body.targetBoardId,
      Array.isArray(body.itemIds) ? body.itemIds : []
    );
  }

  @Patch(':boardId/items/:itemId')
  updateItem(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Param('boardId') boardId: string,
    @Param('itemId') itemId: string,
    @Body(new ZodValidationPipe(UpdateCanvasItemRequestSchema)) body: UpdateCanvasItemRequest
  ) {
    return this.service.updateCanvasItem(auth, boardId, itemId, body);
  }

  @Delete(':boardId/items/:itemId')
  deleteItem(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Param('boardId') boardId: string,
    @Param('itemId') itemId: string
  ) {
    return this.service.deleteCanvasItem(auth, boardId, itemId);
  }

  @Post(':boardId/connectors')
  createConnector(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Param('boardId') boardId: string,
    @Body(new ZodValidationPipe(CreateBoardConnectorRequestSchema)) body: CreateBoardConnectorRequest
  ) {
    return this.service.createConnector(auth, boardId, body);
  }

  @Patch(':boardId/connectors/:connectorId')
  updateConnector(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Param('boardId') boardId: string,
    @Param('connectorId') connectorId: string,
    @Body(new ZodValidationPipe(UpdateBoardConnectorRequestSchema)) body: UpdateBoardConnectorRequest
  ) {
    return this.service.updateConnector(auth, boardId, connectorId, body);
  }

  @Delete(':boardId/connectors/:connectorId')
  deleteConnector(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Param('boardId') boardId: string,
    @Param('connectorId') connectorId: string
  ) {
    return this.service.deleteConnector(auth, boardId, connectorId);
  }

  @Post(':boardId/shares')
  upsertShare(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Param('boardId') boardId: string,
    @Body(new ZodValidationPipe(UpsertBoardShareRequestSchema)) body: UpsertBoardShareRequest
  ) {
    return this.service.upsertShare(auth, boardId, body);
  }

  @Delete(':boardId/shares/:accountId')
  removeShare(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Param('boardId') boardId: string,
    @Param('accountId') accountId: string
  ) {
    return this.service.removeShare(auth, boardId, accountId);
  }

  @Post(':boardId/comments')
  createComment(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Param('boardId') boardId: string,
    @Body(new ZodValidationPipe(CreateBoardCommentRequestSchema)) body: CreateBoardCommentRequest
  ) {
    return this.service.createComment(auth, boardId, body);
  }

  @Post(':boardId/comments/:commentId/reactions')
  toggleReaction(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Param('boardId') boardId: string,
    @Param('commentId') commentId: string,
    @Body(new ZodValidationPipe(ToggleBoardCommentReactionRequestSchema)) body: ToggleBoardCommentReactionRequest
  ) {
    return this.service.toggleCommentReaction(auth, boardId, commentId, body);
  }

  @Post(':boardId/save-template')
  saveTemplate(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Param('boardId') boardId: string,
    @Body(new ZodValidationPipe(SaveBoardAsTemplateRequestSchema)) body: SaveBoardAsTemplateRequest
  ) {
    return this.service.saveBoardAsTemplate(auth, boardId, body);
  }
}
