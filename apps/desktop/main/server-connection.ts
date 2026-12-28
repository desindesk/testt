import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export const OFFICE_INVITATION_SCHEME = 'creativeworkos-demo';

export function officeServerOrigin(input: unknown): string {
  const url = typeof input === 'string' && input.length < 512 ? URL.parse(input.trim()) : null;
  if (!url || url.protocol !== 'https:' || url.username || url.password || url.pathname !== '/' || url.search || url.hash) {
    throw new Error('Enter the HTTPS server address from your Organisation, without a page or invitation link.');
  }
  return url.origin;
}

export function readOfficeServer(file: string): string | null {
  try {
    return officeServerOrigin(JSON.parse(fs.readFileSync(file, 'utf-8')));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw new Error('The saved office server address could not be read.');
  }
}

export function saveOfficeServer(file: string, origin: string | null): void {
  if (origin === null) {
    fs.rmSync(file, { force: true });
    return;
  }
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file + '.tmp', JSON.stringify(officeServerOrigin(origin)), { mode: 0o600 });
  fs.renameSync(file + '.tmp', file);
}

export function officeDataDirectory(userData: string, origin: string): string {
  const id = createHash('sha256').update(officeServerOrigin(origin)).digest('hex');
  return path.join(userData, 'office-servers', id);
}

export async function testOfficeServer(origin: string, request: (input: string, init: RequestInit) => Promise<Response>): Promise<void> {
  const options = { redirect: 'error', cache: 'no-store', credentials: 'omit', signal: AbortSignal.timeout(5000) } as const;
  try {
    const [health, entry] = await Promise.all([
      request(origin + '/v1/health', options),
      request(origin + '/v1/auth/entry-config', options)
    ]);
    if (health.ok && entry.ok) {
      const status = await health.json() as { dbConnected?: boolean; version?: string; service?: string } | null;
      const config = await entry.json() as { webAddress?: string; demo?: unknown } | null;
      if (status?.dbConnected === true && status.version === 'v1' && status.service === 'api' && config?.webAddress === origin && !config.demo) return;
    }
  } catch {
    // Chromium validates TLS using the platform trust store.
  }
  throw new Error('The office server could not be verified. Check the address, network and trusted certificate, then retry.');
}

export function officeInvitationFromArguments(args: readonly string[]): { origin: string; token: string } | null {
  for (const arg of args) {
    const link = URL.parse(arg);
    if (link?.protocol !== OFFICE_INVITATION_SCHEME + ':' || link.hostname !== 'invite' || link.username || link.password || link.port || (link.pathname && link.pathname !== '/')) continue;
    const token = link.searchParams.get('token');
    if (!token || !/^cwos_inv_[A-Za-z0-9_-]{32}$/.test(token)) continue;
    try { return { origin: officeServerOrigin(link.searchParams.get('server')), token }; } catch { /* Invalid link. */ }
  }
  return null;
}
