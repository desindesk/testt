# What was made

24 December 2026, branch `suggestions`.

**Three attachments did not arrive**: the Projects picture (A), the Project picture (B) and `CWOS-Explorer.html` (C). The work follows the written description. How close it is to those three was not compared.

## Product

- **Names.** Workspace, Project Work Space, List, Gallery and Pin, in every text a person reads. Old addresses still work.
- **Projects.** Grey groups with counts, lighter groups inside, and rows with a cover, the name and a menu. Stage, Progress and Owner are gone. Description and Storage are off until someone turns them on. One click on the name or the picture opens a Project.
- **Rename and cover.** The product had no way to do either. Both are new, with Edit access.
- **Workspace.** Files and folders outside a Project. In the desktop app a person adds them from Local Disk or connected storage. Nobody else sees them, not even an Owner. A browser lists the same files by name.
- **Add to Projects.** From the menu, ⋯, several chosen items and File Details. The Project shows the same file. A real copy is a separate choice. Add from Workspace does the same from inside a Project.
- **Project.** Fixed tabs in the order asked for. Overview holds the description, Notes, Documents and facts. The Dashboard keeps the tabs.
- **Project Work Space.** Four tools: + Add, + New Folder, View and ⋯. Files show Name, Description, Stage and Progress. The rest is in File Details.
- **Pin.** Also for Tasks, Notes, Boards and Meetings, and for files that only the desktop app lists.

## How it works

| Part | Where |
|---|---|
| Personal files on the server, one rule for every change, Add to Projects | `apps/api/src/modules/sources/sources.module.ts`, `database/migrations/0027_personal_workspace_files.sql` |
| The same on a computer, with real folders | `apps/desktop/main/source-registry/capability-registry.ts`, `operations/file-operations-broker.ts`, `ipc/ipc-broker.ts` |
| One Explorer for both file pages | `packages/ui/src/projects/WorkSpaceView.tsx`, `packages/ui/src/explorer/Explorer.tsx` |
| What is inside a registered folder, sent by the desktop app | `apps/desktop/main/storage/project-storage.ts`, `POST /v1/sources/connections/:id/contents`, `database/migrations/0028_folder_contents.sql` |
| Pickers | `packages/ui/src/projects/AddToProjects.tsx` |
| Projects page | `packages/ui/src/projects/ProjectsBrowserView.tsx` |
| Tabs and Overview | `packages/ui/src/shell/ProjectShell.tsx`, `packages/ui/src/projects/ProjectOverviewView.tsx` |
| Everything together | `apps/web/src/App.tsx`, `apps/web/src/routes.ts` |

## Decisions to know

- **Add Folder and Connect Existing Folder** do the same thing, so they are one entry with both names.
- **Search** is not one of the four tools. It opens from ⋯ or with Ctrl+F in the list.
- **Gallery** shows one open folder at a time, as asked in the earlier message.
- **Arranging tabs** and moving columns are gone, because the order is now fixed.
- **The three specifications** were not edited. They still describe the older names and tabs.

## Ready?

Ready for the owner to try. Not ready to release: Windows, a network drive, a cloud folder, a Mac and a phone were not tried, and the installers are not signed.
