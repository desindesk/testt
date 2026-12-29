import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import { post } from './adaptive-ui-helpers';
import { explorerStudio, workspaceFiles } from './explorer-seed';

/** A studio with something on every page, and each page with its name and what its search says. */
async function studio(page: Page, request: APIRequestContext, email: string) {
  const s = await explorerStudio(page, request, email);
  await workspaceFiles(page);
  const { activeMembership } = await (await page.request.get('/v1/auth/bootstrap')).json();
  const mine = { assigneeMembershipIds: [activeMembership.membershipId] };
  for (const [title, priority] of [['Order stone', 'high'], ['Door list', 'medium']] as const) await post(page, '/v1/tasks', { title, projectId: s.projectId, priority, dueDate: '2030-05-02', ...mine });
  for (const name of ['Asha Khan', 'Balu Raman']) await post(page, '/v1/contacts/people', { name, designation: 'Joiner', phones: ['+91 98000 10001'], emails: [] });
  for (const name of ['Facade ideas', 'Colours']) await post(page, '/v1/boards', { name });
  for (const title of ['Colour of the gate', 'Permit']) await post(page, `/v1/projects/${s.projectId}/notes`, { title, content: 'Written on site.' });

  const project = `/projects/${s.projectId}`;
  const places: Array<[path: string, name: string, search: string]> = [
    ['/projects', 'Projects', 'Search Projects'], ['/workspace', 'My Work', 'Search files and folders'], ['/workspace/others', 'Others', 'Search files and folders'],
    ['/library', 'Library', 'Search Library'], ['/my-work/boards', 'Boards', 'Search Boards'], ['/my-work/tasks', 'Tasks', 'Search Tasks'],
    ['/my-work/schedule', 'Schedule', 'Search Schedule'], ['/my-work/meetings', 'Meetings', 'Search Meetings'],
    ['/people', 'People', 'Search Members'], ['/people/teams', 'People', 'Search Teams'], ['/people/manage', 'Manage Members', 'Search by name or email'],
    ['/contacts', 'Contacts', 'Search people'], ['/contacts/companies', 'Contacts', 'Search Companies'], ['/help', 'Help & Guides', 'Search Help'],
    [project, 'Project Files', 'Search files and folders'], [`${project}/tasks`, 'Project Tasks', 'Search Tasks'], [`${project}/meetings`, 'Project Meetings', 'Search Meetings'],
    [`${project}/library`, 'Project Library', 'Search Library'], [`${project}/schedule`, 'Project Schedule', 'Search Schedule'], [`${project}/team`, 'Project Team', 'Search everything'],
    [`${project}/contacts`, 'Contacts', 'Search Project Contacts'], [`${project}/notes`, 'Notes', 'Search Notes'], [`${project}/documents`, 'Documents', 'Search Documents'], [`${project}/settings`, 'Project Settings', 'Search everything']
  ];
  return { project, places };
}

test('Every page has one layout: name at the left, tools at the right, and one search in the header', async ({ page, request }) => {
  test.setTimeout(150_000);
  await page.setViewportSize({ width: 1366, height: 768 });
  const { places } = await studio(page, request, 'layout@ux.test');
  const at: Record<string, { left: number; right: number }> = {};
  for (const [path, name, search] of places) {
    await page.goto(path);
    const head = page.locator('.cw-page-head');
    await expect(head.getByRole('heading', { name, exact: true }), path).toBeVisible();
    await expect(head, path).toHaveCount(1);
    // One search field, always the same one.
    await expect(page.locator('#cw-header-search'), path).toHaveAttribute('aria-label', search);
    await expect(page.getByRole('main').getByRole('searchbox'), path).toHaveCount(0);
    const tools = head.locator('.cw-page-tools');
    if (await tools.count()) {
      const [title, box] = [(await head.locator('.cw-page-title').boundingBox())!, (await tools.boundingBox())!];
      const frame = (await head.boundingBox())!;
      expect(Math.abs(box.y + box.height / 2 - (title.y + title.height / 2)), `${path}: tools beside the name`).toBeLessThan(3);
      expect(Math.abs(box.x + box.width - (frame.x + frame.width)), `${path}: tools at the right`).toBeLessThan(2);
      // The main button is the first one, and icon-only buttons / ⋯ stay grouped at the right end.
      const names = await tools.locator('button:visible').evaluateAll((all) => all.map((one) => ({ text: one.textContent!.trim(), main: one.classList.contains('ant-btn-primary') })));
      expect(names.slice(1).some((one) => one.main), `${path}: ${JSON.stringify(names)}`).toBe(false);
      const firstIconOnly = names.findIndex((one) => one.text === '⋯' || !one.text);
      if (firstIconOnly >= 0) {
        expect(names.slice(firstIconOnly).every((one) => one.text === '⋯' || !one.text), `${path}: ${JSON.stringify(names)}`).toBe(true);
      }
      const secondary = head.locator('.cw-page-secondary-tools');
      if (await secondary.count()) {
        const secBox = (await secondary.boundingBox())!;
        expect(secBox.y, `${path}: secondary toolbar sits below Row 1`).toBeGreaterThanOrEqual(box.y + box.height - 2);
        expect(Math.abs(secBox.x + secBox.width - (frame.x + frame.width)), `${path}: secondary toolbar aligned flush-right`).toBeLessThan(2);
      }
      at[path] = { left: Math.round(title.x), right: Math.round(frame.x + frame.width) };
    }
    if (process.env.WALK) { await page.waitForTimeout(500); await page.screenshot({ path: `${process.env.WALK}/U${String(places.findIndex((one) => one[0] === path)).padStart(2, '0')}.png` }); }
  }
  expect(new Set(Object.values(at).map((one) => one.left)).size, JSON.stringify(at)).toBe(1);
});

test('The field in the header filters the open list, says so when nothing fits, and is empty again on the next page', async ({ page, request }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 1366, height: 768 });
  const { project } = await studio(page, request, 'layout.search@ux.test');
  const field = page.locator('#cw-header-search');
  const row = page.getByTestId('task-row');
  await page.goto('/my-work/tasks');
  await expect(row).toHaveCount(2);
  await expect(row.first()).toContainText('You');
  await expect(row.first()).not.toContainText('Mira Rao');
  await field.fill('stone');
  await expect(row).toHaveCount(1);
  await field.fill('zebra');
  await expect(page.getByText('No Task matches')).toBeVisible();
  await page.getByRole('button', { name: 'Clear search' }).click();
  await expect(row).toHaveCount(2);
  await expect(field).toHaveValue('');
  await page.goto('/my-work/boards');
  await field.fill('facade');
  await expect(page.getByTestId('boards-search-results')).toContainText('1 found');
  await expect(page.getByTestId('visual-boards-grid')).toHaveCount(0);
  await field.fill('');
  await expect(page.getByTestId('visual-boards-grid')).toBeVisible();
  await page.goto(`${project}/notes`);
  await field.fill('permit');
  await expect(page.locator('[data-testid^="notes-list-row-"]')).toHaveCount(1);
  await page.goto('/contacts');
  await field.fill('asha');
  await expect(page.locator('.cw-list-table tbody tr')).toHaveCount(1);
});

test('On a phone nothing of a page is cut off or pushed out of the screen', async ({ page, request }) => {
  test.setTimeout(150_000);
  await page.setViewportSize({ width: 390, height: 844 });
  const { places } = await studio(page, request, 'layout.phone@ux.test');
  for (const [path] of places) {
    await page.goto(path);
    await expect(page.locator('.cw-page-head')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), path).toBeLessThanOrEqual(0);
    if (process.env.WALK) { await page.waitForTimeout(300); await page.screenshot({ path: `${process.env.WALK}/P${String(places.findIndex((one) => one[0] === path)).padStart(2, '0')}.png` }); }
  }
});
