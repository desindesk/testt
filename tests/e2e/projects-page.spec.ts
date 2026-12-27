import crypto from 'node:crypto';
import { expect, test } from '@playwright/test';
import { post, startOwner } from './adaptive-ui-helpers';

test('Projects: Sections are offered once, the last Projects are at hand, and a menu lies above everything', async ({ page, request }) => {
  test.setTimeout(100_000);
  await page.setViewportSize({ width: 1366, height: 768 });
  await startOwner(page, request, 'projects.page@ux.test', 'Asha Rao', 'Page Studio');
  const ids: string[] = [];
  const make = async (name: string) => ids.push((await post<{ projectId: string }>(page, '/v1/projects', { name, idempotencyKey: crypto.randomUUID() })).projectId);
  for (const name of ['Alder House', 'Birch Court', 'Cedar Hall']) await make(name);
  await page.goto(`/projects/${ids[1]}`);
  await expect(page.getByRole('heading', { name: 'Birch Court' })).toBeVisible();
  await page.goto('/projects');

  // Each Project says when it last changed. The name of a studio takes two lines before anything of it is cut.
  await expect(page.getByTestId(`project-changed-${ids[0]}`)).toHaveText('Changed today');
  const named = page.getByTestId('global-org-name');
  await named.evaluate((node) => { node.textContent = 'Meridian Architecture Studio'; });
  const cut = await named.evaluate((node) => [node.scrollHeight - node.clientHeight, node.scrollWidth - node.clientWidth]);
  expect(Math.max(...cut)).toBeLessThanOrEqual(1);
  expect(Math.round((await page.locator('.cw-shell-header').boundingBox())!.height)).toBe(64);
  await named.evaluate((node) => { node.textContent = 'Page Studio'; });

  // Without Sections it says what they are for. Closing it is remembered.
  await expect(page.getByTestId('offer-sections')).toContainText('for example Residential or Interiors');
  await expect(page.getByTestId('recent-projects')).toHaveCount(0);
  await page.getByTestId('offer-sections').getByRole('button', { name: 'Add Section' }).click();
  await expect(page.getByRole('dialog', { name: 'Add Section' })).toBeVisible();
  await page.keyboard.press('Escape');
  await page.getByTestId('offer-sections').getByRole('button', { name: /close/i }).click();
  await page.reload();
  await expect(page.getByTestId(`project-row-${ids[0]}`)).toBeVisible();
  await expect(page.getByTestId('offer-sections')).toHaveCount(0);

  // A longer list starts with what was opened last.
  for (const name of ['Dune Pavilion', 'Elm Yard', 'Fir Loft', 'Glass Barn', 'Hill Studio', 'Iron Works', 'Jetty House', 'Kiln Rooms', 'Lake Lodge', 'Mill Row']) await make(name);
  await page.reload();
  const recent = page.getByTestId('recent-projects');
  await expect(recent.getByRole('button')).toHaveCount(1);
  await expect(recent.getByRole('button', { name: 'Birch Court', exact: true })).toBeVisible();

  // The menu of the lowest row in view starts short and is above the floating AI button.
  const rows = page.locator('[data-testid^="project-row-"]');
  const low = await rows.evaluateAll((all) => all.findLastIndex((row) => row.getBoundingClientRect().bottom < innerHeight - 40));
  await rows.nth(low).getByRole('button', { name: /^More actions for/ }).click();
  const menu = page.locator('.cw-menu-panel');
  await expect(menu.getByRole('menuitem')).toHaveCount(7);
  await menu.getByRole('menuitem', { name: 'More…' }).click();
  await expect(menu.getByRole('menuitem', { name: 'Archive' })).toBeVisible();
  const covered = await menu.evaluate((panel) => {
    const box = panel.getBoundingClientRect();
    return [0.1, 0.5, 0.9].flatMap((x) => [0.1, 0.5, 0.95].map((y) => document.elementFromPoint(box.left + box.width * x, box.top + box.height * y))).filter((hit) => !hit || !panel.contains(hit)).length;
  });
  expect(covered).toBe(0);
  await page.keyboard.press('Escape');

  // Trash is one icon and Archived is in View. Each says where it is and leads back.
  await expect(page.getByRole('tab')).toHaveCount(0);
  await page.getByTestId('projects-view').click();
  await page.getByTestId('projects-filter-archived').click();
  await expect(page.getByRole('heading', { level: 1, name: 'Archived Projects' })).toBeVisible();
  await page.getByTestId('projects-filter-active').click();
  await page.getByTestId('projects-filter-trashed').click();
  await expect(page.getByRole('heading', { level: 1, name: 'Trash' })).toBeVisible();
  await expect(page.getByText('Trash is empty')).toBeVisible();
  await expect(page.getByTestId('new-project-button')).toHaveCount(0);
  await expect(recent).toHaveCount(0);
  await page.getByTestId('projects-filter-active').click();
  await recent.getByRole('button', { name: 'Birch Court' }).click();
  await expect(page.getByRole('heading', { name: 'Birch Court' })).toBeVisible();
});
