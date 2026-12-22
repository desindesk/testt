# PAGE-BRD-001 — Personal Boards Home & Detail

## 1. Page Identity
- **Page ID:** `PAGE-BRD-001`
- **Page Name:** Personal Boards Home & Detail
- **Parent Module:** `MOD-L`
- **Page Type:** Full Page
- **Purpose:** Account-private Boards listing, Sections, Stacked/Grid reference layouts, and Live Progress/Task status editing
- **Intended Users:** Owner Account Only
- **Supported Platforms:** Win,Web,MobWeb
- **Implementation Status:** `COMPLETE`
- **Specification Status:** `APPROVED AMENDMENT`

## 2. Navigation
- **Route / State Identifier:** `view=my_work/boards`
- **Entry Points:** Global shell navigation, sidebar, deep links, or parent workflow triggers (`apps/web/src/App.tsx`).
- **Back & Refresh Behaviour:** State-driven shell navigation with URL deep-link restoration on refresh and Electron Back/Forward shortcut support.

## 3. UI Structure & Interactive Controls
- **Primary Component Files:** `BoardsWorkspace.tsx`
- **Discovered Interactive Controls in Primary Components:** 51 controls (see `06-UI-CONTROL-INVENTORY.csv` for full per-control register).
- **Sample Controls:** `CTRL-0001` (Button: void commitInlineNewBoard(false)} >), `CTRL-0002` (Input: Board name), `CTRL-0003` (Input: Board description), `CTRL-0004` (Select: Select@621), `CTRL-0005` (Button: } > ⋯), `CTRL-0006` (Button: setMoveCardId(p.id)} > Move to…), `CTRL-0007` (Button: void handleMoveCardTo(p.id, null)} ), `CTRL-0008` (Button: void handleMoveCardTo(p.id, s.id)} ), `CTRL-0009` (Button: void handleRemoveCardWithUndo(p)} >), `CTRL-0010` (Button: void onSelectBoard(null)}> ← Back t), `CTRL-0011` (Button: openPickerFor(null)} > + Add Items), `CTRL-0012` (Button: setAddingSection(true)} > + Add Sec)

## 4. Data, Permissions & UI States
- **Authorisation:** Enforced at API (`AuthContextGuard` + `PolicyService`) and Electron main-process IPC (`LocalSqliteStore.resolveEffectiveProjectAccess`) boundaries; UI visibility never substitutes for server/main-process checks.
- **UI States Covered:** Loading (`ListStatus`/`LoadingRows`), Empty (`EmptyState`), Populated, Error (`SemanticBanner`), Offline (header badge + IndexedDB/SQLite queue), Restricted (read-only banner on expired trial/subscription), Permission Denied (fail-closed).
- **Persistence & Sync:** Native records persist centrally in PostgreSQL and locally in encrypted Desktop SQLite / Web IndexedDB via the 8-step Sync Engine; physical files remain in customer-controlled storage.

## 5. Technical Implementation & Evidence
- **Component Files:** `BoardsWorkspace.tsx`
- **Related API Endpoints:** 334 matched endpoints (see `13-API-REGISTER.csv`).
- **Design System:** Official Ant Design `6.7.4` (`ConfigProvider` + `colorFoundation.ts`), supporting Light, Dark, and System modes.
- **Verification Evidence:** See `39-EXECUTED-TEST-RESULTS.md` and `40-SCREENSHOT-REGISTER.csv`.
