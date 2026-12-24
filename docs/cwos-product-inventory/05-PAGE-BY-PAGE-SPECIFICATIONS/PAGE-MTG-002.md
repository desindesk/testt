# PAGE-MTG-002 — Project Meetings

## 1. Page Identity
- **Page ID:** `PAGE-MTG-002`
- **Page Name:** Project Meetings
- **Parent Module:** `MOD-K`
- **Page Type:** Full Page
- **Purpose:** Project-scoped Meetings list, Agenda/Minutes editor, Attendees, RSVP, and Related Tasks
- **Intended Users:** Project View/Edit/Full
- **Supported Platforms:** Win,Web,MobWeb
- **Implementation Status:** `COMPLETE`
- **Specification Status:** `LOCKED`

## 2. Navigation
- **Route / State Identifier:** `project/:id/meetings`
- **Entry Points:** Global shell navigation, sidebar, deep links, or parent workflow triggers (`apps/web/src/App.tsx`).
- **Back & Refresh Behaviour:** State-driven shell navigation with URL deep-link restoration on refresh and Electron Back/Forward shortcut support.

## 3. UI Structure & Interactive Controls
- **Primary Component Files:** `MeetingsWorkspace.tsx`
- **Discovered Interactive Controls in Primary Components:** 47 controls (see `06-UI-CONTROL-INVENTORY.csv` for full per-control register).
- **Sample Controls:** `CTRL-0351` (Button: setCreating(false)}> Back to Meetin), `CTRL-0352` (Input: Meeting title), `CTRL-0353` (Input: Input@250), `CTRL-0354` (Input: Input@251), `CTRL-0355` (Input: Input@254), `CTRL-0356` (Select: Select@256), `CTRL-0357` (Select: Select@257), `CTRL-0358` (Select: Select@261), `CTRL-0359` (Input: Location (optional)), `CTRL-0360` (Input: Link (optional)), `CTRL-0361` (Button: setCreating(false)}> Cancel), `CTRL-0362` (Button: Create Meeting)

## 4. Data, Permissions & UI States
- **Authorisation:** Enforced at API (`AuthContextGuard` + `PolicyService`) and Electron main-process IPC (`LocalSqliteStore.resolveEffectiveProjectAccess`) boundaries; UI visibility never substitutes for server/main-process checks.
- **UI States Covered:** Loading (`ListStatus`/`LoadingRows`), Empty (`EmptyState`), Populated, Error (`SemanticBanner`), Offline (header badge + IndexedDB/SQLite queue), Restricted (read-only banner on expired trial/subscription), Permission Denied (fail-closed).
- **Persistence & Sync:** Native records persist centrally in PostgreSQL and locally in encrypted Desktop SQLite / Web IndexedDB via the 8-step Sync Engine; physical files remain in customer-controlled storage.

## 5. Technical Implementation & Evidence
- **Component Files:** `MeetingsWorkspace.tsx`
- **Related API Endpoints:** 28 matched endpoints (see `13-API-REGISTER.csv`).
- **Design System:** Official Ant Design `6.7.4` (`ConfigProvider` + `colorFoundation.ts`), supporting Light, Dark, and System modes.
- **Verification Evidence:** See `39-EXECUTED-TEST-RESULTS.md` and `40-SCREENSHOT-REGISTER.csv`.
