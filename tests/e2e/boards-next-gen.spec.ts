import fs from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import { explorerStudio } from './explorer-seed';

const SHOT_DIR = path.resolve('audit-output/boards-complete/screenshots');

test('CWOS Next-Gen Boards: templates, contextual inspector (Edit/Details/Related), material & image cards, presentation, and reload persistence', async ({ page, request }) => {
  test.setTimeout(120_000);
  fs.mkdirSync(SHOT_DIR, { recursive: true });
  await page.setViewportSize({ width: 1440, height: 900 });

  await explorerStudio(page, request, 'boards-nextgen@studio.test');

  // 1. Open Boards library
  await page.goto('/my-work/boards');
  await expect(page.getByTestId('visual-boards-home')).toBeVisible();
  await page.screenshot({ path: path.join(SHOT_DIR, '01-boards-library-web.png') });

  // 2. Open Templates and instantiate "Materials & Finishes"
  await page.getByTestId('boards-templates-btn').click();
  await expect(page.getByText('Materials & Finishes')).toBeVisible();
  await page.getByText('Materials & Finishes').click();

  await expect(page.getByTestId('visual-board-studio')).toBeVisible({ timeout: 15_000 });
  await expect(page.getByTestId('visual-board-canvas')).toBeVisible();
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(SHOT_DIR, '02-board-canvas-materials-template-web.png') });

  // 3. Select a Material Card -> Contextual Inspector opens with Edit | Details | Related
  const materialCard = page.locator('[data-item-kind="material_card"]').first();
  await expect(materialCard).toBeVisible();
  await materialCard.click();

  const inspector = page.getByTestId('board-inspector-panel');
  await expect(inspector).toBeVisible();
  await expect(inspector.getByRole('tab', { name: 'Edit' })).toBeVisible();
  await expect(inspector.getByRole('tab', { name: 'Details' })).toBeVisible();
  await expect(inspector.getByRole('tab', { name: 'Related' })).toBeVisible();
  await page.screenshot({ path: path.join(SHOT_DIR, '03-material-inspector-edit-web.png') });

  // Switch to Details and Related tabs
  await inspector.getByRole('tab', { name: 'Details' }).click();
  await expect(inspector.getByText('Material card', { exact: false })).toBeVisible();
  await page.screenshot({ path: path.join(SHOT_DIR, '04-material-inspector-details-web.png') });

  await inspector.getByRole('tab', { name: 'Related' }).click();
  await expect(inspector.getByText('Connected on this Board', { exact: false })).toBeVisible();
  await page.screenshot({ path: path.join(SHOT_DIR, '05-material-inspector-related-web.png') });

  // 4. Add an Image card from left toolbar -> verify Image Inspector controls
  await page.getByTestId('tool-image').click();
  const imageCard = page.locator('[data-item-kind="image"]').first();
  await expect(imageCard).toBeVisible();
  await inspector.getByRole('tab', { name: 'Edit' }).click();
  await expect(inspector.getByText('Fit mode')).toBeVisible();
  await expect(inspector.getByText('Crop aspect')).toBeVisible();
  await page.screenshot({ path: path.join(SHOT_DIR, '06-image-inspector-web.png') });

  // 5. Switch to Layers tab in Inspector
  await inspector.getByRole('tab', { name: 'Layers' }).click();
  await expect(page.getByTestId('board-layers-tree')).toBeVisible();
  await page.screenshot({ path: path.join(SHOT_DIR, '07-board-layers-tab-web.png') });

  // 6. Switch to List view and Cut Sheet view
  const viewSwitch = page.getByTestId('board-view-mode');
  await viewSwitch.getByText('List').click();
  await expect(page.getByTestId('board-list-view')).toBeVisible();
  await page.screenshot({ path: path.join(SHOT_DIR, '08-board-list-view-web.png') });

  await viewSwitch.getByText('Cut Sheet').click();
  await expect(page.getByTestId('board-cutsheet-view')).toBeVisible();
  await expect(page.getByTestId('cutsheet-export-csv')).toBeVisible();
  await page.screenshot({ path: path.join(SHOT_DIR, '09-board-cutsheet-view-web.png') });

  await viewSwitch.getByText('Canvas').click();

  // 7. Command Palette (Ctrl+Shift+P)
  await page.keyboard.press('Control+Shift+P');
  await expect(page.getByTestId('board-command-palette')).toBeVisible();
  await page.screenshot({ path: path.join(SHOT_DIR, '10-board-command-palette-web.png') });
  await page.keyboard.press('Escape');

  // 8. Enter Presentation mode via header Present button & verify exit
  await page.getByTestId('board-header-present-btn').click();
  await expect(page.getByTestId('exit-presentation')).toBeVisible();
  await page.screenshot({ path: path.join(SHOT_DIR, '11-presentation-mode-web.png') });
  await page.getByTestId('exit-presentation').click();

  // 9. Reload page and verify autosaved Board + newly added image card persist
  const boardUrl = page.url();
  await page.reload();
  await expect(page.getByTestId('visual-board-studio')).toBeVisible({ timeout: 15_000 });
  expect(page.url()).toBe(boardUrl);
  await expect(page.locator('[data-item-kind="material_card"]').first()).toBeVisible();
  await expect(page.locator('[data-item-kind="image"]').first()).toBeVisible();
  await page.screenshot({ path: path.join(SHOT_DIR, '12-after-reload-persistence-web.png') });

  // 10. Responsive QA: Tablet (768px) and Mobile (390px)
  await page.setViewportSize({ width: 768, height: 1024 });
  await page.waitForTimeout(250);
  await page.screenshot({ path: path.join(SHOT_DIR, '13-board-tablet-768px.png') });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(250);
  await page.screenshot({ path: path.join(SHOT_DIR, '14-board-mobile-390px.png') });
});
