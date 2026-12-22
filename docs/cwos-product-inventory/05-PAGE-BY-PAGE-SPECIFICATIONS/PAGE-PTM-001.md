# PAGE-PTM-001 — Project Team & Access

## 1. Page Identity
- **Page ID:** `PAGE-PTM-001`
- **Page Name:** Project Team & Access
- **Parent Module:** `MOD-P`
- **Page Type:** Subpage
- **Purpose:** Project Members, Linked Organisation Teams, Project Groups, and effective permission management
- **Intended Users:** Project View/Edit/Full
- **Supported Platforms:** Win,Web,MobWeb
- **Implementation Status:** `COMPLETE`
- **Specification Status:** `LOCKED`

## 2. Navigation
- **Route / State Identifier:** `project/:id/team`
- **Entry Points:** Global shell navigation, sidebar, deep links, or parent workflow triggers (`apps/web/src/App.tsx`).
- **Back & Refresh Behaviour:** State-driven shell navigation with URL deep-link restoration on refresh and Electron Back/Forward shortcut support.

## 3. UI Structure & Interactive Controls
- **Primary Component Files:** `ProjectTeamWorkspace.tsx`
- **Discovered Interactive Controls in Primary Components:** 40 controls (see `06-UI-CONTROL-INVENTORY.csv` for full per-control register).
- **Sample Controls:** `CTRL-0676` (Button: add-project-team-members-btn), `CTRL-0677` (Button: add-project-linked-team-btn), `CTRL-0678` (Button: new-project-group-btn), `CTRL-0679` (Button: setAccessDialogOpen(true)} > Manage), `CTRL-0680` (Button: remove-team-member-${member.members), `CTRL-0681` (button: button@334), `CTRL-0682` (Select: Access level for team ${team.name}), `CTRL-0683` (Select: Select@372), `CTRL-0684` (Select: Select@373), `CTRL-0685` (Button: setUnlinkTarget(team)} > Remove), `CTRL-0686` (Button: Button@461), `CTRL-0687` (Button: setDeleteGroupTarget(grp)} > Delete)

## 4. Data, Permissions & UI States
- **Authorisation:** Enforced at API (`AuthContextGuard` + `PolicyService`) and Electron main-process IPC (`LocalSqliteStore.resolveEffectiveProjectAccess`) boundaries; UI visibility never substitutes for server/main-process checks.
- **UI States Covered:** Loading (`ListStatus`/`LoadingRows`), Empty (`EmptyState`), Populated, Error (`SemanticBanner`), Offline (header badge + IndexedDB/SQLite queue), Restricted (read-only banner on expired trial/subscription), Permission Denied (fail-closed).
- **Persistence & Sync:** Native records persist centrally in PostgreSQL and locally in encrypted Desktop SQLite / Web IndexedDB via the 8-step Sync Engine; physical files remain in customer-controlled storage.

## 5. Technical Implementation & Evidence
- **Component Files:** `ProjectTeamWorkspace.tsx`
- **Related API Endpoints:** 334 matched endpoints (see `13-API-REGISTER.csv`).
- **Design System:** Official Ant Design `6.7.4` (`ConfigProvider` + `colorFoundation.ts`), supporting Light, Dark, and System modes.
- **Verification Evidence:** See `39-EXECUTED-TEST-RESULTS.md` and `40-SCREENSHOT-REGISTER.csv`.
