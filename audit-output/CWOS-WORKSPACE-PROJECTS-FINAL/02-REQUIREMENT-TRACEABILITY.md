# Requirements, files and tests

| ID | UX | Page | Action | Files | Checked with | Result |
|---|---|---|---|---|---|---|
| NAM-01 | UX-147 | All | Names: My Work becomes Workspace | packages/ui/src/shell, apps/web/src/help/helpTopics.ts | phase04-home-and-shell, workspace-and-projects.test.tsx | PASS |
| NAM-02 | UX-147 | Project | Names: Work Space becomes Project Work Space | packages/ui/src/shell/ProjectShell.tsx, apps/web/src/help/helpTopics.ts | explorer.spec.ts, workspace-and-projects.test.tsx | PASS |
| NAM-03 | UX-147 | Projects, Workspace, Project | Names: Details becomes List, Tiles becomes Gallery | packages/ui/src/explorer/Explorer.tsx | explorer.spec.ts | PASS |
| NAM-04 | UX-112 | All | Old links: Open an old link | apps/web/src/routes.ts | explorer.spec.ts, explorer.test.tsx | PASS |
| SHL-01 | UX-113 | All | Main navigation: Home, Workspace, Projects, Library, More | packages/ui/src/shell/GlobalHeader.tsx | web-shell, phase04-home-and-shell | PASS |
| SHL-02 | UX-114 | All | Menu: No My Projects and no Project tree | packages/ui/src/shell/NonHomeShell.tsx | explorer.spec.ts | PASS |
| SHL-03 | UX-114 | All | Small sidebar: Close and open | packages/ui/src/shell/NonHomeShell.tsx | web-shell | PASS |
| PIN-01 |  | All | Pin: No pins | packages/ui/src/shell/NonHomeShell.tsx | explorer.spec.ts | PASS |
| PIN-02 |  | All | Pin: Pin and unpin | apps/api/src/modules/boards-pins/boards-pins.module.ts, packages/ui/src/components/PinRecords.tsx | explorer.spec.ts, workspace-files-api.test.ts | PASS |
| PIN-03 |  | All | Pin: Open a pin | apps/web/src/App.tsx | explorer.spec.ts, desktop journey | PASS |
| PIN-04 |  | All | Pin: Access taken away | apps/api/src/modules/boards-pins/boards-pins.module.ts | workspace-files-api.test.ts, phase16-boards-pins-api | PASS |
| NAV-01 | UX-117 | All | Back: On every page | packages/ui/src/shell/PageNav.tsx, apps/web/src/App.tsx | explorer.spec.ts | PASS |
| NAV-02 | UX-117 | All | Back: Go back | apps/web/src/App.tsx, packages/ui/src/components/useRemembered.ts | explorer.spec.ts | PARTIAL |
| NAV-03 | UX-117 | All | Back, Forward, Up: Alt+Left, Alt+Right, Alt+Up | apps/web/src/App.tsx | explorer.spec.ts, desktop journey | PASS |
| NAV-04 | UX-117 | All | Path: Choose a name in the path | packages/ui/src/shell/PageNav.tsx | explorer.spec.ts | PASS |
| NAV-05 | UX-117 | Schedule | Back: Month and view | packages/ui/src/schedule | schedule-and-account.spec.ts | PASS |
| NAV-06 | UX-145 | All | Unsaved text: Go back while typing | packages/ui/src/components/SidePanel.tsx | explorer.spec.ts | PARTIAL |
| PRO-01 |  | Projects | Look: Same structure as the attached screenshot | packages/ui/src/projects/ProjectsBrowserView.tsx | none | BLOCKED |
| PRO-02 | UX-148 | Projects | Groups: Fold, unfold, nested groups, counts | packages/ui/src/projects/ProjectsBrowserView.tsx | explorer.spec.ts | PASS |
| PRO-03 |  | Projects | Cover: Picture or folder with initials | packages/ui/src/explorer/ProjectMark.tsx, packages/ui/src/projects/EditProjectDialog.tsx | workspace-and-projects.test.tsx, pictures tour | PASS |
| PRO-04 |  | Projects | Fields: Stage, Progress and Owner | packages/ui/src/projects/ProjectsBrowserView.tsx | workspace-and-projects.test.tsx, explorer.spec.ts | PASS |
| PRO-05 | UX-105 | Projects | Fields: Description and Storage | packages/ui/src/projects/ProjectsBrowserView.tsx | workspace-and-projects.test.tsx, explorer.spec.ts | PASS |
| PRO-06 | UX-105 | Projects | View menu: List, Gallery, Expand All, Collapse All, Reset View | packages/ui/src/projects/ProjectsBrowserView.tsx | explorer.spec.ts | PASS |
| PRO-07 |  | Projects | Project: Click the name or the picture | packages/ui/src/projects/ProjectsBrowserView.tsx | workspace-and-projects.test.tsx, explorer.spec.ts | PASS |
| PRO-08 |  | Projects | Project menu: Right-click and ⋯ | packages/ui/src/projects/ProjectsBrowserView.tsx | explorer.spec.ts | PASS |
| PRO-09 |  | Projects | Project menu: Rename, cover, information, archive, trash, restore | packages/ui/src/projects/ProjectsBrowserView.tsx, apps/api/src/modules/projects/projects.module.ts | explorer.spec.ts, phase05-projects-team-access | PASS |
| PRO-10 | UX-102 | Projects | Dialog: Create a Project | apps/desktop/main/storage/project-storage.ts | desktop journey, project-storage.test.ts | PASS |
| PRO-11 | UX-152 | Projects | Archived and Trash: Archive, trash, restore | packages/ui/src/projects/ProjectsBrowserView.tsx | phase05-projects-team-access | PASS |
| WSP-01 |  | Workspace | Files outside Projects: Open Workspace | apps/web/src/App.tsx, packages/ui/src/projects/WorkSpaceView.tsx | explorer.spec.ts, desktop journey | PASS |
| WSP-02 |  | Workspace | Add Files: Choose several files | apps/web/src/App.tsx, apps/desktop/main/source-registry/capability-registry.ts | desktop journey, workspace-files-fs.test.ts | PASS |
| WSP-03 |  | Workspace | Add Folder: Connect an existing folder | apps/web/src/App.tsx, apps/desktop/main/source-registry/capability-registry.ts | desktop journey, workspace-files-fs.test.ts | PASS |
| WSP-04 | UX-101 | Workspace | Connected storage: Choose a folder on network or cloud storage | packages/ui/src/projects/AddToProjects.tsx, apps/desktop/main/storage/project-storage.ts | desktop journey | PARTIAL |
| WSP-05 |  | Workspace | Limits: Choose a whole drive or the home folder | apps/desktop/main/source-registry/capability-registry.ts | desktop journey, workspace-files-fs.test.ts | PASS |
| WSP-06 |  | Workspace | Privacy: Another Member, Admin or Owner | apps/api/src/modules/sources/sources.module.ts | workspace-files-api.test.ts, explorer.spec.ts | PASS |
| WSP-07 |  | Workspace | What is stored: After adding on the desktop | apps/desktop/main/storage/project-storage.ts, apps/api/src/modules/sources/sources.module.ts, database/migrations/0028_folder_contents.sql | project-folder-publication.test.ts, desktop journey | PASS |
| ADD-01 |  | Workspace | Entry points: Right-click, ⋯, several, File Details | packages/ui/src/projects/WorkSpaceView.tsx, packages/ui/src/projects/AddToProjects.tsx | workspace-and-projects.test.tsx, explorer.spec.ts | PASS |
| ADD-02 |  | Workspace | Projects: Search, Pin, recent, cover, place, reasons | packages/ui/src/projects/AddToProjects.tsx | workspace-and-projects.test.tsx, explorer.spec.ts | PASS |
| ADD-03 |  | Workspace | Review: Says what will happen | packages/ui/src/projects/AddToProjects.tsx | workspace-and-projects.test.tsx | PASS |
| ADD-04 |  | Workspace | Reference: Add a file or folder | apps/api/src/modules/sources/sources.module.ts, apps/desktop/main/source-registry/capability-registry.ts | workspace-files-api.test.ts, workspace-files-fs.test.ts, desktop journey | PASS |
| ADD-05 |  | Workspace | Twice: Add the same thing again, or click twice | apps/api/src/modules/sources/sources.module.ts, apps/desktop/main/source-registry/capability-registry.ts | workspace-files-api.test.ts, workspace-files-fs.test.ts, desktop journey | PASS |
| ADD-06 |  | Workspace | Permission: A Project without Edit access | apps/api/src/modules/sources/sources.module.ts, apps/desktop/main/ipc/ipc-broker.ts | workspace-files-api.test.ts, workspace-files-fs.test.ts | PASS |
| ADD-07 |  | Workspace | Private notes: Description, Stage, Progress | apps/api/src/modules/sources/sources.module.ts | workspace-files-api.test.ts | PASS |
| ADD-08 |  | Workspace | Undo: Undo after adding | apps/web/src/App.tsx | explorer.spec.ts, workspace-files-fs.test.ts, desktop journey | PASS |
| ADD-09 |  | Workspace | Real copy: Copy into a Project folder | packages/ui/src/projects/AddToProjects.tsx, apps/web/src/App.tsx | desktop journey | PASS |
| ADD-10 |  | Project | Add from Workspace: Search and choose | packages/ui/src/projects/AddToProjects.tsx | explorer.spec.ts, workspace-and-projects.test.tsx | PASS |
| ADD-11 |  | Project | Other Projects: Add a file of one Project to another | apps/api/src/modules/sources/sources.module.ts | workspace-files-api.test.ts, workspace-files-fs.test.ts | PASS |
| TAB-01 | UX-115 | Project | Order: Project Work Space, Overview, Tasks, Meetings, Library, Schedule, More | packages/ui/src/shell/ProjectShell.tsx | workspace-and-projects.test.tsx, flexible-workspace | PASS |
| TAB-02 | UX-115 | Project | Entries: Team, Contacts, Export Project Data | packages/ui/src/shell/ProjectShell.tsx | workspace-and-projects.test.tsx, flexible-workspace | PASS |
| TAB-03 | UX-116 | Project | Content: Description, Notes, Documents, facts | packages/ui/src/projects/ProjectOverviewView.tsx | explorer.spec.ts | PASS |
| TAB-04 | UX-118 | Project | Tabs: Open the Dashboard | packages/ui/src/shell/ProjectShell.tsx | explorer.spec.ts | PASS |
| TAB-05 |  | Project | Look: Same structure as the attached screenshot | packages/ui/src/shell/ProjectShell.tsx | none | BLOCKED |
| TLB-01 | UX-105 | Project Work Space | Order: + Add, + New Folder, View, ⋯ | packages/ui/src/projects/WorkSpaceView.tsx | workspace-and-projects.test.tsx, explorer.spec.ts | PASS |
| TLB-02 |  | Project Work Space | Real folder: Make a folder | packages/ui/src/projects/WorkSpaceView.tsx, packages/ui/src/projects/FileParts.tsx | desktop journey, workspace-and-projects.test.tsx | PASS |
| TLB-03 | UX-105 | Project Work Space | Groups: Layout, sort, order, show, folders, reset | packages/ui/src/projects/WorkSpaceView.tsx | explorer.spec.ts | PASS |
| TLB-04 |  | Project Work Space | Entries: Refresh, open folder, copy path, storage, hidden items | packages/ui/src/projects/WorkSpaceView.tsx | explorer.spec.ts, desktop journey | PASS |
| LST-01 | UX-106 | Workspace, Project Work Space | Fields: Name, Description, Stage, Progress | packages/ui/src/projects/WorkSpaceView.tsx | workspace-and-projects.test.tsx, explorer.spec.ts | PASS |
| LST-02 | UX-106 | Workspace, Project Work Space | Head: One head that stays, sort, width | packages/ui/src/projects/WorkSpaceView.tsx, packages/ui/src/explorer/Explorer.tsx | explorer.spec.ts | PASS |
| LST-03 | UX-148 | Workspace, Project Work Space | Folders: Real hierarchy, open and close | packages/ui/src/projects/WorkSpaceView.tsx | explorer.spec.ts, explorer.test.tsx | PASS |
| GAL-01 |  | Workspace, Project Work Space | Look: Small tiles like Windows | packages/ui/src/explorer/Explorer.tsx, packages/ui/src/tokens/tokens.css | explorer.spec.ts | PASS |
| GAL-02 |  | Workspace, Project Work Space | Size: Same size as Windows at 100, 125 and 150 % | packages/ui/src/explorer/Explorer.tsx | none | NOT VERIFIED |
| GAL-03 |  | Workspace, Project Work Space | Hierarchy: Folders | packages/ui/src/projects/WorkSpaceView.tsx | explorer.spec.ts | PASS |
| GAL-04 |  | All | Switch: Change the layout | packages/ui/src/projects/WorkSpaceView.tsx, packages/api-contracts/src/schemas.ts | explorer.spec.ts, workspace-and-projects.test.tsx | PASS |
| INT-01 | UX-110 | Workspace, Project Work Space | Choose: Click, Ctrl, Shift, Ctrl+A, Escape | packages/ui/src/projects/WorkSpaceView.tsx | explorer.spec.ts | PASS |
| INT-02 | UX-110 | Workspace, Project Work Space | Open: Double click, Enter | packages/ui/src/projects/WorkSpaceView.tsx | explorer.spec.ts, desktop journey | PASS |
| INT-03 | UX-110 | Workspace, Project Work Space | Keys: Up, Down, Left, Right, Space, F2, Ctrl+C, X, V, Z | packages/ui/src/projects/WorkSpaceView.tsx | explorer.spec.ts, ux-upgrade, desktop journey | PASS |
| INT-04 | UX-110 | Workspace, Project Work Space | Right-click: Right-click, Shift+F10, ⋯ | packages/ui/src/projects/WorkSpaceView.tsx | workspace-and-projects.test.tsx, explorer.spec.ts | PASS |
| INT-05 | UX-110 | Workspace, Project Work Space | Stage: Set, several, Undo | packages/ui/src/projects/WorkSpaceView.tsx | explorer.spec.ts | PASS |
| INT-06 | UX-110 | Workspace, Project Work Space | Progress: Set, several, Undo | packages/ui/src/projects/WorkSpaceView.tsx | explorer.spec.ts | PASS |
| INT-07 | UX-110 | Workspace, Project Work Space | Description: Write in place | packages/ui/src/projects/WorkSpaceView.tsx | phase07-work-space | PASS |
| INT-08 | UX-110 | Workspace, Project Work Space | Hide: Hide and Undo | packages/ui/src/projects/WorkSpaceView.tsx | explorer.spec.ts, desktop journey | PASS |
| INT-09 | UX-109 | Workspace, Project Work Space | Hidden items: Show and restore hidden items | packages/ui/src/projects/WorkSpaceView.tsx | workspace-and-projects.test.tsx | PASS |
| INT-10 | UX-109 | Workspace, Project Work Space | Remove: Remove a file and choose Undo | packages/ui/src/projects/WorkSpaceView.tsx, apps/desktop/main/source-registry/capability-registry.ts, apps/api/src/modules/sources/sources.module.ts | workspace-and-projects.test.tsx, explorer.spec.ts, workspace-files-fs.test.ts, project-folder-publication.test.ts, desktop journey | PASS |
| INT-11 | UX-103 | Project Work Space | Move and Copy: Folder tree, path, search, New Folder, name used | packages/ui/src/projects/FileParts.tsx, apps/desktop/main/operations/file-operations-broker.ts | desktop journey, phase06-file-connection-engine | PASS |
| INT-12 | UX-107 | Workspace, Project Work Space | Details: Everything that is known, with the date | packages/ui/src/projects/WorkSpaceView.tsx, packages/ui/src/projects/FileParts.tsx | workspace-and-projects.test.tsx, phase07-work-space | PASS |
| INT-13 | UX-111 | Workspace, Project Work Space | Preview: Look at a file | packages/ui/src/projects/FileParts.tsx, apps/web/src/files/preview.ts | desktop journey, previews.test.ts | PASS |
| INT-14 | UX-148 | Phone | Touch: Tap, long press | packages/ui/src/projects/WorkSpaceView.tsx | adaptive-ui-responsive | NOT VERIFIED |
| STO-01 | UX-101 | Desktop app | Local Disk: After the first start | apps/desktop/main/storage/project-storage.ts | desktop journey, project-storage.test.ts | PASS |
| STO-02 | UX-101 | Organisation Settings | Network and cloud: Not connected | packages/ui/src/storage/StorageConnectionsPanel.tsx | desktop journey, storage-connections.spec.ts | PASS |
| STO-03 | UX-151 | Project Work Space | Storage away: Folder cannot be reached | packages/ui/src/projects/WorkSpaceView.tsx | desktop journey | PASS |
| OFF-01 | UX-151 | Project Work Space | No connection: Known and unknown Projects | apps/web/src/App.tsx, packages/ui/src/projects/WorkSpaceView.tsx | explorer.spec.ts, explorer.test.tsx | PASS |
| SEC-01 |  | Server | Change someone's registration: Any file without a Project | apps/api/src/modules/sources/sources.module.ts | workspace-files-api.test.ts | PASS |
| SEC-02 |  | Desktop app | Around a Project: A file in Workspace that a Project also holds | apps/desktop/main/operations/file-operations-broker.ts | workspace-files-fs.test.ts | PASS |
| SEC-03 |  | Desktop app | Access taken away after preparing: Rename or move | apps/desktop/main/operations/file-operations-broker.ts | workspace-files-fs.test.ts, phase06-file-connection-engine | PASS |
| SEC-04 |  | Project Work Space | View only: Open but not change | packages/ui/src/projects/WorkSpaceView.tsx | explorer.spec.ts, workspace-and-projects.test.tsx | PASS |
| QUA-01 | UX-149 | All three pages | Seven window sizes: Both layouts | packages/ui/src/tokens/tokens.css | pictures tour | PASS |
| QUA-02 | UX-143 | All three pages | Dark: Both layouts and dialogs | packages/ui/src/tokens/tokens.css | pictures tour | PASS |
| QUA-03 |  | All | Many files: 100, 1,000 and 10,000 | packages/ui/src/explorer/useWindowRows.ts | speed tour | PASS |
| QUA-04 |  | Desktop app | Installer: Install and start on Windows | scripts/package-desktop.mjs | desktop journey | PARTIAL |
| REF-01 |  |  | CWOS-Explorer.html: Compare the interactions | None | none | BLOCKED |

## Earlier recommendations

| ID | What this work did |
|---|---|
| UX-101 | Kept. Choosing a folder in connected storage is new |
| UX-102 | Kept, checked again on the desktop |
| UX-103 | Kept, with the path of the chosen folder |
| UX-105 | Changed: everything about the view is in one View menu |
| UX-106 | Kept, with four fields |
| UX-107 | Kept, with preview, reference number and Add to Projects |
| UX-108 | Kept, with Add to Projects and Pin |
| UX-109 | Kept, with Restore Hidden Items |
| UX-110 | Kept, with Ctrl+Shift+N and Ctrl+F |
| UX-111 | Kept |
| UX-112 | Kept, Workspace has an address too |
| UX-113 | Changed: Home, Workspace, Projects, Library, More |
| UX-114 | Kept, the heading leads to Workspace |
| UX-115 | Replaced by the fixed tabs |
| UX-116 | Replaced by one Overview |
| UX-117 | Kept |
| UX-118 | Kept |
| UX-137 | Not changed |
| UX-143 | Kept: one Explorer for all three pages |
| UX-144 | Kept |
| UX-145 | Kept |
| UX-147 | Changed to the new names |
| UX-148 | Kept |
| UX-149 | Kept |
| UX-150 | Kept |
| UX-151 | Kept |
| UX-152 | Kept |
