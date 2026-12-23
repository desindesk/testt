// Opens the packaged Windows app with its own data folder, signs in and captures pages. usage: node desktop.mjs <empty data dir>
import fs from 'node:fs'; import path from 'node:path'; import { _electron } from 'playwright'; import { P, ROOT } from './lib.mjs';
const PW = /DEFAULT_PASSWORD = '([^']+)'/.exec(fs.readFileSync('apps/desktop/demo-server/studio-populate-seed.ts', 'utf8'))[1]; const out = path.join(ROOT, '19-LIVE-SCREENSHOTS/after-desktop-windows'); fs.mkdirSync(out, { recursive: true });
const t0 = Date.now(); const app = await _electron.launch({ executablePath: path.resolve('apps/desktop/release-populate/win-unpacked/creative os populate.exe'), args: [`--user-data-dir=${process.argv[2]}`], timeout: 60000 });
// The loading window closes first; the product opens in the second one.
let p; for (let i = 0; i < 240 && !p; i++) { p = app.windows().find((w) => !w.url().startsWith('data:') && w.url() !== 'about:blank' && w.url() !== ''); if (!p) await new Promise((r) => setTimeout(r, 250)); }
if (!p) { console.log('No main window'); await app.close(); process.exit(1); } console.log('window', p.url().slice(0, 60)); p.setDefaultTimeout(60000); console.log('user data', await app.evaluate(({ app: a }) => a.getPath('userData')), 'packaged', await app.evaluate(({ app: a }) => a.isPackaged));
let n = 0; const shot = async (x) => { await p.waitForTimeout(700); await p.screenshot({ path: path.join(out, `${String(++n).padStart(2, '0')}-${x}.png`) }); console.log('shot', x); };
try {
  await p.getByLabel(/^Email/i).first().or(p.getByTestId('home-dest-projects')).first().waitFor(); console.log('ready ms', Date.now() - t0); await shot('start');
  if (await p.getByLabel(/^Email/i).first().isVisible()) { await p.getByLabel(/^Email/i).first().fill(P.lead); await p.locator('input[type=password]').first().fill(PW); await p.getByTestId('auth-email-submit').click(); }
  const terms = p.getByTestId('terms-acceptance-checkbox'); await terms.or(p.getByTestId('home-dest-projects')).first().waitFor();
  if (await terms.isVisible()) { await shot('terms'); await terms.check(); await p.getByTestId('terms-accept-btn').click(); }
  await p.getByTestId('home-dest-projects').waitFor(); await shot('home'); await p.getByTestId('home-dest-projects').click(); await p.locator('[data-testid^=project-row-]').first().waitFor(); await shot('projects'); await p.locator('[data-testid^=project-row-]').first().click(); await p.getByTestId('project-dashboard-button').waitFor(); await p.waitForTimeout(3000); await shot('work-space'); console.log('error shown', await p.getByText(/Error invoking|No Project access/).count(), 'notes', await p.evaluate(async () => (await window.creativeWorkDesktop.listLocalRecords()).length));
  await p.getByTestId('sidebar-tasks').click(); await shot('tasks'); console.log('node in page', await p.evaluate(() => typeof window.require), await p.evaluate(() => typeof window.process));
} catch (e) { console.log('FAILED', String(e).slice(0, 300)); await shot('zz-failed').catch(() => {}); }
await app.close();
