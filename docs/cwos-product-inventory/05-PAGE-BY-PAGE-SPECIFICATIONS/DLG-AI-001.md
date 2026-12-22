# DLG-AI-001 — Floating AI & Search Panel / Mobile Drawer

## 1. Page Identity
- **Page ID:** `DLG-AI-001`
- **Page Name:** Floating AI & Search Panel / Mobile Drawer
- **Parent Module:** `MOD-U`
- **Page Type:** Popover
- **Purpose:** Bottom-right Ant Design FloatButton opening compact floating AI panel (Desktop/Web) or Drawer (Mobile) across all views
- **Intended Users:** All active Members
- **Supported Platforms:** Win,Web,MobWeb
- **Implementation Status:** `COMPLETE`
- **Specification Status:** `APPROVED AMENDMENT`

## 2. Navigation
- **Route / State Identifier:** `overlay=floating_ai`
- **Entry Points:** Global shell navigation, sidebar, deep links, or parent workflow triggers (`apps/web/src/App.tsx`).
- **Back & Refresh Behaviour:** State-driven shell navigation with URL deep-link restoration on refresh and Electron Back/Forward shortcut support.

## 3. UI Structure & Interactive Controls
- **Primary Component Files:** `FloatingAISearch.tsx`
- **Discovered Interactive Controls in Primary Components:** 2 controls (see `06-UI-CONTROL-INVENTORY.csv` for full per-control register).
- **Sample Controls:** `CTRL-0875` (FloatButton: FloatButton@61), `CTRL-0876` (Button: Close AI and Search)

## 4. Data, Permissions & UI States
- **Authorisation:** Enforced at API (`AuthContextGuard` + `PolicyService`) and Electron main-process IPC (`LocalSqliteStore.resolveEffectiveProjectAccess`) boundaries; UI visibility never substitutes for server/main-process checks.
- **UI States Covered:** Loading (`ListStatus`/`LoadingRows`), Empty (`EmptyState`), Populated, Error (`SemanticBanner`), Offline (header badge + IndexedDB/SQLite queue), Restricted (read-only banner on expired trial/subscription), Permission Denied (fail-closed).
- **Persistence & Sync:** Native records persist centrally in PostgreSQL and locally in encrypted Desktop SQLite / Web IndexedDB via the 8-step Sync Engine; physical files remain in customer-controlled storage.

## 5. Technical Implementation & Evidence
- **Component Files:** `FloatingAISearch.tsx`
- **Related API Endpoints:** 333 matched endpoints (see `13-API-REGISTER.csv`).
- **Design System:** Official Ant Design `6.7.4` (`ConfigProvider` + `colorFoundation.ts`), supporting Light, Dark, and System modes.
- **Verification Evidence:** See `39-EXECUTED-TEST-RESULTS.md` and `40-SCREENSHOT-REGISTER.csv`.
