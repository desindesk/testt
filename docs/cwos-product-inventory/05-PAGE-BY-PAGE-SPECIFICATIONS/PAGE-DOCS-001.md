# PAGE-DOCS-001 — Project Documents Browser

## 1. Page Identity
- **Page ID:** `PAGE-DOCS-001`
- **Page Name:** Project Documents Browser
- **Parent Module:** `MOD-G`
- **Page Type:** Subpage
- **Purpose:** Full real-file browser for Project Documents within Overview with personal Sort preferences and Manage Sources
- **Intended Users:** Project View/Edit/Full
- **Supported Platforms:** Win,Web,MobWeb
- **Implementation Status:** `COMPLETE`
- **Specification Status:** `LOCKED`

## 2. Navigation
- **Route / State Identifier:** `project/:id/overview/documents`
- **Entry Points:** Global shell navigation, sidebar, deep links, or parent workflow triggers (`apps/web/src/App.tsx`).
- **Back & Refresh Behaviour:** State-driven shell navigation with URL deep-link restoration on refresh and Electron Back/Forward shortcut support.

## 3. UI Structure & Interactive Controls
- **Primary Component Files:** `ProjectDocumentsBrowserView.tsx`
- **Discovered Interactive Controls in Primary Components:** 39 controls (see `06-UI-CONTROL-INVENTORY.csv` for full per-control register).
- **Sample Controls:** `CTRL-0557` (Button: ← Overview), `CTRL-0558` (Button: Show all folders), `CTRL-0559` (Button: } > + Add ▾), `CTRL-0560` (Button: documents-add-files-option), `CTRL-0561` (Button: documents-add-folder-option), `CTRL-0562` (Button: openNewFolderModal()} > + New Folde), `CTRL-0563` (Button: } > Sort: ▾), `CTRL-0564` (Button: Button@899), `CTRL-0565` (Button: } > Cancel), `CTRL-0566` (Button: void undoBanner.onUndo()}> Undo), `CTRL-0567` (Button: setUndoBanner(null)}> Dismiss), `CTRL-0568` (Button: void onAddFiles()}> Add Files)

## 4. Data, Permissions & UI States
- **Authorisation:** Enforced at API (`AuthContextGuard` + `PolicyService`) and Electron main-process IPC (`LocalSqliteStore.resolveEffectiveProjectAccess`) boundaries; UI visibility never substitutes for server/main-process checks.
- **UI States Covered:** Loading (`ListStatus`/`LoadingRows`), Empty (`EmptyState`), Populated, Error (`SemanticBanner`), Offline (header badge + IndexedDB/SQLite queue), Restricted (read-only banner on expired trial/subscription), Permission Denied (fail-closed).
- **Persistence & Sync:** Native records persist centrally in PostgreSQL and locally in encrypted Desktop SQLite / Web IndexedDB via the 8-step Sync Engine; physical files remain in customer-controlled storage.

## 5. Technical Implementation & Evidence
- **Component Files:** `ProjectDocumentsBrowserView.tsx`
- **Related API Endpoints:** 48 matched endpoints (see `13-API-REGISTER.csv`).
- **Design System:** Official Ant Design `6.7.4` (`ConfigProvider` + `colorFoundation.ts`), supporting Light, Dark, and System modes.
- **Verification Evidence:** See `39-EXECUTED-TEST-RESULTS.md` and `40-SCREENSHOT-REGISTER.csv`.
