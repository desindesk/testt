# CWOS — Adaptive Home Option 03 Implementation Report

## Summary
Implemented **Adaptive Home — Option 03** with the **420ms Hybrid Fluid** shared-element FLIP transformation, **Option 02 Split Launcher**, independent `cwos-home-layout-preference` persistence (preserving Option 01 Current Home as default), and all 10 approved professional micro-interactions.

## Changed & Added Files
- `packages/ui/src/shell/adaptiveHomeMotion.ts` — Centralised `ADAPTIVE_HOME_MOTION` configuration (420ms opening/closing, 180ms branding fade, 220ms conversation reveal, 200ms divider & local theme transition, 150ms hover/focus/search card, 120ms send press, `cubic-bezier(0.22, 1, 0.36, 1)` & `cubic-bezier(0.2, 0.8, 0.2, 1)`), `AdaptiveHomePhase` state types, and lightweight Web Animations API FLIP helper with interruption cancellation and `prefers-reduced-motion` support.
- `packages/ui/src/shell/AdaptiveHome.tsx` — `AdaptiveHome` (Option 03) and `SplitLauncherHome` (Option 02) components reusing `AskSearchComposer`, `DestinationIcon`, `Sparkle`, `CloseIcon`, `SemanticBanner`, and `homeDestinationsFor(role)`.
- `packages/ui/src/index.ts` — Exported `AdaptiveHome`, `SplitLauncherHome`, `ADAPTIVE_HOME_MOTION`, `HomeLayoutOption`, and `AdaptiveHomePhase`.
- `packages/ui/src/tokens/tokens.css` — Scoped CSS for Layout 18 (~1/3 left nav, 1px neutral divider, ~2/3 right conversation), all 10 micro-interactions, responsive Tablet/Mobile rules, and `prefers-reduced-motion` overrides.
- `apps/web/src/WorkspaceConversation.tsx` — Applied `.cw-search-result-card` to linked Search result items (Enhancement 07).
- `apps/web/src/App.tsx` — Added independent `homeLayout` preference (`cwos-home-layout-preference`, default `'current'`), Home Layout radio group in Profile → Preferences, and wired `AdaptiveHome` and `SplitLauncherHome` into Home route.
- `tests/unit/adaptive-home-option03.test.tsx` — Unit tests covering motion configuration, resting Home, permission filtering, non-activation on click/focus/typing/whitespace, valid submission single-dispatch, explicit conversation resume, Escape/Close restoration, and Split Launcher.

## Status
- Implementation: **PASS**
- Production Web Build (`npm.cmd run build --workspace=apps/web`): **PASS** (exit code 0, built in 1.96s)
- Focused Unit Tests: **PASS** (11/11 passed across 3 test files)
