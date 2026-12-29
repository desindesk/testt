import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { post } from './adaptive-ui-helpers';
import { explorerStudio, workspaceFiles } from './explorer-seed';

const OUT_DIR = path.resolve(process.cwd(), 'audit-output/CWOS-PROJECTS-REFINEMENT');
const CAPTURE = process.env.CWOS_CAPTURE_SCREENSHOTS === '1';

async function snap(page: Page, filename: string, opts?: { fullPage?: boolean; clip?: { x: number; y: number; width: number; height: number } }) {
  if (!CAPTURE) return;
  await fs.mkdir(OUT_DIR, { recursive: true });
  await page.waitForTimeout(220);
  await page.screenshot({ path: path.join(OUT_DIR, filename), fullPage: opts?.fullPage ?? false, clip: opts?.clip });
}

async function addTypedSource(
  page: Page,
  projectId: string,
  providerKind: 'local_fs' | 'nas_smb' | 'google_drive',
  displayName: string,
  folderPaths: Array<{ path: string; folder?: boolean }>
) {
  const { connectionId } = await post<{ connectionId: string }>(page, '/v1/sources', {
    providerKind,
    displayName,
    providerAccountRef: `${providerKind}:${projectId}`,
    deviceId: crypto.randomUUID(),
    scopeOwnership: 'organisation'
  });
  const addOne = async (p: string, folder: boolean) => {
    const label = p.split('/').pop() || displayName;
    const { physicalIdentityId } = await post<{ physicalIdentityId: string }>(page, '/v1/sources/identities', {
      providerKind,
      osDeviceId: providerKind === 'nas_smb' ? 'studio-nas' : 'studio-pc',
      osInode: crypto.randomUUID(),
      lastVerifiedName: label,
      isDirectory: folder
    });
    await post(page, '/v1/sources/inclusions', {
      connectionId,
      projectId,
      sectionScope: 'work_space',
      physicalIdentityId,
      isFolderRoot: !p,
      isDirectory: folder,
      relativePath: p,
      parentRelativePath: p.includes('/') ? p.slice(0, p.lastIndexOf('/')) : ''
    });
  };
  await addOne('', true);
  for (const item of folderPaths) await addOne(item.path, Boolean(item.folder));
  return connectionId;
}

test('CWOS Projects Refinement — Full Functional Verification & Runtime Screenshot Suite', async ({ page, request }) => {
  test.setTimeout(180_000);
  page.setDefaultTimeout(15_000);
  await page.setViewportSize({ width: 1366, height: 768 });

  const s = await explorerStudio(page, request, `refinement.${Date.now()}@cwos.test`);
  await workspaceFiles(page);

  // Add realistic studio Projects with numbered names for natural sorting & diverse storage providers
  const homesSecId = (await post<{ id: string }>(page, '/v1/projects/hierarchy/sections', { name: 'Homes' })).id;
  const pCoastal = (await post<{ projectId: string }>(page, '/v1/projects', { name: 'Coastal Weekend House', sectionId: homesSecId, idempotencyKey: crypto.randomUUID() })).projectId;
  const pCourtyard = (await post<{ projectId: string }>(page, '/v1/projects', { name: 'Courtyard House', sectionId: homesSecId, idempotencyKey: crypto.randomUUID() })).projectId;
  const pNum2 = (await post<{ projectId: string }>(page, '/v1/projects', { name: 'Project 2 — Timber Loft', sectionId: homesSecId, idempotencyKey: crypto.randomUUID() })).projectId;
  const pNum10 = (await post<{ projectId: string }>(page, '/v1/projects', { name: 'Project 10 — Lake Pavilion', sectionId: homesSecId, idempotencyKey: crypto.randomUUID() })).projectId;
  const pNum1 = (await post<{ projectId: string }>(page, '/v1/projects', { name: 'Project 1 — Brick Studio', sectionId: homesSecId, idempotencyKey: crypto.randomUUID() })).projectId;

  // Descriptions for visual hierarchy verification (§08)
  await page.request.put(`/v1/projects/${pCoastal}/about`, { data: { content: '<p>A weekend residence designed around natural light and local materials.</p>', expectedAboutRevision: 1 } });
  await page.request.put(`/v1/projects/${pCourtyard}/about`, { data: { content: '<p>Passive courtyard home built with rammed earth and timber screens.</p>', expectedAboutRevision: 1 } });
  await page.request.put(`/v1/projects/${pNum1}/about`, { data: { content: '<p>Compact brick infill studio with north clerestory glazing.</p>', expectedAboutRevision: 1 } });

  // Add Notes & Tasks to Coastal & Courtyard so Export & Viewer have rich data
  await post(page, `/v1/projects/${pCoastal}/notes`, { title: 'Site Orientation Notes', content: '<p>Prevailing breeze from southwest. Shade western elevation.</p>' });
  await post(page, `/v1/projects/${pCoastal}/tasks`, { title: 'Issue structural tender drawings', priority: 'high' });
  await post(page, `/v1/projects/${pCourtyard}/tasks`, { title: 'Finalise timber louvre schedule', priority: 'medium' });

  // Storage providers: Local Disk (Hill View Villa already has local_fs), NAS on Coastal, Cloud (Google Drive) on Courtyard
  await addTypedSource(page, pCoastal, 'nas_smb', 'Coastal Weekend House', [
    { path: 'Drawings', folder: true },
    { path: 'Drawings/Site Plan.dwg', folder: false }
  ]);
  await addTypedSource(page, pCourtyard, 'google_drive', 'Courtyard House', [
    { path: 'Brief', folder: true },
    { path: 'Brief/Client Brief.pdf', folder: false }
  ]);

  // Archive one Project so Archived Projects view is populated (§04.3)
  const pArchived = (await post<{ projectId: string }>(page, '/v1/projects', { name: 'Old Timber Mill', idempotencyKey: crypto.randomUUID() })).projectId;
  await post(page, `/v1/projects/${pArchived}/archive`, {});

  // Pin Hill View Villa via UI right-click menu after navigating to /projects (§16)

  // === 02 & 03: Redesigned Projects page & updated toolbar (§04, §05, §17) ===
  await page.goto('/projects');
  await expect(page.getByRole('heading', { level: 1, name: 'Projects' })).toBeVisible();
  await expect(page.getByTestId('recent-projects')).toHaveCount(0);
  await expect(page.getByTestId('projects-filter-archived')).toBeVisible();
  await expect(page.getByTestId('projects-settings-btn')).toBeVisible();

  // Verify two-row toolbar layout (§02):
  // Row 1 right: + New Project horizontally aligned with Projects heading
  // Row 2 left: Projects | Others | All + Archive icon immediately beside All
  // Row 2 right: + Add Section, View, Settings icon aligned flush-right with + New Project
  const primaryIds = await page.locator('.cw-page-tools button:visible').evaluateAll((btns) => btns.map((b) => b.getAttribute('data-testid')));
  expect(primaryIds).toEqual(['new-project-button']);
  const secondaryIds = await page.getByTestId('projects-secondary-toolbar').locator('button:visible').evaluateAll((btns) => btns.map((b) => b.getAttribute('data-testid')));
  expect(secondaryIds).toEqual(['add-section-open', 'projects-view', 'projects-settings-btn']);

  const [titleBox, newProjBox, secBarBox, switchBox, archiveBox] = await Promise.all([
    page.locator('.cw-page-title').boundingBox(),
    page.getByTestId('new-project-button').boundingBox(),
    page.getByTestId('projects-secondary-toolbar').boundingBox(),
    page.getByTestId('mywork-switch').boundingBox(),
    page.getByTestId('projects-filter-archived').boundingBox()
  ]);
  expect(titleBox && newProjBox && secBarBox && switchBox && archiveBox).toBeTruthy();
  // + New Project horizontally aligned with Projects heading
  expect(Math.abs((newProjBox!.y + newProjBox!.height / 2) - (titleBox!.y + titleBox!.height / 2))).toBeLessThanOrEqual(4);
  // Archive icon sits immediately to the right of Projects | Others | All switcher on Row 2 left
  expect(archiveBox!.x).toBeGreaterThanOrEqual(switchBox!.x + switchBox!.width - 1);
  expect(archiveBox!.x - (switchBox!.x + switchBox!.width)).toBeLessThanOrEqual(20);
  expect(Math.abs((archiveBox!.y + archiveBox!.height / 2) - (switchBox!.y + switchBox!.height / 2))).toBeLessThanOrEqual(4);
  // Secondary toolbar sits cleanly below + New Project and shares right alignment
  expect(secBarBox!.y).toBeGreaterThan(newProjBox!.y + newProjBox!.height - 2);
  expect(Math.abs((secBarBox!.x + secBarBox!.width) - (newProjBox!.x + newProjBox!.width))).toBeLessThanOrEqual(2);

  // Pin Hill View Villa through Project context menu
  await page.getByTestId(`project-row-${s.projectId}`).click({ button: 'right' });
  await page.locator('.cw-menu-panel').getByRole('menuitem', { name: 'Pin' }).click();
  await expect(page.getByTestId(`quick-access-item-${s.projectId}`)).toBeVisible();

  // Verify no hover "Open" text button exists on rows (§17)
  await expect(page.locator('.cw-open-row')).toHaveCount(0);

  await snap(page, '02-redesigned-projects-page.png');
  const headBox = await page.locator('.cw-page-head').boundingBox();
  if (headBox) await snap(page, '03-updated-project-toolbar.png', { clip: { x: Math.max(0, headBox.x - 8), y: Math.max(0, headBox.y - 8), width: headBox.width + 16, height: headBox.height + 16 } });

  // === 44: Pinned items without permanent three-dot controls (§16) ===
  await expect(page.locator('.cw-qa-more')).toHaveCount(0);
  await expect(page.getByTestId(`quick-access-item-${s.projectId}`)).toBeVisible();
  const sidebarBox = await page.locator('.ant-layout-sider').boundingBox();
  if (sidebarBox) await snap(page, '44-pinned-items-no-three-dot.png', { clip: sidebarBox });

  // === 45: Representative button tooltips (§26) ===
  await page.getByTestId('projects-filter-archived').hover();
  await expect(page.getByRole('tooltip')).toContainText('Archived Projects');
  await snap(page, '45-button-tooltip.png');
  await page.mouse.move(10, 10);

  // === 04 & 05: Updated View dropdown & sorting options (§06, §07) ===
  await page.getByTestId('projects-view').click();
  await expect(page.getByText('Reset View')).toHaveCount(0);
  await expect(page.getByText('Projects I work on')).toHaveCount(0);
  await expect(page.getByTestId('projects-sort-name')).toBeVisible();
  await expect(page.getByTestId('projects-sort-created')).toBeVisible();
  await expect(page.getByTestId('projects-sort-modified')).toBeVisible();
  await expect(page.getByTestId('projects-sort-storage')).toBeVisible();
  await snap(page, '04-updated-view-dropdown.png');

  // Verify natural alphabetical sorting: Project 1 before Project 2 before Project 10 (§07.2)
  const homesRowsAsc = await page.locator(`[data-testid="project-row-${pNum1}"], [data-testid="project-row-${pNum2}"], [data-testid="project-row-${pNum10}"]`).evaluateAll((els) => els.map((e) => e.getAttribute('data-testid')));
  expect(homesRowsAsc).toEqual([`project-row-${pNum1}`, `project-row-${pNum2}`, `project-row-${pNum10}`]);

  // Switch order to Descending and verify reversal
  await page.getByTestId('projects-order-desc').click();
  await snap(page, '05-sorting-options.png');
  const homesRowsDesc = await page.locator(`[data-testid="project-row-${pNum1}"], [data-testid="project-row-${pNum2}"], [data-testid="project-row-${pNum10}"]`).evaluateAll((els) => els.map((e) => e.getAttribute('data-testid')));
  expect(homesRowsDesc).toEqual([`project-row-${pNum10}`, `project-row-${pNum2}`, `project-row-${pNum1}`]);
  await page.getByTestId('projects-order-asc').click();

  // === 10 & 11 & 12 & 13 & 14: Description enabled & Storage enabled with Local Disk / NAS / Cloud icons (§08, §09) ===
  await page.getByLabel('Description').check();
  await snap(page, '10-description-enabled.png');

  await page.getByTestId('show-storage').check();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId(`project-description-${pCoastal}`)).toBeVisible();
  await expect(page.getByTestId(`project-storage-${s.projectId}`)).toContainText('Local Disk');
  await expect(page.getByTestId(`project-storage-${pCoastal}`)).toContainText('NAS');
  await expect(page.getByTestId(`project-storage-${pCourtyard}`)).toContainText('Google Drive');
  await snap(page, '11-storage-enabled.png');

  // Focused provider icon clips (12, 13, 14)
  for (const [id, file] of [
    [s.projectId, '12-local-disk-icon.png'],
    [pCoastal, '13-nas-icon.png'],
    [pCourtyard, '14-cloud-icon.png']
  ] as const) {
    const row = page.getByTestId(`project-row-${id}`);
    await row.scrollIntoViewIfNeeded();
    const box = await row.boundingBox();
    if (box) await snap(page, file, { clip: { x: Math.max(0, box.x - 4), y: Math.max(0, box.y - 4), width: box.width + 8, height: box.height + 8 } });
  }

  // === 33: List hierarchy & 34: Gallery hierarchy (§19, §20) ===
  await snap(page, '33-list-hierarchy.png');
  await page.getByTestId('projects-view').click();
  await page.getByRole('radio', { name: /Gallery/i }).click();
  await page.keyboard.press('Escape');
  await expect(page.locator('.cw-gallery-group').first()).toBeVisible();
  await snap(page, '34-gallery-hierarchy.png');
  await page.getByTestId('projects-view').click();
  await page.getByRole('radio', { name: /List/i }).click();
  await page.keyboard.press('Escape');

  // === 30, 35, 31, 32: Section context menu with icons, Subsection below direct records, Section & Subsection pages (§18, §19, §20) ===
  const homesHeader = page.getByTestId(`hierarchy-section-${homesSecId}`);
  await homesHeader.scrollIntoViewIfNeeded();
  await homesHeader.getByRole('button', { name: 'Actions for Homes' }).click();
  await expect(page.locator('.cw-menu-panel').getByRole('menuitem', { name: 'Add Subsection' })).toBeVisible();
  await expect(page.locator('.cw-menu-panel').getByRole('menuitem', { name: 'Remove Section' })).toHaveClass(/ant-menu-item-danger/);
  await snap(page, '30-section-context-menu-icons.png');

  // Create Subsection "Villas" inside "Homes" and verify it appears AFTER direct Projects (§20)
  await page.locator('.cw-menu-panel').getByRole('menuitem', { name: 'Add Subsection' }).click();
  await page.getByRole('dialog').locator('input').first().fill('Villas');
  await page.getByRole('dialog').getByRole('button', { name: /Create|Add/i }).click();
  const newSubHeader = page.locator('[data-testid^="hierarchy-subsection-"]').filter({ hasText: 'Villas' }).first();
  await expect(newSubHeader).toBeVisible();

  // Verify direct Project row comes BEFORE the new Subsection header in DOM order (§20)
  const orderOk = await page.evaluate(({ pId }) => {
    const projEl = document.querySelector(`[data-testid="project-row-${pId}"]`);
    const subEl = [...document.querySelectorAll('[data-testid^="hierarchy-subsection-"]')].find((el) => el.textContent?.includes('Villas'));
    if (!projEl || !subEl) return false;
    return Boolean(projEl.compareDocumentPosition(subEl) & Node.DOCUMENT_POSITION_FOLLOWING);
  }, { pId: pCoastal });
  expect(orderOk).toBe(true);
  await snap(page, '35-subsection-below-direct-records.png');

  // Open Dedicated Section page & verify NO breadcrumbs, NO section icons, NO Up button
  await page.getByTestId(`hierarchy-section-${homesSecId}`).dblclick();
  await expect(page.getByRole('heading', { level: 1, name: 'Homes' })).toBeVisible();
  await expect(page.getByTestId('section-breadcrumb')).toHaveCount(0);
  await expect(page.getByTestId('page-nav')).toHaveCount(0);
  await expect(page.getByTestId('page-up')).toHaveCount(0);
  await expect(page.locator('.cw-section-icon')).toHaveCount(0);
  await snap(page, '31-dedicated-section-page.png');

  // Open Dedicated Subsection page
  await page.locator('[data-testid^="hierarchy-subsection-"]').filter({ hasText: 'Villas' }).first().dblclick();
  await expect(page.getByRole('heading', { level: 1, name: 'Villas' })).toBeVisible();
  await expect(page.getByTestId('section-breadcrumb')).toHaveCount(0);
  await expect(page.getByTestId('page-up')).toHaveCount(0);
  await snap(page, '32-dedicated-subsection-page.png');

  // Return to Projects via Back navigation
  await page.getByTestId('page-back').click();
  await expect(page.getByRole('heading', { level: 1, name: 'Homes' })).toBeVisible();
  await page.getByTestId('page-back').click();
  await expect(page.getByRole('heading', { level: 1, name: 'Projects' })).toBeVisible();

  // === 36 & 37: Safe Section Removal confirmation & preserved Projects (§21) ===
  await page.getByTestId(`hierarchy-section-${homesSecId}`).getByRole('button', { name: 'Actions for Homes' }).click();
  await page.locator('.cw-menu-panel').getByRole('menuitem', { name: 'Remove Section' }).click();
  await expect(page.getByRole('dialog')).toContainText('Remove “Homes” Section?');
  await expect(page.getByTestId('confirm-dialog-confirm')).toHaveText('Confirm');
  await expect(page.getByTestId('confirm-dialog-confirm')).toHaveClass(/ant-btn-dangerous/);
  await snap(page, '36-section-removal-confirmation.png');
  await page.getByTestId('confirm-dialog-confirm').click();
  await expect(page.getByTestId(`hierarchy-section-${homesSecId}`)).toHaveCount(0);
  // All Projects from Homes are preserved!
  await expect(page.getByTestId(`project-row-${pCoastal}`)).toBeVisible();
  await expect(page.getByTestId(`project-row-${pCourtyard}`)).toBeVisible();
  await snap(page, '37-preserved-projects-after-section-removal.png');

  // === 15, 16, 17: Project right-click menu, Open Original Location & Delete Confirmation Dialog (§02, §10) ===
  await page.getByTestId(`project-row-${pCourtyard}`).click({ button: 'right' });
  await expect(page.locator('.cw-menu-panel').getByRole('menuitem', { name: 'Show Source Location' })).toBeVisible();
  await snap(page, '15-project-right-click-menu.png');
  await page.locator('.cw-menu-panel').getByRole('menuitem', { name: 'Show Source Location' }).click();
  await expect(page.getByTestId('toast')).toBeVisible();
  await snap(page, '16-open-original-location-feedback.png');

  // Move Courtyard House to Trash -> check Confirmation dialog (§02)
  await page.getByTestId(`project-row-${pCourtyard}`).click({ button: 'right' });
  await page.locator('.cw-menu-panel').getByRole('menuitem', { name: 'More…' }).click();
  await page.locator('.cw-menu-panel').getByRole('menuitem', { name: 'Move to Trash' }).click();
  await expect(page.getByRole('dialog')).toContainText('Move “Courtyard House” to Trash?');
  await expect(page.getByRole('dialog')).toContainText('30 days');
  await expect(page.getByTestId('confirm-dialog-confirm')).toHaveText('Confirm');
  await expect(page.getByTestId('confirm-dialog-confirm')).toHaveClass(/ant-btn-dangerous/);
  await snap(page, '17-updated-confirmation-dialog.png');
  // Test Escape cancels safely (§02.3)
  await page.keyboard.press('Escape');
  await expect(page.getByTestId(`project-row-${pCourtyard}`)).toBeVisible();

  // Actually move two Projects to Trash so multi-select & Restore Selected work
  for (const id of [pCourtyard, pNum10]) {
    await page.getByTestId(`project-row-${id}`).click({ button: 'right' });
    await page.locator('.cw-menu-panel').getByRole('menuitem', { name: 'More…' }).click();
    await page.locator('.cw-menu-panel').getByRole('menuitem', { name: 'Move to Trash' }).click();
    await page.getByTestId('confirm-dialog-confirm').click();
    await expect(page.getByTestId(`project-row-${id}`)).toHaveCount(0);
  }
  // Trash one more for permanent delete testing
  await page.getByTestId(`project-row-${pNum2}`).click({ button: 'right' });
  await page.locator('.cw-menu-panel').getByRole('menuitem', { name: 'More…' }).click();
  await page.locator('.cw-menu-panel').getByRole('menuitem', { name: 'Move to Trash' }).click();
  await page.getByTestId('confirm-dialog-confirm').click();

  // === 06 & 07: Archived Projects icon & Archived Projects page (§04.3) ===
  await page.getByTestId('projects-filter-archived').scrollIntoViewIfNeeded();
  await page.getByTestId('projects-filter-archived').hover();
  const archBtnBox = await page.getByTestId('projects-filter-archived').boundingBox();
  if (archBtnBox) await snap(page, '06-archived-projects-icon.png', { clip: { x: Math.max(0, archBtnBox.x - 120), y: Math.max(0, archBtnBox.y - 44), width: 280, height: 110 } });
  await page.getByTestId('projects-filter-archived').click();
  await expect(page.getByRole('heading', { level: 1, name: /Archived Projects/ })).toBeVisible();
  await expect(page.getByTestId(`project-row-${pArchived}`)).toBeVisible();
  await snap(page, '07-archived-projects-page.png');
  await page.getByTestId('projects-filter-active').click();

  // === 08: Projects Settings Menu (§04.2, §11.1) ===
  await page.getByTestId('projects-settings-btn').click();
  await expect(page.locator('.cw-menu-panel').getByRole('menuitem', { name: 'Trash' })).toBeVisible();
  await expect(page.locator('.cw-menu-panel').getByRole('menuitem', { name: 'Export Project Data' })).toBeVisible();
  await expect(page.locator('.cw-menu-panel').getByRole('menuitem', { name: 'Manage Sections' })).toBeVisible();
  await expect(page.locator('.cw-menu-panel').getByRole('menuitem', { name: 'Manage Storage' })).toBeVisible();
  await expect(page.locator('.cw-menu-panel').getByRole('menuitem', { name: 'Project Display Settings' })).toHaveCount(0);
  await snap(page, '08-projects-settings-menu.png');

  // === 18, 19, 20, 21, 22, 23, 24: Trash Page Redesign, Retention Countdown, View, Direct Restore, Multi-Select & Permanent Delete (§12, §13) ===
  await page.locator('.cw-menu-panel').getByRole('menuitem', { name: 'Trash' }).click();
  await expect(page.locator('.cw-trash-heading .anticon-delete')).toBeVisible();
  await expect(page.getByTestId('trash-count')).toContainText('3');
  await expect(page.getByTestId(`trash-retention-${pCourtyard}`)).toContainText(/days? remaining/);
  await expect(page.getByTestId(`trash-restore-${pCourtyard}`)).toBeVisible();
  await snap(page, '18-trash-page.png');

  const retBox = await page.getByTestId(`project-row-${pCourtyard}`).boundingBox();
  if (retBox) await snap(page, '19-trash-retention-countdown.png', { clip: { x: Math.max(0, retBox.x - 4), y: Math.max(0, retBox.y - 4), width: retBox.width + 8, height: retBox.height + 8 } });
  const restoreBtnBox = await page.getByTestId(`trash-restore-${pCourtyard}`).boundingBox();
  if (restoreBtnBox) await snap(page, '21-direct-restore-button.png', { clip: { x: Math.max(0, restoreBtnBox.x - 16), y: Math.max(0, restoreBtnBox.y - 12), width: restoreBtnBox.width + 32, height: restoreBtnBox.height + 24 } });

  // Trash View dropdown (§12.4)
  await page.getByTestId('trash-view').click();
  await expect(page.getByText('Reset View')).toHaveCount(0);
  await snap(page, '20-trash-view-options.png');
  await page.keyboard.press('Escape');

  // Multi-selection in Trash (§13.1, §13.2)
  await page.getByTestId(`trash-select-${pCourtyard}`).click();
  await page.getByTestId(`trash-select-${pNum10}`).click();
  await expect(page.getByTestId('trash-restore-selected')).toBeVisible();
  await snap(page, '22-trash-multiple-selection.png');

  // Restore Selected (§13.4)
  await page.getByTestId('trash-restore-selected').click();
  await expect(page.getByTestId(`project-row-${pCourtyard}`)).toHaveCount(0);
  await expect(page.getByTestId(`project-row-${pNum10}`)).toHaveCount(0);
  await snap(page, '23-restore-selected-feedback.png');

  // Permanent deletion confirmation (§13.5)
  await page.getByTestId(`trash-select-${pNum2}`).click();
  await page.getByTestId('trash-delete-selected').click();
  await expect(page.getByRole('dialog')).toContainText(/cannot be undone/i);
  await expect(page.getByTestId('confirm-dialog-confirm')).toHaveText('Confirm');
  await expect(page.getByTestId('confirm-dialog-confirm')).toHaveClass(/ant-btn-dangerous/);
  await snap(page, '24-permanent-deletion-confirmation.png');
  await page.getByTestId('confirm-dialog-confirm').click();
  await expect(page.getByText('Trash is empty')).toBeVisible();

  await page.getByTestId('projects-filter-active').click();

  // === 25, 26, 27, 28, 29: Multi-Project Export (.cwos) & CWOS Export Viewer (§14, §15) ===
  await page.getByTestId('projects-settings-btn').click();
  await page.locator('.cw-menu-panel').getByRole('menuitem', { name: 'Export Project Data' }).click();
  await expect(page.getByTestId('export-dialog')).toBeVisible();
  await snap(page, '25-export-project-data-dialog.png');

  await page.getByTestId('export-select-all').click();
  await page.getByTestId(`export-project-check-${pCoastal}`).check();
  await page.getByTestId(`export-project-check-${pCourtyard}`).check();
  await expect(page.getByTestId('export-selected-count')).toContainText('2 Projects selected');
  await snap(page, '26-multiple-project-export-selection.png');

  const downloadPromise = page.waitForEvent('download');
  await page.getByTestId('export-confirm-btn').click();
  await snap(page, '27-export-progress.png');
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/\.cwos$/);
  const savedCwosPath = path.join(OUT_DIR, 'sample-export.cwos');
  if (CAPTURE) {
    await fs.mkdir(OUT_DIR, { recursive: true });
    await download.saveAs(savedCwosPath);
    const bytes = await fs.readFile(savedCwosPath);
    expect(bytes.subarray(0, 8).equals(Buffer.from([0x43, 0x57, 0x4f, 0x53, 0x50, 0x4b, 0x47, 0x00]))).toBe(true);
  }
  await expect(page.getByTestId('export-open-in-viewer')).toBeVisible();
  await snap(page, '28-generated-cwos-file-ready.png');

  // Open read-only CWOS Export Viewer (§14.5)
  await page.getByTestId('export-open-in-viewer').click();
  await expect(page.getByTestId('cwos-export-viewer')).toBeVisible();
  await expect(page.getByTestId('cwos-export-viewer')).toContainText('Read-only exported snapshot');
  await expect(page.getByTestId('cwos-export-viewer')).toContainText('Coastal Weekend House');
  await expect(page.getByTestId('cwos-export-viewer')).toContainText('Courtyard House');
  await snap(page, '29-cwos-export-viewer.png');
  await page.getByRole('button', { name: /Close/i }).first().click();

  // === 09: Individual Project Settings (§11.2) ===
  await page.goto(`/projects/${s.projectId}/settings`);
  await expect(page.getByTestId('project-settings-view')).toBeVisible();
  await expect(page.getByTestId('project-settings-general')).toBeVisible();
  await expect(page.getByTestId('project-settings-storage')).toBeVisible();
  await expect(page.getByTestId('project-settings-team')).toBeVisible();
  await expect(page.getByTestId('project-settings-structure')).toBeVisible();
  await expect(page.getByTestId('project-settings-export')).toBeVisible();
  await expect(page.getByTestId('project-settings-lifecycle')).toBeVisible();
  await snap(page, '09-individual-project-settings.png', { fullPage: true });

  // === 40, 43: Project Work Space without duplicate root, NO visible breadcrumbs, NO Up button ===
  await page.goto(`/projects/${s.projectId}`);
  await expect(page.getByTestId('ws-storage-breadcrumbs')).toHaveCount(0);
  await expect(page.getByTestId('page-nav')).toHaveCount(0);
  // Duplicate root row is hidden! First row is "01 Drawings", NOT "Hill View Villa"
  const firstRowText = await page.locator('[data-row]').first().textContent();
  expect(firstRowText).toContain('01 Drawings');
  await expect(page.getByTestId('page-up')).toHaveCount(0);
  await snap(page, '40-workspace-no-duplicate-root.png');

  // Navigate inside nested folder -> verify NO breadcrumbs & Back returns cleanly
  await page.locator('[data-row]').filter({ hasText: '01 Drawings' }).first().dblclick();
  await expect(page.getByTestId('ws-storage-breadcrumbs')).toHaveCount(0);
  await expect(page.getByTestId('page-nav')).toHaveCount(0);
  await expect(page.getByTestId('page-up')).toHaveCount(0);
  await snap(page, '43-navigation-without-up.png');

  await page.goto(`/projects/${pCoastal}`);
  await expect(page.getByTestId('ws-storage-breadcrumbs')).toHaveCount(0);

  // === 38 & 39: Smart New Folder Location Picker & Selected Destination (§22) ===
  // Verified below with desktop companion capability enabled in a dedicated test so browser-mode restrictions stay intact.

  // === 46: Dark Theme (§27) ===
  await page.goto('/projects');
  await page.getByTestId('account-trigger').click();
  await page.getByRole('menuitemradio', { name: 'Dark' }).click();
  await page.keyboard.press('Escape');
  await expect(page.locator('html')).toHaveAttribute('data-cwos-mode', 'dark');
  await snap(page, '46-dark-theme-projects.png');

  // Switch back to Light for responsive shots
  await page.getByTestId('account-trigger').click();
  await page.getByRole('menuitemradio', { name: 'Light' }).click();
  await page.keyboard.press('Escape');

  // === 47: Laptop Layout (1280x720) ===
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto('/projects');
  await expect(page.getByRole('heading', { level: 1, name: 'Projects' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  await snap(page, '47-laptop-layout.png');

  // === 48: Mobile Layout (390x844) ===
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/projects');
  await expect(page.getByRole('heading', { level: 1, name: 'Projects' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  await snap(page, '48-mobile-layout.png');
});

test('CWOS Smart New Folder Location Picker & Selected Destination (§22)', async ({ page, request }) => {
  test.setTimeout(90_000);
  page.setDefaultTimeout(15_000);
  await page.setViewportSize({ width: 1366, height: 768 });

  await explorerStudio(page, request, `smartfolder.${Date.now()}@cwos.test`);
  await workspaceFiles(page);

  // Inject desktop companion bridge AFTER browser login so WorkSpaceView enables desktop folder creation controls
  await page.addInitScript(() => {
    const noop = async () => ({});
    (window as unknown as { creativeWorkDesktop: Record<string, unknown> }).creativeWorkDesktop = {
      platform: 'win32',
      isPackaged: false,
      apiRequest: async (input: { path: string; method?: string; body?: string; headers?: Record<string, string> }) => {
        const res = await fetch(input.path, { method: input.method ?? 'GET', headers: input.headers, body: input.body, credentials: 'include' });
        const text = await res.text();
        return { ok: res.ok, status: res.status, text, contentType: res.headers.get('content-type') ?? '' };
      },
      getLocalSyncStatus: async () => ({ state: 'synced', pendingCount: 0, leaseValid: true }),
      consumePendingDeepLink: async () => null,
      onDeepLink: () => () => undefined,
      consumePendingCwosPackage: async () => null,
      onCwosPackageOpen: () => () => undefined,
      getStorageOverview: async () => ({ localDiskAvailable: true, connections: [], recentFolders: [] }),
      openProjectLocation: async () => ({ opened: true }),
      listSourceConnections: async () => {
        const res = await fetch('/v1/sources/personal', { credentials: 'include' });
        const data = (await res.json()) as { connections?: unknown[] };
        return { connections: data.connections ?? [] };
      },
      listSourceEntries: async () => {
        const res = await fetch('/v1/sources/personal', { credentials: 'include' });
        const data = (await res.json()) as { entries?: unknown[] };
        const entries = data.entries ?? [];
        return { entries, nextOffset: null, totalCount: entries.length };
      },
      prepareFileAction: noop,
      executeFileAction: noop,
      cancelFileAction: noop,
      selectSourceFolder: async () => ({ cancelled: true }),
      selectSourceFiles: async () => ({ cancelled: true }),
      connectSource: noop,
      observeSource: noop,
      openVerifiedSource: noop,
      showInFolder: noop
    };
  });

  await page.goto('/workspace/others');
  await expect(page.getByTestId('ws-new-folder-btn')).toBeVisible();
  await expect(page.getByTestId('ws-new-folder-btn')).toBeEnabled();

  // No folder selected in Global Workspace -> opens Smart New Folder location picker dialog (§22.1)
  await page.getByTestId('ws-new-folder-btn').click();
  await expect(page.getByRole('dialog', { name: 'New Folder' })).toBeVisible();
  await snap(page, '38-new-folder-location-picker.png');
  await page.keyboard.press('Escape');

  // Select an eligible folder ("References") -> New Folder uses selected folder directly (§22.2)
  await page.locator('[data-row]').filter({ hasText: 'References' }).first().click();
  await page.getByTestId('ws-new-folder-btn').click();
  await expect(page.getByTestId('ws-new-folder')).toBeVisible();
  await snap(page, '39-new-folder-selected-destination.png');
  await page.keyboard.press('Escape');
});
