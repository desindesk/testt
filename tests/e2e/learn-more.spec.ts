import { expect, test } from '@playwright/test';
import { startOwner } from './adaptive-ui-helpers';

test('Learn more opens the one Help topic, and Back returns to the page', async ({ page, request }) => {
  await startOwner(page, request, 'learn@ux.test', 'Asha Rao', 'Learn Studio');
  for (const [address, about, title] of [
    ['/org-settings/billing', 'the subscription', 'Subscribe, change or cancel'],
    ['/org-settings/connections', 'storage', 'Where your Project files are kept']
  ] as const) {
    await page.goto(address);
    await page.getByRole('button', { name: `Learn more about ${about}` }).click();
    const topic = page.locator('.ant-collapse-item-active');
    await expect(topic).toHaveCount(1);
    await expect(topic).toContainText(title);
    await page.goBack();
    await expect(page.getByRole('button', { name: `Learn more about ${about}` })).toBeVisible();
  }
});
