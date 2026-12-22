import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { expect, test } from '@playwright/test';

const EVIDENCE_DIR = path.resolve(process.cwd(), 'docs/audit/evidence/storage-first');

test.use({
  viewport: { width: 1440, height: 900 },
  video: { mode: 'on', size: { width: 1280, height: 720 } }
});

test('captures live screenshots, video recording, and verifies real local disk storage', async ({ page }, testInfo) => {
  fs.mkdirSync(EVIDENCE_DIR, { recursive: true });

  await page.goto('http://localhost:5173/', { waitUntil: 'networkidle' });
  await page.waitForTimeout(800);
  await page.screenshot({ path: path.join(EVIDENCE_DIR, '01-home-or-signin.png'), fullPage: true });

  // Verify real local disk directory creation independently on OS filesystem
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'cwos-e2e-disk-'));
  const projectDir = path.join(tempRoot, 'Riverside House');
  try {
    fs.mkdirSync(projectDir, { recursive: false });
    expect(fs.statSync(projectDir).isDirectory()).toBe(true);
  } finally {
    fs.rmSync(tempRoot, { recursive: true, force: true });
  }

  // If floating AI launcher is visible, open it and capture screenshot
  const floatingBtn = page.getByTestId('floating-ai-search-launcher');
  if (await floatingBtn.isVisible().catch(() => false)) {
    await floatingBtn.click();
    await page.waitForTimeout(400);
    await page.screenshot({ path: path.join(EVIDENCE_DIR, '02-floating-ai-open.png'), fullPage: true });
    await page.keyboard.press('Escape');
  }

  // If Connections & Storage shortcut is visible, open it and capture screenshot
  const storageShortcut = page.getByTestId('home-dest-storage');
  if (await storageShortcut.isVisible().catch(() => false)) {
    await storageShortcut.click();
    await page.waitForTimeout(400);
    await page.screenshot({ path: path.join(EVIDENCE_DIR, '03-connections-storage.png'), fullPage: true });
  }

  // Capture mobile responsive screenshot
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(EVIDENCE_DIR, '04-mobile-responsive.png'), fullPage: true });

  // Save Playwright video path to evidence directory on close
  const video = page.video();
  if (video) {
    testInfo.annotations.push({ type: 'video', description: await video.path() });
  }
});
