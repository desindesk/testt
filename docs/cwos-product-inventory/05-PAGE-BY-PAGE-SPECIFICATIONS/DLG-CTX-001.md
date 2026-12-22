# DLG-CTX-001 — Shared Context Menu Overlay

## 1. Page Identity
- **Page ID:** `DLG-CTX-001`
- **Page Name:** Shared Context Menu Overlay
- **Parent Module:** `MOD-B`
- **Page Type:** Context Menu
- **Purpose:** Right-click and keyboard context menus across Work Space, Boards, Pin sidebar, Library, and Tasks
- **Intended Users:** Contextual
- **Supported Platforms:** Win,Web
- **Implementation Status:** `COMPLETE`
- **Specification Status:** `LOCKED`

## 2. Navigation
- **Route / State Identifier:** `menu=context`
- **Entry Points:** Global shell navigation, sidebar, deep links, or parent workflow triggers (`apps/web/src/App.tsx`).
- **Back & Refresh Behaviour:** State-driven shell navigation with URL deep-link restoration on refresh and Electron Back/Forward shortcut support.

## 3. UI Structure & Interactive Controls
- **Primary Component Files:** `Overlays.tsx`
- **Discovered Interactive Controls in Primary Components:** 4 controls (see `06-UI-CONTROL-INVENTORY.csv` for full per-control register).
- **Sample Controls:** `CTRL-0263` (Button: setOpen((prev) => !prev)} >), `CTRL-0264` (Input: Input@407), `CTRL-0265` (Button: Cancel), `CTRL-0266` (Button: Button@418)

## 4. Data, Permissions & UI States
- **Authorisation:** Enforced at API (`AuthContextGuard` + `PolicyService`) and Electron main-process IPC (`LocalSqliteStore.resolveEffectiveProjectAccess`) boundaries; UI visibility never substitutes for server/main-process checks.
- **UI States Covered:** Loading (`ListStatus`/`LoadingRows`), Empty (`EmptyState`), Populated, Error (`SemanticBanner`), Offline (header badge + IndexedDB/SQLite queue), Restricted (read-only banner on expired trial/subscription), Permission Denied (fail-closed).
- **Persistence & Sync:** Native records persist centrally in PostgreSQL and locally in encrypted Desktop SQLite / Web IndexedDB via the 8-step Sync Engine; physical files remain in customer-controlled storage.

## 5. Technical Implementation & Evidence
- **Component Files:** `Overlays.tsx`
- **Related API Endpoints:** 53 matched endpoints (see `13-API-REGISTER.csv`).
- **Design System:** Official Ant Design `6.7.4` (`ConfigProvider` + `colorFoundation.ts`), supporting Light, Dark, and System modes.
- **Verification Evidence:** See `39-EXECUTED-TEST-RESULTS.md` and `40-SCREENSHOT-REGISTER.csv`.
