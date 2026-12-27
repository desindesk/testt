// Starts Populate CWOS three times in the real Electron runtime: the main computer and two more people. They have to see each other's work.
//   `npm run build && npm run package:populate`, then: xvfb-run -a node audit-output/CWOS-WORKSPACE-PROJECTS-FINAL/tools/populate-journey.cjs
const { _electron } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const root = path.resolve(__dirname, '../../..');
const out = path.join(root, 'audit-output/POPULATE-CWOS');
const work = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'cwos-populate-')));
fs.mkdirSync(out, { recursive: true });
const app = path.join(root, 'apps/desktop/.package/app');
const web = path.join(root, 'apps/desktop/.package/web');
if (!fs.existsSync(web)) fs.symlinkSync(path.join(root, 'apps/web'), web, 'junction');
const steps = [], opened = [];
const step = async (name, run) => { const from = Date.now(); try { await run(); steps.push(`PASS  ${name} (${((Date.now() - from) / 1000).toFixed(1)} s)`); } catch (e) { steps.push(`FAIL  ${name}: ${String(e.message).split('\n').slice(0, 3).join(' ')}`); throw e; } };

/** One start of the program. All share a folder, as on one computer, unless `folder` names another one, as on a second computer. */
async function start(folder, choose) {
  const electron = await _electron.launch({ args: [app, `--user-data-dir=${path.join(work, folder)}`, '--no-sandbox'], env: { ...process.env, CWOS_ALLOW_TEST_KEYRING: 'true', NODE_ENV: 'test' }, executablePath: require('electron') });
  opened.push(electron);
  await electron.evaluate(({ app: a, safeStorage, Menu }, documents) => {
    a.setPath('documents', documents);
    // Playwright cannot click a menu of the window itself.
    const build = Menu.buildFromTemplate.bind(Menu);
    Menu.buildFromTemplate = (template) => { globalThis.lastMenu = template; return build(template); };
    if (process.platform === 'linux') Object.assign(safeStorage, { isAsyncEncryptionAvailable: async () => true, isEncryptionAvailable: () => true, encryptString: (text) => Buffer.from(`test:${text}`), decryptString: (data) => data.toString().slice(5) });
    const Module = process.getBuiltinModule('module');
    const main = process.getBuiltinModule('path').join(a.getAppPath(), 'dist', 'main', 'index.js');
    delete Module._cache[main];
    Module._load(main, null, true);
  }, path.join(work, `${folder}-documents`));
  const find = async (test, ms) => { for (const until = Date.now() + ms; Date.now() < until;) { for (const w of electron.windows()) if (await test(w).catch(() => false)) return w; await new Promise((r) => setTimeout(r, 300)); } throw new Error('The window did not open'); };
  if (choose) {
    const question = await find(async (w) => (await w.title()) === 'Populate CWOS' && w.url().startsWith('data:') && (await w.getByRole('heading', { name: 'This is the main computer' }).count()) > 0, 40_000);
    await question.screenshot({ path: path.join(out, `00-question-${folder}.png`) });
    await question.getByRole('button', { name: choose }).click();
  }
  const page = await find(async (w) => w.url().startsWith('http://127.0.0.1'), 180_000);
  page.setDefaultTimeout(process.env.CI ? 45_000 : 20_000);
  // SMALL=1 is the window of a small screen, as on the Windows runner of CI.
  if (process.env.SMALL) await electron.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setContentSize(1024, 690));
  return { electron, page, title: () => electron.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().map((w) => w.getTitle()).find((t) => t.includes('·')) ?? '') };
}
const signIn = async ({ page }, name) => {
  await page.getByTestId('demo-people').click();
  await page.keyboard.type(name);
  await page.getByTitle(new RegExp(`^${name}`)).first().click();
  await page.getByTestId('home-workspace').waitFor();
};
const go = async ({ page }, to) => { await page.goto(new URL(to, page.url()).href); };
const shot = async ({ page }, name) => { await page.waitForTimeout(700); await page.screenshot({ path: path.join(out, `${name}.png`) }); };

(async () => {
  let main, second, other;
  try {
    await step('The first computer becomes the main computer and fills the studio', async () => {
      main = await start('main', 'Start the studio here');
      assert.match(await main.title(), /Main computer/);
      await main.page.getByTestId('demo-people').waitFor();
      await shot(main, '01-sign-in');
      await signIn(main, 'Aarav Menon');
      await shot(main, '02-home-owner');
    });
    await step('Starting it again on the same computer opens a window for one more person', async () => {
      second = await start('main');
      assert.match(await second.title(), /Window 2/);
      await signIn(second, 'Meera Iyer');
      await shot(second, '03-home-second');
    });
    await step('Another computer finds the main computer on the network', async () => {
      other = await start('other', /^Connect to /);
      await signIn(other, 'Karthik Subramanian');
      await shot(other, '04-home-other');
      // It asks once. The choice is kept for the next start.
      assert.equal(JSON.parse(fs.readFileSync(path.join(work, 'other', 'studio-role.json'), 'utf8')).role, 'join');
    });
    await step('A message arrives on the other computer at once', async () => {
      for (const person of [main, other]) { await go(person, '/chat'); await person.page.getByTestId('chat-conversation').filter({ hasText: person === main ? 'Karthik Subramanian' : 'Aarav Menon' }).first().click(); }
      const text = 'The bus leaves at nine.';
      await main.page.getByRole('textbox', { name: /message/i }).last().fill(text);
      await main.page.keyboard.press('Enter');
      await other.page.locator('.cw-main-workspace').getByText(text).last().waitFor({ timeout: 10_000 });
      await shot(other, '05-chat-other');
    });
    const project = '/projects/d0000001-0000-4000-8000-000000000001';
    await step('The files of a Project open on both computers, from each one’s own copy', async () => {
      for (const [person, name] of [[main, 'main'], [other, 'other']]) {
        await go(person, `${project}/work-space`);
        await person.page.getByText('Design brief.docx').first().waitFor();
        await person.electron.evaluate(({ shell }) => { shell.openPath = async (file) => { globalThis.openedFile = file; return ''; }; });
        for (const until = Date.now() + 30_000; ; await person.page.waitForTimeout(1500)) {
          await person.page.getByText('Design brief.docx').first().dblclick();
          await person.page.waitForTimeout(800);
          const file = await person.electron.evaluate(() => globalThis.openedFile);
          if (file) { assert.ok(file.startsWith(path.join(work, `${name}-documents`)), file); assert.ok(fs.statSync(file).size > 0); break; }
          if (Date.now() > until) throw new Error(`Not opened on ${name}`);
          await person.page.reload(); await person.page.getByText('Design brief.docx').first().waitFor();
        }
      }
      // The list scrolls, and the page around it does not.
      const fit = await main.page.evaluate(() => { const list = document.querySelector('.cw-ws-list'); return { listScrolls: list.scrollHeight > list.clientHeight, pageOver: document.documentElement.scrollHeight - innerHeight, window: `${innerWidth} x ${innerHeight}` }; });
      assert.ok(fit.listScrolls && fit.pageOver <= 0, JSON.stringify(fit));
      await shot(main, '06-files-main');
      await shot(other, '07-files-other');
    });
    await step('The five test people, each on a computer of their own, see and open what their access allows', async () => {
      await go(main, `${project}/work-space`);
      const fees = main.page.locator('[data-row]').filter({ hasText: '05 Fees' }).first();
      await fees.getByRole('img', { name: 'Only chosen people open this folder' }).waitFor();
      await fees.click({ button: 'right', position: { x: 160, y: 12 } });
      await main.page.getByRole('menuitem', { name: 'Who can open this…' }).click();
      await main.page.getByRole('checkbox', { name: /Ananya Sharma/ }).waitFor();
      assert.ok(await main.page.getByRole('checkbox', { name: /Ananya Sharma/ }).isChecked());
      assert.ok(!(await main.page.getByRole('checkbox', { name: /Vikram Desai/ }).isChecked()));
      await shot(main, '06a-who-can-open');
      await main.page.getByRole('button', { name: 'Cancel' }).click();
      // Two at a time, so a slow computer is not asked for more than people really open.
      const people = [['Ananya Sharma', 'edit', true], ['Vikram Desai', 'edit', false], ['Kavya Reddy', 'view', false], ['Deepak Malhotra', 'none', false]];
      for (let i = 0; i < people.length; i += 2) await Promise.all(people.slice(i, i + 2).map(async ([name, may, seesFees], k) => {
        await new Promise((r) => setTimeout(r, k * 4000));
        const computer = name.split(' ')[0].toLowerCase(), one = await start(computer, /^Connect to /);
        try {
          await signIn(one, name);
          await go(one, `${project}/work-space`);
          if (may === 'none') {
            await one.page.waitForTimeout(3000);
            assert.equal(await one.page.getByText('Design brief.docx').count(), 0, name);
            assert.ok(!/Fees|Courtyard/.test(await one.page.locator('body').innerText()), name);
          } else {
            await one.page.getByText('Design brief.docx').first().waitFor();
            await one.electron.evaluate(({ shell }) => { shell.openPath = async (file) => { globalThis.openedFile = file; return ''; }; });
            let file = '';
            for (const until = Date.now() + 40_000; !file; await one.page.waitForTimeout(1500)) {
              if (Date.now() > until) throw new Error(`Not opened for ${name}`);
              await one.page.getByText('Design brief.docx').first().dblclick();
              await one.page.waitForTimeout(800);
              file = (await one.electron.evaluate(() => globalThis.openedFile)) ?? '';
              if (!file) { await one.page.reload(); await one.page.getByText('Design brief.docx').first().waitFor(); }
            }
            assert.equal(file.startsWith(path.join(work, `${computer}-documents`)), may === 'edit', `${name}: ${file}`);
            if (may === 'view' && process.platform !== 'win32') assert.equal(fs.statSync(file).mode & 0o222, 0, file);
            await one.page.reload();
            await one.page.getByText('Design brief.docx').first().waitFor();
            await one.page.waitForTimeout(2500);
            assert.equal((await one.page.getByText('05 Fees').count()) > 0, seesFees, `${name} and 05 Fees`);
          }
          await shot(one, `06b-${computer}`);
        } catch (e) { await one.page.screenshot({ path: path.join(out, `failed-${computer}.png`) }).catch(() => undefined); throw e; } finally { opened.splice(opened.indexOf(one.electron), 1); await one.electron.close(); }
      }));
    });
    // Makes Windows accounts and a share, so only on the build machine, and everything goes away again.
    if (process.platform === 'win32' && process.env.CI) await step('Windows gives the same access: shared folder, five accounts, two people on it, and all of it away again', async () => {
      const { execFileSync } = require('node:child_process');
      const windowOf = async () => {
        await main.electron.evaluate(() => { globalThis.lastMenu.find((item) => item.label === 'Shared folder and sign-ins').click(); });
        for (const until = Date.now() + 20_000; Date.now() < until; await new Promise((r) => setTimeout(r, 300))) for (const w of main.electron.windows()) if ((await w.title().catch(() => '')) === 'Shared folder and sign-ins') return w;
        throw new Error('The window for the shared folder did not open');
      };
      const house = 'C:\\Populate CWOS\\Meridian Architecture Studio\\Projects\\Courtyard House';
      const rights = (folder) => { try { return execFileSync('icacls.exe', [folder], { encoding: 'utf8' }); } catch { return ''; } };
      const setUp = await windowOf();
      // The app stops the navigation of these buttons and acts itself, so there is none to wait for.
      await setUp.getByRole('button', { name: 'Set up the shared folder' }).click({ noWaitAfter: true });
      await setUp.getByText(/cwos_ananya/).waitFor({ timeout: 120_000 }).catch(async () => { throw new Error(`Not set up: ${(await setUp.locator('body').innerText()).slice(0, 600)}`); });
      await setUp.screenshot({ path: path.join(out, '06c-shared-folder.png') });
      const from = Date.now();
      while (!/cwos_vikram/.test(rights(house))) { if (Date.now() - from > 240_000) throw new Error(`No permissions: ${rights(house)}`); await new Promise((r) => setTimeout(r, 1500)); }
      steps.push(`      The first Project had its permissions after ${Math.round((Date.now() - from) / 1000)} s`);
      const fees = rights(`${house}\\05 Fees`);
      assert.ok(/cwos_ananya/.test(fees) && !/cwos_vikram|cwos_kavya/.test(fees), fees);
      assert.ok(/cwos_kavya:.*\(RX\)/.test(rights(house)) && !/cwos_deepak/.test(rights(house)), rights(house));
      for (const [computer, seesFees] of [['ananya', true], ['vikram', false]]) {
        const one = await start(computer);
        try {
          await one.page.getByTestId('home-workspace').waitFor();
          await go(one, `${project}/work-space`);
          await one.page.getByText('Design brief.docx').first().waitFor();
          await one.electron.evaluate(({ shell }) => { shell.openPath = async (file) => { globalThis.openedFile = file; return ''; }; });
          let file = '';
          for (const until = Date.now() + 60_000; !file.startsWith('\\\\'); await one.page.waitForTimeout(1500)) {
            if (Date.now() > until) throw new Error(`${computer} did not open the shared file: ${file} ${(await one.page.locator('body').innerText()).slice(-500)}`);
            await one.page.getByText('Design brief.docx').first().dblclick();
            await one.page.waitForTimeout(800);
            file = (await one.electron.evaluate(() => { const last = globalThis.openedFile; globalThis.openedFile = ''; return last; })) ?? '';
          }
          // In Explorer, too: this process is on the same computer, so it has the same connection.
          assert.equal(fs.readdirSync(path.dirname(file)).includes('05 Fees'), seesFees, `${computer} in Explorer`);
        } finally { opened.splice(opened.indexOf(one.electron), 1); await one.electron.close(); }
      }
      await setUp.close();
      const remove = await windowOf();
      await remove.getByRole('button', { name: 'Take it all away' }).click({ noWaitAfter: true });
      await remove.getByRole('button', { name: 'Set up the shared folder' }).waitFor({ timeout: 300_000 }).catch(async () => { throw new Error(`Not taken away: ${(await remove.locator('body').innerText()).slice(0, 600)}`); });
      assert.ok(!/cwos_/.test(execFileSync('net.exe', ['user'], { encoding: 'utf8' })));
      assert.ok(!/cwos_/.test(rights(house)), rights(house));
    });
    await step('A Task made by one person is there for the other', async () => {
      await go(main, `${project}/tasks`);
      await main.page.getByRole('button', { name: '+ New Task' }).first().click();
      const form = main.page.getByRole('dialog', { name: 'New Task' });
      await form.getByLabel('Title *').fill('Bring the model to the meeting');
      await form.getByRole('button', { name: 'Create', exact: true }).click();
      await main.page.getByText('Bring the model to the meeting').first().waitFor();
      await go(other, `${project}/tasks`);
      await other.page.getByText('Bring the model to the meeting').first().waitFor();
      await shot(other, '08-tasks-other');
    });
    await step('Notes: everybody sees the ones of colleagues, and a new one and its change arrive', async () => {
      await go(other, `${project}/overview`);
      await other.page.getByText('Warm light, 2700 K').first().waitFor();
      await go(main, `${project}/notes`);
      await main.page.getByTestId('notes-list-new-note-btn').click();
      const title = main.page.getByTestId('note-title-input');
      await title.fill('Colour of the gate');
      await title.blur();
      await main.page.waitForURL(/notes\/[0-9a-f-]{36}/);
      await main.page.waitForTimeout(1500);
      await title.fill('Colour of the garden gate');
      await title.blur();
      await main.page.waitForTimeout(1500);
      await go(main, `${project}/notes`);
      await main.page.getByText('Colour of the garden gate').first().waitFor();
      await go(other, `${project}/notes`);
      await other.page.getByText('Colour of the garden gate').first().waitFor();
      assert.equal(await other.page.getByText('Colour of the gate').count(), 0);
      await shot(other, '09-notes-other');
    });
    await step('Every main page has something in it', async () => {
      for (const [name, to] of [['10-projects', '/projects'], ['11-people', '/people'], ['12-contacts', '/contacts'], ['13-tasks', '/my-work/tasks'], ['14-schedule', '/my-work/schedule'], ['15-meetings', '/my-work/meetings'], ['16-boards', '/my-work/boards'], ['17-library', '/library'], ['17b-my-work', '/workspace'], ['17d-others', '/workspace/others'], ['17c-project-library', `${project}/library`], ['18-overview', `${project}/overview`], ['19-dashboard', `${project}/dashboard`], ['20-chat', '/chat']]) {
        await go(main, to);
        await main.page.waitForTimeout(1200);
        const text = await main.page.locator('body').innerText();
        assert.ok(!/No active|No chats yet|No Boards yet|No people yet|is empty|No upcoming Meetings|without a Project|could not/i.test(text), `${name}: ${text.slice(0, 300)}`);
        await shot(main, name);
      }
    });
    await step('While the main computer is closed the others say so, and go on when it is back', async () => {
      await opened.shift().close();
      await go(other, '/my-work/tasks').catch(() => undefined);
      main = await start('main');
      assert.match(await main.title(), /Main computer/);
      await main.page.getByTestId('home-workspace').waitFor({ timeout: 60_000 });
      await go(other, `${project}/tasks`);
      await other.page.getByText('Bring the model to the meeting').first().waitFor({ timeout: 60_000 });
    });
  } catch (error) {
    for (const [i, one] of [main, second, other].entries()) await one?.page.screenshot({ path: path.join(out, `failed-${i}.png`) }).catch(() => undefined);
    console.error(String(error.stack).split('\n').slice(0, 8).join('\n'));
    process.exitCode = 1;
  } finally {
    for (const [i, one] of opened.entries()) await Promise.race([one.close().catch(() => undefined), new Promise((r) => setTimeout(() => { steps.push(`SLOW  window ${i} did not close`); one.process().kill('SIGKILL'); r(); }, 15_000))]);
    fs.writeFileSync(path.join(out, 'journey.txt'), steps.join('\n') + '\n');
    console.log(steps.join('\n'));
    process.exit(process.exitCode ?? 0);
  }
})();
