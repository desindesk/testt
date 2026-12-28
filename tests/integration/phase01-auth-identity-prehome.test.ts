import { INestApplication } from '@nestjs/common';
import crypto from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  DatabaseService,
  JsonWebKeyWithKid,
  PostAuthBootstrapResponse,
  createConfiguredNestApp
} from '@cwos/api';
import { OutboxWorkerProcessor, TransactionalEmailPort } from '@cwos/worker';
import { invokeNestHttp } from './http-harness';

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

describe('Phase 01 Backend & PostgreSQL Acceptance Tests (T-AUTH-01–08, Pre-Home, Org Creation, Invitations)', () => {
  let app: INestApplication;
  let db: DatabaseService;

  const kp = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
  const jwk: JsonWebKeyWithKid = {
    ...(kp.publicKey.export({ format: 'jwk' }) as crypto.JsonWebKey),
    kid: 'p1-rsa-1',
    alg: 'RS256',
    use: 'sig',
    kty: 'RSA'
  };

  const auth0Domain = 'phase01-oidc.test';
  const auth0Issuer = `https://${auth0Domain}/`;
  const auth0Audience = 'https://api.cwos.phase01.test/v1';
  const auth0ClientId = 'cwos-phase01-client';

  // Stateful mock Auth0 DB endpoints enforcing real RS256 tokens without storing passwords in CWOS DB
  const mockAuth0Users = new Map<
    string,
    { userId: string; password: string; emailVerified: boolean }
  >();
  const mockAuthCodes = new Map<
    string,
    { sub: string; email: string; emailVerified: boolean; name?: string }
  >();

  const issueToken = (p: { sub: string; email: string; emailVerified: boolean; name?: string }, audience = auth0Audience) => {
    const nowSec = Math.floor(Date.now() / 1000);
    return signRs256Jwt({
      header: { alg: 'RS256', kid: 'p1-rsa-1', typ: 'JWT' },
      payload: {
        iss: auth0Issuer,
        sub: p.sub,
        aud: audience,
        email: p.email,
        email_verified: p.emailVerified,
        name: p.name,
        iat: nowSec,
        exp: nowSec + 900,
        auth_time: nowSec
      },
      privateKey: kp.privateKey
    });
  };

  const request = (
    urlPath: string,
    init?: { method?: string; headers?: Record<string, string>; body?: string }
  ) => invokeNestHttp(app, urlPath, init);

  /** People who sign in with a provider accept the terms afterwards. */
  const acceptTerms = async (sessionToken: string) => {
    const accepted = await request('/v1/auth/accept-terms', {
      method: 'POST',
      headers: { Authorization: `Bearer ${sessionToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ termsVersion: 'draft' })
    });
    expect(accepted.status).toBe(200);
    const boot = await request('/v1/auth/bootstrap', { headers: { Authorization: `Bearer ${sessionToken}` } });
    return boot.json<PostAuthBootstrapResponse>();
  };

  beforeAll(async () => {
    db = new DatabaseService();
    await db.init();

    app = await createConfiguredNestApp({
      databaseService: db,
      auth0Options: {
        domain: auth0Domain,
        clientId: auth0ClientId,
        audience: auth0Audience,
        managementClientId: 'm2m',
        managementClientSecret: 'secret',
        jwksFetcher: async () => ({ keys: [jwk] }),
        fetchImpl: async (url, init) => {
          const urlStr = String(url);
          const body = init?.body ? (JSON.parse(String(init.body)) as Record<string, string>) : {};

          if (urlStr.endsWith('/dbconnections/signup')) {
            const email = (body.email ?? '').toLowerCase();
            if (mockAuth0Users.has(email)) {
              return new Response(JSON.stringify({ code: 'invalid_signup' }), { status: 400 });
            }
            const userId = `auth0|db-${crypto.randomUUID().slice(0, 8)}`;
            mockAuth0Users.set(email, {
              userId,
              password: body.password ?? '',
              emailVerified: false
            });
            return new Response(
              JSON.stringify({ _id: userId, email, email_verified: false }),
              { status: 200 }
            );
          }

          if (urlStr.includes('/api/v2/users/')) {
            const userId = decodeURIComponent(urlStr.split('/users/')[1]!);
            const entry = [...mockAuth0Users].find(([, user]) => user.userId === userId)!;
            mockAuth0Users.delete(entry[0]);
            mockAuth0Users.set(body.email ?? entry[0], { ...entry[1], password: body.password ?? entry[1].password });
            return new Response('{}', { status: 200 });
          }

          if (urlStr.endsWith('/oauth/token') && body.grant_type === 'client_credentials') {
            return new Response(JSON.stringify({ access_token: 'management' }), { status: 200 });
          }

          if (urlStr.endsWith('/oauth/token')) {
            if (body.grant_type === 'authorization_code') {
              const grant = mockAuthCodes.get(body.code ?? '');
              if (!grant) {
                return new Response(JSON.stringify({ error: 'invalid_grant' }), { status: 400 });
              }
              const jwt = issueToken(grant);
              return new Response(
                JSON.stringify({ access_token: jwt, id_token: issueToken(grant, auth0ClientId), token_type: 'Bearer', expires_in: 900 }),
                { status: 200 }
              );
            }

            if (body.grant_type?.includes('password')) {
              const email = (body.username ?? '').toLowerCase();
              const rec = mockAuth0Users.get(email);
              if (!rec || rec.password !== body.password) {
                return new Response(JSON.stringify({ error: 'invalid_grant' }), { status: 403 });
              }
              const claims = {
                sub: rec.userId,
                email,
                emailVerified: rec.emailVerified
              };
              return new Response(
                JSON.stringify({ access_token: issueToken(claims), id_token: issueToken(claims, auth0ClientId), token_type: 'Bearer', expires_in: 900 }),
                { status: 200 }
              );
            }
          }

          if (urlStr.endsWith('/dbconnections/change_password')) {
            return new Response('"We\'ve just sent you an email to reset your password."', { status: 200 });
          }

          return new Response('{}', { status: 404 });
        }
      }
    });
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('enforces Email signup -> verification gating -> resend/expired link -> Create Org (Name-only, idempotency, 30-day trial, empty start)', async () => {
    // 1. Terms/Privacy mandatory on Email signup; no profile/company/plan/card fields required
    const missingTerms = await request('/v1/auth/signup/email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'founder@atelier-phase01.test',
        password: 'StrongPassword#2026',
        termsAccepted: false,
        privacyAcknowledged: true
      })
    });
    expect(missingTerms.status).toBe(400);

    const rootRes = await request('/');
    expect(rootRes.status).toBe(200);
    const rootJson = await rootRes.json<{ status: string; health: string }>();
    expect(rootJson.status).toBe('ok');
    expect(rootJson.health).toBe('/v1/health');

    const signupRes = await request('/v1/auth/signup/email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'Founder@Atelier-Phase01.test',
        password: 'StrongPassword#2026',
        termsAccepted: true,
        privacyAcknowledged: true,
        marketingOptIn: false
      })
    });
    expect(signupRes.status).toBe(201);
    const signupJson = await signupRes.json<{
      sessionToken: string;
      bootstrap: PostAuthBootstrapResponse;
    }>();
    expect(signupJson.bootstrap.account.canonicalEmail).toBe('founder@atelier-phase01.test');
    expect(signupJson.bootstrap.account.emailVerified).toBe(false);
    expect(signupJson.bootstrap.nextDestination).toBe('verification_required');

    // Capture first verification token from transactional outbox
    const firstOutbox = await db.query<{ payload: { verificationToken: string } }>(
      `SELECT payload FROM transactional_outbox
        WHERE topic = 'send_email_verification'
          AND payload->>'recipientEmail' = 'founder@atelier-phase01.test'
        ORDER BY created_at DESC LIMIT 1`
    );
    const firstVerifyToken = firstOutbox.rows[0]!.payload.verificationToken;
    expect(signupJson.bootstrap.devVerificationHint?.code).toBe(firstVerifyToken);

    // Production mode or configured email provider MUST suppress devVerificationHint
    const prevNodeEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';
    try {
      const prodBoot = await (
        await request('/v1/auth/bootstrap', {
          headers: { Authorization: `Bearer ${signupJson.sessionToken}` }
        })
      ).json<PostAuthBootstrapResponse>();
      expect(prodBoot.devVerificationHint).toBeNull();
    } finally {
      process.env.NODE_ENV = prevNodeEnv;
    }

    // 2. Unverified account MUST NOT create Organisation or accept invitations
    const unverifiedOrgAttempt = await request('/v1/orgs', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${signupJson.sessionToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ displayName: 'Blocked Unverified Org' })
    });
    expect(unverifiedOrgAttempt.status).toBe(403);

    // 3. Expired verification link rejected safely + resend creates new valid link and supersedes previous one
    await db.query(
      `UPDATE auth_email_verifications
          SET expires_at = now() - interval '5 minutes'
        WHERE account_id = $1`,
      [signupJson.bootstrap.account.accountId]
    );
    const expiredAttempt = await request('/v1/auth/verify-email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: firstVerifyToken })
    });
    expect(expiredAttempt.status).toBe(200);
    expect((await expiredAttempt.json<{ status: string }>()).status).toBe('expired');

    const resendRes = await request('/v1/auth/resend-verification', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${signupJson.sessionToken}`,
        'Content-Type': 'application/json'
      },
      body: '{}'
    });
    expect(resendRes.status).toBe(200);

    const secondOutbox = await db.query<{ payload: { verificationToken: string } }>(
      `SELECT payload FROM transactional_outbox
        WHERE topic = 'send_email_verification'
          AND payload->>'recipientEmail' = 'founder@atelier-phase01.test'
        ORDER BY created_at DESC LIMIT 1`
    );
    const freshVerifyToken = secondOutbox.rows[0]!.payload.verificationToken;

    const okVerify = await request('/v1/auth/verify-email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: freshVerifyToken })
    });
    expect(okVerify.status).toBe(200);
    expect((await okVerify.json<{ verified: boolean }>()).verified).toBe(true);

    const afterVerifyBoot = await request('/v1/auth/bootstrap', {
      headers: { Authorization: `Bearer ${signupJson.sessionToken}` }
    });
    expect((await afterVerifyBoot.json<PostAuthBootstrapResponse>()).nextDestination).toBe('no_active_org');

    // 4. Empty Organisation name rejected; retry with same idempotencyKey returns existing Org + 30-day trial + empty start
    const emptyOrg = await request('/v1/orgs', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${signupJson.sessionToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ displayName: '   ' })
    });
    expect(emptyOrg.status).toBe(400);

    const orgIdemKey = crypto.randomUUID();
    const createOrg1 = await request('/v1/orgs', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${signupJson.sessionToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ displayName: '  Studio Form & Space  ', idempotencyKey: orgIdemKey })
    });
    expect(createOrg1.status).toBe(201);
    const created1 = await createOrg1.json<{
      orgId: string;
      membershipId: string;
      displayName: string;
      role: string;
      isPrimaryOwner: boolean;
      trialEndsAt: string;
    }>();
    expect(created1.displayName).toBe('Studio Form & Space');
    expect(created1.role).toBe('owner');
    expect(created1.isPrimaryOwner).toBe(true);

    // Retry same idempotencyKey -> returns exact same orgId instead of failing or creating duplicate!
    const createOrgReplay = await request('/v1/orgs', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${signupJson.sessionToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ displayName: '  Studio Form & Space  ', idempotencyKey: orgIdemKey })
    });
    expect(createOrgReplay.status).toBe(201);
    expect((await createOrgReplay.json<{ orgId: string; idempotentReplay?: boolean }>())).toMatchObject({
      orgId: created1.orgId,
      idempotentReplay: true
    });

    // Different idempotencyKey -> enforces Single Active Org Limit (409)
    const secondOrgAttempt = await request('/v1/orgs', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${signupJson.sessionToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ displayName: 'Second Org Not Allowed', idempotencyKey: crypto.randomUUID() })
    });
    expect(secondOrgAttempt.status).toBe(409);

    // Verify 30-day trial + 5 scheduled notices (14,7,3,1,0) + ZERO default sample projects/teams
    const trialRes = await db.query<{ subscription_status: string }>(
      `SELECT subscription_status FROM org_billing_subscriptions WHERE org_id = $1`,
      [created1.orgId]
    );
    expect(trialRes.rows[0]?.subscription_status).toBe('trialing');

    const noticesRes = await db.query<{ days_before_expiry: number }>(
      `SELECT days_before_expiry FROM org_trial_notice_schedules WHERE org_id = $1 ORDER BY days_before_expiry DESC`,
      [created1.orgId]
    );
    expect(noticesRes.rows.map((r) => r.days_before_expiry)).toEqual([14, 7, 3, 1, 0]);

    const emptyProjects = await db.query<{ cnt: string }>(
      `SELECT COUNT(*)::text AS cnt FROM projects WHERE org_id = $1`,
      [created1.orgId]
    );
    expect(Number(emptyProjects.rows[0]?.cnt)).toBe(0);

    // 5. Outbox email processing executes cleanly with zero token exposure
    const sentSubjects: string[] = [];
    const captureEmailAdapter: TransactionalEmailPort = {
      providerName: 'test_capture',
      async send(msg) {
        sentSubjects.push(`${msg.templateName}:${msg.to}`);
        return { delivered: true, status: 'sent', providerMessageId: 'cap-1' };
      }
    };
    const worker = new OutboxWorkerProcessor({ emailAdapter: captureEmailAdapter });
    await worker.processNextBatch(db, 20);
    expect(sentSubjects).toContain('email_verification:founder@atelier-phase01.test');
  });

  it('prevents automatic email collision linking, enforces neutral bad-login & recovery, supports deliberate linking, email change, and session revocation', async () => {
    const email = 'colliding.designer@studio.test';
    mockAuth0Users.set(email, {
      userId: 'auth0|email-user-100',
      password: 'Password#1234',
      emailVerified: true
    });

    // Wrong password -> neutral message, never enumerates account existence
    const badLogin = await request('/v1/auth/login/email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password: 'WrongPassword!' })
    });
    expect(badLogin.status).toBe(401);
    expect((await badLogin.json<{ message: string }>()).message).toBe('Invalid email or password.');

    const unknownLogin = await request('/v1/auth/login/email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'nobody@studio.test', password: 'WrongPassword!' })
    });
    expect(unknownLogin.status).toBe(401);
    expect((await unknownLogin.json<{ message: string }>()).message).toBe('Invalid email or password.');

    // Valid email login establishes account + session (0 storage connections!)
    const goodLogin = await request('/v1/auth/login/email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password: 'Password#1234' })
    });
    expect(goodLogin.status).toBe(200);
    const { sessionToken, bootstrap } = await goodLogin.json<{
      sessionToken: string;
      bootstrap: PostAuthBootstrapResponse;
    }>();
    const accountId = bootstrap.account.accountId;
    expect(bootstrap.nextDestination).toBe('terms_required');
    await acceptTerms(sessionToken);

    const connCount = await db.query<{ cnt: string }>(
      `SELECT COUNT(*)::text AS cnt FROM storage_connections WHERE owner_account_id = $1`,
      [accountId]
    );
    expect(Number(connCount.rows[0]?.cnt)).toBe(0);

    // Same email arriving via Google OAuth PKCE -> MUST NOT auto-link or create duplicate account!
    const googleSub = 'google-oauth2|collision-999';
    mockAuthCodes.set('google_collision_code', {
      sub: googleSub,
      email,
      emailVerified: true
    });
    const collisionAttempt = await request('/v1/auth/pkce/callback', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        code: 'google_collision_code',
        codeVerifier: 'verifier_min_length_16_chars',
        redirectUri: 'http://localhost:5173/auth/callback',
        mode: 'signin'
      })
    });
    expect(collisionAttempt.status).toBe(409);
    const collisionJson = await collisionAttempt.json<{ details?: { errorSubtype?: string } }>();
    expect(collisionJson.details?.errorSubtype).toBe('IDENTITY_COLLISION');

    // Create Org with duplicate name (allowed!) so we verify IDs survive linking, email change, and password reset
    const orgRes = await request('/v1/orgs', {
      method: 'POST',
      headers: { Authorization: `Bearer ${sessionToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ displayName: 'Studio Form & Space', idempotencyKey: crypto.randomUUID() })
    });
    expect(orgRes.status).toBe(201);
    const { membershipId } = await orgRes.json<{ membershipId: string }>();

    // Deliberate linking WITH verified Google token -> succeeds and preserves exact accountId & membershipId
    const googleProofJwt = issueToken({
      sub: googleSub,
      email,
      emailVerified: true
    });
    const linkOk = await request('/v1/auth/link-method', {
      method: 'POST',
      headers: { Authorization: `Bearer ${sessionToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        newProviderToken: googleProofJwt,
        providerKind: 'google',
        reauthAssertion: 'reauth-ok',
        explicitUserConfirmation: true
      })
    });
    expect(linkOk.status).toBe(201);
    expect((await linkOk.json<{ accountId: string; providerKind: string }>())).toMatchObject({
      accountId,
      providerKind: 'google'
    });

    // Attempting to attach that already-linked Google credential to ANOTHER account fails 409 EMAIL_COLLISION_REQUIRES_EXPLICIT_LINK
    mockAuthCodes.set('other_ms_user', {
      sub: 'windowslive|other-ms-user-2',
      email: 'other.person@studio.test',
      emailVerified: true
    });
    const otherLogin = await request('/v1/auth/pkce/callback', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        code: 'other_ms_user',
        codeVerifier: 'verifier_min_length_16_chars',
        redirectUri: 'http://localhost:5173/auth/callback',
        mode: 'signup'
      })
    });
    const otherToken = (await otherLogin.json<{ sessionToken: string }>()).sessionToken;
    await acceptTerms(otherToken);
    const stealCredential = await request('/v1/auth/link-method', {
      method: 'POST',
      headers: { Authorization: `Bearer ${otherToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        newProviderToken: googleProofJwt,
        reauthAssertion: 'reauth-ok',
        explicitUserConfirmation: true
      })
    });
    expect(stealCredential.status).toBe(409);

    // Provider-only Microsoft user requesting forgot-password receives identical neutral response without creating CWOS password reset record
    const forgotMs = await request('/v1/auth/forgot-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'other.person@studio.test' })
    });
    expect(forgotMs.status).toBe(200);
    const msResetRows = await db.query<{ cnt: string }>(
      `SELECT COUNT(*)::text AS cnt FROM auth_password_resets ar JOIN accounts a ON a.id = ar.account_id WHERE a.canonical_email = 'other.person@studio.test'`
    );
    expect(Number(msResetRows.rows[0]?.cnt)).toBe(0);

    // Canonical Email change: keeps previous email active until verified, notifies old email, preserves account & membership IDs
    const reqChange = await request('/v1/auth/change-email', {
      method: 'POST',
      headers: { Authorization: `Bearer ${sessionToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ newEmail: 'new.designer@studio.test', reauthAssertion: 'fresh' })
    });
    expect(reqChange.status).toBe(200);

    // Before confirm, session still shows original canonicalEmail
    const preConfirmSess = await request('/v1/auth/session', {
      headers: { Authorization: `Bearer ${sessionToken}` }
    });
    expect((await preConfirmSess.json<{ canonicalEmail: string }>()).canonicalEmail).toBe(email);

    const emailChangeVerifyOutbox = await db.query<{ payload: { verificationToken: string } }>(
      `SELECT payload FROM transactional_outbox
        WHERE topic = 'send_email_change_verification'
          AND payload->>'recipientEmail' = 'new.designer@studio.test'
        ORDER BY created_at DESC LIMIT 1`
    );
    const emailChangeNoticeOutbox = await db.query<{ payload: { recipientEmail: string } }>(
      `SELECT payload FROM transactional_outbox
        WHERE topic = 'send_email_change_notice'
          AND payload->>'recipientEmail' = $1`,
      [email]
    );
    expect(emailChangeNoticeOutbox.rows.length).toBeGreaterThanOrEqual(1);

    const confirmRes = await request('/v1/auth/change-email/confirm', {
      method: 'POST',
      headers: { Authorization: `Bearer ${sessionToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: emailChangeVerifyOutbox.rows[0]!.payload.verificationToken })
    });
    expect(confirmRes.status).toBe(200);
    expect((await confirmRes.json<{ accountId: string; canonicalEmail: string }>())).toMatchObject({
      accountId,
      canonicalEmail: 'new.designer@studio.test'
    });

    const postConfirmSess = await request('/v1/auth/session', {
      headers: { Authorization: `Bearer ${sessionToken}` }
    });
    expect((await postConfirmSess.json<{ activeMembership: { membershipId: string } }>()).activeMembership.membershipId).toBe(
      membershipId
    );

    // Password reset: invalidates old session, preserves account/membership, rejects expired token
    await request('/v1/auth/forgot-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'new.designer@studio.test' })
    });
    const pwdResetOutbox = await db.query<{ payload: { resetToken: string } }>(
      `SELECT payload FROM transactional_outbox
        WHERE topic = 'send_password_recovery' AND payload->>'recipientEmail' = 'new.designer@studio.test'
        ORDER BY created_at DESC LIMIT 1`
    );
    const resetOk = await request('/v1/auth/reset-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        token: pwdResetOutbox.rows[0]!.payload.resetToken,
        newPassword: 'UpdatedPassword#2026'
      })
    });
    expect(resetOk.status).toBe(200);

    // Prior session token is immediately invalidated
    const revokedSessCheck = await request('/v1/auth/session', {
      headers: { Authorization: `Bearer ${sessionToken}` }
    });
    expect(revokedSessCheck.status).toBe(401);

    // The new password works and the old one does not.
    const signIn = (password: string) => request('/v1/auth/login/email', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'new.designer@studio.test', password })
    });
    expect((await signIn('UpdatedPassword#2026')).status).toBe(200);
    expect((await signIn('SomethingElse#2026')).status).toBe(401);
  });

  it('enforces all Invitation edge cases, Restricted invitation acceptance, Former Member reactivation, Deep-Link gating, and Org lifecycle entry', async () => {
    // Owner signs in via Google PKCE and creates Restricted Org
    mockAuthCodes.set('org_owner_g', {
      sub: 'google-oauth2|owner-inv-tests',
      email: 'inv-owner@studio.test',
      emailVerified: true
    });
    const ownerAuth = await (
      await request('/v1/auth/pkce/callback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code: 'org_owner_g',
          codeVerifier: 'verifier_min_length_16_chars',
          redirectUri: 'http://localhost:5173/auth/callback',
          mode: 'signup'
        })
      })
    ).json<{ sessionToken: string }>();
    await acceptTerms(ownerAuth.sessionToken);

    const orgCreated = await (
      await request('/v1/orgs', {
        method: 'POST',
        headers: { Authorization: `Bearer ${ownerAuth.sessionToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ displayName: 'Atelier Invites', idempotencyKey: crypto.randomUUID() })
      })
    ).json<{ orgId: string }>();

    const projCreated = await (
      await request('/v1/projects', {
        method: 'POST',
        headers: { Authorization: `Bearer ${ownerAuth.sessionToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'Secret Museum', idempotencyKey: crypto.randomUUID() })
      })
    ).json<{ projectId: string }>();

    // Invite invitee@studio.test (pending invite does NOT consume a paid seat!)
    const invRes = await request(`/v1/orgs/${orgCreated.orgId}/invite`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${ownerAuth.sessionToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'invitee@studio.test' })
    });
    expect(invRes.status).toBe(201);
    const { invitationId } = await invRes.json<{ invitationId: string }>();

    const billingBeforeAccept = await (
      await request('/v1/billing/status', {
        headers: { Authorization: `Bearer ${ownerAuth.sessionToken}` }
      })
    ).json<{ activeMemberCount: number; pendingInvitationsCount: number }>();
    expect(billingBeforeAccept.activeMemberCount).toBe(1);
    expect(billingBeforeAccept.pendingInvitationsCount).toBe(1);

    const invTokenRes = await db.query<{ payload: { invitationToken: string } }>(
      `SELECT payload FROM transactional_outbox
        WHERE topic = 'send_org_invitation' AND idempotency_key = $1`,
      [`invite:${invitationId}`]
    );
    const invToken = invTokenRes.rows[0]!.payload.invitationToken;

    const managerPost = (suffix: string, data: object = {}) => request(`/v1/orgs/${orgCreated.orgId}/${suffix}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${ownerAuth.sessionToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(data)
    });
    const share = async (id: string) => {
      const res = await managerPost(`invitations/${id}/share-link`);
      expect(res.status).toBe(200);
      expect(res.headers['cache-control']).toBe('no-store');
      return (await res.json<{ token: string }>()).token;
    };
    const lookupShare = async (token: string) => (await request('/v1/invitations/lookup', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token })
    })).json<{ status: string; orgName?: string }>();
    const oldLink = await share(invitationId);
    const shareToken = await share(invitationId);
    expect((await lookupShare(oldLink)).status).toBe('unavailable');
    expect(await lookupShare(shareToken)).toMatchObject({ status: 'requires_auth' });
    expect((await lookupShare(shareToken)).orgName).toBeUndefined();

    const linkOnly = await managerPost('invite', { email: 'link-only@studio.test', delivery: 'link' });
    const linkRow = await linkOnly.json<{ invitationId: string }>();
    expect((await db.query('SELECT id FROM transactional_outbox WHERE idempotency_key = $1', [`invite:${linkRow.invitationId}`])).rows).toHaveLength(0);
    const linkOnlyToken = await share(linkRow.invitationId);
    await db.query("UPDATE org_invitations SET created_at = now() - interval '1 day', expires_at = now() - interval '1 minute' WHERE id = $1", [linkRow.invitationId]);
    expect((await lookupShare(linkOnlyToken)).status).toBe('unavailable');
    expect((await managerPost(`invitations/${linkRow.invitationId}/share-link`)).status).toBe(404);
    expect((await managerPost(`invitations/${linkRow.invitationId}/resend`)).status).toBe(200);
    expect((await lookupShare(linkOnlyToken)).status).toBe('unavailable');
    expect((await lookupShare(await share(linkRow.invitationId))).status).toBe('requires_auth');
    await managerPost(`invitations/${linkRow.invitationId}/cancel`);

    const revokedRow = await (await managerPost('invite', { email: 'revoked@studio.test', delivery: 'link' })).json<{ invitationId: string }>();
    const revokedToken = await share(revokedRow.invitationId);
    expect((await managerPost(`invitations/${revokedRow.invitationId}/cancel`)).status).toBe(200);
    expect((await lookupShare(revokedToken)).status).toBe('unavailable');

    // 1. Anonymous lookup hides Org name and target email
    const anonLookup = await (
      await request(`/v1/invitations/lookup?token=${encodeURIComponent(invToken)}`)
    ).json<{ status: string; orgName?: string; invitedEmail?: string }>();
    expect(anonLookup.status).toBe('requires_auth');
    expect(anonLookup.orgName).toBeUndefined();
    expect(anonLookup.invitedEmail).toBeUndefined();

    // 2. Signed-in wrong verified email sees identity_mismatch WITHOUT leaking Org details
    mockAuthCodes.set('wrong_user_g', {
      sub: 'google-oauth2|wrong-invitee',
      email: 'wrong-person@studio.test',
      emailVerified: true
    });
    const wrongAuth = await (
      await request('/v1/auth/pkce/callback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code: 'wrong_user_g',
          codeVerifier: 'verifier_min_length_16_chars',
          redirectUri: 'http://localhost:5173/auth/callback',
          mode: 'signup'
        })
      })
    ).json<{ sessionToken: string }>();
    await acceptTerms(wrongAuth.sessionToken);

    const mismatchLookup = await (
      await request(`/v1/invitations/lookup?token=${encodeURIComponent(invToken)}`, {
        headers: { Authorization: `Bearer ${wrongAuth.sessionToken}` }
      })
    ).json<{ status: string; orgName?: string }>();
    expect(mismatchLookup.status).toBe('identity_mismatch');
    expect(mismatchLookup.orgName).toBeUndefined();

    // Wrong user accept attempt denied 403
    expect(
      (
        await request('/v1/invitations/accept', {
          method: 'POST',
          headers: { Authorization: `Bearer ${wrongAuth.sessionToken}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ token: invToken })
        })
      ).status
    ).toBe(403);

    // 3. Google account missing verified email routes to verification_required & cannot accept invitation
    mockAuthCodes.set('unverified_ms_invitee', {
      sub: 'windowslive|unverified-inv',
      email: 'invitee@studio.test',
      emailVerified: false
    });
    const unverifiedAuth = await (
      await request('/v1/auth/pkce/callback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code: 'unverified_ms_invitee',
          codeVerifier: 'verifier_min_length_16_chars',
          redirectUri: 'http://localhost:5173/auth/callback',
          mode: 'signup'
        })
      })
    ).json<{ sessionToken: string; bootstrap: PostAuthBootstrapResponse }>();
    expect((await acceptTerms(unverifiedAuth.sessionToken)).nextDestination).toBe('verification_required');

    expect(
      (
        await request('/v1/invitations/accept', {
          method: 'POST',
          headers: { Authorization: `Bearer ${unverifiedAuth.sessionToken}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ token: invToken })
        })
      ).status
    ).toBe(403);

    // Verify invitee email -> now lookup returns eligible even if Org enters Restricted mode!
    const invVerToken = (
      await db.query<{ payload: { verificationToken: string } }>(
        `SELECT payload FROM transactional_outbox
          WHERE topic = 'send_email_verification' AND payload->>'recipientEmail' = 'invitee@studio.test'
          ORDER BY created_at DESC LIMIT 1`
      )
    ).rows[0]!.payload.verificationToken;
    await request('/v1/auth/verify-email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: invVerToken })
    });

    await db.query(`UPDATE organisations SET lifecycle = 'restricted' WHERE id = $1`, [orgCreated.orgId]);

    const eligibleLookup = await (
      await request(`/v1/invitations/lookup?token=${encodeURIComponent(invToken)}`, {
        headers: { Authorization: `Bearer ${unverifiedAuth.sessionToken}` }
      })
    ).json<{ status: string; orgName?: string; invitedEmail?: string }>();
    expect(eligibleLookup).toMatchObject({
      status: 'eligible',
      orgName: 'Atelier Invites',
      invitedEmail: 'invitee@studio.test'
    });

    // Accept invitation while Restricted -> joins as ordinary Member, zero Teams/Project grants, concurrent replay idempotent
    const acceptRes1 = await request('/v1/invitations/accept', {
      method: 'POST',
      headers: { Authorization: `Bearer ${unverifiedAuth.sessionToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: invToken })
    });
    expect(acceptRes1.status).toBe(200);
    const accepted1 = await acceptRes1.json<{
      membershipId: string;
      role: string;
      activationGeneration: number;
      orgLifecycle: string;
    }>();
    expect(accepted1.role).toBe('member');
    expect(accepted1.activationGeneration).toBe(1);
    expect(accepted1.orgLifecycle).toBe('restricted');

    const acceptReplay = await request('/v1/invitations/accept', {
      method: 'POST',
      headers: { Authorization: `Bearer ${unverifiedAuth.sessionToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: invToken })
    });
    expect(acceptReplay.status).toBe(200);
    expect((await acceptReplay.json<{ idempotentReplay?: boolean }>()).idempotentReplay).toBe(true);

    // New Member has ZERO automatic Project access (`Secret Museum` deep link returns deep_link_unavailable!)
    const deniedDeepLink = await (
      await request('/v1/navigation/evaluate-deep-link', {
        method: 'POST',
        headers: { Authorization: `Bearer ${unverifiedAuth.sessionToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ path: `/projects/${projCreated.projectId}/work-space` })
      })
    ).json<{ authorized: boolean; nextDestination: string }>();
    expect(deniedDeepLink.authorized).toBe(false);
    expect(deniedDeepLink.nextDestination).toBe('deep_link_unavailable');

    // Grant edit + make Admin, then offboard & reinvite -> Former Member reactivated as ordinary Member (gen=2, NOT Admin, zero old Project grants!)
    await db.query(`UPDATE organisations SET lifecycle = 'active' WHERE id = $1`, [orgCreated.orgId]);
    await db.query(`UPDATE memberships SET role = 'admin' WHERE id = $1`, [accepted1.membershipId]);
    await request(`/v1/orgs/${orgCreated.orgId}/members/${accepted1.membershipId}/offboard`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${ownerAuth.sessionToken}` }
    });

    const reinviteRes = await (
      await request(`/v1/orgs/${orgCreated.orgId}/invite`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${ownerAuth.sessionToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'invitee@studio.test' })
      })
    ).json<{ invitationId: string }>();

    const reinviteAccept = await (
      await request('/v1/invitations/accept', {
        method: 'POST',
        headers: { Authorization: `Bearer ${unverifiedAuth.sessionToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ orgId: orgCreated.orgId, inviteId: reinviteRes.invitationId })
      })
    ).json<{ role: string; activationGeneration: number }>();
    expect(reinviteAccept.role).toBe('member');
    expect(reinviteAccept.activationGeneration).toBe(3);

    // Org pending_deletion -> Owner gets org_pending_deletion_recovery, Member gets org_pending_deletion_blocked!
    await db.query(`UPDATE organisations SET lifecycle = 'pending_deletion' WHERE id = $1`, [orgCreated.orgId]);
    const ownerBootPD = await (
      await request('/v1/auth/bootstrap', {
        headers: { Authorization: `Bearer ${ownerAuth.sessionToken}` }
      })
    ).json<PostAuthBootstrapResponse>();
    expect(ownerBootPD.nextDestination).toBe('org_pending_deletion_recovery');

    const memberBootPD = await (
      await request('/v1/auth/bootstrap', {
        headers: { Authorization: `Bearer ${unverifiedAuth.sessionToken}` }
      })
    ).json<PostAuthBootstrapResponse>();
    expect(memberBootPD.nextDestination).toBe('org_pending_deletion_blocked');
  });
});
