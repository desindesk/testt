import { defineConfig } from '@playwright/test';

const e2ePort = Number(process.env.CWOS_E2E_PORT ?? 4173);

export default defineConfig({
  testDir: './tests/e2e',
  workers: 1,
  timeout: 45_000,
  retries: 0,
  use: {
    baseURL: `http://127.0.0.1:${e2ePort}`,
    headless: true,
    // Containers that ship their own Chromium point here instead of downloading the pinned build.
    ...(process.env.CWOS_CHROMIUM_PATH ? { launchOptions: { executablePath: process.env.CWOS_CHROMIUM_PATH } } : {})
  },
  webServer: {
    command: 'npx tsx tests/e2e/full-stack-server.ts',
    url: `http://127.0.0.1:${e2ePort}`,
    reuseExistingServer: false,
    timeout: 45_000
  }
});
