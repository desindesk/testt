import {
  CanActivate,
  ExecutionContext,
  Inject,
  Injectable,
  Optional,
  createParamDecorator
} from '@nestjs/common';
import { Request } from 'express';
import crypto from 'node:crypto';
import {
  AccountId,
  DomainError,
  MembershipId,
  OrganisationId,
  OrganisationLifecycle,
  OrganisationRole,
  MembershipState,
  asBrand
} from '@cwos/domain';
import { currentTerms } from '../config/terms';
import { DatabaseService } from '../database/database.service';

export interface AuthenticatedRequestContext {
  accountId: AccountId;
  canonicalEmail: string;
  emailVerified: boolean;
  sessionId: string;
  deviceId: string;
  recentlyReauthenticated: boolean;
  activeMembership: {
    membershipId: MembershipId;
    orgId: OrganisationId;
    orgName: string;
    orgLifecycle: OrganisationLifecycle;
    role: OrganisationRole;
    membershipState: MembershipState;
    activationGeneration: number;
    isPrimaryOwner: boolean;
    authorizationEpoch: number;
    entitlementVerifiedThrough: string | null;
  } | null;
}

export interface VerifiedTokenClaims {
  issuer: string;
  providerSubject: string;
  email: string;
  emailVerified: boolean;
  displayName?: string;
  sessionId?: string;
  deviceId?: string;
  reauthenticatedAt?: string;
  platformMfaAt?: string;
}

export interface JsonWebKeyWithKid extends crypto.JsonWebKey {
  kid?: string;
  alg?: string;
  use?: string;
  kty: string;
}

export interface Auth0AdapterOptions {
  domain?: string;
  audience?: string;
  clientId?: string;
  clientSecret?: string;
  dbConnection?: string;
  issuer?: string;
  jwksUri?: string;
  authorizeEndpoint?: string;
  tokenEndpoint?: string;
  signupEndpoint?: string;
  changePasswordEndpoint?: string;
  /** Machine credentials that may update a user's password and email at the provider. Both are optional. */
  managementClientId?: string;
  managementClientSecret?: string;
  managementApiUrl?: string;
  clockSkewSeconds?: number;
  cacheTtlMs?: number;
  jwksFetcher?: (uri: string) => Promise<{ keys: JsonWebKeyWithKid[] }>;
  fetchImpl?: typeof fetch;
}

export const AUTH0_ADAPTER_OPTIONS = Symbol('AUTH0_ADAPTER_OPTIONS');

export interface VerifyBearerOptions {
  allowUnverifiedEmail?: boolean;
  /** Only for tokens returned directly by the provider to a server-side exchange. */
  oidcIdToken?: boolean;
}

export interface IdentityProviderAdapter {
  readonly mode: 'auth0' | 'test_hmac';
  verifyBearerToken(token: string, options?: VerifyBearerOptions): Promise<VerifiedTokenClaims>;
}

export const IDENTITY_PROVIDER_ADAPTER = Symbol('IDENTITY_PROVIDER_ADAPTER');

export interface PkceAuthorizationChallenge {
  authorizationUrl: string;
  codeVerifier: string;
  codeChallenge: string;
  state: string;
  nonce: string;
}

/**
 * Generates an OIDC Authorization Code + PKCE (S256) challenge URL for Auth0 login
 * (Google / Microsoft / Email+Password behind Auth0 Universal Login; AUTH-01).
 */
export function createPkceAuthorizationRequest(params: {
  domain: string;
  clientId: string;
  redirectUri: string;
  audience?: string;
  connection?: string;
  screenHint?: 'signup' | 'login';
  authorizeEndpoint?: string;
  promptLogin?: boolean;
}): PkceAuthorizationChallenge {
  const cleanDomain = params.domain.replace(/^https?:\/\//i, '').replace(/\/+$/, '');
  const codeVerifier = crypto.randomBytes(32).toString('base64url');
  const codeChallenge = crypto.createHash('sha256').update(codeVerifier).digest('base64url');
  const state = crypto.randomBytes(24).toString('base64url');
  const nonce = crypto.randomBytes(24).toString('base64url');

  const url = new URL(params.authorizeEndpoint ?? `https://${cleanDomain}/authorize`);
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('client_id', params.clientId);
  url.searchParams.set('redirect_uri', params.redirectUri);
  url.searchParams.set('scope', 'openid profile email');
  url.searchParams.set('code_challenge', codeChallenge);
  url.searchParams.set('code_challenge_method', 'S256');
  url.searchParams.set('state', state);
  url.searchParams.set('nonce', nonce);
  if (params.audience) {
    url.searchParams.set('audience', params.audience);
  }
  if (params.connection) {
    url.searchParams.set('connection', params.connection);
  }
  if (params.screenHint) {
    url.searchParams.set('screen_hint', params.screenHint);
  }
  if (params.promptLogin) {
    url.searchParams.set('prompt', 'login');
  }

  return {
    authorizationUrl: url.toString(),
    codeVerifier,
    codeChallenge,
    state,
    nonce
  };
}

/**
 * Auth0 Database / Password-Realm helpers for server-mediated Auth0 credentials (AUTH-01).
 * Creative Work OS never hashes or persists user passwords independently.
 */
export async function auth0DatabaseSignup(params: {
  domain: string;
  clientId: string;
  connection: string;
  email: string;
  password: string;
  signupEndpoint?: string;
  fetchImpl?: typeof fetch;
}): Promise<{ auth0UserId: string; email: string; emailVerified: boolean }> {
  const cleanDomain = params.domain.replace(/^https?:\/\//i, '').replace(/\/+$/, '');
  const endpoint = params.signupEndpoint ?? `https://${cleanDomain}/dbconnections/signup`;
  const doFetch = params.fetchImpl ?? fetch;

  const response = await doFetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({
      client_id: params.clientId,
      email: params.email,
      password: params.password,
      connection: params.connection
    }),
    signal: AbortSignal.timeout(8000)
  });

  if (!response.ok) {
    // Keep public error neutral against account enumeration (Product §3A.1)
    throw new DomainError(
      'VALIDATION_ERROR',
      'The account could not be made. Check your details, or sign in if you already have one.'
    );
  }
  const body = (await response.json()) as {
    _id?: string;
    id?: string;
    email?: string;
    email_verified?: boolean;
  };
  const userId = body._id ?? body.id;
  if (!userId) {
    throw new DomainError('UNAUTHENTICATED', 'Auth0 database signup returned incomplete user identity');
  }
  return {
    auth0UserId: userId.startsWith('auth0|') ? userId : `auth0|${userId}`,
    email: (body.email ?? params.email).toLowerCase(),
    emailVerified: Boolean(body.email_verified)
  };
}

export async function auth0PasswordLogin(params: {
  domain: string;
  clientId: string;
  audience: string;
  connection: string;
  email: string;
  password: string;
  clientSecret?: string;
  tokenEndpoint?: string;
  fetchImpl?: typeof fetch;
}): Promise<{ accessToken: string; idToken?: string }> {
  const cleanDomain = params.domain.replace(/^https?:\/\//i, '').replace(/\/+$/, '');
  const endpoint = params.tokenEndpoint ?? `https://${cleanDomain}/oauth/token`;
  const doFetch = params.fetchImpl ?? fetch;

  const response = await doFetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({
      grant_type: 'http://auth0.com/oauth/grant-type/password-realm',
      username: params.email,
      password: params.password,
      audience: params.audience,
      scope: 'openid profile email',
      client_id: params.clientId,
      ...(params.clientSecret ? { client_secret: params.clientSecret } : {}),
      realm: params.connection
    }),
    signal: AbortSignal.timeout(8000)
  });

  if (!response.ok) {
    throw new DomainError('UNAUTHENTICATED', 'Invalid email or password.');
  }
  const body = (await response.json()) as { access_token?: string; id_token?: string };
  if (!body.access_token && !body.id_token) {
    throw new DomainError('UNAUTHENTICATED', 'Invalid email or password.');
  }
  return {
    accessToken: body.access_token ?? body.id_token!,
    idToken: body.id_token
  };
}

export async function auth0TriggerPasswordReset(params: {
  domain: string;
  clientId: string;
  connection: string;
  email: string;
  changePasswordEndpoint?: string;
  fetchImpl?: typeof fetch;
}): Promise<void> {
  const cleanDomain = params.domain.replace(/^https?:\/\//i, '').replace(/\/+$/, '');
  const endpoint =
    params.changePasswordEndpoint ?? `https://${cleanDomain}/dbconnections/change_password`;
  const doFetch = params.fetchImpl ?? fetch;

  await doFetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({
      client_id: params.clientId,
      email: params.email,
      connection: params.connection
    }),
    signal: AbortSignal.timeout(8000)
  }).catch(() => undefined); // Always preserve account-enumeration neutrality
}

/**
 * Changes the password or email of a database user through Auth0's Management API. Creative Work OS keeps no password,
 * so this is the only way a change made here can take effect. Throws when the provider refuses it.
 */
export async function auth0UpdateUser(params: {
  domain: string;
  tokenEndpoint?: string;
  managementApiUrl?: string;
  clientId: string;
  clientSecret: string;
  userId: string;
  changes: { password: string } | { email: string; email_verified: true };
  connection: string;
  fetchImpl?: typeof fetch;
}): Promise<void> {
  const cleanDomain = params.domain.replace(/^https?:\/\//i, '').replace(/\/+$/, '');
  const api = (params.managementApiUrl ?? `https://${cleanDomain}/api/v2`).replace(/\/+$/, '');
  const doFetch = params.fetchImpl ?? fetch;
  const refused = () => new DomainError('PRECONDITION_FAILED', 'The sign-in service did not accept this change. Nothing was changed.');
  const headers = { 'Content-Type': 'application/json', Accept: 'application/json' };
  const tokenRes = await doFetch(params.tokenEndpoint ?? `https://${cleanDomain}/oauth/token`, {
    method: 'POST', headers, signal: AbortSignal.timeout(8000),
    body: JSON.stringify({ grant_type: 'client_credentials', client_id: params.clientId, client_secret: params.clientSecret, audience: `${api}/` })
  }).catch(() => { throw refused(); });
  const { access_token: token } = (tokenRes.ok ? await tokenRes.json().catch(() => ({})) : {}) as { access_token?: string };
  if (!token) throw refused();
  const res = await doFetch(`${api}/users/${encodeURIComponent(params.userId)}`, {
    method: 'PATCH', headers: { ...headers, Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(8000),
    body: JSON.stringify({ ...params.changes, connection: params.connection })
  }).catch(() => { throw refused(); });
  if (!res.ok) throw refused();
}

/**
 * Exchanges an OAuth 2.0 Authorization Code + PKCE verifier at Auth0's `/oauth/token` endpoint.
 */
export async function exchangeAuth0AuthorizationCode(params: {
  domain: string;
  clientId: string;
  clientSecret?: string;
  redirectUri: string;
  code: string;
  codeVerifier: string;
  tokenEndpoint?: string;
  fetchImpl?: typeof fetch;
}): Promise<{ accessToken: string; idToken?: string; tokenType: string; expiresIn: number }> {
  const cleanDomain = params.domain.replace(/^https?:\/\//i, '').replace(/\/+$/, '');
  const endpoint = params.tokenEndpoint ?? `https://${cleanDomain}/oauth/token`;
  const doFetch = params.fetchImpl ?? fetch;

  const response = await doFetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({
      grant_type: 'authorization_code',
      client_id: params.clientId,
      client_secret: params.clientSecret,
      code: params.code,
      code_verifier: params.codeVerifier,
      redirect_uri: params.redirectUri
    }),
    signal: AbortSignal.timeout(8000)
  });

  if (!response.ok) {
    throw new DomainError(
      'UNAUTHENTICATED',
      `Auth0 authorization code exchange failed (${response.status})`
    );
  }
  const body = (await response.json()) as {
    access_token?: string;
    id_token?: string;
    token_type?: string;
    expires_in?: number;
  };
  if (!body.access_token) {
    throw new DomainError('UNAUTHENTICATED', 'Auth0 token response omitted access_token');
  }
  return {
    accessToken: body.access_token,
    idToken: body.id_token,
    tokenType: body.token_type ?? 'Bearer',
    expiresIn: typeof body.expires_in === 'number' ? body.expires_in : 3600
  };
}

function normalizeIssuer(raw: string): string {
  return raw.replace(/\/+$/, '');
}

/**
 * Real OIDC / JWKS RS256 bearer-token verifier for Auth0 (AUTH-01).
 * Uses Node native `crypto.verify('RSA-SHA256')` against JWK public keys, caches keys with
 * automatic rotation refetch on `kid` miss, enforces `alg === 'RS256'`, `iss`, `aud`, `exp`,
 * `nbf`, `sub`, and `email_verified === true`, and fails closed when unconfigured.
 */
@Injectable()
export class Auth0IdentityAdapter implements IdentityProviderAdapter {
  public readonly mode = 'auth0' as const;
  private cachedKeys = new Map<string, crypto.KeyObject>();
  private cacheExpiresAtMs = 0;

  constructor(
    @Optional() @Inject(AUTH0_ADAPTER_OPTIONS) private readonly options?: Auth0AdapterOptions
  ) {}

  private resolveConfig() {
    const rawDomain = this.options?.domain ?? process.env.AUTH0_DOMAIN;
    const audience = this.options?.audience ?? process.env.AUTH0_AUDIENCE;
    const explicitIssuer = this.options?.issuer ?? process.env.AUTH0_ISSUER;
    const explicitJwksUri = this.options?.jwksUri ?? process.env.AUTH0_JWKS_URI;

    if ((!rawDomain && (!explicitIssuer || !explicitJwksUri)) || !audience) {
      throw new DomainError(
        'UNAUTHENTICATED',
        'Auth0 configuration is incomplete (AUTH0_DOMAIN & AUTH0_AUDIENCE required); refusing unverified authentication'
      );
    }

    const cleanDomain = rawDomain?.replace(/^https?:\/\//i, '').replace(/\/+$/, '');
    const normalizedIssuer = normalizeIssuer(explicitIssuer ?? `https://${cleanDomain}`);
    const jwksUri = explicitJwksUri ?? `https://${cleanDomain}/.well-known/jwks.json`;

    return {
      normalizedIssuer,
      audience,
      jwksUri,
      clockSkewSeconds: this.options?.clockSkewSeconds ?? 30,
      cacheTtlMs: this.options?.cacheTtlMs ?? 5 * 60 * 1000
    };
  }

  private async fetchJwks(jwksUri: string, cacheTtlMs: number): Promise<void> {
    const doFetch = this.options?.fetchImpl ?? fetch;
    const payload = this.options?.jwksFetcher
      ? await this.options.jwksFetcher(jwksUri)
      : await (async () => {
          const response = await doFetch(jwksUri, {
            method: 'GET',
            headers: { Accept: 'application/json' },
            signal: AbortSignal.timeout(5000)
          });
          if (!response.ok) {
            throw new DomainError(
              'UNAUTHENTICATED',
              `Failed to retrieve Auth0 JWKS (${response.status})`
            );
          }
          return (await response.json()) as { keys?: JsonWebKeyWithKid[] };
        })();

    const keys = Array.isArray(payload.keys) ? payload.keys : [];
    const nextCache = new Map<string, crypto.KeyObject>();
    for (const jwk of keys) {
      if (jwk.kty === 'RSA' && jwk.kid && (!jwk.use || jwk.use === 'sig')) {
        nextCache.set(jwk.kid, crypto.createPublicKey({ key: jwk, format: 'jwk' }));
      }
    }
    this.cachedKeys = nextCache;
    this.cacheExpiresAtMs = Date.now() + cacheTtlMs;
  }

  private async getSigningKey(
    kid: string,
    jwksUri: string,
    cacheTtlMs: number
  ): Promise<crypto.KeyObject> {
    const now = Date.now();
    if (now >= this.cacheExpiresAtMs || !this.cachedKeys.has(kid)) {
      await this.fetchJwks(jwksUri, cacheTtlMs);
    }
    const key = this.cachedKeys.get(kid);
    if (!key) {
      throw new DomainError('UNAUTHENTICATED', `Signing key "${kid}" not found in Auth0 JWKS`);
    }
    return key;
  }

  async verifyBearerToken(
    token: string,
    options?: VerifyBearerOptions
  ): Promise<VerifiedTokenClaims> {
    const config = this.resolveConfig();
    const parts = token.split('.');
    if (parts.length !== 3) {
      throw new DomainError('UNAUTHENTICATED', 'Malformed JWT bearer token');
    }
    const [headerB64, payloadB64, signatureB64] = parts as [string, string, string];

    let header: { alg?: unknown; kid?: unknown };
    let payload: Record<string, unknown>;
    try {
      header = JSON.parse(Buffer.from(headerB64, 'base64url').toString('utf8')) as {
        alg?: unknown;
        kid?: unknown;
      };
      payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as Record<
        string,
        unknown
      >;
    } catch {
      throw new DomainError('UNAUTHENTICATED', 'Invalid JWT encoding');
    }

    if (header.alg !== 'RS256' || typeof header.kid !== 'string' || !header.kid) {
      throw new DomainError('UNAUTHENTICATED', 'Unsupported or missing JWT signing algorithm/kid');
    }

    const publicKey = await this.getSigningKey(header.kid, config.jwksUri, config.cacheTtlMs);
    const verified = crypto.verify(
      'RSA-SHA256',
      Buffer.from(`${headerB64}.${payloadB64}`, 'utf8'),
      publicKey,
      Buffer.from(signatureB64, 'base64url')
    );
    if (!verified) {
      throw new DomainError('UNAUTHENTICATED', 'Invalid JWT RS256 signature');
    }

    if (typeof payload.iss !== 'string' || normalizeIssuer(payload.iss) !== config.normalizedIssuer) {
      throw new DomainError('UNAUTHENTICATED', 'JWT issuer mismatch');
    }

    const expectedAudience = options?.oidcIdToken
      ? this.options?.clientId ?? process.env.AUTH0_CLIENT_ID
      : config.audience;
    const audClaim = payload.aud;
    const validAud =
      Boolean(expectedAudience) && (audClaim === expectedAudience ||
      (Array.isArray(audClaim) && audClaim.includes(expectedAudience)));
    if (!validAud) {
      throw new DomainError('UNAUTHENTICATED', 'JWT audience mismatch');
    }
    if (options?.oidcIdToken &&
        ((payload.azp !== undefined && payload.azp !== expectedAudience) ||
          (Array.isArray(audClaim) && audClaim.length > 1 && payload.azp !== expectedAudience))) {
      throw new DomainError('UNAUTHENTICATED', 'OIDC authorised party mismatch');
    }

    const nowSec = Math.floor(Date.now() / 1000);
    if (typeof payload.exp !== 'number' || nowSec >= payload.exp + config.clockSkewSeconds) {
      throw new DomainError('UNAUTHENTICATED', 'JWT has expired');
    }
    if (typeof payload.nbf === 'number' && nowSec + config.clockSkewSeconds < payload.nbf) {
      throw new DomainError('UNAUTHENTICATED', 'JWT is not yet valid');
    }

    const sub = typeof payload.sub === 'string' ? payload.sub : '';
    const customEmail = payload['https://creativeworkos.app/email'];
    const email =
      typeof payload.email === 'string'
        ? payload.email
        : typeof customEmail === 'string'
          ? customEmail
          : '';
    const customEmailVerified = payload['https://creativeworkos.app/email_verified'];
    const emailVerified = payload.email_verified === true || customEmailVerified === true;

    if (!sub || !email || (!emailVerified && !options?.allowUnverifiedEmail)) {
      throw new DomainError(
        'UNAUTHENTICATED',
        'JWT must include verified subject and canonical verified email claims'
      );
    }

    const sessionIdClaim = payload['https://creativeworkos.app/session_id'];
    const deviceIdClaim = payload['https://creativeworkos.app/device_id'];
    const reauthIsoClaim = payload['https://creativeworkos.app/reauthenticated_at'];
    const platformMfaClaim = payload['https://creativeworkos.app/platform_mfa_at'];
    const mfaTime = typeof platformMfaClaim === 'string' ? Date.parse(platformMfaClaim) : NaN;
    const displayNameClaim = typeof payload.name === 'string' ? payload.name : undefined;
    const reauthenticatedAt =
      typeof reauthIsoClaim === 'string'
        ? reauthIsoClaim
        : typeof payload.auth_time === 'number'
          ? new Date(payload.auth_time * 1000).toISOString()
          : undefined;

    return {
      issuer: payload.iss,
      providerSubject: sub,
      email: email.toLowerCase(),
      emailVerified: Boolean(emailVerified),
      displayName: displayNameClaim,
      sessionId: typeof sessionIdClaim === 'string' ? sessionIdClaim : undefined,
      deviceId: typeof deviceIdClaim === 'string' ? deviceIdClaim : undefined,
      reauthenticatedAt,
      platformMfaAt: Number.isFinite(mfaTime) && mfaTime <= Date.now() ? new Date(mfaTime).toISOString() : undefined
    };
  }
}

/**
 * Deterministic HMAC-SHA256 token verifier for automated integration/security tests ONLY.
 * Strictly blocked whenever NODE_ENV === 'production'.
 */
export class TestHmacIdentityAdapter implements IdentityProviderAdapter {
  public readonly mode = 'test_hmac' as const;

  constructor(private readonly secret: string) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('TestHmacIdentityAdapter MUST NEVER be constructed in production');
    }
    if (!secret || secret.length < 16) {
      throw new Error('TestHmacIdentityAdapter requires a non-trivial secret');
    }
  }

  signToken(claims: VerifiedTokenClaims): string {
    const payloadB64 = Buffer.from(JSON.stringify(claims), 'utf8').toString('base64url');
    const sig = crypto.createHmac('sha256', this.secret).update(payloadB64).digest('base64url');
    return `${payloadB64}.${sig}`;
  }

  async verifyBearerToken(
    token: string,
    options?: VerifyBearerOptions
  ): Promise<VerifiedTokenClaims> {
    if (process.env.NODE_ENV === 'production') {
      throw new DomainError('UNAUTHENTICATED', 'Test adapter disabled in production');
    }
    const parts = token.split('.');
    if (parts.length !== 2) {
      throw new DomainError('UNAUTHENTICATED', 'Malformed bearer token');
    }
    const [payloadB64, sig] = parts as [string, string];
    const expected = crypto.createHmac('sha256', this.secret).update(payloadB64).digest('base64url');
    if (sig.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) {
      throw new DomainError('UNAUTHENTICATED', 'Invalid token signature');
    }
    const parsed = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as VerifiedTokenClaims;
    if (!parsed.issuer || !parsed.providerSubject || (!parsed.emailVerified && !options?.allowUnverifiedEmail)) {
      throw new DomainError('UNAUTHENTICATED', 'Unverified or incomplete identity claims');
    }
    return parsed;
  }
}

export const CWOS_SESSION_COOKIE_NAME = 'cwos_session';
export const CWOS_OPAQUE_SESSION_PREFIX = 'cwos_sess_';

export function extractBearerOrSessionToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const trimmed = authHeader.slice('Bearer '.length).trim();
    if (trimmed) return trimmed;
  }

  const rawCookie = req.headers.cookie;
  if (typeof rawCookie === 'string' && rawCookie.length > 0) {
    for (const part of rawCookie.split(';')) {
      const eqIdx = part.indexOf('=');
      if (eqIdx <= 0) continue;
      const name = part.slice(0, eqIdx).trim();
      if (name === CWOS_SESSION_COOKIE_NAME) {
        try {
          return decodeURIComponent(part.slice(eqIdx + 1).trim());
        } catch {
          return part.slice(eqIdx + 1).trim();
        }
      }
    }
  }
  return null;
}

export interface RequestWithAuth extends Request {
  authContext?: AuthenticatedRequestContext;
}

async function resolveAuthenticatedContext(
  db: DatabaseService,
  adapter: IdentityProviderAdapter,
  token: string
): Promise<AuthenticatedRequestContext> {
  let accountId: string;
  let canonicalEmail: string;
  let emailVerified: boolean;
  let sessionId: string;
  let deviceId: string;
  let recentlyReauthenticated = false;

  if (token.startsWith(CWOS_OPAQUE_SESSION_PREFIX)) {
    const tokenHash = crypto.createHash('sha256').update(token, 'utf8').digest('hex');
    const sessRes = await db.query<{
      session_id: string;
      account_id: string;
      device_id: string;
      canonical_email: string;
      email_verified: boolean;
      account_status: string;
      revoked_at: string | null;
      expires_at: string;
      reauthenticated_at: string | null;
    }>(
      `SELECT s.id AS session_id,
              s.account_id,
              s.device_id::text AS device_id,
              a.canonical_email::text AS canonical_email,
              (a.email_verified_at IS NOT NULL) AS email_verified,
              a.account_status,
              s.revoked_at::text,
              s.expires_at::text,
              s.reauthenticated_at::text
         FROM auth_sessions s
         JOIN accounts a ON a.id = s.account_id
        WHERE s.session_token_hash = $1`,
      [tokenHash]
    );
    if (sessRes.rows.length === 0) {
      throw new DomainError('UNAUTHENTICATED', 'You are signed out. Sign in again.');
    }
    const sess = sessRes.rows[0]!;
    if (sess.account_status !== 'active') {
      throw new DomainError('UNAUTHENTICATED', 'Account is not active');
    }
    if (sess.revoked_at || Date.parse(sess.expires_at) <= Date.now()) {
      throw new DomainError('UNAUTHENTICATED', 'You are signed out. Sign in again.');
    }
    accountId = sess.account_id;
    canonicalEmail = sess.canonical_email;
    emailVerified = sess.email_verified;
    sessionId = sess.session_id;
    deviceId = sess.device_id;
    if (sess.reauthenticated_at) {
      const reauthMs = Date.parse(sess.reauthenticated_at);
      recentlyReauthenticated = Number.isFinite(reauthMs) && Date.now() - reauthMs <= 15 * 60 * 1000;
    }
  } else {
    const claims = await adapter.verifyBearerToken(token);

    // Resolve internal stable account_id ONLY via explicit (issuer, provider_subject) mapping.
    // NEVER match/merge accounts solely on matching email!
    const acctRes = await db.query<{
      account_id: string;
      canonical_email: string;
      email_verified: boolean;
      account_status: string;
    }>(
      `SELECT a.id AS account_id,
              a.canonical_email::text AS canonical_email,
              (a.email_verified_at IS NOT NULL) AS email_verified,
              a.account_status
         FROM auth_identities ai
         JOIN accounts a ON a.id = ai.account_id
        WHERE ai.issuer = $1 AND ai.provider_subject = $2`,
      [claims.issuer, claims.providerSubject]
    );

    if (acctRes.rows.length === 0) {
      throw new DomainError('UNAUTHENTICATED', 'Identity credential is not linked to an account');
    }
    const acct = acctRes.rows[0]!;
    if (acct.account_status !== 'active') {
      throw new DomainError('UNAUTHENTICATED', 'Account is not active');
    }

    if (claims.reauthenticatedAt) {
      const reauthMs = Date.parse(claims.reauthenticatedAt);
      recentlyReauthenticated = Number.isFinite(reauthMs) && Date.now() - reauthMs <= 15 * 60 * 1000;
    }

    if (claims.sessionId) {
      const sessRes = await db.query<{
        revoked_at: string | null;
        expires_at: string;
        reauthenticated_at: string | null;
      }>(
        `SELECT revoked_at::text, expires_at::text, reauthenticated_at::text
           FROM auth_sessions
          WHERE id = $1 AND account_id = $2`,
        [claims.sessionId, acct.account_id]
      );
      if (sessRes.rows.length === 0) {
        throw new DomainError('UNAUTHENTICATED', 'Session not found');
      }
      const sess = sessRes.rows[0]!;
      if (sess.revoked_at || Date.parse(sess.expires_at) <= Date.now()) {
        throw new DomainError('UNAUTHENTICATED', 'You are signed out. Sign in again.');
      }
      if (sess.reauthenticated_at) {
        const reauthMs = Date.parse(sess.reauthenticated_at);
        recentlyReauthenticated =
          recentlyReauthenticated || (Number.isFinite(reauthMs) && Date.now() - reauthMs <= 15 * 60 * 1000);
      }
    }

    accountId = acct.account_id;
    canonicalEmail = acct.canonical_email;
    emailVerified = acct.email_verified;
    sessionId = claims.sessionId ?? 'stateless-session';
    deviceId = claims.deviceId ?? '00000000-0000-4000-8000-000000000000';
  }

  const memRes = await db.query<{
    membership_id: string;
    org_id: string;
    org_name: string;
    org_lifecycle: OrganisationLifecycle;
    role: OrganisationRole;
    state: MembershipState;
    activation_generation: string;
    primary_owner_membership_id: string | null;
    authorization_epoch: string;
    entitlement_verified_through: string | null;
  }>(
    `SELECT m.id AS membership_id,
            m.org_id,
            o.display_name AS org_name,
            o.lifecycle AS org_lifecycle,
            m.role,
            m.state,
            m.activation_generation::text,
            o.primary_owner_membership_id,
            o.authorization_epoch::text,
            o.entitlement_verified_through::text
       FROM memberships m
       JOIN organisations o ON o.id = m.org_id
      WHERE m.account_id = $1 AND m.state = 'active'`,
    [accountId]
  );

  const activeRow = memRes.rows[0];
  return {
    accountId: asBrand<AccountId>(accountId),
    canonicalEmail,
    emailVerified,
    sessionId,
    deviceId,
    recentlyReauthenticated,
    activeMembership: activeRow
      ? {
          membershipId: asBrand<MembershipId>(activeRow.membership_id),
          orgId: asBrand<OrganisationId>(activeRow.org_id),
          orgName: activeRow.org_name,
          orgLifecycle: activeRow.org_lifecycle,
          role: activeRow.role,
          membershipState: activeRow.state,
          activationGeneration: Number(activeRow.activation_generation),
          isPrimaryOwner: activeRow.primary_owner_membership_id === activeRow.membership_id,
          authorizationEpoch: Number(activeRow.authorization_epoch),
          entitlementVerifiedThrough: activeRow.entitlement_verified_through
        }
      : null
  };
}

@Injectable()
export class AuthContextGuard implements CanActivate {
  constructor(
    @Inject(IDENTITY_PROVIDER_ADAPTER) private readonly adapter: IdentityProviderAdapter,
    private readonly db: DatabaseService
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<RequestWithAuth>();
    req.authContext = await this.authenticate(req);
    return true;
  }

  /** Also used to re-check a long-lived connection. */
  async authenticate(req: Request): Promise<AuthenticatedRequestContext> {
    const token = extractBearerOrSessionToken(req);
    if (!token) {
      throw new DomainError('UNAUTHENTICATED', 'Missing authentication credential');
    }
    const auth = await resolveAuthenticatedContext(this.db, this.adapter, token);
    // Sign-in routes stay open so a person can read and accept the terms, or sign out. Everything else waits.
    if (!req.path.startsWith('/v1/auth/')) {
      const accepted = await this.db.query(
        'SELECT 1 FROM terms_acceptances WHERE account_id = $1 AND terms_version = $2',
        [auth.accountId, currentTerms().version]
      );
      if (accepted.rows.length === 0) {
        throw new DomainError('TERMS_REQUIRED', 'Accept the Terms and Conditions to continue.');
      }
    }
    return auth;
  }
}

@Injectable()
export class OptionalAuthContextGuard implements CanActivate {
  constructor(
    @Inject(IDENTITY_PROVIDER_ADAPTER) private readonly adapter: IdentityProviderAdapter,
    private readonly db: DatabaseService
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<RequestWithAuth>();
    const token = extractBearerOrSessionToken(req);
    if (!token) {
      req.authContext = undefined;
      return true;
    }
    try {
      req.authContext = await resolveAuthenticatedContext(this.db, this.adapter, token);
    } catch {
      req.authContext = undefined;
    }
    return true;
  }
}

export const CurrentAuth = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthenticatedRequestContext => {
    const req = ctx.switchToHttp().getRequest<RequestWithAuth>();
    if (!req.authContext) {
      throw new DomainError('UNAUTHENTICATED', 'Authentication context missing');
    }
    return req.authContext;
  }
);

export const OptionalCurrentAuth = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthenticatedRequestContext | null => {
    const req = ctx.switchToHttp().getRequest<RequestWithAuth>();
    return req.authContext ?? null;
  }
);
