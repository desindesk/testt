import React, { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';
import { Input } from 'antd';
import { Button, Dialog, SemanticBanner } from '@cwos/ui';
import type { CreativeWorkDesktopApi } from '@cwos/desktop-contracts';
import { ApiClientError, webApiClient } from '../api/client';

export type SignInMethod = 'email_password' | 'google' | 'microsoft' | 'apple';
export const METHOD_NAMES: Record<SignInMethod, string> = { email_password: 'Email and password', google: 'Google', microsoft: 'Microsoft', apple: 'Apple' };

/** What a browser trip to the provider was for, kept until the provider sends the person back. */
export interface PendingProof {
  purpose: 'reauthenticate' | 'link';
  provider: 'google' | 'microsoft' | 'apple';
  returnTo: 'security' | 'management' | 'billing';
}

/** Runs an action. When the server asks for a fresh confirmation, asks the person and then runs it once more. */
type RunConfirmed = <T>(action: () => Promise<T>) => Promise<T | 'cancelled'>;
const ReauthenticationContext = createContext<RunConfirmed>(async (action) => action());
export const useReauthentication = () => useContext(ReauthenticationContext);

export const ReauthenticationProvider: React.FC<{
  methods: SignInMethod[];
  desktop: CreativeWorkDesktopApi | null;
  returnTo: PendingProof['returnTo'];
  /** Leaves the page for the provider. */
  startProviderProof: (proof: PendingProof) => Promise<void>;
  children: React.ReactNode;
}> = ({ methods, desktop, returnTo, startProviderProof, children }) => {
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const settle = useRef<((confirmed: boolean) => void) | null>(null);

  const finish = (confirmed: boolean) => {
    setOpen(false);
    setPassword('');
    setError(null);
    setBusy(false);
    settle.current?.(confirmed);
    settle.current = null;
  };

  const run = useCallback(async <T,>(action: () => Promise<T>): Promise<T | 'cancelled'> => {
    try {
      return await action();
    } catch (cause) {
      if (!(cause instanceof ApiClientError) || cause.code !== 'REAUTH_REQUIRED') throw cause;
    }
    const confirmed = await new Promise<boolean>((resolve) => { settle.current = resolve; setOpen(true); });
    return confirmed ? action() : 'cancelled';
  }, []);
  const value = useMemo(() => run, [run]);

  const attempt = async (work: () => Promise<boolean>) => {
    setBusy(true);
    setError(null);
    try {
      if (await work()) finish(true);
      else setBusy(false);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'That could not be confirmed. Try again.');
      setBusy(false);
    }
  };

  const hasPassword = methods.includes('email_password');
  const providers = methods.filter((m): m is 'google' | 'microsoft' | 'apple' => m !== 'email_password');
  return (
    <ReauthenticationContext.Provider value={value}>
      {children}
      <Dialog open={open} title="Confirm it is you" description="This change is protected. Confirm once, and it stays confirmed for 15 minutes." onClose={() => finish(false)}>
        <form
          data-testid="reauthentication-form"
          onSubmit={(event) => {
            event.preventDefault();
            if (hasPassword && password) void attempt(async () => { await webApiClient.reauthenticate({ password }); return true; });
          }}
          style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-3)', fontSize: '13px' }}
        >
          {error ? <SemanticBanner tone="error" announce title={error} /> : null}
          {hasPassword ? (
            <label htmlFor="cw-reauth-password">
              Password
              <Input.Password id="cw-reauth-password" autoComplete="current-password" value={password} disabled={busy} onChange={(e) => setPassword(e.target.value)} style={{ marginTop: '4px' }} />
            </label>
          ) : null}
          {providers.map((provider) => (
            <Button key={provider} variant="secondary" disabled={busy} onClick={() => void attempt(async () => {
              if (!desktop) {
                await startProviderProof({ purpose: 'reauthenticate', provider, returnTo });
                return false;
              }
              const result = await desktop.proveDesktopIdentity({ provider, purpose: 'reauthenticate' });
              if (!result.proven) throw new Error(result.message);
              return true;
            })}>
              Confirm with {METHOD_NAMES[provider]}
            </Button>
          ))}
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 'var(--cw-space-2)' }}>
            <Button variant="secondary" onClick={() => finish(false)}>Cancel</Button>
            {hasPassword ? <Button type="submit" variant="primary" disabled={busy || !password}>{busy ? 'Checking…' : 'Confirm'}</Button> : null}
          </div>
        </form>
      </Dialog>
    </ReauthenticationContext.Provider>
  );
};
