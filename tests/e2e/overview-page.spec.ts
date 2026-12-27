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
  await expect(page.getByTestId('overview-section-documents')).toContainText('Working drawings stay in Project Files');
  await page.getByTestId('overview-documents-add-btn').click();
  await expect(page.getByRole('dialog', { name: 'Add files in the desktop app' }).getByRole('button', { name: 'Open the desktop app' })).toBeVisible();
  await shot('V3-add-document');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'All Documents' }).click();
  await expect(page.getByTestId('documents-add-btn')).toBeEnabled();
  await expect(page.getByTestId('documents-new-folder-btn')).toHaveCount(0);
  await shot('V4-documents');

  // An open Note has a way back to its list, and the list shows how each Note begins.
  await openTab(page, 'about');
  await page.getByRole('button', { name: '+ New Note' }).click();
  await page.getByTestId('note-title-input').fill('Site visit');
  await page.getByTestId('note-content-editor').click();
  await page.keyboard.type('The client wants the stair in oak.');
  await expect(page.getByTestId('note-save-status')).toContainText('Saved');
  await expect(page.getByTestId('back-to-notes-btn')).toBeVisible();
  await shot('V5-note');
  await page.getByTestId('back-to-notes-btn').click();
  const row = page.locator('[data-testid^="notes-list-row-"]');
  await expect(row).toContainText('The client wants the stair in oak.');
  await shot('V6-notes');

  // What is kept comes first on Overview.
  await row.getByRole('button', { name: 'Actions for Site visit' }).click();
  await page.getByRole('menuitem', { name: 'Keep at top' }).click();
  await openTab(page, 'about');
  await expect(page.getByTestId('about-kept').getByRole('button', { name: /Site visit/ })).toBeVisible();
  expect(await page.locator('[data-testid^="panel-"]').first().getAttribute('data-testid')).toBe('panel-kept');
  await shot('V7-kept');
});

test('Overview shows a folder of Documents once, who changed a Note last, and keeps the layout tool out of the way', async ({ page, request }) => {
  test.setTimeout(100_000);
  await page.setViewportSize({ width: 1366, height: 768 });
  await startOwner(page, request, 'overview.lists@ux.test', 'Asha Rao', 'Overview Lists');
  const { projectId } = await post<{ projectId: string }>(page, '/v1/projects', { name: 'Pier House', idempotencyKey: crypto.randomUUID() });
  const { connectionId } = await post<{ connectionId: string }>(page, '/v1/sources', { providerKind: 'local_fs', displayName: 'Contracts', providerAccountRef: 'local:contracts', deviceId: crypto.randomUUID(), scopeOwnership: 'organisation' });
  const ids: Record<string, string> = {};
  for (const [path, isDirectory] of [['', true], ['Permits', true], ['Agreement.pdf', false], ['Permits/Building permit.pdf', false]] as const) {
    const name = path.split('/').pop() || 'Contracts';
    const { physicalIdentityId } = await post<{ physicalIdentityId: string }>(page, '/v1/sources/identities', { providerKind: 'local_fs', osDeviceId: 'studio-pc', osInode: crypto.randomUUID(), lastVerifiedName: name, isDirectory });
    ids[path] = (await post<{ inclusionId: string }>(page, '/v1/sources/inclusions', { connectionId, projectId, sectionScope: 'project_documents', physicalIdentityId, isFolderRoot: !path, isDirectory, relativePath: path, parentRelativePath: path.includes('/') ? 'Permits' : '' })).inclusionId;
  }
  await post(page, `/v1/projects/${projectId}/notes`, { title: 'Stairs', content: '<p>Oak, not teak.</p>' });
  await page.goto(`/projects/${projectId}/about`);

  const documents = page.getByTestId('overview-documents-preview-list');
  await expect(documents.getByRole('button')).toHaveText([/^Contracts\s*2 files$/]);
  await expect(page.getByTestId('overview-notes-preview-list').getByRole('button')).toHaveText([/Stairs.*Asha Rao · Changed today$/]);

  // The way to arrange the panels is in the menu of the Project, and Done ends it.
  await expect(page.getByRole('button', { name: 'Customise layout' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Actions for Pier House' }).click();
  await page.getByRole('menuitem', { name: 'Customise layout' }).click();
  await expect(page.getByRole('button', { name: 'Move Notes' })).toBeVisible();
  await page.getByRole('button', { name: 'Done' }).click();
  await expect(page.getByRole('button', { name: 'Move Notes' })).toHaveCount(0);
  if (process.env.WALK) await page.screenshot({ path: `${process.env.WALK}/V8-lists.png` });

  // The folder opens where it is, with what is inside it.
  await documents.getByRole('button', { name: /Contracts/ }).click();
  await expect(page).toHaveURL(new RegExp(`/documents/${ids['']}$`));
  await expect(page.getByRole('main').getByText('Agreement.pdf')).toBeVisible();
  await expect(page.locator(`[data-row="${ids['']}"]`)).toHaveAttribute('aria-expanded', 'true');
  // Files has no panels to arrange, so its menu does not offer it.
  await openTab(page, 'work_space');
  await page.getByRole('button', { name: 'Actions for Pier House' }).click();
  await expect(page.getByRole('menuitem', { name: 'Customise layout' })).toHaveCount(0);
});
