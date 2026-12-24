import fs from 'node:fs';
import path from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { acceptTerms, persona, post } from '../../../tests/e2e/adaptive-ui-helpers';
import { explorerStudio } from '../../../tests/e2e/explorer-seed';

const OUT = path.resolve('audit-output/CWOS-EXPLORER-REDESIGN');
const shot = async (page: Page, name: string) => {
  const file = path.join(OUT, `${name}.png`);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  await page.waitForTimeout(450);
  await page.screenshot({ path: file });
};
const row = (page: Page, name: string) => page.locator('[data-row]').filter({ has: page.getByText(name, { exact: true }) }).first();
const nameOf = (page: Page, name: string) => row(page, name).getByText(name, { exact: true }).first();
const open = async (page: Page, url: string) => { await page.goto(url); await expect(page.getByTestId('page-nav')).toBeVisible(); await page.locator('[data-row]').first().waitFor({ timeout: 10_000 }).catch(() => undefined); };
const view = async (page: Page, id: 'details' | 'tiles') => { await page.getByTestId(`view-${id}`).click(); await page.waitForTimeout(500); };

test('main', async ({ page, request }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const s = await explorerStudio(page, request, 'tour@explorer.test');
  // Close the tips once, as a person would.
  for (const url of ['/projects', `/projects/${s.projectId}/work-space`]) { await open(page, url); const tip = page.locator('.cw-main-workspace .ant-alert-close-icon').first(); if (await tip.isVisible().catch(() => false)) await tip.click(); await page.waitForTimeout(500); }
  await open(page, '/projects');
  await shot(page, '08-PIN/28-no-pin-section');
  await shot(page, '02-PROJECTS/03-details');
  await shot(page, '02-PROJECTS/05-expanded');
  await row(page, 'Architecture').click({ button: 'right' });
  await shot(page, '06-FOLDER-INTERACTIONS/17-section-menu');
  await page.keyboard.press('Escape');
  await page.getByTestId('collapse-all').click();
  await shot(page, '02-PROJECTS/06-collapsed');
  await page.getByTestId('expand-all').click();
  await nameOf(page, 'Market Hall').click();
  await nameOf(page, 'Studio North').click({ modifiers: ['Shift'] });
  await shot(page, '02-PROJECTS/several-chosen');
  await page.keyboard.press('Escape');
  await page.getByTestId('new-project-button').click();
  await shot(page, '02-PROJECTS/08-new-project');
  await page.keyboard.press('Escape');
  await page.getByTestId('projects-search').fill('house');
  await shot(page, '02-PROJECTS/search');
  await page.getByTestId('projects-search').fill('');
  await view(page, 'tiles');
  await shot(page, '02-PROJECTS/04-tiles-sections');
  await row(page, 'Architecture').dblclick();
  await row(page, 'Residential').dblclick();
  await shot(page, '02-PROJECTS/04-tiles');
  await shot(page, '05-NAVIGATION/32-path-of-a-section');
  await view(page, 'details');

  const home = `/projects/${s.projectId}/work-space`;
  await open(page, home);
  await shot(page, '03-WORKSPACE-DETAILS/09-details');
  await shot(page, '03-WORKSPACE-DETAILS/11-expanded');
  await page.getByTestId('collapse-all').click();
  await shot(page, '03-WORKSPACE-DETAILS/12-collapsed');
  await page.getByTestId('expand-all').click();
  await nameOf(page, 'Ground floor.dwg').click();
  await shot(page, '07-FILE-INTERACTIONS/13-one-chosen');
  await nameOf(page, 'Roof plan.pdf').click({ modifiers: ['Shift'] });
  await shot(page, '07-FILE-INTERACTIONS/14-several-chosen');
  await page.getByTestId('selection-bar').getByRole('button', { name: /Set progress/i }).click();
  await shot(page, '07-FILE-INTERACTIONS/15-actions-for-several');
  await page.keyboard.press('Escape');
  await page.getByTestId('selection-bar').getByRole('button', { name: 'Clear' }).click();
  await nameOf(page, 'Ground floor.dwg').click({ button: 'right' });
  await shot(page, '07-FILE-INTERACTIONS/16-file-menu');
  await page.keyboard.press('Escape');
  await nameOf(page, 'Floor Plans').click({ button: 'right' });
  await shot(page, '06-FOLDER-INTERACTIONS/17-folder-menu');
  await page.keyboard.press('Escape');
  await nameOf(page, 'Ground floor.dwg').click();
  await row(page, 'Ground floor.dwg').focus();
  await page.keyboard.press('Space');
  await shot(page, '07-FILE-INTERACTIONS/18-details-with-modified-date');
  await page.keyboard.press('Escape');
  const id = s.items['01 Drawings/Floor Plans/Ground floor.dwg'];
  await page.getByTestId(`ws-stage-pill-${id}`).click();
  await shot(page, '07-FILE-INTERACTIONS/20-stage-picker');
  await page.keyboard.press('Escape');
  await page.getByTestId(`ws-progress-pill-${id}`).click();
  await shot(page, '07-FILE-INTERACTIONS/21-progress-picker');
  await page.keyboard.press('Escape');
  await page.getByTestId('ws-search').fill('plan');
  await shot(page, '03-WORKSPACE-DETAILS/22-search');
  await page.getByTestId('ws-search').fill('');
  await page.getByTestId('ws-sort').click();
  await shot(page, '03-WORKSPACE-DETAILS/24-sort');
  await page.keyboard.press('Escape');
  await page.getByTestId('ws-view').click();
  await shot(page, '03-WORKSPACE-DETAILS/columns-and-more');
  await page.keyboard.press('Escape');
  await page.getByTestId('ws-filter').click();
  await page.getByRole('combobox', { name: 'Stage' }).click();
  await page.locator('.ant-select-item-option', { hasText: 'Design Development' }).click();
  await page.keyboard.press('Escape');
  await shot(page, '03-WORKSPACE-DETAILS/23-filter-on');
  await page.getByRole('button', { name: 'Clear filters' }).click();
  await nameOf(page, 'Site visit.pdf').click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Hide from Work Space' }).click();
  await shot(page, '07-FILE-INTERACTIONS/27-hidden-with-undo');
  await page.getByTestId('toast').getByRole('button', { name: 'Undo' }).click();

  await view(page, 'tiles');
  await shot(page, '04-WORKSPACE-TILES/10-tiles-folders');
  await row(page, '01 Drawings').dblclick();
  await row(page, 'Floor Plans').dblclick();
  await expect(row(page, 'Ground floor.dwg')).toBeVisible();
  await shot(page, '04-WORKSPACE-TILES/10-tiles');
  await shot(page, '05-NAVIGATION/07-nested-folder');
  await shot(page, '05-NAVIGATION/32-path');
  await nameOf(page, 'Ground floor.dwg').click();
  await nameOf(page, 'Roof plan.pdf').click({ modifiers: ['ControlOrMeta'] });
  await shot(page, '04-WORKSPACE-TILES/several-chosen');
  await page.getByTestId('selection-bar').getByRole('button', { name: 'Clear' }).click();
  await nameOf(page, 'Ground floor.dwg').click();
  await page.getByTestId('page-up').click();
  await expect(row(page, 'Elevations')).toBeVisible();
  await shot(page, '05-NAVIGATION/after-up');
  await page.getByTestId('page-back').click();
  await expect(row(page, 'Ground floor.dwg')).toHaveAttribute('aria-selected', 'true');
  await shot(page, '05-NAVIGATION/31-after-back-same-choice');
  await page.getByTestId('ws-search').fill('pdf');
  await shot(page, '04-WORKSPACE-TILES/search');
  await page.getByTestId('ws-search').fill('');
  await open(page, `${home}?folder=${s.items['05 Archive']}`);
  await shot(page, '06-FOLDER-INTERACTIONS/33-empty-folder');

  for (const [kind, target, label] of [['project', s.projectId, 'Hill View Villa'], ['work_space_folder', s.items['01 Drawings/Floor Plans']!, 'Floor Plans'], ['work_space_file', s.items['02 Documents/Design brief.pdf']!, 'Design brief.pdf']]) await post(page, '/v1/pins', { targetKind: kind, targetId: target, projectId: s.projectId, labelSnapshot: label });
  await open(page, `${home}?folder=${s.items['01 Drawings/Floor Plans']}`);
  await expect(page.getByTestId('sidebar-pin-section')).toBeVisible();
  await shot(page, '08-PIN/29-pins');
  await page.getByTestId('sidebar-collapse-btn').click();
  await page.getByTestId('sidebar-schedule').hover();
  await shot(page, '05-NAVIGATION/30-sidebar-small');
  await page.getByTestId('sidebar-expand-btn').click();

  // Sizes, both views and both pages, then dark.
  const sizes: Array<[number, number]> = [[1920, 1080], [1536, 864], [1440, 900], [1366, 768], [1280, 720], [1024, 768], [390, 844]];
  const drawings = `${home}?folder=${s.items['01 Drawings/Floor Plans']}`;
  const wide: string[] = [];
  for (const mode of ['details', 'tiles'] as const) {
    await page.setViewportSize({ width: 1440, height: 900 });
    await open(page, '/projects'); await view(page, mode);
    await open(page, home); await view(page, mode);
    for (const [width, height] of sizes) {
      await page.setViewportSize({ width, height });
      for (const [name, url] of [['projects', mode === 'tiles' ? `/projects?folder=${s.sections['Architecture/Residential']}` : '/projects'], ['work-space', mode === 'tiles' ? drawings : home]] as const) {
        await open(page, url);
        await shot(page, `11-RESPONSIVE/${name}-${mode}-${width}x${height}`);
        const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        if (over > 0) wide.push(`${name} ${mode} ${width}: ${over}`);
      }
    }
  }
  expect(wide).toEqual([]);
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, home);
  await page.getByRole('button', { name: 'Toggle workspace navigation' }).click();
  await shot(page, '11-RESPONSIVE/phone-menu');
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia({ colorScheme: 'dark' });
  for (const mode of ['details', 'tiles'] as const) {
    await open(page, '/projects'); await view(page, mode);
    await open(page, mode === 'tiles' ? `/projects?folder=${s.sections['Architecture/Residential']}` : '/projects');
    await shot(page, `12-DARK-MODE/projects-${mode}`);
    await open(page, drawings); await view(page, mode);
    await open(page, mode === 'tiles' ? drawings : home);
    await shot(page, `12-DARK-MODE/${mode === 'tiles' ? '40' : '39'}-work-space-${mode}`);
  }
});

test('offline and people', async ({ page, request, browser }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const s = await explorerStudio(page, request, 'tour2@explorer.test');
  const home = `/projects/${s.projectId}/work-space`;
  await open(page, home);
  await shot(page, '09-PERMISSIONS/owner');
  await post(page, `/v1/orgs/${s.orgId}/invite`, { email: 'dev@explorer.test' });
  const { invitationToken } = (await (await request.get('/__test/outbox-latest?topic=send_org_invitation&recipient=dev@explorer.test')).json()) as { invitationToken: string };
  const context = await browser.newContext({ baseURL: test.info().project.use.baseURL, viewport: { width: 1440, height: 900 } });
  const other = await context.newPage();
  await persona(request, 'dev@explorer.test', 'Dev Patel');
  await other.goto(`/?invite=${encodeURIComponent(invitationToken)}`);
  await other.getByTestId('invite-signin-btn').click();
  await other.getByTestId('auth-provider-google').click();
  await acceptTerms(other);
  await other.getByTestId('accept-invitation-btn').click();
  await expect(other.getByTestId('global-org-name')).toBeVisible();
  const { members } = (await (await page.request.get('/v1/people/manage/members')).json()) as { members: Array<{ membershipId: string; canonicalEmail: string }> };
  const member = members.find((m) => m.canonicalEmail === 'dev@explorer.test')!.membershipId;
  await open(other, '/projects');
  await shot(other, '09-PERMISSIONS/no-access');
  for (const level of ['view', 'edit']) {
    await page.request.put(`/v1/projects/${s.projectId}/direct-grants/${member}`, { data: { level } });
    await open(other, home);
    await nameOf(other, 'Ground floor.dwg').click({ button: 'right' });
    await shot(other, `09-PERMISSIONS/${level === 'view' ? '36-view-only' : '37-can-edit'}`);
  }
  await page.request.delete(`/v1/projects/${s.projectId}/direct-grants/${member}`);
  await other.reload();
  await expect(other.getByRole('heading', { name: 'Destination unavailable' })).toBeVisible();
  await shot(other, '09-PERMISSIONS/access-taken-away');
  await context.close();

  await page.getByRole('navigation', { name: 'Primary' }).getByRole('button', { name: 'Projects' }).click();
  await row(page, 'Hill View Villa').waitFor();
  await page.context().setOffline(true);
  await page.evaluate(() => window.dispatchEvent(new Event('offline')));
  await row(page, 'Hill View Villa').getByText('Hill View Villa').dblclick();
  await row(page, 'Ground floor.dwg').waitFor();
  await shot(page, '10-OFFLINE/34-known-files');
  await page.getByTestId('page-back').click();
  await row(page, 'Market Hall').getByText('Market Hall').dblclick();
  await page.getByText('These files are not available offline yet').waitFor();
  await shot(page, '10-OFFLINE/35-not-loaded-before');
});
