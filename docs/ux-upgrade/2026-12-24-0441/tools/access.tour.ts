import { test } from '@playwright/test';
import fs from 'node:fs';
import { seedStudio } from './seed';

const out = 'docs/ux-upgrade/2026-12-24-0441/evidence/accessibility';
const pages = (id: string): Array<[string, string]> => [['Home', '/'], ['My Projects', '/my-work/my_projects'], ['Projects', '/projects'], ['Work Space', `/projects/${id}/work-space`], ['About', `/projects/${id}/about`], ['Notes', `/projects/${id}/notes`], ['Documents', `/projects/${id}/documents`], ['Dashboard', `/projects/${id}/dashboard`], ['Team', `/projects/${id}/team`],
  ['Tasks', '/my-work/tasks'], ['Schedule', '/my-work/schedule'], ['Meetings', '/my-work/meetings'], ['Boards', '/my-work/boards'], ['Library', '/library'], ['People', '/people'], ['Contacts', '/contacts'], ['Chat', '/chat'], ['Notifications', '/notifications'], ['My Profile', '/profile/info'], ['Security', '/profile/security'], ['General', '/profile/preferences'], ['Shortcuts', '/profile/shortcuts'], ['Studio details', '/org-settings/general'], ['Connections', '/org-settings/connections'], ['Billing', '/org-settings/billing'], ['Help', '/help']];

/** Names, headings, identifiers and text contrast of everything on the page, with the browser's own computed values. */
const audit = (touch: boolean) => {
  const seen = (el: Element) => { const r = el.getBoundingClientRect(); const s = getComputedStyle(el); return r.width > 1 && r.height > 1 && s.visibility !== 'hidden' && Number(s.opacity) > 0.1; };
  const problems: string[] = [];
  const nameOf = (el: Element) => (el.getAttribute('aria-label') || (el.getAttribute('aria-labelledby') ?? '').split(' ').map((id) => document.getElementById(id)?.textContent).join('') || (el as HTMLInputElement).labels?.[0]?.textContent || el.textContent || el.getAttribute('title') || el.getAttribute('placeholder') || el.querySelector('img')?.alt || '').trim();
  const what = (el: Element) => `${el.tagName.toLowerCase()}${el.getAttribute('data-testid') ? `[${el.getAttribute('data-testid')}]` : ''} “${nameOf(el).slice(0, 30)}”`;
  for (const el of document.querySelectorAll('button, a[href], input:not([type="hidden"]), textarea, [role="button"], [role="menuitem"], [role="tab"], [role="combobox"]')) {
    if (!seen(el)) continue;
    if (!nameOf(el)) problems.push(`no name: ${el.outerHTML.slice(0, 120)}`);
    const r = (el.closest('label, .ant-select, .ant-checkbox-wrapper, .ant-picker') ?? el).getBoundingClientRect();
    if (touch && (r.height < 43.5 || r.width < 43.5) && !el.closest('p, .cw-side-panel dl')) problems.push(`small for a finger ${Math.round(r.width)}×${Math.round(r.height)}: ${what(el)}`);
  }
  const ids = [...document.querySelectorAll('[id]')].map((e) => e.id);
  for (const id of new Set(ids.filter((v, i) => ids.indexOf(v) !== i))) problems.push(`identifier twice: ${id}`);
  if (document.querySelectorAll('h1').length !== 1) problems.push(`${document.querySelectorAll('h1').length} main headings`);
  const canvas = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;
  const rgb = (c: string) => { canvas.clearRect(0, 0, 1, 1); canvas.fillStyle = c; canvas.fillRect(0, 0, 1, 1); return [...canvas.getImageData(0, 0, 1, 1).data]; };
  const light = ([r, g, b]: number[]) => { const f = (v: number) => { const x = v / 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r!) + 0.7152 * f(g!) + 0.0722 * f(b!); };
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const low = new Set<string>();
  while (walker.nextNode()) {
    const el = walker.currentNode.parentElement!;
    const text = walker.currentNode.textContent!.trim();
    if (!text || !seen(el) || el.closest('[disabled], [aria-disabled="true"], .ant-select-disabled, script, style, [aria-hidden="true"], svg')) continue;
    let back = [255, 255, 255, 255];
    for (let p: Element | null = el; p; p = p.parentElement) { const c = rgb(getComputedStyle(p).backgroundColor); if (c[3]! > 250) { back = c; break; } }
    const s = getComputedStyle(el);
    const [a, b] = [light(rgb(s.color)), light(back)];
    const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    const large = parseFloat(s.fontSize) >= 24 || (parseFloat(s.fontSize) >= 18.66 && Number(s.fontWeight) >= 700);
    if (ratio < (large ? 3 : 4.5)) low.add(`contrast ${ratio.toFixed(1)}: “${text.slice(0, 40)}”`);
  }
  return [...problems, ...low];
};

for (const mode of ['light', 'dark', 'phone'] as const) {
  test.describe(() => {
    test.use(mode === 'phone' ? { hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } } : { viewport: { width: 1440, height: 900 } });
    test(`access ${mode}`, async ({ page, request }) => {
      const { projectId } = await seedStudio(page, request);
      await page.emulateMedia({ colorScheme: mode === 'dark' ? 'dark' : 'light', reducedMotion: 'reduce' });
      const lines: string[] = [];
      for (const [name, url] of pages(projectId)) {
        await page.goto(url);
        await page.waitForTimeout(700);
        const found = await page.evaluate(audit, mode === 'phone');
        lines.push(`## ${name}: ${found.length ? `${found.length} to look at` : 'nothing found'}`, ...found.map((f) => `- ${f}`));
      }
      fs.mkdirSync(out, { recursive: true });
      fs.writeFileSync(`${out}/${mode}.md`, `# ${mode}\n\n${lines.join('\n')}\n`);
    });
  });
}
