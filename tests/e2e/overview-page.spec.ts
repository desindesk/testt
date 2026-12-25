import crypto from 'node:crypto';
import { expect, test } from '@playwright/test';
import { openTab, post, startOwner } from './adaptive-ui-helpers';

test('Overview: writes the first description, tells Notes apart, has one way back, and leads to the app for Documents', async ({ page, request }) => {
  test.setTimeout(100_000);
  await page.setViewportSize({ width: 1366, height: 768 });
  await startOwner(page, request, 'overview.page@ux.test', 'Asha Rao', 'Overview Studio');
  const { projectId } = await post<{ projectId: string }>(page, '/v1/projects', { name: 'Pier House', idempotencyKey: crypto.randomUUID() });
  const shot = async (name: string) => { if (process.env.WALK) { await page.waitForTimeout(500); await page.screenshot({ path: `${process.env.WALK}/${name}.png` }); } };
  await page.goto(`/projects/${projectId}`);
  await openTab(page, 'about');

  // Nothing is written and nothing kept: no Edit, and no empty panel for what was kept.
  await expect(page.getByTestId('about-edit-btn')).toHaveCount(0);
  await expect(page.getByTestId('panel-kept')).toHaveCount(0);
  await shot('V1-new');
  await page.getByRole('button', { name: 'Write a description' }).click();
  const tools = page.getByRole('toolbar', { name: 'Project About formatting' });
  for (const name of ['Heading', 'Small heading', 'Bulleted list', 'Numbered list']) await expect(tools.getByRole('button', { name, exact: true })).toBeVisible();
  await page.getByTestId('about-richtext-editor').click();
  await page.keyboard.type('A house on the pier.');
  await shot('V2-write');
  await page.getByTestId('about-done-btn').click();
  await expect(page.getByTestId('about-read-content')).toContainText('A house on the pier.');
  await expect(page.getByTestId('about-edit-btn')).toBeVisible();

  // Documents say what they are, and a browser leads to the app.
  await expect(page.getByTestId('overview-section-documents')).toContainText('Working drawings stay in Files');
  await page.getByTestId('overview-documents-add-btn').click();
  await expect(page.getByRole('dialog', { name: 'Add files in the desktop app' }).getByRole('button', { name: 'Open the desktop app' })).toBeVisible();
  await shot('V3-add-document');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'All Documents' }).click();
  await expect(page.getByTestId('documents-add-btn')).toBeEnabled();
  await expect(page.getByTestId('documents-new-folder-btn')).toHaveCount(0);
  await shot('V4-documents');

  // An open Note has one way back, and the list shows how each Note begins.
  await openTab(page, 'about');
  await expect(page.getByTestId('page-back')).toBeVisible();
  await page.getByRole('button', { name: '+ New Note' }).click();
  await page.getByTestId('note-title-input').fill('Site visit');
  await page.getByTestId('note-content-editor').click();
  await page.keyboard.type('The client wants the stair in oak.');
  await expect(page.getByTestId('note-save-status')).toContainText('Saved');
  await expect(page.getByTestId('back-to-notes-btn')).toBeVisible();
  await expect(page.getByTestId('page-back')).toHaveCount(0);
  await shot('V5-note');
  await page.getByTestId('back-to-notes-btn').click();
  const row = page.locator('[data-testid^="notes-list-row-"]');
  await expect(row).toContainText('The client wants the stair in oak.');
  await expect(page.getByTestId('page-back')).toBeVisible();
  await shot('V6-notes');

  // What is kept comes first on Overview.
  await row.getByRole('button', { name: 'Actions for Site visit' }).click();
  await page.getByRole('menuitem', { name: 'Keep at top' }).click();
  await openTab(page, 'about');
  await expect(page.getByTestId('about-kept').getByRole('button', { name: /Site visit/ })).toBeVisible();
  expect(await page.locator('[data-testid^="panel-"]').first().getAttribute('data-testid')).toBe('panel-kept');
  await shot('V7-kept');
});
