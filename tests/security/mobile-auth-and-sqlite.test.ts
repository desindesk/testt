import { describe, expect, it } from 'vitest';
import {
  InMemoryMobileSqliteDriver,
  MemoryMobileSecureVault,
  MobileAuthService,
  MobileBackendAuthGateway,
  MobileOfflinePersistenceService,
  parseMobileAppUrl
} from '@cwos/mobile';

describe('Mobile Capacitor Auth, Deep-Link Sanitization & Native SQLite Lock (MOBILE-01)', () => {
  it('sanitizes custom-scheme Capacitor URLs and blocks open-redirect or untrusted schemes', () => {
    expect(parseMobileAppUrl('com.creativeworkos.app://auth/callback?code=abc&state=st1')).toEqual({
      kind: 'auth_callback',
      code: 'abc',
      state: 'st1',
      error: undefined
    });

    expect(parseMobileAppUrl('com.creativeworkos.app://invite?token=cwos_inv_123')).toEqual({
      kind: 'invite',
      inviteToken: 'cwos_inv_123'
    });

    expect(
      parseMobileAppUrl(
        'com.creativeworkos.app://projects/44444444-4444-4444-8444-444444444441/work-space'
      )
    ).toEqual({
      kind: 'deep_link',
      deepLinkPath: '/projects/44444444-4444-4444-8444-444444444441/work-space'
    });

    expect(parseMobileAppUrl('javascript:alert(1)').kind).toBe('ignored');
    expect(parseMobileAppUrl('ftp://evil.example/projects').kind).toBe('ignored');
  });

  it('drives PKCE system-browser flow, blocks state tampering & replay, and wipes vault/SQLite on Sign out', async () => {
    let openedUrl = '';
    let capturedStart: {
      codeChallenge: string;
      state: string;
      redirectUri: string;
    } | null = null;
    let nowMs = 1_700_000_000_000;

    const gateway: MobileBackendAuthGateway = {
      async startPkce(input) {
        capturedStart = {
          codeChallenge: input.codeChallenge,
          state: input.state,
          redirectUri: input.redirectUri
        };
        openedUrl = '';
        return {
          authorizationUrl: `https://auth0.example/authorize?state=${encodeURIComponent(input.state)}&code_challenge=${encodeURIComponent(input.codeChallenge)}`
        };
      },
      async completePkceCallback(input) {
        expect(input.code).toBe('mobile_code_1');
        expect(input.codeVerifier.length).toBeGreaterThanOrEqual(40);
        return {
          sessionToken: 'cwos_sess_mobile_secret',
          expiresAt: new Date(nowMs + 86_400_000).toISOString(),
          accountId: '22222222-2222-4222-8222-222222222221',
          canonicalEmail: 'architect@studio.test',
          emailVerified: true
        };
      },
      async signOut() {
        return;
      }
    };

    const browser = {
      async openSystemBrowser(url: string) {
        openedUrl = url;
      },
      async closeSystemBrowser() {
        return;
      }
    };

    const vault = new MemoryMobileSecureVault();
    const driver = new InMemoryMobileSqliteDriver();
    const sqlite = new MobileOfflinePersistenceService(driver);
    const service = new MobileAuthService(gateway, browser, vault, sqlite, {
      nowMs: () => nowMs
    });

    service.captureInboundUrl('com.creativeworkos.app://projects/44444444-4444-4444-8444-444444444441/work-space');
    const startedState = await service.startProviderSignIn({
      method: 'google',
      mode: 'signin'
    });
    expect(startedState.status).toBe('awaiting_browser');
    expect(openedUrl).toContain('https://auth0.example/authorize');
    expect(capturedStart!.redirectUri).toBe('com.creativeworkos.app://auth/callback');

    // Forged state fails and consumes pending attempt
    const tampered = await service.handleCallbackUrl(
      'com.creativeworkos.app://auth/callback?code=evil&state=wrong-state'
    );
    expect(tampered.status).toBe('signed_out');
    expect(tampered.error).toContain('state verification failed');

    // Start valid attempt and test 10-minute expiry guard
    await service.startProviderSignIn({ method: 'microsoft', mode: 'signup' });
    nowMs += 11 * 60 * 1000;
    const expired = await service.handleCallbackUrl(
      `com.creativeworkos.app://auth/callback?code=c&state=${encodeURIComponent(capturedStart!.state)}`
    );
    expect(expired.status).toBe('signed_out');
    expect(expired.error).toContain('expired');

    // Complete valid PKCE handshake cleanly
    await service.startProviderSignIn({ method: 'google', mode: 'signin' });
    const signedIn = await service.handleCallbackUrl(
      `com.creativeworkos.app://auth/callback?code=mobile_code_1&state=${encodeURIComponent(capturedStart!.state)}`
    );
    expect(signedIn.status).toBe('signed_in');
    expect(signedIn.canonicalEmail).toBe('architect@studio.test');
    expect(signedIn.pendingDeepLink).toBe('/projects/44444444-4444-4444-8444-444444444441/work-space');
    expect(await service.getStoredSessionToken()).toBe('cwos_sess_mobile_secret');

    // Replay of already-consumed callback rejects
    const replay = await service.handleCallbackUrl(
      `com.creativeworkos.app://auth/callback?code=mobile_code_1&state=${encodeURIComponent(capturedStart!.state)}`
    );
    expect(replay.status).toBe('signed_out');
    expect(replay.error).toContain('already consumed');

    // Sign-out wipes secure vault token AND locks Mobile SQLite offline service
    const signedOut = await service.signOut();
    expect(signedOut.status).toBe('signed_out');
    expect(await service.getStoredSessionToken()).toBeNull();
    await expect(
      sqlite.saveDraftAndEnqueue({
        accountId: '22222222-2222-4222-8222-222222222221',
        orgId: '11111111-1111-4111-8111-111111111111',
        deviceId: '00000000-0000-4000-8000-000000000001',
        activationGeneration: 1,
        orgLifecycle: 'active',
        lease: null,
        recordKind: 'project',
        recordId: '44444444-4444-4444-8444-444444444441',
        projectId: '44444444-4444-4444-8444-444444444441',
        title: 'Blocked Draft',
        content: 'Blocked',
        baseRevision: 1
      })
    ).rejects.toThrow(/locked/i);
  });
});
