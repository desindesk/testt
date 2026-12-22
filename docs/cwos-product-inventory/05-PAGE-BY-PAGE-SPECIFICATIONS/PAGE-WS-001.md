# PAGE-WS-001 — Project Work Space

## 1. Page Identity
- **Page ID:** `PAGE-WS-001`
- **Page Name:** Project Work Space
- **Parent Module:** `MOD-F`
- **Page Type:** Full Page
- **Purpose:** Primary Project files workspace backed by real connected physical folders; FlexibleWorkspaceTable with fixed File Name, reorderable Description/Stages/Progress, inline Stages editor, drag-and-drop
- **Intended Users:** Project View/Edit/Full
- **Supported Platforms:** Win,Web,MobWeb
- **Implementation Status:** `COMPLETE`
- **Specification Status:** `APPROVED AMENDMENT`

## 2. Navigation
- **Route / State Identifier:** `project/:id/work_space`
- **Entry Points:** Global shell navigation, sidebar, deep links, or parent workflow triggers (`apps/web/src/App.tsx`).
- **Back & Refresh Behaviour:** State-driven shell navigation with URL deep-link restoration on refresh and Electron Back/Forward shortcut support.

## 3. UI Structure & Interactive Controls
- **Primary Component Files:** `WorkSpaceView.tsx; FlexibleWorkspaceTable.tsx`
- **Discovered Interactive Controls in Primary Components:** 55 controls (see `06-UI-CONTROL-INVENTORY.csv` for full per-control register).
- **Sample Controls:** `CTRL-0454` (Input: Input@138), `CTRL-0455` (Button: Button@149), `CTRL-0456` (Select: Color for ${stage.label}), `CTRL-0457` (Button: Move ${stage.label} up), `CTRL-0458` (Button: Move ${stage.label} down), `CTRL-0459` (Button: Button@208), `CTRL-0460` (Button: Button@220), `CTRL-0461` (Input: New stage name), `CTRL-0462` (Select: New stage color), `CTRL-0463` (Button: Button@251), `CTRL-0464` (Button: ⋮), `CTRL-0465` (Button: Button@314)

## 4. Data, Permissions & UI States
- **Authorisation:** Enforced at API (`AuthContextGuard` + `PolicyService`) and Electron main-process IPC (`LocalSqliteStore.resolveEffectiveProjectAccess`) boundaries; UI visibility never substitutes for server/main-process checks.
- **UI States Covered:** Loading (`ListStatus`/`LoadingRows`), Empty (`EmptyState`), Populated, Error (`SemanticBanner`), Offline (header badge + IndexedDB/SQLite queue), Restricted (read-only banner on expired trial/subscription), Permission Denied (fail-closed).
- **Persistence & Sync:** Native records persist centrally in PostgreSQL and locally in encrypted Desktop SQLite / Web IndexedDB via the 8-step Sync Engine; physical files remain in customer-controlled storage.

## 5. Technical Implementation & Evidence
- **Component Files:** `WorkSpaceView.tsx; FlexibleWorkspaceTable.tsx`
- **Related API Endpoints:** 19 matched endpoints (see `13-API-REGISTER.csv`).
- **Design System:** Official Ant Design `6.7.4` (`ConfigProvider` + `colorFoundation.ts`), supporting Light, Dark, and System modes.
- **Verification Evidence:** See `39-EXECUTED-TEST-RESULTS.md` and `40-SCREENSHOT-REGISTER.csv`.
