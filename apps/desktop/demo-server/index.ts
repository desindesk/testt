/**
 * Creative Work OS — Local Demo Edition embedded server.
 *
 * Email sign-up has no mail delivery here: the sign-up screen's existing "Verify now" button (shown when no
 * email provider is configured) confirms the address in one click.
 *
 * Runs the real API (NestJS + migrations) on an embedded PGlite database stored on this computer,
 * plus a minimal LOCAL-ONLY sign-in provider standing in for Auth0. Single computer, single studio,
 * no sync to anyone else. NOT for production or real studio data: anyone using this computer can sign in.
 *
 * Launched by the desktop main process via Electron utilityProcess (see main/local-demo.ts), or
 * standalone for testing: `node index.js <dataDir> [webDistDir]` prints `CWOS_LOCAL_DEMO_READY <apiUrl>`.
 *
 * When given the web build, the same address also serves the web app, so a browser on this computer and the
 * desktop app use the same server and database (and see each other's changes).
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import { DatabaseService, JsonWebKeyWithKid, createConfiguredNestApp } from '@cwos/api';
import { STUDIO_ORGS, uuid } from '../main/populate/studio-list';
import { buildPopulatedAccounts, POPULATED_PASSWORD, seedStudioPopulateDatabase } from './studio-populate-seed';
import { addFeesFolder, fillPopulatedStudios, type LinkedSample } from './studio-populate-fill';

/** Fixed so the browser address stays the same between launches; a free port is used if it's taken. */
export const LOCAL_DEMO_PREFERRED_PORT = 47321;

interface StoredUser {
  userId: string;
  salt: string;
  hash: string;
}

interface ParentPortLike {
  postMessage(message: unknown): void;
  on(event: 'message', listener: (event: { data: unknown }) => void): void;
}

const parentPort = (process as unknown as { parentPort?: ParentPortLike }).parentPort;
const KID = 'local-demo-rsa-1';
const AUDIENCE = 'https://local-demo.creativeworkos.invalid/v1';
const CLIENT_ID = 'cwos-local-demo';
// Constant across launches: the API keys identities by issuer, and the sign-in port changes every launch.
const ISSUER = 'https://local-demo.creativeworkos.invalid/';

function signRs256Jwt(payload: Record<string, unknown>, privateKey: crypto.KeyObject): string {
  const h = Buffer.from(JSON.stringify({ alg: 'RS256', kid: KID, typ: 'JWT' }), 'utf8').toString('base64url');
  const p = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.sign('RSA-SHA256', Buffer.from(`${h}.${p}`, 'utf8'), privateKey).toString('base64url');
  return `${h}.${p}.${sig}`;
}

const hashPassword = (password: string, salt: string) => crypto.scryptSync(password, salt, 64).toString('hex');

/**
 * Same email always maps to the same local identity, so signing in again after a restart finds the same account.
 * `auth0|` form matches how the API stores database (email/password) identities.
 */
const localSubjectForEmail = (email: string) =>
  `auth0|local-demo-${crypto.createHash('sha256').update(email).digest('hex').slice(0, 24)}`;

const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/** Only loopback redirect targets are accepted: the desktop app's callback listener or the locally served web app. */
function isLoopbackRedirect(raw: string | null): raw is string {
  if (!raw) return false;
  try {
    const u = new URL(raw);
    return u.protocol === 'http:' && (u.hostname === '127.0.0.1' || u.hostname === 'localhost') && u.pathname === '/auth/callback';
  } catch {
    return false;
  }
}

function signInPage(params: URLSearchParams, error?: string): string {
  const hidden = ['redirect_uri', 'state', 'code_challenge', 'screen_hint']
    .map((k) => `<input type="hidden" name="${k}" value="${escapeHtml(params.get(k) ?? '')}">`)
    .join('');
  const signup = params.get('screen_hint') === 'signup';
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Creative Work OS — Local Demo sign-in</title>
<meta name="viewport" content="width=device-width,initial-scale=1">
<style>body{font-family:system-ui,Segoe UI,sans-serif;background:#f8fafc;color:#0f172a;display:flex;justify-content:center;padding:48px 16px}
main{background:#fff;border:1px solid #e2e8f0;border-radius:12px;padding:28px;max-width:400px;width:100%}
h1{font-size:18px;margin:0 0 6px}p{font-size:13px;color:#475569;margin:0 0 16px}label{display:block;font-size:13px;margin:12px 0 4px}
input[type=text],input[type=email]{width:100%;box-sizing:border-box;padding:9px 10px;border:1px solid #cbd5e1;border-radius:8px;font:inherit}
button{margin-top:18px;width:100%;padding:10px;border:0;border-radius:8px;background:#2563eb;color:#fff;font:inherit;font-weight:600;cursor:pointer}
.note{margin-top:16px;padding:10px;border-radius:8px;background:#fef3c7;color:#92400e;font-size:12px}.err{color:#991b1b;font-size:13px}</style></head>
<body><main><h1>${signup ? 'Create your local demo account' : 'Sign in to the Local Demo'}</h1>
<p>This computer runs its own private Creative Work OS. Enter the name and email you want to use.</p>
${error ? `<p class="err">${escapeHtml(error)}</p>` : ''}
<form method="post" action="/authorize">${hidden}
<label for="name">Your name</label><input id="name" name="name" type="text" maxlength="120" required autofocus>
<label for="email">Email</label><input id="email" name="email" type="email" maxlength="200" required>
<button type="submit">Continue to Creative Work OS</button></form>
<div class="note">Local Demo Edition: single computer, no password, no syncing. Anyone using this computer can sign in. Do not use for real client data.</div>
</main></body></html>`;
}

async function readBody(req: http.IncomingMessage): Promise<string> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const c of req) {
    size += (c as Buffer).length;
    if (size > 64 * 1024) throw new Error('Request too large');
    chunks.push(c as Buffer);
  }
  return Buffer.concat(chunks).toString('utf8');
}

export async function startLocalDemoServer(
  dataDir: string,
  options: { webDistDir?: string; port?: number; onProgress?: (text: string) => void } = {}
): Promise<{ apiUrl: string; webServed: boolean; close: () => Promise<void> }> {
  fs.mkdirSync(dataDir, { recursive: true });
  const usersFile = path.join(dataDir, 'local-users.json');
  const users: Record<string, StoredUser> = fs.existsSync(usersFile)
    ? (JSON.parse(fs.readFileSync(usersFile, 'utf8')) as Record<string, StoredUser>)
    : {};
  const saveUsers = () => {
    const tmp = `${usersFile}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(users), 'utf8');
    fs.renameSync(tmp, usersFile);
  };

  // Signing keys only protect the hand-off from this sign-in page to the local API, so a fresh pair per launch is enough.
  const kp = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
  const jwk: JsonWebKeyWithKid = {
    ...(kp.publicKey.export({ format: 'jwk' }) as crypto.JsonWebKey),
    kid: KID,
    alg: 'RS256',
    use: 'sig',
    kty: 'RSA'
  };
  const codes = new Map<string, { codeChallenge: string; sub: string; email: string; name: string; expiresAt: number }>();
  let oidcBaseUrl = '';
  // Only this process knows these. They let the API change a local user's password or email.
  const managementSecret = crypto.randomBytes(24).toString('hex');
  const managementToken = crypto.randomBytes(24).toString('hex');

  const issueToken = (sub: string, email: string, name?: string, audience = AUDIENCE) => {
    const now = Math.floor(Date.now() / 1000);
    return signRs256Jwt(
      { iss: ISSUER, sub, aud: audience, email, email_verified: true, ...(name ? { name } : {}), iat: now, exp: now + 900, auth_time: now },
      kp.privateKey
    );
  };
  const json = (res: http.ServerResponse, status: number, body: unknown) => {
    res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify(body));
  };

  const db = new DatabaseService();
  await db.init({ pgliteDataDir: path.join(dataDir, 'pgdata') });
  const populated = process.env.CWOS_POPULATE_STUDIO === '1' || process.argv.includes('--populate');
  const samplesFile = path.join(dataDir, 'sample-folders.json');
  if (populated) {
    const seedRes = await seedStudioPopulateDatabase(db, dataDir);
    if (seedRes.seeded) {
      // The seed wrote its accounts after `users` was read, so load them before anyone signs in.
      Object.assign(users, JSON.parse(fs.readFileSync(usersFile, 'utf8')) as Record<string, StoredUser>);
      console.info('[creative-os-populate] seeded studio QA dataset:', JSON.stringify(seedRes.counts));
    }
  }

  const signInServer = http.createServer((req, res) => {
    void (async () => {
      try {
        const url = new URL(req.url ?? '/', oidcBaseUrl || 'http://127.0.0.1');

        if (req.method === 'GET' && url.pathname === '/.well-known/jwks.json') {
          json(res, 200, { keys: [jwk] });
          return;
        }

        if (url.pathname === '/authorize') {
          if (req.method === 'GET') {
            if (!isLoopbackRedirect(url.searchParams.get('redirect_uri'))) {
              res.writeHead(400, { 'Content-Type': 'text/plain' }).end('Invalid sign-in request.');
              return;
            }
            res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
            res.end(signInPage(url.searchParams));
            return;
          }
          if (req.method === 'POST') {
            const form = new URLSearchParams(await readBody(req));
            const redirectUri = form.get('redirect_uri');
            if (!isLoopbackRedirect(redirectUri)) {
              res.writeHead(400, { 'Content-Type': 'text/plain' }).end('Invalid sign-in request.');
              return;
            }
            const email = (form.get('email') ?? '').trim().toLowerCase();
            const name = (form.get('name') ?? '').trim().slice(0, 120);
            if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !name) {
              res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
              res.end(signInPage(form, 'Enter your name and a valid email address.'));
              return;
            }
            const code = `local_${crypto.randomBytes(24).toString('hex')}`;
            codes.set(code, {
              codeChallenge: form.get('code_challenge') ?? '',
              sub: localSubjectForEmail(email),
              email,
              name,
              expiresAt: Date.now() + 5 * 60_000
            });
            const target = new URL(redirectUri);
            target.searchParams.set('code', code);
            target.searchParams.set('state', form.get('state') ?? '');
            res.writeHead(302, { Location: target.toString() });
            res.end();
            return;
          }
        }

        if (req.method !== 'POST' && req.method !== 'PATCH') {
          res.writeHead(404).end();
          return;
        }
        const raw = await readBody(req);
        const body = (raw ? JSON.parse(raw) : {}) as Record<string, string>;

        if (url.pathname === '/dbconnections/signup') {
          const email = (body.email ?? '').trim().toLowerCase();
          if (!email || users[email] || (body.password ?? '').length < 8) {
            json(res, 400, { code: 'invalid_signup' });
            return;
          }
          const salt = crypto.randomBytes(16).toString('hex');
          users[email] = { userId: localSubjectForEmail(email), salt, hash: hashPassword(body.password!, salt) };
          saveUsers();
          json(res, 200, { _id: users[email].userId, email, email_verified: false });
          return;
        }

        if (req.method === 'PATCH' && url.pathname.startsWith('/api/v2/users/')) {
          const userId = decodeURIComponent(url.pathname.slice('/api/v2/users/'.length));
          const email = Object.keys(users).find((key) => users[key]!.userId === userId);
          const next = (body.email ?? email ?? '').trim().toLowerCase();
          if (req.headers.authorization !== `Bearer ${managementToken}` || !email || (next !== email && users[next])) {
            json(res, 403, { error: 'refused' });
            return;
          }
          const user = users[email]!;
          if (body.password) {
            user.salt = crypto.randomBytes(16).toString('hex');
            user.hash = hashPassword(body.password, user.salt);
          }
          if (next !== email) {
            delete users[email];
            users[next] = user;
          }
          saveUsers();
          json(res, 200, { user_id: userId });
          return;
        }

        if (url.pathname === '/oauth/token') {
          if (body.grant_type === 'client_credentials') {
            if (body.client_secret === managementSecret) json(res, 200, { access_token: managementToken });
            else json(res, 403, { error: 'access_denied' });
            return;
          }
          if (body.grant_type === 'authorization_code') {
            const stored = codes.get(body.code ?? '');
            codes.delete(body.code ?? '');
            const challenge = crypto.createHash('sha256').update(body.code_verifier ?? '').digest('base64url');
            if (!stored || stored.expiresAt < Date.now() || !stored.codeChallenge || challenge !== stored.codeChallenge) {
              json(res, 400, { error: 'invalid_grant' });
              return;
            }
            const jwt = issueToken(stored.sub, stored.email, stored.name);
            json(res, 200, { access_token: jwt, id_token: issueToken(stored.sub, stored.email, stored.name, CLIENT_ID), token_type: 'Bearer', expires_in: 900 });
            return;
          }
          if (body.grant_type?.includes('password')) {
            const email = (body.username ?? '').trim().toLowerCase();
            const u = users[email];
            const ok =
              u &&
              crypto.timingSafeEqual(Buffer.from(hashPassword(body.password ?? '', u.salt), 'hex'), Buffer.from(u.hash, 'hex'));
            if (!ok) {
              json(res, 403, { error: 'invalid_grant' });
              return;
            }
            const jwt = issueToken(u.userId, email);
            json(res, 200, { access_token: jwt, id_token: issueToken(u.userId, email, undefined, CLIENT_ID), token_type: 'Bearer', expires_in: 900 });
            return;
          }
        }

        if (url.pathname === '/dbconnections/change_password') {
          // No email delivery in the Local Demo; password reset is not available.
          json(res, 200, { ok: true });
          return;
        }

        res.writeHead(404).end();
      } catch (err) {
        if (!res.headersSent) json(res, 500, { error: err instanceof Error ? err.message : 'Local sign-in error' });
      }
    })();
  });

  await new Promise<void>((resolve) => signInServer.listen(0, '127.0.0.1', () => resolve()));
  oidcBaseUrl = `http://127.0.0.1:${(signInServer.address() as AddressInfo).port}`;

  // Chat files stay in this computer's demo folder. The key sits beside them, which is acceptable only for a demo.
  const chatKeyFile = path.join(dataDir, 'chat-files.key');
  if (!fs.existsSync(chatKeyFile)) fs.writeFileSync(chatKeyFile, crypto.randomBytes(32).toString('base64'), { mode: 0o600 });

  const nestApp = await createConfiguredNestApp({
    databaseService: db,
    chatOptions: { storageDir: path.join(dataDir, 'chat-files'), encryptionKey: fs.readFileSync(chatKeyFile, 'utf8').trim() },
    auth0Options: {
      domain: new URL(oidcBaseUrl).host,
      clientId: CLIENT_ID,
      audience: AUDIENCE,
      issuer: ISSUER,
      jwksUri: `${oidcBaseUrl}/.well-known/jwks.json`,
      authorizeEndpoint: `${oidcBaseUrl}/authorize`,
      tokenEndpoint: `${oidcBaseUrl}/oauth/token`,
      signupEndpoint: `${oidcBaseUrl}/dbconnections/signup`,
      changePasswordEndpoint: `${oidcBaseUrl}/dbconnections/change_password`,
      managementClientId: 'local-api',
      managementClientSecret: managementSecret,
      managementApiUrl: `${oidcBaseUrl}/api/v2`
    }
  });

  const demoPeople = populated ? buildPopulatedAccounts().map(({ email, displayName, role, orgIndex }) => ({ email, name: displayName, role, studio: STUDIO_ORGS[orgIndex].name })) : null;
  nestApp.use('/v1/auth/entry-config', (_req: Request, res: Response, next: NextFunction) => {
    const send = res.json.bind(res);
    res.json = (body: object) => send({
      ...body, webAddress: webServed ? apiUrl : null,
      ...(demoPeople ? { demo: { password: POPULATED_PASSWORD, people: demoPeople } } : {})
    });
    next();
  });
  if (populated) {
    nestApp.use('/v1/demo/folders', (_req: Request, res: Response) => { res.json({ folders: fs.existsSync(samplesFile) ? JSON.parse(fs.readFileSync(samplesFile, 'utf8')) as LinkedSample[] : [], people: buildPopulatedAccounts().map(({ index, displayName, orgIndex }) => ({ index, name: displayName, studio: orgIndex })) }); });
  }

  if (populated) {
    /**
     * The Windows account of the person who asks, for the shared folder of the main computer (see main/populate/studio-share.ts). The main
     * computer leaves them in a file, so nothing that comes over the network can set them. Each person gets their own and no other.
     */
    let told = '';
    nestApp.use('/v1/demo/share', (req: Request, res: Response) => {
      void (async () => {
        const text = fs.existsSync(path.join(dataDir, 'share.json')) ? fs.readFileSync(path.join(dataDir, 'share.json'), 'utf8') : '';
        const api = `http://127.0.0.1:${(nestApp.getHttpServer().address() as AddressInfo).port}`;
        const who = text && req.headers.authorization ? ((await fetch(`${api}/v1/auth/bootstrap`, { headers: { Authorization: req.headers.authorization } }).then((r) => (r.ok ? r.json() : null))) as { account?: { canonicalEmail?: string } } | null)?.account?.canonicalEmail : null;
        if (!text || !who) return void res.json({ share: null });
        const share = JSON.parse(text) as { host: string; people: Array<{ email: string; account: string; password: string }> };
        if (told !== text) {
          const everybody = buildPopulatedAccounts(), owner = everybody[0]!;
          for (const one of share.people) await fetch(`${api}/v1/sources/windows-accounts/${uuid('c0000001', everybody.find((p) => p.email === one.email)!.index)}`, {
            method: 'PUT', headers: { Authorization: `Bearer ${issueToken(users[owner.email]!.userId, owner.email, owner.displayName)}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ account: `${share.host}\\${one.account}` }) });
          told = text;
        }
        const mine = share.people.find((one) => one.email === who);
        res.json({ share: mine ? { host: share.host, account: mine.account, password: mine.password } : null });
      })().catch(() => res.json({ share: null }));
    });
  }

  // Serve the web app from the same origin as the API (registered before the API routes so "/" is the app).
  const webIndex = options.webDistDir ? path.join(options.webDistDir, 'index.html') : '';
  const webServed = Boolean(webIndex && fs.existsSync(webIndex));
  if (webServed) {
    // The web build uses relative asset paths (base './' so Electron can load it too). Pin them to the root so
    // nested routes such as /auth/callback still load /assets/... instead of /auth/assets/...
    const rawIndex = fs.readFileSync(webIndex, 'utf8');
    const indexHtml = /<base\s/i.test(rawIndex) ? rawIndex : rawIndex.replace(/<head(\s[^>]*)?>/i, (m) => `${m}<base href="/">`);
    nestApp.use(express.static(options.webDistDir!, { index: false }));
    nestApp.use((req: Request, res: Response, next: NextFunction) => {
      const isApi = req.path === '/v1' || req.path.startsWith('/v1/');
      if (isApi || (req.method !== 'GET' && req.method !== 'HEAD') || !req.headers.accept?.includes('text/html')) {
        next();
        return;
      }
      res.setHeader('Cache-Control', 'no-store');
      res.type('html').send(indexHtml);
    });
  }

  // Loopback only: nothing on the network can reach the built-in sign-in or data.
  try {
    await nestApp.listen(options.port ?? 0, '127.0.0.1');
  } catch (err) {
    if ((err as { code?: string }).code !== 'EADDRINUSE' || !options.port) throw err;
    await nestApp.listen(0, '127.0.0.1');
  }
  const apiUrl = (await nestApp.getUrl()).replace('[::1]', '127.0.0.1').replace('localhost', '127.0.0.1');

  const tokenFor = (email: string, name: string) => issueToken(users[email]!.userId, email, name);
  if (populated && !fs.existsSync(samplesFile)) {
    const linked = await fillPopulatedStudios(apiUrl, tokenFor, options.onProgress ?? (() => undefined));
    // Everything was made just now. Real work lies further back in some Projects than in others.
    const DAYS = [0, 1, 0, 3, 9, 1, 16, 0, 5, 2, 24, 12, 1, 40, 60, 0, 6, 2, 0, 13, 30, 0, 4, 1, 19];
    for (const [i, days] of DAYS.entries()) for (const [table, column, own] of [['projects', 'updated_at', 'id'], ['continuity_task_records', 'updated_at', 'project_id'], ['project_notes', 'updated_at', 'project_id'], ['continuity_schedule_items', 'updated_at', 'project_id'], ['source_inclusions', 'modified_at_source', 'project_id'], ['section_file_contexts', 'updated_at', 'inclusion_id']] as const)
      if (days) await db.query(`UPDATE ${table} SET ${column} = now() - make_interval(days => $2) WHERE ${own === 'inclusion_id' ? 'inclusion_id IN (SELECT id FROM source_inclusions WHERE project_id = $1)' : `${own} = $1`}`, [uuid('d0000001', i + 1), days]);
    // Written last: a studio that was filled only in part is made anew at the next start.
    fs.writeFileSync(samplesFile, JSON.stringify(linked), 'utf8');
  }
  const feesDone = path.join(dataDir, 'fees-folder.done');
  if (populated && !fs.existsSync(feesDone)) {
    await addFeesFolder(apiUrl, tokenFor, JSON.parse(fs.readFileSync(samplesFile, 'utf8')) as LinkedSample[]);
    fs.writeFileSync(feesDone, '', 'utf8');
  }

  return {
    apiUrl,
    webServed,
    close: async () => {
      signInServer.close();
      await nestApp.close(); // closes the DatabaseService, flushing PGlite to disk
    }
  };
}

if (require.main === module || parentPort) {
  const dataDir = process.argv[2];
  if (!dataDir) {
    console.error('Usage: index.js <dataDir>');
    process.exit(2);
  }
  const populate = process.argv.includes('--populate');
  // A studio that was filled only in part, because the app was closed meanwhile, holds nothing of anyone. It is made anew.
  if (populate && fs.existsSync(dataDir) && !fs.existsSync(path.join(dataDir, 'sample-folders.json'))) fs.rmSync(dataDir, { recursive: true, force: true });
  startLocalDemoServer(dataDir, { webDistDir: process.argv[3], port: populate ? undefined : LOCAL_DEMO_PREFERRED_PORT, onProgress: (text) => parentPort?.postMessage({ type: 'progress', text }) })
    .then(({ apiUrl, webServed, close }) => {
      let closing = false;
      const shutdown = () => {
        if (closing) return;
        closing = true;
        void close().finally(() => {
          parentPort?.postMessage({ type: 'closed' });
          process.exit(0);
        });
      };
      parentPort?.on('message', (event) => {
        if ((event.data as { type?: string })?.type === 'shutdown') shutdown();
      });
      process.on('SIGTERM', shutdown);
      process.on('SIGINT', shutdown);
      parentPort?.postMessage({ type: 'ready', apiUrl, webUrl: webServed ? apiUrl : null });
      console.info(`CWOS_LOCAL_DEMO_READY ${apiUrl}`);
    })
    .catch((err: unknown) => {
      const message = err instanceof Error ? err.stack ?? err.message : String(err);
      parentPort?.postMessage({ type: 'error', message });
      console.error('[local-demo] failed to start:', message);
      process.exit(1);
    });
}
