import crypto from 'node:crypto';
import { Body, Controller, Headers, HttpCode, Injectable, Module, Post } from '@nestjs/common';
import { DomainError, type RsvpStatus } from '@cwos/domain';
import { z } from 'zod';
import { DatabaseService } from '../../common/database/database.service';
import { ZodValidationPipe } from '../../common/validation/zod-validation.pipe';

/**
 * An answer pressed in Gmail or Outlook is an email to the organiser named in the calendar file. When this installation has a
 * mailbox that receives (EMAIL_REPLY_DOMAIN and EMAIL_REPLY_SECRET), every guest gets a reply address of their own there, and
 * the mail service hands each email to this server. Without it guests answer on the web page of the invitation.
 */
const settings = () => {
  const domain = process.env.EMAIL_REPLY_DOMAIN?.trim().toLowerCase(), secret = process.env.EMAIL_REPLY_SECRET?.trim();
  return domain && secret && secret.length >= 24 ? { domain, secret } : null;
};
const sign = (participantId: string, secret: string) => crypto.createHmac('sha256', secret).update(`rsvp:${participantId}`).digest('hex').slice(0, 24);
const same = (a: string, b: string) => a.length === b.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));

/** Mail systems may change the case of an address, so it holds only lower case letters and digits. */
export function replyAddressFor(participantId: string): string | null {
  const set = settings();
  return set && `rsvp-${participantId.replaceAll('-', '')}-${sign(participantId, set.secret)}@${set.domain}`;
}

function participantOf(address: string): string | null {
  const set = settings();
  const found = set && /^rsvp-([0-9a-f]{32})-([0-9a-f]{24})@(.+)$/.exec(address.trim().toLowerCase());
  if (!set || !found || found[3] !== set.domain) return null;
  const id = found[1]!.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5');
  return same(found[2]!, sign(id, set.secret)) ? id : null;
}

const ANSWERS: Record<string, RsvpStatus> = { ACCEPTED: 'accepted', TENTATIVE: 'tentative', DECLINED: 'declined' };
export interface CalendarReply { answer: RsvpStatus; email: string; sequence: number | null; /** One date of a series: a day, or a moment that is a day only in the time zone of the item. */ date: string | null; at: string | null }

/** Reads the answer out of the calendar file of a reply (RFC 5546). Anything that is not a clear answer gives null. */
export function readCalendarReply(ics: string): CalendarReply | null {
  const lines = ics.replace(/\r?\n[ \t]/g, '').split(/\r?\n/);
  if (!lines.some((line) => /^METHOD:REPLY$/i.test(line.trim()))) return null;
  const people = lines.filter((line) => /^ATTENDEE[;:]/i.test(line));
  if (people.length !== 1) return null;
  const answer = ANSWERS[/;PARTSTAT="?([A-Z-]+)"?/i.exec(people[0]!)?.[1]?.toUpperCase() ?? ''];
  const email = /:mailto:([^\s;]+)$/i.exec(people[0]!.trim())?.[1]?.toLowerCase();
  if (!answer || !email) return null;
  const sequence = lines.map((line) => /^SEQUENCE:(\d+)$/i.exec(line.trim())?.[1]).find(Boolean);
  const day = lines.map((line) => /^RECURRENCE-ID[^:]*:(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})(Z)?)?/i.exec(line)).find(Boolean);
  return { answer, email, sequence: sequence ? Number(sequence) : null, 
    date: day && !day[7] ? `${day[1]}-${day[2]}-${day[3]}` : null, at: day?.[7] ? `${day[1]}-${day[2]}-${day[3]}T${day[4]}:${day[5]}:${day[6]}Z` : null };
}

/** The part of Postmark's inbound message that is needed. Other services can send the same shape. */
const InboundSchema = z.object({
  FromFull: z.object({ Email: z.string().max(320) }),
  OriginalRecipient: z.string().max(400).optional(),
  ToFull: z.array(z.object({ Email: z.string().max(400) })).max(50).default([]),
  Attachments: z.array(z.object({ Name: z.string().max(400).default(''), ContentType: z.string().max(200).default(''), Content: z.string().max(400_000) })).max(30).default([])
});

@Injectable()
export class EmailRepliesService {
  constructor(private readonly db: DatabaseService) {}

  async take(mail: z.infer<typeof InboundSchema>): Promise<{ answered: boolean }> {
    const id = [mail.OriginalRecipient, ...mail.ToFull.map((to) => to.Email)].map((address) => address && participantOf(address)).find(Boolean);
    const calendar = mail.Attachments.find((file) => /^text\/calendar|^application\/ics/i.test(file.ContentType) || /\.ics$/i.test(file.Name));
    const reply = calendar && readCalendarReply(Buffer.from(calendar.Content, 'base64').toString('utf8'));
    if (!id || !reply) return { answered: false };
    // The sender, the person in the file and the guest are one. A forwarded invitation gives nobody else an answer.
    const res = await this.db.query(
      `UPDATE schedule_external_participants p SET rsvp_status = $2, rsvp_updated_at = now(), updated_at = now()
         FROM schedule_external_participants asked, continuity_schedule_items s
        WHERE asked.id = $1 AND lower(asked.email) = $3 AND $3 = $4 AND asked.rsvp_token_hash IS NOT NULL
          AND p.org_id = asked.org_id AND p.rsvp_token_hash = asked.rsvp_token_hash AND p.is_active AND p.invitation_state = 'sent'
          AND s.id = p.schedule_item_id AND s.lifecycle = 'active' AND s.status = 'scheduled'
          AND ($5::int IS NULL OR $5 >= s.ical_sequence) 
          AND (s.series_id IS NULL OR ($6::text IS NULL AND $7::text IS NULL)
            OR s.occurrence_date = COALESCE($6::date, ($7::timestamptz AT TIME ZONE s.timezone)::date))
        RETURNING p.id`,
      [id, reply.answer, reply.email, mail.FromFull.Email.trim().toLowerCase(), reply.sequence, reply.date, reply.at]);
    return { answered: res.rows.length > 0 };
  }
}

@Controller('v1/public/email-replies')
export class EmailRepliesController {
  constructor(private readonly replies: EmailRepliesService) {}

  /** The mail service knows the secret as the password of its Basic sign-in. An email that is no answer is taken and forgotten. */
  @Post()
  @HttpCode(200)
  take(@Headers('authorization') authorization: string | undefined, @Body(new ZodValidationPipe(InboundSchema)) mail: z.infer<typeof InboundSchema>) {
    const set = settings();
    const given = /^Basic (.+)$/i.exec(authorization ?? '')?.[1];
    const password = given ? Buffer.from(given, 'base64').toString('utf8').replace(/^[^:]*:/, '') : '';
    if (!set || !same(password, set.secret)) throw new DomainError('UNAUTHENTICATED', 'Not allowed.');
    return this.replies.take(mail);
  }
}

@Module({ controllers: [EmailRepliesController], providers: [EmailRepliesService] })
export class EmailRepliesModule {}
