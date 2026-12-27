import { expect, test, type Page } from '@playwright/test';
import { persona, post, startOwner } from './adaptive-ui-helpers';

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
  await expect(page.getByRole('alert')).toHaveText(['Enter your name.', 'Enter your email.', 'Choose a password.']);
  await expect(page.getByLabel('Full name')).toBeFocused();
  await page.getByLabel('Full name').fill('Asha Rao');
  await expect(page.getByRole('alert')).toHaveCount(2);
  await page.getByTestId('auth-email-submit').click();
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

test('A colleague who was invited joins the studio, with one thing to do on each page', async ({ page, browser, request }, info) => {
  const shot = async (on: Page, name: string) => { if (process.env.WALK) { await on.waitForTimeout(400); await on.screenshot({ path: `${process.env.WALK}/${name}.png` }); } };
  await startOwner(page, request, 'asha@invite.test', 'Asha Rao', 'Nila Architects');
  // The guide and a tip never stand on a page together, and the guide points at the button that is there.
  await page.goto('/projects');
  await expect(page.getByTestId('home-guide-offer')).toBeVisible();
  await expect(page.getByTestId('page-tip')).toHaveCount(0);
  await page.getByTestId('guide-skip-btn').click();
  await expect(page.getByTestId('page-tip')).toBeVisible();

  const { activeOrganisation } = (await (await page.request.get('/v1/orgs/current')).json()) as { activeOrganisation: { orgId: string } };
  await post(page, `/v1/orgs/${activeOrganisation.orgId}/invite`, { email: 'mano@invite.test' });
  const token = async (topic: string) => (await (await request.get(`/__test/outbox-latest?topic=${topic}&recipient=mano%40invite.test`)).json()) as { invitationToken: string; verificationToken: string };
  const mano = await (await browser.newContext({ baseURL: info.project.use.baseURL, viewport: { width: 1280, height: 800 } })).newPage();
  // Where an email service is set up the server never hands out the code, and the page is the one everybody gets.
  await mano.route('**/v1/auth/**', async (route) => { const res = await route.fetch(); await route.fulfill({ response: res, body: (await res.text()).replace(/"devVerificationHint":\{[^}]*\}/g, '"devVerificationHint":null') }); });
  await mano.goto(`/?invite=${encodeURIComponent((await token('send_org_invitation')).invitationToken)}`);
  await expect(mano.getByRole('heading', { name: 'You are invited' })).toBeVisible();
  await shot(mano, 'T1-invited');
  await mano.getByTestId('invite-signup-btn').click();
  await mano.getByLabel('Full name').fill('Mano Iyer');
  await mano.getByLabel(/^Email/).fill('mano@invite.test');
  await mano.locator('#cw-auth-password').fill('ManoStudio#2026');
  await mano.getByTestId('auth-email-submit').click();
  await expect(mano.getByRole('heading', { name: 'Verify your email address' })).toBeVisible();
  await expect(mano.getByText('We sent an email to mano@invite.test.')).toBeVisible();
  await shot(mano, 'T2-verify');
  // The whole link can be pasted when it does not open.
  await expect(mano.getByLabel('Code from the email')).toBeHidden();
  await mano.getByText('The link does not open?').click();
  await mano.getByLabel('Code from the email').fill(`https://studio.test/?verify=${encodeURIComponent((await token('send_email_verification')).verificationToken)}&from=mail`);
  await mano.getByRole('button', { name: 'Use the code' }).click();
  await expect(mano.getByRole('heading', { name: /^(Join Nila Architects|Get started)$/ })).toBeVisible();

  // Opened anew, without the link: the invitation is all there is, and a studio of one's own is a separate wish.
  await mano.goto('/');
  await expect(mano.getByRole('heading', { name: 'Get started' })).toBeVisible();
  await expect(mano.getByText('Nila Architects')).toBeVisible();
  await expect(mano.getByLabel('What is your studio called?')).toHaveCount(0);
  await shot(mano, 'T3-join');
  await mano.getByTestId('own-studio-btn').click();
  await expect(mano.getByLabel('What is your studio called?')).toBeVisible();
  await mano.locator('[data-testid^="accept-pending-invite-"]').click();
  await expect(mano.getByTestId('home-workspace')).toBeVisible();
  await expect(mano.getByRole('heading', { level: 1 })).toHaveText(/^Good (morning|afternoon|evening), Mano\.$/);
  await shot(mano, 'T4-home');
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
  // A low laptop window shows the whole card, also signing up.
  await page.setViewportSize({ width: 1366, height: 660 });
  for (const tab of ['signin', 'signup']) {
    await page.getByTestId(`entry-tab-${tab}`).click();
    await expect(page.locator('.cw-auth-providers .anticon')).toHaveCount(3);
    await expect(page.getByTestId('auth-provider-apple')).toBeInViewport({ ratio: 1 });
    expect(await page.evaluate(() => document.documentElement.scrollHeight - innerHeight)).toBeLessThanOrEqual(0);
    await shot(`Z2-low-${tab}`);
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
