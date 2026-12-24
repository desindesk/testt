# PAGE-PPL-001 — People & Organisation Teams

## 1. Page Identity
- **Page ID:** `PAGE-PPL-001`
- **Page Name:** People & Organisation Teams
- **Parent Module:** `MOD-P`
- **Page Type:** Full Page
- **Purpose:** Active Members directory, Manage Members (Admin/Owner), Invitations, Former Members, and Organisation Teams
- **Intended Users:** All active Members (Admin/Owner manage)
- **Supported Platforms:** Win,Web,MobWeb
- **Implementation Status:** `COMPLETE`
- **Specification Status:** `LOCKED`

## 2. Navigation
- **Route / State Identifier:** `view=people`
- **Entry Points:** Global shell navigation, sidebar, deep links, or parent workflow triggers (`apps/web/src/App.tsx`).
- **Back & Refresh Behaviour:** State-driven shell navigation with URL deep-link restoration on refresh and Electron Back/Forward shortcut support.

## 3. UI Structure & Interactive Controls
- **Primary Component Files:** `PeopleWorkspace.tsx`
- **Discovered Interactive Controls in Primary Components:** 32 controls (see `06-UI-CONTROL-INVENTORY.csv` for full per-control register).
- **Sample Controls:** `CTRL-0398` (Button: setMainTab('members')} > ← Back to ), `CTRL-0399` (Button: manage-members-btn), `CTRL-0400` (Tabs: Tabs@524), `CTRL-0401` (button: member-row-${m.membershipId}), `CTRL-0402` (Button: setSelectedMemberId(null)}> Close), `CTRL-0403` (Tabs: Tabs@751), `CTRL-0404` (Button: } > Invite Member), `CTRL-0405` (Button: Button@821), `CTRL-0406` (Button: Button@839), `CTRL-0407` (Button: Button@897), `CTRL-0408` (Button: Button@913), `CTRL-0409` (Button: Button@970)

## 4. Data, Permissions & UI States
- **Authorisation:** Enforced at API (`AuthContextGuard` + `PolicyService`) and Electron main-process IPC (`LocalSqliteStore.resolveEffectiveProjectAccess`) boundaries; UI visibility never substitutes for server/main-process checks.
- **UI States Covered:** Loading (`ListStatus`/`LoadingRows`), Empty (`EmptyState`), Populated, Error (`SemanticBanner`), Offline (header badge + IndexedDB/SQLite queue), Restricted (read-only banner on expired trial/subscription), Permission Denied (fail-closed).
- **Persistence & Sync:** Native records persist centrally in PostgreSQL and locally in encrypted Desktop SQLite / Web IndexedDB via the 8-step Sync Engine; physical files remain in customer-controlled storage.

## 5. Technical Implementation & Evidence
- **Component Files:** `PeopleWorkspace.tsx`
- **Related API Endpoints:** 334 matched endpoints (see `13-API-REGISTER.csv`).
- **Design System:** Official Ant Design `6.7.4` (`ConfigProvider` + `colorFoundation.ts`), supporting Light, Dark, and System modes.
- **Verification Evidence:** See `39-EXECUTED-TEST-RESULTS.md` and `40-SCREENSHOT-REGISTER.csv`.
