import { openFiles } from '../../common/files/open-files';
import { Injectable } from '@nestjs/common';
import {
  CHAT_EDIT_WINDOW_MS,
  CHAT_MAX_ATTACHMENTS,
  CHAT_MAX_GROUP_MEMBERS,
  CHAT_PAGE_SIZE,
  ChatAttachment,
  ChatCapabilities,
  ChatConversation,
  ChatConversationKind,
  ChatMessage,
  ChatNotifyMode,
  ChatParticipant,
  ChatReferenceKind,
  DomainError,
  chatDirectKey,
  chatExcerpt,
  isChatEmoji
} from '@cwos/domain';
import type {
  ChatGroupUpdateRequest,
  ChatOrgSettingsRequest,
  ChatPersonalStateRequest,
  ChatReceiptRequest,
  ChatSettingsRequest,
  ChatSummariseRequest,
  CreateChatConversationRequest,
  EditChatMessageRequest,
  SendChatMessageRequest
} from '@cwos/api-contracts';
import { SqlExecutor } from '@cwos/database';
import { AuthenticatedRequestContext } from '../../common/auth/auth-context.guard';
import { DatabaseService } from '../../common/database/database.service';
import { IMAGE_TYPES, inspectFile } from '../../common/files/file-types';
import { AuthRateLimitService } from '../identity/auth-rate-limit.service';
import { PolicyService } from '../policy/policy.module';
import { ScheduleService } from '../schedule/schedule.module';
import { AiUsageService, OpenAiAdapterBoundary } from '../search-ai/search-ai.module';
import { TaskCoreService } from '../tasks/task-core.service';
import { ChatFilesService } from './chat-files.service';

export const CHAT_CHANNEL = 'cwos_chat';
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const UPLOAD_ACCEPT = ['.pdf', '.docx', '.xlsx', '.pptx', '.txt', '.md', '.csv', '.png', '.jpg', '.jpeg', '.webp', '.gif'];

interface ConversationRow {
  id: string;
  org_id: string;
  kind: ChatConversationKind;
  title: string | null;
  project_id: string | null;
  team_id: string | null;
  last_seq: string;
  change_seq: string;
}

interface Access {
  conversation: ConversationRow;
  accountId: string;
  orgId: string;
  isOwner: boolean;
  visibleFromSeq: number;
  canPost: boolean;
}

interface MessageRow {
  id: string;
  conversation_id: string;
  seq: string;
  change_seq: string;
  sender_account_id: string;
  sender_name: string;
  body: string;
  reply_to_id: string | null;
  is_forwarded: boolean;
  mentions: string[];
  linked_project_id: string | null;
  pinned_at: string | null;
  created_at: string;
  edited_at: string | null;
  deleted_at: string | null;
}

const PERSON_NAME = `COALESCE(NULLIF(btrim(a.display_name), ''), a.canonical_email::text)`;
const MESSAGE_SELECT = `SELECT m.id, m.conversation_id, m.seq::text, m.change_seq::text, m.sender_account_id,
  ${PERSON_NAME} AS sender_name, m.body, m.reply_to_id, m.is_forwarded, m.mentions, m.linked_project_id,
  m.pinned_at::text, m.created_at::text, m.edited_at::text, m.deleted_at::text
  FROM chat_messages m JOIN accounts a ON a.id = m.sender_account_id`;

/**
 * Conversations a person may open, as SQL. It narrows lists and searches. Project access is then confirmed by the
 * Policy Engine before anything is returned. Organisation role opens Project conversations only, through the Project
 * access rule, and never direct, group or Team conversations.
 * Parameters: $1 org, $2 account, $3 membership, $4 generation, $5 is Admin or Owner.
 */
const VISIBLE = `(
  (c.kind IN ('direct', 'group') AND s.account_id IS NOT NULL AND s.left_at IS NULL AND s.member_generation = $4)
  OR (c.kind = 'team' AND EXISTS (
    SELECT 1 FROM team_memberships tm JOIN org_teams t ON t.id = tm.team_id AND t.org_id = tm.org_id
     WHERE tm.org_id = c.org_id AND tm.team_id = c.team_id AND tm.membership_id = $3 AND tm.member_generation = $4
       AND tm.is_active AND t.archived_at IS NULL))
  OR (c.kind = 'project' AND EXISTS (
    SELECT 1 FROM projects p WHERE p.id = c.project_id AND p.org_id = c.org_id AND p.lifecycle <> 'trashed' AND (
      $5
      OR EXISTS (SELECT 1 FROM project_direct_grants g WHERE g.org_id = p.org_id AND g.project_id = p.id
                  AND g.membership_id = $3 AND g.member_generation = $4 AND g.is_active)
      OR EXISTS (SELECT 1 FROM project_linked_teams pl
                  JOIN org_teams t ON t.id = pl.team_id AND t.org_id = pl.org_id AND t.archived_at IS NULL
                  JOIN team_memberships tm ON tm.team_id = t.id AND tm.org_id = t.org_id
                   AND tm.membership_id = $3 AND tm.member_generation = $4 AND tm.is_active
                 WHERE pl.org_id = p.org_id AND pl.project_id = p.id AND pl.is_active))))
)`;

@Injectable()
export class ChatService {
  constructor(
    private readonly db: DatabaseService,
    private readonly policy: PolicyService,
    private readonly tasks: TaskCoreService,
    private readonly schedule: ScheduleService,
    private readonly files: ChatFilesService,
    private readonly limits: AuthRateLimitService,
    private readonly ai: OpenAiAdapterBoundary,
    private readonly aiUsage: AiUsageService
  ) {}

  // ------------------------------------------------------------------ access

  private member(auth: AuthenticatedRequestContext) {
    const actor = this.policy.toActorContext(auth);
    this.policy.assertOrgAction(auth, actor.orgId, 'view_workspace');
    return actor;
  }

  private writer(auth: AuthenticatedRequestContext) {
    const actor = this.member(auth);
    if (auth.activeMembership!.orgLifecycle !== 'active') {
      throw new DomainError('RESTRICTED_READ_ONLY', 'The Organisation is read-only');
    }
    return actor;
  }

  /** The only way into a conversation. Every read, write, download and live event passes through here. */
  async access(auth: AuthenticatedRequestContext, conversationId: string, tx: SqlExecutor | null = null): Promise<Access> {
    const actor = this.member(auth);
    const missing = () => new DomainError('NOT_FOUND', 'Conversation not found');
    if (!UUID_RE.test(conversationId)) throw missing();
    const executor = tx ?? this.db.db;
    const row = (await executor.query<ConversationRow & {
      is_owner: boolean | null; left_at: string | null; member_generation: string | null; visible_from_seq: string | null;
    }>(
      `SELECT c.id, c.org_id, c.kind, c.title, c.project_id, c.team_id, c.last_seq::text, c.change_seq::text,
              s.is_owner, s.left_at::text, s.member_generation::text, s.visible_from_seq::text
         FROM chat_conversations c
         LEFT JOIN chat_members s ON s.conversation_id = c.id AND s.account_id = $3
        WHERE c.id = $1 AND c.org_id = $2`,
      [conversationId, actor.orgId, actor.accountId]
    )).rows[0];
    if (!row) throw missing();

    let canPost = auth.activeMembership!.orgLifecycle === 'active';
    if (row.kind === 'project') {
      const { effective, projectLifecycle } = await this.policy.resolveEffectiveProjectAccess(tx, auth, row.project_id!);
      if (effective.level === 'none' || projectLifecycle === 'trashed') throw missing();
      canPost = canPost && projectLifecycle === 'active';
    } else if (row.kind === 'team') {
      const inTeam = await executor.query(
        `SELECT 1 FROM team_memberships tm JOIN org_teams t ON t.id = tm.team_id AND t.org_id = tm.org_id
          WHERE tm.org_id = $1 AND tm.team_id = $2 AND tm.membership_id = $3 AND tm.member_generation = $4
            AND tm.is_active AND t.archived_at IS NULL`,
        [actor.orgId, row.team_id, actor.membershipId, actor.activationGeneration]
      );
      if (inTeam.rows.length === 0) throw missing();
    } else if (row.member_generation === null || row.left_at || Number(row.member_generation) !== actor.activationGeneration) {
      throw missing();
    }
    const shared = row.kind === 'project' || row.kind === 'team';
    return {
      conversation: row,
      accountId: actor.accountId,
      orgId: actor.orgId,
      isOwner: Boolean(row.is_owner) && row.kind === 'group',
      visibleFromSeq: shared ? 0 : Number(row.visible_from_seq ?? 0),
      canPost
    };
  }

  private async writable(auth: AuthenticatedRequestContext, conversationId: string, tx: SqlExecutor) {
    this.writer(auth);
    // Serialises writers, which is what makes seq gap-free and ordered.
    await tx.query('SELECT id FROM chat_conversations WHERE id = $1 AND org_id = $2 FOR UPDATE',
      [UUID_RE.test(conversationId) ? conversationId : null, auth.activeMembership!.orgId]);
    const access = await this.access(auth, conversationId, tx);
    if (!access.canPost) throw new DomainError('RESTRICTED_READ_ONLY', 'This conversation is read-only');
    return access;
  }

  private async messageIn(tx: SqlExecutor, access: Access, messageId: string) {
    const row = (await tx.query<MessageRow>(
      `${MESSAGE_SELECT} WHERE m.id = $1 AND m.conversation_id = $2 AND m.seq > $3`,
      [UUID_RE.test(messageId) ? messageId : null, access.conversation.id, access.visibleFromSeq]
    )).rows[0];
    if (!row) throw new DomainError('NOT_FOUND', 'Message not found');
    return row;
  }

  /** NOTIFY inside the transaction is delivered only if it commits. */
  private announce(tx: SqlExecutor, orgId: string, event: Record<string, unknown>) {
    return tx.query('SELECT pg_notify($1, $2)', [CHAT_CHANNEL, JSON.stringify({ orgId, ...event })]);
  }

  private async touch(tx: SqlExecutor, access: Access, messageId: string) {
    const next = await tx.query<{ change_seq: string }>(
      'UPDATE chat_conversations SET change_seq = change_seq + 1 WHERE id = $1 RETURNING change_seq::text', [access.conversation.id]);
    await tx.query('UPDATE chat_messages SET change_seq = $2 WHERE id = $1', [messageId, next.rows[0]!.change_seq]);
    await this.announce(tx, access.orgId, { type: 'changed', conversationId: access.conversation.id });
  }

  private ensureState(tx: SqlExecutor, auth: AuthenticatedRequestContext, conversationId: string) {
    const member = auth.activeMembership!;
    return tx.query(
      `INSERT INTO chat_members (conversation_id, org_id, account_id, membership_id, member_generation)
       VALUES ($1, $2, $3, $4, $5) ON CONFLICT (conversation_id, account_id) DO NOTHING`,
      [conversationId, member.orgId, auth.accountId, member.membershipId, member.activationGeneration]
    );
  }

  // ----------------------------------------------------------- conversations

  private async listRows(auth: AuthenticatedRequestContext, options: {
    archived?: boolean; id?: string; before?: { at: string; id: string }; pinned?: boolean; search?: string; limit: number;
  }): Promise<ChatConversation[]> {
    const actor = this.member(auth);
    const params: unknown[] = [actor.orgId, actor.accountId, actor.membershipId, actor.activationGeneration,
      actor.role === 'admin' || actor.role === 'owner'];
    const add = (value: unknown) => `$${params.push(value)}`;
    const where: string[] = [];
    if (options.id) where.push(`c.id = ${add(options.id)}`);
    else {
      where.push(`(s.archived_at IS NOT NULL) = ${add(Boolean(options.archived))}`);
      // An empty direct chat is only a draft, so the other person does not see it yet.
      where.push(`(c.kind <> 'direct' OR c.last_seq > 0 OR c.created_by_account_id = $2)`);
      if (options.pinned !== undefined) where.push(`(s.pinned_at IS NOT NULL) = ${add(options.pinned)}`);
      if (options.before) where.push(`(c.last_message_at, c.id) < (${add(options.before.at)}::timestamptz, ${add(options.before.id)}::uuid)`);
      if (options.search) {
        where.push(`COALESCE(c.title, pr.name, tt.name, other.name) ILIKE '%' || ${add(options.search.replace(/[\\%_]/g, '\\$&'))} || '%'`);
      }
    }
    const res = await this.db.query<ConversationRow & {
      display_title: string | null; last_message_at: string; read_seq: string | null; muted: boolean | null;
      pinned_at: string | null; archived_at: string | null; is_owner: boolean | null; unread: string;
      lm_body: string | null; lm_deleted: boolean | null; lm_sender: string | null; lm_sender_id: string | null; lm_files: string | null;
      project_lifecycle: string | null;
    }>(
      `SELECT c.id, c.org_id, c.kind, c.title, c.project_id, c.team_id, c.last_seq::text, c.change_seq::text,
              c.last_message_at::text, COALESCE(c.title, pr.name, tt.name, other.name) AS display_title,
              s.last_read_seq::text AS read_seq, s.muted, s.pinned_at::text, s.archived_at::text, s.is_owner,
              pr.lifecycle AS project_lifecycle, unread.n::text AS unread,
              lm.body AS lm_body, lm.deleted AS lm_deleted, lm.sender AS lm_sender, lm.sender_id AS lm_sender_id, lm.files::text AS lm_files
         FROM chat_conversations c
         LEFT JOIN chat_members s ON s.conversation_id = c.id AND s.account_id = $2
         LEFT JOIN projects pr ON pr.id = c.project_id
         LEFT JOIN org_teams tt ON tt.id = c.team_id
         LEFT JOIN LATERAL (
           SELECT ${PERSON_NAME} AS name FROM chat_members o JOIN accounts a ON a.id = o.account_id
            WHERE c.kind = 'direct' AND o.conversation_id = c.id AND o.account_id <> $2 LIMIT 1) other ON true
         LEFT JOIN LATERAL (
           SELECT count(*) AS n FROM (
             SELECT 1 FROM chat_messages m WHERE m.conversation_id = c.id AND m.deleted_at IS NULL AND m.sender_account_id <> $2
                AND m.seq > GREATEST(COALESCE(s.last_read_seq, 0), COALESCE(s.visible_from_seq, 0)) LIMIT 100) u) unread ON true
         LEFT JOIN LATERAL (
           SELECT m.body, m.deleted_at IS NOT NULL AS deleted, ${PERSON_NAME} AS sender, m.sender_account_id AS sender_id,
                  (SELECT count(*) FROM chat_attachments f WHERE f.message_id = m.id) AS files
             FROM chat_messages m JOIN accounts a ON a.id = m.sender_account_id
            WHERE m.conversation_id = c.id AND m.seq = c.last_seq AND m.seq > COALESCE(s.visible_from_seq, 0)) lm ON true
        WHERE c.org_id = $1 AND ${VISIBLE} ${where.map((clause) => `AND ${clause}`).join(' ')}
        ORDER BY c.last_message_at DESC, c.id DESC LIMIT ${add(options.limit)}`,
      params
    );
    const active = auth.activeMembership!.orgLifecycle === 'active';
    const result: ChatConversation[] = [];
    for (const row of res.rows) {
      if (row.kind === 'project') {
        const { effective } = await this.policy.resolveEffectiveProjectAccess(null, auth, row.project_id!);
        if (effective.level === 'none') continue;
      }
      result.push({
        id: row.id,
        kind: row.kind,
        title: row.display_title ?? 'Conversation',
        projectId: row.project_id,
        teamId: row.team_id,
        lastSeq: Number(row.last_seq),
        changeSeq: Number(row.change_seq),
        lastMessageAt: new Date(row.last_message_at).toISOString(),
        lastMessage: row.lm_sender === null ? null : {
          senderName: row.lm_sender,
          mine: row.lm_sender_id === actor.accountId,
          excerpt: row.lm_deleted ? 'Message deleted' : chatExcerpt(row.lm_body ?? '', Number(row.lm_files ?? 0))
        },
        readSeq: Number(row.read_seq ?? 0),
        unreadCount: Number(row.unread),
        muted: Boolean(row.muted),
        pinned: Boolean(row.pinned_at),
        archived: Boolean(row.archived_at),
        canPost: active && (row.kind !== 'project' || row.project_lifecycle === 'active'),
        canManage: row.kind === 'group' && Boolean(row.is_owner)
      });
    }
    return result;
  }

  async list(auth: AuthenticatedRequestContext, query: { cursor?: string; archived?: string; q?: string }) {
    const limit = 30;
    const archived = query.archived === 'true';
    const search = query.q?.trim().slice(0, 100) || undefined;
    const [at, id] = query.cursor?.split('|') ?? [];
    const before = at && id && UUID_RE.test(id) && !Number.isNaN(Date.parse(at)) ? { at, id } : undefined;
    // Pinned conversations come back whole with the first page; the cursor then walks the rest.
    const pinned = before ? [] : await this.listRows(auth, { archived, search, pinned: true, limit: 50 });
    const recent = await this.listRows(auth, { archived, search, pinned: false, before, limit });
    const last = recent[recent.length - 1];
    return {
      conversations: [...pinned, ...recent],
      nextCursor: recent.length === limit && last ? `${last.lastMessageAt}|${last.id}` : null
    };
  }

  async getConversation(auth: AuthenticatedRequestContext, id: string): Promise<ChatConversation> {
    await this.access(auth, id);
    const row = (await this.listRows(auth, { id, limit: 1 }))[0];
    if (!row) throw new DomainError('NOT_FOUND', 'Conversation not found');
    return row;
  }

  async unreadTotal(auth: AuthenticatedRequestContext) {
    const actor = this.member(auth);
    const res = await this.db.query<{ n: string }>(
      `SELECT count(*)::text AS n FROM (
         SELECT 1 FROM chat_conversations c
           LEFT JOIN chat_members s ON s.conversation_id = c.id AND s.account_id = $2
           JOIN chat_messages m ON m.conversation_id = c.id AND m.deleted_at IS NULL AND m.sender_account_id <> $2
            AND m.seq > GREATEST(COALESCE(s.last_read_seq, 0), COALESCE(s.visible_from_seq, 0))
          WHERE c.org_id = $1 AND NOT COALESCE(s.muted, false) AND s.archived_at IS NULL AND ${VISIBLE} LIMIT 100) u`,
      [actor.orgId, actor.accountId, actor.membershipId, actor.activationGeneration, actor.role === 'admin' || actor.role === 'owner']
    );
    return { unread: Number(res.rows[0]?.n ?? 0) };
  }

  private async activeMembers(tx: SqlExecutor, orgId: string, accountIds: string[]) {
    const unique = [...new Set(accountIds)];
    const res = await tx.query<{ account_id: string; id: string; activation_generation: string }>(
      `SELECT account_id, id, activation_generation::text FROM memberships
        WHERE org_id = $1 AND state = 'active' AND account_id = ANY($2::uuid[])`, [orgId, unique]);
    if (res.rows.length !== unique.length) throw new DomainError('VALIDATION_ERROR', 'Choose active Members of your Organisation.');
    return res.rows;
  }

  async create(auth: AuthenticatedRequestContext, input: CreateChatConversationRequest): Promise<ChatConversation> {
    const actor = this.writer(auth);
    await this.limits.assertWithinLimit(`chat:create:${actor.accountId}`, 60, 3600);
    const id = await this.db.withTransaction(async (tx) => {
      if (input.kind === 'project' || input.kind === 'team') {
        const column = input.kind === 'project' ? 'project_id' : 'team_id';
        const target = input.kind === 'project' ? input.projectId : input.teamId;
        if (input.kind === 'project') {
          const { effective, projectLifecycle } = await this.policy.resolveEffectiveProjectAccess(tx, auth, target);
          if (effective.level === 'none' || projectLifecycle !== 'active') throw new DomainError('NOT_FOUND', 'Project not found');
        } else {
          const team = await tx.query('SELECT 1 FROM org_teams WHERE id = $1 AND org_id = $2 AND archived_at IS NULL', [target, actor.orgId]);
          if (team.rows.length === 0) throw new DomainError('NOT_FOUND', 'Team not found');
        }
        await tx.query(
          `INSERT INTO chat_conversations (org_id, kind, ${column}, created_by_account_id) VALUES ($1, $2, $3, $4) ON CONFLICT DO NOTHING`,
          [actor.orgId, input.kind, target, actor.accountId]);
        const row = await tx.query<{ id: string }>(
          `SELECT id FROM chat_conversations WHERE org_id = $1 AND kind = $2 AND ${column} = $3`, [actor.orgId, input.kind, target]);
        await this.access(auth, row.rows[0]!.id, tx);
        await this.ensureState(tx, auth, row.rows[0]!.id);
        return row.rows[0]!.id;
      }

      const others = input.kind === 'direct' ? [input.accountId] : input.accountIds.filter((a) => a !== actor.accountId);
      if (input.kind === 'direct' && input.accountId === actor.accountId) throw new DomainError('VALIDATION_ERROR', 'Choose another person.');
      if (others.length === 0) throw new DomainError('VALIDATION_ERROR', 'Add at least one other person.');
      const people = await this.activeMembers(tx, actor.orgId, [actor.accountId, ...others]);
      let conversationId: string;
      if (input.kind === 'direct') {
        const key = chatDirectKey(actor.accountId, input.accountId);
        await tx.query(
          `INSERT INTO chat_conversations (org_id, kind, direct_key, created_by_account_id) VALUES ($1, 'direct', $2, $3) ON CONFLICT DO NOTHING`,
          [actor.orgId, key, actor.accountId]);
        conversationId = (await tx.query<{ id: string }>(
          `SELECT id FROM chat_conversations WHERE org_id = $1 AND kind = 'direct' AND direct_key = $2`, [actor.orgId, key])).rows[0]!.id;
      } else {
        conversationId = (await tx.query<{ id: string }>(
          `INSERT INTO chat_conversations (org_id, kind, title, created_by_account_id) VALUES ($1, 'group', $2, $3) RETURNING id`,
          [actor.orgId, input.title, actor.accountId])).rows[0]!.id;
      }
      for (const person of people) {
        // Someone who left the Organisation and returned gets a new generation, so refresh it here.
        await tx.query(
          `INSERT INTO chat_members (conversation_id, org_id, account_id, membership_id, member_generation, is_owner)
           VALUES ($1, $2, $3, $4, $5, $6)
           ON CONFLICT (conversation_id, account_id) DO UPDATE SET membership_id = EXCLUDED.membership_id,
             member_generation = EXCLUDED.member_generation, left_at = NULL`,
          [conversationId, actor.orgId, person.account_id, person.id, person.activation_generation,
            input.kind === 'group' && person.account_id === actor.accountId]);
      }
      await this.announce(tx, actor.orgId, { type: 'changed', conversationId, access: true });
      return conversationId;
    });
    return this.getConversation(auth, id);
  }

  async updateGroup(auth: AuthenticatedRequestContext, id: string, input: ChatGroupUpdateRequest) {
    await this.db.withTransaction(async (tx) => {
      const access = await this.writable(auth, id, tx);
      if (access.conversation.kind !== 'group') throw new DomainError('PRECONDITION_FAILED', 'Only group conversations can be changed here.');
      const leavingOnly = !input.title && input.addAccountIds.length === 0 &&
        input.removeAccountIds.every((accountId) => accountId === access.accountId);
      if (!access.isOwner && !leavingOnly) throw new DomainError('FORBIDDEN', 'Only a group owner can change this group.');
      if (input.title) await tx.query('UPDATE chat_conversations SET title = $2 WHERE id = $1', [id, input.title]);
      if (input.addAccountIds.length) {
        for (const person of await this.activeMembers(tx, access.orgId, input.addAccountIds)) {
          await tx.query(
            `INSERT INTO chat_members (conversation_id, org_id, account_id, membership_id, member_generation, visible_from_seq, last_read_seq, last_delivered_seq)
             VALUES ($1, $2, $3, $4, $5, $6, $6, $6)
             ON CONFLICT (conversation_id, account_id) DO UPDATE SET left_at = NULL, membership_id = EXCLUDED.membership_id,
               member_generation = EXCLUDED.member_generation, visible_from_seq = EXCLUDED.visible_from_seq,
               last_read_seq = EXCLUDED.last_read_seq, last_delivered_seq = EXCLUDED.last_delivered_seq
             WHERE chat_members.left_at IS NOT NULL OR chat_members.member_generation <> EXCLUDED.member_generation`,
            [id, access.orgId, person.account_id, person.id, person.activation_generation, access.conversation.last_seq]);
        }
        const size = await tx.query<{ n: string }>('SELECT count(*)::text AS n FROM chat_members WHERE conversation_id = $1 AND left_at IS NULL', [id]);
        if (Number(size.rows[0]!.n) > CHAT_MAX_GROUP_MEMBERS) {
          throw new DomainError('VALIDATION_ERROR', `A group can have up to ${CHAT_MAX_GROUP_MEMBERS} people.`);
        }
      }
      if (input.removeAccountIds.length) {
        await tx.query(
          'UPDATE chat_members SET left_at = now(), is_owner = false WHERE conversation_id = $1 AND account_id = ANY($2::uuid[]) AND left_at IS NULL',
          [id, input.removeAccountIds]);
        // A group must not be left without anyone able to manage it.
        await tx.query(
          `UPDATE chat_members SET is_owner = true WHERE conversation_id = $1 AND account_id = (
             SELECT account_id FROM chat_members WHERE conversation_id = $1 AND left_at IS NULL ORDER BY visible_from_seq, account_id LIMIT 1)
             AND NOT EXISTS (SELECT 1 FROM chat_members WHERE conversation_id = $1 AND left_at IS NULL AND is_owner)`, [id]);
      }
      await this.announce(tx, access.orgId, { type: 'changed', conversationId: id, access: true });
    });
    return { updated: true };
  }

  async participants(auth: AuthenticatedRequestContext, id: string): Promise<{ participants: ChatParticipant[] }> {
    const { conversation, orgId, accountId } = await this.access(auth, id);
    // Project and Team people come from their own records; personal rows only add read positions.
    const people = conversation.kind === 'team'
      ? `SELECT m.account_id FROM team_memberships tm JOIN memberships m ON m.id = tm.membership_id AND m.state = 'active'
           AND m.activation_generation = tm.member_generation WHERE tm.org_id = $2 AND tm.team_id = $3 AND tm.is_active`
      : conversation.kind === 'project'
        ? `SELECT m.account_id FROM memberships m WHERE m.org_id = $2 AND m.state = 'active' AND (
             EXISTS (SELECT 1 FROM project_direct_grants g WHERE g.project_id = $3 AND g.membership_id = m.id
                      AND g.member_generation = m.activation_generation AND g.is_active)
             OR EXISTS (SELECT 1 FROM project_linked_teams pl JOIN org_teams t ON t.id = pl.team_id AND t.archived_at IS NULL
                         JOIN team_memberships tm ON tm.team_id = t.id AND tm.membership_id = m.id
                          AND tm.member_generation = m.activation_generation AND tm.is_active
                        WHERE pl.project_id = $3 AND pl.is_active)
             OR (m.role IN ('admin', 'owner') AND EXISTS (SELECT 1 FROM chat_members x WHERE x.conversation_id = $1 AND x.account_id = m.account_id)))`
        : `SELECT x.account_id FROM chat_members x JOIN memberships m ON m.id = x.membership_id AND m.state = 'active'
            WHERE x.conversation_id = $1 AND x.org_id = $2 AND x.left_at IS NULL AND $3::uuid IS NULL`;
    const res = await this.db.query<{
      account_id: string; name: string; is_owner: boolean | null; delivered: string | null; read: string | null; shares: boolean;
    }>(
      `SELECT a.id AS account_id, ${PERSON_NAME} AS name, s.is_owner, s.last_delivered_seq::text AS delivered, s.last_read_seq::text AS read,
              COALESCE(cfg.share_read_receipts, true) AS shares
         FROM accounts a LEFT JOIN chat_members s ON s.account_id = a.id AND s.conversation_id = $1
         LEFT JOIN chat_account_settings cfg ON cfg.account_id = a.id
        WHERE a.id IN (${people}) ORDER BY name LIMIT 300`,
      [id, orgId, conversation.project_id ?? conversation.team_id]);
    const viewerShares = res.rows.find((r) => r.account_id === accountId)?.shares ?? (await this.settings(auth)).shareReadReceipts;
    return {
      participants: res.rows.map((r) => ({
        accountId: r.account_id, displayName: r.name, isOwner: Boolean(r.is_owner),
        deliveredSeq: Number(r.delivered ?? 0),
        readSeq: r.shares && viewerShares ? Number(r.read ?? 0) : null
      }))
    };
  }

  async setPersonalState(auth: AuthenticatedRequestContext, id: string, input: ChatPersonalStateRequest) {
    await this.access(auth, id);
    await this.db.withTransaction(async (tx) => {
      await this.ensureState(tx, auth, id);
      await tx.query(
        `UPDATE chat_members SET muted = COALESCE($3, muted),
           pinned_at = CASE WHEN $4::boolean IS NULL THEN pinned_at WHEN $4 THEN COALESCE(pinned_at, now()) END,
           archived_at = CASE WHEN $5::boolean IS NULL THEN archived_at WHEN $5 THEN COALESCE(archived_at, now()) END
         WHERE conversation_id = $1 AND account_id = $2`,
        [id, auth.accountId, input.muted ?? null, input.pinned ?? null, input.archived ?? null]);
      // Only this person's other devices need to know.
      await this.announce(tx, auth.activeMembership!.orgId, { type: 'changed', conversationId: id, only: auth.accountId });
    });
    return { updated: true };
  }

  async acknowledge(auth: AuthenticatedRequestContext, id: string, input: ChatReceiptRequest) {
    const { conversation, orgId } = await this.access(auth, id);
    const last = Number(conversation.last_seq);
    await this.db.withTransaction(async (tx) => {
      await this.ensureState(tx, auth, id);
      const read = Math.min(input.readSeq ?? 0, last);
      const changed = await tx.query(
        `UPDATE chat_members SET last_read_seq = GREATEST(last_read_seq, $3), last_delivered_seq = GREATEST(last_delivered_seq, $3, $4)
          WHERE conversation_id = $1 AND account_id = $2 AND (last_read_seq < $3 OR last_delivered_seq < GREATEST($3, $4)) RETURNING account_id`,
        [id, auth.accountId, read, Math.min(input.deliveredSeq ?? 0, last)]);
      if (changed.rows.length === 0) return;
      if (input.readSeq !== undefined) {
        await tx.query(
          `UPDATE in_app_notifications SET read_at = now() WHERE org_id = $1 AND recipient_account_id = $2
             AND category = 'chat_message' AND target_id = $3 AND read_at IS NULL`, [orgId, auth.accountId, id]);
      }
      await this.announce(tx, orgId, { type: 'receipt', conversationId: id });
    });
    return { acknowledged: true };
  }

  async typing(auth: AuthenticatedRequestContext, id: string) {
    const access = await this.access(auth, id);
    if (access.canPost) await this.announce(this.db.db, access.orgId, { type: 'typing', conversationId: id, accountId: access.accountId });
    return { ok: true };
  }

  // ---------------------------------------------------------------- messages

  private async hydrate(auth: AuthenticatedRequestContext, rows: MessageRow[]): Promise<ChatMessage[]> {
    if (rows.length === 0) return [];
    const ids = rows.map((r) => r.id);
    const [reactions, attachments, replies] = await Promise.all([
      this.db.query<{ message_id: string; emoji: string; n: string; mine: boolean }>(
        `SELECT message_id, emoji, count(*)::text AS n, bool_or(account_id = $2) AS mine FROM chat_reactions
          WHERE message_id = ANY($1::uuid[]) GROUP BY message_id, emoji ORDER BY min(created_at)`, [ids, auth.accountId]),
      this.db.query<AttachmentRow>(`${ATTACHMENT_SELECT} WHERE message_id = ANY($1::uuid[]) ORDER BY position NULLS LAST, created_at, id`, [ids]),
      this.db.query<{ id: string; name: string; body: string; deleted: boolean }>(
        `SELECT m.id, ${PERSON_NAME} AS name, m.body, m.deleted_at IS NOT NULL AS deleted
           FROM chat_messages m JOIN accounts a ON a.id = m.sender_account_id
          WHERE m.id = ANY($1::uuid[]) AND m.conversation_id = ANY($2::uuid[])`,
        [rows.map((r) => r.reply_to_id).filter(Boolean), [...new Set(rows.map((r) => r.conversation_id))]])
    ]);
    const resolver = this.referenceResolver(auth);
    const resolved = new Map<string, ChatAttachment>();
    for (const row of attachments.rows) resolved.set(row.id, await this.toAttachment(row, resolver));
    const result: ChatMessage[] = [];
    for (const row of rows) {
      const reply = replies.rows.find((r) => r.id === row.reply_to_id);
      const projectName = row.linked_project_id ? await resolver('project', row.linked_project_id) : null;
      result.push({
        id: row.id,
        conversationId: row.conversation_id,
        seq: Number(row.seq),
        changeSeq: Number(row.change_seq),
        sender: { accountId: row.sender_account_id, displayName: row.sender_name },
        body: row.body,
        replyTo: reply ? { id: reply.id, senderName: reply.name, excerpt: reply.deleted ? 'Message deleted' : chatExcerpt(reply.body, 1) } : null,
        isForwarded: row.is_forwarded,
        mentions: row.mentions ?? [],
        linkedProject: projectName ? { id: row.linked_project_id!, name: projectName } : null,
        pinned: Boolean(row.pinned_at),
        createdAt: new Date(row.created_at).toISOString(),
        editedAt: row.edited_at ? new Date(row.edited_at).toISOString() : null,
        deletedAt: row.deleted_at ? new Date(row.deleted_at).toISOString() : null,
        reactions: reactions.rows.filter((r) => r.message_id === row.id).map((r) => ({ emoji: r.emoji, count: Number(r.n), mine: r.mine })),
        attachments: attachments.rows.filter((a) => a.message_id === row.id).map((a) => resolved.get(a.id)!)
      });
    }
    return result;
  }

  /** `before` pages back through history, `after` returns everything that changed since, `around` opens a message link. */
  async messages(auth: AuthenticatedRequestContext, id: string, query: { before?: string; after?: string; around?: string; pinned?: string }) {
    const access = await this.access(auth, id);
    const number = (value: string | undefined) => (value && /^\d{1,15}$/.test(value) ? Number(value) : null);
    const after = number(query.after);
    const limit = after === null ? CHAT_PAGE_SIZE : 200;
    let rows: MessageRow[];
    if (query.pinned === 'true') {
      rows = (await this.db.query<MessageRow>(
        `${MESSAGE_SELECT} WHERE m.conversation_id = $1 AND m.seq > $2 AND m.pinned_at IS NOT NULL AND m.deleted_at IS NULL
          ORDER BY m.pinned_at DESC LIMIT 50`, [id, access.visibleFromSeq])).rows;
    } else if (after !== null) {
      rows = (await this.db.query<MessageRow>(
        `${MESSAGE_SELECT} WHERE m.conversation_id = $1 AND m.seq > $2 AND m.change_seq > $3 ORDER BY m.change_seq LIMIT ${limit}`,
        [id, access.visibleFromSeq, after])).rows;
    } else {
      let before = number(query.before);
      if (query.around) before = Number((await this.messageIn(this.db.db, access, query.around)).seq) + CHAT_PAGE_SIZE / 2;
      rows = (await this.db.query<MessageRow>(
        `${MESSAGE_SELECT} WHERE m.conversation_id = $1 AND m.seq > $2 AND ($3::bigint IS NULL OR m.seq < $3) ORDER BY m.seq DESC LIMIT ${limit}`,
        [id, access.visibleFromSeq, before])).rows.reverse();
    }
    return {
      messages: await this.hydrate(auth, rows),
      hasMore: rows.length === limit,
      // With more changes to fetch, resume from the last one returned rather than the newest.
      changeSeq: after !== null && rows.length === limit ? Number(rows[rows.length - 1]!.change_seq) : Number(access.conversation.change_seq)
    };
  }

  async send(auth: AuthenticatedRequestContext, id: string, input: SendChatMessageRequest): Promise<ChatMessage> {
    await this.limits.assertWithinLimit(`chat:send:${auth.accountId}`, 120, 60);
    // Resolved before the transaction: the sender must be able to open everything they share.
    const resolver = this.referenceResolver(auth);
    const references: Array<{ kind: ChatReferenceKind; id: string; projectId: string | null }> = [];
    const addReference = async (kind: ChatReferenceKind, refId: string) => {
      if (!(await resolver(kind, refId))) throw new DomainError('NOT_FOUND', 'One of the shared items is unavailable to you.');
      references.push({ kind, id: refId, projectId: await this.referenceProject(auth, kind, refId) });
    };
    for (const ref of input.references) await addReference(ref.kind, ref.id);

    let body = input.body.trim();
    let copies: AttachmentRow[] = [];
    if (input.forwardMessageId) {
      const source = (await this.db.query<{ conversation_id: string }>(
        'SELECT conversation_id FROM chat_messages WHERE id = $1 AND org_id = $2', [input.forwardMessageId, auth.activeMembership!.orgId])).rows[0];
      if (!source) throw new DomainError('NOT_FOUND', 'Message not found');
      const original = await this.messageIn(this.db.db, await this.access(auth, source.conversation_id), input.forwardMessageId);
      if (original.deleted_at) throw new DomainError('NOT_FOUND', 'Message not found');
      body = original.body;
      const rows = (await this.db.query<AttachmentRow>(`${ATTACHMENT_SELECT} WHERE message_id = $1 ORDER BY position NULLS LAST, created_at, id`, [original.id])).rows;
      copies = rows.filter((r) => r.kind === 'upload');
      for (const ref of rows.filter((r) => r.kind === 'reference')) await addReference(ref.ref_kind!, ref.ref_id!);
    }
    const fileCount = input.attachmentIds.length + copies.length + references.length;
    if (!body && fileCount === 0) throw new DomainError('VALIDATION_ERROR', 'Write a message or add an attachment.');
    if (fileCount > CHAT_MAX_ATTACHMENTS) throw new DomainError('VALIDATION_ERROR', `Add up to ${CHAT_MAX_ATTACHMENTS} attachments.`);

    await this.db.withTransaction(async (tx) => {
      const access = await this.writable(auth, id, tx);
      const existing = (await tx.query<{ conversation_id: string; sender_account_id: string }>(
        'SELECT conversation_id, sender_account_id FROM chat_messages WHERE id = $1', [input.id])).rows[0];
      if (existing) {
        // A retry of a send that already worked.
        if (existing.conversation_id === id && existing.sender_account_id === access.accountId) return;
        throw new DomainError('CONFLICT', 'This message identifier is already in use.');
      }
      if (input.replyToId) await this.messageIn(tx, access, input.replyToId);
      const mentions = await this.mentionable(tx, access, input.mentions);
      const next = (await tx.query<{ last_seq: string; change_seq: string }>(
        `UPDATE chat_conversations SET last_seq = last_seq + 1, change_seq = change_seq + 1, last_message_at = now()
          WHERE id = $1 RETURNING last_seq::text, change_seq::text`, [id])).rows[0]!;
      await tx.query(
        `INSERT INTO chat_messages (id, conversation_id, org_id, seq, change_seq, sender_account_id, body, reply_to_id, is_forwarded, mentions)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10::uuid[])`,
        [input.id, id, access.orgId, next.last_seq, next.change_seq, access.accountId, body, input.replyToId ?? null,
          Boolean(input.forwardMessageId), mentions.map((m) => m.account_id)]);
      if (input.attachmentIds.length) {
        const attached = await tx.query(
          `UPDATE chat_attachments SET message_id = $1, position = array_position($2::uuid[], id) WHERE id = ANY($2::uuid[]) AND conversation_id = $3
             AND uploaded_by_account_id = $4 AND message_id IS NULL RETURNING id`, [input.id, input.attachmentIds, id, access.accountId]);
        if (attached.rows.length !== new Set(input.attachmentIds).size) {
          throw new DomainError('NOT_FOUND', 'An attachment is no longer available. Add it again.');
        }
      }
      // Uploads keep their chosen order first, then forwarded files, then shared records.
      let position = input.attachmentIds.length;
      for (const copy of copies) {
        await tx.query(
          `INSERT INTO chat_attachments (org_id, conversation_id, message_id, uploaded_by_account_id, kind, file_name, media_type, byte_size, storage_key, position)
           VALUES ($1, $2, $3, $4, 'upload', $5, $6, $7, $8, $9)`,
          [access.orgId, id, input.id, access.accountId, copy.file_name, copy.media_type, copy.byte_size, copy.storage_key, ++position]);
      }
      for (const ref of references) {
        await tx.query(
          `INSERT INTO chat_attachments (org_id, conversation_id, message_id, uploaded_by_account_id, kind, ref_kind, ref_id, ref_project_id, position)
           VALUES ($1, $2, $3, $4, 'reference', $5, $6, $7, $8)`,
          [access.orgId, id, input.id, access.accountId, ref.kind, ref.id, ref.projectId, ++position]);
      }
      await this.ensureState(tx, auth, id);
      await tx.query(
        `UPDATE chat_members SET last_read_seq = $3, last_delivered_seq = $3 WHERE conversation_id = $1 AND account_id = $2`,
        [id, access.accountId, next.last_seq]);
      // New activity brings an archived conversation back, unless it is muted.
      await tx.query('UPDATE chat_members SET archived_at = NULL WHERE conversation_id = $1 AND archived_at IS NOT NULL AND NOT muted', [id]);
      await this.notify(tx, access, mentions.map((m) => m.account_id));
      await this.announce(tx, access.orgId, { type: 'changed', conversationId: id });
    });
    return this.getMessage(auth, id, input.id);
  }

  private async getMessage(auth: AuthenticatedRequestContext, conversationId: string, messageId: string) {
    const row = await this.messageIn(this.db.db, await this.access(auth, conversationId), messageId);
    return (await this.hydrate(auth, [row]))[0]!;
  }

  /** Keeps only people who can open this conversation. */
  private async mentionable(tx: SqlExecutor, access: Access, accountIds: string[]) {
    const wanted = [...new Set(accountIds)].filter((a) => a !== access.accountId);
    if (wanted.length === 0) return [];
    const { conversation } = access;
    return (await tx.query<{ account_id: string }>(
      `SELECT m.account_id FROM memberships m
         LEFT JOIN chat_members s ON s.conversation_id = $2 AND s.account_id = m.account_id
        WHERE m.org_id = $1 AND m.state = 'active' AND m.account_id = ANY($3::uuid[]) AND CASE $4
          WHEN 'team' THEN EXISTS (SELECT 1 FROM team_memberships tm WHERE tm.team_id = $5 AND tm.membership_id = m.id
            AND tm.member_generation = m.activation_generation AND tm.is_active)
          WHEN 'project' THEN m.role IN ('admin', 'owner')
            OR EXISTS (SELECT 1 FROM project_direct_grants g WHERE g.project_id = $5 AND g.membership_id = m.id
                        AND g.member_generation = m.activation_generation AND g.is_active)
            OR EXISTS (SELECT 1 FROM project_linked_teams pl JOIN org_teams t ON t.id = pl.team_id AND t.archived_at IS NULL
                        JOIN team_memberships tm ON tm.team_id = t.id AND tm.membership_id = m.id
                         AND tm.member_generation = m.activation_generation AND tm.is_active
                       WHERE pl.project_id = $5 AND pl.is_active)
          ELSE s.account_id IS NOT NULL AND s.left_at IS NULL AND s.member_generation = m.activation_generation END`,
      [access.orgId, conversation.id, wanted, conversation.kind, conversation.project_id ?? conversation.team_id])).rows;
  }

  /** One unread alert per conversation, and never any message text in it. */
  private async notify(tx: SqlExecutor, access: Access, mentioned: string[]) {
    const { conversation } = access;
    const everyone = (await tx.query<{ account_id: string }>(
      `SELECT s.account_id FROM chat_members s JOIN chat_account_settings cfg ON cfg.account_id = s.account_id AND cfg.notify = 'all'
        WHERE s.conversation_id = $1 AND s.left_at IS NULL AND NOT s.muted LIMIT 500`, [conversation.id])).rows.map((r) => r.account_id);
    const recipients = await this.mentionable(tx, access, [...mentioned, ...everyone]);
    if (recipients.length === 0) return;
    await tx.query(
      `INSERT INTO in_app_notifications (org_id, recipient_membership_id, recipient_account_id, category, dedupe_key, title, body,
                                         target_kind, target_id, project_id, metadata)
       SELECT $1, m.id, m.account_id, 'chat_message', 'chat:' || $2::text || ':' || COALESCE(s.last_read_seq, 0),
              CASE WHEN m.account_id = ANY($3::uuid[]) THEN 'You were mentioned in Chat' ELSE 'New message in Chat' END,
              'Open Chat to read it.', 'chat_conversation', $2::uuid, $4::uuid, '{}'::jsonb
         FROM memberships m
         LEFT JOIN chat_members s ON s.conversation_id = $2::uuid AND s.account_id = m.account_id
         LEFT JOIN chat_account_settings cfg ON cfg.account_id = m.account_id
        WHERE m.org_id = $1 AND m.state = 'active' AND m.account_id = ANY($5::uuid[])
          AND NOT COALESCE(s.muted, false) AND COALESCE(cfg.notify, 'mentions') <> 'none'
       ON CONFLICT (org_id, recipient_membership_id, dedupe_key) DO NOTHING`,
      [access.orgId, conversation.id, mentioned, conversation.project_id, recipients.map((r) => r.account_id)]);
  }

  async edit(auth: AuthenticatedRequestContext, id: string, messageId: string, input: EditChatMessageRequest) {
    await this.db.withTransaction(async (tx) => {
      const access = await this.writable(auth, id, tx);
      const message = await this.messageIn(tx, access, messageId);
      if (message.sender_account_id !== access.accountId || message.is_forwarded) {
        throw new DomainError('FORBIDDEN', 'You can edit only messages you wrote.');
      }
      if (message.deleted_at) throw new DomainError('NOT_FOUND', 'Message not found');
      if (Date.now() - Date.parse(message.created_at) > CHAT_EDIT_WINDOW_MS) {
        throw new DomainError('PRECONDITION_FAILED', 'Messages can be edited for 24 hours after sending.');
      }
      const mentions = await this.mentionable(tx, access, input.mentions);
      await tx.query('UPDATE chat_messages SET body = $2, mentions = $3::uuid[], edited_at = now() WHERE id = $1',
        [messageId, input.body, mentions.map((m) => m.account_id)]);
      await this.touch(tx, access, messageId);
    });
    return this.getMessage(auth, id, messageId);
  }

  async remove(auth: AuthenticatedRequestContext, id: string, messageId: string) {
    const keys = await this.db.withTransaction(async (tx) => {
      const access = await this.writable(auth, id, tx);
      const message = await this.messageIn(tx, access, messageId);
      if (message.sender_account_id !== access.accountId && !access.isOwner) {
        throw new DomainError('FORBIDDEN', 'You can delete only messages you wrote.');
      }
      if (message.deleted_at) return [];
      // The text is erased. An empty placeholder keeps the order and replies intact.
      await tx.query(`UPDATE chat_messages SET body = '', mentions = '{}', deleted_at = now(), pinned_at = NULL, linked_project_id = NULL WHERE id = $1`, [messageId]);
      await tx.query('DELETE FROM chat_reactions WHERE message_id = $1', [messageId]);
      const removed = await tx.query<{ storage_key: string | null }>('DELETE FROM chat_attachments WHERE message_id = $1 RETURNING storage_key', [messageId]);
      await this.touch(tx, access, messageId);
      return removed.rows.map((r) => r.storage_key).filter((k): k is string => Boolean(k));
    });
    await this.removeUnusedFiles(keys);
    return { deleted: true };
  }

  async react(auth: AuthenticatedRequestContext, id: string, messageId: string, emoji: string, active: boolean) {
    if (!isChatEmoji(emoji)) throw new DomainError('VALIDATION_ERROR', 'Choose an emoji.');
    await this.db.withTransaction(async (tx) => {
      const access = await this.writable(auth, id, tx);
      const message = await this.messageIn(tx, access, messageId);
      if (message.deleted_at) throw new DomainError('NOT_FOUND', 'Message not found');
      const changed = active
        ? await tx.query(
          `INSERT INTO chat_reactions (message_id, account_id, emoji)
           SELECT $1::uuid, $2::uuid, $3 WHERE (SELECT count(DISTINCT emoji) FROM chat_reactions WHERE message_id = $1::uuid) < 20
           ON CONFLICT DO NOTHING RETURNING emoji`, [messageId, access.accountId, emoji])
        : await tx.query('DELETE FROM chat_reactions WHERE message_id = $1 AND account_id = $2 AND emoji = $3 RETURNING emoji', [messageId, access.accountId, emoji]);
      if (changed.rows.length) await this.touch(tx, access, messageId);
    });
    return this.getMessage(auth, id, messageId);
  }

  async setPinned(auth: AuthenticatedRequestContext, id: string, messageId: string, pinned: boolean) {
    await this.db.withTransaction(async (tx) => {
      const access = await this.writable(auth, id, tx);
      const message = await this.messageIn(tx, access, messageId);
      if (message.deleted_at) throw new DomainError('NOT_FOUND', 'Message not found');
      await tx.query('UPDATE chat_messages SET pinned_at = CASE WHEN $2 THEN now() END, pinned_by_account_id = CASE WHEN $2 THEN $3::uuid END WHERE id = $1',
        [messageId, pinned, access.accountId]);
      await this.touch(tx, access, messageId);
    });
    return this.getMessage(auth, id, messageId);
  }

  async linkProject(auth: AuthenticatedRequestContext, id: string, messageId: string, projectId: string | null) {
    if (projectId && !(await this.referenceResolver(auth)('project', projectId))) throw new DomainError('NOT_FOUND', 'Project not found');
    await this.db.withTransaction(async (tx) => {
      const access = await this.writable(auth, id, tx);
      const message = await this.messageIn(tx, access, messageId);
      if (message.deleted_at) throw new DomainError('NOT_FOUND', 'Message not found');
      await tx.query('UPDATE chat_messages SET linked_project_id = $2 WHERE id = $1', [messageId, projectId]);
      await this.touch(tx, access, messageId);
    });
    return this.getMessage(auth, id, messageId);
  }

  async search(auth: AuthenticatedRequestContext, query: { q?: string; conversationId?: string }) {
    const actor = this.member(auth);
    // Prefix search on whole words, so "plan" also finds "planning".
    const terms = (query.q ?? '').normalize('NFKC').match(/[\p{L}\p{N}]+/gu)?.slice(0, 8) ?? [];
    if (terms.length === 0) return { results: [] };
    if (query.conversationId) await this.access(auth, query.conversationId);
    const rows = (await this.db.query<MessageRow & { kind: ChatConversationKind; project_id: string | null; title: string | null }>(
      `${MESSAGE_SELECT.replace(' FROM chat_messages m', `, c.kind, c.project_id, COALESCE(c.title, pr.name, tt.name,
          (SELECT COALESCE(NULLIF(btrim(oa.display_name), ''), oa.canonical_email::text) FROM chat_members o JOIN accounts oa ON oa.id = o.account_id
            WHERE c.kind = 'direct' AND o.conversation_id = c.id AND o.account_id <> $2 LIMIT 1)) AS title FROM chat_messages m`)}
         JOIN chat_conversations c ON c.id = m.conversation_id
         LEFT JOIN chat_members s ON s.conversation_id = c.id AND s.account_id = $2
         LEFT JOIN projects pr ON pr.id = c.project_id LEFT JOIN org_teams tt ON tt.id = c.team_id
        WHERE c.org_id = $1 AND ${VISIBLE} AND m.deleted_at IS NULL AND m.seq > CASE WHEN c.kind IN ('direct', 'group') THEN s.visible_from_seq ELSE 0 END
          AND to_tsvector('simple', m.body) @@ to_tsquery('simple', $6) AND ($7::uuid IS NULL OR c.id = $7)
        ORDER BY m.created_at DESC LIMIT 50`,
      [actor.orgId, actor.accountId, actor.membershipId, actor.activationGeneration, actor.role === 'admin' || actor.role === 'owner',
        terms.map((t) => `${t}:*`).join(' & '), query.conversationId ?? null])).rows;
    const resolver = this.referenceResolver(auth);
    const results = [];
    for (const row of rows) {
      if (row.kind === 'project' && !(await resolver('project', row.project_id!))) continue;
      results.push({
        messageId: row.id, conversationId: row.conversation_id, conversationTitle: row.title ?? 'Conversation',
        senderName: row.sender_name, excerpt: chatExcerpt(row.body), createdAt: new Date(row.created_at).toISOString()
      });
    }
    return { results };
  }

  // ------------------------------------------------------ shared records and files

  /** Names a shared record for this reader, or returns null when they may not open it. Checked again on every read. */
  private referenceResolver(auth: AuthenticatedRequestContext) {
    const orgId = this.member(auth).orgId;
    const cache = new Map<string, Promise<string | null>>();
    const canOpenProject = async (projectId: string) => {
      const { effective, projectLifecycle } = await this.policy.resolveEffectiveProjectAccess(null, auth, projectId);
      return effective.level !== 'none' && projectLifecycle !== 'trashed';
    };
    const load = async (kind: ChatReferenceKind, id: string): Promise<string | null> => {
      try {
        if (kind === 'task') return (await this.tasks.getVisible(null, auth, id))?.title ?? null;
        if (kind === 'meeting') {
          const { item } = await this.schedule.getItem(auth, id);
          return item.itemKind === 'meeting' ? item.title : null;
        }
        const sql = {
          project: 'SELECT name AS label, id AS project_id FROM projects WHERE id = $1 AND org_id = $2',
          note: `SELECT title AS label, project_id FROM project_notes WHERE id = $1 AND org_id = $2 AND lifecycle = 'active'`,
          project_file: fileReference(auth), library_document: fileReference(auth)
        }[kind];
        const row = (await this.db.query<{ label: string; project_id: string | null; section_scope?: string }>(sql, [id, orgId])).rows[0];
        if (!row) return null;
        if (row.project_id) return (await canOpenProject(row.project_id)) ? row.label : null;
        // Only the Organisation Library has files outside a Project.
        return row.section_scope === 'organisation_library' ? row.label : null;
      } catch (err) {
        if (err instanceof DomainError) return null;
        throw err;
      }
    };
    return (kind: ChatReferenceKind, id: string) => {
      const key = `${kind}:${id}`;
      if (!cache.has(key)) cache.set(key, load(kind, id));
      return cache.get(key)!;
    };
  }

  private async referenceProject(auth: AuthenticatedRequestContext, kind: ChatReferenceKind, id: string): Promise<string | null> {
    if (kind === 'project') return id;
    const table = { task: 'continuity_task_records', meeting: 'continuity_schedule_items', note: 'project_notes',
      project_file: 'source_inclusions', library_document: 'source_inclusions' }[kind];
    return (await this.db.query<{ project_id: string | null }>(`SELECT project_id FROM ${table} WHERE id = $1 AND org_id = $2`,
      [id, auth.activeMembership!.orgId])).rows[0]?.project_id ?? null;
  }

  private async toAttachment(row: AttachmentRow, resolver: ReturnType<ChatService['referenceResolver']>): Promise<ChatAttachment> {
    const label = row.kind === 'upload' ? row.file_name : await resolver(row.ref_kind!, row.ref_id!);
    return {
      id: row.id, kind: row.kind, refKind: row.ref_kind, label, accessible: label !== null,
      // An identifier is of no use, and not disclosed, to someone who cannot open the record.
      refId: label === null ? null : row.ref_id,
      refProjectId: label === null ? null : row.ref_project_id,
      mediaType: row.media_type,
      byteSize: row.byte_size === null ? null : Number(row.byte_size)
    };
  }

  async capabilities(auth: AuthenticatedRequestContext): Promise<ChatCapabilities> {
    const enabled = (await this.orgSettings(auth)).uploadsEnabled;
    const { role } = this.member(auth);
    const canTurnOn = this.files.configured && !enabled && (role === 'admin' || role === 'owner') && auth.activeMembership!.orgLifecycle === 'active';
    return {
      uploads: {
        enabled: this.files.configured && enabled,
        reason: !this.files.configured
          ? 'File storage for Chat is not set up for this workspace. You can still share Projects, Tasks, Meetings, Notes and files already in Creative Work OS.'
          : enabled ? null : canTurnOn ? 'Uploading to Chat is off for your studio.' : 'Uploading to Chat is off. Ask your Owner or Admin to turn it on.',
        canTurnOn,
        maxBytes: this.files.maxBytes,
        accept: UPLOAD_ACCEPT
      },
      aiAvailable: this.ai.configured && auth.activeMembership!.orgLifecycle === 'active'
    };
  }

  async upload(auth: AuthenticatedRequestContext, id: string, file: { originalname: string; buffer: Buffer } | undefined): Promise<ChatAttachment> {
    const actor = this.writer(auth);
    const access = await this.access(auth, id);
    if (!access.canPost) throw new DomainError('RESTRICTED_READ_ONLY', 'This conversation is read-only');
    const { uploads } = await this.capabilities(auth);
    if (!uploads.enabled) throw new DomainError('PRECONDITION_FAILED', uploads.reason!);
    if (!file) throw new DomainError('VALIDATION_ERROR', 'Choose a file.');
    if (file.buffer.length > uploads.maxBytes) {
      throw new DomainError('VALIDATION_ERROR', `Files can be up to ${Math.floor(uploads.maxBytes / 1024 / 1024)} MB.`);
    }
    await this.limits.assertWithinLimit(`chat:upload:${actor.accountId}`, 60, 600);
    // Browsers send the file name as UTF-8; multer reads it as Latin-1.
    const inspected = await inspectFile(Buffer.from(file.originalname, 'latin1').toString('utf8'), file.buffer);
    const storageKey = await this.files.write(access.orgId, inspected.bytes);
    try {
      const row = (await this.db.query<AttachmentRow>(
        `INSERT INTO chat_attachments (org_id, conversation_id, uploaded_by_account_id, kind, file_name, media_type, byte_size, storage_key)
         VALUES ($1, $2, $3, 'upload', $4, $5, $6, $7)
         RETURNING id, message_id, kind, ref_kind, ref_id, ref_project_id, file_name, media_type, byte_size::text, storage_key`,
        [access.orgId, id, access.accountId, inspected.name, inspected.mediaType, inspected.bytes.length, storageKey])).rows[0]!;
      return await this.toAttachment(row, this.referenceResolver(auth));
    } catch (err) {
      await this.files.remove(storageKey);
      throw err;
    }
  }

  async discardUpload(auth: AuthenticatedRequestContext, attachmentId: string) {
    const actor = this.member(auth);
    const removed = await this.db.query<{ storage_key: string }>(
      `DELETE FROM chat_attachments WHERE id = $1 AND org_id = $2 AND uploaded_by_account_id = $3 AND message_id IS NULL RETURNING storage_key`,
      [UUID_RE.test(attachmentId) ? attachmentId : null, actor.orgId, actor.accountId]);
    await this.removeUnusedFiles(removed.rows.map((r) => r.storage_key));
    return { removed: removed.rows.length > 0 };
  }

  async download(auth: AuthenticatedRequestContext, attachmentId: string) {
    const actor = this.member(auth);
    const row = (await this.db.query<AttachmentRow & { conversation_id: string; seq: string | null; uploaded_by_account_id: string }>(
      `SELECT f.id, f.kind, f.file_name, f.media_type, f.storage_key, f.conversation_id, f.uploaded_by_account_id, m.seq::text
         FROM chat_attachments f LEFT JOIN chat_messages m ON m.id = f.message_id
        WHERE f.id = $1 AND f.org_id = $2`, [UUID_RE.test(attachmentId) ? attachmentId : null, actor.orgId])).rows[0];
    const missing = new DomainError('NOT_FOUND', 'File not found');
    if (!row || row.kind !== 'upload') throw missing;
    const access = await this.access(auth, row.conversation_id);
    if (row.seq === null ? row.uploaded_by_account_id !== access.accountId : Number(row.seq) <= access.visibleFromSeq) throw missing;
    return {
      bytes: await this.files.read(row.storage_key!), name: row.file_name!, mediaType: row.media_type!,
      inline: (IMAGE_TYPES as readonly string[]).includes(row.media_type!)
    };
  }

  private async removeUnusedFiles(keys: string[]) {
    for (const key of new Set(keys)) {
      // Forwarded copies share one stored file.
      const used = await this.db.query('SELECT 1 FROM chat_attachments WHERE storage_key = $1 LIMIT 1', [key]);
      if (used.rows.length === 0) await this.files.remove(key);
    }
  }

  // ------------------------------------------------------- settings and upkeep

  async settings(auth: AuthenticatedRequestContext): Promise<{ shareReadReceipts: boolean; notify: ChatNotifyMode }> {
    const row = (await this.db.query<{ share_read_receipts: boolean; notify: ChatNotifyMode }>(
      'SELECT share_read_receipts, notify FROM chat_account_settings WHERE account_id = $1', [auth.accountId])).rows[0];
    return { shareReadReceipts: row?.share_read_receipts ?? true, notify: row?.notify ?? 'mentions' };
  }

  async updateSettings(auth: AuthenticatedRequestContext, input: ChatSettingsRequest) {
    this.member(auth);
    const next = { ...(await this.settings(auth)), ...input };
    await this.db.query(
      `INSERT INTO chat_account_settings (account_id, share_read_receipts, notify) VALUES ($1, $2, $3)
       ON CONFLICT (account_id) DO UPDATE SET share_read_receipts = EXCLUDED.share_read_receipts, notify = EXCLUDED.notify, updated_at = now()`,
      [auth.accountId, next.shareReadReceipts, next.notify]);
    return next;
  }

  async orgSettings(auth: AuthenticatedRequestContext) {
    const row = (await this.db.query<{ uploads_enabled: boolean; retention_days: number | null }>(
      'SELECT uploads_enabled, retention_days FROM chat_org_settings WHERE org_id = $1', [this.member(auth).orgId])).rows[0];
    return { uploadsEnabled: row?.uploads_enabled ?? false, retentionDays: row?.retention_days ?? null, storageConfigured: this.files.configured };
  }

  async updateOrgSettings(auth: AuthenticatedRequestContext, input: ChatOrgSettingsRequest) {
    const actor = this.writer(auth);
    if (actor.role !== 'admin' && actor.role !== 'owner') throw new DomainError('FORBIDDEN', 'Only an Organisation Admin or Owner can change Chat settings.');
    if (input.uploadsEnabled && !this.files.configured) throw new DomainError('PRECONDITION_FAILED', 'Set up chat file storage on the server first.');
    const next = { ...(await this.orgSettings(auth)), ...input };
    await this.db.withTransaction(async (tx) => {
      await tx.query(
        `INSERT INTO chat_org_settings (org_id, uploads_enabled, retention_days, updated_by_account_id) VALUES ($1, $2, $3, $4)
         ON CONFLICT (org_id) DO UPDATE SET uploads_enabled = EXCLUDED.uploads_enabled, retention_days = EXCLUDED.retention_days,
           updated_by_account_id = EXCLUDED.updated_by_account_id, updated_at = now()`,
        [actor.orgId, next.uploadsEnabled, next.retentionDays, actor.accountId]);
      await tx.query(
        `INSERT INTO audit_events (org_id, actor_account_id, target_kind, target_id, action, metadata)
         VALUES ($1, $2, 'organisation', $1, 'chat_settings_updated', $3::jsonb)`,
        [actor.orgId, actor.accountId, JSON.stringify({ uploadsEnabled: next.uploadsEnabled, retentionDays: next.retentionDays })]);
    });
    return next;
  }

  /** Applies Organisation retention and clears uploads that were never sent. Safe to run on several instances at once. */
  async cleanUp() {
    const keys: string[] = [];
    const expired = await this.db.query<{ id: string }>(
      `SELECT m.id FROM chat_messages m JOIN chat_org_settings o ON o.org_id = m.org_id AND o.retention_days IS NOT NULL
        WHERE m.created_at < now() - make_interval(days => o.retention_days) ORDER BY m.created_at LIMIT 1000`);
    const ids = expired.rows.map((r) => r.id);
    if (ids.length) {
      keys.push(...(await this.db.query<{ storage_key: string | null }>(
        'DELETE FROM chat_attachments WHERE message_id = ANY($1::uuid[]) RETURNING storage_key', [ids])).rows.flatMap((r) => r.storage_key ?? []));
      await this.db.query('DELETE FROM chat_messages WHERE id = ANY($1::uuid[])', [ids]);
    }
    keys.push(...(await this.db.query<{ storage_key: string | null }>(
      `DELETE FROM chat_attachments WHERE message_id IS NULL AND created_at < now() - interval '1 day' RETURNING storage_key`)).rows.flatMap((r) => r.storage_key ?? []));
    await this.removeUnusedFiles(keys);
    return { expiredMessages: ids.length, removedFiles: keys.length };
  }

  // ---------------------------------------------------------------------- AI

  /** Sends only the messages this person selected, and only when they ask. */
  async summarise(auth: AuthenticatedRequestContext, id: string, input: ChatSummariseRequest) {
    const actor = this.policy.toActorContext(auth);
    this.writer(auth);
    const access = await this.access(auth, id);
    if (!this.ai.configured) throw new DomainError('PRECONDITION_FAILED', 'AI is not set up for this workspace.');
    await this.limits.assertWithinLimit(`chat:ai:${access.accountId}`, 20, 600);
    const rows = (await this.db.query<MessageRow>(
      `${MESSAGE_SELECT} WHERE m.conversation_id = $1 AND m.id = ANY($2::uuid[]) AND m.seq > $3 AND m.deleted_at IS NULL AND m.body <> '' ORDER BY m.seq`,
      [id, input.messageIds, access.visibleFromSeq])).rows;
    if (rows.length === 0) throw new DomainError('VALIDATION_ERROR', 'Select at least one message with text.');
    const { answer, usage } = await this.ai.analyse({
      task: input.mode === 'summary'
        ? 'Summarise these messages in a few short sentences. Include decisions and open questions only if they are stated.'
        : 'List the tasks these messages ask for, one per line, each starting with "- ". Use only what is stated. If there are none, reply exactly: No tasks found.',
      sources: [{ label: 'Selected chat messages', text: rows.map((r) => `${r.sender_name}: ${r.body}`).join('\n') }],
      files: []
    });
    await this.aiUsage.record(actor, 'chat', input.requestId, [id, input.mode, input.messageIds], usage);
    return { answer, messageCount: rows.length };
  }
}

interface AttachmentRow {
  id: string;
  message_id: string | null;
  kind: 'upload' | 'reference';
  ref_kind: ChatReferenceKind | null;
  ref_id: string | null;
  ref_project_id: string | null;
  file_name: string | null;
  media_type: string | null;
  byte_size: string | null;
  storage_key: string | null;
}

const ATTACHMENT_SELECT = `SELECT id, message_id, kind, ref_kind, ref_id, ref_project_id, file_name, media_type, byte_size::text, storage_key
  FROM chat_attachments`;
const fileReference = (auth: AuthenticatedRequestContext) => `SELECT COALESCE(NULLIF(si.display_name_snapshot, ''), psi.last_verified_name) AS label, si.project_id, si.section_scope
  FROM ${openFiles(auth)} si JOIN physical_source_identities psi ON psi.id = si.physical_identity_id AND psi.org_id = si.org_id
 WHERE si.id = $1 AND si.org_id = $2 AND si.disconnected_at IS NULL AND NOT si.hidden_from_section`;
