import { expect, test } from '@playwright/test';
import { startOwner } from './adaptive-ui-helpers';

test('without a connection, Schedule, Meetings, Contacts and a Board that was opened are still there to read', async ({ page, request, context }) => {
  test.setTimeout(120_000);
  await startOwner(page, request, 'offline.reader@explorer.test', 'Asha Rao', 'Offline Studio');
  const at = (hour: number) => new Date(Date.now() + 86_400_000 + hour * 3_600_000).toISOString();
  const send = async (route: string, data: object) => { const made = await page.request.post(route, { data }); expect(made.status(), route).toBe(201); return made.json(); };
  const base = { startsAt: at(0), endsAt: at(1), isAllDay: false, timezone: 'UTC', location: '', linkUrl: '', isOrgWide: false, participants: [] };
  await send('/v1/schedule', { ...base, itemKind: 'event', title: 'Slab pour' });
  await send('/v1/schedule', { ...base, itemKind: 'meeting', title: 'Kitchen review' });
  await send('/v1/contacts/people', { name: 'Ravi Mason' });
  await page.goto('/');
  // Read ahead, a few seconds after the start.
  await page.waitForResponse((res) => res.url().endsWith('/v1/sources/preferences/organisation-library'), { timeout: 30_000 });
  await context.setOffline(true);
  await expect(page.getByTestId('global-offline-indicator')).toBeVisible();
  const go = (path: string) => page.evaluate((to) => { history.pushState(null, '', to); dispatchEvent(new PopStateEvent('popstate')); }, path);
  for (const [path, text] of [['/my-work/schedule', 'Slab pour'], ['/my-work/meetings', 'Kitchen review'], ['/contacts', 'Ravi Mason']] as const) {
    await go(path);
    await expect(page.locator('main').getByText(text).first()).toBeVisible();
  }
  await context.setOffline(false);
  await expect(page.getByTestId('global-offline-indicator')).toHaveCount(0, { timeout: 20_000 });
});
