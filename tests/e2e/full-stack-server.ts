import crypto from 'node:crypto';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { AddressInfo } from 'node:net';
import { createServer as createViteServer } from 'vite';
import {
  DatabaseService,
  JsonWebKeyWithKid,
  createConfiguredNestApp
} from '@cwos/api';

function signRs256Jwt(params: {
  header: { alg: string; kid: string; typ?: string };
  payload: Record<string, unknown>;
  privateKey: crypto.KeyObject;
}): string {
  const h = Buffer.from(JSON.stringify(params.header), 'utf8').toString('base64url');
  const p = Buffer.from(JSON.stringify(params.payload), 'utf8').toString('base64url');
  const sig = crypto
    .sign('RSA-SHA256', Buffer.from(`${h}.${p}`, 'utf8'), params.privateKey)
    .toString('base64url');
  return `${h}.${p}.${sig}`;
}

async function main() {
  const kp = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
  const jwk: JsonWebKeyWithKid = {
    ...(kp.publicKey.export({ format: 'jwk' }) as crypto.JsonWebKey),
    kid: 'e2e-rsa-1',
    alg: 'RS256',
    use: 'sig',
    kty: 'RSA'
  };

  const auth0Audience = 'https://api.cwos.e2e.test/v1';
  const auth0ClientId = 'cwos-e2e-client';
  const usersByEmail = new Map<string, { userId: string; password: string }>();
  const codesByCode = new Map<
    string,
    { codeChallenge: string; sub: string; email: string; emailVerified: boolean; name: string }
  >();

  /** Stands in for the AI service. Off unless a test turns it on, so every other test sees an app without AI. */
  const ai = { on: false, delayMs: 0, answer: '', fail: false, last: '' };
  const openAiOptions = {
    get apiKey() { return ai.on ? 'e2e-stand-in' : undefined; },
    fetchImpl: (async (_url: unknown, init?: RequestInit) => {
      ai.last = String(init?.body ?? '');
      await new Promise((done) => setTimeout(done, ai.delayMs));
      if (ai.fail) return new Response('{}', { status: 503 });
      const source = /sourceRecordId=\\?"([^"\\]+)\\?" sourceVersion=\\?"([^"\\]+)/.exec(ai.last);
      return new Response(JSON.stringify({ output_text: ai.answer.replace('{source}', source ? `[source:${source[1]}@${source[2]}]` : ''), usage: { input_tokens: 10, output_tokens: 5 } }), { status: 200 });
    }) as typeof fetch
  };

  let oidcBaseUrl = '';
  let nextOAuthPersona = {
    sub: 'google-oauth2|e2e-google-1',
    email: 'google-e2e@studio.test',
    emailVerified: true,
    name: 'Google E2E User',
    cancel: false
  };

  const db = new DatabaseService();
  await db.init();

  const oidcServer = http.createServer((req, res) => {
    void (async () => {
      try {
        const reqUrl = new URL(req.url ?? '/', oidcBaseUrl || 'http://127.0.0.1');

    if (req.method === 'GET' && reqUrl.pathname === '/__test/outbox-latest') {
      const topic = reqUrl.searchParams.get('topic') ?? '';
      const recipient = reqUrl.searchParams.get('recipient') ?? '';
      const row = await db.query<{ payload: Record<string, unknown> }>(
        `SELECT payload FROM transactional_outbox
          WHERE topic = $1 AND payload->>'recipientEmail' = $2
          ORDER BY created_at DESC LIMIT 1`,
        [topic, recipient.toLowerCase()]
      );
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(row.rows[0]?.payload ?? null));
      return;
    }

    if (req.method === 'GET' && reqUrl.pathname === '/.well-known/jwks.json') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ keys: [jwk] }));
      return;
    }

    if (req.method === 'GET' && reqUrl.pathname === '/authorize') {
      const redirectUri = reqUrl.searchParams.get('redirect_uri')!;
      const state = reqUrl.searchParams.get('state')!;
      const codeChallenge = reqUrl.searchParams.get('code_challenge') ?? '';
      const target = new URL(redirectUri);

      if (nextOAuthPersona.cancel) {
        target.searchParams.set('error', 'access_denied');
        target.searchParams.set('state', state);
      } else {
        const code = `auth_code_${crypto.randomBytes(12).toString('hex')}`;
        codesByCode.set(code, {
          codeChallenge,
          sub: nextOAuthPersona.sub,
          email: nextOAuthPersona.email,
          emailVerified: nextOAuthPersona.emailVerified,
          name: nextOAuthPersona.name
        });
        target.searchParams.set('code', code);
        target.searchParams.set('state', state);
      }
      res.writeHead(302, { Location: target.toString() });
      res.end();
      return;
    }

    const chunks: Buffer[] = [];
    for await (const c of req) chunks.push(c as Buffer);
    const body = chunks.length
      ? (JSON.parse(Buffer.concat(chunks).toString('utf8')) as Record<string, string>)
      : {};

    if (req.method === 'POST' && reqUrl.pathname === '/__test/set-oauth-persona') {
      nextOAuthPersona = { ...nextOAuthPersona, ...(body as Partial<typeof nextOAuthPersona>) };
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: true }));
      return;
    }

    if (reqUrl.pathname === '/__test/ai') {
      if (req.method === 'POST') Object.assign(ai, body);
      res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(ai));
      return;
    }

    if (req.method === 'POST' && reqUrl.pathname === '/__test/expire-reauthentication') {
      await db.query(`UPDATE auth_sessions SET reauthenticated_at = now() - interval '1 hour'`);
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: true }));
      return;
    }

    if (req.method === 'POST' && reqUrl.pathname === '/__test/update-org-identity') {
      const { orgId, displayName, logoUrl } = body as unknown as {
        orgId: string;
        displayName?: string;
        logoUrl?: string | null;
      };
      await db.query(
        `UPDATE organisations
            SET display_name = COALESCE($2, display_name),
                logo_url = CASE WHEN $3::boolean THEN $4 ELSE logo_url END,
                updated_at = now()
          WHERE id = $1`,
        [orgId, displayName ?? null, logoUrl !== undefined, logoUrl ?? null]
      );
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: true }));
      return;
    }

    if (req.method === 'POST' && reqUrl.pathname === '/__test/set-org-lifecycle') {
      const { orgId, lifecycle } = body as unknown as {
        orgId: string;
        lifecycle: 'active' | 'restricted';
      };
      await db.query(
        `UPDATE organisations SET lifecycle = $2, updated_at = now() WHERE id = $1`,
        [orgId, lifecycle]
      );
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: true }));
      return;
    }

    if (req.method === 'POST' && reqUrl.pathname === '/__test/seed-notification') {
      const { orgId, recipientEmail, title, body: msgBody, projectId, targetKind, category } = body as unknown as {
        orgId: string;
        recipientEmail: string;
        title: string;
        body: string;
        projectId?: string | null;
        targetKind?: string | null;
        category?: string;
      };
      const memberRes = await db.query<{ membership_id: string; account_id: string }>(
        `SELECT m.id AS membership_id, m.account_id
           FROM memberships m
           JOIN accounts a ON a.id = m.account_id
          WHERE m.org_id = $1 AND a.canonical_email = $2 AND m.state = 'active'
          LIMIT 1`,
        [orgId, recipientEmail.toLowerCase()]
      );
      const member = memberRes.rows[0];
      if (!member) {
        res.writeHead(404, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Recipient membership not found' }));
        return;
      }
      const inserted = await db.query<{ id: string }>(
        `INSERT INTO in_app_notifications (
           org_id, recipient_membership_id, recipient_account_id, category,
           dedupe_key, title, body, target_kind, project_id, metadata
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, '{}'::jsonb)
         RETURNING id`,
        [
          orgId,
          member.membership_id,
          member.account_id,
          category ?? 'mandatory_security',
          `test_${crypto.randomUUID()}`,
          title,
          msgBody,
          targetKind ?? (projectId ? 'project' : null),
          projectId ?? null
        ]
      );
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ id: inserted.rows[0]!.id }));
      return;
    }

    if (req.method === 'POST' && reqUrl.pathname === '/dbconnections/signup') {
      const email = (body.email ?? '').toLowerCase();
      if (usersByEmail.has(email)) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ code: 'invalid_signup' }));
        return;
      }
      const userId = `auth0|e2e-${crypto.randomUUID().slice(0, 8)}`;
      usersByEmail.set(email, { userId, password: body.password ?? '' });
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ _id: userId, email, email_verified: false }));
      return;
    }

    if (req.method === 'PATCH' && reqUrl.pathname.startsWith('/api/v2/users/')) {
      const userId = decodeURIComponent(reqUrl.pathname.slice('/api/v2/users/'.length));
      const entry = [...usersByEmail].find(([, user]) => user.userId === userId);
      if (entry) {
        usersByEmail.delete(entry[0]);
        usersByEmail.set(body.email ?? entry[0], { userId, password: body.password ?? entry[1].password });
      }
      res.writeHead(entry ? 200 : 404, { 'Content-Type': 'application/json' }).end('{}');
      return;
    }

    if (req.method === 'POST' && reqUrl.pathname === '/oauth/token') {
      const nowSec = Math.floor(Date.now() / 1000);
      if (body.grant_type === 'client_credentials') {
        res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ access_token: 'e2e-management' }));
        return;
      }
      if (body.grant_type === 'authorization_code') {
        const stored = codesByCode.get(body.code ?? '');
        codesByCode.delete(body.code ?? '');
        if (!stored) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'invalid_grant' }));
          return;
        }
        const computedChallenge = crypto
          .createHash('sha256')
          .update(body.code_verifier ?? '')
          .digest('base64url');
        if (stored.codeChallenge && computedChallenge !== stored.codeChallenge) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'invalid_pkce_verifier' }));
          return;
        }
        const issueToken = (audience: string) => signRs256Jwt({
          header: { alg: 'RS256', kid: 'e2e-rsa-1', typ: 'JWT' },
          payload: {
            iss: `${oidcBaseUrl}/`,
            sub: stored.sub,
            aud: audience,
            email: stored.email,
            email_verified: stored.emailVerified,
            name: stored.name,
            iat: nowSec,
            exp: nowSec + 900,
            auth_time: nowSec
          },
          privateKey: kp.privateKey
        });
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ access_token: issueToken(auth0Audience), id_token: issueToken(auth0ClientId), token_type: 'Bearer', expires_in: 900 }));
        return;
      }

      if (body.grant_type?.includes('password')) {
        const email = (body.username ?? '').toLowerCase();
        const u = usersByEmail.get(email);
        if (!u || u.password !== body.password) {
          res.writeHead(403, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'invalid_grant' }));
          return;
        }
        const issueToken = (audience: string) => signRs256Jwt({
          header: { alg: 'RS256', kid: 'e2e-rsa-1', typ: 'JWT' },
          payload: {
            iss: `${oidcBaseUrl}/`,
            sub: u.userId,
            aud: audience,
            email,
            email_verified: true,
            iat: nowSec,
            exp: nowSec + 900,
            auth_time: nowSec
          },
          privateKey: kp.privateKey
        });
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ access_token: issueToken(auth0Audience), id_token: issueToken(auth0ClientId), token_type: 'Bearer', expires_in: 900 }));
        return;
      }
    }

    if (req.method === 'POST' && reqUrl.pathname === '/dbconnections/change_password') {
      res.writeHead(200).end('ok');
      return;
    }

    res.writeHead(404).end();
      } catch (err) {
        if (!res.headersSent) {
          res.writeHead(500, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: err instanceof Error ? err.message : 'Test harness error' }));
        }
      }
    })();
  });

  await new Promise<void>((resolve) => oidcServer.listen(0, '127.0.0.1', () => resolve()));
  const oidcAddr = oidcServer.address() as AddressInfo;
  oidcBaseUrl = `http://127.0.0.1:${oidcAddr.port}`;
  const nestApp = await createConfiguredNestApp({
    databaseService: db,
    chatOptions: {
      storageDir: path.join(os.tmpdir(), `cwos-e2e-chat-${process.pid}`),
      encryptionKey: crypto.randomBytes(32).toString('base64')
    },
    openAiOptions,
    auth0Options: {
      domain: `127.0.0.1:${oidcAddr.port}`,
      clientId: auth0ClientId,
      audience: auth0Audience,
      issuer: `${oidcBaseUrl}/`,
      jwksUri: `${oidcBaseUrl}/.well-known/jwks.json`,
      authorizeEndpoint: `${oidcBaseUrl}/authorize`,
      tokenEndpoint: `${oidcBaseUrl}/oauth/token`,
      signupEndpoint: `${oidcBaseUrl}/dbconnections/signup`,
      changePasswordEndpoint: `${oidcBaseUrl}/dbconnections/change_password`,
      managementClientId: 'e2e-api',
      managementClientSecret: 'e2e-secret',
      managementApiUrl: `${oidcBaseUrl}/api/v2`
    }
  });
  await nestApp.listen(0, '127.0.0.1');
  const apiUrl = await nestApp.getUrl();

  const e2ePort = Number(process.env.CWOS_E2E_PORT ?? 4173);
  const vite = await createViteServer({
    root: path.resolve(process.cwd(), 'apps/web'),
    configFile: path.resolve(process.cwd(), 'apps/web/vite.config.ts'),
    server: {
      port: e2ePort,
      host: '127.0.0.1',
      strictPort: true,
      proxy: {
        '/v1': {
          target: apiUrl,
          changeOrigin: true
        },
        '/__test': {
          target: oidcBaseUrl,
          changeOrigin: true
        }
      }
    }
  });

  await vite.listen();
  console.info(`[e2e-server] Vite + NestJS API (${apiUrl}) + OIDC (${oidcBaseUrl}) ready on http://127.0.0.1:${e2ePort}`);

  const shutdown = async () => {
    await vite.close();
    await nestApp.close();
    oidcServer.close();
    process.exit(0);
  };
  process.on('SIGINT', () => void shutdown());
  process.on('SIGTERM', () => void shutdown());
}

void main();
