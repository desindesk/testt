# Shared parts

No package was added. Everything is built from Ant Design 6.7.4 and the parts of the app.

| New shared part | Used in |
|---|---|
| `explorer/Explorer.tsx`: view switch, search, sort, fold buttons, columns, tiles, file icons, progress | Projects, Work Space |
| `explorer/useWindowRows.ts`: draws only the rows near the view | Work Space |
| `shell/PageNav.tsx`: Back, Up and path | Every page |
| `api/sourceEntries.ts`: reads all files from the desktop app | Work Space, pins, file picker of AI & Search |

| Used again | For |
|---|---|
| `useRowKeys`, now also for tiles | Keys |
| `SelectionBar`, `ViewPanel`, `FilterChips`, `Toast`, `FileParts` | Bar for several, filters, messages, move, copy, rename, details |
| `useItemDrag`, `useFileDrop`, `PinToggle`, `PopoverMenu`, `ContextMenu` | Drag, pins, menus |

Removed: the Projects tree of the sidebar (`HierarchyTree`), the My Projects page, and the old rows of Projects.

Ant Design Tree and Collapse gave the behaviour (arrow, levels, keys, roles). The rows are drawn by the app, because the Ant Design Tree cannot show columns under one heading.
