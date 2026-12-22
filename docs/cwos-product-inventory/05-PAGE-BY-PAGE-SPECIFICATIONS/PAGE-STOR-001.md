# PAGE-STOR-001 — Connections & Storage

## 1. Page Identity
- **Page ID:** `PAGE-STOR-001`
- **Page Name:** Connections & Storage
- **Parent Module:** `MOD-W`
- **Page Type:** Full Page
- **Purpose:** Storage-first connection hub for Local Disk, NAS/SMB, Google Drive, OneDrive, Dropbox with live OS path verification
- **Intended Users:** Active Members / Org Admins
- **Supported Platforms:** Win,Web
- **Implementation Status:** `PARTIAL`
- **Specification Status:** `APPROVED AMENDMENT`

## 2. Navigation
- **Route / State Identifier:** `view=storage`
- **Entry Points:** Global shell navigation, sidebar, deep links, or parent workflow triggers (`apps/web/src/App.tsx`).
- **Back & Refresh Behaviour:** State-driven shell navigation with URL deep-link restoration on refresh and Electron Back/Forward shortcut support.

## 3. UI Structure & Interactive Controls
- **Primary Component Files:** `ConnectionsStorageWorkspace.tsx`
- **Discovered Interactive Controls in Primary Components:** 10 controls (see `06-UI-CONTROL-INVENTORY.csv` for full per-control register).
- **Sample Controls:** `CTRL-0906` (Button: setModalOpen(true)}> Connect Storag), `CTRL-0907` (Button: void loadBrowseDir(conn, '')} > Bro), `CTRL-0908` (Button: void onReconnectStorage(conn.id)}> ), `CTRL-0909` (Button: void onDisconnectStorage(conn.id)}>), `CTRL-0910` (Input: Input@267), `CTRL-0911` (Input: Input@291), `CTRL-0912` (Button: void handlePickFolder()}>Browse), `CTRL-0913` (Button: } onClick= > Up), `CTRL-0914` (Button: } onClick= > Refresh), `CTRL-0915` (Button: Button@364)

## 4. Data, Permissions & UI States
- **Authorisation:** Enforced at API (`AuthContextGuard` + `PolicyService`) and Electron main-process IPC (`LocalSqliteStore.resolveEffectiveProjectAccess`) boundaries; UI visibility never substitutes for server/main-process checks.
- **UI States Covered:** Loading (`ListStatus`/`LoadingRows`), Empty (`EmptyState`), Populated, Error (`SemanticBanner`), Offline (header badge + IndexedDB/SQLite queue), Restricted (read-only banner on expired trial/subscription), Permission Denied (fail-closed).
- **Persistence & Sync:** Native records persist centrally in PostgreSQL and locally in encrypted Desktop SQLite / Web IndexedDB via the 8-step Sync Engine; physical files remain in customer-controlled storage.

## 5. Technical Implementation & Evidence
- **Component Files:** `ConnectionsStorageWorkspace.tsx`
- **Related API Endpoints:** 9 matched endpoints (see `13-API-REGISTER.csv`).
- **Design System:** Official Ant Design `6.7.4` (`ConfigProvider` + `colorFoundation.ts`), supporting Light, Dark, and System modes.
- **Verification Evidence:** See `39-EXECUTED-TEST-RESULTS.md` and `40-SCREENSHOT-REGISTER.csv`.
