import { INestApplication } from '@nestjs/common';
import crypto from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { DatabaseService, TestHmacIdentityAdapter, createConfiguredNestApp, signStripeWebhookPayload } from '@cwos/api';
import { MaintenanceService } from '../../apps/api/src/modules/maintenance/maintenance.module';
import { invokeNestHttp } from './http-harness';

type Json = ReturnType<typeof JSON.parse>;
const DAY = 86_400;

/** The payment provider is a stand-in that keeps what it was sent. No request leaves this computer. */
describe('Subscribing, seats and what Owners hear', () => {
  let app: INestApplication;
  let db: DatabaseService;
  const secret = 'whsec_subscription_test';
  const adapter = new TestHmacIdentityAdapter('subscription-integration-secret-32!!');
  const sent: Array<{ path: string; form: Record<string, string> }> = [];
  const now = Math.floor(Date.now() / 1000);

  beforeAll(async () => {
    db = new DatabaseService();
    await db.init();
    app = await createConfiguredNestApp({
      identityAdapter: adapter, databaseService: db,
      billingOptions: {
        webhookSecret: secret, secretKey: 'sk_stand_in', prices: { month: 'price_month', year: 'price_year' },
        fetchImpl: (async (url: string, init: RequestInit) => {
          sent.push({ path: String(url).replace('https://api.stripe.com/v1/', ''), form: Object.fromEntries(new URLSearchParams(String(init.body))) });
          return new Response(JSON.stringify({ url: 'https://pay.test/page' }), { status: 200 });
        }) as unknown as typeof fetch
      }
    });
    await app.init();
  });
  afterAll(() => app.close());

  const person = async (name: string) => {
    const accountId = crypto.randomUUID(), email = `${name}-${accountId.slice(0, 6)}@pay.test`;
    await db.query(`INSERT INTO accounts (id, canonical_email, email_verified_at, display_name) VALUES ($1, $2, now(), $3)`, [accountId, email, name]);
    await db.query(`INSERT INTO auth_identities (account_id, issuer, provider_subject) VALUES ($1, 'auth0', $2)`, [accountId, email]);
    const headers = { Authorization: `Bearer ${adapter.signToken({ issuer: 'auth0', providerSubject: email, email, emailVerified: true, reauthenticatedAt: new Date().toISOString() })}`, 'Content-Type': 'application/json' };
    const call = async (method: string, path: string, body?: unknown) => {
      const res = await invokeNestHttp(app, path, { method, headers, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
      return { status: res.status, body: (await res.json().catch(() => null)) as Json };
    };
    return { accountId, email, call };
  };
  const join = async (orgId: string, name: string, role = 'member') => {
    const who = await person(name);
    await db.query(`INSERT INTO memberships (org_id, account_id, role, state, activation_generation) VALUES ($1, $2, $3, 'active', 1)`, [orgId, who.accountId, role]);
    return who;
  };
  const tell = async (type: string, object: object, created = now) => {
    const body = JSON.stringify({ id: `evt_${crypto.randomUUID()}`, type, created, data: { object } });
    const res = await invokeNestHttp(app, '/v1/billing/webhooks/stripe', { method: 'POST', headers: { 'Content-Type': 'application/json', 'Stripe-Signature': signStripeWebhookPayload(body, secret) }, body });
    expect(res.status).toBe(201);
  };
  const titles = async (who: { call: Awaited<ReturnType<typeof person>>['call'] }) => ((await who.call('GET', '/v1/notifications/center')).body.notifications as Array<{ title: string; body: string }>);

  it('goes from trial to a yearly subscription without losing or paying for a day twice', async () => {
    const owner = await person('Asha');
    const { orgId } = (await owner.call('POST', '/v1/orgs', { displayName: 'Paid Studio' })).body;
    const admin = await join(orgId, 'Dev', 'admin'), member = await join(orgId, 'Mira');
    const subscription = (over: object = {}) => ({
      id: 'sub_1', customer: 'cus_1', status: 'trialing', cancel_at_period_end: false, metadata: { cwos_org_id: orgId },
      items: { data: [{ id: 'si_1', quantity: 3, current_period_end: now + 30 * DAY, price: { recurring: { interval: 'year' } } }] }, ...over
    });
    const status = async () => (await owner.call('GET', '/v1/billing/status')).body;

    expect(await status()).toMatchObject({ subscribeFor: ['month', 'year'], onlinePaymentReady: false, billingInterval: null, retentionEndsAt: null });
    expect((await member.call('POST', '/v1/billing/subscribe', { interval: 'year' })).status).toBe(403);
    expect((await admin.call('POST', '/v1/billing/subscribe', { interval: 'week' })).status).toBe(400);
    expect((await admin.call('POST', '/v1/billing/subscribe', { interval: 'year' })).body).toEqual({ url: 'https://pay.test/page' });
    const { path, form } = sent.at(-1)!;
    expect(path).toBe('checkout/sessions');
    expect(form).toMatchObject({ mode: 'subscription', 'line_items[0][price]': 'price_year', 'line_items[0][quantity]': '3', customer_email: admin.email, 'subscription_data[metadata][cwos_org_id]': orgId });
    // It starts when the trial ends.
    expect(Math.abs(Number(form['subscription_data[trial_end]']) - (now + 30 * DAY))).toBeLessThan(120);

    // The card is not accepted yet: nothing starts, and the trial goes on.
    await tell('customer.subscription.created', subscription({ status: 'incomplete' }));
    expect(await status()).toMatchObject({ lifecycle: 'active', subscribeFor: ['month', 'year'] });
    await tell('checkout.session.completed', { id: 'cs_1', customer: 'cus_1', subscription: 'sub_1', status: 'complete', metadata: { cwos_org_id: orgId } });
    expect((await status()).subscribeFor).toHaveLength(2);
    await tell('customer.subscription.created', subscription());
    expect(await status()).toMatchObject({ subscriptionStatus: 'trialing', billingInterval: 'year', subscribeFor: [], onlinePaymentReady: true });
    expect((await titles(owner))[0]).toMatchObject({ title: 'The subscription started', body: 'It is billed every year. Dev (Admin) opened the payment page last.' });
    expect((await titles(admin)).map((n) => n.title)).not.toContain('The subscription started');
    expect((await owner.call('POST', '/v1/billing/subscribe', { interval: 'month' })).status).toBe(409);

    // A yearly invoice opens the whole year. It names its period in its lines.
    await tell('invoice.payment_succeeded', { id: 'in_1', customer: 'cus_1', subscription: 'sub_1', status: 'paid', lines: { data: [{ period: { end: now + 395 * DAY } }] } });
    expect(Math.round((Date.parse((await status()).entitlementVerifiedThrough) / 1000 - now) / DAY)).toBe(395);
    // Something else at the provider changes nothing here.
    await tell('customer.updated', { id: 'cus_1', customer: 'cus_1', status: 'whatever' });
    expect(await status()).toMatchObject({ subscriptionStatus: 'active', cancelAtPeriodEnd: false });
    // An older message that arrives late does not win.
    await tell('customer.subscription.updated', subscription({ status: 'active', cancel_at_period_end: true }), now - 60);
    expect((await status()).cancelAtPeriodEnd).toBe(false);
    // Neither does the end of an earlier subscription.
    await tell('customer.subscription.deleted', { id: 'sub_0', customer: 'cus_1', status: 'canceled' }, now + 5);
    expect(await status()).toMatchObject({ lifecycle: 'active', subscriptionStatus: 'active' });
  });

  it('bills the number of people, more at once and fewer from the next bill', async () => {
    const orgId = (await db.query<{ id: string }>(`SELECT id FROM organisations WHERE display_name = 'Paid Studio'`)).rows[0]!.id;
    const maintenance = app.get(MaintenanceService);
    const seats = () => sent.filter((one) => one.path === 'subscription_items/si_1').map((one) => one.form);
    await maintenance.runHourly();
    expect(seats()).toEqual([]);
    await join(orgId, 'Noor');
    await maintenance.runHourly();
    await maintenance.runHourly();
    await db.query(`UPDATE memberships SET state = 'former', ended_at = now() WHERE org_id = $1 AND role = 'member'`, [orgId]);
    await maintenance.runHourly();
    expect(seats()).toEqual([{ quantity: '4', proration_behavior: 'create_prorations' }, { quantity: '2', proration_behavior: 'none' }]);
  });

  it('tells Owners what an Admin changed, and takes a cancellation back', async () => {
    const owner = await person('Lena');
    const { orgId } = (await owner.call('POST', '/v1/orgs', { displayName: 'Changed Studio' })).body;
    const admin = await join(orgId, 'Ravi', 'admin');
    const settings = `/v1/orgs/${orgId}/settings`;
    expect((await admin.call('PATCH', `${settings}/billing-details`, { billingName: 'Changed Studio', billingAddress: '', billingTaxId: '', billingInvoiceEmail: '' })).status).toBe(200);
    expect((await titles(owner))[0]).toMatchObject({ title: 'Billing details changed', body: 'Ravi (Admin) changed the billing name, address, tax ID or invoice email.' });
    await tell('customer.subscription.created', { id: 'sub_9', customer: 'cus_9', status: 'active', current_period_end: now + 30 * DAY, metadata: { cwos_org_id: orgId } });
    expect((await admin.call('POST', `${settings}/cancel-subscription`)).status).toBe(403);
    expect((await owner.call('POST', `${settings}/cancel-subscription`)).status).toBe(201);
    expect((await owner.call('GET', '/v1/billing/status')).body.cancelAtPeriodEnd).toBe(true);
    expect((await admin.call('POST', `${settings}/keep-subscription`)).status).toBe(201);
    expect(sent.at(-1)).toMatchObject({ path: 'subscriptions/sub_9', form: { cancel_at_period_end: 'false' } });
    expect((await owner.call('GET', '/v1/billing/status')).body.cancelAtPeriodEnd).toBe(false);
    expect((await titles(owner))[0]!.body).toContain('Ravi (Admin) took back the cancellation');
  });

  it('says so when someone joins and the plan grows', async () => {
    const owner = await person('Ines');
    await owner.call('POST', '/v1/orgs', { displayName: 'Growing Studio' });
    const orgId = (await db.query<{ id: string }>(`SELECT id FROM organisations WHERE display_name = 'Growing Studio'`)).rows[0]!.id;
    const accept = async (name: string) => {
      const who = await person(name);
      const { invitationId } = (await owner.call('POST', `/v1/orgs/${orgId}/invite`, { email: who.email })).body;
      expect((await who.call('POST', `/v1/orgs/${orgId}/invitations/${invitationId}/accept`)).status).toBe(201);
    };
    await accept('Second');
    await accept('Third');
    expect((await titles(owner)).filter((n) => n.title.startsWith('Your plan size'))).toEqual([expect.objectContaining({ title: 'Your plan size is now Up to 5 Members', body: '2 people work in your Organisation. The next bill follows this number.' })]);
  });
});
