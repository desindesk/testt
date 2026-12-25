import { expect, test } from '@playwright/test';
import { acceptTerms, persona, shot } from './adaptive-ui-helpers';

test('asks for the terms once, then offers the guide and tips without blocking work', async ({ page, request }, info) => {
  test.setTimeout(90_000);
  page.setDefaultTimeout(10_000);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await persona(request, 'terms.owner@guide.test', 'Asha Rao');

  // Declining signs out. Nothing of the workspace was reachable before that.
  await page.goto('/');
  await page.getByTestId('auth-provider-google').click();
  await expect(page.getByTestId('terms-acceptance-view')).toBeVisible();
  expect((await page.request.get('/v1/projects')).status()).toBe(403);
  await shot(page, info, '01-terms-light');
  await expect(page.getByTestId('terms-acceptance-view')).toContainText('By continuing, you accept the Terms and Conditions');
  await page.getByTestId('terms-decline-btn').click();
  await expect(page.getByRole('heading', { name: 'Welcome back' })).toBeVisible();
  expect((await page.request.get('/v1/auth/bootstrap')).status()).toBe(401);

  // The next sign in asks again. Reloading does not get around it.
  await page.getByTestId('auth-provider-google').click();
  await expect(page.getByTestId('terms-acceptance-view')).toBeVisible();
  await page.reload();
  await acceptTerms(page);
  await page.getByLabel('What is your studio called?').fill('Guide Studio');
  await page.getByTestId('create-org-submit').click();

  // Home stays quiet. The guide is offered on the first page someone opens.
  await expect(page.getByTestId('home-workspace')).toBeVisible();
  await expect(page.getByTestId('home-guide-offer')).toHaveCount(0);
  await page.getByTestId('home-dest-my_work').click();
  await expect(page.getByTestId('home-guide-offer')).toBeVisible();
  await shot(page, info, '02-home-offer');
  await page.getByTestId('guide-start-btn').click();

  const card = page.getByTestId('guide-card');
  const next = page.getByTestId('guide-next-btn');
  await expect(card.getByRole('heading', { name: 'Create a Project' })).toBeFocused();
  await expect(page.getByTestId('new-project-button')).toHaveCSS('outline-style', 'solid');
  await shot(page, info, '03-guide-step-1');
  // The page underneath still works while the guide is open, and a dialog closes before the guide does.
  await page.getByTestId('new-project-button').click();
  await expect(page.getByRole('dialog', { name: 'New Project' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: 'New Project' })).toBeHidden();
  await expect(card).toBeVisible();

  await next.focus();
  await page.keyboard.press('Enter');
  await expect(card.getByRole('heading', { name: 'Open the Files of a Project' })).toBeFocused();
  await expect(page.getByTestId('page-tip')).toHaveCount(0);

  // Escape closes the card. Another browser finds the same step on the server.
  await page.keyboard.press('Escape');
  await expect(card).toHaveCount(0);
  // One thing at a time: while the guide is offered again, the tip of the page waits.
  await expect(page.getByTestId('home-guide-offer')).toBeVisible();
  await expect(page.getByTestId('page-tip')).toHaveCount(0);
  await page.reload();
  await page.getByTestId('global-nav-my_work').click();
  await expect(page.getByTestId('home-guide-offer')).toContainText('step 2 of 5');
  await page.getByTestId('guide-start-btn').click();
  for (const title of ['Create a Task', 'Invite people', 'Add storage if you need it']) {
    await next.click();
    await expect(card.getByRole('heading', { name: title })).toBeVisible();
    await shot(page, info, `04-guide-${title.replaceAll(' ', '-')}`);
  }
  await next.click();
  await expect(card).toHaveCount(0);

  // With the guide done it is offered no more, and the first Project is one click away.
  await page.getByTestId('global-nav-my_work').click();
  await expect(page.getByTestId('sidebar-tasks')).toBeVisible();
  await expect(page.getByTestId('home-guide-offer')).toHaveCount(0);
  await page.getByTestId('global-nav-projects').click();
  await page.getByTestId('new-project-button').click();
  await expect(page.getByRole('dialog', { name: 'New Project' })).toBeVisible();
  await page.keyboard.press('Escape');

  // A tip shows once per page, and closing it is remembered.
  await page.getByTestId('global-nav-library').click();
  await expect(page.getByTestId('page-tip')).toBeVisible();
  await shot(page, info, '06-tip');
  await page.getByRole('button', { name: 'Close tip' }).click();
  await expect(page.getByTestId('page-tip')).toHaveCount(0);
  await page.reload();
  await expect(page.getByTestId('org-library-view')).toBeVisible();
  await page.waitForTimeout(500);
  await expect(page.getByTestId('page-tip')).toHaveCount(0);

  // Preferences: off hides everything, restart begins at step 1 and turns it on again.
  await page.getByRole('button', { name: /Account menu/i }).click();
  await page.getByRole('menuitem', { name: 'Settings' }).click();
  const toggle = page.getByTestId('guide-toggle');
  await expect(toggle).toHaveAttribute('aria-checked', 'true');
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-checked', 'false');
  await page.getByTestId('guide-preferences').scrollIntoViewIfNeeded();
  await shot(page, info, '07-preferences');
  await page.getByTestId('global-nav-my_work').click();
  await page.waitForTimeout(300);
  await expect(page.getByTestId('page-tip')).toHaveCount(0);
  await page.getByRole('button', { name: /Account menu/i }).click();
  await page.getByRole('menuitem', { name: 'Settings' }).click();
  await page.getByTestId('guide-restart-btn').click();
  await expect(page.getByTestId('guide-step-count')).toHaveText('Step 1 of 5');
  await page.getByTestId('guide-card-skip').click();
  await expect(card).toHaveCount(0);

  // Phone and Dark.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ colorScheme: 'dark', reducedMotion: 'reduce' });
  await page.goto('/help');
  await page.getByTestId('help-restart-guide').click();
  await expect(card).toBeVisible();
  await expect(card).toBeInViewport({ ratio: 1 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await shot(page, info, '08-phone-dark-guide');
  await page.getByTestId('guide-card-skip').click();

  // Signing out and in again: no terms, no guide offer.
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.getByRole('button', { name: /Account menu/i }).click();
  await page.getByRole('menuitem', { name: 'Sign Out' }).click();
  await page.getByTestId('auth-provider-google').click();
  await expect(page.getByTestId('home-workspace')).toBeVisible();
  await page.getByTestId('home-dest-my_work').click();
  await expect(page.getByTestId('sidebar-tasks')).toBeVisible();
  await expect(page.getByTestId('home-guide-offer')).toHaveCount(0);
});
