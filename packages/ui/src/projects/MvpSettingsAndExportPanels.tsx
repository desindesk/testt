import React, { useState } from 'react';
import { Button } from '../components/Button';
import { formatDate } from '../components/dateTime';
import { StatusPill, TextField } from '../components/InputsAndPills';
import { SemanticBanner } from '../components/DesignSystemPrimitives';
import { ConfirmDialog } from '../components/Overlays';
import { ContextualState, StructuredFormWrapper } from '../components/StructureAndForms';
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
  aiUse?: { questionsThisMonth: number; monthStart: string; renewsAt: string | null };
}

export interface BillingDetails { billingName: string; billingAddress: string; billingTaxId: string; billingInvoiceEmail: string }
const EMPTY_BILLING_DETAILS: BillingDetails = { billingName: '', billingAddress: '', billingTaxId: '', billingInvoiceEmail: '' };
const BILLING_FIELDS: Array<[keyof BillingDetails, string]> = [
  ['billingName', 'Billing name'], ['billingAddress', 'Billing address'], ['billingTaxId', 'Tax ID'], ['billingInvoiceEmail', 'Invoice email']
];

const BAND_LABELS: Record<string, string> = {
  band_1: '1 Member',
  band_5: 'Up to 5 Members',
  band_10: 'Up to 10 Members',
  band_20: 'Up to 20 Members',
  band_21_50: '21–50 Members (Additional-Member band)',
  contact_us_51_plus: '51+ Members (Contact us — PROD-BILL-50)'
};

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
 * DEF-001: Four-section Subscription & Billing UI (Product §§3A.3–3A.6; UX §10.4).
 * Sections: 1. Subscription, 2. Members & Seats, 3. Billing Details, 4. Payment & Invoices.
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
}> = ({ billing, loading, role, isOffline, details = EMPTY_BILLING_DETAILS, onSaveDetails, onCancelSubscription, onManageMembers, onManagePlan }) => {
  const [draft, setDraft] = useState<BillingDetails | null>(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);
  const [cancelling, setCancelling] = useState(false);
  const paid = billing?.subscriptionStatus === 'active' || billing?.subscriptionStatus === 'past_due';
  const fail = (cause: unknown) => setMessage({ tone: 'error', text: cause instanceof Error ? cause.message : 'That did not work. Try again.' });

  if (loading && !billing) {
    return <ContextualState kind="loading" title="Loading subscription status…" message="Fetching authoritative Organisation seat and entitlement state." />;
  }

  const bandLabel = billing ? (BAND_LABELS[billing.band] ?? billing.band) : 'Unavailable';
  const stateLabel =
    billing?.lifecycle === 'restricted'
      ? 'Restricted (Read-only)'
      : billing?.lifecycle === 'pending_deletion'
        ? 'Pending Deletion'
        : billing?.cancelAtPeriodEnd ? 'Cancelled, still active' : paid ? 'Active' : '30-day trial';

  return (
    <div data-testid="org-subscription-billing-panel" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-4)' }}>
      {/* 1. Subscription */}
      <section style={cardStyle} aria-labelledby="billing-sec-subscription">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 'var(--cw-space-3)', flexWrap: 'wrap' }}>
          <div>
            <h2 id="billing-sec-subscription" style={{ margin: 0, fontSize: '15px' }}>Subscription</h2>
            <p style={{ margin: '4px 0 0', color: 'var(--cw-text-secondary)' }}>
              All core Creative Work OS features are included across every active-Member size band.
            </p>
          </div>
          <StatusPill tone={billing?.lifecycle === 'restricted' ? 'warning' : 'success'}>
            {stateLabel}
          </StatusPill>
        </div>
        <div>
          <strong>{paid ? 'Paid until:' : 'Trial ends:'}</strong>{' '}
          {billing?.entitlementVerifiedThrough ? formatDate(billing.entitlementVerifiedThrough) : 'Not available'}
        </div>
        {billing?.cancelAtPeriodEnd ? (
          <SemanticBanner tone="warning" title={`The subscription will not renew.${billing.entitlementVerifiedThrough ? ` Work stays open until ${formatDate(billing.entitlementVerifiedThrough)}, then the Organisation becomes read-only.` : ''}`} />
        ) : null}
        <div style={{ color: 'var(--cw-text-secondary)' }}>
          {billing?.onlinePaymentReady
            ? 'Plan and payment changes open with the payment provider.'
            : 'Online payment is not set up for this installation, so a plan cannot be bought here yet. Nothing is charged.'}
        </div>
        {billing?.onlinePaymentReady && onManagePlan ? (
          <div><Button variant="primary" size="sm" disabled={isOffline} onClick={() => { setMessage(null); onManagePlan().catch(fail); }}>Manage Plan and Payment</Button></div>
        ) : null}
        {role === 'owner' && paid && !billing?.cancelAtPeriodEnd && onCancelSubscription ? (
          <div>
            <Button variant="secondary" size="sm" disabled={isOffline} onClick={() => setCancelling(true)}>Cancel Subscription</Button>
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

      {/* 2. Members & Seats */}
      <section style={cardStyle} aria-labelledby="billing-sec-seats">
        <h2 id="billing-sec-seats" style={{ margin: 0, fontSize: '15px' }}>Members &amp; Seats</h2>
        <div>
          <strong>Active Organisation Members:</strong> {billing?.activeMemberCount ?? '—'}
        </div>
        <div>
          <strong>Pending Invitations (do not consume seats):</strong>{' '}
          {billing?.pendingInvitationsCount ?? 0}
        </div>
        <div>
          <strong>Applicable Pricing Band:</strong> {bandLabel}
        </div>
        {onManageMembers ? <div><Button size="sm" variant="secondary" onClick={onManageMembers}>Manage Members</Button></div> : null}
        <p style={{ margin: 0, fontSize: '12px', color: 'var(--cw-text-secondary)' }}>
          Seats are Organisation-owned and immediately reusable when a Member departs. Downward billed-seat adjustments apply at the next billing cycle (monthly) or renewal (annual).
        </p>
      </section>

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

      {/* 4. Payment & Invoices */}
      <section style={cardStyle} aria-labelledby="billing-sec-invoices">
        <h2 id="billing-sec-invoices" style={{ margin: 0, fontSize: '15px' }}>Payment &amp; Invoices</h2>
        <div><strong>Payment method:</strong> {paid ? 'Kept by the payment provider.' : 'No payment card is needed during the 30-day trial.'}</div>
        <div><strong>Invoices:</strong> No invoices yet.</div>
      </section>

      {/* 5. AI & Search */}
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
      .catch(() => setStatusMsg('Offline — unable to save preferences right now.'));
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
      <h2 style={{ margin: 0, fontSize: '15px' }}>Notification Preferences</h2>
      <p style={{ margin: 0, fontSize: '12px', color: 'var(--cw-text-secondary)' }}>
        In-app and Email delivery channels are configured independently. Mandatory account security, ownership governance, and subscription notices remain active and cannot be disabled.
      </p>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 'var(--cw-space-4)', marginTop: '4px' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
          <strong>In-app Notifications</strong>
          <Checkbox checked={Boolean(inApp.tasks)} onChange={() => toggleInApp('tasks')}>Task assignments &amp; updates</Checkbox>
          <Checkbox checked={Boolean(inApp.mentions)} onChange={() => toggleInApp('mentions')}>Direct mentions &amp; replies</Checkbox>
          <Checkbox checked={Boolean(inApp.schedule)} onChange={() => toggleInApp('schedule')}>Schedule invitations &amp; changes</Checkbox>
          <Checkbox checked={Boolean(inApp.reminders)} onChange={() => toggleInApp('reminders')}>Due Reminders</Checkbox>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
          <strong>Email Notifications</strong>
          <Checkbox checked={Boolean(email.tasks)} onChange={() => toggleEmail('tasks')}>Task assignments &amp; updates</Checkbox>
          <Checkbox checked={Boolean(email.mentions)} onChange={() => toggleEmail('mentions')}>Direct mentions &amp; replies</Checkbox>
          <Checkbox checked={Boolean(email.schedule)} onChange={() => toggleEmail('schedule')}>Schedule invitations &amp; changes</Checkbox>
          <Checkbox checked={Boolean(email.reminders)} onChange={() => toggleEmail('reminders')}>Due Reminders</Checkbox>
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
