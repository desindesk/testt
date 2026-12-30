# 15 — Defects & Fixes

1. Fixed TypeScript discriminated union `Omit` on `BoardQueuedOpInput` in `boardAutosave.ts`.
2. Fixed keyboard `Delete`/`Backspace` bypassing confirmation dialog in `VisualBoardStudio.tsx`.
3. Removed visible board breadcrumb bar in `VisualBoardStudio.tsx` per universal no-breadcrumbs rule.
4. Updated `tests/e2e/boards-page.spec.ts` for 4-way layer menu and exact `Grid` menuitem selector.
