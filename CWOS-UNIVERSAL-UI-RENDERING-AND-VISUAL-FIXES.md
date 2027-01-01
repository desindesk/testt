# Creative Work OS — Universal UI Rendering, Overlay & Visual Fixes

## 1. Root Causes Identified
1. **Inline `z-index` override & stacking context trapping**: `anchorPanel.ts` sets `panel.style.zIndex = 'var(--cw-z-popover)'`, which could be overridden by sibling rows or sticky table headers when a row created its own stacking context.
2. **Scrollable Splitter panel clipping**: `Splitter.Panel` in `WorkSpaceView.tsx` previously had `overflowY: 'auto'`, slicing open dropdown/context menus at the splitter boundary.
3. **CSS `will-change: transform` containing block**: `.cw-page-transition` previously set `will-change: opacity, transform`, trapping `position: fixed` modals/popovers inside the page wrapper instead of the viewport.

## 2. Universal Architectural Fixes Implemented
- **Canonical Overlay Z-Index Hierarchy** (`packages/ui/src/tokens/tokens.css`):
  - Defined centralised layering tokens: `--cw-z-sticky: 20`, `--cw-z-floating: 40`, `--cw-z-popover: 1100`, `--cw-z-modal: 1200`, `--cw-z-tooltip: 1300`.
  - Elevated any row hosting an open `.cw-menu-panel` (`[data-row]:has(.cw-menu-panel)`, `.cw-pinnable-row:has(.cw-menu-panel)`, `.cw-project-row:has(.cw-menu-panel)`, `.cw-qa-row:has(.cw-menu-panel)`) to `z-index: var(--cw-z-popover)` so menus always paint above sibling rows and sticky headers.
  - Added `isolation: isolate` and `border: 1px solid var(--cw-border-subtle)` to `.cw-menu-panel` for crisp opaque contrast in both Light and Dark modes.
- **Unclipped Splitter Panels** (`packages/ui/src/projects/WorkSpaceView.tsx`): Set `overflow: 'visible'` on `Splitter.Panel` containers in My Work → All.
- **Viewport-Anchored Modals** (`packages/ui/src/tokens/tokens.css`): Removed `will-change: opacity, transform` from `.cw-page-transition`.

## 3. Verification
- `npx vitest run tests/unit/design-system.test.tsx tests/unit/universal-overflow-menu.test.tsx tests/unit/locked-ux-invariants.test.tsx` — PASS.
- `npx tsc -b packages/ui && npm run build --workspace=apps/web` — PASS (exit code 0).
