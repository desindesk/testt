import fs from 'node:fs';
import { expect, test } from '@playwright/test';
import { explorerStudio } from '../../../tests/e2e/explorer-seed';

/** The real page with a made-up answer of the server, because putting 10,000 files into the test database takes far longer than showing them. */
test.use({ actionTimeout: 15_000 });
test('speed', async ({ page, request }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const s = await explorerStudio(page, request, 'speed@explorer.test');
  const lines = ['Files | Shown after | Gallery | Search | Choose one | Choose all | Rows drawn | Memory', '---|---|---|---|---|---|---|---'];
  const url = `**/v1/sources/projects/${s.projectId}/work-space*`;
  for (const count of [100, 1_000, 10_000]) {
    await page.unroute(url);
    await page.route(url, async (route) => {
      const answer = (await (await route.fetch()).json()) as { entries: Array<Record<string, unknown>> };
      const file = answer.entries.find((e) => !e.isDirectory)!;
      const root = answer.entries.find((e) => e.relativePath === '')!;
      const deep = Array.from({ length: 12 }, (_, i) => Array.from({ length: i + 1 }, (_, k) => `Level ${k + 1}`).join('/'));
      const folders = deep.map((path, i) => ({ ...root, primaryInclusionId: `d${i}`, isFolderRoot: false, relativePath: path, parentRelativePath: path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : '', displayName: `Level ${i + 1}` }));
      const files = Array.from({ length: count }, (_, i) => ({ ...file, primaryInclusionId: `f${i}`, physicalIdentityId: `p${i}`, relativePath: `${deep[i % 2 ? 0 : i % 12]}/File ${i}.dwg`, parentRelativePath: deep[i % 2 ? 0 : i % 12], displayName: i % 10 ? `File ${i}.dwg` : `File ${i} முதல் தளம்.dwg` }));
      await route.fulfill({ json: { ...answer, entries: [root, ...folders, ...files] } });
    });
    const runs: number[][] = [];
    let rows = 0;
    let memory = 0;
    for (let round = 0; round < 3; round += 1) {
      await page.goto('/projects');
      const project = page.getByTestId(`project-row-${s.projectId}`);
      await project.waitFor();
      const timed = async (run: () => Promise<unknown>) => { const from = await page.evaluate(() => performance.now()); await run(); return (await page.evaluate(() => performance.now())) - from; };

      const shown = await timed(async () => { await project.press('Enter'); await page.locator('[data-row="d11"], [data-row="f0"], [data-row="f12"]').first().waitFor(); });
      rows = await page.locator('[data-row]').count();
      const tiles = await timed(async () => { await page.getByTestId('ws-view').click(); await page.getByTestId('view-tiles').check(); await page.locator('.cw-tile').first().waitFor(); });
      await page.getByTestId('view-details').check(); await page.keyboard.press('Escape');
      if (!(await page.getByTestId('ws-search').isVisible())) { await page.getByTestId('ws-more').click(); await page.getByRole('menuitem', { name: 'Search files and folders' }).click(); }
      const search = await timed(async () => { await page.getByTestId('ws-search').fill('File 99'); await expect(page.locator('.cw-ws-list [data-row^="f"]').first()).toContainText('File 99'); });
      const row = page.locator('.cw-ws-list [data-row^="f"]').first();
      const one = await timed(async () => { await row.locator('.cw-ws-name span[title]').click(); await expect(row).toHaveAttribute('aria-selected', 'true'); });
      await page.getByTestId('ws-search').fill('');
      await page.locator('[data-row="d0"]').waitFor();
      await expect(page.locator('.cw-ws-list')).toHaveAttribute('aria-rowcount', String(count + 14));
      const any = page.locator('.cw-ws-list [data-row]').first();
      const all = await timed(async () => { await any.press('ControlOrMeta+a'); await expect(page.getByTestId('selection-bar')).toContainText(`${count} selected`); });
      memory = await page.evaluate(() => Math.round(((performance as unknown as { memory?: { usedJSHeapSize: number } }).memory?.usedJSHeapSize ?? 0) / 1e6));
      runs.push([shown, tiles, search, one, all]);

    }
    const middle = (i: number) => Math.round(runs.map((r) => r[i]!).sort((a, b) => a - b)[1]!);
    lines.push(`${count.toLocaleString('en-GB')} | ${middle(0)} ms | ${middle(1)} ms | ${middle(2)} ms | ${middle(3)} ms | ${middle(4)} ms | ${rows} | ${memory} MB`);
    expect(rows).toBeLessThan(200);
  }
  fs.mkdirSync('audit-output/CWOS-WORKSPACE-PROJECTS-FINAL/20-TEST-RESULTS', { recursive: true });
  fs.writeFileSync('audit-output/CWOS-WORKSPACE-PROJECTS-FINAL/20-TEST-RESULTS/speed.txt', `${lines.join('\n')}\n`);
});
