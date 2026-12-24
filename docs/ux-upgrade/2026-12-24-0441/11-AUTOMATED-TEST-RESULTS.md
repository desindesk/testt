# Automated test results

| Check | Command | Exit | Result | Note |
|---|---|---|---|---|
| Type check and build | npm run build | 0 | Pass | All packages, web, desktop, mobile |
| Lint | npm run lint | 0 | Pass | 2 old warnings, no error |
| Unit tests | npm run test:unit | 0 | 255 pass |  |
| Integration tests | npm run test:integration | 0 | 121 pass | Real server code with PGlite |
| Security tests | npm run test:security | 0 | 17 pass |  |
| Native tests | npm run test:native | 1 | 37 pass, 2 fail, 1 skipped | The two failures come from this container: no system keyring, and the administrator may write to read-only folders |
| Browser tests | npx playwright test | 0 | 43 pass, 1 checked in another way | Run in three groups at once. storage-first-verification passed in a copy without its video, because the video program is not here. adaptive-ui-benchmark ran by itself |
| Desktop journey | xvfb-run -a node docs/ux-upgrade/2026-12-24-0441/tools/desktop-journey.cjs | 0 | 10 of 10 steps | Real Electron on Linux, real folders |
| Accessibility check | npx playwright test -c …/tools/playwright.config.ts access.tour | 0 | 26 pages, three times | Results in evidence/accessibility |
| Windows installer, standard | npm run package:desktop | 0 | Built | Not started on Windows |
| Windows installer, Local Demo | npm run package:desktop -- --edition=local-demo | 0 | Built | Not started on Windows |

Tests that described the old design were changed to the approved new one, for example "New Event" became "New, Event". None was skipped, and none checks less than before. Where a control went away, the test now checks that it is not offered.

New tests: `ux-upgrade.spec.ts`, `ux-addresses-and-search.test.ts`, `ux-shared-components.test.tsx`, and new cases in `phase12-tasks-api.test.ts` and `visual-boards-api.test.ts`.
