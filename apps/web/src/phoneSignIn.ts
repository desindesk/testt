import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core';

/** The address the phone gives back to the app after signing in. It is registered at the identity service, in AndroidManifest.xml and in Info.plist. */
export const PHONE_RETURN = 'com.creativeworkos.app://auth/callback';

const Browser = registerPlugin<{ open(options: { url: string }): Promise<void>; close(): Promise<void>; addListener(name: 'browserFinished', run: () => void): Promise<PluginListenerHandle> }>('Browser');
const App = registerPlugin<{ addListener(name: 'appUrlOpen', run: (event: { url: string }) => void): Promise<PluginListenerHandle> }>('App');

export const isPhoneApp = () => Capacitor.isNativePlatform();

/** The page of this app that finishes signing in, for the address the phone gave back. Null for every other address. */
export function pageAfterSignIn(url: string): string | null {
  if (url !== PHONE_RETURN && !url.startsWith(`${PHONE_RETURN}?`)) return null;
  const given = new URLSearchParams(url.slice(PHONE_RETURN.length + 1)), kept = new URLSearchParams();
  for (const name of ['code', 'state', 'error']) if (given.has(name)) kept.set(name, given.get(name)!);
  return `/auth/callback?${kept}`;
}

/**
 * Google does not let anyone sign in inside an app's own window, so the phone app opens the browser of the phone. The proof
 * (PKCE) stays in this window: another app that caught the return address could not use what it holds.
 */
export async function signInOnPhone(authorizationUrl: string, onGivenUp: () => void, goTo: (page: string) => void = (page) => window.location.assign(page)) {
  let done = false;
  const listeners: PluginListenerHandle[] = [];
  const stop = () => { for (const listener of listeners.splice(0)) void listener.remove(); };
  listeners.push(await App.addListener('appUrlOpen', ({ url }) => {
    const page = pageAfterSignIn(url);
    if (!page || done) return;
    done = true;
    stop();
    void Browser.close().catch(() => undefined);
    goTo(page);
  }));
  // Android says that the browser closed just before the address arrives, so it gets a moment.
  listeners.push(await Browser.addListener('browserFinished', () => window.setTimeout(() => { if (!done) { stop(); onGivenUp(); } }, 1500)));
  await Browser.open({ url: authorizationUrl });
}
