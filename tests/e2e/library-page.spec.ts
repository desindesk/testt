import crypto from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import { acceptTerms, persona, post } from './adaptive-ui-helpers';
import { explorerStudio } from './explorer-seed';

const shot = async (page: Page, name: string) => { if (process.env.WALK) { await page.waitForTimeout(500); await page.screenshot({ path: `${process.env.WALK}/${name}.png` }); } };
const MB = 1024 * 1024;
const FILES: Array<[string, number]> = [
  ['', 0], ['Materials', 0], ['Materials/Stone', 0], ['Materials/Wood', 0], ['Standard details', 0], ['Templates', 0], ['Materials/Stone/Kota stone.jpg', 2 * MB], ['Materials/Stone/Granite samples.pdf', 3 * MB],
  ['Materials/Wood/Oak veneer.jpg', MB], ['Standard details/Window sill.dwg', MB], ['Standard details/Parapet.dwg', MB], ['Templates/Fee proposal.docx', 88_000], ['Office colours.pdf', 90_000]
];
/** One real folder of the studio, as the desktop app registers it. */
async function addLibrary(page: Page, name: string, files: Array<[string, number]>, projectId?: string) {
  const items: Record<string, string> = {};
  const { connectionId } = await post<{ connectionId: string }>(page, '/v1/sources', { providerKind: 'local_fs', displayName: name, providerAccountRef: `local:${name}`, deviceId: crypto.randomUUID(), scopeOwnership: 'organisation' });
  for (const [path, size] of files) {
    const isDirectory = size === 0;
    const { physicalIdentityId } = await post<{ physicalIdentityId: string }>(page, '/v1/sources/identities', { providerKind: 'local_fs', osDeviceId: 'studio-pc', osInode: crypto.randomUUID(), lastVerifiedName: path.split('/').pop() || name, isDirectory, ...(size ? { sizeBytes: size } : {}) });
    items[path] = (await post<{ inclusionId: string }>(page, '/v1/sources/inclusions', {
      connectionId, ...(projectId ? { projectId } : {}), sectionScope: projectId ? 'project_library' : 'organisation_library', physicalIdentityId, isFolderRoot: !path, isDirectory, relativePath: path, parentRelativePath: path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : ''
    })).inclusionId;
  }
  return items;
}

test('Library works like Files: folders open, one row of tools, no grey button, a short honest menu, and search looks into folders', async ({ page, request, browser }, info) => {
  test.setTimeout(150_000);
  page.setDefaultTimeout(10_000);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.setViewportSize({ width: 1366, height: 768 });
  const s = await explorerStudio(page, request, 'library.page@explorer.test');
  await page.goto('/library');
  await expect(page.getByText('Library is empty')).toBeVisible();
  // In a browser + Add says where files are added, in place of a grey button without a reason.
  await page.getByTestId('library-add-btn').click();
  await expect(page.getByRole('dialog', { name: 'Add files in the desktop app' })).toBeVisible();
  await page.keyboard.press('Escape');

  const items = await addLibrary(page, 'Studio Library', FILES);
  const file = (path: string, at: Page = page) => at.getByTestId(`library-file-${items[path]}`);
  const folder = (path: string, at: Page = page) => at.getByTestId(`library-folder-${items[path]}`);
  const crumbs = (at: Page = page) => at.getByTestId('page-nav').locator('.cw-crumb');
  await page.request.patch(`/v1/sources/inclusions/${items['Office colours.pdf']}/metadata`, { data: { description: 'Use these for every drawing sheet' } });

  // The only folder is open already. Title and tools stand in one row, and the one search is in the header.
  await page.reload();
  await expect(folder('Materials')).toBeVisible();
  await expect(file('Office colours.pdf')).toContainText('Use these for every drawing sheet');
  await expect(page.getByTestId('org-library-view')).toContainText('From the folder Studio Library.');
  await expect(page.getByTestId('page-nav')).toHaveCount(0);
  const middle = async (locator: ReturnType<Page['locator']>) => { const box = (await locator.boundingBox())!; return box.y + box.height / 2; };
  const title = await middle(page.getByRole('heading', { level: 1, name: 'Library' }));
  for (const id of ['library-add-btn', 'library-view-btn']) expect(Math.abs((await middle(page.getByTestId(id))) - title), id).toBeLessThan(6);
  await expect(page.locator('.cw-shell-header').getByTestId('library-search-input')).toBeVisible();
  await expect(page.getByRole('main').getByRole('searchbox')).toHaveCount(0);
  await shot(page, 'N1-list');

  // A folder unfolds in the list, and opens with a double click. The address, the path and Back follow.
  await folder('Materials').getByRole('button', { name: 'Expand Materials' }).click();
  await expect(folder('Materials/Stone')).toBeVisible();
  await expect(file('Office colours.pdf')).toBeVisible();
  await folder('Materials/Stone').dblclick();
  await expect(page).toHaveURL(new RegExp(`/library\\?folder=${items['Materials/Stone']}`));
  await expect(crumbs()).toHaveText(['Stone']);
  await expect(file('Materials/Stone/Kota stone.jpg')).toBeVisible();
  await expect(file('Office colours.pdf')).toHaveCount(0);
  await shot(page, 'N2-folder');
  await page.reload();
  await expect(file('Materials/Stone/Kota stone.jpg')).toBeVisible();
  await page.getByTestId('page-up').click();
  await expect(crumbs()).toHaveText(['Materials']);
  await page.goBack();
  await expect(file('Materials/Stone/Kota stone.jpg')).toBeVisible();
  // A link to a file opens the folder it is in and marks it.
  await page.goto(`/library/${items['Standard details/Window sill.dwg']}`);
  await expect(file('Standard details/Window sill.dwg')).toHaveAttribute('aria-selected', 'true');
  await expect(file('Standard details/Parapet.dwg')).toBeVisible();
  await expect(crumbs()).toHaveText(['Standard details']);
  await page.getByTestId('page-back').click();
  await expect(page).toHaveURL(/\/library/);

  // The menu is short. What needs the desktop app says so before it is chosen, and tells what happens there.
  await page.goto('/library');
  await file('Office colours.pdf').click({ button: 'right' });
  await expect(page.getByRole('menuitem')).toContainText(['Open', 'Use in a Project…', 'Details', 'Pin', 'Remove from Library', 'Rename, move or delete…']);
  await expect(page.getByRole('menuitem')).toHaveCount(6);
  await expect(page.getByRole('menuitem', { name: /Use in a Project/ })).toContainText('In the desktop app');
  await expect(page.getByRole('menuitem', { name: /^(Cut|Copy|Delete from Storage)/ })).toHaveCount(0);
  await shot(page, 'N3-menu');
  await page.getByRole('menuitem', { name: /Use in a Project/ }).click();
  await expect(page.getByRole('dialog', { name: 'Use “Office colours.pdf” in a Project' })).toContainText('The file in the Library stays as it is.');
  await shot(page, 'N4-use');
  await page.keyboard.press('Escape');

  // A description is written in the row, or in the details. An empty one is quiet until someone points at it.
  await folder('Standard details').dblclick();
  const parapet = page.getByTestId(`library-desc-cell-${items['Standard details/Parapet.dwg']}`);
  await page.mouse.move(5, 500);
  await expect(parapet).toHaveCSS('color', 'rgba(0, 0, 0, 0)');
  await file('Standard details/Parapet.dwg').hover();
  await expect(parapet).not.toHaveCSS('color', 'rgba(0, 0, 0, 0)');
  await parapet.click();
  await page.getByTestId(`library-desc-input-${items['Standard details/Parapet.dwg']}`).fill('For flat roofs');
  await page.keyboard.press('Enter');
  await expect(parapet).toHaveText('For flat roofs');
  await file('Standard details/Parapet.dwg').getByText('Parapet.dwg').click();
  await page.keyboard.press('Space');
  const details = page.getByTestId('library-details');
  await details.getByTestId(`library-desc-cell-${items['Standard details/Parapet.dwg']}`).click();
  await details.getByRole('textbox').fill('For flat roofs only');
  await page.keyboard.press('Enter');
  await expect(details).toContainText('For flat roofs only');
  await expect(details.getByRole('button', { name: 'Use in a Project' })).toBeVisible();
  await shot(page, 'N5-details');
  await page.keyboard.press('Escape');

  // Search looks through the whole Library, into folders with that name too. A found folder opens.
  const search = page.getByTestId('library-search-input');
  await search.fill('stone');
  for (const found of ['Materials/Stone/Kota stone.jpg', 'Materials/Stone/Granite samples.pdf']) await expect(file(found)).toContainText('Studio Library / Materials / Stone');
  await expect(page.getByText('3 items found in Library')).toBeVisible();
  await shot(page, 'N6-search');
  await folder('Materials/Stone').hover();
  await folder('Materials/Stone').getByRole('button', { name: 'Open Stone' }).click();
  await expect(search).toHaveValue('');
  await expect(file('Materials/Stone/Granite samples.pdf')).toBeVisible();
  await search.fill('nothing like this');
  await page.getByRole('button', { name: 'Clear search' }).click();

  // The gallery shows folders and files as pictures, and folders open there as well.
  await page.getByTestId('library-view-btn').click();
  await page.getByTestId('view-tiles').click();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('library-gallery-grid').locator('.cw-lib-card')).toHaveCount(2);
  await page.goto('/library');
  await shot(page, 'N7-gallery');
  await folder('Templates').dblclick();
  await expect(file('Templates/Fee proposal.docx')).toBeVisible();
  await page.goto('/library?folder=' + crypto.randomUUID());
  await expect(page.getByText('This folder is not here any more')).toBeVisible();
  await page.getByRole('button', { name: 'Go to Library' }).click();
  await expect(folder('Templates')).toBeVisible();

  // The Library of a Project says whose it is, and its folders have an address as well.
  await page.goto(`/projects/${s.projectId}/library`);
  await page.getByRole('heading', { level: 2, name: 'Project Library' }).hover();
  await expect(page.getByTestId('about-card')).toContainText('only for this Project');
  await page.mouse.move(0, 0);
  const own = await addLibrary(page, 'Project references', [['', 0], ['Lighting', 0], ['Lighting/Lamp.pdf', MB]], s.projectId);
  await page.reload();
  await page.getByTestId(`library-folder-${own.Lighting}`).dblclick();
  await expect(page.getByTestId(`library-file-${own['Lighting/Lamp.pdf']}`)).toBeVisible();
  await expect(crumbs()).toHaveText(['Lighting']);
  await page.getByTestId(`library-file-${own['Lighting/Lamp.pdf']}`).click({ button: 'right' });
  await expect(page.getByRole('menuitem', { name: /Copy to the Files of this Project/ })).toBeVisible();
  await page.keyboard.press('Escape');
  await shot(page, 'N8-project');

  // On a phone a tap opens a folder, and shows the details of a file, where the description can be written.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/library');
  await page.getByTestId('library-view-btn').click();
  await page.getByTestId('view-details').click();
  await page.keyboard.press('Escape');
  await shot(page, 'N9-phone');
  await folder('Standard details').click();
  await file('Standard details/Window sill.dwg').click();
  await expect(details.getByTestId(`library-desc-cell-${items['Standard details/Window sill.dwg']}`)).toHaveText('Add description…');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);

  // A Member opens and reads, and changes nothing.
  await post(page, `/v1/orgs/${s.orgId}/invite`, { email: 'member@librarypage.test' });
  const { invitationToken } = (await (await request.get('/__test/outbox-latest?topic=send_org_invitation&recipient=member%40librarypage.test')).json()) as { invitationToken: string };
  await persona(request, 'member@librarypage.test', 'Ben Das');
  const member = await (await browser.newContext({ baseURL: info.project.use.baseURL, viewport: { width: 1366, height: 768 } })).newPage();
  await member.goto(`/?invite=${encodeURIComponent(invitationToken)}`);
  await member.getByTestId('invite-signin-btn').click();
  await member.getByTestId('auth-provider-google').click();
  await acceptTerms(member);
  await member.getByTestId('accept-invitation-btn').click();
  await expect(member.getByTestId('home-workspace')).toBeVisible();
  await member.goto('/library');
  await expect(file('Office colours.pdf', member)).toContainText('Use these for every drawing sheet');
  await expect(member.getByTestId('library-add-btn')).toHaveCount(0);
  await file('Office colours.pdf', member).click({ button: 'right' });
  await expect(member.getByRole('menuitem')).toContainText(['Open', 'Details', 'Pin']);
  await expect(member.getByRole('menuitem')).toHaveCount(3);
  expect(errors).toEqual([]);
});
