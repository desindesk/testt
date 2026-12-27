import { expect, test } from '@playwright/test';
import { chosenIn, openTab, post } from './adaptive-ui-helpers';
import { explorerStudio } from './explorer-seed';

test('Tasks: my own by day, a new one is mine, and done ones are one step away', async ({ page, request }) => {
  test.setTimeout(100_000);
  await page.setViewportSize({ width: 1366, height: 768 });
  const s = await explorerStudio(page, request, 'tasks.page@ux.test');
  const day = (n: number) => page.evaluate((add) => { const d = new Date(); d.setDate(d.getDate() + add); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }, n);
  const shot = async (name: string) => { if (process.env.WALK) { await page.waitForTimeout(500); await page.screenshot({ path: `${process.env.WALK}/${name}.png` }); } };
  const { activeMembership } = await (await page.request.get('/v1/auth/bootstrap')).json();
  const mine = { assigneeMembershipIds: [activeMembership.membershipId] };
  for (const [title, due, own] of [['Order stone', -2, true], ['Book train', 0, true], ['Door list', 30, true], ['Check stair', 3, false]] as const)
    await post(page, '/v1/tasks', { title, projectId: s.projectId, dueDate: await day(due), ...(own ? mine : {}) });
  await page.goto('/my-work/tasks');
  const row = (title: string) => page.getByTestId('task-row').filter({ hasText: title });
  const group = (label: string) => page.getByTestId('task-group').and(page.getByLabel(label, { exact: true }));

  // The page says whose Tasks these are, and that is what it lists.
  await page.getByRole('heading', { level: 1, name: 'Tasks' }).hover();
  await expect(page.getByTestId('about-card')).toContainText('Tasks for you and your Teams.');
  await page.mouse.move(700, 700);
  await expect(page.getByTestId('about-card')).toHaveCount(0);
  await expect(group('Overdue')).toContainText('Order stone');
  await expect(group('Today')).toContainText('Book train');
  await expect(row('Book train')).toContainText('Today');
  await expect(group('Later')).toContainText('Door list');
  await expect(row('Check stair')).toHaveCount(0);

  // A new one is mine, so it stays in the list after a Project is chosen.
  await page.getByTestId('new-task-btn').click();
  const create = page.getByTestId('new-task-panel');
  await expect(create).toContainText('Mira Rao');
  await create.getByLabel('Title *').fill('Call the joiner');
  await create.getByRole('combobox', { name: 'Project' }).click();
  await page.locator('.ant-select-item-option', { hasText: 'Market Hall' }).click();
  await expect(chosenIn(create, 'Project')).toContainText('Market Hall');
  await shot('K3-new');
  await create.getByRole('button', { name: 'Create', exact: true }).click();
  await expect(group('No date')).toContainText('Call the joiner');
  await page.getByRole('dialog', { name: 'Task' }).getByRole('button', { name: 'Close' }).click();
  await shot('K1-mine');

  // Done from the menu, then brought back into view and marked as not done.
  await row('Book train').click({ button: 'right' });
  await shot('K2-menu');
  await page.getByRole('menuitem', { name: 'Mark as done' }).click();
  await expect(row('Book train')).toHaveCount(0);
  await page.getByRole('button', { name: 'Show 1 done Task' }).click();
  await expect(group('Done')).toContainText('Book train');
  await shot('K4-done');
  await row('Book train').click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Mark as not done' }).click();
  await expect(group('Today')).toContainText('Book train');
  await expect(page.getByTestId('toggle-done-tasks')).toHaveCount(0);

  // A Project shows all of its Tasks, by Status, and a new one there belongs to nobody yet.
  await page.goto(`/projects/${s.projectId}`);
  await openTab(page, 'project_tasks');
  await expect(row('Check stair')).toBeVisible();
  await expect(group('Not Started')).toBeVisible();
  await shot('K5-project');
  await page.getByTestId('new-task-btn').click();
  await expect(create).not.toContainText('Mira Rao');
});
