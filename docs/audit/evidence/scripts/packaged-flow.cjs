// Packaged app journey: email sign-up -> verify -> Create Organisation -> New Project -> About edit -> Task -> restart -> persisted.
// Usage: node packaged-flow.cjs <exe> <apiBaseUrl> <oidcBaseUrl> <outDir>
const { _electron } = require(require.resolve('@playwright/test', { paths: [process.cwd()] }));
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const [exe, apiBaseUrl, oidcBaseUrl, outDir] = process.argv.slice(2);
fs.mkdirSync(outDir, { recursive: true });
const email = `pkg-${crypto.randomBytes(4).toString('hex')}@audit-studio.test`;
const steps = [];
const step = async (name, fn) => {
  const t = Date.now();
  try {
    const r = await fn();
    steps.push({ name, ok: true, ms: Date.now() - t, ...(r ? { detail: r } : {}) });
  } catch (e) {
    let screen = '';
    try { screen = (await globalThis.__win.locator('body').innerText()).replace(/\s+/g, ' ').slice(0, 400); await globalThis.__win.screenshot({ path: path.join(outDir, 'flow-fail.png') }); } catch {}
    steps.push({ name, ok: false, ms: Date.now() - t, error: String(e.message || e).slice(0, 300), screen, mainLog: (globalThis.__mainLog || []).slice(-15) });
    throw e;
  }
};
const launch = () => _electron.launch({ executablePath: exe, env: { ...process.env, CWOS_API_BASE_URL: apiBaseUrl }, timeout: 60000 });

(async () => {
  let app = await launch();
  globalThis.__mainLog = [];
  app.process().stderr?.on('data', (d) => globalThis.__mainLog.push(d.toString().trim().slice(0, 400)));
  app.process().stdout?.on('data', (d) => globalThis.__mainLog.push(d.toString().trim().slice(0, 400)));
  let win = await app.firstWindow();
  globalThis.__win = win;
  const errors = [];
  win.on('pageerror', (e) => errors.push(e.message));
  const origin = new URL(win.url()).origin;
  try {
    await step('sign out existing session (if any)', async () => {
      await win.waitForTimeout(3000);
      if (await win.getByTestId('entry-tab-signup').count()) return 'already signed out';
      await win.getByRole('button', { name: /Account menu/i }).click();
      await win.getByRole('menuitem', { name: 'Sign out' }).click();
      await win.getByTestId('entry-tab-signup').waitFor({ timeout: 20000 });
      return 'signed out';
    });
    await step('open sign-up', async () => {
      await win.getByTestId('entry-tab-signup').click();
      await win.screenshot({ path: path.join(outDir, 'flow-00-entry.png') });
    });
    await step('desktop Google PKCE sign-up via system-browser path', async () => {
      await fetch(`${oidcBaseUrl}/__test/set-oauth-persona`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sub: `auth0|${email}`, email, emailVerified: true, name: 'Packaged Audit Owner', cancel: false })
      });
      // Capture the URL main would open in the user's browser, then follow it as the browser would.
      await app.evaluate(({ shell }) => {
        globalThis.__authUrls = [];
        shell.openExternal = async (url) => { globalThis.__authUrls.push(url); };
      });
      await win.getByTestId('auth-provider-google').click();
      let authUrl;
      for (let i = 0; i < 40 && !authUrl; i++) {
        await win.waitForTimeout(250);
        authUrl = await app.evaluate(() => globalThis.__authUrls[0]);
      }
      if (!authUrl) throw new Error('main never requested the system browser');
      globalThis.__mainLog.push('AUTHURL ' + authUrl.replace(/code_challenge=[^&]+/, 'code_challenge=…'));
      const r1 = await fetch(authUrl, { redirect: 'manual' });
      const callback = r1.headers.get('location');
      if (!callback || !/^http:\/\/127\.0\.0\.1:\d+\//.test(callback)) throw new Error('unexpected redirect ' + callback);
      const r2 = await fetch(callback);
      globalThis.__mainLog.push('CALLBACK ' + r2.status + ' ' + (await r2.text()).slice(0, 200));
      await win.getByRole('heading', { name: 'Get started' }).waitFor({ timeout: 30000 });
      return { authorizeHost: new URL(authUrl).host, callbackHost: new URL(callback).host };
    });
    await step('create organisation', async () => {
      await win.getByLabel(/Organisation name/i).fill('Packaged Audit Studio');
      await win.getByTestId('create-org-submit').click();
      await win.getByTestId('global-org-identity').waitFor({ timeout: 20000 });
      await win.screenshot({ path: path.join(outDir, 'flow-01-home.png') });
      return await win.getByTestId('global-org-identity').innerText();
    });
    await step('new project + Work Space', async () => {
      await win.getByTestId('home-dest-projects').click();
      await win.getByTestId('new-project-button').click();
      await win.getByLabel('Project name').fill('Packaged Riverside House');
      await win.getByRole('button', { name: 'Create Project' }).click();
      await win.getByRole('heading', { name: 'Packaged Riverside House' }).waitFor({ timeout: 20000 });
      await win.screenshot({ path: path.join(outDir, 'flow-02-workspace.png') });
      return (await win.locator('main').innerText()).replace(/\s+/g, ' ').slice(0, 200);
    });
    await step('create task', async () => {
      await win.getByRole('button', { name: 'Project Tasks', exact: true }).click();
      await win.getByRole('button', { name: '+ New Task' }).first().click();
      const title = win.getByLabel(/Title/i).first();
      await title.fill('Issue planning drawings');
      await title.press('Enter');
      await win.getByText('Issue planning drawings').first().waitFor({ timeout: 15000 });
      await win.screenshot({ path: path.join(outDir, 'flow-03-task.png') });
    });
    await step('dashboard renders (fixed view)', async () => {
      await win.getByTestId('project-dashboard-button').click();
      await win.getByRole('heading', { name: 'Up Next' }).waitFor({ timeout: 20000 });
      await win.waitForTimeout(1000);
      await win.screenshot({ path: path.join(outDir, 'flow-04-dashboard.png') });
      return (await win.locator('main').innerText()).replace(/\s+/g, ' ').slice(0, 300);
    });
    await step('pinned + billing load via desktop proxy', async () => {
      await win.getByTestId('project-dashboard-close').click().catch(() => undefined);
      const statuses = [];
      win.on('response', (r) => { const u = new URL(r.url()); if (/\/v1\/(my-work|billing)/.test(u.pathname)) statuses.push(`${u.pathname} ${r.status()}`); });
      await win.getByRole('button', { name: 'My Work', exact: true }).click();
      await win.getByRole('button', { name: 'Pinned', exact: true }).click();
      await win.waitForTimeout(1500);
      await win.getByRole('button', { name: 'Home', exact: true }).click();
      await win.getByTestId('home-dest-org_settings').click().catch(async () => { await win.getByRole('button', { name: 'Organisation Settings' }).click(); });
      await win.getByRole('tab', { name: 'Subscription & Billing' }).click();
      await win.waitForTimeout(2000);
      await win.screenshot({ path: path.join(outDir, 'flow-06-billing.png') });
      if (statuses.some((x) => / 404$/.test(x))) throw new Error(statuses.join(', '));
      return statuses;
    });
  } finally {
    await app.close();
  }

  await step('relaunch keeps session + data', async () => {
    app = await launch();
    win = await app.firstWindow();
    await win.waitForTimeout(4000);
    const text = (await win.locator('body').innerText()).replace(/\s+/g, ' ');
    await win.screenshot({ path: path.join(outDir, 'flow-05-relaunch.png') });
    const signedIn = text.includes('Packaged Audit Studio');
    let projectVisible = false;
    if (signedIn) {
      await win.getByTestId('home-dest-projects').click();
      projectVisible = await win.getByText('Packaged Riverside House').first().waitFor({ timeout: 15000 }).then(() => true, () => false);
      if (projectVisible) {
        await win.getByText('Packaged Riverside House').first().click();
        await win.getByRole('button', { name: 'Project Tasks', exact: true }).click();
      }
    }
    const taskVisible = projectVisible && (await win.getByText('Issue planning drawings').first().waitFor({ timeout: 15000 }).then(() => true, () => false));
    await win.screenshot({ path: path.join(outDir, 'flow-07-relaunch-task.png') });
    await app.close();
    if (!signedIn || !projectVisible || !taskVisible) throw new Error(`signedIn=${signedIn} project=${projectVisible} task=${taskVisible} :: ${text.slice(0, 200)}`);
    return { signedIn, projectVisible, taskVisible };
  });
})()
  .catch(() => undefined)
  .finally(() => {
    fs.writeFileSync(path.join(outDir, 'flow-result.json'), JSON.stringify({ steps }, null, 2));
    console.log(JSON.stringify({ steps }, null, 2));
  });
