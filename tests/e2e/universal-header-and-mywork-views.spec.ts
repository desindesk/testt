import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { post } from './adaptive-ui-helpers';
import { explorerStudio, workspaceFiles } from './explorer-seed';

const OUT_DIR = path.resolve(process.cwd(), 'audit-output/CWOS-HEADER-LOCK');
const CAPTURE = process.env.CWOS_CAPTURE_SCREENSHOTS === '1';

async function snap(page: Page, filename: string, fullPage = false) {
  if (!CAPTURE) return;
  await fs.mkdir(OUT_DIR, { recursive: true });
  await page.waitForTimeout(260);
  await page.screenshot({ path: path.join(OUT_DIR, filename), fullPage });
}

test('Universal two-row header lock and independent Projects / Others views across standalone and All / My Work', async ({ page, request }) => {
  test.setTimeout(150_000);
  page.setDefaultTimeout(12_000);
  await page.setViewportSize({ width: 1366, height: 768 });

  const s = await explorerStudio(page, request, `headerlock.${Date.now()}@cwos.test`);
  await workspaceFiles(page);

  // Add descriptions to Projects so optional Description & Storage can be verified independently
  await page.request.put(`/v1/projects/${s.projectId}/about`, {
    data: { content: '<p>Hilltop stone residence oriented toward morning light.</p>', expectedAboutRevision: 1 }
  });
  const pExtra = (await post<{ projectId: string }>(page, '/v1/projects', {
    name: 'Courtyard Residence',
    sectionId: s.sections.Architecture,
    idempotencyKey: crypto.randomUUID()
  })).projectId;
  await page.request.put(`/v1/projects/${pExtra}/about`, {
    data: { content: '<p>Passive courtyard house with timber screens.</p>', expectedAboutRevision: 1 }
  });

  // 1. Standalone Projects Page (§02)
  await page.goto('/projects');
  await expect(page.getByRole('heading', { level: 1, name: 'Projects' })).toBeVisible();
  const projHead = page.locator('.cw-page-head');
  const projTitleBox = (await projHead.locator('.cw-page-title').boundingBox())!;
  const projPrimaryBox = (await page.getByTestId('new-project-button').boundingBox())!;
  const projSwitchBox = (await page.getByTestId('mywork-switch').boundingBox())!;
  const projArchiveBox = (await page.getByTestId('projects-filter-archived').boundingBox())!;
  const projSecondaryBox = (await page.getByTestId('projects-secondary-toolbar').boundingBox())!;

  // Row 1: Projects heading left, + New Project right
  expect(Math.abs(projPrimaryBox.y + projPrimaryBox.height / 2 - (projTitleBox.y + projTitleBox.height / 2))).toBeLessThanOrEqual(4);
  // Row 2 left: Archive icon immediately right of All
  expect(projArchiveBox.x).toBeGreaterThanOrEqual(projSwitchBox.x + projSwitchBox.width - 1);
  expect(projArchiveBox.x - (projSwitchBox.x + projSwitchBox.width)).toBeLessThanOrEqual(20);
  expect(Math.abs(projArchiveBox.y + projArchiveBox.height / 2 - (projSwitchBox.y + projSwitchBox.height / 2))).toBeLessThanOrEqual(4);
  // Row 2 right: + Add Section | View | Settings aligned flush-right with + New Project
  const projSecondaryIds = await page.getByTestId('projects-secondary-toolbar').locator('button:visible').evaluateAll((btns) => btns.map((b) => b.getAttribute('data-testid')));
  expect(projSecondaryIds).toEqual(['add-section-open', 'projects-view', 'projects-settings-btn']);
  expect(projSecondaryBox.y).toBeGreaterThan(projPrimaryBox.y + projPrimaryBox.height - 2);
  expect(Math.abs(projSecondaryBox.x + projSecondaryBox.width - (projPrimaryBox.x + projPrimaryBox.width))).toBeLessThanOrEqual(2);

  // Set standalone Projects to List + Description off (explicitly distinct from All / My Work)
  await page.getByTestId('projects-view').click();
  await page.getByRole('radio', { name: /List/i }).click();
  await page.keyboard.press('Escape');
  await snap(page, '01-projects-two-row-header.png');

  // 2. Standalone Others Page (§03)
  await page.getByTestId('mywork-switch').getByText('Others', { exact: true }).click();
  await expect(page).toHaveURL(/\/workspace\/others$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Others' })).toBeVisible();

  const othersHead = page.locator('.cw-page-head');
  const othersTitleBox = (await othersHead.locator('.cw-page-title').boundingBox())!;
  const othersPrimaryBox = (await page.getByTestId('ws-add').boundingBox())!;
  const othersSwitchBox = (await page.getByTestId('mywork-switch').boundingBox())!;
  const othersSecondaryBox = (await page.getByTestId('ws-secondary-toolbar').boundingBox())!;

  // Identical header alignment to Projects
  expect(Math.round(othersTitleBox.x)).toBe(Math.round(projTitleBox.x));
  expect(Math.abs(othersPrimaryBox.y + othersPrimaryBox.height / 2 - (othersTitleBox.y + othersTitleBox.height / 2))).toBeLessThanOrEqual(4);
  expect(othersSecondaryBox.y).toBeGreaterThan(othersPrimaryBox.y + othersPrimaryBox.height - 2);
  expect(Math.abs(othersSecondaryBox.x + othersSecondaryBox.width - (othersPrimaryBox.x + othersPrimaryBox.width))).toBeLessThanOrEqual(2);
  expect(Math.round(othersSwitchBox.x)).toBe(Math.round(projSwitchBox.x));

  // Verify + Add is primary in Row 1, and View + More sit in Row 2
  expect(await page.getByTestId('ws-add').evaluate((el) => el.classList.contains('ant-btn-primary'))).toBe(true);
  await expect(page.getByTestId('ws-secondary-toolbar').getByTestId('ws-view')).toBeVisible();
  await expect(page.getByTestId('ws-secondary-toolbar').getByTestId('ws-more')).toBeVisible();

  // Set standalone Others to Gallery (to prove standalone Others stays independent from All / My Work Others!)
  await page.getByTestId('ws-view').click();
  await expect(page.getByTestId('reset-view')).toHaveCount(0);
  await page.getByRole('radio', { name: /Gallery/i }).click();
  await page.keyboard.press('Escape');
  await expect(page.locator('[data-others-view-mode="gallery"]')).toBeVisible();
  await snap(page, '02-others-two-row-header.png');

  // 3. Combined All / My Work Page (§04, §05, §06, §07)
  await page.getByTestId('mywork-switch').getByText('All', { exact: true }).click();
  await expect(page).toHaveURL(/\/workspace$/);
  await expect(page.getByRole('heading', { level: 1, name: 'My Work' })).toBeVisible();

  // Top PageHead has NO shared View button, and has + New Project in Row 1 right
  await expect(page.locator('.cw-page-head').getByTestId('ws-view')).toHaveCount(0);
  await expect(page.locator('.cw-page-head').getByTestId('mywork-projects-view')).toHaveCount(0);
  await expect(page.locator('.cw-page-head').getByTestId('mywork-new-project')).toBeVisible();

  // Separate independent View controls beside Projects and Others section headers
  await expect(page.getByTestId('mywork-projects-header').getByTestId('mywork-projects-view')).toBeVisible();
  await expect(page.getByTestId('mywork-others-header').getByTestId('ws-view')).toBeVisible();

  // No "Changed today" / Date Modified labels in Projects
  await expect(page.getByTestId('mywork-projects')).not.toContainText(/Changed today|Modified/i);

  // Combination A: Projects = Gallery (with Description + Storage) AND Others = List
  await page.getByTestId('mywork-projects-view').click();
  await page.getByRole('radio', { name: /Gallery/i }).click();
  await page.getByTestId('show-description').check();
  await page.getByTestId('show-storage').check();
  await page.keyboard.press('Escape');

  await page.getByTestId('mywork-others-header').getByTestId('ws-view').click();
  await page.getByRole('radio', { name: /List/i }).click();
  await page.keyboard.press('Escape');

  await expect(page.getByTestId('mywork-projects-gallery')).toBeVisible();
  await expect(page.getByTestId('mywork-projects-list')).toHaveCount(0);
  await expect(page.locator('[data-others-view-mode="list"]')).toBeVisible();
  await expect(page.getByTestId(`mywork-project-desc-${s.projectId}`)).toBeVisible();
  await expect(page.getByTestId(`mywork-project-storage-${s.projectId}`)).toContainText('Local Disk');
  await snap(page, '03-all-projects-gallery-others-list.png');

  // Combination B: Projects = List AND Others = Gallery (changing one never affects the other)
  await page.getByTestId('mywork-projects-view').click();
  await page.getByRole('radio', { name: /List/i }).click();
  await page.keyboard.press('Escape');
  // Others must STILL be List after changing Projects to List
  await expect(page.getByTestId('mywork-projects-list')).toBeVisible();
  await expect(page.locator('[data-others-view-mode="list"]')).toBeVisible();

  await page.getByTestId('mywork-others-header').getByTestId('ws-view').click();
  await page.getByRole('radio', { name: /Gallery/i }).click();
  await page.keyboard.press('Escape');
  // Projects must STILL be List after changing Others to Gallery
  await expect(page.getByTestId('mywork-projects-list')).toBeVisible();
  await expect(page.locator('[data-others-view-mode="gallery"]')).toBeVisible();
  await snap(page, '04-all-projects-list-others-gallery.png', true);

  // 4. Independent persistence across reload & tab switching (§06)
  await page.waitForTimeout(450);
  await page.reload();
  await expect(page.getByTestId('mywork-projects-list')).toBeVisible();
  await expect(page.locator('[data-others-view-mode="gallery"]')).toBeVisible();

  // Standalone Projects must still be List with Description OFF (not overwritten by All/Projects Description ON)
  await page.getByTestId('mywork-switch').getByText('Projects', { exact: true }).click();
  await expect(page).toHaveURL(/\/projects$/);
  await expect(page.getByTestId(`project-description-${s.projectId}`)).toHaveCount(0);

  // Switch standalone Others to List and verify All/Others remains Gallery!
  await page.getByTestId('mywork-switch').getByText('Others', { exact: true }).click();
  await expect(page).toHaveURL(/\/workspace\/others$/);
  await expect(page.locator('[data-others-view-mode="gallery"]')).toBeVisible();
  await page.getByTestId('ws-view').click();
  await page.getByRole('radio', { name: /List/i }).click();
  await page.keyboard.press('Escape');
  await expect(page.locator('[data-others-view-mode="list"]')).toBeVisible();

  // Back to All -> Projects still List, Others STILL Gallery!
  await page.getByTestId('mywork-switch').getByText('All', { exact: true }).click();
  await expect(page).toHaveURL(/\/workspace$/);
  await expect(page.getByTestId('mywork-projects-list')).toBeVisible();
  await expect(page.locator('[data-others-view-mode="gallery"]')).toBeVisible();

  // 5. Mobile responsive check
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(200);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  await snap(page, '05-mobile-responsive-all.png');
});
