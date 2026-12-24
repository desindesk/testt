# PAGE-TASK-001 — Global My Work Tasks

## 1. Page Identity
- **Page ID:** `PAGE-TASK-001`
- **Page Name:** Global My Work Tasks
- **Parent Module:** `MOD-H`
- **Page Type:** Full Page
- **Purpose:** Personal, Assigned, Created, and Followed Tasks across the Organisation with filters, sorting, and Quick Capture
- **Intended Users:** All active Members
- **Supported Platforms:** Win,Web,MobWeb
- **Implementation Status:** `COMPLETE`
- **Specification Status:** `LOCKED`

## 2. Navigation
- **Route / State Identifier:** `view=my_work/tasks`
- **Entry Points:** Global shell navigation, sidebar, deep links, or parent workflow triggers (`apps/web/src/App.tsx`).
- **Back & Refresh Behaviour:** State-driven shell navigation with URL deep-link restoration on refresh and Electron Back/Forward shortcut support.

## 3. UI Structure & Interactive Controls
- **Primary Component Files:** `TasksWorkspace.tsx`
- **Discovered Interactive Controls in Primary Components:** 25 controls (see `06-UI-CONTROL-INVENTORY.csv` for full per-control register).
- **Sample Controls:** `CTRL-0972` (Button: + New Task), `CTRL-0973` (Button: Clear filters), `CTRL-0974` (Button: void props.onReload()}>Try again), `CTRL-0975` (Button: Clear filters), `CTRL-0976` (Select: Select@690), `CTRL-0977` (Select: Select@692), `CTRL-0978` (Button: setOpen(!open)}> View ▾), `CTRL-0979` (Checkbox: Checkbox@756), `CTRL-0980` (Checkbox: Checkbox@790), `CTRL-0981` (Button: } >), `CTRL-0982` (Button: onRestore(t.id)}> Restore Task), `CTRL-0983` (Button: onResolve('local')}> Use mine)

## 4. Data, Permissions & UI States
- **Authorisation:** Enforced at API (`AuthContextGuard` + `PolicyService`) and Electron main-process IPC (`LocalSqliteStore.resolveEffectiveProjectAccess`) boundaries; UI visibility never substitutes for server/main-process checks.
- **UI States Covered:** Loading (`ListStatus`/`LoadingRows`), Empty (`EmptyState`), Populated, Error (`SemanticBanner`), Offline (header badge + IndexedDB/SQLite queue), Restricted (read-only banner on expired trial/subscription), Permission Denied (fail-closed).
- **Persistence & Sync:** Native records persist centrally in PostgreSQL and locally in encrypted Desktop SQLite / Web IndexedDB via the 8-step Sync Engine; physical files remain in customer-controlled storage.

## 5. Technical Implementation & Evidence
- **Component Files:** `TasksWorkspace.tsx`
- **Related API Endpoints:** 74 matched endpoints (see `13-API-REGISTER.csv`).
- **Design System:** Official Ant Design `6.7.4` (`ConfigProvider` + `colorFoundation.ts`), supporting Light, Dark, and System modes.
- **Verification Evidence:** See `39-EXECUTED-TEST-RESULTS.md` and `40-SCREENSHOT-REGISTER.csv`.
