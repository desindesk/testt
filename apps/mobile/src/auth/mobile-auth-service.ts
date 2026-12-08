import {
  AuthEntryIntent,
  DomainError,
  sanitizeProtectedDeepLinkPath
} from '@cwos/domain';
import { MobileOfflinePersistenceService } from '../persistence/mobile-sqlite-adapter';

export interface MobilePkceAttempt {
  state: string;
  codeVerifier: string;
  redirectUri: string;
  mode: AuthEntryIntent;
  deepLinkPath: string | null;
  inviteToken: string | null;
  createdAtMs: number;
  expiresAtMs: number;
}

export interface MobileAuthSessionState {
  status: 'signed_out' | 'awaiting_browser' | 'signed_in';
  accountId: string | null;
  canonicalEmail: string | null;
  emailVerified: boolean;
  expiresAt: string | null;
  pendingDeepLink: string | null;
  pendingInviteToken: string | null;
  error: string | null;
}

export interface CapacitorBrowserPort {
  openSystemBrowser(url: string): Promise<void>;
  closeSystemBrowser?(): Promise<void>;
}

export interface CapacitorSecureVaultPort {
  setItem(key: string, value: string): Promise<void>;
  getItem(key: string): Promise<string | null>;
  removeItem(key: string): Promise<void>;
}

export interface MobileBackendAuthGateway {
  startPkce(input: {
    provider: 'google' | 'microsoft';
    mode: AuthEntryIntent;
    redirectUri: string;
    codeChallenge: string;
    state: string;
    nonce: string;
    deepLinkPath?: string;
  }): Promise<{ authorizationUrl: string }>;
  completePkceCallback(input: {
    code: string;
    codeVerifier: string;
    redirectUri: string;
    mode: AuthEntryIntent;
    deepLinkPath?: string;
    termsAccepted?: boolean;
    privacyAcknowledged?: boolean;
  }): Promise<{
    sessionToken: string;
    expiresAt: string;
    accountId: string;
    canonicalEmail: string;
    emailVerified: boolean;
  }>;
  signOut(sessionToken: string): Promise<void>;
}

const MOBILE_VAULT_SESSION_KEY = 'cwos_mobile_session_token_v1';
const MOBILE_CUSTOM_SCHEME = 'com.creativeworkos.app';

function toBase64Url(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 1) {
    bin += String.fromCharCode(bytes[i]!);
  }
  const b64 = btoa(bin);
  return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

async function computeS256CodeChallenge(codeVerifier: string): Promise<string> {
  const encoded = new TextEncoder().encode(codeVerifier);
  const digest = await globalThis.crypto.subtle.digest('SHA-256', encoded);
  return toBase64Url(new Uint8Array(digest));
}

function randomBase64Url(byteLength: number): string {
  const bytes = new Uint8Array(byteLength);
  globalThis.crypto.getRandomValues(bytes);
  return toBase64Url(bytes);
}

/**
 * Parses a Capacitor custom-scheme URL (`com.creativeworkos.app://auth/callback?...`,
 * `com.creativeworkos.app://invite?token=...`, or `com.creativeworkos.app://projects/...`)
 * while strictly validating scheme & path safety against open-redirect tampering.
 */
export function parseMobileAppUrl(rawUrl: string): {
  kind: 'auth_callback' | 'invite' | 'deep_link' | 'ignored';
  code?: string;
  state?: string;
  error?: string;
  inviteToken?: string;
  deepLinkPath?: string | null;
} {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return { kind: 'ignored' };
  }

  const scheme = parsed.protocol.replace(/:$/, '').toLowerCase();
  if (scheme !== MOBILE_CUSTOM_SCHEME && scheme !== 'https') {
    return { kind: 'ignored' };
  }

  // Custom scheme `com.creativeworkos.app://auth/callback` puts "auth" in hostname & "/callback" in pathname
  const normalizedPath =
    scheme === MOBILE_CUSTOM_SCHEME
      ? `/${parsed.hostname}${parsed.pathname}`.replace(/\/+/g, '/')
      : parsed.pathname;

  if (normalizedPath === '/auth/callback') {
    return {
      kind: 'auth_callback',
      code: parsed.searchParams.get('code') ?? undefined,
      state: parsed.searchParams.get('state') ?? undefined,
      error: parsed.searchParams.get('error') ?? undefined
    };
  }

  const invite = parsed.searchParams.get('invite') ?? parsed.searchParams.get('token');
  if ((normalizedPath === '/invite' || normalizedPath === '/') && invite) {
    return { kind: 'invite', inviteToken: invite };
  }

  const nextCandidate = parsed.searchParams.get('next') ?? normalizedPath;
  const safePath = sanitizeProtectedDeepLinkPath(nextCandidate);
  if (safePath) {
    return { kind: 'deep_link', deepLinkPath: safePath };
  }
  return { kind: 'ignored' };
}

/**
 * In-memory secure vault fallback for Node/test contexts; production Capacitor mobile builds inject
 * native Keychain (iOS) / Keystore (Android) storage adapters implementing CapacitorSecureVaultPort.
 */
export class MemoryMobileSecureVault implements CapacitorSecureVaultPort {
  private readonly store = new Map<string, string>();

  async setItem(key: string, value: string): Promise<void> {
    this.store.set(key, value);
  }

  async getItem(key: string): Promise<string | null> {
    return this.store.get(key) ?? null;
  }

  async removeItem(key: string): Promise<void> {
    this.store.delete(key);
  }
}

/**
 * Capacitor Mobile Authentication Coordinator (MOBILE-01 / AUTH-01 / §9):
 * - Drives Google / Microsoft PKCE S256 strictly via system browser (`@capacitor/browser`
 *   using ASWebAuthenticationSession / Chrome Custom Tabs), NEVER embedded WebView forms.
 * - Enforces state replay prevention, 10-minute handshake expiry, and protected deep-link sanitization.
 * - Keeps tokens inside platform Keychain/Keystore vault and wipes SQLite session secrets on Sign out.
 */
export class MobileAuthService {
  private pendingAttempt: MobilePkceAttempt | null = null;
  private state: MobileAuthSessionState = {
    status: 'signed_out',
    accountId: null,
    canonicalEmail: null,
    emailVerified: false,
    expiresAt: null,
    pendingDeepLink: null,
    pendingInviteToken: null,
    error: null
  };

  constructor(
    private readonly gateway: MobileBackendAuthGateway,
    private readonly browser: CapacitorBrowserPort,
    private readonly vault: CapacitorSecureVaultPort,
    private readonly sqlitePersistence: MobileOfflinePersistenceService,
    private readonly options?: {
      redirectUri?: string;
      nowMs?: () => number;
    }
  ) {}

  getState(): MobileAuthSessionState {
    return { ...this.state };
  }

  async getStoredSessionToken(): Promise<string | null> {
    return this.vault.getItem(MOBILE_VAULT_SESSION_KEY);
  }

  captureInboundUrl(rawUrl: string): MobileAuthSessionState {
    const parsed = parseMobileAppUrl(rawUrl);
    if (parsed.kind === 'invite' && parsed.inviteToken) {
      this.state = { ...this.state, pendingInviteToken: parsed.inviteToken };
    } else if (parsed.kind === 'deep_link' && parsed.deepLinkPath) {
      this.state = { ...this.state, pendingDeepLink: parsed.deepLinkPath };
    }
    return this.getState();
  }

  async startProviderSignIn(params: {
    method: 'google' | 'microsoft';
    mode: AuthEntryIntent;
    deepLinkPath?: string | null;
    inviteToken?: string | null;
  }): Promise<MobileAuthSessionState> {
    const now = this.options?.nowMs?.() ?? Date.now();
    const state = randomBase64Url(24);
    const codeVerifier = randomBase64Url(32);
    const nonce = randomBase64Url(16);
    const codeChallenge = await computeS256CodeChallenge(codeVerifier);
    const redirectUri =
      this.options?.redirectUri ?? `${MOBILE_CUSTOM_SCHEME}://auth/callback`;
    const safeDeepLink = sanitizeProtectedDeepLinkPath(
      params.deepLinkPath ?? this.state.pendingDeepLink
    );

    this.pendingAttempt = {
      state,
      codeVerifier,
      redirectUri,
      mode: params.mode,
      deepLinkPath: safeDeepLink,
      inviteToken: params.inviteToken ?? this.state.pendingInviteToken,
      createdAtMs: now,
      expiresAtMs: now + 10 * 60 * 1000
    };

    const started = await this.gateway.startPkce({
      provider: params.method,
      mode: params.mode,
      redirectUri,
      codeChallenge,
      state,
      nonce,
      deepLinkPath: safeDeepLink ?? undefined
    });

    this.state = {
      ...this.state,
      status: 'awaiting_browser',
      error: null
    };

    await this.browser.openSystemBrowser(started.authorizationUrl);
    return this.getState();
  }

  async handleCallbackUrl(callbackUrl: string): Promise<MobileAuthSessionState> {
    const parsed = parseMobileAppUrl(callbackUrl);
    if (parsed.kind !== 'auth_callback') {
      throw new DomainError('VALIDATION_ERROR', 'Unsupported mobile authentication callback URL');
    }

    const attempt = this.pendingAttempt;
    this.pendingAttempt = null; // Consume immediately to block replay

    if (this.browser.closeSystemBrowser) {
      await this.browser.closeSystemBrowser().catch(() => undefined);
    }

    if (!attempt) {
      this.state = {
        ...this.state,
        status: 'signed_out',
        error: 'Authentication session expired or was already consumed. Start sign-in again.'
      };
      return this.getState();
    }

    const now = this.options?.nowMs?.() ?? Date.now();
    if (now > attempt.expiresAtMs) {
      this.state = {
        ...this.state,
        status: 'signed_out',
        error: 'Authentication request expired before completion.'
      };
      return this.getState();
    }

    if (!parsed.state || parsed.state !== attempt.state) {
      this.state = {
        ...this.state,
        status: 'signed_out',
        error: 'Authentication state verification failed.'
      };
      return this.getState();
    }

    if (parsed.error || !parsed.code) {
      this.state = {
        ...this.state,
        status: 'signed_out',
        error:
          parsed.error === 'access_denied'
            ? 'Sign-in was cancelled at the identity provider.'
            : 'Identity provider did not return an authorisation code.'
      };
      return this.getState();
    }

    try {
      const result = await this.gateway.completePkceCallback({
        code: parsed.code,
        codeVerifier: attempt.codeVerifier,
        redirectUri: attempt.redirectUri,
        mode: attempt.mode,
        deepLinkPath: attempt.deepLinkPath ?? undefined,
        termsAccepted: attempt.mode === 'signup' ? true : undefined,
        privacyAcknowledged: attempt.mode === 'signup' ? true : undefined
      });

      await this.vault.setItem(MOBILE_VAULT_SESSION_KEY, result.sessionToken);
      this.state = {
        status: 'signed_in',
        accountId: result.accountId,
        canonicalEmail: result.canonicalEmail,
        emailVerified: result.emailVerified,
        expiresAt: result.expiresAt,
        pendingDeepLink: attempt.deepLinkPath,
        pendingInviteToken: attempt.inviteToken,
        error: null
      };
    } catch (err) {
      this.state = {
        ...this.state,
        status: 'signed_out',
        error: err instanceof Error ? err.message : 'Unable to complete mobile sign-in.'
      };
    }

    return this.getState();
  }

  async signOut(): Promise<MobileAuthSessionState> {
    const token = await this.vault.getItem(MOBILE_VAULT_SESSION_KEY);
    if (token) {
      await this.gateway.signOut(token).catch(() => undefined);
    }
    await this.vault.removeItem(MOBILE_VAULT_SESSION_KEY);
    if (this.state.accountId) {
      await this.sqlitePersistence.lockOnSignOut(this.state.accountId).catch(() => undefined);
    }
    this.pendingAttempt = null;
    this.state = {
      status: 'signed_out',
      accountId: null,
      canonicalEmail: null,
      emailVerified: false,
      expiresAt: null,
      pendingDeepLink: null,
      pendingInviteToken: null,
      error: null
    };
    return this.getState();
  }
}
