import { Controller, Get, Header, Module, Param, Post } from '@nestjs/common';
import { DomainError } from '@cwos/domain';
import { ScheduleMeetingsModule, ScheduleService } from './schedule.module';

const ANSWERS = { accepted: 'Accept', tentative: 'Maybe', declined: 'Decline' } as const;
type Answer = keyof typeof ANSWERS;
const escapeHtml = (text: string) => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const page = (title: string, body: string) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex"><title>${escapeHtml(title)}</title><style>
body{font:16px/1.5 system-ui,sans-serif;color:#182137;background:#fff;margin:0;padding:48px 20px}main{max-width:480px;margin:0 auto}h1{font-size:22px;margin:0 0 8px}
form{display:flex;flex-wrap:wrap;gap:8px;margin-top:20px}button{font:inherit;min-height:44px;padding:8px 18px;border:1px solid #182137;border-radius:8px;background:#fff;color:#182137;cursor:pointer}
button[aria-pressed=true]{background:#182137;color:#fff}button:focus-visible{outline:3px solid #4385de;outline-offset:2px}
@media (prefers-color-scheme:dark){body{background:#141821;color:#eef0f5}button{border-color:#eef0f5;background:transparent;color:#eef0f5}button[aria-pressed=true]{background:#eef0f5;color:#141821}}
</style></head><body><main>${body}</main></body></html>`;

/**
 * The answer page behind the link in an invitation email. It needs no account and shows only what the invitation already said.
 * Opening it changes nothing, because mail scanners open links. Only a button press sends an answer.
 */
@Controller('v1/public/rsvp')
export class RsvpPageController {
  constructor(private readonly schedule: ScheduleService) {}

  @Get(':token')
  @Header('Content-Type', 'text/html; charset=utf-8')
  @Header('Cache-Control', 'no-store')
  @Header('Referrer-Policy', 'no-referrer')
  @Header('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'")
  async show(@Param('token') token: string) {
    return this.render(token);
  }

  @Post(':token/:answer')
  @Header('Content-Type', 'text/html; charset=utf-8')
  @Header('Cache-Control', 'no-store')
  @Header('Referrer-Policy', 'no-referrer')
  @Header('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'")
  async answer(@Param('token') token: string, @Param('answer') answer: string) {
    if (answer in ANSWERS) {
      try {
        await this.schedule.submitExternalRsvp({ token, rsvpStatus: answer as Answer });
      } catch (error) {
        if (!(error instanceof DomainError)) throw error;
      }
    }
    return this.render(token, true);
  }

  private async render(token: string, answered = false) {
    const invitation = await this.schedule.getExternalInvitation(token);
    if (!invitation) {
      return page('Invitation unavailable', '<h1>This invitation is no longer available</h1><p>It may have been cancelled, or replaced by a newer message. Use the link in the latest email, or ask the organiser.</p>');
    }
    const base = `/v1/public/rsvp/${encodeURIComponent(token)}`;
    const buttons = (Object.keys(ANSWERS) as Answer[]).map((key) =>
      `<button type="submit" formaction="${base}/${key}" aria-pressed="${invitation.answer === key}">${ANSWERS[key]}</button>`).join('');
    return page(invitation.title, `<h1>${escapeHtml(invitation.title)}</h1><p>${escapeHtml(invitation.when)}${invitation.location ? `<br>${escapeHtml(invitation.location)}` : ''}<br>From ${escapeHtml(invitation.organiser)}</p>
${answered && invitation.answer ? '<p role="status"><strong>Your answer was sent.</strong> You can change it here at any time.</p>' : ''}<form method="post">${buttons}</form>`);
  }
}

@Module({ imports: [ScheduleMeetingsModule], controllers: [RsvpPageController] })
export class RsvpPageModule {}
