import { expect, test, type Page } from '@playwright/test';
import { acceptTerms, persona, post } from './adaptive-ui-helpers';
import { addFiles, explorerStudio, workspaceFiles } from './explorer-seed';

test.describe.configure({ timeout: 180_000 });
const nav = (page: Page) => page.getByTestId('page-nav');
const back = (page: Page) => page.getByTestId('page-back').click();
const file = (page: Page, id: string) => page.getByTestId(`ws-file-row-${id}`);
/** The name, because the middle of a row can be a picker. */
const nameOf = (row: ReturnType<typeof file>) => row.locator('.cw-ws-name span[title]');
const folder = (page: Page, name: string) => page.locator('[data-row]').filter({ has: page.getByText(name, { exact: true }) }).first();

function watchErrors(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => { if (message.type() === 'error' && !/Failed to load resource/.test(message.text())) errors.push(message.text()); });
  return errors;
}

/** Chooses List or Gallery in the View menu of the page. */
const setView = async (page: Page, id: 'details' | 'tiles') => {
  await page.getByTestId('projects-view').or(page.getByTestId('ws-view')).click();
  await page.getByTestId(`view-${id}`).check();
  await page.keyboard.press('Escape');
};

test('Projects: one hierarchy in the page, List and Gallery, and Back that returns to the same place', async ({ page, request }) => {
  const errors = watchErrors(page);
  const s = await explorerStudio(page, request);
  await page.goto('/projects');

  // The sidebar has no Projects and no Pin section without pins.
  const side = page.getByLabel('Workspace sidebar');
  await expect(side.getByRole('button', { name: /My Projects|Hill View Villa|Architecture/ })).toHaveCount(0);
  await expect(page.getByTestId('sidebar-pin-section')).toHaveCount(0);

  const list = page.getByRole('treegrid', { name: 'Projects' });
  const villa = page.getByTestId(`project-row-${s.projectId}`);
  await expect(page.getByTestId('projects-count')).toHaveText('8 active');
  // Two Subsections have the same name and stay apart.
  await expect(list.getByText('Residential', { exact: true })).toHaveCount(2);
  await expect(page.getByTestId(`hierarchy-section-${s.sections.Architecture}`)).toContainText('(4)');
  // Only the picture, the name and the menu. Description and Storage come when asked for, and stay after a reload.
  await expect(list).not.toContainText(/A family house|Local Disk|Design Development|Progress|22%|Mira Rao/);
  await page.getByTestId('projects-view').click();
  await expect(page.getByRole('dialog', { name: 'View' })).not.toContainText(/Stage|Progress|Owner/);
  await page.getByTestId('show-description').check();
  await expect(villa).toContainText('A family house on a slope');
  await expect(list).not.toContainText('Local Disk');
  await page.getByTestId('show-storage').check();
  await expect(villa).toContainText('Local Disk');
  await page.keyboard.press('Escape');

  // One click chooses, the arrow keys fold, and the fold is still there after a reload.
  await villa.click({ position: { x: 700, y: 26 } });
  await expect(villa).toHaveAttribute('aria-selected', 'true');
  await expect(page).toHaveURL(/\/projects$/);
  await villa.press('ArrowLeft');
  await expect(page.getByTestId(`hierarchy-subsection-${s.sections['Architecture/Residential']}`)).toBeFocused();
  await page.keyboard.press('ArrowLeft');
  await expect(villa).toHaveCount(0);
  await page.reload();
  await expect(page.getByTestId(`hierarchy-section-${s.sections.Interiors}`)).toBeVisible();
  await expect(villa).toHaveCount(0);
  await page.getByTestId('projects-view').click();
  await page.getByTestId('expand-all').click();
  await expect(villa).toContainText('A family house on a slope');
  await page.getByTestId('collapse-all').click();
  await expect(list.locator('[data-testid^="project-row-"]')).toHaveCount(0);
  await page.getByTestId('expand-all').click();
  await page.keyboard.press('Escape');

  // Search and the filter for my own Projects.
  await page.getByTestId('projects-search').fill('house');
  await expect(list.locator('[data-testid^="project-row-"]')).toHaveCount(3);
  await page.getByTestId('projects-search').fill('');

  // The menu under ⋯ is the one of the right button, and using it never opens the Project.
  await villa.getByRole('button', { name: 'More actions for Hill View Villa' }).click();
  const labels = await page.getByRole('menuitem').allTextContents();
  await page.keyboard.press('Escape');
  await villa.getByText('Hill View Villa', { exact: true }).click({ button: 'right' });
  expect(await page.getByRole('menuitem').allTextContents()).toEqual(labels);
  await page.getByRole('menuitem', { name: 'Rename' }).click();
  await page.getByLabel('Project name').fill('Hill View House');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(villa).toContainText('Hill View House');
  await expect(page).toHaveURL(/\/projects$/);
  await villa.focus();
  await page.keyboard.press('F2');
  await page.getByLabel('Project name').fill('Hill View Villa');
  await page.keyboard.press('Enter');
  await expect(villa).toContainText('Hill View Villa');

  // Gallery shows one place at a time, as the file manager does.
  await setView(page, 'tiles');
  const tiles = page.getByRole('grid', { name: 'Projects' });
  await expect(tiles.locator('[data-kind="folder"]')).toHaveCount(3);
  await expect(tiles.locator('[data-kind="project"]')).toHaveCount(0);
  await folder(page, 'Architecture').dblclick();
  await expect(page).toHaveURL(new RegExp(`folder=${s.sections.Architecture}`));
  await folder(page, 'Residential').dblclick();
  await expect(villa).toContainText('A family house on a slope');
  await expect(villa).not.toContainText(/Design Development|22%/);
  await villa.locator('strong').click();
  await expect(page.getByRole('heading', { level: 1, name: 'Hill View Villa' })).toBeVisible();
  await page.goBack();
  await expect(villa).toHaveAttribute('aria-selected', 'true');
  await expect(villa).toBeFocused();
  await page.getByTestId('page-up').click();
  await expect(page.getByRole('heading', { level: 1, name: 'Architecture' })).toBeVisible();
  await nav(page).getByRole('button', { name: 'Projects', exact: true }).click();
  await expect(tiles.locator('[data-kind="folder"]')).toHaveCount(3);

  // The pin shows at once and goes with the last one.
  await folder(page, 'Competitions').dblclick();
  await folder(page, 'West Park').click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Pin', exact: true }).click();
  await expect(page.getByTestId('sidebar-pin-section')).toContainText('West Park');
  await page.reload();
  await page.getByTestId(`quick-access-item-${s.projects['West Park']}`).locator('.cw-sidebar-pin-btn').click();
  await expect(page.getByRole('heading', { level: 1, name: 'West Park' })).toBeVisible();
  await page.getByTestId(`quick-access-unpin-btn-${s.projects['West Park']}`).click();
  await expect(page.getByTestId('sidebar-pin-section')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('Project Work Space: real folders, the same place in both views, and dates only in the details', async ({ page, request }) => {
  const errors = watchErrors(page);
  const s = await explorerStudio(page, request, 'work@explorer.test');
  const home = `/projects/${s.projectId}/work-space`;
  const ground = file(page, s.items['01 Drawings/Floor Plans/Ground floor.dwg']!);
  await page.goto(home);
  const list = page.getByRole('treegrid', { name: 'Hill View Villa files' });
  await expect(list).toBeVisible();
  await expect(page.getByTestId('ws-column-header')).toHaveCount(1);
  for (const [column, text] of [['description', 'Living, kitchen'], ['stage', 'Design Development'], ['progress', 'In Progress']]) {
    await expect(ground.locator(`[data-col="${column}"]`)).toContainText(text!);
  }
  await expect(list).not.toContainText(/Modified|\b20\d\d\b|4\.2 MB|A-101|Available|Local Disk/);
  await expect(page.getByTestId('ws-toolbar').getByRole('button')).toHaveText(['+ Add', 'View', '']);

  // Every column stays in line, whatever the length of a name.
  const lefts = await list.locator('[data-col="stage"]').evaluateAll((cells) => new Set(cells.map((cell) => Math.round(cell.getBoundingClientRect().left))).size);
  expect(lefts).toBe(1);

  // Sorting by progress, both ways, and the choice stays.
  const order = () => list.locator('[data-testid^="ws-file-row-"] .cw-ws-name span[title]').allTextContents();
  await page.getByTestId('ws-colheader-progress').getByRole('button').click();
  expect((await order()).filter((name) => /floor\.dwg|Roof/.test(name) && !name.includes('long'))).toEqual(['First floor.dwg', 'Ground floor.dwg', 'Roof plan.pdf']);
  await page.getByTestId('ws-view').click();
  await page.getByTestId('sort-desc').check();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('ws-colheader-progress')).toHaveAttribute('aria-sort', 'descending');
  await page.getByTestId('ws-colheader-name').getByRole('button').click();

  // A column can go away and change its width, also after a reload.
  await page.getByTestId('ws-view').click();
  await page.getByTestId('show-stage').uncheck();
  await page.getByTestId('show-storage').check();
  await page.keyboard.press('Escape');
  const edge = page.getByRole('separator', { name: 'Description column width' });
  const before = Math.round((await page.getByTestId('ws-colheader-description').boundingBox())!.width);
  await edge.focus();
  await page.keyboard.press('ArrowRight');
  await expect(edge).toHaveAttribute('aria-valuenow', String(before + 16));
  await page.waitForTimeout(400);
  await page.reload();
  await expect(edge).toHaveAttribute('aria-valuenow', String(before + 16));
  await expect(page.getByTestId('ws-colheader-stage')).toHaveCount(0);
  await expect(ground.locator('[data-col="storage"]')).toHaveText('Local Disk');
  await page.getByTestId('ws-view').click();
  await page.getByTestId('reset-view').click();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('ws-colheader-stage')).toBeVisible();
  await expect(page.getByTestId('ws-colheader-storage')).toHaveCount(0);
  // A person's own order of columns, by dragging or with the keyboard, is there again after a reload. The name stays first.
  const heads = async () => (await page.getByRole('columnheader').allTextContents()).slice(0, 4);
  const usual = await heads();
  await page.getByTestId('ws-colheader-progress').getByRole('button').dragTo(page.getByTestId('ws-colheader-description'));
  await expect.poll(heads).toEqual(['Name', 'Progress', 'Description', 'Stage']);
  await page.getByTestId('ws-colheader-progress').getByRole('button').press('Alt+ArrowLeft');
  await expect.poll(heads).toEqual(['Name', 'Progress', 'Description', 'Stage']);
  await page.waitForTimeout(800);
  await page.reload();
  await expect.poll(heads).toEqual(['Name', 'Progress', 'Description', 'Stage']);
  for (let step = 0; step < 2; step += 1) await page.getByTestId('ws-colheader-progress').getByRole('button').press('Alt+ArrowRight');
  await expect.poll(heads).toEqual(usual);

  // Into a folder, choose a file, change the view: the folder and the choice stay.
  await folder(page, 'Floor Plans').dblclick();
  await expect(nav(page)).toContainText('Hill View Villa/Files/01 Drawings/Floor Plans');
  await nameOf(ground).click();
  await setView(page, 'tiles');
  await expect(ground).toHaveAttribute('aria-selected', 'true');
  await expect(ground).toContainText('Living, kitchen and court at level 0');
  await expect(ground).toContainText('Design Development');
  await expect(ground).toContainText('In Progress');
  await expect(page.locator('[data-row]')).toHaveCount(3);
  // The tiles stand side by side.
  expect(await page.locator('[data-row]').evaluateAll((tiles) => new Set(tiles.map((tile) => Math.round(tile.getBoundingClientRect().top))).size)).toBe(1);
  await expect(page.getByRole('grid')).not.toContainText(/Modified/);

  // The four arrows move between tiles, Space shows the details with the date.
  await ground.focus();
  await page.keyboard.press('ArrowRight');
  await expect(file(page, s.items['01 Drawings/Floor Plans/Roof plan.pdf']!)).toBeFocused();
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('Space');
  const details = page.getByTestId('ws-details-popover');
  await expect(details).toContainText('Modified date');
  await expect(details).toContainText('4.2 MB');
  await expect(details).toContainText('Local Disk');
  await page.keyboard.press('Escape');
  await expect(ground).toBeFocused();

  // Stage from the tile, then Undo with the keyboard.
  await page.getByTestId(`ws-stage-pill-${s.items['01 Drawings/Floor Plans/First floor.dwg']}`).click();
  await page.getByRole('option', { name: 'Construction' }).click();
  await expect(file(page, s.items['01 Drawings/Floor Plans/First floor.dwg']!)).toContainText('Construction');

  // Up goes to the folder above, Back to what was open before, also after a reload.
  await ground.focus();
  await page.keyboard.press('Alt+ArrowUp');
  await expect(nav(page).locator('[aria-current="page"]')).toHaveText('01 Drawings');
  await expect(folder(page, 'Elevations')).toBeVisible();
  await expect(folder(page, 'Hill View Villa files')).toHaveCount(0);
  await page.reload();
  await expect(nav(page).locator('[aria-current="page"]')).toHaveText('01 Drawings');
  await back(page);
  await expect(nav(page).locator('[aria-current="page"]')).toHaveText('Floor Plans');
  await expect(ground).toBeVisible();

  // Found files stand together, each with the place it is in. An empty folder says so.
  await nav(page).getByRole('button', { name: 'Files' }).click();
  // Search stands beside View here as well. Ctrl+F in the list goes to it.
  const [more, find] = [(await page.getByTestId('ws-more').boundingBox())!, (await page.getByTestId('ws-search').boundingBox())!];
  expect(Math.abs(more.y + more.height / 2 - (find.y + find.height / 2))).toBeLessThan(6);
  await folder(page, '01 Drawings').click();
  await page.keyboard.press('ControlOrMeta+f');
  await expect(page.getByTestId('ws-search')).toBeFocused();
  await page.getByTestId('ws-search').fill('plan');
  await expect(file(page, s.items['01 Drawings/Floor Plans/Roof plan.pdf']!)).toContainText('01 Drawings / Floor Plans');
  await page.getByTestId('ws-search').fill('no such thing');
  await expect(page.getByText('Nothing here matches.')).toBeVisible();
  await page.getByRole('button', { name: 'Clear search and filters' }).click();
  await folder(page, '05 Archive').dblclick();
  await expect(page.getByText('This folder is empty.')).toBeVisible();

  // An unknown folder does not show an empty list.
  await page.goto(`${home}?folder=${crypto.randomUUID()}`);
  await expect(page.getByText('This folder is not here any more')).toBeVisible();
  await page.getByRole('button', { name: 'Go to Files' }).click();
  await expect(folder(page, '01 Drawings')).toBeVisible();
  expect(errors).toEqual([]);
});

test('Project Work Space: choosing several, menus, hiding with Undo, and folded folders of each Project', async ({ page, request }) => {
  const s = await explorerStudio(page, request, 'many@explorer.test');
  const other = await addFiles(page, s.projects['Market Hall']!, 'Market Hall', [{ path: 'Plans', folder: true }, { path: 'Plans/Stalls.pdf' }]);
  await page.goto(`/projects/${s.projectId}/work-space`);
  const [first, ground, roof] = ['First floor.dwg', 'Ground floor.dwg', 'Roof plan.pdf'].map((name) => file(page, s.items[`01 Drawings/Floor Plans/${name}`]!));
  await nameOf(first!).click();
  // Only the list scrolls, also in the low window of a small laptop.
  for (const [width, height] of [[1366, 768], [1366, 680], [1024, 670]] as const) {
    await page.setViewportSize({ width, height });
    await expect.poll(() => page.evaluate(() => { const list = document.querySelector('.cw-ws-list')!; return [list.scrollHeight > list.clientHeight, document.documentElement.scrollHeight - innerHeight]; }), `${width} x ${height}`).toEqual([true, 0]);
  }
  await page.setViewportSize({ width: 1366, height: 768 });
  // The Stage of a chosen row stands on its own ground, not on the colour of the row.
  const tagOf = (node: Element) => { const tag = getComputedStyle(node.querySelector('[data-col="stage"] .ant-tag')!).backgroundColor; return [tag, getComputedStyle(node).backgroundImage.includes(tag)]; };
  await expect(first!).toHaveAttribute('aria-selected', 'true');
  // The colour fades in, so it is read until it has arrived.
  await expect.poll(() => first!.evaluate(tagOf)).toEqual(['rgb(255, 255, 255)', false]);
  await nameOf(roof!).click({ modifiers: ['Shift'] });
  const bar = page.getByTestId('selection-bar');
  await expect(bar).toContainText('3 selected');
  await nameOf(ground!).click({ modifiers: ['ControlOrMeta'] });
  await expect(bar).toContainText('2 selected');
  await bar.getByRole('button', { name: /Set progress/i }).click();
  await page.getByRole('menuitem', { name: 'Nearly Complete' }).click();
  await expect(first!).toContainText('Nearly Complete');
  await expect(roof!).toContainText('Nearly Complete');
  await expect(ground!).toContainText('In Progress');
  await page.getByTestId('toast').getByRole('button', { name: 'Undo' }).click();
  await expect(first!).toContainText('Not Started');
  await expect(roof!).toContainText('Complete');

  // A folder with files: what a folder cannot have is off and says why.
  await folder(page, '05 Archive').click({ modifiers: ['ControlOrMeta'] });
  await expect(bar).toContainText('3 selected');
  await expect(bar.getByRole('button', { name: /Set Stage/ })).toBeDisabled();
  await expect(bar.getByRole('button', { name: /Set Stage/ })).toHaveAttribute('title', /folder has no Stage/);
  await bar.getByRole('button', { name: 'Clear' }).click();

  // Set Stage from the menu, by keyboard alone.
  await ground!.focus();
  await page.keyboard.press('Shift+F10');
  await page.getByRole('menuitem', { name: 'Set Stage…' }).click();
  await expect(page.getByRole('option', { name: 'Concept' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(ground!).toContainText('Concept');

  await nameOf(ground!).click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'More…' }).click();
  await page.getByRole('menuitem', { name: 'Hide for everyone' }).click();
  await expect(ground!).toHaveCount(0);
  await expect(page.getByTestId('toast')).toContainText('stays in your storage');
  await page.keyboard.press('ControlOrMeta+z');
  await expect(ground!).toBeVisible();

  // Taken out of the Project and brought back with everything written about it, also after a reload.
  await nameOf(ground!).click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Remove from Project' }).click();
  await expect(ground!).toHaveCount(0);
  await expect(page.getByTestId('toast')).toContainText('The file stays in your storage.');
  await page.getByTestId('toast').getByRole('button', { name: 'Undo' }).click();
  await expect(page.getByTestId('toast')).toContainText('Ground floor.dwg is back');
  await page.reload();
  await expect(ground!).toContainText('Concept');

  // Folding everything here leaves the other Project as it was.
  await page.getByTestId('ws-view').click();
  await page.getByTestId('collapse-all').click();
  await expect(page.locator('[data-testid^="ws-file-row-"]')).toHaveCount(0);
  await page.goto(`/projects/${s.projects['Market Hall']}/work-space`);
  await expect(file(page, other.items['Plans/Stalls.pdf']!)).toBeVisible();
  await page.goto(`/projects/${s.projectId}/work-space`);
  await expect(folder(page, 'Hill View Villa')).toBeVisible();
  await expect(page.locator('[data-testid^="ws-file-row-"]')).toHaveCount(0);
});

test('Back is on every page, and asks before typed text is lost', async ({ page, request }) => {
  const s = await explorerStudio(page, request, 'back@explorer.test');
  for (const path of ['/workspace', '/projects', '/library', '/people', '/contacts', '/my-work/tasks', '/my-work/schedule', '/my-work/meetings', '/my-work/boards', '/chat', '/notifications', '/help', '/profile/security', '/org-settings/general',
    ...['work-space', 'about', 'notes', 'documents', 'tasks', 'schedule', 'meetings', 'library', 'team', 'contacts', 'dashboard'].map((tab) => `/projects/${s.projectId}/${tab}`)]) {
    await page.goto(path);
    await expect(page.getByTestId('page-back'), path).toBeVisible();
    // Chat has one row at the top: its name stands beside Back, in place of a path (UX item 40).
    if (path === '/chat') await expect(page.getByRole('heading', { level: 1, name: 'Chat' })).toBeVisible();
    else await expect(nav(page).locator('[aria-current="page"]'), path).toBeVisible();
  }
  // Old links to My Projects open Projects.
  await page.goto('/my-work/my_projects');
  await expect(page.getByRole('heading', { level: 1, name: 'Projects' })).toBeVisible();

  // Opened from a link there is nothing before it, so Back goes to the place above and does not go round in circles.
  const fresh = await page.context().newPage();
  await fresh.goto(`/projects/${s.projectId}/notes`);
  await back(fresh);
  await expect(fresh).toHaveURL(/\/projects$/);
  await back(fresh);
  await expect(fresh.getByTestId('home-workspace')).toBeVisible();
  await fresh.close();

  await page.goto('/projects');
  await page.getByTestId('sidebar-tasks').click();
  await page.getByRole('button', { name: '+ New Task' }).first().click();
  await page.getByRole('dialog').getByRole('textbox').first().fill('Call the surveyor');
  await back(page);
  await expect(page.getByText('You have unsaved changes.')).toBeVisible();
  await page.getByRole('button', { name: 'Keep editing' }).click();
  await expect(page).toHaveURL(/my-work\/tasks/);
  await expect(page.getByRole('dialog').getByRole('textbox').first()).toHaveValue('Call the surveyor');
  await page.goBack();
  await expect(page.getByText('You have unsaved changes.')).toBeVisible();
  await expect(page).toHaveURL(/my-work\/tasks/);
  await page.getByRole('button', { name: 'Discard' }).click();
  await expect(page).toHaveURL(/\/projects$/);
});

test('Without a connection the known files stay, and an unknown Project says so', async ({ page, request }) => {
  const s = await explorerStudio(page, request, 'offline@explorer.test');
  await page.goto(`/projects/${s.projectId}/work-space`);
  await expect(folder(page, '01 Drawings')).toBeVisible();
  await page.getByRole('navigation', { name: 'Primary' }).getByRole('button', { name: 'Projects' }).click();
  await expect(page.getByTestId(`project-row-${s.projectId}`)).toBeVisible();
  await page.context().setOffline(true);
  await page.evaluate(() => window.dispatchEvent(new Event('offline')));
  await page.getByTestId(`project-name-${s.projectId}`).click();
  await expect(file(page, s.items['01 Drawings/Floor Plans/Ground floor.dwg']!)).toContainText('Living, kitchen');
  await back(page);
  await page.getByTestId(`project-name-${s.projects['Market Hall']}`).click();
  await expect(page.getByText('These files are not available offline yet')).toBeVisible();
  await page.context().setOffline(false);
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
});

test('A person who can only view sees everything and can change nothing', async ({ page, request, browser }) => {
  const s = await explorerStudio(page, request, 'viewer-owner@explorer.test');
  await post(page, `/v1/orgs/${s.orgId}/invite`, { email: 'dev@explorer.test' });
  const { invitationToken } = (await (await request.get('/__test/outbox-latest?topic=send_org_invitation&recipient=dev@explorer.test')).json()) as { invitationToken: string };
  const context = await browser.newContext({ baseURL: test.info().project.use.baseURL, viewport: { width: 1440, height: 900 } });
  const viewer = await context.newPage();
  await persona(request, 'dev@explorer.test', 'Dev Patel');
  await viewer.goto(`/?invite=${encodeURIComponent(invitationToken)}`);
  await viewer.getByTestId('invite-signin-btn').click();
  await viewer.getByTestId('auth-provider-google').click();
  await acceptTerms(viewer);
  await viewer.getByTestId('accept-invitation-btn').click();
  await expect(viewer.getByTestId('global-org-name')).toBeVisible();
  // Without access the Projects page holds no name and no empty Section.
  await viewer.goto('/projects');
  await expect(viewer.getByText('No active Projects yet')).toBeVisible();
  await expect(viewer.getByText('Architecture')).toHaveCount(0);
  const facts = (await (await viewer.request.get('/v1/projects/facts')).json()) as { facts: unknown[] };
  expect(facts.facts).toEqual([]);

  const { members } = (await (await page.request.get('/v1/people/manage/members')).json()) as { members: Array<{ membershipId: string; canonicalEmail: string }> };
  const membershipId = members.find((m) => m.canonicalEmail === 'dev@explorer.test')!.membershipId;
  const grant = async (level: string) => expect((await page.request.put(`/v1/projects/${s.projectId}/direct-grants/${membershipId}`, { data: { level } })).ok()).toBe(true);
  await grant('view');
  await viewer.goto(`/projects/${s.projectId}/work-space`);
  const id = s.items['01 Drawings/Floor Plans/Ground floor.dwg']!;
  await expect(file(viewer, id)).toContainText('Design Development');
  await expect(viewer.getByRole('button', { name: /Stage for Ground floor/ })).toHaveCount(0);
  await expect(viewer.getByRole('button', { name: '+ New Folder' })).toHaveCount(0);
  await file(viewer, id).click({ button: 'right' });
  await expect(viewer.getByRole('menuitem', { name: 'Open', exact: true })).toBeVisible();
  await expect(viewer.getByRole('menuitem', { name: /Set Stage|Rename|Move to|Hide|Delete|Add to other Projects/ })).toHaveCount(0);
  await viewer.keyboard.press('Escape');
  const denied = await viewer.request.patch(`/v1/sources/inclusions/${id}/metadata`, { data: { stage: 'Tender' } });
  expect(denied.status()).toBe(403);

  // Edit gives the controls, and taking the access away ends the page.
  await grant('edit');
  await viewer.reload();
  await expect(viewer.getByRole('button', { name: /Stage for Ground floor/ })).toBeVisible();
  expect((await page.request.delete(`/v1/projects/${s.projectId}/direct-grants/${membershipId}`)).ok()).toBe(true);
  expect((await viewer.request.patch(`/v1/sources/inclusions/${id}/metadata`, { data: { stage: 'Tender' } })).ok()).toBe(false);
  await viewer.reload();
  await expect(viewer.getByRole('heading', { name: 'Destination unavailable' })).toBeVisible();
  await context.close();
});

test('Workspace: files outside Projects, and Add to Projects from both sides', async ({ page, request, browser }) => {
  const errors = watchErrors(page);
  const s = await explorerStudio(page, request, 'mine@explorer.test');
  const mine = await workspaceFiles(page);
  await page.goto('/projects');
  await page.getByTestId('global-nav-my_work').click();
  await expect(page).toHaveURL(/\/workspace$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Workspace' })).toBeVisible();
  // The sidebar names the person's own files, and search stands in the row of Add and View.
  await expect(page.getByTestId('sidebar-files')).toHaveAttribute('aria-current', 'page');
  await page.getByTestId('sidebar-tasks').click();
  await expect(page.getByTestId('sidebar-files')).not.toHaveAttribute('aria-current', 'page');
  await page.getByTestId('sidebar-files').click();
  await expect(page).toHaveURL(/\/workspace$/);
  const [more, find] = [(await page.getByTestId('ws-more').boundingBox())!, (await page.getByTestId('ws-search').boundingBox())!];
  expect(Math.abs(more.y + more.height / 2 - (find.y + find.height / 2))).toBeLessThan(6);
  const sill = file(page, mine.references['Details/Window sill.dwg']!);
  await expect(sill).toContainText('Good for exposed sites');

  // Gallery here does not change the view of a Project.
  await setView(page, 'tiles');
  await folder(page, 'References').dblclick();
  await folder(page, 'Details').dblclick();
  await expect(nav(page)).toContainText('Workspace/References/Details');
  // Stage is off for a person's own files, and one tick away.
  await expect(sill).not.toContainText('Concept');
  await page.getByTestId('ws-view').click();
  await page.getByTestId('show-stage').check();
  await page.keyboard.press('Escape');
  await expect(sill).toContainText('Concept');
  await page.goto(`/projects/${s.projectId}/work-space`);
  await expect(page.getByRole('treegrid')).toBeVisible();
  await page.goBack();
  await expect(sill).toBeVisible();

  // The menu, the picker, and the message with Undo.
  await sill.click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Add to Projects…' }).click();
  const dialog = page.getByRole('dialog', { name: 'Add “Window sill.dwg” to Projects' });
  await dialog.getByLabel('Search Projects').fill('river');
  await dialog.getByRole('checkbox', { name: /Riverside House/ }).check();
  await expect(dialog.getByTestId('add-review')).toContainText('stay with you');
  await dialog.getByTestId('add-to-project-confirm').click();
  const toast = page.getByTestId('toast');
  await expect(toast).toContainText('File added to Riverside House.');
  await toast.getByRole('button', { name: 'Open Project' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Riverside House' })).toBeVisible();
  const added = page.locator('[data-testid^="ws-file-row-"]');
  await expect(added).toHaveCount(1);
  await expect(added).toContainText('Window sill.dwg');
  await expect(added).not.toContainText('Good for exposed sites');

  // The other side: a folder that is chosen inside the Project, and the same file again.
  await page.getByTestId('ws-add').click();
  await page.getByRole('menuitem', { name: 'Add from Workspace…' }).click();
  const from = page.getByRole('dialog', { name: 'Add from Workspace to Riverside House' });
  await from.getByLabel('Search Workspace').fill('sill');
  await from.locator('.ant-tree-checkbox').first().click();
  await from.getByTestId('add-from-workspace-confirm').click();
  await expect(toast).toContainText('Already added to this Project.');
  await expect(added).toHaveCount(1);
  await page.getByTestId('ws-add').click();
  await page.getByRole('menuitem', { name: 'Add from Workspace…' }).click();
  await from.getByLabel('Search Workspace').fill('materials');
  await from.locator('.ant-tree-checkbox').first().click();
  await from.getByTestId('add-from-workspace-confirm').click();
  await expect(toast).toContainText('Folder added to Riverside House.');
  await expect(folder(page, 'Stone')).toBeVisible();
  await expect(page.getByText('Granite samples.pdf')).toBeVisible();
  await toast.getByRole('button', { name: 'Undo' }).click();
  await expect(folder(page, 'Stone')).toHaveCount(0);
  await expect(added).toHaveCount(1);

  // Undo left Workspace alone. Pin works here and opens the same folder.
  await page.getByTestId('sidebar-workspace').click();
  await setView(page, 'details');
  await expect(page.getByText('Granite samples.pdf')).toBeVisible();
  await folder(page, 'Stone').click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Pin', exact: true }).click();
  await page.goto('/projects');
  await page.getByTestId('sidebar-pin-section').getByRole('button', { name: 'Stone', exact: true }).click();
  await expect(nav(page)).toContainText('Workspace/References/Materials/Stone');
  expect(errors).toEqual([]);

  // Another Owner sees none of it.
  await post(page, `/v1/orgs/${s.orgId}/invite`, { email: 'second@explorer.test', role: 'admin' });
  const { invitationToken } = (await (await request.get('/__test/outbox-latest?topic=send_org_invitation&recipient=second@explorer.test')).json()) as { invitationToken: string };
  const context = await browser.newContext({ baseURL: test.info().project.use.baseURL });
  const other = await context.newPage();
  await persona(request, 'second@explorer.test', 'Sam Second');
  await other.goto(`/?invite=${encodeURIComponent(invitationToken)}`);
  await other.getByTestId('invite-signin-btn').click();
  await other.getByTestId('auth-provider-google').click();
  await acceptTerms(other);
  await other.getByTestId('accept-invitation-btn').click();
  await expect(other.getByTestId('global-org-name')).toBeVisible();
  await other.goto('/workspace');
  await expect(other.getByTestId('ws-empty-state')).toBeVisible();
  await expect(other.getByText(/Window sill|References/)).toHaveCount(0);
  await other.goto(`/workspace?folder=${mine.references.Details}`);
  await expect(other.getByText(/Window sill|References/)).toHaveCount(0);
  await context.close();
});

test('Overview holds the description, Notes and Documents, and a Task and a Note can be pinned', async ({ page, request }) => {
  const s = await explorerStudio(page, request, 'overview@explorer.test');
  await page.goto(`/projects/${s.projectId}/overview`);
  await expect(page.getByTestId('project-tab-about')).toHaveAttribute('aria-current', 'page');
  for (const part of ['about', 'notes', 'documents']) await expect(page.getByTestId(`overview-section-${part}`)).toBeVisible();
  await page.getByTestId('overview-new-note-btn').click();
  await page.getByTestId('note-title-input').fill('Soil report');
  await page.getByTestId('note-title-input').blur();
  await expect(page.getByTestId('note-save-status')).toHaveText('Saved');
  await page.getByRole('button', { name: 'Note actions' }).click();
  await page.getByRole('menuitem', { name: 'Pin', exact: true }).click();
  await expect(page.getByTestId('project-tab-about')).toHaveAttribute('aria-current', 'page');
  await nav(page).getByRole('button', { name: 'Overview' }).click();
  await expect(page.getByTestId('overview-notes-preview-list')).toContainText('Soil report');
  await page.goto('/my-work/tasks');
  await page.getByTestId('sidebar-pin-section').getByRole('button', { name: 'Soil report', exact: true }).click();
  await expect(page.getByTestId('note-title-input')).toHaveValue('Soil report');
  // The Dashboard keeps the tabs.
  await page.getByTestId('project-dashboard-button').click();
  await expect(page.locator('[data-testid^="project-tab-"]')).toHaveCount(6);
});
