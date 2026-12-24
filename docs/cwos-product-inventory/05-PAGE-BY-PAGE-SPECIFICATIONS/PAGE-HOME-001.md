# PAGE-HOME-001 — Home Hub (Adaptive Home)

## 1. Page Identity
- **Page ID:** `PAGE-HOME-001`
- **Page Name:** Home Hub (Adaptive Home)
- **Parent Module:** `MOD-B`
- **Page Type:** Full Page
- **Purpose:** Standalone calm landing page with personalised time-of-day greeting, Ask/Search composer, and 5 authorised Home shortcuts (My Work, Projects, Library, Chat, Connections & Storage)
- **Intended Users:** All active Members
- **Supported Platforms:** Win,Web,MobWeb
- **Implementation Status:** `COMPLETE`
- **Specification Status:** `APPROVED AMENDMENT`

## 2. Navigation
- **Route / State Identifier:** `view=home`
- **Entry Points:** Global shell navigation, sidebar, deep links, or parent workflow triggers (`apps/web/src/App.tsx`).
- **Back & Refresh Behaviour:** State-driven shell navigation with URL deep-link restoration on refresh and Electron Back/Forward shortcut support.

## 3. UI Structure & Interactive Controls
- **Primary Component Files:** `HomeHub.tsx; AdaptiveHome.tsx`
- **Discovered Interactive Controls in Primary Components:** 6 controls (see `06-UI-CONTROL-INVENTORY.csv` for full per-control register).
- **Sample Controls:** `CTRL-0841` (Button: Continue your conversation:), `CTRL-0842` (Button: Review subscription →), `CTRL-0843` (Button: Close conversation), `CTRL-0844` (Button: home-dest-${dest.id}), `CTRL-0882` (Button: Review subscription →), `CTRL-0883` (Button: home-dest-${dest.id})

## 4. Data, Permissions & UI States
- **Authorisation:** Enforced at API (`AuthContextGuard` + `PolicyService`) and Electron main-process IPC (`LocalSqliteStore.resolveEffectiveProjectAccess`) boundaries; UI visibility never substitutes for server/main-process checks.
- **UI States Covered:** Loading (`ListStatus`/`LoadingRows`), Empty (`EmptyState`), Populated, Error (`SemanticBanner`), Offline (header badge + IndexedDB/SQLite queue), Restricted (read-only banner on expired trial/subscription), Permission Denied (fail-closed).
- **Persistence & Sync:** Native records persist centrally in PostgreSQL and locally in encrypted Desktop SQLite / Web IndexedDB via the 8-step Sync Engine; physical files remain in customer-controlled storage.

## 5. Technical Implementation & Evidence
- **Component Files:** `HomeHub.tsx; AdaptiveHome.tsx`
- **Related API Endpoints:** 53 matched endpoints (see `13-API-REGISTER.csv`).
- **Design System:** Official Ant Design `6.7.4` (`ConfigProvider` + `colorFoundation.ts`), supporting Light, Dark, and System modes.
- **Verification Evidence:** See `39-EXECUTED-TEST-RESULTS.md` and `40-SCREENSHOT-REGISTER.csv`.
