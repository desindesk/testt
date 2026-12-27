import fs from 'node:fs';
import path from 'node:path';
import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import { acceptTerms, openTab, persona, post } from '../../../tests/e2e/adaptive-ui-helpers';
import { explorerStudio, workspaceFiles } from '../../../tests/e2e/explorer-seed';

const OUT = path.resolve('audit-output/CWOS-WORKSPACE-PROJECTS-FINAL');
const shot = async (page: Page, name: string) => {
  const file = path.join(OUT, `${name}.png`);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  await page.waitForTimeout(420);
  await page.screenshot({ path: file });
};
const row = (page: Page, name: string) => page.locator('[data-row]').filter({ has: page.getByText(name, { exact: true }) }).first();
const nameOf = (page: Page, name: string) => row(page, name).getByText(name, { exact: true }).first();
const open = async (page: Page, url: string) => {
  await page.goto(url);
  await expect(page.getByTestId('page-nav')).toBeVisible();
  await page.locator('[data-row]').first().waitFor({ timeout: 8_000 }).catch(() => undefined);
  const tip = page.locator('.cw-main-workspace .ant-alert-close-icon').first();
  if (await tip.isVisible().catch(() => false)) { await tip.click(); await page.waitForTimeout(300); }
};
const menu = (page: Page) => page.getByTestId('projects-view').or(page.getByTestId('ws-view'));
const view = async (page: Page, id: 'details' | 'tiles') => { await menu(page).click(); await page.getByTestId(`view-${id}`).check(); await page.keyboard.press('Escape'); await page.waitForTimeout(400); };
const item = (page: Page, name: string | RegExp, exact = true) => page.getByRole('menuitem', { name, exact });

/** Two Projects get a cover, drawn here for the test and chosen in the app like any picture. */
async function covers(page: Page, names: string[]) {
  for (const [index, name] of names.entries()) {
    const png = await page.evaluate((hue) => {
      const canvas = document.createElement('canvas');
      [canvas.width, canvas.height] = [640, 400];
      const c = canvas.getContext('2d')!;
      c.fillStyle = `hsl(${hue} 45% 82%)`; c.fillRect(0, 0, 640, 400);
      c.fillStyle = `hsl(${hue + 60} 30% 60%)`; c.fillRect(0, 290, 640, 110);
      c.fillStyle = '#f6f3ee'; c.fillRect(150, 150, 340, 150);
      c.fillStyle = `hsl(${hue} 25% 38%)`; c.beginPath(); c.moveTo(120, 155); c.lineTo(320, 70); c.lineTo(520, 155); c.fill();
      for (const x of [185, 285, 385]) c.fillRect(x, 185, 60, 80);
      return canvas.toDataURL('image/png').split(',')[1]!;
    }, [200, 25][index]!);
    await nameOf(page, name).click({ button: 'right' });
    await item(page, 'Add cover…').click();
    await page.getByTestId('project-cover-file').setInputFiles({ name: 'cover.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') });
    await expect(page.getByRole('dialog').locator('img.cw-project-mark')).toBeVisible();
    if (!index) await shot(page, '03-PROJECTS/13-choose-a-cover');
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(row(page, name).locator('img.cw-project-mark')).toBeVisible();
  }
}
async function member(page: Page, request: APIRequestContext, orgId: string, email: string, name: string) {
  await post(page, `/v1/orgs/${orgId}/invite`, { email });
  const { invitationToken } = (await (await request.get(`/__test/outbox-latest?topic=send_org_invitation&recipient=${email}`)).json()) as { invitationToken: string };
  const context = await page.context().browser()!.newContext({ baseURL: test.info().project.use.baseURL, viewport: { width: 1440, height: 900 } });
  const other = await context.newPage();
  await persona(request, email, name);
  await other.goto(`/?invite=${encodeURIComponent(invitationToken)}`);
  await other.getByTestId('invite-signin-btn').click();
  await other.getByTestId('auth-provider-google').click();
  await acceptTerms(other);
  await other.getByTestId('accept-invitation-btn').click();
  await expect(other.getByTestId('global-org-name')).toBeVisible();
  const { members } = (await (await page.request.get('/v1/people/manage/members')).json()) as { members: Array<{ membershipId: string; canonicalEmail: string }> };
  return { other, id: members.find((m) => m.canonicalEmail === email)!.membershipId };
}

test('projects and shell', async ({ page, request }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const s = await explorerStudio(page, request, 'tour1@explorer.test');
  await open(page, '/projects');
  await shot(page, '02-APPLICATION-SHELL/02-header');
  await shot(page, '02-APPLICATION-SHELL/03-sidebar-open');
  await shot(page, '02-APPLICATION-SHELL/05-sidebar-without-projects');
  await shot(page, '12-PIN/06-no-pin-section');
  await shot(page, '03-PROJECTS/14-fallback-pictures');
  await page.getByTestId('sidebar-collapse-btn').click();
  await page.getByTestId('sidebar-tasks').hover();
  await shot(page, '02-APPLICATION-SHELL/04-sidebar-small');
  await page.getByTestId('sidebar-expand-btn').click();
  await covers(page, ['Hill View Villa', 'Riverside House']);
  await page.mouse.move(700, 880);
  for (const name of ['08-list', '10-all-groups-open', '12-nested-groups', '13-covers', '18-both-off', '21-active']) await shot(page, `03-PROJECTS/${name}`);
  await page.getByTestId('projects-view').click();
  await shot(page, '03-PROJECTS/view-menu');
  await page.getByTestId('show-description').check(); await page.keyboard.press('Escape'); await shot(page, '03-PROJECTS/15-description-on');
  await page.getByTestId('projects-view').click(); await page.getByTestId('show-description').uncheck(); await page.getByTestId('show-storage').check(); await page.keyboard.press('Escape'); await shot(page, '03-PROJECTS/16-storage-on');
  await page.getByTestId('projects-view').click(); await page.getByTestId('show-description').check(); await page.keyboard.press('Escape'); await shot(page, '03-PROJECTS/17-both-on');
  await page.getByTestId('projects-view').click(); await page.getByTestId('collapse-all').click(); await page.keyboard.press('Escape'); await shot(page, '03-PROJECTS/11-all-groups-closed');
  await page.getByTestId('projects-view').click(); await page.getByTestId('reset-view').click(); await page.keyboard.press('Escape');
  await nameOf(page, 'Market Hall').click({ button: 'right' }); await shot(page, '10-CONTEXT-MENUS/19-project-menu');
  await item(page, 'Rename').click(); await shot(page, '03-PROJECTS/rename'); await page.keyboard.press('Escape');
  await row(page, 'Architecture').click({ button: 'right' }); await shot(page, '10-CONTEXT-MENUS/section-menu'); await page.keyboard.press('Escape');
  await page.getByTestId('new-project-button').click(); await shot(page, '03-PROJECTS/20-new-project-in-a-browser'); await page.keyboard.press('Escape');
  await page.getByTestId('projects-search').fill('house'); await shot(page, '03-PROJECTS/search'); await page.getByTestId('projects-search').fill('');
  await view(page, 'tiles'); await shot(page, '09-GALLERY/09-projects-gallery-sections');
  await row(page, 'Architecture').dblclick(); await row(page, 'Residential').dblclick(); await row(page, 'Riverside House').waitFor(); await page.mouse.move(700, 880);
  await shot(page, '09-GALLERY/09-projects-gallery'); await shot(page, '13-NAVIGATION/77-path-of-a-section');
  await view(page, 'details');
  await open(page, '/projects');
  await nameOf(page, 'Beach House').click({ button: 'right' }); await item(page, 'Archive').click(); await page.getByRole('dialog').getByRole('button', { name: 'Archive Project' }).click();
  await expect(row(page, 'Beach House')).toHaveCount(0);
  await page.getByTestId('projects-view').click(); await page.getByTestId('projects-filter-archived').click(); await row(page, 'Beach House').waitFor(); await shot(page, '03-PROJECTS/22-archived');
  await page.getByTestId('projects-filter-active').click(); await nameOf(page, 'West Park').click({ button: 'right' }); await item(page, /^Move to Trash/, false).click(); await shot(page, '03-PROJECTS/24-trash-asks'); await page.getByRole('button', { name: 'Move to Trash', exact: true }).click();
  await page.getByTestId('projects-filter-trashed').click(); await row(page, 'West Park').waitFor(); await shot(page, '03-PROJECTS/23-trash');
  await nameOf(page, 'West Park').click({ button: 'right' }); await shot(page, '03-PROJECTS/24-restore-menu'); await item(page, 'Restore').click(); await expect(row(page, 'West Park')).toHaveCount(0);
  await page.getByTestId('projects-filter-active').click(); await row(page, 'West Park').waitFor(); await row(page, 'West Park').scrollIntoViewIfNeeded(); await shot(page, '03-PROJECTS/24-restored');

  // The pages of one Project.
  await open(page, `/projects/${s.projectId}/work-space`);
  await shot(page, '06-PROJECT-NAVIGATION/42-all-tabs');
  for (const [id, name] of [['about', '44-overview'], ['project_tasks', '45-tasks'], ['project_meetings', '46-meetings'], ['project_library', '47-library'], ['project_schedule', '48-schedule'], ['team', '50-team'], ['contacts', '51-contacts']] as const) { await openTab(page, id); await page.waitForTimeout(500); await shot(page, `06-PROJECT-NAVIGATION/${name}`); }
  await page.getByTestId('project-tabs-more').click(); await shot(page, '06-PROJECT-NAVIGATION/49-more');
  await item(page, 'Export Project Data').click(); await shot(page, '06-PROJECT-NAVIGATION/52-export'); await page.keyboard.press('Escape');
  await page.getByTestId('project-dashboard-button').click(); await page.waitForTimeout(900); await shot(page, '06-PROJECT-NAVIGATION/53-dashboard-with-tabs');
  await open(page, '/org-settings/connections'); await page.waitForTimeout(500); await shot(page, '14-STORAGE/84-connections-in-a-browser');
});

test('workspace and files', async ({ page, request }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const s = await explorerStudio(page, request, 'tour2@explorer.test');
  await open(page, '/workspace');
  await shot(page, '04-GLOBAL-WORKSPACE/25-empty-in-a-browser');
  await workspaceFiles(page);
  await open(page, '/workspace');
  for (const name of ['04-GLOBAL-WORKSPACE/25-workspace', '04-GLOBAL-WORKSPACE/29-folders', '08-LIST/30-workspace-list']) await shot(page, name);
  await page.getByTestId('ws-add').click(); await shot(page, '04-GLOBAL-WORKSPACE/26-add-in-a-browser'); await page.keyboard.press('Escape');
  await nameOf(page, 'Window sill.dwg').click({ button: 'right' }); await shot(page, '10-CONTEXT-MENUS/32-workspace-file'); await page.keyboard.press('Escape');
  await nameOf(page, 'Materials').click({ button: 'right' }); await shot(page, '10-CONTEXT-MENUS/33-workspace-folder'); await page.keyboard.press('Escape');
  await row(page, 'Window sill.dwg').getByRole('button', { name: 'Actions for Window sill.dwg' }).click(); await shot(page, '10-CONTEXT-MENUS/34-three-dots'); await page.keyboard.press('Escape');
  await nameOf(page, 'Window sill.dwg').click(); await nameOf(page, 'Parapet.dwg').click({ modifiers: ['ControlOrMeta'] }); await shot(page, '04-GLOBAL-WORKSPACE/35-several');
  await page.getByTestId('selection-bar').getByRole('button', { name: 'Add to Projects' }).click(); const dialog = page.getByRole('dialog', { name: /to Projects$/ }); await shot(page, '05-ADD-TO-PROJECTS/36-picker');
  await dialog.getByLabel('Search Projects').fill('river'); await shot(page, '05-ADD-TO-PROJECTS/37-search');
  await dialog.getByRole('checkbox', { name: /Riverside/ }).check(); await shot(page, '05-ADD-TO-PROJECTS/38-review');
  await dialog.getByTestId('add-to-project-confirm').click(); await page.getByTestId('toast').waitFor(); await shot(page, '05-ADD-TO-PROJECTS/39-added');
  await page.getByTestId('toast').getByRole('button', { name: 'Open Project' }).click(); await row(page, 'Window sill.dwg').waitFor(); await shot(page, '05-ADD-TO-PROJECTS/39-in-the-project');
  await page.getByTestId('page-back').click(); await row(page, 'Window sill.dwg').waitFor();
  await nameOf(page, 'Window sill.dwg').click({ button: 'right' }); await item(page, 'Add to Projects…').click(); await dialog.getByRole('checkbox', { name: /Riverside/ }).check(); await dialog.getByTestId('add-to-project-confirm').click(); await page.getByText('Already added to this Project.').waitFor(); await shot(page, '05-ADD-TO-PROJECTS/40-already-there');
  await view(page, 'tiles'); await shot(page, '09-GALLERY/31-workspace-gallery-top'); await row(page, 'References').dblclick(); await row(page, 'Details').dblclick(); await row(page, 'Window sill.dwg').waitFor(); await page.mouse.move(700, 880); await shot(page, '09-GALLERY/31-workspace-gallery'); await view(page, 'details');

  const home = `/projects/${s.projectId}/work-space`;
  await open(page, home);
  for (const name of ['07-PROJECT-WORKSPACE/43-project-work-space', '07-PROJECT-WORKSPACE/54-toolbar', '08-LIST/60-list', '08-LIST/62-folders-open']) await shot(page, name);
  await page.getByTestId('ws-add').click(); await shot(page, '07-PROJECT-WORKSPACE/55-add'); await item(page, 'Add from Workspace…').click(); await page.getByTestId('workspace-picker').waitFor(); await shot(page, '05-ADD-TO-PROJECTS/57-add-from-workspace'); await page.keyboard.press('Escape');
  await page.getByTestId('ws-view').click(); await shot(page, '07-PROJECT-WORKSPACE/58-view'); await page.getByTestId('collapse-all').click(); await page.keyboard.press('Escape'); await shot(page, '08-LIST/63-folders-closed');
  await page.getByTestId('ws-view').click(); await page.getByTestId('expand-all').click(); await page.keyboard.press('Escape');
  await page.getByTestId('ws-more').click(); await shot(page, '07-PROJECT-WORKSPACE/59-more'); await item(page, 'Manage Connected Storage').click(); await shot(page, '14-STORAGE/folders-shown-here'); await page.keyboard.press('Escape');
  await nameOf(page, 'Ground floor.dwg').click(); await nameOf(page, 'Roof plan.pdf').click({ modifiers: ['Shift'] }); await shot(page, '07-PROJECT-WORKSPACE/65-several'); await page.getByTestId('selection-bar').getByRole('button', { name: 'Clear' }).click();
  await nameOf(page, 'Ground floor.dwg').click({ button: 'right' }); await shot(page, '10-CONTEXT-MENUS/project-file'); await page.keyboard.press('Escape');
  const id = s.items['01 Drawings/Floor Plans/Ground floor.dwg'];
  await page.getByTestId(`ws-stage-pill-${id}`).click(); await shot(page, '07-PROJECT-WORKSPACE/66-stage'); await page.keyboard.press('Escape');
  await page.getByTestId(`ws-progress-pill-${id}`).click(); await shot(page, '07-PROJECT-WORKSPACE/67-progress'); await page.keyboard.press('Escape');
  await page.getByTestId(`ws-cell-description-${id}`).click(); await shot(page, '07-PROJECT-WORKSPACE/68-description'); await page.keyboard.press('Escape');
  await row(page, 'Ground floor.dwg').focus(); await page.keyboard.press('Space'); await shot(page, '11-FILE-DETAILS/69-file-details'); await shot(page, '11-FILE-DETAILS/70-modified-date'); await page.keyboard.press('Escape');
  await nameOf(page, 'Site visit.pdf').click({ button: 'right' }); await item(page, 'Hide').click(); await page.getByTestId('toast').waitFor(); await shot(page, '07-PROJECT-WORKSPACE/74-hidden-with-undo'); await page.getByTestId('toast').getByRole('button', { name: 'Undo' }).click(); await row(page, 'Site visit.pdf').waitFor();
  await page.getByTestId('ws-more').click(); await item(page, 'Search files and folders').click(); await page.getByTestId('ws-search').fill('plan'); await shot(page, '13-NAVIGATION/80-search'); await page.getByTestId('ws-search').fill('');
  await page.getByTestId('ws-view').click(); await page.getByRole('combobox', { name: 'Stage' }).click(); await page.locator('.ant-select-item-option', { hasText: 'Design Development' }).click(); await page.waitForTimeout(300); await page.mouse.click(700, 890); await shot(page, '13-NAVIGATION/81-filter-on'); await page.getByRole('button', { name: 'Clear filters' }).click();
  await view(page, 'tiles'); await shot(page, '09-GALLERY/61-gallery-folders'); await row(page, '01 Drawings').dblclick(); await row(page, 'Floor Plans').dblclick(); await row(page, 'Ground floor.dwg').waitFor(); await page.mouse.move(700, 880);
  for (const name of ['09-GALLERY/61-gallery', '13-NAVIGATION/64-inside-a-folder', '13-NAVIGATION/76-back-and-path']) await shot(page, name);
  await nameOf(page, 'Ground floor.dwg').click(); await page.getByTestId('page-up').click(); await row(page, 'Elevations').waitFor(); await shot(page, '13-NAVIGATION/78-after-up'); await page.getByTestId('page-back').click(); await expect(row(page, 'Ground floor.dwg')).toHaveAttribute('aria-selected', 'true'); await shot(page, '13-NAVIGATION/79-back-same-choice');
  await open(page, `${home}?folder=${s.items['05 Archive']}`); await shot(page, '07-PROJECT-WORKSPACE/75-empty-folder');
  await view(page, 'details');
  await post(page, '/v1/pins', { targetKind: 'project', targetId: s.projectId, projectId: s.projectId, labelSnapshot: 'x' });
  await open(page, home); for (const name of ['Floor Plans', 'Design brief.pdf']) { await nameOf(page, name).click({ button: 'right' }); await item(page, 'Pin').click(); await expect(page.getByTestId('sidebar-pin-section')).toContainText(name); }
  await open(page, '/workspace'); await nameOf(page, 'Stone').click({ button: 'right' }); await item(page, 'Pin').click(); await expect(page.getByTestId('sidebar-pin-section')).toContainText('Stone'); await page.waitForTimeout(300); await shot(page, '12-PIN/07-pins');
  await page.getByTestId('sidebar-pin-section').getByRole('button', { name: 'Stone', exact: true }).click({ button: 'right' }); await shot(page, '12-PIN/pin-menu'); await page.keyboard.press('Escape');
});

test('sizes, dark, people and offline', async ({ page, request }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const s = await explorerStudio(page, request, 'tour3@explorer.test');
  await workspaceFiles(page);
  await open(page, '/projects'); await covers(page, ['Hill View Villa']);
  const home = `/projects/${s.projectId}/work-space`;
  const drawings = `${home}?folder=${s.items['01 Drawings/Floor Plans']}`;
  const residential = `/projects?folder=${s.sections['Architecture/Residential']}`;
  const wide: string[] = [];
  for (const mode of ['details', 'tiles'] as const) {
    const label = mode === 'tiles' ? 'gallery' : 'list';
    await page.setViewportSize({ width: 1440, height: 900 });
    for (const url of ['/projects', home, '/workspace']) { await open(page, url); await view(page, mode); }
    for (const [width, height] of [[1920, 1080], [1536, 864], [1440, 900], [1366, 768], [1280, 720], [1024, 768], [390, 844]] as const) {
      await page.setViewportSize({ width, height });
      for (const [name, url] of [['projects', mode === 'tiles' ? residential : '/projects'], ['project-work-space', mode === 'tiles' ? drawings : home], ['workspace', '/workspace']] as const) {
        await open(page, url);
        await shot(page, `17-RESPONSIVE/${name}-${label}-${width}x${height}`);
        const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        if (over > 0) wide.push(`${name} ${label} ${width}: ${over}`);
      }
    }
  }
  expect(wide).toEqual([]);
  await open(page, home); await page.getByRole('button', { name: 'Toggle workspace navigation' }).click(); await shot(page, '17-RESPONSIVE/phone-menu');
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia({ colorScheme: 'dark' });
  for (const mode of ['tiles', 'details'] as const) {
    const label = mode === 'tiles' ? '91-gallery' : '90-list';
    for (const [name, url] of [['projects', mode === 'tiles' ? residential : '/projects'], ['project-work-space', mode === 'tiles' ? drawings : home], ['workspace', '/workspace']] as const) { await open(page, url); await view(page, mode); await page.mouse.move(700, 880); await shot(page, `18-DARK-MODE/${label}-${name}`); }
  }
  await open(page, '/workspace'); await nameOf(page, 'Window sill.dwg').click({ button: 'right' }); await shot(page, '18-DARK-MODE/menu'); await item(page, 'Add to Projects…').click(); await shot(page, '18-DARK-MODE/add-to-projects'); await page.keyboard.press('Escape');
  await page.emulateMedia({ colorScheme: 'light' });

  const { other, id } = await member(page, request, s.orgId, 'dev@explorer.test', 'Dev Patel');
  const grant = (level: string) => page.request.put(`/v1/projects/${s.projectId}/direct-grants/${id}`, { data: { level } });
  await grant('view');
  await open(other, home); await nameOf(other, 'Ground floor.dwg').click({ button: 'right' }); await shot(other, '15-PERMISSIONS/88-view-only'); await other.keyboard.press('Escape');
  await workspaceFiles(other); await open(other, '/workspace'); await nameOf(other, 'Parapet.dwg').click({ button: 'right' }); await item(other, 'Add to Projects…').click(); await shot(other, '15-PERMISSIONS/41-not-allowed'); await other.keyboard.press('Escape');
  await grant('edit'); await open(other, home); await nameOf(other, 'Ground floor.dwg').click({ button: 'right' }); await shot(other, '15-PERMISSIONS/89-can-edit'); await other.keyboard.press('Escape');
  await page.request.delete(`/v1/projects/${s.projectId}/direct-grants/${id}`); await other.reload(); await other.getByRole('heading', { name: 'Destination unavailable' }).waitFor(); await shot(other, '15-PERMISSIONS/access-taken-away');
  await other.context().close();

  await open(page, home); await page.getByRole('navigation', { name: 'Primary' }).getByRole('button', { name: 'Projects' }).click(); await row(page, 'Hill View Villa').waitFor();
  await page.context().setOffline(true); await page.evaluate(() => window.dispatchEvent(new Event('offline')));
  await nameOf(page, 'Hill View Villa').click(); await row(page, 'Ground floor.dwg').waitFor(); await shot(page, '16-OFFLINE/86-known-files');
  await page.getByTestId('page-back').click(); await nameOf(page, 'Market Hall').click(); await page.getByText('These files are not available offline yet').waitFor(); await shot(page, '16-OFFLINE/87-not-loaded-before');
});
