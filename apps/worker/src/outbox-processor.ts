import {
  DatabaseService, deploymentEncryptionKey, effectiveResendKey, openDeploymentSecret, resendSender, submitResendEmail
} from '@cwos/api';
import { createHash } from 'node:crypto';
import { OrganisationLifecycle } from '@cwos/domain';
import { plainName, renderEmail, type EmailContent } from './email-layout';

export interface OutboxJobRow {
  id: string;
  org_id: string | null;
  topic: string;
  idempotency_key: string;
  payload: Record<string, unknown>;
  attempts: number;
}

export interface ProcessedJobSummary {
  jobId: string;
  topic: string;
  outcome: 'completed' | 'skipped_revoked' | 'retry_scheduled' | 'failed_dead';
}

export interface TransactionalEmailMessage {
  idempotencyKey: string;
  to: string;
  subject: string;
  text: string;
  html?: string;
  templateName: string;
  attachments?: Array<{ filename: string; contentType: string; content: string }>;
}

export interface EmailDeliveryResult {
  delivered: boolean;
  status: 'recorded_boundary' | 'sent';
  providerMessageId: string | null;
}

export interface TransactionalEmailPort {
  readonly providerName: string;
  send(message: TransactionalEmailMessage): Promise<EmailDeliveryResult>;
}

/**
 * Resend REST API Transactional Email Adapter (EMAIL-VENDOR-01).
 * Uses `RESEND_API_KEY` and `Idempotency-Key` with verified DKIM/SPF sender domain (`EMAIL_FROM_ADDRESS`).
 */
export class ResendEmailAdapter implements TransactionalEmailPort {
  public readonly providerName = 'resend';

  constructor(
    private readonly options: {
      apiKey: string;
      fromAddress?: string;
      fromName?: string;
      replyTo?: string;
      endpoint?: string;
      fetchImpl?: typeof fetch;
    }
  ) {}

  async send(message: TransactionalEmailMessage): Promise<EmailDeliveryResult> {
    const fromAddress =
      this.options.fromAddress ?? process.env.EMAIL_FROM_ADDRESS ?? 'noreply@creativeworkos.example';
    const providerMessageId = await submitResendEmail(this.options.apiKey, {
      from: resendSender(fromAddress, this.options.fromName),
      to: [message.to],
      subject: message.subject,
      reply_to: this.options.replyTo,
      text: message.text,
      html: message.html,
      attachments: (message.attachments ?? []).map((att) => ({
        filename: att.filename,
        content: Buffer.from(att.content, 'utf8').toString('base64'),
        content_type: att.contentType
      }))
    }, message.idempotencyKey, this.options);
    return { delivered: true, status: 'sent', providerMessageId };
  }
}

/**
 * Postmark REST API Transactional Email Adapter (EMAIL-VENDOR-01).
 * Uses `POSTMARK_SERVER_TOKEN` with `outbound` MessageStream and verified DKIM domain.
 */
export class PostmarkEmailAdapter implements TransactionalEmailPort {
  public readonly providerName = 'postmark';

  constructor(
    private readonly options: {
      serverToken: string;
      fromAddress?: string;
      endpoint?: string;
      fetchImpl?: typeof fetch;
    }
  ) {}

  async send(message: TransactionalEmailMessage): Promise<EmailDeliveryResult> {
    const doFetch = this.options.fetchImpl ?? fetch;
    const endpoint = this.options.endpoint ?? 'https://api.postmarkapp.com/email';
    const fromAddress =
      this.options.fromAddress ?? process.env.EMAIL_FROM_ADDRESS ?? 'noreply@creativeworkos.example';

    const res = await doFetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'X-Postmark-Server-Token': this.options.serverToken
      },
      body: JSON.stringify({
        From: fromAddress,
        To: message.to,
        Subject: message.subject,
        TextBody: message.text,
        HtmlBody: message.html,
        MessageStream: 'outbound',
        Tag: message.templateName,
        Metadata: { idempotencyKey: message.idempotencyKey },
        Attachments: (message.attachments ?? []).map((att) => ({
          Name: att.filename,
          Content: Buffer.from(att.content, 'utf8').toString('base64'),
          ContentType: att.contentType
        }))
      }),
      signal: AbortSignal.timeout(8000)
    });

    if (!res.ok) {
      throw new Error(`Postmark transactional email rejected delivery (${res.status})`);
    }

    const data = (await res.json().catch(() => ({}))) as { MessageID?: string };
    return {
      delivered: true,
      status: 'sent',
      providerMessageId: data.MessageID ?? null
    };
  }
}

export function createConfiguredEmailAdapter(env: NodeJS.ProcessEnv = process.env): TransactionalEmailPort {
  const mode = (env.EMAIL_PROVIDER ?? '').trim().toLowerCase();
  if (mode === 'mailpit') {
    if (env.NODE_ENV === 'production') throw new Error('Mailpit is available for local development only.');
    return {
      providerName: 'mailpit',
      async send(message) {
        const response = await fetch('http://127.0.0.1:8025/api/v1/send', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            From: { Email: env.EMAIL_FROM_ADDRESS ?? 'noreply@creativeworkos.test' },
            To: [{ Email: message.to }],
            Subject: message.subject, Text: message.text, HTML: message.html,
            Attachments: message.attachments?.map((attachment) => ({
              FileName: attachment.filename,
              ContentType: attachment.contentType,
              Content: Buffer.from(attachment.content).toString('base64')
            }))
          }),
          signal: AbortSignal.timeout(8000),
          redirect: 'error'
        });
        if (!response.ok) throw new Error('Local Mailpit capture rejected the email (' + response.status + ').');
        const body = (await response.json().catch(() => ({}))) as { ID?: string };
        return { delivered: false, status: 'recorded_boundary', providerMessageId: body.ID ?? null };
      }
    };
  }
  if (mode === 'resend' || (!mode && env.RESEND_API_KEY?.trim())) {
    const key = env.RESEND_API_KEY?.trim() ?? '';
    if (key) {
      return new ResendEmailAdapter({
        apiKey: key, fromAddress: env.EMAIL_FROM_ADDRESS, fromName: env.EMAIL_FROM_NAME, replyTo: env.EMAIL_REPLY_TO
      });
    }
  }
  if (mode === 'postmark' || (!mode && env.POSTMARK_SERVER_TOKEN?.trim())) {
    const token = env.POSTMARK_SERVER_TOKEN?.trim() ?? '';
    if (token) {
      return new PostmarkEmailAdapter({ serverToken: token, fromAddress: env.EMAIL_FROM_ADDRESS });
    }
  }
  return new HttpWebhookEmailAdapter({
    webhookUrl: env.EMAIL_WEBHOOK_URL,
    apiKey: env.EMAIL_API_KEY,
    fromAddress: env.EMAIL_FROM_ADDRESS
  });
}

/**
 * HTTP Webhook / Vendor API Transactional Email Adapter (EMAIL-VENDOR-01).
 * When `EMAIL_WEBHOOK_URL` (and optional `EMAIL_API_KEY`) is configured, dispatches real HTTP POST
 * requests with `Idempotency-Key`; when unconfigured in local/test envs, records deterministic
 * boundary delivery entries in `email_deliveries` without silent data loss.
 */
export class HttpWebhookEmailAdapter implements TransactionalEmailPort {
  public readonly providerName: string;

  constructor(
    private readonly options?: {
      webhookUrl?: string;
      apiKey?: string;
      fromAddress?: string;
      fetchImpl?: typeof fetch;
    }
  ) {
    this.providerName =
      options?.webhookUrl || process.env.EMAIL_WEBHOOK_URL ? 'http_webhook' : 'boundary_journal';
  }

  async send(message: TransactionalEmailMessage): Promise<EmailDeliveryResult> {
    const endpoint = this.options?.webhookUrl ?? process.env.EMAIL_WEBHOOK_URL;
    if (!endpoint) {
      return {
        delivered: false,
        status: 'recorded_boundary',
        providerMessageId: null
      };
    }

    const doFetch = this.options?.fetchImpl ?? fetch;
    const apiKey = this.options?.apiKey ?? process.env.EMAIL_API_KEY;
    const fromAddress =
      this.options?.fromAddress ?? process.env.EMAIL_FROM_ADDRESS ?? 'noreply@creativeworkos.example';

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      'Idempotency-Key': message.idempotencyKey
    };
    if (apiKey) {
      headers.Authorization = `Bearer ${apiKey}`;
    }

    const res = await doFetch(endpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        from: fromAddress,
        to: message.to,
        subject: message.subject,
        text: message.text,
        html: message.html,
        templateName: message.templateName,
        attachments: message.attachments ?? []
      }),
      signal: AbortSignal.timeout(8000)
    });

    if (!res.ok) {
      throw new Error(`Transactional email provider rejected delivery (${res.status})`);
    }

    const data = (await res.json().catch(() => ({}))) as { id?: string; messageId?: string };
    return {
      delivered: true,
      status: 'sent',
      providerMessageId: data.messageId ?? data.id ?? null
    };
  }
}

export type OutboxHandler = (
  job: OutboxJobRow,
  context: { orgLifecycle: OrganisationLifecycle | null; db: DatabaseService }
) => Promise<'completed' | 'skipped_revoked'>;

export class OutboxWorkerProcessor {
  private readonly handlers = new Map<string, OutboxHandler>();
  private readonly maxAttempts: number;
  private readonly emailAdapter?: TransactionalEmailPort;
  private readonly webOrigin: string;

  constructor(options?: {
    maxAttempts?: number;
    emailAdapter?: TransactionalEmailPort;
    webOrigin?: string;
  }) {
    this.maxAttempts = options?.maxAttempts ?? 5;
    this.emailAdapter = options?.emailAdapter;
    const configuredOrigin =
      options?.webOrigin ?? process.env.WEB_ORIGIN?.split(',')[0]?.trim() ?? 'http://localhost:5173';
    this.webOrigin = configuredOrigin.replace(/\/+$/, '');

    this.registerInvitationAndNoticeHandlers();
    // Default Phase 00 permission-aware handlers
    this.registerHandler('index_project_note_fts', async (_job, ctx) => {
      if (ctx.orgLifecycle && ctx.orgLifecycle !== 'active') {
        return 'skipped_revoked';
      }
      return 'completed';
    });

    // The in-app row is the delivery. An email, when the person wants one, is queued as send_notification_email.
    this.registerHandler('task_notification', async (_job, ctx) => {
      if (ctx.orgLifecycle === 'pending_deletion' || ctx.orgLifecycle === 'deleted') {
        return 'skipped_revoked';
      }
      return 'completed';
    });

    const { text } = this;
    this.registerHandler('send_org_invitation', async (job, ctx) => {
      if (ctx.orgLifecycle === 'pending_deletion' || ctx.orgLifecycle === 'deleted') {
        return 'skipped_revoked';
      }
      const inviteToken = text(job.payload.invitationToken);
      if (!inviteToken || !job.org_id) return 'skipped_revoked';
      const tokenHash = createHash('sha256').update(inviteToken).digest('hex');
      const about = (await ctx.db.query<{ studio: string; inviter: string | null; recipient: string }>(
        `SELECT o.display_name AS studio, a.display_name AS inviter, i.invited_email::text AS recipient
           FROM org_invitations i JOIN organisations o ON o.id = i.org_id
           LEFT JOIN memberships m ON m.id = i.invited_by_membership_id LEFT JOIN accounts a ON a.id = m.account_id
          WHERE i.id = $1 AND i.org_id = $2 AND i.invite_token_hash = $3
            AND i.state = 'pending' AND i.expires_at > now()`,
        [text(job.payload.invitationId) || null, job.org_id, tokenHash])).rows[0];
      if (!about) return 'skipped_revoked';
      const recipientEmail = about.recipient;
      const studio = plainName(about.studio, 'A studio');
      const from = plainName(about.inviter, '');
      await this.sendOutboxEmail(ctx.db, job, {
        to: recipientEmail,
        subject: `${studio} invited you to Creative Work OS`,
        ...renderEmail({
          heading: `${studio} invited you`,
          lines: [`${from ? `${from} from ${studio}` : studio} wants to work with you in Creative Work OS. Projects, files, Tasks and Meetings of the studio are there.`],
          button: { label: 'Join the studio', url: `${this.webOrigin}/#invite=${encodeURIComponent(inviteToken)}` },
          notes: [`Sign in or sign up with ${recipientEmail}, the address this email was sent to. The invitation works for 14 days.`, 'You do not know this studio? Then you can delete this email. Nothing happens.']
        }),
        templateName: 'org_invitation'
      });
      return 'completed';
    });

    const link = (name: string, token: string) => (token ? `${this.webOrigin}/?${name}=${encodeURIComponent(token)}` : `${this.webOrigin}/`);
    const NOT_YOU = 'Was it not you? Choose Forgot password on the sign-in page and set a new password now.';
    const SECURITY: Record<string, string> = {
      password_changed: 'The password of your account was changed.',
      auth_method_linked: 'A new way to sign in was added to your account.'
    };
    const authEmailSpecs: Array<{ topic: string; templateName: string; subject: string; content: (payload: Record<string, unknown>, to: string) => EmailContent }> = [
      {
        topic: 'send_email_verification', templateName: 'email_verification', subject: 'Verify your email address',
        content: (payload, to) => ({
          heading: 'Verify your email address',
          lines: [`You signed up for Creative Work OS with ${to}. Open the link, and your account is ready.`],
          button: { label: 'Verify my email', url: link('verify', text(payload.verificationToken)) },
          code: text(payload.verificationToken),
          notes: ['The link works for 30 minutes. You can ask for a new one in the app.', 'You did not sign up? Then you can delete this email.']
        })
      },
      {
        topic: 'send_password_recovery', templateName: 'password_recovery', subject: 'Choose a new password',
        content: (payload, to) => ({
          heading: 'Choose a new password',
          lines: [`Someone asked for a new password for ${to}. Was it you? Then choose one now.`],
          button: { label: 'Choose a new password', url: link('reset', text(payload.resetToken)) },
          notes: ['The link works for 30 minutes. If it was not you, delete this email. Your password stays as it is.']
        })
      },
      {
        topic: 'send_email_change_verification', templateName: 'email_change_verification', subject: 'Confirm your new email address',
        content: (payload, to) => ({
          heading: 'Confirm your new email address',
          lines: [`From now on you want to sign in to Creative Work OS with ${to}. Open the link to confirm it.`],
          button: { label: 'Confirm this address', url: link('verify-email-change', text(payload.verificationToken)) },
          notes: ['The link works for 30 minutes. Until you confirm, your old address stays. You did not ask for this? Then you can delete this email.']
        })
      },
      {
        topic: 'send_email_change_notice', templateName: 'email_change_notice', subject: 'Your email address is about to change',
        content: (payload) => ({
          heading: 'Your email address is about to change',
          lines: [`Someone who is signed in to your account asked to change its email address${text(payload.proposedEmail) ? ` to ${text(payload.proposedEmail)}` : ''}. It changes once the new address is confirmed.`],
          notes: [NOT_YOU]
        })
      },
      {
        topic: 'send_security_notice', templateName: 'security_notice', subject: 'A change to your account',
        content: (payload) => ({
          heading: 'A change to your account',
          lines: [SECURITY[text(payload.event)] ?? 'How you sign in to your account was changed.', 'Was it you? Then there is nothing to do.'],
          notes: [NOT_YOU]
        })
      }
    ];

    for (const spec of authEmailSpecs) {
      this.registerHandler(spec.topic, async (job, ctx) => {
        const to =
          typeof job.payload.recipientEmail === 'string'
            ? job.payload.recipientEmail
            : 'account@example.com';
        await this.sendOutboxEmail(ctx.db, job, {
          to,
          subject: `${spec.subject} · Creative Work OS`,
          ...renderEmail(spec.content(job.payload, to)),
          templateName: spec.templateName
        });
        return 'completed';
      });
    }
  }

  private readonly text = (value: unknown) => (typeof value === 'string' ? value : '');

  private registerInvitationAndNoticeHandlers() {
    for (const topic of ['schedule.itip.request', 'schedule.itip.cancel'] as const) {
      this.registerHandler(topic, async (job, ctx) => {
        const { text } = this;
        const cancel = topic === 'schedule.itip.cancel';
        // An Organisation being deleted sends nothing more, except to tell people that something will not happen.
        if (!cancel && ctx.orgLifecycle !== 'active') return 'skipped_revoked';
        const title = text(job.payload.title);
        const from = text(job.payload.organiser);
        const lead = cancel ? `${from} cancelled this, or removed you from it.` : job.payload.isUpdate ? `${from} changed this invitation.` : `${from} invited you.`;
        const when = [text(job.payload.seriesText), text(job.payload.when)].filter(Boolean).join(', first ');
        const token = text(job.payload.rsvpToken);
        const link = token ? `${this.webOrigin}/v1/public/rsvp/${encodeURIComponent(token)}` : '';
        const participants = Array.isArray(job.payload.participantIds) ? job.payload.participantIds : [];
        try {
          await this.sendOutboxEmail(ctx.db, job, {
            to: text(job.payload.recipientEmail),
            subject: `${cancel ? 'Cancelled: ' : job.payload.isUpdate ? 'Updated: ' : 'Invitation: '}${title}`.replace(/[\r\n]+/g, ' '),
            ...renderEmail({
              heading: title, lines: [lead, when].filter(Boolean),
              button: link ? { label: 'Accept, Maybe or Decline', url: link } : undefined,
              notes: link ? ['You can answer without an account. The attached file adds it to your calendar.'] : undefined
            }),
            templateName: cancel ? 'schedule_cancellation' : 'schedule_invitation',
            attachments: [{ filename: 'invite.ics', contentType: `text/calendar; charset=utf-8; method=${cancel ? 'CANCEL' : 'REQUEST'}`, content: text(job.payload.ics) }]
          });
        } catch (error) {
          await ctx.db.query(`UPDATE schedule_external_participants SET delivery_status = 'failed', updated_at = now() WHERE id = ANY($1::uuid[])`, [participants]);
          throw error;
        }
        await ctx.db.query(`UPDATE schedule_external_participants SET delivery_status = 'sent', updated_at = now() WHERE id = ANY($1::uuid[])`, [participants]);
        return 'completed';
      });
    }

    const KINDS: Record<string, string> = {
      task_assignment: 'A Task assignment changed', task_activity: 'A Task you follow changed', task_mention: 'Someone mentioned you', meeting_mention: 'Someone mentioned you', task_reassignment_request: 'Someone asked to hand over a Task',
      schedule_invitation: 'You have a new invitation', schedule_update: 'An invitation changed', schedule_cancellation: 'Something you were invited to was cancelled', reminder_due: 'You have a reminder',
      project_access: 'Your access to a Project changed'
    };
    this.registerHandler('send_notification_email', async (job, ctx) => {
      const { text } = this;
      // The person may have left, or changed their address, since this was queued.
      const person = (await ctx.db.query<{ email: string }>(
        `SELECT a.canonical_email::text AS email FROM memberships m JOIN accounts a ON a.id = m.account_id
          WHERE m.id = $1 AND m.account_id = $2 AND m.state = 'active' AND a.account_status = 'active' AND a.email_verified_at IS NOT NULL`,
        [job.payload.membershipId, job.payload.accountId])).rows[0];
      if (!person || ctx.orgLifecycle === 'deleted') return 'skipped_revoked';
      const category = text(job.payload.category);
      const subject = text(job.payload.title) || KINDS[category] || 'You have a notification';
      const body = text(job.payload.body) || 'Open Creative Work OS to see it. This email leaves out the details to protect your Organisation’s work.';
      await this.sendOutboxEmail(ctx.db, job, {
        to: person.email, subject: subject.replace(/[\r\n]+/g, ' '),
        ...renderEmail({ heading: subject, lines: [body], button: { label: 'Open Creative Work OS', url: `${this.webOrigin}/` }, notes: ['You choose which emails you get in Settings, Notifications.'] }),
        templateName: `notification_${category}`
      });
      return 'completed';
    });
  }

  private async loadEmailAdapter(db: DatabaseService): Promise<TransactionalEmailPort> {
    if (process.env.EMAIL_PROVIDER?.trim().toLowerCase() === 'resend') {
      const key = await effectiveResendKey(db);
      if (!key) throw new Error('Configure a Resend API key before sending email.');
      return new ResendEmailAdapter({
        apiKey: key, fromAddress: process.env.EMAIL_FROM_ADDRESS, fromName: process.env.EMAIL_FROM_NAME,
        replyTo: process.env.EMAIL_REPLY_TO
      });
    }
    return createConfiguredEmailAdapter();
  }

  private async sendOutboxEmail(
    db: DatabaseService,
    job: OutboxJobRow,
    params: Omit<TransactionalEmailMessage, 'idempotencyKey'>
  ): Promise<void> {
    const adapter = this.emailAdapter ?? await this.loadEmailAdapter(db);
    const delivery = await adapter.send({
      idempotencyKey: job.idempotency_key,
      to: params.to,
      subject: params.subject,
      text: params.text,
      html: params.html,
      templateName: params.templateName,
      attachments: params.attachments
    });

    await db.query(
      `INSERT INTO email_deliveries (
         org_id, idempotency_key, recipient_email, template_name, provider_name, provider_message_id, status
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       ON CONFLICT (idempotency_key) DO NOTHING`,
      [
        job.org_id,
        job.idempotency_key,
        params.to,
        params.templateName,
        adapter.providerName,
        delivery.providerMessageId,
        delivery.status
      ]
    );
  }

  registerHandler(topic: string, handler: OutboxHandler): void {
    this.handlers.set(topic, handler);
  }

  async processNextBatch(db: DatabaseService, batchSize = 20): Promise<ProcessedJobSummary[]> {
    const claimed = await db.withTransaction(async (tx) => {
      const selectRes = await tx.query<OutboxJobRow>(
        `SELECT id, org_id, topic, idempotency_key, payload, attempts
           FROM transactional_outbox
          WHERE status = 'pending' AND next_attempt_at <= now()
          ORDER BY created_at ASC
          LIMIT $1
          FOR UPDATE SKIP LOCKED`,
        [batchSize]
      );

      if (selectRes.rows.length === 0) {
        return [] as OutboxJobRow[];
      }

      const ids = selectRes.rows.map((r) => r.id);
      await tx.query(
        `UPDATE transactional_outbox
            SET status = 'processing', attempts = attempts + 1
          WHERE id = ANY($1::uuid[])`,
        [ids]
      );
      return selectRes.rows;
    });

    const summaries: ProcessedJobSummary[] = [];

    for (const job of claimed) {
      let orgLifecycle: OrganisationLifecycle | null = null;
      if (job.org_id) {
        const orgRes = await db.query<{ lifecycle: OrganisationLifecycle }>(
          'SELECT lifecycle FROM organisations WHERE id = $1',
          [job.org_id]
        );
        orgLifecycle = orgRes.rows[0]?.lifecycle ?? 'deleted';
      }

      const handler = this.handlers.get(job.topic);
      if (!handler) {
        await db.query(
          `UPDATE transactional_outbox
              SET status = 'failed_dead', last_error = 'No handler registered'
            WHERE id = $1`,
          [job.id]
        );
        summaries.push({ jobId: job.id, topic: job.topic, outcome: 'failed_dead' });
        continue;
      }

      try {
        for (const field of ['invitationToken', 'verificationToken', 'resetToken']) {
          const envelope = job.payload[field + 'Encrypted'];
          if (typeof envelope !== 'string') continue;
          const root = deploymentEncryptionKey();
          if (!root) throw new Error('The email worker is missing its deployment encryption key.');
          job.payload[field] = openDeploymentSecret(envelope, root, job.idempotency_key + ':' + field);
        }
        const outcome = await handler(job, { orgLifecycle, db });
        await db.query(
          `UPDATE transactional_outbox
              SET status = 'completed', processed_at = now(), last_error = NULL,
                  payload = payload - 'invitationToken' - 'resetToken'
                    - 'invitationTokenEncrypted' - 'resetTokenEncrypted' - 'verificationTokenEncrypted'
            WHERE id = $1`,
          [job.id]
        );
        summaries.push({ jobId: job.id, topic: job.topic, outcome });
      } catch (err) {
        const nextAttempts = job.attempts + 1;
        const redactedErr = err instanceof Error ? err.message.slice(0, 200) : 'Worker error';
        if (nextAttempts >= this.maxAttempts) {
          await db.query(
            `UPDATE transactional_outbox
                SET status = 'failed_dead', last_error = $1,
                    payload = payload - 'invitationToken' - 'resetToken'
                    - 'invitationTokenEncrypted' - 'resetTokenEncrypted' - 'verificationTokenEncrypted'
              WHERE id = $2`,
            [redactedErr, job.id]
          );
          summaries.push({ jobId: job.id, topic: job.topic, outcome: 'failed_dead' });
        } else {
          const backoffSeconds = Math.min(300, Math.pow(2, nextAttempts) * 2);
          await db.query(
            `UPDATE transactional_outbox
                SET status = 'pending',
                    next_attempt_at = now() + make_interval(secs => $1),
                    last_error = $2
              WHERE id = $3`,
            [backoffSeconds, redactedErr, job.id]
          );
          summaries.push({ jobId: job.id, topic: job.topic, outcome: 'retry_scheduled' });
        }
      }
    }

    return summaries;
  }
}
