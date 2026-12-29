import { Inject, Injectable, Optional } from '@nestjs/common';
import crypto from 'node:crypto';
import {
  AcceptInvitationRequest,
  AcceptTermsRequest,
  ConfirmEmailChangeRequest,
  EmailLoginRequest,
  EmailSignupRequest,
  EvaluateDeepLinkResponse,
  ForgotPasswordRequest,
  LinkAuthMethodRequest,
  OFFICE_DESKTOP_CALLBACK_PORT,
  PendingInvitationSummary,
  PkceCallbackRequest,
  PkceStartRequest,
  ChangePasswordRequest,
  ReauthenticateRequest,
  PostAuthBootstrapResponse,
  RequestEmailChangeRequest,
  ResendVerificationRequest,
  ResetPasswordRequest,
  RevokeSessionRequest,
  SessionInfoResponse,
  VerifyEmailRequest
} from '@cwos/api-contracts';
import {
  AuthProviderKind,
  DomainError,
  OrganisationLifecycle,
  OrganisationRole,
  extractProjectIdFromDeepLink,
  normalizeCanonicalEmail,
  resolveAuthoritativeWorkspaceDestination,
  sanitizeProtectedDeepLinkPath
} from '@cwos/domain';
import {
  AUTH0_ADAPTER_OPTIONS,
  Auth0AdapterOptions,
  AuthenticatedRequestContext,
  CWOS_OPAQUE_SESSION_PREFIX,
  IDENTITY_PROVIDER_ADAPTER,
  IdentityProviderAdapter,
  VerifiedTokenClaims,
  auth0DatabaseSignup,
  auth0PasswordLogin,
  auth0TriggerPasswordReset,
  auth0UpdateUser,
  createPkceAuthorizationRequest,
  exchangeAuth0AuthorizationCode
} from '../../common/auth/auth-context.guard';
import { currentTerms } from '../../common/config/terms';
import { DatabaseService } from '../../common/database/database.service';
import { SqlExecutor } from '@cwos/database';
import { AuditJobsService } from '../audit-jobs/audit-jobs.module';
import { PolicyService } from '../policy/policy.module';
import { AuthRateLimitService } from './auth-rate-limit.service';

const SESSION_TTL_MS = 24 * 60 * 60 * 1000;
const VERIFICATION_TOKEN_TTL_MINUTES = 30;

/** A trial on one computer has no email service. Then nobody may be told that an email was sent. */
export const emailOff = (): boolean => process.env.NODE_ENV !== 'production' && !hasConfiguredExternalEmailProvider();

export function hasConfiguredExternalEmailProvider(): boolean {
  const provider = process.env.EMAIL_PROVIDER?.trim().toLowerCase();
  if (provider === 'mailpit') return process.env.NODE_ENV !== 'production';
  if (provider === 'resend') return Boolean(process.env.RESEND_API_KEY?.trim());
  if (provider === 'postmark') return Boolean(process.env.POSTMARK_SERVER_TOKEN?.trim());
  if (provider === 'webhook') return Boolean(process.env.EMAIL_WEBHOOK_URL?.trim());
  return Boolean(
    process.env.RESEND_API_KEY?.trim() ||
      process.env.POSTMARK_SERVER_TOKEN?.trim() ||
      process.env.EMAIL_WEBHOOK_URL?.trim()
  );
}

function getLocalDevOrigin(): string {
  return (process.env.WEB_ORIGIN?.split(',')[0]?.trim() || 'http://localhost:5173').replace(/\/+$/, '');
}

function assertConfiguredCallback(redirectUri: string): void {
  if (!process.env.CWOS_LAN_BIND_ADDRESS && process.env.NODE_ENV !== 'production') return;
  const origins = (process.env.WEB_ORIGIN ?? '').split(',').map((value) => value.trim().replace(/\/+$/, ''));
  const desktop = `http://127.0.0.1:${OFFICE_DESKTOP_CALLBACK_PORT}/auth/callback`;
  if (origins.some((origin) => origin && redirectUri === origin + '/auth/callback') ||
      redirectUri === desktop || redirectUri === 'com.creativeworkos.app://auth/callback' ||
      (!process.env.CWOS_LAN_BIND_ADDRESS && /^http:\/\/127\.0\.0\.1:\d{1,5}\/auth\/callback$/.test(redirectUri))) return;
  throw new DomainError('FORBIDDEN', 'This sign-in return address is not configured for this server.');
}

function sha256Hex(raw: string): string {
  return crypto.createHash('sha256').update(raw, 'utf8').digest('hex');
}

function mapMethodToConnection(provider: 'google' | 'microsoft' | 'apple' | 'email', databaseConnection: string): string {
  switch (provider) {
    case 'google':
      return 'google-oauth2';
    case 'microsoft':
      return 'windowslive';
    case 'apple':
      return 'apple';
    case 'email':
      return databaseConnection;
  }
}

function mapConnectionOrIssuerToKind(
  issuer: string,
  subject: string,
  explicitKind?: AuthProviderKind
): AuthProviderKind {
  if (explicitKind) return explicitKind;
  if (subject.startsWith('google-oauth2|') || issuer.includes('accounts.google.com')) {
    return 'google';
  }
  if (
    subject.startsWith('windowslive|') ||
    subject.startsWith('waad|') ||
    issuer.includes('login.microsoftonline.com')
  ) {
    return 'microsoft';
  }
  if (subject.startsWith('apple|') || issuer.includes('appleid.apple.com')) return 'apple';
  return 'email_password';
}

export function describeClient(userAgent: string | undefined): string {
  const ua = userAgent ?? '';
  const system = /Windows/.test(ua) ? 'Windows' : /iPhone|iPad/.test(ua) ? 'iOS' : /Mac OS X|Macintosh/.test(ua) ? 'Mac'
    : /Android/.test(ua) ? 'Android' : /Linux/.test(ua) ? 'Linux' : '';
  const app = /CreativeWorkOS|Electron/.test(ua) ? 'Creative Work OS app' : /Edg\//.test(ua) ? 'Edge' : /Firefox\//.test(ua) ? 'Firefox'
    : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : '';
  return app && system ? `${app} on ${system}` : app || system;
}

export interface AuthSessionEstablishmentResult {
  sessionToken: string;
  expiresAt: string;
  bootstrap: PostAuthBootstrapResponse;
}

@Injectable()
export class IdentityService {
  constructor(
    private readonly db: DatabaseService,
    private readonly policy: PolicyService,
    private readonly auditJobs: AuditJobsService,
    private readonly rateLimiter: AuthRateLimitService,
    @Inject(IDENTITY_PROVIDER_ADAPTER) private readonly identityAdapter: IdentityProviderAdapter,
    @Optional() @Inject(AUTH0_ADAPTER_OPTIONS) private readonly auth0Options?: Auth0AdapterOptions
  ) {}

  private resolveAuth0ClientConfig() {
    const domain = this.auth0Options?.domain ?? process.env.AUTH0_DOMAIN;
    const clientId = this.auth0Options?.clientId ?? process.env.AUTH0_CLIENT_ID;
    const audience = this.auth0Options?.audience ?? process.env.AUTH0_AUDIENCE;
    const clientSecret = this.auth0Options?.clientSecret ?? process.env.AUTH0_CLIENT_SECRET;
    const dbConnection =
      this.auth0Options?.dbConnection ??
      process.env.AUTH0_DB_CONNECTION ??
      'Username-Password-Authentication';

    return {
      configured: Boolean(domain && clientId && audience),
      domain: domain ?? '',
      clientId: clientId ?? '',
      audience: audience ?? '',
      clientSecret,
      dbConnection,
      issuer:
        this.auth0Options?.issuer ??
        process.env.AUTH0_ISSUER ??
        (domain ? `https://${domain.replace(/^https?:\/\//i, '').replace(/\/+$/, '')}/` : ''),
      authorizeEndpoint: this.auth0Options?.authorizeEndpoint ?? process.env.AUTH0_AUTHORIZE_ENDPOINT,
      tokenEndpoint: this.auth0Options?.tokenEndpoint ?? process.env.AUTH0_TOKEN_ENDPOINT,
      signupEndpoint: this.auth0Options?.signupEndpoint ?? process.env.AUTH0_SIGNUP_ENDPOINT,
      changePasswordEndpoint:
        this.auth0Options?.changePasswordEndpoint ?? process.env.AUTH0_CHANGE_PASSWORD_ENDPOINT,
      managementClientId: this.auth0Options?.managementClientId ?? process.env.AUTH0_MGMT_CLIENT_ID?.trim(),
      managementClientSecret: this.auth0Options?.managementClientSecret ?? process.env.AUTH0_MGMT_CLIENT_SECRET?.trim(),
      managementApiUrl: this.auth0Options?.managementApiUrl ?? process.env.AUTH0_MGMT_API_URL?.trim(),
      fetchImpl: this.auth0Options?.fetchImpl
    };
  }

  /** True when this server may change a password or email at the provider. Otherwise the provider's own email does it. */
  private get canUpdateProviderUser(): boolean {
    const cfg = this.resolveAuth0ClientConfig();
    return Boolean(cfg.configured && cfg.managementClientId && cfg.managementClientSecret);
  }

  private async updateProviderUser(tx: SqlExecutor, accountId: string, changes: Parameters<typeof auth0UpdateUser>[0]['changes']): Promise<boolean> {
    const identity = await tx.query<{ provider_subject: string }>(
      `SELECT provider_subject FROM auth_identities WHERE account_id = $1 AND provider_kind = 'email_password' LIMIT 1`, [accountId]);
    if (!identity.rows[0]) return false;
    const cfg = this.resolveAuth0ClientConfig();
    await auth0UpdateUser({
      domain: cfg.domain, tokenEndpoint: cfg.tokenEndpoint, managementApiUrl: cfg.managementApiUrl, clientId: cfg.managementClientId!,
      clientSecret: cfg.managementClientSecret!, userId: identity.rows[0].provider_subject, changes, connection: cfg.dbConnection, fetchImpl: cfg.fetchImpl
    });
    return true;
  }

  getEntryConfig() {
    const cfg = this.resolveAuth0ClientConfig();
    return {
      auth0Configured: cfg.configured,
      domain: cfg.configured ? cfg.domain : null,
      connections: ['google', 'microsoft', 'apple', 'email'] as const,
      /** Where people open this installation in a browser. The desktop app uses it for the links someone copies. */
      webAddress: process.env.WEB_ORIGIN?.split(',')[0]?.trim().replace(/\/+$/, '') || null,
      officeServer: Boolean(process.env.CWOS_LAN_BIND_ADDRESS),
      /** Where people get the desktop app. Browsers offer it only when it is set. */
      desktopDownload: process.env.CWOS_DESKTOP_DOWNLOAD_URL?.trim() || null,
      terms: currentTerms()
    };
  }

  startPkceAuth(input: PkceStartRequest, defaultRedirectUri: string) {
    const cfg = this.resolveAuth0ClientConfig();
    if (!cfg.configured) {
      throw new DomainError(
        'UNAUTHENTICATED',
        'Google, Microsoft and Apple are not set up here. Use your email address.'
      );
    }

    const sanitizedDeepLink = sanitizeProtectedDeepLinkPath(input.deepLinkPath);
    const redirectUri = input.redirectUri ?? defaultRedirectUri;
    assertConfiguredCallback(redirectUri);
    const challenge = createPkceAuthorizationRequest({
      domain: cfg.domain,
      clientId: cfg.clientId,
      redirectUri,
      audience: cfg.audience,
      connection: mapMethodToConnection(input.provider, cfg.dbConnection),
      screenHint: input.mode === 'signup' ? 'signup' : 'login',
      authorizeEndpoint: cfg.authorizeEndpoint,
      promptLogin: input.promptLogin
    });

    return {
      authorizationUrl: challenge.authorizationUrl,
      codeVerifier: challenge.codeVerifier,
      codeChallenge: challenge.codeChallenge,
      state: challenge.state,
      nonce: challenge.nonce,
      sanitizedDeepLink,
      inviteTokenPreserved: Boolean(input.inviteToken)
    };
  }

  async completePkceCallback(input: PkceCallbackRequest): Promise<AuthSessionEstablishmentResult> {
    const cfg = this.resolveAuth0ClientConfig();
    if (!cfg.configured) {
      throw new DomainError('UNAUTHENTICATED', 'Sign-in is not set up here.');
    }

    assertConfiguredCallback(input.redirectUri);
    const exchanged = await exchangeAuth0AuthorizationCode({
      domain: cfg.domain,
      clientId: cfg.clientId,
      clientSecret: cfg.clientSecret,
      redirectUri: input.redirectUri,
      code: input.code,
      codeVerifier: input.codeVerifier,
      tokenEndpoint: cfg.tokenEndpoint,
      fetchImpl: cfg.fetchImpl
    });

    const tokenToVerify = exchanged.idToken ?? exchanged.accessToken;
    return this.establishFromVerifiedToken({
      bearerToken: tokenToVerify,
      mode: input.mode,
      deviceId: input.deviceId,
      deepLinkPath: input.deepLinkPath,
      shownTermsVersion: input.shownTermsVersion,
      marketingOptIn: input.marketingOptIn
    }, Boolean(exchanged.idToken));
  }

  async establishFromVerifiedToken(input: {
    bearerToken: string;
    mode?: 'signin' | 'signup';
    providerKind?: AuthProviderKind;
    deviceId?: string;
    deepLinkPath?: string;
    shownTermsVersion?: string;
    marketingOptIn?: boolean;
  }, oidcIdToken = false): Promise<AuthSessionEstablishmentResult> {
    const claims = await this.identityAdapter.verifyBearerToken(input.bearerToken, {
      allowUnverifiedEmail: true,
      oidcIdToken
    });
    const providerKind = mapConnectionOrIssuerToKind(
      claims.issuer,
      claims.providerSubject,
      input.providerKind
    );

    return this.establishSessionFromClaims({
      claims,
      providerKind,
      deviceId: input.deviceId,
      deepLinkPath: input.deepLinkPath,
      acceptedTermsInForm: input.mode === 'signup' && input.shownTermsVersion === currentTerms().version,
      marketingOptIn: input.marketingOptIn
    });
  }

  async signupWithEmail(
    input: EmailSignupRequest,
    rateBucketSuffix: string
  ): Promise<AuthSessionEstablishmentResult> {
    const normalizedEmail = normalizeCanonicalEmail(input.email);
    await this.rateLimiter.assertWithinLimit(`signup:${rateBucketSuffix}`, 10, 60);

    const cfg = this.resolveAuth0ClientConfig();
    if (!cfg.configured) {
      throw new DomainError(
        'UNAUTHENTICATED',
        'Identity provider is not configured (AUTH0_DOMAIN/AUTH0_CLIENT_ID/AUTH0_AUDIENCE).'
      );
    }

    const signedUp = await auth0DatabaseSignup({
      domain: cfg.domain,
      clientId: cfg.clientId,
      connection: cfg.dbConnection,
      email: normalizedEmail,
      password: input.password,
      signupEndpoint: cfg.signupEndpoint,
      fetchImpl: cfg.fetchImpl
    });

    // Enforce verification before allowing Org creation/joining (§8) even if provider returned optimistic flag.
    const claims: VerifiedTokenClaims = {
      issuer: cfg.issuer.replace(/\/+$/, ''),
      providerSubject: signedUp.auth0UserId,
      email: normalizedEmail,
      emailVerified: false,
      displayName: input.displayName,
      reauthenticatedAt: new Date().toISOString()
    };

    return this.establishSessionFromClaims({
      claims,
      providerKind: 'email_password',
      deviceId: input.deviceId,
      deepLinkPath: input.deepLinkPath,
      acceptedTermsInForm: true,
      marketingOptIn: input.marketingOptIn
    });
  }

  async loginWithEmail(
    input: EmailLoginRequest,
    rateBucketSuffix: string
  ): Promise<AuthSessionEstablishmentResult> {
    const normalizedEmail = normalizeCanonicalEmail(input.email);
    await this.rateLimiter.assertWithinLimit(`login:${rateBucketSuffix}:${sha256Hex(normalizedEmail).slice(0, 12)}`, 12, 60);

    const cfg = this.resolveAuth0ClientConfig();
    if (!cfg.configured) {
      throw new DomainError('UNAUTHENTICATED', 'Sign-in is not set up here.');
    }

    const loginRes = await auth0PasswordLogin({
      domain: cfg.domain,
      clientId: cfg.clientId,
      audience: cfg.audience,
      connection: cfg.dbConnection,
      email: await this.resolvePasswordCredentialEmail(normalizedEmail),
      password: input.password,
      clientSecret: cfg.clientSecret,
      tokenEndpoint: cfg.tokenEndpoint,
      fetchImpl: cfg.fetchImpl
    });

    const tokenToVerify = loginRes.idToken ?? loginRes.accessToken;
    return this.establishFromVerifiedToken({
      bearerToken: tokenToVerify,
      mode: 'signin',
      providerKind: 'email_password',
      deviceId: input.deviceId,
      deepLinkPath: input.deepLinkPath
    }, Boolean(loginRes.idToken));
  }

  /**
   * After a verified Email change the account signs in with its new Email, while the password credential at the
   * identity provider keeps the address it was created with. The old address stops working for sign-in.
   */
  private async resolvePasswordCredentialEmail(typedEmail: string): Promise<string> {
    const res = await this.db.query<{ canonical_email: string; credential_email: string | null }>(
      `SELECT a.canonical_email::text AS canonical_email, ai.verified_provider_email::text AS credential_email
         FROM auth_identities ai JOIN accounts a ON a.id = ai.account_id
        WHERE ai.provider_kind = 'email_password'
          AND (a.canonical_email = $1 OR ai.verified_provider_email = $1)`,
      [typedEmail]
    );
    const current = res.rows.find((row) => normalizeCanonicalEmail(row.canonical_email) === typedEmail);
    if (current) return current.credential_email ?? typedEmail;
    if (res.rows.length > 0) throw new DomainError('UNAUTHENTICATED', 'Invalid email or password.');
    return typedEmail;
  }

  private async exchangeProviderProof(proof: { code: string; codeVerifier: string; redirectUri: string }): Promise<VerifiedTokenClaims> {
    const cfg = this.resolveAuth0ClientConfig();
    if (!cfg.configured) throw new DomainError('UNAUTHENTICATED', 'Sign-in is not set up here.');
    assertConfiguredCallback(proof.redirectUri);
    const exchanged = await exchangeAuth0AuthorizationCode({
      domain: cfg.domain, clientId: cfg.clientId, redirectUri: proof.redirectUri, code: proof.code,
      codeVerifier: proof.codeVerifier, clientSecret: cfg.clientSecret, tokenEndpoint: cfg.tokenEndpoint, fetchImpl: cfg.fetchImpl
    });
    return this.identityAdapter.verifyBearerToken(exchanged.idToken ?? exchanged.accessToken, {
      allowUnverifiedEmail: true, oidcIdToken: Boolean(exchanged.idToken)
    });
  }

  /**
   * Fresh reauthentication of the current session (Product §3A.6, §3A.7). The proof must belong to a sign-in
   * method already linked to this account; matching by email alone is never enough.
   */
  async reauthenticate(auth: AuthenticatedRequestContext, input: ReauthenticateRequest): Promise<{ reauthenticated: true }> {
    await this.rateLimiter.assertWithinLimit(`reauth:${auth.accountId}`, 10, 60);
    let claims: VerifiedTokenClaims;
    if ('password' in input) {
      const identity = await this.db.query<{ credential_email: string | null }>(
        `SELECT verified_provider_email::text AS credential_email FROM auth_identities
          WHERE account_id = $1 AND provider_kind = 'email_password' LIMIT 1`,
        [auth.accountId]
      );
      if (!identity.rows[0]) {
        throw new DomainError('VALIDATION_ERROR', 'This account has no password. Confirm with your Google or Microsoft sign-in.');
      }
      const cfg = this.resolveAuth0ClientConfig();
      if (!cfg.configured) throw new DomainError('UNAUTHENTICATED', 'Sign-in is not set up here.');
      try {
        const login = await auth0PasswordLogin({
          domain: cfg.domain, clientId: cfg.clientId, audience: cfg.audience, connection: cfg.dbConnection,
          email: identity.rows[0].credential_email ?? normalizeCanonicalEmail(auth.canonicalEmail),
          password: input.password, clientSecret: cfg.clientSecret, tokenEndpoint: cfg.tokenEndpoint, fetchImpl: cfg.fetchImpl
        });
        claims = await this.identityAdapter.verifyBearerToken(login.idToken ?? login.accessToken, {
          allowUnverifiedEmail: true, oidcIdToken: Boolean(login.idToken)
        });
      } catch (error) {
        // The session itself is still valid, so a wrong password must not look like a signed-out session.
        if (error instanceof DomainError && error.code === 'UNAUTHENTICATED') {
          throw new DomainError('FORBIDDEN', 'That password is not correct.');
        }
        throw error;
      }
    } else {
      claims = await this.exchangeProviderProof(input);
      const provenAt = claims.reauthenticatedAt ? Date.parse(claims.reauthenticatedAt) : Date.now();
      if (Date.now() - provenAt > 15 * 60_000) {
        throw new DomainError('REAUTH_REQUIRED', 'Your provider used an earlier sign-in. Sign in again to confirm it is you.');
      }
    }
    const issuer = claims.issuer.replace(/\/+$/, '');
    const updated = await this.db.query<{ id: string }>(
      `UPDATE auth_sessions SET reauthenticated_at = now(), platform_mfa_at = COALESCE($6, platform_mfa_at)
        WHERE id::text = $1 AND account_id = $2 AND revoked_at IS NULL
          AND EXISTS (SELECT 1 FROM auth_identities ai
                       WHERE ai.account_id = $2 AND ai.provider_subject = $3 AND (ai.issuer = $4 OR ai.issuer = $5))
        RETURNING id`,
      [auth.sessionId, auth.accountId, claims.providerSubject, issuer, `${issuer}/`, claims.platformMfaAt ?? null]
    );
    if (updated.rows.length === 0) {
      throw new DomainError('FORBIDDEN', 'That sign-in does not belong to this account. Use a method you already sign in with.');
    }
    return { reauthenticated: true };
  }

  /** Remembers which app a session was opened from, so a person can recognise it in Active Sessions. */
  async labelSession(sessionToken: string, userAgent: string | undefined): Promise<void> {
    await this.db.query(`UPDATE auth_sessions SET client_label = $1 WHERE session_token_hash = $2`, [
      describeClient(userAgent), sha256Hex(sessionToken)
    ]);
  }

  private async createVerificationRecord(
    tx: SqlExecutor,
    params: {
      accountId: string;
      purpose: 'signup_verification' | 'email_change';
      targetEmail: string;
    }
  ): Promise<string> {
    const rawToken = `cwos_verify_${crypto.randomBytes(24).toString('base64url')}`;
    const tokenHash = sha256Hex(rawToken);
    await tx.query(
      `UPDATE auth_email_verifications
          SET superseded_at = now()
        WHERE account_id = $1 AND purpose = $2 AND consumed_at IS NULL AND superseded_at IS NULL`,
      [params.accountId, params.purpose]
    );
    await tx.query(
      `INSERT INTO auth_email_verifications (account_id, purpose, target_email, token_hash, expires_at)
       VALUES ($1, $2, $3, $4, now() + make_interval(mins => $5))`,
      [params.accountId, params.purpose, params.targetEmail, tokenHash, VERIFICATION_TOKEN_TTL_MINUTES]
    );
    return rawToken;
  }

  private async establishSessionFromClaims(params: {
    claims: VerifiedTokenClaims;
    providerKind: AuthProviderKind;
    deviceId?: string;
    deepLinkPath?: string;
    /** The sign-up page says that continuing accepts the terms, and tells which version it showed. Everyone else is asked after signing in. */
    acceptedTermsInForm?: boolean;
    marketingOptIn?: boolean;
  }): Promise<AuthSessionEstablishmentResult> {
    const normalizedEmail = normalizeCanonicalEmail(params.claims.email || '');
    const resolvedIssuer = params.claims.issuer.replace(/\/+$/, '');
    const deviceId = params.deviceId ?? params.claims.deviceId ?? crypto.randomUUID();
    const sessionToken = `${CWOS_OPAQUE_SESSION_PREFIX}${crypto.randomBytes(32).toString('base64url')}`;
    const sessionTokenHash = sha256Hex(sessionToken);
    const expiresAt = new Date(Date.now() + SESSION_TTL_MS).toISOString();

    const accountId = await this.db.withTransaction(async (tx) => {
      // 1. Lookup strictly by (issuer, provider_subject) — NEVER merge across email!
      const existingIdentity = await tx.query<{
        account_id: string;
        account_status: string;
        email_verified_at: string | null;
        canonical_email: string;
      }>(
        `SELECT a.id AS account_id,
                a.account_status,
                a.email_verified_at::text,
                a.canonical_email::text AS canonical_email
           FROM auth_identities ai
           JOIN accounts a ON a.id = ai.account_id
          WHERE (ai.issuer = $1 OR ai.issuer = $2) AND ai.provider_subject = $3
          FOR UPDATE`,
        [resolvedIssuer, `${resolvedIssuer}/`, params.claims.providerSubject]
      );

      let resolvedAccountId: string;

      if (existingIdentity.rows.length > 0) {
        const row = existingIdentity.rows[0]!;
        if (row.account_status !== 'active') {
          throw new DomainError('FORBIDDEN', 'Account is not active');
        }
        resolvedAccountId = row.account_id;
        if (!row.email_verified_at && params.claims.emailVerified) {
          await tx.query(
            `UPDATE accounts SET email_verified_at = now(), updated_at = now() WHERE id = $1`,
            [resolvedAccountId]
          );
        }
      } else {
        // 2. Check collision with existing canonical verified email (NEVER auto-link!)
        if (normalizedEmail) {
          const emailCollision = await tx.query<{ id: string }>(
            `SELECT id FROM accounts WHERE canonical_email = $1 FOR UPDATE`,
            [normalizedEmail]
          );
          if (emailCollision.rows.length > 0) {
            throw new DomainError(
              'CONFLICT',
              'Sign in using your existing trusted method to continue. Additional sign-in methods can be linked from Account & Security after signing in.',
              { details: { errorSubtype: 'IDENTITY_COLLISION' } }
            );
          }
        }

        const effectiveEmail =
          normalizedEmail || `pending-${crypto.randomUUID()}@unverified.invalid`;
        resolvedAccountId = crypto.randomUUID();
        const emailVerifiedAtSql =
          normalizedEmail && params.claims.emailVerified ? 'now()' : 'NULL';
        const acceptedAtSql = params.acceptedTermsInForm ? 'now()' : 'NULL';

        try {
          await tx.query(
            `INSERT INTO accounts (
               id, canonical_email, email_verified_at, display_name, account_status,
               primary_auth_method, terms_accepted_at, privacy_acknowledged_at, marketing_opt_in
             )
             VALUES ($1, $2, ${emailVerifiedAtSql}, $3, 'active', $4, ${acceptedAtSql}, ${acceptedAtSql}, $5)`,
            [
              resolvedAccountId,
              effectiveEmail,
              params.claims.displayName?.trim() || null,
              params.providerKind,
              Boolean(params.marketingOptIn)
            ]
          );
        } catch (err) {
          // Concurrent registration race guard
          const code = (err as { code?: string })?.code;
          if (code === '23505') {
            throw new DomainError(
              'CONFLICT',
              'Unable to complete registration. If you already have an account, sign in with your existing method.'
            );
          }
          throw err;
        }

        if (params.acceptedTermsInForm) await this.recordTermsAcceptance(tx, resolvedAccountId, currentTerms().version);

        await tx.query(
          `INSERT INTO auth_identities (account_id, issuer, provider_subject, provider_kind, verified_provider_email, is_primary)
           VALUES ($1, $2, $3, $4, $5, true)`,
          [
            resolvedAccountId,
            params.claims.issuer,
            params.claims.providerSubject,
            params.providerKind,
            normalizedEmail || null
          ]
        );

        if (!normalizedEmail || !params.claims.emailVerified) {
          const verificationToken = await this.createVerificationRecord(tx, {
            accountId: resolvedAccountId,
            purpose: 'signup_verification',
            targetEmail: effectiveEmail
          });
          await this.auditJobs.enqueueOutbox(tx, {
            orgId: null,
            topic: 'send_email_verification',
            idempotencyKey: `verify:${resolvedAccountId}:${sha256Hex(verificationToken)}`,
            payload: {
              recipientEmail: effectiveEmail,
              verificationToken
            }
          });
        }

        await tx.query(
          `INSERT INTO auth_sessions (account_id, device_id, reauthenticated_at, expires_at, session_token_hash, auth_method, platform_mfa_at)
           VALUES ($1, $2, now(), $3, $4, $5, $6)`,
          [resolvedAccountId, deviceId, expiresAt, sessionTokenHash, params.providerKind, params.claims.platformMfaAt ?? null]
        );

        return resolvedAccountId;
      }

      await tx.query(
        `INSERT INTO auth_sessions (account_id, device_id, reauthenticated_at, expires_at, session_token_hash, auth_method, platform_mfa_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [
          resolvedAccountId,
          deviceId,
          params.claims.reauthenticatedAt ?? new Date().toISOString(),
          expiresAt,
          sessionTokenHash,
          params.providerKind,
          params.claims.platformMfaAt ?? null
        ]
      );

      return resolvedAccountId;
    });

    const bootstrap = await this.buildBootstrapForAccount(accountId, params.deepLinkPath);
    return { sessionToken, expiresAt, bootstrap };
  }

  private async recordTermsAcceptance(executor: Pick<SqlExecutor, 'query'>, accountId: string, version: string): Promise<void> {
    await executor.query(
      `INSERT INTO terms_acceptances (account_id, terms_version) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
      [accountId, version]
    );
  }

  /** The version the person read must still be the current one. */
  async acceptTerms(auth: AuthenticatedRequestContext, input: AcceptTermsRequest): Promise<{ accepted: true }> {
    if (input.termsVersion !== currentTerms().version) {
      throw new DomainError('CONFLICT', 'The terms have changed. Read the new version before you accept.');
    }
    await this.recordTermsAcceptance(this.db, auth.accountId, input.termsVersion);
    return { accepted: true };
  }

  async verifyEmailToken(input: VerifyEmailRequest): Promise<{
    verified: boolean;
    status: 'verified' | 'already_verified' | 'expired' | 'invalid';
    message: string;
  }> {
    const tokenHash = sha256Hex(input.token);

    return this.db.withTransaction(async (tx) => {
      const res = await tx.query<{
        id: string;
        account_id: string;
        target_email: string;
        expires_at: string;
        consumed_at: string | null;
        superseded_at: string | null;
      }>(
        `SELECT id, account_id, target_email::text, expires_at::text, consumed_at::text, superseded_at::text
           FROM auth_email_verifications
          WHERE token_hash = $1 AND purpose = 'signup_verification'
          FOR UPDATE`,
        [tokenHash]
      );

      if (res.rows.length === 0) {
        return {
          verified: false,
          status: 'invalid',
          message: 'This verification link is invalid. Request a new verification email to continue.'
        };
      }

      const row = res.rows[0]!;
      if (row.consumed_at) {
        return {
          verified: true,
          status: 'already_verified',
          message: 'Your email address is already verified. Continue to your workspace.'
        };
      }
      if (row.superseded_at) {
        return {
          verified: false,
          status: 'invalid',
          message: 'A newer verification link was sent. Use the latest verification link or request another.'
        };
      }
      if (Date.parse(row.expires_at) <= Date.now()) {
        return {
          verified: false,
          status: 'expired',
          message: 'This verification link has expired. Request a new verification email to continue.'
        };
      }

      await tx.query(`UPDATE auth_email_verifications SET consumed_at = now() WHERE id = $1`, [
        row.id
      ]);
      await tx.query(
        `UPDATE accounts
            SET canonical_email = CASE
                  WHEN canonical_email::text LIKE '%@unverified.invalid' THEN $1::citext
                  ELSE canonical_email
                END,
                email_verified_at = COALESCE(email_verified_at, now()),
                updated_at = now()
          WHERE id = $2`,
        [row.target_email, row.account_id]
      );

      return {
        verified: true,
        status: 'verified',
        message: 'Email verified. You can now create or join an Organisation.'
      };
    });
  }

  async resendVerificationEmail(
    input: ResendVerificationRequest,
    auth: AuthenticatedRequestContext | null,
    rateBucketSuffix: string
  ): Promise<{ accepted: true; message: string }> {
    await this.rateLimiter.assertWithinLimit(`resend-verify:${rateBucketSuffix}`, 5, 120);

    const neutralResponse = {
      accepted: true as const,
      message: 'If an unverified account matches this request, a fresh verification email has been sent.'
    };

    const targetAccountId = auth?.accountId;
    const normalizedEmail = input.email ? normalizeCanonicalEmail(input.email) : null;
    if (!targetAccountId && !normalizedEmail) {
      return neutralResponse;
    }

    await this.db.withTransaction(async (tx) => {
      const acctRes = await tx.query<{
        id: string;
        canonical_email: string;
        email_verified_at: string | null;
      }>(
        targetAccountId
          ? `SELECT id, canonical_email::text, email_verified_at::text FROM accounts WHERE id = $1 FOR UPDATE`
          : `SELECT id, canonical_email::text, email_verified_at::text FROM accounts WHERE canonical_email = $1 FOR UPDATE`,
        [targetAccountId ?? normalizedEmail]
      );
      if (acctRes.rows.length === 0) {
        return;
      }
      const acct = acctRes.rows[0]!;
      if (acct.email_verified_at || acct.canonical_email.endsWith('@unverified.invalid')) {
        return;
      }

      const token = await this.createVerificationRecord(tx, {
        accountId: acct.id,
        purpose: 'signup_verification',
        targetEmail: acct.canonical_email
      });
      await this.auditJobs.enqueueOutbox(tx, {
        orgId: null,
        topic: 'send_email_verification',
        idempotencyKey: `verify-resend:${acct.id}:${sha256Hex(token)}`,
        payload: {
          recipientEmail: acct.canonical_email,
          verificationToken: token
        }
      });
    });

    return neutralResponse;
  }

  async forgotPassword(
    input: ForgotPasswordRequest,
    rateBucketSuffix: string
  ): Promise<{ accepted: true; message: string }> {
    const normalizedEmail = normalizeCanonicalEmail(input.email);
    await this.rateLimiter.assertWithinLimit(`forgot-pwd:${rateBucketSuffix}`, 5, 120);

    const cfg = this.resolveAuth0ClientConfig();
    const neutral = {
      accepted: true as const,
      // The same words whether the address has an account or not.
      message: emailOff()
        ? 'No email service is set up here, so no link can be sent.'
        : 'If this address has an account with a password, an email with a link is on its way. It can take a minute, and it may be in the spam folder.'
    };
    if (!this.canUpdateProviderUser || process.env.NODE_ENV === 'production') {
      // Only the provider can change the password, so only the provider's own link is sent.
      if (cfg.configured) await auth0TriggerPasswordReset({
        domain: cfg.domain,
        clientId: cfg.clientId,
        connection: cfg.dbConnection,
        email: await this.resolvePasswordCredentialEmail(normalizedEmail).catch(() => normalizedEmail),
        changePasswordEndpoint: cfg.changePasswordEndpoint,
        fetchImpl: cfg.fetchImpl
      });
      return neutral;
    }

    await this.db.withTransaction(async (tx) => {
      const acctRes = await tx.query<{ id: string }>(
        `SELECT a.id
           FROM accounts a
           JOIN auth_identities ai ON ai.account_id = a.id
          WHERE a.canonical_email = $1
            AND a.account_status = 'active'
            AND ai.provider_kind = 'email_password'
          LIMIT 1`,
        [normalizedEmail]
      );

      if (acctRes.rows.length === 0) {
        // Provider-only accounts do not receive a CWOS password credential or public enumeration leak.
        return;
      }
      const accountId = acctRes.rows[0]!.id;
      const rawToken = `cwos_reset_${crypto.randomBytes(24).toString('base64url')}`;
      await tx.query(
        `UPDATE auth_password_resets
            SET superseded_at = now()
          WHERE account_id = $1 AND consumed_at IS NULL AND superseded_at IS NULL`,
        [accountId]
      );
      await tx.query(
        `INSERT INTO auth_password_resets (account_id, token_hash, expires_at)
         VALUES ($1, $2, now() + interval '30 minutes')`,
        [accountId, sha256Hex(rawToken)]
      );
      await this.auditJobs.enqueueOutbox(tx, {
        orgId: null,
        topic: 'send_password_recovery',
        idempotencyKey: `pwd-reset:${accountId}:${sha256Hex(rawToken)}`,
        payload: {
          recipientEmail: normalizedEmail,
          resetToken: rawToken
        }
      });
    });

    return neutral;
  }

  /** A signed-in change. Without provider credentials on this server, the provider emails a link instead. */
  async changePassword(auth: AuthenticatedRequestContext, input: ChangePasswordRequest): Promise<{ changed: boolean; emailed: boolean }> {
    if (!auth.recentlyReauthenticated) {
      throw new DomainError('REAUTH_REQUIRED', 'Confirm that it is you before you change your password.');
    }
    if (!this.canUpdateProviderUser) {
      await this.forgotPassword({ email: auth.canonicalEmail }, `account:${auth.accountId}`);
      return { changed: false, emailed: true };
    }
    await this.db.withTransaction(async (tx) => {
      if (!(await this.updateProviderUser(tx, auth.accountId, { password: input.newPassword }))) {
        throw new DomainError('VALIDATION_ERROR', 'This account has no password to change.');
      }
      await tx.query(`UPDATE auth_sessions SET revoked_at = now() WHERE account_id = $1 AND id::text <> $2 AND revoked_at IS NULL`, [auth.accountId, auth.sessionId]);
      await this.auditJobs.enqueueOutbox(tx, {
        orgId: null, topic: 'send_security_notice', idempotencyKey: `pwd-changed:${auth.accountId}:${crypto.randomUUID()}`,
        payload: { recipientEmail: auth.canonicalEmail, event: 'password_changed' }
      });
    });
    return { changed: true, emailed: false };
  }

  async resetPassword(input: ResetPasswordRequest): Promise<{ reset: boolean; message: string }> {
    const tokenHash = sha256Hex(input.token);

    return this.db.withTransaction(async (tx) => {
      const res = await tx.query<{
        id: string;
        account_id: string;
        expires_at: string;
        consumed_at: string | null;
        superseded_at: string | null;
      }>(
        `SELECT id, account_id, expires_at::text, consumed_at::text, superseded_at::text
           FROM auth_password_resets
          WHERE token_hash = $1
          FOR UPDATE`,
        [tokenHash]
      );

      if (res.rows.length === 0 || res.rows[0]!.consumed_at || res.rows[0]!.superseded_at) {
        throw new DomainError(
          'PRECONDITION_FAILED',
          'This password reset link is invalid or has already been used.'
        );
      }
      const row = res.rows[0]!;
      if (Date.parse(row.expires_at) <= Date.now()) {
        throw new DomainError(
          'PRECONDITION_FAILED',
          'This password reset link has expired. Request a new password reset to continue.'
        );
      }

      if (!this.canUpdateProviderUser) {
        throw new DomainError('PRECONDITION_FAILED', 'This link cannot change your password. Use the link in the email from the sign-in service.');
      }
      // The provider changes first. If it refuses, nothing here is used up and the link still works.
      if (!(await this.updateProviderUser(tx, row.account_id, { password: input.newPassword }))) {
        throw new DomainError('PRECONDITION_FAILED', 'This account has no password to reset.');
      }
      await tx.query(`UPDATE auth_password_resets SET consumed_at = now() WHERE id = $1`, [row.id]);
      // Invalidate prior sessions without touching stable account_id, memberships, or Project access
      await tx.query(
        `UPDATE auth_sessions SET revoked_at = now() WHERE account_id = $1 AND revoked_at IS NULL`,
        [row.account_id]
      );

      return {
        reset: true,
        message: 'Password updated. Sign in with your new password to continue.'
      };
    });
  }

  private formatProviderIdentity(
    primaryMethod: AuthProviderKind | null,
    identities: Array<{
      provider_kind: AuthProviderKind;
      verified_provider_email: string | null;
      provider_subject: string;
    }>
  ): string | null {
    const external =
      identities.find((row) => row.provider_kind === primaryMethod && row.provider_kind !== 'email_password') ??
      identities.find((row) => row.provider_kind !== 'email_password');
    if (!external) return null;
    const providerLabel = external.provider_kind === 'google' ? 'Google' : external.provider_kind === 'apple' ? 'Apple' : 'Microsoft';
    const handle = external.verified_provider_email?.trim() || external.provider_subject.trim();
    return handle ? `${providerLabel} (${handle})` : `${providerLabel} account`;
  }

  async getSessionInfo(auth: AuthenticatedRequestContext): Promise<SessionInfoResponse> {
    const accountRes = await this.db.query<{
      display_name: string | null;
      primary_auth_method: AuthProviderKind | null;
    }>('SELECT display_name, primary_auth_method FROM accounts WHERE id = $1', [auth.accountId]);
    const idRes = await this.db.query<{
      provider_kind: AuthProviderKind;
      verified_provider_email: string | null;
      provider_subject: string;
    }>(
      `SELECT provider_kind, verified_provider_email::text AS verified_provider_email, provider_subject
         FROM auth_identities WHERE account_id = $1`,
      [auth.accountId]
    );
    const primaryMethod = accountRes.rows[0]?.primary_auth_method ?? null;
    return {
      accountId: auth.accountId,
      canonicalEmail: auth.canonicalEmail,
      emailVerified: auth.emailVerified,
      displayName: accountRes.rows[0]?.display_name ?? null,
      providerIdentity: this.formatProviderIdentity(primaryMethod, idRes.rows),
      primaryAuthMethod: primaryMethod,
      activeMembership: auth.activeMembership
        ? {
            membershipId: auth.activeMembership.membershipId,
            orgId: auth.activeMembership.orgId,
            orgName: auth.activeMembership.orgName,
            orgLifecycle: auth.activeMembership.orgLifecycle,
            role: auth.activeMembership.role,
            isPrimaryOwner: auth.activeMembership.isPrimaryOwner,
            activationGeneration: auth.activeMembership.activationGeneration
          }
        : null
    };
  }

  async getBootstrapState(
    auth: AuthenticatedRequestContext,
    rawDeepLinkPath?: string
  ): Promise<PostAuthBootstrapResponse> {
    return this.buildBootstrapForAccount(auth.accountId, rawDeepLinkPath);
  }

  async buildBootstrapForAccount(
    accountId: string,
    rawDeepLinkPath?: string
  ): Promise<PostAuthBootstrapResponse> {
    const acctRes = await this.db.query<{
      id: string;
      canonical_email: string;
      email_verified_at: string | null;
      display_name: string | null;
      primary_auth_method: AuthProviderKind | null;
      terms_accepted: boolean;
    }>(
      `SELECT id,
              canonical_email::text AS canonical_email,
              email_verified_at::text,
              display_name,
              primary_auth_method,
              EXISTS (SELECT 1 FROM terms_acceptances WHERE account_id = accounts.id AND terms_version = $2) AS terms_accepted
         FROM accounts
        WHERE id = $1`,
      [accountId, currentTerms().version]
    );
    if (acctRes.rows.length === 0) {
      throw new DomainError('UNAUTHENTICATED', 'Account not found');
    }
    const acct = acctRes.rows[0]!;
    const emailVerified = Boolean(acct.email_verified_at);

    const linkedRes = await this.db.query<{
      provider_kind: AuthProviderKind;
      verified_provider_email: string | null;
      provider_subject: string;
    }>(
      `SELECT provider_kind, verified_provider_email::text AS verified_provider_email, provider_subject
         FROM auth_identities WHERE account_id = $1`,
      [accountId]
    );
    const linkedProviders = Array.from(new Set(linkedRes.rows.map((r) => r.provider_kind)));
    const providerIdentity = this.formatProviderIdentity(acct.primary_auth_method, linkedRes.rows);
    const account = {
      accountId: acct.id,
      canonicalEmail: acct.canonical_email,
      emailVerified,
      displayName: acct.display_name,
      providerIdentity,
      primaryAuthMethod: acct.primary_auth_method,
      linkedProviders
    };

    // Until the terms are accepted, nothing about the Organisation is sent, so no app can open a workspace from this.
    if (!acct.terms_accepted) {
      return {
        account,
        activeMembership: null,
        pendingInvitations: [],
        nextDestination: 'terms_required',
        terms: currentTerms(),
        sanitizedDeepLink: null
      };
    }

    const memRes = await this.db.query<{
      membership_id: string;
      org_id: string;
      org_name: string;
      authorization_epoch: string;
      logo_url: string | null;
      show_org_name_on_home: boolean;
      org_lifecycle: OrganisationLifecycle;
      role: OrganisationRole;
      activation_generation: string;
      primary_owner_membership_id: string | null;
      trial_ends_at: string | null;
      entitlement_verified_through: string | null;
    }>(
      `SELECT m.id AS membership_id,
              m.org_id,
              o.display_name AS org_name,
              o.authorization_epoch::text,
              o.logo_url,
              o.show_org_name_on_home,
              o.lifecycle AS org_lifecycle,
              m.role,
              m.activation_generation::text,
              o.primary_owner_membership_id,
              o.trial_ends_at::text,
              o.entitlement_verified_through::text
         FROM memberships m
         JOIN organisations o ON o.id = m.org_id
        WHERE m.account_id = $1 AND m.state = 'active'`,
      [accountId]
    );

    const activeRow = memRes.rows[0];
    const activeMembership = activeRow
      ? {
          membershipId: activeRow.membership_id,
          orgId: activeRow.org_id,
          orgName: activeRow.org_name,
          orgLogoUrl: activeRow.logo_url,
          showOrgNameOnHome: Boolean(activeRow.show_org_name_on_home),
          entitlementVerifiedThrough:
            activeRow.role === 'owner' ? activeRow.entitlement_verified_through : null,
          trialEndsAt: activeRow.role === 'owner' ? activeRow.trial_ends_at : null,
          authorizationEpoch: Number(activeRow.authorization_epoch),
          orgLifecycle: activeRow.org_lifecycle,
          role: activeRow.role,
          isPrimaryOwner: activeRow.primary_owner_membership_id === activeRow.membership_id,
          activationGeneration: Number(activeRow.activation_generation)
        }
      : null;

    let pendingInvitations: PendingInvitationSummary[] = [];
    if (emailVerified && !activeMembership) {
      const invRes = await this.db.query<{
        id: string;
        org_id: string;
        org_name: string;
        invited_email: string;
        created_at: string;
        expires_at: string;
      }>(
        `SELECT i.id,
                i.org_id,
                o.display_name AS org_name,
                i.invited_email::text AS invited_email,
                i.created_at::text,
                i.expires_at::text
           FROM org_invitations i
           JOIN organisations o ON o.id = i.org_id
          WHERE i.invited_email = $1
            AND i.state = 'pending'
            AND i.expires_at > now()
            AND o.lifecycle IN ('active', 'restricted')
          ORDER BY i.created_at DESC`,
        [acct.canonical_email]
      );

      pendingInvitations = invRes.rows.map((r) => ({
        invitationId: r.id,
        orgId: r.org_id,
        orgName: r.org_name,
        invitedEmail: r.invited_email,
        invitedAt: new Date(r.created_at).toISOString(),
        expiresAt: new Date(r.expires_at).toISOString()
      }));
    }

    let deepLinkEvaluation: EvaluateDeepLinkResponse | null = null;
    if (rawDeepLinkPath) {
      deepLinkEvaluation = await this.evaluateDeepLinkForAccount(
        accountId,
        emailVerified,
        activeMembership,
        rawDeepLinkPath
      );
    }

    const nextDestination = deepLinkEvaluation
      ? deepLinkEvaluation.nextDestination
      : resolveAuthoritativeWorkspaceDestination({
          emailVerified,
          activeMembership
        });

    const isOrgManager =
      activeMembership !== null &&
      (activeMembership.role === 'owner' || activeMembership.role === 'admin');
    const trialEndsAt =
      isOrgManager && activeRow
        ? (activeRow.trial_ends_at ?? activeRow.entitlement_verified_through)
        : null;
    const daysRemaining = trialEndsAt
      ? Math.max(0, Math.ceil((Date.parse(trialEndsAt) - Date.now()) / (24 * 60 * 60 * 1000)))
      : null;

    let devVerificationHint: { code: string; link: string } | null = null;
    if (
      !emailVerified &&
      emailOff()
    ) {
      const latestVer = await this.db.query<{ verification_token: string | null }>(
        `SELECT payload->>'verificationToken' AS verification_token
           FROM transactional_outbox
          WHERE topic = 'send_email_verification'
            AND payload->>'recipientEmail' = $1
          ORDER BY created_at DESC
          LIMIT 1`,
        [acct.canonical_email]
      );
      const devCode = latestVer.rows[0]?.verification_token;
      if (devCode) {
        devVerificationHint = {
          code: devCode,
          link: `${getLocalDevOrigin()}/?verify=${encodeURIComponent(devCode)}`
        };
      }
    }

    return {
      account,
      activeMembership,
      pendingInvitations,
      nextDestination,
      sanitizedDeepLink: deepLinkEvaluation?.sanitizedPath ?? null,
      deepLinkUnavailableReason: deepLinkEvaluation?.unavailableReason ?? null,
      trialInfo: isOrgManager ? { trialEndsAt, daysRemaining } : null,
      devVerificationHint
    };
  }

  async evaluateDeepLink(
    auth: AuthenticatedRequestContext,
    rawPath: string
  ): Promise<EvaluateDeepLinkResponse> {
    return this.evaluateDeepLinkForAccount(
      auth.accountId,
      auth.emailVerified,
      auth.activeMembership,
      rawPath
    );
  }

  private async evaluateDeepLinkForAccount(
    accountId: string,
    emailVerified: boolean,
    activeMembership: {
      membershipId: string;
      orgId: string;
      orgLifecycle: OrganisationLifecycle;
      role: OrganisationRole;
      isPrimaryOwner: boolean;
      activationGeneration: number;
    } | null,
    rawPath: string
  ): Promise<EvaluateDeepLinkResponse> {
    const sanitizedPath = sanitizeProtectedDeepLinkPath(rawPath);
    if (!sanitizedPath || sanitizedPath === '/') {
      const dest = resolveAuthoritativeWorkspaceDestination({ emailVerified, activeMembership });
      return {
        authorized: false,
        sanitizedPath,
        nextDestination: dest,
        unavailableReason: sanitizedPath === null ? 'Destination path is invalid.' : null
      };
    }

    if (!emailVerified || !activeMembership || activeMembership.orgLifecycle === 'deleted') {
      const dest = resolveAuthoritativeWorkspaceDestination({ emailVerified, activeMembership });
      return {
        authorized: false,
        sanitizedPath,
        nextDestination: dest,
        unavailableReason: 'Destination is unavailable until signed in with an active Organisation.'
      };
    }

    if (activeMembership.orgLifecycle === 'pending_deletion') {
      const dest = resolveAuthoritativeWorkspaceDestination({ emailVerified, activeMembership });
      return {
        authorized: false,
        sanitizedPath,
        nextDestination: dest,
        unavailableReason: 'This workspace is pending deletion.'
      };
    }

    const projectId = extractProjectIdFromDeepLink(sanitizedPath);
    if (projectId) {
      const authCtx: AuthenticatedRequestContext = {
        accountId: accountId as AuthenticatedRequestContext['accountId'],
        canonicalEmail: '',
        emailVerified,
        sessionId: 'deep-link-check',
        deviceId: '00000000-0000-4000-8000-000000000000',
        recentlyReauthenticated: false,
        activeMembership: {
          membershipId: activeMembership.membershipId as NonNullable<AuthenticatedRequestContext['activeMembership']>['membershipId'],
          orgId: activeMembership.orgId as NonNullable<AuthenticatedRequestContext['activeMembership']>['orgId'],
          orgName: '',
          orgLifecycle: activeMembership.orgLifecycle,
          role: activeMembership.role,
          membershipState: 'active',
          activationGeneration: activeMembership.activationGeneration,
          isPrimaryOwner: activeMembership.isPrimaryOwner,
          authorizationEpoch: 1,
          entitlementVerifiedThrough: null
        }
      };
      try {
        const resolved = await this.policy.resolveEffectiveProjectAccess(null, authCtx, projectId);
        const allowed = resolved.effective.level !== 'none' && resolved.projectLifecycle !== 'trashed';
        return {
          authorized: allowed,
          sanitizedPath: allowed ? sanitizedPath : null,
          nextDestination: allowed ? 'deep_link_authorized' : 'deep_link_unavailable',
          unavailableReason: allowed
            ? null
            : 'This item is unavailable or you no longer have access.'
        };
      } catch {
        return {
          authorized: false,
          sanitizedPath: null,
          nextDestination: 'deep_link_unavailable',
          unavailableReason: 'This item is unavailable or you no longer have access.'
        };
      }
    }

    if (sanitizedPath.startsWith('/org-settings')) {
      const requiresOwner = /^\/org-settings\/management(?:[/?]|$)/.test(sanitizedPath);
      const allowed = requiresOwner
        ? activeMembership.role === 'owner'
        : activeMembership.role === 'owner' || activeMembership.role === 'admin';
      return {
        authorized: allowed,
        sanitizedPath: allowed ? sanitizedPath : null,
        nextDestination: allowed ? 'deep_link_authorized' : 'deep_link_unavailable',
        unavailableReason: allowed
          ? null
          : 'This destination is unavailable for your current access level.'
      };
    }

    return {
      authorized: true,
      sanitizedPath,
      nextDestination: 'deep_link_authorized',
      unavailableReason: null
    };
  }

  /**
   * Deliberate credential linking (Product §3A.1; Tech §8; Phase 01 §11):
   * Requires trusted session, fresh reauthentication, verified provider credential proof,
   * explicit confirmation, uniqueness validation, and transactional audit/outbox notification.
   */
  async linkAuthMethod(
    auth: AuthenticatedRequestContext,
    input: LinkAuthMethodRequest
  ): Promise<{ linked: true; accountId: string; providerKind: AuthProviderKind }> {
    if (!auth.emailVerified) {
      throw new DomainError('FORBIDDEN', 'Verify your canonical email before linking sign-in methods');
    }
    if (!auth.recentlyReauthenticated || !input.reauthAssertion.trim()) {
      throw new DomainError(
        'REAUTH_REQUIRED',
        'Confirm that it is you before you add a way to sign in.'
      );
    }

    let issuer: string | undefined;
    let providerSubject: string | undefined;
    let verifiedEmail: string | null = null;
    let providerKind: AuthProviderKind = input.providerKind ?? 'email_password';

    if (input.newPassword) {
      const existingPassword = await this.db.query<{ id: string }>(
        `SELECT id FROM auth_identities WHERE account_id = $1 AND provider_kind = 'email_password'`,
        [auth.accountId]
      );
      if (existingPassword.rows.length > 0) {
        throw new DomainError('CONFLICT', 'This account already signs in with an email and password.');
      }
      const cfg = this.resolveAuth0ClientConfig();
      if (!cfg.configured) throw new DomainError('UNAUTHENTICATED', 'Sign-in is not set up here.');
      verifiedEmail = normalizeCanonicalEmail(auth.canonicalEmail);
      const created = await auth0DatabaseSignup({
        domain: cfg.domain, clientId: cfg.clientId, connection: cfg.dbConnection, email: verifiedEmail,
        password: input.newPassword, signupEndpoint: cfg.signupEndpoint, fetchImpl: cfg.fetchImpl
      });
      issuer = cfg.issuer.replace(/\/+$/, '');
      providerSubject = created.auth0UserId;
      providerKind = 'email_password';
    } else if (input.newProviderToken || input.newProviderCode) {
      const newClaims = input.newProviderCode
        ? await this.exchangeProviderProof(input.newProviderCode)
        : await this.identityAdapter.verifyBearerToken(input.newProviderToken!, { allowUnverifiedEmail: false });
      if (!newClaims.emailVerified) {
        throw new DomainError('FORBIDDEN', 'Verify the email address with that provider before linking it.');
      }
      issuer = newClaims.issuer.replace(/\/+$/, '');
      providerSubject = newClaims.providerSubject;
      verifiedEmail = newClaims.email;
      providerKind = mapConnectionOrIssuerToKind(issuer, providerSubject, input.providerKind);
    }

    if (!issuer || !providerSubject) {
      throw new DomainError(
        'VALIDATION_ERROR',
        'Sign in with the method you want to add, so it can be verified'
      );
    }

    return this.db.withTransaction(async (tx) => {
      const existing = await tx.query<{ account_id: string }>(
        'SELECT account_id FROM auth_identities WHERE (issuer = $1 OR issuer = $2) AND provider_subject = $3 FOR UPDATE',
        [issuer, `${issuer}/`, providerSubject]
      );
      if (existing.rows.length > 0) {
        if (existing.rows[0]!.account_id === auth.accountId) {
          return { linked: true as const, accountId: auth.accountId, providerKind };
        }
        throw new DomainError(
          'EMAIL_COLLISION_REQUIRES_EXPLICIT_LINK',
          'This credential belongs to another account; accounts cannot be silently merged'
        );
      }

      await tx.query(
        `INSERT INTO auth_identities (account_id, issuer, provider_subject, provider_kind, verified_provider_email, is_primary)
         VALUES ($1, $2, $3, $4, $5, false)`,
        [auth.accountId, issuer, providerSubject, providerKind, verifiedEmail]
      );

      if (auth.activeMembership) {
        await this.auditJobs.appendAudit(tx, {
          orgId: auth.activeMembership.orgId,
          actorAccountId: auth.accountId,
          targetKind: 'account',
          targetId: auth.accountId,
          action: 'auth_method_linked',
          metadata: { providerKind }
        });
      }

      await this.auditJobs.enqueueOutbox(tx, {
        orgId: auth.activeMembership?.orgId ?? null,
        topic: 'send_security_notice',
        idempotencyKey: `sec-link:${auth.accountId}:${sha256Hex(`${issuer}:${providerSubject}`)}`,
        payload: {
          recipientEmail: auth.canonicalEmail,
          event: 'auth_method_linked',
          providerKind
        }
      });

      return { linked: true as const, accountId: auth.accountId, providerKind };
    });
  }

  /**
   * Step 1 of Canonical Email Change (Phase 01 §12):
   * Fresh reauthentication + uniqueness check + verification link to proposed email
   * + security notice to previous email. Previous canonical Email remains active until confirmed!
   */
  async requestEmailChange(
    auth: AuthenticatedRequestContext,
    input: RequestEmailChangeRequest
  ): Promise<{ pendingVerification: true; proposedEmail: string }> {
    if (!auth.emailVerified) {
      throw new DomainError('FORBIDDEN', 'Verify your current email before changing it');
    }
    if (!auth.recentlyReauthenticated || !input.reauthAssertion.trim()) {
      throw new DomainError(
        'REAUTH_REQUIRED',
        'Confirm that it is you before you change your email.'
      );
    }

    const proposedEmail = normalizeCanonicalEmail(input.newEmail);
    if (proposedEmail === normalizeCanonicalEmail(auth.canonicalEmail)) {
      throw new DomainError('VALIDATION_ERROR', 'New email must differ from your current canonical email');
    }

    return this.db.withTransaction(async (tx) => {
      const collision = await tx.query<{ id: string }>(
        `SELECT id FROM accounts WHERE canonical_email = $1 FOR UPDATE`,
        [proposedEmail]
      );
      if (collision.rows.length > 0) {
        throw new DomainError(
          'CONFLICT',
          'That email address cannot be assigned to this account.'
        );
      }

      const verifyToken = await this.createVerificationRecord(tx, {
        accountId: auth.accountId,
        purpose: 'email_change',
        targetEmail: proposedEmail
      });

      await this.auditJobs.enqueueOutbox(tx, {
        orgId: auth.activeMembership?.orgId ?? null,
        topic: 'send_email_change_verification',
        idempotencyKey: `email-chg-verify:${auth.accountId}:${sha256Hex(verifyToken)}`,
        payload: {
          recipientEmail: proposedEmail,
          verificationToken: verifyToken
        }
      });

      await this.auditJobs.enqueueOutbox(tx, {
        orgId: auth.activeMembership?.orgId ?? null,
        topic: 'send_email_change_notice',
        idempotencyKey: `email-chg-notice:${auth.accountId}:${sha256Hex(verifyToken)}`,
        payload: {
          recipientEmail: auth.canonicalEmail,
          proposedEmail
        }
      });

      return { pendingVerification: true as const, proposedEmail };
    });
  }

  /**
   * Step 2 of Canonical Email Change (§12):
   * Verifies token belonging to the account holder, checks uniqueness, updates canonical_email
   * WITHOUT altering internal account_id, memberships, or Project access.
   */
  async confirmEmailChange(
    auth: AuthenticatedRequestContext,
    input: ConfirmEmailChangeRequest
  ): Promise<{ changed: true; canonicalEmail: string; accountId: string }> {
    const tokenHash = sha256Hex(input.token);

    return this.db.withTransaction(async (tx) => {
      const res = await tx.query<{
        id: string;
        account_id: string;
        target_email: string;
        expires_at: string;
        consumed_at: string | null;
        superseded_at: string | null;
      }>(
        `SELECT id, account_id, target_email::text, expires_at::text, consumed_at::text, superseded_at::text
           FROM auth_email_verifications
          WHERE token_hash = $1 AND purpose = 'email_change'
          FOR UPDATE`,
        [tokenHash]
      );

      if (res.rows.length === 0 || res.rows[0]!.account_id !== auth.accountId) {
        throw new DomainError('FORBIDDEN', 'This link belongs to another account. Sign in with that account and open it again.');
      }
      const row = res.rows[0]!;
      if (row.consumed_at || row.superseded_at || Date.parse(row.expires_at) <= Date.now()) {
        throw new DomainError('PRECONDITION_FAILED', 'Email change verification link has expired or been replaced');
      }

      const duplicate = await tx.query<{ id: string }>(
        `SELECT id FROM accounts WHERE canonical_email = $1 AND id <> $2 FOR UPDATE`,
        [row.target_email, auth.accountId]
      );
      if (duplicate.rows.length > 0) {
        throw new DomainError('CONFLICT', 'Requested email address is no longer available');
      }

      // Password recovery is sent by the provider, so it must know the new address too when this server may tell it.
      if (this.canUpdateProviderUser && (await this.updateProviderUser(tx, auth.accountId, { email: row.target_email.toLowerCase(), email_verified: true }))) {
        await tx.query(`UPDATE auth_identities SET verified_provider_email = $1 WHERE account_id = $2 AND provider_kind = 'email_password'`,
          [row.target_email, auth.accountId]);
      }
      await tx.query(`UPDATE auth_email_verifications SET consumed_at = now() WHERE id = $1`, [
        row.id
      ]);
      await tx.query(
        `UPDATE accounts
            SET canonical_email = $1::citext,
                email_verified_at = now(),
                updated_at = now()
          WHERE id = $2`,
        [row.target_email, auth.accountId]
      );

      if (auth.activeMembership) {
        await this.auditJobs.appendAudit(tx, {
          orgId: auth.activeMembership.orgId,
          actorAccountId: auth.accountId,
          targetKind: 'account',
          targetId: auth.accountId,
          action: 'canonical_email_changed',
          metadata: { previousEmail: auth.canonicalEmail }
        });
      }

      return {
        changed: true as const,
        canonicalEmail: row.target_email.toLowerCase(),
        accountId: auth.accountId
      };
    });
  }

  async revokeSession(
    auth: AuthenticatedRequestContext,
    input: RevokeSessionRequest
  ): Promise<{ revokedCount: number }> {
    return this.db.withTransaction(async (tx) => {
      if (input.revokeAllOtherSessions) {
        const res = await tx.query<{ id: string }>(
          `UPDATE auth_sessions
              SET revoked_at = now()
            WHERE account_id = $1 AND id::text <> $2 AND revoked_at IS NULL
            RETURNING id`,
          [auth.accountId, auth.sessionId]
        );
        return { revokedCount: res.rowCount };
      }

      const targetSessionId = input.sessionId ?? auth.sessionId;
      if (targetSessionId === 'stateless-session') {
        return { revokedCount: 0 };
      }

      const res = await tx.query<{ id: string }>(
        `UPDATE auth_sessions
            SET revoked_at = now()
          WHERE id = $1 AND account_id = $2 AND revoked_at IS NULL
          RETURNING id`,
        [targetSessionId, auth.accountId]
      );
      return { revokedCount: res.rowCount };
    });
  }
}

export type { AcceptInvitationRequest };
