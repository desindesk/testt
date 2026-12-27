import { expect, test } from '@playwright/test';
import { startOwner } from './adaptive-ui-helpers';
import { explorerStudio } from './explorer-seed';

test('Pages and tabs say what they are for on hover, with an icon, and stay out of the way of a click', async ({ page, request }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 1366, height: 768 });
  const s = await explorerStudio(page, request, 'about.card@ux.test');
  const shot = async (name: string) => { if (process.env.WALK) { await page.waitForTimeout(400); await page.screenshot({ path: `${process.env.WALK}/${name}.png` }); } };
  const card = page.getByTestId('about-card');
  await page.goto('/my-work/meetings');

  // In the sidebar, beside the entry.
  await page.getByTestId('sidebar-library').hover();
  await expect(card).toContainText('Files the whole studio reuses');
  await expect(card.locator('.anticon')).toBeVisible();
  const [entry, box] = [(await page.getByTestId('sidebar-library').boundingBox())!, (await card.boundingBox())!];
  expect(box.x).toBeGreaterThanOrEqual(entry.x + entry.width - 1);
  await shot('A1-sidebar');
  // A click opens the page, and the card does not come back over it.
  await page.getByTestId('sidebar-library').click();
  await expect(page.getByRole('heading', { level: 1, name: 'Library' })).toBeVisible();
  await page.waitForTimeout(700);
  await expect(card).toHaveCount(0);

  // The name of the page, with the mouse and with the keyboard.
  await page.getByRole('heading', { level: 1, name: 'Library' }).hover();
  await expect(card).toContainText('Files the whole studio reuses');
  await page.mouse.move(700, 700);
  await expect(card).toHaveCount(0);
  await page.locator('#cw-header-search').focus();
  for (let i = 0; i < 12 && !(await page.getByTestId('page-info').evaluate((node) => node === document.activeElement)); i += 1) await page.keyboard.press('Tab');
  await expect(card).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(card).toHaveCount(0);

  // The tabs of a Project and the switch of My Work have an icon each.
  await page.goto(`/projects/${s.projectId}`);
  for (const id of ['work_space', 'about', 'project_tasks', 'project_meetings', 'project_library', 'project_schedule']) await expect(page.getByTestId(`project-tab-${id}`).locator('.anticon')).toBeVisible();
  await page.getByTestId('project-tab-about').hover();
  await expect(card).toContainText('What this Project is about');
  await shot('A2-tab');
  await page.goto('/projects');
  await page.getByTestId('mywork-switch').getByText('Others').hover();
  await expect(card).toContainText('Only you see them here');
  await shot('A3-switch');
  await page.goto('/');
  await page.getByTestId('home-dest-people').hover();
  await expect(card).toContainText('Everyone in your studio');
  await shot('A4-home');
});

test('With a finger the line stands below the name, and no card opens', async ({ browser, request }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const page = await context.newPage();
  await startOwner(page, request, 'about.touch@ux.test', 'Asha Rao', 'Touch Studio');
  await page.goto('/my-work/tasks');
  await expect(page.locator('.cw-page-about')).toHaveText('Tasks for you and your Teams. The others are in their Projects.');
  await expect(page.locator('.cw-page-about')).toBeVisible();
  await expect(page.getByTestId('page-info')).toBeHidden();
  await page.getByRole('heading', { level: 1, name: 'Tasks' }).tap();
  await page.waitForTimeout(700);
  await expect(page.getByTestId('about-card')).toHaveCount(0);
  await context.close();
});
