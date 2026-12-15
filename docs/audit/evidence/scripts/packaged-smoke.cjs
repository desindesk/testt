// Packaged Windows app smoke test via Playwright's Electron automation. Usage: node packaged-smoke.cjs <exe> <apiBaseUrl> <outDir> <label>
const { _electron } = require(require.resolve('@playwright/test', { paths: [process.cwd()] }));
const fs = require('node:fs');
const path = require('node:path');

(async () => {
  const [exe, apiBaseUrl, outDir, label] = process.argv.slice(2);
  fs.mkdirSync(outDir, { recursive: true });
  const t0 = Date.now();
  const app = await _electron.launch({ executablePath: exe, env: { ...process.env, CWOS_API_BASE_URL: apiBaseUrl }, timeout: 60000 });
  const logs = [];
  app.process().stdout?.on('data', (d) => logs.push('[main] ' + d.toString().trim()));
  app.process().stderr?.on('data', (d) => logs.push('[main-err] ' + d.toString().trim()));
  const win = await app.firstWindow();
  win.on('console', (m) => logs.push(`[renderer ${m.type()}] ${m.text()}`));
  win.on('pageerror', (e) => logs.push(`[pageerror] ${e.message}`));
  await win.waitForLoadState('domcontentloaded');
  await win.waitForSelector('body *', { timeout: 30000 });
  await win.waitForTimeout(2500);
  const firstPaintMs = Date.now() - t0;
  const info = await win.evaluate(() => ({
    url: location.href,
    title: document.title,
    bridge: typeof window.creativeWorkDesktop,
    bridgeKeys: window.creativeWorkDesktop ? Object.keys(window.creativeWorkDesktop).sort() : [],
    nodeRequire: typeof window.require,
    processGlobal: typeof window.process,
    text: document.body.innerText.replace(/\s+/g, ' ').slice(0, 400)
  }));
  const main = await app.evaluate(({ app: a, BrowserWindow }) => {
    const w = BrowserWindow.getAllWindows()[0];
    const wp = w.webContents.getLastWebPreferences();
    return {
      isPackaged: a.isPackaged,
      version: a.getVersion(),
      name: a.getName(),
      userData: a.getPath('userData'),
      webPreferences: { nodeIntegration: wp.nodeIntegration, contextIsolation: wp.contextIsolation, sandbox: wp.sandbox, webSecurity: wp.webSecurity },
      bounds: w.getBounds()
    };
  });
  // Navigation hardening: renderer must not be able to navigate the main window to an arbitrary origin.
  const before = win.url();
  await win.evaluate(() => { location.href = 'https://example.com/'; }).catch(() => undefined);
  await win.waitForTimeout(1500);
  const afterNav = win.url();
  await win.screenshot({ path: path.join(outDir, `${label}-window.png`) });
  const userDataFiles = fs.existsSync(main.userData) ? fs.readdirSync(main.userData) : [];
  await app.close();
  const result = { label, firstPaintMs, info, main, navigationBlocked: afterNav === before, afterNav, userDataFiles, logs: logs.slice(0, 40) };
  fs.writeFileSync(path.join(outDir, `${label}-result.json`), JSON.stringify(result, null, 2));
  console.log(JSON.stringify(result, null, 2));
})().catch((e) => {
  console.error('SMOKE FAILED', e);
  process.exit(1);
});
