# CWOS — Persistent Adaptive AI Companion Implementation Report

## Summary
Extended Adaptive Home Option 03 into an application-wide **Persistent Adaptive AI Companion** that automatically hands off active Adaptive Home conversations into a right-side docked companion across all non-Home routes, with Expand/Restore, Minimize (floating AI pill), Close (compact floating AI icon), seamless reopening, and automatic restoration when returning to Home.

## Changed & Added Files
- `packages/ui/src/shell/adaptiveHomeMotion.ts` — Added `AICompanionMode` and `AI_COMPANION_MOTION` centralised motion timings (320ms handoff, 240ms minimize/close, 280ms reopen, 250ms expand/restore, 420ms return to Home).
- `packages/ui/src/shell/PersistentAICompanion.tsx` — Implemented `PersistentAICompanionPanel` (docked/expanded header with Expand/Restore, Minimize, Close, independent intelligent-scrolling body, and bottom `AskSearchComposer`) and `PersistentAICompanionFloating` (labelled floating AI pill for minimized, compact floating AI icon for closed).
- `packages/ui/src/shell/AskSearchComposer.tsx` — Fixed Send button click dispatch (`htmlType="button"` + explicit `onClick={() => void submitCurrent()}`).
- `packages/ui/src/shell/NonHomeShell.tsx` — Added `rightCompanion?: React.ReactNode` slot inside `.cw-nonhome-body`.
- `packages/ui/src/index.ts` — Exported `PersistentAICompanion`.
- `packages/ui/src/tokens/tokens.css` — Added docked (~36% desktop, 320px–600px), expanded (~55% desktop), floating pill/icon, Tablet/Mobile slide-in (94vw–100vw), and `prefers-reduced-motion` styles.
- `apps/web/src/App.tsx` — Wired application-level `companionMode` state, automatic Home → Companion handoff, Return-to-Home restoration, Organisation switch reset, and `hideBottomAskSearch` suppression while docked.
- `tests/unit/persistent-ai-companion.test.tsx` — Added 5 unit tests covering motion timings, Expand/Restore, Minimize → floating pill → Reopen, Close → compact icon → Reopen, and Send button single-dispatch.

## Verification Status
- Unit Tests (`persistent-ai-companion.test.tsx` + `adaptive-home-option03.test.tsx`): **PASS** (11/11 passed)
- Production Web Build (`npm.cmd run build --workspace=apps/web`): **PASS** (1.82s)
