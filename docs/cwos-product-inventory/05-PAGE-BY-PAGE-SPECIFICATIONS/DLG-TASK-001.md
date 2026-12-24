# DLG-TASK-001 — Task Detail Drawer / Panel

## 1. Page Identity
- **Page ID:** `DLG-TASK-001`
- **Page Name:** Task Detail Drawer / Panel
- **Parent Module:** `MOD-H`
- **Page Type:** Drawer
- **Purpose:** Full Task editor, status/priority/due date, comments, followers, attachments, reassignment workflow, and Board references
- **Intended Users:** Task Participants / Project Access
- **Supported Platforms:** Win,Web,MobWeb
- **Implementation Status:** `COMPLETE`
- **Specification Status:** `LOCKED`

## 2. Navigation
- **Route / State Identifier:** `drawer=task_detail`
- **Entry Points:** Global shell navigation, sidebar, deep links, or parent workflow triggers (`apps/web/src/App.tsx`).
- **Back & Refresh Behaviour:** State-driven shell navigation with URL deep-link restoration on refresh and Electron Back/Forward shortcut support.

## 3. UI Structure & Interactive Controls
- **Primary Component Files:** `TaskDetailPanel.tsx`
- **Discovered Interactive Controls in Primary Components:** 35 controls (see `06-UI-CONTROL-INVENTORY.csv` for full per-control register).
- **Sample Controls:** `CTRL-0916` (Button: Button@156), `CTRL-0917` (Button: setAssigning(null)}> Cancel), `CTRL-0918` (Button: Button@223), `CTRL-0919` (Button: Button@244), `CTRL-0920` (Button: setRequesting(true)} >), `CTRL-0921` (Input: Note for reassignment request), `CTRL-0922` (Button: setRequesting(false)}> Cancel), `CTRL-0923` (Button: Send request), `CTRL-0924` (Select: Select@313), `CTRL-0925` (Select: Select@319), `CTRL-0926` (Select: Select@321), `CTRL-0927` (Select: Select@326)

## 4. Data, Permissions & UI States
- **Authorisation:** Enforced at API (`AuthContextGuard` + `PolicyService`) and Electron main-process IPC (`LocalSqliteStore.resolveEffectiveProjectAccess`) boundaries; UI visibility never substitutes for server/main-process checks.
- **UI States Covered:** Loading (`ListStatus`/`LoadingRows`), Empty (`EmptyState`), Populated, Error (`SemanticBanner`), Offline (header badge + IndexedDB/SQLite queue), Restricted (read-only banner on expired trial/subscription), Permission Denied (fail-closed).
- **Persistence & Sync:** Native records persist centrally in PostgreSQL and locally in encrypted Desktop SQLite / Web IndexedDB via the 8-step Sync Engine; physical files remain in customer-controlled storage.

## 5. Technical Implementation & Evidence
- **Component Files:** `TaskDetailPanel.tsx`
- **Related API Endpoints:** 58 matched endpoints (see `13-API-REGISTER.csv`).
- **Design System:** Official Ant Design `6.7.4` (`ConfigProvider` + `colorFoundation.ts`), supporting Light, Dark, and System modes.
- **Verification Evidence:** See `39-EXECUTED-TEST-RESULTS.md` and `40-SCREENSHOT-REGISTER.csv`.
