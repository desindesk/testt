# DLG-CHAT-002 — Chat Record Picker / Forward / Details / Summarise Dialogs

## 1. Page Identity
- **Page ID:** `DLG-CHAT-002`
- **Page Name:** Chat Record Picker / Forward / Details / Summarise Dialogs
- **Parent Module:** `MOD-CHAT`
- **Page Type:** Dialog
- **Purpose:** Share permission-checked record references, forward messages, inspect conversation members, and AI summarise
- **Intended Users:** Conversation Members
- **Supported Platforms:** Win,Web,MobWeb
- **Implementation Status:** `COMPLETE`
- **Specification Status:** `APPROVED AMENDMENT`

## 2. Navigation
- **Route / State Identifier:** `modal=chat_actions`
- **Entry Points:** Global shell navigation, sidebar, deep links, or parent workflow triggers (`apps/web/src/App.tsx`).
- **Back & Refresh Behaviour:** State-driven shell navigation with URL deep-link restoration on refresh and Electron Back/Forward shortcut support.

## 3. UI Structure & Interactive Controls
- **Primary Component Files:** `ChatDialogs.tsx`
- **Discovered Interactive Controls in Primary Components:** 20 controls (see `06-UI-CONTROL-INVENTORY.csv` for full per-control register).
- **Sample Controls:** `CTRL-0204` (Input: Find people), `CTRL-0205` (Input: Input@80), `CTRL-0206` (Select: Select@86), `CTRL-0207` (Select: Select@87), `CTRL-0208` (Select: Select@88), `CTRL-0209` (Button: Cancel), `CTRL-0210` (Button: Button@96), `CTRL-0211` (Input: Search), `CTRL-0212` (Button: Cancel), `CTRL-0213` (Input: Find a conversation), `CTRL-0214` (Button: Cancel), `CTRL-0215` (Input: Input@218)

## 4. Data, Permissions & UI States
- **Authorisation:** Enforced at API (`AuthContextGuard` + `PolicyService`) and Electron main-process IPC (`LocalSqliteStore.resolveEffectiveProjectAccess`) boundaries; UI visibility never substitutes for server/main-process checks.
- **UI States Covered:** Loading (`ListStatus`/`LoadingRows`), Empty (`EmptyState`), Populated, Error (`SemanticBanner`), Offline (header badge + IndexedDB/SQLite queue), Restricted (read-only banner on expired trial/subscription), Permission Denied (fail-closed).
- **Persistence & Sync:** Native records persist centrally in PostgreSQL and locally in encrypted Desktop SQLite / Web IndexedDB via the 8-step Sync Engine; physical files remain in customer-controlled storage.

## 5. Technical Implementation & Evidence
- **Component Files:** `ChatDialogs.tsx`
- **Related API Endpoints:** 28 matched endpoints (see `13-API-REGISTER.csv`).
- **Design System:** Official Ant Design `6.7.4` (`ConfigProvider` + `colorFoundation.ts`), supporting Light, Dark, and System modes.
- **Verification Evidence:** See `39-EXECUTED-TEST-RESULTS.md` and `40-SCREENSHOT-REGISTER.csv`.
