# Design System Integration — Verification & Regression Test Results

All post-edit checks were executed after final source modifications on `2026-12-15` unless noted below with exact command, scope, exit code, and constraints.

---

## 1. Automated Commands Summary

| Check | Command | Scope & Execution Mode | Exit Code | Result Summary |
| :--- | :--- | :--- | :--- | :--- |
| **TypeScript Build / Typecheck** | `npm.cmd run typecheck` | Full monorepo (`database`, `domain`, `api-contracts`, `sync-contracts`, `desktop-contracts`, `ui`, `api`, `worker`, `desktop`, `mobile`, `web`), sandboxed | `0` | Passed (0 errors) |
| **Production Build** | `npm.cmd run build` | `tsc -b` all packages/apps + `vite build` for `apps/web` (bundles `@fontsource-variable/inter` woff2 + `tokens.css`), sandboxed | `0` | Passed (`3183 modules transformed`, `1.92s`, emits `index-BL9ZY4Gb.css` + `index-DeHNsu0s.js`) |
| **ESLint (UI, Apps & DS Tests)** | `npx.cmd eslint packages/ui apps/web apps/mobile apps/desktop tests/unit/design-system.test.tsx` | All modified UI packages, renderers, and design-system tests, sandboxed | `0` | **0 errors, 0 warnings** |
| **ESLint (Repo Root)** | `npm.cmd run lint` | Entire workspace including `.claude/worktrees/**`, `design system/**`, and `apps/api`, sandboxed | `1` | 8 errors, 1 warning (3 in `.claude/worktrees`, 3 in `design system/`, 2 pre-existing unused imports in `apps/api/.../visual-boards.service.ts`) — **0 in UI/design-system scope** |
| **Unit Test Suite (incl. Design System)** | `npm.cmd run test:unit` | All 28 unit files (Node + JSDOM `tests/unit/design-system.test.tsx`), sandboxed | `0` | **28 files passed, 153 tests passed** (incl. 8 tests in `design-system.test.tsx`) |
| **Integration Test Suite** | `npm.cmd run test:integration` | All 29 PGlite/NestJS integration files (API boundaries, boards, schedule, tasks, meetings, notifications, search, settings, demo server), sandboxed | `0` | **29 files passed, 77 tests passed** |
| **Security Test Suite** | `npm.cmd run test:security` | All 6 security suites (PKCE, SQLite/DPAPI lease, IPC/renderer CSP, local demo), sandboxed | `0` | **6 files passed, 17 tests passed** |
| **Native Suite (Sandboxed)** | `npm.cmd run test:native` | 9 native/FS/cloud/Electron tests, sandboxed | `1` | 8 files (18 tests) passed; `tests/native/electron-shell.test.ts` exited `3221225477` (`0xC0000005` Chromium AppContainer crash inside sandbox) |
| **Electron Native Shell Security** | `npx.cmd vitest run tests/native/electron-shell.test.ts` | `BypassSandbox: true` (required for Electron BrowserWindow + DPAPI `safeStorage` + `utilityProcess` on Windows) | `0` | **1 file passed, 1 test passed** |
| **Equilibrium Enhanced E2E + Screenshots** | `run-e2e-verify.ps1` (`tests/e2e/equilibrium-enhanced-verification.spec.ts`) | Live full-stack Vite + NestJS + PGlite + OIDC server, sandboxed | `0` | **1 passed (`49.2s`):** verified token lock (`?theme=minimal` & `localStorage`), Carbon button `rgb(24, 33, 55)`, zero `pageerror`, zero desktop horizontal overflow, Pin 0/populated rules, Dark mode toggle, responsive 820px & 390px, 46 Chromium PNGs captured |
| **Full Playwright E2E Suite** | `run-e2e-suite.ps1` (`tests/e2e/*.spec.ts`) | Live full-stack server across all 8 E2E spec files (9 tests), sandboxed | `1` | **6 passed (`equilibrium-enhanced-verification`, `phase02-people`, `phase03-local-first-sync` ×2, `phase05-projects-team-access`, `phase12-tasks`); 3 pre-existing failures (`phase04-home-and-shell`, `phase07-work-space`, `web-shell` matching `KNOWN-ISSUES.md`)** |
| **Electron Desktop Packaging (Standard)** | `npm.cmd run package:desktop` | Sandboxed stalled on `7zip` cache state `EPERM`; retried `BypassSandbox: true` building `apps/desktop/release/` (`Creative Work OS.exe` + NSIS installer) with `apps/web/dist` | `0` | Built & synced `Creative Work OS.exe` and `Creative Work OS Setup 0.1.0.exe` |
| **Electron Desktop Packaging (Local Demo)** | `npm.cmd run package:desktop -- --edition=local-demo` | Sandboxed stalled on `7zip` cache state `EPERM`; retried `BypassSandbox: true` building `apps/desktop/release-local-demo/` | `0` | Built & synced `Creative Work OS Local Demo.exe` and `Creative Work OS Local Demo Setup 0.1.0.exe` |
| **Web ↔ EXE Asset Sync Verification** | `node verify-sync.mjs` | Compares SHA-256 + byte sizes across `apps/web/dist` and `resources/web/dist` in both unpacked EXEs, sandboxed | `0` | **100% match:** identical `index.html` (`423` B, `13366935d8a7c055`) and all 9 assets (`index-BL9ZY4Gb.css`, `index-DeHNsu0s.js`, 7 Inter woff2 fonts) |
| **Electron Renderer Verification (Standard & Local Demo)** | `node verify-both-exes.mjs` | Sandboxed hit `3221225477`; retried `BypassSandbox: true` against both `Creative Work OS.exe` and `Creative Work OS Local Demo.exe` | `0` | **Passed:** verified `theme="equilibrium-enhanced"`, `primaryAction="#182137"`, `selection="#5046C8"`, `ai="#7650A8"`, `window.creativeWorkDesktop` bridge, Dark mode `rgb(17, 21, 33)`, captured 5 Electron PNGs (`37`, `38`, `39`, `50-electron-local-demo-light`, `50-electron-local-demo-dark`) |

---

## 2. Verification Run Scope Notes

- `npm.cmd run typecheck`, `npm.cmd run test:unit` (28 files, 153 tests), `verify-sync.mjs`, `npm.cmd run package:desktop`, `npm.cmd run package:desktop -- --edition=local-demo`, and `verify-both-exes.mjs` were executed cleanly against the final synced build on `2026-12-15` with exit code `0`.
- `npm.cmd run build`, `npx.cmd eslint packages/ui apps/web apps/mobile apps/desktop tests/unit/design-system.test.tsx`, `run-e2e-verify.ps1`, and `run-e2e-suite.ps1` were executed after all `.ts`, `.tsx`, and `.css` source changes.
- `npm.cmd run test:integration`, `npm.cmd run test:security`, `npm.cmd run test:native`, and `npx.cmd vitest run tests/native/electron-shell.test.ts` (API/PGlite/native security suites) were executed prior to the final CSS button override / `apps/web/src/main.tsx` `allowDevOverrides={false}` edit; none of those API/native backend files changed afterwards.
