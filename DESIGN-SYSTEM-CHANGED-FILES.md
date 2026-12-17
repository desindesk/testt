# Equilibrium Enhanced v1.0 — Changed & Added Repository Files

Files below reflect exact repository additions and modifications performed specifically for the Light Spectrum — Equilibrium Enhanced v1.0 integration (preserving prior un-committed feature branch changes in the working tree).

## 1. Added Authoritative Design System, Documentation & Verification Files

- `packages/ui/src/design-system/tokens.ts` — Official frozen 3-layer Foundation → Semantic → Component token definitions, `OFFICIAL_DESIGN_SYSTEM_VARIANT = 'equilibrium-enhanced'`, `buildEquilibriumEnhancedCssVars()`, and archived reference token maps.
- `packages/ui/src/design-system/theme.ts` — Ant Design v6 `buildAntTheme()` (`Inter Variable`, `zIndexPopupBase: 1050`, Carbon/Indigo/VIBGYOR component overrides, Dark mode darkAlgorithm support).
- `packages/ui/src/design-system/appearance.ts` — `AppearanceMode` (`'light' | 'dark' | 'system'`), `resolveDark()`, `useSystemAppearance()`.
- `packages/ui/src/design-system/DesignSystemProvider.tsx` — Hardened root provider enforcing `allowDevOverrides={false}` lock in production and propagating `data-cwos-theme`, `data-cwos-mode`, `cw-theme-*` classes, and Light-mode `--cw-*` CSS variables to `document.documentElement` (covering portals) and `<AntApp>`.
- `packages/ui/src/design-system/SpectralEdge.tsx` — Official 1.5px 7-stop spectrum frame component respecting `prefers-reduced-motion`.
- `packages/ui/src/design-system/index.ts` — Barrel exports for `@cwos/ui` design-system API.
- `packages/ui/src/components/DesignSystemPrimitives.tsx` — `SemanticBanner`, `StatusTag`, `EmptyState`, `LoadingState`, `MetricCard`.
- `packages/ui/src/components/OverflowMenu.tsx` — Centralised Ant Design `Dropdown` overflow menu.
- `packages/ui/src/components/DevThemeSwitcher.tsx` — Development-only comparison switcher (renders `null` when `isLocked === true`).
- `docs/design-system/DESIGN_SYSTEM_EQUILIBRIUM_ENHANCED.md` — Copied official Equilibrium Enhanced v1.0 specification.
- `tests/unit/design-system.test.tsx` — Frozen token tests, contrast tests, component/SpectralEdge tests, 5-vector production lock tests, portal root var checks, and static codebase governance guards.
- `tests/e2e/equilibrium-enhanced-verification.spec.ts` — Full-stack Playwright visual & functional verification + studio screenshot runner.

## 2. Modified Application, UI & Governance Files

- `AGENTS.md` — Replaced `@desindesk/ui@1.0.0` mandate with Light Spectrum Equilibrium Enhanced v1.0 governance rules.
- `package.json`, `package-lock.json`, `packages/ui/package.json` — Uninstalled `@desindesk/ui`; aligned `antd@6.7.2`, `@ant-design/icons@6.3.4`, `@fontsource-variable/inter@5.2.0`, added test devDependencies (`jsdom`, `@testing-library/react`).
- `vitest.config.mts` — Extended `unit` project include pattern to `tests/unit/**/*.test.{ts,tsx}`.
- `packages/ui/src/index.ts` — Exported design system, primitives, overflow menu, and icons.
- `packages/ui/src/tokens/tokens.ts` — Re-exported `AppearanceMode` from `../design-system/appearance.js`.
- `packages/ui/src/tokens/tokens.css` — Replaced legacy `--dd-*` & Tailwind slate palette with complete Equilibrium Enhanced Light & Dark `--cw-*` / `--cwos-ant-*` CSS bridge, Carbon primary CTA button overrides, `.cw-sidebar-nav-btn` clipped 3px Micro Line, SpectralEdge keyframes/reduced-motion/forced-colors, `.cw-dash-section*`, `.cw-answer-card`, and A11Y-004 bottom clearance.
- `packages/ui/src/components/Icons.tsx` — Integrated ZIP `icons.tsx` symbols with CWOS shell icons under `@ant-design/icons@6.3.4`.
- `packages/ui/src/components/InputsAndPills.tsx` — Routed `StatusTag` to `DesignSystemPrimitives`.
- `packages/ui/src/components/StructureAndForms.tsx` — Standardised `Tabs`, clipped 3px Indigo `HierarchyTree` selection, `SemanticBanner` discard alert, Carbon `ToastUndoBanner`.
- `packages/ui/src/components/Overlays.tsx` — Aligned Carbon modal backdrop `rgba(24,33,55,0.45)`, `zIndex: 1000`, AntD `<Input>` in `ConfirmDialog`.
- `packages/ui/src/components/OwnerExpiryReminderModal.tsx` — Added Tab focus trap + Escape + focus restoration, Carbon backdrop, `WarningOutlined`.
- `packages/ui/src/components/AppearanceSwitcher.tsx` — Switched SVG icons to `SunIcon`, `MoonIcon`, `MonitorIcon`.
- `packages/ui/src/shell/GlobalHeader.tsx` — Applied Indigo tab indicator (`--cw-selection`), Blue notifications badge (`#4385DE`), Carbon avatar (`#182137`).
- `packages/ui/src/shell/HomeHub.tsx` — Aligned all 6 shortcut tiles to `moduleShortcutsOptional` palette and `SemanticBanner` advisory banner.
- `packages/ui/src/shell/AskSearchComposer.tsx` — Wrapped with `<SpectralEdge>`, Violet `<Sparkle>`, replaced `--dd-home-search-max-width` with `--cw-home-search-max-width`.
- `packages/ui/src/shell/NonHomeShell.tsx` — Applied `.cw-sidebar-nav-btn`, centralised icons, Yellow `SemanticBanner`.
- `packages/ui/src/shell/ProjectShell.tsx` — Applied Indigo tab indicators & `.cw-dash-section*` compatibility.
- `packages/ui/src/projects/ProjectDashboardView.tsx` — Migrated chart palette to `--cw-chart-*`, integrated `<AskSearchComposer variant="dashboard" />`, `.cw-dash-section*`, `SemanticBanner`, `StatusTag`, `Button`.
- `packages/ui/src/projects/MvpSettingsAndExportPanels.tsx` — Removed legacy Tailwind danger fallbacks (`#fecaca`, `#991b1b`) in favour of `--cw-danger-*`.
- `packages/ui/src/schedule/ScheduleWorkspace.tsx` — Replaced 107 hex colours with `--cw-*` tokens, `Button`, `SemanticBanner`, `StatusTag`.
- `packages/ui/src/meetings/MeetingsWorkspace.tsx` — Replaced 78 hex colours & raw alerts/buttons with `--cw-*` tokens, `Button`, `SemanticBanner`, `.cw-meeting-section`.
- `packages/ui/src/boards/VisualBoardsHome.tsx` — Replaced 4 hex chrome literals with `--cw-*` tokens.
- `packages/ui/src/boards/VisualBoardCardRenderer.tsx` — Replaced chrome hex literals with `--cw-*` tokens preserving user-selectable card colours.
- `packages/ui/src/boards/VisualBoardStudio.tsx` — Replaced studio chrome hex/rgba literals with `--cw-*` tokens and prefixed unused callback props `_onDuplicateBoard`/`_onDeleteBoard`.
- `packages/ui/src/boards/BoardsWorkspace.tsx` — Replaced box-shadow rgba, raw `role="alert"` banners (`SemanticBanner`), and `#1d4ed8` drop outline (`--cw-selection`).
- `apps/web/src/main.tsx` — Imported `@fontsource-variable/inter`, `@cwos/ui/tokens.css`, wrapped `<App />` in `<DesignSystemProvider allowDevOverrides={false}>`.
- `apps/web/src/App.tsx` — Replaced `#b91c1c` with `var(--cw-danger, #A92E43)` and cleaned unused ESLint bindings (`StatusPill`, `BoardsWorkspace`, `_personalBoards`, `_selectPersonalBoard`, `_activeBoardDetails`).
- `apps/web/src/WorkspaceConversation.tsx` — Applied `.cw-answer-card`, `.cw-ai-badge`, `Sparkle`, `.cw-ai-chip`, `--cw-user-bubble`, `SemanticBanner`.
- `apps/web/src/Notifications.tsx` — Applied Blue unread stripe/tint and `SemanticBanner` error state.
- `apps/mobile/src/App.tsx` — Wrapped both pre-home and signed-in routes in `<DesignSystemProvider allowDevOverrides={false}>`.
- `apps/web-clipper/popup.html` — Aligned popup CSS variables with Equilibrium Enhanced tokens & Inter font stack.

## 3. Verification Deliverables Created

- `DESIGN-SYSTEM-INTEGRATION-REPORT.md`
- `DESIGN-SYSTEM-SCREEN-COVERAGE.csv`
- `DESIGN-SYSTEM-COMPONENT-COMPLIANCE.csv`
- `DESIGN-SYSTEM-VIOLATIONS-AND-REMAINING-GAPS.md`
- `DESIGN-SYSTEM-REGRESSION-TEST-RESULTS.md`
- `DESIGN-SYSTEM-CHANGED-FILES.md`
- `screenshot-manifest.csv`
- `screenshot-index.html`
- `screenshots/` (51 PNG screenshots across Chromium Web Light/Dark/Responsive and packaged Standard + Local Demo Electron Light/Dark)
- `creative-work-os-equilibrium-enhanced-integration.zip`
