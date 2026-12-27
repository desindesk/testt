import React, { useCallback, useEffect, useState } from 'react';
import { Select } from 'antd';
import type { ActiveMemberItem } from '@cwos/ui';
import { Button, ConfirmDialog, LearnMore, SemanticBanner, formatDate } from '@cwos/ui';
import { webApiClient, type GovernanceSummary, type MyOwnershipRequest } from '../api/client';
import { settingsCard } from './AccountSecurity';
import { useReauthentication } from './Reauthentication';

const errorText = (cause: unknown) => (cause instanceof Error ? cause.message : 'That did not work. Try again.');
const muted: React.CSSProperties = { color: 'var(--cw-text-secondary)' };

type Pending =
  | { kind: 'add' | 'transfer'; membershipId: string; name: string }
  | { kind: 'demote' | 'remove'; membershipId: string; name: string }
  | { kind: 'step-down' | 'delete' };

/** Organisation Settings, Ownership (Organisation Management in the specification): Owners only (UX §10.5, §10.6). */
export const OrganisationManagement: React.FC<{
  orgId: string;
  orgName: string;
  membershipId: string;
  isPrimaryOwner: boolean;
  isOffline: boolean;
  readOnly: boolean;
  notice: { tone: 'success' | 'error'; text: string } | null;
  onExport: () => void;
  /** The person's role or the Organisation changed, so the app must load its authority again. */
  onAuthorityChanged: () => Promise<void>;
}> = ({ orgId, orgName, membershipId, isPrimaryOwner, isOffline, readOnly, notice, onExport, onAuthorityChanged }) => {
  const confirmed = useReauthentication();
  const [summary, setSummary] = useState<GovernanceSummary | null>(null);
  const [members, setMembers] = useState<ActiveMemberItem[]>([]);
  const [status, setStatus] = useState(notice);
  const [busy, setBusy] = useState(false);
  const [newOwner, setNewOwner] = useState<string | null>(null);
  const [successor, setSuccessor] = useState<string | null>(null);
  const [pending, setPending] = useState<Pending | null>(null);
  useEffect(() => { if (notice) setStatus(notice); }, [notice]);

  const load = useCallback(async () => {
    if (isOffline) return;
    try {
      const [governance, people] = await Promise.all([webApiClient.getGovernance(orgId), webApiClient.listActiveMembers()]);
      setSummary(governance);
      setMembers(people.members);
    } catch (cause) {
      setStatus({ tone: 'error', text: errorText(cause) });
    }
  }, [orgId, isOffline]);
  useEffect(() => { void load(); }, [load]);

  const owners = summary?.owners ?? [];
  const waiting = summary?.pendingRequests ?? [];
  const isOwner = (id: string) => owners.some((owner) => owner.membershipId === id);
  const nameOf = (id: string) => members.find((m) => m.membershipId === id)?.displayName ?? 'this Member';
  const transferPending = waiting.some((request) => request.requestKind === 'transfer_primary_ownership');

  const perform = async (step: Pending) => {
    setPending(null);
    setBusy(true);
    setStatus(null);
    try {
      const run = (path: string, body: Record<string, unknown>) => confirmed(() => webApiClient.governanceAction(orgId, path, body));
      let done: unknown;
      let text = '';
      if (step.kind === 'add') {
        done = await run('owners/invite', { targetMembershipId: step.membershipId, confirm: true });
        text = `${step.name} was asked to become an Owner. Nothing changes until they accept.`;
        setNewOwner(null);
      } else if (step.kind === 'transfer') {
        done = await run('primary-owner/initiate-transfer', { targetMembershipId: step.membershipId, consequencesReviewed: true });
        text = `${step.name} was asked to become Primary Owner. You stay Primary Owner until they accept.`;
        setSuccessor(null);
      } else if (step.kind === 'demote' || step.kind === 'remove') {
        done = await run('owners/manage', { targetMembershipId: step.membershipId, action: step.kind === 'demote' ? 'demote_to_member' : 'remove_from_org', confirm: true });
        text = step.kind === 'demote' ? `${step.name} is now a Member.` : `${step.name} was removed from ${orgName}.`;
      } else if (step.kind === 'step-down') {
        done = await run('owners/step-down', { confirm: true });
      } else {
        done = await confirmed(() => webApiClient.deleteOrganisation(orgId, orgName));
      }
      if (done === 'cancelled') return;
      if (step.kind === 'step-down' || step.kind === 'delete') return void (await onAuthorityChanged());
      setStatus({ tone: 'success', text });
      await load();
    } catch (cause) {
      setStatus({ tone: 'error', text: errorText(cause) });
    } finally {
      setBusy(false);
    }
  };

  const disabled = isOffline || busy || readOnly;
  const choose = (value: string | null, onChange: (id: string) => void, label: string, exclude: (id: string) => boolean) => (
    <Select
      showSearch
      optionFilterProp="label"
      aria-label={label}
      placeholder="Choose a Member"
      style={{ flex: '0 1 340px', minWidth: 0 }}
      disabled={disabled}
      value={value ?? undefined}
      onChange={onChange}
      options={members.filter((m) => !exclude(m.membershipId)).map((m) => ({ value: m.membershipId, label: `${m.displayName} (${m.canonicalEmail})` }))}
    />
  );

  return (
    <div data-testid="org-management-panel" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-4)' }}>
      {isOffline ? <SemanticBanner tone="advisory" title="You are offline. Ownership changes need a connection." /> : null}
      {status ? <div data-testid="org-management-status"><SemanticBanner tone={status.tone} announce title={status.text} /></div> : null}

      <section style={settingsCard} aria-labelledby="own-list">
        <h2 id="own-list" style={{ margin: 0, fontSize: '15px' }}>Owners</h2>
        <p style={{ ...muted, margin: 0 }}>An Owner can do everything an Admin can, and also add other Owners. The person you choose has to accept.</p>
        <ul style={{ listStyle: 'none', margin: 0, padding: 0, width: '100%', display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-2)' }}>
          {owners.map((owner) => (
            <li key={owner.membershipId} style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 'var(--cw-space-2)' }}>
              <span><strong>{owner.displayName}</strong><span style={muted}> · {owner.canonicalEmail} · {owner.isPrimaryOwner ? 'Primary Owner' : 'Owner'}</span></span>
              {isPrimaryOwner && !owner.isPrimaryOwner ? (
                <span style={{ display: 'flex', gap: 'var(--cw-space-2)' }}>
                  <Button variant="secondary" disabled={disabled} aria-label={`Make ${owner.displayName} a Member`} onClick={() => setPending({ kind: 'demote', membershipId: owner.membershipId, name: owner.displayName })}>Make Member</Button>
                  <Button variant="secondary" disabled={disabled} aria-label={`Remove ${owner.displayName} from Organisation`} onClick={() => setPending({ kind: 'remove', membershipId: owner.membershipId, name: owner.displayName })}>Remove</Button>
                </span>
              ) : null}
            </li>
          ))}
        </ul>
        {waiting.map((request) => (
          <div key={request.id} role="note" style={muted}>
            Waiting for {request.targetDisplayName} to accept {request.requestKind === 'add_owner' ? 'the Owner role' : 'Primary Ownership'}, until {formatDate(request.expiresAt)}.
          </div>
        ))}
        <div style={{ display: 'flex', flexWrap: 'wrap', width: '100%', gap: 'var(--cw-space-2)' }}>
          {choose(newOwner, setNewOwner, 'New Owner', isOwner)}
          <Button variant="secondary" disabled={disabled || !newOwner} onClick={() => setPending({ kind: 'add', membershipId: newOwner!, name: nameOf(newOwner!) })}>Add Owner</Button>
        </div>
        {!isPrimaryOwner ? (
          <>
            <div style={muted}>Is the Primary Owner not there any more? Nobody inside the app can take over their place. <LearnMore topic="primary_owner_gone" about="a Primary Owner who is not there" /></div>
            <div><Button variant="secondary" disabled={disabled} onClick={() => setPending({ kind: 'step-down' })}>Step Down as Owner</Button></div>
          </>
        ) : null}
      </section>

      {isPrimaryOwner ? (
        <section style={settingsCard} aria-labelledby="own-transfer">
          <h2 id="own-transfer" style={{ margin: 0, fontSize: '15px' }}>Transfer Primary Ownership</h2>
          <div style={muted}>There is always exactly one Primary Owner. Only they can remove other Owners or delete the Organisation. After a transfer you stay an Owner.</div>
          <div style={{ display: 'flex', flexWrap: 'wrap', width: '100%', gap: 'var(--cw-space-2)' }}>
            {choose(successor, setSuccessor, 'New Primary Owner', (id) => id === membershipId)}
            <Button variant="secondary" disabled={disabled || !successor || transferPending} onClick={() => setPending({ kind: 'transfer', membershipId: successor!, name: nameOf(successor!) })}>Transfer</Button>
          </div>
        </section>
      ) : null}

      {isPrimaryOwner ? (
        <section style={{ ...settingsCard, borderColor: 'var(--cw-danger-border)' }} aria-labelledby="own-delete">
          <h2 id="own-delete" style={{ margin: 0, fontSize: '15px', color: 'var(--cw-danger-text)' }}>Delete Organisation</h2>
          <div>
            Everyone loses access to {orgName} at once. For 30 days only you can bring it back or export its data. After that, its Creative Work OS data is deleted for good. Files in your own storage are never deleted. Cancelling a subscription is a different action.
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--cw-space-2)' }}>
            <Button variant="secondary" disabled={isOffline} onClick={onExport}>Export Organisation Data First</Button>
            <Button variant="danger" disabled={isOffline || busy} onClick={() => setPending({ kind: 'delete' })}>Delete Organisation</Button>
          </div>
        </section>
      ) : null}

      {pending ? <ConfirmDialog open {...describe(pending, orgName)} onCancel={() => setPending(null)} onConfirm={() => void perform(pending)} /> : null}
    </div>
  );
};

function describe(step: Pending, orgName: string) {
  switch (step.kind) {
    case 'add': return { title: `Ask ${step.name} to become an Owner?`, consequence: 'An Owner has Full Access to every Project and can cancel the subscription. All Owners are told. It takes effect when they accept.', confirmLabel: 'Send Request' };
    case 'transfer': return { title: `Transfer Primary Ownership to ${step.name}?`, consequence: 'Once they accept, only they can remove Owners, transfer Primary Ownership or delete the Organisation. You stay an Owner.', confirmLabel: 'Send Request' };
    case 'demote': return { title: `Make ${step.name} a Member?`, consequence: 'They lose Owner access at once and keep only Projects shared with them separately. All Owners are told. They do not have to agree.', confirmLabel: 'Make Member', destructive: true };
    case 'remove': return { title: `Remove ${step.name} from ${orgName}?`, consequence: 'They lose all access at once. Their work stays. Unfinished Tasks assigned only to them become Unassigned. All Owners are told.', confirmLabel: 'Remove', destructive: true };
    case 'step-down': return { title: 'Step down as Owner?', consequence: 'You become a Member and keep only Projects shared with you separately. Another Owner must ask you before you can be an Owner again.', confirmLabel: 'Step Down', destructive: true };
    case 'delete': return { title: `Delete ${orgName}?`, consequence: 'Work stops for everyone at once, and all Owners are told. You can recover the Organisation for 30 days.', confirmLabel: 'Delete Organisation', destructive: true, requiredTypedMatch: orgName };
  }
}

/** A request waiting for this person to become an Owner or the Primary Owner. */
export const OwnershipRequests: React.FC<{ orgId: string; orgName: string; isOffline: boolean; onAccepted: () => Promise<void> }> = ({ orgId, orgName, isOffline, onAccepted }) => {
  const confirmed = useReauthentication();
  const [requests, setRequests] = useState<MyOwnershipRequest[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (isOffline) return;
    let active = true;
    webApiClient.listMyOwnershipRequests(orgId).then((r) => { if (active) setRequests(r.requests); }, () => undefined);
    return () => { active = false; };
  }, [orgId, isOffline]);
  if (requests.length === 0) return null;
  return (
    <section style={settingsCard} aria-label="Ownership requests" data-testid="ownership-requests">
      {error ? <SemanticBanner tone="error" announce title={error} /> : null}
      {requests.map((request) => (
        <div key={request.id} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-2)', alignItems: 'flex-start' }}>
          <strong>{request.initiatedByName} asks you to become {request.requestKind === 'add_owner' ? 'an Owner' : 'the Primary Owner'} of {orgName}</strong>
          <span>{request.requestKind === 'add_owner'
            ? 'You would have Full Access to every Project and could cancel the subscription.'
            : 'You alone could then remove Owners, transfer Primary Ownership or delete the Organisation.'} The request ends on {formatDate(request.expiresAt)}. If you do nothing, nothing changes.</span>
          <Button variant="primary" disabled={isOffline || busy} onClick={() => {
            setBusy(true);
            setError(null);
            void confirmed(() => webApiClient.governanceAction(orgId, `requests/${request.id}/accept`, { accept: true }))
              .then(async (result) => {
                if (result === 'cancelled') return;
                setRequests((all) => all.filter((r) => r.id !== request.id));
                await onAccepted();
              })
              .catch((cause: unknown) => setError(errorText(cause)))
              .finally(() => setBusy(false));
          }}>Accept</Button>
        </div>
      ))}
    </section>
  );
};

/** Shown to the Primary Owner while the Organisation waits to be deleted. Everything else stays closed. */
export const PendingDeletion: React.FC<{
  orgId: string; orgName: string; onRecovered: () => Promise<void>; onExport: () => void; onSignOut: () => void;
}> = ({ orgId, orgName, onRecovered, onExport, onSignOut }) => {
  const [deadline, setDeadline] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    webApiClient.getOrgSettings(orgId).then(
      (settings) => setDeadline((settings as { lifecycle?: { deletionRecoveryDeadline?: string | null } }).lifecycle?.deletionRecoveryDeadline ?? null),
      () => undefined);
  }, [orgId]);
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-4)' }} data-testid="org-pending-deletion-recovery">
      <h1 style={{ margin: 0, fontSize: '20px', fontWeight: 600 }}>{orgName} is waiting to be deleted</h1>
      <p style={{ margin: 0, fontSize: '13px', color: 'var(--cw-text-secondary)' }}>
        Nobody can open it now. You can recover it{deadline ? <> until <strong>{formatDate(deadline)}</strong></> : ' for 30 days after you deleted it'}. After that, its Creative Work OS data is deleted for good. Files in your own storage are not touched.
      </p>
      {error ? <SemanticBanner tone="error" announce title={error} /> : null}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--cw-space-2)' }}>
        <Button variant="primary" disabled={busy} onClick={() => {
          setBusy(true);
          setError(null);
          webApiClient.recoverOrganisation(orgId).then(onRecovered).catch((cause: unknown) => setError(errorText(cause))).finally(() => setBusy(false));
        }}>Recover Organisation</Button>
        <Button variant="secondary" onClick={onExport}>Export Organisation Data</Button>
        <Button variant="secondary" onClick={onSignOut}>Sign out</Button>
      </div>
    </div>
  );
};
