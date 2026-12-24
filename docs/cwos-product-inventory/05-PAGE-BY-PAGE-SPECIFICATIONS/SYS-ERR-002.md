# SYS-ERR-002 — Offline & Reconnection Status Indicator

## 1. Page Identity
- **Page ID:** `SYS-ERR-002`
- **Page Name:** Offline & Reconnection Status Indicator
- **Parent Module:** `MOD-W`
- **Page Type:** System Screen
- **Purpose:** Conditional Offline badge in header, offline lease countdown, and 401 auth_expired pause/recovery banner
- **Intended Users:** Offline / Reconnecting Users
- **Supported Platforms:** Win,Web,MobWeb
- **Implementation Status:** `COMPLETE`
- **Specification Status:** `LOCKED`

## 2. Navigation
- **Route / State Identifier:** `state=offline`
- **Entry Points:** Global shell navigation, sidebar, deep links, or parent workflow triggers (`apps/web/src/App.tsx`).
- **Back & Refresh Behaviour:** State-driven shell navigation with URL deep-link restoration on refresh and Electron Back/Forward shortcut support.

## 3. UI Structure & Interactive Controls
- **Primary Component Files:** `GlobalHeader.tsx; App.tsx`
- **Discovered Interactive Controls in Primary Components:** 38 controls (see `06-UI-CONTROL-INVENTORY.csv` for full per-control register).
- **Sample Controls:** `CTRL-0877` (Button: Menu), `CTRL-0878` (Button: onNavigateTopNav('home')}>), `CTRL-0879` (Button: onNavigateTopNav?.(item.id)}>), `CTRL-0880` (Button: global-notifications-button), `CTRL-0881` (button: onChangeAppearance(mode)}>), `CTRL-0997` (Button: setStage('entry')}> Return to Sign ), `CTRL-0998` (Button: void handleSignOut()}> Sign out), `CTRL-0999` (Button: void handleSignOut()}> Sign out), `CTRL-1000` (Button: deeplink-go-home-btn), `CTRL-1001` (Button: void handleRetryQuarantinedItem(q)}), `CTRL-1002` (Button: void handleDiscardQuarantinedItem(q), `CTRL-1003` (Button: setRoute()}> Back to Projects)

## 4. Data, Permissions & UI States
- **Authorisation:** Enforced at API (`AuthContextGuard` + `PolicyService`) and Electron main-process IPC (`LocalSqliteStore.resolveEffectiveProjectAccess`) boundaries; UI visibility never substitutes for server/main-process checks.
- **UI States Covered:** Loading (`ListStatus`/`LoadingRows`), Empty (`EmptyState`), Populated, Error (`SemanticBanner`), Offline (header badge + IndexedDB/SQLite queue), Restricted (read-only banner on expired trial/subscription), Permission Denied (fail-closed).
- **Persistence & Sync:** Native records persist centrally in PostgreSQL and locally in encrypted Desktop SQLite / Web IndexedDB via the 8-step Sync Engine; physical files remain in customer-controlled storage.

## 5. Technical Implementation & Evidence
- **Component Files:** `GlobalHeader.tsx; App.tsx`
- **Related API Endpoints:** 9 matched endpoints (see `13-API-REGISTER.csv`).
- **Design System:** Official Ant Design `6.7.4` (`ConfigProvider` + `colorFoundation.ts`), supporting Light, Dark, and System modes.
- **Verification Evidence:** See `39-EXECUTED-TEST-RESULTS.md` and `40-SCREENSHOT-REGISTER.csv`.
