# Test results

| Check | Command | Exit | Result |
|---|---|---|---|
| Types and build | npm run build | 0 | No errors |
| Lint | npx eslint . | 0 | 0 errors, 2 older warnings in evidence tools |
| Whitespace | git diff --check | 0 | Clean |
| Unit | npm run test:unit | 0 | 299 pass |
| Server and database | npm run test:integration | 0 | 138 pass (in-memory PostgreSQL). CI runs them on PostgreSQL 17 too |
| Security | npm run test:security | 0 | 17 pass |
| Native | npm run test:native | 1 | 49 pass, 1 skipped, 2 fail on this Linux computer: no system keyring, and the administrator account ignores read-only folders. On Windows in CI all pass |
| Browser | npx playwright test, in three parts | 0 | See the CI run of the pull request for the whole suite. New: learn-more, offline-reading |
| Storage pictures | storage-first-verification.spec.ts | 0 | Passes in a copy without video. The program for video is not on this computer |
| Desktop app | xvfb-run -a node audit-output/CWOS-WORKSPACE-PROJECTS-FINAL/tools/desktop-journey.cjs | 0 | All 34 steps and no page errors, in Electron on Linux and on Windows in CI, with real folders. Files on a Windows network share are a second run in CI |
| Pictures and sizes | npx playwright test -c audit-output/CWOS-WORKSPACE-PROJECTS-FINAL/tools/playwright.config.ts pages.tour | 0 | 3 of 3. No page is wider than its window in 42 checks |
| Windows installers | npm run package:desktop, and with -- --edition=local-demo | 0 | Both built. Not signed |
| Android test build | npm run android --workspace=apps/mobile (CI) | 0 | Built. Not started on a phone |

## New tests

- `tests/unit/workspace-and-projects.test.tsx`: 16 tests. Menus, tools, fields, tabs, Add to Projects, saved views.
- `tests/integration/workspace-files-api.test.ts`: 5 tests. Privacy, permissions, one entry only, Pin.
- `tests/native/workspace-files-fs.test.ts`: 7 tests on real folders. Nothing copied, access taken away, whole drive refused.
- `tests/integration/project-folder-publication.test.ts`: folder contents in a browser, renames, 2,300 files, and four ways to misuse the request.
- `tests/e2e/explorer.spec.ts`: two new journeys, Workspace and Overview.

## Tests that were changed

Tests of the old design now check the new one:

- New names, fixed tabs, one click opens a Project, sort and filters under View.
- Tasks and Boards can be pinned now, so two checks expect "no access" instead of "wrong kind", and a kind that is still not possible is checked beside them.
- The tests for arranging tabs, for sorting by size and type and for the number of files in a folder are gone with those functions.

## Installers

| File | SHA-256 |
|---|---|
| `apps/desktop/release-local-demo/Creative Work OS Local Demo Setup 0.1.0.exe` | `c0734c54c3fbdbf158fce0f8d9a701ce3b18f9dc2a8cb4dad540a3b3bb0f5a99` |
| `apps/desktop/release/Creative Work OS Setup 0.1.0.exe` | `7ca7633f280ec95f7a84173afba6b566949094559e771692c77de11c08b50733` |
