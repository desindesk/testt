# 01 — Existing Implementation Audit (CWOS Creative Boards)

## Scope Inspected
- **UI Engine:** `packages/ui/src/boards/VisualBoardStudio.tsx`, `VisualBoardCardRenderer.tsx`, `VisualBoardsHome.tsx`, `BoardsWorkspace.tsx`, `AddToBoardDialog.tsx`, `freePlace.ts`
- **Domain & Contracts:** `packages/domain/src/boards-pins/visual-boards.ts`, `packages/api-contracts/src/schemas.ts`
- **Backend & Database:** `apps/api/src/modules/boards-pins/visual-boards.service.ts`, `boards-pins.module.ts`, `database/migrations/0020_milanote_visual_boards.sql`
- **Tests:** `tests/unit/visual-boards-domain.test.ts`, `tests/unit/boards-live-progress.test.tsx`, `tests/e2e/boards-page.spec.ts`, `tests/e2e/board-progress.spec.ts`

## Existing Strengths
- 20 freeform canvas item kinds (`note`, `sticky_note`, `text`, `todo_list`, `column`, `nested_board`, `board_shortcut`, `image`, `file_ref`, `folder_ref`, `link`, `swatch`, `table`, `drawing`, `shape`, `document`, `video`, `audio`, `map`, `comment_pin`, `cwos_record`) + connectors, comments, templates, and live CWOS record Progress editing.
- Permission-enforced backend (`resolveBoardAccess`, `owner`/`edit`/`comment`/`view` share levels, organisation isolation, `POINTS_ELSEWHERE` access redaction on board previews).
- Per-user viewport pan/zoom persistence (`localStorage` scoped by `preferenceScopeKey` + `boardId`).

## Gaps Identified Before Upgrade
1. **No Viewport Culling / Spatial Indexing:** `VisualBoardStudio.tsx` mounted every `canvasItem` and `connector` in the DOM simultaneously, degrading on 1,000–5,000 element boards.
2. **No Durable Autosave Queue or Honest Save Indicator:** Updates fired unqueued `onUpdateItem`/`onBatchUpdateItems` calls with no `Saving…` / `Saved locally` / `Synced` / `Offline — Saved locally` / `Sync failed — Retry` indicator, no local pending queue, and no `beforeunload` guard.
3. **Incomplete Interaction Engine:** Missing `Ctrl+A` (Select All), `Ctrl+C`/`X`/`V` internal board clipboard, plain-text paste to Note, arrow-key nudging (`Arrow`/`Shift+Arrow`), `Ctrl+G` group shortcut, aspect-ratio-preserving image resize, `Fit selection`, snap-to-grid / smart-guides toggles, full 6-way alignment (`right`, `middle`, `bottom`), `Bring forward`/`Send backward` menu items, and two-finger touch pinch-zoom.
4. **Incomplete Undo/Redo Persistence:** `handleUndo`/`handleRedo` only called `onBatchUpdateItems`, failing to recreate deleted items or remove newly-created items.
5. **Silent Keyboard Delete:** `Delete`/`Backspace` bypassed confirmation instead of opening the universal red `Confirm` dialog.
6. **Missing `divider` Element Kind:** Needed to complete all 21 creative board element types.
7. **Visible Board Breadcrumb Nav:** Violated the universal CWOS no-breadcrumbs rule.
8. **No AI Assist Preview/Approval Panel:** Missing explicit preview-before-apply AI workflow on Boards.
