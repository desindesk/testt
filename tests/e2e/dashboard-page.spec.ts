import crypto from 'node:crypto';
import { expect, test } from '@playwright/test';
import { post } from './adaptive-ui-helpers';
import { explorerStudio } from './explorer-seed';

test('Dashboard: Tasks first, the sidebar stays in view, rows open their record, and an empty Project says how to begin', async ({ page, request }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1366, height: 768 });
  const s = await explorerStudio(page, request, 'dash.page@ux.test');
  const at = (days: number, hour: number) => page.evaluate(([d, h]) => { const t = new Date(); t.setDate(t.getDate() + d!); t.setHours(h!, 0, 0, 0); return t.toISOString(); }, [days, hour]);
  await post(page, '/v1/tasks', { title: 'Order stone', projectId: s.projectId, dueDate: (await at(-2, 12)).slice(0, 10) });
  for (const [itemKind, title, day] of [['meeting', 'Client review', 1], ['event', 'Site visit', 2]] as const)
    await post(page, '/v1/schedule', { itemKind, title, projectId: s.projectId, startsAt: await at(day, 11), endsAt: await at(day, 12) });

  await page.goto(`/projects/${s.projectId}`);
  await page.getByTestId('project-dashboard-button').click();
  // What is late is in view without scrolling.
  await expect(page.getByRole('button', { name: '1 overdue' })).toBeInViewport();
  const stages = page.getByRole('button', { name: /^Stage / });
  await expect(stages).toHaveCount(4);
  expect(await stages.evaluateAll((all) => all.map((one) => one.getAttribute('aria-label')))).toEqual(['Stage Concept: 1', 'Stage Design Development: 3', 'Stage Tender: 1', 'Stage Not set: 4']);
  await page.mouse.move(700, 600);
  await page.mouse.wheel(0, 3000);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(150);
  for (const id of ['boards', 'chat']) await expect(page.getByTestId(`sidebar-${id}`)).toBeInViewport({ ratio: 1 });
  if (process.env.WALK) await page.screenshot({ path: `${process.env.WALK}/D2-below.png` });
  // The same in a low window.
  await page.setViewportSize({ width: 1000, height: 600 });
  await page.mouse.wheel(0, 3000);
  await expect(page.getByTestId('global-org-identity')).toBeInViewport({ ratio: 1 });
  // The page is drawn again for the smaller window, so it is read until that is done.
  await expect.poll(() => page.getByTestId('global-org-identity').evaluate((node) => { const b = node.getBoundingClientRect(); return node.contains(document.elementFromPoint(b.x + 5, b.y + b.height / 2)); })).toBe(true);
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.mouse.wheel(0, -5000);
  if (process.env.WALK) { await page.waitForTimeout(400); await page.screenshot({ path: `${process.env.WALK}/D1-dashboard.png` }); }

  await page.getByRole('button', { name: /^Site visit.*11:00/ }).click();
  await expect(page).toHaveURL(/schedule/);
  await expect(page.getByText('Site visit').first()).toBeVisible();
  await page.getByTestId('project-dashboard-button').click();
  await page.getByRole('button', { name: /Client review.*Tomorrow, 11:00/ }).click();
  await expect(page).toHaveURL(/meetings/);

  const { projectId } = await post<{ projectId: string }>(page, '/v1/projects', { name: 'Pier House', idempotencyKey: crypto.randomUUID() });
  await page.goto(`/projects/${projectId}`);
  const dashboard = async () => { await page.getByTestId('project-dashboard-button').click(); await expect(page.getByTestId('dashboard-start')).toBeVisible(); };
  await dashboard();
  if (process.env.WALK) await page.screenshot({ path: `${process.env.WALK}/D3-empty.png` });
  await page.getByRole('button', { name: 'Plan a Meeting' }).click();
  await expect(page.getByLabel(/^(Meeting )?title/i).first()).toBeVisible();
  await page.goto(`/projects/${projectId}`);
  await dashboard();
  await page.getByRole('button', { name: 'Add a Task' }).click();
  await expect(page.getByLabel(/title/i).first()).toBeVisible();
  await page.goto(`/projects/${projectId}`);
  await dashboard();
  await page.getByRole('button', { name: 'Add files' }).click();
  await expect(page.getByTestId('ws-toolbar')).toBeVisible();
});
