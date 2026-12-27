# Shared parts

Everything is Ant Design 6.7.4 with the approved colours. Nothing new was installed. "Equilibrium Enhanced", which the request names, stays out, as `AGENTS.md` rules.

| Part | Used by |
|---|---|
| `WorkSpaceView` | Workspace and Project Work Space, the same component |
| `ExplorerTile`, `LayoutChoice`, `ShowChoice`, `FoldChoice` | Projects, Workspace, Project Work Space |
| `ViewPanel`, `ViewChoice` | Every View menu |
| `ProjectMark` | Projects list and gallery, the picker, the cover dialog |
| `FolderTree` | Move, Copy, New Folder, real copy into a Project |
| `PopoverMenu`, `ContextMenu` with groups and icons | Every menu |
| `usePinItem` | Tasks, Notes, Boards, Meetings |
| `Toast` with Undo and Open Project | Every message |
| `addToProjects` in `App.tsx` | Both ways of adding |

`WorkSpaceView` is used by two pages and has a prop for each action, so a change there should be checked on both.

| Size | Value |
|---|---|
| Buttons, buttons in rows, for a finger | 32, 24, 44 px |
| File and folder rows | 40 px, 44 px for a finger |
| Project rows, group rows | 52 px, 44 px and 40 px |
| Step to the right | 22 px |
| Gallery tile | 272 px or wider, 76 px high, picture 36 to 40 px, 4 px apart |
| Project picture | 56 × 36 px, in the gallery 64 × 48 px |

**Windows tiles.** There is no Windows computer here, so the size of the real Tiles view at 100, 125 and 150 % was not measured. The tile is a careful guess. It is a little higher than two lines of text need, because Stage and Progress stand in a third line.
