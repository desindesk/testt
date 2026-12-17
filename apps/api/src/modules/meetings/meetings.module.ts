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
import { DatabaseService } from '../../common/database/database.service';
import { ZodValidationPipe } from '../../common/validation/zod-validation.pipe';
import { PolicyModule, PolicyService } from '../policy/policy.module';
import { ScheduleMeetingsModule, ScheduleService } from '../schedule/schedule.module';
import { TasksModule, TasksService } from '../tasks/tasks.module';

@Injectable()
export class MeetingsService {
  constructor(
    private readonly db: DatabaseService,
    private readonly policy: PolicyService,
    private readonly scheduleService: ScheduleService,
    private readonly tasksService: TasksService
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
      this.db.query<{ id: string; source_identity_id: string; display_name_snapshot: string; created_at: string }>(
        `SELECT id, source_identity_id, display_name_snapshot, created_at::text
           FROM schedule_attachments
          WHERE org_id = $1 AND schedule_item_id = $2
          ORDER BY created_at ASC`,
        [actor.orgId, meetingId]
      ),
      this.db.query<{
        id: string;
        target_kind: string;
        target_id: string;
        display_label_snapshot: string;
        created_at: string;
      }>(
        `SELECT id, target_kind, target_id, display_label_snapshot, created_at::text
           FROM meeting_related_items
          WHERE org_id = $1 AND meeting_id = $2
          ORDER BY created_at ASC`,
        [actor.orgId, meetingId]
      )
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
      attachments: attachRes.rows.map((a) => ({
        id: a.id,
        sourceIdentityId: a.source_identity_id,
        displayName: a.display_name_snapshot,
        createdAt: a.created_at
      })),
      relatedItems: relatedRes.rows.map((r) => ({
        id: r.id,
        targetKind: r.target_kind,
        targetId: r.target_id,
        displayLabel: r.display_label_snapshot,
        createdAt: r.created_at
      }))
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

      const curRes = await tx.query<{ rev: string }>(
        `SELECT ${revCol}::text AS rev FROM continuity_schedule_items WHERE id = $1 AND org_id = $2 FOR UPDATE`,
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

  async addAttachment(
    auth: AuthenticatedRequestContext,
    meetingId: string,
    input: AddMeetingAttachmentRequest
  ) {
    const actor = this.policy.toActorContext(auth);
    const { item } = await this.scheduleService.getItem(auth, meetingId);
    if (!item.permissions.canEdit) {
      throw new DomainError('FORBIDDEN', 'You do not have permission to add attachments');
    }
    const id = crypto.randomUUID();
    await this.db.query(
      `INSERT INTO physical_source_identities (
         id, org_id, provider_kind, provider_object_id, last_verified_name
       )
       VALUES ($1, $2, 'local_fs', $3, $4)
       ON CONFLICT (id) DO NOTHING`,
      [input.sourceIdentityId, actor.orgId, `meeting-upload:${input.sourceIdentityId}`, input.displayNameSnapshot]
    );
    await this.db.query(
      `INSERT INTO schedule_attachments (id, org_id, schedule_item_id, source_identity_id, display_name_snapshot, created_by_account_id)
       VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (schedule_item_id, source_identity_id) DO NOTHING`,
      [id, actor.orgId, meetingId, input.sourceIdentityId, input.displayNameSnapshot, actor.accountId]
    );
    return { id, sourceIdentityId: input.sourceIdentityId };
  }

  async removeAttachment(auth: AuthenticatedRequestContext, meetingId: string, attachmentId: string) {
    const actor = this.policy.toActorContext(auth);
    const { item } = await this.scheduleService.getItem(auth, meetingId);
    if (!item.permissions.canEdit) {
      throw new DomainError('FORBIDDEN', 'You do not have permission to remove attachments');
    }
    // Never deletes the physical file!
    await this.db.query(
      `DELETE FROM schedule_attachments WHERE id = $1 AND schedule_item_id = $2 AND org_id = $3`,
      [attachmentId, meetingId, actor.orgId]
    );
    return { removedAttachmentId: attachmentId, physicalFilePreserved: true };
  }

  async addRelatedItem(
    auth: AuthenticatedRequestContext,
    meetingId: string,
    input: AddMeetingRelatedItemRequest
  ) {
    const actor = this.policy.toActorContext(auth);
    const { item } = await this.scheduleService.getItem(auth, meetingId);
    if (!item.permissions.canEdit) {
      throw new DomainError('FORBIDDEN', 'You do not have permission to add Related items');
    }
    const id = crypto.randomUUID();
    await this.db.query(
      `INSERT INTO meeting_related_items (id, org_id, meeting_id, target_kind, target_id, display_label_snapshot, created_by_account_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       ON CONFLICT (meeting_id, target_kind, target_id) DO NOTHING`,
      [id, actor.orgId, meetingId, input.targetKind, input.targetId, input.displayLabelSnapshot, actor.accountId]
    );
    return { id, targetKind: input.targetKind, targetId: input.targetId };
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
    return this.meetingsService.addAttachment(auth, meetingId, body);
  }

  @Delete(':meetingId/attachments/:attachmentId')
  removeAttachment(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Param('meetingId') meetingId: string,
    @Param('attachmentId') attachmentId: string
  ) {
    return this.meetingsService.removeAttachment(auth, meetingId, attachmentId);
  }

  @Post(':meetingId/related-items')
  addRelated(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Param('meetingId') meetingId: string,
    @Body(new ZodValidationPipe(AddMeetingRelatedItemRequestSchema))
    body: AddMeetingRelatedItemRequest
  ) {
    return this.meetingsService.addRelatedItem(auth, meetingId, body);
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
  imports: [PolicyModule, ScheduleMeetingsModule, TasksModule],
  controllers: [MeetingsController, ProjectMeetingsController],
  providers: [MeetingsService],
  exports: [MeetingsService]
})
export class MeetingsModule {}
