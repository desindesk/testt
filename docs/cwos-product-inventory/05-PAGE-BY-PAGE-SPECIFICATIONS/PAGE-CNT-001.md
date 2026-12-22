# PAGE-CNT-001 — Organisation Contacts

## 1. Page Identity
- **Page ID:** `PAGE-CNT-001`
- **Page Name:** Organisation Contacts
- **Parent Module:** `MOD-Q`
- **Page Type:** Full Page
- **Purpose:** Phone-like Organisation Contacts directory for external Companies and People with Archive/Restore/Merge
- **Intended Users:** All active Members
- **Supported Platforms:** Win,Web,MobWeb
- **Implementation Status:** `COMPLETE`
- **Specification Status:** `LOCKED`

## 2. Navigation
- **Route / State Identifier:** `view=contacts`
- **Entry Points:** Global shell navigation, sidebar, deep links, or parent workflow triggers (`apps/web/src/App.tsx`).
- **Back & Refresh Behaviour:** State-driven shell navigation with URL deep-link restoration on refresh and Electron Back/Forward shortcut support.

## 3. UI Structure & Interactive Controls
- **Primary Component Files:** `ContactsWorkspace.tsx`
- **Discovered Interactive Controls in Primary Components:** 74 controls (see `06-UI-CONTROL-INVENTORY.csv` for full per-control register).
- **Sample Controls:** `CTRL-0277` (Button: openAddPerson()}> + Add Person), `CTRL-0278` (Button: + Add Company), `CTRL-0279` (Input: Search Contacts), `CTRL-0280` (Button: ← Back), `CTRL-0281` (Button: openEditPerson(selectedPersonDetail), `CTRL-0282` (Button: void onRestorePerson(selectedPerson), `CTRL-0283` (Button: void onArchivePerson(selectedPerson), `CTRL-0284` (Button: Button@382), `CTRL-0285` (button: button@431), `CTRL-0286` (Button: ← Back), `CTRL-0287` (Button: openAddPerson(selectedCompanyDetail), `CTRL-0288` (Button: openEditCompany(selectedCompanyDeta)

## 4. Data, Permissions & UI States
- **Authorisation:** Enforced at API (`AuthContextGuard` + `PolicyService`) and Electron main-process IPC (`LocalSqliteStore.resolveEffectiveProjectAccess`) boundaries; UI visibility never substitutes for server/main-process checks.
- **UI States Covered:** Loading (`ListStatus`/`LoadingRows`), Empty (`EmptyState`), Populated, Error (`SemanticBanner`), Offline (header badge + IndexedDB/SQLite queue), Restricted (read-only banner on expired trial/subscription), Permission Denied (fail-closed).
- **Persistence & Sync:** Native records persist centrally in PostgreSQL and locally in encrypted Desktop SQLite / Web IndexedDB via the 8-step Sync Engine; physical files remain in customer-controlled storage.

## 5. Technical Implementation & Evidence
- **Component Files:** `ContactsWorkspace.tsx`
- **Related API Endpoints:** 18 matched endpoints (see `13-API-REGISTER.csv`).
- **Design System:** Official Ant Design `6.7.4` (`ConfigProvider` + `colorFoundation.ts`), supporting Light, Dark, and System modes.
- **Verification Evidence:** See `39-EXECUTED-TEST-RESULTS.md` and `40-SCREENSHOT-REGISTER.csv`.
