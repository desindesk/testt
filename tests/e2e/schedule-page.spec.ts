import { expect, test } from '@playwright/test';
import { post, startOwner } from './adaptive-ui-helpers';

test.use({ timezoneId: 'Asia/Kolkata' });

test('Schedule: the time now, where it is, what to choose, and days in words', async ({ page, request }) => {
  test.setTimeout(100_000);
  await page.setViewportSize({ width: 1366, height: 768 });
  // Half past ten in the morning in India, today, so the hour is always in view.
  const at = (days: number, hour: number, minute = 0) => {
    const day = new Date(Date.now() + 5.5 * 3_600_000 + days * 86_400_000).toISOString().slice(0, 10);
    return new Date(`${day}T${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}:00+05:30`);
  };
  await page.clock.install({ time: at(0, 10, 30) });
  await startOwner(page, request, 'schedule.page@ux.test', 'Asha Rao', 'Schedule Studio');
  const shot = async (name: string) => { if (process.env.WALK) await page.screenshot({ path: `${process.env.WALK}/${name}.png` }); };
  await page.goto('/my-work/schedule');
  const week = page.getByTestId('calendar-week-view');
  await expect(week).toContainText('Kolkata time');
  await expect(page.getByTestId('schedule-empty-hint')).toHaveText('Nothing is planned this week. Choose a time to add something.');

  // The line stands half way down the hour, and moves on by itself.
  const line = page.getByTestId('week-now');
  await expect(line).toHaveCount(1);
  const place = () => line.evaluate((node) => (node.getBoundingClientRect().top - node.parentElement!.getBoundingClientRect().top) / node.parentElement!.getBoundingClientRect().height);
  expect(await place()).toBeGreaterThan(0.45);
  expect(await place()).toBeLessThan(0.65);
  await page.clock.runFor(15 * 60_000);
  await expect.poll(place).toBeGreaterThan(0.7);

  // One + at a time with a mouse, and always for the keyboard.
  const adds = week.getByRole('button', { name: /^Add on / });
  await page.mouse.move(5, 5);
  await expect(adds.nth(2)).toHaveCSS('opacity', '0');
  await adds.nth(2).focus();
  await expect(adds.nth(2)).toHaveCSS('opacity', '1');
  await shot('W1-week');

  await page.getByTestId('schedule-new').click();
  for (const words of ['Something at a time, such as a site visit', 'With people, an agenda and minutes', 'Tells you something when the time comes']) await expect(page.getByRole('menu').getByText(words)).toBeVisible();
  await shot('W2-new');
  await page.getByRole('menuitem', { name: /^Event/ }).click();
  await expect(page.getByRole('dialog', { name: 'New Event' })).toBeVisible();
  await page.keyboard.press('Escape');

  // Marking hours with the mouse makes something of that length.
  const slot = (hour: number) => week.locator(`[data-slot$="-${hour}"]`).nth(2);
  await slot(10).hover();
  await page.mouse.down();
  await slot(11).hover();
  await slot(12).hover();
  await expect(week.locator('[data-drawn]')).toHaveCount(3);
  await page.mouse.up();
  const drawn = page.getByRole('dialog', { name: 'New Event' });
  await expect(drawn.getByLabel('Starts')).toHaveValue(/10:00/);
  await expect(drawn.getByLabel('Ends')).toHaveValue(/13:00/);
  await page.keyboard.press('Escape');

  for (const [title, day] of [['Client review', 0], ['Site visit', 1], ['Tender due', 40]] as const)
    await post(page, '/v1/schedule', { itemKind: 'event', title, startsAt: at(day, 11).toISOString(), endsAt: at(day, 12).toISOString() });
  await page.reload();
  await expect(page.getByTestId('schedule-empty-hint')).toHaveCount(0);
  await expect(week.getByText('Client review')).toBeVisible();
  await shot('W3-planned');
  // A block of one hour shows whole lines and its time, however long the name is.
  await post(page, '/v1/schedule', { itemKind: 'meeting', title: 'Heritage House Restoration: client meeting with the conservation officer', startsAt: at(0, 14).toISOString(), endsAt: at(0, 15).toISOString() });
  await page.reload();
  const long = week.getByRole('button', { name: /^Heritage House/ });
  await expect(long).toContainText('14:00–15:00');
  expect(await long.evaluate((block) => {
    const box = block.getBoundingClientRect(), [title, time] = [block.querySelector('.cw-cal-title')!.getBoundingClientRect(), block.querySelector('.cw-cal-time')!.getBoundingClientRect()];
    return title.top >= box.top && time.top >= title.bottom - 1 && time.bottom <= box.bottom;
  })).toBe(true);
  await shot('W3b-long');
  // The field in the header finds it on any day, and the calendar goes there.
  const search = page.getByTestId('schedule-search');
  await search.fill('zebra');
  await expect(page.getByText('Nothing found for “zebra”.')).toBeVisible();
  await search.fill('tender');
  await expect(page.getByText('1 found.')).toBeVisible();
  await expect(week).toHaveCount(0);
  await shot('W3c-found');
  await page.getByTestId('calendar-agenda-view').getByRole('button', { name: /Tender due/ }).click();
  await expect(search).toHaveValue('');
  await expect(week.getByText('Tender due')).toBeVisible();
  await expect(page.getByRole('dialog', { name: 'Tender due' })).toBeVisible();
  await page.keyboard.press('Escape');
  await page.getByTestId('calendar-view-agenda').click();
  const heads = page.getByTestId('calendar-agenda-view').getByRole('heading');
  await expect(heads.nth(0)).toHaveText(/^Today, \w+day \d+ \w+$/);
  await expect(heads.nth(1)).toHaveText(/^Tomorrow, \w+day \d+ \w+/);
  await expect(heads.nth(2)).toHaveText(/^\w+day \d+ \w+/);
  await shot('W4-agenda');
});
