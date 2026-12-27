import { openFiles } from '../../common/files/open-files';
import { Body, Controller, HttpCode, Injectable, Module, Post, UseGuards } from '@nestjs/common';
import { DomainError, stripRichTextToPlainText, tellingWords, type SearchEvidenceRecord } from '@cwos/domain';
import { z } from 'zod';
import { AuthContextGuard, AuthenticatedRequestContext, CurrentAuth } from '../../common/auth/auth-context.guard';
import { DatabaseService } from '../../common/database/database.service';
import { ZodValidationPipe } from '../../common/validation/zod-validation.pipe';
import { AuthRateLimitService } from '../identity/auth-rate-limit.service';
import { PolicyModule, PolicyService } from '../policy/policy.module';
import { ScheduleMeetingsModule, ScheduleService } from '../schedule/schedule.module';
import { TaskCoreModule, TaskCoreService } from '../tasks/task-core.service';
import { AiUsageService, OpenAiAdapterBoundary, SearchAiModule, SearchAiService } from './search-ai.module';

const RecordSchema = z.object({ kind: z.enum(['note', 'meeting', 'event', 'task', 'file']), id: z.string().uuid() });
const SummariseSchema = z.object({ kind: z.enum(['note', 'meeting']), id: z.string().uuid(), requestId: z.string().uuid().optional() });
type RecordRef = z.infer<typeof RecordSchema>;
type RelatedItem = Pick<SearchEvidenceRecord, 'sourceType' | 'sourceRecordId' | 'projectId' | 'sourceTitle' | 'citableExcerptOrField' | 'section' | 'path' | 'startsAt'>;
const SUMMARY_MOST = 60_000;

/** What someone can ask about one open record: a short summary by AI, and what else belongs to it. Access is checked for every record that is read or shown. */
@Injectable()
export class RecordAiService {
  constructor(
    private readonly db: DatabaseService, private readonly policy: PolicyService, private readonly schedule: ScheduleService, private readonly tasks: TaskCoreService,
    private readonly search: SearchAiService, private readonly ai: OpenAiAdapterBoundary, private readonly usage: AiUsageService, private readonly limits: AuthRateLimitService
  ) {}

  private async note(auth: AuthenticatedRequestContext, id: string) {
    const row = (await this.db.query<{ project_id: string; title: string; content: string }>(
      `SELECT project_id, title, content FROM project_notes WHERE id = $1 AND org_id = $2 AND lifecycle = 'active'`, [id, this.policy.toActorContext(auth).orgId])).rows[0];
    if (!row || !(await this.mayRead(auth, row.project_id))) throw new DomainError('NOT_FOUND', 'This Note is not available to you');
    return row;
  }

  private async mayRead(auth: AuthenticatedRequestContext, projectId: string) {
    try {
      const { effective, projectLifecycle } = await this.policy.resolveEffectiveProjectAccess(null, auth, projectId);
      return effective.level !== 'none' && projectLifecycle !== 'trashed';
    } catch {
      return false;
    }
  }

  async summarise(auth: AuthenticatedRequestContext, input: z.infer<typeof SummariseSchema>) {
    const actor = this.policy.toActorContext(auth);
    if (auth.activeMembership!.orgLifecycle !== 'active') throw new DomainError('RESTRICTED_READ_ONLY', 'AI is not available while this Organisation is read-only.');
    let title: string, parts: Array<[string, string]>;
    if (input.kind === 'note') {
      const note = await this.note(auth, input.id);
      [title, parts] = [note.title, [['Note', note.content]]];
    } else {
      const { item } = await this.schedule.getItem(auth, input.id);
      const text = (await this.db.query<{ agenda_text: string; minutes_text: string }>(`SELECT agenda_text, minutes_text FROM continuity_schedule_items WHERE id = $1 AND org_id = $2`, [input.id, actor.orgId])).rows[0]!;
      [title, parts] = [item.title, [['Agenda', text.agenda_text], ['Minutes', text.minutes_text]]];
    }
    const sources = parts.map(([label, html]) => ({ label: `${label}: ${title}`, text: stripRichTextToPlainText(html).trim() })).filter((source) => source.text);
    if (!sources.length) throw new DomainError('VALIDATION_ERROR', 'There is no text to summarise yet.');
    if (!this.ai.configured) throw new DomainError('PRECONDITION_FAILED', 'AI is not set up for this workspace.');
    await this.limits.assertWithinLimit(`ai:record:${actor.accountId}`, 20, 600);
    const cut = sources.some((source) => source.text.length > SUMMARY_MOST);
    const { answer, usage } = await this.ai.analyse({
      task: 'Summarise this in a few short sentences or points. Include decisions, dates and open questions only if they are stated. Do not add anything that is not in the text.',
      sources: sources.map((source) => ({ ...source, text: source.text.slice(0, SUMMARY_MOST) })), files: []
    });
    await this.usage.record(actor, 'ask', input.requestId, ['summarise', input.kind, input.id, sources], usage);
    return { answer, note: cut ? 'The text is long, so only its first part was read.' : null };
  }

  /** Records that are really linked come first. The others only share words with the title, and the answer says so. */
  async related(auth: AuthenticatedRequestContext, ref: RecordRef) {
    const { title, linked } = await this.linked(auth, ref);
    const seen = new Set([ref.id, ...linked.map((item) => item.sourceRecordId)]);
    const words = tellingWords(title), found = new Map<string, { item: RelatedItem; words: number }>();
    for (const word of words) {
      const { evidence } = await this.search.searchPermittedRecords(auth, { query: word });
      for (const item of evidence) {
        if (seen.has(item.sourceRecordId)) continue;
        const known = found.get(item.sourceRecordId);
        found.set(item.sourceRecordId, { item: known?.item ?? item, words: (known?.words ?? 0) + 1 });
      }
    }
    const alike = [...found.values()].sort((a, b) => b.words - a.words).map(({ item }) => item);
    return {
      title,
      sections: ([['Linked', linked], [`Also has ${words.map((word) => `“${word}”`).join(' or ')}`, alike]] as Array<[string, RelatedItem[]]>)
        .filter(([, items]) => items.length).map(([label, items]) => ({ label, total: items.length, items: items.slice(0, 20) }))
    };
  }

  private async linked(auth: AuthenticatedRequestContext, ref: RecordRef): Promise<{ title: string; linked: RelatedItem[] }> {
    const { orgId } = this.policy.toActorContext(auth);
    const ids = async (sql: string) => (await this.db.query<{ id: string }>(sql, [ref.id, orgId])).rows.map((row) => row.id);
    const task = async (id: string): Promise<RelatedItem[]> => {
      const found = await this.tasks.getVisible(this.db.db, auth, id).catch(() => null);
      return found && found.lifecycle === 'active' ? [{ sourceType: 'task', sourceRecordId: id, projectId: found.projectId ?? undefined, sourceTitle: found.title, citableExcerptOrField: 'Task' }] : [];
    };
    const scheduled = async (id: string): Promise<RelatedItem[]> => {
      const found = await this.schedule.getItem(auth, id).catch(() => null);
      return found && found.item.lifecycle === 'active' ? [{ sourceType: found.item.itemKind, sourceRecordId: id, projectId: found.item.projectId ?? undefined, sourceTitle: found.item.title, citableExcerptOrField: found.item.itemKind === 'meeting' ? 'Meeting' : 'Event', startsAt: new Date(found.item.startsAt).toISOString() }] : [];
    };
    const files = async (identities: string): Promise<RelatedItem[]> => {
      const rows = (await this.db.query<{ id: string; project_id: string | null; section_scope: string; name: string; relative_path: string }>(
        `SELECT DISTINCT ON (si.physical_identity_id) si.id, si.project_id, si.section_scope, COALESCE(NULLIF(si.display_name_snapshot, ''), psi.last_verified_name) AS name, si.relative_path
           FROM ${openFiles(auth)} si JOIN physical_source_identities psi ON psi.id = si.physical_identity_id JOIN storage_connections sc ON sc.id = si.connection_id
          WHERE si.org_id = $2 AND si.physical_identity_id IN (${identities}) AND si.section_scope IN ('work_space', 'project_documents', 'project_library', 'organisation_library')
            AND si.disconnected_at IS NULL AND sc.disconnected_at IS NULL AND NOT si.hidden_from_section ORDER BY si.physical_identity_id, si.created_at`, [ref.id, orgId])).rows;
      const open: RelatedItem[] = [];
      for (const row of rows) if (!row.project_id || (await this.mayRead(auth, row.project_id))) open.push({ sourceType: 'file_metadata', sourceRecordId: row.id, projectId: row.project_id ?? undefined, sourceTitle: row.name, citableExcerptOrField: 'File', section: row.section_scope as RelatedItem['section'], path: row.relative_path });
      return open;
    };
    const all = async (list: string[], read: (id: string) => Promise<RelatedItem[]>) => (await Promise.all(list.map(read))).flat();

    if (ref.kind === 'note') {
      const note = await this.note(auth, ref.id);
      return { title: note.title, linked: await files(`SELECT physical_identity_id FROM project_note_attachments WHERE note_id = $1`) };
    }
    if (ref.kind === 'task') {
      const found = await this.tasks.getVisible(this.db.db, auth, ref.id);
      if (!found) throw new DomainError('NOT_FOUND', 'This Task is not available to you');
      return { title: found.title, linked: await all(await ids(`SELECT meeting_id AS id FROM meeting_related_tasks WHERE task_id = $1 AND org_id = $2`), scheduled) };
    }
    if (ref.kind === 'file') {
      const file = (await this.db.query<{ project_id: string | null; section_scope: string; owner: string | null; name: string }>(
        `SELECT si.project_id, si.section_scope, sc.owner_account_id AS owner, COALESCE(NULLIF(si.display_name_snapshot, ''), psi.last_verified_name) AS name
           FROM ${openFiles(auth)} si JOIN physical_source_identities psi ON psi.id = si.physical_identity_id JOIN storage_connections sc ON sc.id = si.connection_id WHERE si.id = $1 AND si.org_id = $2`, [ref.id, orgId])).rows[0];
      const mine = file?.section_scope === 'personal_workspace' ? file.owner === auth.accountId : file?.project_id ? await this.mayRead(auth, file.project_id) : file?.section_scope === 'organisation_library';
      if (!file || !mine) throw new DomainError('NOT_FOUND', 'This file is not available to you');
      const same = `(SELECT physical_identity_id FROM ${openFiles(auth)} WHERE id = $1 AND org_id = $2)`;
      const notes = await all(await ids(`SELECT DISTINCT note_id AS id FROM project_note_attachments WHERE physical_identity_id = ${same}`), async (id) => {
        const note = await this.note(auth, id).catch(() => null);
        return note ? [{ sourceType: 'project_note' as const, sourceRecordId: id, projectId: note.project_id, sourceTitle: note.title, citableExcerptOrField: 'Note' }] : [];
      });
      return { title: file.name, linked: [...notes, ...(await all(await ids(`SELECT DISTINCT schedule_item_id AS id FROM schedule_attachments WHERE source_identity_id = ${same}`), scheduled))] };
    }
    const { item } = await this.schedule.getItem(auth, ref.id);
    return {
      title: item.title,
      linked: [
        ...(await all(await ids(`SELECT task_id AS id FROM meeting_related_tasks WHERE meeting_id = $1 AND org_id = $2`), task)),
        ...(await all(await ids(`SELECT target_id AS id FROM meeting_related_items WHERE meeting_id = $1 AND org_id = $2 AND target_kind = 'schedule_event'`), scheduled)),
        ...(await files(`SELECT source_identity_id FROM schedule_attachments WHERE schedule_item_id = $1 UNION SELECT i.physical_identity_id FROM meeting_related_items r JOIN source_inclusions i ON i.id = r.target_id WHERE r.meeting_id = $1`))
      ]
    };
  }
}

@Controller('v1/search')
@UseGuards(AuthContextGuard)
export class RecordAiController {
  constructor(private readonly service: RecordAiService) {}

  @Post('summarise')
  @HttpCode(200)
  summarise(@CurrentAuth() auth: AuthenticatedRequestContext, @Body(new ZodValidationPipe(SummariseSchema)) body: z.infer<typeof SummariseSchema>) {
    return this.service.summarise(auth, body);
  }

  @Post('related')
  @HttpCode(200)
  related(@CurrentAuth() auth: AuthenticatedRequestContext, @Body(new ZodValidationPipe(RecordSchema)) body: RecordRef) {
    return this.service.related(auth, body);
  }
}

@Module({ imports: [PolicyModule, TaskCoreModule, ScheduleMeetingsModule, SearchAiModule], controllers: [RecordAiController], providers: [RecordAiService, AuthRateLimitService] })
export class RecordAiModule {}
