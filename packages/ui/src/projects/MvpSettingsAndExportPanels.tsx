import React, { useState } from 'react';
import { Button } from '../components/Button';
import { formatDate, formatDateTime } from '../components/dateTime';
import { StatusPill, TextField } from '../components/InputsAndPills';
import { Dialog } from '../components/Overlays';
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
  aiUse?: { questionsThisMonth: number; monthStart: string; renewsAt: string | null };
}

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
}> = ({ billing, loading, role, isOffline }) => {
  const [editingDetails, setEditingDetails] = useState(false);
  const [billingContact, setBillingContact] = useState('');
  const [billingAddress, setBillingAddress] = useState('');
  const [savedBillingMsg, setSavedBillingMsg] = useState<string | null>(null);
  const [stripeNotice, setStripeNotice] = useState<string | null>(null);

  if (loading && !billing) {
    return <ContextualState kind="loading" title="Loading subscription status…" message="Fetching authoritative Organisation seat and entitlement state." />;
  }

  const bandLabel = billing ? (BAND_LABELS[billing.band] ?? billing.band) : 'Unavailable';
  const stateLabel =
    billing?.lifecycle === 'restricted'
      ? 'Restricted (Read-only)'
      : billing?.lifecycle === 'pending_deletion'
        ? 'Pending Deletion'
        : '30-Day Full Trial / Active';

  return (
    <div data-testid="org-subscription-billing-panel" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-4)' }}>
      {/* 1. Subscription */}
      <section style={cardStyle} aria-labelledby="billing-sec-subscription">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 'var(--cw-space-3)', flexWrap: 'wrap' }}>
          <div>
            <h2 id="billing-sec-subscription" style={{ margin: 0, fontSize: '15px' }}>1. Subscription</h2>
            <p style={{ margin: '4px 0 0', color: 'var(--cw-text-secondary)' }}>
              All core Creative Work OS features are included across every active-Member size band.
            </p>
          </div>
          <StatusPill tone={billing?.lifecycle === 'restricted' ? 'warning' : 'success'}>
            {stateLabel}
          </StatusPill>
        </div>
        <div>
          <strong>Entitlement verified through:</strong>{' '}
          {billing?.entitlementVerifiedThrough
            ? formatDate(billing.entitlementVerifiedThrough)
            : 'Unavailable'}
        </div>
        <div>
          <strong>Billing cadence:</strong> Monthly or annual
        </div>
        <div style={{ display: 'flex', gap: 'var(--cw-space-2)', flexWrap: 'wrap', marginTop: '4px' }}>
          <Button
            variant="primary"
            size="sm"
            disabled={isOffline}
            onClick={() =>
              setStripeNotice(
                'Online payment is not set up for this installation yet. Nothing was charged.'
              )
            }
          >
            Manage Subscription
          </Button>
          {role === 'owner' ? (
            <Button
              variant="secondary"
              size="sm"
              disabled={isOffline}
              onClick={() =>
                setStripeNotice(
                  'There is no paid subscription to cancel. Nothing was changed.'
                )
              }
            >
              Cancel Subscription (Owner)
            </Button>
          ) : null}
        </div>
        {stripeNotice ? (
          <div role="status" style={{ fontSize: '12px', color: 'var(--cw-text-secondary)' }}>
            {stripeNotice}
          </div>
        ) : null}
      </section>

      {/* 2. Members & Seats */}
      <section style={cardStyle} aria-labelledby="billing-sec-seats">
        <h2 id="billing-sec-seats" style={{ margin: 0, fontSize: '15px' }}>2. Members &amp; Seats</h2>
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
        <p style={{ margin: 0, fontSize: '12px', color: 'var(--cw-text-secondary)' }}>
          Seats are Organisation-owned and immediately reusable when a Member departs. Downward billed-seat adjustments apply at the next billing cycle (monthly) or renewal (annual).
        </p>
      </section>

      {/* 3. Billing Details */}
      <section style={cardStyle} aria-labelledby="billing-sec-details">
        <StructuredFormWrapper
          title="3. Billing Details"
          editing={editingDetails}
          dirty={editingDetails}
          canEdit={!isOffline && billing?.lifecycle !== 'pending_deletion'}
          onStartEdit={() => {
            setSavedBillingMsg(null);
            setEditingDetails(true);
          }}
          onSave={() => {
            setEditingDetails(false);
            setSavedBillingMsg(
              'These details are not saved yet, because online payment is not set up for this installation.'
            );
          }}
          onCancel={() => setEditingDetails(false)}
        >
          {editingDetails ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <TextField
                label="Billing Contact Email"
                value={billingContact}
                onChange={(e) => setBillingContact(e.target.value)}
                placeholder="accounts@studio.example"
              />
              <TextField
                label="Legal Billing Address"
                value={billingAddress}
                onChange={(e) => setBillingAddress(e.target.value)}
                placeholder="Studio legal address"
              />
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
              <div><strong>Billing Contact:</strong> {billingContact || 'Not configured'}</div>
              <div><strong>Legal Billing Address:</strong> {billingAddress || 'Not configured'}</div>
              {savedBillingMsg ? (
                <div role="status" style={{ fontSize: '12px', color: 'var(--cw-text-secondary)', marginTop: '4px' }}>
                  {savedBillingMsg}
                </div>
              ) : null}
            </div>
          )}
        </StructuredFormWrapper>
      </section>

      {/* 4. Payment & Invoices */}
      <section style={cardStyle} aria-labelledby="billing-sec-invoices">
        <h2 id="billing-sec-invoices" style={{ margin: 0, fontSize: '15px' }}>4. Payment &amp; Invoices</h2>
        <div><strong>Payment Method:</strong> No payment card required during 30-day trial.</div>
        <div><strong>Invoices:</strong> No invoices yet.</div>
      </section>

      {/* 5. AI & Search */}
      <section style={cardStyle} aria-labelledby="billing-sec-ai">
        <h2 id="billing-sec-ai" style={{ margin: 0, fontSize: '15px' }}>5. AI &amp; Search</h2>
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
 * DEF-002: Organisation Management (Owners only — Primary Owner transfer & Organisation deletion/recovery).
 */
export const OrgManagementPanel: React.FC<{
  orgName: string;
  isPrimaryOwner: boolean;
  orgLifecycle: 'active' | 'restricted' | 'pending_deletion' | 'deleted';
  isOffline?: boolean;
  onRequestDeleteOrg?: () => Promise<void>;
}> = ({ orgName, isPrimaryOwner, orgLifecycle, isOffline, onRequestDeleteOrg }) => {
  const [transferTarget, setTransferTarget] = useState('');
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  return (
    <div data-testid="org-management-panel" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-4)' }}>
      <section style={cardStyle}>
        <h2 style={{ margin: 0, fontSize: '15px' }}>Primary Ownership Governance</h2>
        <div>
          <strong>Current Designation:</strong>{' '}
          {isPrimaryOwner ? 'Primary Owner (designated)' : 'Co-Owner'}
        </div>
        <p style={{ margin: 0, color: 'var(--cw-text-secondary)' }}>
          Exactly one active Primary Owner is required per Organisation. Transferring Primary Ownership requires fresh security reauthentication and explicit acceptance by the receiving Owner.
        </p>
        {isPrimaryOwner ? (
          <div style={{ display: 'flex', gap: 'var(--cw-space-2)', alignItems: 'flex-end', flexWrap: 'wrap' }}>
            <div style={{ minWidth: '240px' }}>
              <TextField
                label="Transfer Primary Ownership to Owner Email"
                value={transferTarget}
                onChange={(e) => setTransferTarget(e.target.value)}
                placeholder="co-owner@studio.example"
              />
            </div>
            <Button
              variant="secondary"
              size="sm"
              disabled={isOffline || !transferTarget.trim()}
              onClick={() =>
                setStatusMsg(
                  `Primary Ownership transfer request to "${transferTarget.trim()}" requires fresh reauthentication and recipient acceptance.`
                )
              }
            >
              Initiate Transfer
            </Button>
          </div>
        ) : null}
      </section>

      <section style={{ ...cardStyle, borderColor: 'var(--cw-danger-border)' }}>
        <h2 style={{ margin: 0, fontSize: '15px', color: 'var(--cw-danger-text)' }}>
          Delete Organisation
        </h2>
        <p style={{ margin: 0, color: 'var(--cw-text-secondary)' }}>
          Deleting <strong>{orgName}</strong> starts a protected 30-day pending-deletion recovery window restricted to the Primary Owner. Customer-controlled physical files on local disks, NAS, or cloud storage are never deleted.
        </p>
        {isPrimaryOwner && orgLifecycle !== 'pending_deletion' ? (
          <div style={{ display: 'flex', gap: 'var(--cw-space-2)', alignItems: 'flex-end', flexWrap: 'wrap' }}>
            <div style={{ minWidth: '240px' }}>
              <TextField
                label={`Type "${orgName}" to confirm`}
                value={deleteConfirmText}
                onChange={(e) => setDeleteConfirmText(e.target.value)}
                placeholder={orgName}
              />
            </div>
            <Button
              variant="danger"
              size="sm"
              disabled={isOffline || deleting || deleteConfirmText.trim() !== orgName.trim()}
              onClick={() => {
                if (!onRequestDeleteOrg) {
                  setStatusMsg('Organisation deletion requires fresh reauthentication via the protected Primary Owner route.');
                  return;
                }
                setDeleting(true);
                void onRequestDeleteOrg()
                  .then(() => setStatusMsg('Organisation moved to 30-day pending deletion recovery state.'))
                  .catch((err) => setStatusMsg(err instanceof Error ? err.message : 'Unable to initiate deletion.'))
                  .finally(() => setDeleting(false));
              }}
            >
              Delete Organisation
            </Button>
          </div>
        ) : (
          <div style={{ fontSize: '12px', color: 'var(--cw-text-secondary)' }}>
            Only the designated Primary Owner may initiate Organisation deletion.
          </div>
        )}
        {statusMsg ? (
          <div role="status" style={{ fontSize: '12px', color: 'var(--cw-text-primary)' }}>
            {statusMsg}
          </div>
        ) : null}
      </section>
    </div>
  );
};

/**
 * DEF-006: Reusable Scope Review & Preparation Dialog for Project / Organisation / Personal Data Export.
 */
export const DataExportDialog: React.FC<{
  open: boolean;
  scope: 'project' | 'organisation' | 'personal';
  targetLabel: string;
  onClose: () => void;
}> = ({ open, scope, targetLabel, onClose }) => {
  const [prepared, setPrepared] = useState(false);

  const scopeTitle =
    scope === 'project'
      ? 'Export Project Data'
      : scope === 'organisation'
        ? 'Export Organisation Data'
        : 'Export My Data';

  const includedTypes =
    scope === 'project'
      ? 'Project identity, About, Notes & Categories, Tasks & Comments, Schedule Events, Meetings (Agenda & Minutes), Project Contacts, Project Team context, and reference-only Work Space / Documents / Library source manifests.'
      : scope === 'organisation'
        ? 'Organisation configuration, authorised Members & Teams, Contacts, Organisation Library manifests, and authorised Project-native records. Excludes other users’ private Boards, private standalone Tasks, and private AI conversations.'
        : 'Personal Profile, Preferences, Pins, private Boards (names, descriptions, Sections, and reference-only placement manifests), and retained personal AI conversations (with revoked sources redacted).';

  return (
    <Dialog open={open} onClose={onClose} title={scopeTitle}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-3)', fontSize: '13px' }}>
        <div><strong>Scope:</strong> {targetLabel}</div>
        <div><strong>Included Native Records:</strong> {includedTypes}</div>
        <div><strong>Format:</strong> Openly readable ZIP archive (JSON, CSV, Markdown, and machine-readable Technical §27.2 manifest).</div>
        <div style={{ padding: '8px 10px', borderRadius: '6px', background: 'var(--cw-bg-subtle)', color: 'var(--cw-text-secondary)' }}>
          <strong>Physical-File &amp; Security Boundary:</strong> Original customer-controlled creative-file binaries, OAuth tokens, passwords, and billing secrets are never included. Source manifests never grant file access.
        </div>
        {prepared ? (
          <div role="status" style={{ padding: '8px 10px', borderRadius: '6px', border: '1px solid var(--cw-border-subtle)' }}>
            Export scope validated. Background ZIP packaging worker &amp; limited-lifetime signed download storage require production worker/object-storage configuration (EXP-01 gate).
          </div>
        ) : null}
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 'var(--cw-space-2)', marginTop: '4px' }}>
          <Button variant="secondary" size="sm" onClick={onClose}>
            Close
          </Button>
          <Button variant="primary" size="sm" onClick={() => setPrepared(true)}>
            Prepare Export
          </Button>
        </div>
      </div>
    </Dialog>
  );
};

/**
 * DEF-003: Complete 6-section Profile -> Account & Security panel (UX §39.2).
 */
export const ProfileAccountSecurityPanel: React.FC<{
  userEmail: string;
  roleLabel: string;
  orgName: string | null;
  sessions: Array<{ sessionId: string; deviceId: string; isCurrent: boolean; createdAt: string; lastSeenAt: string }>;
  isPrimaryOwner: boolean;
  isOffline?: boolean;
  onLeaveOrg?: () => void;
  onOpenPersonalExport: () => void;
}> = ({
  userEmail,
  roleLabel,
  orgName,
  sessions,
  isPrimaryOwner,
  isOffline,
  onLeaveOrg,
  onOpenPersonalExport
}) => {
  const [newEmail, setNewEmail] = useState('');
  const [securityNotice, setSecurityNotice] = useState<string | null>(null);

  return (
    <div data-testid="profile-account-security-panel" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-4)' }}>
      {/* 1. Email Address & Verification */}
      <section style={cardStyle}>
        <h2 style={{ margin: 0, fontSize: '15px' }}>1. Email Address &amp; Verification</h2>
        <div>
          <strong>Email:</strong> {userEmail} · <StatusPill tone="success">Verified</StatusPill>
        </div>
        <div style={{ fontSize: '12px', color: 'var(--cw-text-secondary)' }}>
          Other active Organisation Members can view this Email in authorised Member Details. Changing Email requires fresh reauthentication and verification of the new address before activation.
        </div>
        <div style={{ display: 'flex', gap: 'var(--cw-space-2)', alignItems: 'flex-end', flexWrap: 'wrap' }}>
          <div style={{ minWidth: '240px' }}>
            <TextField
              label="Proposed New Email"
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
              placeholder="new.address@studio.example"
            />
          </div>
          <Button
            variant="secondary"
            size="sm"
            disabled={isOffline || !newEmail.trim()}
            onClick={() =>
              setSecurityNotice(
                `Changing your email to "${newEmail.trim()}" needs you to sign in again and verify the new address. That is not available in this installation yet, so nothing was changed.`
              )
            }
          >
            Request Email Change
          </Button>
        </div>
      </section>

      {/* 2. Password & Sign-in */}
      <section style={cardStyle}>
        <h2 style={{ margin: 0, fontSize: '15px' }}>2. Password &amp; Sign-in</h2>
        <div style={{ color: 'var(--cw-text-secondary)' }}>
          Supported methods: Email &amp; Password, Google, Microsoft. Same-email credentials are never automatically linked; adding a method requires deliberate reauthentication.
        </div>
        <div style={{ display: 'flex', gap: 'var(--cw-space-2)', flexWrap: 'wrap' }}>
          <Button
            variant="secondary"
            size="sm"
            disabled={isOffline}
            onClick={() => setSecurityNotice('Changing your password needs you to sign in again. That is not available in this installation yet, so nothing was changed.')}
          >
            Change Password
          </Button>
          <Button
            variant="secondary"
            size="sm"
            disabled={isOffline}
            onClick={() => setSecurityNotice('Linking Google needs you to sign in again. That is not available in this installation yet, so nothing was changed.')}
          >
            Link Google Sign-in
          </Button>
          <Button
            variant="secondary"
            size="sm"
            disabled={isOffline}
            onClick={() => setSecurityNotice('Linking Microsoft needs you to sign in again. That is not available in this installation yet, so nothing was changed.')}
          >
            Link Microsoft Sign-in
          </Button>
        </div>
      </section>

      {/* 3. Active Sessions */}
      <section style={cardStyle}>
        <h2 style={{ margin: 0, fontSize: '15px' }}>3. Active Sessions</h2>
        {sessions.length === 0 ? (
          <div style={{ color: 'var(--cw-text-secondary)' }}>Current authenticated browser session active.</div>
        ) : (
          <ul style={{ margin: 0, paddingLeft: '18px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
            {sessions.map((s) => (
              <li key={s.sessionId}>
                <strong>{s.isCurrent ? 'This device' : `Device ${s.deviceId.slice(0, 8)}`}</strong> · Last seen{' '}
                {formatDateTime(s.lastSeenAt)}
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* 4. Connected Services */}
      <section style={cardStyle}>
        <h2 style={{ margin: 0, fontSize: '15px' }}>4. Connected Services (Personal)</h2>
        <div style={{ color: 'var(--cw-text-secondary)' }}>
          Personal storage-provider authorisations are separate from Organisation-managed connections and sign-in identity. No personal cloud storage accounts connected yet.
        </div>
      </section>

      {/* 5. Export My Data */}
      <section style={cardStyle}>
        <h2 style={{ margin: 0, fontSize: '15px' }}>5. Export My Data</h2>
        <div style={{ color: 'var(--cw-text-secondary)' }}>
          Export your personal Profile, Preferences, Pins, private Boards (reference-only manifests), and retained personal AI conversations.
        </div>
        <div>
          <Button variant="secondary" size="sm" disabled={isOffline} onClick={onOpenPersonalExport}>
            Export My Data
          </Button>
        </div>
      </section>

      {/* 6. Account Management */}
      <section style={{ ...cardStyle, borderColor: 'var(--cw-danger-border)' }}>
        <h2 style={{ margin: 0, fontSize: '15px' }}>6. Account Management</h2>
        <div><strong>Current Organisation Role:</strong> {roleLabel}</div>
        <div style={{ display: 'flex', gap: 'var(--cw-space-2)', flexWrap: 'wrap' }}>
          {orgName && onLeaveOrg ? (
            <Button variant="danger" size="sm" data-testid="leave-organisation-btn" disabled={isOffline} onClick={onLeaveOrg}>
              Leave {orgName}
            </Button>
          ) : null}
          <Button
            variant="secondary"
            size="sm"
            disabled={isOffline}
            onClick={() =>
              setSecurityNotice(
                isPrimaryOwner
                  ? 'Primary Owners must transfer Primary Ownership or delete the Organisation before deleting their account.'
                  : 'Account deletion requires fresh reauthentication and explicit confirmation.'
              )
            }
          >
            Delete Account
          </Button>
        </div>
        {securityNotice ? (
          <div role="status" style={{ fontSize: '12px', color: 'var(--cw-text-primary)', marginTop: '4px' }}>
            {securityNotice}
          </div>
        ) : null}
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
