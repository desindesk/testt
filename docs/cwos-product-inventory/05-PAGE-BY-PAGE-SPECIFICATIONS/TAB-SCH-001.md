# TAB-SCH-001 — Schedule — Calendar Tab (Month/Week/Agenda)

## 1. Page Identity
- **Page ID:** `TAB-SCH-001`
- **Page Name:** Schedule — Calendar Tab (Month/Week/Agenda)
- **Parent Module:** `MOD-I`
- **Page Type:** Tab
- **Purpose:** Interactive Month, Week, and Agenda calendar views with Today/Prev/Next navigation
- **Intended Users:** All active Members
- **Supported Platforms:** Win,Web,MobWeb
- **Implementation Status:** `COMPLETE`
- **Specification Status:** `LOCKED`

## 2. Navigation
- **Route / State Identifier:** `tab=calendar`
- **Entry Points:** Global shell navigation, sidebar, deep links, or parent workflow triggers (`apps/web/src/App.tsx`).
- **Back & Refresh Behaviour:** State-driven shell navigation with URL deep-link restoration on refresh and Electron Back/Forward shortcut support.

## 3. UI Structure & Interactive Controls
- **Primary Component Files:** `ScheduleWorkspace.tsx`
- **Discovered Interactive Controls in Primary Components:** 71 controls (see `06-UI-CONTROL-INVENTORY.csv` for full per-control register).
- **Sample Controls:** `CTRL-0770` (Button: + New Reminder), `CTRL-0771` (Input: Reminder description *), `CTRL-0772` (DatePicker: DatePicker@453), `CTRL-0773` (TimePicker: TimePicker@459), `CTRL-0774` (Input: Timezone), `CTRL-0775` (Select: Repeat), `CTRL-0776` (Select: Select@479), `CTRL-0777` (Select: Select@480), `CTRL-0778` (Select: Select@481), `CTRL-0779` (Select: Select@482), `CTRL-0780` (Button: setNewRemOpen(false)}> Cancel), `CTRL-0781` (Button: Save Reminder)

## 4. Data, Permissions & UI States
- **Authorisation:** Enforced at API (`AuthContextGuard` + `PolicyService`) and Electron main-process IPC (`LocalSqliteStore.resolveEffectiveProjectAccess`) boundaries; UI visibility never substitutes for server/main-process checks.
- **UI States Covered:** Loading (`ListStatus`/`LoadingRows`), Empty (`EmptyState`), Populated, Error (`SemanticBanner`), Offline (header badge + IndexedDB/SQLite queue), Restricted (read-only banner on expired trial/subscription), Permission Denied (fail-closed).
- **Persistence & Sync:** Native records persist centrally in PostgreSQL and locally in encrypted Desktop SQLite / Web IndexedDB via the 8-step Sync Engine; physical files remain in customer-controlled storage.

## 5. Technical Implementation & Evidence
- **Component Files:** `ScheduleWorkspace.tsx`
- **Related API Endpoints:** 334 matched endpoints (see `13-API-REGISTER.csv`).
- **Design System:** Official Ant Design `6.7.4` (`ConfigProvider` + `colorFoundation.ts`), supporting Light, Dark, and System modes.
- **Verification Evidence:** See `39-EXECUTED-TEST-RESULTS.md` and `40-SCREENSHOT-REGISTER.csv`.
