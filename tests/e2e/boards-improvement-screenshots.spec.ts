import fs from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';

const SHOTS_DIR = path.resolve(process.cwd(), 'audit-output/boards-improvement/screenshots');

test.use({
  viewport: { width: 1440, height: 900 }
});

test('captures Boards improvement screenshots across desktop, dark theme, and mobile', async ({ page }) => {
  fs.mkdirSync(SHOTS_DIR, { recursive: true });

  await page.goto('http://localhost:5173/', { waitUntil: 'networkidle' });
  await page.waitForTimeout(800);
  await page.screenshot({ path: path.join(SHOTS_DIR, '01-desktop-light.png'), fullPage: true });

  // Switch to dark theme via document attribute if available and capture
  await page.evaluate(() => {
    document.documentElement.setAttribute('data-cw-appearance', 'dark');
  });
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(SHOTS_DIR, '02-desktop-dark.png'), fullPage: true });

  // Restore light theme & capture tablet (1024x768)
  await page.evaluate(() => {
    document.documentElement.setAttribute('data-cw-appearance', 'light');
  });
  await page.setViewportSize({ width: 1024, height: 768 });
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(SHOTS_DIR, '03-tablet-1024.png'), fullPage: true });

  // Capture mobile (390x844)
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(SHOTS_DIR, '04-mobile-390.png'), fullPage: true });

  expect(fs.existsSync(path.join(SHOTS_DIR, '01-desktop-light.png'))).toBe(true);
  expect(fs.existsSync(path.join(SHOTS_DIR, '02-desktop-dark.png'))).toBe(true);
  expect(fs.existsSync(path.join(SHOTS_DIR, '03-tablet-1024.png'))).toBe(true);
  expect(fs.existsSync(path.join(SHOTS_DIR, '04-mobile-390.png'))).toBe(true);
});
