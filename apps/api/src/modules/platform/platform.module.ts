import { randomUUID } from 'node:crypto';
import { Body, Controller, Get, Header, HttpCode, Module, Post, UseGuards } from '@nestjs/common';
import { DomainError } from '@cwos/domain';
import { z } from 'zod';
import { AuthContextGuard, AuthenticatedRequestContext, CurrentAuth } from '../../common/auth/auth-context.guard';
import { deploymentEncryptionKey, effectiveResendKey, resendSender, sealDeploymentSecret, submitResendEmail } from '../../common/config/deployment-secrets';
import { DatabaseService } from '../../common/database/database.service';
import { ZodValidationPipe } from '../../common/validation/zod-validation.pipe';
import { AuthRateLimitService, IdentityModule } from '../identity/identity.module';

const TestEmail = z.object({ recipient: z.string().trim().email().max(254) }).strict();
const ReplaceEmail = TestEmail.extend({
  apiKey: z.string().trim().regex(/^re_[a-zA-Z0-9_-]{8,200}$/, 'Enter a Resend API key.'),
  revision: z.number().int().nonnegative()
});

function deploymentAdmins() {
  return (process.env.CWOS_PLATFORM_ADMIN_ACCOUNT_IDS ?? '').split(',').map((id) => id.trim());
}

@Controller('v1/platform')
@UseGuards(AuthContextGuard)
class PlatformController {
  constructor(private readonly db: DatabaseService, private readonly rate: AuthRateLimitService) {}

  private async canAccess(auth: AuthenticatedRequestContext) {
    if (!auth.emailVerified || !deploymentAdmins().includes(auth.accountId)) return false;
    const session = await this.db.query(
      `SELECT 1 FROM auth_sessions WHERE account_id = $1 AND id::text = $2
          AND revoked_at IS NULL AND expires_at > now() AND platform_mfa_at <= now()
          AND platform_mfa_at > now() - interval '15 minutes'`,
      [auth.accountId, auth.sessionId]
    );
    return session.rows.length > 0;
  }

  private async requireAccess(auth: AuthenticatedRequestContext) {
    if (!await this.canAccess(auth)) {
      throw new DomainError('FORBIDDEN', 'Platform administration requires an authorised account and recent Auth0 MFA.');
    }
  }

  @Get('access')
  @Header('Cache-Control', 'no-store')
  async access(@CurrentAuth() auth: AuthenticatedRequestContext) {
    const isAdministrator = auth.emailVerified && deploymentAdmins().includes(auth.accountId);
    return { isAdministrator, mfaVerified: isAdministrator && await this.canAccess(auth) };
  }

  @Get('status')
  @Header('Cache-Control', 'no-store')
  async status(@CurrentAuth() auth: AuthenticatedRequestContext) {
    await this.requireAccess(auth);
    const [stored, deliveries, audit, heartbeat] = await Promise.all([
      this.db.query<{ revision: number; updated_at: string }>(
        "SELECT revision, updated_at::text FROM deployment_email_configuration WHERE provider = 'resend'"
      ),
      this.db.query(
        `SELECT d.template_name AS "template", d.provider_name AS "provider",
                COALESCE(event.event_type, d.status) AS "status", d.created_at::text AS "createdAt"
           FROM email_deliveries d
           LEFT JOIN LATERAL (
             SELECT event_type FROM email_delivery_events
             WHERE d.provider_name = 'resend' AND provider_message_id = d.provider_message_id
             ORDER BY occurred_at DESC, event_id DESC LIMIT 1
           ) event ON true
          UNION ALL
         SELECT topic, NULL, 'failed', created_at::text FROM transactional_outbox
          WHERE status = 'failed_dead' AND topic LIKE 'send_%'
          ORDER BY "createdAt" DESC LIMIT 25`
      ),
      this.db.query(
        `SELECT action, actor_account_id::text AS "accountId", created_at::text AS "createdAt"
           FROM deployment_security_events ORDER BY created_at DESC LIMIT 25`
      ),
      this.db.query<{ last_seen: string }>(
        'SELECT last_seen::text FROM email_worker_health WHERE id = 1'
      )
    ]);
    const env = process.env;
    const provider = env.EMAIL_PROVIDER?.trim().toLowerCase() ||
      (env.RESEND_API_KEY ? 'resend' : env.POSTMARK_SERVER_TOKEN ? 'postmark' : env.EMAIL_WEBHOOK_URL ? 'webhook' : 'unconfigured');
    const config = stored.rows[0];
    const webOrigin = env.WEB_ORIGIN?.split(',')[0]?.trim() || null;
    const webhookConfigured = Boolean(env.RESEND_WEBHOOK_SECRET?.trim());
    return {
      environment: env.NODE_ENV ?? 'development',
      webOrigin,
      apiUrl: env.CWOS_API_BASE_URL ?? webOrigin,
      lan: Boolean(env.CWOS_LAN_BIND_ADDRESS),
      database: 'connected',
      workerLastSeenAt: heartbeat.rows[0]?.last_seen ?? null,
      authentication: {
        domain: env.AUTH0_DOMAIN ?? null, clientId: env.AUTH0_CLIENT_ID ?? null, audience: env.AUTH0_AUDIENCE ?? null,
        issuer: env.AUTH0_ISSUER ?? (env.AUTH0_DOMAIN ? 'https://' + env.AUTH0_DOMAIN + '/' : null),
        allowedOrigins: (env.WEB_ORIGIN ?? '').split(',').map((value) => value.trim()).filter(Boolean),
        webCallback: webOrigin ? new URL('/auth/callback', webOrigin).href : null,
        desktopCallback: env.CWOS_LAN_BIND_ADDRESS ? 'http://127.0.0.1:47824/auth/callback' : 'Loopback (client selected)',
        mobileCallback: 'com.creativeworkos.app://auth/callback',
        databaseConnection: env.AUTH0_DB_CONNECTION ?? 'Username-Password-Authentication',
        managementConfigured: Boolean(env.AUTH0_MGMT_CLIENT_ID && env.AUTH0_MGMT_CLIENT_SECRET)
      },
      email: {
        provider, sender: env.EMAIL_FROM_ADDRESS ?? null,
        replyTo: provider === 'resend' ? env.EMAIL_REPLY_TO ?? null : null, webhookConfigured,
        keyConfigured: provider === 'resend' && Boolean(config || env.RESEND_API_KEY),
        canReplace: provider === 'resend' && Boolean(deploymentEncryptionKey()),
        testReady: provider === 'resend' && Boolean(env.CWOS_TEST_EMAIL_RECIPIENTS && env.EMAIL_FROM_ADDRESS),
        revision: config?.revision ?? 0,
        lastReplacementAt: config?.updated_at ?? null
      },
      deliveries: deliveries.rows,
      audit: audit.rows
    };
  }

  @Post('auth0/test')
  @HttpCode(200)
  async testAuth0(@CurrentAuth() auth: AuthenticatedRequestContext) {
    await this.requireAccess(auth);
    await this.rate.assertWithinLimit('platform-oidc:' + auth.accountId, 5, 120);
    const domain = process.env.AUTH0_DOMAIN?.trim();
    if (!domain || !/^[a-zA-Z0-9.-]+$/.test(domain)) throw new DomainError('PRECONDITION_FAILED', 'Set AUTH0_DOMAIN to the Auth0 hostname.');
    const issuer = process.env.AUTH0_ISSUER ?? 'https://' + domain + '/';
    const discoveryUrl = new URL('/.well-known/openid-configuration', 'https://' + domain).href;
    try {
      const result = await fetch(discoveryUrl, { redirect: 'error', signal: AbortSignal.timeout(8000) });
      if (result.ok && (await result.json() as { issuer?: string }).issuer === issuer) return { issuerReachable: true };
    } catch {
      // Return a fixed message. Network errors may contain deployment details.
    }
    throw new DomainError('PRECONDITION_FAILED', 'Auth0 discovery failed. Check the tenant hostname, issuer and server internet access.');
  }

  @Post('email/test')
  @HttpCode(200)
  async testEmail(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Body(new ZodValidationPipe(TestEmail)) input: z.infer<typeof TestEmail>
  ) {
    await this.requireAccess(auth);
    const sender = this.allowedSender(input.recipient);
    await this.rate.assertWithinLimit('platform-email:' + auth.accountId, 3, 300);
    const key = await effectiveResendKey(this.db);
    if (!key) throw new DomainError('PRECONDITION_FAILED', 'Configure the Resend API key first.');
    const result = await this.sendTest(auth, sender, input.recipient, key);
    await this.db.withTransaction(async (tx) => {
      await this.recordTest(tx, result, input.recipient);
      await tx.query("INSERT INTO deployment_security_events (actor_account_id, action) VALUES ($1, 'email_test_accepted')", [auth.accountId]);
    });
    return { providerAccepted: true };
  }

  @Post('email/replace')
  @HttpCode(200)
  async replaceEmail(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Body(new ZodValidationPipe(ReplaceEmail)) input: z.infer<typeof ReplaceEmail>
  ) {
    await this.requireAccess(auth);
    const sender = this.allowedSender(input.recipient);
    const root = deploymentEncryptionKey();
    if (!root) throw new DomainError('PRECONDITION_FAILED', 'Set the deployment encryption key on the server first.');
    await this.rate.assertWithinLimit('platform-email:' + auth.accountId, 3, 300);
    const result = await this.sendTest(auth, sender, input.recipient, input.apiKey);
    const encrypted = sealDeploymentSecret(input.apiKey, root, 'resend_api_key');
    const replaced = await this.db.withTransaction(async (tx) => {
      await this.recordTest(tx, result, input.recipient);
      const write = input.revision === 0
        ? await tx.query("INSERT INTO deployment_email_configuration (provider, encrypted_api_key) VALUES ('resend', $1) ON CONFLICT DO NOTHING RETURNING revision", [encrypted])
        : await tx.query(
            "UPDATE deployment_email_configuration SET encrypted_api_key = $1, revision = revision + 1, updated_at = now() WHERE provider = 'resend' AND revision = $2 RETURNING revision",
            [encrypted, input.revision]
          );
      await tx.query('INSERT INTO deployment_security_events (actor_account_id, action) VALUES ($1, $2)',
        [auth.accountId, write.rows.length ? 'resend_credential_replaced' : 'email_test_accepted']);
      return Boolean(write.rows.length);
    });
    if (!replaced) throw new DomainError('CONFLICT', 'The test email was accepted. Someone changed the active key first. Refresh and try again.');
    return { providerAccepted: true, replaced: true };
  }

  private allowedSender(recipient: string): string {
    const sender = process.env.EMAIL_FROM_ADDRESS?.trim();
    if (!sender || process.env.EMAIL_PROVIDER?.trim().toLowerCase() !== 'resend') {
      throw new DomainError('PRECONDITION_FAILED', 'Set EMAIL_PROVIDER=resend and a verified sender address on the server.');
    }
    const allowed = (process.env.CWOS_TEST_EMAIL_RECIPIENTS ?? '').split(',').map((email) => email.trim().toLowerCase());
    if (!allowed.includes(recipient.toLowerCase())) {
      throw new DomainError('FORBIDDEN', 'Choose a test recipient authorised in the deployment configuration.');
    }
    return sender;
  }

  private async sendTest(auth: AuthenticatedRequestContext, sender: string, recipient: string, key: string) {
    const jobKey = 'platform-email-test:' + randomUUID();
    try {
      const providerId = await submitResendEmail(key, {
        from: resendSender(sender, process.env.EMAIL_FROM_NAME), to: [recipient], reply_to: process.env.EMAIL_REPLY_TO,
        subject: 'Creative Work OS email delivery test',
        text: 'An authorised CWOS platform administrator requested this test email.'
      }, jobKey);
      return { jobKey, providerId };
    } catch {
      await this.db.query("INSERT INTO deployment_security_events (actor_account_id, action) VALUES ($1, 'email_test_failed')", [auth.accountId]);
      throw new DomainError('PRECONDITION_FAILED', 'Resend did not accept the test. Check the sender domain, key permissions and provider status.');
    }
  }

  private async recordTest(db: Pick<DatabaseService, 'query'>, delivery: { jobKey: string; providerId: string }, recipient: string) {
    await db.query(
      `INSERT INTO email_deliveries (idempotency_key, recipient_email, template_name, provider_name, provider_message_id, status)
       VALUES ($1, $2, 'platform_email_test', 'resend', $3, 'sent')`,
      [delivery.jobKey, recipient, delivery.providerId]
    );
  }
}

@Module({ imports: [IdentityModule], controllers: [PlatformController] })
export class PlatformModule {}
