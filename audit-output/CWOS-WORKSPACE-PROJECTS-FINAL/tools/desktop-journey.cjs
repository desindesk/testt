// Runs the packaged Local Demo files in the real Electron runtime, against real folders on disk.
//   node scripts: `npm run build && npm run package:desktop -- --edition=local-demo`, then
//   xvfb-run -a node audit-output/CWOS-WORKSPACE-PROJECTS-FINAL/tools/desktop-journey.cjs
const { _electron, chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const root = path.resolve(__dirname, '../../..');
const out = path.join(root, 'audit-output/CWOS-WORKSPACE-PROJECTS-FINAL/19-ELECTRON');
const local = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'cwos-desktop-')));
/** SHARE=1 on Windows reaches the same folders over the network, through the share every Windows computer has of its drive. */
const work = process.env.SHARE ? '\\\\localhost\\' + local[0] + '$' + local.slice(2) : local;
const studio = path.join(work, 'Studio');
fs.mkdirSync(studio);
fs.mkdirSync(out, { recursive: true });
const app = path.join(root, 'apps/desktop/.package/app');
// The installer puts the web files beside the app. Unpacked, a link does the same.
const web = path.join(root, 'apps/desktop/.package/web');
if (!fs.existsSync(web)) fs.symlinkSync(path.join(root, 'apps/web'), web, 'junction');
const args = [app, `--user-data-dir=${path.join(local, 'data')}`, '--no-sandbox'];
const env = { ...process.env, CWOS_ALLOW_TEST_KEYRING: 'true', NODE_ENV: 'test' };
const steps = [];
/** How many files the large folder gets. The app reads at most 10,000 from one folder. */
const COUNT = Number(process.env.FILES ?? 700);
/** ONLY="Project Library|A Note" runs those steps and the three that prepare them. The full run is the evidence. */
const only = process.env.ONLY && new RegExp(`Sign up|New Project makes|Files already|${process.env.ONLY}`);
const step = async (name, run) => { if (only && !only.test(name)) return; try { await run(); steps.push(`PASS  ${name}`); } catch (e) { steps.push(`FAIL  ${name}: ${String(e.message).split('\n')[0]}`); throw e; } };

(async () => {
  const electron = await _electron.launch({ args, env, executablePath: require('electron') });
  let page, browser;
  try {
    // Playwright loads the app through its own loader, so the app does not see itself as the main module and waits. Start it as Electron does.
    // A Linux container has no system keyring, so only there the keyring is replaced. Windows and macOS use their own.
    await electron.evaluate(({ app: a, safeStorage }) => {
      if (process.platform === 'linux') Object.assign(safeStorage, {
        isAsyncEncryptionAvailable: async () => true, isEncryptionAvailable: () => true,
        encryptString: (text) => Buffer.from(`test:${text}`), decryptString: (data) => data.toString().slice(5)
      });
      const Module = process.getBuiltinModule('module');
      const main = process.getBuiltinModule('path').join(a.getAppPath(), 'dist', 'main', 'index.js');
      delete Module._cache[main];
      Module._load(main, null, true);
    });
    for (const until = Date.now() + 60_000; !page && Date.now() < until;) {
      page = electron.windows().find((w) => w.url().startsWith('http://127.0.0.1'));
      if (!page) await new Promise((r) => setTimeout(r, 300));
    }
    page.setDefaultTimeout(process.env.CI ? 45_000 : 15_000);
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.setViewportSize({ width: 1440, height: 900 }).catch(() => undefined);
    const shot = async (name) => { await page.waitForTimeout(450); return page.screenshot({ path: path.join(out, `${name}.png`) }); };
    await electron.evaluate(({ dialog }, folder) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [folder] }); }, studio);

    await step('Sign up, verify and make an Organisation', async () => {
      await page.getByTestId('entry-tab-signup').click();
      await page.getByLabel('Full name').fill('Asha Rao');
      await page.getByLabel(/email/i).first().fill('asha@studio.test');
      await page.locator('input[type="password"]').first().fill('Courtyard-House-42');
      await page.getByTestId('auth-email-submit').click();
      await page.getByRole('button', { name: 'Continue', exact: true }).click();
      const org = page.getByLabel(/Organisation|Studio/i).first();
      await org.fill('Studio Meridian');
      await page.getByRole('button', { name: /Create/ }).last().click();
      await page.getByTestId('home-workspace').waitFor({ timeout: 30_000 });
      await shot('01-home');
    });
    const project = path.join(studio, 'Courtyard House');
    const part = (name) => page.getByTestId('mywork-switch').getByText(name, { exact: true }).click();
    const toProjects = () => part('Projects');
    const toOthers = async () => { await page.getByTestId('sidebar-my_work').click(); await part('Others'); await page.getByRole('heading', { level: 1, name: 'Others' }).waitFor(); };
    const pick = (kind, paths) => electron.evaluate(({ dialog }, files) => { dialog.showOpenDialog = async () => ({ canceled: !files.length, filePaths: files }); }, paths);
    await step('New Project makes a real folder on Local Disk (UX-101, UX-102)', async () => {
      await page.getByTestId('home-dest-my_work').click();
      await page.getByRole('heading', { level: 1, name: 'My Work' }).waitFor();
      await shot('01-my-work-empty');
      await toProjects();
      await page.getByTestId('new-project-button').click();
      const dialog = page.getByRole('dialog', { name: 'New Project' });
      await dialog.getByLabel(/Project name/).fill('Courtyard House');
      await dialog.getByTestId('new-project-choose-folder').click();
      await dialog.getByTestId('new-project-destination').waitFor();
      await shot('02-new-project');
      await dialog.getByRole('button', { name: 'Create Project' }).click();
      await dialog.waitFor({ state: 'hidden' });
      assert.ok(fs.statSync(project).isDirectory());
    });
    await step('Files already in the folder show in Project Work Space', async () => {
      for (const dir of ['01 Brief', '04 Design Development/Sketches']) fs.mkdirSync(path.join(project, dir), { recursive: true });
      for (const file of ['01 Brief/Brief.pdf', '01 Brief/A-101.dwg', '01 Brief/A-102.dwg']) fs.writeFileSync(path.join(project, file), `content of ${file}`);
      await page.reload();
      if (!(await page.getByTestId('ws-view').isVisible().catch(() => false))) {
        const row = page.locator('[data-testid^="project-row-"]').first();
        if (await row.isVisible().catch(() => false)) await row.locator('[data-testid^="project-name-"]').click();
      }
      await page.getByText('A-101.dwg').first().waitFor({ timeout: 30_000 });
      await shot('03-work-space');
    });
    const row = (name) => page.locator('[data-row]').filter({ hasText: name }).first();
    const spot = { position: { x: 120, y: 12 } };
    await step('Move two files with the folder tree, with the button naming the folder (UX-103, UX-108)', async () => {
      await row('A-101.dwg').click(spot);
      await row('A-102.dwg').click({ ...spot, modifiers: ['Control'] });
      await shot('04-selection-bar');
      await page.getByTestId('selection-bar').getByRole('button', { name: 'Move', exact: true }).click();
      const dialog = page.getByRole('dialog', { name: 'Move 2 files' });
      await dialog.getByText('04 Design Development').click();
      await dialog.getByRole('button', { name: 'Move to 04 Design Development' }).waitFor();
      await shot('05-move-to-folder');
      await dialog.getByRole('button', { name: 'Move to 04 Design Development' }).click();
      await dialog.waitFor({ state: 'hidden', timeout: 30_000 });
      assert.deepEqual(fs.readdirSync(path.join(project, '04 Design Development')).sort(), ['A-101.dwg', 'A-102.dwg', 'Sketches']);
      assert.deepEqual(fs.readdirSync(path.join(project, '01 Brief')), ['Brief.pdf']);
      assert.equal(fs.readFileSync(path.join(project, '04 Design Development/A-101.dwg'), 'utf8'), 'content of 01 Brief/A-101.dwg');
      await shot('06-moved');
      // Undo moves the real files back, and moving them again works as before.
      await page.getByRole('button', { name: 'Undo' }).click();
      await page.getByText('2 files moved back').waitFor({ timeout: 30_000 });
      assert.deepEqual(fs.readdirSync(path.join(project, '01 Brief')).sort(), ['A-101.dwg', 'A-102.dwg', 'Brief.pdf']);
      assert.deepEqual(fs.readdirSync(path.join(project, '04 Design Development')), ['Sketches']);
      await row('A-101.dwg').click(spot);
      await row('A-102.dwg').click({ ...spot, modifiers: ['Control'] });
      await page.getByTestId('selection-bar').getByRole('button', { name: 'Move', exact: true }).click();
      await dialog.getByText('04 Design Development').click();
      await dialog.getByRole('button', { name: 'Move to 04 Design Development' }).click();
      await dialog.waitFor({ state: 'hidden', timeout: 30_000 });
    });
    await step('Copy keeps both, New Folder inside the dialog, and Rename change the real files', async () => {
      await row('Brief.pdf').click({ ...spot, button: 'right' });
      await page.getByRole('menuitem', { name: 'More…' }).click();
      await page.getByRole('menuitem', { name: 'Copy to…' }).click();
      const dialog = page.getByRole('dialog', { name: 'Copy “Brief.pdf”' });
      await dialog.getByText('04 Design Development').click();
      await shot('05b-copy-to-folder');
      await dialog.getByRole('button', { name: 'New Folder in 04 Design Development' }).click();
      await dialog.getByRole('textbox', { name: 'New folder name' }).fill('Issued');
      await dialog.getByRole('button', { name: 'Create', exact: true }).click();
      await dialog.getByRole('button', { name: 'Copy to Issued' }).click();
      await dialog.waitFor({ state: 'hidden', timeout: 30_000 });
      assert.ok(fs.existsSync(path.join(project, '04 Design Development/Issued/Brief.pdf')));
      assert.ok(fs.existsSync(path.join(project, '01 Brief/Brief.pdf')));
      await row('A-101.dwg').click(spot);
      await page.keyboard.press('F2');
      const rename = page.getByLabel('New name');
      await rename.fill('A-101 Ground floor.dwg');
      await rename.press('Enter');
      await rename.waitFor({ state: 'detached', timeout: 30_000 });
      assert.ok(fs.existsSync(path.join(project, '04 Design Development/A-101 Ground floor.dwg')));
    });
    await step('Hide leaves the real file, and Undo shows it again (UX-109)', async () => {
      await row('A-102.dwg').click({ ...spot, button: 'right' });
      await page.getByRole('menuitem', { name: 'More…' }).click();
      await page.getByRole('menuitem', { name: 'Hide for everyone' }).click();
      await page.getByTestId('toast').getByText('A-102.dwg is hidden').waitFor();
      assert.ok(fs.existsSync(path.join(project, '04 Design Development/A-102.dwg')));
      await shot('07-hidden-with-undo');
      await page.getByTestId('toast').getByRole('button', { name: 'Undo' }).click();
      await row('A-102.dwg').waitFor();
    });
    await step('Delete from Storage asks first, and Cancel changes nothing (UX-152)', async () => {
      await row('A-102.dwg').click({ ...spot, button: 'right' });
      await page.getByRole('menuitem', { name: 'More…' }).click();
      await page.getByRole('menuitem', { name: 'Delete from Storage…' }).click();
      const dialog = page.getByRole('alertdialog').or(page.getByRole('dialog')).filter({ hasText: 'from Storage?' });
      await shot('08-delete-asks');
      await dialog.getByRole('button', { name: 'Cancel' }).click();
      assert.ok(fs.existsSync(path.join(project, '04 Design Development/A-102.dwg')));
    });
    const view = async (id) => { await page.getByTestId('ws-view').click(); await page.getByTestId(`view-${id}`).check(); await page.keyboard.press('Escape'); };
    await step('Gallery shows one real folder at a time, and Back returns to the same place', async () => {
      await view('tiles');
      await row('04 Design Development').dblclick();
      await row('A-101 Ground floor.dwg').waitFor();
      assert.equal(await page.getByText('Brief.pdf').count(), 0);
      await shot('09-tiles-folder');
      await row('Issued').dblclick();
      await row('Brief.pdf').waitFor();
      await page.keyboard.press('Alt+ArrowLeft');
      await row('A-101 Ground floor.dwg').waitFor();
      await page.keyboard.press('Alt+ArrowUp');
      await row('01 Brief').waitFor();
      await page.keyboard.press('Alt+ArrowLeft');
      await row('A-101 Ground floor.dwg').waitFor();
    });
    await step('Cut in one folder and paste in another moves the real file', async () => {
      await row('A-102.dwg').locator('strong').click();
      await page.keyboard.press('Control+x');
      await row('Issued').dblclick();
      await row('Brief.pdf').locator('strong').click();
      await page.keyboard.press('Control+v');
      await row('A-102.dwg').waitFor();
      assert.ok(fs.existsSync(path.join(project, '04 Design Development/Issued/A-102.dwg')));
      assert.ok(!fs.existsSync(path.join(project, '04 Design Development/A-102.dwg')));
      // Ctrl+Z takes it back, as in the file manager.
      await page.getByText('“A-102.dwg” moved to Issued').waitFor();
      await page.keyboard.press('Control+z');
      await page.getByText('“A-102.dwg” moved back').waitFor({ timeout: 30_000 });
      assert.ok(fs.existsSync(path.join(project, '04 Design Development/A-102.dwg')));
      assert.ok(!fs.existsSync(path.join(project, '04 Design Development/Issued/A-102.dwg')));
    });
    await step(`A folder with ${COUNT} files shows all of them`, async () => {
      fs.mkdirSync(path.join(project, '09 Photos'));
      for (let n = 1; n <= COUNT; n += 1) fs.writeFileSync(path.join(project, '09 Photos', `Photo ${n}.jpg`), 'x');
      await view('details');
      const began = Date.now();
      await page.reload();
      const list = page.locator('.cw-ws-list, .cw-tiles');
      await list.waitFor();
      for (const until = Date.now() + 90_000; Date.now() < until && !(await page.getByText(`${COUNT} files`).count());) {
        if (await page.getByTestId('page-up').count()) await page.getByTestId('page-up').click();
        await page.waitForTimeout(500);
      }
      steps.push(`      read from the disk and shown after ${Date.now() - began} ms`);
      const into = Date.now();
      await row('09 Photos').dblclick();
      await page.getByTestId('ws-column-header').waitFor();
      await row('Photo 1.jpg').waitFor();
      steps.push(`      folder opened after ${Date.now() - into} ms, ${await page.locator('[data-row]').count()} rows drawn`);
      assert.equal(await page.locator('.cw-ws-list').getAttribute('aria-rowcount'), String(COUNT + 1));
      await row('Photo 1.jpg').click(spot);
      await page.keyboard.press('End');
      await row(`Photo ${COUNT}.jpg`).waitFor();
      await shot('10-many-files');
    });
    await step('Storage that goes away is named, and the list stays', async () => {
      fs.renameSync(project, `${project} away`);
      await page.evaluate(() => window.dispatchEvent(new Event('focus')));
      await page.getByTestId('ws-storage-warning').waitFor();
      assert.ok(await page.locator('[data-row]').count() > 0);
      await shot('11-storage-away');
      fs.renameSync(`${project} away`, project);
      await page.evaluate(() => window.dispatchEvent(new Event('focus')));
      await page.getByTestId('ws-storage-warning').waitFor({ state: 'detached' });
    });
    await step('A link from a browser moves the open app to that page (UX-111)', async () => {
      await electron.evaluate(({ app: a }) => { a.emit('second-instance', {}, ['app.exe', 'creativeworkos://open/my-work/tasks'], ''); });
      await page.getByRole('heading', { name: 'Tasks', exact: true }).waitFor();
      await electron.evaluate(({ app: a }) => { a.emit('second-instance', {}, ['app.exe', 'creativeworkos://open/my-work/tasks?x=javascript'], ''); });
    });
    await step('Connections lists Local Disk as built in (UX-101)', async () => {
      await page.getByTestId('global-org-identity').click();
      await page.getByTestId('home-dest-org_settings').click();
      await page.getByTestId('settings-org-connections').click();
      await page.getByText('Local Disk').first().waitFor();
      await shot('12-connections');
    });
    const mine = path.join(work, 'References');
    const tree = () => fs.readdirSync(mine, { recursive: true }).map(String).sort();
    let before = [];
    await step('Others: files and a folder from Local Disk, without a Project, copy or scan of the disk', async () => {
      for (const dir of ['Stone', 'Details']) fs.mkdirSync(path.join(mine, dir), { recursive: true });
      fs.writeFileSync(path.join(mine, 'Stone/Granite.txt'), 'Dark granite, sawn face');
      fs.writeFileSync(path.join(mine, 'Details/Sill.dwg'), 'sill');
      fs.writeFileSync(path.join(work, 'Loose notes.txt'), 'loose');
      fs.writeFileSync(path.join(work, 'Never chosen.txt'), 'private');
      before = tree();
      await page.getByTestId('global-org-identity').click();
      await page.getByTestId('home-dest-my_work').click();
      await toOthers();
      await shot('20-workspace-empty');
      await page.getByTestId('ws-add').click();
      await shot('21-add-menu');
      await pick('folder', [mine]);
      await page.getByRole('menuitem', { name: /^Add Folder/ }).click();
      await row('Granite.txt').waitFor();
      await page.getByTestId('toast').getByText('Nothing was copied or moved').waitFor();
      await shot('22-folder-connected');
      await page.getByTestId('ws-add').click();
      await pick('files', [path.join(work, 'Loose notes.txt')]);
      await page.getByRole('menuitem', { name: 'Add Files…' }).click();
      await row('Loose notes.txt').waitFor();
      await shot('23-files-added');
      assert.equal(await page.getByText('Never chosen.txt').count(), 0);
      assert.deepEqual(tree(), before);
    });
    await step('A whole drive or the home folder is refused, with a reason', async () => {
      await pick('folder', [path.parse(work).root]);
      await page.getByTestId('ws-add').click();
      await page.getByRole('menuitem', { name: /^Add Folder/ }).click();
      await page.getByText('not a whole drive').first().waitFor();
      await shot('24-whole-drive-refused');
      await page.getByRole('button', { name: 'Dismiss' }).first().click();
    });
    await step('New Folder makes the real folder, marks it, and refuses a name that is taken (Ctrl+Shift+N)', async () => {
      await row('Stone').dblclick();
      await page.getByTestId('page-up').waitFor();
      await page.keyboard.press('Control+Shift+N');
      const name = page.getByLabel('Folder name');
      assert.equal(await name.inputValue(), 'New Folder');
      await name.fill('Samples');
      await shot('25-new-folder');
      await name.press('Enter');
      await name.waitFor({ state: 'detached', timeout: 30_000 });
      assert.ok(fs.statSync(path.join(mine, 'Stone/Samples')).isDirectory());
      await page.waitForFunction(() => document.activeElement?.matches('[data-row]') && document.activeElement.textContent.includes('Samples'));
      await shot('26-new-folder-marked');
      await page.getByTestId('ws-new-folder-btn').click();
      await name.fill('samples');
      await name.press('Enter');
      await page.getByText(/“samples” is already used here/).waitFor();
      await name.press('Escape');
      await name.waitFor({ state: 'detached' });
      before = tree();
    });
    await step('Preview reads a text file on this computer', async () => {
      await row('Granite.txt').click(spot);
      await page.keyboard.press('Space');
      await page.getByTestId('file-preview').getByText('Dark granite, sawn face').waitFor();
      await shot('27-preview');
      await page.keyboard.press('Escape');
      await page.getByTestId('page-up').click();
    });
    await step('Add to Projects shows the same real folder in the Project, and nothing is copied', async () => {
      await row('Stone').click({ ...spot, button: 'right' });
      await shot('28-folder-menu');
      await page.getByRole('menuitem', { name: 'Add to Projects…' }).click();
      await page.getByRole('checkbox', { name: /Courtyard House/ }).check();
      await shot('29-add-to-projects');
      await page.getByTestId('add-to-project-confirm').click();
      await page.getByTestId('toast').getByText('Folder added to Courtyard House.').waitFor();
      await page.getByTestId('toast').getByRole('button', { name: 'Open Project' }).click();
      await row('Granite.txt').waitFor();
      await row('Samples').waitFor();
      await shot('30-in-the-project');
      assert.deepEqual(tree(), before);
      assert.ok(!fs.existsSync(path.join(project, 'Stone')));
    });
    await step('Adding it again changes nothing', async () => {
      await page.getByTestId('page-back').click();
      await row('Stone').click({ ...spot, button: 'right' });
      await page.getByRole('menuitem', { name: 'Add to Projects…' }).click();
      await page.getByRole('checkbox', { name: /Courtyard House/ }).check();
      await page.getByTestId('add-to-project-confirm').click();
      await page.getByTestId('toast').getByText('Already added to this Project.').waitFor();
      await shot('31-already-there');
    });
    await step('Undo takes the entry away and leaves the original file', async () => {
      await row('Sill.dwg').click({ ...spot, button: 'right' });
      await page.getByRole('menuitem', { name: 'Add to Projects…' }).click();
      await page.getByRole('checkbox', { name: /Courtyard House/ }).check();
      await page.getByTestId('add-to-project-confirm').click();
      await page.getByTestId('toast').getByText('File added to Courtyard House.').waitFor();
      await page.getByTestId('toast').getByRole('button', { name: 'Undo' }).click();
      await page.getByTestId('toast').getByText('Taken back').waitFor();
      assert.equal(fs.readFileSync(path.join(mine, 'Details/Sill.dwg'), 'utf8'), 'sill');
    });
    await step('A real copy is a separate choice and goes to a real Project folder', async () => {
      await row('Sill.dwg').click({ ...spot, button: 'right' });
      await page.getByRole('menuitem', { name: 'Add to Projects…' }).click();
      const dialog = page.getByRole('dialog', { name: /to Projects$/ });
      await dialog.getByRole('checkbox', { name: /Courtyard House/ }).check();
      await dialog.getByRole('radio', { name: /real copy/ }).check();
      await dialog.getByRole('tree').getByText('01 Brief', { exact: true }).click();
      await shot('32-real-copy');
      await dialog.getByRole('button', { name: 'Copy to Project' }).click();
      await dialog.waitFor({ state: 'hidden', timeout: 30_000 });
      assert.equal(fs.readFileSync(path.join(project, '01 Brief/Sill.dwg'), 'utf8'), 'sill');
      assert.ok(fs.existsSync(path.join(mine, 'Details/Sill.dwg')));
      // A whole folder goes the same way.
      await page.keyboard.press('Alt+ArrowUp');
      await row('Details').click({ ...spot, button: 'right' });
      await page.getByRole('menuitem', { name: 'Add to Projects…' }).click();
      await dialog.getByRole('checkbox', { name: /Courtyard House/ }).check();
      await dialog.getByRole('radio', { name: /real copy/ }).check();
      await dialog.getByRole('tree').getByText('01 Brief', { exact: true }).click();
      await dialog.getByRole('button', { name: 'Copy to Project' }).click();
      await dialog.waitFor({ state: 'hidden', timeout: 30_000 });
      assert.equal(fs.readFileSync(path.join(project, '01 Brief/Details/Sill.dwg'), 'utf8'), 'sill');
    });
    await step('Pin a real file, find it after a restart of the page, and open its place', async () => {
      await row('Stone').click({ ...spot, button: 'right' });
      await page.getByRole('menuitem', { name: 'Pin', exact: true }).click();
      await page.getByTestId('sidebar-pin-section').getByText('Stone').waitFor();
      await page.reload();
      await page.getByTestId('sidebar-pin-section').getByRole('button', { name: 'Stone', exact: true }).click();
      await page.getByTestId('page-nav').getByText('Stone').waitFor();
      await row('Granite.txt').waitFor();
      await shot('33-pin-opens-folder');
    });
    // The Local Demo serves the same pages to a browser. It has no desktop app beside it, so it shows only what the server knows.
    browser = await chromium.launch({ executablePath: process.env.CHROMIUM ?? (fs.existsSync('/opt/pw-browsers/chromium') ? '/opt/pw-browsers/chromium' : undefined) });
    const web2 = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    web2.setDefaultTimeout(15_000);
    const title = await electron.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().map((w) => w.getTitle()).join(' '));
    const site = /(https?:\/\/[^\s)]+|localhost:\d+|127\.0\.0\.1:\d+)/.exec(title)?.[0].replace(/^(?!http)/, 'http://');
    assert.ok(site, `No address for a browser in "${title}"`);
    const inBrowser = (name) => web2.locator('[data-testid^="ws-file-row-"], [data-testid^="ws-folder-row-"]').filter({ hasText: name }).first();
    const openWorkspace = async () => { await web2.goto(new URL('/workspace/others', site).href); await web2.getByRole('heading', { level: 1, name: 'Others' }).waitFor(); };
    /** The app sends a change after a moment, so the browser page is opened again until it is there. */
    const until = async (check) => { for (let i = 0; ; i++) { await openWorkspace(); await web2.waitForTimeout(700); if (await check()) return; assert.ok(i < 10, 'The browser never showed it'); } };
    await step('A browser shows the files inside the added folder, by name', async () => {
      await web2.goto(new URL('/', site).href);
      await web2.getByLabel(/email/i).first().fill('asha@studio.test');
      await web2.locator('input[type="password"]').first().fill('Courtyard-House-42');
      await web2.getByRole('button', { name: /^(Sign in|Log in|Continue)$/i }).last().click();
      await web2.getByTestId('home-workspace').waitFor().catch(async (e) => { await web2.screenshot({ path: path.join(work, 'browser.png') }); console.log('Picture:', path.join(work, 'browser.png')); throw e; });
      await until(() => inBrowser('Granite.txt').isVisible());
      await inBrowser('Sill.dwg').waitFor();
      await inBrowser('Loose notes.txt').waitFor();
      await web2.screenshot({ path: path.join(out, '36-browser-shows-folder.png') });
      await web2.goto(new URL('/projects', site).href);
      await web2.locator('[data-testid^="project-name-"]').filter({ hasText: 'Courtyard House' }).click();
      // Only the rows on screen are in the page, and this Project has hundreds.
      await web2.getByTestId('ws-search').fill('granite');
      await inBrowser('Granite.txt').waitFor();
      await web2.screenshot({ path: path.join(out, '37-browser-shows-project.png') });
    });
    await step('Remove from My Work leaves the real file, Undo brings the entry back, and the browser follows', async () => {
      await toOthers();
      await row('Sill.dwg').click({ ...spot, button: 'right' });
      await page.getByRole('menuitem', { name: 'Remove from My Work' }).click();
      await page.getByTestId('toast').getByText('The file stays in your storage.').waitFor();
      await row('Sill.dwg').waitFor({ state: 'detached' });
      await shot('38-removed-with-undo');
      await page.getByTestId('toast').getByRole('button', { name: 'Undo' }).click();
      await page.getByTestId('toast').getByText('Sill.dwg is back').waitFor();
      await row('Sill.dwg').waitFor();
      // Without Undo it stays out, also when the folder is read again.
      await row('Sill.dwg').click({ ...spot, button: 'right' });
      await page.getByRole('menuitem', { name: 'Remove from My Work' }).click();
      await until(async () => !(await inBrowser('Sill.dwg').isVisible()) && inBrowser('Granite.txt').isVisible());
      await page.reload();
      await row('Granite.txt').waitFor();
      assert.equal(await row('Sill.dwg').count(), 0);
      assert.equal(fs.readFileSync(path.join(mine, 'Details/Sill.dwg'), 'utf8'), 'sill');
    });
    await step('A Stage or description written in the browser shows on the desktop, and a new file on disk shows in the browser', async () => {
      await inBrowser('Granite.txt').getByText('Add description').click();
      await web2.keyboard.type('From the browser');
      await web2.keyboard.press('Enter');
      await inBrowser('From the browser').waitFor();
      fs.writeFileSync(path.join(mine, 'Stone/Slate.txt'), 'slate');
      await page.reload();
      await row('Slate.txt').waitFor();
      await row('From the browser').waitFor();
      await until(() => inBrowser('Slate.txt').isVisible());
    });
    // Documents, Project Library and Library: the same real files, each list on its own.
    const papers = path.join(work, 'Papers'), masters = path.join(work, 'Masters');
    fs.mkdirSync(path.join(papers, 'Permits'), { recursive: true });
    fs.writeFileSync(path.join(papers, 'Permits', 'Planning permit.txt'), 'permit');
    fs.mkdirSync(masters);
    fs.writeFileSync(path.join(masters, 'Door detail.txt'), 'door');
    fs.writeFileSync(path.join(masters, 'Oak.png'), Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64'));
    const swatch = path.join(work, 'Oak swatch.txt');
    fs.writeFileSync(swatch, 'oak');
    const url = (place) => new URL(place, page.url()).href;
    const projectUrl = await (async () => { await page.goto(url('/projects')); await page.locator('[data-testid^="project-name-"]').filter({ hasText: 'Courtyard House' }).click(); await page.waitForURL(/projects\/[0-9a-f-]{36}/); return /\/projects\/[0-9a-f-]{36}/.exec(page.url())[0]; })();
    const text = (name) => page.locator('main').getByText(name, { exact: true }).first();
    const unfold = async (name) => { await text(name).waitFor(); const open = page.getByRole('button', { name: new RegExp(`^(Expand|Open) .*${name}`) }).first(); if (await open.count()) await open.click(); };
    await step('Documents: a real folder is added, opened, renamed and copied, and the files on disk follow', async () => {
      await page.goto(url(`${projectUrl}/documents`));
      await page.getByTestId('documents-add-btn').click();
      await pick('folder', [papers]);
      await page.getByRole('menuitem', { name: 'Add Folder' }).click();
      await page.getByTestId('toast').getByText('Nothing was copied or moved').waitFor();
      await text('Papers').waitFor();
      for (const name of ['Papers', 'Permits']) await unfold(name);
      await text('Planning permit.txt').waitFor();
      await shot('40-documents');
      // The search finds a file by its name, and by what is written in it. It is read on this computer.
      fs.writeFileSync(path.join(papers, 'Permits', 'Letter.txt'), 'The authority approves the courtyard wall up to three metres.');
      await page.reload();
      await text('Papers').waitFor();
      if (process.env.SHARE) {
        // What is written in a file on a network folder is not read (AI-DATA-01). Its name still finds it.
        await page.getByTestId('documents-search').fill('three metres');
        await text('Planning permit.txt').waitFor({ state: 'detached' });
        await page.waitForTimeout(3000);
        assert.equal(await text('Letter.txt').count(), 0);
      }
      await page.getByTestId('documents-search').fill(process.env.SHARE ? 'Letter' : 'three metres');
      await text('Letter.txt').waitFor({ timeout: 20_000 });
      assert.equal(await text('Planning permit.txt').count(), 0);
      await shot('40b-documents-search');
      await page.getByTestId('documents-search').fill('');
      for (const name of ['Papers', 'Permits']) if (!(await text('Planning permit.txt').count())) await unfold(name);
      await text('Planning permit.txt').click({ button: 'right' });
      await page.getByRole('menuitem', { name: 'Rename' }).click();
      await page.getByRole('dialog').getByRole('textbox').first().fill('Permit 2027.txt');
      await page.getByRole('dialog').getByRole('button', { name: /^(Rename|Save)/ }).click();
      await text('Permit 2027.txt').waitFor();
      assert.ok(fs.existsSync(path.join(papers, 'Permits', 'Permit 2027.txt')));
      await page.reload();
      await text('Papers').waitFor();
    });
    await step('Project Library: a single file is added, described, taken out and brought back', async () => {
      await page.goto(url(`${projectUrl}/library`));
      await page.getByTestId('library-add-btn').click();
      await pick('files', [swatch]);
      await page.getByRole('menuitem', { name: 'Add Files' }).click();
      await text('Oak swatch.txt').waitFor();
      await text('Oak swatch.txt').click({ button: 'right' });
      await page.getByRole('menuitem', { name: /^Remove/ }).click();
      await text('Oak swatch.txt').waitFor({ state: 'detached' });
      await page.getByTestId('toast').getByRole('button', { name: 'Undo' }).click();
      await text('Oak swatch.txt').waitFor();
      await shot('41-project-library');
      assert.equal(fs.readFileSync(swatch, 'utf8'), 'oak');
    });
    await step('Library: a studio file is copied into a real folder of a Project, and the original stays', async () => {
      await page.goto(url('/library'));
      await page.getByTestId('library-add-btn').click();
      await pick('folder', [masters]);
      await page.getByRole('menuitem', { name: 'Add Folder' }).click();
      await text('Masters').waitFor();
      await unfold('Masters');
      await text('Door detail.txt').click({ button: 'right' });
      await shot('42-library');
      await page.getByRole('menuitem', { name: 'Use in a Project…' }).click();
      const dialog = page.getByRole('dialog', { name: /to a Project$/ });
      await dialog.getByRole('checkbox', { name: /Courtyard House/ }).check();
      assert.ok(await dialog.getByRole('radio', { name: /^In Files/ }).isChecked());
      await dialog.getByRole('tree').getByText('01 Brief', { exact: true }).click();
      await shot('43-copy-from-library');
      await dialog.getByRole('button', { name: 'Copy to Project' }).click();
      await dialog.waitFor({ state: 'hidden', timeout: 30_000 });
      assert.equal(fs.readFileSync(path.join(project, '01 Brief/Door detail.txt'), 'utf8'), 'door');
      assert.equal(fs.readFileSync(path.join(masters, 'Door detail.txt'), 'utf8'), 'door');
      // The gallery shows the photo itself, read from the disk.
      await page.getByTestId('library-view-btn').click();
      await page.getByTestId('view-tiles').click();
      await page.keyboard.press('Escape');
      await page.locator('.cw-lib-card').filter({ hasText: 'Oak.png' }).getByTestId('file-picture').waitFor();
      assert.ok(await page.getByTestId('file-picture').evaluate((img) => img.decode().then(() => img.naturalWidth > 0)));
      await shot('42b-library-gallery');
    });
    await step('A Note: a copy is really saved in the Project folder before it is attached, and it opens', async () => {
      const quote = path.join(work, 'Door quote.txt'), survey = path.join(work, 'Survey.txt');
      fs.writeFileSync(quote, 'quote'); fs.writeFileSync(survey, 'survey');
      await page.goto(url(`${projectUrl}/notes`));
      await page.getByTestId('notes-list-new-note-btn').click();
      await page.getByTestId('note-title-input').fill('Door meeting');
      await page.getByTestId('note-title-input').blur();
      await page.waitForURL(/notes\/[0-9a-f-]{36}/);
      const files = page.getByTestId('note-attachments-section');
      const add = async (label) => { await files.getByTestId('add-attachment-btn').click(); await page.getByRole('menuitem', { name: label }).click(); };
      await pick('files', [quote]);
      await add('Save a copy in the Project…');
      const dialog = page.getByRole('dialog');
      await dialog.getByRole('tree').getByText('01 Brief', { exact: true }).click();
      await shot('44-note-copy');
      await dialog.getByRole('button', { name: /^Copy/ }).click();
      await files.getByText('Door quote.txt', { exact: true }).waitFor({ timeout: 30_000 });
      assert.equal(fs.readFileSync(path.join(project, '01 Brief/Door quote.txt'), 'utf8'), 'quote');
      assert.ok(fs.existsSync(quote));
      await pick('files', [survey]);
      await add('File on this computer…');
      await files.getByText('Survey.txt', { exact: true }).waitFor({ timeout: 30_000 });
      await add('File of this Project…');
      await page.getByRole('dialog').getByRole('checkbox', { name: /Oak swatch/ }).check();
      await page.getByRole('dialog').getByRole('button', { name: 'Attach 1 file' }).click();
      await files.getByText('Oak swatch.txt', { exact: true }).waitFor();
      await electron.evaluate(({ shell }) => { globalThis.opened = []; shell.openPath = async (file) => { globalThis.opened.push(file); return ''; }; });
      for (const name of ['Door quote.txt', 'Survey.txt', 'Oak swatch.txt']) await files.getByRole('button', { name: `Open ${name}` }).click();
      for (let i = 0; i < 40 && (await electron.evaluate(() => globalThis.opened.length)) < 3; i++) await page.waitForTimeout(150);
      assert.deepEqual((await electron.evaluate(() => globalThis.opened)).map((f) => path.basename(f)), ['Door quote.txt', 'Survey.txt', 'Oak swatch.txt']);
      await shot('45-note-files');
      await files.getByRole('button', { name: 'Remove Survey.txt' }).click();
      await files.getByText('Survey.txt', { exact: true }).waitFor({ state: 'detached' });
      assert.ok(fs.existsSync(survey));
    });
    await step('A PDF and a drawing show a preview, and a whole folder is copied and moved', async () => {
      const body = '1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 300 200]/Contents 4 0 R/Resources<</Font<</F 5 0 R>>>>>>endobj\n4 0 obj<</Length 41>>stream\nBT /F 24 Tf 40 100 Td (Ground floor) Tj ET\nendstream endobj\n5 0 obj<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>endobj\n';
      fs.writeFileSync(path.join(project, '01 Brief/Ground.pdf'), `%PDF-1.4\n${body}trailer<</Root 1 0 R>>\n%%EOF`);
      const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
      const drawing = Buffer.alloc(64 + 30 + png.length);
      drawing.write('AC1032', 0, 'latin1'); drawing.writeUInt32LE(64, 13); Buffer.from('1f256d07d43628289d57ca3f9d44102b', 'hex').copy(drawing, 64);
      drawing[84] = 1; drawing[85] = 6; drawing.writeUInt32LE(94, 86); drawing.writeUInt32LE(png.length, 90); png.copy(drawing, 94);
      fs.writeFileSync(path.join(project, '01 Brief/Door.dwg'), drawing);
      fs.mkdirSync(path.join(project, '00 Old set/Details'), { recursive: true });
      fs.writeFileSync(path.join(project, '00 Old set/Details/Sill.txt'), 'sill');
      await page.goto(url(`${projectUrl}/work-space`));
      const menu = async (name, item) => { await page.locator('[data-row]').filter({ hasText: name }).first().click({ button: 'right' }); await page.getByRole('menuitem', { name: item, exact: true }).click(); };
      const picture = page.getByTestId('file-preview').locator('img');
      for (const [name, shotName] of [['Ground.pdf', '46-preview-pdf'], ['Door.dwg', '47-preview-dwg']]) {
        await menu(name, 'Preview');
        await picture.waitFor();
        await shot(shotName);
        await page.keyboard.press('Escape');
      }
      const dialog = page.getByRole('dialog');
      await menu('00 Old set', 'More…');
      await page.getByRole('menuitem', { name: 'Copy to…', exact: true }).click();
      await dialog.getByRole('tree').getByText('01 Brief', { exact: true }).click();
      await dialog.getByRole('button', { name: 'Copy to 01 Brief' }).click();
      await dialog.waitFor({ state: 'hidden' });
      assert.equal(fs.readFileSync(path.join(project, '01 Brief/00 Old set/Details/Sill.txt'), 'utf8'), 'sill');
      assert.ok(fs.existsSync(path.join(project, '00 Old set/Details/Sill.txt')));
      await page.locator('[data-row]').filter({ hasText: '00 Old set' }).nth(1).waitFor();
    });
    await step('A browser lists the same Documents and Library files', async () => {
      for (const [place, name] of [[`${projectUrl}/documents`, 'Papers'], [`${projectUrl}/library`, 'Oak swatch.txt'], ['/library', 'Masters']]) {
        for (let i = 0; ; i++) {
          await web2.goto(new URL(place, site).href);
          if (await web2.locator('main').getByText(name, { exact: true }).first().waitFor({ timeout: 4000 }).then(() => true, () => false)) break;
          assert.ok(i < 5, `${name} never showed in the browser`);
        }
      }
    });
    await browser.close();
    await step('Connected Storage is offered, and nothing pretends to be connected', async () => {
      await toOthers();
      await page.getByTestId('ws-add').click();
      await page.getByRole('menuitem', { name: 'Add from Connected Storage…' }).click();
      await page.getByText('No network or cloud storage is connected on this computer').waitFor();
      await shot('34-connected-storage');
      await page.getByRole('dialog').getByRole('button', { name: 'Close' }).last().click();
    });
    const quay = path.join(studio, 'Quay House'), shots = path.join(work, 'Screenshots'), reference = path.join(work, 'Reference');
    const sources = page.getByRole('dialog', { name: 'Folders shown in Project Files' });
    const openSources = async () => { await page.getByTestId('ws-more').click(); await page.getByRole('menuitem', { name: 'Manage Sources' }).click(); await sources.waitFor(); };
    const source = (name) => sources.locator('li').filter({ hasText: name });
    const noPicker = () => electron.evaluate(({ dialog }) => { dialog.showOpenDialog = async () => { throw new Error('The folder was asked for again'); }; });
    const say = (text) => page.getByTestId('toast').getByText(text).waitFor({ timeout: 30_000 });
    await step('New Project with an existing folder asks for no name and takes the one of the folder', async () => {
      fs.mkdirSync(path.join(quay, 'Existing'), { recursive: true });
      await page.goto(url('/projects'));
      await page.getByTestId('new-project-button').click();
      const dialog = page.getByRole('dialog', { name: 'New Project' });
      await dialog.getByLabel(/Project name/).waitFor();
      await dialog.getByText('Choose destination').waitFor();
      await shot('60-new-project');
      await dialog.getByText('Use existing folder', { exact: true }).click();
      await dialog.getByLabel(/Project name/).waitFor({ state: 'detached' });
      await dialog.getByText('Choose the existing project folder to add from your storage.').waitFor();
      assert.ok(await dialog.getByRole('button', { name: 'Create Project' }).isDisabled());
      await pick('folder', [quay]);
      await dialog.getByRole('button', { name: 'Choose folder' }).click();
      await dialog.getByTestId('new-project-destination').getByText('Quay House').waitFor();
      await shot('61-existing-folder');
      await dialog.getByRole('button', { name: 'Create Project' }).click();
      await dialog.waitFor({ state: 'hidden' });
      await page.getByRole('heading', { name: 'Quay House' }).waitFor();
      await row('Existing').waitFor({ timeout: 30_000 });
    });
    await step('Connect, disconnect, reconnect: the same folder comes back with its details, and is not asked for', async () => {
      for (const dir of [shots, reference]) fs.mkdirSync(dir);
      fs.writeFileSync(path.join(shots, 'View.txt'), 'view'); fs.writeFileSync(path.join(reference, 'View.txt'), 'other');
      await page.getByTestId('ws-add').click();
      await pick('folder', [shots]);
      await page.getByRole('menuitem', { name: /^Add Folder/ }).click();
      await say('Nothing was copied or moved');
      await row('View.txt').waitFor({ timeout: 30_000 });
      await row('View.txt').locator('[data-col="description"] button').click();
      await page.keyboard.type('Morning light'); await page.keyboard.press('Enter');
      await row('Morning light').waitFor();
      await openSources();
      await source('Screenshots').getByRole('button', { name: 'Disconnect…' }).click();
      await page.getByRole('dialog', { name: /^Disconnect “Screenshots”/ }).getByRole('button', { name: 'Disconnect', exact: true }).click();
      await say('is disconnected');
      await source('Screenshots').getByText('Disconnected').waitFor();
      await shot('62-disconnected');
      await noPicker();
      await source('Screenshots').getByRole('button', { name: 'Reconnect' }).click();
      await say('is connected again');
      assert.equal(await source('Screenshots').count(), 1);
      await shot('63-reconnected');
      await sources.getByRole('button', { name: 'Close' }).last().click();
      await row('Morning light').waitFor({ timeout: 30_000 });
    });
    await step('Delete its details forgets the folder and nothing on the disk, and another folder starts afresh', async () => {
      await openSources();
      await source('Screenshots').getByRole('button', { name: 'Disconnect…' }).click();
      await page.getByRole('dialog', { name: /^Disconnect “Screenshots”/ }).getByRole('button', { name: 'Disconnect', exact: true }).click();
      await source('Screenshots').getByRole('button', { name: 'Delete its details…' }).click();
      await shot('64-delete-details');
      await page.getByRole('dialog', { name: /^Delete the details of “Screenshots”/ }).getByRole('button', { name: 'Delete details' }).click();
      await source('Screenshots').waitFor({ state: 'detached', timeout: 30_000 });
      await shot('65-forgotten');
      await sources.getByRole('button', { name: 'Close' }).last().click();
      assert.equal(fs.readFileSync(path.join(shots, 'View.txt'), 'utf8'), 'view');
      for (const [name, dir] of [['Reference', reference], ['Screenshots', shots]]) {
        await page.getByTestId('ws-add').click();
        await pick('folder', [dir]);
        await page.getByRole('menuitem', { name: /^Add Folder/ }).click();
        await row(name).waitFor({ timeout: 30_000 });
        const fold = page.getByRole('button', { name: `Expand ${name}` });
        if (await fold.count()) await fold.click();
      }
      await row('View.txt').waitFor();
      assert.equal(await page.getByText('Morning light').count(), 0);
      await page.reload();
      await row('Reference').waitFor({ timeout: 30_000 });
      assert.equal(await page.getByText('Morning light').count(), 0);
    });
    await step('Folders like in Windows: make, name, open, nest, rename and delete, on the disk', async () => {
      const name = page.getByLabel('Folder name');
      const enter = async (field, value) => { await field.fill(value); await field.press('Enter'); await field.waitFor({ state: 'detached', timeout: 30_000 }); };
      await row('Quay House').click({ ...spot, button: 'right' });
      const labels = (await page.getByRole('menuitem').allTextContents()).join('|');
      assert.match(labels, /Open/); assert.match(labels, /New Folder/);
      await page.getByRole('menuitem', { name: 'New Folder' }).click();
      assert.equal(await name.inputValue(), 'New Folder');
      await shot('66-new-folder-inline');
      await enter(name, 'New Folder');
      assert.ok(fs.statSync(path.join(quay, 'New Folder')).isDirectory());
      await row('New Folder').click({ ...spot, button: 'right' });
      await page.getByRole('menuitem', { name: 'Rename' }).click();
      await shot('67-rename-inline');
      await enter(page.getByLabel('New name'), 'Projects');
      assert.ok(fs.existsSync(path.join(quay, 'Projects')) && !fs.existsSync(path.join(quay, 'New Folder')));
      await row('Projects').dblclick(spot);
      await page.getByTestId('page-up').waitFor();
      await page.getByTestId('ws-new-folder-btn').click();
      await enter(name, 'Phase 1');
      assert.ok(fs.statSync(path.join(quay, 'Projects/Phase 1')).isDirectory());
      fs.writeFileSync(path.join(quay, 'Projects/Phase 1/Keep.txt'), 'keep');
      await page.getByTestId('page-up').click();
      // A folder with something in it gets a new name, and keeps what is in it.
      await row('Projects').click(spot); await page.keyboard.press('F2');
      await enter(page.getByLabel('New name'), 'All Projects');
      assert.equal(fs.readFileSync(path.join(quay, 'All Projects/Phase 1/Keep.txt'), 'utf8'), 'keep');
      // Escape makes nothing.
      await page.getByTestId('ws-new-folder-btn').click(); await name.press('Escape');
      assert.deepEqual(fs.readdirSync(quay).sort(), ['All Projects', 'Existing']);
      await row('Existing').click({ ...spot, button: 'right' });
      const more = page.getByRole('menuitem', { name: 'More…' });
      if (await more.count()) await more.click();
      await page.getByRole('menuitem', { name: 'Delete from Storage…' }).click();
      const ask = page.getByRole('dialog', { name: /^Delete “Existing”/ });
      assert.ok(fs.existsSync(path.join(quay, 'Existing')));
      await ask.getByRole('button', { name: 'Delete from Storage' }).click();
      await row('Existing').waitFor({ state: 'detached', timeout: 30_000 });
      assert.ok(!fs.existsSync(path.join(quay, 'Existing')));
    });
    await step('Home and AI & Search in the desktop window: float, dock, full screen, hide, resume, new chat', async () => {
      await page.goto(url('/'));
      const field = page.getByTestId('ask-search-composer-home').getByRole('textbox');
      const win = page.getByTestId('ai-search-window');
      const mode = async (want) => { await page.locator(`[data-testid="ai-search-window"][data-mode="${want}"]`).waitFor(); };
      assert.equal(await page.locator('.cw-shell-header').count(), 0);
      await field.fill('Courtyard');
      await page.getByTestId('suggest-record').first().waitFor();
      await page.getByTestId('suggest-record').filter({ hasText: 'Folder · Courtyard House' }).waitFor(); // The real folder of the Project is not called a file.
      await shot('70-home-suggestions');
      await field.press('Enter');
      await mode('floating');
      await page.getByTestId('response-actions').waitFor();
      await shot('71-ai-over-home');
      await page.getByTestId('ai-go-my-work').click();
      await mode('docked');
      await page.getByTestId('sidebar-tasks').click();
      await mode('docked');
      await shot('72-ai-beside-tasks');
      await page.getByTestId('ai-more').click();
      await page.getByRole('menuitem', { name: 'Full screen' }).click();
      await mode('maximized');
      await page.getByTestId('ai-more').click();
      await page.getByRole('menuitem', { name: 'Dock to side' }).click();
      await mode('docked');
      await win.getByRole('textbox').first().fill('half written');
      await page.getByTestId('ai-minimize').click();
      await page.getByTestId('sidebar-home').click();
      await shot('73-resume-on-home');
      await page.getByTestId('home-resume-conversation-btn').click();
      await win.locator('.cw-turn').first().waitFor();
      assert.equal(await win.locator('.cw-turn').count(), 1);
      await page.getByTestId('ai-new-chat').click();
      await page.getByTestId('ai-welcome').waitFor();
      await shot('73-new-chat');
      await page.getByTestId('ai-minimize').click();
      // Words that stand only inside a file: a text in Others and a PDF of a Project.
      for (const [words, name] of [['sawn face', 'Granite.txt'], ['ground floor', 'Ground.pdf']]) {
        await field.fill(words);
        await field.press('Enter');
        const inside = page.getByTestId('inside-files').last();
        await inside.getByRole('button', { name }).waitFor({ timeout: 40_000 });
        await inside.getByText('Read on this computer').waitFor({ timeout: 40_000 });
        await shot(`74-inside-${name.split('.')[0].toLowerCase()}`);
        await page.getByTestId('ai-minimize').click();
      }
      const kept = await page.evaluate(async () => JSON.stringify(await (await fetch('/v1/search/conversations')).json()));
      assert.ok(!kept.includes('Dark granite'), 'What stands in a file must not reach the server');
      await page.getByTestId('home-dest-my_work').click();
      await page.getByTestId('sidebar-tasks').waitFor();
    });
    await step('Convert to Project makes a Project from a real folder, and moves or copies nothing', async () => {
      const tender = path.join(work, 'Tender set');
      fs.mkdirSync(path.join(tender, 'Drawings'), { recursive: true });
      fs.writeFileSync(path.join(tender, 'Drawings/T-101.dwg'), 'tender');
      await toOthers();
      await page.getByTestId('ws-add').click();
      await pick('folder', [tender]);
      await page.getByRole('menuitem', { name: /^Add Folder/ }).click();
      await row('Tender set').click({ ...spot, button: 'right' });
      await page.getByRole('menuitem', { name: 'Convert to Project…' }).click();
      const dialog = page.getByRole('dialog', { name: 'Convert to Project' });
      assert.equal(await dialog.getByLabel(/Project name/).inputValue(), 'Tender set');
      await shot('75-convert');
      await dialog.getByTestId('convert-confirm').click();
      await page.getByRole('heading', { level: 1, name: 'Tender set' }).waitFor({ timeout: 30_000 });
      await row('T-101.dwg').waitFor({ timeout: 30_000 });
      await shot('76-converted');
      assert.deepEqual(fs.readdirSync(tender, { recursive: true }).map(String).sort(), ['Drawings', path.join('Drawings', 'T-101.dwg')]);
      // It opens from the Project, so the desktop app really holds it there.
      await row('T-101.dwg').click(spot);
      await page.keyboard.press('Space');
      await page.getByTestId('ws-details-popover').getByText('Local Disk').waitFor();
      await page.keyboard.press('Escape');
      await page.getByTestId('sidebar-my_work').click();
      await page.getByTestId('mywork-projects').getByText('Tender set').waitFor();
      await row('T-101.dwg').waitFor();
      await shot('77-all');
    });
    await step('Projects page on the desktop', async () => {
      await toProjects();
      await page.locator('[data-testid^="project-row-"]').first().waitFor();
      await shot('35-projects');
    });
    await step('Without the server the app opens again and still shows Schedule, Contacts, Library and Documents', async () => {
      const send = async (route, body) => page.evaluate(async ([to, data]) => (await fetch(to, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) })).status, [route, body]);
      // Today, because tomorrow is in another week on a Sunday.
      const at = (hour) => new Date(new Date().setHours(12 + hour, 0, 0, 0)).toISOString();
      assert.equal(await send('/v1/schedule', { itemKind: 'event', title: 'Slab pour', startsAt: at(0), endsAt: at(1), isAllDay: false, timezone: 'UTC', location: '', linkUrl: '', isOrgWide: false, participants: [] }), 201);
      assert.equal(await send('/v1/contacts/people', { name: 'Ravi Mason' }), 201);
      await page.goto(url('/'));
      // The pages everyone uses are read ahead. None of them is opened here first.
      await page.waitForTimeout(8000);
      await electron.evaluate(() => { globalThis.fetch = async () => { throw new TypeError('no server'); }; });
      await page.reload();
      await page.getByTestId('global-offline-indicator').waitFor({ timeout: 30_000 });
      for (const [place, name] of [['/my-work/schedule', 'Slab pour'], ['/contacts', 'Ravi Mason'], ['/library', 'Masters'], [`${projectUrl}/documents`, 'Papers']]) {
        await page.goto(url(place));
        await page.locator('main').getByText(name).first().waitFor({ timeout: 20_000 });
        await shot(`50-offline-${name.split(' ')[0].toLowerCase()}`);
      }
    });
    await step('No page errors', async () => assert.deepEqual(errors, []));
  } catch (e) {
    await browser?.contexts()[0]?.pages()[0]?.screenshot({ path: path.join(work, 'browser.png') }).catch(() => undefined);
    await page?.screenshot({ path: path.join(work, 'failed.png') }).catch(() => undefined);
    steps.push(`Stopped: ${String(e.message).slice(0, 700)}`, `Picture: ${path.join(work, 'failed.png')}`);
    process.exitCode = 1;
  } finally {
    console.log(steps.join('\n'));
    await Promise.race([electron.close(), new Promise((r) => setTimeout(r, 8000))]);
    fs.writeFileSync(path.join(out, 'journey.txt'), `${steps.filter((s) => !s.startsWith('Picture')).join('\n')}\n`);
    // Only the folder this run made. Windows can hold a file for a moment after the app closed, which is no failure.
    if (!process.exitCode) try { fs.rmSync(local, { recursive: true, force: true }); } catch { console.log('Left behind:', local); }
    process.exit();
  }
})();
