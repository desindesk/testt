# PAGE-LIB-001 — Organisation Library

## 1. Page Identity
- **Page ID:** `PAGE-LIB-001`
- **Page Name:** Organisation Library
- **Parent Module:** `MOD-N`
- **Page Type:** Full Page
- **Purpose:** Shared Organisation master reference files backed by real storage; Copy-First to Project, master protection, Needs Attention
- **Intended Users:** All active Members (Admin/Owner manage)
- **Supported Platforms:** Win,Web,MobWeb
- **Implementation Status:** `COMPLETE`
- **Specification Status:** `LOCKED`

## 2. Navigation
- **Route / State Identifier:** `view=library`
- **Entry Points:** Global shell navigation, sidebar, deep links, or parent workflow triggers (`apps/web/src/App.tsx`).
- **Back & Refresh Behaviour:** State-driven shell navigation with URL deep-link restoration on refresh and Electron Back/Forward shortcut support.

## 3. UI Structure & Interactive Controls
- **Primary Component Files:** `LibraryView.tsx`
- **Discovered Interactive Controls in Primary Components:** 39 controls (see `06-UI-CONTROL-INVENTORY.csv` for full per-control register).
- **Sample Controls:** `CTRL-0480` (Input: Edit description for ${entry.displa), `CTRL-0481` (Input: Search Library), `CTRL-0482` (Button: setSearchQuery('')}> Clear), `CTRL-0483` (Button: setNeedsAttentionActive((v) => !v)}), `CTRL-0484` (Button: } > + Add ▾), `CTRL-0485` (Button: Button@981), `CTRL-0486` (Button: Button@991), `CTRL-0487` (Button: library-new-folder-btn), `CTRL-0488` (Button: } > View ▾), `CTRL-0489` (Button: Button@1090), `CTRL-0490` (Checkbox: Checkbox@1104), `CTRL-0491` (Button: setNeedsAttentionActive(false)}> Ba)

## 4. Data, Permissions & UI States
- **Authorisation:** Enforced at API (`AuthContextGuard` + `PolicyService`) and Electron main-process IPC (`LocalSqliteStore.resolveEffectiveProjectAccess`) boundaries; UI visibility never substitutes for server/main-process checks.
- **UI States Covered:** Loading (`ListStatus`/`LoadingRows`), Empty (`EmptyState`), Populated, Error (`SemanticBanner`), Offline (header badge + IndexedDB/SQLite queue), Restricted (read-only banner on expired trial/subscription), Permission Denied (fail-closed).
- **Persistence & Sync:** Native records persist centrally in PostgreSQL and locally in encrypted Desktop SQLite / Web IndexedDB via the 8-step Sync Engine; physical files remain in customer-controlled storage.

## 5. Technical Implementation & Evidence
- **Component Files:** `LibraryView.tsx`
- **Related API Endpoints:** 175 matched endpoints (see `13-API-REGISTER.csv`).
- **Design System:** Official Ant Design `6.7.4` (`ConfigProvider` + `colorFoundation.ts`), supporting Light, Dark, and System modes.
- **Verification Evidence:** See `39-EXECUTED-TEST-RESULTS.md` and `40-SCREENSHOT-REGISTER.csv`.
