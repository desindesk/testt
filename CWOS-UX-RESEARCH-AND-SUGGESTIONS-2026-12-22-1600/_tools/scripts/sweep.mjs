// Usage: node sweep.mjs <area> [dark] — captures one area of the product. Areas run in parallel processes.
import { open, project } from './lib.mjs';
const [area, theme] = process.argv.slice(2); const dark = theme === 'dark'; const set = (process.env.PREFIX ?? '') + area + (dark ? '-dark' : '');
const btn = (s, name, exact = true) => s.page.getByRole('button', { name, exact }).first();
const tab = (s, name) => s.page.getByRole('tab', { name, exact: true }).first();
const esc = async (s) => { await s.page.keyboard.press('Escape'); await s.page.waitForTimeout(150); };
const account = (s) => s.page.getByRole('button', { name: /Account menu/ }).first();
const more = (s) => s.page.getByRole('button', { name: /^(More actions|Actions|More) ?/ }).first();
const A = {
  async home() {
    const s = await open({ persona: 'owner', set, dark }); await s.home(); await s.shot('home-owner');
    await s.step('org-account', async () => { await account(s).click(); await s.shot('profile-menu-open'); await esc(s); });
    await s.step('notifications', async () => { await s.t('global-notifications-button').click(); await s.shot('notifications-panel'); await esc(s); });
    await s.step('composer', async () => { await s.page.locator('main textarea').first().fill('Courtyard House'); await s.shot('home-search-typed'); await s.page.keyboard.press('Enter'); await s.shot('home-search-result', '', { wait: 1500 }); });
    await s.home();
    await s.step('plus', async () => { await s.page.getByRole('button', { name: /attach|add files/i }).first().click(); await s.shot('home-composer-plus-menu'); await esc(s); });
    await s.step('launcher', async () => { await s.page.locator('[data-testid=ai-companion-floating-icon],[data-testid=floating-ai-search-launcher]').first().click(); await s.shot('home-ai-companion-open'); });
    await s.home(); await s.page.keyboard.press('Control+k'); await s.shot('ctrl-k');
    await esc(s); await s.page.keyboard.press('Shift+?'); await s.shot('shortcut-help'); await s.done();
  },
  async people() {
    const s = await open({ persona: 'owner', set, dark }); await s.home(); await s.nav('people'); await s.shot('people-members');
    await s.step('member', async () => { await s.page.locator('[data-testid^=member-row-]').nth(1).click(); await s.shot('member-details'); await esc(s); });
    await s.step('teams', async () => { await tab(s, 'Teams').click(); await s.shot('teams'); await s.page.locator('[data-testid^=team-row-]').first().click(); await s.shot('team-details'); await esc(s); });
    await s.home(); await s.nav('people');
    await s.step('newteam', async () => { await tab(s, 'Teams').click(); await s.t('new-team-btn').click(); await s.shot('new-team-dialog'); await esc(s); });
    await s.step('manage', async () => { await tab(s, 'Members').click(); await s.t('manage-members-btn').click(); await s.shot('manage-members'); await s.t('open-invite-member-btn').click(); await s.shot('invite-member-dialog'); await esc(s); await tab(s, 'Invitations').click(); await s.shot('invitations'); await tab(s, 'Former Members').click(); await s.shot('former-members'); });
    await s.done();
  },
  async contacts() {
    const s = await open({ persona: 'owner', set, dark }); await s.home(); await s.nav('contacts'); await s.shot('contacts-people');
    await s.step('row', async () => { await s.page.getByTestId('org-contacts-workspace').locator('button.ant-btn-link, button:not(.ant-btn)').first().click(); await s.shot('contact-details'); await esc(s); });
    await s.home(); await s.nav('contacts');
    await s.step('companies', async () => { await tab(s, 'Companies').click(); await s.shot('contacts-companies'); });
    await s.step('add', async () => { await tab(s, 'People').click(); await s.t('add-person-contact-btn').click(); await s.shot('add-person-contact'); await esc(s); });
    await s.done();
  },
  async library() {
    const s = await open({ persona: 'owner', set, dark }); await s.home(); await s.nav('library'); await s.shot('org-library');
    await s.step('view', async () => { await s.t('library-view-btn').click(); await s.shot('library-view-menu'); await esc(s); });
    await s.step('add', async () => { await s.t('library-add-btn').click(); await s.shot('library-add-menu'); await esc(s); });
    await s.step('search', async () => { await s.t('library-search-input').fill('spec'); await s.shot('library-search', '', { wait: 900 }); await s.t('library-search-input').fill(''); });
    await s.step('ctx', async () => { await s.page.locator('[data-testid^=library-file-],[data-testid^=library-folder-]').first().click({ button: 'right' }); await s.shot('library-context-menu'); await esc(s); });
    await s.done();
  },
  async tasks() {
    const s = await open({ persona: 'lead', set, dark }); await s.home(); await s.nav('my_work'); await s.shot('my-work-landing'); await s.sidebar('tasks'); await s.shot('tasks-list');
    await s.step('new', async () => { await s.page.getByRole('button', { name: /New Task/ }).first().click(); await s.shot('new-task-panel'); await esc(s); await s.shot('new-task-after-escape'); });
    await s.sidebar('tasks');
    await s.step('detail', async () => { await s.t('task-row').first().click(); await s.shot('task-detail'); });
    await s.sidebar('tasks');
    await s.step('ctx', async () => { await s.t('task-row').first().click({ button: 'right' }); await s.shot('task-context-menu'); await esc(s); });
    await s.step('view', async () => { await s.page.getByRole('button', { name: /^View/ }).first().click(); await s.shot('task-view-menu'); await esc(s); });
    await s.step('views', async () => { const o = s.page.getByLabel('Task view').locator('label,button,.ant-segmented-item'); const c = await o.count(); for (let i = 1; i < c; i++) { await o.nth(i).click(); await s.shot('tasks-view-' + (await o.nth(i).innerText()).replace(/\W+/g, '-')); } });
    await s.done();
  },
  async schedule() {
    const s = await open({ persona: 'lead', set, dark }); await s.home(); await s.sidebar('schedule'); await s.shot('schedule-week');
    for (const v of ['Month', 'Agenda', 'Day']) await s.step(v, async () => { const e = s.page.locator('.ant-segmented-item', { hasText: v }).first(); if (!(await e.isVisible())) return; await e.click(); await s.shot('schedule-' + v.toLowerCase()); });
    await s.step('new', async () => { await s.page.getByRole('button', { name: /New|Add/ }).first().click(); await s.shot('schedule-new-menu-or-form'); await esc(s); });
    await s.sidebar('schedule');
    await s.step('rem', async () => { await s.page.getByText('Reminders', { exact: true }).first().click(); await s.shot('reminders'); });
    await s.done();
  },
  async meetings() {
    const s = await open({ persona: 'lead', set, dark }); await s.home(); await s.sidebar('meetings'); await s.shot('meetings-list');
    await s.step('open', async () => { await s.page.getByText('Design review: courtyard elevations', { exact: false }).or(s.page.locator('main [role=listitem], main tbody tr, main li')).first().click(); await s.shot('meeting-detail'); for (const x of ['Minutes', 'Related Tasks']) { await s.page.getByText(x, { exact: true }).first().click(); await s.shot('meeting-' + x.replace(' ', '-').toLowerCase()); } });
    await s.home(); await s.sidebar('meetings');
    await s.step('new', async () => { const back = s.page.getByRole('button', { name: /Back to Meetings/ }).first(); if (await back.isVisible().catch(() => false)) await back.click(); await s.page.getByRole('button', { name: /New Meeting/ }).first().click(); await s.shot('new-meeting'); await esc(s); });
    await s.done();
  },
  async boards() {
    const s = await open({ persona: 'lead', set, dark }); await s.home(); await s.sidebar('boards'); await s.shot('boards-empty');
    await s.step('templates', async () => { await s.t('boards-templates-btn').click(); await s.shot('board-templates'); await esc(s); });
    await s.sidebar('boards');
    await s.step('new', async () => { await s.t('boards-new-btn').or(s.t('new-board-btn')).first().click(); await s.shot('new-board'); const i = s.t('new-board-name-input').or(s.page.getByRole('textbox', { name: /name/i })).first(); if (await i.isVisible()) { await i.fill('Courtyard material palette'); await s.page.keyboard.press('Enter'); const c = btn(s, 'Create Board'); if (await c.isVisible().catch(() => false)) await c.click().catch(() => {}); } await s.shot('board-open', '', { wait: 1200 }); });
    await s.step('tools', async () => { await s.t('tool-cwos-record').click(); await s.shot('board-item-picker', '', { wait: 900 }); await esc(s); });
    await s.step('share', async () => { await s.t('board-share-btn').click(); await s.shot('board-share'); await esc(s); });
    await s.done();
  },
  async chat() {
    const s = await open({ persona: 'lead', set, dark }); await s.home(); await s.nav('my_work'); await s.sidebar('chat'); await s.shot('chat', '', { wait: 900 });
    await s.step('conv', async () => { await s.t('chat-conversation').first().click(); await s.shot('chat-conversation', '', { wait: 900 }); });
    await s.step('new', async () => { await s.page.getByRole('button', { name: /^New/ }).first().click(); await s.shot('chat-new'); await esc(s); }); await s.done();
  },
  async projects() {
    const s = await open({ persona: 'owner', set, dark }); await s.home(); await s.nav('projects'); await s.shot('projects-active');
    await s.step('ctx', async () => { await s.t(`project-row-${project(1)}`).click({ button: 'right' }); await s.shot('project-context-menu'); await esc(s); });
    await s.step('new', async () => { await s.t('new-project-button').click(); await s.shot('new-project'); await s.page.getByLabel(/Project name/i).fill('Lakeside Studio'); await s.shot('new-project-filled'); await esc(s); });
    await s.home(); await s.nav('projects');
    await s.step('section', async () => { await s.t('add-section-btn').click(); await s.shot('add-section'); await esc(s); });
    for (const f of ['archived', 'trashed']) await s.step(f, async () => { await s.t(`projects-filter-${f}`).click(); await s.shot('projects-' + f); });
    await s.done();
  },
  async project() {
    const s = await open({ persona: 'lead', set, dark }); await s.openProject(1); await s.shot('work-space');
    await s.step('wsnew', async () => { await s.page.getByTestId('ws-toolbar').getByRole('button', { name: /Add/ }).first().click(); await s.shot('work-space-add-menu'); await esc(s); });
    await s.step('wsview', async () => { await s.page.getByRole('button', { name: 'Work Space sort and filter view options' }).click(); await s.shot('work-space-view-menu'); await esc(s); });
    await s.step('wsctx', async () => { await s.page.locator('[data-testid^=ws-file-row-]').first().click({ button: 'right' }); await s.shot('work-space-file-context-menu'); await esc(s); });
    await s.step('stage', async () => { await s.page.locator('[data-testid^=ws-stage-pill-]').first().click(); await s.shot('work-space-stage-picker'); await esc(s); });
    await s.step('progress', async () => { await s.page.locator('[data-testid^=ws-progress-pill-]').first().click(); await s.shot('work-space-progress-picker'); await esc(s); });
    await s.step('dash', async () => { await s.t('project-dashboard-button').click(); await s.shot('project-dashboard', '', { wait: 900 }); });
    for (const x of ['Overview', 'Project Library', 'Project Tasks', 'Project Schedule', 'Project Meetings', 'Contacts', 'Team']) await s.step(x, async () => {
      if (!(await tab(s, x).isVisible().catch(() => false)) && !(await btn(s, x).isVisible().catch(() => false))) await s.openProject(1);
      const e = s.page.getByLabel('Project destinations').getByText(x, { exact: true }).first(); await e.click(); await s.shot('project-' + x.replace('Project ', '').toLowerCase(), '', { wait: 700 }); });
    await s.step('notes', async () => { await s.openProject(1); await s.page.getByLabel('Project destinations').getByText('Overview', { exact: true }).click(); await s.t('overview-notes-view-all-btn').click(); await s.shot('notes-list'); await s.page.locator('[data-testid^=notes-list-row-]').first().click(); await s.shot('note-editor'); });
    await s.step('docs', async () => { await s.openProject(1); await s.page.getByLabel('Project destinations').getByText('Overview', { exact: true }).click(); await s.t('overview-documents-view-all-btn').click(); await s.shot('documents-browser'); });
    await s.done();
  },
  async extra() {
    const s = await open({ persona: 'owner', set, dark }); const dest = (n) => s.page.getByLabel('Project destinations').getByRole('button', { name: n }); const more = async (n) => { await s.openProject(1); await dest(/^More/).click(); await s.page.getByRole('menuitem', { name: n }).click(); };
    await s.step('more', async () => { await s.openProject(1); await dest(/^More/).click(); await s.shot('project-more-menu'); });
    for (const n of ['Contacts', 'Team']) await s.step(n, async () => { await more(n); await s.shot('project-' + n.toLowerCase(), '', { wait: 800 }); });
    await s.step('link', async () => { await s.t('add-project-linked-team-btn').click(); await s.shot('link-team-dialog'); await esc(s); });
    await s.step('wsmore', async () => { await s.openProject(1); await s.page.getByRole('button', { name: /Work Space (actions|options)|More Work Space/ }).first().click(); await s.shot('work-space-more-menu'); await esc(s); });
    await s.step('colheader', async () => { await s.t('ws-colheader-stage').first().hover(); await s.shot('work-space-column-tools'); });
    await s.step('archive', async () => { const row = (n) => s.t(`project-row-${project(n)}`); await s.nav('projects'); await row(3).click({ button: 'right' }); await s.page.getByRole('menuitem', { name: /Archive/ }).click(); await s.shot('project-archived-no-message'); await s.t('projects-filter-archived').click(); await s.shot('projects-archived-list'); for (const n of [2, 3]) if (await row(n).isVisible().catch(() => false)) { await row(n).click({ button: 'right' }); if (n === 3) await s.shot('project-archived-menu'); await s.page.getByRole('menuitem', { name: /Restore|Unarchive|Active/ }).first().click(); await s.settle(800); } await s.shot('project-restored'); });
    await s.step('storage', async () => { await s.home(); await s.page.locator('[data-testid^=home-dest-]').last().click(); await s.page.getByRole('tab', { name: /Connections/ }).click(); await s.shot('connections-storage'); await s.page.locator('main').getByRole('button', { name: /Connect|Add/ }).first().click(); await s.shot('storage-connect'); });
    await s.done();
  },
  async settings() {
    const s = await open({ persona: 'owner', set, dark }); await s.home();
    await s.step('org', async () => { await s.page.locator('[data-testid^=home-dest-]').last().click(); await s.shot('organisation-settings', '', { full: true });
      const tabs = s.page.getByRole('tab'); const c = await tabs.count(); for (let i = 1; i < c; i++) { const n = (await tabs.nth(i).innerText()).trim(); await tabs.nth(i).click(); await s.shot('org-settings-' + n.replace(/\W+/g, '-').toLowerCase(), '', { wait: 700 }); } });
    await s.home();
    for (const m of ['My Profile', 'Settings', 'Help & Guide']) await s.step(m, async () => { await s.home(); await account(s).click(); await s.page.getByRole('menuitem', { name: m }).click(); const k = m.replace(/\W+/g, '-').toLowerCase(); await s.shot('account-' + k, '', { wait: 700 });
      const tabs = s.page.getByRole('tab'); const c = Math.min(await tabs.count(), 8); for (let i = 1; i < c; i++) { const n = (await tabs.nth(i).innerText()).trim(); await tabs.nth(i).click(); await s.shot(`account-${k}-` + n.replace(/\W+/g, '-').toLowerCase()); } });
    await s.done();
  },
  async roles() {
    for (const p of (process.env.WHO ?? "view,edit,none,admin").split(",")) {
      const s = await open({ persona: p, set: set + '-' + p, dark }); await s.home(); await s.shot('home'); await s.nav('projects'); await s.shot('projects');
      if (p !== 'none') await s.step('proj', async () => { await s.openProject(1); await s.shot('work-space'); await s.page.locator('[data-testid^=ws-file-row-]').first().click({ button: 'right' }); await s.shot('file-menu'); await esc(s); await s.page.getByLabel('Project destinations').getByText('Team', { exact: true }).click(); await s.shot('project-team'); });
      await s.step('tasks', async () => { await s.sidebar('tasks'); await s.shot('tasks'); });
      await s.step('people', async () => { await s.home(); await s.nav('people'); await s.shot('people'); });
      await s.done();
    }
  },
  async auth() {
    const s = await open({ set, dark }); await s.shot('entry', '', { wait: 800 });
    await s.step('up', async () => { await s.t('entry-tab-signup').click(); await s.shot('sign-up'); });
    await s.step('forgot', async () => { await s.page.goto('/'); await s.t('forgot-password-link').click(); await s.shot('forgot-password'); });
    await s.step('bad', async () => { await s.page.goto('/'); await s.page.getByLabel(/^Email/i).first().fill('nobody@example.test'); await s.page.locator('input[type=password]').first().fill('wrong-value-1'); await s.t('auth-email-submit').click(); await s.shot('sign-in-error', '', { wait: 900 }); });
    await s.done();
  },
  async responsive() {
    for (const [w, h, m] of [[1024, 768, false], [768, 1024, true], [390, 844, true]].filter((r) => !process.env.W || +process.env.W === r[0])) {
      const s = await open({ persona: 'lead', set: `${set}-${w}`, width: w, height: h, mobile: m, dark }); await s.home(); await s.shot('home');
      await s.step('projects', async () => { await s.nav('projects'); await s.shot('projects'); await s.t(`project-row-${project(1)}`).click(); await s.shot('work-space'); });
      await s.step('dash', async () => { await s.t('project-dashboard-button').click(); await s.shot('dashboard'); });
      for (const x of ['tasks', 'schedule', 'meetings', 'boards', 'chat']) await s.step(x, async () => { await s.home(); await s.sidebar(x); await s.shot(x); });
      await s.step('task', async () => { await s.home(); await s.sidebar('tasks'); await s.t('task-row').first().click(); await s.shot('task-detail'); });
      for (const x of ['library', 'people', 'contacts']) await s.step(x, async () => { await s.home(); await s.nav(x); await s.shot(x); });
      if (w < 900) await s.step('drawer', async () => { await s.home(); await s.nav('my_work'); await s.page.getByRole('button', { name: 'Toggle workspace navigation' }).click(); await s.shot('nav-drawer'); });
      await s.done();
    }
  },
  async offline() {
    const s = await open({ persona: 'lead', set, dark }); await s.openProject(1); await s.ctx.setOffline(true); await s.page.evaluate(() => dispatchEvent(new Event('offline'))); await s.shot('work-space-offline', '', { wait: 900 });
    await s.step('tasks', async () => { await s.sidebar('tasks'); await s.shot('tasks-offline', '', { wait: 900 }); });
    await s.step('newtask', async () => { await s.page.getByRole('button', { name: /New Task/ }).first().click(); await s.shot('new-task-offline'); await esc(s); });
    await s.step('schedule', async () => { await s.sidebar('schedule'); await s.shot('schedule-offline', '', { wait: 900 }); });
    await s.ctx.setOffline(false); await s.shot('back-online', '', { wait: 1500 }); await s.done();
  }
};
await A[area]().catch((e) => { console.log(`[${set}] AREA FAILED`, String(e).slice(0, 300)); }); process.exit(0);
