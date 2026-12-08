import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Injectable,
  Param,
  Post,
  UseGuards
} from '@nestjs/common';
import crypto from 'node:crypto';
import {
  AcceptGovernanceRequest,
  AcceptGovernanceRequestSchema,
  InitiateAddOwnerRequest,
  InitiateAddOwnerRequestSchema,
  InitiateOwnershipRecoveryRequest,
  InitiateOwnershipRecoveryRequestSchema,
  InitiatePrimaryTransferRequest,
  InitiatePrimaryTransferRequestSchema,
  PrimaryOwnerManageOwnerRequest,
  PrimaryOwnerManageOwnerRequestSchema,
  VoluntaryOwnerStepDownRequest,
  VoluntaryOwnerStepDownRequestSchema
} from '@cwos/api-contracts';
import { DomainError } from '@cwos/domain';
import {
  AuthContextGuard,
  AuthenticatedRequestContext,
  CurrentAuth
} from '../../common/auth/auth-context.guard';
import { DatabaseService } from '../../common/database/database.service';
import { ZodValidationPipe } from '../../common/validation/zod-validation.pipe';
import { AuditJobsService } from '../audit-jobs/audit-jobs.module';
import { ContinuityReconciliationService } from '../people-teams/continuity-reconciliation.service';
import { PolicyService } from '../policy/policy.module';

export interface GovernanceOwnerEntry {
  membershipId: string;
  accountId: string;
  displayName: string;
  canonicalEmail: string;
  isPrimaryOwner: boolean;
}

export interface GovernanceRequestSummary {
  id: string;
  requestKind: 'add_owner' | 'transfer_primary_ownership';
  status: string;
  initiatedByMembershipId: string;
  targetMembershipId: string;
  targetDisplayName: string;
  expiresAt: string;
  createdAt: string;
}

/**
 * Protected Ownership Governance Service (Product §3A.6, §6.1; UX §10.5).
 * Deliberately housed outside People / Manage Members so Admin cannot inspect or mutate Owners.
 */
@Injectable()
export class OwnershipGovernanceService {
  constructor(
    private readonly db: DatabaseService,
    private readonly policy: PolicyService,
    private readonly auditJobs: AuditJobsService,
    private readonly continuity: ContinuityReconciliationService
  ) {}

  async getGovernanceSummary(auth: AuthenticatedRequestContext, orgId: string) {
    if (!auth.activeMembership || auth.activeMembership.orgId !== orgId) {
      throw new DomainError('CROSS_ORG_ISOLATION_VIOLATION', 'Cross-organisation access denied', {
        statusCode: 404
      });
    }
    if (auth.activeMembership.role !== 'owner') {
      throw new DomainError('FORBIDDEN', 'Organisation Management governance is visible to Owners only');
    }

    const ownersRes = await this.db.query<{
      membership_id: string;
      account_id: string;
      display_name: string | null;
      canonical_email: string;
      is_primary: boolean;
    }>(
      `SELECT m.id AS membership_id,
              m.account_id,
              a.display_name,
              a.canonical_email::text AS canonical_email,
              (o.primary_owner_membership_id = m.id) AS is_primary
         FROM memberships m
         JOIN accounts a ON a.id = m.account_id
         JOIN organisations o ON o.id = m.org_id
        WHERE m.org_id = $1 AND m.state = 'active' AND m.role = 'owner'
        ORDER BY (o.primary_owner_membership_id = m.id) DESC, m.joined_at ASC`,
      [orgId]
    );

    const requestsRes = await this.db.query<{
      id: string;
      request_kind: 'add_owner' | 'transfer_primary_ownership';
      status: string;
      initiated_by_membership_id: string;
      target_membership_id: string;
      display_name: string | null;
      canonical_email: string;
      expires_at: string;
      created_at: string;
    }>(
      `SELECT r.id,
              r.request_kind,
              r.status,
              r.initiated_by_membership_id,
              r.target_membership_id,
              a.display_name,
              a.canonical_email::text AS canonical_email,
              r.expires_at::text,
              r.created_at::text
         FROM ownership_governance_requests r
         JOIN memberships tm ON tm.id = r.target_membership_id
         JOIN accounts a ON a.id = tm.account_id
        WHERE r.org_id = $1 AND r.status = 'pending' AND r.expires_at > now()
        ORDER BY r.created_at DESC`,
      [orgId]
    );

    const recoveryRes = await this.db.query<{
      id: string;
      status: string;
      verification_channel: string;
      created_at: string;
    }>(
      `SELECT id, status, verification_channel, created_at::text
         FROM ownership_recovery_requests
        WHERE org_id = $1
        ORDER BY created_at DESC
        LIMIT 10`,
      [orgId]
    );

    return {
      owners: ownersRes.rows.map((r) => ({
        membershipId: r.membership_id,
        accountId: r.account_id,
        displayName: r.display_name?.trim() || r.canonical_email,
        canonicalEmail: r.canonical_email,
        isPrimaryOwner: r.is_primary
      })),
      pendingRequests: requestsRes.rows.map((r) => ({
        id: r.id,
        requestKind: r.request_kind,
        status: r.status,
        initiatedByMembershipId: r.initiated_by_membership_id,
        targetMembershipId: r.target_membership_id,
        targetDisplayName: r.display_name?.trim() || r.canonical_email,
        expiresAt: r.expires_at,
        createdAt: r.created_at
      })),
      recoveryRequests: recoveryRes.rows.map((r) => ({
        id: r.id,
        status: r.status,
        verificationChannel: r.verification_channel,
        createdAt: r.created_at
      }))
    };
  }

  /**
   * Any current Owner initiates Add Owner with fresh reauth & confirmation.
   * Recipient must explicitly accept before gaining Owner role.
   */
  async initiateAddOwner(
    auth: AuthenticatedRequestContext,
    orgId: string,
    input: InitiateAddOwnerRequest
  ) {
    this.policy.assertOrgAction(auth, orgId, 'add_owner');

    return this.db.withTransaction(async (tx) => {
      const { actor } = await this.continuity.assertFreshActorAuthorityInTx(tx, auth, orgId, {
        action: 'add_owner',
        requireReauth: true,
        reauthAssertion: input.reauthAssertion
      });

      const targetRes = await tx.query<{
        id: string;
        role: string;
        state: string;
        display_name: string | null;
        canonical_email: string;
      }>(
        `SELECT m.id, m.role, m.state, a.display_name, a.canonical_email::text AS canonical_email
           FROM memberships m
           JOIN accounts a ON a.id = m.account_id
          WHERE m.id = $1 AND m.org_id = $2
          FOR UPDATE OF m`,
        [input.targetMembershipId, orgId]
      );
      if (targetRes.rows.length === 0 || targetRes.rows[0]!.state !== 'active') {
        throw new DomainError('PRECONDITION_FAILED', 'Target must be an active Organisation Member');
      }
      const target = targetRes.rows[0]!;
      if (target.role === 'owner') {
        throw new DomainError('CONFLICT', 'Selected Member is already an Organisation Owner');
      }

      const requestId = crypto.randomUUID();
      await tx.query(
        `INSERT INTO ownership_governance_requests (
           id, org_id, request_kind, status, initiated_by_membership_id, target_membership_id,
           initiator_reauthenticated_at, expires_at
         ) VALUES ($1, $2, 'add_owner', 'pending', $3, $4, now(), now() + interval '7 days')`,
        [requestId, orgId, actor.membershipId, input.targetMembershipId]
      );

      const targetLabel = target.display_name?.trim() || target.canonical_email;
      await this.continuity.emitConsolidatedAdminNoticeInTx(tx, {
        orgId,
        category: 'ownership_governance',
        recipientScope: 'owners_only',
        dedupeKey: `gov_req:${requestId}`,
        title: 'Add Owner requested',
        body: `An Owner invitation was sent to ${targetLabel}. Owner authority awaits explicit acceptance.`,
        targetKind: 'ownership_governance_request',
        targetId: requestId
      });

      await this.auditJobs.appendAudit(tx, {
        orgId,
        actorAccountId: auth.accountId,
        targetKind: 'ownership_governance_request',
        targetId: requestId,
        action: 'add_owner_initiated',
        metadata: { targetMembershipId: input.targetMembershipId }
      });

      return { requestId, status: 'pending' as const, targetMembershipId: input.targetMembershipId };
    });
  }

  /**
   * Primary Owner ONLY initiates Primary Ownership transfer with reauth & consequence review.
   * Successor must explicitly accept before Primary Owner switches atomically.
   */
  async initiatePrimaryOwnershipTransfer(
    auth: AuthenticatedRequestContext,
    orgId: string,
    input: InitiatePrimaryTransferRequest
  ) {
    this.policy.assertOrgAction(auth, orgId, 'transfer_primary_ownership');

    return this.db.withTransaction(async (tx) => {
      const { actor, primaryOwnerMembershipId } = await this.continuity.assertFreshActorAuthorityInTx(
        tx,
        auth,
        orgId,
        {
          action: 'transfer_primary_ownership',
          requireReauth: true,
          reauthAssertion: input.reauthAssertion
        }
      );

      if (input.targetMembershipId === primaryOwnerMembershipId) {
        throw new DomainError('VALIDATION_ERROR', 'Target Member is already the Primary Owner');
      }

      const targetRes = await tx.query<{
        id: string;
        state: string;
        display_name: string | null;
        canonical_email: string;
      }>(
        `SELECT m.id, m.state, a.display_name, a.canonical_email::text AS canonical_email
           FROM memberships m
           JOIN accounts a ON a.id = m.account_id
          WHERE m.id = $1 AND m.org_id = $2
          FOR UPDATE OF m`,
        [input.targetMembershipId, orgId]
      );
      if (targetRes.rows.length === 0 || targetRes.rows[0]!.state !== 'active') {
        throw new DomainError('PRECONDITION_FAILED', 'Successor must be an active Organisation Member');
      }
      const target = targetRes.rows[0]!;

      const existingPending = await tx.query<{ id: string }>(
        `SELECT id
           FROM ownership_governance_requests
          WHERE org_id = $1 AND request_kind = 'transfer_primary_ownership' AND status = 'pending' AND expires_at > now()`,
        [orgId]
      );
      if (existingPending.rows.length > 0) {
        throw new DomainError(
          'CONFLICT',
          'A Primary Ownership transfer request is already pending acceptance'
        );
      }

      const requestId = crypto.randomUUID();
      await tx.query(
        `INSERT INTO ownership_governance_requests (
           id, org_id, request_kind, status, initiated_by_membership_id, target_membership_id,
           initiator_reauthenticated_at, expires_at
         ) VALUES ($1, $2, 'transfer_primary_ownership', 'pending', $3, $4, now(), now() + interval '7 days')`,
        [requestId, orgId, actor.membershipId, input.targetMembershipId]
      );

      const targetLabel = target.display_name?.trim() || target.canonical_email;
      await this.continuity.emitConsolidatedAdminNoticeInTx(tx, {
        orgId,
        category: 'ownership_governance',
        recipientScope: 'owners_only',
        dedupeKey: `gov_req:${requestId}`,
        title: 'Primary Ownership transfer initiated',
        body: `Transfer of Primary Ownership to ${targetLabel} is pending recipient acceptance.`,
        targetKind: 'ownership_governance_request',
        targetId: requestId
      });

      await this.auditJobs.appendAudit(tx, {
        orgId,
        actorAccountId: auth.accountId,
        targetKind: 'ownership_governance_request',
        targetId: requestId,
        action: 'primary_ownership_transfer_initiated',
        metadata: { targetMembershipId: input.targetMembershipId }
      });

      return { requestId, status: 'pending' as const, targetMembershipId: input.targetMembershipId };
    });
  }

  /**
   * Intended recipient explicitly accepts Add Owner or Transfer Primary Ownership with fresh reauth.
   */
  async acceptGovernanceRequest(
    auth: AuthenticatedRequestContext,
    orgId: string,
    requestId: string,
    input: AcceptGovernanceRequest
  ) {
    return this.db.withTransaction(async (tx) => {
      const { actor } = await this.continuity.assertFreshActorAuthorityInTx(tx, auth, orgId, {
        action: 'view_workspace',
        requireReauth: true,
        reauthAssertion: input.reauthAssertion
      });

      const reqRes = await tx.query<{
        id: string;
        request_kind: 'add_owner' | 'transfer_primary_ownership';
        status: string;
        target_membership_id: string;
        initiated_by_membership_id: string;
        expires_at: string;
      }>(
        `SELECT id, request_kind, status, target_membership_id, initiated_by_membership_id, expires_at::text
           FROM ownership_governance_requests
          WHERE id = $1 AND org_id = $2
          FOR UPDATE`,
        [requestId, orgId]
      );
      if (reqRes.rows.length === 0) {
        throw new DomainError('NOT_FOUND', 'Ownership request not found');
      }
      const reqRow = reqRes.rows[0]!;

      if (reqRow.target_membership_id !== actor.membershipId) {
        throw new DomainError(
          'FORBIDDEN',
          'Only the designated recipient may accept this ownership request'
        );
      }
      if (reqRow.status !== 'pending') {
        throw new DomainError('PRECONDITION_FAILED', `Ownership request is already ${reqRow.status}`);
      }
      if (Date.parse(reqRow.expires_at) <= Date.now()) {
        await tx.query(
          `UPDATE ownership_governance_requests SET status = 'expired' WHERE id = $1`,
          [requestId]
        );
        throw new DomainError('PRECONDITION_FAILED', 'Ownership request has expired');
      }

      if (reqRow.request_kind === 'add_owner') {
        await tx.query(
          `UPDATE memberships
              SET role = 'owner', row_revision = row_revision + 1, updated_at = now()
            WHERE id = $1 AND org_id = $2`,
          [actor.membershipId, orgId]
        );
        await tx.query(
          `UPDATE organisations SET authorization_epoch = authorization_epoch + 1, updated_at = now() WHERE id = $1`,
          [orgId]
        );
      } else {
        // Atomic 1-Primary-Owner transfer: former Primary stays Owner unless changed separately
        await tx.query(
          `UPDATE memberships
              SET role = 'owner', row_revision = row_revision + 1, updated_at = now()
            WHERE id = $1 AND org_id = $2`,
          [actor.membershipId, orgId]
        );
        await tx.query(
          `UPDATE organisations
              SET primary_owner_membership_id = $1,
                  authorization_epoch = authorization_epoch + 1,
                  updated_at = now()
            WHERE id = $2`,
          [actor.membershipId, orgId]
        );
      }

      await tx.query(
        `UPDATE ownership_governance_requests
            SET status = 'accepted',
                recipient_reauthenticated_at = now(),
                responded_at = now()
          WHERE id = $1`,
        [requestId]
      );

      await this.continuity.emitConsolidatedAdminNoticeInTx(tx, {
        orgId,
        category: 'ownership_governance',
        recipientScope: 'owners_only',
        dedupeKey: `gov_acc:${requestId}`,
        title:
          reqRow.request_kind === 'transfer_primary_ownership'
            ? 'Primary Ownership transferred'
            : 'New Owner accepted',
        body:
          reqRow.request_kind === 'transfer_primary_ownership'
            ? 'Primary Ownership transfer is complete. Former Primary Owner remains an Owner.'
            : 'A Member accepted Owner designation and now holds Owner authority.',
        targetKind: 'ownership_governance_request',
        targetId: requestId
      });

      await this.auditJobs.appendAudit(tx, {
        orgId,
        actorAccountId: auth.accountId,
        targetKind: 'organisation',
        targetId: orgId,
        action:
          reqRow.request_kind === 'transfer_primary_ownership'
            ? 'primary_ownership_transferred'
            : 'owner_added',
        metadata: {
          requestId,
          targetMembershipId: actor.membershipId,
          initiatedByMembershipId: reqRow.initiated_by_membership_id
        }
      });

      return {
        accepted: true as const,
        requestKind: reqRow.request_kind,
        membershipId: actor.membershipId
      };
    });
  }

  /**
   * Lists pending ownership governance requests addressed to the currently signed-in active Member
   * so an invited Member can inspect and explicitly accept Owner or Primary Ownership transfers.
   */
  async listMyPendingGovernanceRequests(auth: AuthenticatedRequestContext, orgId: string) {
    if (!auth.activeMembership || auth.activeMembership.orgId !== orgId) {
      throw new DomainError('CROSS_ORG_ISOLATION_VIOLATION', 'Cross-organisation access denied', {
        statusCode: 404
      });
    }
    const res = await this.db.query<{
      id: string;
      request_kind: 'add_owner' | 'transfer_primary_ownership';
      initiated_by_membership_id: string;
      initiator_name: string | null;
      initiator_email: string;
      expires_at: string;
      created_at: string;
    }>(
      `SELECT r.id,
              r.request_kind,
              r.initiated_by_membership_id,
              a.display_name AS initiator_name,
              a.canonical_email::text AS initiator_email,
              r.expires_at::text,
              r.created_at::text
         FROM ownership_governance_requests r
         JOIN memberships im ON im.id = r.initiated_by_membership_id
         JOIN accounts a ON a.id = im.account_id
        WHERE r.org_id = $1
          AND r.target_membership_id = $2
          AND r.status = 'pending'
          AND r.expires_at > now()
        ORDER BY r.created_at DESC`,
      [orgId, auth.activeMembership.membershipId]
    );
    return {
      requests: res.rows.map((r) => ({
        id: r.id,
        requestKind: r.request_kind,
        initiatedByMembershipId: r.initiated_by_membership_id,
        initiatedByName: r.initiator_name?.trim() || r.initiator_email,
        expiresAt: r.expires_at,
        createdAt: r.created_at
      }))
    };
  }

  /**
   * Non-Primary Owner voluntary step-down (demotes caller from owner -> member).
   * Primary Owner must first complete an accepted Primary Ownership transfer.
   */
  async voluntaryStepDownOwner(
    auth: AuthenticatedRequestContext,
    orgId: string,
    input: VoluntaryOwnerStepDownRequest
  ) {
    this.policy.assertOrgAction(auth, orgId, 'voluntary_step_down_owner');

    return this.db.withTransaction(async (tx) => {
      const { actor } = await this.continuity.assertFreshActorAuthorityInTx(tx, auth, orgId, {
        action: 'voluntary_step_down_owner',
        requireReauth: true,
        reauthAssertion: input.reauthAssertion
      });

      await tx.query(
        `UPDATE memberships
            SET role = 'member', row_revision = row_revision + 1, updated_at = now()
          WHERE id = $1 AND org_id = $2`,
        [actor.membershipId, orgId]
      );
      await tx.query(
        `UPDATE organisations
            SET authorization_epoch = authorization_epoch + 1, updated_at = now()
          WHERE id = $1`,
        [orgId]
      );

      await this.continuity.emitConsolidatedAdminNoticeInTx(tx, {
        orgId,
        category: 'ownership_governance',
        recipientScope: 'owners_only',
        dedupeKey: `owner_step_down:${actor.membershipId}:${Date.now()}`,
        title: 'Owner stepped down',
        body: 'An ordinary Owner stepped down to regular Member status while Primary Ownership remained intact.',
        targetKind: 'membership',
        targetId: actor.membershipId
      });

      await this.auditJobs.appendAudit(tx, {
        orgId,
        actorAccountId: auth.accountId,
        targetKind: 'membership',
        targetId: actor.membershipId,
        action: 'owner_voluntary_step_down'
      });

      return { steppedDown: true as const, role: 'member' as const };
    });
  }

  /**
   * Primary Owner ONLY may demote another Owner to Member (default) or explicitly Remove from Organisation.
   * Affected Owner consent is NOT required; other Owners & Admins are blocked.
   */
  async primaryOwnerManageOwner(
    auth: AuthenticatedRequestContext,
    orgId: string,
    input: PrimaryOwnerManageOwnerRequest
  ) {
    this.policy.assertOrgAction(auth, orgId, 'remove_or_demote_owner');

    return this.db.withTransaction(async (tx) => {
      const { actor, primaryOwnerMembershipId } = await this.continuity.assertFreshActorAuthorityInTx(
        tx,
        auth,
        orgId,
        {
          action: 'remove_or_demote_owner',
          requireReauth: true,
          reauthAssertion: input.reauthAssertion
        }
      );

      if (input.targetMembershipId === primaryOwnerMembershipId || input.targetMembershipId === actor.membershipId) {
        throw new DomainError(
          'PRIMARY_OWNER_REQUIRED',
          'Primary Owner must complete Primary Ownership transfer before stepping down or departing'
        );
      }

      const targetRes = await tx.query<{ id: string; role: string; state: string }>(
        `SELECT id, role, state
           FROM memberships
          WHERE id = $1 AND org_id = $2
          FOR UPDATE`,
        [input.targetMembershipId, orgId]
      );
      if (targetRes.rows.length === 0 || targetRes.rows[0]!.state !== 'active') {
        throw new DomainError('PRECONDITION_FAILED', 'Target Owner membership is not active');
      }
      if (targetRes.rows[0]!.role !== 'owner') {
        throw new DomainError('PRECONDITION_FAILED', 'Target membership does not hold Owner role');
      }

      if (input.action === 'demote_to_member') {
        await tx.query(
          `UPDATE memberships
              SET role = 'member', row_revision = row_revision + 1, updated_at = now()
            WHERE id = $1`,
          [input.targetMembershipId]
        );
        await tx.query(
          `UPDATE organisations SET authorization_epoch = authorization_epoch + 1, updated_at = now() WHERE id = $1`,
          [orgId]
        );

        await this.continuity.emitConsolidatedAdminNoticeInTx(tx, {
          orgId,
          category: 'ownership_governance',
          recipientScope: 'owners_only',
          dedupeKey: `owner_demote:${input.targetMembershipId}:${Date.now()}`,
          title: 'Owner demoted to Member',
          body: 'The Primary Owner demoted another Owner to ordinary Member status.',
          targetKind: 'membership',
          targetId: input.targetMembershipId
        });

        await this.auditJobs.appendAudit(tx, {
          orgId,
          actorAccountId: auth.accountId,
          targetKind: 'membership',
          targetId: input.targetMembershipId,
          action: 'owner_demoted_to_member'
        });

        return { action: 'demote_to_member' as const, membershipId: input.targetMembershipId, newRole: 'member' as const };
      }

      const offboarded = await this.continuity.executeMemberOffboardingInTx(tx, {
        orgId,
        actorAccountId: auth.accountId,
        targetMembershipId: input.targetMembershipId,
        reason: 'primary_owner_removed_owner',
        actorIsPrimaryOwner: true
      });

      await this.continuity.emitConsolidatedAdminNoticeInTx(tx, {
        orgId,
        category: 'ownership_governance',
        recipientScope: 'owners_only',
        dedupeKey: `owner_removed:${input.targetMembershipId}:${offboarded.nextGeneration}`,
        title: 'Owner removed from Organisation',
        body: 'The Primary Owner removed another Owner from the Organisation and preserved historical attribution.',
        targetKind: 'membership',
        targetId: input.targetMembershipId
      });

      return {
        action: 'remove_from_org' as const,
        membershipId: input.targetMembershipId,
        offboarded: true,
        nextGeneration: offboarded.nextGeneration
      };
    });
  }

  /**
   * Verified organisational recovery contract when Primary Owner is genuinely unavailable.
   * Deliberately prohibits self-service takeover or majority Owner voting.
   */
  async initiateVerifiedRecoveryRequest(
    auth: AuthenticatedRequestContext,
    orgId: string,
    input: InitiateOwnershipRecoveryRequest
  ) {
    if (!auth.activeMembership || auth.activeMembership.orgId !== orgId) {
      throw new DomainError('CROSS_ORG_ISOLATION_VIOLATION', 'Cross-organisation access denied', {
        statusCode: 404
      });
    }
    if (auth.activeMembership.role !== 'owner' && auth.activeMembership.role !== 'admin') {
      throw new DomainError('FORBIDDEN', 'Only an active Owner or Admin may initiate recovery review');
    }

    return this.db.withTransaction(async (tx) => {
      const orgRes = await tx.query<{ primary_owner_membership_id: string | null }>(
        'SELECT primary_owner_membership_id FROM organisations WHERE id = $1 FOR UPDATE',
        [orgId]
      );
      if (orgRes.rows.length === 0) {
        throw new DomainError('NOT_FOUND', 'Organisation not found');
      }
      if (orgRes.rows[0]!.primary_owner_membership_id !== input.targetUnavailablePoMembershipId) {
        throw new DomainError('VALIDATION_ERROR', 'Target membership is not the designated Primary Owner');
      }

      const recoveryId = crypto.randomUUID();
      await tx.query(
        `INSERT INTO ownership_recovery_requests (
           id, org_id, requester_membership_id, target_unavailable_po_membership_id,
           verification_channel, reason, status
         ) VALUES ($1, $2, $3, $4, 'verified_support_review', $5, 'pending_verification')`,
        [
          recoveryId,
          orgId,
          auth.activeMembership!.membershipId,
          input.targetUnavailablePoMembershipId,
          input.reason.trim()
        ]
      );

      await this.auditJobs.appendAudit(tx, {
        orgId,
        actorAccountId: auth.accountId,
        targetKind: 'ownership_recovery_request',
        targetId: recoveryId,
        action: 'ownership_recovery_requested'
      });

      return {
        recoveryId,
        status: 'pending_verification' as const,
        verificationChannel: 'verified_support_review' as const,
        selfServiceTakeoverAllowed: false as const,
        majorityVotingAllowed: false as const
      };
    });
  }
}

@Controller('v1/orgs/:orgId/governance')
@UseGuards(AuthContextGuard)
export class OwnershipGovernanceController {
  constructor(private readonly governance: OwnershipGovernanceService) {}

  @Get()
  summary(@CurrentAuth() auth: AuthenticatedRequestContext, @Param('orgId') orgId: string) {
    return this.governance.getGovernanceSummary(auth, orgId);
  }

  @Get('my-requests')
  myRequests(@CurrentAuth() auth: AuthenticatedRequestContext, @Param('orgId') orgId: string) {
    return this.governance.listMyPendingGovernanceRequests(auth, orgId);
  }

  @Post('owners/invite')
  initiateAddOwner(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Param('orgId') orgId: string,
    @Body(new ZodValidationPipe(InitiateAddOwnerRequestSchema)) body: InitiateAddOwnerRequest
  ) {
    return this.governance.initiateAddOwner(auth, orgId, body);
  }

  @Post('primary-owner/initiate-transfer')
  initiateTransfer(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Param('orgId') orgId: string,
    @Body(new ZodValidationPipe(InitiatePrimaryTransferRequestSchema)) body: InitiatePrimaryTransferRequest
  ) {
    return this.governance.initiatePrimaryOwnershipTransfer(auth, orgId, body);
  }

  @Post('requests/:requestId/accept')
  @HttpCode(HttpStatus.OK)
  accept(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Param('orgId') orgId: string,
    @Param('requestId') requestId: string,
    @Body(new ZodValidationPipe(AcceptGovernanceRequestSchema)) body: AcceptGovernanceRequest
  ) {
    return this.governance.acceptGovernanceRequest(auth, orgId, requestId, body);
  }

  @Post('owners/step-down')
  @HttpCode(HttpStatus.OK)
  stepDown(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Param('orgId') orgId: string,
    @Body(new ZodValidationPipe(VoluntaryOwnerStepDownRequestSchema)) body: VoluntaryOwnerStepDownRequest
  ) {
    return this.governance.voluntaryStepDownOwner(auth, orgId, body);
  }

  @Post('owners/manage')
  @HttpCode(HttpStatus.OK)
  manageOwner(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Param('orgId') orgId: string,
    @Body(new ZodValidationPipe(PrimaryOwnerManageOwnerRequestSchema)) body: PrimaryOwnerManageOwnerRequest
  ) {
    return this.governance.primaryOwnerManageOwner(auth, orgId, body);
  }

  @Post('recovery-request')
  initiateRecovery(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Param('orgId') orgId: string,
    @Body(new ZodValidationPipe(InitiateOwnershipRecoveryRequestSchema))
    body: InitiateOwnershipRecoveryRequest
  ) {
    return this.governance.initiateVerifiedRecoveryRequest(auth, orgId, body);
  }
}
