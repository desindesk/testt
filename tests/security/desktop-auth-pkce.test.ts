import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { DESKTOP_IPC_CHANNELS } from '@cwos/desktop-contracts';
import {
  DesktopAuthBackendClient,
  DesktopAuthService,
  DesktopIpcBroker,
  EphemeralTestKeyProvider,
  FileOperationsBroker,
  LocalSqliteStore,
  SafeStorageBackend,
  SourceCapabilityRegistry
} from '../../apps/desktop/main/index';

function createMemorySafeStorage(available = true): SafeStorageBackend {
  const key = crypto.randomBytes(32);
  return {
    isEncryptionAvailable: () => available,
    encryptString(plainText: string): Buffer {
      const iv = crypto.randomBytes(12);
      const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
      const enc = Buffer.concat([cipher.update(plainText, 'utf8'), cipher.final()]);
      return Buffer.concat([iv, cipher.getAuthTag(), enc]);
    },
    decryptString(blob: Buffer): string {
      const iv = blob.subarray(0, 12);
      const tag = blob.subarray(12, 28);
      const data = blob.subarray(28);
      const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
      decipher.setAuthTag(tag);
      return Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
    }
  };
}

describe('Electron Main-Process PKCE Auth, Callback Security & Sign-Out Lock (§23 / §40)', () => {
  it('executes PKCE callback in main process, hides raw tokens from renderer, blocks invalid/replay/expired callbacks, and locks SQLite on sign-out', async () => {
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'cwos-desk-auth-'));
    const store = new LocalSqliteStore(':memory:', new EphemeralTestKeyProvider());
    const registry = new SourceCapabilityRegistry();
    const opsBroker = new FileOperationsBroker(registry, store);
    const safeStorage = createMemorySafeStorage(true);

    let nowMs = 1_800_000_000_000;
    const openedUrls: string[] = [];
    const signedOutTokens: string[] = [];
    const callbackInputs: Array<Record<string, unknown>> = [];

    const mockBackend: DesktopAuthBackendClient = {
      async startPkce(input) {
        const challenge = crypto.randomBytes(32).toString('base64url');
        const state = 'state-' + crypto.randomBytes(8).toString('hex');
        return {
          authorizationUrl: `https://auth0.example/authorize?state=${state}&code_challenge=${challenge}&redirect_uri=${encodeURIComponent(input.redirectUri)}`,
          codeVerifier: 'verifier-secret-min-32-chars-' + crypto.randomBytes(8).toString('hex'),
          state,
          nonce: 'nonce-1'
        };
      },
      async proveIdentity() {
        return { proven: false, message: 'not used here' };
      },
      async completePkceCallback(input) {
        callbackInputs.push(input);
        return {
          sessionToken: `cwos_sess_secret_${input.code}`,
          expiresAt: new Date(nowMs + 3600_000).toISOString(),
          bootstrap: {
            account: {
              accountId: '22222222-2222-4222-8222-222222222221',
              canonicalEmail: 'asha@studio.test',
              emailVerified: true
            }
          }
        };
      },
      async signOut(token) {
        signedOutTokens.push(token);
      }
    };

    const authService = new DesktopAuthService({
      storageDirectory: tmpDir,
      safeStorage,
      openExternalUrl: async (url) => {
        openedUrls.push(url);
      },
      backendClient: mockBackend,
      onLockLocalWorkspace: () => store.lockSession(),
      protocolRedirectUri: 'creativeworkos://auth/callback',
      authAttemptTtlMs: 60_000,
      nowMs: () => nowMs
    });

    const trustedOrigin = 'file:///app/web/dist/index.html';
    const broker = new DesktopIpcBroker(
      [trustedOrigin],
      store,
      registry,
      opsBroker,
      {
        promptFolderSelection: async () => ({ cancelled: true }),
        openPathWithOs: async () => ({ opened: true })
      },
      authService
    );

    // 1. Start desktop auth via narrow IPC bridge -> opens system browser
    const started = (await broker.dispatch(
      DESKTOP_IPC_CHANNELS.START_DESKTOP_AUTH,
      { senderOriginUrl: trustedOrigin },
      { provider: 'google', mode: 'signin', deepLinkPath: '/projects/44444444-4444-4444-8444-444444444441/work-space' }
    )) as Record<string, unknown>;
    expect(started.status).toBe('awaiting_browser');
    expect(started).not.toHaveProperty('codeVerifier');
    expect(openedUrls).toHaveLength(1);

    const parsedAuthUrl = new URL(openedUrls[0]!);
    const issuedState = parsedAuthUrl.searchParams.get('state')!;

    // 2. Reject invalid state mismatch
    await expect(
      authService.handleCallbackUrl(`creativeworkos://auth/callback?code=c1&state=wrong-state`)
    ).rejects.toThrow(/state mismatch/);

    // 3. Complete valid callback -> verifies token, encrypts session via safeStorage, omits raw token from renderer summary
    const completed = await authService.handleCallbackUrl(
      `creativeworkos://auth/callback?code=authcode-ok&state=${issuedState}`
    );
    expect(completed.status).toBe('authenticated');
    expect(completed.authenticated).toBe(true);
    expect(completed.canonicalEmail).toBe('asha@studio.test');
    expect(JSON.stringify(completed)).not.toContain('cwos_sess_secret');
    // No provider callback may claim the terms were accepted: the person is asked in the app afterwards (UX-031).
    expect(callbackInputs[0]).not.toHaveProperty('termsAccepted');

    // 4. Reject duplicate callback replay
    await expect(
      authService.handleCallbackUrl(`creativeworkos://auth/callback?code=authcode-ok&state=${issuedState}`)
    ).rejects.toThrow();

    // 5. Simulate unlocked local workspace session -> verify sign-out locks SQLite & wipes .enc file!
    store.unlockSession({
      accountId: '22222222-2222-4222-8222-222222222221',
      orgId: '11111111-1111-4111-8111-111111111111',
      deviceId: '55555555-5555-4555-8555-555555555551',
      activationGeneration: 1,
      orgLifecycle: 'active',
      knownRevoked: false
    });
    expect(store.isLocked()).toBe(false);

    const signOutRes = (await broker.dispatch(
      DESKTOP_IPC_CHANNELS.SIGN_OUT_DESKTOP,
      { senderOriginUrl: trustedOrigin },
      undefined
    )) as { signedOut: boolean; locked: boolean };
    expect(signOutRes).toEqual({ signedOut: true, locked: true });
    expect(store.isLocked()).toBe(true);
    expect(signedOutTokens).toContain('cwos_sess_secret_authcode-ok');

    // 6. Browser cancellation & expired attempt handling
    await authService.startAuth({ provider: 'microsoft', mode: 'signin' });
    const cancelUrl = new URL(openedUrls[1]!);
    const cancelled = await authService.handleCallbackUrl(
      `creativeworkos://auth/callback?error=access_denied&state=${cancelUrl.searchParams.get('state')}`
    );
    expect(cancelled.status).toBe('cancelled');
    expect(cancelled.authenticated).toBe(false);

    await authService.startAuth({ provider: 'google', mode: 'signin' });
    const expUrl = new URL(openedUrls[2]!);
    nowMs += 120_000;
    await expect(
      authService.handleCallbackUrl(
        `creativeworkos://auth/callback?code=late&state=${expUrl.searchParams.get('state')}`
      )
    ).rejects.toThrow(/expired/);

    // 6b. Desktop sign-up does not claim acceptance either
    const signupAuth = new DesktopAuthService({
      storageDirectory: tmpDir,
      safeStorage,
      openExternalUrl: async (url) => {
        openedUrls.push(url);
      },
      backendClient: mockBackend,
      onLockLocalWorkspace: () => undefined,
      protocolRedirectUri: 'creativeworkos://auth/callback',
      nowMs: () => nowMs
    });
    await signupAuth.startAuth({ provider: 'email', mode: 'signup' });
    const signupState = new URL(openedUrls[openedUrls.length - 1]!).searchParams.get('state')!;
    await signupAuth.handleCallbackUrl(`creativeworkos://auth/callback?code=signup-ok&state=${signupState}`);
    expect(callbackInputs[callbackInputs.length - 1]).toMatchObject({ mode: 'signup' });
    expect(callbackInputs[callbackInputs.length - 1]).not.toHaveProperty('termsAccepted');

    // 6c. Loopback callback (no protocol handler) answers the browser instead of deadlocking on server close
    const loopbackAuth = new DesktopAuthService({
      storageDirectory: tmpDir,
      safeStorage,
      openExternalUrl: async (url) => {
        openedUrls.push(url);
      },
      backendClient: mockBackend,
      onLockLocalWorkspace: () => undefined,
      nowMs: () => nowMs
    });
    await loopbackAuth.startAuth({ provider: 'google', mode: 'signin' });
    const loopUrl = new URL(openedUrls[openedUrls.length - 1]!);
    const loopCallback = new URL(loopUrl.searchParams.get('redirect_uri')!);
    expect(loopCallback.hostname).toBe('127.0.0.1');
    loopCallback.searchParams.set('code', 'loop-ok');
    loopCallback.searchParams.set('state', loopUrl.searchParams.get('state')!);
    const loopRes = await fetch(loopCallback, { signal: AbortSignal.timeout(5000) });
    expect(loopRes.status).toBe(200);
    expect(await loopRes.text()).toContain('Sign-in complete');

    // 7. Refuses start when OS safeStorage is unavailable
    const unavailableAuth = new DesktopAuthService({
      storageDirectory: tmpDir,
      safeStorage: createMemorySafeStorage(false),
      openExternalUrl: async () => undefined,
      backendClient: mockBackend,
      onLockLocalWorkspace: () => undefined,
      protocolRedirectUri: 'creativeworkos://auth/callback'
    });
    await expect(unavailableAuth.startAuth({ provider: 'google', mode: 'signin' })).rejects.toThrow(
      /OS secure storage is unavailable/
    );

    // 8. A session that ran out gives no access to the server. It still says whose work is here, until someone signs out.
    await signupAuth.refreshBackendMembership(signupAuth.getActiveSessionForMainProcess()!.sessionToken, null, { emailVerified: true });
    nowMs = Date.parse(signupAuth.getSanitizedAuthState().expiresAt!) + 1000;
    const later = new DesktopAuthService({
      storageDirectory: tmpDir, safeStorage, openExternalUrl: async () => undefined, backendClient: mockBackend, onLockLocalWorkspace: () => undefined,
      protocolRedirectUri: 'creativeworkos://auth/callback', nowMs: () => nowMs
    });
    expect(later.getActiveSessionForMainProcess()).toBeNull();
    expect(later.getSanitizedAuthState()).toMatchObject({ status: 'expired', authenticated: false, emailVerified: true });
    expect(later.getKnownIdentity()).toMatchObject({ accountId: later.getSanitizedAuthState().accountId });
    expect(later.getKnownIdentity()).not.toHaveProperty('sessionToken');
    await later.signOut();
    expect(later.getKnownIdentity()).toBeNull();

    store.close();
    await fs.rm(tmpDir, { recursive: true, force: true });
  });
});
