import { Global, Injectable, Module } from '@nestjs/common';
import crypto from 'node:crypto';
import {
  DomainError,
  OrganisationId,
  OrganisationLifecycle,
  OrganisationRole,
  OrgAdminAction,
  PolicyActorContext,
  asBrand,
  canPerformOrgAction
} from '@cwos/domain';
import { AuthenticatedRequestContext } from '../../common/auth/auth-context.guard';
import { DatabaseService, SqlExecutor } from '../../common/database/database.service';
import { AuditJobsModule, AuditJobsService } from '../audit-jobs/audit-jobs.module';
import { PolicyModule, PolicyService } from '../policy/policy.module';

export interface OffboardingImpactSummary {
  membershipId: string;
  affectedProjectCount: number;
  removedDirectGrantCount: number;
  removedTeamMembershipCount: number;
  unassignedTaskCount: number;
  preservedMultiAssigneeTaskCount: number;
  flaggedFutureScheduleCount: number;
  privateRecordCountUntouched: number;
}

export interface ConsolidatedNotificationItem {
  id: string;
  category: 'member_offboarded' | 'team_impact' | 'ownership_governance' | 'mandatory_security';
  title: string;
  body: string;
  targetKind: string | null;
  targetId: string | null;
  projectId: string | null;
  metadata: Record<string, unknown>;
  readAt: string | null;
  createdAt: string;
}

@Injectable()
export class ContinuityReconciliationService {
  constructor(
    private readonly db: DatabaseService,
    private readonly policy: PolicyService,
    private readonly auditJobs: AuditJobsService
  ) {}

  /**
   * Revalidates caller membership state, role, Primary Owner designation, Org lifecycle,
   * and optional fresh reauthentication INSIDE an active SERIALIZABLE/READ-COMMITTED TX using
   * row locks (FOR UPDATE) to eliminate TOCTOU race conditions with concurrent demotions/offboarding.
   */
  async assertFreshActorAuthorityInTx(
    tx: SqlExecutor,
    auth: AuthenticatedRequestContext,
    orgId: string,
    opts?: {
      action?: OrgAdminAction;
      requireReauth?: boolean;
      reauthAssertion?: string;
    }
  ): Promise<{
    actor: PolicyActorContext;
    orgLifecycle: OrganisationLifecycle;
    orgName: string;
    primaryOwnerMembershipId: string | null;
  }> {
    if (!auth.activeMembership) {
      throw new DomainError('FORBIDDEN', 'Active Organisation membership required');
    }
    if (auth.activeMembership.orgId !== orgId) {
      throw new DomainError('CROSS_ORG_ISOLATION_VIOLATION', 'Cross-organisation access denied', {
        statusCode: 404
      });
    }

    const orgRes = await tx.query<{
      id: string;
      display_name: string;
      lifecycle: OrganisationLifecycle;
      primary_owner_membership_id: string | null;
    }>(
      `SELECT id, display_name, lifecycle, primary_owner_membership_id
         FROM organisations
        WHERE id = $1
        FOR UPDATE`,
      [orgId]
    );
    if (orgRes.rows.length === 0) {
      throw new DomainError('NOT_FOUND', 'Organisation not found');
    }
    const org = orgRes.rows[0]!;

    const memRes = await tx.query<{
      id: string;
      role: OrganisationRole;
      state: 'active' | 'former';
      activation_generation: string;
    }>(
      `SELECT id, role, state, activation_generation::text
         FROM memberships
        WHERE id = $1 AND org_id = $2
        FOR UPDATE`,
      [auth.activeMembership.membershipId, orgId]
    );
    if (memRes.rows.length === 0 || memRes.rows[0]!.state !== 'active') {
      throw new DomainError('FORBIDDEN', 'Your Organisation membership is no longer active');
    }
    const mem = memRes.rows[0]!;
    if (Number(mem.activation_generation) !== auth.activeMembership.activationGeneration) {
      throw new DomainError('FORBIDDEN', 'Membership session generation is stale');
    }

    if (opts?.requireReauth) {
      if (!auth.recentlyReauthenticated || !opts.reauthAssertion?.trim()) {
        throw new DomainError(
          'REAUTH_REQUIRED',
          'Fresh reauthentication is required for this protected action'
        );
      }
    }

    const actor: PolicyActorContext = {
      accountId: auth.accountId,
      orgId: asBrand<OrganisationId>(orgId),
      membershipId: auth.activeMembership.membershipId,
      role: mem.role,
      membershipState: mem.state,
      activationGeneration: Number(mem.activation_generation),
      isPrimaryOwner: org.primary_owner_membership_id === mem.id,
      recentlyReauthenticated: auth.recentlyReauthenticated
    };

    if (opts?.action) {
      const decision = canPerformOrgAction({
        actor,
        targetOrgId: asBrand<OrganisationId>(orgId),
        orgLifecycle: org.lifecycle,
        action: opts.action
      });
      if (!decision.allowed) {
        switch (decision.code) {
          case 'DENY_REAUTH_REQUIRED':
            throw new DomainError('REAUTH_REQUIRED', decision.reason);
          case 'DENY_RESTRICTED_READ_ONLY':
            throw new DomainError('RESTRICTED_READ_ONLY', decision.reason);
          case 'DENY_ORG_PENDING_DELETION':
            throw new DomainError('ORG_PENDING_DELETION', decision.reason);
          case 'DENY_PRIMARY_OWNER_ONLY':
            throw new DomainError('PRIMARY_OWNER_REQUIRED', decision.reason);
          default:
            throw new DomainError('FORBIDDEN', decision.reason);
        }
      }
    }

    return {
      actor,
      orgLifecycle: org.lifecycle,
      orgName: org.display_name,
      primaryOwnerMembershipId: org.primary_owner_membership_id
    };
  }

  /**
   * Computes non-invasive offboarding summary for confirmation dialogs without
   * mutating state or leaking private records.
   */
  async previewMemberOffboarding(
    auth: AuthenticatedRequestContext,
    orgId: string,
    targetMembershipId: string
  ): Promise<OffboardingImpactSummary> {
    if (!auth.activeMembership || auth.activeMembership.orgId !== orgId) {
      throw new DomainError('CROSS_ORG_ISOLATION_VIOLATION', 'Cross-organisation access denied', {
        statusCode: 404
      });
    }
    const isSelf = auth.activeMembership.membershipId === targetMembershipId;
    if (!isSelf) {
      this.policy.assertOrgAction(auth, orgId, 'manage_members');
    }

    const memRes = await this.db.query<{
      id: string;
      account_id: string;
      activation_generation: string;
      state: string;
    }>(
      `SELECT id, account_id, activation_generation::text, state
         FROM memberships
        WHERE id = $1 AND org_id = $2`,
      [targetMembershipId, orgId]
    );
    if (memRes.rows.length === 0) {
      throw new DomainError('NOT_FOUND', 'Membership not found');
    }
    const mem = memRes.rows[0]!;
    const gen = Number(mem.activation_generation);

    const directGrants = await this.db.query<{ count: string }>(
      `SELECT count(*)::text AS count
         FROM project_direct_grants
        WHERE org_id = $1 AND membership_id = $2 AND member_generation = $3 AND is_active = true`,
      [orgId, targetMembershipId, gen]
    );
    const teamsCount = await this.db.query<{ count: string }>(
      `SELECT count(*)::text AS count
         FROM team_memberships tm
         JOIN org_teams ot ON ot.id = tm.team_id
        WHERE tm.org_id = $1 AND tm.membership_id = $2 AND tm.member_generation = $3
          AND tm.is_active = true AND ot.archived_at IS NULL`,
      [orgId, targetMembershipId, gen]
    );
    const affectedProjects = await this.db.query<{ count: string }>(
      `SELECT count(DISTINCT project_id)::text AS count
         FROM (
           SELECT project_id
             FROM project_direct_grants
            WHERE org_id = $1 AND membership_id = $2 AND member_generation = $3 AND is_active = true
           UNION
           SELECT project_id
             FROM project_team_members
            WHERE org_id = $1 AND membership_id = $2 AND member_generation = $3 AND is_active = true
           UNION
           SELECT plt.project_id
             FROM project_linked_teams plt
             JOIN org_teams ot ON ot.id = plt.team_id AND ot.archived_at IS NULL
             JOIN team_memberships tm ON tm.team_id = plt.team_id AND tm.is_active = true
            WHERE plt.org_id = $1 AND plt.is_active = true
              AND tm.membership_id = $2 AND tm.member_generation = $3
         ) sub`,
      [orgId, targetMembershipId, gen]
    );

    const unfinishedTasks = await this.db.query<{
      id: string;
      assigned_team_id: string | null;
      other_active_individual_count: string;
      other_active_team_member_count: string;
    }>(
      `SELECT t.id,
              t.assigned_team_id,
              (
                SELECT count(*)
                  FROM continuity_task_assignees cta2
                 WHERE cta2.task_id = t.id AND cta2.is_active = true
                   AND NOT (cta2.membership_id = $2 AND cta2.member_generation = $3)
              )::text AS other_active_individual_count,
              (
                SELECT count(*)
                  FROM team_memberships tm
                  JOIN org_teams ot ON ot.id = tm.team_id AND ot.archived_at IS NULL
                 WHERE t.assigned_team_id IS NOT NULL
                   AND tm.team_id = t.assigned_team_id
                   AND tm.is_active = true
                   AND tm.membership_id <> $2
              )::text AS other_active_team_member_count
         FROM continuity_task_records t
         JOIN continuity_task_assignees cta ON cta.task_id = t.id
        WHERE t.org_id = $1
          AND t.is_private = false
          AND t.status IN ('open', 'in_progress')
          AND cta.membership_id = $2
          AND cta.member_generation = $3
          AND cta.is_active = true`,
      [orgId, targetMembershipId, gen]
    );

    let unassignedTaskCount = 0;
    let preservedMultiAssigneeTaskCount = 0;
    for (const t of unfinishedTasks.rows) {
      const otherInd = Number(t.other_active_individual_count);
      const otherTeam = Number(t.other_active_team_member_count);
      if (otherInd === 0 && otherTeam === 0) {
        unassignedTaskCount += 1;
      } else {
        preservedMultiAssigneeTaskCount += 1;
      }
    }

    const futureSchedule = await this.db.query<{ count: string }>(
      `SELECT count(DISTINCT s.id)::text AS count
         FROM continuity_schedule_items s
         LEFT JOIN continuity_schedule_participants csp
           ON csp.schedule_item_id = s.id AND csp.is_active = true
          AND csp.membership_id = $2 AND csp.member_generation = $3
         LEFT JOIN team_memberships tm
           ON s.assigned_team_id IS NOT NULL
          AND tm.team_id = s.assigned_team_id
          AND tm.is_active = true
          AND tm.membership_id = $2
          AND tm.member_generation = $3
        WHERE s.org_id = $1
          AND s.status = 'scheduled'
          AND s.starts_at > now()
          AND (
            s.organizer_membership_id = $2
            OR (csp.id IS NOT NULL AND csp.participant_role IN ('organizer', 'required'))
            OR tm.id IS NOT NULL
          )`,
      [orgId, targetMembershipId, gen]
    );

    const privateRecords = await this.db.query<{ count: string }>(
      `SELECT (
          (SELECT count(*) FROM private_boards WHERE org_id = $1 AND owner_account_id = $2)
          + (SELECT count(*) FROM continuity_task_records WHERE org_id = $1 AND owner_account_id = $2 AND is_private = true)
        )::text AS count`,
      [orgId, mem.account_id]
    );

    return {
      membershipId: targetMembershipId,
      affectedProjectCount: Number(affectedProjects.rows[0]?.count ?? '0'),
      removedDirectGrantCount: Number(directGrants.rows[0]?.count ?? '0'),
      removedTeamMembershipCount: Number(teamsCount.rows[0]?.count ?? '0'),
      unassignedTaskCount,
      preservedMultiAssigneeTaskCount,
      flaggedFutureScheduleCount: Number(futureSchedule.rows[0]?.count ?? '0'),
      privateRecordCountUntouched: Number(privateRecords.rows[0]?.count ?? '0')
    };
  }

  /**
   * Authoritative atomic member offboarding shared across Remove from Organisation,
   * Leave [Organisation Name], and Primary Owner removal of another Owner.
   */
  async executeMemberOffboardingInTx(
    tx: SqlExecutor,
    params: {
      orgId: string;
      actorAccountId: string;
      targetMembershipId: string;
      reason: 'admin_removed' | 'self_left' | 'primary_owner_removed_owner';
      actorIsPrimaryOwner: boolean;
    }
  ): Promise<{
    offboarded: true;
    nextGeneration: number;
    impact: OffboardingImpactSummary;
  }> {
    const { orgId, actorAccountId, targetMembershipId, reason, actorIsPrimaryOwner } = params;

    const orgRes = await tx.query<{ primary_owner_membership_id: string | null }>(
      'SELECT primary_owner_membership_id FROM organisations WHERE id = $1 FOR UPDATE',
      [orgId]
    );
    if (orgRes.rows.length === 0) {
      throw new DomainError('NOT_FOUND', 'Organisation not found');
    }
    if (orgRes.rows[0]!.primary_owner_membership_id === targetMembershipId) {
      throw new DomainError(
        'PRIMARY_OWNER_REQUIRED',
        'Primary Owner must complete an accepted Primary Ownership transfer before leaving or being removed'
      );
    }

    const memRes = await tx.query<{
      id: string;
      account_id: string;
      role: OrganisationRole;
      state: 'active' | 'former';
      activation_generation: string;
      display_name: string | null;
      canonical_email: string;
    }>(
      `SELECT m.id,
              m.account_id,
              m.role,
              m.state,
              m.activation_generation::text,
              a.display_name,
              a.canonical_email::text
         FROM memberships m
         JOIN accounts a ON a.id = m.account_id
        WHERE m.id = $1 AND m.org_id = $2
        FOR UPDATE OF m`,
      [targetMembershipId, orgId]
    );
    if (memRes.rows.length === 0) {
      throw new DomainError('NOT_FOUND', 'Membership not found');
    }
    const target = memRes.rows[0]!;

    if (
      reason === 'admin_removed' &&
      target.role === 'owner' &&
      !actorIsPrimaryOwner
    ) {
      throw new DomainError(
        'PRIMARY_OWNER_REQUIRED',
        'Only the designated Primary Owner may remove another Owner'
      );
    }

    const currentGen = Number(target.activation_generation);
    if (target.state === 'former') {
      return {
        offboarded: true as const,
        nextGeneration: currentGen,
        impact: {
          membershipId: targetMembershipId,
          affectedProjectCount: 0,
          removedDirectGrantCount: 0,
          removedTeamMembershipCount: 0,
          unassignedTaskCount: 0,
          preservedMultiAssigneeTaskCount: 0,
          flaggedFutureScheduleCount: 0,
          privateRecordCountUntouched: 0
        }
      };
    }

    // Snapshot affected project count prior to cleaning grants/team rows
    const affectedProjectsRes = await tx.query<{ count: string }>(
      `SELECT count(DISTINCT project_id)::text AS count
         FROM (
           SELECT project_id
             FROM project_direct_grants
            WHERE org_id = $1 AND membership_id = $2 AND is_active = true
           UNION
           SELECT project_id
             FROM project_team_members
            WHERE org_id = $1 AND membership_id = $2 AND is_active = true
           UNION
           SELECT plt.project_id
             FROM project_linked_teams plt
             JOIN org_teams ot ON ot.id = plt.team_id AND ot.archived_at IS NULL
             JOIN team_memberships tm ON tm.team_id = plt.team_id AND tm.is_active = true
            WHERE plt.org_id = $1 AND plt.is_active = true
              AND tm.membership_id = $2
         ) sub`,
      [orgId, targetMembershipId]
    );

    const nextGeneration = currentGen + 1;

    // 1. Atomic inactivation + generation bump (prevents stale Team/Grant/Token race)
    await tx.query(
      `UPDATE memberships
          SET state = 'former',
              activation_generation = $1,
              ended_at = now(),
              row_revision = row_revision + 1,
              updated_at = now()
        WHERE id = $2`,
      [nextGeneration, targetMembershipId]
    );

    // Cancel any open ownership governance requests involving this departed member
    await tx.query(
      `UPDATE ownership_governance_requests
          SET status = 'cancelled', responded_at = now()
        WHERE org_id = $1
          AND status = 'pending'
          AND (target_membership_id = $2 OR initiated_by_membership_id = $2)`,
      [orgId, targetMembershipId]
    );

    // 2. Bump org authorization epoch + revoke active offline leases + write redaction directive
    await tx.query(
      `UPDATE organisations
          SET authorization_epoch = authorization_epoch + 1, updated_at = now()
        WHERE id = $1`,
      [orgId]
    );

    await tx.query(
      `UPDATE offline_leases
          SET revoked_at = now()
        WHERE org_id = $1 AND membership_id = $2 AND revoked_at IS NULL`,
      [orgId, targetMembershipId]
    );

    await tx.query(
      `INSERT INTO sync_change_log (org_id, owner_account_id, stream_scope, record_kind, record_id, row_revision, change_kind, redaction_reason)
       VALUES ($1, $2, 'account_private', 'project', $1, 0, 'redaction_directive', 'membership_offboarded')`,
      [orgId, target.account_id]
    );

    // 3. Remove active Team memberships, direct Project grants, individual Project Team entries, and Group placements
    const removedTeams = await tx.query<{ id: string }>(
      `UPDATE team_memberships
          SET is_active = false, removed_at = now()
        WHERE org_id = $1 AND membership_id = $2 AND is_active = true
        RETURNING id`,
      [orgId, targetMembershipId]
    );

    const removedGrants = await tx.query<{ id: string }>(
      `UPDATE project_direct_grants
          SET is_active = false, updated_at = now()
        WHERE org_id = $1 AND membership_id = $2 AND is_active = true
        RETURNING id`,
      [orgId, targetMembershipId]
    );

    await tx.query(
      `UPDATE project_team_members
          SET is_active = false
        WHERE org_id = $1 AND membership_id = $2 AND is_active = true`,
      [orgId, targetMembershipId]
    );

    await tx.query(
      `DELETE FROM project_group_members
        WHERE org_id = $1 AND membership_id = $2`,
      [orgId, targetMembershipId]
    );

    await this.policy.reconcileAccessInvalidationInTx(tx, {
      orgId,
      membershipIds: [targetMembershipId],
      reason: 'membership_offboarded'
    });

    // 4. Task Continuity (Product §6.1.2, Tech §21.1):
    // - Only unfinished shared/Org tasks ('open', 'in_progress', is_private=false)
    // - Remove departed person's individual assignment; preserve other assignees & Team links
    // - Sole assignee with no remaining active Team members becomes Unassigned
    // - Completed/cancelled tasks and private tasks remain strictly untouched!
    const activeTasksRes = await tx.query<{
      id: string;
      assigned_team_id: string | null;
    }>(
      `SELECT DISTINCT t.id, t.assigned_team_id
         FROM continuity_task_records t
         JOIN continuity_task_assignees cta ON cta.task_id = t.id
        WHERE t.org_id = $1
          AND t.is_private = false
          AND t.status IN ('open', 'in_progress')
          AND cta.membership_id = $2
          AND cta.is_active = true`,
      [orgId, targetMembershipId]
    );

    await tx.query(
      `UPDATE continuity_task_assignees cta
          SET is_active = false, removed_at = now()
         FROM continuity_task_records t
        WHERE cta.task_id = t.id
          AND t.org_id = $1
          AND t.is_private = false
          AND t.status IN ('open', 'in_progress')
          AND cta.membership_id = $2
          AND cta.is_active = true`,
      [orgId, targetMembershipId]
    );

    let unassignedTaskCount = 0;
    let preservedMultiAssigneeTaskCount = 0;
    for (const t of activeTasksRes.rows) {
      const remInd = await tx.query<{ count: string }>(
        `SELECT count(*)::text AS count
           FROM continuity_task_assignees
          WHERE task_id = $1 AND is_active = true`,
        [t.id]
      );
      let activeTeamMembers = 0;
      if (t.assigned_team_id) {
        const remTeam = await tx.query<{ count: string }>(
          `SELECT count(*)::text AS count
             FROM team_memberships tm
             JOIN org_teams ot ON ot.id = tm.team_id
            WHERE tm.team_id = $1 AND tm.is_active = true AND ot.archived_at IS NULL`,
          [t.assigned_team_id]
        );
        activeTeamMembers = Number(remTeam.rows[0]?.count ?? '0');
      }

      if (Number(remInd.rows[0]?.count ?? '0') === 0 && activeTeamMembers === 0) {
        await tx.query(
          `UPDATE continuity_task_records
              SET assignment_state = 'unassigned', row_revision = row_revision + 1, updated_at = now()
            WHERE id = $1`,
          [t.id]
        );
        unassignedTaskCount += 1;
      } else {
        preservedMultiAssigneeTaskCount += 1;
      }
    }

    // 5. Schedule / Meeting Continuity (Product §6.1.2, Tech §21.1):
    // - Preserve all future Meeting/Schedule items, agendas, and external calendar state
    // - Never silently cancel, reschedule, rewrite organiser, or queue external iTIP emails
    // - Remove departed active non-organiser participant; create bounded review flag where organiser/required/team impacted
    const futureAffectedSchedule = await tx.query<{
      id: string;
      project_id: string | null;
      title: string;
      organizer_membership_id: string;
      had_required_role: boolean;
      via_team: boolean;
    }>(
      `SELECT DISTINCT s.id,
              s.project_id,
              s.title,
              s.organizer_membership_id,
              EXISTS (
                SELECT 1 FROM continuity_schedule_participants p
                 WHERE p.schedule_item_id = s.id
                   AND p.membership_id = $2
                   AND p.is_active = true
                   AND p.participant_role IN ('organizer', 'required')
              ) AS had_required_role,
              EXISTS (
                SELECT 1
                  FROM team_memberships tm
                 WHERE s.assigned_team_id IS NOT NULL
                   AND tm.team_id = s.assigned_team_id
                   AND tm.membership_id = $2
                   AND tm.removed_at IS NOT NULL
                   AND tm.removed_at >= now() - interval '5 seconds'
              ) AS via_team
         FROM continuity_schedule_items s
         LEFT JOIN continuity_schedule_participants csp
           ON csp.schedule_item_id = s.id AND csp.membership_id = $2 AND csp.is_active = true
        WHERE s.org_id = $1
          AND s.status = 'scheduled'
          AND s.starts_at > now()
          AND (
            s.organizer_membership_id = $2
            OR csp.id IS NOT NULL
            OR s.assigned_team_id IN (
              SELECT team_id FROM team_memberships
               WHERE org_id = $1 AND membership_id = $2
                 AND removed_at IS NOT NULL AND removed_at >= now() - interval '5 seconds'
            )
          )`,
      [orgId, targetMembershipId]
    );

    await tx.query(
      `UPDATE continuity_schedule_participants csp
          SET is_active = false, removed_at = now()
         FROM continuity_schedule_items s
        WHERE csp.schedule_item_id = s.id
          AND s.org_id = $1
          AND s.status = 'scheduled'
          AND s.starts_at > now()
          AND csp.membership_id = $2
          AND csp.is_active = true
          AND csp.participant_role <> 'organizer'`,
      [orgId, targetMembershipId]
    );

    let flaggedFutureScheduleCount = 0;
    const targetDisplay = target.display_name?.trim() || target.canonical_email;
    for (const sched of futureAffectedSchedule.rows) {
      if (sched.organizer_membership_id === targetMembershipId || sched.had_required_role || sched.via_team) {
        const reviewReason =
          sched.organizer_membership_id === targetMembershipId
            ? `Organiser (${targetDisplay}) departed; assign a new organiser or adjust manually.`
            : `Required participant (${targetDisplay}) departed; review attendance without auto-cancelling.`;
        await tx.query(
          `UPDATE continuity_schedule_items
              SET needs_review = true, review_reason = $1, updated_at = now()
            WHERE id = $2`,
          [reviewReason, sched.id]
        );
        await tx.query(
          `INSERT INTO offboarding_review_flags (
             org_id, departed_membership_id, departed_generation, target_kind, target_id, project_id, summary
           ) VALUES ($1, $2, $3, 'schedule_item', $4, $5, $6)`,
          [orgId, targetMembershipId, nextGeneration, sched.id, sched.project_id, reviewReason]
        );
        flaggedFutureScheduleCount += 1;
      }
    }

    const privateUntouchedRes = await tx.query<{ count: string }>(
      `SELECT (
          (SELECT count(*) FROM private_boards WHERE org_id = $1 AND owner_account_id = $2)
          + (SELECT count(*) FROM continuity_task_records WHERE org_id = $1 AND owner_account_id = $2 AND is_private = true)
        )::text AS count`,
      [orgId, target.account_id]
    );

    const impact: OffboardingImpactSummary = {
      membershipId: targetMembershipId,
      affectedProjectCount: Number(affectedProjectsRes.rows[0]?.count ?? '0'),
      removedDirectGrantCount: removedGrants.rows.length,
      removedTeamMembershipCount: removedTeams.rows.length,
      unassignedTaskCount,
      preservedMultiAssigneeTaskCount,
      flaggedFutureScheduleCount,
      privateRecordCountUntouched: Number(privateUntouchedRes.rows[0]?.count ?? '0')
    };

    // 6. Emit ONE consolidated Owner/Admin offboarding notification per active Owner/Admin (zero spam)
    const adminsRes = await tx.query<{ id: string; account_id: string }>(
      `SELECT id, account_id
         FROM memberships
        WHERE org_id = $1 AND state = 'active' AND role IN ('admin', 'owner') AND id <> $2`,
      [orgId, targetMembershipId]
    );

    const actionVerb = reason === 'self_left' ? 'left the Organisation' : 'was removed from the Organisation';
    const noticeBody = `${targetDisplay} ${actionVerb}. ${impact.affectedProjectCount} Project path(s) updated, ${unassignedTaskCount} Task(s) unassigned, ${flaggedFutureScheduleCount} future Schedule item(s) flagged for review.`;
    for (const admin of adminsRes.rows) {
      await tx.query(
        `INSERT INTO in_app_notifications (
           id, org_id, recipient_membership_id, recipient_account_id, category, dedupe_key, title, body, target_kind, target_id, metadata
         ) VALUES ($1, $2, $3, $4, 'member_offboarded', $5, $6, $7, 'membership', $8, $9::jsonb)
         ON CONFLICT (org_id, recipient_membership_id, dedupe_key) DO NOTHING`,
        [
          crypto.randomUUID(),
          orgId,
          admin.id,
          admin.account_id,
          `member_offboarded:${targetMembershipId}:${nextGeneration}`,
          `${targetDisplay} ${reason === 'self_left' ? 'left Organisation' : 'removed from Organisation'}`,
          noticeBody,
          targetMembershipId,
          JSON.stringify(impact)
        ]
      );
    }

    await this.auditJobs.appendAudit(tx, {
      orgId,
      actorAccountId,
      targetKind: 'membership',
      targetId: targetMembershipId,
      action: reason === 'self_left' ? 'member_left_organisation' : 'member_offboarded',
      metadata: {
        reason,
        nextGeneration,
        ...impact
      }
    });

    return {
      offboarded: true as const,
      nextGeneration,
      impact
    };
  }

  /**
   * Emits ONE consolidated notification to Owner/Admin (or relevant recipients) with dedupe_key
   * so multi-Project Team updates avoid per-Project or per-Task alert storms.
   */
  async emitConsolidatedAdminNoticeInTx(
    tx: SqlExecutor,
    params: {
      orgId: string;
      category: 'team_impact' | 'ownership_governance' | 'mandatory_security';
      recipientScope: 'admins_and_owners' | 'owners_only';
      dedupeKey: string;
      title: string;
      body: string;
      targetKind?: string;
      targetId?: string;
      projectId?: string | null;
      metadata?: Record<string, unknown>;
    }
  ): Promise<void> {
    const rolesClause = params.recipientScope === 'owners_only' ? "role = 'owner'" : "role IN ('admin', 'owner')";
    const recipients = await tx.query<{ id: string; account_id: string }>(
      `SELECT id, account_id
         FROM memberships
        WHERE org_id = $1 AND state = 'active' AND ${rolesClause}`,
      [params.orgId]
    );

    for (const r of recipients.rows) {
      await tx.query(
        `INSERT INTO in_app_notifications (
           id, org_id, recipient_membership_id, recipient_account_id, category, dedupe_key, title, body, target_kind, target_id, project_id, metadata
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12::jsonb)
         ON CONFLICT (org_id, recipient_membership_id, dedupe_key) DO NOTHING`,
        [
          crypto.randomUUID(),
          params.orgId,
          r.id,
          r.account_id,
          params.category,
          params.dedupeKey,
          params.title,
          params.body,
          params.targetKind ?? null,
          params.targetId ?? null,
          params.projectId ?? null,
          JSON.stringify(params.metadata ?? {})
        ]
      );
    }
  }

  /**
   * Lists consolidated notifications for the caller while enforcing CURRENT role,
   * membership state, and Project visibility at read time (UX §40.4 / Tech §4.3).
   */
  async listConsolidatedNotifications(
    auth: AuthenticatedRequestContext
  ): Promise<{ notifications: ConsolidatedNotificationItem[] }> {
    if (!auth.activeMembership) {
      return { notifications: [] };
    }
    const { orgId, membershipId, role } = auth.activeMembership;
    const res = await this.db.query<{
      id: string;
      category: ConsolidatedNotificationItem['category'];
      title: string;
      body: string;
      target_kind: string | null;
      target_id: string | null;
      project_id: string | null;
      metadata: Record<string, unknown>;
      read_at: string | null;
      created_at: string;
    }>(
      `SELECT id,
              category,
              title,
              body,
              target_kind,
              target_id,
              project_id,
              metadata,
              read_at::text,
              created_at::text
         FROM in_app_notifications
        WHERE org_id = $1
          AND recipient_membership_id = $2
          AND recipient_account_id = $3
          AND cleared_at IS NULL
        ORDER BY created_at DESC
        LIMIT 100`,
      [orgId, membershipId, auth.accountId]
    );

    const visible: ConsolidatedNotificationItem[] = [];
    for (const row of res.rows) {
      if (
        (row.category === 'member_offboarded' || row.category === 'team_impact') &&
        role !== 'admin' &&
        role !== 'owner'
      ) {
        continue;
      }
      if (row.category === 'ownership_governance' && role !== 'owner') {
        continue;
      }
      if (row.project_id) {
        try {
          const access = await this.policy.resolveEffectiveProjectAccess(null, auth, row.project_id);
          if (access.effective.level === 'none' || access.projectLifecycle === 'trashed') {
            continue;
          }
        } catch {
          continue;
        }
      }
      visible.push({
        id: row.id,
        category: row.category,
        title: row.title,
        body: row.body,
        targetKind: row.target_kind,
        targetId: row.target_id,
        projectId: row.project_id,
        metadata: row.metadata,
        readAt: row.read_at,
        createdAt: row.created_at
      });
    }

    return { notifications: visible };
  }

  async listReviewFlags(auth: AuthenticatedRequestContext, orgId: string) {
    this.policy.assertOrgAction(auth, orgId, 'manage_members');
    const res = await this.db.query<{
      id: string;
      departed_membership_id: string;
      target_kind: string;
      target_id: string;
      project_id: string | null;
      summary: string;
      resolved_at: string | null;
      created_at: string;
    }>(
      `SELECT id,
              departed_membership_id,
              target_kind,
              target_id,
              project_id,
              summary,
              resolved_at::text,
              created_at::text
         FROM offboarding_review_flags
        WHERE org_id = $1
        ORDER BY created_at DESC`,
      [orgId]
    );
    return {
      flags: res.rows.map((r) => ({
        id: r.id,
        departedMembershipId: r.departed_membership_id,
        targetKind: r.target_kind,
        targetId: r.target_id,
        projectId: r.project_id,
        summary: r.summary,
        resolvedAt: r.resolved_at,
        createdAt: r.created_at
      }))
    };
  }
}

@Global()
@Module({
  imports: [PolicyModule, AuditJobsModule],
  providers: [ContinuityReconciliationService],
  exports: [ContinuityReconciliationService]
})
export class PeopleGovernanceSharedModule {}
