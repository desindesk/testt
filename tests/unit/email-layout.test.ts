import { describe, expect, it } from 'vitest';
import { plainName, renderEmail } from '../../apps/worker/src/email-layout';

describe('Emails', () => {
  it('say the same in plain text and in the designed version', () => {
    const { text, html } = renderEmail({ heading: 'Choose a new password', lines: ['Was it you?'], button: { label: 'Choose', url: 'https://a.test/?reset=1&x=2' }, code: 'abc', notes: ['The link works for 30 minutes.'] });
    for (const part of ['Choose a new password', 'Was it you?', 'abc', 'The link works for 30 minutes.']) { expect(text).toContain(part); expect(html).toContain(part); }
    expect(text).toContain('Choose: https://a.test/?reset=1&x=2');
    expect(html).toContain('href="https://a.test/?reset=1&#38;x=2"');
  });

  it('never let a name someone typed become markup, a new line or a message of its own', () => {
    const name = plainName('<a href="https://bad.test">Studio</a>\r\nBcc: all@bad.test ' + 'x'.repeat(200), 'A studio');
    expect(name).not.toMatch(/[\r\n]/);
    expect(name.length).toBeLessThanOrEqual(80);
    const { html } = renderEmail({ heading: `${name} invited you`, lines: [name] });
    expect(html).not.toContain('<a href="https://bad.test"');
    expect(plainName(' \n ', 'A studio')).toBe('A studio');
    expect(plainName(undefined, 'A studio')).toBe('A studio');
  });
});
