/**
 * An address someone may open outside the app: a website or an email address. Everything else stays closed, and so do
 * addresses of this computer and addresses that carry a password. The person sees where it goes and decides.
 */
export function outsideLink(link: string): { url: string; place: string } | null {
  if (link.length > 2048) return null;
  let url: URL;
  try { url = new URL(link); } catch { return null; }
  if (url.protocol === 'mailto:') return /^[^\s@?]+@[^\s@?]+$/.test(decodeURIComponent(url.pathname)) ? { url: `mailto:${url.pathname}`, place: decodeURIComponent(url.pathname) } : null;
  if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) return null;
  if (/^(localhost|127\.|0\.0\.0\.0|\[?::1\]?)/i.test(url.hostname) || url.hostname.endsWith('.localhost')) return null;
  return { url: url.href, place: url.hostname };
}
