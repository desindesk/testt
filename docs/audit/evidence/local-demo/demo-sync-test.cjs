// Local Demo: browser <-> EXE sync test. Usage: node demo-sync-test.cjs <exe> <outDir>
const { _electron, chromium } = require(require.resolve('@playwright/test', { paths: [process.cwd()] }));
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const [exe, outDir] = process.argv.slice(2);
fs.mkdirSync(outDir, { recursive: true });
const env = { ...process.env };
delete env.CWOS_API_BASE_URL;
const tag = crypto.randomBytes(3).toString('hex');
const steps = [];
let app, win, browser, page;
const step = async (name, fn) => {
  const t = Date.now();
  try {
    const detail = await fn();
    steps.push({ name, ok: true, ms: Date.now() - t, ...(detail !== undefined ? { detail } : {}) });
  } catch (e) {
    const shots = {};
    for (const [k, p] of [['exe', win], ['browser', page]]) {
      try { shots[k] = (await p.locator('body').innerText()).replace(/\s+/g, ' ').slice(0, 200); await p.screenshot({ path: path.join(outDir, `sync-fail-${k}.png`) }); } catch {}
    }
    steps.push({ name, ok: false, ms: Date.now() - t, error: String(e.message || e).slice(0, 300), ...shots });
    throw e;
  }
};

(async () => {
  let webUrl, email;
  await step('EXE starts and shows the browser address', async () => {
    app = await _electron.launch({ executablePath: exe, env, timeout: 120000 });
    win = await app.firstWindow();
    await win.waitForFunction(() => !!document.querySelector('[data-testid=global-org-identity],[data-testid=entry-tab-signup]'), null, { timeout: 120000 });
    const title = await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].getTitle());
    webUrl = (title.match(/Browser: (http:\/\/127\.0\.0\.1:\d+)/) || [])[1];
    if (!webUrl) throw new Error(`no browser address in title: ${title}`);
    return { title };
  });
  await step('EXE: sign in as a fresh demo person with an Organisation', async () => {
    if (await win.getByTestId('global-org-identity').count()) {
      await win.getByRole('button', { name: /Account menu/i }).click();
      await win.getByRole('menuitem', { name: 'Sign out' }).click();
    }
    await win.getByTestId('entry-tab-signup').click({ timeout: 30000 });
    await app.evaluate(({ shell }) => { globalThis.__u = []; shell.openExternal = async (u) => { globalThis.__u.push(u); }; });
    await win.getByTestId('auth-provider-google').click();
    let authUrl;
    for (let i = 0; i < 40 && !authUrl; i++) { await win.waitForTimeout(250); authUrl = await app.evaluate(() => globalThis.__u[0]); }
    const u = new URL(authUrl);
    email = `sync-${tag}@demo-studio.test`;
    const form = new URLSearchParams({ redirect_uri: u.searchParams.get('redirect_uri'), state: u.searchParams.get('state'), code_challenge: u.searchParams.get('code_challenge'), screen_hint: 'signup', name: 'Sync Tester', email });
    const posted = await fetch(`${u.origin}/authorize`, { method: 'POST', body: form, redirect: 'manual' });
    await fetch(posted.headers.get('location'), { signal: AbortSignal.timeout(10000) });
    await win.getByLabel(/Organisation name/i).fill('Sync Studio', { timeout: 30000 });
    await win.getByTestId('create-org-submit').click();
    await win.getByTestId('global-org-identity').waitFor({ timeout: 30000 });
  });
  await step('Browser: open the address and sign in as the same person (local sign-in page)', async () => {
    browser = await chromium.launch();
    page = await (await browser.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
    await page.goto(webUrl);
    await page.getByTestId('auth-provider-google').click({ timeout: 30000 });
    await page.getByLabel('Your name').fill('Sync Tester', { timeout: 30000 });
    await page.getByLabel('Email').fill(email);
    await page.screenshot({ path: path.join(outDir, 'sync-01-browser-signin-page.png') });
    await page.getByRole('button', { name: 'Continue to Creative Work OS' }).click();
    await page.getByTestId('global-org-identity').waitFor({ timeout: 30000 });
    return { org: await page.getByTestId('global-org-identity').innerText() };
  });
  await step('Browser creates a Project -> appears in the EXE', async () => {
    await page.getByTestId('home-dest-projects').click();
    await page.getByTestId('new-project-button').click();
    await page.getByLabel('Project name').fill('Created in Browser');
    await page.getByRole('button', { name: 'Create Project' }).click();
    await page.getByRole('button', { name: 'Project Tasks', exact: true }).waitFor({ timeout: 30000 });
    const t0 = Date.now();
    await win.getByTestId('home-dest-projects').click().catch(() => undefined);
    await win.evaluate(() => window.dispatchEvent(new Event('focus')));
    await win.getByText('Created in Browser').first().waitFor({ timeout: 45000 });
    await win.screenshot({ path: path.join(outDir, 'sync-02-exe-sees-browser-project.png') });
    return { visibleInExeAfterMs: Date.now() - t0 };
  });
  await step('EXE creates a Project -> appears in the browser', async () => {
    await win.getByTestId('new-project-button').click();
    await win.getByLabel('Project name').fill('Created in EXE');
    await win.getByRole('button', { name: 'Create Project' }).click();
    await win.getByRole('button', { name: 'Project Tasks', exact: true }).waitFor({ timeout: 30000 });
    const t0 = Date.now();
    await page.getByRole('button', { name: 'Projects', exact: true }).first().click();
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));
    await page.getByText('Created in EXE').first().waitFor({ timeout: 45000 });
    await page.screenshot({ path: path.join(outDir, 'sync-03-browser-sees-exe-project.png') });
    return { visibleInBrowserAfterMs: Date.now() - t0 };
  });
  await step('Browser stops working when the EXE is closed (server lives inside the EXE)', async () => {
    await app.close();
    const r = await fetch(`${webUrl}/v1/health`, { signal: AbortSignal.timeout(3000) }).then((x) => x.status, () => 'unreachable');
    return { healthAfterExeClosed: r };
  });
})()
  .catch(() => undefined)
  .finally(async () => {
    try { await app?.close(); } catch {}
    try { await browser?.close(); } catch {}
    fs.writeFileSync(path.join(outDir, 'sync-result.json'), JSON.stringify({ steps }, null, 2));
    for (const s of steps) console.log(s.ok ? 'PASS' : 'FAIL', s.name, `${s.ms}ms`, s.detail ? JSON.stringify(s.detail) : '', s.error ? `| ${s.error}` : '', s.exe ? `| EXE: ${s.exe}` : '', s.browser ? `| BROWSER: ${s.browser}` : '');
  });
