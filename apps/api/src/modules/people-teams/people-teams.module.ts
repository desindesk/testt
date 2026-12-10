import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Injectable,
  Module,
  Param,
  Patch,
  Post,
  Query,
  UseGuards
} from '@nestjs/common';
import crypto from 'node:crypto';
import {
  AddTeamMembersRequest,
  AddTeamMembersRequestSchema,
  CreateTeamRequest,
  CreateTeamRequestSchema,
  RemoveTeamMemberRequest,
  RemoveTeamMemberRequestSchema,
  RenameTeamRequest,
  RenameTeamRequestSchema,
  TeamImpactPreviewRequest,
  TeamImpactPreviewRequestSchema
} from '@cwos/api-contracts';
import {
  DomainError,
  LinkedTeamGrantInput,
  MembershipId,
  OrgTeamId,
  OrganisationId,
  OrganisationRole,
  ProjectDirectGrantInput,
  ProjectId,
  TeamMembershipChangeImpactSummary,
  TeamMembershipInput,
  asBrand,
  computeTeamMembershipChangeImpact
} from '@cwos/domain';
import {
  AuthContextGuard,
  AuthenticatedRequestContext,
  CurrentAuth
} from '../../common/auth/auth-context.guard';
import { DatabaseService, SqlExecutor } from '../../common/database/database.service';
import { ZodValidationPipe } from '../../common/validation/zod-validation.pipe';
import { AuditJobsModule, AuditJobsService } from '../audit-jobs/audit-jobs.module';
import { PolicyModule, PolicyService } from '../policy/policy.module';
import { TaskCoreModule, TaskCoreService } from '../tasks/task-core.service';
import {
  ContinuityReconciliationService,
  PeopleGovernanceSharedModule
} from './continuity-reconciliation.service';
import {
  NotificationsController,
  PeopleController,
  PeopleProfileService,
  ProfileController
} from './people-profile.service';

export interface OrgTeamListItem {
  teamId: string;
  name: string;
  activeMemberCount: number;
  archivedAt: string | null;
  restoredAt: string | null;
  rowRevision: number;
}

@Injectable()
export class PeopleTeamsService {
  constructor(
    private readonly db: DatabaseService,
    private readonly policy: PolicyService,
    private readonly auditJobs: AuditJobsService,
    private readonly continuity: ContinuityReconciliationService,
    private readonly taskCore: TaskCoreService
  ) {}

  async listTeams(
    auth: AuthenticatedRequestContext,
    opts?: { archived?: boolean; q?: string }
  ): Promise<{ teams: OrgTeamListItem[] }> {
    const actor = this.policy.toActorContext(auth);
    this.policy.assertOrgAction(auth, actor.orgId, 'view_workspace');

    const archived = opts?.archived === true;
    const term = opts?.q?.trim() ? `%${opts.q.trim().toLowerCase()}%` : null;

    const res = await this.db.query<{
      id: string;
      name: string;
      archived_at: string | null;
      restored_at: string | null;
      row_revision: string;
      active_member_count: string;
    }>(
      `SELECT ot.id,
              ot.name,
              ot.archived_at::text,
              ot.restored_at::text,
              ot.row_revision::text,
              (
                SELECT count(*)
                  FROM team_memberships tm
                  JOIN memberships m ON m.id = tm.membership_id AND m.org_id = tm.org_id
                 WHERE tm.team_id = ot.id
                   AND tm.org_id = ot.org_id
                   AND tm.is_active = true
                   AND m.state = 'active'
                   AND m.activation_generation = tm.member_generation
              )::text AS active_member_count
         FROM org_teams ot
        WHERE ot.org_id = $1
          AND (${archived ? 'ot.archived_at IS NOT NULL' : 'ot.archived_at IS NULL'})
          AND ($2::text IS NULL OR LOWER(ot.name) LIKE $2)
        ORDER BY LOWER(ot.name) ASC, ot.id ASC`,
      [actor.orgId, term]
    );

    return {
      teams: res.rows.map((r) => ({
        teamId: r.id,
        name: r.name,
        activeMemberCount: Number(r.active_member_count),
        archivedAt: r.archived_at,
        restoredAt: r.restored_at,
        rowRevision: Number(r.row_revision)
      }))
    };
  }

  async getTeamDetails(auth: AuthenticatedRequestContext, teamId: string) {
    const actor = this.policy.toActorContext(auth);
    this.policy.assertOrgAction(auth, actor.orgId, 'view_workspace');

    const teamRes = await this.db.query<{
      id: string;
      name: string;
      archived_at: string | null;
      restored_at: string | null;
      row_revision: string;
    }>(
      `SELECT id, name, archived_at::text, restored_at::text, row_revision::text
         FROM org_teams
        WHERE id = $1 AND org_id = $2`,
      [teamId, actor.orgId]
    );
    if (teamRes.rows.length === 0) {
      throw new DomainError('NOT_FOUND', 'Team not found');
    }
    const team = teamRes.rows[0]!;

    const membersRes = await this.db.query<{
      membership_id: string;
      account_id: string;
      display_name: string | null;
      canonical_email: string;
      designation: string | null;
      role: OrganisationRole;
    }>(
      `SELECT m.id AS membership_id,
              m.account_id,
              a.display_name,
              a.canonical_email::text AS canonical_email,
              a.designation,
              m.role
         FROM team_memberships tm
         JOIN memberships m ON m.id = tm.membership_id AND m.org_id = tm.org_id
         JOIN accounts a ON a.id = m.account_id
        WHERE tm.team_id = $1
          AND tm.org_id = $2
          AND tm.is_active = true
          AND m.state = 'active'
          AND m.activation_generation = tm.member_generation
        ORDER BY LOWER(COALESCE(NULLIF(btrim(a.display_name), ''), a.canonical_email::text)) ASC,
                 m.id ASC`,
      [teamId, actor.orgId]
    );

    const linkedProjectsRes = await this.db.query<{
      project_id: string;
      project_name: string;
      level: 'view' | 'edit';
    }>(
      `SELECT plt.project_id, p.name AS project_name, plt.level
         FROM project_linked_teams plt
         JOIN projects p ON p.id = plt.project_id AND p.org_id = plt.org_id
        WHERE plt.team_id = $1 AND plt.org_id = $2 AND plt.is_active = true
          AND p.lifecycle <> 'trashed'
        ORDER BY LOWER(p.name) ASC`,
      [teamId, actor.orgId]
    );

    const permittedLinkedProjects = [];
    for (const lp of linkedProjectsRes.rows) {
      try {
        const eff = await this.policy.resolveEffectiveProjectAccess(null, auth, lp.project_id);
        if (eff.effective.level !== 'none') {
          permittedLinkedProjects.push({
            projectId: lp.project_id,
            projectName: lp.project_name,
            level: lp.level
          });
        }
      } catch {
        // omit inaccessible project metadata
      }
    }

    return {
      teamId: team.id,
      name: team.name,
      archivedAt: team.archived_at,
      restoredAt: team.restored_at,
      rowRevision: Number(team.row_revision),
      members: membersRes.rows.map((r) => ({
        membershipId: r.membership_id,
        accountId: r.account_id,
        displayName: r.display_name?.trim() || r.canonical_email,
        canonicalEmail: r.canonical_email,
        designation: r.designation,
        role: r.role
      })),
      linkedProjects: permittedLinkedProjects
    };
  }

  async createTeam(auth: AuthenticatedRequestContext, name: string) {
    const actor = this.policy.toActorContext(auth);
    this.policy.assertOrgAction(auth, actor.orgId, 'manage_teams');
    const trimmed = name.trim();
    if (!trimmed) {
      throw new DomainError('VALIDATION_ERROR', 'Team name is required');
    }

    return this.db.withTransaction(async (tx) => {
      await this.continuity.assertFreshActorAuthorityInTx(tx, auth, actor.orgId, {
        action: 'manage_teams'
      });

      const teamId = crypto.randomUUID();
      await tx.query(
        `INSERT INTO org_teams (id, org_id, name, row_revision) VALUES ($1, $2, $3, 1)`,
        [teamId, actor.orgId, trimmed]
      );
      await this.auditJobs.appendAudit(tx, {
        orgId: actor.orgId,
        actorAccountId: auth.accountId,
        targetKind: 'org_team',
        targetId: teamId,
        action: 'team_created',
        metadata: { name: trimmed }
      });
      return { teamId, name: trimmed, rowRevision: 1 };
    });
  }

  async renameTeam(
    auth: AuthenticatedRequestContext,
    teamId: string,
    input: RenameTeamRequest
  ) {
    const actor = this.policy.toActorContext(auth);
    this.policy.assertOrgAction(auth, actor.orgId, 'manage_teams');
    const trimmed = input.name.trim();

    return this.db.withTransaction(async (tx) => {
      await this.continuity.assertFreshActorAuthorityInTx(tx, auth, actor.orgId, {
        action: 'manage_teams'
      });

      const existing = await tx.query<{ id: string; name: string; row_revision: string }>(
        `SELECT id, name, row_revision::text
           FROM org_teams
          WHERE id = $1 AND org_id = $2
          FOR UPDATE`,
        [teamId, actor.orgId]
      );
      if (existing.rows.length === 0) {
        throw new DomainError('NOT_FOUND', 'Team not found');
      }
      if (
        input.expectedRevision !== undefined &&
        Number(existing.rows[0]!.row_revision) !== input.expectedRevision
      ) {
        throw new DomainError('CONFLICT', 'Team changed concurrently; refresh before renaming.');
      }

      const upd = await tx.query<{ row_revision: string }>(
        `UPDATE org_teams
            SET name = $1, row_revision = row_revision + 1, updated_at = now()
          WHERE id = $2 AND org_id = $3
          RETURNING row_revision::text`,
        [trimmed, teamId, actor.orgId]
      );

      await this.auditJobs.appendAudit(tx, {
        orgId: actor.orgId,
        actorAccountId: auth.accountId,
        targetKind: 'org_team',
        targetId: teamId,
        action: 'team_renamed',
        metadata: { previousName: existing.rows[0]!.name, nextName: trimmed }
      });

      return { teamId, name: trimmed, rowRevision: Number(upd.rows[0]!.row_revision) };
    });
  }

  /**
   * Computes consolidated Team Impact Summary (Product §§6.2, 8.2; UX §35.4) without mutating state.
   */
  async previewTeamImpact(
    auth: AuthenticatedRequestContext,
    teamId: string,
    input: TeamImpactPreviewRequest
  ): Promise<TeamMembershipChangeImpactSummary> {
    const actor = this.policy.toActorContext(auth);
    this.policy.assertOrgAction(auth, actor.orgId, 'manage_teams');
    return this.computeImpactInExecutor(
      this.db.db,
      auth,
      actor.orgId,
      teamId,
      input.operation,
      input.membershipIds
    );
  }

  private async computeImpactInExecutor(
    exec: SqlExecutor,
    auth: AuthenticatedRequestContext,
    orgId: string,
    teamId: string,
    operation: 'add_members' | 'remove_member' | 'archive_team',
    targetMembershipIds?: string[]
  ): Promise<TeamMembershipChangeImpactSummary> {
    const teamRes = await exec.query<{ id: string; name: string; archived_at: string | null }>(
      `SELECT id, name, archived_at::text FROM org_teams WHERE id = $1 AND org_id = $2`,
      [teamId, orgId]
    );
    if (teamRes.rows.length === 0) {
      throw new DomainError('NOT_FOUND', 'Team not found');
    }
    const team = teamRes.rows[0]!;

    let memberRowsRes;
    if (operation === 'archive_team' || !targetMembershipIds || targetMembershipIds.length === 0) {
      memberRowsRes = await exec.query<{
        membership_id: string;
        display_name: string | null;
        canonical_email: string;
        role: OrganisationRole;
        activation_generation: string;
        is_primary: boolean;
      }>(
        `SELECT m.id AS membership_id,
                a.display_name,
                a.canonical_email::text AS canonical_email,
                m.role,
                m.activation_generation::text,
                (o.primary_owner_membership_id = m.id) AS is_primary
           FROM team_memberships tm
           JOIN memberships m ON m.id = tm.membership_id AND m.org_id = tm.org_id
           JOIN accounts a ON a.id = m.account_id
           JOIN organisations o ON o.id = m.org_id
          WHERE tm.team_id = $1 AND tm.org_id = $2 AND tm.is_active = true
            AND m.state = 'active' AND m.activation_generation = tm.member_generation`,
        [teamId, orgId]
      );
    } else {
      memberRowsRes = await exec.query<{
        membership_id: string;
        display_name: string | null;
        canonical_email: string;
        role: OrganisationRole;
        activation_generation: string;
        is_primary: boolean;
      }>(
        `SELECT m.id AS membership_id,
                a.display_name,
                a.canonical_email::text AS canonical_email,
                m.role,
                m.activation_generation::text,
                (o.primary_owner_membership_id = m.id) AS is_primary
           FROM memberships m
           JOIN accounts a ON a.id = m.account_id
           JOIN organisations o ON o.id = m.org_id
          WHERE m.org_id = $1 AND m.state = 'active' AND m.id = ANY($2::uuid[])`,
        [orgId, targetMembershipIds]
      );
    }

    const linkedRes = await exec.query<{
      project_id: string;
      project_name: string;
      level: 'view' | 'edit';
    }>(
      `SELECT plt.project_id, p.name AS project_name, plt.level
         FROM project_linked_teams plt
         JOIN projects p ON p.id = plt.project_id AND p.org_id = plt.org_id
        WHERE plt.team_id = $1 AND plt.org_id = $2 AND plt.is_active = true
          AND p.lifecycle <> 'trashed'`,
      [teamId, orgId]
    );

    const linkedProjects = [];
    for (const lp of linkedRes.rows) {
      const access = await this.policy.resolveEffectiveProjectAccess(exec, auth, lp.project_id);
      linkedProjects.push({
        projectId: asBrand<ProjectId>(lp.project_id),
        projectName: lp.project_name,
        teamLinkLevel: lp.level,
        hasViewerAccess: access.effective.level !== 'none'
      });
    }

    const projectDirectGrantsByProject = new Map<ProjectId, ProjectDirectGrantInput[]>();
    const projectLinkedTeamsByProject = new Map<ProjectId, LinkedTeamGrantInput[]>();

    for (const lp of linkedProjects) {
      const dg = await exec.query<{
        membership_id: string;
        member_generation: string;
        level: 'view' | 'edit' | 'full';
        is_active: boolean;
      }>(
        `SELECT membership_id, member_generation::text, level, is_active
           FROM project_direct_grants
          WHERE project_id = $1 AND org_id = $2`,
        [lp.projectId, orgId]
      );
      projectDirectGrantsByProject.set(
        lp.projectId,
        dg.rows.map((r) => ({
          projectId: lp.projectId,
          orgId: asBrand<OrganisationId>(orgId),
          membershipId: asBrand<MembershipId>(r.membership_id),
          memberGeneration: Number(r.member_generation),
          level: r.level,
          isActive: r.is_active
        }))
      );

      const lt = await exec.query<{
        team_id: string;
        archived_at: string | null;
        level: 'view' | 'edit';
        is_active: boolean;
      }>(
        `SELECT plt.team_id, ot.archived_at::text, plt.level, plt.is_active
           FROM project_linked_teams plt
           JOIN org_teams ot ON ot.id = plt.team_id AND ot.org_id = plt.org_id
          WHERE plt.project_id = $1 AND plt.org_id = $2`,
        [lp.projectId, orgId]
      );
      projectLinkedTeamsByProject.set(
        lp.projectId,
        lt.rows.map((r) => ({
          projectId: lp.projectId,
          orgId: asBrand<OrganisationId>(orgId),
          teamId: asBrand<OrgTeamId>(r.team_id),
          teamArchived: r.archived_at !== null,
          level: r.level,
          isActive: r.is_active
        }))
      );
    }

    const teamMembershipsByMember = new Map<MembershipId, TeamMembershipInput[]>();
    const individualPtMap = new Map<string, Set<ProjectId>>();

    for (const mem of memberRowsRes.rows) {
      const tm = await exec.query<{
        team_id: string;
        member_generation: string;
        is_active: boolean;
      }>(
        `SELECT team_id, member_generation::text, is_active
           FROM team_memberships
          WHERE org_id = $1 AND membership_id = $2`,
        [orgId, mem.membership_id]
      );
      teamMembershipsByMember.set(
        asBrand<MembershipId>(mem.membership_id),
        tm.rows.map((r) => ({
          orgId: asBrand<OrganisationId>(orgId),
          teamId: asBrand<OrgTeamId>(r.team_id),
          membershipId: asBrand<MembershipId>(mem.membership_id),
          memberGeneration: Number(r.member_generation),
          isActive: r.is_active
        }))
      );

      const ptm = await exec.query<{ project_id: string }>(
        `SELECT project_id
           FROM project_team_members
          WHERE org_id = $1 AND membership_id = $2 AND member_generation = $3 AND is_active = true`,
        [orgId, mem.membership_id, Number(mem.activation_generation)]
      );
      individualPtMap.set(
        mem.membership_id,
        new Set(ptm.rows.map((r) => asBrand<ProjectId>(r.project_id)))
      );
    }

    const activeTeamTaskCount = await this.taskCore.countActiveTeamTasks(exec, orgId, teamId);
    const futureSchedCountRes = await exec.query<{ count: string }>(
      `SELECT count(*)::text AS count
         FROM continuity_schedule_items
        WHERE org_id = $1 AND assigned_team_id = $2 AND status = 'scheduled' AND starts_at > now()`,
      [orgId, teamId]
    );

    return computeTeamMembershipChangeImpact({
      orgId: asBrand<OrganisationId>(orgId),
      orgLifecycle: auth.activeMembership!.orgLifecycle,
      teamId: asBrand<OrgTeamId>(teamId),
      teamName: team.name,
      operation,
      affectedMembers: memberRowsRes.rows.map((r) => ({
        membershipId: asBrand<MembershipId>(r.membership_id),
        displayName: r.display_name?.trim() || r.canonical_email,
        role: r.role,
        activationGeneration: Number(r.activation_generation),
        isPrimaryOwner: r.is_primary,
        hasIndividualProjectTeamEntryOnProjects: individualPtMap.get(r.membership_id)
      })),
      linkedProjects,
      projectDirectGrantsByProject,
      projectLinkedTeamsByProject,
      teamMembershipsByMember,
      activeTeamTaskCount,
      futureTeamScheduleCount: Number(futureSchedCountRes.rows[0]?.count ?? '0')
    });
  }

  /**
   * Multi-select Add active Members to an active Organisation Team.
   * Rejects pending invitees, Former Members, cross-org accounts, and archived Teams.
   */
  async addTeamMembers(
    auth: AuthenticatedRequestContext,
    teamId: string,
    input: AddTeamMembersRequest
  ) {
    const actor = this.policy.toActorContext(auth);
    this.policy.assertOrgAction(auth, actor.orgId, 'manage_teams');
    const rawIds = [
      ...(input.membershipIds ?? []),
      ...(input.membershipId ? [input.membershipId] : [])
    ];
    const uniqueIds = Array.from(new Set(rawIds));
    if (uniqueIds.length === 0) {
      throw new DomainError('VALIDATION_ERROR', 'At least one membershipId is required');
    }

    return this.db.withTransaction(async (tx) => {
      await this.continuity.assertFreshActorAuthorityInTx(tx, auth, actor.orgId, {
        action: 'manage_teams'
      });

      const teamRes = await tx.query<{ id: string; name: string; archived_at: string | null }>(
        `SELECT id, name, archived_at::text
           FROM org_teams
          WHERE id = $1 AND org_id = $2
          FOR UPDATE`,
        [teamId, actor.orgId]
      );
      if (teamRes.rows.length === 0) {
        throw new DomainError('NOT_FOUND', 'Team not found');
      }
      if (teamRes.rows[0]!.archived_at !== null) {
        throw new DomainError('PRECONDITION_FAILED', 'Restore archived Team before adding Members');
      }

      const memRes = await tx.query<{ id: string; activation_generation: string; state: string }>(
        `SELECT id, activation_generation::text, state
           FROM memberships
          WHERE org_id = $1 AND id = ANY($2::uuid[])
          FOR UPDATE`,
        [actor.orgId, uniqueIds]
      );
      if (memRes.rows.length !== uniqueIds.length || memRes.rows.some((r) => r.state !== 'active')) {
        throw new DomainError(
          'PRECONDITION_FAILED',
          'All selected users must be active Members of this Organisation'
        );
      }

      const impact = await this.computeImpactInExecutor(
        tx,
        auth,
        actor.orgId,
        teamId,
        'add_members',
        uniqueIds
      );

      const existingRes = await tx.query<{ membership_id: string }>(
        `SELECT tm.membership_id FROM team_memberships tm
          JOIN memberships m ON m.id = tm.membership_id AND m.activation_generation = tm.member_generation
          WHERE tm.org_id = $1 AND tm.team_id = $2 AND tm.is_active = true`,
        [actor.orgId, teamId]
      );
      const alreadyInTeam = new Set(existingRes.rows.map((r) => r.membership_id));

      for (const m of memRes.rows) {
        const gen = Number(m.activation_generation);
        await tx.query(
          `INSERT INTO team_memberships (org_id, team_id, membership_id, member_generation, is_active, removed_at)
           VALUES ($1, $2, $3, $4, true, NULL)
           ON CONFLICT (team_id, membership_id, member_generation)
           DO UPDATE SET is_active = true, removed_at = NULL`,
          [actor.orgId, teamId, m.id, gen]
        );
      }

      await this.taskCore.notifyTeamResponsibilityChange(tx, {
        orgId: actor.orgId,
        teamId,
        teamName: teamRes.rows[0]!.name,
        membershipIds: memRes.rows.filter((m) => !alreadyInTeam.has(m.id)).map((m) => m.id),
        change: 'joined',
        actorAccountId: auth.accountId
      });

      await tx.query(
        `UPDATE organisations SET authorization_epoch = authorization_epoch + 1, updated_at = now() WHERE id = $1`,
        [actor.orgId]
      );

      const linkedProjRes = await tx.query<{ project_id: string }>(
        `SELECT project_id FROM project_linked_teams WHERE org_id = $1 AND team_id = $2 AND is_active = true`,
        [actor.orgId, teamId]
      );
      if (linkedProjRes.rows.length > 0) {
        await this.policy.reconcileAccessInvalidationInTx(tx, {
          orgId: actor.orgId,
          projectIds: linkedProjRes.rows.map((r) => r.project_id),
          membershipIds: uniqueIds,
          reason: 'team_members_added'
        });
      }

      if (impact.affectedProjectCount > 0 || impact.activeTeamTaskCount > 0) {
        await this.continuity.emitConsolidatedAdminNoticeInTx(tx, {
          orgId: actor.orgId,
          category: 'team_impact',
          recipientScope: 'admins_and_owners',
          dedupeKey: `team_add:${teamId}:${Date.now()}`,
          title: `Members added to ${teamRes.rows[0]!.name}`,
          body: impact.summaryText,
          targetKind: 'org_team',
          targetId: teamId
        });
      }

      await this.auditJobs.appendAudit(tx, {
        orgId: actor.orgId,
        actorAccountId: auth.accountId,
        targetKind: 'org_team',
        targetId: teamId,
        action: 'team_members_added',
        metadata: { membershipIds: uniqueIds }
      });

      return { added: true as const, addedCount: memRes.rows.length, impact };
    });
  }

  /**
   * Compatibility helper preserved for single-member add callers.
   */
  addTeamMember(auth: AuthenticatedRequestContext, teamId: string, membershipId: string) {
    return this.addTeamMembers(auth, teamId, { membershipIds: [membershipId] });
  }

  /**
   * Removes an active Member from an Organisation Team while:
   * - Evaluating consolidated impact cleanly
   * - Preserving independent explicit Project grants and other linked Teams
   * - Cleaning up Project Groups only on Projects where ALL Project Team paths ended
   * - Optionally creating explicit individual Project Team + grant retention on selected Projects
   *   when explicitly approved by an actor holding Project Full Access (UX §35.4, §36.3).
   */
  async removeTeamMember(
    auth: AuthenticatedRequestContext,
    teamId: string,
    targetMembershipId: string,
    input?: RemoveTeamMemberRequest
  ) {
    const actor = this.policy.toActorContext(auth);
    this.policy.assertOrgAction(auth, actor.orgId, 'manage_teams');

    return this.db.withTransaction(async (tx) => {
      await this.continuity.assertFreshActorAuthorityInTx(tx, auth, actor.orgId, {
        action: 'manage_teams'
      });

      const teamRes = await tx.query<{ id: string; name: string }>(
        `SELECT id, name FROM org_teams WHERE id = $1 AND org_id = $2 FOR UPDATE`,
        [teamId, actor.orgId]
      );
      if (teamRes.rows.length === 0) {
        throw new DomainError('NOT_FOUND', 'Team not found');
      }

      const targetMemRes = await tx.query<{ id: string; activation_generation: string }>(
        `SELECT id, activation_generation::text
           FROM memberships
          WHERE id = $1 AND org_id = $2
          FOR UPDATE`,
        [targetMembershipId, actor.orgId]
      );
      if (targetMemRes.rows.length === 0) {
        throw new DomainError('NOT_FOUND', 'Membership not found');
      }
      const targetGen = Number(targetMemRes.rows[0]!.activation_generation);

      const impact = await this.computeImpactInExecutor(
        tx,
        auth,
        actor.orgId,
        teamId,
        'remove_member',
        [targetMembershipId]
      );

      // Retain explicit individual Project Team + access only when deliberately requested + Full Access verified
      const retainProjectIds = Array.from(new Set(input?.retainProjectIds ?? []));
      for (const projectId of retainProjectIds) {
        await this.policy.assertProjectAction(tx, auth, projectId, 'manage_project_team');
        const linkRow = await tx.query<{ level: 'view' | 'edit' }>(
          `SELECT level FROM project_linked_teams WHERE project_id = $1 AND team_id = $2 AND org_id = $3 AND is_active = true`,
          [projectId, teamId, actor.orgId]
        );
        const retainLevel = linkRow.rows[0]?.level ?? 'edit';

        await tx.query(
          `INSERT INTO project_team_members (org_id, project_id, membership_id, member_generation, is_active)
           VALUES ($1, $2, $3, $4, true)
           ON CONFLICT (project_id, membership_id, member_generation)
           DO UPDATE SET is_active = true`,
          [actor.orgId, projectId, targetMembershipId, targetGen]
        );

        await tx.query(
          `INSERT INTO project_direct_grants (org_id, project_id, membership_id, member_generation, level, is_active)
           VALUES ($1, $2, $3, $4, $5, true)
           ON CONFLICT (project_id, membership_id, member_generation)
           DO UPDATE SET
             level = CASE WHEN project_direct_grants.is_active THEN project_direct_grants.level ELSE EXCLUDED.level END,
             is_active = true,
             updated_at = now()`,
          [actor.orgId, projectId, targetMembershipId, targetGen, retainLevel]
        );
      }

      const endedMembership = await tx.query<{ id: string }>(
        `UPDATE team_memberships
            SET is_active = false, removed_at = now()
          WHERE org_id = $1 AND team_id = $2 AND membership_id = $3 AND is_active = true
          RETURNING id`,
        [actor.orgId, teamId, targetMembershipId]
      );
      if (endedMembership.rows.length > 0) {
        await this.taskCore.notifyTeamResponsibilityChange(tx, {
          orgId: actor.orgId,
          teamId,
          teamName: teamRes.rows[0]!.name,
          membershipIds: [targetMembershipId],
          change: 'left',
          actorAccountId: auth.accountId
        });
      }

      // Remove from Project Groups ONLY on projects where Member no longer has ANY active Project Team path
      const projectsWithTeam = await tx.query<{ project_id: string }>(
        `SELECT project_id FROM project_linked_teams WHERE org_id = $1 AND team_id = $2 AND is_active = true`,
        [actor.orgId, teamId]
      );
      for (const p of projectsWithTeam.rows) {
        await this.pruneProjectGroupPlacementsIfNoTeamPath(tx, actor.orgId, p.project_id, targetMembershipId, targetGen);
      }

      if (projectsWithTeam.rows.length > 0) {
        await this.policy.reconcileAccessInvalidationInTx(tx, {
          orgId: actor.orgId,
          projectIds: projectsWithTeam.rows.map((p) => p.project_id),
          membershipIds: [targetMembershipId],
          reason: 'team_member_removed'
        });
      }

      await tx.query(
        `UPDATE organisations SET authorization_epoch = authorization_epoch + 1, updated_at = now() WHERE id = $1`,
        [actor.orgId]
      );

      if (impact.affectedProjectCount > 0 || impact.activeTeamTaskCount > 0 || impact.futureTeamScheduleCount > 0) {
        await this.continuity.emitConsolidatedAdminNoticeInTx(tx, {
          orgId: actor.orgId,
          category: 'team_impact',
          recipientScope: 'admins_and_owners',
          dedupeKey: `team_rm:${teamId}:${targetMembershipId}:${Date.now()}`,
          title: `Member removed from ${teamRes.rows[0]!.name}`,
          body: impact.summaryText,
          targetKind: 'org_team',
          targetId: teamId
        });
      }

      await this.auditJobs.appendAudit(tx, {
        orgId: actor.orgId,
        actorAccountId: auth.accountId,
        targetKind: 'org_team',
        targetId: teamId,
        action: 'team_member_removed',
        metadata: { membershipId: targetMembershipId, retainedProjectIds: retainProjectIds }
      });

      return { removed: true as const, retainedProjectIds: retainProjectIds, impact };
    });
  }

  private async pruneProjectGroupPlacementsIfNoTeamPath(
    tx: SqlExecutor,
    orgId: string,
    projectId: string,
    membershipId: string,
    generation: number
  ): Promise<void> {
    const hasPathRes = await tx.query<{ has_path: boolean }>(
      `SELECT (
          EXISTS (
            SELECT 1 FROM project_team_members ptm
             WHERE ptm.org_id = $1 AND ptm.project_id = $2
               AND ptm.membership_id = $3 AND ptm.member_generation = $4 AND ptm.is_active = true
          )
          OR EXISTS (
            SELECT 1 FROM project_linked_teams plt
              JOIN org_teams ot ON ot.id = plt.team_id AND ot.archived_at IS NULL
              JOIN team_memberships tm ON tm.team_id = plt.team_id AND tm.is_active = true
             WHERE plt.org_id = $1 AND plt.project_id = $2 AND plt.is_active = true
               AND tm.membership_id = $3 AND tm.member_generation = $4
          )
        ) AS has_path`,
      [orgId, projectId, membershipId, generation]
    );
    if (!hasPathRes.rows[0]?.has_path) {
      await tx.query(
        `DELETE FROM project_group_members
          WHERE org_id = $1 AND project_id = $2 AND membership_id = $3`,
        [orgId, projectId, membershipId]
      );
    }
  }

  /**
   * Archiving an Organisation Team disables active Team-derived Project links & assignment participation
   * while preserving Team history. Restoring NEVER silently reinstates prior Project links or Task/Schedule assignments.
   */
  async archiveTeam(auth: AuthenticatedRequestContext, teamId: string) {
    const actor = this.policy.toActorContext(auth);
    this.policy.assertOrgAction(auth, actor.orgId, 'manage_teams');

    return this.db.withTransaction(async (tx) => {
      await this.continuity.assertFreshActorAuthorityInTx(tx, auth, actor.orgId, {
        action: 'manage_teams'
      });

      const teamRes = await tx.query<{ id: string; name: string; archived_at: string | null }>(
        `SELECT id, name, archived_at::text
           FROM org_teams
          WHERE id = $1 AND org_id = $2
          FOR UPDATE`,
        [teamId, actor.orgId]
      );
      if (teamRes.rows.length === 0) {
        throw new DomainError('NOT_FOUND', 'Team not found');
      }
      if (teamRes.rows[0]!.archived_at !== null) {
        return { archived: true as const, alreadyArchived: true };
      }

      const impact = await this.computeImpactInExecutor(
        tx,
        auth,
        actor.orgId,
        teamId,
        'archive_team'
      );

      await tx.query(
        `UPDATE org_teams
            SET archived_at = now(),
                archived_by_membership_id = $1,
                row_revision = row_revision + 1,
                updated_at = now()
          WHERE id = $2 AND org_id = $3`,
        [actor.membershipId, teamId, actor.orgId]
      );

      const affectedProjects = await tx.query<{ project_id: string }>(
        `UPDATE project_linked_teams
            SET is_active = false
          WHERE team_id = $1 AND org_id = $2 AND is_active = true
          RETURNING project_id`,
        [teamId, actor.orgId]
      );

      // Prune Project Group memberships for members who no longer participate in each affected Project
      const activeTeamMembers = await tx.query<{ membership_id: string; member_generation: string }>(
        `SELECT membership_id, member_generation::text
           FROM team_memberships
          WHERE org_id = $1 AND team_id = $2 AND is_active = true`,
        [actor.orgId, teamId]
      );
      for (const proj of affectedProjects.rows) {
        for (const tm of activeTeamMembers.rows) {
          await this.pruneProjectGroupPlacementsIfNoTeamPath(
            tx,
            actor.orgId,
            proj.project_id,
            tm.membership_id,
            Number(tm.member_generation)
          );
        }
      }

      // End every Task assignment this Team holds. Finished Tasks keep the Team's name as history only,
      // so restoring the Team can never revive a former assignment.
      await this.taskCore.notifyTeamResponsibilityChange(tx, {
        orgId: actor.orgId,
        teamId,
        teamName: teamRes.rows[0]!.name,
        membershipIds: activeTeamMembers.rows.map((m) => m.membership_id),
        change: 'archived',
        actorAccountId: auth.accountId
      });
      await this.taskCore.endTeamAssignments(tx, actor.orgId, teamId);

      // Flag future scheduled Team Meetings/Events for organiser review without cancelling/rescheduling;
      // detach assigned_team_id so restoring the Team later will NEVER silently reinstate old Schedule links.
      await tx.query(
        `UPDATE continuity_schedule_items
            SET assigned_team_id = NULL,
                needs_review = true,
                review_reason = $1,
                updated_at = now()
          WHERE org_id = $2 AND assigned_team_id = $3 AND status = 'scheduled' AND starts_at > now()`,
        [`Team "${teamRes.rows[0]!.name}" was archived; review schedule participation manually.`, actor.orgId, teamId]
      );

      await tx.query(
        `UPDATE organisations SET authorization_epoch = authorization_epoch + 1, updated_at = now() WHERE id = $1`,
        [actor.orgId]
      );

      if (affectedProjects.rows.length > 0) {
        await this.policy.reconcileAccessInvalidationInTx(tx, {
          orgId: actor.orgId,
          projectIds: affectedProjects.rows.map((p) => p.project_id),
          reason: 'team_archived'
        });
      }

      if (impact.requiresConfirmation) {
        await this.continuity.emitConsolidatedAdminNoticeInTx(tx, {
          orgId: actor.orgId,
          category: 'team_impact',
          recipientScope: 'admins_and_owners',
          dedupeKey: `team_archive:${teamId}:${Date.now()}`,
          title: `Team archived: ${teamRes.rows[0]!.name}`,
          body: impact.summaryText,
          targetKind: 'org_team',
          targetId: teamId
        });
      }

      await this.auditJobs.appendAudit(tx, {
        orgId: actor.orgId,
        actorAccountId: auth.accountId,
        targetKind: 'org_team',
        targetId: teamId,
        action: 'team_archived',
        metadata: { disabledProjectLinks: affectedProjects.rows.length }
      });

      return { archived: true as const, impact };
    });
  }

  /**
   * Restores an archived Organisation Team into People -> Teams.
   * Deliberately does NOT re-enable former Project links, Project Access, Task or Schedule assignments.
   */
  async restoreTeam(auth: AuthenticatedRequestContext, teamId: string) {
    const actor = this.policy.toActorContext(auth);
    this.policy.assertOrgAction(auth, actor.orgId, 'manage_teams');

    return this.db.withTransaction(async (tx) => {
      await this.continuity.assertFreshActorAuthorityInTx(tx, auth, actor.orgId, {
        action: 'manage_teams'
      });

      const teamRes = await tx.query<{ id: string; archived_at: string | null }>(
        `SELECT id, archived_at::text
           FROM org_teams
          WHERE id = $1 AND org_id = $2
          FOR UPDATE`,
        [teamId, actor.orgId]
      );
      if (teamRes.rows.length === 0) {
        throw new DomainError('NOT_FOUND', 'Team not found');
      }
      if (teamRes.rows[0]!.archived_at === null) {
        return { restored: true as const, relinkedProjectsCount: 0 };
      }

      await tx.query(
        `UPDATE org_teams
            SET archived_at = NULL,
                restored_at = now(),
                row_revision = row_revision + 1,
                updated_at = now()
          WHERE id = $1 AND org_id = $2`,
        [teamId, actor.orgId]
      );

      await this.auditJobs.appendAudit(tx, {
        orgId: actor.orgId,
        actorAccountId: auth.accountId,
        targetKind: 'org_team',
        targetId: teamId,
        action: 'team_restored',
        metadata: { reactivatedFormerLinks: false }
      });

      return { restored: true as const, relinkedProjectsCount: 0 };
    });
  }
}

@Controller('v1/teams')
@UseGuards(AuthContextGuard)
export class PeopleTeamsController {
  constructor(private readonly service: PeopleTeamsService) {}

  @Get()
  listActive(@CurrentAuth() auth: AuthenticatedRequestContext, @Query('q') q?: string) {
    return this.service.listTeams(auth, { archived: false, q });
  }

  @Get('archived')
  listArchived(@CurrentAuth() auth: AuthenticatedRequestContext, @Query('q') q?: string) {
    return this.service.listTeams(auth, { archived: true, q });
  }

  @Get(':teamId')
  getDetails(@CurrentAuth() auth: AuthenticatedRequestContext, @Param('teamId') teamId: string) {
    return this.service.getTeamDetails(auth, teamId);
  }

  @Post()
  create(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Body(new ZodValidationPipe(CreateTeamRequestSchema)) body: CreateTeamRequest
  ) {
    return this.service.createTeam(auth, body.name);
  }

  @Patch(':teamId')
  rename(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Param('teamId') teamId: string,
    @Body(new ZodValidationPipe(RenameTeamRequestSchema)) body: RenameTeamRequest
  ) {
    return this.service.renameTeam(auth, teamId, body);
  }

  @Post(':teamId/impact')
  @HttpCode(HttpStatus.OK)
  previewImpact(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Param('teamId') teamId: string,
    @Body(new ZodValidationPipe(TeamImpactPreviewRequestSchema)) body: TeamImpactPreviewRequest
  ) {
    return this.service.previewTeamImpact(auth, teamId, body);
  }

  @Post(':teamId/members')
  addMembers(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Param('teamId') teamId: string,
    @Body(new ZodValidationPipe(AddTeamMembersRequestSchema)) body: AddTeamMembersRequest
  ) {
    return this.service.addTeamMembers(auth, teamId, body);
  }

  @Delete(':teamId/members/:membershipId')
  @HttpCode(HttpStatus.OK)
  removeMemberDelete(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Param('teamId') teamId: string,
    @Param('membershipId') membershipId: string,
    @Body(new ZodValidationPipe(RemoveTeamMemberRequestSchema.optional()))
    body?: RemoveTeamMemberRequest
  ) {
    return this.service.removeTeamMember(auth, teamId, membershipId, body);
  }

  @Post(':teamId/members/:membershipId/remove')
  @HttpCode(HttpStatus.OK)
  removeMemberPost(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Param('teamId') teamId: string,
    @Param('membershipId') membershipId: string,
    @Body(new ZodValidationPipe(RemoveTeamMemberRequestSchema.optional()))
    body?: RemoveTeamMemberRequest
  ) {
    return this.service.removeTeamMember(auth, teamId, membershipId, body);
  }

  @Post(':teamId/archive')
  @HttpCode(HttpStatus.OK)
  archive(@CurrentAuth() auth: AuthenticatedRequestContext, @Param('teamId') teamId: string) {
    return this.service.archiveTeam(auth, teamId);
  }

  @Post(':teamId/restore')
  @HttpCode(HttpStatus.OK)
  restore(@CurrentAuth() auth: AuthenticatedRequestContext, @Param('teamId') teamId: string) {
    return this.service.restoreTeam(auth, teamId);
  }
}

@Module({
  imports: [PolicyModule, AuditJobsModule, TaskCoreModule, PeopleGovernanceSharedModule],
  controllers: [
    PeopleTeamsController,
    PeopleController,
    ProfileController,
    NotificationsController
  ],
  providers: [PeopleTeamsService, PeopleProfileService],
  exports: [PeopleTeamsService, PeopleProfileService]
})
export class PeopleTeamsModule {}
