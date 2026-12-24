# DLG-AI-002 — Persistent Adaptive AI Companion

## 1. Page Identity
- **Page ID:** `DLG-AI-002`
- **Page Name:** Persistent Adaptive AI Companion
- **Parent Module:** `MOD-U`
- **Page Type:** Drawer
- **Purpose:** Docked/expanded/minimized persistent AI companion preserving conversation history across navigation
- **Intended Users:** All active Members
- **Supported Platforms:** Win,Web
- **Implementation Status:** `COMPLETE`
- **Specification Status:** `APPROVED AMENDMENT`

## 2. Navigation
- **Route / State Identifier:** `drawer=ai_companion`
- **Entry Points:** Global shell navigation, sidebar, deep links, or parent workflow triggers (`apps/web/src/App.tsx`).
- **Back & Refresh Behaviour:** State-driven shell navigation with URL deep-link restoration on refresh and Electron Back/Forward shortcut support.

## 3. UI Structure & Interactive Controls
- **Primary Component Files:** `PersistentAICompanion.tsx`
- **Discovered Interactive Controls in Primary Components:** 5 controls (see `06-UI-CONTROL-INVENTORY.csv` for full per-control register).
- **Sample Controls:** `CTRL-0898` (Button: ai-companion-expand-btn), `CTRL-0899` (Button: —), `CTRL-0900` (Button: Close AI companion), `CTRL-0901` (button: AI &amp; Search), `CTRL-0902` (button: Reopen AI and Search conversation)

## 4. Data, Permissions & UI States
- **Authorisation:** Enforced at API (`AuthContextGuard` + `PolicyService`) and Electron main-process IPC (`LocalSqliteStore.resolveEffectiveProjectAccess`) boundaries; UI visibility never substitutes for server/main-process checks.
- **UI States Covered:** Loading (`ListStatus`/`LoadingRows`), Empty (`EmptyState`), Populated, Error (`SemanticBanner`), Offline (header badge + IndexedDB/SQLite queue), Restricted (read-only banner on expired trial/subscription), Permission Denied (fail-closed).
- **Persistence & Sync:** Native records persist centrally in PostgreSQL and locally in encrypted Desktop SQLite / Web IndexedDB via the 8-step Sync Engine; physical files remain in customer-controlled storage.

## 5. Technical Implementation & Evidence
- **Component Files:** `PersistentAICompanion.tsx`
- **Related API Endpoints:** 333 matched endpoints (see `13-API-REGISTER.csv`).
- **Design System:** Official Ant Design `6.7.4` (`ConfigProvider` + `colorFoundation.ts`), supporting Light, Dark, and System modes.
- **Verification Evidence:** See `39-EXECUTED-TEST-RESULTS.md` and `40-SCREENSHOT-REGISTER.csv`.
