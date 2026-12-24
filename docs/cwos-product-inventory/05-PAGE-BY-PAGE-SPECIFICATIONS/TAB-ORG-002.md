# TAB-ORG-002 — Org Settings — Connections Tab

## 1. Page Identity
- **Page ID:** `TAB-ORG-002`
- **Page Name:** Org Settings — Connections Tab
- **Parent Module:** `MOD-S`
- **Page Type:** Tab
- **Purpose:** Organisation storage providers and calendar integration health
- **Intended Users:** Admin / Owner
- **Supported Platforms:** Win,Web,MobWeb
- **Implementation Status:** `PARTIAL`
- **Specification Status:** `LOCKED`

## 2. Navigation
- **Route / State Identifier:** `tab=connections`
- **Entry Points:** Global shell navigation, sidebar, deep links, or parent workflow triggers (`apps/web/src/App.tsx`).
- **Back & Refresh Behaviour:** State-driven shell navigation with URL deep-link restoration on refresh and Electron Back/Forward shortcut support.

## 3. UI Structure & Interactive Controls
- **Primary Component Files:** `OrgSettingsPanels.tsx`
- **Discovered Interactive Controls in Primary Components:** 13 controls (see `06-UI-CONTROL-INVENTORY.csv` for full per-control register).
- **Sample Controls:** `CTRL-0540` (Button: Export Organisation Data), `CTRL-0541` (Button: handleMove(idx, -1)} > ↑), `CTRL-0542` (Button: handleMove(idx, 1)} > ↓), `CTRL-0543` (Button: Button@436), `CTRL-0544` (Input: New Work Space Stage label), `CTRL-0545` (Button: + Add Stage), `CTRL-0546` (Button: void handleSave()} >), `CTRL-0547` (Button: Button@611), `CTRL-0548` (Button: Button@624), `CTRL-0549` (Button: setDisconnectConn(conn)} > Disconne), `CTRL-0550` (Input: Provider account identifier), `CTRL-0551` (Button: setAuthDialogConn(null)}> Cancel)

## 4. Data, Permissions & UI States
- **Authorisation:** Enforced at API (`AuthContextGuard` + `PolicyService`) and Electron main-process IPC (`LocalSqliteStore.resolveEffectiveProjectAccess`) boundaries; UI visibility never substitutes for server/main-process checks.
- **UI States Covered:** Loading (`ListStatus`/`LoadingRows`), Empty (`EmptyState`), Populated, Error (`SemanticBanner`), Offline (header badge + IndexedDB/SQLite queue), Restricted (read-only banner on expired trial/subscription), Permission Denied (fail-closed).
- **Persistence & Sync:** Native records persist centrally in PostgreSQL and locally in encrypted Desktop SQLite / Web IndexedDB via the 8-step Sync Engine; physical files remain in customer-controlled storage.

## 5. Technical Implementation & Evidence
- **Component Files:** `OrgSettingsPanels.tsx`
- **Related API Endpoints:** 334 matched endpoints (see `13-API-REGISTER.csv`).
- **Design System:** Official Ant Design `6.7.4` (`ConfigProvider` + `colorFoundation.ts`), supporting Light, Dark, and System modes.
- **Verification Evidence:** See `39-EXECUTED-TEST-RESULTS.md` and `40-SCREENSHOT-REGISTER.csv`.
