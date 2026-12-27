import React, { useCallback, useEffect, useState } from 'react';
import { OrgSubscriptionBillingPanel, SemanticBanner, type BillingDetails, type BillingStatusViewModel } from '@cwos/ui';
import { webApiClient } from '../api/client';
import { useReauthentication } from './Reauthentication';

/** Organisation Settings, Subscription & Billing (UX §10.4). */
export const BillingSettings: React.FC<{
  orgId: string;
  role: 'owner' | 'admin' | 'member';
  isOffline: boolean;
  isDesktop: boolean;
  notice: { tone: 'success' | 'error'; text: string } | null;
  onStatus: (status: BillingStatusViewModel) => void;
  onManageMembers: () => void;
}> = ({ orgId, role, isOffline, isDesktop, notice, onStatus, onManageMembers }) => {
  const confirmed = useReauthentication();
  const [status, setStatus] = useState<BillingStatusViewModel | null>(null);
  const [details, setDetails] = useState<BillingDetails>();
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (isOffline) return;
    try {
      const [billing, settings] = await Promise.all([webApiClient.getBillingStatus(), webApiClient.getOrgSettings(orgId)]);
      const saved = (settings as { billing: BillingDetails }).billing;
      setStatus(billing);
      onStatus(billing);
      setDetails({ billingName: saved.billingName, billingAddress: saved.billingAddress, billingTaxId: saved.billingTaxId, billingInvoiceEmail: saved.billingInvoiceEmail });
      setError(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Billing could not be loaded.');
    }
  }, [orgId, isOffline, onStatus]);
  useEffect(() => { void load(); }, [load]);
  // Payment happens on another page. Whoever comes back sees what is true now.
  useEffect(() => {
    const again = () => { if (document.visibilityState === 'visible') void load(); };
    window.addEventListener('focus', again);
    return () => window.removeEventListener('focus', again);
  }, [load]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-4)' }}>
      {notice ? <SemanticBanner tone={notice.tone} announce title={notice.text} /> : null}
      {error ? <SemanticBanner tone="error" announce title={error} /> : null}
      {isOffline ? <SemanticBanner tone="advisory" title="You are offline. Billing needs a connection." /> : null}
      <OrgSubscriptionBillingPanel
        billing={status}
        loading={!error && !isOffline}
        role={role}
        isOffline={isOffline}
        details={details}
        onManageMembers={onManageMembers}
        onSaveDetails={details ? async (next) => {
          await webApiClient.updateOrgBillingDetails(orgId, { ...next });
          setDetails(next);
        } : undefined}
        onManagePlan={async () => {
          const { url } = await webApiClient.openBillingPortal();
          if (isDesktop) window.open(url, '_blank', 'noopener');
          else window.location.assign(url);
        }}
        onSubscribe={async (interval) => {
          const { url } = await webApiClient.startSubscription(interval);
          if (isDesktop) window.open(url, '_blank', 'noopener');
          else window.location.assign(url);
        }}
        onKeepSubscription={async () => { await webApiClient.keepOrgSubscription(orgId); await load(); }}
        onCancelSubscription={async () => {
          if ((await confirmed(() => webApiClient.cancelOrgSubscription(orgId))) === 'cancelled') return false;
          await load();
          return true;
        }}
      />
    </div>
  );
};
