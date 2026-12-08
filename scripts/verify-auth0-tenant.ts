import { validateRuntimeConfig } from '../apps/api/src/common/config/runtime-preflight';

export interface Auth0TenantVerificationResult {
  ok: boolean;
  configured: boolean;
  domainValid: boolean;
  audienceValid: boolean;
  oidcDiscoveryOk: boolean;
  jwksRs256Count: number;
  managementAuditStatus: 'skipped_no_token' | 'verified' | 'failed';
  issues: string[];
}

const BARE_HOSTNAME_RE = /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/i;

export function isValidBareAuth0Domain(domain: string | undefined): boolean {
  const trimmed = (domain ?? '').trim();
  return Boolean(trimmed && BARE_HOSTNAME_RE.test(trimmed));
}

export async function verifyAuth0TenantConfig(
  env: NodeJS.ProcessEnv = process.env,
  fetchImpl: typeof fetch = fetch
): Promise<Auth0TenantVerificationResult> {
  const issues: string[] = [];
  const rawDomain = (env.AUTH0_DOMAIN ?? '').trim();
  const rawAudience = (env.AUTH0_AUDIENCE ?? '').trim();
  const preflight = validateRuntimeConfig({ ...env, NODE_ENV: 'production' });

  const domainValid = isValidBareAuth0Domain(rawDomain);
  if (!rawDomain) {
    issues.push('AUTH0_DOMAIN is unset. Configure bare tenant hostname (e.g. tenant.us.auth0.com).');
  } else if (!domainValid) {
    issues.push('AUTH0_DOMAIN must be a valid bare hostname without https:// scheme, path, @, or spaces.');
  }

  const audienceValid = Boolean(rawAudience) && !rawAudience.includes('/api/v2');
  if (!rawAudience) {
    issues.push('AUTH0_AUDIENCE is unset. Create a Custom API with RS256 and set its identifier.');
  } else if (rawAudience.includes('/api/v2')) {
    issues.push('AUTH0_AUDIENCE points to Management API (/api/v2/), which violates AUTH-01.');
  }

  for (const issue of preflight.issues) {
    if (issue.gate === 'AUTH-01' && !issues.includes(issue.message)) {
      issues.push(issue.message);
    }
  }

  if (!domainValid) {
    return {
      ok: false,
      configured: false,
      domainValid: false,
      audienceValid,
      oidcDiscoveryOk: false,
      jwksRs256Count: 0,
      managementAuditStatus: 'skipped_no_token',
      issues
    };
  }

  let oidcDiscoveryOk = false;
  let jwksRs256Count = 0;

  try {
    const discUrl = `https://${rawDomain}/.well-known/openid-configuration`;
    const discRes = await fetchImpl(discUrl, { signal: AbortSignal.timeout(5000) });
    if (!discRes.ok) {
      issues.push(`OIDC discovery returned HTTP ${discRes.status} from ${discUrl}.`);
    } else {
      const disc = (await discRes.json()) as { issuer?: string; jwks_uri?: string };
      if (!disc.jwks_uri) {
        issues.push('OIDC discovery document missing jwks_uri.');
      } else {
        const jwksRes = await fetchImpl(disc.jwks_uri, { signal: AbortSignal.timeout(5000) });
        if (!jwksRes.ok) {
          issues.push(`JWKS endpoint returned HTTP ${jwksRes.status}.`);
        } else {
          const jwks = (await jwksRes.json()) as {
            keys?: Array<{ alg?: string; kty?: string; use?: string }>;
          };
          const rs256 = (jwks.keys ?? []).filter(
            (k) => k.kty === 'RSA' && (!k.alg || k.alg === 'RS256')
          );
          jwksRs256Count = rs256.length;
          oidcDiscoveryOk = jwksRs256Count > 0;
          if (!oidcDiscoveryOk) {
            issues.push('JWKS contains zero RSA RS256 signing keys.');
          }
        }
      }
    }
  } catch (err) {
    issues.push(`Auth0 discovery/JWKS network probe failed: ${err instanceof Error ? err.message : String(err)}`);
  }

  let managementAuditStatus: Auth0TenantVerificationResult['managementAuditStatus'] = 'skipped_no_token';
  const apiToken = (env.AUTH0_API_TOKEN ?? '').trim();
  if (apiToken) {
    try {
      const rsRes = await fetchImpl(`https://${rawDomain}/api/v2/resource-servers`, {
        headers: { Authorization: `Bearer ${apiToken}`, Accept: 'application/json' },
        signal: AbortSignal.timeout(5000)
      });
      if (!rsRes.ok) {
        managementAuditStatus = 'failed';
        issues.push(`Auth0 Management API /resource-servers returned HTTP ${rsRes.status}.`);
      } else {
        const servers = (await rsRes.json()) as Array<{ identifier?: string; signing_alg?: string }>;
        const matched = servers.find((s) => s.identifier === rawAudience);
        if (!matched) {
          managementAuditStatus = 'failed';
          issues.push(`Custom API audience '${rawAudience}' not found in Auth0 tenant.`);
        } else if (matched.signing_alg && matched.signing_alg !== 'RS256') {
          managementAuditStatus = 'failed';
          issues.push(`Custom API '${rawAudience}' uses '${matched.signing_alg}', expected 'RS256'.`);
        } else {
          managementAuditStatus = 'verified';
        }
      }
    } catch (err) {
      managementAuditStatus = 'failed';
      issues.push(
        `Auth0 Management API check failed: ${err instanceof Error ? err.message : String(err)}`
      );
    }
  }

  return {
    ok: domainValid && audienceValid && oidcDiscoveryOk && managementAuditStatus !== 'failed',
    configured: Boolean(rawDomain && rawAudience),
    domainValid,
    audienceValid,
    oidcDiscoveryOk,
    jwksRs256Count,
    managementAuditStatus,
    issues
  };
}

async function main() {
  const res = await verifyAuth0TenantConfig(process.env);
  console.info('=== AUTH-01 Auth0 Tenant Verification ===');
  console.info(`Configured        : ${res.configured}`);
  console.info(`Domain Valid      : ${res.domainValid}`);
  console.info(`Audience Valid    : ${res.audienceValid}`);
  console.info(`OIDC/JWKS RS256   : ${res.oidcDiscoveryOk} (keys=${res.jwksRs256Count})`);
  console.info(`Management Audit  : ${res.managementAuditStatus}`);
  for (const issue of res.issues) {
    console.warn(`- ${issue}`);
  }
  if (!res.ok) {
    process.exitCode = 1;
  }
}

if (!process.env.VITEST && process.argv[1]?.includes('verify-auth0-tenant')) {
  void main();
}
