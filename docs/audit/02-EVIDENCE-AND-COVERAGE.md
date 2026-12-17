# 02 — Evidence, coverage, Windows build and gates

Environment: Windows 11 Pro 10.0.26300, Node 26.13.1, npm 11.20.0, Electron 45.6.1, electron-builder 26.18.0, Playwright 1.65 (Chromium headless shell). Databases are in-memory PGlite (integration tests and the `tests/e2e/full-stack-server.ts` harness, which also provides a stub OIDC provider). PostgreSQL 17, a live Auth0 tenant, Stripe, email, calendar, NAS and cloud providers were **not available**.

## 1. Commands and results

| Command | Result |
| --- | --- |
| `npm run lint` | exit 0 (start and final) |
| `npm run typecheck` | exit 0 (start and final) |
| `npm run build` | exit 0 (4 runs). Vite warns about a single 895 kB chunk |
| `npx vitest run --project unit` | 129/129 pass (start and final) |
| `npx vitest run --project integration` | start **68/70** (2 stale fixtures, AUD-11) → final **71/71** (+1 new Dashboard regression) |
| `npx vitest run --project security` | start 11/11 → final **13/13** (+2 new) |
| `npx vitest run --project native` | 19/19, including `electron-shell.test.ts` booting a real BrowserWindow (previously recorded as crashing in a sandbox) |
| `npx playwright test` (8 specs) | start **5/8** (phase02 hung on a missing test id; phase07 and web-shell failed on Dashboard defects) → final full run **7/8**. The one failure, `web-shell`, passed 3/3 in isolation (once mid-session, twice after the final run). It is a timing flake: the test navigates right after clicking Sign out. |
| `npm run package:desktop` | exit 0 (final build at 15:57) |
| NSIS silent install `/S /D=<scratch>` | exit 0, 14 s |
| Installed EXE smoke (Playwright `_electron`) | PASS |
| Silent uninstall `/S /currentuser` | exit 0; files, registry entry and shortcuts removed; `%APPDATA%\Creative Work OS` kept by design |

New and changed regression tests: `tests/integration/phase17-project-dashboard-api.test.ts` (Work Space counting), `tests/security/desktop-auth-pkce.test.ts` (§6b sign-up consent, §6c loopback callback), `tests/security/ipc-and-renderer-security.test.ts` (packaged env overrides; proxy allowlist coverage). Each new assertion was run against the pre-fix code and failed there.

## 2. Screen and interaction coverage

The web app uses state-based routing (no URL router). Inventory from `apps/web/src/App.tsx`: **12 pre-home stages** (entry, verification_required, forgot_password, reset_password, identity_collision, invitation, no_active_org, org_pending_deletion_blocked/recovery, deep_link_unavailable, loading, workspace), **11 workspace views** (home, my_work, projects_browser, project, library, people, contacts, org_settings, profile, notifications, help), and Project destinations (Work Space, Overview, Tasks, Schedule, Meetings, Library, Team, Contacts, plus Dashboard).

**Exercised by hand in the browser (27 screens):** Sign in, Create Organisation, Home, Projects (Active), New Project dialog, Project Work Space, Overview, Project Tasks, Project Schedule, Project Meetings, Project Library, Project Dashboard, My Work (My Projects, Boards, Tasks, Schedule, Meetings, Pinned), People, Contacts, Organisation Settings (General, Connections, Subscription & Billing, Organisation Management), Profile (Account & Security, tabs), Notifications panel, and the Ask/Search result conversation. All rendered with honest empty states and no console errors except expected pre-auth 401s.

**Covered by Playwright specs (8):** Pre-Home auth, invitations, deep links, restricted mode and offline (web-shell); People and governance (phase02); local-first offline (phase03 ×2, including 390×844); Home and shell across viewports (phase04); Projects, hierarchy and access (phase05); Work Space, Stage, Progress, Pins, Dashboard drill-down (phase07); Tasks (phase12).

**Packaged Windows app (9 journey steps, all PASS):** sign out → sign-up screen → Google sign-up via desktop PKCE (system-browser hand-off simulated by capturing `shell.openExternal`) → Create Organisation → New Project opens Work Space → create Task → Dashboard → Pinned and Billing via desktop proxy → relaunch keeps session, Project and Task.

**Not exercised in a UI by this audit:** Archive, Trash and Restore; Meeting workspace (Agenda, Minutes, invitations); Reminders; Board detail and placements; Contacts CRUD and merge; Library and Work Space operations with real files through the UI (native tests cover the broker with real temp files); Export download; Help & Guides; dark theme; a full keyboard-only sweep; real NAS and cloud sources; Stripe checkout. Do not read 27 screens as full coverage: interactions were sampled per screen, not exhaustively counted, so no interaction pass rate is claimed.

Dead or broken controls found: four desktop-only breaks (AUD-01..04), one inert control ("Hide chart", AUD-07), one hidden test hook (AUD-12). No web route was unreachable in the sampled screens.

## 3. Packaged runtime facts (installed EXE)

From `evidence/packaged-app/installed-smoke.json`:

- `app.isPackaged = true`, version 0.1.0, name "Creative Work OS"; window 1280×820; first paint ≈ 3.2 s (unpacked 2.9–3.3 s).
- Renderer is served from a per-launch loopback origin; preload bridge `window.creativeWorkDesktop` exposes 41 typed methods; `window.require` and `window.process` are undefined.
- Runtime webPreferences: `nodeIntegration false`, `contextIsolation true`, `sandbox true`, `webSecurity true`.
- `location.href = 'https://example.com/'` from the renderer was blocked.
- `%APPDATA%\Creative Work OS\local-store` is created (encrypted SQLite through `node:sqlite` plus DPAPI `safeStorage`).

## 4. Windows artefacts (final build)

| Artefact | Path | Size | SHA-256 |
| --- | --- | --- | --- |
| NSIS installer (x64, per-user, unsigned) | `apps/desktop/release/Creative Work OS Setup 0.1.0.exe` | 121,964,847 B | `6aff6502004743af991afa6d00963ac589479393328784911dec431bb535d0bf` |
| Unpacked app EXE | `apps/desktop/release/win-unpacked/Creative Work OS.exe` | 250,807,296 B | `8058c863273a5feccb54c6046f5b84b7957cec629d7a3a7aeab3982917712533` |
| `app.asar` | `apps/desktop/release/win-unpacked/resources/app.asar` | 1,032,566 B (8 entries) | — |

Built 2026-12-11 15:57 (+05:30) by `npm run build && npm run package:desktop`. Installed size 359.8 MB. **Code signature: none** (no certificate). Icon: Electron default. Updater feed: placeholder. This is a **local QA executable**, not a signed release candidate. The package contains no `.env`, keys, databases or `node_modules`.

### How the product owner runs this build

1. Start a test backend, for example `npx tsx tests/e2e/full-stack-server.ts` (in-memory API plus stub OIDC; it prints the API URL), or a real API.
2. Install: run `apps\desktop\release\Creative Work OS Setup 0.1.0.exe`. Windows SmartScreen will warn because the build is unsigned.
3. Launch with the API address set. In PowerShell: `$env:CWOS_API_BASE_URL='http://127.0.0.1:<port>'; & "<install folder>\Creative Work OS.exe"`, using the folder chosen in the installer (this audit installed with `/D=` into a scratch folder, so the default folder was not observed). Without the variable the app expects `http://127.0.0.1:3001`.
4. With the stub OIDC, "Sign up with Google" completes in the browser automatically. A live Auth0 tenant needs real configuration.

## 5. Engineering gate register (Tech §§29, 32, 38–40)

| Gate | Status after this audit | Evidence or remaining requirement |
| --- | --- | --- |
| T-DESK-01 | **PARTIAL** | Packaged and installed EXE launched and journey-tested on Windows x64 (this machine); `electron-shell` native test passes. Remaining: signing, icon, updater, macOS, clean VM, upgrade with pending edits |
| AUTH-01 | OPEN | Desktop and web PKCE verified against the stub OIDC only; live Auth0 collision and linking not tested; AUD-23/24 decisions |
| SEC-OFF-01 | PARTIAL | Lease, quarantine and SQLite security tests pass; clock rollback and account switch on real devices not run |
| SYNC-01 | PARTIAL | Desktop local save → sync → server accepted observed in the packaged app; no PostgreSQL 17 multi-device concurrency run |
| FILE-NAS-01 | OPEN | No NAS available |
| MOBILE-01 | OPEN | No mobile build |
| AI-DATA-01 | OPEN | No provider |
| CAL-RSVP-01 | OPEN | No calendar accounts |
| BILL-01 / PROD-BILL-50 | OPEN | Billing status endpoint reachable (200); no Stripe sandbox |
| OPS-01 | OPEN | No PITR drill |
| REC-01 | OPEN | Policy decision outstanding |
| SEARCH-01 | DEFERRED | Plus AUD-20 scope gap in lexical search |
| DESK-SVC-01 | CLOSED (no service) | Unchanged |
