# 02 — Feature Implementation Matrix

| Phase | Capability | Implementation | Status |
|---|---|---|---|
| 02 | Flexible positioning, pan, zoom, Fit All, **Fit Selection**, Reset 100%, Full-screen, viewport persistence | `VisualBoardStudio.tsx` | **PASS** |
| 03 | All 21 creative elements including new **`divider`** (DB migration `0039_board_divider_kind.sql`, domain, schema, renderer, toolbar) | `visual-boards.ts`, `schemas.ts`, `VisualBoardCardRenderer.tsx`, `0039_board_divider_kind.sql` | **PASS** |
| 04 | Toolbar click/drag, right-click empty canvas, double-click note, OS file drop, paste URL/image/**plain text** | `VisualBoardStudio.tsx` | **PASS** |
| 05 | Multi-select, marquee, **`Ctrl+A`**, **`Ctrl+C/X/V`**, **`Arrow`/`Shift+Arrow`**, **`Ctrl+G`**, 6-way Align, Distribute, Smart Snap + Grid/Object toggles, Aspect-ratio image resize, 4-way Layer ordering, Lock/Unlock | `VisualBoardStudio.tsx`, `board-engine.ts` | **PASS** |
| 06 | Durable `BoardAutosaveQueue` with coalescing, honest status (`Saving…`, `Saved locally`, `Synced`, `Offline — Saved locally`, `Sync failed — Retry`), `online` flush, `beforeunload` guard | `boardAutosave.ts`, `VisualBoardStudio.tsx` | **PASS** |
| 07 | Local-first scoped persistence (`preferenceScopeKey` + `boardId`), SQLite/browser cache compatibility, no duplicate file hosting | `boardAutosave.ts`, `VisualBoardsService` | **PASS** |
| 08 | Diff-based Undo/Redo (`diffBoardSnapshots`) handling create, delete, move, resize, lock, group, layer changes | `board-engine.ts`, `VisualBoardStudio.tsx` | **PASS** |
| 09 | Storage & File references (Local/NAS/Cloud via existing registered sources, non-destructive remove from Board) | `VisualBoardStudio.tsx`, `VisualBoardCardRenderer.tsx` | **PASS** |
| 10 | Spatial grid index (`BoardSpatialIndex`), viewport culling (`computeVisibleWorldRect`), connector culling (`cullVisibleConnectors`), benchmarked 100–5,000 elements | `board-engine.ts`, `scripts/benchmark-boards.ts` | **PASS** |
| 11 | Permission-aware shared Boards (`owner`/`edit`/`comment`/`view`), server-enforced record access | `visual-boards.service.ts` | **PASS** |
| 12 | AI Creative Workflow (`BoardAiAssistPanel`): ideas, palette, summary, organisation, Task proposal — always preview first + explicit `Add to Board` approval | `BoardAiAssistPanel.tsx` | **PASS** |
| 14 | Universal CWOS rules: breadcrumbs removed, red `Confirm` delete dialogs, single-action overflow menu rule, `Manage Sections` on Boards | `VisualBoardStudio.tsx`, `BoardsWorkspace.tsx`, `Overlays.tsx` | **PASS** |
| 15 | Desktop, Web & Mobile responsive layout + two-finger touch pinch-zoom & touch pan | `VisualBoardStudio.tsx`, `tests/e2e/boards-page.spec.ts` | **PASS** |
| 16 | Organisation isolation, Board share enforcement, XSS-safe formula & text rendering, no arbitrary FS path trust | `visual-boards.service.ts`, `visual-boards.ts` | **PASS** |
| 17 | Live Playwright E2E + unit tests (real browser + API + DB) | `tests/e2e/boards-page.spec.ts`, `tests/unit/boards-engine-upgrade.test.tsx` | **PASS** |
| 17 | Packaged Electron desktop runtime manual test for Boards | Not executed in this turn (web + API + Playwright verified) | **NOT VERIFIED** |
