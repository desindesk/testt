import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Injectable,
  Module,
  Param,
  Post,
  Query,
  UseGuards
} from '@nestjs/common';
import crypto from 'node:crypto';
import {
  AcceptInvitationRequest,
  AcceptInvitationRequestSchema,
  ChangeMemberRoleRequest,
  ChangeMemberRoleRequestSchema,
  CreateOrganisationRequest,
  CreateOrganisationRequestSchema,
  InvitationLinkLookupRequestSchema,
  InvitationLookupResponse,
  InviteMemberRequest,
  InviteMemberRequestSchema,
  LeaveOrganisationRequest,
  LeaveOrganisationRequestSchema,
  OffboardMemberBody,
  OffboardMemberBodySchema,
  PendingInvitationSummary,
  TransferPrimaryOwnerRequest,
  TransferPrimaryOwnerRequestSchema
} from '@cwos/api-contracts';
import {
  DomainError,
  LIFECYCLE_CONSTANTS,
  OrganisationId,
  OrganisationLifecycle,
  OrganisationRole,
  asBrand,
  canChangeMemberRole,
  computeTrialNoticeSchedule,
  normalizeCanonicalEmail,
  BILLING_BAND_NAMES,
  evaluateBillingBand
} from '@cwos/domain';
import {
  AuthContextGuard,
  AuthenticatedRequestContext,
  CurrentAuth,
  OptionalAuthContextGuard,
  OptionalCurrentAuth
} from '../../common/auth/auth-context.guard';
import { DatabaseService, SqlExecutor } from '../../common/database/database.service';
import { ZodValidationPipe } from '../../common/validation/zod-validation.pipe';
import { NotifyModule, NotifyService } from '../notifications/notify.module';
import { AuditJobsModule, AuditJobsService } from '../audit-jobs/audit-jobs.module';
import {
  ContinuityReconciliationService,
  OffboardingImpactSummary,
  PeopleGovernanceSharedModule
} from '../people-teams/continuity-reconciliation.service';
import { PolicyModule, PolicyService } from '../policy/policy.module';
import { hasConfiguredExternalEmailProvider } from '../identity/identity.service';
import { OwnershipGovernanceController, OwnershipGovernanceService } from './ownership-governance';

function hashInviteToken(raw: string): string {
  return crypto.createHash('sha256').update(raw, 'utf8').digest('hex');
}

const emailOff = () => !hasConfiguredExternalEmailProvider();

@Injectable()
export class OrganisationsService {
  constructor(
    private readonly db: DatabaseService,
    private readonly policy: PolicyService,
    private readonly auditJobs: AuditJobsService,
    private readonly continuity: ContinuityReconciliationService,
    private readonly notify: NotifyService
  ) {}

  /**
   * Creates an Organisation with Name only + 30-day full trial + atomic Primary Owner designation.
   * Requires verified email, enforces single-active-Org limit, and supports retry-safe idempotencyKey.
   */
  async createOrganisation(
    auth: AuthenticatedRequestContext,
    input: CreateOrganisationRequest
  ): Promise<{
    orgId: string;
    membershipId: string;
    displayName: string;
    role: 'owner';
    isPrimaryOwner: true;
    trialEndsAt: string;
    idempotentReplay?: boolean;
  }> {
    if (!auth.emailVerified) {
      throw new DomainError(
        'FORBIDDEN',
        'Verify your email address before creating an Organisation'
      );
    }

    if (input.idempotencyKey) {
      const existingByIdem = await this.db.query<{
        org_id: string;
        display_name: string;
        primary_owner_membership_id: string;
        trial_ends_at: string | null;
        entitlement_verified_through: string | null;
      }>(
        `SELECT id AS org_id,
                display_name,
                primary_owner_membership_id,
                trial_ends_at::text,
                entitlement_verified_through::text
           FROM organisations
          WHERE created_by_account_id = $1 AND create_idempotency_key = $2`,
        [auth.accountId, input.idempotencyKey]
      );
      if (existingByIdem.rows.length > 0) {
        const row = existingByIdem.rows[0]!;
        return {
          orgId: row.org_id,
          membershipId: row.primary_owner_membership_id,
          displayName: row.display_name,
          role: 'owner',
          isPrimaryOwner: true,
          trialEndsAt: row.trial_ends_at ?? row.entitlement_verified_through ?? new Date().toISOString(),
          idempotentReplay: true
        };
      }
    }

    if (auth.activeMembership) {
      throw new DomainError(
        'SINGLE_ACTIVE_ORG_LIMIT',
        'You belong to another Organisation already. Leave it first.',
        { details: { existingOrgId: auth.activeMembership.orgId } }
      );
    }

    const trimmedName = input.displayName.trim();
    const orgId = crypto.randomUUID();
    const membershipId = crypto.randomUUID();
    const trialDays = LIFECYCLE_CONSTANTS.TRIAL_DURATION_DAYS;
    const trialStartedMs = Date.now();
    const trialEndsAtIso = new Date(trialStartedMs + trialDays * 24 * 60 * 60 * 1000).toISOString();

    try {
      await this.db.withTransaction(async (tx) => {
        await tx.query(
          `INSERT INTO organisations (
             id, display_name, lifecycle, primary_owner_membership_id,
             entitlement_verified_through, created_by_account_id, create_idempotency_key,
             trial_started_at, trial_ends_at
           ) VALUES ($1, $2, 'active', $3, $4, $5, $6, now(), $4)`,
          [
            orgId,
            trimmedName,
            membershipId,
            trialEndsAtIso,
            auth.accountId,
            input.idempotencyKey ?? null
          ]
        );

        await tx.query(
          `INSERT INTO memberships (id, org_id, account_id, role, state, activation_generation)
           VALUES ($1, $2, $3, 'owner', 'active', 1)`,
          [membershipId, orgId, auth.accountId]
        );

        await tx.query(
          `INSERT INTO org_billing_subscriptions (
             org_id, provider, subscription_status, cancel_at_period_end, current_period_end
           ) VALUES ($1, 'stripe', 'trialing', false, $2)`,
          [orgId, trialEndsAtIso]
        );

        for (const notice of computeTrialNoticeSchedule(trialEndsAtIso)) {
          await tx.query(
            `INSERT INTO org_trial_notice_schedules (org_id, days_before_expiry, scheduled_for)
             VALUES ($1, $2, $3)
             ON CONFLICT (org_id, days_before_expiry) DO NOTHING`,
            [orgId, notice.daysBeforeExpiry, notice.scheduledForIso]
          );
        }

        await this.auditJobs.appendAudit(tx, {
          orgId,
          actorAccountId: auth.accountId,
          targetKind: 'organisation',
          targetId: orgId,
          action: 'organisation_created',
          metadata: { primaryOwnerMembershipId: membershipId, trialEndsAt: trialEndsAtIso }
        });
      });
    } catch (err) {
      const code = (err as { code?: string })?.code;
      if (code === '23505') {
        if (input.idempotencyKey) {
          const replay = await this.db.query<{
            org_id: string;
            display_name: string;
            primary_owner_membership_id: string;
            trial_ends_at: string | null;
          }>(
            `SELECT id AS org_id, display_name, primary_owner_membership_id, trial_ends_at::text
               FROM organisations
              WHERE created_by_account_id = $1 AND create_idempotency_key = $2`,
            [auth.accountId, input.idempotencyKey]
          );
          if (replay.rows.length > 0) {
            const row = replay.rows[0]!;
            return {
              orgId: row.org_id,
              membershipId: row.primary_owner_membership_id,
              displayName: row.display_name,
              role: 'owner',
              isPrimaryOwner: true,
              trialEndsAt: row.trial_ends_at ?? trialEndsAtIso,
              idempotentReplay: true
            };
          }
        }
        throw new DomainError(
          'SINGLE_ACTIVE_ORG_LIMIT',
          'You belong to another Organisation already. Leave it first.'
        );
      }
      throw err;
    }

    return {
      orgId,
      membershipId,
      displayName: trimmedName,
      role: 'owner',
      isPrimaryOwner: true,
      trialEndsAt: trialEndsAtIso
    };
  }

  getCurrentOrganisation(auth: AuthenticatedRequestContext) {
    if (!auth.activeMembership) {
      return { activeOrganisation: null };
    }
    return { activeOrganisation: auth.activeMembership };
  }

  async inviteMember(
    auth: AuthenticatedRequestContext,
    orgId: string,
    input: InviteMemberRequest
  ): Promise<{ invitationId: string; invitedEmail: string; alreadyPending?: boolean; emailOff?: boolean }> {
    this.policy.assertOrgAction(auth, orgId, 'invite_member');
    const canonicalEmail = normalizeCanonicalEmail(input.email);

    return this.db.withTransaction(async (tx) => {
      // Serialise invitations that have no existing row to lock yet.
      await tx.query('SELECT id FROM organisations WHERE id = $1 FOR UPDATE', [orgId]);
      const activeExisting = await tx.query<{ id: string }>(
        `SELECT m.id
           FROM memberships m
           JOIN accounts a ON a.id = m.account_id
          WHERE m.org_id = $1 AND m.state = 'active' AND a.canonical_email = $2`,
        [orgId, canonicalEmail]
      );
      if (activeExisting.rows.length > 0) {
        throw new DomainError('CONFLICT', 'This person is already in your Organisation.');
      }

      const existingPending = await tx.query<{ id: string; expires_at: string }>(
        `SELECT id, expires_at::text
           FROM org_invitations
          WHERE org_id = $1 AND invited_email = $2 AND state = 'pending'
          FOR UPDATE`,
        [orgId, canonicalEmail]
      );

      if (existingPending.rows.length > 0) {
        const pendingRow = existingPending.rows[0]!;
        if (Date.parse(pendingRow.expires_at) > Date.now()) {
          return {
            invitationId: pendingRow.id,
            invitedEmail: canonicalEmail,
            alreadyPending: true,
            ...(emailOff() ? { emailOff: true } : {})
          };
        }
        await tx.query(`UPDATE org_invitations SET state = 'expired' WHERE id = $1`, [
          pendingRow.id
        ]);
      }

      const invitationId = crypto.randomUUID();
      const rawToken = `cwos_inv_${crypto.randomBytes(24).toString('base64url')}`;
      const tokenHash = hashInviteToken(rawToken);

      await tx.query(
        `INSERT INTO org_invitations (
           id, org_id, invited_email, state, invited_by_membership_id, expires_at, invite_token_hash
         ) VALUES ($1, $2, $3, 'pending', $4, now() + interval '14 days', $5)`,
        [invitationId, orgId, canonicalEmail, auth.activeMembership!.membershipId, tokenHash]
      );

      if (input.delivery !== 'link') await this.auditJobs.enqueueOutbox(tx, {
        orgId,
        topic: 'send_org_invitation',
        idempotencyKey: `invite:${invitationId}`,
        payload: {
          invitationId,
          orgId,
          recipientEmail: canonicalEmail,
          invitedEmail: canonicalEmail,
          invitationToken: rawToken
        }
      });

      await this.auditJobs.appendAudit(tx, {
        orgId, actorAccountId: auth.accountId, targetKind: 'invitation',
        targetId: invitationId, action: 'invitation_created',
        metadata: { delivery: input.delivery === 'link' ? 'link' : 'email' }
      });

      return { invitationId, invitedEmail: canonicalEmail, ...(emailOff() ? { emailOff: true } : {}) };
    });
  }

  async createInvitationShareLink(auth: AuthenticatedRequestContext, orgId: string, inviteId: string) {
    this.policy.assertOrgAction(auth, orgId, 'invite_member');
    const token = `cwos_inv_${crypto.randomBytes(24).toString('base64url')}`;
    const result = await this.db.query(
      `UPDATE org_invitations SET share_token_hash = $1
        WHERE org_id = $2 AND id = $3 AND state = 'pending' AND expires_at > now()
        RETURNING id`,
      [hashInviteToken(token), orgId, inviteId]
    );
    if (!result.rows.length) throw new DomainError('NOT_FOUND', 'This invitation is no longer open. Send a new invitation.');
    return { token };
  }

  async resendInvitation(
    auth: AuthenticatedRequestContext,
    orgId: string,
    inviteId: string
  ): Promise<{ invitationId: string; resent: true; emailOff?: boolean }> {
    this.policy.assertOrgAction(auth, orgId, 'invite_member');

    return this.db.withTransaction(async (tx) => {
      await tx.query('SELECT id FROM organisations WHERE id = $1 FOR UPDATE', [orgId]);
      const invRes = await tx.query<{ id: string; invited_email: string; state: string; resend_count: number }>(
        `SELECT id, invited_email::text, state, resend_count
           FROM org_invitations
          WHERE id = $1 AND org_id = $2
          FOR UPDATE`,
        [inviteId, orgId]
      );
      if (invRes.rows.length === 0) {
        throw new DomainError('NOT_FOUND', 'Invitation not found');
      }
      const inv = invRes.rows[0]!;
      if (inv.state === 'accepted' || inv.state === 'cancelled') {
        throw new DomainError('PRECONDITION_FAILED', 'Invitation can no longer be resent');
      }
      const replacement = await tx.query(
        `SELECT id FROM org_invitations
          WHERE org_id = $1 AND invited_email = $2 AND state = 'pending' AND id <> $3`,
        [orgId, inv.invited_email, inviteId]
      );
      if (replacement.rows.length) {
        throw new DomainError('CONFLICT', 'This person has a newer invitation. Use that invitation instead.');
      }
      const recent = await tx.query<{ count: number }>(
        `SELECT count(*)::int AS count FROM transactional_outbox
          WHERE org_id = $1 AND topic = 'send_org_invitation' AND payload->>'invitationId' = $2
            AND created_at > now() - interval '10 minutes'`,
        [orgId, inviteId]
      );
      if ((recent.rows[0]?.count ?? 0) >= 3) {
        throw new DomainError('PRECONDITION_FAILED', 'Wait 10 minutes before sending this invitation again.');
      }

      const rawToken = `cwos_inv_${crypto.randomBytes(24).toString('base64url')}`;
      const tokenHash = hashInviteToken(rawToken);
      const nextCount = Number(inv.resend_count) + 1;

      await tx.query(
        `UPDATE org_invitations
            SET state = 'pending',
                share_token_hash = CASE WHEN state = 'expired' OR expires_at <= now() THEN NULL ELSE share_token_hash END,
                expires_at = now() + interval '14 days',
                invite_token_hash = $1,
                resend_count = $2,
                last_sent_at = now()
          WHERE id = $3`,
        [tokenHash, nextCount, inviteId]
      );

      await this.auditJobs.enqueueOutbox(tx, {
        orgId,
        topic: 'send_org_invitation',
        idempotencyKey: `invite-resend:${inviteId}:${nextCount}`,
        payload: {
          invitationId: inviteId,
          orgId,
          recipientEmail: inv.invited_email,
          invitedEmail: inv.invited_email,
          invitationToken: rawToken
        }
      });
      await this.auditJobs.appendAudit(tx, {
        orgId, actorAccountId: auth.accountId, targetKind: 'invitation',
        targetId: inviteId, action: 'invitation_email_queued'
      });

      return { invitationId: inviteId, resent: true as const, ...(emailOff() ? { emailOff: true } : {}) };
    });
  }

  async cancelInvitation(
    auth: AuthenticatedRequestContext,
    orgId: string,
    inviteId: string
  ): Promise<{ invitationId: string; cancelled: true }> {
    this.policy.assertOrgAction(auth, orgId, 'invite_member');

    return this.db.withTransaction(async (tx) => {
      const invRes = await tx.query<{ id: string; state: string }>(
        `SELECT id, state FROM org_invitations WHERE id = $1 AND org_id = $2 FOR UPDATE`,
        [inviteId, orgId]
      );
      if (invRes.rows.length === 0) {
        throw new DomainError('NOT_FOUND', 'Invitation not found');
      }
      if (invRes.rows[0]!.state === 'accepted') {
        throw new DomainError('CONFLICT', 'Invitation has already been accepted');
      }
      await tx.query(
        `UPDATE org_invitations
            SET state = 'cancelled', cancelled_at = COALESCE(cancelled_at, now())
          WHERE id = $1`,
        [inviteId]
      );
      await this.auditJobs.appendAudit(tx, {
        orgId,
        actorAccountId: auth.accountId,
        targetKind: 'invitation',
        targetId: inviteId,
        action: 'invitation_cancelled'
      });
      return { invitationId: inviteId, cancelled: true as const };
    });
  }

  async listPendingInvitationsForCaller(
    auth: AuthenticatedRequestContext
  ): Promise<{ invitations: PendingInvitationSummary[] }> {
    if (!auth.emailVerified) {
      return { invitations: [] };
    }
    const res = await this.db.query<{
      id: string;
      org_id: string;
      org_name: string;
      invited_email: string;
      created_at: string;
      expires_at: string;
    }>(
      `SELECT i.id,
              i.org_id,
              o.display_name AS org_name,
              i.invited_email::text,
              i.created_at::text,
              i.expires_at::text
         FROM org_invitations i
         JOIN organisations o ON o.id = i.org_id
        WHERE i.invited_email = $1
          AND i.state = 'pending'
          AND i.expires_at > now()
          AND o.lifecycle IN ('active', 'restricted')
        ORDER BY i.created_at DESC`,
      [auth.canonicalEmail]
    );
    return {
      invitations: res.rows.map((r) => ({
        invitationId: r.id,
        orgId: r.org_id,
        orgName: r.org_name,
        invitedEmail: r.invited_email,
        invitedAt: new Date(r.created_at).toISOString(),
        expiresAt: new Date(r.expires_at).toISOString()
      }))
    };
  }

  /**
   * Privacy-preserving invitation lookup (UX §41.3; Phase 01 §§18–19):
   * - Never leaks Organisation name or invited email when signed out, expired, cancelled, or mismatched identity.
   * - Never exposes underlying billing restriction reasons during acceptance.
   */
  async lookupInvitationByToken(
    rawToken: string,
    auth: AuthenticatedRequestContext | null
  ): Promise<InvitationLookupResponse> {
    if (!rawToken || rawToken.trim().length < 10) {
      return {
        status: 'unavailable',
        message: 'This invitation link is invalid or unavailable. Request a fresh invitation from an Organisation Owner or Admin.'
      };
    }

    const tokenHash = hashInviteToken(rawToken.trim());
    const res = await this.db.query<{
      id: string;
      org_id: string;
      org_name: string;
      org_logo_url: string | null;
      inviter_name: string | null;
      org_lifecycle: OrganisationLifecycle;
      invited_email: string;
      state: string;
      expires_at: string;
      accepted_by_account_id: string | null;
    }>(
      `SELECT i.id,
              i.org_id,
              o.display_name AS org_name,
              o.logo_url AS org_logo_url,
              inviter.display_name AS inviter_name,
              o.lifecycle AS org_lifecycle,
              i.invited_email::text,
              i.state,
              i.expires_at::text,
              i.accepted_by_account_id::text
         FROM org_invitations i
         JOIN organisations o ON o.id = i.org_id
         LEFT JOIN memberships manager ON manager.id = i.invited_by_membership_id
         LEFT JOIN accounts inviter ON inviter.id = manager.account_id
        WHERE i.invite_token_hash = $1 OR i.share_token_hash = $1`,
      [tokenHash]
    );

    if (res.rows.length === 0) {
      return {
        status: 'unavailable',
        message: 'This invitation link is invalid or has expired. Ask an Organisation Owner or Admin to send a new invitation.'
      };
    }

    const inv = res.rows[0]!;
    if (inv.org_lifecycle === 'pending_deletion' || inv.org_lifecycle === 'deleted') {
      return {
        status: 'unavailable',
        message: 'This invitation is no longer available.'
      };
    }

    if (inv.state === 'accepted') {
      if (auth && auth.activeMembership?.orgId === inv.org_id) {
        return {
          status: 'already_member',
          orgId: inv.org_id,
          orgName: inv.org_name,
          invitedEmail: inv.invited_email,
          message: 'You are already a member of this Organisation.'
        };
      }
      return {
        status: 'unavailable',
        message: 'This invitation has already been used.'
      };
    }

    if (inv.state !== 'pending' || Date.parse(inv.expires_at) <= Date.now()) {
      return {
        status: 'unavailable',
        message: 'This invitation has expired or was cancelled. Ask an Organisation Owner or Admin for a new invitation.'
      };
    }

    if (!auth || !auth.emailVerified) {
      return {
        status: 'requires_auth',
        message: 'A studio wants to work with you here. Sign in, or sign up with the email address this invitation was sent to.'
      };
    }

    if (normalizeCanonicalEmail(auth.canonicalEmail) !== normalizeCanonicalEmail(inv.invited_email)) {
      return {
        status: 'identity_mismatch',
        signedInEmail: auth.canonicalEmail,
        message: 'This invitation was sent to another email address. Sign in with the account of that address.'
      };
    }

    if (auth.activeMembership) {
      if (auth.activeMembership.orgId === inv.org_id) {
        return {
          status: 'already_member',
          orgId: inv.org_id,
          orgName: inv.org_name,
          invitedEmail: inv.invited_email,
          message: 'You are already an active member of this Organisation.'
        };
      }
      return {
        status: 'already_active_other_org',
        orgId: inv.org_id,
        orgName: inv.org_name,
        invitedEmail: inv.invited_email,
        message: 'One account belongs to one Organisation. Leave the one you are in first, then open this invitation again.'
      };
    }

    return {
      status: 'eligible',
      orgId: inv.org_id,
      orgName: inv.org_name,
      orgLogoUrl: inv.org_logo_url ?? undefined,
      inviterName: inv.inviter_name ?? undefined,
      invitedEmail: inv.invited_email,
      expiresAt: new Date(inv.expires_at).toISOString(),
      message: `Accept this invitation to join ${inv.org_name} as a Member.`
    };
  }

  /**
   * Accepts an invitation either by opaque token OR by (orgId, inviteId):
   * - Requires verified canonical email matching invited email
   * - Allows Restricted Organisation acceptance cleanly without revealing billing state
   * - Blocks active membership in another Organisation (single active Org in MVP)
   * - Reactivates Former Member as Member only with bumped activation_generation
   * - Handles concurrent/repeated acceptance idempotently
   */
  async acceptInvitationByInput(
    auth: AuthenticatedRequestContext,
    input: AcceptInvitationRequest
  ): Promise<{
    membershipId: string;
    orgId: string;
    orgLifecycle: OrganisationLifecycle;
    activationGeneration: number;
    role: 'member';
    idempotentReplay?: boolean;
  }> {
    if (!auth.emailVerified) {
      throw new DomainError(
        'FORBIDDEN',
        'Verify your canonical email address before accepting an invitation'
      );
    }

    return this.db.withTransaction(async (tx) => {
      const invRes = await tx.query<{
        id: string;
        org_id: string;
        invited_email: string;
        state: string;
        expires_at: string;
        accepted_by_account_id: string | null;
        org_lifecycle: OrganisationLifecycle;
      }>(
        input.token
          ? `SELECT i.id,
                    i.org_id,
                    i.invited_email::text,
                    i.state,
                    i.expires_at::text,
                    i.accepted_by_account_id::text,
                    o.lifecycle AS org_lifecycle
               FROM org_invitations i
               JOIN organisations o ON o.id = i.org_id
              WHERE i.invite_token_hash = $1 OR i.share_token_hash = $1
              FOR UPDATE OF i`
          : `SELECT i.id,
                    i.org_id,
                    i.invited_email::text,
                    i.state,
                    i.expires_at::text,
                    i.accepted_by_account_id::text,
                    o.lifecycle AS org_lifecycle
               FROM org_invitations i
               JOIN organisations o ON o.id = i.org_id
              WHERE i.id = $1 AND i.org_id = $2
              FOR UPDATE OF i`,
        input.token ? [hashInviteToken(input.token.trim())] : [input.inviteId, input.orgId]
      );

      if (invRes.rows.length === 0) {
        throw new DomainError('NOT_FOUND', 'Invitation not found');
      }
      const inv = invRes.rows[0]!;

      if (inv.org_lifecycle === 'pending_deletion' || inv.org_lifecycle === 'deleted') {
        throw new DomainError('PRECONDITION_FAILED', 'This invitation is no longer available');
      }

      if (normalizeCanonicalEmail(inv.invited_email) !== normalizeCanonicalEmail(auth.canonicalEmail)) {
        throw new DomainError(
          'FORBIDDEN',
          'Signed-in account does not match the invited verified email address'
        );
      }

      // Idempotent replay / concurrent acceptance when this exact account already became Member
      if (inv.state === 'accepted' && inv.accepted_by_account_id === auth.accountId) {
        const memRow = await tx.query<{
          id: string;
          activation_generation: string;
          role: string;
          state: string;
        }>(
          `SELECT id, activation_generation::text, role, state
             FROM memberships
            WHERE org_id = $1 AND account_id = $2`,
          [inv.org_id, auth.accountId]
        );
        if (memRow.rows.length > 0 && memRow.rows[0]!.state === 'active') {
          return {
            membershipId: memRow.rows[0]!.id,
            orgId: inv.org_id,
            orgLifecycle: inv.org_lifecycle,
            activationGeneration: Number(memRow.rows[0]!.activation_generation),
            role: 'member' as const,
            idempotentReplay: true
          };
        }
      }

      if (auth.activeMembership) {
        if (auth.activeMembership.orgId === inv.org_id) {
          return {
            membershipId: auth.activeMembership.membershipId,
            orgId: inv.org_id,
            orgLifecycle: inv.org_lifecycle,
            activationGeneration: auth.activeMembership.activationGeneration,
            role: 'member' as const,
            idempotentReplay: true
          };
        }
        throw new DomainError(
          'SINGLE_ACTIVE_ORG_LIMIT',
          'Leave your current active Organisation before accepting another invitation'
        );
      }

      if (inv.state !== 'pending' || Date.parse(inv.expires_at) <= Date.now()) {
        throw new DomainError('PRECONDITION_FAILED', 'Invitation is no longer active');
      }

      const prevMem = await tx.query<{ id: string; activation_generation: string }>(
        `SELECT id, activation_generation::text
           FROM memberships
          WHERE org_id = $1 AND account_id = $2
          FOR UPDATE`,
        [inv.org_id, auth.accountId]
      );

      let membershipId: string;
      let nextGeneration = 1;

      if (prevMem.rows.length > 0) {
        membershipId = prevMem.rows[0]!.id;
        nextGeneration = Number(prevMem.rows[0]!.activation_generation) + 1;
        await tx.query(
          `UPDATE memberships
              SET state = 'active',
                  role = 'member',
                  activation_generation = $1,
                  joined_at = now(),
                  ended_at = NULL
            WHERE id = $2`,
          [nextGeneration, membershipId]
        );
      } else {
        membershipId = crypto.randomUUID();
        await tx.query(
          `INSERT INTO memberships (id, org_id, account_id, role, state, activation_generation)
           VALUES ($1, $2, $3, 'member', 'active', 1)`,
          [membershipId, inv.org_id, auth.accountId]
        );
      }

      await tx.query(
        `UPDATE org_invitations
            SET state = 'accepted',
                accepted_by_account_id = $1,
                accepted_at = now()
          WHERE id = $2`,
        [auth.accountId, inv.id]
      );

      await tx.query(
        `UPDATE organisations
            SET authorization_epoch = authorization_epoch + 1, updated_at = now()
          WHERE id = $1`,
        [inv.org_id]
      );

      await this.auditJobs.appendAudit(tx, {
        orgId: inv.org_id,
        actorAccountId: auth.accountId,
        targetKind: 'membership',
        targetId: membershipId,
        action: prevMem.rows.length > 0 ? 'former_member_reactivated' : 'member_joined',
        metadata: { activationGeneration: nextGeneration }
      });
      await this.tellAboutPlanSize(tx, inv.org_id);

      return {
        membershipId,
        orgId: inv.org_id,
        orgLifecycle: inv.org_lifecycle,
        activationGeneration: nextGeneration,
        role: 'member' as const
      };
    });
  }

  /** Someone joined. When that makes the plan larger, the people who look after billing hear it now and not from the bill. */
  private async tellAboutPlanSize(tx: SqlExecutor, orgId: string) {
    const members = Number((await tx.query<{ count: string }>(`SELECT count(*)::text AS count FROM memberships WHERE org_id = $1 AND state = 'active'`, [orgId])).rows[0]!.count);
    const now = evaluateBillingBand(members);
    if (now.band === evaluateBillingBand(members - 1).band && now.band !== 'band_21_50') return;
    const admins = await tx.query<{ id: string; account_id: string }>(`SELECT id, account_id FROM memberships WHERE org_id = $1 AND state = 'active' AND role IN ('admin', 'owner')`, [orgId]);
    for (const admin of admins.rows) {
      await this.notify.send(tx, {
        orgId, membershipId: admin.id, accountId: admin.account_id, category: 'billing_expiry', dedupeKey: `plan-size:${orgId}:${members}:${new Date().toISOString().slice(0, 10)}`,
        title: `Your plan size is now ${BILLING_BAND_NAMES[now.band]}`, body: `${members} people work in your Organisation. The next bill follows this number.`, targetKind: 'subscription'
      });
    }
  }

  async acceptInvitation(
    auth: AuthenticatedRequestContext,
    orgId: string,
    inviteId: string
  ): Promise<{ membershipId: string; activationGeneration: number; role: 'member' }> {
    const res = await this.acceptInvitationByInput(auth, { orgId, inviteId });
    return {
      membershipId: res.membershipId,
      activationGeneration: res.activationGeneration,
      role: res.role
    };
  }

  /**
   * Preview offboarding impact for Remove from Organisation or Leave Organisation confirmation.
   */
  previewOffboarding(auth: AuthenticatedRequestContext, orgId: string, targetMembershipId: string) {
    return this.continuity.previewMemberOffboarding(auth, orgId, targetMembershipId);
  }

  /**
   * Offboards a Member/Admin atomically with downstream Task/Schedule/Team/Grant continuity,
   * notification consolidation, and stale-token revocation.
   */
  async offboardMember(
    auth: AuthenticatedRequestContext,
    orgId: string,
    targetMembershipId: string
  ): Promise<{ offboarded: true; nextGeneration: number; impact: OffboardingImpactSummary }> {
    this.policy.assertOrgAction(auth, orgId, 'manage_members');

    return this.db.withTransaction(async (tx) => {
      const { actor } = await this.continuity.assertFreshActorAuthorityInTx(tx, auth, orgId, {
        action: 'manage_members'
      });

      if (targetMembershipId === actor.membershipId) {
        if (actor.isPrimaryOwner) {
          throw new DomainError(
            'PRIMARY_OWNER_REQUIRED',
            'Primary Owner must transfer Primary Ownership before leaving or being removed'
          );
        }
        throw new DomainError(
          'VALIDATION_ERROR',
          'To end your own membership, choose Leave Organisation.'
        );
      }

      return this.continuity.executeMemberOffboardingInTx(tx, {
        orgId,
        actorAccountId: auth.accountId,
        targetMembershipId,
        reason: 'admin_removed',
        actorIsPrimaryOwner: actor.isPrimaryOwner
      });
    });
  }

  /**
   * Self-service Leave [Organisation Name] (Product §§3A.7, 6.1.1, 24.3).
   * Ends active membership cleanly without deleting account or shared work.
   * Primary Owner must complete accepted transfer first; non-Primary Owners require fresh reauth.
   */
  async leaveOrganisation(
    auth: AuthenticatedRequestContext,
    orgId: string,
    input: LeaveOrganisationRequest
  ): Promise<{ left: true; orgId: string; nextGeneration: number; impact: OffboardingImpactSummary }> {
    this.policy.assertOrgAction(auth, orgId, 'leave_organisation');

    return this.db.withTransaction(async (tx) => {
      const actorIsOwner = auth.activeMembership?.role === 'owner';
      const { actor } = await this.continuity.assertFreshActorAuthorityInTx(tx, auth, orgId, {
        action: 'leave_organisation',
        requireReauth: actorIsOwner,
        reauthAssertion: input.reauthAssertion
      });

      const offboarded = await this.continuity.executeMemberOffboardingInTx(tx, {
        orgId,
        actorAccountId: auth.accountId,
        targetMembershipId: actor.membershipId,
        reason: 'self_left',
        actorIsPrimaryOwner: actor.isPrimaryOwner
      });

      return {
        left: true as const,
        orgId,
        nextGeneration: offboarded.nextGeneration,
        impact: offboarded.impact
      };
    });
  }

  /**
   * Owner/Admin role transition between Member and Admin inside People -> Manage Members.
   * Deliberately prohibits mutating any Owner (Owner status lives solely in Organisation Management).
   */
  async changeMemberRole(
    auth: AuthenticatedRequestContext,
    orgId: string,
    targetMembershipId: string,
    input: ChangeMemberRoleRequest
  ): Promise<{ membershipId: string; role: 'member' | 'admin'; rowRevision: number }> {
    this.policy.assertOrgAction(auth, orgId, 'promote_or_demote_admin');

    return this.db.withTransaction(async (tx) => {
      const { actor, orgLifecycle, primaryOwnerMembershipId } =
        await this.continuity.assertFreshActorAuthorityInTx(tx, auth, orgId, {
          action: 'promote_or_demote_admin'
        });

      const targetRes = await tx.query<{
        id: string;
        role: OrganisationRole;
        state: 'active' | 'former';
        row_revision: string;
      }>(
        `SELECT id, role, state, row_revision::text
           FROM memberships
          WHERE id = $1 AND org_id = $2
          FOR UPDATE`,
        [targetMembershipId, orgId]
      );
      if (targetRes.rows.length === 0) {
        throw new DomainError('NOT_FOUND', 'Membership not found');
      }
      const target = targetRes.rows[0]!;

      const decision = canChangeMemberRole({
        actor,
        targetOrgId: asBrand<OrganisationId>(orgId),
        targetMembershipId: asBrand(targetMembershipId),
        targetState: target.state,
        targetCurrentRole: target.role,
        targetIsPrimaryOwner: primaryOwnerMembershipId === target.id,
        nextRole: input.role,
        orgLifecycle
      });

      if (!decision.allowed) {
        if (decision.code === 'DENY_PRIMARY_OWNER_ONLY') {
          throw new DomainError('PRIMARY_OWNER_REQUIRED', decision.reason);
        }
        if (decision.code === 'DENY_INACTIVE_MEMBERSHIP') {
          throw new DomainError('PRECONDITION_FAILED', decision.reason);
        }
        throw new DomainError('FORBIDDEN', decision.reason);
      }

      const upd = await tx.query<{ row_revision: string }>(
        `UPDATE memberships
            SET role = $1,
                row_revision = row_revision + 1,
                updated_at = now()
          WHERE id = $2
          RETURNING row_revision::text`,
        [input.role, targetMembershipId]
      );

      await tx.query(
        `UPDATE organisations
            SET authorization_epoch = authorization_epoch + 1, updated_at = now()
          WHERE id = $1`,
        [orgId]
      );

      await this.auditJobs.appendAudit(tx, {
        orgId,
        actorAccountId: auth.accountId,
        targetKind: 'membership',
        targetId: targetMembershipId,
        action: 'member_role_changed',
        metadata: { previousRole: target.role, nextRole: input.role }
      });

      return {
        membershipId: targetMembershipId,
        role: input.role,
        rowRevision: Number(upd.rows[0]!.row_revision)
      };
    });
  }

  /**
   * Reinvites a Former Member using the standard verified invitation flow (Product §6.1.1; UX §35.2).
   * Ties to the Former Member's current account email and never auto-restores previous Teams/Project access.
   */
  async reinviteFormerMember(auth: AuthenticatedRequestContext, orgId: string, targetMembershipId: string) {
    this.policy.assertOrgAction(auth, orgId, 'invite_member');

    const formerRes = await this.db.query<{ state: string; canonical_email: string }>(
      `SELECT m.state, a.canonical_email::text AS canonical_email
         FROM memberships m
         JOIN accounts a ON a.id = m.account_id
        WHERE m.id = $1 AND m.org_id = $2`,
      [targetMembershipId, orgId]
    );
    if (formerRes.rows.length === 0) {
      throw new DomainError('NOT_FOUND', 'Former membership not found');
    }
    if (formerRes.rows[0]!.state !== 'former') {
      throw new DomainError('CONFLICT', 'This person is already in your Organisation.');
    }
    return this.inviteMember(auth, orgId, { email: formerRes.rows[0]!.canonical_email });
  }

  /**
   * Atomic Primary Owner transfer (Product §3A.2, §3A.6; Tech §33.2):
   * Guarantees zero intermediate 0- or 2-Primary-Owner state inside serialised transaction.
   */
  async transferPrimaryOwnership(
    auth: AuthenticatedRequestContext,
    orgId: string,
    input: TransferPrimaryOwnerRequest
  ): Promise<{ primaryOwnerMembershipId: string }> {
    this.policy.assertOrgAction(auth, orgId, 'transfer_primary_ownership');
    if (!input.reauthAssertion.trim()) {
      throw new DomainError('REAUTH_REQUIRED', 'Confirm that it is you first.');
    }

    return this.db.withTransaction(async (tx) => {
      const targetRes = await tx.query<{ id: string; role: string; state: string }>(
        `SELECT id, role, state
           FROM memberships
          WHERE id = $1 AND org_id = $2
          FOR UPDATE`,
        [input.targetMembershipId, orgId]
      );
      if (targetRes.rows.length === 0 || targetRes.rows[0]!.state !== 'active') {
        throw new DomainError('PRECONDITION_FAILED', 'Choose someone who is a Member of this Organisation now.');
      }

      if (targetRes.rows[0]!.role !== 'owner') {
        await tx.query(`UPDATE memberships SET role = 'owner' WHERE id = $1`, [input.targetMembershipId]);
      }

      await tx.query(
        `UPDATE organisations
            SET primary_owner_membership_id = $1, updated_at = now()
          WHERE id = $2`,
        [input.targetMembershipId, orgId]
      );

      await this.auditJobs.appendAudit(tx, {
        orgId,
        actorAccountId: auth.accountId,
        targetKind: 'organisation',
        targetId: orgId,
        action: 'primary_ownership_transferred',
        metadata: { newPrimaryOwnerMembershipId: input.targetMembershipId }
      });

      return { primaryOwnerMembershipId: input.targetMembershipId };
    });
  }
}

@Controller('v1/orgs')
@UseGuards(AuthContextGuard)
export class OrganisationsController {
  constructor(private readonly orgsService: OrganisationsService) {}

  @Post()
  createOrg(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Body(new ZodValidationPipe(CreateOrganisationRequestSchema)) body: CreateOrganisationRequest
  ) {
    return this.orgsService.createOrganisation(auth, body);
  }

  @Get('current')
  getCurrent(@CurrentAuth() auth: AuthenticatedRequestContext) {
    return this.orgsService.getCurrentOrganisation(auth);
  }

  @Post(':orgId/invite')
  invite(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Param('orgId') orgId: string,
    @Body(new ZodValidationPipe(InviteMemberRequestSchema)) body: InviteMemberRequest
  ) {
    return this.orgsService.inviteMember(auth, orgId, body);
  }

  @Post(':orgId/invitations/:inviteId/resend')
  @HttpCode(HttpStatus.OK)
  resend(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Param('orgId') orgId: string,
    @Param('inviteId') inviteId: string
  ) {
    return this.orgsService.resendInvitation(auth, orgId, inviteId);
  }

  @Post(':orgId/invitations/:inviteId/share-link')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'no-store')
  shareLink(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Param('orgId') orgId: string,
    @Param('inviteId') inviteId: string
  ) {
    return this.orgsService.createInvitationShareLink(auth, orgId, inviteId);
  }

  @Post(':orgId/invitations/:inviteId/cancel')
  @HttpCode(HttpStatus.OK)
  cancel(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Param('orgId') orgId: string,
    @Param('inviteId') inviteId: string
  ) {
    return this.orgsService.cancelInvitation(auth, orgId, inviteId);
  }

  @Post(':orgId/invitations/:inviteId/accept')
  accept(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Param('orgId') orgId: string,
    @Param('inviteId') inviteId: string
  ) {
    return this.orgsService.acceptInvitation(auth, orgId, inviteId);
  }

  @Get(':orgId/members/:membershipId/offboard-preview')
  offboardPreview(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Param('orgId') orgId: string,
    @Param('membershipId') membershipId: string
  ) {
    return this.orgsService.previewOffboarding(auth, orgId, membershipId);
  }

  @Post(':orgId/members/:membershipId/offboard')
  offboard(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Param('orgId') orgId: string,
    @Param('membershipId') membershipId: string,
    @Body(new ZodValidationPipe(OffboardMemberBodySchema)) _body?: OffboardMemberBody
  ) {
    return this.orgsService.offboardMember(auth, orgId, membershipId);
  }

  @Post(':orgId/members/:membershipId/role')
  @HttpCode(HttpStatus.OK)
  changeRole(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Param('orgId') orgId: string,
    @Param('membershipId') membershipId: string,
    @Body(new ZodValidationPipe(ChangeMemberRoleRequestSchema)) body: ChangeMemberRoleRequest
  ) {
    return this.orgsService.changeMemberRole(auth, orgId, membershipId, body);
  }

  @Post(':orgId/members/:membershipId/reinvite')
  reinviteFormer(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Param('orgId') orgId: string,
    @Param('membershipId') membershipId: string
  ) {
    return this.orgsService.reinviteFormerMember(auth, orgId, membershipId);
  }

  @Post(':orgId/leave')
  @HttpCode(HttpStatus.OK)
  leaveOrganisation(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Param('orgId') orgId: string,
    @Body(new ZodValidationPipe(LeaveOrganisationRequestSchema)) body: LeaveOrganisationRequest
  ) {
    return this.orgsService.leaveOrganisation(auth, orgId, body);
  }

  @Post(':orgId/primary-owner/transfer')
  transferPrimaryOwner(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Param('orgId') orgId: string,
    @Body(new ZodValidationPipe(TransferPrimaryOwnerRequestSchema)) body: TransferPrimaryOwnerRequest
  ) {
    return this.orgsService.transferPrimaryOwnership(auth, orgId, body);
  }
}

@Controller('v1/invitations')
export class InvitationsController {
  constructor(private readonly orgsService: OrganisationsService) {}

  @Get('pending')
  @UseGuards(AuthContextGuard)
  listPending(@CurrentAuth() auth: AuthenticatedRequestContext) {
    return this.orgsService.listPendingInvitationsForCaller(auth);
  }

  @Get('lookup')
  @Header('Cache-Control', 'no-store')
  @UseGuards(OptionalAuthContextGuard)
  lookup(
    @Query('token') token = '',
    @OptionalCurrentAuth() auth: AuthenticatedRequestContext | null
  ) {
    return this.orgsService.lookupInvitationByToken(token, auth);
  }

  @Post('lookup')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'no-store')
  @UseGuards(OptionalAuthContextGuard)
  lookupSharedLink(
    @Body(new ZodValidationPipe(InvitationLinkLookupRequestSchema)) body: { token: string },
    @OptionalCurrentAuth() auth: AuthenticatedRequestContext | null
  ) {
    return this.orgsService.lookupInvitationByToken(body.token, auth);
  }

  @Post('accept')
  @UseGuards(AuthContextGuard)
  @HttpCode(HttpStatus.OK)
  acceptByBody(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Body(new ZodValidationPipe(AcceptInvitationRequestSchema)) body: AcceptInvitationRequest
  ) {
    return this.orgsService.acceptInvitationByInput(auth, body);
  }
}

@Module({
  imports: [PolicyModule, AuditJobsModule, NotifyModule, PeopleGovernanceSharedModule],
  controllers: [OrganisationsController, InvitationsController, OwnershipGovernanceController],
  providers: [OrganisationsService, OwnershipGovernanceService],
  exports: [OrganisationsService, OwnershipGovernanceService]
})
export class OrganisationsModule {}
