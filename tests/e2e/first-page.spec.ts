import { expect, test } from '@playwright/test';
import { persona } from './adaptive-ui-helpers';

test('Signing up needs no box to tick, and says what is wrong beside each field', async ({ page, request }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Welcome back' })).toBeVisible();
  await expect(page.getByTestId('signup-terms')).toHaveCount(0);
  await page.getByTestId('entry-tab-signup').click();
  await expect(page.getByTestId('signup-terms')).toContainText('By creating an account or signing up with a provider below, you agree to our Terms and Conditions and acknowledge our Privacy Policy.');
  await expect(page.getByRole('checkbox')).toHaveCount(1);
  await expect(page.getByTestId('signup-marketing-checkbox')).not.toBeChecked();
  await page.locator('#cw-auth-password').focus();
  await expect(page.getByText('At least 8 characters')).toBeVisible();

  await page.getByTestId('auth-email-submit').click();
  await expect(page.getByRole('alert')).toHaveText(['Enter your email.', 'Choose a password.']);
  await expect(page.getByLabel('Email')).toBeFocused();
  await page.getByLabel('Email').fill('asha@studio');
  await page.locator('#cw-auth-password').fill('abc');
  await page.getByTestId('auth-email-submit').click();
  await expect(page.getByRole('alert')).toHaveText(['This is not a full email address, for example name@studio.com.', 'Use at least 8 characters.']);
  await page.locator('#cw-auth-password').fill('long-enough-1');
  await expect(page.getByRole('alert')).toHaveCount(1);
  // The eye shows what was typed, and hides it.
  await page.getByRole('button', { name: 'Show the characters' }).click();
  await expect(page.locator('#cw-auth-password')).toHaveAttribute('type', 'text');
  await page.getByRole('button', { name: 'Hide the characters' }).click();
  await expect(page.locator('#cw-auth-password')).toHaveAttribute('type', 'password');
  // The arrow goes back to signing in, and a forgotten password has its own page.
  await page.getByTestId('auth-back').click();
  await expect(page.getByRole('heading', { name: 'Welcome back' })).toBeVisible();
  for (const name of ['Google', 'Microsoft', 'Apple']) await expect(page.getByRole('button', { name: `Continue with ${name}` })).toBeEnabled();
  await page.getByRole('button', { name: 'Forgot password?' }).click();
  await expect(page.getByRole('heading', { name: 'Reset your password' })).toBeVisible();
  await page.getByRole('button', { name: 'Back to Sign in' }).click();
  await page.getByTestId('entry-tab-signup').click();

  // Google from the sign-up page goes straight on. The server has the agreement.
  await persona(request, 'first.page@ux.test', 'Asha Rao');
  await page.getByTestId('auth-provider-google').click();
  await expect(page.getByLabel('What is your studio called?')).toBeVisible();
  await expect(page.getByTestId('join-instead')).toContainText('invite first.page@ux.test');
  await page.getByLabel('What is your studio called?').fill('Rao Architects');
  await page.getByTestId('create-org-submit').click();
  await expect(page.getByTestId('home-workspace')).toBeVisible();
});

test('The card before the workspace: one dark look on every screen, and Apple beside Google and Microsoft', async ({ page, request }) => {
  const shot = async (name: string) => { if (process.env.WALK) { await page.waitForTimeout(400); await page.screenshot({ path: `${process.env.WALK}/${name}.png` }); } };
  await page.emulateMedia({ colorScheme: 'light' });
  for (const [name, width, height] of [['desktop', 1280, 800], ['tablet', 768, 1024], ['phone', 390, 844]] as const) {
    await page.setViewportSize({ width, height });
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Welcome back' })).toBeVisible();
    const card = page.locator('.cw-auth-card');
    await expect(card).toHaveCSS('background-color', 'rgb(21, 21, 21)');
    await expect(card).toHaveCSS('border-radius', '7px');
    await expect(card).toHaveCSS('border-top-color', 'rgb(56, 56, 56)');
    await expect(page.locator('.cw-auth')).toHaveCSS('background-color', 'rgb(16, 16, 16)');
    await expect(page.getByTestId('auth-email-submit')).toHaveCSS('background-color', 'rgb(22, 119, 255)');
    const box = (await card.boundingBox())!;
    expect(Math.round(box.width)).toBe(name === 'phone' ? 358 : 390);
    expect(Math.abs(box.x + box.width / 2 - width / 2)).toBeLessThan(1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await shot(`Z1-signin-${name}`);
    await page.getByTestId('entry-tab-signup').click();
    await shot(`Z2-signup-${name}`);
  }
  await page.getByRole('button', { name: 'Privacy Policy' }).click();
  await expect(page.getByTestId('terms-not-published')).toBeVisible();

  // Apple goes the same way as Google: one click, and the account is made.
  await request.post('/__test/set-oauth-persona', { data: { sub: 'apple|first-page', email: 'apple.page@ux.test', emailVerified: true, name: 'Ria Sen' } });
  await page.getByTestId('auth-provider-apple').click();
  await expect(page.getByTestId('join-instead')).toContainText('apple.page@ux.test');
  await shot('Z3-studio');
  await expect(page.locator('.cw-auth-card')).toHaveCSS('background-color', 'rgb(21, 21, 21)');
  await page.getByLabel('What is your studio called?').fill('Sen Architects');
  await page.getByTestId('create-org-submit').click();
  await expect(page.getByTestId('home-workspace')).toBeVisible();
  const { signInMethods } = (await (await page.request.get('/v1/account/security')).json().catch(() => ({}))) as { signInMethods?: string[] };
  if (signInMethods) expect(signInMethods).toContain('apple');
});
