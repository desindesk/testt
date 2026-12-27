/** What an email says. The same words make the plain and the designed version, so the two never differ. */
export interface EmailContent {
  heading: string;
  /** One paragraph each. */
  lines: string[];
  button?: { label: string; url: string };
  /** For when the button does not work. */
  code?: string;
  /** Small, at the end: how long it works, and what to do if it was not you. */
  notes?: string[];
}

const escapeHtml = (value: string) => value.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** A name someone typed, for one line of text. Without line breaks, and too short to hold a message of its own. */
export const plainName = (value: unknown, fallback: string) =>
  (typeof value === 'string' ? value.replace(/[\p{C}\s]+/gu, ' ').trim().slice(0, 80) : '') || fallback;

// Mail programs know neither CSS variables nor style sheets, so the colours of the design system stand here by value.
const INK = '#182137';
const QUIET = '#5b6275';
const LINE = '#e4e6ee';

export function renderEmail({ heading, lines, button, code, notes = [] }: EmailContent): { text: string; html: string } {
  const text = [heading, ...lines, button ? `${button.label}: ${button.url}` : '', code ? `Verification code: ${code}` : '', ...notes, 'Creative Work OS'].filter(Boolean).join('\n\n');
  const paragraph = (line: string, style = '') => `<p style="margin:0 0 16px;font-size:15px;line-height:1.6;color:${INK};${style}">${escapeHtml(line)}</p>`;
  const small = (html: string) => `<p style="margin:0 0 8px;font-size:13px;line-height:1.6;color:${QUIET};word-break:break-word">${html}</p>`;
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${escapeHtml(heading)}</title></head>
<body style="margin:0;padding:24px 12px;background:#f7f8fb;font-family:Inter,'Segoe UI',Roboto,Helvetica,Arial,sans-serif">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border:1px solid ${LINE};border-radius:8px"><tr><td style="padding:32px;text-align:left">
<p style="margin:0 0 24px;font-size:13px;font-weight:600;color:${QUIET}">Creative Work OS</p>
<h1 style="margin:0 0 16px;font-size:22px;line-height:1.3;color:${INK}">${escapeHtml(heading)}</h1>
${lines.map((line) => paragraph(line)).join('\n')}
${button ? `<p style="margin:8px 0 24px"><a href="${escapeHtml(button.url)}" style="display:inline-block;padding:12px 20px;background:${INK};color:#ffffff;border-radius:6px;font-size:15px;font-weight:600;text-decoration:none">${escapeHtml(button.label)}</a></p>` : ''}
${button ? small(`The button does not open? Copy this address into your browser:<br><a href="${escapeHtml(button.url)}" style="color:${QUIET}">${escapeHtml(button.url)}</a>`) : ''}
${code ? small(`Verification code: <strong>${escapeHtml(code)}</strong>`) : ''}
${notes.map((note) => small(escapeHtml(note))).join('\n')}
</td></tr></table></td></tr></table></body></html>`;
  return { text, html };
}
