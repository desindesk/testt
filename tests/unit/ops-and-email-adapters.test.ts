import { describe, expect, it } from 'vitest';
import { validateRuntimeConfig } from '@cwos/api';
import {
  PostmarkEmailAdapter,
  ResendEmailAdapter,
  createConfiguredEmailAdapter
} from '@cwos/worker';
import { probeLocalSqliteCryptoCapability } from '../../apps/desktop/main/local-data/sqlcipher-capability';
import { verifyAuth0TenantConfig } from '../../scripts/verify-auth0-tenant';

describe('Ops Preflight, Email Vendor Adapters (Resend/Postmark) & SQLite Crypto Capability', () => {
  it('flags Auth0 Management API /api/v2/ audience misuse, missing production Postgres, and unverified DKIM sender domains', () => {
    const misconfiguredDev = validateRuntimeConfig({
      NODE_ENV: 'development',
      AUTH0_DOMAIN: 'https://dev-creative-os.us.auth0.com',
      AUTH0_AUDIENCE: 'https://dev-creative-os.us.auth0.com/api/v2/'
    });
    expect(misconfiguredDev.ok).toBe(false);
    expect(misconfiguredDev.issues.some((i) => i.code === 'AUTH0_DOMAIN_SCHEME')).toBe(true);
    expect(misconfiguredDev.issues.some((i) => i.code === 'AUTH0_MANAGEMENT_API_AUDIENCE')).toBe(true);

    const invalidProd = validateRuntimeConfig({
      NODE_ENV: 'production',
      AUTH0_DOMAIN: 'auth.creativeworkos.com',
      AUTH0_AUDIENCE: 'https://api.creativeworkos.com/v1',
      EMAIL_PROVIDER: 'resend',
      EMAIL_FROM_ADDRESS: 'noreply@creativeworkos.example'
    });
    expect(invalidProd.ok).toBe(false);
    expect(invalidProd.issues.some((i) => i.code === 'PROD_POSTGRES_REQUIRED')).toBe(true);
    expect(invalidProd.issues.some((i) => i.code === 'RESEND_KEY_MISSING')).toBe(true);
    expect(invalidProd.issues.some((i) => i.code === 'TERMS_DOCUMENT_MISSING')).toBe(true);
    expect(invalidProd.issues.some((i) => i.code === 'DKIM_SENDER_DOMAIN_INVALID')).toBe(true);

    const validProd = validateRuntimeConfig({
      NODE_ENV: 'production',
      DATABASE_URL: 'postgres://cwos:secret@db.internal:5432/cwos?sslmode=require',
      WEB_ORIGIN: 'https://app.creativeworkos.com',
      CWOS_CONFIG_ENCRYPTION_KEY: Buffer.alloc(32, 1).toString('base64'),
      AUTH0_DOMAIN: 'auth.creativeworkos.com',
      AUTH0_AUDIENCE: 'https://api.creativeworkos.com/v1',
      AUTH0_CLIENT_ID: 'example-client-id',
      EMAIL_PROVIDER: 'resend',
      RESEND_API_KEY: 're_live_example_key',
      EMAIL_FROM_ADDRESS: 'noreply@studio-verified-domain.com',
      CWOS_TERMS_VERSION: '2027-01',
      CWOS_TERMS_URL: 'https://creativeworkos.com/terms',
      CWOS_PRIVACY_URL: 'https://creativeworkos.com/privacy'
    });
    expect(validProd.ok).toBe(true);
    expect(validProd.issues).toHaveLength(0);
    expect(validProd.emailAdapterMode).toBe('resend');
    expect(validProd.databaseMode).toBe('external_postgres');
  });

  it('constructs Resend, Postmark & factory email adapters cleanly with Base64 attachments & idempotency headers', async () => {
    const calls: Array<{ url: string; headers: Record<string, string>; body: Record<string, unknown> }> = [];
    const mockFetch: typeof fetch = async (url, init) => {
      calls.push({
        url: String(url),
        headers: (init?.headers ?? {}) as Record<string, string>,
        body: JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>
      });
      return new Response(JSON.stringify({ id: 'resend_123', MessageID: 'pm_456' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' }
      });
    };

    const resend = new ResendEmailAdapter({
      apiKey: 're_key_1',
      fromAddress: 'invites@studio.com',
      fetchImpl: mockFetch
    });
    const res1 = await resend.send({
      idempotencyKey: 'idem-1',
      to: 'member@client.com',
      subject: 'Invite',
      text: 'Welcome',
      templateName: 'org_invitation',
      attachments: [{ filename: 'invite.ics', contentType: 'text/calendar', content: 'BEGIN:VCALENDAR' }]
    });
    expect(res1.status).toBe('sent');
    expect(res1.providerMessageId).toBe('resend_123');
    expect(calls[0]!.headers['Idempotency-Key']).toBe('idem-1');
    expect(calls[0]!.headers.Authorization).toBe('Bearer re_key_1');

    const postmark = new PostmarkEmailAdapter({
      serverToken: 'pm_tok_1',
      fromAddress: 'invites@studio.com',
      fetchImpl: mockFetch
    });
    const res2 = await postmark.send({
      idempotencyKey: 'idem-2',
      to: 'member@client.com',
      subject: 'Verify',
      text: 'Token',
      templateName: 'email_verification'
    });
    expect(res2.status).toBe('sent');
    expect(res2.providerMessageId).toBe('pm_456');
    expect(calls[1]!.headers['X-Postmark-Server-Token']).toBe('pm_tok_1');
    expect(calls[1]!.body.MessageStream).toBe('outbound');

    expect(
      createConfiguredEmailAdapter({ EMAIL_PROVIDER: 'resend', RESEND_API_KEY: 're_abc' }).providerName
    ).toBe('resend');
    expect(
      createConfiguredEmailAdapter({ EMAIL_PROVIDER: 'postmark', POSTMARK_SERVER_TOKEN: 'pm_abc' }).providerName
    ).toBe('postmark');
  });

  it('probes Desktop SQLite crypto capability without failing locally when native SQLCipher C++ binary is absent', () => {
    const cap = probeLocalSqliteCryptoCapability();
    expect(cap.nodeSqliteAvailable).toBe(true);
    expect(cap.atRestEncryptionAlgorithm).toContain('AES-256-GCM');
  });

  it('verifies Auth0 OIDC discovery, RS256 JWKS, and Custom API audience while rejecting Management API misuse (AUTH-01)', async () => {
    const missing = await verifyAuth0TenantConfig({});
    expect(missing.ok).toBe(false);
    expect(missing.configured).toBe(false);
    expect(missing.domainValid).toBe(false);

    const mockFetch: typeof fetch = async (url) => {
      const target = String(url);
      if (target.endsWith('/.well-known/openid-configuration')) {
        return new Response(
          JSON.stringify({
            issuer: 'https://studio-test.us.auth0.com/',
            jwks_uri: 'https://studio-test.us.auth0.com/.well-known/jwks.json'
          }),
          { status: 200 }
        );
      }
      if (target.endsWith('/.well-known/jwks.json')) {
        return new Response(
          JSON.stringify({ keys: [{ kty: 'RSA', alg: 'RS256', kid: 'k1', use: 'sig' }] }),
          { status: 200 }
        );
      }
      if (target.endsWith('/api/v2/resource-servers')) {
        return new Response(
          JSON.stringify([{ identifier: 'https://api.creativeworkos.test/v1', signing_alg: 'RS256' }]),
          { status: 200 }
        );
      }
      return new Response('{}', { status: 404 });
    };

    const badAudience = await verifyAuth0TenantConfig(
      {
        AUTH0_DOMAIN: 'studio-test.us.auth0.com',
        AUTH0_AUDIENCE: 'https://studio-test.us.auth0.com/api/v2/'
      },
      mockFetch
    );
    expect(badAudience.ok).toBe(false);
    expect(badAudience.audienceValid).toBe(false);

    const valid = await verifyAuth0TenantConfig(
      {
        AUTH0_DOMAIN: 'studio-test.us.auth0.com',
        AUTH0_AUDIENCE: 'https://api.creativeworkos.test/v1',
        AUTH0_CLIENT_ID: 'example-client-id',
        AUTH0_API_TOKEN: 'mgmt-probe-token'
      },
      mockFetch
    );
    expect(valid.ok).toBe(true);
    expect(valid.oidcDiscoveryOk).toBe(true);
    expect(valid.jwksRs256Count).toBe(1);
    expect(valid.managementAuditStatus).toBe('verified');
  });
});
