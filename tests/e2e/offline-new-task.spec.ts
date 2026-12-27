import { expect, test } from '@playwright/test';
import { startOwner } from './adaptive-ui-helpers';

test('A Task that was made and changed offline keeps the change, however slowly it is sent', async ({ page, request }) => {
  test.setTimeout(90_000);
  await startOwner(page, request, 'offline.task@explorer.test', 'Asha Rao', 'Slow Studio');
  await page.goto('/my-work/tasks');
  await expect(page.getByRole('heading', { level: 1, name: 'Tasks' })).toBeVisible();
  await page.context().setOffline(true);
  await page.evaluate(() => window.dispatchEvent(new Event('offline')));
  await expect(page.getByTestId('global-offline-indicator')).toHaveText('Offline');
  await page.getByTestId('new-task-btn').click();
  await page.getByTestId('new-task-panel').getByLabel('Title *').fill('Idea');
  await page.getByTestId('new-task-panel').getByRole('button', { name: 'Create', exact: true }).click();
  const title = page.getByRole('dialog', { name: 'Task' }).getByLabel('Task title');
  await title.fill('Idea, thought through');
  await title.press('Enter');
  const row = page.getByTestId('task-row').filter({ hasText: 'Idea, thought through' });
  await expect(row).toContainText('Saved on this device');

  // The server answers what it has before it has what is new here.
  let sent = 0;
  await page.route('**/v1/sync/push', async (route) => { sent += 1; await new Promise((done) => setTimeout(done, 2500)); await route.continue(); });
  await page.context().setOffline(false);
  await page.evaluate(() => { window.dispatchEvent(new Event('online')); window.dispatchEvent(new Event('focus')); });
  await expect.poll(() => sent).toBeGreaterThan(0);
  await page.waitForTimeout(1500);
  await expect(row).toBeVisible();
  await expect(page.getByText('no longer available to you')).toHaveCount(0);
  await expect(page.getByText('Saved on this device')).toHaveCount(0, { timeout: 20_000 });
  const { tasks } = await (await page.request.get('/v1/tasks')).json() as { tasks: Array<{ title: string }> };
  expect(tasks.map((task) => task.title)).toEqual(['Idea, thought through']);
  await page.reload();
  await expect(row).toBeVisible();
});
