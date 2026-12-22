# DLG-SYNC-001 — Sync Conflict & Quarantine Recovery Dialog

## 1. Page Identity
- **Page ID:** `DLG-SYNC-001`
- **Page Name:** Sync Conflict & Quarantine Recovery Dialog
- **Parent Module:** `MOD-V`
- **Page Type:** Dialog
- **Purpose:** Inspect and resolve recoverable sync conflicts (SYNC-02) and retry/discard quarantined offline drafts (REC-01)
- **Intended Users:** Authenticated Account
- **Supported Platforms:** Win,Web
- **Implementation Status:** `COMPLETE`
- **Specification Status:** `LOCKED`

## 2. Navigation
- **Route / State Identifier:** `modal=sync_conflicts`
- **Entry Points:** Global shell navigation, sidebar, deep links, or parent workflow triggers (`apps/web/src/App.tsx`).
- **Back & Refresh Behaviour:** State-driven shell navigation with URL deep-link restoration on refresh and Electron Back/Forward shortcut support.

## 3. UI Structure & Interactive Controls
- **Primary Component Files:** `App.tsx`
- **Discovered Interactive Controls in Primary Components:** 33 controls (see `06-UI-CONTROL-INVENTORY.csv` for full per-control register).
- **Sample Controls:** `CTRL-0997` (Button: setStage('entry')}> Return to Sign ), `CTRL-0998` (Button: void handleSignOut()}> Sign out), `CTRL-0999` (Button: void handleSignOut()}> Sign out), `CTRL-1000` (Button: deeplink-go-home-btn), `CTRL-1001` (Button: void handleRetryQuarantinedItem(q)}), `CTRL-1002` (Button: void handleDiscardQuarantinedItem(q), `CTRL-1003` (Button: setRoute()}> Back to Projects), `CTRL-1004` (Button: setRoute()}> Go to Home), `CTRL-1005` (Tabs: Tabs@6575), `CTRL-1006` (Tabs: Tabs@6742), `CTRL-1007` (Button: setHomeLayout(opt.id)} >), `CTRL-1008` (Button: dev-seed-demo-btn)

## 4. Data, Permissions & UI States
- **Authorisation:** Enforced at API (`AuthContextGuard` + `PolicyService`) and Electron main-process IPC (`LocalSqliteStore.resolveEffectiveProjectAccess`) boundaries; UI visibility never substitutes for server/main-process checks.
- **UI States Covered:** Loading (`ListStatus`/`LoadingRows`), Empty (`EmptyState`), Populated, Error (`SemanticBanner`), Offline (header badge + IndexedDB/SQLite queue), Restricted (read-only banner on expired trial/subscription), Permission Denied (fail-closed).
- **Persistence & Sync:** Native records persist centrally in PostgreSQL and locally in encrypted Desktop SQLite / Web IndexedDB via the 8-step Sync Engine; physical files remain in customer-controlled storage.

## 5. Technical Implementation & Evidence
- **Component Files:** `App.tsx`
- **Related API Endpoints:** 51 matched endpoints (see `13-API-REGISTER.csv`).
- **Design System:** Official Ant Design `6.7.4` (`ConfigProvider` + `colorFoundation.ts`), supporting Light, Dark, and System modes.
- **Verification Evidence:** See `39-EXECUTED-TEST-RESULTS.md` and `40-SCREENSHOT-REGISTER.csv`.
