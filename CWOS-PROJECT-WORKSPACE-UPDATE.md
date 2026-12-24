# CWOS — Project Workspace Update
- Fixed left `File Name` column (non-draggable, always position 0): **PASS**.
- Reorderable `Description`, `Stages`, `Progress` columns via drag-and-drop & keyboard menu + Reset layout + `localStorage` persistence: **PASS** (`tests/unit/storage-first-and-floating-ui.test.tsx`).
- Inline `Stages ⌄` dropdown directly beside `Stages` column heading (permission-aware, blocks removing in-use stages): **PASS**.
