export const APP_LINK_SCHEME = 'creativeworkos';

/**
 * The page a `creativeworkos://open/…` link names, or null. Any web page can call such a link, so it only ever moves the
 * app to a page: letters, digits, dashes and slashes, with no query. The page checks access again and nothing is opened,
 * changed or sent by the link itself.
 */
export function pageOfAppLink(link: string): string | null {
  const page = /^creativeworkos:\/\/open(\/[a-z0-9_/-]{1,300})$/i.exec(link)?.[1];
  return page && !page.includes('//') ? page.replace(/\/$/, '') || null : null;
}

/** Windows and Linux give the link as a start argument. */
export const pageFromArguments = (args: readonly string[]): string | null => args.map(pageOfAppLink).find(Boolean) ?? null;
