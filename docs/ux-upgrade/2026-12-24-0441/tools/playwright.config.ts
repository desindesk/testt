import base from '../../../../playwright.config';

/** The evidence tours: `npx playwright test -c docs/ux-upgrade/2026-12-24-0441/tools/playwright.config.ts` from the repository root. */
export default { ...base, testDir: '.', testMatch: /tour\.ts$/, timeout: 420_000, webServer: { ...(base.webServer as object), cwd: process.cwd() } };
