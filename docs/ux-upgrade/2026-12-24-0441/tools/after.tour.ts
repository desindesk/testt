import { test, type Page } from '@playwright/test';
import path from 'node:path';
import { seedStudio } from './seed';

const root = path.resolve('docs/ux-upgrade/2026-12-24-0441/evidence');
const failed: string[] = [];
const snapTo = (folder: string, suffix: string) => async (page: Page, name: string, run?: () => Promise<unknown>) => {
  try { await run?.(); await page.waitForTimeout(400); } catch (e) { failed.push(`${name}: ${String(e).split('\n')[0]}`); }
  await page.screenshot({ path: `${root}/${folder}/${name}-${suffix}.png` });
};
const snap = snapTo('after', 'after');
const start = async (page: Page, request: Parameters<typeof seedStudio>[1], size = { width: 1440, height: 900 }) => {
  await page.setViewportSize(size);
  page.setDefaultTimeout(6000);
  const { projectId } = await seedStudio(page, request);
  return projectId;
};
const row = (page: Page, name: string) => page.locator('[data-row]').filter({ hasText: name }).first();
const menu = async (page: Page, name: string, item: RegExp) => { await row(page, name).click({ button: 'right' }); await page.getByRole('menuitem', { name: item }).first().click(); };
test.afterEach(() => { console.log('NOT REACHED\n' + failed.join('\n')); });

test('files', async ({ page, request }) => {
  const projectId = await start(page, request);
  const ws = `/projects/${projectId}/work-space`;
  await page.goto('/'); await snap(page, 'UX-136-home-hint');
  await page.goto('/projects'); await snap(page, 'UX-137-projects');
  await snap(page, 'UX-102-new-project', () => page.getByRole('button', { name: /New Project/ }).first().click());
  await page.goto(ws);
  await snap(page, 'UX-106-work-space', () => page.getByText('A-101 Ground floor.dwg').first().waitFor());
  await page.reload();
  await snap(page, 'UX-112-reload-keeps-the-page', () => page.getByText('A-101 Ground floor.dwg').first().waitFor());
  await snap(page, 'UX-105-view-panel', () => page.getByTestId('ws-view').click());
  await page.keyboard.press('Escape');
  await snap(page, 'UX-108-selection-bar', async () => { await row(page, 'A-101 Ground floor.dwg').click({ position: { x: 90, y: 12 } }); await row(page, 'A-201 Sections.dwg').click({ modifiers: ['Shift'], position: { x: 90, y: 12 } }); });
  await page.keyboard.press('Escape');
  await snap(page, 'UX-107-file-details', async () => { await row(page, 'A-101 Ground floor.dwg').click({ position: { x: 90, y: 12 } }); await page.keyboard.press(' '); });
  await page.keyboard.press('Escape');
  await snap(page, 'UX-109-hide-with-undo', () => menu(page, 'Material board.psd', /^Hide/));
  await snap(page, 'UX-111-open-in-browser', () => row(page, 'Client brief.pdf').dblclick({ position: { x: 90, y: 12 } }));
  await page.keyboard.press('Escape');
  await snap(page, 'UX-115-more-panel', () => page.getByRole('button', { name: 'More Project destinations' }).click());
  await page.goto(`/projects/${projectId}/about`); await snap(page, 'UX-116-about');
  await page.goto(`/projects/${projectId}/notes`); await snap(page, 'UX-116-notes');
  await page.goto(`/projects/${projectId}/documents`); await snap(page, 'UX-116-documents');
  await page.goto(`/projects/${projectId}/dashboard`); await snap(page, 'UX-118-dashboard', () => page.waitForTimeout(800));
  await page.goto('/library'); await snap(page, 'UX-151-library-empty');
});

test('work', async ({ page, request }) => {
  await start(page, request);
  await page.goto('/my-work/tasks');
  await snap(page, 'UX-119-tasks', () => page.getByText('Issue tender drawings').first().waitFor());
  await snap(page, 'UX-121-many-tasks', async () => { const rows = page.locator('[data-row]'); await rows.nth(0).click({ modifiers: ['Control'], position: { x: 250, y: 10 } }); await rows.nth(1).click({ modifiers: ['Control'], position: { x: 250, y: 10 } }); });
  await page.reload();
  await snap(page, 'UX-120-new-task', () => page.getByRole('button', { name: /New Task/ }).first().click());
  await page.goto('/my-work/tasks');
  await snap(page, 'UX-123-task-detail', () => page.getByText('Issue tender drawings').first().click());
  await page.goto('/my-work/schedule');
  await snap(page, 'UX-126-week-overlap', () => page.waitForTimeout(600));
  await snap(page, 'UX-125-month-calendar', () => page.getByTestId('calendar-view-month').click());
  await snap(page, 'UX-124-new-menu', () => page.getByTestId('schedule-new').click());
  await snap(page, 'UX-128-new-event', () => page.getByRole('menuitem', { name: 'Event' }).click());
  await page.goto('/my-work/schedule');
  await snap(page, 'UX-152-reminders', () => page.getByRole('radio', { name: 'Reminders' }).or(page.getByRole('tab', { name: 'Reminders' })).first().click());
  await page.goto('/my-work/meetings');
  await snap(page, 'UX-128-new-meeting', () => page.getByRole('button', { name: /New Meeting/ }).first().click());
  await page.goto('/my-work/meetings');
  await snap(page, 'UX-129-minutes', () => page.getByText('Client meeting').first().click());
});

test('places', async ({ page, request }) => {
  await start(page, request);
  await page.goto('/people'); await snap(page, 'UX-113-top-bar-people', () => page.getByText('Asha Rao').nth(1).waitFor());
  await snap(page, 'UX-133-members', () => page.getByRole('button', { name: /Manage Members/ }).click());
  await page.goto('/contacts'); await snap(page, 'UX-134-contacts');
  await snap(page, 'UX-134-add-person', () => page.getByRole('button', { name: /Add Person/ }).click());
  const { boards } = (await (await page.request.get('/v1/visual-boards')).json()) as { boards: Array<{ id: string; name: string }> };
  for (const [i, board] of boards.entries()) for (const [n, kind, color] of [[0, 'sticky_note', '#FFF4C4'], [1, 'image', null], [2, 'swatch', '#A184E3'], [3, 'note', null], [4, 'text', null]] as const) {
    await page.request.post(`/v1/visual-boards/${board.id}/items`, { data: { kind, x: 40 + ((n * 2 + i) % 5) * 250, y: 40 + (n % 3) * 170, width: 220, height: 130, payload: { title: 'Study', text: 'Study', color, hex: color } } });
  }
  await page.goto('/my-work/boards'); await snap(page, 'UX-130-boards', () => page.waitForTimeout(600));
  await snap(page, 'UX-132-templates', () => page.getByTestId('boards-templates-btn').click());
  await page.keyboard.press('Escape');
  await snap(page, 'UX-131-board-editor', async () => { await page.locator('.cw-board-card-open').first().click(); await page.waitForTimeout(800); });
  await snap(page, 'UX-131-more-tools', () => page.getByTestId('tool-more').click());
  await page.keyboard.press('Escape');
  await snap(page, 'UX-132-record-picker', async () => { await page.getByTestId('tool-cwos-record').click(); await page.getByTestId('record-picker-list').getByRole('checkbox').first().check(); });
  await page.goto('/');
  await snap(page, 'UX-135-search', async () => { const f = page.getByRole('textbox', { name: 'Ask or search workspace' }); await f.fill('Courtyard'); await f.press('Enter'); await page.waitForTimeout(1500); });
  await snap(page, 'UX-136-nothing-found', async () => { const f = page.getByRole('textbox', { name: 'Ask or search workspace' }); await f.fill('zzqx'); await f.press('Enter'); await page.waitForTimeout(1500); });
  await page.goto('/profile/preferences'); await snap(page, 'UX-140-general');
  await page.goto('/profile/notifications'); await snap(page, 'UX-140-notifications');
  await page.goto('/profile/shortcuts'); await snap(page, 'UX-140-shortcuts');
  await page.goto('/profile/security'); await snap(page, 'UX-139-sessions');
  await page.goto('/help'); await snap(page, 'UX-141-help');
  await page.goto('/my-work/tasks'); await snap(page, 'UX-141-help-for-this-page', () => page.getByTestId('page-help').click());
  await page.goto('/org-settings/connections'); await snap(page, 'UX-101-connections');
  await page.goto('/org-settings/billing'); await snap(page, 'UX-142-billing');
  const { activeMembership } = (await (await page.request.get('/v1/auth/bootstrap')).json()) as { activeMembership: { orgId: string } };
  await request.post('/__test/seed-notification', { data: { orgId: activeMembership.orgId, recipientEmail: 'asha.rao@meridian.test', title: 'Task assigned: Issue tender drawings', body: 'Due tomorrow in Courtyard House.', category: 'task_assignment' } });
  await page.goto('/projects'); await snap(page, 'UX-138-notifications', async () => { await page.getByRole('button', { name: /^Notifications/ }).first().click(); await page.getByRole('region', { name: 'Notification Centre' }).getByRole('button', { name: /^Actions for/ }).first().click(); });
});

const everyPage = (projectId: string): Array<[string, string]> => [['home', '/'], ['my-projects', '/my-work/my_projects'], ['projects', '/projects'], ['work-space', `/projects/${projectId}/work-space`], ['about', `/projects/${projectId}/about`], ['dashboard', `/projects/${projectId}/dashboard`],
  ['tasks', '/my-work/tasks'], ['schedule', '/my-work/schedule'], ['meetings', '/my-work/meetings'], ['boards', '/my-work/boards'], ['library', '/library'], ['people', '/people'], ['contacts', '/contacts'], ['chat', '/chat'], ['notifications', '/notifications'], ['settings', '/profile/preferences'], ['billing', '/org-settings/billing'], ['help', '/help']];

test('dark', async ({ page, request }) => {
  const projectId = await start(page, request);
  await page.emulateMedia({ colorScheme: 'dark' });
  for (const [name, url] of everyPage(projectId)) { await page.goto(url); await snapTo('dark', 'dark')(page, name, () => page.waitForTimeout(500)); }
});

test.describe(() => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });
  test('phone', async ({ page, request }) => {
  const projectId = await start(page, request, { width: 390, height: 844 });
  const phone = snapTo('mobile', 'phone');
  for (const [name, url] of everyPage(projectId)) {
    await page.goto(url);
    await phone(page, name, () => page.waitForTimeout(500));
    const wide = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    if (wide > 0) failed.push(`${name}: the page is ${wide} px too wide`);
  }
  await page.goto(`/projects/${projectId}/work-space`);
  await phone(page, 'work-space-details', () => row(page, 'A-101 Ground floor.dwg').click({ position: { x: 90, y: 12 } }));
});
});
