import { expect, test } from '@playwright/test';
import { openSettings, acceptTerms, persona, shot } from './adaptive-ui-helpers';

test('a browser never claims to reach this computer and explains where Projects are created', async ({ page, request }, info) => {
  test.setTimeout(90_000);
  page.setDefaultTimeout(10_000);
  await page.addInitScript(() => localStorage.setItem('cwos-storage-connections', '[{"id":"old","name":"Old drive","status":"connected","writable":true}]'));
  await persona(request, 'storage.owner@ux101.test', 'Asha Rao');
  await page.goto('/');
  await page.getByTestId('auth-provider-google').click();
  await acceptTerms(page);
  await page.getByLabel('What is your studio called?').fill('Storage Studio');
  await page.getByTestId('create-org-submit').click();

  await page.getByTestId('home-dest-org_settings').click();
  await openSettings(page, 'org-connections');
  const panel = page.getByTestId('storage-connections-panel');
  await expect(panel.getByTestId('storage-local-disk')).toContainText('A browser cannot reach folders on your computer');
  await expect(panel.getByTestId('storage-provider-dropbox')).toBeVisible();
  await expect(panel.getByText('Connected', { exact: true })).toHaveCount(0);
  // Help is the only thing to press: a browser offers no way to connect anything.
  await expect(panel.getByRole('button')).toHaveText(['Learn more']);
  await expect(panel).not.toContainText('Old drive');
  await shot(page, info, 'ux101-web-connections');
  for (const width of [768, 390, 320]) {
    await page.setViewportSize({ width, height: 800 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${width}px`).toBe(true);
  }
  await page.emulateMedia({ colorScheme: 'dark' });
  await shot(page, info, 'ux101-web-connections-320');
  await page.setViewportSize({ width: 1280, height: 800 });

  await page.getByTestId('global-nav-projects').click();
  await page.getByTestId('new-project-button').click();
  const dialog = page.getByRole('dialog', { name: 'New Project' });
  // No form that could not be sent: the browser says why and leads to the desktop app.
  await expect(dialog).toContainText('a browser cannot make folders on your computer');
  await expect(dialog.getByRole('button', { name: 'Open the desktop app' })).toBeVisible();
  await expect(dialog.getByRole('textbox')).toHaveCount(0);
  await expect(dialog).not.toContainText(/no storage/i);
  await shot(page, info, 'ux101-web-new-project');

  // A signed-in browser can no longer read or create folders on the server.
  for (const route of ['verify', 'browse', 'create-project-dir']) {
    const response = await page.evaluate(async (r) => (await fetch(`/v1/sources/storage/${r}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"kind":"local","location":"/","rootPath":"/"}' })).status, route);
    expect(response, route).toBe(404);
  }
});
