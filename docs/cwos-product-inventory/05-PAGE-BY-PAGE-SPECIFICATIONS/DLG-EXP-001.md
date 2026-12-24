# DLG-EXP-001 — Data Export Dialog

## 1. Page Identity
- **Page ID:** `DLG-EXP-001`
- **Page Name:** Data Export Dialog
- **Parent Module:** `MOD-V`
- **Page Type:** Dialog
- **Purpose:** Scope review, ZIP export preparation, and download for Personal or Organisation data
- **Intended Users:** Account Owner / Org Owner
- **Supported Platforms:** Win,Web
- **Implementation Status:** `COMPLETE`
- **Specification Status:** `LOCKED`

## 2. Navigation
- **Route / State Identifier:** `modal=data_export`
- **Entry Points:** Global shell navigation, sidebar, deep links, or parent workflow triggers (`apps/web/src/App.tsx`).
- **Back & Refresh Behaviour:** State-driven shell navigation with URL deep-link restoration on refresh and Electron Back/Forward shortcut support.

## 3. UI Structure & Interactive Controls
- **Primary Component Files:** `MvpSettingsAndExportPanels.tsx`
- **Discovered Interactive Controls in Primary Components:** 21 controls (see `06-UI-CONTROL-INVENTORY.csv` for full per-control register).
- **Sample Controls:** `CTRL-0519` (Button: Button@91), `CTRL-0520` (Button: Button@104), `CTRL-0521` (Button: Button@237), `CTRL-0522` (Button: Button@270), `CTRL-0523` (Button: Close), `CTRL-0524` (Button: setPrepared(true)}> Prepare Export), `CTRL-0525` (Button: Button@401), `CTRL-0526` (Button: setSecurityNotice('Password change ), `CTRL-0527` (Button: setSecurityNotice('Deliberate Googl), `CTRL-0528` (Button: setSecurityNotice('Deliberate Micro), `CTRL-0529` (Button: Export My Data), `CTRL-0530` (Button: Leave)

## 4. Data, Permissions & UI States
- **Authorisation:** Enforced at API (`AuthContextGuard` + `PolicyService`) and Electron main-process IPC (`LocalSqliteStore.resolveEffectiveProjectAccess`) boundaries; UI visibility never substitutes for server/main-process checks.
- **UI States Covered:** Loading (`ListStatus`/`LoadingRows`), Empty (`EmptyState`), Populated, Error (`SemanticBanner`), Offline (header badge + IndexedDB/SQLite queue), Restricted (read-only banner on expired trial/subscription), Permission Denied (fail-closed).
- **Persistence & Sync:** Native records persist centrally in PostgreSQL and locally in encrypted Desktop SQLite / Web IndexedDB via the 8-step Sync Engine; physical files remain in customer-controlled storage.

## 5. Technical Implementation & Evidence
- **Component Files:** `MvpSettingsAndExportPanels.tsx`
- **Related API Endpoints:** 44 matched endpoints (see `13-API-REGISTER.csv`).
- **Design System:** Official Ant Design `6.7.4` (`ConfigProvider` + `colorFoundation.ts`), supporting Light, Dark, and System modes.
- **Verification Evidence:** See `39-EXECUTED-TEST-RESULTS.md` and `40-SCREENSHOT-REGISTER.csv`.
