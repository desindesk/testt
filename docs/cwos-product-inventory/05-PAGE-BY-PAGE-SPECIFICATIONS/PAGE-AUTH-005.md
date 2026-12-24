# PAGE-AUTH-005 — Invitation Acceptance

## 1. Page Identity
- **Page ID:** `PAGE-AUTH-005`
- **Page Name:** Invitation Acceptance
- **Parent Module:** `MOD-A`
- **Page Type:** Full Page
- **Purpose:** Privacy-preserving invitation review, mismatch/collision/active-org handling, and acceptance
- **Intended Users:** Invited users
- **Supported Platforms:** Win,Web,MobWeb
- **Implementation Status:** `COMPLETE`
- **Specification Status:** `LOCKED`

## 2. Navigation
- **Route / State Identifier:** `/invite/:token | stage=invite`
- **Entry Points:** Global shell navigation, sidebar, deep links, or parent workflow triggers (`apps/web/src/App.tsx`).
- **Back & Refresh Behaviour:** State-driven shell navigation with URL deep-link restoration on refresh and Electron Back/Forward shortcut support.

## 3. UI Structure & Interactive Controls
- **Primary Component Files:** `PreHomeFlow.tsx`
- **Discovered Interactive Controls in Primary Components:** 24 controls (see `06-UI-CONTROL-INVENTORY.csv` for full per-control register).
- **Sample Controls:** `CTRL-0430` (Button: Cancel browser sign-in), `CTRL-0431` (Button: onProviderContinue('google')} >), `CTRL-0432` (Button: onProviderContinue('microsoft')} >), `CTRL-0433` (Input: Input@288), `CTRL-0434` (Checkbox: signup-terms-checkbox), `CTRL-0435` (Checkbox: signup-marketing-checkbox), `CTRL-0436` (Button: auth-email-submit), `CTRL-0437` (Button: Forgot password?), `CTRL-0438` (Button: void onSubmitToken(devVerificationC), `CTRL-0439` (Button: Verify email), `CTRL-0440` (Button: void onResend()} > Resend verificat), `CTRL-0441` (Button: void onRecheck()} > I&apos;ve verif)

## 4. Data, Permissions & UI States
- **Authorisation:** Enforced at API (`AuthContextGuard` + `PolicyService`) and Electron main-process IPC (`LocalSqliteStore.resolveEffectiveProjectAccess`) boundaries; UI visibility never substitutes for server/main-process checks.
- **UI States Covered:** Loading (`ListStatus`/`LoadingRows`), Empty (`EmptyState`), Populated, Error (`SemanticBanner`), Offline (header badge + IndexedDB/SQLite queue), Restricted (read-only banner on expired trial/subscription), Permission Denied (fail-closed).
- **Persistence & Sync:** Native records persist centrally in PostgreSQL and locally in encrypted Desktop SQLite / Web IndexedDB via the 8-step Sync Engine; physical files remain in customer-controlled storage.

## 5. Technical Implementation & Evidence
- **Component Files:** `PreHomeFlow.tsx`
- **Related API Endpoints:** 334 matched endpoints (see `13-API-REGISTER.csv`).
- **Design System:** Official Ant Design `6.7.4` (`ConfigProvider` + `colorFoundation.ts`), supporting Light, Dark, and System modes.
- **Verification Evidence:** See `39-EXECUTED-TEST-RESULTS.md` and `40-SCREENSHOT-REGISTER.csv`.
