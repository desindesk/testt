import React, { useState } from 'react';
import { Button } from '../components/Button';
import { formatDate } from '../components/dateTime';
import { StatusPill, TextField } from '../components/InputsAndPills';
import { LearnMore } from '../components/LearnMore';
import { SemanticBanner } from '../components/DesignSystemPrimitives';
import { ConfirmDialog } from '../components/Overlays';
import { ContextualState, StructuredFormWrapper } from '../components/StructureAndForms';
import { BILLING_BAND_NAMES, type BillingBand } from '@cwos/domain';
import { Checkbox } from 'antd';

export interface BillingStatusViewModel {
  orgId: string;
  lifecycle: 'active' | 'restricted' | 'pending_deletion' | 'deleted';
  activeMemberCount: number;
  pendingInvitationsCount: number;
  band: string;
  requiresContactUs: boolean;
  entitlementVerifiedThrough: string | null;
  subscriptionStatus?: string | null;
  cancelAtPeriodEnd?: boolean;
  onlinePaymentReady?: boolean;
  /** The periods someone can subscribe for now. */
  subscribeFor?: Array<'month' | 'year'>;
  billingInterval?: 'month' | 'year' | null;
  /** When a read-only Organisation goes to deletion. */
  retentionEndsAt?: string | null;
  aiUse?: { questionsThisMonth: number; monthStart: string; renewsAt: string | null };
}

export interface BillingDetails { billingName: string; billingAddress: string; billingTaxId: string; billingInvoiceEmail: string }
const EMPTY_BILLING_DETAILS: BillingDetails = { billingName: '', billingAddress: '', billingTaxId: '', billingInvoiceEmail: '' };
const BILLING_FIELDS: Array<[keyof BillingDetails, string]> = [
  ['billingName', 'Billing name'], ['billingAddress', 'Billing address'], ['billingTaxId', 'Tax ID'], ['billingInvoiceEmail', 'Invoice email']
];

const cardStyle: React.CSSProperties = {
  border: '1px solid var(--cw-border-subtle)',
  borderRadius: 'var(--cw-radius-lg)',
  background: 'var(--cw-bg-surface)',
  padding: 'var(--cw-space-5)',
  display: 'flex',
  flexDirection: 'column',
  gap: '10px',
  fontSize: '13px'
};

/**
 * Subscription & Billing (Product §§3A.3–3A.6; UX §10.4). Without online payment it only says what is true: plan, seats, trial end and AI use.
 */
export const OrgSubscriptionBillingPanel: React.FC<{
  billing: BillingStatusViewModel | null;
  loading?: boolean;
  role: 'owner' | 'admin' | 'member';
  isOffline?: boolean;
  details?: BillingDetails;
  onSaveDetails?: (details: BillingDetails) => Promise<void>;
  /** Resolves to false when the person changed their mind. Offered to Owners only. */
  onCancelSubscription?: () => Promise<boolean>;
  onManageMembers?: () => void;
  /** Opens the payment provider's page for the plan, card and invoices. */
  onManagePlan?: () => Promise<void>;
  onSubscribe?: (interval: 'month' | 'year') => Promise<void>;
  /** Takes a cancellation back while the paid period runs. */
  onKeepSubscription?: () => Promise<void>;
}> = ({ billing, loading, role, isOffline, details = EMPTY_BILLING_DETAILS, onSaveDetails, onCancelSubscription, onManageMembers, onManagePlan, onSubscribe, onKeepSubscription }) => {
  const [draft, setDraft] = useState<BillingDetails | null>(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);
  const [cancelling, setCancelling] = useState(false);
  const fail = (cause: unknown) => setMessage({ tone: 'error', text: cause instanceof Error ? cause.message : 'That did not work. Try again.' });
  // During the trial there is already a record. A billing period says that there is a real subscription.
  const paid = billing?.subscriptionStatus === 'active' || billing?.subscriptionStatus === 'past_due' || (billing?.subscriptionStatus === 'trialing' && Boolean(billing.billingInterval));
  const firstPaymentLater = billing?.subscriptionStatus === 'trialing' && paid;
  const choices = billing?.subscribeFor ?? [];
  const [busy, setBusy] = useState(false);
  const run = (work: () => Promise<void>) => { setMessage(null); setBusy(true); work().catch(fail).finally(() => setBusy(false)); };

  if (loading && !billing) {
    return <ContextualState kind="loading" title="Loading subscription status…" message="" />;
  }

  const bandLabel = billing ? (BILLING_BAND_NAMES[billing.band as BillingBand] ?? billing.band) : 'Unavailable';
  const stateLabel =
    billing?.lifecycle === 'restricted'
      ? 'Read-only'
      : billing?.lifecycle === 'pending_deletion'
        ? 'Being deleted'
        : billing?.cancelAtPeriodEnd ? 'Cancelled, still active' : paid ? 'Active' : '30-day trial';

  return (
    <div data-testid="org-subscription-billing-panel" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-4)' }}>
      {/* Subscription */}
      <section style={cardStyle} aria-labelledby="billing-sec-subscription">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 'var(--cw-space-3)', flexWrap: 'wrap' }}>
          <div>
            <h2 id="billing-sec-subscription" style={{ margin: 0, fontSize: '15px' }}>Subscription</h2>
            <p style={{ margin: '4px 0 0', color: 'var(--cw-text-secondary)' }}>
              Every feature is included, whatever the size of your studio. <LearnMore topic="subscription" about="the subscription" />
            </p>
          </div>
          <StatusPill tone={billing?.lifecycle === 'restricted' ? 'warning' : 'success'}>
            {stateLabel}
          </StatusPill>
        </div>
        <div>
          <strong>{billing?.lifecycle === 'restricted' ? 'Ended:' : firstPaymentLater ? 'First payment:' : paid ? 'Paid until:' : 'Trial ends:'}</strong>{' '}
          {billing?.entitlementVerifiedThrough ? formatDate(billing.entitlementVerifiedThrough) : 'Not available'}
        </div>
        {billing?.cancelAtPeriodEnd ? (
          <SemanticBanner tone="warning" title={`The subscription will not renew.${billing.entitlementVerifiedThrough ? ` Work stays open until ${formatDate(billing.entitlementVerifiedThrough)}, then the Organisation becomes read-only.` : ''}`} />
        ) : null}
        {billing?.billingInterval && paid ? <div><strong>Billed:</strong> every {billing.billingInterval}</div> : null}
        {billing?.lifecycle === 'restricted' && billing.retentionEndsAt ? (
          <SemanticBanner tone="warning" title={`Nothing can be changed until someone subscribes. Without a subscription this Organisation is deleted after ${formatDate(billing.retentionEndsAt)}. Files in your own storage are never deleted.`} />
        ) : null}
        {choices.length && onSubscribe ? (
          <>
            <div style={{ color: 'var(--cw-text-secondary)' }}>
              {billing?.lifecycle === 'active' ? 'You pay nothing before your trial ends. ' : ''}The price for {bandLabel === '1 Member' ? 'one Member' : bandLabel.toLowerCase().replace('members', 'Members')} shows on the next page, before you pay.
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
              {choices.map((interval, index) => (
                <Button key={interval} variant={index === choices.length - 1 ? 'primary' : 'secondary'} disabled={isOffline || busy} data-testid={`subscribe-${interval}`} onClick={() => run(() => onSubscribe(interval))}>{interval === 'month' ? 'Subscribe Monthly' : 'Subscribe Yearly'}</Button>
              ))}
            </div>
          </>
        ) : null}
        {!choices.length && !paid && billing ? (
          <div style={{ color: 'var(--cw-text-secondary)' }}>{billing.requiresContactUs ? 'For more than 50 people, contact us and we set it up with you.' : 'Online payment is coming. Contact us to change your plan.'}</div>
        ) : null}
        {billing?.onlinePaymentReady && paid && onManagePlan ? (
          <>
            <div style={{ color: 'var(--cw-text-secondary)' }}>Change the card, the billing period and see invoices on the page of the payment provider. It shows what a change costs before you agree.</div>
            <div><Button variant="primary" disabled={isOffline || busy} onClick={() => run(onManagePlan)}>Manage Plan and Payment</Button></div>
          </>
        ) : null}
        {paid && billing?.cancelAtPeriodEnd && onKeepSubscription ? (
          <div><Button variant="secondary" disabled={isOffline || busy} onClick={() => run(async () => { await onKeepSubscription(); setMessage({ tone: 'success', text: 'The subscription goes on.' }); })}>Keep Subscription</Button></div>
        ) : null}
        {role === 'owner' && paid && !billing?.cancelAtPeriodEnd && onCancelSubscription ? (
          <div>
            <Button variant="secondary" disabled={isOffline} onClick={() => setCancelling(true)}>Cancel Subscription</Button>
          </div>
        ) : null}
        {message ? <SemanticBanner tone={message.tone} announce title={message.text} /> : null}
        <ConfirmDialog
          open={cancelling}
          title="Cancel the subscription?"
          consequence={`Everyone keeps full use${billing?.entitlementVerifiedThrough ? ` until ${formatDate(billing.entitlementVerifiedThrough)}` : ' until the paid period ends'}. Then the Organisation becomes read-only. Nothing is deleted, and you can subscribe again.`}
          confirmLabel="Cancel Subscription"
          destructive
          onCancel={() => setCancelling(false)}
          onConfirm={() => {
            setCancelling(false);
            setMessage(null);
            onCancelSubscription?.().then((done) => { if (done) setMessage({ tone: 'success', text: 'The subscription was cancelled.' }); }, fail);
          }}
        />
      </section>

      {/* Members and seats */}
      <section style={cardStyle} aria-labelledby="billing-sec-seats">
        <h2 id="billing-sec-seats" style={{ margin: 0, fontSize: '15px' }}>Members &amp; Seats</h2>
        <div>
          <strong>Members:</strong> {billing?.activeMemberCount ?? '—'}
        </div>
        <div>
          <strong>Open invitations (use no seat):</strong>{' '}
          {billing?.pendingInvitationsCount ?? 0}
        </div>
        <div>
          <strong>Plan size:</strong> {bandLabel}
        </div>
        {onManageMembers ? <div><Button variant="secondary" onClick={onManageMembers}>Manage Members</Button></div> : null}
        <p style={{ margin: 0, fontSize: '12px', color: 'var(--cw-text-secondary)' }}>
          An invitation costs nothing until the person joins. When someone leaves, their seat is free at once, and a smaller plan starts with your next bill.
        </p>
      </section>

      {/* Asked for and shown only once payment works, so nothing here is typed for no reason (UX-142). */}
      {billing?.onlinePaymentReady ? (
        <>
      {/* Billing Details */}
      <section style={cardStyle} aria-labelledby="billing-sec-details">
        <StructuredFormWrapper
          title="Billing Details"
          editing={draft !== null}
          saving={saving}
          dirty={draft !== null && JSON.stringify(draft) !== JSON.stringify(details)}
          canEdit={!isOffline && Boolean(onSaveDetails) && billing?.lifecycle !== 'pending_deletion'}
          onStartEdit={() => { setMessage(null); setDraft(details); }}
          onSave={() => {
            if (!draft || !onSaveDetails) return;
            setSaving(true);
            onSaveDetails(draft).then(() => { setDraft(null); setMessage({ tone: 'success', text: 'Billing details were saved.' }); }, fail).finally(() => setSaving(false));
          }}
          onCancel={() => setDraft(null)}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: draft ? '10px' : '4px' }}>
            {BILLING_FIELDS.map(([key, label]) => draft ? (
              <TextField key={key} label={label} type={key === 'billingInvoiceEmail' ? 'email' : 'text'} value={draft[key]} onChange={(e) => setDraft({ ...draft, [key]: e.target.value })} />
            ) : (
              <div key={key}><strong>{label}:</strong> {details[key] || 'Not set'}</div>
            ))}
            <div style={{ fontSize: '12px', color: 'var(--cw-text-secondary)' }}>Invoice email receives invoices only. It gives no access to Creative Work OS.</div>
          </div>
        </StructuredFormWrapper>
      </section>

      <section style={cardStyle} aria-labelledby="billing-sec-invoices">
        <h2 id="billing-sec-invoices" style={{ margin: 0, fontSize: '15px' }}>Payment &amp; Invoices</h2>
        <div><strong>Payment method:</strong> {paid ? 'Kept by the payment provider.' : 'No payment card is needed during the 30-day trial.'}</div>
        <div><strong>Invoices:</strong> Open Manage Plan and Payment to see and download them.</div>
      </section>
        </>
      ) : null}

      {/* AI & Search */}
      <section style={cardStyle} aria-labelledby="billing-sec-ai">
        <h2 id="billing-sec-ai" style={{ margin: 0, fontSize: '15px' }}>AI &amp; Search</h2>
        <div><strong>Search:</strong> Included for every Member.</div>
        <div data-testid="billing-ai-use">
          <strong>AI use this month:</strong>{' '}
          {billing?.aiUse
            ? `${billing.aiUse.questionsThisMonth.toLocaleString()} ${billing.aiUse.questionsThisMonth === 1 ? 'question' : 'questions'} answered by AI since ${formatDate(billing.aiUse.monthStart)}`
            : '—'}
        </div>
        <div><strong>AI allowance:</strong> Not set yet.</div>
        <div>
          <strong>Renewal date:</strong> {billing?.aiUse?.renewsAt ? formatDate(billing.aiUse.renewsAt) : 'No paid subscription to renew yet.'}
        </div>
        <p style={{ margin: 0, fontSize: '12px', color: 'var(--cw-text-secondary)' }}>
          Counts every question AI answered for anyone in your Organisation. A repeated try counts once. Search and failed requests are not counted.
        </p>
      </section>
    </div>
  );
};

/**
 * Priority 4 & Phase 20 §21: Independent In-app & Email Notification Preference Groups
 * persisted via GET/PATCH /v1/profile/preferences (Product §20.2; UX §40.4).
 */
export const ProfileNotificationPreferencesPanel: React.FC = () => {
  const [inApp, setInApp] = useState<Record<string, boolean>>({
    tasks: true,
    mentions: true,
    schedule: true,
    reminders: true
  });
  const [email, setEmail] = useState<Record<string, boolean>>({
    tasks: false,
    mentions: true,
    schedule: true,
    reminders: true
  });
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  React.useEffect(() => {
    let cancelled = false;
    void fetch('/v1/profile/preferences')
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { notificationInApp?: Record<string, boolean>; notificationEmail?: Record<string, boolean> } | null) => {
        if (cancelled || !data) return;
        if (data.notificationInApp) setInApp((prev) => ({ ...prev, ...data.notificationInApp }));
        if (data.notificationEmail) setEmail((prev) => ({ ...prev, ...data.notificationEmail }));
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  const persist = (nextInApp: Record<string, boolean>, nextEmail: Record<string, boolean>) => {
    setStatusMsg('Saving…');
    void fetch('/v1/profile/preferences', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ notificationInApp: nextInApp, notificationEmail: nextEmail })
    })
      .then((r) => setStatusMsg(r.ok ? 'Preferences saved.' : 'Unable to save preferences.'))
      .catch(() => setStatusMsg('It could not be saved. Connect and try again.'));
  };

  const toggleInApp = (key: string) => {
    const next = { ...inApp, [key]: !inApp[key] };
    setInApp(next);
    persist(next, email);
  };

  const toggleEmail = (key: string) => {
    const next = { ...email, [key]: !email[key] };
    setEmail(next);
    persist(inApp, next);
  };

  return (
    <section style={cardStyle} data-testid="profile-notification-preferences">
      <h2 style={{ margin: 0, fontSize: '15px' }}>What we tell you about</h2>
      <p style={{ margin: 0, fontSize: '12px', color: 'var(--cw-text-secondary)' }}>
        Messages about your account, ownership and subscription always come.
      </p>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 'var(--cw-space-4)', marginTop: '4px' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
          <strong>In the app</strong>
          <Checkbox checked={Boolean(inApp.tasks)} onChange={() => toggleInApp('tasks')}>Tasks given to you, and their changes</Checkbox>
          <Checkbox checked={Boolean(inApp.mentions)} onChange={() => toggleInApp('mentions')}>Mentions and replies</Checkbox>
          <Checkbox checked={Boolean(inApp.schedule)} onChange={() => toggleInApp('schedule')}>Invitations and changed times</Checkbox>
          <Checkbox checked={Boolean(inApp.reminders)} onChange={() => toggleInApp('reminders')}>Reminders</Checkbox>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
          <strong>By email</strong>
          <Checkbox checked={Boolean(email.tasks)} onChange={() => toggleEmail('tasks')}>Tasks given to you, and their changes</Checkbox>
          <Checkbox checked={Boolean(email.mentions)} onChange={() => toggleEmail('mentions')}>Mentions and replies</Checkbox>
          <Checkbox checked={Boolean(email.schedule)} onChange={() => toggleEmail('schedule')}>Invitations and changed times</Checkbox>
          <Checkbox checked={Boolean(email.reminders)} onChange={() => toggleEmail('reminders')}>Reminders</Checkbox>
        </div>
      </div>
      {statusMsg ? (
        <div role="status" style={{ fontSize: '12px', color: 'var(--cw-text-secondary)' }}>
          {statusMsg}
        </div>
      ) : null}
    </section>
  );
};
