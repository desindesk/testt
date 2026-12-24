import {
  Controller,
  Get,
  Headers,
  Inject,
  Injectable,
  Module,
  Optional,
  Post,
  RawBodyRequest,
  Req,
  UseGuards
} from '@nestjs/common';
import { Request } from 'express';
import crypto from 'node:crypto';
import { BillingStatusResponse } from '@cwos/api-contracts';
import { DomainError, OrganisationLifecycle, evaluateBillingBand } from '@cwos/domain';
import {
  AuthContextGuard,
  AuthenticatedRequestContext,
  CurrentAuth
} from '../../common/auth/auth-context.guard';
import { DatabaseService } from '../../common/database/database.service';
import { PolicyModule, PolicyService } from '../policy/policy.module';

export interface BillingProviderOptions {
  webhookSecret?: string;
  secretKey?: string;
  fetchImpl?: typeof fetch;
  toleranceSeconds?: number;
}

export const BILLING_PROVIDER_OPTIONS = Symbol('BILLING_PROVIDER_OPTIONS');

/**
 * Stripe Billing Adapter Boundary (BILL-01).
 * Real HMAC-SHA256 `Stripe-Signature` verification & idempotent subscription reconciliation;
 * commercial pricing tiers remain outside hardcoded Phase 00 runtime rules until BILL-01 pricing lock.
 */
export interface BillingProviderPort {
  readonly providerName: 'stripe';
  verifyWebhookSignature(rawBody: Buffer, signatureHeader: string): boolean;
}

/**
 * Generates a real `Stripe-Signature` header (`t=<sec>,v1=<hmac_sha256>`) for signed webhook delivery/tests.
 */
export function signStripeWebhookPayload(
  rawBody: Buffer | string,
  webhookSecret: string,
  timestampSeconds = Math.floor(Date.now() / 1000)
): string {
  const payloadStr = Buffer.isBuffer(rawBody) ? rawBody.toString('utf8') : rawBody;
  const sig = crypto
    .createHmac('sha256', webhookSecret)
    .update(`${timestampSeconds}.${payloadStr}`, 'utf8')
    .digest('hex');
  return `t=${timestampSeconds},v1=${sig}`;
}

@Injectable()
export class StripeBillingAdapter implements BillingProviderPort {
  public readonly providerName = 'stripe' as const;

  constructor(
    @Optional() @Inject(BILLING_PROVIDER_OPTIONS) private readonly options?: BillingProviderOptions
  ) {}

  get configured(): boolean {
    return Boolean(this.options?.secretKey ?? process.env.STRIPE_SECRET_KEY?.trim());
  }

  private async post<T>(path: string, form: Record<string, string>, idempotencyKey: string): Promise<T> {
    const key = this.options?.secretKey ?? process.env.STRIPE_SECRET_KEY?.trim();
    if (!key) throw new DomainError('PRECONDITION_FAILED', 'Online payment is not set up for this installation.');
    const refused = () => new DomainError('PRECONDITION_FAILED', 'The payment provider did not accept this. Nothing was changed. Try again.');
    const res = await (this.options?.fetchImpl ?? fetch)(`https://api.stripe.com/v1/${path}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/x-www-form-urlencoded', 'Idempotency-Key': idempotencyKey },
      body: new URLSearchParams(form).toString(),
      signal: AbortSignal.timeout(10_000)
    }).catch(() => { throw refused(); });
    if (!res.ok) throw refused();
    return (await res.json()) as T;
  }

  /** Stops the renewal at the provider. Without this the customer would still be charged. */
  async cancelAtPeriodEnd(subscriptionId: string): Promise<void> {
    await this.post(`subscriptions/${encodeURIComponent(subscriptionId)}`, { cancel_at_period_end: 'true' }, `cancel:${subscriptionId}:${new Date().toISOString().slice(0, 13)}`);
  }

  /** The provider's own page for the card, plan and invoices. Card details never reach Creative Work OS. */
  async createPortalSession(customerId: string, returnUrl: string): Promise<string> {
    return (await this.post<{ url: string }>('billing_portal/sessions', { customer: customerId, return_url: returnUrl }, crypto.randomUUID())).url;
  }

  verifyWebhookSignature(rawBody: Buffer, signatureHeader: string): boolean {
    const secret = this.options?.webhookSecret ?? process.env.STRIPE_WEBHOOK_SECRET;
    const tolerance = this.options?.toleranceSeconds ?? 300;

    if (!secret || !rawBody || rawBody.length === 0 || !signatureHeader) {
      return false; // Fail closed when Stripe secret, payload, or signature header is missing
    }

    const parts = signatureHeader.split(',').map((segment) => segment.trim());
    let timestampSec: number | null = null;
    const v1Signatures: string[] = [];

    for (const part of parts) {
      const eqIdx = part.indexOf('=');
      if (eqIdx <= 0) {
        continue;
      }
      const key = part.slice(0, eqIdx).trim();
      const val = part.slice(eqIdx + 1).trim();
      if (key === 't' && /^\d+$/.test(val)) {
        timestampSec = Number(val);
      } else if (key === 'v1' && /^[0-9a-fA-F]{64}$/.test(val)) {
        v1Signatures.push(val.toLowerCase());
      }
    }

    if (timestampSec === null || v1Signatures.length === 0) {
      return false;
    }

    const nowSec = Math.floor(Date.now() / 1000);
    if (Math.abs(nowSec - timestampSec) > tolerance) {
      return false; // Replay protection window exceeded
    }

    const expectedHex = crypto
      .createHmac('sha256', secret)
      .update(`${timestampSec}.${rawBody.toString('utf8')}`, 'utf8')
      .digest('hex');
    const expectedBuf = Buffer.from(expectedHex, 'hex');

    return v1Signatures.some((candidate) => {
      const candidateBuf = Buffer.from(candidate, 'hex');
      return (
        candidateBuf.length === expectedBuf.length &&
        crypto.timingSafeEqual(candidateBuf, expectedBuf)
      );
    });
  }
}

/** Backwards-compatible symbol alias retained for existing imports */
export const StripeBillingAdapterStub = StripeBillingAdapter;

export interface StripeWebhookObject {
  id?: string;
  customer?: string;
  subscription?: string;
  status?: string;
  cancel_at_period_end?: boolean;
  current_period_end?: number;
  metadata?: Record<string, string>;
}

export interface StripeWebhookEventPayload {
  id: string;
  type: string;
  data: {
    object: StripeWebhookObject;
  };
}

@Injectable()
export class BillingService {
  constructor(
    private readonly db: DatabaseService,
    private readonly policy: PolicyService,
    private readonly stripeAdapter: StripeBillingAdapter
  ) {}

  async getBillingStatus(auth: AuthenticatedRequestContext): Promise<BillingStatusResponse> {
    const actor = this.policy.toActorContext(auth);
    this.policy.assertOrgAction(auth, actor.orgId, 'manage_billing');

    const activeRes = await this.db.query<{ cnt: string }>(
      `SELECT COUNT(*)::text AS cnt
         FROM memberships
        WHERE org_id = $1 AND state = 'active'`,
      [actor.orgId]
    );
    const pendingRes = await this.db.query<{ cnt: string }>(
      `SELECT COUNT(*)::text AS cnt
         FROM org_invitations
        WHERE org_id = $1 AND state = 'pending'`,
      [actor.orgId]
    );

    const aiRes = await this.db.query<{ questions: string; month_start: string; renews_at: string | null }>(
      `SELECT COUNT(u.request_key)::text AS questions,
              to_char(m.start, 'YYYY-MM-DD') AS month_start,
              (SELECT to_char(current_period_end AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') FROM org_billing_subscriptions
                WHERE org_id = $1 AND subscription_status = 'active' AND NOT cancel_at_period_end) AS renews_at
         FROM (SELECT date_trunc('month', now() AT TIME ZONE 'UTC') AS start) m
         LEFT JOIN ai_usage_events u ON u.org_id = $1 AND u.created_at >= m.start AT TIME ZONE 'UTC'
        GROUP BY m.start`,
      [actor.orgId]
    );
    const ai = aiRes.rows[0]!;

    const sub = (await this.db.query<{ subscription_status: string | null; cancel_at_period_end: boolean; external_customer_id: string | null }>(
      `SELECT b.subscription_status, COALESCE(b.cancel_at_period_end, false) OR o.subscription_cancel_at_period_end AS cancel_at_period_end, b.external_customer_id
         FROM organisations o LEFT JOIN org_billing_subscriptions b ON b.org_id = o.id WHERE o.id = $1`,
      [actor.orgId]
    )).rows[0];

    const activeCount = Number(activeRes.rows[0]?.cnt ?? 0);
    const pendingCount = Number(pendingRes.rows[0]?.cnt ?? 0);
    const evalBand = evaluateBillingBand(activeCount);

    return {
      orgId: actor.orgId,
      lifecycle: auth.activeMembership!.orgLifecycle,
      activeMemberCount: evalBand.activeMemberCount,
      pendingInvitationsCount: pendingCount,
      band: evalBand.band,
      requiresContactUs: evalBand.requiresContactUs,
      entitlementVerifiedThrough: auth.activeMembership!.entitlementVerifiedThrough,
      subscriptionStatus: sub?.subscription_status ?? null,
      cancelAtPeriodEnd: Boolean(sub?.cancel_at_period_end),
      onlinePaymentReady: this.stripeAdapter.configured && Boolean(sub?.external_customer_id),
      aiUse: { questionsThisMonth: Number(ai.questions), monthStart: ai.month_start, renewsAt: ai.renews_at }
    };
  }

  async openPortal(auth: AuthenticatedRequestContext, returnUrl: string): Promise<{ url: string }> {
    const actor = this.policy.toActorContext(auth);
    this.policy.assertOrgAction(auth, actor.orgId, 'manage_billing');
    const row = (await this.db.query<{ external_customer_id: string | null }>(
      `SELECT external_customer_id FROM org_billing_subscriptions WHERE org_id = $1`, [actor.orgId])).rows[0];
    if (!row?.external_customer_id) throw new DomainError('CONFLICT', 'There is no paid subscription to manage yet.');
    return { url: await this.stripeAdapter.createPortalSession(row.external_customer_id, returnUrl) };
  }

  /**
   * Verifies Stripe `Stripe-Signature` HMAC-SHA256 header over exact raw request bytes,
   * deduplicates via `billing_events.provider_event_id`, and reconciles Organisation billing lifecycle.
   */
  async handleStripeWebhook(
    rawBody: Buffer,
    signatureHeader: string
  ): Promise<{ accepted: true; deduplicated: boolean; eventId: string; orgId: string | null }> {
    if (!this.stripeAdapter.verifyWebhookSignature(rawBody, signatureHeader)) {
      throw new DomainError('UNAUTHENTICATED', 'Invalid or expired Stripe webhook signature');
    }

    let event: StripeWebhookEventPayload;
    try {
      event = JSON.parse(rawBody.toString('utf8')) as StripeWebhookEventPayload;
    } catch {
      throw new DomainError('VALIDATION_ERROR', 'Malformed Stripe webhook JSON payload');
    }

    if (!event?.id || !event?.type || !event?.data?.object) {
      throw new DomainError('VALIDATION_ERROR', 'Stripe webhook event missing required id/type/data.object');
    }

    const obj = event.data.object;

    return this.db.withTransaction(async (tx) => {
      let orgId: string | null = obj.metadata?.cwos_org_id ?? obj.metadata?.org_id ?? null;

      if (!orgId && obj.customer) {
        const subLookup = await tx.query<{ org_id: string }>(
          'SELECT org_id FROM org_billing_subscriptions WHERE external_customer_id = $1 LIMIT 1',
          [obj.customer]
        );
        orgId = subLookup.rows[0]?.org_id ?? null;
      }

      if (orgId) {
        const orgExists = await tx.query<{ id: string }>(
          'SELECT id FROM organisations WHERE id = $1',
          [orgId]
        );
        if (orgExists.rows.length === 0) {
          orgId = null;
        }
      }

      const inserted = await tx.query<{ provider_event_id: string }>(
        `INSERT INTO billing_events (provider, provider_event_id, org_id, event_type, payload)
         VALUES ('stripe', $1, $2, $3, $4::jsonb)
         ON CONFLICT (provider_event_id) DO NOTHING
         RETURNING provider_event_id`,
        [event.id, orgId, event.type, JSON.stringify(event)]
      );

      if (inserted.rows.length === 0) {
        return { accepted: true as const, deduplicated: true, eventId: event.id, orgId };
      }

      if (orgId) {
        const orgRes = await tx.query<{ lifecycle: OrganisationLifecycle }>(
          'SELECT lifecycle FROM organisations WHERE id = $1 FOR UPDATE',
          [orgId]
        );
        const currentLifecycle = orgRes.rows[0]?.lifecycle;
        const periodEndIso =
          typeof obj.current_period_end === 'number'
            ? new Date(obj.current_period_end * 1000).toISOString()
            : new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();

        const normalizedSubStatus =
          obj.status === 'trialing' ||
          obj.status === 'active' ||
          obj.status === 'past_due' ||
          obj.status === 'canceled' ||
          obj.status === 'unpaid' ||
          obj.status === 'paused'
            ? obj.status
            : event.type === 'customer.subscription.deleted'
              ? 'canceled'
              : event.type === 'invoice.payment_failed'
                ? 'past_due'
                : 'active';

        await tx.query(
          `INSERT INTO org_billing_subscriptions (
             org_id, provider, external_customer_id, external_subscription_id,
             subscription_status, cancel_at_period_end, current_period_end, updated_at
           )
           VALUES ($1, 'stripe', $2, $3, $4, $5, $6, now())
           ON CONFLICT (org_id) DO UPDATE SET
             external_customer_id = COALESCE(EXCLUDED.external_customer_id, org_billing_subscriptions.external_customer_id),
             external_subscription_id = COALESCE(EXCLUDED.external_subscription_id, org_billing_subscriptions.external_subscription_id),
             subscription_status = EXCLUDED.subscription_status,
             cancel_at_period_end = EXCLUDED.cancel_at_period_end,
             current_period_end = EXCLUDED.current_period_end,
             updated_at = now()`,
          [
            orgId,
            obj.customer ?? null,
            obj.subscription ?? (event.type.startsWith('customer.subscription.') ? obj.id ?? null : null),
            normalizedSubStatus,
            Boolean(obj.cancel_at_period_end),
            periodEndIso
          ]
        );

        // Deletion locks ('pending_deletion', 'deleted') ALWAYS take precedence over billing reactivation.
        if (currentLifecycle && currentLifecycle !== 'pending_deletion' && currentLifecycle !== 'deleted') {
          const shouldRestrict =
            event.type === 'customer.subscription.deleted' ||
            event.type === 'invoice.payment_failed' ||
            normalizedSubStatus === 'unpaid' ||
            normalizedSubStatus === 'canceled' ||
            normalizedSubStatus === 'past_due';

          const shouldReactivate =
            event.type === 'invoice.payment_succeeded' ||
            ((event.type === 'customer.subscription.updated' ||
              event.type === 'customer.subscription.created') &&
              (normalizedSubStatus === 'active' || normalizedSubStatus === 'trialing'));

          if (shouldRestrict && currentLifecycle !== 'restricted') {
            await tx.query(
              `UPDATE organisations
                  SET lifecycle = 'restricted',
                      authorization_epoch = authorization_epoch + 1,
                      updated_at = now()
                WHERE id = $1`,
              [orgId]
            );
          } else if (shouldReactivate) {
            await tx.query(
              `UPDATE organisations
                  SET lifecycle = 'active',
                      entitlement_verified_through = $2,
                      authorization_epoch = authorization_epoch + 1,
                      updated_at = now()
                WHERE id = $1`,
              [orgId, periodEndIso]
            );
          }
        }
      }

      return { accepted: true as const, deduplicated: false, eventId: event.id, orgId };
    });
  }
}

@Controller('v1/billing')
export class BillingController {
  constructor(private readonly billingService: BillingService) {}

  @Get('status')
  @UseGuards(AuthContextGuard)
  getStatus(@CurrentAuth() auth: AuthenticatedRequestContext) {
    return this.billingService.getBillingStatus(auth);
  }

  @Post('portal')
  @UseGuards(AuthContextGuard)
  portal(@CurrentAuth() auth: AuthenticatedRequestContext) {
    const origin = (process.env.WEB_ORIGIN?.split(',')[0]?.trim() || 'http://localhost:5173').replace(/\/+$/, '');
    return this.billingService.openPortal(auth, `${origin}/`);
  }

  /**
   * Stripe webhook endpoint: authenticated strictly by HMAC-SHA256 `Stripe-Signature`
   * over raw request bytes (NOT user Bearer JWT).
   */
  @Post('webhooks/stripe')
  receiveStripeWebhook(
    @Req() req: RawBodyRequest<Request>,
    @Headers('stripe-signature') signatureHeader = ''
  ) {
    if (!req.rawBody) {
      throw new DomainError('VALIDATION_ERROR', 'Raw request body required for Stripe webhook verification');
    }
    return this.billingService.handleStripeWebhook(req.rawBody, signatureHeader);
  }
}

@Module({
  imports: [PolicyModule],
  controllers: [BillingController],
  providers: [BillingService, StripeBillingAdapter],
  exports: [BillingService, StripeBillingAdapter]
})
export class BillingModule {}
