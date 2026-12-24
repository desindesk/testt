# Equilibrium Enhanced v1.0 — Visual Violations Corrected & Remaining Gaps

## 1. Visual Violations Corrected

1. **Competing Package & Variable Namespace Removed (`--dd-*`, `@desindesk/ui`):**
   - Removed `@desindesk/ui` dependency and replaced `--dd-*` variables across `packages/ui/src/tokens/tokens.css` and `packages/ui/src/shell/AskSearchComposer.tsx` (`--cw-home-search-max-width`).
2. **Ant Design v6 Primary Button Carbon Override Fixed (`packages/ui/src/tokens/tokens.css`):**
   - Live browser screenshot verification caught that AntD v6's `.ant-btn-variant-solid.ant-btn-color-primary` inherited `token.colorPrimary` (`#5046C8` Indigo) instead of `components.Button.colorPrimary` (`#182137` Carbon). Scoped rules for `.cw-theme-equilibrium-enhanced.cw-theme-light .ant-btn-primary` (excluding `.ant-btn-dangerous`, `.cw-composer-send`, and disabled states) now enforce `#182137` / `#424956` / `#101827` in Light mode and `#E6E9F2` / `#FFFFFF` / `#CFD5E4` (`#111521` text) in Dark mode, verified in Playwright (`rgb(24, 33, 55)`).
3. **Production Theme Lock Hardened (`packages/ui/src/design-system/DesignSystemProvider.tsx`, `apps/web/src/main.tsx`, `apps/mobile/src/App.tsx`):**
   - Previous provider allowed explicit `variant`/`defaultVariant` and `usePageThemeDefault` even when `allowDevOverrides={false}`, and only applied `--cw-*` CSS vars to `<AntApp>` (missing body-mounted AntD portals). Also set `allowDevOverrides={false}` in `apps/web/src/main.tsx` after live Playwright testing proved `import.meta.env.DEV` on Vite allowed `localStorage` to flip into `cw-theme-balanced`.
4. **Home Destination Shortcuts Re-mapped to Official Spec (`packages/ui/src/shell/HomeHub.tsx`):**
   - Corrected mismatched shortcut colours (`My Work` changed to Indigo, `Projects` Blue, `Library` Green, `People` Yellow, `Contacts` Orange, `Organisation Settings` Neutral) via `--cw-tile-*` tokens.
5. **Spectral Edge Restored on Ask / Search Composer (`packages/ui/src/shell/AskSearchComposer.tsx`):**
   - Wrapped composer in `<SpectralEdge>` (`animated` on Home, `static` on compact docks/Dashboard) using the 7-stop gradient with `Sparkle` AI mark, preserving existing accessibility labels and reduced-motion deactivation. Fixed sticky z-index stacking (`.cw-bottom-composer-bar` `z-index: 15`) and bottom clearance (`padding-bottom: 92px` on `.cw-main-workspace > :first-child`).
6. **Module-Wide Hardcoded Colour Cleanup:**
   - `packages/ui/src/schedule/ScheduleWorkspace.tsx`: Replaced 107 hardcoded hex literals across Month/Week/Agenda/Filter/Reminders/Popover views with `--cw-*` semantic tokens, `Button`, `SemanticBanner`, `StatusTag`.
   - `packages/ui/src/meetings/MeetingsWorkspace.tsx`: Replaced 78 hardcoded hex literals, raw inline alerts, and raw action buttons with `--cw-*` tokens, `Button`, `SemanticBanner`, `.cw-meeting-section`.
   - `packages/ui/src/projects/ProjectDashboardView.tsx`: Replaced hardcoded chart series hexes with `--cw-chart-1..6` and `--cw-chart-unset`, migrated inline Ask `<form>` to `<AskSearchComposer variant="dashboard" />`, and standardised cards (`cw-dash-section*`), metric pills, `SemanticBanner`, and `StatusTag`.
   - `packages/ui/src/boards/VisualBoardsHome.tsx`, `VisualBoardCardRenderer.tsx`, `VisualBoardStudio.tsx`, `BoardsWorkspace.tsx`: Replaced UI chrome hexes (`#5046C8`, `#D97706`, `#182137`, `#F3F2FC`, `#F7F8FA`, `#cbd5e1`, `#1d4ed8`, `rgba(0,0,0,0.12)`) with `--cw-*` CSS variables and `SemanticBanner`, while deliberately preserving user-data colour palettes (sticky-note background colours, canvas card custom ink strokes, user swatches).
   - `packages/ui/src/projects/MvpSettingsAndExportPanels.tsx`, `apps/web/src/App.tsx`: Removed Tailwind legacy fallbacks (`#fecaca`, `#991b1b`, `#b91c1c`).
   - `packages/ui/src/components/AppearanceSwitcher.tsx`: Replaced inline SVG appearance icons with `SunIcon`, `MoonIcon`, `MonitorIcon` from `@cwos/ui`.
   - `packages/ui/src/components/OwnerExpiryReminderModal.tsx` & `Overlays.tsx`: Added WCAG 2.4.3 Tab focus trap + Escape + focus restoration, aligned Carbon backdrop `rgba(24, 33, 55, 0.45)`, and lowered dialog backdrop `z-index` to `1000` so AntD portalled dropdowns/pickers (`zIndexPopupBase: 1050`) stack above modals cleanly.

---

## 2. Explicit Dark-Mode Gaps (Part F §22)

The supplied Equilibrium Enhanced ZIP defines frozen 3-layer token objects specifically for Light Mode and uses Ant Design `theme.darkAlgorithm` + dark overrides in `tokens.css` & `theme.ts` (`buildDarkSpectrumTheme`). Remaining documented Dark-mode considerations:
1. **No Frozen Dark Semantic/Component Matrix in `tokens.ts`:** Unlike `EQUILIBRIUM_ENHANCED_FOUNDATION` / `SEMANTIC` / `COMPONENT_TOKENS` (Light), Dark Mode values reside in `buildDarkSpectrumTheme` (`theme.ts`) and `@media (prefers-color-scheme: dark)` / `[data-cwos-mode='dark']` (`tokens.css`). Any future formal Dark token freeze requires separate design-system approval.
2. **Dark Canvas Sticky Notes & User Swatches in Visual Boards (`VisualBoardCardRenderer.tsx`):** User-chosen sticky notes (`#FFF4C4`, `#FCE7F3`, `#DCFCE7`, `#E0F2FE`, `#F3E8FF`) retain pastel studio card backgrounds in Dark Mode; text inside sticky notes keeps readable dark ink (`#182137` via `--cw-sticky-text` / sticky defaults) unless per-card dark adaptation is explicitly requested as a product feature.
3. **AntD Alert/Select/DatePicker Focus Outlines in Dark Mode:** Dark mode relies on `#7971E4` focus rings (`--cw-focus-ring`) against `#111521`/`#161B2A` surfaces; full contrast verification across every dark-mode modal/popover variant beyond the captured dark screens (`PROFILE-PREFS-DARK`, `HOME-DARK`, `MYWORK-TASKS-DARK`, `MYWORK-SCHEDULE-DARK`, `PROJECT-DASHBOARD-DARK`, `ELECTRON-SIGNUP-DARK`) should be extended before general availability.

---

## 3. Remaining Non-UI Issues & Environment Constraints

1. **Legacy Worktree & Reference Directory in `npm run lint`:** `eslint .` scans `.claude/worktrees/creative-work-os-security-ee8b42/**` (3 `no-explicit-any` errors) and `design system/**` (pre-existing exported `desindesk` files: 2 errors, 1 warning), plus pre-existing unused type imports in `apps/api/src/modules/boards-pins/visual-boards.service.ts` lines 42 & 45. Running ESLint directly on all production UI/domain/desktop/mobile/design-test targets (`npx eslint packages/ui apps/web apps/mobile apps/desktop tests/unit/design-system.test.tsx`) passes with **0 errors and 0 warnings**.
2. **3 Pre-Existing E2E Test Spec Failures (Preserved Without Weakening):** Re-running the full Playwright E2E suite (`6 passed / 3 failed`) reproduced 3 pre-existing failures matching `KNOWN-ISSUES.md`:
   - `phase04-home-and-shell.spec.ts:78`: checks `.cw-org-logo` (`src="data:image/png;base64,iVBORw0KGgo="`, an invalid 8-byte truncated PNG header) which renders 0×0 (`hidden`).
   - `phase07-work-space.spec.ts:214`: strict-mode ambiguity on `getByRole('button', { name: /Plan-A01\.dwg/ })` matching both the pin button and its `⋯` menu trigger (`More actions for Plan-A01.dwg`).
   - `web-shell.spec.ts:80`: uses `getByRole('searchbox')` on `<textarea class="cw-composer-input">` (whose ARIA role is `textbox`, while the wrapping `<form>` has `role="search"`).
3. **Unverified Runtime Surfaces / Environment Blocks:**
   - **Capacitor Native Android/iOS Shell (`apps/mobile`):** `DesignSystemProvider` integration is verified via TypeScript compilation (`tsc -b apps/mobile`) and static unit test checks; no Android Emulator/iOS Simulator runtime UI capture was executed in this Windows environment.
   - **Authenticated `Local Demo` & `Standard` Electron EXEs (`npm run package:desktop` and `-- --edition=local-demo`):** Both unpacked EXEs and NSIS installers built cleanly outside the Windows AppContainer sandbox (`BypassSandbox: true`) and were verified running live with identical `apps/web/dist` assets (`index-BL9ZY4Gb.css`, `index-DeHNsu0s.js`), `window.creativeWorkDesktop` bridge, Equilibrium Enhanced Light/Dark tokens, and Chromium/Electron Home + Pre-Home screenshots (`37`, `38`, `39`, `50-electron-local-demo-light`, `50-electron-local-demo-dark`).
   - **Web Clipper Extension Popup (`apps/web-clipper/popup.html`):** Visual styles updated to Equilibrium Enhanced Light tokens & Inter font; not loaded into an unpacked Chrome extension runtime popup during Playwright runs.
   - **Interactive File Conflict / Quarantine / Invitation-Accept E2E Overlays:** Tested at domain/integration/unit levels (`phase03`, `phase06`, `phase07`) and via Restricted/Offline Playwright banners; not every rare recovery sub-modal (`Upload collision`, `Locate source`) has an individual PNG capture.
