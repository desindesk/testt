import { expect, test } from '@playwright/test';
import { openTab, goHome, openModule, openProject, openSidebar, post, seedProject, shot, startOwner } from './adaptive-ui-helpers';

const localDay = (days: number) => { const d = new Date(); d.setDate(d.getDate() + days); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

test.beforeEach(async ({ page }) => {
  test.setTimeout(120_000);
  page.setDefaultTimeout(10_000);
  await page.emulateMedia({ reducedMotion: 'reduce' });
});

test('Dashboard numbers open exactly those Tasks, a deleted Task comes back, and a Task goes on a Board', async ({ page, request }, info) => {
  await startOwner(page, request, 'records.owner@links.test', 'Asha Rao', 'Links Studio');
  const { projectId } = await seedProject(page, 'Tower', ['Plan.pdf']);
  await post(page, '/v1/tasks', { title: 'Late drawings', projectId, dueDate: localDay(-3) });
  await post(page, '/v1/tasks', { title: 'Later work', projectId, dueDate: localDay(60) });
  await post(page, '/v1/boards', { name: 'Site wall' });
  await page.reload();
  await openProject(page, projectId);
  await page.getByTestId('project-dashboard-button').click();
  await page.getByRole('button', { name: 'Hide charts' }).click();
  await page.getByRole('button', { name: '1 overdue' }).click();
  await expect(page.getByText('Late drawings')).toBeVisible();
  await expect(page.getByText('Later work')).toHaveCount(0);
  await page.getByRole('button', { name: 'Clear filters' }).click();
  await expect(page.getByText('Later work')).toBeVisible();
  await page.getByTestId('project-dashboard-button').click();
  await expect(page.getByRole('button', { name: 'Show charts' })).toHaveCount(1);
  await openTab(page, 'project_tasks');

  await page.getByText('Late drawings').click();
  await page.getByRole('button', { name: 'Task actions' }).click();
  await page.getByRole('menuitem', { name: 'Add to Board' }).click();
  const dialog = page.getByTestId('add-to-board');
  await dialog.getByRole('combobox', { name: 'Board' }).click();
  await page.locator('.ant-select-item-option', { hasText: 'Site wall' }).click();
  await dialog.getByRole('button', { name: 'Add to Board' }).click();
  await expect(dialog).toContainText('Added to Site wall.');
  await shot(page, info, '01-added-to-board');
  await dialog.getByRole('button', { name: 'Done' }).click();

  await page.getByRole('button', { name: 'Task actions' }).click();
  await page.getByRole('menuitem', { name: 'Delete Task' }).click();
  await expect(page.getByText('Late drawings', { exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.getByText('Late drawings', { exact: true }).first()).toBeVisible();

  await goHome(page);
  await openSidebar(page, 'boards');
  await page.getByRole('button', { name: 'Open Site wall' }).click();
  await page.getByRole('button', { name: 'Open', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Task actions' })).toBeVisible();
});

test('an access change elsewhere does not close the page or lose typed text', async ({ page, request }) => {
  await startOwner(page, request, 'access.owner@links.test', 'Lena Roy', 'Access Studio');
  const { projectId } = await seedProject(page, 'Quay', ['Plan.pdf']);
  await page.reload();
  await openProject(page, projectId);
  await openTab(page, 'notes');
  await page.getByTestId('notes-list-new-note-btn').click();
  const title = page.getByRole('textbox', { name: /title/i }).first();
  await title.fill('Half written');
  // Creating a Team and linking it changes who may see what in this Organisation.
  const { teamId } = await post<{ teamId: string }>(page, '/v1/teams', { name: 'Site crew' });
  const before = (await (await page.request.get('/v1/auth/bootstrap')).json()) as { activeMembership: { authorizationEpoch: number } };
  await page.request.put(`/v1/projects/${projectId}/linked-teams/${teamId}`, { data: { level: 'view' } });
  const after = (await (await page.request.get('/v1/auth/bootstrap')).json()) as typeof before;
  expect(after.activeMembership.authorizationEpoch).toBeGreaterThan(before.activeMembership.authorizationEpoch);
  const read = page.waitForResponse((r) => r.url().endsWith('/v1/projects') && r.request().method() === 'GET');
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await read;
  await page.waitForTimeout(500);
  await expect(title).toHaveValue('Half written');
});

test('an Admin compares and merges a reported duplicate Contact', async ({ page, request }, info) => {
  await startOwner(page, request, 'contacts.owner@links.test', 'Mira Nair', 'Merge Studio');
  const create = (name: string, designation: string, email: string) => post(page, '/v1/contacts/people', { name, designation, companyId: null, emails: [email], phones: [] });
  await create('Ravi Kumar', 'Engineer', 'ravi@one.test');
  await create('R. Kumar', 'Site engineer', 'ravi@two.test');
  await openModule(page, 'contacts');
  await page.getByText('Ravi Kumar').first().click();
  await page.getByRole('button', { name: 'More actions for Ravi Kumar' }).click();
  await page.getByRole('menuitem', { name: 'Report duplicate…' }).click();
  await page.getByRole('combobox', { name: 'Duplicate Contact' }).click();
  await page.locator('.ant-select-item-option', { hasText: 'R. Kumar' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Report', exact: true }).click();
  await page.getByTestId('page-back').click();
  const reports = page.getByRole('region', { name: 'Reported duplicates' });
  await expect(reports).toContainText('Ravi Kumar and R. Kumar');
  await reports.getByRole('button', { name: 'Compare' }).click();
  await page.getByRole('radio', { name: 'Site engineer' }).check();
  await shot(page, info, '01-merge');
  await page.getByTestId('contact-merge').getByRole('button', { name: 'Merge…' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Merge', exact: true }).click();
  await expect(reports).toHaveCount(0);
  const { people } = (await (await page.request.get('/v1/contacts/people?lifecycle=active')).json()) as { people: Array<{ name: string; designation: string; emails: string[] }> };
  expect(people).toHaveLength(1);
  expect(people[0]).toMatchObject({ name: 'Ravi Kumar', designation: 'Site engineer', emails: ['ravi@one.test', 'ravi@two.test'] });
});

test('Project Contacts show several roles at once', async ({ page, request }) => {
  await startOwner(page, request, 'roles.owner@links.test', 'Mira Nair', 'Role Studio');
  const { projectId } = await seedProject(page, 'Courtyard House', []);
  for (const [name, projectRole] of [['Ravi Kumar', 'Structure'], ['Lena Holm', 'Landscape'], ['Omar Said', 'Client']]) {
    const { person } = await post<{ person: { id: string } }>(page, '/v1/contacts/people', { name });
    await post(page, `/v1/projects/${projectId}/contacts`, { contactKind: 'person', contactId: person.id, projectRole });
  }
  await page.goto(`/projects/${projectId}/contacts`);
  await expect(page.getByText('Omar Said')).toBeVisible();
  await page.getByTestId('project-contacts-view').click();
  await page.getByRole('combobox', { name: 'Filter by Project Role' }).click();
  for (const role of ['Structure', 'Landscape']) await page.locator('.ant-select-item-option', { hasText: role }).click();
  await page.keyboard.press('Escape');
  await expect(page.getByText('Omar Said')).toHaveCount(0);
  await expect(page.getByText('Ravi Kumar')).toBeVisible();
  await expect(page.getByText('Lena Holm')).toBeVisible();
});
