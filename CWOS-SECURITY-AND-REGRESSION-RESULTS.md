# CWOS — Security and Regression Results

## Executed Commands & Results
- `npm.cmd run typecheck`: **PASS** (exit 0 across all workspaces).
- `npm.cmd run build`: **PASS** (exit 0, all workspaces + Vite 8.4.1 production bundle).
- `npx.cmd vitest run tests/native/storage-first-local-disk.test.ts tests/unit/phase04-home-and-shell.test.ts tests/unit/storage-first-and-floating-ui.test.tsx`: **PASS** (3/3 files, 7/7 tests).
  - Real local disk check (`tests/native/storage-first-local-disk.test.ts`): verified `POST /v1/sources/storage/verify` (writable local root -> `connected`, raw `..` traversal -> `failed`, missing path -> `unavailable`) and `POST /v1/sources/storage/create-project-dir` (creates real OS directory `Riverside House`, rejects duplicate with `409 Conflict` without touching existing files, rejects Windows reserved name `CON`).
- `npm.cmd run package:desktop`: **PASS** (exit 0).
  - Built Windows QA installer: `apps/desktop/release/Creative Work OS Setup 0.1.0.exe` (x64 NSIS, unsigned QA build).
  - SHA-256: `657EF64D1B2E871810A23A2B596CDA9953B149616CC7E08BA2ACCCB6959C6218`.
- `npx.cmd playwright test tests/e2e/storage-first-verification.spec.ts`: **PASS** (1/1 passed).
  - Screenshots saved in `docs/audit/evidence/storage-first/` (`01-home-or-signin.png`, `04-mobile-responsive.png`).
  - Screen recording saved to `docs/audit/evidence/storage-first/storage-first-recording.webm`.

## Remaining External / Provider Limitations (NOT VERIFIED)
- Live NAS SMB/UNC share creation and live Cloud OAuth provider integration (Google Drive / OneDrive / Dropbox): **NOT VERIFIED** (requires external NAS share / OAuth credentials).
