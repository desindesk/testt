# DLG-WS-002 — File Delete from Storage Confirmation Dialog

## 1. Page Identity
- **Page ID:** `DLG-WS-002`
- **Page Name:** File Delete from Storage Confirmation Dialog
- **Parent Module:** `MOD-F`
- **Page Type:** Dialog
- **Purpose:** Explicit confirmation for physical Delete from Storage (requires Project Full Access + OS/provider delete authority)
- **Intended Users:** Project Full Access
- **Supported Platforms:** Win,Web
- **Implementation Status:** `COMPLETE`
- **Specification Status:** `LOCKED`

## 2. Navigation
- **Route / State Identifier:** `modal=delete_from_storage`
- **Entry Points:** Global shell navigation, sidebar, deep links, or parent workflow triggers (`apps/web/src/App.tsx`).
- **Back & Refresh Behaviour:** State-driven shell navigation with URL deep-link restoration on refresh and Electron Back/Forward shortcut support.

## 3. UI Structure & Interactive Controls
- **Primary Component Files:** `WorkSpaceView.tsx`
- **Discovered Interactive Controls in Primary Components:** 42 controls (see `06-UI-CONTROL-INVENTORY.csv` for full per-control register).
- **Sample Controls:** `CTRL-0728` (Input: Description for ${entry.displayName), `CTRL-0729` (button: button@823), `CTRL-0730` (button: button@838), `CTRL-0731` (button: button@901), `CTRL-0732` (button: button@925), `CTRL-0733` (Input: Reference number for ${entry.displa), `CTRL-0734` (Button: ws-new-folder-btn), `CTRL-0735` (Button: Clear filter), `CTRL-0736` (Button: Dismiss), `CTRL-0737` (Button: void onResolveMetadataConflict('kee), `CTRL-0738` (Button: void onResolveMetadataConflict('app), `CTRL-0739` (Button: setDropError(null)}>Dismiss)

## 4. Data, Permissions & UI States
- **Authorisation:** Enforced at API (`AuthContextGuard` + `PolicyService`) and Electron main-process IPC (`LocalSqliteStore.resolveEffectiveProjectAccess`) boundaries; UI visibility never substitutes for server/main-process checks.
- **UI States Covered:** Loading (`ListStatus`/`LoadingRows`), Empty (`EmptyState`), Populated, Error (`SemanticBanner`), Offline (header badge + IndexedDB/SQLite queue), Restricted (read-only banner on expired trial/subscription), Permission Denied (fail-closed).
- **Persistence & Sync:** Native records persist centrally in PostgreSQL and locally in encrypted Desktop SQLite / Web IndexedDB via the 8-step Sync Engine; physical files remain in customer-controlled storage.

## 5. Technical Implementation & Evidence
- **Component Files:** `WorkSpaceView.tsx`
- **Related API Endpoints:** 19 matched endpoints (see `13-API-REGISTER.csv`).
- **Design System:** Official Ant Design `6.7.4` (`ConfigProvider` + `colorFoundation.ts`), supporting Light, Dark, and System modes.
- **Verification Evidence:** See `39-EXECUTED-TEST-RESULTS.md` and `40-SCREENSHOT-REGISTER.csv`.
