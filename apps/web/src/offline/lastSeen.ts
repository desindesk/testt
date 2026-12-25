import type { CreativeWorkDesktopApi } from '@cwos/desktop-contracts';
import { getBrowserOfflineScope, lastSeenStore } from './indexedDbStore';

/**
 * The last answer of the server for the pages people read, so they stay readable without a connection. The desktop app keeps
 * them in its encrypted store, a browser with the other work of this tab. Both belong to one account in one Organisation and
 * go when it signs out. Nothing here is ever sent back or changed.
 */
const READABLE = /^\/v1\/(schedule|meetings|reminders|contacts|boards|visual-boards|sources|tasks|people\/members|teams|projects|preferences|pins)(\/|\?|$)/;
const NOT_KEPT = /\/(trash|search|picker-browse|impact|preview|disconnect-preview)(\/|\?|$)|[?&]q=[^&]/;
export const isKept = (url: string) => READABLE.test(url) && !NOT_KEPT.test(url);

interface Seen { url: string; body: string; seenAt: string }
const bridge = () => (window as Window & { creativeWorkDesktop?: CreativeWorkDesktopApi }).creativeWorkDesktop;
const quiet = async <T,>(work: Promise<T>): Promise<T | undefined> => work.catch(() => undefined);

export const lastSeen = {
  async read(url: string): Promise<unknown> {
    const seen: Seen | null | undefined = await quiet(bridge() ? bridge()!.readLastSeen({ url }) : lastSeenStore.read(url));
    return seen ? JSON.parse(seen.body) : undefined;
  },
  write(url: string, data: unknown): void {
    const body = JSON.stringify(data);
    // A very long list is read again with a connection.
    if (body.length > 4_000_000) return;
    void quiet<unknown>(bridge() ? bridge()!.saveLastSeen({ url, body }) : getBrowserOfflineScope() ? lastSeenStore.write({ url, body, seenAt: new Date().toISOString() }) : Promise.resolve());
  },
  forget(url: string): void {
    void quiet<unknown>(bridge() ? bridge()!.forgetLastSeen({ urls: [url] }) : lastSeenStore.forget((key) => key === url));
  },
  /** Access changed. Only pages of Projects that are still open to this person stay. */
  async keepOnly(projectIds: ReadonlySet<string>): Promise<void> {
    const lost = (url: string) => { const project = /\/projects\/([0-9a-f-]{36})/.exec(url)?.[1]; return !project || !projectIds.has(project); };
    if (bridge()) await quiet(bridge()!.listLastSeen().then(({ urls }) => bridge()!.forgetLastSeen({ urls: urls.filter(lost) })));
    else await quiet(lastSeenStore.forget(lost));
  }
};

/** Which access the kept pages belong to. Kept beside them. */
export const ACCESS_PAGE = '/v1/access';

/** Tells the app that a page came from this device because the server did not answer. */
export const SERVER_AWAY = 'cwos-server-away';
