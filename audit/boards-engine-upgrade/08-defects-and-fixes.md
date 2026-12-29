# 08 — Defects Found & Fixes Applied

1. **Defect:** `Omit<BoardQueuedOp, 'id' | 'enqueuedAt'>` collapsed discriminated union members in TypeScript, causing compile errors on `itemId`/`updates`/`patch`.
   - **Fix:** Defined explicit `BoardQueuedOpInput` union and intersected `{ id: string; enqueuedAt: number }` in `packages/ui/src/boards/boardAutosave.ts`.
2. **Defect:** Existing E2E test `tests/e2e/boards-page.spec.ts` expected only 2 layer actions (`Bring to the front`, `Send to the back`).
   - **Fix:** Updated E2E assertion to verify all 4 upgraded layer actions (`Bring to front`, `Bring forward`, `Send backward`, `Send to back`).
3. **Defect:** Keyboard `Delete`/`Backspace` on Boards deleted selected elements immediately without confirmation.
   - **Fix:** Wired keyboard `Delete`/`Backspace` to open the universal red `Confirm` dialog (`setConfirmRemoveSelection(true)`).
4. **Defect:** Visible nested-board breadcrumb bar appeared in `VisualBoardStudio.tsx` header.
   - **Fix:** Removed the visible breadcrumb `<nav>` while preserving `← Back to Boards`.
