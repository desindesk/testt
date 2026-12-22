# PAGE-CHAT-001 — Chat Workspace

## 1. Page Identity
- **Page ID:** `PAGE-CHAT-001`
- **Page Name:** Chat Workspace
- **Parent Module:** `MOD-CHAT`
- **Page Type:** Full Page
- **Purpose:** Approved internal Chat (Direct, Group, Project, Team conversations), real-time stream, attachments, reactions, record sharing
- **Intended Users:** Conversation Members Only
- **Supported Platforms:** Win,Web,MobWeb
- **Implementation Status:** `COMPLETE`
- **Specification Status:** `APPROVED AMENDMENT`

## 2. Navigation
- **Route / State Identifier:** `view=chat`
- **Entry Points:** Global shell navigation, sidebar, deep links, or parent workflow triggers (`apps/web/src/App.tsx`).
- **Back & Refresh Behaviour:** State-driven shell navigation with URL deep-link restoration on refresh and Electron Back/Forward shortcut support.

## 3. UI Structure & Interactive Controls
- **Primary Component Files:** `ChatWorkspace.tsx; ChatComposer.tsx`
- **Discovered Interactive Controls in Primary Components:** 29 controls (see `06-UI-CONTROL-INVENTORY.csv` for full per-control register).
- **Sample Controls:** `CTRL-0195` (Button: Cancel (Esc)), `CTRL-0196` (Button: setMenu(menu === 'attach' ? null : ), `CTRL-0197` (button: }>Upload a file), `CTRL-0198` (button: }>Share from Creative Work OS), `CTRL-0199` (Button: setMenu(menu === 'emoji' ? null : '), `CTRL-0200` (Button: insert(emoji)}>), `CTRL-0201` (Input: Input@238), `CTRL-0202` (Button: Button@275), `CTRL-0203` (input: input@279), `CTRL-0227` (button: chat-conversation), `CTRL-0228` (Button: setCreating(true)}> New), `CTRL-0229` (Input: Input@195)

## 4. Data, Permissions & UI States
- **Authorisation:** Enforced at API (`AuthContextGuard` + `PolicyService`) and Electron main-process IPC (`LocalSqliteStore.resolveEffectiveProjectAccess`) boundaries; UI visibility never substitutes for server/main-process checks.
- **UI States Covered:** Loading (`ListStatus`/`LoadingRows`), Empty (`EmptyState`), Populated, Error (`SemanticBanner`), Offline (header badge + IndexedDB/SQLite queue), Restricted (read-only banner on expired trial/subscription), Permission Denied (fail-closed).
- **Persistence & Sync:** Native records persist centrally in PostgreSQL and locally in encrypted Desktop SQLite / Web IndexedDB via the 8-step Sync Engine; physical files remain in customer-controlled storage.

## 5. Technical Implementation & Evidence
- **Component Files:** `ChatWorkspace.tsx; ChatComposer.tsx`
- **Related API Endpoints:** 28 matched endpoints (see `13-API-REGISTER.csv`).
- **Design System:** Official Ant Design `6.7.4` (`ConfigProvider` + `colorFoundation.ts`), supporting Light, Dark, and System modes.
- **Verification Evidence:** See `39-EXECUTED-TEST-RESULTS.md` and `40-SCREENSHOT-REGISTER.csv`.
