import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import {
  DesktopAuthStateSummary,
  ProveDesktopIdentityInput,
  ProveDesktopIdentityResult,
  StartDesktopAuthInput
} from '@cwos/desktop-contracts';
import { DomainError, sanitizeProtectedDeepLinkPath } from '@cwos/domain';
import { SafeStorageBackend } from './key-provider';

export interface DesktopAuthBackendClient {
  startPkce(input: {
    provider: 'google' | 'microsoft' | 'apple' | 'email';
    mode: 'signin' | 'signup';
    redirectUri: string;
    deepLinkPath?: string;
    inviteToken?: string;
    promptLogin?: boolean;
  }): Promise<{
    authorizationUrl: string;
    codeVerifier: string;
    state: string;
    nonce: string;
  }>;
  completePkceCallback(input: {
    code: string;
    codeVerifier: string;
    redirectUri: string;
    mode: 'signin' | 'signup';
    deviceId: string;
    deepLinkPath?: string;
    shownTermsVersion?: string;
  }): Promise<{
    sessionToken: string;
    expiresAt: string;
    bootstrap: {
      account: {
        accountId: string;
        canonicalEmail: string;
        emailVerified: boolean;
        displayName?: string | null;
        providerIdentity?: string | null;
      };
      activeMembership?: DesktopEstablishedMembership | null;
    };
  }>;
  /** Sends proof for the current session. It returns nothing the renderer could use. */
  proveIdentity(input: {
    purpose: 'reauthenticate' | 'link';
    provider: 'google' | 'microsoft' | 'apple';
    code: string;
    codeVerifier: string;
    redirectUri: string;
    sessionToken: string;
  }): Promise<ProveDesktopIdentityResult>;
  signOut(sessionToken: string): Promise<void>;
}

export interface DesktopEstablishedMembership {
  membershipId: string;
  orgId: string;
  orgName: string;
  orgLogoUrl?: string | null;
  orgLifecycle: 'active' | 'restricted' | 'pending_deletion' | 'deleted';
  role: 'member' | 'admin' | 'owner';
  isPrimaryOwner: boolean;
  activationGeneration: number;
  authorizationEpoch?: number;
}

export interface DesktopEstablishedSession {
  sessionToken: string;
  accountId: string;
  deviceId: string;
  expiresAt: string;
  activeMembership: DesktopEstablishedMembership | null;
}

interface PersistedDesktopAuthSession {
  sessionToken: string;
  accountId: string;
  canonicalEmail: string;
  displayName?: string | null;
  providerIdentity?: string | null;
  emailVerified: boolean;
  expiresAt: string;
  deviceId: string;
  activeMembership?: DesktopEstablishedMembership | null;
}

interface PendingPkceAttempt {
  state: string;
  nonce: string;
  codeVerifier: string;
  redirectUri: string;
  mode: 'signin' | 'signup';
  pendingDeepLinkPath: string | null;
  pendingInviteToken: string | null;
  shownTermsVersion?: string;
  expiresAtMs: number;
  consumed: boolean;
  /** Set when the browser visit confirms the current session instead of opening a new one. */
  proof?: { input: ProveDesktopIdentityInput; sessionToken: string; settle: (result: ProveDesktopIdentityResult) => void };
}

/**
 * Main-process Electron PKCE authentication coordinator (Phase 01 §23; Tech Spec §40.2):
 * - Runs system-browser Authorization Code + PKCE outside the sandboxed renderer
 * - Validates state, expiry, single-use callback replay protection, and open-redirect sanitization
 * - Persists opaque session strictly using OS-backed `safeStorage` (never renderer localStorage)
 * - Fails closed when OS secure credential storage is unavailable
 */
export class DesktopAuthService {
  private readonly sessionFilePath: string;
  private activeSession: PersistedDesktopAuthSession | null = null;
  private pendingAttempt: PendingPkceAttempt | null = null;
  private callbackServer: http.Server | null = null;
  private status: DesktopAuthStateSummary['status'] = 'idle';
  private errorMessage: string | null = null;
  private lastPendingDeepLinkPath: string | null = null;
  private lastPendingInviteToken: string | null = null;

  constructor(
    private readonly options: {
      storageDirectory: string;
      safeStorage: SafeStorageBackend;
      openExternalUrl: (url: string) => Promise<void>;
      backendClient: DesktopAuthBackendClient;
      onLockLocalWorkspace: () => void;
      /** Main-process only: hydrate the device-local workspace after successful online authentication. */
      onEstablishedSession?: (session: DesktopEstablishedSession) => void | Promise<void>;
      protocolRedirectUri?: string;
      loopbackCallbackPort?: number;
      authAttemptTtlMs?: number;
      nowMs?: () => number;
    }
  ) {
    this.sessionFilePath = path.join(options.storageDirectory, 'auth-session.enc');
    this.restoreEncryptedSessionFromDisk();
  }

  private getNowMs(): number {
    return this.options.nowMs ? this.options.nowMs() : Date.now();
  }

  private restoreEncryptedSessionFromDisk(): void {
    if (!fs.existsSync(this.sessionFilePath)) {
      return;
    }
    if (!this.options.safeStorage.isEncryptionAvailable()) {
      return;
    }
    try {
      const wrapped = fs.readFileSync(this.sessionFilePath);
      const rawJson = this.options.safeStorage.decryptString(wrapped);
      const parsed = JSON.parse(rawJson) as PersistedDesktopAuthSession;
      if (!parsed.sessionToken) {
        fs.rmSync(this.sessionFilePath, { force: true });
        return;
      }
      // An ended session still says whose work is on this device. The offline lease decides whether it may be opened (Technical §36.1).
      this.activeSession = parsed;
      this.status = Date.parse(parsed.expiresAt) > this.getNowMs() ? 'authenticated' : 'expired';
    } catch {
      this.activeSession = null;
      this.status = 'idle';
    }
  }

  private persistSessionEncrypted(session: PersistedDesktopAuthSession): void {
    if (!this.options.safeStorage.isEncryptionAvailable()) {
      throw new DomainError(
        'PRECONDITION_FAILED',
        'OS secure storage is unavailable; refusing to persist desktop authentication credentials'
      );
    }
    fs.mkdirSync(this.options.storageDirectory, { recursive: true });
    const wrapped = this.options.safeStorage.encryptString(JSON.stringify(session));
    fs.writeFileSync(this.sessionFilePath, wrapped, { mode: 0o600 });
  }

  /**
   * Main-process-only session accessor. Never exposed over IPC/contextBridge.
   * Used exclusively to construct the sync transport and hydrate the local workspace.
   */
  getActiveSessionForMainProcess(): DesktopEstablishedSession | null {
    if (!this.activeSession || Date.parse(this.activeSession.expiresAt) <= this.getNowMs()) {
      return null;
    }
    return {
      sessionToken: this.activeSession.sessionToken,
      accountId: this.activeSession.accountId,
      deviceId: this.activeSession.deviceId,
      expiresAt: this.activeSession.expiresAt,
      activeMembership: this.activeSession.activeMembership ?? null
    };
  }

  /** Who signed in last on this device and did not sign out. Only for opening the local work; it gives no right at the server. */
  getKnownIdentity(): Omit<DesktopEstablishedSession, 'sessionToken'> | null {
    const known = this.activeSession;
    return known && { accountId: known.accountId, deviceId: known.deviceId, expiresAt: known.expiresAt, activeMembership: known.activeMembership ?? null };
  }

  getSanitizedAuthState(): DesktopAuthStateSummary {
    const active = this.activeSession;
    const live = Boolean(active && Date.parse(active.expiresAt) > this.getNowMs());
    if (active && !live && this.status === 'authenticated') this.status = 'expired';

    return {
      status: live ? 'authenticated' : this.status,
      authenticated: live,
      organisation: active?.activeMembership ? {
        orgId: active.activeMembership.orgId,
        membershipId: active.activeMembership.membershipId,
        orgName: active.activeMembership.orgName,
        orgLogoUrl: active.activeMembership.orgLogoUrl ?? null,
        orgLifecycle: active.activeMembership.orgLifecycle,
        role: active.activeMembership.role,
        isPrimaryOwner: active.activeMembership.isPrimaryOwner
      } : null,
      accountId: active?.accountId ?? null,
      canonicalEmail: active?.canonicalEmail ?? null,
      displayName: active?.displayName ?? null,
      providerIdentity: active?.providerIdentity ?? null,
      emailVerified: active?.emailVerified ?? false,
      expiresAt: active?.expiresAt ?? null,
      pendingDeepLinkPath: this.pendingAttempt?.pendingDeepLinkPath ?? this.lastPendingDeepLinkPath,
      pendingInviteToken: this.pendingAttempt?.pendingInviteToken ?? this.lastPendingInviteToken,
      errorMessage: this.errorMessage
    };
  }

  private async ensureLoopbackCallbackServer(): Promise<string> {
    if (this.options.protocolRedirectUri) {
      return this.options.protocolRedirectUri;
    }
    await this.closeCallbackServer();

    const server = http.createServer((req, res) => {
      const reqUrl = new URL(req.url ?? '/', 'http://127.0.0.1');
      if (reqUrl.pathname !== '/auth/callback') {
        res.writeHead(404).end('Not found');
        return;
      }
      void this.handleCallbackUrl(reqUrl.toString())
        .then(() => {
          res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
          res.end(
            '<html><body><h1>Sign-in complete</h1><p>You can return to Creative Work OS.</p></body></html>'
          );
        })
        .catch(() => {
          res.writeHead(400, { 'Content-Type': 'text/html; charset=utf-8' });
          res.end(
            '<html><body><h1>Authentication incomplete</h1><p>Return to Creative Work OS to retry.</p></body></html>'
          );
        });
    });

    await new Promise<void>((resolve, reject) => {
      server.once('error', reject);
      server.listen(this.options.loopbackCallbackPort ?? 0, '127.0.0.1', () => resolve());
    });
    this.callbackServer = server;
    const addr = server.address();
    if (!addr || typeof addr === 'string') {
      throw new DomainError('PRECONDITION_FAILED', 'Unable to bind loopback auth callback listener');
    }
    return `http://127.0.0.1:${addr.port}/auth/callback`;
  }

  async closeCallbackServer(): Promise<void> {
    if (this.callbackServer) {
      const srv = this.callbackServer;
      this.callbackServer = null;
      // Called from inside the callback request: awaiting close() would wait on that same open connection
      // and the browser would never receive its response. Stop accepting; the in-flight reply still completes.
      srv.close();
      srv.closeIdleConnections();
    }
  }

  async startAuth(input: StartDesktopAuthInput): Promise<DesktopAuthStateSummary> {
    if (!this.options.safeStorage.isEncryptionAvailable()) {
      throw new DomainError(
        'PRECONDITION_FAILED',
        'OS secure storage is unavailable; cannot start desktop sign-in safely'
      );
    }

    const sanitizedDeepLink = sanitizeProtectedDeepLinkPath(input.deepLinkPath);
    const redirectUri = await this.ensureLoopbackCallbackServer();
    const challenge = await this.options.backendClient.startPkce({
      provider: input.provider,
      mode: input.mode,
      redirectUri,
      deepLinkPath: sanitizedDeepLink ?? undefined,
      inviteToken: input.inviteToken,
      promptLogin: input.promptLogin
    });

    const ttlMs = this.options.authAttemptTtlMs ?? 5 * 60 * 1000;
    this.lastPendingDeepLinkPath = sanitizedDeepLink;
    this.lastPendingInviteToken = input.inviteToken ?? null;
    this.pendingAttempt = {
      state: challenge.state,
      nonce: challenge.nonce,
      codeVerifier: challenge.codeVerifier,
      redirectUri,
      mode: input.mode,
      pendingDeepLinkPath: sanitizedDeepLink,
      pendingInviteToken: input.inviteToken ?? null,
      shownTermsVersion: input.shownTermsVersion,
      expiresAtMs: this.getNowMs() + ttlMs,
      consumed: false
    };
    this.status = 'awaiting_browser';
    this.errorMessage = null;

    await this.options.openExternalUrl(challenge.authorizationUrl);
    return this.getSanitizedAuthState();
  }

  async cancelAuth(): Promise<DesktopAuthStateSummary> {
    this.pendingAttempt?.proof?.settle({ proven: false, message: 'Confirmation was cancelled.' });
    this.pendingAttempt = null;
    this.status = this.activeSession ? 'authenticated' : 'cancelled';
    this.errorMessage = this.activeSession ? null : 'Sign-in was cancelled.';
    await this.closeCallbackServer();
    return this.getSanitizedAuthState();
  }

  /**
   * Validates incoming OAuth callback URL (`creativeworkos://auth/callback?...` or `http://127.0.0.1:<port>/auth/callback?...`),
   * guarding against CSRF state mismatch, expired challenges, user cancellation, and duplicate callback replay.
   */
  async handleCallbackUrl(callbackUrl: string): Promise<DesktopAuthStateSummary> {
    let parsed: URL;
    try {
      parsed = new URL(callbackUrl);
    } catch {
      this.status = 'error';
      this.errorMessage = 'Malformed authentication callback URL';
      throw new DomainError('VALIDATION_ERROR', 'Malformed authentication callback URL');
    }

    const attempt = this.pendingAttempt;
    if (!attempt) {
      throw new DomainError('PRECONDITION_FAILED', 'No active authentication request for callback');
    }
    if (attempt.consumed) {
      throw new DomainError('CONFLICT', 'Authentication callback was already processed');
    }
    if (this.getNowMs() > attempt.expiresAtMs) {
      attempt.consumed = true;
      this.pendingAttempt = null;
      this.status = 'expired';
      this.errorMessage = 'Authentication attempt expired. Please try signing in again.';
      await this.closeCallbackServer();
      throw new DomainError('UNAUTHENTICATED', this.errorMessage);
    }

    const incomingState = parsed.searchParams.get('state');
    if (!incomingState || incomingState !== attempt.state) {
      this.status = 'error';
      this.errorMessage = 'Authentication callback state mismatch';
      throw new DomainError('FORBIDDEN', 'Authentication callback state mismatch');
    }

    // Consume immediately before async token exchange to neutralize concurrent/duplicate callbacks!
    attempt.consumed = true;

    if (attempt.proof) {
      this.pendingAttempt = null;
      const { input, sessionToken, settle } = attempt.proof;
      const code = parsed.searchParams.get('code');
      const result: ProveDesktopIdentityResult = code
        ? await this.options.backendClient.proveIdentity({ ...input, code, codeVerifier: attempt.codeVerifier, redirectUri: attempt.redirectUri, sessionToken })
            .catch(() => ({ proven: false as const, message: 'The service could not be reached. Try again.' }))
        : { proven: false, message: 'Confirmation was cancelled in the browser.' };
      settle(result);
      await this.closeCallbackServer();
      return this.getSanitizedAuthState();
    }

    const oauthError = parsed.searchParams.get('error');
    if (oauthError) {
      this.pendingAttempt = null;
      this.status = oauthError === 'access_denied' ? 'cancelled' : 'error';
      this.errorMessage =
        oauthError === 'access_denied'
          ? 'Sign-in was cancelled in the browser.'
          : 'Authentication provider returned an error.';
      await this.closeCallbackServer();
      return this.getSanitizedAuthState();
    }

    const code = parsed.searchParams.get('code');
    if (!code) {
      this.pendingAttempt = null;
      this.status = 'error';
      this.errorMessage = 'Missing authorization code in callback';
      await this.closeCallbackServer();
      throw new DomainError('VALIDATION_ERROR', this.errorMessage);
    }

    const deviceId = crypto.randomUUID();
    const established = await this.options.backendClient.completePkceCallback({
      code,
      codeVerifier: attempt.codeVerifier,
      redirectUri: attempt.redirectUri,
      mode: attempt.mode,
      deviceId,
      deepLinkPath: attempt.pendingDeepLinkPath ?? undefined,
      shownTermsVersion: attempt.shownTermsVersion
    });

    await this.acceptBackendSession(established, deviceId);
    await this.closeCallbackServer();
    return this.getSanitizedAuthState();
  }

  /** Opens the provider in the system browser and waits for the answer, for up to the attempt's lifetime. */
  async proveIdentity(input: ProveDesktopIdentityInput): Promise<ProveDesktopIdentityResult> {
    const session = this.getActiveSessionForMainProcess();
    if (!session) return { proven: false, message: 'Sign in again to continue.' };
    this.pendingAttempt?.proof?.settle({ proven: false, message: 'Confirmation was replaced by a newer request.' });
    const redirectUri = await this.ensureLoopbackCallbackServer();
    const challenge = await this.options.backendClient.startPkce({ provider: input.provider, mode: 'signin', redirectUri, promptLogin: true });
    const ttlMs = this.options.authAttemptTtlMs ?? 5 * 60 * 1000;
    const outcome = new Promise<ProveDesktopIdentityResult>((resolve) => {
      const timer = setTimeout(() => {
        this.pendingAttempt = null;
        void this.closeCallbackServer();
        resolve({ proven: false, message: 'Confirmation expired. Try again.' });
      }, ttlMs);
      this.pendingAttempt = {
        state: challenge.state, nonce: challenge.nonce, codeVerifier: challenge.codeVerifier, redirectUri, mode: 'signin',
        pendingDeepLinkPath: null, pendingInviteToken: null, expiresAtMs: this.getNowMs() + ttlMs, consumed: false,
        proof: { input, sessionToken: session.sessionToken, settle: (result) => { clearTimeout(timer); resolve(result); } }
      };
    });
    await this.options.openExternalUrl(challenge.authorizationUrl);
    return outcome;
  }

  async refreshBackendMembership(
    sessionToken: string,
    membership: DesktopEstablishedMembership | null,
    account?: { displayName?: string | null; providerIdentity?: string | null; emailVerified?: boolean }
  ): Promise<void> {
    const current = this.activeSession;
    if (!current || current.sessionToken !== sessionToken) return;
    const prev = current.activeMembership ?? null;
    const nextDisplayName = account?.displayName !== undefined ? account.displayName : (current.displayName ?? null);
    const nextProviderIdentity =
      account?.providerIdentity !== undefined ? account.providerIdentity : (current.providerIdentity ?? null);
    const scopeChanged =
      (prev?.orgId ?? null) !== (membership?.orgId ?? null) ||
      (prev?.membershipId ?? null) !== (membership?.membershipId ?? null) ||
      (prev?.role ?? null) !== (membership?.role ?? null) ||
      (prev?.isPrimaryOwner ?? null) !== (membership?.isPrimaryOwner ?? null) ||
      (prev?.orgLifecycle ?? null) !== (membership?.orgLifecycle ?? null) ||
      (prev?.activationGeneration ?? null) !== (membership?.activationGeneration ?? null) ||
      (prev?.authorizationEpoch ?? null) !== (membership?.authorizationEpoch ?? null);
    const metadataChanged =
      JSON.stringify(prev) !== JSON.stringify(membership) ||
      (account?.emailVerified ?? current.emailVerified) !== current.emailVerified ||
      (current.displayName ?? null) !== (nextDisplayName ?? null) ||
      (current.providerIdentity ?? null) !== (nextProviderIdentity ?? null);
    if (!metadataChanged) return;

    current.displayName = nextDisplayName;
    // Often confirmed after the first sign-in on this device.
    current.emailVerified = account?.emailVerified ?? current.emailVerified;
    current.providerIdentity = nextProviderIdentity;
    if (scopeChanged) {
      this.options.onLockLocalWorkspace();
      current.activeMembership = membership;
      this.persistSessionEncrypted(current);
      if (membership && ['active', 'restricted'].includes(membership.orgLifecycle)) {
        await this.options.onEstablishedSession?.({ ...current, activeMembership: membership });
      }
      return;
    }

    current.activeMembership = membership;
    this.persistSessionEncrypted(current);
  }

  // Only called in main after a successful response from the configured identity backend.
  async acceptBackendSession(established: Awaited<ReturnType<DesktopAuthBackendClient['completePkceCallback']>>,
    deviceId = crypto.randomUUID() as string): Promise<void> {
    const newSession: PersistedDesktopAuthSession = {
      sessionToken: established.sessionToken,
      accountId: established.bootstrap.account.accountId,
      canonicalEmail: established.bootstrap.account.canonicalEmail,
      displayName: established.bootstrap.account.displayName ?? null,
      providerIdentity: established.bootstrap.account.providerIdentity ?? null,
      emailVerified: established.bootstrap.account.emailVerified,
      expiresAt: established.expiresAt,
      deviceId,
      activeMembership: established.bootstrap.activeMembership ?? null
    };

    // Switch account safely: lock previous local workspace before binding a different account!
    this.options.onLockLocalWorkspace();
    this.persistSessionEncrypted(newSession);

    this.activeSession = newSession;
    this.pendingAttempt = null;
    this.status = 'authenticated';
    this.errorMessage = null;

    await this.options.onEstablishedSession?.({
      sessionToken: newSession.sessionToken,
      accountId: newSession.accountId,
      deviceId: newSession.deviceId,
      expiresAt: newSession.expiresAt,
      activeMembership: newSession.activeMembership ?? null
    });
  }

  /**
   * Authoritative desktop sign-out (§25): revokes backend session when reachable, clears protected
   * main-process token state, deletes OS-wrapped session blob, and locks local SQLite keys/caches.
   */
  async signOut(): Promise<{ signedOut: boolean; locked: boolean }> {
    const token = this.activeSession?.sessionToken;
    this.activeSession = null;
    this.pendingAttempt = null;
    this.lastPendingDeepLinkPath = null;
    this.lastPendingInviteToken = null;
    this.status = 'idle';
    this.errorMessage = null;

    await this.closeCallbackServer();
    if (fs.existsSync(this.sessionFilePath)) {
      fs.rmSync(this.sessionFilePath, { force: true });
    }
    this.options.onLockLocalWorkspace();

    if (token) {
      await this.options.backendClient.signOut(token).catch(() => undefined);
    }

    return { signedOut: true, locked: true };
  }
}
