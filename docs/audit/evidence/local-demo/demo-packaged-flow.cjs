// Packaged Local Demo Edition journey (no external server, no CWOS_API_BASE_URL).
// Usage: node demo-packaged-flow.cjs <exe> <outDir>
const { _electron } = require(require.resolve('@playwright/test', { paths: [process.cwd()] }));
const { spawn, execSync } = require('node:child_process');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const [exe, outDir] = process.argv.slice(2);
fs.mkdirSync(outDir, { recursive: true });
const env = { ...process.env };
delete env.CWOS_API_BASE_URL;
const tag = crypto.randomBytes(3).toString('hex');
const email = `owner-${tag}@demo-studio.test`;
const password = `Demo!${crypto.randomBytes(8).toString('base64url')}`; // generated test value, not logged
const steps = [];
let app, win;
const shot = (n) => win.screenshot({ path: path.join(outDir, n) }).catch(() => undefined);
const step = async (name, fn) => {
  const t = Date.now();
  try {
    const detail = await fn();
    steps.push({ name, ok: true, ms: Date.now() - t, ...(detail !== undefined ? { detail } : {}) });
  } catch (e) {
    let screen = '';
    try { screen = (await win.locator('body').innerText()).replace(/\s+/g, ' ').slice(0, 300); await shot('demo-fail.png'); } catch {}
    steps.push({ name, ok: false, ms: Date.now() - t, error: String(e.message || e).slice(0, 300), screen });
    throw e;
  }
};
const launch = async () => {
  const t0 = Date.now();
  app = await _electron.launch({ executablePath: exe, env, timeout: 120000 });
  win = await app.firstWindow();
  await win.waitForLoadState('domcontentloaded');
  await win.waitForSelector('body *', { timeout: 120000 });
  return Date.now() - t0;
};
const waitSignedInOrEntry = () =>
  win.waitForFunction(() => !!document.querySelector('[data-testid=global-org-identity],[data-testid=entry-tab-signup]'), null, { timeout: 120000 });

(async () => {
  await step('first launch (embedded server + fresh database)', async () => {
    const ms = await launch();
    await waitSignedInOrEntry();
    const title = await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].getTitle());
    const pkg = await app.evaluate(({ app: a }) => ({ name: a.getName(), userData: a.getPath('userData'), packaged: a.isPackaged }));
    if (await win.getByTestId('global-org-identity').count()) {
      await win.getByRole('button', { name: /Account menu/i }).click();
      await win.getByRole('menuitem', { name: 'Sign out' }).click();
      await win.getByTestId('entry-tab-signup').waitFor({ timeout: 30000 });
    }
    await shot('demo-01-entry.png');
    return { launchToUiMs: ms, title, ...pkg };
  });
  await step('email sign-up + one-click verify', async () => {
    await win.getByTestId('entry-tab-signup').click();
    await win.getByLabel(/^Email/i).fill(email);
    await win.locator('#cw-auth-password').fill(password);
    await win.getByTestId('signup-terms-checkbox').check();
    await win.getByTestId('auth-email-submit').click();
    await win.getByTestId('dev-verify-now-btn').click({ timeout: 30000 });
    await win.getByRole('heading', { name: 'Get started' }).waitFor({ timeout: 30000 });
  });
  await step('create organisation', async () => {
    await win.getByLabel(/Organisation name/i).fill('Riverside Demo Studio');
    await win.getByTestId('create-org-submit').click();
    await win.getByTestId('global-org-identity').waitFor({ timeout: 30000 });
    await shot('demo-02-home.png');
  });
  await step('create project + task', async () => {
    await win.getByTestId('home-dest-projects').click();
    await win.getByTestId('new-project-button').click();
    await win.getByLabel('Project name').fill('Riverside House');
    await win.getByRole('button', { name: 'Create Project' }).click();
    await win.getByRole('button', { name: 'Project Tasks', exact: true }).click({ timeout: 30000 });
    await win.getByRole('button', { name: '+ New Task' }).first().click();
    const title = win.getByLabel(/Title/i).first();
    await title.fill('Issue planning drawings');
    await title.press('Enter');
    await win.getByText('Issue planning drawings').first().waitFor({ timeout: 30000 });
    await shot('demo-03-task.png');
  });
  await step('clean close + relaunch keeps session, project and task', async () => {
    await app.close();
    const ms = await launch();
    await win.getByTestId('global-org-identity').waitFor({ timeout: 120000 });
    await win.getByTestId('home-dest-projects').click();
    await win.getByText('Riverside House').first().click({ timeout: 30000 });
    await win.getByRole('button', { name: 'Project Tasks', exact: true }).click();
    await win.getByText('Issue planning drawings').first().waitFor({ timeout: 30000 });
    await shot('demo-04-relaunch.png');
    return { relaunchToUiMs: ms };
  });
  await step('single instance: second launch exits and keeps the first', async () => {
    const second = spawn(exe, [], { env, stdio: 'ignore' });
    const code = await new Promise((resolve) => {
      const t = setTimeout(() => { second.kill(); resolve('still running after 15s'); }, 15000);
      second.on('exit', (c) => { clearTimeout(t); resolve(c); });
    });
    const firstAlive = await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().length);
    if (code !== 0 || firstAlive < 1) throw new Error(`second exit=${code} firstWindows=${firstAlive}`);
    return { secondExitCode: code, firstWindows: firstAlive };
  });
  await step('hard kill (crash) + relaunch keeps data', async () => {
    const pid = app.process().pid;
    execSync(`taskkill /PID ${pid} /T /F`, { stdio: 'ignore' });
    await new Promise((r) => setTimeout(r, 2000));
    await launch();
    await win.getByTestId('global-org-identity').waitFor({ timeout: 120000 });
    await win.getByTestId('home-dest-projects').click();
    await win.getByText('Riverside House').first().waitFor({ timeout: 30000 });
  });
  await step('local sign-in page via system-browser path (second person)', async () => {
    await win.getByRole('button', { name: /Account menu/i }).click();
    await win.getByRole('menuitem', { name: 'Sign out' }).click();
    await win.getByTestId('entry-tab-signup').click({ timeout: 30000 });
    await app.evaluate(({ shell }) => { globalThis.__authUrls = []; shell.openExternal = async (u) => { globalThis.__authUrls.push(u); }; });
    await win.getByTestId('auth-provider-google').click();
    let authUrl;
    for (let i = 0; i < 40 && !authUrl; i++) { await win.waitForTimeout(250); authUrl = await app.evaluate(() => globalThis.__authUrls[0]); }
    if (!authUrl) throw new Error('system browser was not opened');
    const u = new URL(authUrl);
    const html = await (await fetch(u)).text();
    fs.writeFileSync(path.join(outDir, 'demo-signin-page.html'), html);
    const form = new URLSearchParams({ redirect_uri: u.searchParams.get('redirect_uri'), state: u.searchParams.get('state'), code_challenge: u.searchParams.get('code_challenge'), screen_hint: 'signup', name: 'Junior Designer', email: `junior-${tag}@demo-studio.test` });
    const posted = await fetch(`${u.origin}/authorize`, { method: 'POST', body: form, redirect: 'manual' });
    const cb = await fetch(posted.headers.get('location'), { signal: AbortSignal.timeout(10000) });
    await win.getByRole('heading', { name: 'Get started' }).waitFor({ timeout: 30000 });
    return { signInPageShowsDemoNotice: html.includes('Local Demo Edition'), callbackStatus: cb.status };
  });
  await app.close();
})()
  .catch(async () => { try { await app?.close(); } catch {} })
  .finally(() => {
    fs.writeFileSync(path.join(outDir, 'demo-result.json'), JSON.stringify({ steps }, null, 2));
    for (const s of steps) console.log(s.ok ? 'PASS' : 'FAIL', s.name, `${s.ms}ms`, s.detail ? JSON.stringify(s.detail) : '', s.error ? `| ${s.error}` : '', s.screen ? `| ${s.screen}` : '');
  });
