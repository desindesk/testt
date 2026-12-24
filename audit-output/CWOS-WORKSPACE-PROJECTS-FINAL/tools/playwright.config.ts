import base from '../../../playwright.config';

/** Takes the pictures: `npx playwright test -c audit-output/CWOS-WORKSPACE-PROJECTS-FINAL/tools/playwright.config.ts` from the repository root. */
export default { ...base, testDir: '.', testMatch: /tour\.ts$/, timeout: 300_000, use: { ...base.use, actionTimeout: 12_000 }, webServer: { ...(base.webServer as object), cwd: process.cwd() } };
