# PAGE-ADMIN-001 — CWOS Control Center (21 Modules)

## 1. Page Identity
- **Page ID:** `PAGE-ADMIN-001`
- **Page Name:** CWOS Control Center (21 Modules)
- **Parent Module:** `MOD-Y`
- **Page Type:** Full Page
- **Purpose:** Internal platform operations workspace with MFA gate, role-restricted sidebar (21 modules), Privacy Boundary alert, and Founder KPI cards (20 modules empty placeholder)
- **Intended Users:** Internal Platform Staff
- **Supported Platforms:** Web (Standalone component)
- **Implementation Status:** `UI ONLY`
- **Specification Status:** `APPROVED AMENDMENT`

## 2. Navigation
- **Route / State Identifier:** `Unmounted component`
- **Entry Points:** Global shell navigation, sidebar, deep links, or parent workflow triggers (`apps/web/src/App.tsx`).
- **Back & Refresh Behaviour:** State-driven shell navigation with URL deep-link restoration on refresh and Electron Back/Forward shortcut support.

## 3. UI Structure & Interactive Controls
- **Primary Component Files:** `ControlCenterWorkspace.tsx`
- **Discovered Interactive Controls in Primary Components:** 0 controls (see `06-UI-CONTROL-INVENTORY.csv` for full per-control register).
- **Sample Controls:** See parent shell / `App.tsx`

## 4. Data, Permissions & UI States
- **Authorisation:** Enforced at API (`AuthContextGuard` + `PolicyService`) and Electron main-process IPC (`LocalSqliteStore.resolveEffectiveProjectAccess`) boundaries; UI visibility never substitutes for server/main-process checks.
- **UI States Covered:** Loading (`ListStatus`/`LoadingRows`), Empty (`EmptyState`), Populated, Error (`SemanticBanner`), Offline (header badge + IndexedDB/SQLite queue), Restricted (read-only banner on expired trial/subscription), Permission Denied (fail-closed).
- **Persistence & Sync:** Native records persist centrally in PostgreSQL and locally in encrypted Desktop SQLite / Web IndexedDB via the 8-step Sync Engine; physical files remain in customer-controlled storage.

## 5. Technical Implementation & Evidence
- **Component Files:** `ControlCenterWorkspace.tsx`
- **Related API Endpoints:** 39 matched endpoints (see `13-API-REGISTER.csv`).
- **Design System:** Official Ant Design `6.7.4` (`ConfigProvider` + `colorFoundation.ts`), supporting Light, Dark, and System modes.
- **Verification Evidence:** See `39-EXECUTED-TEST-RESULTS.md` and `40-SCREENSHOT-REGISTER.csv`.
