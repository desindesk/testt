# Test results

| Check | Command | Exit | Result |
|---|---|---|---|
| Types and build | npm run build | 0 | No errors |
| Lint | npx eslint . | 0 | 0 errors, 2 older warnings in evidence tools |
| Whitespace | git diff --check | 0 | Clean |
| Unit | npm run test:unit | 0 | 283 pass |
| Server and database | npm run test:integration | 0 | 126 pass (in-memory PostgreSQL) |
| Security | npm run test:security | 0 | 17 pass |
| Native | npm run test:native | 1 | 43 pass, 1 skipped, 2 fail. Both failed before this work: this computer has no system keyring, and the administrator account ignores read-only folders |
| Browser | npx playwright test, in three parts | 0 | 51 pass, 1 skipped (the benchmark, which runs only on request). After two last visual changes the 8 Explorer tests ran again and pass |
| Storage pictures | storage-first-verification.spec.ts | 0 | Passes in a copy without video. The program for video is not on this computer |
| Desktop app | xvfb-run -a node audit-output/CWOS-WORKSPACE-PROJECTS-FINAL/tools/desktop-journey.cjs | 0 | 25 of 25 steps in Electron on Linux with real folders, with 700 and with 9,000 files |
| Pictures and sizes | npx playwright test -c audit-output/CWOS-WORKSPACE-PROJECTS-FINAL/tools/playwright.config.ts pages.tour | 0 | 3 of 3. No page is wider than its window in 42 checks |
| Windows installers | npm run package:desktop, and with -- --edition=local-demo | 0 | Both built. Not signed, never started on Windows |

## New tests

- `tests/unit/workspace-and-projects.test.tsx`: 15 tests. Menus, tools, fields, tabs, Add to Projects, saved views.
- `tests/integration/workspace-files-api.test.ts`: 5 tests. Privacy, permissions, one entry only, Pin.
- `tests/native/workspace-files-fs.test.ts`: 5 tests on real folders. Nothing copied, access taken away, whole drive refused.
- `tests/e2e/explorer.spec.ts`: two new journeys, Workspace and Overview.

## Tests that were changed

Tests of the old design now check the new one:

- New names, fixed tabs, one click opens a Project, sort and filters under View.
- Tasks and Boards can be pinned now, so two checks expect "no access" instead of "wrong kind", and a kind that is still not possible is checked beside them.
- The tests for arranging tabs, for sorting by size and type and for the number of files in a folder are gone with those functions.

## Installers

| File | SHA-256 |
|---|---|
| `apps/desktop/release-local-demo/Creative Work OS Local Demo Setup 0.1.0.exe` | `0ba9a1b8221f541d6c3eb77bf20f7d81698c975da719195a712f526fde194888` |
| `apps/desktop/release/Creative Work OS Setup 0.1.0.exe` | `91845e3df098323278faa095641f0d00034d0265af2d4f6b940017b4fc39c087` |
