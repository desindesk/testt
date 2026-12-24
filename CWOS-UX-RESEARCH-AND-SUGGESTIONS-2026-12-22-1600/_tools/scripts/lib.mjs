// Shared Playwright helpers for the live review. Runs against the isolated local QA server only.
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';
export const ROOT = path.resolve(import.meta.dirname, '../..');
export const BASE = process.env.CWOS_BASE ?? 'http://127.0.0.1:47321';
const PASSWORD = /DEFAULT_PASSWORD = '([^']+)'/.exec(fs.readFileSync(path.resolve(ROOT, '..', 'apps/desktop/demo-server/studio-populate-seed.ts'), 'utf8'))[1];
export const id = (p, n) => `${p}-0000-4000-8000-${String(n).padStart(12, '0')}`;
export const project = (n) => id('d0000001', n);
export const P = { owner: 'owner@meridian-arch.test', admin: 'admin1@meridian-arch.test', lead: 'architect1@meridian-arch.test', edit: 'architect2@meridian-arch.test', view: 'viewer1@meridian-arch.test', none: 'noaccess@meridian-arch.test' };

export async function open({ persona, width = 1440, height = 900, dark = false, mobile = false, set, browser }) {
  const own = !browser; browser ??= await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width, height }, colorScheme: dark ? 'dark' : 'light', hasTouch: mobile, isMobile: mobile, reducedMotion: 'reduce', baseURL: BASE });
  const page = await ctx.newPage(); page.setDefaultTimeout(6000);
  const errors = [], bad = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 300)); });
  page.on('pageerror', (e) => errors.push('PAGEERROR ' + String(e).slice(0, 300)));
  page.on('response', (r) => { if (r.status() >= 400) bad.push(`${r.status()} ${r.request().method()} ${r.url().replace(BASE, '')}`); });
  if (persona) { const r = await ctx.request.post('/v1/auth/login/email', { data: { email: P[persona], password: PASSWORD } }); if (!r.ok()) throw new Error(`login ${persona} ${r.status()}`); const { bootstrap } = await r.json(); if (bootstrap.terms && !process.env.KEEP_TERMS) { await ctx.request.post('/v1/auth/accept-terms', { data: { termsVersion: bootstrap.terms.version } }); await ctx.request.patch('/v1/profile/preferences', { data: { onboarding: { enabled: false } } }); } }
  await page.goto('/');
  const dir = path.join(ROOT, '18-CURRENT-SCREENSHOTS', set); fs.mkdirSync(dir, { recursive: true });
  const manifest = []; let n = 0;
  const s = {
    page, ctx, errors, bad, manifest,
    async settle(ms = 350) { await page.waitForTimeout(ms); await page.waitForFunction(() => !document.querySelector('.ant-spin-spinning,.ant-skeleton,[aria-busy=true]') && !/Loading/.test(document.body.innerText), null, { timeout: 2500 }).catch(() => {}); },
    async shot(name, note = '', opts = {}) {
      await s.settle(opts.wait); n += 1; const file = `${String(n).padStart(2, '0')}-${name}.png`;
      await page.screenshot({ path: path.join(dir, file), fullPage: !!opts.full });
      const probe = await page.evaluate(probeFn).catch((e) => ({ error: String(e) }));
      const text = await page.evaluate(() => document.body.innerText).catch(() => '');
      fs.writeFileSync(path.join(dir, file.replace('.png', '.txt')), text);
      manifest.push({ set, file, name, note, persona, width, height, theme: dark ? 'dark' : 'light', mobile, url: page.url().replace(BASE, ''), probe });
    },
    /** Runs a step; a failure is recorded with a screenshot and never stops the sweep. */
    async step(label, fn) { try { await fn(); } catch (e) { console.log(`[${set}] STEP FAILED ${label}: ${String(e.message ?? e).split('\n').slice(0, 3).join(' | ').slice(0, 260)}`); await page.screenshot({ path: path.join(dir, `zz-failed-${label.replace(/\W+/g, '-')}.png`) }).catch(() => {}); } },
    t: (tid) => page.getByTestId(tid),
    async sidebar(x) { if (await page.getByTestId('home-dest-my_work').isVisible().catch(() => false)) await page.getByTestId('home-dest-my_work').click(); const b = page.getByTestId(`sidebar-${x}`).first(); if (!(await b.isVisible().catch(() => false))) await page.getByRole('button', { name: 'Toggle workspace navigation' }).click(); await b.click(); await s.settle(); },
    async nav(x) { const h = page.getByTestId(`home-dest-${x}`); if (await h.isVisible().catch(() => false)) await h.click(); else await page.getByTestId(`global-nav-${x}`).click(); await s.settle(); },
    async home() { await page.goto('/'); await page.getByTestId('home-workspace').or(page.locator('[data-testid^=adaptive-home]')).first().waitFor(); await s.settle(); },
    async openProject(n) { await s.home(); await s.nav('projects'); await page.getByTestId(`project-row-${project(n)}`).click(); await s.settle(); },
    async done() {
      fs.writeFileSync(path.join(dir, 'manifest.json'), JSON.stringify({ manifest, errors: [...new Set(errors)], bad: [...new Set(bad)] }, null, 1));
      console.log(`[${set}] ${manifest.length} shots; console errors ${new Set(errors).size}; http>=400: ${[...new Set(bad)].slice(0, 6).join(' ; ')}`);
      await ctx.close(); if (own) await browser.close();
    }
  };
  return s;
}

/** In-page probe: overflow, unnamed or undersized controls, native controls, contrast below WCAG AA. */
function probeFn() {
  const vis = (e) => { const r = e.getBoundingClientRect(), c = getComputedStyle(e); return r.width > 0 && r.height > 0 && c.visibility !== 'hidden' && c.display !== 'none' && +c.opacity > 0.05; };
  const label = (e) => (e.getAttribute('aria-label') || e.innerText || e.title || e.getAttribute('placeholder') || '').trim().slice(0, 40);
  const ctl = [...document.querySelectorAll('button,a[href],input,select,textarea,[role=button],[role=menuitem],[role=tab]')].filter(vis);
  const name = (e) => e.getAttribute('aria-label') || e.getAttribute('aria-labelledby') || e.innerText?.trim() || e.title || e.labels?.length || e.getAttribute('placeholder') || e.querySelector('img[alt]')?.alt;
  const lum = (c) => { const a = c.slice(0, 3).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * a[0] + 0.7152 * a[1] + 0.0722 * a[2]; };
  const rgba = (s) => { const m = s.match(/[\d.]+/g)?.map(Number) ?? [0, 0, 0, 0]; if (m.length === 3) m.push(1); return m; };
  const over = (f, b) => [0, 1, 2].map((i) => f[i] * f[3] + b[i] * (1 - f[3]));
  const bg = (e) => { const st = []; for (let x = e; x; x = x.parentElement) { const s = getComputedStyle(x); if (s.backgroundImage !== 'none') return null; const c = rgba(s.backgroundColor); if (c[3] > 0) { st.push(c); if (c[3] === 1) break; } } let b = [255, 255, 255]; for (const c of st.reverse()) b = over(c, b); return b; };
  const contrast = []; const seen = new Set();
  const tw = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (tw.nextNode()) { const e = tw.currentNode.parentElement, t = tw.currentNode.data.trim(); if (!t || !e || seen.has(e) || !vis(e) || e.closest('[disabled],[aria-disabled=true],.ant-btn-disabled,option')) continue; seen.add(e); const b = bg(e); if (!b) continue; const s = getComputedStyle(e), f = over(rgba(s.color), b); const l1 = lum(f), l2 = lum(b), r = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05), px = parseFloat(s.fontSize), big = px >= 24 || (px >= 18.66 && +s.fontWeight >= 700); if (r < (big ? 3 : 4.5)) contrast.push({ t: t.slice(0, 40), r: +r.toFixed(2), px, color: s.color, cls: String(e.className?.baseVal ?? e.className).slice(0, 60) }); }
  const native = ctl.filter((e) => (e.tagName === 'BUTTON' && !/ant-/.test(e.className)) || e.tagName === 'SELECT' || (e.tagName === 'INPUT' && !/ant-/.test(e.className) && !e.closest('[class*=ant-]') && e.type !== 'hidden')).map((e) => `${e.tagName.toLowerCase()}${e.type ? ':' + e.type : ''} ${label(e)} .${String(e.className).slice(0, 40)}`);
  const small = ctl.filter((e) => { const r = e.getBoundingClientRect(); return (r.width < 24 || r.height < 24) && !['checkbox', 'radio', 'file'].includes(e.type) && !e.closest('.ant-select,.ant-picker'); }).map((e) => { const r = e.getBoundingClientRect(); return `${label(e) || e.className} ${Math.round(r.width)}x${Math.round(r.height)}`; });
  const fonts = {}; for (const e of seen) { const s = getComputedStyle(e); const k = `${parseFloat(s.fontSize)}/${s.fontWeight}`; fonts[k] = (fonts[k] ?? 0) + 1; }
  return {
    overflowX: document.documentElement.scrollWidth - innerWidth, unnamed: ctl.filter((e) => !name(e) && e.type !== 'file').map((e) => e.outerHTML.slice(0, 140)), native, small, contrast,
    h: [...document.querySelectorAll('h1,h2,h3,h4')].filter(vis).map((e) => { const s = getComputedStyle(e); return `${e.tagName} ${parseFloat(s.fontSize)}/${s.fontWeight} ${e.innerText.trim().slice(0, 50)}`; }),
    btnH: [...new Set(ctl.filter((e) => e.tagName === 'BUTTON' && e.innerText.trim()).map((e) => Math.round(e.getBoundingClientRect().height)))].sort((a, b) => a - b),
    radii: [...new Set(ctl.filter((e) => e.tagName === 'BUTTON').map((e) => getComputedStyle(e).borderTopLeftRadius))], fonts, controls: ctl.length,
    primary: ctl.filter((e) => /ant-btn-primary/.test(e.className)).map((e) => `${label(e)} ${getComputedStyle(e).backgroundColor}`)
  };
}
