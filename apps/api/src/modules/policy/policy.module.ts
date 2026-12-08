import { Injectable, Module } from '@nestjs/common';
import {
  AccountId,
  DomainError,
  EffectiveProjectAccessResult,
  LinkedTeamGrantInput,
  MembershipId,
  MembershipState,
  OrgAdminAction,
  OrgTeamId,
  OrganisationId,
  OrganisationLifecycle,
  OrganisationRole,
  PhysicalOperationKind,
  PolicyActorContext,
  PolicyDecision,
  PrivateRecordKind,
  ProjectAccessLevel,
  ProjectAction,
  ProjectDirectGrantInput,
  ProjectId,
  ProjectLifecycle,
  ProviderAuthoritySnapshot,
  TeamMembershipInput,
  asBrand,
  canAccessExport,
  canAccessPrivateRecord,
  canPerformOrgAction,
  canPerformPhysicalStorageAction,
  canPerformProjectAction,
  evaluateEffectiveProjectAccess
} from '@cwos/domain';
import { SqlExecutor } from '@cwos/database';
import { AuthenticatedRequestContext } from '../../common/auth/auth-context.guard';
import { DatabaseService } from '../../common/database/database.service';

@Injectable()
export class PolicyService {
  constructor(private readonly db: DatabaseService) {}

  toActorContext(auth: AuthenticatedRequestContext): PolicyActorContext {
    if (!auth.activeMembership) {
      throw new DomainError('FORBIDDEN', 'Active Organisation membership required');
    }
    return {
      accountId: auth.accountId,
      orgId: auth.activeMembership.orgId,
      membershipId: auth.activeMembership.membershipId,
      role: auth.activeMembership.role,
      membershipState: auth.activeMembership.membershipState,
      activationGeneration: auth.activeMembership.activationGeneration,
      isPrimaryOwner: auth.activeMembership.isPrimaryOwner,
      recentlyReauthenticated: auth.recentlyReauthenticated
    };
  }

  assertOrgAction(
    auth: AuthenticatedRequestContext,
    targetOrgId: string,
    action: OrgAdminAction
  ): void {
    const actor = this.toActorContext(auth);
    const decision = canPerformOrgAction({
      actor,
      targetOrgId: asBrand<OrganisationId>(targetOrgId),
      orgLifecycle: auth.activeMembership!.orgLifecycle,
      action
    });
    this.throwIfDenied(decision);
  }

  async resolveEffectiveProjectAccess(
    tx: SqlExecutor | null,
    auth: AuthenticatedRequestContext,
    projectId: string
  ): Promise<{
    effective: EffectiveProjectAccessResult;
    projectOrgId: string;
    projectLifecycle: ProjectLifecycle;
  }> {
    const executor = tx ?? this.db.db;
    const actor = this.toActorContext(auth);

    const projRes = await executor.query<{
      id: string;
      org_id: string;
      lifecycle: ProjectLifecycle;
    }>('SELECT id, org_id, lifecycle FROM projects WHERE id = $1', [projectId]);

    if (projRes.rows.length === 0) {
      throw new DomainError('NOT_FOUND', 'Project not found or inaccessible');
    }
    const project = projRes.rows[0]!;

    // Cross-org isolation: neutral 404/403 without leaking project existence
    if (project.org_id !== actor.orgId) {
      throw new DomainError('NOT_FOUND', 'Project not found or inaccessible');
    }

    const effective = await this.evaluateProjectAccessForActor(
      executor,
      actor,
      auth.activeMembership!.orgLifecycle,
      project.id,
      project.org_id
    );

    return {
      effective,
      projectOrgId: project.org_id,
      projectLifecycle: project.lifecycle
    };
  }

  async evaluateProjectAccessForActor(
    executor: SqlExecutor,
    actor: PolicyActorContext,
    orgLifecycle: OrganisationLifecycle,
    projectId: string,
    projectOrgId: string
  ): Promise<EffectiveProjectAccessResult> {
    const directRes = await executor.query<{
      project_id: string;
      org_id: string;
      membership_id: string;
      member_generation: string;
      level: ProjectAccessLevel;
      is_active: boolean;
    }>(
      `SELECT project_id, org_id, membership_id, member_generation::text, level, is_active
         FROM project_direct_grants
        WHERE project_id = $1 AND org_id = $2 AND membership_id = $3`,
      [projectId, projectOrgId, actor.membershipId]
    );

    const directGrants: ProjectDirectGrantInput[] = directRes.rows.map((r) => ({
      projectId: asBrand<ProjectId>(r.project_id),
      orgId: asBrand<OrganisationId>(r.org_id),
      membershipId: actor.membershipId,
      memberGeneration: Number(r.member_generation),
      level: r.level,
      isActive: r.is_active
    }));

    const linkedTeamRes = await executor.query<{
      project_id: string;
      org_id: string;
      team_id: string;
      archived_at: string | null;
      level: 'view' | 'edit';
      is_active: boolean;
    }>(
      `SELECT plt.project_id, plt.org_id, plt.team_id, ot.archived_at::text, plt.level, plt.is_active
         FROM project_linked_teams plt
         JOIN org_teams ot ON ot.id = plt.team_id AND ot.org_id = plt.org_id
        WHERE plt.project_id = $1 AND plt.org_id = $2`,
      [projectId, projectOrgId]
    );

    const linkedTeams: LinkedTeamGrantInput[] = linkedTeamRes.rows.map((r) => ({
      projectId: asBrand<ProjectId>(r.project_id),
      orgId: asBrand<OrganisationId>(r.org_id),
      teamId: asBrand<OrgTeamId>(r.team_id),
      teamArchived: r.archived_at !== null,
      level: r.level,
      isActive: r.is_active
    }));

    const teamMemRes = await executor.query<{
      org_id: string;
      team_id: string;
      membership_id: string;
      member_generation: string;
      is_active: boolean;
    }>(
      `SELECT org_id, team_id, membership_id, member_generation::text, is_active
         FROM team_memberships
        WHERE org_id = $1 AND membership_id = $2`,
      [projectOrgId, actor.membershipId]
    );

    const teamMemberships: TeamMembershipInput[] = teamMemRes.rows.map((r) => ({
      orgId: asBrand<OrganisationId>(r.org_id),
      teamId: asBrand<OrgTeamId>(r.team_id),
      membershipId: actor.membershipId,
      memberGeneration: Number(r.member_generation),
      isActive: r.is_active
    }));

    const accessInput = {
      actor,
      orgLifecycle,
      projectId: asBrand<ProjectId>(projectId),
      projectOrgId: asBrand<OrganisationId>(projectOrgId),
      directGrants,
      linkedTeams,
      teamMemberships
    };
    const effective = evaluateEffectiveProjectAccess(accessInput);
    // Personal involvement uses direct and Team grants independently of inherent admin access.
    const personal = effective.provenance === 'org_role_inherent'
      ? evaluateEffectiveProjectAccess({ ...accessInput, actor: { ...actor, role: 'member', isPrimaryOwner: false } })
      : effective;
    return { ...effective, personallyInvolved: personal.level !== 'none' };
  }

  /**
   * Re-evaluates effective Project access after grant/Team/membership changes (Tech Spec §35.3 & T-PERS-07):
   * - If access dropped to 'none': permanently deletes User Pins (never auto-recreated on re-grant),
   *   marks matching Board placements 'unavailable' without deleting user Board structure,
   *   and emits account-private redaction_directive sync deltas.
   * - If access regained: restores 'unavailable' Board placements by stable target_id while leaving Pins deleted.
   */
  async reconcileAccessInvalidationInTx(
    tx: SqlExecutor,
    params: {
      orgId: string;
      projectIds?: string[];
      membershipIds?: string[];
      reason: string;
    }
  ): Promise<void> {
    const orgRes = await tx.query<{ lifecycle: OrganisationLifecycle }>(
      `SELECT lifecycle FROM organisations WHERE id = $1`,
      [params.orgId]
    );
    const orgLifecycle = orgRes.rows[0]?.lifecycle ?? 'active';

    const projRows = params.projectIds && params.projectIds.length > 0
      ? await tx.query<{ id: string; name: string; lifecycle: ProjectLifecycle }>(
          `SELECT id, name, lifecycle FROM projects WHERE org_id = $1 AND id = ANY($2::uuid[])`,
          [params.orgId, params.projectIds]
        )
      : await tx.query<{ id: string; name: string; lifecycle: ProjectLifecycle }>(
          `SELECT id, name, lifecycle FROM projects WHERE org_id = $1`,
          [params.orgId]
        );

    if (projRows.rows.length === 0) return;

    const memRows = params.membershipIds && params.membershipIds.length > 0
      ? await tx.query<{
          id: string;
          account_id: string;
          role: OrganisationRole;
          state: MembershipState;
          activation_generation: string;
          is_primary_owner: boolean;
        }>(
          `SELECT m.id, m.account_id, m.role, m.state, m.activation_generation::text,
                  (o.primary_owner_membership_id = m.id) AS is_primary_owner
             FROM memberships m
             JOIN organisations o ON o.id = m.org_id
            WHERE m.org_id = $1 AND m.id = ANY($2::uuid[])`,
          [params.orgId, params.membershipIds]
        )
      : await tx.query<{
          id: string;
          account_id: string;
          role: OrganisationRole;
          state: MembershipState;
          activation_generation: string;
          is_primary_owner: boolean;
        }>(
          `SELECT m.id, m.account_id, m.role, m.state, m.activation_generation::text,
                  (o.primary_owner_membership_id = m.id) AS is_primary_owner
             FROM memberships m
             JOIN organisations o ON o.id = m.org_id
            WHERE m.org_id = $1
              AND (
                EXISTS (SELECT 1 FROM user_pins p WHERE p.org_id = m.org_id AND p.owner_account_id = m.account_id)
                OR EXISTS (SELECT 1 FROM board_placements bp WHERE bp.org_id = m.org_id AND bp.owner_account_id = m.account_id)
                OR EXISTS (SELECT 1 FROM offline_leases ol WHERE ol.org_id = m.org_id AND ol.account_id = m.account_id AND ol.revoked_at IS NULL)
              )`,
          [params.orgId]
        );

    for (const m of memRows.rows) {
      const actor: PolicyActorContext = {
        accountId: asBrand<AccountId>(m.account_id),
        orgId: asBrand<OrganisationId>(params.orgId),
        membershipId: asBrand<MembershipId>(m.id),
        role: m.role,
        membershipState: m.state,
        activationGeneration: Number(m.activation_generation),
        isPrimaryOwner: m.is_primary_owner,
        recentlyReauthenticated: false
      };

      for (const proj of projRows.rows) {
        const eff = await this.evaluateProjectAccessForActor(tx, actor, orgLifecycle, proj.id, params.orgId);

        if (eff.level === 'none' || proj.lifecycle === 'trashed') {
          await tx.query(
            `DELETE FROM user_pins
              WHERE org_id = $1 AND owner_account_id = $2
                AND (project_id = $3 OR (target_kind = 'project' AND target_id = $3))`,
            [params.orgId, m.account_id, proj.id]
          );

          await tx.query(
            `UPDATE board_placements
                SET status = 'unavailable',
                    unavailable_reason = $4,
                    label_snapshot = 'Unavailable item',
                    row_revision = row_revision + 1,
                    updated_at = now()
              WHERE org_id = $1 AND owner_account_id = $2
                AND (project_id = $3 OR (target_kind = 'project' AND target_id = $3))
                AND status = 'active'`,
            [params.orgId, m.account_id, proj.id, params.reason]
          );

          await tx.query(
            `INSERT INTO sync_change_log (
               org_id, owner_account_id, stream_scope, record_kind, record_id,
               row_revision, change_kind, redaction_reason
             ) VALUES ($1, $2, 'account_private', 'project', $3, 0, 'redaction_directive', $4)`,
            [params.orgId, m.account_id, proj.id, params.reason]
          );
        } else {
          // Access regained: reactivate retained Board placement without recreating removed Pins!
          await tx.query(
            `UPDATE board_placements
                SET status = 'active',
                    unavailable_reason = NULL,
                    label_snapshot = CASE WHEN target_kind = 'project' THEN $4 ELSE label_snapshot END,
                    row_revision = row_revision + 1,
                    updated_at = now()
              WHERE org_id = $1 AND owner_account_id = $2
                AND (project_id = $3 OR (target_kind = 'project' AND target_id = $3))
                AND status = 'unavailable'`,
            [params.orgId, m.account_id, proj.id, proj.name]
          );
        }
      }
    }
  }

  async assertProjectAction(
    tx: SqlExecutor | null,
    auth: AuthenticatedRequestContext,
    projectId: string,
    action: ProjectAction
  ): Promise<EffectiveProjectAccessResult> {
    const { effective, projectLifecycle } = await this.resolveEffectiveProjectAccess(
      tx,
      auth,
      projectId
    );
    const decision = canPerformProjectAction({
      effectiveAccess: effective.level,
      orgLifecycle: auth.activeMembership!.orgLifecycle,
      projectLifecycle,
      action
    });
    this.throwIfDenied(decision);
    return effective;
  }

  assertPrivateRecordAccess(
    auth: AuthenticatedRequestContext,
    recordOwnerAccountId: string,
    recordOrgId: string | undefined,
    recordKind: PrivateRecordKind,
    action: 'read' | 'write' | 'export'
  ): void {
    const orgLifecycle: OrganisationLifecycle = auth.activeMembership?.orgLifecycle ?? 'active';
    const actorOrgId = auth.activeMembership?.orgId ?? '';
    const decision = canAccessPrivateRecord({
      actorAccountId: auth.accountId,
      actorOrgId,
      recordOwnerAccountId,
      recordOrgId,
      recordKind,
      orgLifecycle,
      action
    });
    this.throwIfDenied(decision);
  }

  assertPhysicalAction(
    effectiveAccess: ProjectAccessLevel | 'none',
    orgLifecycle: OrganisationLifecycle,
    providerAuthority: ProviderAuthoritySnapshot,
    operation: PhysicalOperationKind
  ): void {
    const decision = canPerformPhysicalStorageAction({
      effectiveProjectAccess: effectiveAccess,
      orgLifecycle,
      providerAuthority,
      operation
    });
    this.throwIfDenied(decision);
  }

  assertExportAccess(
    auth: AuthenticatedRequestContext,
    scope: 'project' | 'organisation' | 'personal',
    targetOwnerAccountId?: string,
    effectiveProjectAccess?: ProjectAccessLevel | 'none'
  ): void {
    const actor = this.toActorContext(auth);
    const decision = canAccessExport({
      actor,
      orgLifecycle: auth.activeMembership!.orgLifecycle,
      scope,
      targetOwnerAccountId: targetOwnerAccountId ? asBrand<AccountId>(targetOwnerAccountId) : undefined,
      effectiveProjectAccess
    });
    this.throwIfDenied(decision);
  }

  private throwIfDenied(decision: PolicyDecision): void {
    if (decision.allowed) return;
    switch (decision.code) {
      case 'DENY_REAUTH_REQUIRED':
        throw new DomainError('REAUTH_REQUIRED', decision.reason);
      case 'DENY_RESTRICTED_READ_ONLY':
        throw new DomainError('RESTRICTED_READ_ONLY', decision.reason);
      case 'DENY_ORG_PENDING_DELETION':
        throw new DomainError('ORG_PENDING_DELETION', decision.reason);
      case 'DENY_CROSS_ORG':
        throw new DomainError('CROSS_ORG_ISOLATION_VIOLATION', decision.reason, { statusCode: 404 });
      case 'DENY_PROVIDER_AUTHORITY':
        throw new DomainError('STORAGE_PERMISSION_DENIED', decision.reason);
      case 'DENY_PRIMARY_OWNER_ONLY':
        throw new DomainError('PRIMARY_OWNER_REQUIRED', decision.reason);
      default:
        throw new DomainError('FORBIDDEN', decision.reason);
    }
  }
}

@Module({
  providers: [PolicyService],
  exports: [PolicyService]
})
export class PolicyModule {}
