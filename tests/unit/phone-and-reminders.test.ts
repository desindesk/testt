// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { whomChoices } from '@cwos/ui';

const listeners = new Map<string, (event: { url: string }) => void>();
const open = vi.fn(async () => undefined);
vi.mock('@capacitor/core', () => ({
  Capacitor: { isNativePlatform: () => true },
  registerPlugin: () => ({
    open, close: async () => undefined,
    addListener: async (name: string, run: (event: { url: string }) => void) => { listeners.set(name, run); return { remove: async () => { listeners.delete(name); } }; }
  })
}));
const { PHONE_RETURN, pageAfterSignIn, signInOnPhone } = await import('../../apps/web/src/phoneSignIn');

describe('Signing in on the phone', () => {
  beforeEach(() => { listeners.clear(); open.mockClear(); });

  it('takes the way back only from its own address, and only what signing in needs', () => {
    expect(pageAfterSignIn(`${PHONE_RETURN}?code=a%2Fb&state=s&next=https://bad.test`)).toBe('/auth/callback?code=a%2Fb&state=s');
    expect(pageAfterSignIn(`${PHONE_RETURN}?error=access_denied`)).toBe('/auth/callback?error=access_denied');
    for (const other of ['com.creativeworkos.app://auth/callbackx?code=1', 'https://bad.test/auth/callback?code=1', 'com.creativeworkos.app://projects/1']) expect(pageAfterSignIn(other)).toBeNull();
  });

  it('opens the browser of the phone, comes back once, and gives up when the browser is closed', async () => {
    vi.useFakeTimers();
    const goTo = vi.fn(), givenUp = vi.fn();
    await signInOnPhone('https://id.test/authorize', givenUp, goTo);
    expect(open).toHaveBeenCalledWith({ url: 'https://id.test/authorize' });
    const back = listeners.get('appUrlOpen')!, closed = listeners.get('browserFinished')!;
    closed({ url: '' });
    back({ url: `${PHONE_RETURN}?code=1&state=2` });
    back({ url: `${PHONE_RETURN}?code=1&state=2` });
    vi.advanceTimersByTime(2000);
    expect(goTo.mock.calls).toEqual([['/auth/callback?code=1&state=2']]);
    expect(givenUp).not.toHaveBeenCalled();

    await signInOnPhone('https://id.test/authorize', givenUp, goTo);
    listeners.get('browserFinished')!({ url: '' });
    vi.advanceTimersByTime(2000);
    expect(givenUp).toHaveBeenCalledTimes(1);
    expect(listeners.size).toBe(0);
    vi.useRealTimers();
  });
});

describe('Whom a reminder is for', () => {
  it('offers a Team for the people in it, and the person who asks is “me”', () => {
    const choices = whomChoices([{ membershipId: 'a', displayName: 'Asha' }, { membershipId: 'b', displayName: 'Ben' }], [
      { teamId: 't', name: 'Site', membershipIds: ['a', 'my-own'] }, { teamId: 'u', name: 'Only me', membershipIds: ['my-own'] }
    ]);
    expect(choices.slice(2)).toEqual([{ membershipId: 'team:t', displayName: 'Site (Team)', stands: ['a', 'me'] }]);
  });
});
