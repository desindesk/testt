import { DatabaseService } from '@cwos/api';
import { OrganisationLifecycle } from '@cwos/domain';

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
      endpoint?: string;
      fetchImpl?: typeof fetch;
    }
  ) {}

  async send(message: TransactionalEmailMessage): Promise<EmailDeliveryResult> {
    const doFetch = this.options.fetchImpl ?? fetch;
    const endpoint = this.options.endpoint ?? 'https://api.resend.com/emails';
    const fromAddress =
      this.options.fromAddress ?? process.env.EMAIL_FROM_ADDRESS ?? 'noreply@creativeworkos.example';

    const res = await doFetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Authorization: `Bearer ${this.options.apiKey}`,
        'Idempotency-Key': message.idempotencyKey
      },
      body: JSON.stringify({
        from: fromAddress,
        to: [message.to],
        subject: message.subject,
        text: message.text,
        html: message.html,
        attachments: (message.attachments ?? []).map((att) => ({
          filename: att.filename,
          content: Buffer.from(att.content, 'utf8').toString('base64'),
          content_type: att.contentType
        }))
      }),
      signal: AbortSignal.timeout(8000)
    });

    if (!res.ok) {
      throw new Error(`Resend transactional email rejected delivery (${res.status})`);
    }

    const data = (await res.json().catch(() => ({}))) as { id?: string };
    return {
      delivered: true,
      status: 'sent',
      providerMessageId: data.id ?? null
    };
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
  if (mode === 'resend' || (!mode && env.RESEND_API_KEY?.trim())) {
    const key = env.RESEND_API_KEY?.trim() ?? '';
    if (key) {
      return new ResendEmailAdapter({ apiKey: key, fromAddress: env.EMAIL_FROM_ADDRESS });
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
  private readonly emailAdapter: TransactionalEmailPort;
  private readonly webOrigin: string;

  constructor(options?: {
    maxAttempts?: number;
    emailAdapter?: TransactionalEmailPort;
    webOrigin?: string;
  }) {
    this.maxAttempts = options?.maxAttempts ?? 5;
    this.emailAdapter = options?.emailAdapter ?? createConfiguredEmailAdapter();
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

    this.registerHandler('send_org_invitation', async (job, ctx) => {
      if (ctx.orgLifecycle === 'pending_deletion' || ctx.orgLifecycle === 'deleted') {
        return 'skipped_revoked';
      }
      const recipientEmail =
        typeof job.payload.recipientEmail === 'string'
          ? job.payload.recipientEmail
          : typeof job.payload.invitedEmail === 'string'
            ? job.payload.invitedEmail
            : 'invitee@example.com';
      const inviteToken =
        typeof job.payload.invitationToken === 'string' ? job.payload.invitationToken : '';
      const inviteLink = inviteToken
        ? `${this.webOrigin}/?invite=${encodeURIComponent(inviteToken)}`
        : `${this.webOrigin}/`;
      await this.sendOutboxEmail(ctx.db, job, {
        to: recipientEmail,
        subject: 'You were invited to join an Organisation in Creative Work OS',
        text: inviteToken
          ? `You were invited to join Creative Work OS (${recipientEmail}). Accept your invitation at: ${inviteLink}`
          : `Organisation invitation for ${recipientEmail}. Sign in at: ${inviteLink}`,
        html: inviteToken
          ? `<p>You were invited to join Creative Work OS (${recipientEmail}).</p><p><a href="${inviteLink}">Accept invitation</a></p>`
          : undefined,
        templateName: 'org_invitation'
      });
      return 'completed';
    });

    const authEmailSpecs: Array<{
      topic: string;
      templateName: string;
      subject: string;
      buildBody: (payload: Record<string, unknown>, to: string) => { text: string; html?: string };
    }> = [
      {
        topic: 'send_email_verification',
        templateName: 'email_verification',
        subject: 'Verify your Creative Work OS email address',
        buildBody: (payload, to) => {
          const token = typeof payload.verificationToken === 'string' ? payload.verificationToken : '';
          const link = token ? `${this.webOrigin}/?verify=${encodeURIComponent(token)}` : this.webOrigin;
          return {
            text: token
              ? `Verify email address ${to} for Creative Work OS.\n\nVerification code: ${token}\nVerify link: ${link}`
              : `Verify email address ${to} to continue setting up Creative Work OS.`,
            html: token
              ? `<p>Verify email address <strong>${to}</strong> for Creative Work OS.</p><p>Verification code: <code>${token}</code></p><p><a href="${link}">Verify email address</a></p>`
              : undefined
          };
        }
      },
      {
        topic: 'send_password_recovery',
        templateName: 'password_recovery',
        subject: 'Reset your Creative Work OS password',
        buildBody: (payload, to) => {
          const token = typeof payload.resetToken === 'string' ? payload.resetToken : '';
          const link = token ? `${this.webOrigin}/?reset=${encodeURIComponent(token)}` : '';
          return {
            text: link
              ? `Password reset requested for ${to}.\n\nReset link: ${link}`
              : `Password reset requested for ${to}.`,
            html: link ? `<p>Reset password for ${to}: <a href="${link}">Reset password</a></p>` : undefined
          };
        }
      },
      {
        topic: 'send_email_change_verification',
        templateName: 'email_change_verification',
        subject: 'Confirm your new Creative Work OS email address',
        buildBody: (payload, to) => {
          const token = typeof payload.verificationToken === 'string' ? payload.verificationToken : '';
          const link = token
            ? `${this.webOrigin}/?verify-email-change=${encodeURIComponent(token)}`
            : this.webOrigin;
          return {
            text: token
              ? `Confirm your email change to ${to}.\n\nConfirmation code: ${token}\nConfirm link: ${link}`
              : `Confirm your email change to ${to}.`,
            html: token
              ? `<p>Confirm your email change to <strong>${to}</strong>.</p><p>Confirmation code: <code>${token}</code></p><p><a href="${link}">Confirm email change</a></p>`
              : undefined
          };
        }
      },
      {
        topic: 'send_email_change_notice',
        templateName: 'email_change_notice',
        subject: 'Security notice: canonical email change requested',
        buildBody: (_payload, to) => ({
          text: `An email change request was initiated for account ${to}.`
        })
      },
      {
        topic: 'send_security_notice',
        templateName: 'security_notice',
        subject: 'Security notice for your Creative Work OS account',
        buildBody: (payload) => ({
          text: `Account security event: ${String(payload.event ?? 'credential_updated')}.`
        })
      },
      {
        topic: 'send_trial_expiry_notice',
        templateName: 'trial_expiry_notice',
        subject: 'Creative Work OS Organisation trial status notice',
        buildBody: (payload) => ({
          text: `Organisation entitlement notice (${String(payload.daysBeforeExpiry ?? '')} days remaining).`
        })
      },
      {
        topic: 'send_ownership_governance_notice',
        templateName: 'ownership_governance_notice',
        subject: 'Creative Work OS Organisation ownership update',
        buildBody: (payload) => ({
          text: `Organisation ownership governance notice: ${String(payload.event ?? 'ownership_updated')}.`
        })
      }
    ];

    for (const spec of authEmailSpecs) {
      this.registerHandler(spec.topic, async (job, ctx) => {
        const to =
          typeof job.payload.recipientEmail === 'string'
            ? job.payload.recipientEmail
            : 'account@example.com';
        const body = spec.buildBody(job.payload, to);
        await this.sendOutboxEmail(ctx.db, job, {
          to,
          subject: spec.subject,
          text: body.text,
          html: body.html,
          templateName: spec.templateName
        });
        return 'completed';
      });
    }
  }

  private readonly text = (value: unknown) => (typeof value === 'string' ? value : '');

  private registerInvitationAndNoticeHandlers() {
    const escape = (value: string) => value.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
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
            text: `${lead}\n\n${title}\n${when}${link ? `\n\nAnswer here, without an account: ${link}` : ''}`,
            html: `<p>${escape(lead)}</p><p><strong>${escape(title)}</strong><br>${escape(when)}</p>${link ? `<p><a href="${link}">Accept, Maybe or Decline</a></p>` : ''}`,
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
        text: `${body}\n\n${this.webOrigin}/\n\nYou can choose which emails you get in My Profile, Preferences.`,
        templateName: `notification_${category}`
      });
      return 'completed';
    });
  }

  private async sendOutboxEmail(
    db: DatabaseService,
    job: OutboxJobRow,
    params: Omit<TransactionalEmailMessage, 'idempotencyKey'>
  ): Promise<void> {
    const delivery = await this.emailAdapter.send({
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
        this.emailAdapter.providerName,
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
        const outcome = await handler(job, { orgLifecycle, db });
        await db.query(
          `UPDATE transactional_outbox
              SET status = 'completed', processed_at = now(), last_error = NULL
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
                SET status = 'failed_dead', last_error = $1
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
