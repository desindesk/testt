import { isClosedFile } from '../../common/files/open-files';
import { Body, Controller, Delete, Get, Injectable, Module, Param, ParseUUIDPipe, Put, UseGuards } from '@nestjs/common';
import { DomainError } from '@cwos/domain';
import { z } from 'zod';
import { AuthContextGuard, AuthenticatedRequestContext, CurrentAuth } from '../../common/auth/auth-context.guard';
import { DatabaseService } from '../../common/database/database.service';
import { ZodValidationPipe } from '../../common/validation/zod-validation.pipe';
import { PolicyModule, PolicyService } from '../policy/policy.module';

const EvidenceSchema = z.object({
  sourceType: z.string().max(40).optional(),
  sourceRecordId: z.string().max(100),
  projectId: z.string().uuid().optional(),
  sourceTitle: z.string().max(500).optional(),
  citableExcerptOrField: z.string().max(2000).nullable().optional(),
  section: z.enum(['work_space', 'project_documents', 'project_library', 'organisation_library']).optional(),
  startsAt: z.string().max(40).optional()
});
const TurnSchema = z.object({
  id: z.string().uuid(),
  query: z.string().min(1).max(400),
  askedAt: z.string().datetime().optional(),
  answer: z.string().max(20_000).optional(),
  fileNames: z.array(z.string().max(300)).max(10).optional(),
  /** The app was not shown this answer. Saving the conversation must not replace the stored one with the gap. */
  redacted: z.boolean().optional(),
  /** Records of the workspace the person attached to the question. */
  attached: z.array(EvidenceSchema).max(10).optional(),
  evidence: z.array(EvidenceSchema).max(100)
});
export const SaveConversationSchema = z.object({
  scopeKey: z.string().min(1).max(200),
  title: z.string().trim().min(1).max(200),
  pinned: z.boolean().default(false),
  turns: z.array(TurnSchema).max(100)
});
type SaveConversation = z.infer<typeof SaveConversationSchema>;
type Turn = z.infer<typeof TurnSchema>;

const KEEP = 500;

/**
 * Ask and Search conversations are private to one account (Product §21.6). Organisation roles give no access.
 * An old answer is a snapshot, so access to everything it cites is checked again on every read.
 */
@Injectable()
export class AskConversationsService {
  constructor(private readonly db: DatabaseService, private readonly policy: PolicyService) {}

  async list(auth: AuthenticatedRequestContext) {
    const actor = this.policy.toActorContext(auth);
    const res = await this.db.query<{ id: string; scope_key: string; title: string; pinned: boolean; turns: Turn[]; updated_at: string }>(
      `SELECT id, scope_key, title, pinned, turns, updated_at::text FROM ask_conversations
        WHERE account_id = $1 AND org_id = $2 ORDER BY pinned DESC, updated_at DESC LIMIT ${KEEP}`,
      [actor.accountId, actor.orgId]
    );
    const canOpen = await this.accessCheck(auth, res.rows.flatMap((row) => row.turns.flatMap((turn) => [turn, { ...turn, evidence: turn.attached ?? [] }])));
    let redactedTurns = 0;
    const conversations = res.rows.map((row) => ({
      id: row.id,
      scopeKey: row.scope_key,
      title: row.title,
      pinned: row.pinned,
      updatedAt: new Date(row.updated_at).toISOString(),
      turns: row.turns.map((stored) => {
        const turn = stored.attached ? { ...stored, attached: stored.attached.filter(canOpen) } : stored;
        if (turn.evidence.every(canOpen)) return turn;
        redactedTurns += 1;
        // An answer can repeat a protected name in its own words, so the whole answer goes, not only the citation.
        return { ...turn, answer: undefined, evidence: turn.evidence.filter(canOpen), redacted: true };
      })
    }));
    return { conversations, redactedTurns };
  }

  /**
   * The last questions of one conversation that AI answered, for a question that goes on with it. An answer that used something
   * this person may not open any more is left out as a whole, as in the list.
   */
  async before(auth: AuthenticatedRequestContext, id: string, upTo: string | undefined): Promise<Array<{ query: string; answer: string; evidence: Turn['evidence'] }>> {
    const actor = this.policy.toActorContext(auth);
    const stored = (await this.db.query<{ turns: Turn[] }>(`SELECT turns FROM ask_conversations WHERE id = $1 AND account_id = $2 AND org_id = $3`, [id, actor.accountId, actor.orgId])).rows[0]?.turns ?? [];
    const at = stored.findIndex((turn) => turn.id === upTo);
    const turns = (at < 0 ? stored : stored.slice(0, at)).filter((turn) => turn.answer).slice(-3);
    const canOpen = await this.accessCheck(auth, turns);
    return turns.filter((turn) => turn.evidence.every(canOpen)).map((turn) => ({ query: turn.query, answer: turn.answer!, evidence: turn.evidence }));
  }

  private async accessCheck(auth: AuthenticatedRequestContext, turns: Turn[]) {
    const actor = this.policy.toActorContext(auth);
    const evidence = turns.flatMap((turn) => turn.evidence);
    const openProjects = new Set<string>();
    for (const projectId of new Set(evidence.flatMap((e) => (e.projectId ? [e.projectId] : [])))) {
      const access = await this.policy.resolveEffectiveProjectAccess(null, auth, projectId).catch(() => null);
      if (access && access.effective.level !== 'none' && access.projectLifecycle !== 'trashed') openProjects.add(projectId);
    }
    const uuids = (kinds: string[]) => [...new Set(evidence
      .filter((e) => !e.projectId && kinds.includes(e.sourceType ?? '') && z.string().uuid().safeParse(e.sourceRecordId).success)
      .map((e) => e.sourceRecordId))];
    const open = new Set<string>();
    const keep = async (kinds: string[], sql: string, extra: unknown[] = []) => {
      const ids = uuids(kinds);
      if (!ids.length) return;
      for (const row of (await this.db.query<{ id: string }>(sql, [actor.orgId, ids, ...extra])).rows) open.add(row.id);
    };
    await keep(['task'],
      `SELECT t.id FROM continuity_task_records t WHERE t.org_id = $1 AND t.id = ANY($2::uuid[]) AND t.lifecycle = 'active'
          AND (t.owner_account_id = $3
            OR EXISTS (SELECT 1 FROM continuity_task_assignees a WHERE a.task_id = t.id AND a.membership_id = $4 AND a.is_active)
            OR EXISTS (SELECT 1 FROM continuity_task_team_assignees a JOIN team_memberships tm ON tm.team_id = a.team_id AND tm.is_active
                        WHERE a.task_id = t.id AND a.is_active AND tm.membership_id = $4))`,
      [actor.accountId, actor.membershipId]);
    await keep(['event', 'meeting'],
      `SELECT s.id FROM continuity_schedule_items s WHERE s.org_id = $1 AND s.id = ANY($2::uuid[]) AND s.lifecycle = 'active'
          AND (s.organizer_membership_id = $3 OR s.is_org_wide
            OR EXISTS (SELECT 1 FROM continuity_schedule_participants p WHERE p.schedule_item_id = s.id AND p.membership_id = $3 AND p.is_active AND p.invitation_state = 'sent')
            OR EXISTS (SELECT 1 FROM schedule_team_participants p JOIN team_memberships tm ON tm.team_id = p.team_id AND tm.is_active
                        WHERE p.schedule_item_id = s.id AND p.is_active AND p.invitation_state = 'sent' AND tm.membership_id = $3))`,
      [actor.membershipId]);
    await keep(['personal_board'],
      `SELECT id FROM private_boards WHERE org_id = $1 AND id = ANY($2::uuid[]) AND owner_account_id = $3 AND lifecycle = 'active'`, [actor.accountId]);
    await keep(['reminder'], `SELECT id FROM reminders WHERE org_id = $1 AND id = ANY($2::uuid[]) AND owner_account_id = $3 AND lifecycle = 'active'`, [actor.accountId]);
    // The rest is shared with every active Member while it exists.
    await keep(['member', 'team', 'person_contact', 'company_contact', 'file_metadata'],
      `SELECT id FROM memberships WHERE org_id = $1 AND id = ANY($2::uuid[]) AND state = 'active'
        UNION SELECT id FROM org_teams WHERE org_id = $1 AND id = ANY($2::uuid[])
        UNION SELECT id FROM person_contacts WHERE org_id = $1 AND id = ANY($2::uuid[])
        UNION SELECT id FROM company_contacts WHERE org_id = $1 AND id = ANY($2::uuid[])
        UNION SELECT id FROM source_inclusions WHERE org_id = $1 AND id = ANY($2::uuid[]) AND section_scope = 'organisation_library'
                 AND disconnected_at IS NULL AND NOT hidden_from_section`);
    // What an earlier answer says about a file goes when the folder of the file is closed to this person.
    const fileIds = [...new Set(evidence.filter((e) => e.projectId && z.string().uuid().safeParse(e.sourceRecordId).success).map((e) => e.sourceRecordId))];
    const closed = new Set(fileIds.length ? (await this.db.query<{ id: string }>(`SELECT id FROM unnest($1::uuid[]) AS id WHERE ${isClosedFile(auth, 'id')}`, [fileIds])).rows.map((row) => row.id) : []);
    return (e: Turn['evidence'][number]) =>
      !closed.has(e.sourceRecordId) && (e.sourceType === 'attachment' || (e.projectId ? openProjects.has(e.projectId) : open.has(e.sourceRecordId)));
  }

  async save(auth: AuthenticatedRequestContext, id: string, input: SaveConversation) {
    const actor = this.policy.toActorContext(auth);
    let turns = input.turns;
    if (turns.some((turn) => turn.redacted)) {
      const stored = (await this.db.query<{ turns: Turn[] }>(
        `SELECT turns FROM ask_conversations WHERE id = $1 AND account_id = $2 AND org_id = $3`, [id, actor.accountId, actor.orgId])).rows[0]?.turns ?? [];
      turns = turns.map((turn) => (turn.redacted ? stored.find((known) => known.id === turn.id) ?? { ...turn, redacted: undefined } : turn));
    }
    const res = await this.db.query<{ id: string }>(
      `INSERT INTO ask_conversations (id, org_id, account_id, scope_key, title, turns, pinned)
       VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7)
       ON CONFLICT (id) DO UPDATE SET title = EXCLUDED.title, turns = EXCLUDED.turns, pinned = EXCLUDED.pinned,
         -- A new name or a pin does not make an old conversation a recent one.
         updated_at = CASE WHEN ask_conversations.turns = EXCLUDED.turns THEN ask_conversations.updated_at ELSE now() END
         WHERE ask_conversations.account_id = $3 AND ask_conversations.org_id = $2
       RETURNING id`,
      [id, actor.orgId, actor.accountId, input.scopeKey, input.title, JSON.stringify(turns), input.pinned]
    );
    if (!res.rows[0]) throw new DomainError('NOT_FOUND', 'Conversation not found');
    return { id };
  }

  async remove(auth: AuthenticatedRequestContext, id: string) {
    const actor = this.policy.toActorContext(auth);
    await this.db.query(`DELETE FROM ask_conversations WHERE id = $1 AND account_id = $2 AND org_id = $3`, [id, actor.accountId, actor.orgId]);
    return { id, deleted: true };
  }
}

@Controller('v1/search/conversations')
@UseGuards(AuthContextGuard)
export class AskConversationsController {
  constructor(private readonly service: AskConversationsService) {}

  @Get()
  list(@CurrentAuth() auth: AuthenticatedRequestContext) {
    return this.service.list(auth);
  }

  @Put(':id')
  save(@CurrentAuth() auth: AuthenticatedRequestContext, @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(SaveConversationSchema)) body: SaveConversation) {
    return this.service.save(auth, id, body);
  }

  @Delete(':id')
  remove(@CurrentAuth() auth: AuthenticatedRequestContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.remove(auth, id);
  }
}

@Module({
  imports: [PolicyModule],
  controllers: [AskConversationsController],
  providers: [AskConversationsService],
  exports: [AskConversationsService]
})
export class AskConversationsModule {}
