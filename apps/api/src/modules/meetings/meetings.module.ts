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
  AddMeetingAttachmentRequest,
  AddMeetingAttachmentRequestSchema,
  AddMeetingRelatedItemRequest,
  AddMeetingRelatedItemRequestSchema,
  LinkMeetingTaskRequest,
  LinkMeetingTaskRequestSchema,
  UpdateMeetingContentRequest,
  UpdateMeetingContentRequestSchema
} from '@cwos/api-contracts';
import {
  DomainError,
  ScheduleItemSummary,
  TaskSummaryRecord,
  computeProjectMeetingsOrientation,
  partitionAndSortMeetings,
  sanitizeRichTextHtml
} from '@cwos/domain';
import {
  AuthContextGuard,
  AuthenticatedRequestContext,
  CurrentAuth
} from '../../common/auth/auth-context.guard';
import { DatabaseService, SqlExecutor } from '../../common/database/database.service';
import { ZodValidationPipe } from '../../common/validation/zod-validation.pipe';
import { NotifyModule, NotifyService } from '../notifications/notify.module';
import { PolicyModule, PolicyService } from '../policy/policy.module';
import { ItemReferencesModule } from '../schedule/item-references.module';
import { ItemReferencesService } from '../schedule/item-references.service';
import { ScheduleMeetingsModule, ScheduleService } from '../schedule/schedule.module';
import { TasksModule, TasksService } from '../tasks/tasks.module';

@Injectable()
export class MeetingsService {
  constructor(
    private readonly db: DatabaseService,
    private readonly policy: PolicyService,
    private readonly scheduleService: ScheduleService,
    private readonly tasksService: TasksService,
    readonly references: ItemReferencesService,
    private readonly notify: NotifyService
  ) {}

  async listMyWorkMeetings(auth: AuthenticatedRequestContext, includeCancelled = false) {
    const { items } = await this.scheduleService.listMyWorkSchedule(auth, includeCancelled);
    const meetings = items.filter((i) => i.itemKind === 'meeting');
    const partitioned = partitionAndSortMeetings(meetings, new Date().toISOString(), includeCancelled);
    return { ...partitioned };
  }

  async listProjectMeetings(
    auth: AuthenticatedRequestContext,
    projectId: string,
    includeCancelled = false
  ) {
    const { items } = await this.scheduleService.listProjectSchedule(auth, projectId, includeCancelled);
    const meetings = items.filter((i) => i.itemKind === 'meeting');
    const nowIso = new Date().toISOString();
    const partitioned = partitionAndSortMeetings(meetings, nowIso, includeCancelled);
    const orientation = computeProjectMeetingsOrientation(meetings, nowIso);
    return { ...partitioned, orientation };
  }

  async getMeetingWorkspace(auth: AuthenticatedRequestContext, meetingId: string) {
    const actor = this.policy.toActorContext(auth);
    const { item, reminders } = await this.scheduleService.getItem(auth, meetingId);
    if (item.itemKind !== 'meeting') {
      throw new DomainError('NOT_FOUND', 'Scheduled item is not a Meeting');
    }

    const [contentRes, conflictRes, taskLinkRes, attachRes, relatedRes] = await Promise.all([
      this.db.query<{
        agenda_text: string;
        minutes_text: string;
        agenda_revision: string;
        minutes_revision: string;
      }>(
        `SELECT agenda_text, minutes_text, agenda_revision::text, minutes_revision::text
           FROM continuity_schedule_items
          WHERE id = $1 AND org_id = $2`,
        [meetingId, actor.orgId]
      ),
      this.db.query<{
        id: string;
        doc_kind: 'agenda' | 'minutes';
        revision: string;
        content_html: string;
        created_at: string;
      }>(
        `SELECT id, doc_kind, revision::text, content_html, created_at::text
           FROM meeting_document_revisions
          WHERE org_id = $1 AND meeting_id = $2 AND is_conflict_copy = true
          ORDER BY created_at DESC LIMIT 10`,
        [actor.orgId, meetingId]
      ),
      this.db.query<{ task_id: string }>(
        `SELECT task_id FROM meeting_related_tasks WHERE org_id = $1 AND meeting_id = $2 ORDER BY created_at ASC`,
        [actor.orgId, meetingId]
      ),
      this.references.attachments(auth, meetingId),
      this.references.related(auth, meetingId)
    ]);

    // Hydrate Related Tasks through normal Task permissions (never leak inaccessible Tasks!)
    const relatedTasks: TaskSummaryRecord[] = [];
    for (const link of taskLinkRes.rows) {
      try {
        const detail = await this.tasksService.getTaskDetails(auth, link.task_id);
        if (detail.task.lifecycle === 'active') {
          relatedTasks.push(detail.task);
        }
      } catch {
        // Omit inaccessible or trashed Task
      }
    }

    const content = contentRes.rows[0]!;
    return {
      meeting: item,
      reminders,
      agendaHtml: content.agenda_text,
      agendaRevision: Number(content.agenda_revision),
      minutesHtml: content.minutes_text,
      minutesRevision: Number(content.minutes_revision),
      conflictRevisions: conflictRes.rows.map((r) => ({
        id: r.id,
        docKind: r.doc_kind,
        revision: Number(r.revision),
        contentHtml: r.content_html,
        createdAt: r.created_at
      })),
      relatedTasks,
      attachments: attachRes,
      relatedItems: relatedRes
    };
  }

  async updateMeetingContent(
    auth: AuthenticatedRequestContext,
    meetingId: string,
    input: UpdateMeetingContentRequest
  ) {
    const actor = this.policy.toActorContext(auth);
    if (auth.activeMembership?.orgLifecycle === 'restricted') {
      throw new DomainError('RESTRICTED_READ_ONLY', 'Meeting editing is unavailable in read-only mode');
    }

    const { item } = await this.scheduleService.getItem(auth, meetingId);
    if (item.itemKind !== 'meeting') throw new DomainError('NOT_FOUND', 'Meeting not found');
    if (!item.permissions.canEdit) {
      throw new DomainError('FORBIDDEN', 'You do not have permission to edit Agenda or Minutes');
    }

    const sanitized = sanitizeRichTextHtml(input.contentHtml);

    const result = await this.db.withTransaction(async (tx) => {
      const col = input.docKind === 'agenda' ? 'agenda_text' : 'minutes_text';
      const revCol = input.docKind === 'agenda' ? 'agenda_revision' : 'minutes_revision';

      const curRes = await tx.query<{ rev: string; before: string }>(
        `SELECT ${revCol}::text AS rev, ${col} AS before FROM continuity_schedule_items WHERE id = $1 AND org_id = $2 FOR UPDATE`,
        [meetingId, actor.orgId]
      );
      const curRev = Number(curRes.rows[0]?.rev ?? '1');

      if (input.expectedRevision !== curRev) {
        // Persist recoverable conflict copy and commit BEFORE throwing 409 CONFLICT!
        await tx.query(
          `INSERT INTO meeting_document_revisions (
             org_id, meeting_id, doc_kind, revision, content_html, is_conflict_copy, author_account_id
           ) VALUES ($1, $2, $3, $4, $5, true, $6)`,
          [actor.orgId, meetingId, input.docKind, curRev, sanitized, actor.accountId]
        );
        return { conflict: true as const };
      }

      const nextRev = curRev + 1;
      // Note: Agenda/Minutes autosave NEVER bumps communication_revision or triggers Send!
      await tx.query(
        `UPDATE continuity_schedule_items
            SET ${col} = $1, ${revCol} = $2, updated_by_account_id = $3, updated_at = now()
          WHERE id = $4 AND org_id = $5`,
        [sanitized, nextRev, actor.accountId, meetingId, actor.orgId]
      );

      await tx.query(
        `INSERT INTO meeting_document_revisions (
           org_id, meeting_id, doc_kind, revision, content_html, is_conflict_copy, author_account_id
         ) VALUES ($1, $2, $3, $4, $5, false, $6)`,
        [actor.orgId, meetingId, input.docKind, nextRev, sanitized, actor.accountId]
      );

      await this.tellMentioned(tx, actor, item, input, curRes.rows[0]?.before ?? '', sanitized);

      return {
        conflict: false as const,
        meetingId,
        docKind: input.docKind,
        contentHtml: sanitized,
        revision: nextRev
      };
    });

    if (result.conflict) {
      throw new DomainError(
        'CONFLICT',
        `${input.docKind === 'agenda' ? 'Agenda' : 'Minutes'} was updated concurrently; your draft was saved as a recoverable conflict revision`
      );
    }

    return {
      meetingId: result.meetingId,
      docKind: result.docKind,
      contentHtml: result.contentHtml,
      revision: result.revision
    };
  }

  /** Tells the people whose names were just written, if they can open the Meeting. Saving the same text again tells nobody. */
  private async tellMentioned(tx: SqlExecutor, actor: { orgId: string; accountId: string }, item: ScheduleItemSummary, input: UpdateMeetingContentRequest, before: string, after: string) {
    if (!input.mentionMembershipIds.length) return;
    const text = (html: string) => html.replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
    const times = (html: string, name: string) => text(html).split(`@${name}`).length;
    const open = await this.scheduleService.whoCanOpen(tx, actor.orgId, item.id);
    const author = (await tx.query<{ name: string }>(`SELECT COALESCE(NULLIF(btrim(display_name), ''), canonical_email) AS name FROM accounts WHERE id = $1`, [actor.accountId])).rows[0]!.name;
    for (const membershipId of new Set(input.mentionMembershipIds)) {
      const person = open.get(membershipId);
      if (!person || person.accountId === actor.accountId || times(after, person.name) <= times(before, person.name)) continue;
      await this.notify.send(tx, {
        orgId: actor.orgId, membershipId, accountId: person.accountId, category: 'meeting_mention', dedupeKey: `mention:${item.id}:${input.docKind}:${membershipId}:${crypto.randomUUID()}`,
        title: `${author} mentioned you`, body: `In the ${input.docKind === 'agenda' ? 'Agenda' : 'Minutes'} of ${item.title}`, targetKind: 'schedule_item', targetId: item.id
      });
    }
  }

  async linkRelatedTask(
    auth: AuthenticatedRequestContext,
    meetingId: string,
    input: LinkMeetingTaskRequest
  ) {
    const actor = this.policy.toActorContext(auth);
    const { item } = await this.scheduleService.getItem(auth, meetingId);
    if (!item.permissions.canEdit) {
      throw new DomainError('FORBIDDEN', 'You do not have permission to link Tasks to this Meeting');
    }
    // Verify actor can access the target Task
    await this.tasksService.getTaskDetails(auth, input.taskId);

    const id = crypto.randomUUID();
    await this.db.query(
      `INSERT INTO meeting_related_tasks (id, org_id, meeting_id, task_id, created_by_account_id)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (meeting_id, task_id) DO NOTHING`,
      [id, actor.orgId, meetingId, input.taskId, actor.accountId]
    );
    return { meetingId, taskId: input.taskId };
  }

  async unlinkRelatedTask(auth: AuthenticatedRequestContext, meetingId: string, taskId: string) {
    const actor = this.policy.toActorContext(auth);
    const { item } = await this.scheduleService.getItem(auth, meetingId);
    if (!item.permissions.canEdit) {
      throw new DomainError('FORBIDDEN', 'You do not have permission to modify Related Tasks');
    }
    // Removes ONLY the association — NEVER deletes, completes, or modifies the underlying Task!
    await this.db.query(
      `DELETE FROM meeting_related_tasks WHERE org_id = $1 AND meeting_id = $2 AND task_id = $3`,
      [actor.orgId, meetingId, taskId]
    );
    return { removedTaskId: taskId, underlyingTaskPreserved: true };
  }

  async removeRelatedItem(auth: AuthenticatedRequestContext, meetingId: string, relatedId: string) {
    const actor = this.policy.toActorContext(auth);
    const { item } = await this.scheduleService.getItem(auth, meetingId);
    if (!item.permissions.canEdit) {
      throw new DomainError('FORBIDDEN', 'You do not have permission to remove Related items');
    }
    await this.db.query(
      `DELETE FROM meeting_related_items WHERE id = $1 AND meeting_id = $2 AND org_id = $3`,
      [relatedId, meetingId, actor.orgId]
    );
    return { removedRelatedId: relatedId };
  }
}

@Controller('v1/meetings')
@UseGuards(AuthContextGuard)
export class MeetingsController {
  constructor(private readonly meetingsService: MeetingsService) {}

  @Get()
  listMyWork(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Query('includeCancelled') includeCancelled?: string
  ) {
    return this.meetingsService.listMyWorkMeetings(auth, includeCancelled === 'true');
  }

  @Get(':meetingId')
  getWorkspace(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Param('meetingId') meetingId: string
  ) {
    return this.meetingsService.getMeetingWorkspace(auth, meetingId);
  }

  @Patch(':meetingId/content')
  updateContent(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Param('meetingId') meetingId: string,
    @Body(new ZodValidationPipe(UpdateMeetingContentRequestSchema))
    body: UpdateMeetingContentRequest
  ) {
    return this.meetingsService.updateMeetingContent(auth, meetingId, body);
  }

  @Post(':meetingId/related-tasks')
  linkTask(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Param('meetingId') meetingId: string,
    @Body(new ZodValidationPipe(LinkMeetingTaskRequestSchema)) body: LinkMeetingTaskRequest
  ) {
    return this.meetingsService.linkRelatedTask(auth, meetingId, body);
  }

  @Delete(':meetingId/related-tasks/:taskId')
  unlinkTask(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Param('meetingId') meetingId: string,
    @Param('taskId') taskId: string
  ) {
    return this.meetingsService.unlinkRelatedTask(auth, meetingId, taskId);
  }

  @Post(':meetingId/attachments')
  addAttachment(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Param('meetingId') meetingId: string,
    @Body(new ZodValidationPipe(AddMeetingAttachmentRequestSchema))
    body: AddMeetingAttachmentRequest
  ) {
    return this.meetingsService.references.addAttachment(auth, meetingId, body.inclusionId);
  }

  @Delete(':meetingId/attachments/:attachmentId')
  removeAttachment(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Param('meetingId') meetingId: string,
    @Param('attachmentId') attachmentId: string
  ) {
    return this.meetingsService.references.removeAttachment(auth, meetingId, attachmentId);
  }

  @Post(':meetingId/related-items')
  addRelated(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Param('meetingId') meetingId: string,
    @Body(new ZodValidationPipe(AddMeetingRelatedItemRequestSchema))
    body: AddMeetingRelatedItemRequest
  ) {
    return this.meetingsService.references.addRelated(auth, meetingId, body);
  }

  @Delete(':meetingId/related-items/:relatedId')
  removeRelated(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Param('meetingId') meetingId: string,
    @Param('relatedId') relatedId: string
  ) {
    return this.meetingsService.removeRelatedItem(auth, meetingId, relatedId);
  }
}

@Controller('v1/projects/:projectId/meetings')
@UseGuards(AuthContextGuard)
export class ProjectMeetingsController {
  constructor(private readonly meetingsService: MeetingsService) {}

  @Get()
  list(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Param('projectId') projectId: string,
    @Query('includeCancelled') includeCancelled?: string
  ) {
    return this.meetingsService.listProjectMeetings(auth, projectId, includeCancelled === 'true');
  }
}

@Module({
  imports: [PolicyModule, NotifyModule, ScheduleMeetingsModule, ItemReferencesModule, TasksModule],
  controllers: [MeetingsController, ProjectMeetingsController],
  providers: [MeetingsService],
  exports: [MeetingsService]
})
export class MeetingsModule {}
