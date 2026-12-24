/**
 * Links people copy and share. A browser uses its own address. The desktop app runs on an address that only this computer
 * knows, so it uses the published web address, or an app link when this installation has none.
 */
const APP = 'creativeworkos://open';
let shared: { web: string | null; desktop: boolean } = { web: null, desktop: false };
export const setSharedAddress = (next: Partial<typeof shared>) => { shared = { ...shared, ...next }; };

const own = () => (typeof window === 'undefined' ? '' : window.location.origin);
export const linkTo = (path: string): string => (!shared.desktop ? own() + path : shared.web ? shared.web + path : APP + path.split('?')[0]);

/** The page inside Creative Work OS that a link names, or null for any other address. */
export const pageOfLink = (url: string): string | null => {
  const base = [own(), shared.web, APP].find((one) => one && url.startsWith(`${one}/`));
  return base ? url.slice(base.length) : null;
};

/** Copies a link and says who can open it. */
export const LINK_COPIED = 'Link copied. It opens only for people who already have access.';
