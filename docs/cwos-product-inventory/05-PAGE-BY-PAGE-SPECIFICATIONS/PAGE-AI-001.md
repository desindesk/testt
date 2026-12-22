# PAGE-AI-001 — AI & Search Window

## 1. Page Identity
- **Page ID:** `PAGE-AI-001`
- **Page Name:** AI & Search Window
- **Parent Module:** `MOD-U`
- **Page Type:** Full Page
- **Purpose:** Full ChatGPT-style Ask & Search workspace with 64px sidebar, conversation pinning, history search, source citations, attachments
- **Intended Users:** All active Members
- **Supported Platforms:** Win,Web,MobWeb
- **Implementation Status:** `PARTIAL`
- **Specification Status:** `APPROVED AMENDMENT`

## 2. Navigation
- **Route / State Identifier:** `view=ask_search`
- **Entry Points:** Global shell navigation, sidebar, deep links, or parent workflow triggers (`apps/web/src/App.tsx`).
- **Back & Refresh Behaviour:** State-driven shell navigation with URL deep-link restoration on refresh and Electron Back/Forward shortcut support.

## 3. UI Structure & Interactive Controls
- **Primary Component Files:** `AiSearchWindow.tsx`
- **Discovered Interactive Controls in Primary Components:** 22 controls (see `06-UI-CONTROL-INVENTORY.csv` for full per-control register).
- **Sample Controls:** `CTRL-0845` (Button: } onClick= > AI &amp; Search s` : '), `CTRL-0846` (Input: Input@441), `CTRL-0847` (Button: Actions for ${conv.title}), `CTRL-0848` (Button: Toggle sidebar), `CTRL-0849` (Button: } data-testid="ai-header-home" onCl), `CTRL-0850` (Button: Button@563), `CTRL-0851` (Button: Minimize AI window), `CTRL-0852` (Button: ai-window-maximize), `CTRL-0853` (Button: Close AI window), `CTRL-0854` (Button: CWOS AI), `CTRL-0855` (Button: New Chat), `CTRL-0856` (Button: Conversation History)

## 4. Data, Permissions & UI States
- **Authorisation:** Enforced at API (`AuthContextGuard` + `PolicyService`) and Electron main-process IPC (`LocalSqliteStore.resolveEffectiveProjectAccess`) boundaries; UI visibility never substitutes for server/main-process checks.
- **UI States Covered:** Loading (`ListStatus`/`LoadingRows`), Empty (`EmptyState`), Populated, Error (`SemanticBanner`), Offline (header badge + IndexedDB/SQLite queue), Restricted (read-only banner on expired trial/subscription), Permission Denied (fail-closed).
- **Persistence & Sync:** Native records persist centrally in PostgreSQL and locally in encrypted Desktop SQLite / Web IndexedDB via the 8-step Sync Engine; physical files remain in customer-controlled storage.

## 5. Technical Implementation & Evidence
- **Component Files:** `AiSearchWindow.tsx`
- **Related API Endpoints:** 333 matched endpoints (see `13-API-REGISTER.csv`).
- **Design System:** Official Ant Design `6.7.4` (`ConfigProvider` + `colorFoundation.ts`), supporting Light, Dark, and System modes.
- **Verification Evidence:** See `39-EXECUTED-TEST-RESULTS.md` and `40-SCREENSHOT-REGISTER.csv`.
