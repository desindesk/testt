# SYS-ERR-001 — Restricted Mode & Pending Deletion Banner / Gate

## 1. Page Identity
- **Page ID:** `SYS-ERR-001`
- **Page Name:** Restricted Mode & Pending Deletion Banner / Gate
- **Parent Module:** `MOD-X`
- **Page Type:** Conditional Screen
- **Purpose:** Read-only enforcement banner on expired trial/subscription and 30-day Pending Organisation Deletion recovery screen
- **Intended Users:** Affected Org Members / Primary Owner
- **Supported Platforms:** Win,Web,MobWeb
- **Implementation Status:** `COMPLETE`
- **Specification Status:** `LOCKED`

## 2. Navigation
- **Route / State Identifier:** `state=restricted|pending_deletion`
- **Entry Points:** Global shell navigation, sidebar, deep links, or parent workflow triggers (`apps/web/src/App.tsx`).
- **Back & Refresh Behaviour:** State-driven shell navigation with URL deep-link restoration on refresh and Electron Back/Forward shortcut support.

## 3. UI Structure & Interactive Controls
- **Primary Component Files:** `App.tsx; NonHomeShell.tsx`
- **Discovered Interactive Controls in Primary Components:** 47 controls (see `06-UI-CONTROL-INVENTORY.csv` for full per-control register).
- **Sample Controls:** `CTRL-0884` (Button: Close navigation), `CTRL-0885` (Button: Hide My Work sidebar), `CTRL-0886` (Button: sidebar-${item.id}), `CTRL-0887` (Button: setExpanded((prev) => !prev)} style), `CTRL-0888` (Button: sidebar-chat), `CTRL-0889` (Button: pin-section-toggle), `CTRL-0890` (Button: Button@383), `CTRL-0891` (Button: More actions for ${pin.label}), `CTRL-0892` (button: button@454), `CTRL-0893` (button: button@480), `CTRL-0894` (button: button@506), `CTRL-0895` (button: button@531)

## 4. Data, Permissions & UI States
- **Authorisation:** Enforced at API (`AuthContextGuard` + `PolicyService`) and Electron main-process IPC (`LocalSqliteStore.resolveEffectiveProjectAccess`) boundaries; UI visibility never substitutes for server/main-process checks.
- **UI States Covered:** Loading (`ListStatus`/`LoadingRows`), Empty (`EmptyState`), Populated, Error (`SemanticBanner`), Offline (header badge + IndexedDB/SQLite queue), Restricted (read-only banner on expired trial/subscription), Permission Denied (fail-closed).
- **Persistence & Sync:** Native records persist centrally in PostgreSQL and locally in encrypted Desktop SQLite / Web IndexedDB via the 8-step Sync Engine; physical files remain in customer-controlled storage.

## 5. Technical Implementation & Evidence
- **Component Files:** `App.tsx; NonHomeShell.tsx`
- **Related API Endpoints:** 3 matched endpoints (see `13-API-REGISTER.csv`).
- **Design System:** Official Ant Design `6.7.4` (`ConfigProvider` + `colorFoundation.ts`), supporting Light, Dark, and System modes.
- **Verification Evidence:** See `39-EXECUTED-TEST-RESULTS.md` and `40-SCREENSHOT-REGISTER.csv`.
