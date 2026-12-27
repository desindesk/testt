import { INestApplication } from '@nestjs/common';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import type { PostAuthBootstrapResponse } from '@cwos/api-contracts';
import { DatabaseService, TestHmacIdentityAdapter, createConfiguredNestApp } from '@cwos/api';
import { invokeNestHttp } from './http-harness';

describe('Terms acceptance (UX-031) and first sign-in guide (UX-007)', () => {
  let app: INestApplication;
  let db: DatabaseService;
  const adapter = new TestHmacIdentityAdapter('terms-and-guide-secret-min-32-chars!!');

  beforeAll(async () => {
    db = new DatabaseService();
    await db.init();
    app = await createConfiguredNestApp({ identityAdapter: adapter, databaseService: db });
    await app.init();
  });
  afterAll(() => app.close());
  afterEach(() => { delete process.env.CWOS_TERMS_VERSION; });

  const call = async (method: string, path: string, token?: string, body?: unknown) => {
    const res = await invokeNestHttp(app, path, {
      method,
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body)
    });
    return { status: res.status, body: await res.json<Record<string, unknown>>().catch(() => ({})) };
  };
  const signIn = async (sub: string, mode: 'signin' | 'signup' = 'signin') => {
    const bearerToken = adapter.signToken({ issuer: 'https://idp.test', providerSubject: sub, email: `${sub.split('|')[1]}@studio.test`, emailVerified: true });
    // An older app may still claim acceptance. The server must ignore it.
    const { body } = await call('POST', '/v1/auth/session/establish', undefined, { bearerToken, mode, termsAccepted: true, privacyAcknowledged: true });
    return body as unknown as { sessionToken: string; bootstrap: PostAuthBootstrapResponse };
  };
  const rows = async (accountId: string) =>
    (await db.query<{ terms_version: string; accepted_at: string }>('SELECT terms_version, accepted_at::text FROM terms_acceptances WHERE account_id = $1 ORDER BY accepted_at', [accountId])).rows;

  it('opens nothing for a Google or Microsoft account until the terms are accepted, then never asks again for that version', async () => {
    for (const sub of ['google-oauth2|g1', 'windowslive|m1']) {
      const { sessionToken, bootstrap } = await signIn(sub, 'signup');
      expect(bootstrap.nextDestination).toBe('terms_required');
      expect(bootstrap.terms?.version).toBe('draft');
      expect(bootstrap.activeMembership).toBeNull();
      expect(await rows(bootstrap.account.accountId)).toEqual([]);

      for (const [method, path] of [['GET', '/v1/projects'], ['POST', '/v1/orgs'], ['GET', '/v1/sync/bootstrap'], ['GET', '/v1/profile/preferences'], ['GET', '/v1/chat/conversations'], ['GET', '/V1/AUTH/../v1/projects']] as const) {
        const denied = await call(method, path, sessionToken, method === 'POST' ? { displayName: 'Too early' } : undefined);
        expect([403, 404], path).toContain(denied.status);
      }
      expect((await call('GET', '/v1/projects', sessionToken)).body.code).toBe('TERMS_REQUIRED');

      expect((await call('POST', '/v1/auth/accept-terms', sessionToken, { termsVersion: 'some-other-version' })).status).toBe(409);
      expect((await call('POST', '/v1/auth/accept-terms', undefined, { termsVersion: 'draft' })).status).toBe(401);
      expect(await rows(bootstrap.account.accountId)).toEqual([]);

      expect((await call('POST', '/v1/auth/accept-terms', sessionToken, { termsVersion: 'draft' })).status).toBe(200);
      const [first] = await rows(bootstrap.account.accountId);
      expect((await call('POST', '/v1/auth/accept-terms', sessionToken, { termsVersion: 'draft' })).status).toBe(200);
      expect(await rows(bootstrap.account.accountId)).toEqual([first]);

      expect((await call('POST', '/v1/orgs', sessionToken, { displayName: 'Studio' })).status).toBe(201);
      expect((await signIn(sub)).bootstrap.nextDestination).toBe('workspace_home');
    }
  });

  it('takes signing up as acceptance only of the version the sign-up page showed', async () => {
    const signUp = async (sub: string, extra: object) => {
      const bearerToken = adapter.signToken({ issuer: 'https://idp.test', providerSubject: sub, email: `${sub.split('|')[1]}@studio.test`, emailVerified: true });
      return (await call('POST', '/v1/auth/session/establish', undefined, { bearerToken, ...extra })).body as unknown as { bootstrap: PostAuthBootstrapResponse };
    };
    const { bootstrap } = await signUp('google-oauth2|shown', { mode: 'signup', shownTermsVersion: 'draft' });
    expect(bootstrap.nextDestination).toBe('no_active_org');
    expect((await rows(bootstrap.account.accountId)).map((r) => r.terms_version)).toEqual(['draft']);
    for (const [sub, extra] of [['google-oauth2|stale', { mode: 'signup', shownTermsVersion: 'older' }], ['google-oauth2|wrongpage', { mode: 'signin', shownTermsVersion: 'draft' }]] as const) {
      const other = (await signUp(sub, extra)).bootstrap;
      expect(other.nextDestination).toBe('terms_required');
      expect(await rows(other.account.accountId)).toEqual([]);
    }
  });

  it('records nothing when a person declines, and asks again next time', async () => {
    const { sessionToken, bootstrap } = await signIn('google-oauth2|decliner');
    expect((await call('POST', '/v1/auth/sign-out', sessionToken)).status).toBe(200);
    expect((await call('GET', '/v1/auth/bootstrap', sessionToken)).status).toBe(401);
    expect(await rows(bootstrap.account.accountId)).toEqual([]);
    expect((await signIn('google-oauth2|decliner')).bootstrap.nextDestination).toBe('terms_required');
  });

  it('closes an open workspace when a new version is published, and keeps the earlier record', async () => {
    const { sessionToken, bootstrap } = await signIn('google-oauth2|versions');
    await call('POST', '/v1/auth/accept-terms', sessionToken, { termsVersion: 'draft' });
    await call('POST', '/v1/orgs', sessionToken, { displayName: 'Version Studio' });
    expect((await call('GET', '/v1/projects', sessionToken)).status).toBe(200);

    process.env.CWOS_TERMS_VERSION = '2027-01';
    expect((await call('GET', '/v1/projects', sessionToken)).status).toBe(403);
    expect((await call('GET', '/v1/auth/bootstrap', sessionToken)).body.nextDestination).toBe('terms_required');
    await call('POST', '/v1/auth/accept-terms', sessionToken, { termsVersion: '2027-01' });
    expect((await call('GET', '/v1/projects', sessionToken)).status).toBe(200);
    expect((await rows(bootstrap.account.accountId)).map((r) => r.terms_version)).toEqual(['draft', '2027-01']);
  });

  it('keeps guide progress and the on/off choice with the account, and restarts on request', async () => {
    const a = await signIn('google-oauth2|guide');
    await call('POST', '/v1/auth/accept-terms', a.sessionToken, { termsVersion: 'draft' });
    const guide = async (token: string) => (await call('GET', '/v1/profile/preferences', token)).body.onboarding;
    const save = (onboarding: unknown) => call('PATCH', '/v1/profile/preferences', a.sessionToken, { onboarding });
    expect(await guide(a.sessionToken)).toEqual({ enabled: true, guide: 'new', step: 0, tipsSeen: [] });

    await save({ guide: 'active', step: 3 });
    await save({ tipsSeen: ['projects'] });
    // Another device signs in to the same account and finds the same place.
    const second = await signIn('google-oauth2|guide');
    expect(await guide(second.sessionToken)).toEqual({ enabled: true, guide: 'active', step: 3, tipsSeen: ['projects'] });

    await save({ enabled: false });
    // Changing another preference leaves the guide alone.
    await call('PATCH', '/v1/profile/preferences', a.sessionToken, { appearanceMode: 'dark' });
    expect(await guide(a.sessionToken)).toMatchObject({ enabled: false, step: 3 });
    await save({ enabled: true, guide: 'active', step: 0, tipsSeen: [] });
    expect(await guide(a.sessionToken)).toEqual({ enabled: true, guide: 'active', step: 0, tipsSeen: [] });
    expect((await save({ guide: 'anything' })).status).toBe(400);

    const other = await signIn('google-oauth2|someone-else');
    await call('POST', '/v1/auth/accept-terms', other.sessionToken, { termsVersion: 'draft' });
    expect(await guide(other.sessionToken)).toMatchObject({ guide: 'new' });
  });
});
