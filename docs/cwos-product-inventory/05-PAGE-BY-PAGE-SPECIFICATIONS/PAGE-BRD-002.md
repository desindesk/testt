# PAGE-BRD-002 — Visual Board Studio (Canvas)

## 1. Page Identity
- **Page ID:** `PAGE-BRD-002`
- **Page Name:** Visual Board Studio (Canvas)
- **Parent Module:** `MOD-L`
- **Page Type:** Subpage
- **Purpose:** Spatial visual board canvas with sticky notes, columns, connectors, nested boards, templates, comments, and sharing
- **Intended Users:** Owner / Explicit Share
- **Supported Platforms:** Win,Web
- **Implementation Status:** `COMPLETE`
- **Specification Status:** `DECISION REQUIRED`

## 2. Navigation
- **Route / State Identifier:** `view=my_work/boards/visual`
- **Entry Points:** Global shell navigation, sidebar, deep links, or parent workflow triggers (`apps/web/src/App.tsx`).
- **Back & Refresh Behaviour:** State-driven shell navigation with URL deep-link restoration on refresh and Electron Back/Forward shortcut support.

## 3. UI Structure & Interactive Controls
- **Primary Component Files:** `VisualBoardsHome.tsx; VisualBoardStudio.tsx`
- **Discovered Interactive Controls in Primary Components:** 96 controls (see `06-UI-CONTROL-INVENTORY.csv` for full per-control register).
- **Sample Controls:** `CTRL-0099` (Input: Search Boards and cards), `CTRL-0100` (Button: setTemplatesOpen(true)}> Templates ), `CTRL-0101` (Button: + New Board), `CTRL-0102` (Button: } > Trash), `CTRL-0103` (button: button@199), `CTRL-0104` (Button: setNewOpen(true)}> + New Blank Boar), `CTRL-0105` (Button: setTemplatesOpen(true)}> Browse Tem), `CTRL-0106` (Button: onOpenBoard(b.id)}>Open), `CTRL-0107` (Button: void onDuplicateBoard(b.id)}>Duplic), `CTRL-0108` (Button: void onDeleteBoard(b.id)}>Trash), `CTRL-0109` (Input: Input@350), `CTRL-0110` (Input: Input@359)

## 4. Data, Permissions & UI States
- **Authorisation:** Enforced at API (`AuthContextGuard` + `PolicyService`) and Electron main-process IPC (`LocalSqliteStore.resolveEffectiveProjectAccess`) boundaries; UI visibility never substitutes for server/main-process checks.
- **UI States Covered:** Loading (`ListStatus`/`LoadingRows`), Empty (`EmptyState`), Populated, Error (`SemanticBanner`), Offline (header badge + IndexedDB/SQLite queue), Restricted (read-only banner on expired trial/subscription), Permission Denied (fail-closed).
- **Persistence & Sync:** Native records persist centrally in PostgreSQL and locally in encrypted Desktop SQLite / Web IndexedDB via the 8-step Sync Engine; physical files remain in customer-controlled storage.

## 5. Technical Implementation & Evidence
- **Component Files:** `VisualBoardsHome.tsx; VisualBoardStudio.tsx`
- **Related API Endpoints:** 334 matched endpoints (see `13-API-REGISTER.csv`).
- **Design System:** Official Ant Design `6.7.4` (`ConfigProvider` + `colorFoundation.ts`), supporting Light, Dark, and System modes.
- **Verification Evidence:** See `39-EXECUTED-TEST-RESULTS.md` and `40-SCREENSHOT-REGISTER.csv`.
