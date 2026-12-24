import crypto from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import { acceptTerms, openTab, persona, post, seedProject, shot, startOwner } from './adaptive-ui-helpers';

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const toast = (page: Page) => page.getByTestId('toast');
const fileRow = (page: Page, name: string) => page.locator('[data-row]').filter({ hasText: name }).first();
const spot = { position: { x: 90, y: 12 } };

test.beforeEach(async ({ page }) => {
  test.setTimeout(120_000);
  page.setDefaultTimeout(10_000);
  await page.setViewportSize({ width: 1440, height: 900 });
});

test('every page and open record has an address that survives a reload and Back (UX-112, 113, 114, 117, 141)', async ({ page, request }) => {
  await startOwner(page, request, 'address@ux.test', 'Asha Rao', 'Address Studio');
  const { projectId } = await seedProject(page, 'Harbour', ['Plan.pdf']);
  const { activeMembership } = (await (await page.request.get('/v1/auth/bootstrap')).json()) as { activeMembership: { membershipId: string } };
  const { task } = await post<{ task: { id: string } }>(page, '/v1/tasks', { title: 'Order glass', projectId, assigneeMembershipIds: [activeMembership.membershipId] });
  await page.goto('/my-work/tasks');
  await page.getByText('Order glass').click();
  await expect(page).toHaveURL(new RegExp(`/my-work/tasks/${task.id}$`));
  await page.reload();
  await expect(page.getByTestId('task-detail').getByLabel('Task title')).toHaveValue('Order glass');
  await page.getByTestId('global-nav-more').click();
  await page.getByRole('menuitem', { name: 'Contacts' }).click();
  await expect(page).toHaveURL(/\/contacts$/);
  await expect(page.getByTestId('global-nav-more')).toContainText('More: Contacts');
  await page.goBack();
  await expect(page.getByTestId('task-detail')).toBeVisible();

  // Settings and Help have their own menu, which leads back to the same place.
  await page.keyboard.press('Escape');
  await page.goto(`/projects/${projectId}/notes`);
  await page.getByTestId('page-help').click();
  await expect(page.getByRole('heading', { name: 'Help for Notes' })).toBeVisible();
  await expect(page.getByRole('complementary', { name: 'Workspace sidebar' })).toHaveCount(0);
  await page.getByTestId('settings-shortcuts').click();
  await expect(page).toHaveURL(/\/profile\/shortcuts$/);
  await page.getByTestId('settings-back').click();
  await expect(page).toHaveURL(new RegExp(`/projects/${projectId}/notes$`));
  await page.keyboard.press('Control+Backslash');
  await expect(page.getByLabel('Workspace sidebar')).toHaveCSS('width', '56px');
  await page.keyboard.press('Control+Backslash');
  await expect(page.getByLabel('Workspace sidebar')).toHaveCSS('width', '220px');

  // An address that names nothing gives no private detail away.
  await page.goto(`/my-work/tasks/${crypto.randomUUID()}`);
  await expect(page.getByRole('heading', { name: 'Tasks', exact: true })).toBeVisible();
  await expect(page.getByTestId('task-detail').getByLabel('Task title')).toHaveCount(0);
});

test('files: keys, Details, several at once, Hide with Undo, and opening from a browser (UX-105 to 111)', async ({ page, request, context }, info) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await startOwner(page, request, 'files@ux.test', 'Asha Rao', 'File Studio');
  const { projectId, inclusions } = await seedProject(page, 'Harbour', ['A-101.dwg', 'A-102.dwg', 'A-103.dwg', 'Brief.pdf']);
  await post(page, '/v1/sources/orgs/stages', { stages: [{ label: 'Tender', sortOrder: 0, isActive: true }] });
  await page.goto(`/projects/${projectId}/work-space`);
  await expect(page.getByTestId('ws-column-header')).toHaveCount(1);

  // The list is one tab stop. Down moves, Shift+Down adds, Space shows Details and goes on with the arrows.
  await fileRow(page, 'A-101.dwg').click(spot);
  await page.keyboard.press('ArrowDown');
  await expect(fileRow(page, 'A-102.dwg')).toBeFocused();
  await page.keyboard.press(' ');
  const details = page.getByTestId('ws-details-popover');
  await expect(details).toBeFocused();
  await expect(details).toContainText('Modified date');
  await page.keyboard.press('ArrowDown');
  await expect(details).toContainText('A-103.dwg');
  await page.keyboard.press('Escape');
  await expect(details).toHaveCount(0);
  await expect(fileRow(page, 'A-103.dwg')).toBeFocused();
  // The date is nowhere else.
  await expect(page.getByText('Modified date')).toHaveCount(0);

  // Three files, one Stage, one Undo.
  await fileRow(page, 'A-101.dwg').click(spot);
  await fileRow(page, 'A-103.dwg').click({ ...spot, modifiers: ['Shift'] });
  const bar = page.getByTestId('selection-bar');
  await expect(bar).toContainText('3 selected');
  // A browser cannot move real files, so it does not offer to.
  await expect(bar.getByRole('button', { name: 'Move' })).toHaveCount(0);
  await bar.getByRole('button', { name: /Set Stage/ }).click();
  await page.getByRole('menuitem', { name: 'Tender' }).click();
  await expect(toast(page)).toContainText('Stage set to Tender for 3 files');
  await expect(page.locator('[data-row] .ant-tag', { hasText: 'Tender' })).toHaveCount(3);
  await shot(page, info, '01-many');
  await toast(page).getByRole('button', { name: 'Undo' }).click();
  await expect(page.locator('[data-row] .ant-tag', { hasText: 'Tender' })).toHaveCount(0);

  // A filter shows as a label with its own way off, and is still there after a look at another page.
  await page.getByTestId(`ws-stage-pill-${inclusions[0]}`).click();
  await page.getByRole('option', { name: 'Tender' }).click();
  await page.getByTestId('ws-view').click();
  await page.getByRole('combobox', { name: 'Stage' }).click();
  await page.locator('.ant-select-item-option', { hasText: 'Tender' }).click();
  await page.keyboard.press('Escape');
  await expect(page.getByText('Brief.pdf')).toHaveCount(0);
  await openTab(page, 'notes');
  await openTab(page, 'work_space');
  await page.getByRole('button', { name: 'Remove filter Stage: Tender' }).click();
  await expect(fileRow(page, 'Brief.pdf')).toBeVisible();

  await fileRow(page, 'Brief.pdf').click({ ...spot, button: 'right' });
  await page.getByRole('menuitem', { name: 'More…' }).click();
  await page.getByRole('menuitem', { name: 'Hide for everyone' }).click();
  await expect(toast(page)).toContainText('Brief.pdf is hidden. The file stays in your storage.');
  await expect(page.locator('[data-row]').filter({ hasText: 'Brief.pdf' })).toHaveCount(0);
  await toast(page).getByRole('button', { name: 'Undo' }).click();
  await expect(fileRow(page, 'Brief.pdf')).toBeVisible();

  await fileRow(page, 'Brief.pdf').dblclick(spot);
  const dialog = page.getByRole('dialog', { name: 'Open “Brief.pdf”' });
  await dialog.getByRole('button', { name: 'Copy path' }).click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain('Brief.pdf');
  await expect(dialog.getByRole('button', { name: 'Open in the desktop app' })).toBeVisible();
});

test('ten Tasks in a row, then several changed at once (UX-106, 119 to 122)', async ({ page, request }) => {
  await startOwner(page, request, 'tasks@ux.test', 'Asha Rao', 'Task Studio');
  await seedProject(page, 'Harbour', ['Plan.pdf']);
  await page.goto('/my-work/tasks');
  await page.getByRole('button', { name: /New Task/ }).first().click();
  const form = page.getByRole('dialog', { name: 'New Task' });
  await form.getByRole('combobox', { name: 'Project' }).click();
  await page.locator('.ant-select-item-option', { hasText: 'Harbour' }).click();
  await form.getByRole('combobox', { name: 'Assignee' }).click();
  await page.locator('.ant-select-item-option', { hasText: 'Asha Rao' }).click();
  await page.keyboard.press('Escape');
  for (let n = 1; n <= 10; n += 1) {
    await form.getByLabel('Title *').fill(`Check ${n}`);
    await form.getByRole('button', { name: 'Create and add another' }).click();
    await expect(form.getByLabel('Title *')).toHaveValue('');
    await expect(form.getByLabel('Title *')).toBeFocused();
  }
  await form.getByRole('button', { name: 'Close' }).click();
  const { tasks } = (await (await page.request.get('/v1/tasks')).json()) as { tasks: Array<{ title: string; projectName: string | null }> };
  expect(tasks.map((t) => t.title).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))).toEqual(Array.from({ length: 10 }, (_, i) => `Check ${i + 1}`));
  expect(tasks.every((t) => t.projectName === 'Harbour')).toBe(true);
  await expect(page.locator('thead')).toHaveCount(1);

  const row = (title: string) => page.getByRole('row', { name: title, exact: true });
  // The circle finishes a Task, and Undo brings it back.
  await row('Check 1').getByRole('checkbox', { name: 'Done: Check 1' }).click();
  await expect(row('Check 1')).toHaveCount(0);
  await toast(page).getByRole('button', { name: 'Undo' }).click();
  await expect(row('Check 1')).toBeVisible();

  await row('Check 2').click({ modifiers: ['Control'], position: { x: 250, y: 10 } });
  await row('Check 3').click({ modifiers: ['Control'], position: { x: 250, y: 10 } });
  const bar = page.getByTestId('selection-bar');
  await expect(bar).toContainText('2 selected');
  await bar.getByRole('button', { name: /Priority/ }).click();
  await page.getByRole('menuitem', { name: 'High' }).click();
  await expect(row('Check 2')).toContainText('High');
  await expect(row('Check 3')).toContainText('High');
  await expect(row('Check 4')).not.toContainText('High');
});

test('Month calendar: four, five and six weeks, leap day, year end, and creating from a day (UX-124 to 128)', async ({ page, request }, info) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await startOwner(page, request, 'month@ux.test', 'Asha Rao', 'Month Studio');
  await page.clock.setFixedTime(new Date('2026-12-24T09:00:00Z'));
  await page.goto('/my-work/schedule');
  await page.getByTestId('calendar-view-month').click();
  const label = page.getByTestId('calendar-range-label');
  const days = page.getByTestId('calendar-month-view').locator('[data-date]');
  await expect(label).toHaveText('December 2026');
  await expect(days).toHaveCount(35);
  await expect(days.first()).toHaveAttribute('data-date', '2026-11-30');
  await shot(page, info, '01-december');
  const next = page.getByRole('button', { name: /^Next/ });
  await next.click();
  await expect(label).toHaveText('January 2027');
  await next.click();
  // February 2027 starts on a Monday and has 28 days: exactly four weeks.
  await expect(label).toHaveText('February 2027');
  await expect(days).toHaveCount(28);
  for (let i = 0; i < 6; i += 1) await next.click();
  // August 2027 starts on a Sunday: six weeks.
  await expect(label).toHaveText('August 2027');
  await expect(days).toHaveCount(42);
  for (let i = 0; i < 6; i += 1) await next.click();
  await expect(label).toHaveText('February 2028');
  await expect(days.and(page.locator('[data-date="2028-02-29"]'))).toHaveCount(1);
  await page.getByRole('button', { name: 'Today' }).click();
  await expect(label).toHaveText('December 2026');
  await page.getByRole('button', { name: /^Previous/ }).click();
  await expect(label).toHaveText('November 2026');
  await page.getByRole('button', { name: 'Today' }).click();

  await page.locator('[data-date="2026-12-29"]').click({ position: { x: 60, y: 80 } });
  const form = page.getByRole('dialog', { name: 'New Event' });
  await expect(form.getByRole('textbox', { name: /Starts/ })).toHaveValue(/29 Dec 2026/);
  await form.getByLabel('Title *').fill('Site walk');
  await form.getByRole('button', { name: 'Save' }).click();
  await expect(page.locator('[data-date="2026-12-29"]')).toContainText('Site walk');
  // The month and the view are still there after a look at another page.
  await next.click();
  await page.getByTestId('sidebar-tasks').click();
  await page.getByTestId('sidebar-schedule').click();
  await expect(label).toHaveText('January 2027');
  expect(errors).toEqual([]);
});

test('three things at once show two and +1, and a line of the Minutes becomes one Task (UX-126, 129)', async ({ page, request }) => {
  await startOwner(page, request, 'overlap@ux.test', 'Asha Rao', 'Overlap Studio');
  const at = (hour: number) => { const d = new Date(); d.setHours(hour, 0, 0, 0); return d.toISOString(); };
  for (const title of ['Facade', 'Structure', 'Lighting']) await post(page, '/v1/schedule', { itemKind: 'event', title, startsAt: at(11), endsAt: at(12) });
  const { item } = await post<{ item: { id: string } }>(page, '/v1/schedule', { itemKind: 'meeting', title: 'Client review', startsAt: at(15), endsAt: at(16) });
  await page.goto('/my-work/schedule');
  const week = page.getByTestId('calendar-week-view');
  await week.getByRole('button', { name: /^1 more at 11:00/ }).click();
  await expect(page.locator('.ant-popover')).toContainText(/Facade|Structure|Lighting/);
  await page.keyboard.press('Escape');

  await page.goto(`/my-work/meetings/${item.id}`);
  await page.getByRole('tab', { name: 'Minutes' }).click();
  const minutes = page.getByRole('textbox', { name: 'Minutes' });
  await minutes.click();
  await page.keyboard.type('Send stone samples');
  await page.getByRole('button', { name: 'Make Task' }).click();
  const form = page.getByRole('dialog', { name: 'New Task' });
  await expect(form.getByLabel('Title *')).toHaveValue('Send stone samples');
  await form.getByRole('button', { name: 'Create', exact: true }).click();
  await expect.poll(async () => ((await (await page.request.get('/v1/tasks')).json()) as { tasks: Array<{ title: string }> }).tasks.map((t) => t.title)).toEqual(['Send stone samples']);
  await expect(minutes).toContainText('Send stone samples');
});

test('every Board tool adds its item, and several records are added together (UX-130 to 132)', async ({ page, request }, info) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await startOwner(page, request, 'boards@ux.test', 'Asha Rao', 'Board Studio');
  for (const name of ['Harbour', 'Library', 'Museum']) await post(page, '/v1/projects', { name, idempotencyKey: crypto.randomUUID() });
  const { board } = await post<{ board: { id: string } }>(page, '/v1/boards', { name: 'Study' });
  await page.goto(`/my-work/boards/${board.id}`);
  const items = page.locator('[data-testid^="canvas-item-"]');
  await expect(page.getByTestId('visual-board-toolbar').getByRole('button')).toHaveText(['Select', 'Add record', 'Image', 'Note', 'Section', 'Text', 'More']);
  let count = 0;
  for (const tool of ['image', 'note', 'column', 'text']) {
    await page.getByTestId(`tool-${tool}`).click();
    count += 1;
    await expect(items, tool).toHaveCount(count);
  }
  await page.getByTestId('tool-more').click();
  const more = await page.locator('[role="menuitem"][data-testid^="tool-"], [data-testid^="tool-"] [role="menuitem"]').evaluateAll((els) => els.map((e) => (e.closest('[data-testid]') as HTMLElement).dataset.testid!));
  await page.keyboard.press('Escape');
  expect(more.length).toBeGreaterThanOrEqual(14);
  for (const tool of more) {
    await page.getByTestId('tool-more').click();
    await page.getByTestId(tool).click();
    if (tool !== 'tool-connector') { count += 1; await expect(items, tool).toHaveCount(count); }
  }
  await page.getByTestId('tool-cwos-record').click();
  const picker = page.getByRole('dialog', { name: 'Add records' });
  for (const name of ['Harbour', 'Library', 'Museum']) await picker.getByRole('checkbox', { name: new RegExp(`^${name}`) }).check();
  await picker.getByRole('button', { name: 'Add 3' }).click();
  await expect(items).toHaveCount(count + 3);
  await shot(page, info, '01-tools');
  await page.reload();
  await expect(items).toHaveCount(count + 3);

  await page.goto('/my-work/boards');
  const card = page.getByTestId(`visual-board-card-${board.id}`);
  await expect(card.locator('svg rect').first()).toBeAttached();
  await expect(card).not.toContainText('Harbour');
  await card.getByRole('button', { name: 'Actions for Study' }).click();
  await page.getByRole('menuitem', { name: 'Move to Trash' }).click();
  await expect(card).toHaveCount(0);
  await toast(page).getByRole('button', { name: 'Undo' }).click();
  await expect(card).toBeVisible();
  await card.getByRole('button', { name: 'Open Study', exact: true }).first().click();
  await expect(page.getByTestId('visual-board-canvas')).toBeVisible();
  expect(errors).toEqual([]);
});

test('Keep at top heads the Notes for everyone, and is linked from About (UX-116)', async ({ page, request }) => {
  await startOwner(page, request, 'kept@ux.test', 'Asha Rao', 'Kept Studio');
  const { projectId } = await seedProject(page, 'Harbour', ['Plan.pdf']);
  for (const title of ['Brief', 'Second', 'Third']) await post(page, `/v1/projects/${projectId}/notes`, { title, content: '<p>x</p>' });
  await page.goto(`/projects/${projectId}/notes`);
  const names = page.locator('[data-testid^="notes-list-row-"]');
  await expect(names.first()).toContainText('Third');
  await page.getByRole('button', { name: 'Actions for Brief' }).click();
  await page.getByRole('menuitem', { name: 'Keep at top' }).click();
  await expect(names.first()).toContainText('Brief');
  await openTab(page, 'about');
  await page.getByTestId('about-kept').getByRole('button', { name: /Brief/ }).click();
  await expect(page.getByTestId('note-title-input')).toHaveValue('Brief');
});

test('Remind me later makes a normal Reminder, and Billing asks for nothing it cannot keep (UX-138, 142)', async ({ page, request }) => {
  await startOwner(page, request, 'later@ux.test', 'Asha Rao', 'Later Studio');
  const { activeOrganisation } = (await (await page.request.get('/v1/orgs/current')).json()) as { activeOrganisation: { orgId: string } };
  await request.post('/__test/seed-notification', { data: { orgId: activeOrganisation.orgId, recipientEmail: 'later@ux.test', title: 'Tender is due', body: 'Friday', category: 'task_assignment' } });
  await page.goto('/notifications');
  const actions = page.getByRole('button', { name: /^Actions for/ }).first();
  await actions.click();
  await page.getByRole('menuitem', { name: 'Remind me tomorrow' }).click();
  await expect(toast(page)).toContainText('Reminder set for');
  const { upcoming } = (await (await page.request.get('/v1/reminders')).json()) as { upcoming: Array<{ description: string; localDate?: string }> };
  expect(upcoming).toHaveLength(1);

  await page.goto('/org-settings/billing');
  const billing = page.getByTestId('org-subscription-billing-panel');
  await expect(billing).toContainText('Online payment is coming. Contact us to change your plan.');
  await expect(billing.getByRole('textbox')).toHaveCount(0);
  await expect(billing).not.toContainText(/Tax ID|PROD-BILL|MVP/);
  expect(iso(new Date())).toMatch(/^\d{4}/);
});

test('a long list comes back to the same place, and someone who cannot edit a Task can ask to reassign it (UX-117, 123)', async ({ browser, page, request }, info) => {
  await startOwner(page, request, 'scroll@ux.test', 'Asha Rao', 'Scroll Studio');
  const { activeMembership } = (await (await page.request.get('/v1/auth/bootstrap')).json()) as { activeMembership: { orgId: string; membershipId: string } };
  const mine = { assigneeMembershipIds: [activeMembership.membershipId] };
  for (let n = 1; n <= 45; n += 1) await post(page, '/v1/tasks', { title: `Row ${n}`, ...mine });
  await page.goto('/my-work/tasks');
  await page.getByText('Row 40', { exact: true }).scrollIntoViewIfNeeded();
  const top = await page.evaluate(() => window.scrollY || document.querySelector('main')!.scrollTop);
  expect(top).toBeGreaterThan(200);
  // By keyboard, because a click on the sidebar first scrolls the page up to it.
  await page.keyboard.press('Alt+Shift+4');
  await expect(page.getByTestId('visual-boards-home')).toBeVisible();
  await page.goBack();
  await expect.poll(async () => Math.abs((await page.evaluate(() => window.scrollY || document.querySelector('main')!.scrollTop)) - top)).toBeLessThan(60);

  // A second person, who is given a Task in a Project they cannot open.
  await post(page, `/v1/orgs/${activeMembership.orgId}/invite`, { email: 'maya@ux.test' });
  const { invitationToken } = (await (await request.get('/__test/outbox-latest?topic=send_org_invitation&recipient=maya%40ux.test')).json()) as { invitationToken: string };
  await persona(request, 'maya@ux.test', 'Maya Iyer');
  const context = await browser.newContext({ baseURL: info.project.use.baseURL });
  const maya = await context.newPage();
  await maya.goto(`/?invite=${encodeURIComponent(invitationToken)}`);
  await maya.getByTestId('invite-signin-btn').click();
  await maya.getByTestId('auth-provider-google').click();
  await acceptTerms(maya);
  await maya.getByTestId('accept-invitation-btn').click();
  await expect(maya.getByTestId('home-workspace')).toBeVisible();
  const { members } = (await (await page.request.get('/v1/people/members')).json()) as { members: Array<{ membershipId: string; displayName: string }> };
  const { projectId } = await seedProject(page, 'Harbour', ['Plan.pdf']);
  await post(page, '/v1/tasks', { title: 'Survey quay', projectId, assigneeMembershipIds: [members.find((m) => m.displayName === 'Maya Iyer')!.membershipId] });
  await maya.goto('/my-work/tasks');
  await maya.getByText('Survey quay').click();
  await maya.getByRole('button', { name: /Ask to reassign/ }).click();
  await shot(maya, info, '01-ask');
  await maya.getByTestId('task-detail').getByRole('button', { name: /^(Send|Ask|Send request)$/ }).click();
  await expect(maya.getByTestId('task-detail')).toContainText('Reassignment requested');
  await context.close();
});
