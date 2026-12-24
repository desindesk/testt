# DLG-PROJ-001 — New Project Dialog (Storage-First)

## 1. Page Identity
- **Page ID:** `DLG-PROJ-001`
- **Page Name:** New Project Dialog (Storage-First)
- **Parent Module:** `MOD-D`
- **Page Type:** Dialog
- **Purpose:** Requires verified writable storage root, previews destination path, creates real OS directory via /v1/sources/storage/create-project-dir before registration
- **Intended Users:** Active Members
- **Supported Platforms:** Win,Web
- **Implementation Status:** `COMPLETE`
- **Specification Status:** `APPROVED AMENDMENT`

## 2. Navigation
- **Route / State Identifier:** `modal=new_project`
- **Entry Points:** Global shell navigation, sidebar, deep links, or parent workflow triggers (`apps/web/src/App.tsx`).
- **Back & Refresh Behaviour:** State-driven shell navigation with URL deep-link restoration on refresh and Electron Back/Forward shortcut support.

## 3. UI Structure & Interactive Controls
- **Primary Component Files:** `App.tsx; ProjectsBrowserView.tsx`
- **Discovered Interactive Controls in Primary Components:** 56 controls (see `06-UI-CONTROL-INVENTORY.csv` for full per-control register).
- **Sample Controls:** `CTRL-0653` (Button: } > + Subsection), `CTRL-0654` (Button: void handleMoveSectionOrder(secIdx,), `CTRL-0655` (Button: void handleMoveSectionOrder(secIdx,), `CTRL-0656` (Button: void handleMoveSubsectionOrder(sec.), `CTRL-0657` (Button: void handleMoveSubsectionOrder(sec.), `CTRL-0658` (Button: + New Project), `CTRL-0659` (Input: New section name), `CTRL-0660` (Button: add-section-btn), `CTRL-0661` (Button: + New Project), `CTRL-0662` (Select: Select@958), `CTRL-0663` (Select: Select@967), `CTRL-0664` (Select: Select@969)

## 4. Data, Permissions & UI States
- **Authorisation:** Enforced at API (`AuthContextGuard` + `PolicyService`) and Electron main-process IPC (`LocalSqliteStore.resolveEffectiveProjectAccess`) boundaries; UI visibility never substitutes for server/main-process checks.
- **UI States Covered:** Loading (`ListStatus`/`LoadingRows`), Empty (`EmptyState`), Populated, Error (`SemanticBanner`), Offline (header badge + IndexedDB/SQLite queue), Restricted (read-only banner on expired trial/subscription), Permission Denied (fail-closed).
- **Persistence & Sync:** Native records persist centrally in PostgreSQL and locally in encrypted Desktop SQLite / Web IndexedDB via the 8-step Sync Engine; physical files remain in customer-controlled storage.

## 5. Technical Implementation & Evidence
- **Component Files:** `App.tsx; ProjectsBrowserView.tsx`
- **Related API Endpoints:** 333 matched endpoints (see `13-API-REGISTER.csv`).
- **Design System:** Official Ant Design `6.7.4` (`ConfigProvider` + `colorFoundation.ts`), supporting Light, Dark, and System modes.
- **Verification Evidence:** See `39-EXECUTED-TEST-RESULTS.md` and `40-SCREENSHOT-REGISTER.csv`.
