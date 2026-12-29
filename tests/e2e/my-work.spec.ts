import { expect, test, type Page } from '@playwright/test';
import { acceptTerms, persona, post } from './adaptive-ui-helpers';
import { explorerStudio, workspaceFiles } from './explorer-seed';

const part = (page: Page, name: 'Projects' | 'Others' | 'All') => page.getByTestId('mywork-switch').getByText(name, { exact: true });
const search = (page: Page) => page.locator('#cw-header-search');

test.beforeEach(async ({ page }) => { test.setTimeout(120_000); page.setDefaultTimeout(10_000); await page.setViewportSize({ width: 1366, height: 768 }); });

test('My Work has three views with one switch, and the search of the header filters each of them', async ({ page, request }) => {
  const s = await explorerStudio(page, request, 'views@mywork.test');
  const mine = await workspaceFiles(page);
  await page.goto('/');
  await expect(page.getByTestId('home-workspace')).toBeVisible();
  await expect(page.getByTestId('home-dest-projects')).toHaveCount(0);
  await page.getByTestId('home-dest-my_work').click();

  await expect(page).toHaveURL(/\/workspace$/);
  await expect(page.getByRole('heading', { level: 1, name: 'My Work' })).toBeVisible();
  await expect(page.getByRole('main').getByRole('heading', { level: 2 })).toHaveText(['Projects', 'Others']);
  await expect(page.locator('.cw-mywork-card')).toHaveCount(8);
  await search(page).fill('villa');
  await expect(page.locator('.cw-mywork-card')).toHaveCount(1);
  await expect(page.locator('[data-testid^="ws-file-row-"]')).toHaveCount(0);
  await search(page).fill('sill');
  await expect(page.getByTestId('mywork-projects')).toContainText('No Project matches.');
  await expect(page.getByTestId(`ws-file-row-${mine.references['Details/Window sill.dwg']}`)).toBeVisible();
  await search(page).fill('');

  // Others: the files alone. A folder opens with its whole path, and Up leads back.
  await part(page, 'Others').click();
  await expect(page).toHaveURL(/\/workspace\/others$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Others' })).toBeVisible();
  await expect(page.getByTestId('mywork-projects')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Add files in the desktop app' })).toHaveCount(0);
  await page.goto(`/workspace/others?folder=${mine.references['Materials/Stone']}`);
  // Universal breadcrumb & Up removal: no page-nav, no storage breadcrumbs, no page-up.
  await expect(page.getByTestId('page-nav')).toHaveCount(0);
  await expect(page.getByTestId('ws-storage-breadcrumbs')).toHaveCount(0);
  await expect(page.getByTestId('page-up')).toHaveCount(0);
  await expect(search(page)).toHaveAttribute('placeholder', 'Search in Stone');
  // Back steps up to parent folder; opening Stone and pressing Back/Forward exercises history cleanly.
  await page.getByTestId('page-back').click();
  await expect(search(page)).toHaveAttribute('placeholder', 'Search in Materials');
  await page.locator(`[data-row="${mine.references['Materials/Stone']}"]`).dblclick();
  await expect(search(page)).toHaveAttribute('placeholder', 'Search in Stone');
  await page.getByTestId('page-back').click();
  await expect(search(page)).toHaveAttribute('placeholder', 'Search in Materials');
  await page.getByTestId('page-forward').click();
  await expect(search(page)).toHaveAttribute('placeholder', 'Search in Stone');
  await expect(page.getByTestId('page-forward')).toBeDisabled();
  await expect(page.getByTestId('page-back')).toHaveText('');

  await part(page, 'Projects').click();
  await expect(page).toHaveURL(/\/projects$/);
  await search(page).fill('market');
  await expect(page.locator('[data-testid^="project-row-"]')).toHaveCount(1);
  await expect(page.getByTestId(`project-row-${s.projects['Market Hall']}`)).toBeVisible();

  // Where a page has no list of its own, the same field looks everything up. It never asks the AI service.
  let asked = 0;
  page.on('request', (r) => { if (r.url().endsWith('/v1/search/ask')) asked += 1; });
  await page.goto(`/projects/${s.projectId}/dashboard`);
  await search(page).fill('Market Hall');
  await search(page).press('Enter');
  await expect(page.getByTestId('ai-search-window')).toContainText('Market Hall');
  expect(asked).toBe(0);
});

test('Convert to Project keeps the files where they are and shows them to the Project', async ({ page, request, browser }) => {
  const s = await explorerStudio(page, request, 'convert@mywork.test');
  const mine = await workspaceFiles(page);
  await post(page, `/v1/orgs/${s.orgId}/invite`, { email: 'member@mywork.test' });
  const { invitationToken } = (await (await request.get('/__test/outbox-latest?topic=send_org_invitation&recipient=member@mywork.test')).json()) as { invitationToken: string };
  const context = await browser.newContext({ baseURL: test.info().project.use.baseURL });
  const member = await context.newPage();
  await persona(request, 'member@mywork.test', 'Dev Patel');
  await member.goto(`/?invite=${encodeURIComponent(invitationToken)}`);
  await member.getByTestId('invite-signin-btn').click();
  await member.getByTestId('auth-provider-google').click();
  await acceptTerms(member);
  await member.getByTestId('accept-invitation-btn').click();
  await expect(member.getByTestId('global-org-name')).toBeVisible();

  await page.goto('/workspace/others');
  await page.locator(`[data-row="${mine.references['']}"]`).click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Convert to Project…' }).click();
  const dialog = page.getByRole('dialog', { name: 'Convert to Project' });
  await expect(dialog.getByLabel(/Project name/)).toHaveValue('References');
  await expect(dialog).toContainText('Nothing is moved or copied.');
  await dialog.getByLabel(/Project name/).fill('Stone house');
  await dialog.getByRole('combobox', { name: 'Section (optional)' }).click();
  await page.locator('.ant-select-item-option', { hasText: 'Architecture' }).click();

  // The first try fails after the Project was made. The second one adds the files to the same Project.
  await page.route('**/add-to-project', (route) => route.abort(), { times: 1 });
  await dialog.getByTestId('convert-confirm').click();
  await expect(dialog.getByRole('alert')).toContainText('The Project is there');
  await dialog.getByTestId('convert-confirm').click();
  await expect(page).toHaveURL(/\/projects\/[0-9a-f-]{36}\/work-space$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Stone house' })).toBeVisible();
  await expect(page.getByText('Window sill.dwg')).toBeVisible();
  // What was written about the files stays with the person.
  await expect(page.getByRole('treegrid')).not.toContainText('Good for exposed sites');
  const { projects } = (await (await page.request.get('/v1/projects')).json()) as { projects: Array<{ projectId: string; name: string; sectionId: string | null }> };
  const made = projects.filter((project) => project.name === 'Stone house');
  expect(made).toHaveLength(1);
  expect(made[0]!.sectionId).toBe(s.sections.Architecture);

  await page.goto('/workspace/others');
  await expect(page.getByText('Window sill.dwg')).toBeVisible();
  // A Member without access to the Project sees neither the Project nor the files.
  await member.goto('/workspace');
  await expect(member.getByTestId('mywork-projects')).toBeVisible();
  await expect(member.getByText(/Stone house|Window sill/)).toHaveCount(0);
  expect((await member.request.get(`/v1/projects/${made[0]!.projectId}`)).status()).toBeGreaterThanOrEqual(403);
  await context.close();
});

test('The welcome of a new conversation follows the page, and each way to begin gets an answer', async ({ page, request }) => {
  await explorerStudio(page, request, 'prompts@mywork.test');
  await page.goto('/workspace');
  await page.getByTestId('ai-search-pill').click();
  const window = page.getByTestId('ai-search-window'), starters = page.getByTestId('ai-starter');
  await expect(window).toContainText('How can I help you today?');
  await expect(starters).toHaveCount(4);
  await expect(starters.first()).toHaveText('What needs attention in my 8 active Projects?');
  const before = await starters.allInnerTexts();
  await page.getByTestId('sidebar-library').click();
  await expect(page).toHaveURL(/\/library$/);
  await expect.poll(() => starters.allInnerTexts()).not.toEqual(before);
  // It reaches the top of the screen, and the page keeps its room beside it.
  const side = (await window.boundingBox())!, header = (await page.locator('.cw-shell-header').boundingBox())!;
  expect(side.y).toBe(0);
  expect(side.width).toBeGreaterThanOrEqual(280);
  expect(side.width).toBeLessThanOrEqual(340);
  expect(header.x + header.width).toBeLessThanOrEqual(side.x + 1);
  await starters.last().click();
  await expect(window.getByRole('button', { name: 'Open in Help & Guides' })).toBeVisible();
  await expect(starters).toHaveCount(0);
  await page.getByTestId('ai-more').click();
  await expect(page.getByRole('menuitem')).toHaveText(['Search conversations', 'Full screen']);
});
