# DLG-HDR-001 — Profile Trigger Popover Menu

## 1. Page Identity
- **Page ID:** `DLG-HDR-001`
- **Page Name:** Profile Trigger Popover Menu
- **Parent Module:** `MOD-B`
- **Page Type:** Popover
- **Purpose:** 260-280px menu with Name, Email, My Profile, Settings, inline Theme switcher (Light/Dark/System), Help & Guide, Sign Out
- **Intended Users:** Authenticated Account
- **Supported Platforms:** Win,Web,MobWeb
- **Implementation Status:** `COMPLETE`
- **Specification Status:** `APPROVED AMENDMENT`

## 2. Navigation
- **Route / State Identifier:** `popover=profile_menu`
- **Entry Points:** Global shell navigation, sidebar, deep links, or parent workflow triggers (`apps/web/src/App.tsx`).
- **Back & Refresh Behaviour:** State-driven shell navigation with URL deep-link restoration on refresh and Electron Back/Forward shortcut support.

## 3. UI Structure & Interactive Controls
- **Primary Component Files:** `GlobalHeader.tsx`
- **Discovered Interactive Controls in Primary Components:** 5 controls (see `06-UI-CONTROL-INVENTORY.csv` for full per-control register).
- **Sample Controls:** `CTRL-0877` (Button: Menu), `CTRL-0878` (Button: onNavigateTopNav('home')}>), `CTRL-0879` (Button: onNavigateTopNav?.(item.id)}>), `CTRL-0880` (Button: global-notifications-button), `CTRL-0881` (button: onChangeAppearance(mode)}>)

## 4. Data, Permissions & UI States
- **Authorisation:** Enforced at API (`AuthContextGuard` + `PolicyService`) and Electron main-process IPC (`LocalSqliteStore.resolveEffectiveProjectAccess`) boundaries; UI visibility never substitutes for server/main-process checks.
- **UI States Covered:** Loading (`ListStatus`/`LoadingRows`), Empty (`EmptyState`), Populated, Error (`SemanticBanner`), Offline (header badge + IndexedDB/SQLite queue), Restricted (read-only banner on expired trial/subscription), Permission Denied (fail-closed).
- **Persistence & Sync:** Native records persist centrally in PostgreSQL and locally in encrypted Desktop SQLite / Web IndexedDB via the 8-step Sync Engine; physical files remain in customer-controlled storage.

## 5. Technical Implementation & Evidence
- **Component Files:** `GlobalHeader.tsx`
- **Related API Endpoints:** 59 matched endpoints (see `13-API-REGISTER.csv`).
- **Design System:** Official Ant Design `6.7.4` (`ConfigProvider` + `colorFoundation.ts`), supporting Light, Dark, and System modes.
- **Verification Evidence:** See `39-EXECUTED-TEST-RESULTS.md` and `40-SCREENSHOT-REGISTER.csv`.
