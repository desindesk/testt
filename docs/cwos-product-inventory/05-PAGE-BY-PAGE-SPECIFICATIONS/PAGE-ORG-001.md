# PAGE-ORG-001 — Organisation Settings

## 1. Page Identity
- **Page ID:** `PAGE-ORG-001`
- **Page Name:** Organisation Settings
- **Parent Module:** `MOD-S`
- **Page Type:** Full Page
- **Purpose:** Admin/Owner settings hub with General, Connections, Subscription & Billing, and Organisation Management tabs
- **Intended Users:** Admin / Owner / Primary Owner
- **Supported Platforms:** Win,Web,MobWeb
- **Implementation Status:** `COMPLETE`
- **Specification Status:** `LOCKED`

## 2. Navigation
- **Route / State Identifier:** `view=org_settings`
- **Entry Points:** Global shell navigation, sidebar, deep links, or parent workflow triggers (`apps/web/src/App.tsx`).
- **Back & Refresh Behaviour:** State-driven shell navigation with URL deep-link restoration on refresh and Electron Back/Forward shortcut support.

## 3. UI Structure & Interactive Controls
- **Primary Component Files:** `OrgSettingsPanels.tsx; MvpSettingsAndExportPanels.tsx`
- **Discovered Interactive Controls in Primary Components:** 34 controls (see `06-UI-CONTROL-INVENTORY.csv` for full per-control register).
- **Sample Controls:** `CTRL-0519` (Button: Button@91), `CTRL-0520` (Button: Button@104), `CTRL-0521` (Button: Button@237), `CTRL-0522` (Button: Button@270), `CTRL-0523` (Button: Close), `CTRL-0524` (Button: setPrepared(true)}> Prepare Export), `CTRL-0525` (Button: Button@401), `CTRL-0526` (Button: setSecurityNotice('Password change ), `CTRL-0527` (Button: setSecurityNotice('Deliberate Googl), `CTRL-0528` (Button: setSecurityNotice('Deliberate Micro), `CTRL-0529` (Button: Export My Data), `CTRL-0530` (Button: Leave)

## 4. Data, Permissions & UI States
- **Authorisation:** Enforced at API (`AuthContextGuard` + `PolicyService`) and Electron main-process IPC (`LocalSqliteStore.resolveEffectiveProjectAccess`) boundaries; UI visibility never substitutes for server/main-process checks.
- **UI States Covered:** Loading (`ListStatus`/`LoadingRows`), Empty (`EmptyState`), Populated, Error (`SemanticBanner`), Offline (header badge + IndexedDB/SQLite queue), Restricted (read-only banner on expired trial/subscription), Permission Denied (fail-closed).
- **Persistence & Sync:** Native records persist centrally in PostgreSQL and locally in encrypted Desktop SQLite / Web IndexedDB via the 8-step Sync Engine; physical files remain in customer-controlled storage.

## 5. Technical Implementation & Evidence
- **Component Files:** `OrgSettingsPanels.tsx; MvpSettingsAndExportPanels.tsx`
- **Related API Endpoints:** 334 matched endpoints (see `13-API-REGISTER.csv`).
- **Design System:** Official Ant Design `6.7.4` (`ConfigProvider` + `colorFoundation.ts`), supporting Light, Dark, and System modes.
- **Verification Evidence:** See `39-EXECUTED-TEST-RESULTS.md` and `40-SCREENSHOT-REGISTER.csv`.
