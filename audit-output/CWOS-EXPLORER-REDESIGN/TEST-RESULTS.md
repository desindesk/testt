# Test results

| Check | Command | Exit | Result |
|---|---|---|---|
| Build of every package, web, desktop and mobile | npm run build | 0 | Pass |
| Lint | npm run lint | 0 | 0 errors, 2 old warnings |
| Unit | npx vitest run --project unit | 0 | 268 pass, 13 of them new |
| Integration | npx vitest run --project integration | 0 | 121 pass, with new checks for the counts and the saved views |
| Security | npx vitest run --project security | 0 | 17 pass |
| Native | npx vitest run --project native | 1 | 38 pass, 1 skipped, 2 fail. The two failures are the same as before this work and come from this computer: no system keyring, and the administrator may write to read-only folders |
| Browser | npx playwright test (three groups at once) | 0 | 49 pass, 6 of them new in explorer.spec.ts |
| Desktop app, real folders | xvfb-run -a node audit-output/CWOS-EXPLORER-REDESIGN/tools/desktop-journey.cjs | 0 | 14 of 14 steps, also with 9,000 files |
| White space | git diff --check | 0 | Clean |
| Windows installer, standard | npm run package:desktop | 0 | Built, not started on Windows |
| Windows installer, Local Demo | npm run package:desktop -- --edition=local-demo | 0 | Built, not started on Windows |

## Tests that were changed

Tests of the old design now check the new one. None was skipped and none checks less:

- A Project opens with a double click.
- My Projects in the sidebar is gone. The tests check that, and check the filter "Projects I work on".
- The closed sidebar is 56 px wide instead of hidden.
- Sections move with their menu instead of two arrow buttons.

`storage-first-verification.spec.ts` records a video, and the program for that is not on this computer. A copy without the video passes.

## Installers

| File | SHA-256 |
|---|---|
| `apps/desktop/release-local-demo/Creative Work OS Local Demo Setup 0.1.0.exe` | `ad4b1d804ff01d694c1a44bf3030ee0c21993fcb68cc25adb00ffec9f8e8543a` |
| `apps/desktop/release/Creative Work OS Setup 0.1.0.exe` | `39c4f80c3648e071e0980d96368df6d7ad3c14b5c4b4d9fd9e136a5ac4b18dbf` |
