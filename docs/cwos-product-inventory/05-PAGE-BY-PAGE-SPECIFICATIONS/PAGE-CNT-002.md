# PAGE-CNT-002 — Project Contacts

## 1. Page Identity
- **Page ID:** `PAGE-CNT-002`
- **Page Name:** Project Contacts
- **Parent Module:** `MOD-Q`
- **Page Type:** Subpage
- **Purpose:** Project-linked external Contacts and Project Roles
- **Intended Users:** Project View/Edit/Full
- **Supported Platforms:** Win,Web,MobWeb
- **Implementation Status:** `COMPLETE`
- **Specification Status:** `LOCKED`

## 2. Navigation
- **Route / State Identifier:** `project/:id/contacts`
- **Entry Points:** Global shell navigation, sidebar, deep links, or parent workflow triggers (`apps/web/src/App.tsx`).
- **Back & Refresh Behaviour:** State-driven shell navigation with URL deep-link restoration on refresh and Electron Back/Forward shortcut support.

## 3. UI Structure & Interactive Controls
- **Primary Component Files:** `ProjectContactsWorkspace.tsx`
- **Discovered Interactive Controls in Primary Components:** 31 controls (see `06-UI-CONTROL-INVENTORY.csv` for full per-control register).
- **Sample Controls:** `CTRL-0320` (Input: Search Project Contacts), `CTRL-0321` (Select: Filter by Project Role), `CTRL-0322` (Select: Select@234), `CTRL-0323` (Select: Select@236), `CTRL-0324` (Select: Filter by Company), `CTRL-0325` (Select: Select@247), `CTRL-0326` (Select: Select@249), `CTRL-0327` (Select: Sort Project Contacts), `CTRL-0328` (Select: Select@260), `CTRL-0329` (Select: Select@261), `CTRL-0330` (Button: Button@282), `CTRL-0331` (Button: setUndoRemove(null)}> Dismiss)

## 4. Data, Permissions & UI States
- **Authorisation:** Enforced at API (`AuthContextGuard` + `PolicyService`) and Electron main-process IPC (`LocalSqliteStore.resolveEffectiveProjectAccess`) boundaries; UI visibility never substitutes for server/main-process checks.
- **UI States Covered:** Loading (`ListStatus`/`LoadingRows`), Empty (`EmptyState`), Populated, Error (`SemanticBanner`), Offline (header badge + IndexedDB/SQLite queue), Restricted (read-only banner on expired trial/subscription), Permission Denied (fail-closed).
- **Persistence & Sync:** Native records persist centrally in PostgreSQL and locally in encrypted Desktop SQLite / Web IndexedDB via the 8-step Sync Engine; physical files remain in customer-controlled storage.

## 5. Technical Implementation & Evidence
- **Component Files:** `ProjectContactsWorkspace.tsx`
- **Related API Endpoints:** 18 matched endpoints (see `13-API-REGISTER.csv`).
- **Design System:** Official Ant Design `6.7.4` (`ConfigProvider` + `colorFoundation.ts`), supporting Light, Dark, and System modes.
- **Verification Evidence:** See `39-EXECUTED-TEST-RESULTS.md` and `40-SCREENSHOT-REGISTER.csv`.
