# Known issues

## Repository intake · 2026-12-09

- **Phase summary is stale.** The root README and package description identify Phases 00–02. The working tree contains later migrations and phase-labelled tests through Phase 07. Use [build status](BUILD-STATUS.md) for the inspected baseline and verify each assigned feature against its specification.
- **Current working-tree acceptance is unresolved.** The local Playwright last-run summary reports a pass but omits the revision, command and selected tests. Fresh evidence is needed for the next assigned scope, including production-path checks where applicable.
- **External and platform gates require separate evidence.** Consult the [decision and gate register](docs/decisions/decision-and-gate-register.md) for the assigned scope. This intake did not exercise a live Auth0 tenant, PostgreSQL 17 or the Windows/macOS Electron matrix.

## Phase 08 · 2026-12-10

- **Electron binary not installed locally.** `npm ci` skipped Electron's postinstall binary download, so existing Vitest suites that import `apps/desktop/main/index.ts` (which imports `electron`) fail at import time (`Error: Electron failed to install correctly`). `tests/native/phase08-note-attachments-fs.test.ts` imports the broker/registry modules directly and passes (1/1).
- **Pre-existing E2E tests referencing Phase 03 Overview placeholder.** `tests/e2e/phase03-local-first-sync.spec.ts`, `phase04-home-and-shell.spec.ts`, `phase07-work-space.spec.ts`, and `web-shell.spec.ts` reference the old temporary `save-local-note-btn` / `persisted-local-drafts` selectors in Overview and were not run in Playwright here; they should be updated to the Phase 08 `+ New Note` / autosave Overview UI when running the Playwright suite.
- **Phase 09 Project Documents boundary.** Completed in Phase 09 (full browser within Overview, personal Sort preferences, read-only Details, Manage Sources, Search integration, and Section 30 production permission verification). Remaining verification gaps: Playwright E2E browser execution and live external cloud provider (Google Drive / OneDrive / Dropbox) OAuth tests.

## Phase 12 · 2026-12-10

- **Five older Playwright tests fail at retired controls.** Both `phase03-local-first-sync` tests, `phase04-home-and-shell`, `phase07-work-space` and `web-shell` stop at the Phase 03 `Note Title` / `save-local-note-btn` selectors replaced in Phase 08. Everything after those lines is currently unchecked in the browser.
- **Tasks were not exercised in a running Electron window.** The encrypted store, IPC schema and sync outcomes are tested directly; the renderer flow was tested in Chromium with IndexedDB.
- **PostgreSQL 17 was not available locally.** Integration tests run on PGlite, which is single-connection, so row locking under genuinely concurrent connections is unproven.
- **Installed mobile Tasks are not built.** The mobile adapter only received the corrected Priority values.
- **A shared standalone Task has no editor after its creator leaves.** Assignees keep it and can progress it, as specified, but nobody can reassign or edit it. The specifications name no successor.
