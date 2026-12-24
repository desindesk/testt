import {
  Body,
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
import { BillingStatusResponse, StartSubscriptionRequest, StartSubscriptionRequestSchema } from '@cwos/api-contracts';
import { DomainError, OrganisationLifecycle, evaluateBillingBand } from '@cwos/domain';
import {
  AuthContextGuard,
  AuthenticatedRequestContext,
  CurrentAuth
} from '../../common/auth/auth-context.guard';
import { DatabaseService, SqlExecutor } from '../../common/database/database.service';
import { ZodValidationPipe } from '../../common/validation/zod-validation.pipe';
import { AuditJobsModule, AuditJobsService } from '../audit-jobs/audit-jobs.module';
import { NotifyModule, NotifyService } from '../notifications/notify.module';
import { PolicyModule, PolicyService } from '../policy/policy.module';

export type BillingInterval = 'month' | 'year';

export interface BillingProviderOptions {
  webhookSecret?: string;
  secretKey?: string;
  prices?: Partial<Record<BillingInterval, string>>;
  fetchImpl?: typeof fetch;
  toleranceSeconds?: number;
}

/** How long a read-only Organisation is kept before it goes to deletion (Product §3A.5). */
export const READ_ONLY_DAYS = 90;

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

  /** The provider's price for each period. The amounts are kept there and shown before anyone pays. */
  get prices(): Partial<Record<BillingInterval, string>> {
    return this.options?.prices ?? { month: process.env.STRIPE_PRICE_MONTHLY?.trim() || undefined, year: process.env.STRIPE_PRICE_YEARLY?.trim() || undefined };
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

  /** The renewal goes on after all. */
  async keepSubscription(subscriptionId: string): Promise<void> {
    await this.post(`subscriptions/${encodeURIComponent(subscriptionId)}`, { cancel_at_period_end: 'false' }, crypto.randomUUID());
  }

  /** More people are billed for the rest of the period. Fewer people lower the next bill, not this one. */
  async setSeats(itemId: string, seats: number, before: number): Promise<void> {
    await this.post(`subscription_items/${encodeURIComponent(itemId)}`, { quantity: String(seats), proration_behavior: seats > before ? 'create_prorations' : 'none' }, `seats:${itemId}:${before}:${seats}:${new Date().toISOString().slice(0, 13)}`);
  }

  /** The provider's page where a first subscription is paid. The same request within an hour opens the same page. */
  async createCheckout(input: { orgId: string; interval: BillingInterval; seats: number; customerId: string | null; email: string; startsAt: Date | null; returnUrl: string }): Promise<string> {
    const price = this.prices[input.interval];
    if (!price) throw new DomainError('PRECONDITION_FAILED', 'Online payment is not set up for this installation.');
    const startsAt = input.startsAt ? String(Math.floor(input.startsAt.getTime() / 1000)) : null;
    const form: Record<string, string> = {
      mode: 'subscription', 'line_items[0][price]': price, 'line_items[0][quantity]': String(input.seats), client_reference_id: input.orgId,
      'metadata[cwos_org_id]': input.orgId, 'subscription_data[metadata][cwos_org_id]': input.orgId, ...(startsAt ? { 'subscription_data[trial_end]': startsAt } : {}),
      ...(input.customerId ? { customer: input.customerId } : { customer_email: input.email }), billing_address_collection: 'auto',
      success_url: `${input.returnUrl}?subscription=started`, cancel_url: input.returnUrl
    };
    const key = crypto.createHash('sha256').update(JSON.stringify(form)).digest('hex');
    return (await this.post<{ url: string }>('checkout/sessions', form, `checkout:${key}:${new Date().toISOString().slice(0, 13)}`)).url;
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
  items?: { data?: Array<{ id?: string; quantity?: number; current_period_end?: number; price?: { recurring?: { interval?: string } } }> };
  /** An invoice says what it pays for in its lines. */
  lines?: { data?: Array<{ period?: { end?: number } }> };
}

const SUBSCRIPTION_STATUSES = new Set(['trialing', 'active', 'past_due', 'canceled', 'unpaid', 'paused']);

/** What one event says about the subscription. Null for events about something else, which are kept and change nothing. */
function readSubscriptionEvent(event: StripeWebhookEventPayload) {
  const obj = event.data.object, ofSubscription = event.type.startsWith('customer.subscription.');
  const paid = event.type === 'invoice.payment_succeeded' || event.type === 'invoice.paid', failed = event.type === 'invoice.payment_failed';
  // The first payment is still being made. Until it is done nothing has started.
  if ((!ofSubscription && !paid && !failed) || obj.status === 'incomplete' || obj.status === 'incomplete_expired') return null;
  const item = ofSubscription ? obj.items?.data?.[0] : undefined;
  const ends = [obj.current_period_end, item?.current_period_end, ...(obj.lines?.data ?? []).map((line) => line.period?.end)].filter((end): end is number => typeof end === 'number');
  const interval = item?.price?.recurring?.interval;
  return {
    ofSubscription,
    status: event.type === 'customer.subscription.deleted' ? 'canceled' : failed ? 'past_due' : SUBSCRIPTION_STATUSES.has(obj.status ?? '') ? obj.status! : paid ? 'active' : 'unpaid',
    subscriptionId: obj.subscription ?? (ofSubscription ? obj.id ?? null : null),
    customerId: obj.customer ?? null,
    periodEnd: ends.length ? new Date(Math.max(...ends) * 1000).toISOString() : null,
    cancelling: ofSubscription ? Boolean(obj.cancel_at_period_end) : null,
    itemId: item?.id ?? null, seats: item?.quantity ?? null,
    interval: interval === 'month' || interval === 'year' ? interval : null,
    at: new Date((event.created ?? Date.now() / 1000) * 1000).toISOString()
  };
}

export interface StripeWebhookEventPayload {
  id: string;
  type: string;
  created?: number;
  data: {
    object: StripeWebhookObject;
  };
}

@Injectable()
export class BillingService {
  constructor(
    private readonly db: DatabaseService,
    private readonly policy: PolicyService,
    private readonly stripeAdapter: StripeBillingAdapter,
    private readonly notify: NotifyService,
    private readonly auditJobs: AuditJobsService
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

    const sub = (await this.db.query<{ subscription_status: string | null; cancel_at_period_end: boolean; external_customer_id: string | null; external_subscription_id: string | null; billing_interval: BillingInterval | null; retention_ends: Date | null }>(
      `SELECT b.subscription_status, COALESCE(b.cancel_at_period_end, false) OR o.subscription_cancel_at_period_end AS cancel_at_period_end, b.external_customer_id,
              b.external_subscription_id, b.billing_interval, o.restricted_since + interval '${READ_ONLY_DAYS} days' AS retention_ends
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
      subscribeFor: this.stripeAdapter.configured && !evalBand.requiresContactUs && !isLive(sub)
        ? (['month', 'year'] as const).filter((interval) => this.stripeAdapter.prices[interval]) : [],
      billingInterval: sub?.billing_interval ?? null,
      retentionEndsAt: sub?.retention_ends ? new Date(sub.retention_ends).toISOString() : null,
      aiUse: { questionsThisMonth: Number(ai.questions), monthStart: ai.month_start, renewsAt: ai.renews_at }
    };
  }

  async openPortal(auth: AuthenticatedRequestContext, returnUrl: string): Promise<{ url: string }> {
    const actor = this.policy.toActorContext(auth);
    this.policy.assertOrgAction(auth, actor.orgId, 'manage_billing');
    const row = (await this.db.query<{ external_customer_id: string | null }>(
      `SELECT external_customer_id FROM org_billing_subscriptions WHERE org_id = $1`, [actor.orgId])).rows[0];
    if (!row?.external_customer_id) throw new DomainError('CONFLICT', 'There is no paid subscription to manage yet.');
    const url = await this.stripeAdapter.createPortalSession(row.external_customer_id, returnUrl);
    await this.recordOpened(actor.orgId, actor.accountId);
    return { url };
  }

  /** The first subscription, or a new one after the last ended. A trial that still runs is used up first, so nothing is paid twice. */
  async startSubscription(auth: AuthenticatedRequestContext, interval: BillingInterval, returnUrl: string): Promise<{ url: string }> {
    const actor = this.policy.toActorContext(auth);
    this.policy.assertOrgAction(auth, actor.orgId, 'manage_billing');
    const org = (await this.db.query<{ lifecycle: OrganisationLifecycle; ends: Date | null; subscription_status: string | null; external_subscription_id: string | null; external_customer_id: string | null; members: string; email: string }>(
      `SELECT o.lifecycle, o.entitlement_verified_through AS ends, b.subscription_status, b.external_subscription_id, b.external_customer_id,
              (SELECT count(*) FROM memberships WHERE org_id = o.id AND state = 'active')::text AS members, (SELECT canonical_email FROM accounts WHERE id = $2) AS email
         FROM organisations o LEFT JOIN org_billing_subscriptions b ON b.org_id = o.id WHERE o.id = $1`, [actor.orgId, actor.accountId])).rows[0];
    if (!org || (org.lifecycle !== 'active' && org.lifecycle !== 'restricted')) throw new DomainError('CONFLICT', 'This Organisation cannot be subscribed now.');
    if (isLive(org)) throw new DomainError('CONFLICT', 'There is a subscription already. Use Manage Plan and Payment to change it.');
    if (evaluateBillingBand(Number(org.members)).requiresContactUs) throw new DomainError('CONFLICT', 'For more than 50 people, contact us and we set it up with you.');
    // The provider takes a later start only when it is at least two days away.
    const ends = org.lifecycle === 'active' && org.ends ? new Date(org.ends) : null;
    const url = await this.stripeAdapter.createCheckout({
      orgId: actor.orgId, interval, seats: Number(org.members), customerId: org.external_customer_id, email: org.email,
      startsAt: ends && ends.getTime() - Date.now() > 49 * 3_600_000 ? ends : null, returnUrl
    });
    await this.recordOpened(actor.orgId, actor.accountId);
    return { url };
  }

  /** Who opened the payment page last. The provider does not tell us who changed something there. */
  private recordOpened(orgId: string, accountId: string) {
    return this.auditJobs.appendAudit(this.db, { orgId, actorAccountId: accountId, targetKind: 'organisation', targetId: orgId, action: 'billing_page_opened' });
  }

  /** Every Owner hears about a change to the subscription, and which Admin had the payment page open (Product §3A.4). */
  async tellOwners(tx: Pick<SqlExecutor, 'query'>, orgId: string, key: string, title: string, body: string, exceptAccountId?: string) {
    const owners = await tx.query<{ id: string; account_id: string }>(`SELECT id, account_id FROM memberships WHERE org_id = $1 AND state = 'active' AND role = 'owner'`, [orgId]);
    for (const owner of owners.rows) {
      if (owner.account_id === exceptAccountId) continue;
      await this.notify.send(tx, { orgId, membershipId: owner.id, accountId: owner.account_id, category: 'billing_expiry', dedupeKey: key, title, body, targetKind: 'subscription' });
    }
  }

  /**
   * The bill follows the number of people who work here. A change that the provider refuses is tried again with the next run.
   */
  async syncSeats(): Promise<void> {
    const due = await this.db.query<{ org_id: string; external_item_id: string; billed_members: number; members: number }>(
      `SELECT b.org_id, b.external_item_id, b.billed_members, m.members FROM org_billing_subscriptions b
         JOIN organisations o ON o.id = b.org_id AND o.lifecycle IN ('active', 'restricted')
         JOIN LATERAL (SELECT count(*)::int AS members FROM memberships WHERE org_id = b.org_id AND state = 'active') m ON true
        WHERE b.external_item_id IS NOT NULL AND b.subscription_status IN ('active', 'trialing', 'past_due') AND b.billed_members <> m.members AND m.members > 0`);
    for (const row of due.rows) {
      await this.stripeAdapter.setSeats(row.external_item_id, row.members, row.billed_members);
      await this.db.query(`UPDATE org_billing_subscriptions SET billed_members = $2, updated_at = now() WHERE org_id = $1`, [row.org_id, row.members]);
    }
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

      const said = readSubscriptionEvent(event);
      if (orgId && said) await this.applySubscription(tx, orgId, event.type, said);

      return { accepted: true as const, deduplicated: false, eventId: event.id, orgId };
    });
  }

  private async applySubscription(tx: SqlExecutor, orgId: string, eventType: string, said: NonNullable<ReturnType<typeof readSubscriptionEvent>>) {
    const lifecycle = (await tx.query<{ lifecycle: OrganisationLifecycle }>('SELECT lifecycle FROM organisations WHERE id = $1 FOR UPDATE', [orgId])).rows[0]?.lifecycle;
    const before = (await tx.query<{ subscription_status: string; external_subscription_id: string | null; cancel_at_period_end: boolean; billing_interval: BillingInterval | null; provider_updated_at: Date | null }>(
      `SELECT subscription_status, external_subscription_id, cancel_at_period_end, billing_interval, provider_updated_at FROM org_billing_subscriptions WHERE org_id = $1`, [orgId])).rows[0];
    // The end of an earlier subscription says nothing about the one that replaced it.
    const other = Boolean(before?.external_subscription_id && said.subscriptionId && before.external_subscription_id !== said.subscriptionId);
    if (other && isLive(before) && !(LIVE.has(said.status) && said.ofSubscription)) return;
    // Events can arrive in another order than they happened.
    if (!other && said.ofSubscription && before?.provider_updated_at && new Date(said.at) < new Date(before.provider_updated_at)) return;

    await tx.query(
      `INSERT INTO org_billing_subscriptions (org_id, provider, external_customer_id, external_subscription_id, subscription_status, cancel_at_period_end, current_period_end, billing_interval, external_item_id, billed_members, provider_updated_at, updated_at)
       VALUES ($1, 'stripe', $2, $3, $4, COALESCE($5, false), $6, $7, $8, $9, $10, now())
       ON CONFLICT (org_id) DO UPDATE SET
         external_customer_id = COALESCE(EXCLUDED.external_customer_id, org_billing_subscriptions.external_customer_id),
         external_subscription_id = COALESCE(EXCLUDED.external_subscription_id, org_billing_subscriptions.external_subscription_id),
         subscription_status = EXCLUDED.subscription_status,
         cancel_at_period_end = COALESCE($5, org_billing_subscriptions.cancel_at_period_end),
         current_period_end = COALESCE(EXCLUDED.current_period_end, org_billing_subscriptions.current_period_end),
         billing_interval = COALESCE(EXCLUDED.billing_interval, org_billing_subscriptions.billing_interval),
         external_item_id = COALESCE(EXCLUDED.external_item_id, org_billing_subscriptions.external_item_id),
         billed_members = COALESCE(EXCLUDED.billed_members, org_billing_subscriptions.billed_members),
         provider_updated_at = COALESCE(EXCLUDED.provider_updated_at, org_billing_subscriptions.provider_updated_at),
         updated_at = now()`,
      [orgId, said.customerId, said.subscriptionId, said.status, said.cancelling, said.periodEnd, said.interval, said.itemId, said.seats, said.ofSubscription ? said.at : null]);
    if (said.cancelling !== null) await tx.query(`UPDATE organisations SET subscription_cancel_at_period_end = $2 WHERE id = $1 AND subscription_cancel_at_period_end <> $2`, [orgId, said.cancelling]);

    const started = said.ofSubscription && LIVE.has(said.status) && (other || !isLive(before));
    const period = said.interval ?? before?.billing_interval;
    const news = started ? ['The subscription started', `It is billed every ${period ?? 'period'}.`]
      : said.interval && before?.billing_interval && said.interval !== before.billing_interval ? ['The billing period changed', `From now on it is billed every ${said.interval}.`]
        : said.cancelling !== null && before && said.cancelling !== before.cancel_at_period_end ? (said.cancelling ? ['The subscription will not renew', 'Everyone can work until the paid period ends.'] : ['The subscription goes on', 'It renews at the end of the paid period.'])
          : null;
    if (news) {
      const opened = (await tx.query<{ name: string }>(
        `SELECT a.display_name AS name FROM audit_events e JOIN accounts a ON a.id = e.actor_account_id JOIN memberships m ON m.account_id = a.id AND m.org_id = e.org_id AND m.role = 'admin' AND m.state = 'active'
          WHERE e.org_id = $1 AND e.action = 'billing_page_opened' AND e.created_at > now() - interval '1 day' ORDER BY e.created_at DESC LIMIT 1`, [orgId])).rows[0];
      await this.tellOwners(tx, orgId, `billing:${orgId}:${said.at}:${news[0]}`, news[0]!, `${news[1]}${opened ? ` ${opened.name} (Admin) opened the payment page last.` : ''}`);
    }

    // An Organisation on its way to deletion comes back only when its Primary Owner recovers it.
    if (!lifecycle || lifecycle === 'pending_deletion' || lifecycle === 'deleted') return;
    if (!['active', 'trialing'].includes(said.status)) {
      if (lifecycle !== 'restricted') await tx.query(`UPDATE organisations SET lifecycle = 'restricted', authorization_epoch = authorization_epoch + 1, updated_at = now() WHERE id = $1`, [orgId]);
    } else if (said.periodEnd && new Date(said.periodEnd) > new Date() && eventType !== 'customer.subscription.deleted') {
      await tx.query(`UPDATE organisations SET lifecycle = 'active', entitlement_verified_through = $2, authorization_epoch = authorization_epoch + 1, updated_at = now() WHERE id = $1`, [orgId, said.periodEnd]);
    }
  }
}

/** A subscription that is paid, about to be paid or waiting for a payment. Another one must not be started beside it. */
const isLive = (sub?: { subscription_status: string | null; external_subscription_id: string | null }) =>
  // Every Organisation has a row from its trial on. Only one that the provider knows is a subscription.
  Boolean(sub?.external_subscription_id) && LIVE.has(sub!.subscription_status ?? '');
const LIVE = new Set(['active', 'trialing', 'past_due']);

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

  @Post('subscribe')
  @UseGuards(AuthContextGuard)
  subscribe(@CurrentAuth() auth: AuthenticatedRequestContext, @Body(new ZodValidationPipe(StartSubscriptionRequestSchema)) body: StartSubscriptionRequest) {
    const origin = (process.env.WEB_ORIGIN?.split(',')[0]?.trim() || 'http://localhost:5173').replace(/\/+$/, '');
    return this.billingService.startSubscription(auth, body.interval, `${origin}/org-settings/billing`);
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
  imports: [PolicyModule, NotifyModule, AuditJobsModule],
  controllers: [BillingController],
  providers: [BillingService, StripeBillingAdapter],
  exports: [BillingService, StripeBillingAdapter]
})
export class BillingModule {}
