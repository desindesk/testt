import crypto from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import { openProject, post, startOwner } from './adaptive-ui-helpers';

const rowNames = (page: Page, prefix: string) =>
  page.locator(`[data-testid^="${prefix}"]`).evaluateAll((rows) => rows.map((r) => r.getAttribute('data-testid')));

test('Notes My order and Board order: drag or arrow keys, saved per person, survive a reload', async ({ page, request }) => {
  test.setTimeout(120_000);
  await startOwner(page, request, 'order@personal.test', 'Orla Order', 'Order Studio');

  // Notes: three Notes, then My order, then the keyboard alternative to dragging.
  const { projectId } = await post<{ projectId: string }>(page, '/v1/projects', { name: 'Quay House', idempotencyKey: crypto.randomUUID() });
  const ids: string[] = [];
  for (const title of ['Alpha brief', 'Bravo survey', 'Charlie budget']) {
    ids.push((await post<{ id: string }>(page, `/v1/projects/${projectId}/notes`, { title, content: '<p>x</p>' })).id);
  }
  await page.reload();
  await openProject(page, projectId);
  await page.getByRole('button', { name: 'Overview', exact: true }).click();
  await page.getByTestId('overview-notes-view-all-btn').click();
  const list = () => rowNames(page, 'notes-list-row-');
  // Newest first by default, and no move handles until My order is chosen.
  await expect.poll(list).toEqual(ids.map((id) => `notes-list-row-${id}`).reverse());
  await expect(page.getByRole('button', { name: /^Move / })).toHaveCount(0);
  await page.getByTestId('notes-view-menu-btn').click();
  await page.getByRole('button', { name: 'My order' }).click();
  await expect(page.getByRole('button', { name: 'Move Charlie budget' })).toBeVisible();
  await page.getByRole('button', { name: 'Move Charlie budget' }).focus();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  const expected = [ids[1], ids[0], ids[2]].map((id) => `notes-list-row-${id}`);
  await expect.poll(list).toEqual(expected);
  await expect.poll(async () => ((await (await page.request.get(`/v1/projects/${projectId}/notes-order`)).json()) as { noteIds: string[] }).noteIds)
    .toEqual([ids[1], ids[0], ids[2]]);
  // Dragging works too: Alpha onto Bravo's place.
  await page.getByRole('button', { name: 'Move Alpha brief' }).dragTo(page.getByTestId(`notes-list-row-${ids[1]}`));
  await expect.poll(list).toEqual([ids[0], ids[1], ids[2]].map((id) => `notes-list-row-${id}`));
  await page.reload();
  await openProject(page, projectId);
  await page.getByRole('button', { name: 'Overview', exact: true }).click();
  await page.getByTestId('overview-notes-view-all-btn').click();
  await expect.poll(list).toEqual([ids[0], ids[1], ids[2]].map((id) => `notes-list-row-${id}`));

  // Boards: own Boards can be moved; the order is saved and comes back after a reload.
  const boards: string[] = [];
  for (const name of ['Moodboard', 'Site study', 'Materials']) {
    boards.push((await post<{ board: { id: string } }>(page, '/v1/boards', { name })).board.id);
  }
  await page.getByTestId('global-nav-my_work').click();
  await page.getByTestId('sidebar-boards').click();
  const grid = () => rowNames(page, 'visual-board-card-');
  await expect.poll(grid).toHaveLength(3);
  const before = await grid();
  const first = before[0]!.replace('visual-board-card-', '');
  const firstName = (await page.getByTestId(`visual-board-card-${first}`).getByRole('button').nth(1).innerText()).trim();
  await page.getByRole('button', { name: `Move ${firstName}` }).focus();
  await page.keyboard.press('ArrowRight');
  const after = [before[1], before[0], before[2]];
  await expect.poll(grid).toEqual(after);
  await page.reload();
  await page.getByTestId('global-nav-my_work').click();
  await page.getByTestId('sidebar-boards').click();
  await expect.poll(grid).toEqual(after);
});
