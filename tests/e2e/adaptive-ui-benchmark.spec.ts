import fs from 'node:fs/promises';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { expect, test } from '@playwright/test';
import { openProject, post, seedProject, startOwner } from './adaptive-ui-helpers';

// Compares two production Web builds against the same local service. Set CWOS_BENCH_BEFORE to the older dist folder.
const before = process.env.CWOS_BENCH_BEFORE;
const fileCount = Number(process.env.CWOS_BENCH_FILES ?? 150);
const rounds = Number(process.env.CWOS_BENCH_ROUNDS ?? 7);

test('Web build performance, before and after', async ({ page, request }, info) => {
  test.skip(!before, 'CWOS_BENCH_BEFORE is not set');
  test.setTimeout(1_500_000);
  await page.setViewportSize({ width: 1280, height: 800 });
  await startOwner(page, request, 'bench.owner@adaptive.test', 'Bench Owner', 'Adaptive Benchmark');
  const { projectId, inclusions } = await seedProject(page, 'Benchmark Project', Array.from({ length: fileCount }, (_, i) => `Plan-${String(i).padStart(4, '0')}.dwg`));
  await post(page, '/v1/sources/orgs/stages', { stages: ['Concept', 'Tender', 'Issued'].map((label, sortOrder) => ({ label, sortOrder, isActive: true })) });

  const dists = { before: path.resolve(before!), after: path.resolve('apps/web/dist') };
  let variant: keyof typeof dists = 'before';
  await page.route('**/assets/*', (route) => route.fulfill({ path: path.join(dists[variant], 'assets', path.basename(new URL(route.request().url()).pathname)) }));
  await page.route('**/theme-init.js', (route) => route.fulfill({ path: path.join(dists.after, 'theme-init.js') }));
  await page.route((url) => url.pathname === '/', (route) => route.request().resourceType() === 'document'
    ? route.fulfill({ path: path.join(dists[variant], 'index.html') }) : route.continue());

  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Performance.enable');
  const metrics = async () => Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map((m) => [m.name, m.value]));
  const time = async (run: () => Promise<unknown>) => {
    const start = performance.now();
    await run();
    return performance.now() - start;
  };
  const cost = async (run: () => Promise<unknown>) => {
    const start = await metrics();
    await run();
    const end = await metrics();
    return (end.TaskDuration! - start.TaskDuration!) * 1000;
  };
  const samples: Record<string, Array<Record<string, number>>> = { before: [], after: [] };
  for (let round = 0; round < rounds; round += 1) {
    for (variant of round % 2 ? (['after', 'before'] as const) : (['before', 'after'] as const)) {
      const row: Record<string, number> = {};
      row.startupMs = await time(async () => { await page.goto('/'); await page.getByTestId('home-workspace').waitFor(); });
      const account = page.getByRole('button', { name: /Account menu/ });
      const identity = page.getByTestId('account-menu-identity');
      row.profileOpenMs = await time(async () => { await account.click(); await identity.waitFor(); });
      const dark = page.getByLabel('Dark', { exact: true });
      if (await dark.count()) {
        row.themeSwitchMs = await time(async () => { await dark.click(); await page.locator('html[data-theme="dark"]').waitFor(); });
        await page.getByLabel('Light', { exact: true }).click();
      }
      await page.keyboard.press('Escape');
      await page.mouse.move(300, 600);
      row.idleHomeTaskMsPer8s = await cost(() => page.waitForTimeout(8000));
      row.projectLoadMs = await time(async () => { await openProject(page, projectId); await page.getByTestId(`ws-stage-pill-${inclusions[0]}`).waitFor(); });
      row.stageOpenMs = await time(async () => {
        await page.getByTestId(`ws-stage-pill-${inclusions[2]}`).click();
        await page.getByRole('option', { name: 'Tender' }).waitFor();
      });
      const add = page.getByRole('button', { name: 'Add Stage', exact: true });
      if (await add.count()) {
        await add.click();
        const label = `Bench ${variant} ${round}`;
        await page.getByRole('textbox', { name: 'Stage name', exact: true }).fill(label);
        row.stageCreateMs = await time(async () => {
          await page.keyboard.press('Enter');
          await page.getByRole('option', { name: label, exact: true }).waitFor();
        });
      }
      await page.keyboard.press('Escape');
      row.scrollTaskMs = await cost(() => page.evaluate(async () => {
        for (let i = 0; i < 60; i += 1) { window.scrollBy(0, 80); await new Promise(requestAnimationFrame); }
      }));
      row.resizeTaskMs = await cost(async () => {
        for (const width of [1400, 1200, 1000, 800, 600, 1280]) await page.setViewportSize({ width, height: 800 });
      });
      await cdp.send('HeapProfiler.collectGarbage');
      row.heapMb = (await metrics()).JSHeapUsedSize! / 1e6;
      if (round) samples[variant]!.push(row);
    }
  }
  const median = (values: number[]) => Math.round([...values].sort((a, b) => a - b)[Math.floor(values.length / 2)]! * 10) / 10;
  const summary = Object.fromEntries(Object.entries(samples).map(([name, rows]) => [name,
    Object.fromEntries([...new Set(rows.flatMap(Object.keys))].map((key) => [key, median(rows.filter((r) => key in r).map((r) => r[key]!))]))]));
  await fs.writeFile(info.outputPath('performance.json'), JSON.stringify({ rounds: rounds - 1, files: fileCount, summary, samples }, null, 2));
  console.info(JSON.stringify(summary, null, 1));
  expect(samples.after).toHaveLength(rounds - 1);
});
