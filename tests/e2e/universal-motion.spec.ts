import fs from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import { explorerStudio } from './explorer-seed';

const EVIDENCE_DIR = path.resolve(process.cwd(), 'audit-output/universal-motion-and-interaction');
const SCREENSHOTS_DIR = path.join(EVIDENCE_DIR, 'screenshots');
const RECORDINGS_DIR = path.join(EVIDENCE_DIR, 'recordings');

test.use({
  viewport: { width: 1366, height: 768 },
  video: { mode: 'on', size: { width: 1280, height: 720 } },
});

test('Universal motion design system: live tokens, page transitions, reduced motion, and visual capture', async ({ page, request }) => {
  test.setTimeout(90_000);
  fs.mkdirSync(SCREENSHOTS_DIR, { recursive: true });
  fs.mkdirSync(RECORDINGS_DIR, { recursive: true });

  await explorerStudio(page, request, 'motion@ux.test');

  // 1. Verify Home and live motion CSS variables on :root
  await page.goto('/');
  await expect(page.locator('#root')).toBeVisible();
  await page.waitForTimeout(300);
  const motionVars = await page.evaluate(() => {
    const cs = getComputedStyle(document.documentElement);
    return {
      press: cs.getPropertyValue('--cw-motion-press').trim(),
      hover: cs.getPropertyValue('--cw-motion-hover').trim(),
      page: cs.getPropertyValue('--cw-motion-page').trim(),
      create: cs.getPropertyValue('--cw-motion-create').trim(),
      archive: cs.getPropertyValue('--cw-motion-archive').trim(),
      delete: cs.getPropertyValue('--cw-motion-delete').trim(),
      restore: cs.getPropertyValue('--cw-motion-restore').trim(),
    };
  });
  expect(motionVars.press).toBe('100ms');
  expect(motionVars.hover).toBe('140ms');
  expect(motionVars.page).toBe('210ms');
  expect(motionVars.create).toBe('250ms');
  expect(motionVars.archive).toBe('260ms');
  expect(motionVars.delete).toBe('210ms');
  expect(motionVars.restore).toBe('290ms');
  await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '01-home.png') });

  // 2. Navigate across shell destinations and verify PageTransition wrapper + stable shell
  const destinations: Array<[string, string, string]> = [
    ['/projects', '02-projects.png', 'Projects'],
    ['/my-work/tasks', '03-tasks.png', 'Tasks'],
    ['/my-work/boards', '04-boards.png', 'Boards'],
    ['/my-work/schedule', '05-schedule.png', 'Schedule'],
    ['/my-work/meetings', '06-meetings.png', 'Meetings'],
    ['/library', '07-library.png', 'Library'],
  ];

  for (const [route, file, heading] of destinations) {
    await page.goto(route);
    await expect(page.locator('.cw-page-transition')).toHaveCount(1);
    await expect(page.locator('.cw-page-head').getByRole('heading', { name: heading, exact: true })).toBeVisible();
    await page.screenshot({ path: path.join(SCREENSHOTS_DIR, file) });
  }

  // 3. Verify prefers-reduced-motion collapses all durations to 0ms live
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.waitForTimeout(100);
  const reducedVars = await page.evaluate(() => {
    const cs = getComputedStyle(document.documentElement);
    return {
      press: cs.getPropertyValue('--cw-motion-press').trim(),
      page: cs.getPropertyValue('--cw-motion-page').trim(),
      create: cs.getPropertyValue('--cw-motion-create').trim(),
    };
  });
  expect(reducedVars.press).toBe('0ms');
  expect(reducedVars.page).toBe('0ms');
  expect(reducedVars.create).toBe('0ms');
  await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '08-reduced-motion.png') });

  // Save video recording into evidence folder
  const video = page.video();
  await page.close();
  if (video) {
    const targetVideo = path.join(RECORDINGS_DIR, 'universal-motion-walkthrough.webm');
    await video.saveAs(targetVideo);
    expect(fs.existsSync(targetVideo)).toBe(true);
  }
});
