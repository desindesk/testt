import { describe, expect, it } from 'vitest';
import { linkTo, pageOfLink, setSharedAddress } from '../../packages/ui/src/components/links';
import { outsideLink } from '../../apps/desktop/main/outside-link';

describe('links people share', () => {
  it('are never the address of one computer', () => {
    setSharedAddress({ desktop: true, web: null });
    expect(linkTo('/projects/1/work-space?folder=2')).toBe('creativeworkos://open/projects/1/work-space');
    setSharedAddress({ web: 'https://work.studio.test' });
    expect(linkTo('/my-work/tasks/1')).toBe('https://work.studio.test/my-work/tasks/1');
    expect(pageOfLink('https://work.studio.test/my-work/tasks/1')).toBe('/my-work/tasks/1');
    expect(pageOfLink('creativeworkos://open/contacts')).toBe('/contacts');
    expect(pageOfLink('https://work.studio.test.evil.example/x')).toBeNull();
  });

  it('open outside only as a website or an email address', () => {
    expect(outsideLink('https://meet.example.com/abc?x=1')).toEqual({ url: 'https://meet.example.com/abc?x=1', place: 'meet.example.com' });
    expect(outsideLink('mailto:mira@studio.test?bcc=other@x.test')).toEqual({ url: 'mailto:mira@studio.test', place: 'mira@studio.test' });
    for (const bad of ['file:///etc/passwd', 'javascript:alert(1)', 'smb://nas/x', 'http://127.0.0.1:3000/', 'http://localhost/', 'https://bank.com@evil.example/', 'ms-settings:x', 'not a link', `https://x.test/${'a'.repeat(3000)}`]) expect(outsideLink(bad), bad).toBeNull();
  });
});
