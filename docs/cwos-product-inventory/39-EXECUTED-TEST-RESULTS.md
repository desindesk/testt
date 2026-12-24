# 39 — Executed Test Results (Fresh 2026-12-21 Run)

| Command | Environment | Exit Code | Result | Passed | Failed | Skipped | Notes / Failure Details |
|---|---|---:|---|---:|---:|---:|---|
| `npm.cmd run typecheck` | Windows PowerShell 5.1 / Node v26.13.1 | `0` | **PASS** | All 11 workspaces | 0 | 0 | Zero TypeScript errors across database, 5 packages, 5 apps |
| `npm.cmd run lint` | Windows PowerShell 5.1 / ESLint 9.39.0 | `0` | **PASS** | Entire repo | 0 | 0 | Zero ESLint errors or warnings |
| `npm.cmd run test:unit` | Vitest 5.1.2 (project: unit) | `1` | **FAIL (1/207)** | 41/42 files, 206/207 tests | 1 | 0 | FAIL: tests/unit/design-system.test.tsx:226 — hardcoded rgba(0, 0, 0, 0.1) in packages/ui/src/tokens/tokens.css (.cw-layout08-backdrop) |
| `npm.cmd run test:integration` | Vitest 5.1.2 (project: integration, PGlite 17) | `0` | **PASS** | 32/32 files, 93/93 tests | 0 | 0 | All 32 integration suites passed in 67.44s |
| `npm.cmd run test:security` | Vitest 5.1.2 (project: security) | `0` | **PASS** | 6/6 files, 17/17 tests | 0 | 0 | All 6 security suites passed in 16.39s |
| `npm.cmd run test:native` | Vitest 5.1.2 (project: native) | `1` | **FAIL (1/25)** | 11/12 files, 24/25 tests | 1 | 0 | FAIL: tests/native/electron-shell.test.ts — Electron exit 3221225477 (0xC0000005) inside Windows AppContainer sandbox |
