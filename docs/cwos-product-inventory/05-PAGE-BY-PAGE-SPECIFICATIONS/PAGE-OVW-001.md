# PAGE-OVW-001 — Project Overview

## 1. Page Identity
- **Page ID:** `PAGE-OVW-001`
- **Page Name:** Project Overview
- **Parent Module:** `MOD-G`
- **Page Type:** Full Page
- **Purpose:** Project About rich-text, Project Notes with Categories & manual ordering, and Project Documents preview/browser
- **Intended Users:** Project View/Edit/Full
- **Supported Platforms:** Win,Web,MobWeb
- **Implementation Status:** `COMPLETE`
- **Specification Status:** `LOCKED`

## 2. Navigation
- **Route / State Identifier:** `project/:id/overview`
- **Entry Points:** Global shell navigation, sidebar, deep links, or parent workflow triggers (`apps/web/src/App.tsx`).
- **Back & Refresh Behaviour:** State-driven shell navigation with URL deep-link restoration on refresh and Electron Back/Forward shortcut support.

## 3. UI Structure & Interactive Controls
- **Primary Component Files:** `ProjectOverviewView.tsx`
- **Discovered Interactive Controls in Primary Components:** 57 controls (see `06-UI-CONTROL-INVENTORY.csv` for full per-control register).
- **Sample Controls:** `CTRL-0596` (Button: void onResolveConflict(c.conflictId), `CTRL-0597` (Button: void onResolveConflict(c.conflictId), `CTRL-0598` (Button: ← Back to Notes), `CTRL-0599` (Input: Input@779), `CTRL-0600` (Select: note-category-select), `CTRL-0601` (Select: Select@851), `CTRL-0602` (Select: Select@853), `CTRL-0603` (Select: Select@857), `CTRL-0604` (Input: New Category name), `CTRL-0605` (Button: void handleCreateCategoryInline('ed), `CTRL-0606` (Button: setAddingCategoryInEditor(false)}> ), `CTRL-0607` (Button: setAttachmentMenuOpen((o) => !o)} >)

## 4. Data, Permissions & UI States
- **Authorisation:** Enforced at API (`AuthContextGuard` + `PolicyService`) and Electron main-process IPC (`LocalSqliteStore.resolveEffectiveProjectAccess`) boundaries; UI visibility never substitutes for server/main-process checks.
- **UI States Covered:** Loading (`ListStatus`/`LoadingRows`), Empty (`EmptyState`), Populated, Error (`SemanticBanner`), Offline (header badge + IndexedDB/SQLite queue), Restricted (read-only banner on expired trial/subscription), Permission Denied (fail-closed).
- **Persistence & Sync:** Native records persist centrally in PostgreSQL and locally in encrypted Desktop SQLite / Web IndexedDB via the 8-step Sync Engine; physical files remain in customer-controlled storage.

## 5. Technical Implementation & Evidence
- **Component Files:** `ProjectOverviewView.tsx`
- **Related API Endpoints:** 48 matched endpoints (see `13-API-REGISTER.csv`).
- **Design System:** Official Ant Design `6.7.4` (`ConfigProvider` + `colorFoundation.ts`), supporting Light, Dark, and System modes.
- **Verification Evidence:** See `39-EXECUTED-TEST-RESULTS.md` and `40-SCREENSHOT-REGISTER.csv`.
