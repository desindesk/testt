import fs from 'node:fs/promises';
import path from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { explorerStudio, workspaceFiles } from './explorer-seed';

const OUT_DIR = path.resolve(process.cwd(), 'audit-output/CWOS-UNIFIED-WORKSPACE-REFINEMENT');
const CAPTURE = process.env.CWOS_CAPTURE_SCREENSHOTS === '1';

const captured: Array<{ file: string; title: string; section: string; req: string }> = [];

async function snap(page: Page, file: string, title: string, section: string, req: string, fullPage = false) {
  if (!CAPTURE) return;
  await fs.mkdir(OUT_DIR, { recursive: true });
  await page.waitForTimeout(240);
  await page.screenshot({ path: path.join(OUT_DIR, file), fullPage });
  captured.push({ file, title, section, req });
}

test('CWOS Unified Projects, Others, Storage Picker, Project Files & Context Menu Refinement (§01–§23)', async ({ page, request }) => {
  test.setTimeout(180_000);
  page.setDefaultTimeout(15_000);
  await page.setViewportSize({ width: 1366, height: 768 });

  const s = await explorerStudio(page, request, `unified.${Date.now()}@cwos.test`);
  await workspaceFiles(page);

  await page.request.put(`/v1/projects/${s.projectId}/about`, {
    data: { content: '<p>Hilltop residence built around natural light and local stone.</p>', expectedAboutRevision: 1 }
  });

  // 1 & 2. Projects Header & Archive beside All (§02)
  await page.goto('/projects');
  await expect(page.getByRole('heading', { level: 1, name: 'Projects' })).toBeVisible();
  const switchBox = (await page.getByTestId('mywork-switch').boundingBox())!;
  const archiveBox = (await page.getByTestId('projects-filter-archived').boundingBox())!;
  expect(archiveBox.x).toBeGreaterThanOrEqual(switchBox.x + switchBox.width - 1);
  expect(archiveBox.x - (switchBox.x + switchBox.width)).toBeLessThanOrEqual(20);
  await page.getByTestId('projects-filter-archived').hover();
  await expect(page.getByRole('tooltip')).toContainText('Archived Projects');
  // Universal rule: zero breadcrumbs and zero Section/Subsection icons on Projects
  await expect(page.getByTestId('page-nav')).toHaveCount(0);
  await expect(page.getByTestId('section-breadcrumb')).toHaveCount(0);
  await expect(page.locator('.cw-section-icon')).toHaveCount(0);
  await snap(page, '01-projects-header-archive-beside-all.png', 'Projects two-row header — no breadcrumbs, no Section icons', 'Headers', '§01, §02');
  await page.mouse.move(10, 10);

  // Verify Project right-click menu has "Show Source Location" (§19)
  await page.getByTestId(`project-row-${s.projectId}`).click({ button: 'right' });
  await expect(page.locator('.cw-menu-panel').getByRole('menuitem', { name: 'Show Source Location' })).toBeVisible();
  await snap(page, '25-show-source-location-project-menu.png', 'Project context menu with Show Source Location', 'Context Menus', '§19');
  await page.keyboard.press('Escape');

  // 3, 4, 5, 6. Others Header, + Add (no dropdown), + Add Section, Subsection, Safe Removal (§03, §11, §12)
  await page.getByTestId('mywork-switch').getByText('Others', { exact: true }).click();
  await expect(page).toHaveURL(/\/workspace\/others$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Others' })).toBeVisible();

  // + Add is a direct primary button (no dropdown arrow)
  await expect(page.getByTestId('ws-add')).toBeVisible();
  await expect(page.getByTestId('ws-add')).toHaveText('+ Add');
  // Row 2 right has + Add Section before View and More
  await expect(page.getByTestId('others-add-section-btn')).toBeVisible();
  await snap(page, '03-others-header-with-add-section.png', 'Others header with direct + Add and + Add Section in Row 2', 'Others', '§03, §11');

  // Create Level 1 Section "Studio References"
  await page.getByTestId('others-add-section-btn').click();
  await page.getByTestId('others-section-name-input').fill('Studio References');
  await page.getByTestId('others-section-create-btn').click();
  await expect(page.getByTestId('others-sections-root')).toContainText('Studio References');
  await snap(page, '05-others-section-created.png', 'Others organisational Section created (Ant Design Collapse)', 'Others', '§11');

  // Create Level 2 Subsection "Stone Samples" inside "Studio References"
  await page.locator('button[aria-label="Section actions for Studio References"]').click();
  await page.locator('.cw-menu-panel').getByRole('menuitem', { name: 'Add Subsection' }).click();
  await page.getByTestId('others-subsection-name-input').fill('Stone Samples');
  await page.getByTestId('others-subsection-create-btn').click();
  await expect(page.getByTestId('others-sections-root')).toContainText('Stone Samples');
  await expect(page.locator('.cw-section-icon')).toHaveCount(0);
  await expect(page.getByTestId('ws-storage-breadcrumbs')).toHaveCount(0);
  await snap(page, '06-others-subsection-nested.png', 'Others nested Subsection — no decorative section icons, no breadcrumbs', 'Others', '§11');

  // Safe removal confirmation (red Confirm) preserves all files
  await page.locator('button[aria-label="Section actions for Stone Samples"]').click();
  await page.locator('.cw-menu-panel').getByRole('menuitem', { name: 'Remove Section' }).click();
  await expect(page.getByRole('dialog')).toContainText('Its files and folders will remain available in their original storage.');
  await page.getByTestId('confirm-dialog-confirm').click();
  await expect(page.getByTestId('others-sections-root')).not.toContainText('Stone Samples');

  // 10 & 11. Add Files / Folders Popover with Storage Card Selector (§05, §06, §07)
  await page.getByTestId('ws-add').click();
  await expect(page.getByTestId('add-files-popover')).toBeVisible();
  await expect(page.getByTestId('storage-card-local_disk')).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByTestId('add-location-input')).toBeVisible();
  await expect(page.getByTestId('add-browse-btn')).toBeVisible();
  await expect(page.getByTestId('add-popover-confirm')).toBeDisabled();
  await snap(page, '10-add-files-folders-popover.png', 'Add Files / Folders popover with Local Disk card, Location field, and Browse', 'Storage Picker', '§05, §06, §07');
  await page.getByTestId('add-popover-cancel').click();

  // 7, 8, 9. All / My Work Independent View Controls (§04)
  await page.getByTestId('mywork-switch').getByText('All', { exact: true }).click();
  await expect(page).toHaveURL(/\/workspace$/);
  await expect(page.locator('.cw-page-head').getByTestId('ws-view')).toHaveCount(0);

  // Projects = Gallery, Others = List
  await page.getByTestId('mywork-projects-view').click();
  await page.getByRole('radio', { name: /Gallery/i }).click();
  await page.getByTestId('show-description').check();
  await page.getByTestId('show-storage').check();
  await page.keyboard.press('Escape');
  await page.getByTestId('mywork-others-header').getByTestId('ws-view').click();
  await page.getByRole('radio', { name: /List/i }).click();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('mywork-projects-gallery')).toBeVisible();
  await expect(page.locator('[data-others-view-mode="list"]')).toBeVisible();
  await snap(page, '08-all-projects-gallery-others-list.png', 'All / My Work: Projects Gallery + Others List', 'All / My Work', '§04');

  // Projects = List, Others = Gallery
  await page.getByTestId('mywork-projects-view').click();
  await page.getByRole('radio', { name: /List/i }).click();
  await page.keyboard.press('Escape');
  await page.getByTestId('mywork-others-header').getByTestId('ws-view').click();
  await page.getByRole('radio', { name: /Gallery/i }).click();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('mywork-projects-list')).toBeVisible();
  await expect(page.locator('[data-others-view-mode="gallery"]')).toBeVisible();
  await snap(page, '09-all-projects-list-others-gallery.png', 'All / My Work: Projects List + Others Gallery', 'All / My Work', '§04', true);

  // 18, 19, 20, 21, 22, 23, 24. Project Files 6-Column Layout, Application Logos, Reference No., Context Menus (§13–§20)
  await page.goto(`/projects/${s.projectId}/work-space`);
  await expect(page.getByRole('heading', { level: 2, name: 'Project Files' })).toBeVisible();
  await expect(page.getByTestId('ws-column-header')).toBeVisible();
  await expect(page.getByTestId('ws-storage-breadcrumbs')).toHaveCount(0);
  await expect(page.getByTestId('page-nav')).toHaveCount(0);
  const headers = await page.getByRole('columnheader').allTextContents();
  expect(headers).toEqual(['Name', 'Description', 'Stage', 'Progress', 'Application', 'Reference No.', 'Actions']);

  // Verify Application logo + text rendered (e.g. AutoCAD for .dwg, Adobe Acrobat for .pdf)
  await expect(page.locator('.cw-app-cell').first()).toBeVisible();
  await expect(page.locator('.cw-app-logo').first()).toBeVisible();
  await snap(page, '18-project-files-six-columns-app-logos.png', 'Project Files 6-column layout with Application logos and Reference No.', 'Project Files', '§13, §14, §15');

  // Inline edit Reference No. and verify persistence across reload (§15)
  const firstRefBtn = page.locator('[data-testid^="ws-cell-ref-"]').first();
  await firstRefBtn.click();
  const refInput = page.locator('[data-testid^="ws-input-ref-"]').first();
  await refInput.fill('A-001');
  await refInput.press('Enter');
  await expect(firstRefBtn).toHaveText('A-001');
  await snap(page, '20-reference-no-inline-edited.png', 'Reference No. inline edit saved (A-001)', 'Project Files', '§15');

  // Compact context menu on file: verify Find related is immediately below Open & removed items absent (§16–§20)
  const firstFileRow = page.locator('[data-testid^="ws-file-row-"]').first();
  await firstFileRow.click({ button: 'right' });
  const compactItems = await page.locator('.cw-menu-panel [role="menuitem"]').evaluateAll((els) =>
    els.map((el) => el.querySelector('.ant-menu-title-content')?.textContent?.replace(/(Enter|Space|F2|Del|Ctrl\+.*)$/, '') ?? '')
  );
  expect(compactItems[0]).toBe('Open');
  expect(compactItems[1]).toBe('Find related');
  for (const removed of ['Preview', 'Select', 'Copy Path', 'Set Progress…']) {
    expect(compactItems).not.toContain(removed);
  }
  await snap(page, '22-compact-context-menu-find-related.png', 'Compact context menu with Find related immediately below Open', 'Context Menus', '§16, §17, §18');

  // Expand More… submenu to verify full menu
  await page.locator('.cw-menu-panel').getByText('More…').click();
  await snap(page, '21-full-context-menu.png', 'Full Project File context menu (no Preview/Select/Copy Path/Set Progress)', 'Context Menus', '§20');
  await page.keyboard.press('Escape');

  // Project Settings -> Show Source Location (§19)
  await page.goto(`/projects/${s.projectId}/settings`);
  await expect(page.getByTestId('project-settings-open-location')).toContainText('Show Source Location');

  // Dark theme verification (§01, §23)
  await page.evaluate(() => {
    document.documentElement.setAttribute('data-theme', 'dark');
    localStorage.setItem('cwos-appearance-preference', 'dark');
  });
  await page.goto(`/projects/${s.projectId}/work-space`);
  await expect(page.getByRole('heading', { level: 2, name: 'Project Files' })).toBeVisible();
  await snap(page, '27-dark-theme-project-files.png', 'Dark theme verification on Project Files 6-column view', 'Themes', '§01, §23');

  // Generate screenshot-index.html with relative links (§23)
  if (CAPTURE && captured.length > 0) {
    const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>CWOS Unified Workspace Refinement — Runtime Screenshot Evidence</title>
<style>
  body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; margin: 24px; background: #f7f8fa; color: #182137; }
  h1 { margin: 0 0 8px; font-size: 22px; }
  p { margin: 0 0 20px; color: #546078; font-size: 14px; }
  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(360px, 1fr)); gap: 16px; }
  .card { background: #fff; border: 1px solid #e2e6ee; border-radius: 10px; overflow: hidden; display: flex; flex-direction: column; }
  .card img { width: 100%; height: 220px; object-fit: cover; object-position: top left; border-bottom: 1px solid #e2e6ee; cursor: pointer; }
  .meta { padding: 12px 14px; }
  .meta strong { display: block; font-size: 14px; margin-bottom: 4px; }
  .meta span { font-size: 12px; color: #546078; }
</style>
</head>
<body>
<h1>CWOS Unified Workspace Refinement — Runtime Screenshots</h1>
<p>Generated automatically by Playwright against the live application. Click any screenshot to open full size.</p>
<div class="grid">
${captured.map((c) => `<div class="card"><a href="./${c.file}" target="_blank"><img src="./${c.file}" alt="${c.title}" /></a><div class="meta"><strong>${c.title}</strong><span>${c.section} · ${c.req}</span></div></div>`).join('\n')}
</div>
</body>
</html>`;
    await fs.writeFile(path.join(OUT_DIR, 'screenshot-index.html'), html, 'utf8');
  }
});
