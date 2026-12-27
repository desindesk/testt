import { openFiles } from '../../common/files/open-files';
import { Controller, Get, Injectable, Module, Param, Query, UseGuards } from '@nestjs/common';
import {
  computeDashboardNeedsAttention,
  computeDashboardResponsibility,
  computeDashboardTasksSummary,
  computeDashboardUpNext,
  resolveDashboardChartType
} from '@cwos/domain';
import {
  AuthContextGuard,
  AuthenticatedRequestContext,
  CurrentAuth
} from '../../common/auth/auth-context.guard';
import { DatabaseService } from '../../common/database/database.service';
import { PolicyModule, PolicyService } from '../policy/policy.module';
import { ScheduleMeetingsModule, ScheduleService } from '../schedule/schedule.module';
import { TasksModule, TasksService } from '../tasks/tasks.module';

@Injectable()
export class ProjectDashboardService {
  constructor(
    private readonly db: DatabaseService,
    private readonly policy: PolicyService,
    private readonly tasksService: TasksService,
    private readonly scheduleService: ScheduleService
  ) {}

  async getProjectDashboard(
    auth: AuthenticatedRequestContext,
    projectId: string,
    nowIso?: string
  ) {
    const actor = this.policy.toActorContext(auth);
    await this.policy.assertProjectAction(null, auth, projectId, 'view_project');

    const effectiveNowIso = nowIso ?? new Date().toISOString();
    const todayIso = effectiveNowIso.slice(0, 10);

    // Load independent sections concurrently
    const [tasksRes, scheduleRes, teamCountRes, wsFilesRes, wsConnRes, stagesRes] = await Promise.all([
      this.tasksService.listProjectTasks(auth, projectId, false),
      this.scheduleService.listProjectSchedule(auth, projectId, false),
      // Distinct Project Team Members (explicit Project Team + live linked Organisation Teams;
      // NEVER counts inherent Admin/Owner access unless they are actual Project Team members!)
      this.db.query<{ count: string }>(
        `SELECT count(DISTINCT ptm.membership_id)::text AS count
           FROM project_team_members ptm
           JOIN memberships m
             ON m.id = ptm.membership_id AND m.org_id = ptm.org_id
            AND m.state = 'active' AND m.activation_generation = ptm.member_generation
          WHERE ptm.org_id = $1 AND ptm.project_id = $2 AND ptm.is_active = true`,
        [actor.orgId, projectId]
      ),
      // Work Space visible/indexed physical files under connected roots and individually added (deduplicated by physical_identity_id; excludes folders & hidden/disconnected)
      this.db.query<{
        physical_identity_id: string;
        progress: string | null;
        stage_name: string | null;
      }>(
        `SELECT DISTINCT ON (si.physical_identity_id)
                si.physical_identity_id,
                sfc.progress,
                sfc.stage AS stage_name
           FROM ${openFiles(auth)} si
           JOIN physical_source_identities psi ON psi.id = si.physical_identity_id
           LEFT JOIN section_file_contexts sfc
             ON sfc.inclusion_id = si.id AND sfc.org_id = si.org_id
          WHERE si.org_id = $1
            AND si.project_id = $2
            AND si.section_scope = 'work_space'
            AND si.disconnected_at IS NULL
            AND si.hidden_from_section = false
            AND si.is_directory = false`,
        [actor.orgId, projectId]
      ),
      this.db.query<{ total: string; unavailable: string; last_read_at: string | null }>(
        `SELECT count(*)::text AS total,
                count(DISTINCT sc.id) FILTER (WHERE sc.connection_state <> 'connected')::text AS unavailable,
                max(psi.last_verified_at) FILTER (WHERE sc.connection_state <> 'connected')::text AS last_read_at
           FROM ${openFiles(auth)} si
           JOIN physical_source_identities psi ON psi.id = si.physical_identity_id
           JOIN storage_connections sc ON sc.id = si.connection_id AND sc.org_id = si.org_id
          WHERE si.org_id = $1 AND si.project_id = $2
            AND si.section_scope = 'work_space' AND si.disconnected_at IS NULL`,
        [actor.orgId, projectId]
      ),
      // Inactive Stages too: a file can still have one, and the colours of the others must not move.
      this.db.query<{ label: string; previous_labels: string[] }>(
        'SELECT label, previous_labels FROM org_work_space_stages WHERE org_id = $1 ORDER BY sort_order, label', [actor.orgId]
      )
    ]);

    const upNext = computeDashboardUpNext(scheduleRes.items, effectiveNowIso);
    const tasksMetrics = computeDashboardTasksSummary(tasksRes.tasks, todayIso);
    const projectTeamMemberCount = Number(teamCountRes.rows[0]?.count ?? '0');
    const responsibility = computeDashboardResponsibility(tasksRes.tasks, projectTeamMemberCount);
    const needsAttention = computeDashboardNeedsAttention(scheduleRes.items);

    // Work Space Progress (exact 5 buckets; missing -> Not set, NEVER Not Started)
    const progressCounts: Record<string, number> = {
      'Not Started': 0,
      'In Progress': 0,
      'Nearly Complete': 0,
      Complete: 0,
      'Not set': 0
    };
    const stageCounts = new Map<string, number>();
    // A renamed Stage stays one Stage, also for files that were given it before.
    const stageNow = new Map(stagesRes.rows.flatMap((s) => s.previous_labels.map((old) => [old, s.label] as const)));

    for (const f of wsFilesRes.rows) {
      // section_file_contexts.progress stores the display vocabulary (CHECK constraint, migration 0002).
      const p = f.progress?.trim() ?? '';
      const key = p in progressCounts && p !== 'Not set' ? p : 'Not set';
      progressCounts[key] = (progressCounts[key] ?? 0) + 1;

      const given = f.stage_name?.trim() || 'Not set';
      const stage = stageNow.get(given) ?? given;
      stageCounts.set(stage, (stageCounts.get(stage) ?? 0) + 1);
    }

    // In the order the studio gave its Stages, then any it no longer has, and Not set last.
    const known = stagesRes.rows.map((s) => s.label);
    const others = [...stageCounts.keys()].filter((label) => label !== 'Not set' && !known.includes(label)).sort();
    const stageBuckets = [...known, ...others, 'Not set'].flatMap((label, position) => (stageCounts.has(label) ? [{ label, count: stageCounts.get(label)!, position }] : []));
    const progressBuckets = Object.entries(progressCounts).map(([label, count]) => ({ label, count }));
    const chartType = resolveDashboardChartType(stageBuckets.length);

    const totalConnections = Number(wsConnRes.rows[0]?.total ?? '0');
    const unavailableConnections = Number(wsConnRes.rows[0]?.unavailable ?? '0');

    return {
      projectId,
      computedAt: effectiveNowIso,
      upNext,
      workSpace: {
        totalFiles: wsFilesRes.rows.length,
        hasSources: totalConnections > 0,
        coverageIncomplete: unavailableConnections > 0,
        unavailableConnections,
        lastReadAt: wsConnRes.rows[0]?.last_read_at ? new Date(wsConnRes.rows[0].last_read_at).toISOString() : null,
        chartType,
        progressBuckets,
        stageBuckets
      },
      tasks: tasksMetrics,
      responsibility,
      needsAttention
    };
  }
}

@Controller('v1/projects/:projectId/dashboard')
@UseGuards(AuthContextGuard)
export class ProjectDashboardController {
  constructor(private readonly dashboardService: ProjectDashboardService) {}

  @Get()
  getDashboard(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Param('projectId') projectId: string,
    @Query('nowIso') nowIso?: string
  ) {
    return this.dashboardService.getProjectDashboard(auth, projectId, nowIso);
  }
}

@Module({
  imports: [PolicyModule, TasksModule, ScheduleMeetingsModule],
  controllers: [ProjectDashboardController],
  providers: [ProjectDashboardService],
  exports: [ProjectDashboardService]
})
export class DashboardModule {}
