import { expect, test } from '@playwright/test';
import { post, startOwner } from './adaptive-ui-helpers';

test('Meetings: says who has not been told, who is in it, one Make Task, one way back, and where minutes are missing', async ({ page, request }) => {
  test.setTimeout(100_000);
  await page.setViewportSize({ width: 1366, height: 768 });
  await startOwner(page, request, 'meetings.page@ux.test', 'Asha Rao', 'Meetings Studio');
  const at = (days: number, hour: number) => page.evaluate(([d, h]) => { const t = new Date(); t.setDate(t.getDate() + d!); t.setHours(h!, 0, 0, 0); return t.toISOString(); }, [days, hour]);
  const guest = (email: string) => ({ kind: 'external', email, role: 'required' });
  const make = async (title: string, day: number, participants: unknown[]) => post(page, '/v1/schedule', { itemKind: 'meeting', title, startsAt: await at(day, 10), endsAt: await at(day, 11), participants });
  await make('Client review', 1, [guest('ravi@guest.test')]);
  await make('Focus time', 2, []);
  await make('Kick-off', -3, [guest('ravi@guest.test'), guest('mina@guest.test')]);
  const shot = async (name: string) => { if (process.env.WALK) { await page.waitForTimeout(400); await page.screenshot({ path: `${process.env.WALK}/${name}.png` }); } };
  // The name of the Project stands in the row only when the title does not say it.
  const { projectId } = await post<{ projectId: string }>(page, '/v1/projects', { name: 'Pier House', idempotencyKey: crypto.randomUUID() });
  for (const title of ['Pier House: site walk', 'Steel order']) await post(page, '/v1/schedule', { itemKind: 'meeting', title, projectId, startsAt: await at(1, 14), endsAt: await at(1, 15), participants: [] });
  await page.goto('/my-work/meetings');
  const row = (title: string) => page.getByRole('main').getByRole('button').filter({ hasText: title });

  // The day is said once, above its Meetings.
  const days = page.getByRole('region', { name: 'Upcoming' }).getByRole('heading', { level: 3 });
  await expect(days).toHaveText([/^Tomorrow, \w+day \d+ \w+( \d+)? 3$/, /^\w+day \d+ \w+( \d+)? 1$/]);
  await expect(row('Client review')).toContainText('10:00 – 11:00');
  await expect(row('Client review')).not.toContainText('Tomorrow');
  await expect(row('Steel order')).toContainText('· Pier House');
  await expect(row('Pier House: site walk')).not.toContainText('· Pier House');
  await expect(row('Client review')).toContainText('You and ravi@guest.test');
  await expect(row('Client review')).toContainText('Not invited yet');
  await expect(row('Focus time')).toContainText('Only you');
  await expect(row('Focus time')).not.toContainText('Not invited yet');
  await expect(row('Kick-off')).toContainText('You and 2 others');
  await expect(row('Kick-off')).toContainText('No minutes yet');
  await expect(row('Kick-off')).not.toContainText('Not invited yet');
  await shot('X1-list');

  await row('Client review').click();
  await expect(page.getByTestId('not-invited')).toHaveText('1 person has not been invited yet.');
  await expect(page.getByRole('button', { name: 'Send invitations…' })).toBeVisible();
  await expect(page.getByRole('button', { name: /Create Task/ })).toHaveCount(0);
  await shot('X2-open');
  // Without a line it starts an empty Task.
  await page.getByRole('button', { name: 'Make Task' }).click();
  await expect(page.getByRole('dialog', { name: 'New Task' }).getByLabel('Title *')).toHaveValue('');
  await page.keyboard.press('Escape');
  // With one it takes the line, in the Agenda as well.
  await page.getByRole('textbox', { name: 'Agenda' }).click();
  await page.keyboard.type('Choose the stone');
  await page.getByRole('button', { name: 'Make Task' }).click();
  await expect(page.getByRole('dialog', { name: 'New Task' }).getByLabel('Title *')).toHaveValue('Choose the stone');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Discard' }).click();

  // Once sent, nothing is owed.
  await page.getByRole('button', { name: 'Send invitations…' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Send', exact: true }).click();
  await expect(page.getByTestId('not-invited')).toHaveCount(0);
  await page.getByRole('button', { name: 'Meetings', exact: true }).last().click();
  await expect(row('Client review')).not.toContainText('Not invited yet');

  // A past one keeps sending in the menu. Its mark goes when something is written.
  await row('Kick-off').click();
  await expect(page.getByRole('button', { name: 'Send invitations…' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Meeting actions' }).click();
  await expect(page.getByRole('menuitem', { name: 'Send invitations…' })).toBeVisible();
  await page.keyboard.press('Escape');
  await page.getByRole('textbox', { name: 'Minutes' }).click();
  await page.keyboard.type('We start in May.');
  await expect(page.getByText('Saved', { exact: true })).toBeVisible();
  await shot('X3-past');
  await page.goto('/my-work/meetings');
  await expect(row('Kick-off')).toBeVisible();
  await expect(row('Kick-off')).not.toContainText('No minutes yet');
});
