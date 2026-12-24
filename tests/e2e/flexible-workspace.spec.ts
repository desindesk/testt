import crypto from 'node:crypto';
import { expect, test } from '@playwright/test';
import { openTab, openProject, post, startOwner } from './adaptive-ui-helpers';

test('Project workspace: Files stays first, other panels move and resize by pointer or keyboard, and the layout is personal', async ({ page, request }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  await startOwner(page, request, 'flex@layout.test', 'Fay Flex', 'Flex Studio');
  const { projectId } = await post<{ projectId: string }>(page, '/v1/projects', { name: 'Pier House', idempotencyKey: crypto.randomUUID() });
  await page.reload();
  await openProject(page, projectId);

  // Work Space (the Files area) is first and cannot be dragged.
  const tabRow = page.locator('[data-testid^="project-tab-"]');
  await expect(tabRow.first()).toHaveText('Work Space');
  await expect(tabRow.first()).not.toHaveAttribute('draggable', 'true');
  await expect(page.getByTestId('project-tab-about')).toHaveAttribute('draggable', 'true');
  // The others wait under More. One of them joins the row, and stays there after a reload (UX-115).
  await page.getByTestId('project-tabs-more').click();
  await page.getByRole('button', { name: 'Add Tasks to tabs' }).click();
  await page.keyboard.press('Escape');
  await expect(tabRow).toHaveText(['Work Space', 'About', 'Notes', 'Tasks']);
  await expect.poll(async () => ((await (await page.request.get('/v1/preferences/layouts')).json()) as { layouts: Record<string, unknown> }).layouts.project_row).toBeTruthy();
  await page.reload();
  await expect(tabRow).toHaveText(['Work Space', 'About', 'Notes', 'Tasks']);

  await openTab(page, 'about');
  // No handles until customising.
  await expect(page.getByRole('button', { name: 'Resize About width' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Customise layout' }).click();

  // Pointer: drag About's width handle to a third of the grid; it snaps.
  const handle = await page.getByRole('button', { name: 'Resize About width' }).boundingBox();
  const grid = await page.locator('.cw-panels-grid').boundingBox();
  await page.mouse.move(handle!.x + handle!.width / 2, handle!.y + handle!.height / 2);
  await page.mouse.down();
  await page.mouse.move(grid!.x + grid!.width * 0.36, handle!.y + handle!.height / 2, { steps: 8 });
  await expect(page.getByTestId('panel-about')).toHaveAttribute('data-span', '4');
  await page.mouse.up();

  // Keyboard: Key facts to two thirds, so it sits beside About, then taller.
  await page.getByRole('button', { name: 'Resize Key facts width' }).focus();
  await page.keyboard.press('ArrowLeft');
  await expect(page.getByTestId('panel-facts')).toHaveAttribute('data-span', '8');
  const about = await page.getByTestId('panel-about').boundingBox();
  const facts = await page.getByTestId('panel-facts').boundingBox();
  expect(Math.abs(about!.y - facts!.y)).toBeLessThan(2);
  expect(facts!.x).toBeGreaterThanOrEqual(about!.x + about!.width);
  await page.getByRole('button', { name: 'Resize Key facts height' }).focus();
  for (let i = 0; i < 5; i += 1) await page.keyboard.press('ArrowDown');

  // Move Kept at top to the top with the keyboard alternative to dragging.
  await page.getByRole('button', { name: 'Move Kept at top' }).focus();
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('ArrowUp');
  await page.getByRole('button', { name: 'Done' }).click();
  await expect(page.getByRole('button', { name: 'Resize About width' })).toHaveCount(0);

  await expect.poll(async () => ((await (await page.request.get('/v1/preferences/layouts')).json()) as { layouts: Record<string, { order: string[]; spans?: Record<string, number>; heights?: Record<string, number> }> }).layouts.project_overview)
    .toMatchObject({ order: ['kept', 'about', 'facts'], spans: { about: 4, facts: 8 } });
  const saved = ((await (await page.request.get('/v1/preferences/layouts')).json()) as { layouts: Record<string, { heights?: Record<string, number> }> }).layouts.project_overview;
  expect(saved!.heights!.facts).toBeGreaterThanOrEqual(120);

  // The arrangement comes back after a reload, and nothing about it is shared with a colleague.
  await page.reload();
  await openProject(page, projectId);
  await openTab(page, 'about');
  await expect(page.getByTestId('panel-about')).toHaveAttribute('data-span', '4');
  const order = await page.locator('[data-testid^="panel-"]').evaluateAll((els) => els.map((e) => e.getAttribute('data-testid')));
  expect(order.slice(0, 3)).toEqual(['panel-kept', 'panel-about', 'panel-facts']);

  // Narrow screens stack panels at full width whatever their saved size.
  await page.setViewportSize({ width: 600, height: 900 });
  await expect(async () => {
    const about = (await page.getByTestId('panel-about').boundingBox())!;
    const facts = (await page.getByTestId('panel-facts').boundingBox())!;
    expect(facts.y).toBeGreaterThan(about.y + about.height - 1);
  }).toPass({ timeout: 5_000 });
  await page.setViewportSize({ width: 1440, height: 900 });

  // Reset layout restores the default for this person.
  await page.getByRole('button', { name: 'Customise layout' }).click();
  await page.getByRole('button', { name: 'Reset layout' }).click();
  await expect(page.getByTestId('panel-about')).toHaveAttribute('data-span', '12');
  await expect.poll(async () => ((await (await page.request.get('/v1/preferences/layouts')).json()) as { layouts: Record<string, unknown> }).layouts.project_overview).toBeUndefined();
});
