import crypto from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import { openSidebar, post, startOwner } from './adaptive-ui-helpers';
import { explorerStudio } from './explorer-seed';

const shot = async (page: Page, name: string) => { if (process.env.WALK) { await page.waitForTimeout(500); await page.screenshot({ path: `${process.env.WALK}/${name}.png` }); } };
const items = (page: Page) => page.locator('[data-testid^="canvas-item-"]');
/** Pairs of items that lie on each other. */
const covered = (page: Page) => items(page).evaluateAll((all) => { const boxes = all.map((e) => e.getBoundingClientRect()); let n = 0;
  boxes.forEach((a, i) => boxes.slice(i + 1).forEach((b) => { if (a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1) n += 1; })); return n; });

test('An open Board has one row above it, fills the page, and nothing moves or lies on anything else', async ({ page, request }) => {
  test.setTimeout(120_000);
  page.setDefaultTimeout(10_000);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.setViewportSize({ width: 1366, height: 768 });
  const s = await explorerStudio(page, request, 'boards.page@explorer.test');
  const { task } = await post<{ task: { id: string } }>(page, '/v1/tasks', { title: 'Send the plan', projectId: s.projectId, idempotencyKey: crypto.randomUUID() });
  const { board } = await post<{ board: { id: string } }>(page, '/v1/boards', { name: 'Facade ideas' });
  await post(page, '/v1/boards', { name: 'Kitchen' });
  for (const [kind, id, label, x] of [['work_space_file', s.items['01 Drawings/Floor Plans/Ground floor.dwg'], 'Ground floor.dwg', 40], ['task', task.id, 'Send the plan', 340]] as const)
    await post(page, `/v1/visual-boards/${board.id}/items`, { kind: 'cwos_record', x, y: 60, width: 260, sourceTargetKind: kind, sourceTargetId: id, sourceProjectId: s.projectId, payload: { label } });

  // The list: what is on it, who sees it, when it changed, and a picture with a box for each item.
  await page.goto('/my-work/boards');
  const card = page.getByTestId(`visual-board-card-${board.id}`);
  await expect(card).toContainText('2 items · Changed today');
  await expect(card.locator('.cw-board-card-who')).toHaveText('Private');
  await expect(card.locator('.cw-board-card-who .anticon-lock')).toBeVisible();
  // The handle comes with the pointer or the keyboard and moves no name out of line.
  const handle = card.getByRole('button', { name: 'Move Facade ideas' });
  await page.mouse.move(700, 740);
  await expect(handle).toHaveCSS('opacity', '0');
  await card.hover();
  await expect(handle).toHaveCSS('opacity', '1');
  const lefts = await page.locator('.cw-board-card').evaluateAll((all) => all.map((one) => Math.round(one.querySelector('strong')!.getBoundingClientRect().left - one.getBoundingClientRect().left)));
  expect(new Set(lefts).size, lefts.join()).toBe(1);
  await expect(card.locator('svg rect')).toHaveCount(2);
  await expect(card).not.toContainText('Ground floor');
  await shot(page, 'V1-list');

  await card.getByRole('button', { name: 'Open Facade ideas', exact: true }).first().click();
  const canvas = page.getByTestId('visual-board-canvas');
  await expect(items(page)).toHaveCount(2);
  expect((await page.getByTestId('visual-board-header').boundingBox())!.height).toBe(48);
  const box = (await canvas.boundingBox())!;
  expect(Math.round(box.y + box.height)).toBe(768);
  expect(box.height).toBeGreaterThan(640);
  expect(await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight)).toBe(true);
  // The arrow of the header, and the one of the Board that leads to all Boards.
  await expect(page.getByRole('button', { name: /back/i })).toHaveCount(2);
  await shot(page, 'V2-board');

  // New items find a free place, also when the part on screen is full, and are always in view.
  for (const tool of ['note', 'image', 'column', 'text', 'note', 'note', 'note', 'note', 'note']) {
    const before = await items(page).count();
    await page.getByTestId(`tool-${tool}`).click();
    await expect(items(page)).toHaveCount(before + 1);
    const last = (await items(page).last().boundingBox())!, area = (await canvas.boundingBox())!;
    expect(last.y, tool).toBeGreaterThanOrEqual(area.y - 1);
    expect(last.y, tool).toBeLessThan(area.y + area.height);
    expect(await covered(page), tool).toBe(0);
  }
  await shot(page, 'V3-many');

  // Choosing an item shows what can be done beside it. The Board stays where it is, and there is no glow.
  await page.getByRole('button', { name: 'Fit', exact: true }).click();
  await canvas.click({ position: { x: box.width - 30, y: 30 } });
  const bar = page.getByTestId('visual-board-context-toolbar');
  await expect(bar).toHaveCount(0);
  const at = await canvas.boundingBox();
  const note = page.locator('[data-item-kind="note"]').first();
  const shadow = await note.evaluate((element) => getComputedStyle(element).boxShadow);
  await note.click({ position: { x: 5, y: 5 } });
  await expect(bar).toBeVisible();
  expect(await canvas.boundingBox()).toEqual(at);
  expect(await note.evaluate((element) => getComputedStyle(element).boxShadow)).toBe(shadow);
  await expect(bar.getByRole('button')).toHaveText(['B', 'I', 'Duplicate', 'Remove', '']);
  const barBox = (await bar.boundingBox())!, noteBox = (await note.boundingBox())!;
  expect(barBox.y + barBox.height <= noteBox.y || barBox.y >= noteBox.y + noteBox.height).toBe(true);
  await page.getByTestId('board-selection-more').click();
  await expect(page.getByRole('menuitem')).toContainText(['Bring to front', 'Bring forward', 'Send backward', 'Send to back', 'Lock in place', 'Show in a second place', 'Set aside', 'Move to another Board…']);
  await shot(page, 'V4-chosen');
  const count = await items(page).count();
  await page.getByRole('menuitem', { name: /^Set aside/ }).click();
  await expect(items(page)).toHaveCount(count - 1);
  await page.getByTestId('board-unsorted-drawer').getByRole('button', { name: 'Put on the Board' }).click();
  await expect(items(page)).toHaveCount(count);
  expect(await covered(page)).toBe(0);
  await page.getByTestId('board-unsorted-drawer').getByRole('button', { name: 'Close' }).click();

  // The other tools stand by what they are for. A browser cannot choose a file, so it offers none and makes up none.
  await page.getByTestId('tool-more').click();
  for (const heading of ['Write', 'Files, links and Boards', 'Draw']) await expect(page.getByTestId('visual-board-toolbar').getByText(heading, { exact: true })).toBeVisible();
  await expect(page.getByTestId('tool-file_ref')).toHaveCount(0);
  await shot(page, 'V5-more');
  await page.keyboard.press('Escape');

  // What is seldom needed is in one menu, and works from there.
  await page.getByTestId('board-menu').click();
  await shot(page, 'V6-menu');
  await page.getByRole('menuitem', { name: 'Grid', exact: true }).click();
  await expect(canvas).toHaveCSS('background-image', /linear-gradient/);
  await page.getByTestId('board-menu').click();
  await page.getByRole('menuitem', { name: 'Find on this Board…' }).click();
  await page.getByRole('searchbox', { name: 'Find on this Board' }).fill('Send the plan');
  await page.keyboard.press('Enter');
  await expect(page.locator('[data-item-kind="cwos_record"]').filter({ hasText: 'Send the plan' })).toBeInViewport();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('searchbox', { name: 'Find on this Board' })).toHaveCount(0);
  await page.getByTestId('board-menu').click();
  await page.getByRole('menuitem', { name: 'Save a copy or print…' }).click();
  const copy = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Plain text (.txt)' }).click();
  expect((await copy).suggestedFilename()).toBe('Facade ideas.txt');
  await page.getByTestId('board-menu').click();
  await page.getByRole('menuitem', { name: 'Show full screen' }).click();
  await expect(page.getByTestId('visual-board-toolbar')).toHaveCount(0);
  await page.getByTestId('exit-presentation').click();
  await page.getByTestId('board-back-home').click();
  await expect(page.getByTestId('visual-boards-home')).toBeVisible();
  expect(errors).toEqual([]);
});

test('A Board on a phone: one row above, the tools below, and a finger moves it', async ({ browser, page, request }, info) => {
  await startOwner(page, request, 'boards.phone@ux.test', 'Asha Rao', 'Phone Studio');
  const { board } = await post<{ board: { id: string } }>(page, '/v1/boards', { name: 'A Board with a rather long name for a phone' });
  const context = await browser.newContext({ baseURL: info.project.use.baseURL, viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, storageState: await page.context().storageState() });
  const phone = await context.newPage();
  await phone.goto(`/my-work/boards/${board.id}`);
  const canvas = phone.getByTestId('visual-board-canvas');
  await expect(canvas).toBeVisible();
  expect((await phone.getByTestId('visual-board-header').boundingBox())!.height).toBe(48);
  const area = (await canvas.boundingBox())!, tools = (await phone.getByTestId('visual-board-toolbar').boundingBox())!, pill = (await phone.getByTestId('ai-search-pill').boundingBox())!;
  expect(area.width).toBe(390);
  expect(area.height).toBeGreaterThan(520);
  expect(tools.y).toBeGreaterThanOrEqual(area.y + area.height - 1);
  expect(pill.y + pill.height).toBeLessThanOrEqual(tools.y);
  expect(await phone.evaluate(() => document.documentElement.scrollWidth <= innerWidth && document.documentElement.scrollHeight <= innerHeight)).toBe(true);
  await phone.getByTestId('tool-note').tap();
  await expect(items(phone)).toHaveCount(1);
  await phone.getByTestId('tool-text').tap();
  await expect(items(phone)).toHaveCount(2);
  expect(await covered(phone)).toBe(0);
  await expect(phone.getByTestId('visual-board-context-toolbar')).toBeInViewport({ ratio: 1 });
  await shot(phone, 'V7-phone');
  const before = (await items(phone).first().boundingBox())!;
  const touch = await context.newCDPSession(phone);
  const point = (x: number, y: number) => [{ x, y }];
  await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: point(200, area.y + area.height - 90) });
  for (let i = 1; i <= 6; i += 1) await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: point(200 - i * 5, area.y + area.height - 90 - i * 10) });
  await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await expect.poll(async () => Math.round((await items(phone).first().boundingBox())!.y - before.y)).toBe(-60);
  await context.close();
});

test('What is pinned is always in the sidebar: it cannot be folded away, and stays without a connection', async ({ page, request, context }) => {
  await startOwner(page, request, 'pins.stay@ux.test', 'Asha Rao', 'Pin Studio');
  const { activeMembership } = (await (await page.request.get('/v1/auth/bootstrap')).json()) as { activeMembership: { membershipId: string } };
  // Someone who folded it away before sees it again.
  await page.evaluate((id) => localStorage.setItem(`cwos-quick-access-${id}`, 'false'), activeMembership.membershipId);
  const { projectId } = await post<{ projectId: string }>(page, '/v1/projects', { name: 'Hill View Villa', idempotencyKey: crypto.randomUUID() });
  await post(page, '/v1/pins', { targetKind: 'project', targetId: projectId, projectId, labelSnapshot: 'Hill View Villa' });
  const { board } = await post<{ board: { id: string } }>(page, '/v1/boards', { name: 'Facade ideas' });
  await page.reload();
  await openSidebar(page, 'boards');
  const pins = page.getByTestId('pin-section-list');
  await expect(pins).toContainText('Hill View Villa');
  await page.getByRole('button', { name: 'Actions for Facade ideas' }).click();
  await page.getByRole('menuitem', { name: 'Pin', exact: true }).click();
  await expect(pins).toContainText('Facade ideas');
  // A pinned Board stays in the list of Boards as well.
  await expect(page.getByTestId(`visual-board-card-${board.id}`)).toBeVisible();
  await expect(page.getByTestId('sidebar-pin-section').getByRole('button', { name: /^Pin$/ })).toHaveCount(0);
  // Closed, the sidebar still shows each of them, with its name on it for the keyboard and on hover.
  await page.getByTestId('sidebar-toggle').click();
  for (const name of ['Hill View Villa', 'Facade ideas']) await expect(page.getByTestId('sidebar-pin-section').getByRole('button', { name, exact: true })).toBeVisible();
  await page.getByTestId('sidebar-toggle').click();
  await shot(page, 'V8-pins');
  await context.setOffline(true);
  await expect(page.getByTestId('global-offline-indicator')).toBeVisible();
  await expect(pins).toContainText('Hill View Villa');
  await context.setOffline(false);
});
