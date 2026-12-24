# CWOS — Storage-First Implementation Report

## Summary
Completed real storage-first backend and web wiring on top of official **Ant Design 6.7.4** (`antd@6.7.4`, pinned per `AGENTS.md`; note: prompt referenced 6.7.2, kept 6.7.4 per permanent governance) and `@ant-design/icons`:

- **Real Storage Verification API (`POST /v1/sources/storage/verify`)** in `apps/api/src/modules/sources/sources.module.ts`: validates absolute paths, rejects `..` traversal, checks real OS `fs.stat`, `fs.realpath`, `R_OK`, and `W_OK`, returning honest statuses (`connected`, `read_only`, `unavailable`, `permission_denied`, `auth_required`, `failed`).
- **Physical Project Directory Creation API (`POST /v1/sources/storage/create-project-dir`)** in `apps/api/src/modules/sources/sources.module.ts`: enforces authentication, rejects invalid/reserved Windows & POSIX filenames, verifies strict root containment, blocks overwriting existing directories (`409 CONFLICT`), and creates the real OS directory via `fs.mkdir` before returning `{ created: true, directoryPath, rootPath }`.
- **Storage-First Project Creation & Real Connections Wiring** in `apps/web/src/App.tsx` and `apps/web/src/api/client.ts`:
  - `ConnectionsStorageWorkspace` verifies every connection and reconnection against `/v1/sources/storage/verify` (never blindly marking a path connected).
  - `New Project` dialog blocks metadata-only Project creation until a verified writable storage connection exists, offers a direct `Connect Storage` shortcut, displays the intended physical destination path, and calls `/v1/sources/storage/create-project-dir` before registering the Project (aborting on failure).
- **Flexible Project Workspace Table & Inline `Stages ⌄`** in `packages/ui/src/projects/FlexibleWorkspaceTable.tsx`:
  - Fixed left `File Name` column (`fixed: 'left'`, non-draggable).
  - Drag-and-drop + keyboard-accessible reordering for `Description`, `Stages`, `Progress` with `Reset column layout`, `localStorage` persistence, and controlled `columnOrder`/`onColumnOrderChange` for synced preferences.
  - Inline `Stages ⌄` popover supporting View, Add (with Ant Design colour), Rename, Reorder (↑/↓), Colour change, and in-use-protected Remove, with View-only read-only enforcement.
- **Floating AI & Search** in `packages/ui/src/shell/FloatingAISearch.tsx` and `apps/web/src/App.tsx`: official Ant Design `FloatButton` + compact floating panel / mobile `Drawer` rendered across all views including Home.
- **Home Screen (5 Shortcuts)** in `packages/ui/src/shell/HomeHub.tsx`: `My Work`, `Projects`, `Library`, `Chat`, `Connections & Storage`.

## Changed Files
- `apps/api/src/modules/sources/sources.module.ts`
- `apps/web/src/api/client.ts`
- `apps/web/src/App.tsx`
- `packages/ui/src/projects/FlexibleWorkspaceTable.tsx`
- `tests/unit/phase04-home-and-shell.test.ts`
