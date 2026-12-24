import http from 'node:http';
import crypto from 'node:crypto';
import { DomainError } from '@cwos/domain';
import type { LocalSqliteStore } from '../local-data/sqlite-store';
import { buildCloudOAuthAuthorizeUrl, createCloudOAuthPkceChallenge, exchangeCloudOAuthCode, refreshCloudOAuthToken, type CloudOAuthEndpointConfig, type CloudStorageProviderKind } from '../providers/cloud-oauth';
import { createStorageProviderAdapter, type StorageProviderAdapter } from '../providers/storage-providers';

export interface CloudAccountsOptions {
  /** The app registration of this installation at each provider. A provider without one is not offered. */
  clients: Partial<Record<CloudStorageProviderKind, { clientId: string; clientSecret?: string }>>;
  openExternal: (url: string) => Promise<void>;
  fetchImpl?: typeof globalThis.fetch;
  signInTimeoutMs?: number;
}

const NAMES: Record<CloudStorageProviderKind, string> = { google_drive: 'Google Drive', onedrive: 'OneDrive', dropbox: 'Dropbox' };
/** Microsoft knows this computer as localhost. Dropbox accepts only an address that was registered with its port. */
const DROPBOX_PORT = 47823;
const PAGE = (title: string, text: string) => `<!doctype html><meta charset="utf-8"><title>${title}</title><h1>${title}</h1><p>${text}</p>`;

/**
 * Sign-in to Google Drive, OneDrive and Dropbox on this computer. The person signs in on the provider's own page in the
 * system browser. The keys stay in this process, encrypted for one account of the app, and are never shown to a page.
 */
export class CloudAccounts {
  private readonly refreshing = new Map<string, Promise<string | null>>();
  private waiting: (() => void) | null = null;

  constructor(private readonly store: LocalSqliteStore, private readonly options: CloudAccountsOptions) {}

  private get fetch() { return this.options.fetchImpl ?? globalThis.fetch; }

  /** Reads and changes files with the keys of one account. */
  adapter(kind: CloudStorageProviderKind, accountId: () => string | undefined): StorageProviderAdapter {
    return createStorageProviderAdapter(kind, { cloud: { fetchImpl: this.options.fetchImpl, tokenResolver: () => { const id = accountId(); return id ? this.token(id) : null; } } });
  }

  offered(): CloudStorageProviderKind[] {
    return (Object.keys(NAMES) as CloudStorageProviderKind[]).filter((kind) => this.options.clients[kind]?.clientId);
  }

  private config(kind: CloudStorageProviderKind, redirectUri: string): CloudOAuthEndpointConfig {
    const client = this.options.clients[kind];
    if (!client?.clientId) throw new DomainError('PRECONDITION_FAILED', `Sign-in to ${NAMES[kind]} is not set up here. Use the folder that ${NAMES[kind]} keeps on this computer.`);
    return { providerKind: kind, clientId: client.clientId, clientSecret: client.clientSecret, redirectUri };
  }

  /** Resolves with the address of the account, or null when the person closed the page or took too long. */
  async signIn(kind: CloudStorageProviderKind, accountId: string): Promise<{ email: string } | null> {
    this.config(kind, '');
    this.waiting?.();
    const owner = this.store.getActiveSession();
    const challenge = createCloudOAuthPkceChallenge();
    let finish!: (code: string | null) => void;
    const answer = new Promise<string | null>((resolve) => { finish = resolve; });
    const server = http.createServer((req, res) => {
      const url = new URL(req.url ?? '/', 'http://127.0.0.1');
      const respond = (status: number, title: string, text: string) => res.writeHead(status, { 'Content-Type': 'text/html; charset=utf-8', Connection: 'close' }).end(PAGE(title, text));
      const state = url.searchParams.get('state') ?? '';
      if (url.pathname !== '/callback' || state.length !== challenge.state.length || !crypto.timingSafeEqual(Buffer.from(state), Buffer.from(challenge.state))) return void respond(404, 'Not found', '');
      const code = url.searchParams.get('code');
      if (code) respond(200, 'Connected', 'You can close this page and return to Creative Work OS.');
      else respond(200, 'Not connected', 'Nothing was changed. You can close this page.');
      finish(code);
    });
    await new Promise<void>((resolve, reject) => { server.once('error', reject); server.listen(kind === 'dropbox' ? DROPBOX_PORT : 0, '127.0.0.1', resolve); });
    const timer = setTimeout(() => finish(null), this.options.signInTimeoutMs ?? 5 * 60_000);
    this.waiting = () => finish(null);
    try {
      const config = this.config(kind, `http://${kind === 'onedrive' ? 'localhost' : '127.0.0.1'}:${(server.address() as { port: number }).port}/callback`);
      await this.options.openExternal(buildCloudOAuthAuthorizeUrl(config, challenge));
      const code = await answer;
      if (!code) return null;
      const token = await exchangeCloudOAuthCode(config, { code, codeVerifier: challenge.codeVerifier }, this.fetch);
      const email = await this.emailOf(kind, token.accessToken);
      // Someone else may have signed in to the app meanwhile. Their account must not get these keys.
      const now = this.store.getActiveSession();
      if (now.accountId !== owner.accountId || now.orgId !== owner.orgId) return null;
      this.store.saveCloudProviderToken({ connectionId: accountId, providerKind: kind, providerAccountRef: email, accessToken: token.accessToken, refreshToken: token.refreshToken ?? undefined, scope: token.scope ?? undefined, expiresAt: token.expiresAt });
      return { email };
    } finally {
      clearTimeout(timer);
      this.waiting = null;
      server.close();
    }
  }

  private async emailOf(kind: CloudStorageProviderKind, accessToken: string): Promise<string> {
    const headers = { Authorization: `Bearer ${accessToken}` };
    const res = kind === 'google_drive' ? await this.fetch('https://www.googleapis.com/drive/v3/about?fields=user(emailAddress)', { headers, redirect: 'error' })
      : kind === 'onedrive' ? await this.fetch('https://graph.microsoft.com/v1.0/me?$select=mail,userPrincipalName', { headers, redirect: 'error' })
        : await this.fetch('https://api.dropboxapi.com/2/users/get_current_account', { method: 'POST', headers, redirect: 'error' });
    if (!res.ok) throw new DomainError('PRECONDITION_FAILED', `${NAMES[kind]} did not accept the sign-in. Try again.`);
    const me = (await res.json()) as { user?: { emailAddress?: string }; mail?: string; userPrincipalName?: string; email?: string };
    return me.user?.emailAddress ?? me.mail ?? me.userPrincipalName ?? me.email ?? NAMES[kind];
  }

  /** A key that works now, renewed when it is about to end. Null when the person has to sign in again. */
  async token(accountId: string): Promise<string | null> {
    if (this.store.isLocked()) return null;
    const saved = this.store.getCloudProviderToken(accountId);
    if (!saved) return null;
    if (!saved.expiresAt || Date.parse(saved.expiresAt) > Date.now() + 60_000) return saved.accessToken;
    if (!saved.refreshToken) return null;
    let running = this.refreshing.get(accountId);
    if (!running) {
      running = refreshCloudOAuthToken(this.config(saved.providerKind, ''), saved.refreshToken, this.fetch).then((next) => {
        this.store.saveCloudProviderToken({ connectionId: accountId, providerKind: saved.providerKind, providerAccountRef: saved.providerAccountRef, accessToken: next.accessToken, refreshToken: next.refreshToken ?? undefined, scope: next.scope ?? undefined, expiresAt: next.expiresAt });
        return next.accessToken;
      }, () => null).finally(() => this.refreshing.delete(accountId));
      this.refreshing.set(accountId, running);
    }
    return running;
  }

  /** The person signed in to an account that is connected already. Its place gets the new keys. */
  adopt(from: string, to: string): void {
    const token = this.store.getCloudProviderToken(from);
    if (token) this.store.saveCloudProviderToken({ ...token, connectionId: to, refreshToken: token.refreshToken ?? undefined, scope: token.scope ?? undefined });
    this.store.deleteCloudProviderToken(from);
  }

  signOut(accountId: string): void {
    this.store.deleteCloudProviderToken(accountId);
  }
}
