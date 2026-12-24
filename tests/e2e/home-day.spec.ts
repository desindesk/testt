import { expect, test } from '@playwright/test';
import { post, startOwner } from './adaptive-ui-helpers';

test('Home starts with the first Project, then says what the day holds, and hides what AI would need', async ({ page, request }) => {
  test.setTimeout(90_000);
  await startOwner(page, request, 'home.day@ux.test', 'S. Asha Rao', 'Day Studio');
  await expect(page.getByTestId('home-greeting')).toHaveText(/, Asha\.$/);
  await expect(page.getByTestId('home-day-line')).toHaveCount(0);
  // This server has no AI service: a plain search, without a robot and without a paper clip that cannot be used.
  const search = page.getByTestId('ask-search-composer-home');
  await expect(search.locator('.anticon-search')).toBeVisible();
  await expect(search.locator('.anticon-robot')).toHaveCount(0);
  await expect(page.getByTestId('composer-attach')).toHaveCount(0);
  await expect(page.getByTestId('home-dest-my_work')).toHaveAttribute('title', /^Your own files, Tasks and Schedule/);
  await page.getByTestId('guide-skip-btn').click();
  await expect(page.getByTestId('home-first-project')).toHaveClass(/ant-btn-primary/);

  const { activeMembership } = (await (await page.request.get('/v1/auth/bootstrap')).json()) as { activeMembership: { membershipId: string } };
  const day = (n: number) => page.evaluate((add) => { const d = new Date(); d.setDate(d.getDate() + add); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }, n);
  for (const [title, due] of [['Send plans', 0], ['Order stone', 0], ['Check stair', -2]] as const) await post(page, '/v1/tasks', { title, dueDate: await day(due), assigneeMembershipIds: [activeMembership.membershipId] });
  const start = await page.evaluate(() => { const d = new Date(); d.setDate(d.getDate() + 1); d.setHours(11, 0, 0, 0); return d.toISOString(); });
  await post(page, '/v1/schedule', { itemKind: 'meeting', title: 'Client review', startsAt: start, endsAt: new Date(Date.parse(start) + 3_600_000).toISOString() });
  await page.reload();
  const line = page.getByTestId('home-day-line');
  await expect(line).toHaveText(/2 Tasks due today·1 Task overdue·Client review\stomorrow, 11:00/);
  await line.getByRole('button', { name: '2 Tasks due today' }).click();
  await expect(page.getByText('Order stone')).toBeVisible();
  await expect(page.getByText('Check stair')).toHaveCount(0);
  await page.goto('/');
  await line.getByRole('button', { name: /Client review/ }).click();
  await expect(page.getByRole('heading', { name: 'Client review' })).toBeVisible();
});
