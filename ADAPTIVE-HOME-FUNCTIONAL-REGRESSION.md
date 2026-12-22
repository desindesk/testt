# Adaptive Home — Functional & Regression Verification Report

## Executed Commands & Results
1. `npx.cmd vitest run tests/unit/adaptive-home-option03.test.tsx tests/unit/phase04-home-and-shell.test.ts tests/unit/adaptive-composer.test.tsx`
   - Result: **PASS** (3 test files passed, 11/11 tests passed, exit code 0)
2. `npm.cmd run build --workspace=apps/web`
   - Result: **PASS** (exit code 0, Vite 8.4.1 production build succeeded in 1.96s)
3. `npm.cmd run typecheck`
   - Result: **FAIL (Pre-existing branch errors outside Adaptive Home scope)**
   - Pre-existing TS1117 duplicate property errors in `packages/ui/src/contacts/ContactsWorkspace.tsx(683,196)` and `packages/ui/src/shell/NonHomeShell.tsx(327,218)` on `feature/antd-6-7-2-full-migration`. Zero TypeScript errors in any Adaptive Home file.

## Activation & Functional Checklist
- Click / focus / typing / pasting never activates Layout 18: **PASS** (verified in unit tests)
- Empty / whitespace submission never activates Layout 18: **PASS** (verified in unit tests)
- Valid submission dispatches exactly 1 request immediately & opens Layout 18: **PASS** (verified in unit tests)
- Explicit conversation resume opens Layout 18 without resending: **PASS** (verified in unit tests)
- Close button & Escape restore resting Home without reopening: **PASS** (verified in unit tests)
- Permission-filtered destinations (`Organisation Settings` hidden for `member`): **PASS** (verified in unit tests)
- Live external LLM / full backend E2E: **NOT RUN** (requires live API + external AI provider credentials)
