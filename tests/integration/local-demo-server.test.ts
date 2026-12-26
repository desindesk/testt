import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { startLocalDemoServer } from '../../apps/desktop/demo-server/index';

const REDIRECT = 'http://127.0.0.1:1/auth/callback';

interface PkceStart {
  authorizationUrl: string;
  codeVerifier: string;
}
interface Established {
  sessionToken: string;
  bootstrap: { account: { emailVerified: boolean }; activeMembership?: { orgName: string } | null };
}

describe('Local Demo Edition embedded server', () => {
  const dirs: string[] = [];
  afterAll(async () => {
    for (const d of dirs) await fs.rm(d, { recursive: true, force: true });
  });

  it('signs in through the local page with PKCE, rejects foreign redirects and replays, checks passwords, and keeps data across restarts', async () => {
    const dataDir = await fs.mkdtemp(path.join(os.tmpdir(), 'cwos-local-demo-'));
    dirs.push(dataDir);
    const json = async <T = unknown>(api: string, method: string, url: string, body?: unknown, token?: string) => {
      const res = await fetch(api + url, {
        method,
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: body ? JSON.stringify(body) : undefined
      });
      return { status: res.status, body: (await res.json().catch(() => null)) as T };
    };

    let server = await startLocalDemoServer(dataDir);
    try {
      const start = (await json<PkceStart>(server.apiUrl, 'POST', '/v1/auth/pkce/start', { provider: 'google', mode: 'signup', redirectUri: REDIRECT })).body;
      const authUrl = new URL(start.authorizationUrl);

      const page = await fetch(authUrl);
      expect(page.status).toBe(200);
      expect(await page.text()).toContain('Local Demo');

      const foreign = new URL(authUrl);
      foreign.searchParams.set('redirect_uri', 'https://attacker.example/auth/callback');
      expect((await fetch(foreign)).status).toBe(400);

      const form = new URLSearchParams({
        redirect_uri: REDIRECT,
        state: authUrl.searchParams.get('state')!,
        code_challenge: authUrl.searchParams.get('code_challenge')!,
        name: 'Asha Rao',
        email: 'asha@studio.example'
      });
      const posted = await fetch(`${authUrl.origin}/authorize`, { method: 'POST', body: form, redirect: 'manual' });
      expect(posted.status).toBe(302);
      const code = new URL(posted.headers.get('location')!).searchParams.get('code')!;

      const exchange = { code, codeVerifier: start.codeVerifier, redirectUri: REDIRECT, mode: 'signin', deviceId: crypto.randomUUID() };
      const established = await json<Established>(server.apiUrl, 'POST', '/v1/auth/pkce/callback', exchange);
      expect(established.status).toBe(200);
      expect(established.body.bootstrap.account.emailVerified).toBe(true);
      expect((await json(server.apiUrl, 'POST', '/v1/auth/pkce/callback', exchange)).status).not.toBe(200);

      // Someone new who came through Sign in has not seen the terms, so nothing opens before they continue.
      expect((await json(server.apiUrl, 'POST', '/v1/orgs', { displayName: 'Demo Studio' }, established.body.sessionToken)).status).toBe(403);
      expect((await json(server.apiUrl, 'POST', '/v1/auth/accept-terms', { termsVersion: 'draft' }, established.body.sessionToken)).status).toBe(200);

      const org = await json(server.apiUrl, 'POST', '/v1/orgs', { displayName: 'Demo Studio' }, established.body.sessionToken);
      expect(org.status).toBe(201);

      // The sign-up page says that continuing accepts them, so the same sign-in from there goes straight on.
      const again = await json<{ authorizationUrl: string; codeVerifier: string }>(server.apiUrl, 'POST', '/v1/auth/pkce/start', { provider: 'google', mode: 'signup', redirectUri: REDIRECT });
      const second = new URL(again.body.authorizationUrl);
      const sent = await fetch(`${second.origin}/authorize`, { method: 'POST', redirect: 'manual', body: new URLSearchParams({
        redirect_uri: REDIRECT, state: second.searchParams.get('state')!, code_challenge: second.searchParams.get('code_challenge')!, name: 'Dev Rao', email: 'dev@studio.example'
      }) });
      const joined = await json<Established>(server.apiUrl, 'POST', '/v1/auth/pkce/callback', { code: new URL(sent.headers.get('location')!).searchParams.get('code')!, codeVerifier: again.body.codeVerifier, redirectUri: REDIRECT, mode: 'signup', shownTermsVersion: 'draft', deviceId: crypto.randomUUID() });
      expect((await json(server.apiUrl, 'POST', '/v1/orgs', { displayName: 'Second Studio' }, joined.body.sessionToken)).status).toBe(201);

      const signup = await json(server.apiUrl, 'POST', '/v1/auth/signup/email', { email: 'ben@studio.example', password: 'LocalDemo#2026', termsAccepted: true, privacyAcknowledged: true, marketingOptIn: false });
      expect(signup.status).toBe(201);
      expect((await json(server.apiUrl, 'POST', '/v1/auth/login/email', { email: 'ben@studio.example', password: 'wrong-password' })).status).toBe(401);
    } finally {
      await server.close();
    }

    // Restart on the same folder: the same person signs in again and finds their Organisation.
    server = await startLocalDemoServer(dataDir);
    try {
      const start = (await json<PkceStart>(server.apiUrl, 'POST', '/v1/auth/pkce/start', { provider: 'google', mode: 'signin', redirectUri: REDIRECT })).body;
      const authUrl = new URL(start.authorizationUrl);
      const form = new URLSearchParams({
        redirect_uri: REDIRECT,
        state: authUrl.searchParams.get('state')!,
        code_challenge: authUrl.searchParams.get('code_challenge')!,
        name: 'Asha Rao',
        email: 'ASHA@studio.example'
      });
      const posted = await fetch(`${authUrl.origin}/authorize`, { method: 'POST', body: form, redirect: 'manual' });
      const code = new URL(posted.headers.get('location')!).searchParams.get('code')!;
      const again = await json<Established>(server.apiUrl, 'POST', '/v1/auth/pkce/callback', { code, codeVerifier: start.codeVerifier, redirectUri: REDIRECT, mode: 'signin', deviceId: crypto.randomUUID() });
      expect(again.status).toBe(200);
      expect(again.body.bootstrap).toMatchObject({ nextDestination: 'workspace_home', activeMembership: { orgName: 'Demo Studio' } });
      expect((await json(server.apiUrl, 'POST', '/v1/auth/login/email', { email: 'ben@studio.example', password: 'LocalDemo#2026' })).status).toBe(200);
    } finally {
      await server.close();
    }
  }, 120_000);

  it('serves the web app and the API from one loopback address, so a browser and the desktop app share data', async () => {
    const dataDir = await fs.mkdtemp(path.join(os.tmpdir(), 'cwos-local-demo-web-'));
    dirs.push(dataDir);
    const webDistDir = await fs.mkdtemp(path.join(os.tmpdir(), 'cwos-local-demo-dist-'));
    dirs.push(webDistDir);
    await fs.mkdir(path.join(webDistDir, 'assets'));
    await fs.writeFile(
      path.join(webDistDir, 'index.html'),
      '<!doctype html><html><head><script type="module" src="./assets/app.js"></script></head><body><div id="root"></div></body></html>'
    );
    await fs.writeFile(path.join(webDistDir, 'assets', 'app.js'), 'console.log("app")');

    const server = await startLocalDemoServer(dataDir, { webDistDir });
    try {
      expect(server.webServed).toBe(true);
      expect(new URL(server.apiUrl).hostname).toBe('127.0.0.1');
      const html = { headers: { Accept: 'text/html' } };
      expect(await (await fetch(`${server.apiUrl}/`, html)).text()).toContain('<div id="root">');
      const nested = await (await fetch(`${server.apiUrl}/auth/callback?code=x&state=y`, html)).text();
      expect(nested).toContain('<div id="root">');
      // Relative assets must resolve from the root on nested routes.
      expect(nested).toContain('<head><base href="/">');
      expect((await fetch(`${server.apiUrl}/assets/app.js`)).status).toBe(200);
      expect((await fetch(`${server.apiUrl}/assets/..%2f..%2fpgdata`)).status).not.toBe(200);
      const health = (await (await fetch(`${server.apiUrl}/v1/health`, html)).json()) as { dbConnected: boolean };
      expect(health.dbConnected).toBe(true);

      // The browser's own sign-in callback is accepted; foreign ones still are not.
      const browserRedirect = `${server.apiUrl}/auth/callback`;
      const start = (await (
        await fetch(`${server.apiUrl}/v1/auth/pkce/start`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ provider: 'google', mode: 'signin', redirectUri: browserRedirect })
        })
      ).json()) as PkceStart;
      expect((await fetch(start.authorizationUrl)).status).toBe(200);
    } finally {
      await server.close();
    }
  }, 120_000);
});
