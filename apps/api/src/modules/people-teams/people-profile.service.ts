import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Injectable,
  Param,
  Patch,
  Post,
  Query,
  UseGuards
} from '@nestjs/common';
import {
  ActiveMemberListItem,
  MemberDetailsResponse,
  UpdateMemberProfileRequest,
  UpdateMemberProfileRequestSchema
} from '@cwos/api-contracts';
import {
  DomainError,
  MembershipId,
  OrganisationRole,
  asBrand,
  resolveProfileEditCapability
} from '@cwos/domain';
import {
  AuthContextGuard,
  AuthenticatedRequestContext,
  CurrentAuth
} from '../../common/auth/auth-context.guard';
import { DatabaseService } from '../../common/database/database.service';
import { ZodValidationPipe } from '../../common/validation/zod-validation.pipe';
import { AuditJobsService } from '../audit-jobs/audit-jobs.module';
import { PolicyService } from '../policy/policy.module';
import { ContinuityReconciliationService } from './continuity-reconciliation.service';

@Injectable()
export class PeopleProfileService {
  constructor(
    private readonly db: DatabaseService,
    private readonly policy: PolicyService,
    private readonly auditJobs: AuditJobsService,
    private readonly continuity: ContinuityReconciliationService
  ) {}

  /**
   * Lists active Organisation Members once per Member regardless of Team count,
   * ordered alphabetically with duplicate display names distinguished by membershipId.
   */
  async listActiveMembers(
    auth: AuthenticatedRequestContext,
    searchQuery?: string
  ): Promise<{ members: ActiveMemberListItem[] }> {
    const actor = this.policy.toActorContext(auth);
    this.policy.assertOrgAction(auth, actor.orgId, 'view_workspace');

    const term = searchQuery?.trim() ? `%${searchQuery.trim().toLowerCase()}%` : null;
    const res = await this.db.query<{
      membership_id: string;
      account_id: string;
      display_name: string | null;
      canonical_email: string;
      designation: string | null;
      phone: string | null;
      avatar_url: string | null;
      role: OrganisationRole;
      is_primary_owner: boolean;
    }>(
      `SELECT m.id AS membership_id,
              m.account_id,
              a.display_name,
              a.canonical_email::text AS canonical_email,
              a.designation,
              a.phone,
              a.avatar_url,
              m.role,
              (o.primary_owner_membership_id = m.id) AS is_primary_owner
         FROM memberships m
         JOIN accounts a ON a.id = m.account_id
         JOIN organisations o ON o.id = m.org_id
        WHERE m.org_id = $1
          AND m.state = 'active'
          AND (
            $2::text IS NULL
            OR LOWER(COALESCE(a.display_name, '')) LIKE $2
            OR LOWER(COALESCE(a.designation, '')) LIKE $2
            OR LOWER(a.canonical_email::text) LIKE $2
            OR a.phone LIKE $2
          )
        ORDER BY LOWER(COALESCE(NULLIF(btrim(a.display_name), ''), a.canonical_email::text)) ASC,
                 m.id ASC`,
      [actor.orgId, term]
    );

    return {
      members: res.rows.map((r) => ({
        membershipId: r.membership_id,
        accountId: r.account_id,
        displayName: r.display_name?.trim() || r.canonical_email,
        canonicalEmail: r.canonical_email,
        designation: r.designation,
        phone: r.phone,
        avatarUrl: r.avatar_url,
        role: r.role,
        isPrimaryOwner: r.is_primary_owner
      }))
    };
  }

  /**
   * Authoritative Member Details read path shared with personal Profile Information.
   * Excludes cross-organisation or inactive/former Members from normal People lookup.
   */
  async getMemberDetails(
    auth: AuthenticatedRequestContext,
    targetMembershipId: string
  ): Promise<MemberDetailsResponse> {
    const actor = this.policy.toActorContext(auth);
    this.policy.assertOrgAction(auth, actor.orgId, 'view_workspace');

    const res = await this.db.query<{
      membership_id: string;
      account_id: string;
      display_name: string | null;
      canonical_email: string;
      designation: string | null;
      phone: string | null;
      extension: string | null;
      employee_id: string | null;
      avatar_url: string | null;
      role: OrganisationRole;
      state: 'active' | 'former';
      activation_generation: string;
      profile_revision: string;
      membership_revision: string;
      is_primary_owner: boolean;
    }>(
      `SELECT m.id AS membership_id,
              m.account_id,
              a.display_name,
              a.canonical_email::text AS canonical_email,
              a.designation,
              a.phone,
              m.extension,
              m.employee_id,
              a.avatar_url,
              m.role,
              m.state,
              m.activation_generation::text,
              a.profile_revision::text,
              m.row_revision::text AS membership_revision,
              (o.primary_owner_membership_id = m.id) AS is_primary_owner
         FROM memberships m
         JOIN accounts a ON a.id = m.account_id
         JOIN organisations o ON o.id = m.org_id
        WHERE m.id = $1 AND m.org_id = $2`,
      [targetMembershipId, actor.orgId]
    );

    if (res.rows.length === 0 || res.rows[0]!.state !== 'active') {
      throw new DomainError('NOT_FOUND', 'Active Member not found');
    }
    const row = res.rows[0]!;

    const teamsRes = await this.db.query<{ team_id: string; name: string }>(
      `SELECT ot.id AS team_id, ot.name
         FROM team_memberships tm
         JOIN org_teams ot ON ot.id = tm.team_id AND ot.org_id = tm.org_id
        WHERE tm.org_id = $1
          AND tm.membership_id = $2
          AND tm.member_generation = $3
          AND tm.is_active = true
          AND ot.archived_at IS NULL
        ORDER BY LOWER(ot.name) ASC`,
      [actor.orgId, row.membership_id, Number(row.activation_generation)]
    );

    const capabilities = resolveProfileEditCapability({
      actor,
      targetMembershipId: asBrand<MembershipId>(row.membership_id),
      targetState: row.state,
      orgLifecycle: auth.activeMembership!.orgLifecycle
    });

    return {
      membershipId: row.membership_id,
      accountId: row.account_id,
      displayName: row.display_name?.trim() || row.canonical_email,
      canonicalEmail: row.canonical_email,
      designation: row.designation,
      phone: row.phone,
      extension: row.extension,
      employeeId: row.employee_id,
      avatarUrl: row.avatar_url,
      role: row.role,
      isPrimaryOwner: row.is_primary_owner,
      state: row.state,
      activationGeneration: Number(row.activation_generation),
      profileRevision: Number(row.profile_revision),
      membershipRevision: Number(row.membership_revision),
      teams: teamsRes.rows.map((t) => ({ teamId: t.team_id, name: t.name })),
      capabilities
    };
  }

  /**
   * Shared single-source-of-truth profile update used by both Member Details and Profile Information.
   * Enforces field-level authority, never touches canonical Email, and checks optimistic revisions.
   */
  async updateMemberProfile(
    auth: AuthenticatedRequestContext,
    targetMembershipId: string,
    input: UpdateMemberProfileRequest
  ): Promise<MemberDetailsResponse> {
    const actorBase = this.policy.toActorContext(auth);
    this.policy.assertOrgAction(auth, actorBase.orgId, 'view_workspace');

    if (Object.prototype.hasOwnProperty.call(input, 'canonicalEmail')) {
      throw new DomainError(
        'FORBIDDEN',
        'Canonical verified Email can only be changed by its account holder inside Profile -> Account & Security'
      );
    }

    await this.db.withTransaction(async (tx) => {
      const { actor, orgLifecycle } = await this.continuity.assertFreshActorAuthorityInTx(
        tx,
        auth,
        actorBase.orgId,
        { action: 'view_workspace' }
      );

      if (orgLifecycle === 'restricted') {
        throw new DomainError('RESTRICTED_READ_ONLY', 'Restricted Organisation is read-only');
      }

      const rowRes = await tx.query<{
        membership_id: string;
        account_id: string;
        state: 'active' | 'former';
        profile_revision: string;
        row_revision: string;
      }>(
        `SELECT m.id AS membership_id,
                m.account_id,
                m.state,
                a.profile_revision::text,
                m.row_revision::text
           FROM memberships m
           JOIN accounts a ON a.id = m.account_id
          WHERE m.id = $1 AND m.org_id = $2
          FOR UPDATE OF m, a`,
        [targetMembershipId, actor.orgId]
      );

      if (rowRes.rows.length === 0 || rowRes.rows[0]!.state !== 'active') {
        throw new DomainError('NOT_FOUND', 'Active Member not found');
      }
      const target = rowRes.rows[0]!;

      const cap = resolveProfileEditCapability({
        actor,
        targetMembershipId: asBrand<MembershipId>(target.membership_id),
        targetState: target.state,
        orgLifecycle
      });

      const requestedFields: Array<keyof UpdateMemberProfileRequest> = [];
      for (const field of [
        'displayName',
        'designation',
        'phone',
        'avatarUrl',
        'extension',
        'employeeId'
      ] as const) {
        if (input[field] !== undefined) {
          requestedFields.push(field);
        }
      }

      for (const f of requestedFields) {
        if (!cap.editableFields.includes(f as never)) {
          throw new DomainError(
            'FORBIDDEN',
            `Your current role cannot modify profile field "${f}"`
          );
        }
      }

      if (
        input.expectedProfileRevision !== undefined &&
        Number(target.profile_revision) !== input.expectedProfileRevision
      ) {
        throw new DomainError(
          'CONFLICT',
          'Profile details changed concurrently on another surface or session; review and re-save.'
        );
      }

      if (
        input.expectedMembershipRevision !== undefined &&
        Number(target.row_revision) !== input.expectedMembershipRevision
      ) {
        throw new DomainError(
          'CONFLICT',
          'Member Organisation details changed concurrently; review and re-save.'
        );
      }

      if (
        input.displayName !== undefined ||
        input.designation !== undefined ||
        input.phone !== undefined ||
        input.avatarUrl !== undefined
      ) {
        const sets: string[] = ['profile_revision = profile_revision + 1', 'updated_at = now()'];
        const values: unknown[] = [];
        const addSet = (col: string, val: string | null) => {
          values.push(val && val.trim().length > 0 ? val.trim() : null);
          sets.push(`${col} = $${values.length}`);
        };
        if (input.displayName !== undefined) addSet('display_name', input.displayName);
        if (input.designation !== undefined) addSet('designation', input.designation);
        if (input.phone !== undefined) addSet('phone', input.phone);
        if (input.avatarUrl !== undefined) addSet('avatar_url', input.avatarUrl);

        values.push(target.account_id);
        await tx.query(
          `UPDATE accounts SET ${sets.join(', ')} WHERE id = $${values.length}`,
          values
        );
      }

      if (input.extension !== undefined || input.employeeId !== undefined) {
        const sets: string[] = ['row_revision = row_revision + 1', 'updated_at = now()'];
        const values: unknown[] = [];
        const addSet = (col: string, val: string | null) => {
          values.push(val && val.trim().length > 0 ? val.trim() : null);
          sets.push(`${col} = $${values.length}`);
        };
        if (input.extension !== undefined) addSet('extension', input.extension);
        if (input.employeeId !== undefined) addSet('employee_id', input.employeeId);

        values.push(target.membership_id);
        await tx.query(
          `UPDATE memberships SET ${sets.join(', ')} WHERE id = $${values.length}`,
          values
        );
      }

      await this.auditJobs.appendAudit(tx, {
        orgId: actor.orgId,
        actorAccountId: auth.accountId,
        targetKind: 'membership',
        targetId: target.membership_id,
        action: 'member_profile_updated',
        metadata: { updatedFields: requestedFields }
      });
    });

    return this.getMemberDetails(auth, targetMembershipId);
  }

  /**
   * Owner/Admin-only Manage Members -> Members list (includes Owner badge metadata
   * without offering Owner-governance mutations inside People).
   */
  async listManageMembers(auth: AuthenticatedRequestContext, searchQuery?: string) {
    const actor = this.policy.toActorContext(auth);
    this.policy.assertOrgAction(auth, actor.orgId, 'manage_members');

    const term = searchQuery?.trim() ? `%${searchQuery.trim().toLowerCase()}%` : null;
    const res = await this.db.query<{
      membership_id: string;
      account_id: string;
      display_name: string | null;
      canonical_email: string;
      designation: string | null;
      role: OrganisationRole;
      is_primary_owner: boolean;
      joined_at: string;
      row_revision: string;
    }>(
      `SELECT m.id AS membership_id,
              m.account_id,
              a.display_name,
              a.canonical_email::text AS canonical_email,
              a.designation,
              m.role,
              (o.primary_owner_membership_id = m.id) AS is_primary_owner,
              m.joined_at::text,
              m.row_revision::text
         FROM memberships m
         JOIN accounts a ON a.id = m.account_id
         JOIN organisations o ON o.id = m.org_id
        WHERE m.org_id = $1
          AND m.state = 'active'
          AND (
            $2::text IS NULL
            OR LOWER(COALESCE(a.display_name, '')) LIKE $2
            OR LOWER(a.canonical_email::text) LIKE $2
            OR LOWER(COALESCE(a.designation, '')) LIKE $2
          )
        ORDER BY LOWER(COALESCE(NULLIF(btrim(a.display_name), ''), a.canonical_email::text)) ASC,
                 m.id ASC`,
      [actor.orgId, term]
    );

    return {
      members: res.rows.map((r) => ({
        membershipId: r.membership_id,
        accountId: r.account_id,
        displayName: r.display_name?.trim() || r.canonical_email,
        canonicalEmail: r.canonical_email,
        designation: r.designation,
        role: r.role,
        isPrimaryOwner: r.is_primary_owner,
        joinedAt: r.joined_at,
        rowRevision: Number(r.row_revision)
      }))
    };
  }

  /**
   * Owner/Admin-only Manage Members -> Invitations (pending/expired invitations isolated from Members).
   */
  async listManageInvitations(auth: AuthenticatedRequestContext, searchQuery?: string) {
    const actor = this.policy.toActorContext(auth);
    this.policy.assertOrgAction(auth, actor.orgId, 'manage_members');

    const term = searchQuery?.trim() ? `%${searchQuery.trim().toLowerCase()}%` : null;
    const res = await this.db.query<{
      id: string;
      invited_email: string;
      state: string;
      resend_count: number;
      expires_at: string;
      last_sent_at: string;
      created_at: string;
      inviter_name: string | null;
      delivery_status: string;
    }>(
      `SELECT i.id, i.invited_email::text,
              CASE WHEN i.state = 'pending' AND i.expires_at <= now() THEN 'expired' ELSE i.state END AS state,
              i.resend_count, i.expires_at::text, i.last_sent_at::text, i.created_at::text, inviter.display_name AS inviter_name,
              COALESCE(event.event_type, delivery.status, CASE
                WHEN job.status = 'failed_dead' THEN 'failed'
                WHEN job.status IN ('pending', 'processing') AND i.state = 'pending' AND i.expires_at > now() THEN 'queued'
                WHEN job.id IS NOT NULL THEN 'skipped'
                ELSE 'not_requested' END) AS delivery_status
         FROM org_invitations i
         LEFT JOIN memberships manager ON manager.id = i.invited_by_membership_id
         LEFT JOIN accounts inviter ON inviter.id = manager.account_id
         LEFT JOIN transactional_outbox job ON job.org_id = i.org_id
           AND job.idempotency_key = CASE WHEN i.resend_count = 0 THEN 'invite:' || i.id::text
             ELSE 'invite-resend:' || i.id::text || ':' || i.resend_count::text END
         LEFT JOIN email_deliveries delivery ON delivery.idempotency_key = job.idempotency_key
         LEFT JOIN LATERAL (
           SELECT event_type FROM email_delivery_events
           WHERE delivery.provider_name = 'resend' AND provider_message_id = delivery.provider_message_id
           ORDER BY occurred_at DESC, event_id DESC LIMIT 1
         ) event ON true
        WHERE i.org_id = $1
          AND ($2::text IS NULL OR LOWER(i.invited_email::text) LIKE $2)
        ORDER BY i.created_at DESC`,
      [actor.orgId, term]
    );

    return {
      invitations: res.rows.map((r) => ({
        id: r.id,
        invitedEmail: r.invited_email,
        state: r.state as 'pending' | 'expired' | 'accepted' | 'cancelled',
        deliveryStatus: r.delivery_status,
        resendCount: r.resend_count,
        expiresAt: r.expires_at,
        lastSentAt: r.last_sent_at,
        createdAt: r.created_at,
        inviterName: r.inviter_name
      }))
    };
  }

  /**
   * Owner/Admin-only Manage Members -> Former Members (ordinary Members receive HTTP 403).
   */
  async listFormerMembers(auth: AuthenticatedRequestContext, searchQuery?: string) {
    const actor = this.policy.toActorContext(auth);
    this.policy.assertOrgAction(auth, actor.orgId, 'manage_members');

    const term = searchQuery?.trim() ? `%${searchQuery.trim().toLowerCase()}%` : null;
    const res = await this.db.query<{
      membership_id: string;
      account_id: string;
      display_name: string | null;
      canonical_email: string;
      employee_id: string | null;
      ended_at: string | null;
      activation_generation: string;
      has_pending_reinvite: boolean;
    }>(
      `SELECT m.id AS membership_id,
              m.account_id,
              a.display_name,
              a.canonical_email::text AS canonical_email,
              m.employee_id,
              m.ended_at::text,
              m.activation_generation::text,
              EXISTS (
                SELECT 1
                  FROM org_invitations i
                 WHERE i.org_id = m.org_id
                   AND i.invited_email = a.canonical_email
                   AND i.state = 'pending'
                   AND i.expires_at > now()
              ) AS has_pending_reinvite
         FROM memberships m
         JOIN accounts a ON a.id = m.account_id
        WHERE m.org_id = $1
          AND m.state = 'former'
          AND (
            $2::text IS NULL
            OR LOWER(COALESCE(a.display_name, '')) LIKE $2
            OR LOWER(a.canonical_email::text) LIKE $2
            OR LOWER(COALESCE(m.employee_id, '')) LIKE $2
          )
        ORDER BY COALESCE(m.ended_at, m.updated_at) DESC`,
      [actor.orgId, term]
    );

    return {
      formerMembers: res.rows.map((r) => ({
        membershipId: r.membership_id,
        accountId: r.account_id,
        displayName: r.display_name?.trim() || r.canonical_email,
        canonicalEmail: r.canonical_email,
        employeeId: r.employee_id,
        endedAt: r.ended_at,
        activationGeneration: Number(r.activation_generation),
        hasPendingReinvite: r.has_pending_reinvite
      }))
    };
  }
}

@Controller('v1/people')
@UseGuards(AuthContextGuard)
export class PeopleController {
  constructor(private readonly service: PeopleProfileService) {}

  @Get('members')
  listMembers(@CurrentAuth() auth: AuthenticatedRequestContext, @Query('q') q?: string) {
    return this.service.listActiveMembers(auth, q);
  }

  @Get('members/:membershipId')
  getMemberDetails(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Param('membershipId') membershipId: string
  ) {
    return this.service.getMemberDetails(auth, membershipId);
  }

  @Patch('members/:membershipId')
  updateMember(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Param('membershipId') membershipId: string,
    @Body(new ZodValidationPipe(UpdateMemberProfileRequestSchema)) body: UpdateMemberProfileRequest
  ) {
    return this.service.updateMemberProfile(auth, membershipId, body);
  }

  @Get('manage/members')
  manageMembers(@CurrentAuth() auth: AuthenticatedRequestContext, @Query('q') q?: string) {
    return this.service.listManageMembers(auth, q);
  }

  @Get('manage/invitations')
  manageInvitations(@CurrentAuth() auth: AuthenticatedRequestContext, @Query('q') q?: string) {
    return this.service.listManageInvitations(auth, q);
  }

  @Get('manage/former-members')
  manageFormerMembers(@CurrentAuth() auth: AuthenticatedRequestContext, @Query('q') q?: string) {
    return this.service.listFormerMembers(auth, q);
  }
}

@Controller('v1/profile')
@UseGuards(AuthContextGuard)
export class ProfileController {
  constructor(private readonly service: PeopleProfileService) {}

  @Get('me')
  getMyProfile(@CurrentAuth() auth: AuthenticatedRequestContext) {
    if (!auth.activeMembership) {
      throw new DomainError('FORBIDDEN', 'Active Organisation membership required');
    }
    return this.service.getMemberDetails(auth, auth.activeMembership.membershipId);
  }

  @Patch('me')
  updateMyProfile(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Body(new ZodValidationPipe(UpdateMemberProfileRequestSchema)) body: UpdateMemberProfileRequest
  ) {
    if (!auth.activeMembership) {
      throw new DomainError('FORBIDDEN', 'Active Organisation membership required');
    }
    return this.service.updateMemberProfile(auth, auth.activeMembership.membershipId, body);
  }
}

@Controller('v1/notifications')
@UseGuards(AuthContextGuard)
export class NotificationsController {
  constructor(
    private readonly continuity: ContinuityReconciliationService,
    private readonly db: DatabaseService,
    private readonly policy: PolicyService
  ) {}

  @Get('consolidated')
  listConsolidated(@CurrentAuth() auth: AuthenticatedRequestContext) {
    return this.continuity.listConsolidatedNotifications(auth);
  }

  @Post('read-all')
  @HttpCode(HttpStatus.OK)
  async markAllRead(@CurrentAuth() auth: AuthenticatedRequestContext) {
    if (!auth.activeMembership) {
      throw new DomainError('FORBIDDEN', 'Active Organisation membership required');
    }
    this.policy.assertOrgAction(auth, auth.activeMembership.orgId, 'view_workspace');
    const res = await this.db.query<{ id: string }>(
      `UPDATE in_app_notifications
          SET read_at = COALESCE(read_at, now())
        WHERE org_id = $1
          AND recipient_membership_id = $2
          AND recipient_account_id = $3
          AND cleared_at IS NULL
          AND read_at IS NULL
        RETURNING id`,
      [auth.activeMembership.orgId, auth.activeMembership.membershipId, auth.accountId]
    );
    return { updatedCount: res.rows.length };
  }

  @Post('clear-read')
  @HttpCode(HttpStatus.OK)
  async clearRead(@CurrentAuth() auth: AuthenticatedRequestContext) {
    if (!auth.activeMembership) {
      throw new DomainError('FORBIDDEN', 'Active Organisation membership required');
    }
    this.policy.assertOrgAction(auth, auth.activeMembership.orgId, 'view_workspace');
    const res = await this.db.query<{ id: string }>(
      `UPDATE in_app_notifications
          SET cleared_at = now()
        WHERE org_id = $1
          AND recipient_membership_id = $2
          AND recipient_account_id = $3
          AND read_at IS NOT NULL
          AND cleared_at IS NULL
        RETURNING id`,
      [auth.activeMembership.orgId, auth.activeMembership.membershipId, auth.accountId]
    );
    return { clearedCount: res.rows.length };
  }

  @Post(':notificationId/read')
  @HttpCode(HttpStatus.OK)
  async markRead(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Param('notificationId') notificationId: string
  ) {
    if (!auth.activeMembership) {
      throw new DomainError('FORBIDDEN', 'Active Organisation membership required');
    }
    this.policy.assertOrgAction(auth, auth.activeMembership.orgId, 'view_workspace');
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(notificationId)) {
      throw new DomainError('VALIDATION_ERROR', 'Invalid notification identifier');
    }
    await this.db.query(
      `UPDATE in_app_notifications
          SET read_at = COALESCE(read_at, now())
        WHERE id = $1 AND org_id = $2 AND recipient_membership_id = $3 AND recipient_account_id = $4`,
      [notificationId, auth.activeMembership.orgId, auth.activeMembership.membershipId, auth.accountId]
    );
    return { read: true };
  }
}
