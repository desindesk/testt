import { expect, test } from '@playwright/test';
import { persona } from './adaptive-ui-helpers';

test('Signing up needs no box to tick, and says what is wrong beside each field', async ({ page, request }) => {
  await page.goto('/');
  await expect(page.getByText('By continuing')).toHaveCount(0);
  await page.getByTestId('entry-tab-signup').click();
  await expect(page.getByTestId('signup-terms')).toContainText('By continuing, you accept the Terms and Conditions and acknowledge the Privacy Policy.');
  await expect(page.getByRole('checkbox')).toHaveCount(1);
  await expect(page.getByTestId('signup-marketing-checkbox')).not.toBeChecked();
  await expect(page.getByText('At least 8 characters')).toBeVisible();

  await page.getByTestId('auth-email-submit').click();
  await expect(page.getByRole('alert')).toHaveText(['Enter your email.', 'Choose a password.']);
  await expect(page.getByLabel('Email')).toBeFocused();
  await page.getByLabel('Email').fill('asha@studio');
  await page.getByLabel('Password').fill('abc');
  await page.getByTestId('auth-email-submit').click();
  await expect(page.getByRole('alert')).toHaveText(['This is not a full email address, for example name@studio.com.', 'Use at least 8 characters.']);
  await page.getByLabel('Password').fill('long-enough-1');
  await expect(page.getByRole('alert')).toHaveCount(1);

  // Google from the sign-up page goes straight on. The server has the agreement.
  await persona(request, 'first.page@ux.test', 'Asha Rao');
  await page.getByTestId('auth-provider-google').click();
  await expect(page.getByLabel('What is your studio called?')).toBeVisible();
  await expect(page.getByTestId('join-instead')).toContainText('invite first.page@ux.test');
  await page.getByLabel('What is your studio called?').fill('Rao Architects');
  await page.getByTestId('create-org-submit').click();
  await expect(page.getByTestId('home-workspace')).toBeVisible();
});
