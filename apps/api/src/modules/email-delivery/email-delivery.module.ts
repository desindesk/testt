import { BadRequestException, Controller, HttpCode, Module, Post, RawBodyRequest, Req, ServiceUnavailableException } from '@nestjs/common';
import { createHmac, timingSafeEqual } from 'node:crypto';
import type { Request } from 'express';
import { z } from 'zod';
import { DatabaseService } from '../../common/database/database.service';

const deliveryTypes = new Map([
  ['email.sent', 'sent'],
  ['email.delivered', 'delivered'],
  ['email.delivery_delayed', 'deferred'],
  ['email.bounced', 'bounced'],
  ['email.complained', 'complained'],
  ['email.failed', 'failed'],
  ['email.suppressed', 'rejected']
]);

const ResendEvent = z.object({
  type: z.string(),
  created_at: z.string().datetime({ offset: true }),
  data: z.object({ email_id: z.string().uuid() })
});

export function verifyResendDelivery(
  body: Buffer,
  headers: { id: string; timestamp: string; signature: string },
  secret: string,
  now = Date.now()
): boolean {
  if (!/^msg_[A-Za-z0-9]{1,120}$/.test(headers.id) || !/^\d{1,12}$/.test(headers.timestamp) ||
      !/^whsec_[A-Za-z0-9+/]+={0,2}$/.test(secret) || Math.abs(now / 1000 - Number(headers.timestamp)) > 300) {
    return false;
  }

  const key = Buffer.from(secret.slice(6), 'base64');
  if (key.length < 16) return false;
  // Resend uses the Svix signed content format. Authenticate the original bytes before reading fields.
  const expected = createHmac('sha256', key).update(headers.id + '.' + headers.timestamp + '.').update(body).digest();
  return headers.signature.split(' ').some((signature) => {
    if (!/^v1,[A-Za-z0-9+/]{43}=$/.test(signature)) return false;
    const actual = Buffer.from(signature.slice(3), 'base64');
    return timingSafeEqual(actual, expected);
  });
}

@Controller('v1/email/delivery')
class ResendDeliveryController {
  constructor(private readonly db: DatabaseService) {}

  @Post('resend')
  @HttpCode(200)
  async receive(@Req() req: RawBodyRequest<Request>) {
    const secret = process.env.RESEND_WEBHOOK_SECRET?.trim();
    if (!secret) throw new ServiceUnavailableException('Resend delivery events are disabled.');

    const id = req.get('svix-id') ?? '';
    const timestamp = req.get('svix-timestamp') ?? '';
    const signature = req.get('svix-signature') ?? '';
    if (!req.rawBody || req.rawBody.length > 64 * 1024 || !verifyResendDelivery(req.rawBody, { id, timestamp, signature }, secret)) {
      throw new BadRequestException('Invalid Resend webhook.');
    }
    const type = deliveryTypes.get(req.body?.type);
    if (!type) return { received: true };

    const event = ResendEvent.safeParse(req.body);
    if (!event.success) throw new BadRequestException('Invalid Resend email event.');
    await this.db.query(
      'INSERT INTO email_delivery_events (event_id, provider_message_id, event_type, occurred_at) VALUES ($1, $2, $3, $4) ON CONFLICT (event_id) DO NOTHING',
      [id, event.data.data.email_id, type, event.data.created_at]
    );
    return { received: true };
  }
}

@Module({ controllers: [ResendDeliveryController] })
export class EmailDeliveryModule {}
