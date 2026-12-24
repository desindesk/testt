import { useCallback, useEffect, useState } from 'react';
import type { OnboardingState } from '@cwos/ui';
import { webApiClient } from './api/client';

/** Guide and tip progress. It belongs to the account on the server, so it does not start again on another device. */
export function useOnboarding(accountId: string | null, online: boolean) {
  const [loaded, setLoaded] = useState<{ accountId: string; state: OnboardingState } | null>(null);
  const [error, setError] = useState(false);
  const state = loaded && loaded.accountId === accountId ? loaded.state : null;
  const missing = !state;

  useEffect(() => {
    if (!accountId || !online || !missing) return;
    let active = true;
    void webApiClient.getOnboarding().then((next) => { if (active) setLoaded({ accountId, state: next }); }, () => undefined);
    return () => { active = false; };
  }, [accountId, online, missing]);

  const update = useCallback((patch: Partial<OnboardingState>) => {
    setLoaded((prev) => (prev ? { ...prev, state: { ...prev.state, ...patch } } : prev));
    setError(false);
    void webApiClient.updateOnboarding(patch).catch(() => setError(true));
  }, []);

  return { state, error, update };
}
