import { Body, Controller, HttpCode, Injectable, Module, Post, UseGuards } from '@nestjs/common';
import {
  DomainError, TASK_STATUS_LABELS, computeDeterministicAttention, computeDeterministicBriefing, localDateTimeInZone,
  type DeterministicAttentionTaskInput, type ScheduleItemSummary, type TaskSummaryRecord
} from '@cwos/domain';
import { z } from 'zod';
import { AuthContextGuard, AuthenticatedRequestContext, CurrentAuth } from '../../common/auth/auth-context.guard';
import { ZodValidationPipe } from '../../common/validation/zod-validation.pipe';
import { PolicyModule, PolicyService } from '../policy/policy.module';
import { ScheduleMeetingsModule, ScheduleService } from '../schedule/schedule.module';
import { TaskCoreModule, TaskCoreService } from '../tasks/task-core.service';

const isTimeZone = (zone: string) => { try { new Intl.DateTimeFormat('en', { timeZone: zone }); return true; } catch { return false; } };
const OverviewSchema = z.object({
  kind: z.enum(['brief', 'attention']), projectId: z.string().uuid().optional(), timeZone: z.string().max(100).refine(isTimeZone)
});
type OverviewRequest = z.infer<typeof OverviewSchema>;
interface OverviewItem { sourceType: 'task' | 'event' | 'meeting'; sourceRecordId: string; projectId?: string; sourceTitle: string; citableExcerptOrField: string; startsAt?: string }

/**
 * Brief Me and What Needs Attention? are lists of current records chosen by fixed rules (UX §42.4). No AI model takes part,
 * so they also work when AI is off, and they never claim that everything is fine.
 */
@Injectable()
export class WorkOverviewService {
  constructor(private readonly tasks: TaskCoreService, private readonly schedule: ScheduleService, private readonly policy: PolicyService) {}

  async overview(auth: AuthenticatedRequestContext, input: OverviewRequest) {
    const actor = this.policy.toActorContext(auth);
    const access = input.projectId ? (await this.policy.resolveEffectiveProjectAccess(null, auth, input.projectId)).effective.level : null;
    if (access === 'none') throw new DomainError('NOT_FOUND', 'This Project is not available to you');
    const today = localDateTimeInZone(new Date().toISOString(), input.timeZone).date;
    const [tasks, items] = await Promise.all([
      input.projectId ? this.tasks.listForProject(auth, input.projectId, 'active') : this.tasks.listMyWork(auth, 'active'),
      (input.projectId ? this.schedule.listProjectSchedule(auth, input.projectId, false) : this.schedule.listMyWorkSchedule(auth, false)).then((r) => r.items)
    ]);
    const taskById = new Map(tasks.map((task) => [task.id, task]));
    const itemById = new Map(items.map((item) => [item.id, item]));
    const taskInputs = tasks.map((task): DeterministicAttentionTaskInput => ({
      id: task.id, title: task.title, projectId: task.projectId, lifecycle: 'active', dueDate: task.dueDate,
      status: task.status === 'completed' ? 'done' : task.status === 'cancelled' ? 'cancelled' : 'not_started',
      // A personal Task has no assignee, and is its owner's own work.
      effectiveAssigneeAccountIds: task.effectiveAssignees.length || task.projectId ? task.effectiveAssignees.map((a) => a.accountId) : [task.ownerAccountId]
    }));
    const showTask = ({ id }: { id: string }) => this.taskItem(taskById.get(id)!);
    const showItem = ({ id }: { id: string }) => this.scheduleItem(itemById.get(id)!);
    const until = new Date(Date.parse(`${today}T00:00:00Z`) + 7 * 86_400_000).toISOString().slice(0, 10);
    const range = { from: today, to: until, timeZone: input.timeZone };

    if (input.kind === 'attention') {
      const unsent = items.filter((item) => item.organizerMembershipId === actor.membershipId && item.hasPendingSend && item.status === 'scheduled' && Date.parse(item.endsAt) > Date.now());
      const result = computeDeterministicAttention({
        viewerAccountId: actor.accountId, scope: input.projectId ? 'project' : 'my_work', todayLocalDate: today, canAssignInProject: access === 'edit' || access === 'full',
        tasks: taskInputs, unsentMeetingChanges: unsent.map((item) => ({ recordId: item.id, title: item.title }))
      });
      return this.answer(range, [
        ['Overdue', result.overdueAssigned.map(showTask)], ['Due in the next 7 days', result.dueWithinSevenDaysAssigned.map(showTask)],
        ['Not assigned to anyone', result.unassignedProjectTasks.map(showTask)], ['Changes not sent', result.actionRequiredNativeExceptions.map((e) => showItem({ id: e.recordId }))],
        ['Someone has left', items.filter((item) => item.review).map(showItem)]
      ]);
    }
    const briefing = computeDeterministicBriefing({
      viewerAccountId: actor.accountId, todayLocalDate: today, viewerTimezone: input.timeZone, tasks: taskInputs,
      scheduleItems: items.map((item) => ({
        id: item.id, title: item.title, kind: item.itemKind, cancelled: item.status === 'cancelled', isOrganiser: item.organizerMembershipId === actor.membershipId,
        // Seeing a Project item is not being invited to it. An Organisation-wide Event concerns everyone.
        invitationSent: item.myRsvpStatus !== null && item.myRsvpStatus !== 'not_sent' && item.myRsvpStatus !== 'declined' || item.isOrgWide,
        localDate: item.isAllDay ? this.allDayDate(item, today) : localDateTimeInZone(new Date(item.startsAt).toISOString(), input.timeZone).date
      }))
    });
    const overdue = computeDeterministicAttention({ viewerAccountId: actor.accountId, scope: 'my_work', todayLocalDate: today, canAssignInProject: false, tasks: taskInputs }).overdueAssigned;
    return this.answer(range, [
      ['Today: Schedule', briefing.todaySchedule.map(showItem), 'today_schedule'], ['Today: Tasks due', briefing.todayTasks.map(showTask), 'today_tasks'], ['Overdue Tasks', overdue.map(showTask), 'overdue_tasks'],
      ['Next 7 days: Schedule', briefing.nextSevenDaysSchedule.map(showItem), 'next_schedule'], ['Next 7 days: Tasks due', briefing.nextSevenDaysTasks.map(showTask)]
    ]);
  }

  /** An Event that lasts several days counts for today while it runs. */
  private allDayDate(item: ScheduleItemSummary, today: string) {
    const from = item.allDayStartDate!;
    return from < today && (item.allDayEndDate ?? from) >= today ? today : from;
  }

  private taskItem(task: TaskSummaryRecord): OverviewItem {
    return {
      sourceType: 'task', sourceRecordId: task.id, projectId: task.projectId ?? undefined, sourceTitle: task.title,
      citableExcerptOrField: [task.title, TASK_STATUS_LABELS[task.status], task.dueDate ? `due ${task.dueDate}` : '', task.projectName ?? ''].filter(Boolean).join(' · ')
    };
  }

  private scheduleItem(item: ScheduleItemSummary): OverviewItem {
    return {
      sourceType: item.itemKind, sourceRecordId: item.id, projectId: item.projectId ?? undefined, sourceTitle: item.title,
      citableExcerptOrField: [item.title, item.isAllDay ? 'all day' : '', item.location].filter(Boolean).join(' · '), startsAt: item.isAllDay ? `${item.allDayStartDate}` : new Date(item.startsAt).toISOString()
    };
  }

  private answer(range: { from: string; to: string; timeZone: string }, groups: Array<[string, OverviewItem[], string?]>) {
    return { ...range, sections: groups.filter(([, items]) => items.length).map(([label, items, key]) => ({ key, label, total: items.length, items: items.slice(0, 20) })) };
  }
}

@Controller('v1/search/overview')
@UseGuards(AuthContextGuard)
export class WorkOverviewController {
  constructor(private readonly service: WorkOverviewService) {}

  @Post()
  @HttpCode(200)
  overview(@CurrentAuth() auth: AuthenticatedRequestContext, @Body(new ZodValidationPipe(OverviewSchema)) body: OverviewRequest) {
    return this.service.overview(auth, body);
  }
}

@Module({ imports: [PolicyModule, TaskCoreModule, ScheduleMeetingsModule], controllers: [WorkOverviewController], providers: [WorkOverviewService] })
export class WorkOverviewModule {}
