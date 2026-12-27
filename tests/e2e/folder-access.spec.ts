import { expect, test, type Page } from '@playwright/test';
import { post, startOwner } from './adaptive-ui-helpers';

const shot = async (page: Page, name: string) => { if (process.env.WALK) await page.screenshot({ path: `${process.env.WALK}/${name}.png` }); };

test('A folder of a Project is limited to chosen people, and a person gets a Windows account', async ({ page, request }) => {
  test.setTimeout(120_000);
  await startOwner(page, request, 'lock.owner@explorer.test', 'Asha Rao', 'Lock Studio');
  const { projectId } = await post<{ projectId: string }>(page, '/v1/projects', { name: 'Hill House', idempotencyKey: crypto.randomUUID() });
  const { connectionId } = await post<{ connectionId: string }>(page, '/v1/sources', { providerKind: 'local_fs', displayName: 'Hill House', providerAccountRef: 'project-folder', deviceId: crypto.randomUUID(), scopeOwnership: 'organisation' });
  await post(page, '/v1/sources/inclusions', { connectionId, projectId, sectionScope: 'work_space', id: crypto.randomUUID(), localIdentityId: crypto.randomUUID(), isFolderRoot: true, isDirectory: true, displayNameSnapshot: 'Hill House' });
  const item = (relativePath: string, isDirectory: boolean) => ({ id: crypto.randomUUID(), identityId: crypto.randomUUID(), relativePath, isDirectory, modifiedAt: '2026-12-01T10:00:00.000Z' });
  await post(page, `/v1/sources/connections/${connectionId}/contents`, { items: [item('Fees', true), item('Fees/Offer.pdf', false), item('Plans', true)].sort((a, b) => (a.id < b.id ? -1 : 1)), after: null, upTo: null });

  await page.goto(`/projects/${projectId}`);
  const fees = page.locator('[data-row]').filter({ hasText: 'Fees' }).first();
  await fees.click({ button: 'right', position: { x: 160, y: 12 } });
  await page.getByRole('menuitem', { name: 'Who can open this…' }).click();
  const dialog = page.getByRole('dialog', { name: 'Who can open “Fees”?' });
  await expect(dialog.getByRole('radio', { name: 'Everyone in this Project' })).toBeChecked();
  await expect(dialog).toContainText('Always open it, with Full Access: Asha Rao.');
  await dialog.getByText('Only people I choose').click();
  await expect(dialog).toContainText('Everyone in this Project has Full Access, so they all open every folder.');
  await shot(page, 'L1-dialog');
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Only the people you chose can open Fees.')).toBeVisible();
  await expect(fees.getByRole('img', { name: 'Only chosen people open this folder' })).toBeVisible();
  // A file has no such list.
  await page.getByText('Offer.pdf').click({ button: 'right' });
  await expect(page.getByRole('menuitem', { name: 'File Details' })).toBeVisible();
  await expect(page.getByRole('menuitem', { name: 'Who can open this…' })).toHaveCount(0);
  await page.keyboard.press('Escape');

  await page.reload();
  await fees.click({ button: 'right', position: { x: 160, y: 12 } });
  await page.getByRole('menuitem', { name: 'Who can open this…' }).click();
  await expect(dialog.getByRole('radio', { name: 'Only people I choose' })).toBeChecked();
  await dialog.getByText('Everyone in this Project', { exact: true }).click();
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expect(fees.getByRole('img', { name: 'Only chosen people open this folder' })).toHaveCount(0);

  // The Windows account of a person is set where people are managed.
  await page.goto('/people');
  await page.getByTestId('manage-members-btn').click();
  await page.getByRole('button', { name: 'Actions for Asha Rao' }).click();
  await page.getByRole('menuitem', { name: 'Windows account…' }).click();
  const account = page.getByRole('dialog', { name: 'Windows account of Asha Rao' });
  await account.getByLabel('Windows account').fill('STUDIO\\asha; rm');
  await account.getByRole('button', { name: 'Save' }).click();
  await expect(account.getByRole('alert')).toBeVisible();
  await account.getByLabel('Windows account').fill('STUDIO\\asha');
  await account.getByRole('button', { name: 'Save' }).click();
  await expect(page.locator('[data-testid^="manage-member-row-"]')).toContainText('STUDIO\\asha');
  await shot(page, 'L2-account');
});
