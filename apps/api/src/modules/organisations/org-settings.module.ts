import {
  Body,
  Controller,
  Get,
  Injectable,
  Module,
  Param,
  Patch,
  Post,
  UseGuards
} from '@nestjs/common';
import crypto from 'node:crypto';
import {
  DeleteOrganisationRequest,
  DeleteOrganisationRequestSchema,
  UpdateOrgBillingDetailsRequest,
  UpdateOrgBillingDetailsSchema,
  UpdateOrgGeneralSettingsRequest,
  UpdateOrgGeneralSettingsSchema
} from '@cwos/api-contracts';
import { DomainError } from '@cwos/domain';
import {
  AuthContextGuard,
  AuthenticatedRequestContext,
  CurrentAuth
} from '../../common/auth/auth-context.guard';
import { DatabaseService, SqlExecutor } from '../../common/database/database.service';
import { ZodValidationPipe } from '../../common/validation/zod-validation.pipe';
import { AuditJobsModule, AuditJobsService } from '../audit-jobs/audit-jobs.module';
import { BillingModule, BillingService, StripeBillingAdapter } from '../billing/billing.module';
import { PolicyModule, PolicyService } from '../policy/policy.module';

@Injectable()
export class OrgSettingsService {
  constructor(
    private readonly db: DatabaseService,
    private readonly policy: PolicyService,
    private readonly auditJobs: AuditJobsService,
    private readonly billing: StripeBillingAdapter,
    private readonly billingService: BillingService
  ) {}

  private assertAdminOrOwner(auth: AuthenticatedRequestContext, orgId: string) {
    const actor = this.policy.toActorContext(auth);
    if (actor.orgId !== orgId) {
      throw new DomainError('FORBIDDEN', 'Organisation context mismatch');
    }
    if (actor.role !== 'admin' && actor.role !== 'owner') {
      throw new DomainError('FORBIDDEN', 'Organisation Settings is restricted to Admins and Owners');
    }
    return {
      ...actor,
      orgLifecycle: auth.activeMembership!.orgLifecycle
    };
  }

  async getSettings(auth: AuthenticatedRequestContext, orgId: string) {
    const actor = this.assertAdminOrOwner(auth, orgId);

    const [orgRes, seatRes, inviteRes, connRes] = await Promise.all([
      this.db.query<{
        id: string;
        display_name: string;
        logo_url: string | null;
        show_org_name_on_home: boolean;
        lifecycle: string;
        website: string;
        contact_email: string;
        phone_number: string;
        address: string;
        billing_name: string;
        billing_address: string;
        billing_tax_id: string;
        billing_invoice_email: string;
        subscription_cancel_at_period_end: boolean;
        deletion_requested_at: string | null;
        deletion_recovery_deadline: string | null;
      }>(
        `SELECT id, display_name, logo_url, show_org_name_on_home, lifecycle, website, contact_email, phone_number, address,
                billing_name, billing_address, billing_tax_id, billing_invoice_email,
                subscription_cancel_at_period_end,
                deletion_requested_at::text, deletion_recovery_deadline::text
           FROM organisations WHERE id = $1`,
        [orgId]
      ),
      this.db.query<{ count: string }>(
        `SELECT count(*)::text AS count FROM memberships WHERE org_id = $1 AND state = 'active'`,
        [orgId]
      ),
      this.db.query<{ count: string }>(
        `SELECT count(*)::text AS count FROM org_invitations WHERE org_id = $1 AND state = 'pending'`,
        [orgId]
      ),
      this.db.query<{
        id: string;
        provider_kind: string;
        display_name: string;
        connection_state: string;
      }>(
        `SELECT id, provider_kind, display_name, connection_state
           FROM storage_connections
          WHERE org_id = $1
          ORDER BY created_at ASC`,
        [orgId]
      )
    ]);

    const org = orgRes.rows[0];
    if (!org) throw new DomainError('NOT_FOUND', 'Organisation not found');

    const activeSeatCount = Number(seatRes.rows[0]?.count ?? '0');
    const pendingInvitationCount = Number(inviteRes.rows[0]?.count ?? '0');

    return {
      general: {
        orgId: org.id,
        displayName: org.display_name,
        logoUrl: org.logo_url ?? null,
        showOrgNameOnHome: Boolean(org.show_org_name_on_home),
        lifecycle: org.lifecycle,
        website: org.website,
        contactEmail: org.contact_email,
        phoneNumber: org.phone_number,
        address: org.address
      },
      connections: connRes.rows.map((c) => ({
        id: c.id,
        providerKind: c.provider_kind,
        displayLabel: c.display_name,
        connectionState: c.connection_state
      })),
      billing: {
        activeSeatCount,
        pendingInvitationCount,
        pricingBand: activeSeatCount >= 51 ? 'contact_us' : 'self_service',
        cancelAtPeriodEnd: org.subscription_cancel_at_period_end,
        billingName: org.billing_name,
        billingAddress: org.billing_address,
        billingTaxId: org.billing_tax_id,
        billingInvoiceEmail: org.billing_invoice_email
      },
      lifecycle: {
        state: org.lifecycle,
        deletionRequestedAt: org.deletion_requested_at,
        deletionRecoveryDeadline: org.deletion_recovery_deadline,
        canCancelSubscription: actor.role === 'owner',
        canDeleteOrganisation: actor.isPrimaryOwner
      }
    };
  }

  async updateGeneral(
    auth: AuthenticatedRequestContext,
    orgId: string,
    input: UpdateOrgGeneralSettingsRequest
  ) {
    const actor = this.assertAdminOrOwner(auth, orgId);
    if (actor.orgLifecycle === 'restricted') {
      throw new DomainError('RESTRICTED_READ_ONLY', 'This Organisation is read-only, so its settings cannot be changed.');
    }
    const showNameParam = input.showOrgNameOnHome === undefined ? null : Boolean(input.showOrgNameOnHome);
    if (input.logoUrl !== undefined) {
      const normalizedLogo = input.logoUrl === null || input.logoUrl.trim() === '' ? null : input.logoUrl.trim();
      await this.db.query(
        `UPDATE organisations
            SET display_name = $1, website = $2, contact_email = $3, phone_number = $4, address = $5, logo_url = $6,
                show_org_name_on_home = COALESCE($7, show_org_name_on_home), updated_at = now()
          WHERE id = $8`,
        [
          input.displayName.trim(),
          input.website,
          input.contactEmail,
          input.phoneNumber,
          input.address,
          normalizedLogo,
          showNameParam,
          orgId
        ]
      );
    } else {
      await this.db.query(
        `UPDATE organisations
            SET display_name = $1, website = $2, contact_email = $3, phone_number = $4, address = $5,
                show_org_name_on_home = COALESCE($6, show_org_name_on_home), updated_at = now()
          WHERE id = $7`,
        [
          input.displayName.trim(),
          input.website,
          input.contactEmail,
          input.phoneNumber,
          input.address,
          showNameParam,
          orgId
        ]
      );
    }
    return this.getSettings(auth, orgId);
  }

  async getDisconnectPreview(
    auth: AuthenticatedRequestContext,
    orgId: string,
    connectionId: string
  ) {
    this.assertAdminOrOwner(auth, orgId);
    const res = await this.db.query<{ projects: string; inclusions: string }>(
      `SELECT count(DISTINCT project_id)::text AS projects,
              count(*)::text AS inclusions
         FROM source_inclusions
        WHERE org_id = $1 AND connection_id = $2 AND disconnected_at IS NULL`,
      [orgId, connectionId]
    );
    return {
      connectionId,
      affectedProjectCount: Number(res.rows[0]?.projects ?? '0'),
      affectedInclusionCount: Number(res.rows[0]?.inclusions ?? '0'),
      physicalFilesPreserved: true
    };
  }

  async disconnectConnection(
    auth: AuthenticatedRequestContext,
    orgId: string,
    connectionId: string
  ) {
    const actor = this.assertAdminOrOwner(auth, orgId);
    if (actor.orgLifecycle === 'restricted') {
      throw new DomainError('RESTRICTED_READ_ONLY', 'This Organisation is read-only, so its storage cannot be changed.');
    }
    await this.db.query(
      `UPDATE storage_connections SET connection_state = 'disconnected', updated_at = now()
        WHERE id = $1 AND org_id = $2`,
      [connectionId, orgId]
    );
    return { connectionId, disconnected: true, physicalFilesPreserved: true };
  }

  async updateBillingDetails(
    auth: AuthenticatedRequestContext,
    orgId: string,
    input: UpdateOrgBillingDetailsRequest
  ) {
    // Allowed in Restricted mode for billing repair!
    this.assertAdminOrOwner(auth, orgId);
    await this.db.query(
      `UPDATE organisations
          SET billing_name = $1, billing_address = $2, billing_tax_id = $3, billing_invoice_email = $4, updated_at = now()
        WHERE id = $5`,
      [
        input.billingName,
        input.billingAddress,
        input.billingTaxId,
        input.billingInvoiceEmail,
        orgId
      ]
    );
    await this.tellOwnersOfAdmin(this.db, auth, orgId, 'Billing details changed', 'changed the billing name, address, tax ID or invoice email.');
    return this.getSettings(auth, orgId);
  }

  /** Takes a cancellation back while the paid period still runs (Product §3A.5). */
  async keepSubscription(auth: AuthenticatedRequestContext, orgId: string) {
    const actor = this.assertAdminOrOwner(auth, orgId);
    const row = (await this.db.query<{ external_subscription_id: string | null }>(
      `SELECT external_subscription_id FROM org_billing_subscriptions WHERE org_id = $1 AND subscription_status IN ('active', 'trialing', 'past_due')`, [orgId])).rows[0];
    if (!row?.external_subscription_id) throw new DomainError('CONFLICT', 'The subscription has ended. Subscribe again to go on.');
    await this.billing.keepSubscription(row.external_subscription_id);
    await this.db.withTransaction(async (tx) => {
      await tx.query(`UPDATE org_billing_subscriptions SET cancel_at_period_end = false, updated_at = now() WHERE org_id = $1`, [orgId]);
      await tx.query(`UPDATE organisations SET subscription_cancel_at_period_end = false, updated_at = now() WHERE id = $1`, [orgId]);
      await this.auditJobs.appendAudit(tx, { orgId, actorAccountId: actor.accountId, targetKind: 'organisation', targetId: orgId, action: 'subscription_kept' });
      await this.tellOwnersOfAdmin(tx, auth, orgId, 'The subscription goes on', 'took back the cancellation. It renews at the end of the paid period.');
    });
    return { orgId, cancelAtPeriodEnd: false };
  }

  /** Owners hear about every billing change that an Admin makes (Product §3A.4). */
  private async tellOwnersOfAdmin(tx: Pick<SqlExecutor, 'query'>, auth: AuthenticatedRequestContext, orgId: string, title: string, what: string) {
    if (auth.activeMembership!.role !== 'admin') return;
    const name = (await tx.query<{ display_name: string }>(`SELECT display_name FROM accounts WHERE id = $1`, [auth.accountId])).rows[0]?.display_name;
    await this.billingService.tellOwners(tx, orgId, `billing:${crypto.randomUUID()}`, title, `${name ?? 'An Admin'} (Admin) ${what}`);
  }

  async cancelSubscription(auth: AuthenticatedRequestContext, orgId: string) {
    const actor = this.assertAdminOrOwner(auth, orgId);
    if (actor.role !== 'owner') {
      throw new DomainError('FORBIDDEN', 'Only Organisation Owners may cancel the subscription');
    }
    if (!actor.recentlyReauthenticated) {
      throw new DomainError('REAUTH_REQUIRED', 'Confirm that it is you before the subscription is cancelled.');
    }
    const subscription = (await this.db.query<{ external_subscription_id: string | null }>(
      `SELECT external_subscription_id FROM org_billing_subscriptions WHERE org_id = $1 AND subscription_status <> 'canceled'`, [orgId])).rows[0];
    // The provider first: if it refuses, the customer must not be told that the renewal stopped.
    if (subscription?.external_subscription_id) await this.billing.cancelAtPeriodEnd(subscription.external_subscription_id);
    await this.db.withTransaction(async (tx) => {
      await tx.query(`UPDATE org_billing_subscriptions SET cancel_at_period_end = true, updated_at = now() WHERE org_id = $1`, [orgId]);
      await tx.query(
        `UPDATE organisations SET subscription_cancel_at_period_end = true, updated_at = now() WHERE id = $1`,
        [orgId]
      );
      await this.auditJobs.appendAudit(tx, {
        orgId,
        actorAccountId: actor.accountId,
        targetKind: 'organisation',
        targetId: orgId,
        action: 'subscription_cancellation_scheduled',
        metadata: { cancelAtPeriodEnd: true }
      });
    });
    return { orgId, cancelAtPeriodEnd: true, organisationDeleted: false };
  }

  async requestOrganisationDeletion(
    auth: AuthenticatedRequestContext,
    orgId: string,
    input: DeleteOrganisationRequest
  ) {
    const actor = this.assertAdminOrOwner(auth, orgId);
    if (!actor.isPrimaryOwner) {
      throw new DomainError('FORBIDDEN', 'Only the Primary Owner may delete the Organisation');
    }
    if (!actor.recentlyReauthenticated) {
      throw new DomainError('REAUTH_REQUIRED', 'Confirm that it is you before the Organisation is deleted.');
    }

    return this.db.withTransaction(async (tx) => {
      const orgRes = await tx.query<{ display_name: string }>(
        `SELECT display_name FROM organisations WHERE id = $1 FOR UPDATE`,
        [orgId]
      );
      const org = orgRes.rows[0];
      if (!org) throw new DomainError('NOT_FOUND', 'Organisation not found');
      if (input.confirmOrganisationName.trim() !== org.display_name.trim()) {
        throw new DomainError('VALIDATION_ERROR', 'Typed Organisation Name does not match');
      }

      const deadlineRes = await tx.query<{ deadline: string }>(
        `UPDATE organisations
            SET lifecycle = 'pending_deletion',
                deletion_requested_at = now(),
                deletion_recovery_deadline = now() + interval '30 days',
                deletion_requested_by_account_id = $1,
                updated_at = now()
          WHERE id = $2
          RETURNING deletion_recovery_deadline::text AS deadline`,
        [actor.accountId, orgId]
      );

      await this.auditJobs.appendAudit(tx, {
        orgId,
        actorAccountId: actor.accountId,
        targetKind: 'organisation',
        targetId: orgId,
        action: 'organisation_deletion_requested',
        metadata: { recoveryDeadline: deadlineRes.rows[0]?.deadline }
      });

      return {
        orgId,
        lifecycle: 'pending_deletion' as const,
        recoveryDeadline: deadlineRes.rows[0]?.deadline ?? null,
        physicalFilesPreserved: true
      };
    });
  }

  async recoverOrganisation(auth: AuthenticatedRequestContext, orgId: string) {
    const actor = this.assertAdminOrOwner(auth, orgId);
    if (!actor.isPrimaryOwner) {
      throw new DomainError('FORBIDDEN', 'Only the Primary Owner may recover the Organisation');
    }
    return this.db.withTransaction(async (tx) => {
      const res = await tx.query<{ lifecycle: string; expired: boolean }>(
        `SELECT lifecycle, (deletion_recovery_deadline < now()) AS expired
           FROM organisations WHERE id = $1 FOR UPDATE`,
        [orgId]
      );
      const row = res.rows[0];
      if (!row || row.lifecycle !== 'pending_deletion') {
        throw new DomainError('CONFLICT', 'Organisation is not pending deletion');
      }
      if (row.expired) {
        throw new DomainError('CONFLICT', 'The 30-day Organisation recovery window has expired');
      }
      const recovered = await tx.query<{ lifecycle: 'active' | 'restricted' }>(
        `UPDATE organisations
            -- Recovering gives back what there was. It does not extend a trial or a paid period that ended.
            SET lifecycle = CASE WHEN entitlement_verified_through > now() THEN 'active' ELSE 'restricted' END,
                deletion_requested_at = NULL,
                deletion_recovery_deadline = NULL,
                updated_at = now()
          WHERE id = $1 RETURNING lifecycle`,
        [orgId]
      );
      return { orgId, lifecycle: recovered.rows[0]!.lifecycle };
    });
  }
}

@Controller('v1/orgs/:orgId/settings')
@UseGuards(AuthContextGuard)
export class OrgSettingsController {
  constructor(private readonly service: OrgSettingsService) {}

  @Get()
  get(@CurrentAuth() auth: AuthenticatedRequestContext, @Param('orgId') orgId: string) {
    return this.service.getSettings(auth, orgId);
  }

  @Patch('general')
  updateGeneral(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Param('orgId') orgId: string,
    @Body(new ZodValidationPipe(UpdateOrgGeneralSettingsSchema))
    body: UpdateOrgGeneralSettingsRequest
  ) {
    return this.service.updateGeneral(auth, orgId, body);
  }

  @Get('connections/:connectionId/disconnect-preview')
  disconnectPreview(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Param('orgId') orgId: string,
    @Param('connectionId') connectionId: string
  ) {
    return this.service.getDisconnectPreview(auth, orgId, connectionId);
  }

  @Post('connections/:connectionId/disconnect')
  disconnect(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Param('orgId') orgId: string,
    @Param('connectionId') connectionId: string
  ) {
    return this.service.disconnectConnection(auth, orgId, connectionId);
  }

  @Patch('billing-details')
  updateBilling(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Param('orgId') orgId: string,
    @Body(new ZodValidationPipe(UpdateOrgBillingDetailsSchema))
    body: UpdateOrgBillingDetailsRequest
  ) {
    return this.service.updateBillingDetails(auth, orgId, body);
  }

  @Post('cancel-subscription')
  cancelSub(@CurrentAuth() auth: AuthenticatedRequestContext, @Param('orgId') orgId: string) {
    return this.service.cancelSubscription(auth, orgId);
  }

  @Post('keep-subscription')
  keepSub(@CurrentAuth() auth: AuthenticatedRequestContext, @Param('orgId') orgId: string) {
    return this.service.keepSubscription(auth, orgId);
  }

  @Post('delete-organisation')
  deleteOrg(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Param('orgId') orgId: string,
    @Body(new ZodValidationPipe(DeleteOrganisationRequestSchema))
    body: DeleteOrganisationRequest
  ) {
    return this.service.requestOrganisationDeletion(auth, orgId, body);
  }

  @Post('recover-organisation')
  recoverOrg(@CurrentAuth() auth: AuthenticatedRequestContext, @Param('orgId') orgId: string) {
    return this.service.recoverOrganisation(auth, orgId);
  }
}

@Module({
  imports: [PolicyModule, AuditJobsModule, BillingModule],
  controllers: [OrgSettingsController],
  providers: [OrgSettingsService],
  exports: [OrgSettingsService]
})
export class OrgSettingsModule {}
