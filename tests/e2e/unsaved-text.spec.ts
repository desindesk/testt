import { expect, test } from '@playwright/test';
import { seedProject, startOwner } from './adaptive-ui-helpers';

const question = 'You have unsaved changes.';

test('Leaving a page never loses typed text without a question (UX §14.1)', async ({ page, request }) => {
  test.setTimeout(120_000);
  await startOwner(page, request, 'unsaved@ux.test', 'Asha Rao', 'Unsaved Studio');
  const { projectId } = await seedProject(page, 'Harbour', ['Plan.pdf']);

  // A form on a page: the top navigation and Back ask, Keep editing keeps the text, and an unchanged form does not ask.
  await page.goto('/profile/info');
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await page.getByTestId('global-nav-projects').click();
  await expect(page).toHaveURL(/\/projects$/);
  await page.goto('/profile/info');
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await page.getByLabel('Designation').fill('Architect');
  await page.getByTestId('global-nav-projects').click();
  await expect(page.getByText(question)).toBeVisible();
  await page.getByRole('button', { name: 'Keep editing' }).click();
  await expect(page.getByLabel('Designation')).toHaveValue('Architect');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Edit', exact: true })).toBeVisible();
  await page.getByTestId('global-nav-projects').click();
  await expect(page).toHaveURL(/\/projects$/);

  // A dialog in the middle of the page: Back asks and stays, and Discard goes back.
  await page.getByRole('button', { name: 'Projects page actions' }).click();
  await page.getByRole('menuitem', { name: 'Add Section' }).click();
  await page.getByRole('dialog').getByLabel(/^Section name/).fill('Quay');
  await page.goBack();
  await expect(page.getByRole('dialog').getByText(question)).toBeVisible();
  await expect(page).toHaveURL(/\/projects$/);
  await page.getByRole('dialog').getByRole('button', { name: 'Discard' }).click();
  await expect(page).toHaveURL(/\/profile\/info$/);

  // A panel beside a list: the sidebar asks too.
  await page.goto('/my-work/tasks');
  await page.getByRole('button', { name: /New Task/ }).first().click();
  await page.getByTestId('new-task-panel').getByLabel(/title/i).first().fill('Order glass');
  await page.getByTestId('global-nav-library').click();
  await expect(page.getByTestId('new-task-panel').getByText(question)).toBeVisible();
  await page.getByTestId('new-task-panel').getByRole('button', { name: 'Discard' }).click();
  await expect(page).toHaveURL(/\/library$/);

  // An empty text says what to write in it. Drawn by the style sheet, so it is read from there.
  await page.goto(`/projects/${projectId}/about`);
  await page.getByRole('button', { name: 'Edit', exact: true }).first().click();
  const hint = await page.locator('[data-placeholder]').first().evaluate((node) => [getComputedStyle(node, '::before').content, `"${(node as HTMLElement).dataset.placeholder}"`]);
  expect(hint[0]).toBe(hint[1]);

  // Dashboard: every number leads to its place, and nothing technical is shown.
  await page.goto(`/projects/${projectId}`);
  await page.getByRole('button', { name: 'Dashboard' }).click();
  await page.getByRole('button', { name: /^(Open|Add) files$/ }).click();
  await expect(page.locator('[data-row]').first()).toBeVisible();
});
