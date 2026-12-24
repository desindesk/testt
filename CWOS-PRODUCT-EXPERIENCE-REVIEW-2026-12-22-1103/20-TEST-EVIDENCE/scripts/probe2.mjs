// Checks computed layout for the header, chat composer and calendar after the fixes.
import { open } from './lib.mjs';
const s = await open({ persona: 'lead', set: 'probe-2' }); await s.home(); 
const resp = []; s.page.on('response', async (r) => { if (/schedule/.test(r.url())) resp.push(r.status() + ' ' + r.url().replace(/^.*?\/v1/, '') + ' ' + (await r.text().catch(() => '')).slice(0, 260)); });
await s.sidebar('schedule'); await s.page.waitForTimeout(2500); await s.shot('schedule-week-settled');
console.log(resp.join('\n'));
console.log(await s.page.evaluate(() => { const n = document.querySelector('.cw-org-name'), i = document.querySelector('.cw-org-identity'); const c = getComputedStyle(n), p = getComputedStyle(i);
  return JSON.stringify({ name: [n.getBoundingClientRect().width, c.maxWidth, c.minWidth, c.overflow, c.display], ident: [i.getBoundingClientRect().width, p.width, p.flex, p.boxSizing, i.parentElement.className, p.display], hdr: document.querySelector('.cw-shell-header').outerHTML.slice(0, 200) }); }));
await s.sidebar('chat'); await s.page.waitForTimeout(1200);
console.log(await s.page.evaluate(() => { const c = document.querySelector('.cw-chat-composer'); const f = document.querySelector('[data-testid*=floating]'); return JSON.stringify({ pad: c && getComputedStyle(c).paddingInlineEnd, f: f?.className, z: f && f.getBoundingClientRect().toJSON() }); }));
await s.done();
