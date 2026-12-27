import React, { useCallback, useEffect, useState } from 'react';
import { Input } from 'antd';
import type { CreativeWorkDesktopApi } from '@cwos/desktop-contracts';
import { Button, ConfirmDialog, Dialog, SemanticBanner, TextField, formatDateTime } from '@cwos/ui';
import { webApiClient } from '../api/client';
import { METHOD_NAMES, useReauthentication, type PendingProof, type SignInMethod } from './Reauthentication';

export const settingsCard: React.CSSProperties = {
  border: '1px solid var(--cw-border-subtle)', borderRadius: 'var(--cw-radius-lg)', background: 'var(--cw-bg-surface)',
  padding: 'var(--cw-space-5)', display: 'flex', flexDirection: 'column', gap: '10px', fontSize: '13px', alignItems: 'flex-start'
};
const muted: React.CSSProperties = { color: 'var(--cw-text-secondary)' };
const errorText = (cause: unknown) => (cause instanceof Error ? cause.message : 'That did not work. Try again.');

type Session = Awaited<ReturnType<typeof webApiClient.listActiveSessions>>['sessions'][number];

/** Profile, Account & Security (UX §39.2). Every control here acts on the account and reports what the server did. */
export const AccountSecurity: React.FC<{
  email: string;
  roleLabel: string;
  orgName: string | null;
  isPrimaryOwner: boolean;
  isOffline: boolean;
  methods: SignInMethod[];
  desktop: CreativeWorkDesktopApi | null;
  notice: { tone: 'success' | 'error'; text: string } | null;
  startProviderProof: (proof: PendingProof) => Promise<void>;
  onAccountChanged: () => Promise<void>;
  onLeaveOrg?: () => void;
  onOpenPersonalExport: () => void;
  onOpenOwnership: () => void;
  onOpenConnections?: () => void;
  onAccountDeleted: () => Promise<void>;
}> = (props) => {
  const { email, isOffline, methods, desktop } = props;
  const confirmed = useReauthentication();
  const [sessions, setSessions] = useState<Session[] | null>(null);
  const [allSessions, setAllSessions] = useState(false);
  const [status, setStatus] = useState<{ tone: 'success' | 'error'; text: string } | null>(props.notice);
  const [busy, setBusy] = useState(false);
  const [changingEmail, setChangingEmail] = useState(false);
  const [newEmail, setNewEmail] = useState('');
  const [emailCode, setEmailCode] = useState('');
  const [awaitingCode, setAwaitingCode] = useState<string | null>(null);
  const [passwordFor, setPasswordFor] = useState<'change' | 'add' | null>(null);
  const [password, setPassword] = useState('');
  const [deleting, setDeleting] = useState(false);
  useEffect(() => { if (props.notice) setStatus(props.notice); }, [props.notice]);

  const loadSessions = useCallback(async () => {
    if (isOffline) return;
    try {
      setSessions((await webApiClient.listActiveSessions()).sessions);
    } catch (cause) {
      setStatus({ tone: 'error', text: errorText(cause) });
    }
  }, [isOffline]);
  useEffect(() => { void loadSessions(); }, [loadSessions]);

  const act = async (work: () => Promise<string | null>) => {
    setBusy(true);
    setStatus(null);
    try {
      const text = await work();
      if (text) setStatus({ tone: 'success', text });
    } catch (cause) {
      setStatus({ tone: 'error', text: errorText(cause) });
    } finally {
      setBusy(false);
    }
  };

  const link = (provider: 'google' | 'microsoft' | 'apple') => act(async () => {
    // Confirm the person first. The trip to the new provider comes after it.
    const ready = await confirmed(async () => {
      await webApiClient.requireReauthentication();
      if (!desktop) return true;
      const result = await desktop.proveDesktopIdentity({ provider, purpose: 'link' });
      if (!result.proven) throw new Error(result.message);
      return true;
    });
    if (ready === 'cancelled') return null;
    if (!desktop) {
      await props.startProviderProof({ purpose: 'link', provider, returnTo: 'security' });
      return null;
    }
    await props.onAccountChanged();
    return `${METHOD_NAMES[provider]} sign-in was added.`;
  });

  const submitPassword = () => act(async () => {
    const adding = passwordFor === 'add';
    const result = await confirmed(async () => adding
      ? { ...(await webApiClient.linkSignInMethod({ newPassword: password })), emailed: false }
      : webApiClient.changePassword(password));
    if (result === 'cancelled') return null;
    setPasswordFor(null);
    setPassword('');
    if (adding) {
      await props.onAccountChanged();
      return `You can now also sign in with ${email} and your password.`;
    }
    await loadSessions();
    return result.emailed
      ? `Your password is unchanged. We sent a link to ${email} to set a new one.`
      : 'Your password was changed. Other devices were signed out.';
  });

  const disabled = isOffline || busy;
  const providers = (['google', 'microsoft', 'apple'] as const).filter((p) => !methods.includes(p));
  return (
    <div data-testid="profile-account-security-panel" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-4)' }}>
      {isOffline ? <SemanticBanner tone="advisory" title="You are offline. Account and security changes need a connection." /> : null}
      {status ? <div data-testid="account-security-status"><SemanticBanner tone={status.tone} announce title={status.text} /></div> : null}

      <section style={settingsCard} aria-labelledby="acct-email">
        <h2 id="acct-email" style={{ margin: 0, fontSize: '15px' }}>Email</h2>
        <div><strong>{email}</strong> <span style={muted}>Verified</span></div>
        <div style={muted}>You sign in with this address, and we send account messages to it. Active Members of your Organisation can see it.</div>
        {changingEmail ? (
          <form
            onSubmit={(event) => {
              event.preventDefault();
              if (awaitingCode) {
                void act(async () => {
                  const { canonicalEmail } = await webApiClient.confirmEmailChange(emailCode.trim());
                  setChangingEmail(false); setAwaitingCode(null); setEmailCode(''); setNewEmail('');
                  await props.onAccountChanged();
                  return `Your email is now ${canonicalEmail}.`;
                });
              } else {
                void act(async () => {
                  const result = await confirmed(() => webApiClient.requestEmailChange(newEmail.trim()));
                  if (result === 'cancelled') return null;
                  setAwaitingCode(result.proposedEmail);
                  return null;
                });
              }
            }}
            style={{ display: 'flex', flexDirection: 'column', gap: '10px', width: 'min(100%, 420px)' }}
          >
            {awaitingCode ? (
              <>
                <div role="status">We sent a message to <strong>{awaitingCode}</strong>. Open its link, or enter its code here. Until then your email stays {email}.</div>
                <TextField label="Confirmation code" value={emailCode} onChange={(e) => setEmailCode(e.target.value)} />
              </>
            ) : (
              <TextField label="New email" type="email" required value={newEmail} onChange={(e) => setNewEmail(e.target.value)} />
            )}
            <div style={{ display: 'flex', gap: 'var(--cw-space-2)' }}>
              <Button type="submit" variant="primary" disabled={disabled || !(awaitingCode ? emailCode.trim() : newEmail.trim())}>
                {awaitingCode ? 'Confirm Email' : 'Send Confirmation'}
              </Button>
              <Button variant="secondary" onClick={() => { setChangingEmail(false); setAwaitingCode(null); setNewEmail(''); setEmailCode(''); }}>Cancel</Button>
            </div>
          </form>
        ) : (
          <Button variant="secondary" disabled={disabled} onClick={() => { setStatus(null); setChangingEmail(true); }}>Change Email</Button>
        )}
      </section>

      <section style={settingsCard} aria-labelledby="acct-signin">
        <h2 id="acct-signin" style={{ margin: 0, fontSize: '15px' }}>Password and sign-in</h2>
        <div>You sign in with <strong>{methods.map((m) => METHOD_NAMES[m]).join(', ')}</strong>.</div>
        <div style={muted}>Adding a method does not connect your mail, calendar or storage, and never joins two accounts.</div>
        <div style={{ display: 'flex', gap: 'var(--cw-space-2)', flexWrap: 'wrap' }}>
          <Button variant="secondary" disabled={disabled} onClick={() => { setStatus(null); setPasswordFor(methods.includes('email_password') ? 'change' : 'add'); }}>
            {methods.includes('email_password') ? 'Change Password' : 'Add Email and Password'}
          </Button>
          {providers.map((provider) => (
            <Button key={provider} variant="secondary" disabled={disabled} onClick={() => void link(provider)}>Add {METHOD_NAMES[provider]} Sign-in</Button>
          ))}
        </div>
      </section>

      <section style={settingsCard} aria-labelledby="acct-sessions" data-testid="active-sessions">
        <h2 id="acct-sessions" style={{ margin: 0, fontSize: '15px' }}>Active sessions</h2>
        {sessions === null ? <div style={muted}>{isOffline ? 'Sessions cannot be checked while you are offline.' : 'Loading sessions…'}</div> : (
          <ul style={{ listStyle: 'none', margin: 0, padding: 0, width: '100%', display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-2)' }}>
            {[...sessions].sort((a, b) => Number(b.isCurrent) - Number(a.isCurrent) || Date.parse(b.createdAt) - Date.parse(a.createdAt)).slice(0, allSessions ? undefined : 10).map((session) => (
              <li key={session.sessionId} style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 'var(--cw-space-2)' }}>
                <span>
                  <strong>{session.clientLabel || 'Unknown device'}</strong>{session.isCurrent ? ' (this device)' : ''}
                  <span style={muted}> · Signed in {formatDateTime(session.createdAt)}</span>
                </span>
                {session.isCurrent ? null : (
                  <Button variant="secondary" disabled={disabled} aria-label={`Sign out ${session.clientLabel || 'unknown device'}`} onClick={() => void act(async () => {
                    await webApiClient.revokeSession({ sessionId: session.sessionId });
                    await loadSessions();
                    return `${session.clientLabel || 'That device'} was signed out.`;
                  })}>Sign Out</Button>
                )}
              </li>
            ))}
          </ul>
        )}
        {(sessions?.length ?? 0) > 10 && !allSessions ? <Button variant="ghost" onClick={() => setAllSessions(true)}>Show all {sessions!.length} sessions</Button> : null}
        {(sessions?.length ?? 0) > 1 ? (
          <Button variant="secondary" disabled={disabled} onClick={() => void act(async () => {
            await webApiClient.revokeSession({ revokeAllOtherSessions: true });
            await loadSessions();
            return 'All other devices were signed out.';
          })}>Sign Out All Other Devices</Button>
        ) : null}
      </section>

      <section style={settingsCard} aria-labelledby="acct-services">
        <h2 id="acct-services" style={{ margin: 0, fontSize: '15px' }}>Connected services</h2>
        <div style={muted}>
          {desktop
            ? 'Storage folders you connect belong to this computer and your account. They are separate from how you sign in.'
            : 'Storage folders are connected in the desktop app, on the computer that holds them.'}
        </div>
        {desktop && props.onOpenConnections ? <Button variant="secondary" onClick={props.onOpenConnections}>Open Connections</Button> : null}
      </section>

      <section style={settingsCard} aria-labelledby="acct-export">
        <h2 id="acct-export" style={{ margin: 0, fontSize: '15px' }}>Export my data</h2>
        <div style={muted}>Your profile, preferences, pins, private Boards, reminders and saved AI conversations.</div>
        <Button variant="secondary" disabled={isOffline} onClick={props.onOpenPersonalExport}>Export My Data</Button>
      </section>

      <section style={props.isPrimaryOwner ? settingsCard : { ...settingsCard, borderColor: 'var(--cw-danger-border)' }} aria-labelledby="acct-manage">
        <h2 id="acct-manage" style={{ margin: 0, fontSize: '15px' }}>Account management</h2>
        <div><strong>Role:</strong> {props.roleLabel}</div>
        {props.isPrimaryOwner ? (
          <>
            <div>You are the Primary Owner. Transfer that role before you leave the Organisation or delete your account.</div>
            <Button variant="secondary" onClick={props.onOpenOwnership}>Open Ownership</Button>
          </>
        ) : (
          <div style={{ display: 'flex', gap: 'var(--cw-space-2)', flexWrap: 'wrap' }}>
            {props.orgName && props.onLeaveOrg ? (
              <Button variant="secondary" data-testid="leave-organisation-btn" disabled={disabled} onClick={props.onLeaveOrg}>Leave {props.orgName}</Button>
            ) : null}
            <Button variant="danger" disabled={disabled} onClick={() => { setStatus(null); setDeleting(true); }}>Delete Account</Button>
          </div>
        )}
      </section>

      <Dialog open={passwordFor !== null} title={passwordFor === 'add' ? 'Add Email and Password' : 'Change Password'} onClose={() => { setPasswordFor(null); setPassword(''); }}>
        <form onSubmit={(event) => { event.preventDefault(); void submitPassword(); }} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-3)', fontSize: '13px' }}>
          {status?.tone === 'error' ? <SemanticBanner tone="error" announce title={status.text} /> : null}
          <label htmlFor="cw-new-password">
            New password
            <Input.Password id="cw-new-password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} style={{ marginTop: '4px' }} />
          </label>
          <div style={muted}>Use at least 8 characters.{passwordFor === 'change' ? ' Your other devices will be signed out.' : ''}</div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 'var(--cw-space-2)' }}>
            <Button variant="secondary" onClick={() => { setPasswordFor(null); setPassword(''); }}>Cancel</Button>
            <Button type="submit" variant="primary" disabled={disabled || password.length < 8}>Save</Button>
          </div>
        </form>
      </Dialog>

      <ConfirmDialog
        open={deleting}
        title="Delete your account?"
        consequence="You lose access at once, on every device. Your private Boards, pins, reminders, preferences and AI conversations are deleted. Projects, Notes, Tasks and Meetings stay with the Organisation and keep your name. Files in your storage are not touched. This cannot be undone."
        confirmLabel="Delete Account"
        destructive
        requiredTypedMatch={email}
        onCancel={() => setDeleting(false)}
        onConfirm={() => {
          setDeleting(false);
          void act(async () => {
            const result = await confirmed(() => webApiClient.deletePersonalAccount());
            if (result !== 'cancelled') await props.onAccountDeleted();
            return null;
          });
        }}
      />
    </div>
  );
};
