# DLG-WS-001 — Inline Stages Editor Popover

## 1. Page Identity
- **Page ID:** `DLG-WS-001`
- **Page Name:** Inline Stages Editor Popover
- **Parent Module:** `MOD-F`
- **Page Type:** Popover
- **Purpose:** View, Add (Ant Design colour), Rename, Reorder, Colour change, and in-use-protected Deactivate/Remove Organisation Stages directly from Work Space
- **Intended Users:** Org Stage Config Permission
- **Supported Platforms:** Win,Web
- **Implementation Status:** `COMPLETE`
- **Specification Status:** `APPROVED AMENDMENT`

## 2. Navigation
- **Route / State Identifier:** `popover=inline_stages`
- **Entry Points:** Global shell navigation, sidebar, deep links, or parent workflow triggers (`apps/web/src/App.tsx`).
- **Back & Refresh Behaviour:** State-driven shell navigation with URL deep-link restoration on refresh and Electron Back/Forward shortcut support.

## 3. UI Structure & Interactive Controls
- **Primary Component Files:** `InlineStageEditor.tsx`
- **Discovered Interactive Controls in Primary Components:** 13 controls (see `06-UI-CONTROL-INVENTORY.csv` for full per-control register).
- **Sample Controls:** `CTRL-0467` (Button: }>Try again), `CTRL-0468` (Button: move(index, -1)}>), `CTRL-0469` (Button: move(index, 1)}>), `CTRL-0470` (Button: ); }}>), `CTRL-0471` (Button: Button@171), `CTRL-0472` (Input: New Stage name), `CTRL-0473` (Button: Button@185), `CTRL-0474` (Button: }>Cancel), `CTRL-0475` (Input: Input@191), `CTRL-0476` (Button: Button@193), `CTRL-0477` (Button: Cancel), `CTRL-0478` (Button: Cancel)

## 4. Data, Permissions & UI States
- **Authorisation:** Enforced at API (`AuthContextGuard` + `PolicyService`) and Electron main-process IPC (`LocalSqliteStore.resolveEffectiveProjectAccess`) boundaries; UI visibility never substitutes for server/main-process checks.
- **UI States Covered:** Loading (`ListStatus`/`LoadingRows`), Empty (`EmptyState`), Populated, Error (`SemanticBanner`), Offline (header badge + IndexedDB/SQLite queue), Restricted (read-only banner on expired trial/subscription), Permission Denied (fail-closed).
- **Persistence & Sync:** Native records persist centrally in PostgreSQL and locally in encrypted Desktop SQLite / Web IndexedDB via the 8-step Sync Engine; physical files remain in customer-controlled storage.

## 5. Technical Implementation & Evidence
- **Component Files:** `InlineStageEditor.tsx`
- **Related API Endpoints:** 19 matched endpoints (see `13-API-REGISTER.csv`).
- **Design System:** Official Ant Design `6.7.4` (`ConfigProvider` + `colorFoundation.ts`), supporting Light, Dark, and System modes.
- **Verification Evidence:** See `39-EXECUTED-TEST-RESULTS.md` and `40-SCREENSHOT-REGISTER.csv`.
