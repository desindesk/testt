export interface PreflightIssue {
  gate: 'AUTH-01' | 'LEGAL-01' | 'EMAIL-VENDOR-01' | 'OPS-01' | 'BILL-01' | 'SQLITE-BINDING';
  severity: 'error' | 'warning';
  code: string;
  message: string;
  remediation: string;
}

export interface PreflightReport {
  ok: boolean;
  mode: 'development' | 'test' | 'production';
  databaseMode: 'external_postgres' | 'embedded_pglite';
  emailAdapterMode: 'resend' | 'postmark' | 'http_webhook' | 'mailpit' | 'boundary_journal';
  issues: PreflightIssue[];
}

export function validateRuntimeConfig(env: NodeJS.ProcessEnv = process.env): PreflightReport {
  const issues: PreflightIssue[] = [];
  const rawMode = (env.NODE_ENV ?? 'development').toLowerCase();
  const mode: PreflightReport['mode'] =
    rawMode === 'production' ? 'production' : rawMode === 'test' ? 'test' : 'development';

  const dbUrl = env.DATABASE_URL?.trim() ?? '';
  const databaseMode: PreflightReport['databaseMode'] =
    dbUrl && !dbUrl.startsWith('pglite://') ? 'external_postgres' : 'embedded_pglite';

  if (mode === 'production' && databaseMode !== 'external_postgres') {
    issues.push({
      gate: 'OPS-01',
      severity: 'error',
      code: 'PROD_POSTGRES_REQUIRED',
      message: 'Production runtime requires external managed PostgreSQL via DATABASE_URL.',
      remediation: 'Set DATABASE_URL=postgres://<user>:<pass>@<host>:5432/<db>?sslmode=require'
    });
  }

  const domain = env.AUTH0_DOMAIN?.trim() ?? '';
  const audience = env.AUTH0_AUDIENCE?.trim() ?? '';

  if (domain.startsWith('http://') || domain.startsWith('https://')) {
    issues.push({
      gate: 'AUTH-01',
      severity: 'warning',
      code: 'AUTH0_DOMAIN_SCHEME',
      message: 'AUTH0_DOMAIN should be a bare hostname without protocol scheme.',
      remediation: 'Set AUTH0_DOMAIN=your-tenant.us.auth0.com (not https://...)'
    });
  }

  if (audience.includes('/api/v2')) {
    issues.push({
      gate: 'AUTH-01',
      severity: 'error',
      code: 'AUTH0_MANAGEMENT_API_AUDIENCE',
      message:
        'AUTH0_AUDIENCE is configured to the Auth0 Management API (/api/v2/), which issues encrypted JWE tokens instead of RS256 JWKS API tokens.',
      remediation:
        'Create a dedicated Custom API in Auth0 Dashboard (e.g. https://api.creativeworkos.app/v1) with RS256 signing and set AUTH0_AUDIENCE to that identifier.'
    });
  }

  if (mode === 'production' && (!domain || !audience || !env.AUTH0_CLIENT_ID?.trim())) {
    issues.push({
      gate: 'AUTH-01',
      severity: 'error',
      code: 'AUTH0_CONFIG_MISSING',
      message: 'Production AUTH-01 configuration requires AUTH0_DOMAIN and AUTH0_AUDIENCE.',
      remediation: 'Configure AUTH0_DOMAIN, AUTH0_AUDIENCE, and AUTH0_CLIENT_ID from your Auth0 tenant.'
    });
  }

  if (mode === 'production') {
    const origin = env.WEB_ORIGIN?.split(',')[0]?.trim();
    let externalHttps = false;
    try {
      const url = new URL(origin ?? '');
      externalHttps = url.protocol === 'https:' && url.href === url.origin + '/' &&
        !['localhost', '[::1]'].includes(url.hostname) && !url.hostname.startsWith('127.');
    } catch {
      // The same operator-facing issue covers a missing or malformed origin.
    }
    if (!externalHttps) issues.push({
      gate: 'OPS-01', severity: 'error', code: 'PUBLIC_ORIGIN_REQUIRED',
      message: 'The first WEB_ORIGIN must be the HTTPS address employees can open.',
      remediation: 'Set WEB_ORIGIN to the deployment browser origin, including its port when required.'
    });
    if (!/^[A-Za-z0-9+/]{43}=$/.test(env.CWOS_CONFIG_ENCRYPTION_KEY?.trim() ?? '')) issues.push({
      gate: 'OPS-01', severity: 'error', code: 'CONFIG_ENCRYPTION_KEY_REQUIRED',
      message: 'A 32-byte base64 CWOS_CONFIG_ENCRYPTION_KEY is required in production.',
      remediation: 'Provision the same server-side encryption key to the API and worker.'
    });
  }

  if (mode === 'production' && !(env.CWOS_TERMS_VERSION?.trim() && env.CWOS_TERMS_URL?.trim() && env.CWOS_PRIVACY_URL?.trim())) {
    issues.push({
      gate: 'LEGAL-01',
      severity: 'error',
      code: 'TERMS_DOCUMENT_MISSING',
      message: 'Production needs published Terms and a Privacy Policy, because everyone must accept them before a workspace opens.',
      remediation: 'Set CWOS_TERMS_VERSION, CWOS_TERMS_URL and CWOS_PRIVACY_URL.'
    });
  }

  const emailProviderRaw = (env.EMAIL_PROVIDER ?? '').trim().toLowerCase();
  const hasResend = Boolean(env.RESEND_API_KEY?.trim());
  const hasPostmark = Boolean(env.POSTMARK_SERVER_TOKEN?.trim());
  const hasWebhook = Boolean(env.EMAIL_WEBHOOK_URL?.trim());
  const emailAdapterMode: PreflightReport['emailAdapterMode'] =
    emailProviderRaw === 'mailpit' ? 'mailpit' :
      emailProviderRaw === 'resend' || (!emailProviderRaw && hasResend)
      ? 'resend'
      : emailProviderRaw === 'postmark' || (!emailProviderRaw && hasPostmark)
        ? 'postmark'
        : emailProviderRaw === 'webhook' || hasWebhook
          ? 'http_webhook'
          : 'boundary_journal';

  if (emailProviderRaw === 'resend' && !hasResend) {
    issues.push({
      gate: 'EMAIL-VENDOR-01',
      severity: 'error',
      code: 'RESEND_KEY_MISSING',
      message: 'EMAIL_PROVIDER=resend is set without RESEND_API_KEY.',
      remediation: 'Provide RESEND_API_KEY from Resend or switch EMAIL_PROVIDER.'
    });
  }
  if (emailProviderRaw === 'postmark' && !hasPostmark) {
    issues.push({
      gate: 'EMAIL-VENDOR-01',
      severity: 'error',
      code: 'POSTMARK_TOKEN_MISSING',
      message: 'EMAIL_PROVIDER=postmark is set without POSTMARK_SERVER_TOKEN.',
      remediation: 'Provide POSTMARK_SERVER_TOKEN from Postmark or switch EMAIL_PROVIDER.'
    });
  }
  if (emailProviderRaw === 'webhook' && !hasWebhook) issues.push({
    gate: 'EMAIL-VENDOR-01', severity: 'error', code: 'EMAIL_WEBHOOK_URL_MISSING',
    message: 'EMAIL_PROVIDER=webhook requires EMAIL_WEBHOOK_URL.',
    remediation: 'Set the URL of the authorised outbound email relay.'
  });

  const fromAddress = (env.EMAIL_FROM_ADDRESS ?? '').trim().toLowerCase();
  if (mode === 'production') {
    if (emailAdapterMode === 'boundary_journal' || emailAdapterMode === 'mailpit') {
      issues.push({
        gate: 'EMAIL-VENDOR-01',
        severity: 'error',
        code: 'PROD_EMAIL_ADAPTER_UNCONFIGURED',
        message: 'Production worker requires live transactional email provider credentials.',
        remediation: 'Configure EMAIL_PROVIDER=resend|postmark|webhook and its API credentials.'
      });
    }
    if (!fromAddress || fromAddress.endsWith('.example') || fromAddress.includes('localhost')) {
      issues.push({
        gate: 'EMAIL-VENDOR-01',
        severity: 'error',
        code: 'DKIM_SENDER_DOMAIN_INVALID',
        message: 'EMAIL_FROM_ADDRESS must use a verified custom domain with SPF/DKIM DNS records in production.',
        remediation: 'Set EMAIL_FROM_ADDRESS=noreply@yourdomain.com after verifying SPF & DKIM DNS records.'
      });
    }
  }

  const hasError = issues.some((i) => i.severity === 'error');
  return {
    ok: !hasError,
    mode,
    databaseMode,
    emailAdapterMode,
    issues
  };
}
