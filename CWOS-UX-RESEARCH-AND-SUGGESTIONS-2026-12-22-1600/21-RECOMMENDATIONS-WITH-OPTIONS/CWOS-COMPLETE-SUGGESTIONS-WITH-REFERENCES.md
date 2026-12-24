# 52 suggestions with options and references

22 December 2026. Advice only. Nothing in the application was changed. Gains are expected results, not measured ones. Reference pictures are not copied. Use the links to see them.

Where only option A is shown, one answer is clearly right and extra options were not invented.

| ID | Suggestion | Module | Priority | Decision |
|---|---|---|---|---|
| [UX-101](#ux-101) | Two storage lists contradict each other | Storage | Critical | You chose B |
| [UX-102](#ux-102) | New Project sends people away to connect storage | Projects | Critical | You chose B |
| [UX-103](#ux-103) | Move and Copy show a code instead of a folder | Work Space | Critical | Open |
| [UX-104](#ux-104) | A file result opens the Project, not the file | Search & AI | High | Open |
| [UX-105](#ux-105) | The View menu is one long list of technical lines | Work Space | High | Open |
| [UX-106](#ux-106) | The column header repeats for every folder and group | Work Space | Medium | Open |
| [UX-107](#ux-107) | File Details opens far from the file and ignores Escape | Work Space | Medium | Open |
| [UX-108](#ux-108) | Selecting several items gives no count and no actions | Work Space | High | Open |
| [UX-109](#ux-109) | Hiding a file gives no message and no Undo | Work Space | High | Open |
| [UX-110](#ux-110) | Arrow keys do not move through lists | Interaction | High | Open |
| [UX-111](#ux-111) | Opening a file in the browser is a dead end | Work Space | Medium | Open |
| [UX-112](#ux-112) | Pages have no address, so reload and Back lose the place | Navigation | High | You chose B |
| [UX-113](#ux-113) | People and Contacts can be reached only through Home | Navigation | High | You chose B |
| [UX-114](#ux-114) | The My Work sidebar stays open on pages that are not My Work | Navigation | Medium | You chose A |
| [UX-115](#ux-115) | Project tabs should be few, short and personal | Navigation | High | You chose B |
| [UX-116](#ux-116) | Overview becomes three tabs: About, Notes and Documents | Overview | High | You chose B |
| [UX-117](#ux-117) | Scroll position, month and search results are forgotten | Navigation | Medium | Open |
| [UX-118](#ux-118) | The Dashboard hides the Project tabs | Projects | Low | Open |
| [UX-119](#ux-119) | Completing a Task needs a drop-down | Tasks | High | You chose B |
| [UX-120](#ux-120) | New Task is a tall form, and ten Tasks need ten forms | Tasks | High | You chose A |
| [UX-121](#ux-121) | Tasks cannot be selected together | Tasks | Medium | Open |
| [UX-122](#ux-122) | Deleting a Task offers no Undo | Tasks | High | You chose B |
| [UX-123](#ux-123) | Request reassignment exists but no page offers it | Tasks | High | You chose A |
| [UX-124](#ux-124) | An Event cannot be edited | Schedule | Critical | Open |
| [UX-125](#ux-125) | The Schedule toolbar has two create buttons and five filters | Schedule | Medium | Open |
| [UX-126](#ux-126) | Items at the same hour stack below each other | Schedule | Medium | Open |
| [UX-127](#ux-127) | Two places still show the wrong time zone | Schedule | Critical | Open |
| [UX-128](#ux-128) | Seven “New” buttons open five different layouts | Interaction | High | You chose B |
| [UX-129](#ux-129) | Minutes are plain text, and actions are typed twice | Meetings | High | Open |
| [UX-130](#ux-130) | Board cards show buttons instead of the Board | Boards | High | Open |
| [UX-131](#ux-131) | The Board editor shows about twenty tools at once | Boards | High | You chose A |
| [UX-132](#ux-132) | Pickers repeat a solid button on every row | Boards | Low | Open |
| [UX-133](#ux-133) | Every member row shows “Remove from Organisation” in red | People | Medium | Open |
| [UX-134](#ux-134) | Contacts is a long list without phone numbers | Contacts | Medium | Open |
| [UX-135](#ux-135) | Search results are fifteen look-alike cards | Search & AI | High | Open |
| [UX-136](#ux-136) | The field invites questions it cannot answer | Search & AI | High | Open |
| [UX-137](#ux-137) | The floating AI button covers row actions | Search & AI | High | You chose A |
| [UX-138](#ux-138) | A notification can be opened but not put off | Notifications | Low | Open |
| [UX-139](#ux-139) | Active sessions cannot be recognised or signed out | Account | High | Open |
| [UX-140](#ux-140) | Preferences hides notifications below 33 shortcut fields | Account | Medium | You chose B |
| [UX-141](#ux-141) | Help is one list of 98 topics | Help | Medium | Open |
| [UX-142](#ux-142) | Billing shows forms that do not save | Billing | High | Open |
| [UX-143](#ux-143) | The same parts come in different sizes | Design system | High | You chose A |
| [UX-144](#ux-144) | Motion uses eleven different lengths | Design system | Low | Open |
| [UX-145](#ux-145) | Some layers ignore Escape and keep focus outside | Interaction | High | Open |
| [UX-146](#ux-146) | A technical notice stays on every Notes page | Design system | Medium | Open |
| [UX-147](#ux-147) | Some words are for engineers | Wording | High | Open |
| [UX-148](#ux-148) | Trees, rows and tabs need clearer structure | Accessibility | Medium | Open |
| [UX-149](#ux-149) | On phones, pages are small desktops | Mobile | Medium | Open |
| [UX-150](#ux-150) | Dates still appear in two formats | Design system | Low | Open |
| [UX-151](#ux-151) | Empty pages say what is missing, not what to do | Design system | Low | Open |
| [UX-152](#ux-152) | Red outlined buttons repeat in ordinary lists | Design system | Medium | Open |

<a id="ux-101"></a>
## UX-101 Two storage lists contradict each other

| Module | Page | Component | Workflow | Specification | Priority | Type |
|---|---|---|---|---|---|---|
| Storage | Organisation Settings → Connections; New Project → Connect Storage | Connection list | Connect storage, create a Project | Product §14, §20.2; UX §10, §30; owner storage-first amendment | Critical | Functional defect |

**Decision:** Owner chose option B. One list, one page (22 December 2026)

**Today:** Organisation Settings lists four storage connections, all “Connected”. New Project then says to connect storage first, and its Connections & Storage page says none is connected. The second page keeps its own list in the browser, not on the server.

![Existing application](../18-CURRENT-SCREENSHOTS/probe-storage/03-connections-and-storage-says-none.png)

More: [probe-storage/01-org-settings-connections.png](../18-CURRENT-SCREENSHOTS/probe-storage/01-org-settings-connections.png)

**Problem:** The product says two opposite things about the most important setup step. People will connect the same folder twice or believe the app is broken. On another computer the second list is empty again. Affects: Every owner and admin. How often: At setup and with every new Project. Principle: One source of truth; visibility of system status.

**References**

1. [Autodesk Docs: Folders and permissions](https://www.autodesk.com/learn/ondemand/module/set-folder-structures-and-permissions-in-autodesk-docs). Project templates bring folders and permissions. Good: Studios repeat the same structure. Less good: Writing to customer storage needs a preview. For CWOS: One place decides which folders a project uses.
2. [OneDrive: Files On-Demand](https://support.microsoft.com/en-us/office/save-disk-space-with-onedrive-files-on-demand-for-windows-0e6860d3-d9f3-4971-b321-7092438fb38e). Icons show if a file is online only or on this device. Good: Answers “can I open this on site?”. Less good: Needs a reliable state from the provider. For CWOS: State is shown where the file is, from one source.
3. [Dropbox: Sync icons](https://help.dropbox.com/sync/sync-icons-windows). Each file shows a small icon for synced, syncing, ignored or failed. Good: State is seen where the file is. Less good: Icons need a legend. For CWOS: The same status appears everywhere.

**Options**

| Option | What happens | Path | Good | Less good | Effort | Specification |
|---|---|---|---|---|---|---|
| A | Show the same server list on both pages. | New Project → list shows the four connections → choose one → Create | Contradiction gone. | Two pages for one subject. | Medium | None. Fits the current specification. |
| B (advice) (your choice) | Keep Organisation Settings → Connections as the only page. New Project picks from that list and can add a folder in the dialog. | New Project → choose a connection or Choose folder… → Create | One place to learn and to support. | Needs the dialog change in UX-102. | Medium | Wording: name the one page. |
| C | Give storage its own place next to Library. | Storage in the navigation → list → connect | Easy to find for everyone. | Changes approved navigation. | Large | Navigation amendment. |

Proposed design: [new-project.png](../19-PROPOSED-MOCKUPS/new-project.png)

**Advice: option B.** You chose this direction. It removes the contradiction instead of copying it.

- **Expected gain:** No false “not connected” message. Setup works the same on every device.
- **Access:** None
- **Risk:** Existing browser-only entries must be matched to server connections.

<a id="ux-102"></a>
## UX-102 New Project sends people away to connect storage

| Module | Page | Component | Workflow | Specification | Priority | Type |
|---|---|---|---|---|---|---|
| Projects | New Project | Dialog | Create a Project | Product §8.6; UX §20B.2, §30.2; owner storage-first amendment | Critical | Usability issue |

**Decision:** Owner chose option B. Connect inside dialog (approved earlier, not built). Continues UX-002 of the earlier review

**Today:** Create Project stays off until storage is connected. Connect Storage opens another page and the typed name is lost. The dialog says “writable storage destination” and “real Project directory”.

![Existing application](../18-CURRENT-SCREENSHOTS/probe-storage/02-new-project-asks-for-storage.png)

**Problem:** The first real task ends on a settings page. Nothing leads back. Affects: Owners and leads. How often: First Project of every studio, and each new folder. Principle: Match the real world; keep people in their task.

**References**

1. [Nielsen Norman Group: Modal and nonmodal dialogs](https://www.nngroup.com/articles/modal-nonmodal-dialog/). Modals interrupt and hide context, so keep them for important moments. Good: Helps choose popover, panel or dialog. Less good: None. For CWOS: Finish a short task in one layer.
2. [Autodesk Docs: Folders and permissions](https://www.autodesk.com/learn/ondemand/module/set-folder-structures-and-permissions-in-autodesk-docs). Project templates bring folders and permissions. Good: Studios repeat the same structure. Less good: Writing to customer storage needs a preview. For CWOS: A project starts from its folder structure.
3. [Windows File Explorer: Details pane](https://support.microsoft.com/en-us/windows/experience/fileexplorer/file-explorer-in-windows). A side pane shows information about the selected file. It is off until the person turns it on. Good: Information follows the selection. Less good: Takes width from the list. For CWOS: The system folder picker is already familiar.

**Options**

| Option | What happens | Path | Good | Less good | Effort | Specification |
|---|---|---|---|---|---|---|
| A | Keep the detour, but keep the name and return to the dialog. | Name → Connect Storage page → back → Create | Small change. | Still a trip to settings. | Small | None. Fits the current specification. |
| B (advice) (your choice) | Three rows in one dialog: name, location, section. Location lists connected folders and has Choose folder… | Name → pick a location → Create | One flow. The person sees which folder will be made. | The dialog must show connection errors. | Medium | None. Fits the current specification. |

Proposed design: [new-project.png](../19-PROPOSED-MOCKUPS/new-project.png)

**Advice: option B.** You approved this on 22 December. It keeps storage-first and removes the detour.

- **Expected gain:** One page change and one repeated field fewer (estimate).
- **Access:** Focus stays in one dialog.
- **Risk:** A slow network drive needs a clear waiting state.

<a id="ux-103"></a>
## UX-103 Move and Copy show a code instead of a folder

| Module | Page | Component | Workflow | Specification | Priority | Type |
|---|---|---|---|---|---|---|
| Work Space | File menu → Move to… and Copy to… | Destination field | Organise real folders | Product §15; UX §29–30; Technical §24 | Critical | Functional defect |

**Decision:** Awaiting owner review

**Today:** The destination field shows “587fc789-6fc6-493a-…”. The only choice is “Courtyard House (local_fs)”, so a file can only go to the top folder. A tick box says “Approve copy-verify-delete if moving across storage providers”.

![Existing application](../18-CURRENT-SCREENSHOTS/probe3/02-move-dialog-shows-code.png)

More: [probe3/03-move-dialog-destinations.png](../18-CURRENT-SCREENSHOTS/probe3/03-move-dialog-destinations.png)

**Problem:** People cannot tell where the file will go and cannot choose a subfolder. A mistake moves a real drawing. Affects: Everyone with Edit access. How often: Daily in active Projects. Principle: Recognition over recall; speak the user’s language.

**References**

1. [Windows File Explorer: Details pane](https://support.microsoft.com/en-us/windows/experience/fileexplorer/file-explorer-in-windows). A side pane shows information about the selected file. It is off until the person turns it on. Good: Information follows the selection. Less good: Takes width from the list. For CWOS: Choosing a folder from a tree is the habit every studio has.
2. [Autodesk Docs: Search and filter files](https://help.autodesk.com/cloudhelp/ENU/Docs-Files/files/Search_Files.html). Results show the folder path and can be filtered by type, version and date, as a list or thumbnails. Good: The path tells two similar drawings apart. Less good: Many filters for a small studio. For CWOS: Folder paths identify a place.
3. [Synology Drive: Conflict rules](https://kb.synology.com/en-global/DSM/help/SynologyDriveClient/synologydriveclient?version=7). When two versions clash, the losing one is kept with the computer name and date in its file name. Good: Nothing is lost silently. Less good: Extra files pile up. For CWOS: When names clash, both files are kept and named clearly.

**Options**

| Option | What happens | Path | Good | Less good | Effort | Specification |
|---|---|---|---|---|---|---|
| A | Show the folder name and list every subfolder in the select. | Move to… → open list → pick → Move | Quick to do. | Long lists are hard to scan. | Small to medium | None. Fits the current specification. |
| B (advice) | Show the folder tree in the dialog with the current folder open, a search field and New Folder. The button reads “Move to 04 Design Development”. | Move to… → click a folder → Move to 04 Design Development | Familiar, exact and safe. | A little more to build. | Medium | None. Fits the current specification. |
| C | Rely on drag and drop only. | Drag the file to a folder | Fast with a mouse. | Not possible for keyboard or touch. | Small | Breaks the rule for a non-drag alternative. |

Proposed design: [move-dialog.png](../19-PROPOSED-MOCKUPS/move-dialog.png)

**Advice: option B.** Moving files is a core act here. The tree already exists in Work Space.

- **Expected gain:** Fewer wrong moves. One dialog for Move and Copy.
- **Access:** Tree with arrow keys.
- **Risk:** Very large trees need loading per level.

<a id="ux-104"></a>
## UX-104 A file result opens the Project, not the file

| Module | Page | Component | Workflow | Specification | Priority | Type |
|---|---|---|---|---|---|---|
| Search & AI | Search results | Result action | Find and open a drawing | UX §42; Product §21 | High | Usability issue |

**Decision:** Awaiting owner review. Continues UX-004 of the earlier review

**Today:** Searching “Courtyard” gives 15 results. Each has the same button, “Open Project”. For a file it opens Work Space at the top without showing the file.

![Existing application](../18-CURRENT-SCREENSHOTS/probe2-misc/03-search-results.png)

**Problem:** The person must look for the drawing a second time. Affects: Everyone. How often: Many times a day. Principle: Flexibility and efficiency.

**References**

1. [macOS Spotlight: Keyboard shortcuts](https://support.apple.com/guide/mac-help/spotlight-keyboard-shortcuts-mh26783/mac). Return opens the result, Space previews it and Cmd+R shows it in the Finder. Good: Each result has one main action and a second one. Less good: Shortcuts need to be learned. For CWOS: Return opens the result. A second key shows it in its folder.
2. [Windows Search: Previews and file location](https://support.microsoft.com/en-us/windows/experience/do-more-with-windows-search). Results show a preview with place and date. A right-click opens the file location. Good: Confirms the right file before opening. Less good: The new version is still rolling out. For CWOS: Open file location is a normal second action.
3. [Autodesk Docs: Search and filter files](https://help.autodesk.com/cloudhelp/ENU/Docs-Files/files/Search_Files.html). Results show the folder path and can be filtered by type, version and date, as a list or thumbnails. Good: The path tells two similar drawings apart. Less good: Many filters for a small studio. For CWOS: The path tells two revisions apart.

**Options**

| Option | What happens | Path | Good | Less good | Effort | Specification |
|---|---|---|---|---|---|---|
| A | Rename the button Show in Project and highlight the row. | Search → Show in Project → row highlighted → open | Leads to the file. | One more double-click. | Small to medium | None. Fits the current specification. |
| B (advice) | The title opens the item itself. A second link says Show in Project. The path is shown below. | Search → Enter → drawing opens (desktop app) | Fewest steps. Same rule for every type. | Opening needs the desktop app. | Medium | None. Fits the current specification. |

Proposed design: [search-results.png](../19-PROPOSED-MOCKUPS/search-results.png)

**Advice: option B.** Finding a drawing is the most repeated act in a studio.

- **Expected gain:** The second search by eye disappears (estimate).
- **Access:** The highlighted row gets focus.
- **Risk:** Access must be checked again when opening.

<a id="ux-105"></a>
## UX-105 The View menu is one long list of technical lines

| Module | Page | Component | Workflow | Specification | Priority | Type |
|---|---|---|---|---|---|---|
| Work Space | Work Space → View | View menu | Sort and filter files | UX §29; Product §15 | High | Usability issue |

**Decision:** Awaiting owner review

**Today:** One menu holds four sort lines and at least eleven filter lines such as “Filter: Stage = Schematic Design”. It fills the screen and grows with every Stage. Tasks and Library use a different View panel.

![Existing application](../18-CURRENT-SCREENSHOTS/project/03-work-space-view-menu.png)

More: [tasks/07-task-view-menu.png](../18-CURRENT-SCREENSHOTS/tasks/07-task-view-menu.png)

**Problem:** Hard to scan, and only one filter can be seen at a time. Three modules have three designs for View. Affects: Leads and architects. How often: Daily. Principle: Consistency; aesthetic and minimalist design.

**References**

1. [Google Drive: Filter chips](https://support.google.com/drive/answer/2424384?hl=en). Chips above the list filter by type, people, date and location. Good: Active filters are always visible. Less good: Chips use a row of space. For CWOS: Active filters sit above the list as chips.
2. [Autodesk Docs: Search and filter files](https://help.autodesk.com/cloudhelp/ENU/Docs-Files/files/Search_Files.html). Results show the folder path and can be filtered by type, version and date, as a list or thumbnails. Good: The path tells two similar drawings apart. Less good: Many filters for a small studio. For CWOS: Filters are grouped by property.
3. [Nielsen Norman Group: Progressive disclosure](https://www.nngroup.com/articles/progressive-disclosure/). Show the main options first and the rest on request. More than two levels confuses. Good: Calm screens with full power. Less good: The split must be right. For CWOS: Show the few main choices first.

**Options**

| Option | What happens | Path | Good | Less good | Effort | Specification |
|---|---|---|---|---|---|---|
| A | Group the menu with headings Sort, Stage and Progress. | View → choose | Small change. | Still long. | Small | None. Fits the current specification. |
| B (advice) | Use the panel from Tasks: Sort, Stage, Progress and Show. Active filters appear as removable chips above the files. | View → Stage: Tender → chip “Tender ×” shows | Same View everywhere. Filters are never forgotten. | One more row when a filter is on. | Medium | None. Fits the current specification. |

Proposed design: [work-space.png](../19-PROPOSED-MOCKUPS/work-space.png)

**Advice: option B.** Tasks already has the better pattern in CWOS.

- **Expected gain:** Several filters at once, and one way to do it across modules.
- **Access:** Labelled fields instead of 15 menu lines.
- **Risk:** None found.

<a id="ux-106"></a>
## UX-106 The column header repeats for every folder and group

| Module | Page | Component | Workflow | Specification | Priority | Type |
|---|---|---|---|---|---|---|
| Work Space | Work Space and Tasks lists | Table header | Scan files and Tasks | UX §29, §24 | Medium | Optional enhancement |

**Decision:** Awaiting owner review

**Today:** Each folder repeats Name, Description, Stage, Progress, Reference No. and Application. Tasks repeats its header per status.

![Existing application](../18-CURRENT-SCREENSHOTS/project/01-work-space.png)

**Problem:** The same header shows four times on the first screen for a Project with 13 files. Real Projects have hundreds. Affects: Everyone. How often: Every visit. Principle: Aesthetic and minimalist design.

**References**

1. [Windows File Explorer: Details pane](https://support.microsoft.com/en-us/windows/experience/fileexplorer/file-explorer-in-windows). A side pane shows information about the selected file. It is off until the person turns it on. Good: Information follows the selection. Less good: Takes width from the list. For CWOS: One header for the whole list.
2. [Things 3: Selecting and moving items](https://culturedcode.com/things/support/articles/9651894/). Click selects, Shift or Cmd click selects several, and the group moves together. Good: The same habit as the file system. Less good: Not obvious without a hint. For CWOS: Group titles are light text, not new tables.

**Options**

| Option | What happens | Path | Good | Less good | Effort | Specification |
|---|---|---|---|---|---|---|
| A (advice) | One header that stays at the top while scrolling. Folders become light section rows. | Scroll → header stays | More files on screen. | Folders need a clear row style. | Medium | None. Fits the current specification. |
| B | Keep headers but hide them for folders with fewer than three files. | No change in use | Small change. | Uneven look. | Small | None. Fits the current specification. |

Proposed design: [work-space.png](../19-PROPOSED-MOCKUPS/work-space.png)

**Advice: option A.** It is what Explorer and Finder do.

- **Expected gain:** About one more file per folder on screen.
- **Access:** One table is easier to read out than many.
- **Risk:** Column moving must keep working.

<a id="ux-107"></a>
## UX-107 File Details opens far from the file and ignores Escape

| Module | Page | Component | Workflow | Specification | Priority | Type |
|---|---|---|---|---|---|---|
| Work Space | File menu → Details | File Details popover | Check a file | UX §29 (compact on-demand popover); acceptance check M-0081 | Medium | Inconsistency |

**Decision:** Awaiting owner review

**Today:** Details opens a 432 px box. Focus does not move into it, Escape does not close it, and it has no dialog role.

![Existing application](../18-CURRENT-SCREENSHOTS/probe-overlays/06-file-details.png)

**Problem:** Keyboard users cannot reach or close it as they do elsewhere. Affects: Leads and document managers. How often: Weekly. Principle: Consistency and standards.

**References**

1. [macOS Finder: Quick Look](https://support.apple.com/guide/mac-help/preview-a-file-mh14119/mac). Space previews the selected file. Space or Escape closes it, and arrow keys move to the next file. Good: Checks a file without opening its app. Less good: Needs a preview for each file type. For CWOS: Space shows, Space or Escape closes, arrows move on.
2. [Windows File Explorer: Details pane](https://support.microsoft.com/en-us/windows/experience/fileexplorer/file-explorer-in-windows). A side pane shows information about the selected file. It is off until the person turns it on. Good: Information follows the selection. Less good: Takes width from the list. For CWOS: A pane can follow the selection.
3. [Apple HIG: Popovers](https://developer.apple.com/design/human-interface-guidelines/popovers). Use for a small amount of content, one at a time, and a sheet on small screens. Good: Clear limit. Less good: Apple platforms first. For CWOS: A popover suits a small amount of content.

**Options**

| Option | What happens | Path | Good | Less good | Effort | Specification |
|---|---|---|---|---|---|---|
| A | Keep the approved popover. Attach it to the row and use the shared overlay rules. | Details → read → Escape | Matches the specification. | One file at a time. | Small | None. Fits the current specification. |
| B (advice) | As A, and arrow keys move to the next file while it is open. | Details → ↓ → next file | Checks a set of drawings quickly. | Needs arrow keys in the list (UX-110). | Small to medium | Small addition. |
| C | A side pane that follows the selection. | Click files, read at the side | Best for long checks. | Takes width and changes an approved pattern. | Medium | Changes UX §29. |

No mockup. The change is described in words.

**Advice: option B.** It keeps your approved popover and adds the useful part of Quick Look.

- **Expected gain:** Checking ten files takes ten key presses, not twenty clicks (estimate).
- **Access:** Focus and Escape work.
- **Risk:** None found.

<a id="ux-108"></a>
## UX-108 Selecting several items gives no count and no actions

| Module | Page | Component | Workflow | Specification | Priority | Type |
|---|---|---|---|---|---|---|
| Work Space | Work Space, Library, Documents, Tasks | Selection bar | Change many items | Product §15; UX §29, §24 | High | Usability issue |

**Decision:** Awaiting owner review

**Today:** Shift-click selected four files and Ctrl-click two. Nothing says how many. Setting a Stage for the set is not offered. Tasks cannot be multi-selected at all.

![Existing application](../18-CURRENT-SCREENSHOTS/probe2-files/01-shift-range.png)

**Problem:** Issuing 40 drawings means setting the Stage 40 times. Affects: Leads issuing drawing sets. How often: At every issue or tender. Principle: Visibility of system status; efficiency.

**References**

1. [Asana: Bulk actions in lists](https://help.asana.com/s/article/save-time-in-asana?language=en_US). Shift selects a range and Ctrl or Cmd adds single tasks. The selection can then be assigned, dated, moved, completed or deleted. Good: One change for many tasks. Less good: A wrong bulk change is larger, so Undo is needed. For CWOS: Select, then assign, date, move or complete together.
2. [ClickUp: Bulk Action Toolbar](https://help.clickup.com/hc/en-us/articles/6309768265495-Manage-tasks-with-the-Bulk-Action-Toolbar). A toolbar appears once tasks are selected. It can also stop notifications for the bulk change. Good: Actions appear only when useful. Less good: A long toolbar is hard to scan. For CWOS: The bar appears only when items are selected.
3. [Notion Calendar: Manage events](https://www.notion.com/help/manage-your-calendars-and-events). Shift selects several events, which then move together. Right-click shows the actions. Good: Rescheduling a day is quick. Less good: Hidden unless people know it. For CWOS: Even calendars let people move several items.

**Options**

| Option | What happens | Path | Good | Less good | Effort | Specification |
|---|---|---|---|---|---|---|
| A | Show “4 selected” with Clear. | Select → see the count | Small change. | Still no group action. | Small | None. Fits the current specification. |
| B (advice) | A bar at the bottom of the list: count, Set Stage, Set progress, Move, Copy, More, Clear. Only actions allowed for every selected item are active. | Shift-click a set → Set Stage → Tender | Forty changes become three clicks. | Permissions must be checked per file. | Medium | New command. Needs approval. |

Proposed design: [work-space.png](../19-PROPOSED-MOCKUPS/work-space.png)

**Advice: option B.** Issuing sets is the heart of studio work, and selection already works.

- **Expected gain:** About 80 clicks become 3 for 40 files (estimate).
- **Access:** The count is announced.
- **Risk:** A partial failure must list the files that did not change.

<a id="ux-109"></a>
## UX-109 Hiding a file gives no message and no Undo

| Module | Page | Component | Workflow | Specification | Priority | Type |
|---|---|---|---|---|---|---|
| Work Space | File menu → Hide from Work Space | Feedback | Tidy a Project | UX §20C; Product §24 | High | Usability issue |

**Decision:** Awaiting owner review

**Today:** The row disappears at once. No message and no Undo were shown in the test. Show hidden items sits in the ⋯ menu.

![Existing application](../18-CURRENT-SCREENSHOTS/probe3/01-after-hide.png)

**Problem:** It looks the same as deleting a real file. Affects: Everyone with Edit access. How often: Weekly. Principle: User control and freedom.

**References**

1. [Nielsen Norman Group: User control and freedom](https://www.nngroup.com/articles/user-control-and-freedom/). People need a visible way out and a visible Undo. Good: Safe exploration. Less good: None. For CWOS: Undo must be visible.
2. [Todoist: Complete with Undo](https://www.todoist.com/help/todoist/features/complete-a-task-with-a-recurring-date-dmI6SVqdP). After completing, an Undo message appears at the bottom left for a few seconds. Good: One click to complete and one to recover. Less good: The message is short, so people can miss it. For CWOS: A short message with Undo.
3. [Ant Design: Feedback](https://ant.design/docs/spec/feedback/). Lists when to use a message, notification, popconfirm or dialog. Good: It is the CWOS design system. Less good: Leaves some choices open. For CWOS: Ant Design message suits this.

**Options**

| Option | What happens | Path | Good | Less good | Effort | Specification |
|---|---|---|---|---|---|---|
| A (advice) | Message: “Material board.psd is hidden. The file stays in your storage.” with Undo. | Hide → message → Undo | Clear and calm. Same as Archive. | None found. | Small | None. Fits the current specification. |

No mockup. The change is described in words.

**Advice: option A.** The same pattern now works for Archive.

- **Expected gain:** No fear of losing files.
- **Access:** Announced as a status message.
- **Risk:** None found.

<a id="ux-110"></a>
## UX-110 Arrow keys do not move through lists

| Module | Page | Component | Workflow | Specification | Priority | Type |
|---|---|---|---|---|---|---|
| Interaction | Work Space, Library, Tasks, Notes, Contacts | Lists | Move through a list | UX §13–14, §44 | High | Usability issue |

**Decision:** Awaiting owner review

**Today:** With a file or Task selected, the Down key does nothing. Tab goes through every control of every row: Work Space has 161 controls for 13 files. Space does nothing.

![Existing application](../18-CURRENT-SCREENSHOTS/project/01-work-space.png)

**Problem:** Lists do not behave like Explorer, Finder or mail. Keyboard users pass about a dozen controls per file. Affects: Daily and keyboard users. How often: All day. Principle: Consistency with platform habits.

**References**

1. [W3C: Authoring Practices 1.2](https://www.w3.org/TR/2021/NOTE-wai-aria-practices-1.2-20211129/). Describes keys and focus for dialogs, menus, trees and grids. Good: One shared behaviour. Less good: Long document. For CWOS: A grid has one tab stop, and arrows move inside.
2. [macOS Finder: Quick Look](https://support.apple.com/guide/mac-help/preview-a-file-mh14119/mac). Space previews the selected file. Space or Escape closes it, and arrow keys move to the next file. Good: Checks a file without opening its app. Less good: Needs a preview for each file type. For CWOS: Arrows and Space work together.
3. [Linear: Peek](https://linear.app/docs/custom-views). Space shows a quick view of the selected item. Holding it shows it for a moment. Good: Look without leaving. Less good: Needs arrow keys in lists. For CWOS: Space gives a quick look at an item.

**Options**

| Option | What happens | Path | Good | Less good | Effort | Specification |
|---|---|---|---|---|---|---|
| A (advice) | Up and Down move the row, Enter opens and Space opens Details. Tab leaves the list. | Click a file → ↓ ↓ → Enter | Expected by everyone. | Inline fields need Enter or F2 first. | Medium | None. Fits the current specification. |

No mockup. The change is described in words.

**Advice: option A.** There is one well-known answer.

- **Expected gain:** One tab stop instead of about 150.
- **Access:** Large improvement.
- **Risk:** Existing row shortcuts must stay.

<a id="ux-111"></a>
## UX-111 Opening a file in the browser is a dead end

| Module | Page | Component | Workflow | Specification | Priority | Type |
|---|---|---|---|---|---|---|
| Work Space | Browser → double-click a file | Message | Open a drawing in a browser | UX §30; Product §14 | Medium | Usability issue |

**Decision:** Awaiting owner review. Continues UX-029 of the earlier review

**Today:** A message says the desktop app is needed. It offers nothing to do.

![Existing application](../18-CURRENT-SCREENSHOTS/project/01-work-space.png)

**Problem:** True for local folders, but the person is stuck. Affects: People on site or on a shared computer. How often: Weekly. Principle: Help people recover.

**References**

1. [Autodesk Docs: File viewer](https://help.autodesk.com/cloudhelp/ENU/Docs-Files/files/View_Files.html). The viewer moves to the next file and searches the folder without closing. Good: No return trip to the list. Less good: Needs a built-in viewer. For CWOS: Web viewing is the long-term answer in the building industry.
2. [Windows Search: Previews and file location](https://support.microsoft.com/en-us/windows/experience/do-more-with-windows-search). Results show a preview with place and date. A right-click opens the file location. Good: Confirms the right file before opening. Less good: The new version is still rolling out. For CWOS: Showing the place is a normal fallback.

**Options**

| Option | What happens | Path | Good | Less good | Effort | Specification |
|---|---|---|---|---|---|---|
| A (advice) | Say where the file is, with Open in the desktop app and Copy path. | Double-click → Copy path or open the app | Always one next step. | The app link must be registered. | Small to medium | None. Fits the current specification. |
| B | As A, and show PDF and image files in the browser when the storage provider allows it. | Double-click a PDF → preview | Useful on site. | Needs provider access and a security check. | Large | Product §14 addition. |

No mockup. The change is described in words.

**Advice: option A.** It ends the dead end now. B can follow with cloud storage.

- **Expected gain:** Fewer dead ends.
- **Access:** Real buttons.
- **Risk:** Show paths only to people with access.

<a id="ux-112"></a>
## UX-112 Pages have no address, so reload and Back lose the place

| Module | Page | Component | Workflow | Specification | Priority | Type |
|---|---|---|---|---|---|---|
| Navigation | Whole web app | Page address | Return, reload, share | Product §24; UX §43; checks M-0316, M-0317, M-0348 | High | Usability issue |

**Decision:** Owner chose option B. Every page and record (22 December 2026)

**Today:** The address stays “/” on Tasks, Schedule, Meetings and inside Projects. Reload returns to Home. Back from an opened search result lost all 15 results. Back from a Meeting went to My Projects, not to the Meetings list.

![Existing application](../18-CURRENT-SCREENSHOTS/probe-context/02-browser-back-from-meeting.png)

**Problem:** The browser’s own buttons cannot be trusted, and a colleague cannot be sent to “this page”. Affects: All browser users. How often: Daily. Principle: User control and freedom.

**References**

1. [Notion: Keyboard shortcuts](https://www.notion.com/help/keyboard-shortcuts). Back, forward and search have keys, and every page has its own link. Good: Works like the web people know. Less good: Many keys. For CWOS: Back, forward and copy link work on every page.
2. [Speckle: Projects](https://docs.speckle.systems/workspaces/projects). A project holds the models, their versions and the people who work on them. Good: One container for shared work. Less good: Made for models, not drawings. For CWOS: A project is the shared container that people return to.
3. [Google Drive: Details and activity](https://support.google.com/drive/answer/2409045?hl=en&co=GENIE.Platform%3DDesktop). File information opens in a side panel with details and activity. Good: The list stays visible. Less good: Two tabs can hide what is needed. For CWOS: A file opens from its own link.

**Options**

| Option | What happens | Path | Good | Less good | Effort | Specification |
|---|---|---|---|---|---|---|
| A | Give pages an address, not single records. | Tasks → reload → Tasks | Most of the gain. | Back still loses an open Task. | Medium | None. Fits the current specification. |
| B (advice) (your choice) | Give every page and record an address. An open Task or Meeting is part of it. | Open a Task → Back → list at the same place | Works like the web. Links can be shared. | More work and access checks on every open. | Large | Completes the deep links already specified. |

No mockup. The change is described in words.

**Advice: option B.** You chose this direction. Links for some places already exist and can be reused.

- **Expected gain:** No lost place on reload.
- **Access:** Page titles can change with the page.
- **Risk:** Addresses must not show names of private items.

<a id="ux-113"></a>
## UX-113 People and Contacts can be reached only through Home

| Module | Page | Component | Workflow | Specification | Priority | Type |
|---|---|---|---|---|---|---|
| Navigation | Top bar | Navigation items | Reach People and Contacts | UX §1–19; Home and navigation amendment of 17 December 2026 | High | Usability issue |

**Decision:** Owner chose option B. Add both under More (22 December 2026)

**Today:** The top bar has Home, My Work, Projects and Library. From Tasks, a colleague’s details are three clicks away. When People is open, nothing in the bar shows where you are.

![Existing application](../18-CURRENT-SCREENSHOTS/people/01-people-members.png)

**Problem:** “What is the engineer’s number?” starts with leaving the page. Affects: Leads, admins, office managers. How often: Daily. Principle: Visibility of where you are.

**References**

1. [Slack: User groups](https://slack.com/help/articles/212906697). Groups are managed apart from places to talk. Good: Supports the CWOS Team rule. Less good: An extra idea for small studios. For CWOS: People and groups are managed in one known place.
2. [Microsoft 365: Admin center overview](https://learn.microsoft.com/en-us/microsoft-365/admin/admin-overview/admin-center-overview?view=o365-worldwide). Frequent admin tasks are cards that can be moved. Good: Shows how a control centre can start. Less good: Needs many tools behind it. For CWOS: Rare destinations can be added to the menu when needed.
3. [Nielsen Norman Group: Icon usability](https://www.nngroup.com/articles/icon-usability/). Few icons are understood by all, so they need visible labels. Good: Fewer wrong guesses. Less good: Labels take space. For CWOS: A menu needs words, not only an icon.

**Options**

| Option | What happens | Path | Good | Less good | Effort | Specification |
|---|---|---|---|---|---|---|
| A | Put both in the bar. | People → person | One click. | Six items are tight at 1024 px. | Small | Amends the navigation rule. |
| B (advice) (your choice) | Add More with People, Contacts and Organisation Settings. More shows the current page name when one is open. | More → People → person | Quiet bar. Two clicks from anywhere. | One more item. | Small | Amends the navigation rule. |
| C | Keep Home as the way in. | Home → People → person | No change. | Problem stays. | None | None. Fits the current specification. |

Proposed design: [navigation.png](../19-PROPOSED-MOCKUPS/navigation.png)

**Advice: option B.** You chose this. It keeps the bar calm and shows the current place.

- **Expected gain:** One click fewer and no trip through Home.
- **Access:** Current page is announced.
- **Risk:** Members must not see Organisation Settings.

<a id="ux-114"></a>
## UX-114 The My Work sidebar stays open on pages that are not My Work

| Module | Page | Component | Workflow | Specification | Priority | Type |
|---|---|---|---|---|---|---|
| Navigation | Settings, Preferences, Profile, Projects, Library, People | My Work sidebar | Know where you are | UX §1–19; Product §4–5 | Medium | Inconsistency |

**Decision:** Owner chose option A. Follow Notion: no work sidebar in Settings and Preferences (22 December 2026)

**Today:** On Settings, Preferences, People and Library the sidebar still says My Work and lists My Projects, Boards and Tasks. Hide My Work sidebar exists as a small icon.

![Existing application](../18-CURRENT-SCREENSHOTS/settings/08-account-settings.png)

More: [library/01-org-library.png](../18-CURRENT-SCREENSHOTS/library/01-org-library.png)

**Problem:** Two navigations give two answers to “where am I?”. In Settings the list has nothing to do with the page. Affects: New users most of all. How often: Every visit. Principle: Consistency; visibility of status.

**References**

1. [Notion: Sidebar](https://www.notion.com/help/navigate-with-the-sidebar). The whole sidebar collapses and expands with one control. Sections fold by their heading. Good: Room when needed, one click back. Less good: New people may not notice the control. For CWOS: One control collapses and expands the whole sidebar.
2. [Notion: Customize your sidebar](https://www.notion.com/en-gb/help/customize-your-sidebar). Items can be turned on, off and reordered. Hiding an item changes only your own view. Good: Personal order without touching others. Less good: Colleagues see different layouts, which makes help harder. For CWOS: People choose what the sidebar shows, for themselves only.
3. [Notion: Keyboard shortcuts](https://www.notion.com/help/keyboard-shortcuts). Back, forward and search have keys, and every page has its own link. Good: Works like the web people know. Less good: Many keys. For CWOS: The sidebar and Settings have their own keys.

**Options**

| Option | What happens | Path | Good | Less good | Effort | Specification |
|---|---|---|---|---|---|---|
| A (advice) (your choice) | Follow Notion. The sidebar stays on work pages and collapses with « or Ctrl+\. The choice is remembered. Settings, Preferences, Profile, Organisation Settings and Help show only their own menu. | Profile → Settings → own menu; close → back to the same page | Clear focus in Settings. Tasks and Chat stay near on work pages. | Settings needs a clear way back. | Small to medium | Small amendment to UX §1–19 and §39. |
| B | Slim icons outside My Work. | Projects → icon strip → click to open | More width by default. | Icons alone are harder to learn. | Small to medium | Small amendment. |
| C | Show the sidebar only in My Work. | Projects → no sidebar | Widest pages. | Chat and Tasks get further away. | Small | Changes approved navigation. |

Proposed design: [navigation.png](../19-PROPOSED-MOCKUPS/navigation.png)

**Advice: option A.** You asked for the Notion way. Notion’s help confirms the collapse control, the key and the personal choice. That Settings has no sidebar is your own observation. The help pages read do not describe it.

- **Expected gain:** Settings pages use the full width and show one menu.
- **Access:** The collapse button keeps its name, and the key works everywhere.
- **Risk:** Check that Ctrl+\ is free on all keyboards.

<a id="ux-115"></a>
## UX-115 Project tabs should be few, short and personal

| Module | Page | Component | Workflow | Specification | Priority | Type |
|---|---|---|---|---|---|---|
| Navigation | Project header | Project tabs | Move inside a Project | Product §8.4; UX §21; layout and navigation rules of 17 December 2026 | High | Usability issue |

**Decision:** Owner chose option B. Work Space, About and Notes by default; everything else under More; each person can change the row; Work Space fixed (22 December 2026). Continues UX-012 of the earlier review

**Today:** Six tabs are always shown, and four repeat the word Project. Team and Contacts are under More. Tabs can already be dragged into another order and Work Space is fixed, but nothing on the page shows this. No tab can move into or out of More. At 390 px the row takes three lines.

![Existing application](../18-CURRENT-SCREENSHOTS/extra/01-project-more-menu.png)

More: [responsive-390/03-work-space.png](../18-CURRENT-SCREENSHOTS/responsive-390/03-work-space.png)

**Problem:** Everyone gets the same row, although a designer, a lead and an office manager need different pages. Affects: Everyone, most on phones. How often: All day. Principle: Flexibility; minimalist design.

**References**

1. [Jira: Space navigation](https://support.atlassian.com/jira-software-cloud/docs/manage-and-customize-the-project-navigation/). Plus adds a tab. Drag or Move left and Move right reorder it. Remove takes it off. Some tabs cannot be removed. Good: Drag has a menu alternative, and key tabs are fixed. Less good: Admins decide for everyone. For CWOS: Add with plus, reorder by drag or menu, remove. Some tabs are fixed.
2. [Asana: Project tabs](https://help.asana.com/s/article/project-customization-and-views?language=en_US). Project tabs can be added, renamed, reordered, removed or set as default from a three-dot menu. Good: The row fits the project. Less good: The change is for the whole project, not personal. For CWOS: A tab’s own menu holds reorder, remove and default.
3. [Notion: Customize your sidebar](https://www.notion.com/en-gb/help/customize-your-sidebar). Items can be turned on, off and reordered. Hiding an item changes only your own view. Good: Personal order without touching others. Less good: Colleagues see different layouts, which makes help harder. For CWOS: Hiding changes only your own view.

**Options**

| Option | What happens | Path | Good | Less good | Effort | Specification |
|---|---|---|---|---|---|---|
| A | Only drop the word Project. All eight tabs fit on a laptop. | Work Space · Overview · Tasks · Schedule · Meetings · Library · Team · Contacts | Nothing to learn. | Same row for everyone. Too long for phones. | Small | Amends tab names in UX §21. |
| B (advice) (your choice) | Three tabs at first: Work Space, About and Notes. More ▾ lists Documents, Tasks, Schedule, Meetings, Library, Team and Contacts. Each has Add to tabs. Each tab except Work Space has Move left, Move right and Move to More, and can be dragged. Work Space is always first. | More ▾ → Tasks → Add to tabs → Tasks stays in the row | Calm start. Each person builds their own row. | Tasks and Schedule are one click further until added. | Medium | Amends UX §21 and Product §8.4: tab names, default set, personal order. |

Proposed design: [project-tabs.png](../19-PROPOSED-MOCKUPS/project-tabs.png)

**Advice: option B.** This is your decision. CWOS already saves a personal tab order with Work Space fixed, so half of this exists.

- **Expected gain:** A short row that fits a phone in one line.
- **Access:** Every drag has a menu command. The current page always shows in the row, even when it lives under More.
- **Risk:** New people may not find Tasks. Show one tip on the first visit: “Add Tasks to this row”. Your three defaults stay as you set them.

<a id="ux-116"></a>
## UX-116 Overview becomes three tabs: About, Notes and Documents

| Module | Page | Component | Workflow | Specification | Priority | Type |
|---|---|---|---|---|---|---|
| Overview | Project → Overview | About, Notes and Documents | Read the brief, write a Note | Product §8.1, §9, §13; UX §21.3, §31–33 | High | Usability issue |

**Decision:** Owner chose option B. Overview is replaced by About, Notes and Documents (22 December 2026)

**Today:** Overview holds About, Notes and Documents on one page. Full Notes and Documents pages open inside it. Notes sort by last edit, so the brief sinks. A new Note takes four clicks from Home.

![Existing application](../18-CURRENT-SCREENSHOTS/project/08-project-overview.png)

More: [project/13-notes-list.png](../18-CURRENT-SCREENSHOTS/project/13-notes-list.png)

**Problem:** Three kinds of content share one page, and the two larger ones sit one level deeper. Affects: Leads and architects. How often: Daily. Principle: Match the real world; fewer levels.

**References**

1. [Apple Notes: Pin, folders, Recently Deleted](https://support.apple.com/en-ge/118442). Notes can be pinned and deleted notes stay in one known place. Good: Simple and familiar. Less good: Little structure for large sets. For CWOS: Important notes can be pinned to the top.
2. [OneNote: Quick Notes](https://support.microsoft.com/en-au/office/create-quick-notes-0f126c7d-1e62-483a-b027-9c31c78dad99). A system shortcut opens a small note that saves by itself. Good: An idea is captured before it is lost. Less good: Notes need sorting later. For CWOS: A quick note should be one step from anywhere.
3. [Asana: Project tabs](https://help.asana.com/s/article/project-customization-and-views?language=en_US). Project tabs can be added, renamed, reordered, removed or set as default from a three-dot menu. Good: The row fits the project. Less good: The change is for the whole project, not personal. For CWOS: Each kind of content has its own tab.

**Options**

| Option | What happens | Path | Good | Less good | Effort | Specification |
|---|---|---|---|---|---|---|
| A | Keep Overview and add Keep at top and New Note. | Project → Overview → Notes | Brief and papers stay on one page. | Notes stay one level down. | Small to medium | Small addition. |
| B (advice) (your choice) | Three tabs replace Overview. About holds the description and key facts. Notes and Documents are full pages. Keep at top holds the brief, requirements and tender papers at the head of each list. | Project → Notes → New Note | One level less. Each page has one job. | The brief and its papers are on two tabs, so About should link to the items kept at top. | Medium | Amends Product §8.1 and UX §21.3, §31–33. |

Proposed design: [project-tabs.png](../19-PROPOSED-MOCKUPS/project-tabs.png)

**Advice: option B.** My first advice was to keep them together because the brief needs its papers. You then chose three tabs. Keep at top and links in About give both.

- **Expected gain:** About one click fewer to a Note (estimate).
- **Access:** One heading level less.
- **Risk:** Old links to Overview must open About.

<a id="ux-117"></a>
## UX-117 Scroll position, month and search results are forgotten

| Module | Page | Component | Workflow | Specification | Priority | Type |
|---|---|---|---|---|---|---|
| Navigation | Work Space, Schedule, Search | Page state | Leave and come back | UX §43; checks M-0217, M-0348 | Medium | Usability issue |

**Decision:** Awaiting owner review

**Today:** Work Space scroll went from 400 to 0 after a look at Overview. Schedule jumped from January 2027 back to December 2026 after Tasks. Search results were gone after Back. Closed folders were kept, which is good.

![Existing application](../18-CURRENT-SCREENSHOTS/probe-context/01-back-after-search-result.png)

**Problem:** People find their place again by eye after every short trip. Affects: Daily users. How often: Many times a day. Principle: Reduce memory load.

**References**

1. [Autodesk Docs: File viewer](https://help.autodesk.com/cloudhelp/ENU/Docs-Files/files/View_Files.html). The viewer moves to the next file and searches the folder without closing. Good: No return trip to the list. Less good: Needs a built-in viewer. For CWOS: Moving between files does not lose the folder.
2. [Notion: Open pages in peek](https://www.notion.com/help/views-filters-and-sorts). A record can open at the side, in the centre or as a full page. Good: The list stays in view for quick reading. Less good: Three modes are more than most need. For CWOS: Reading at the side keeps the list where it was.

**Options**

| Option | What happens | Path | Good | Less good | Effort | Specification |
|---|---|---|---|---|---|---|
| A (advice) | Remember scroll, calendar date and last search for each page during the visit. | Overview → back → same row | Small and helpful. | None found. | Small to medium | None. Fits the current specification. |

No mockup. The change is described in words.

**Advice: option A.** Folder state already works this way.

- **Expected gain:** Less searching by eye.
- **Access:** Focus returns to the last row.
- **Risk:** Clear it on sign out.

<a id="ux-118"></a>
## UX-118 The Dashboard hides the Project tabs

| Module | Page | Component | Workflow | Specification | Priority | Type |
|---|---|---|---|---|---|---|
| Projects | Project Dashboard | Dashboard button | Check a Project | Product §8.4–5; UX §21; check M-0049 (separate dashboard control) | Low | Optional enhancement |

**Decision:** Awaiting owner review

**Today:** A button beside the name opens the Dashboard. All tabs disappear and the button becomes “← Back to Project”.

![Existing application](../18-CURRENT-SCREENSHOTS/project/07-project-dashboard.png)

**Problem:** From the Dashboard, Tasks is two clicks away although tabs normally give one. Affects: Leads and owners. How often: Weekly. Principle: Consistency.

**References**

1. [Monograph: Project management](https://monograph.com/features/project-management). Phases, budgets and staff in one plan. Good: Shows where the market goes. Less good: Budgets and timesheets are excluded from CWOS. For CWOS: The project overview keeps the project navigation.
2. [Microsoft 365: Admin center overview](https://learn.microsoft.com/en-us/microsoft-365/admin/admin-overview/admin-center-overview?view=o365-worldwide). Frequent admin tasks are cards that can be moved. Good: Shows how a control centre can start. Less good: Needs many tools behind it. For CWOS: A summary leads directly to the detail.

**Options**

| Option | What happens | Path | Good | Less good | Effort | Specification |
|---|---|---|---|---|---|---|
| A (advice) | Keep the separate control as specified. Leave the tabs visible. | Dashboard → Tasks | Quick exits, specification kept. | The page starts a little lower. | Small | Clarify UX §21. |
| B | Keep as it is. | Dashboard → Back → Tasks | No change. | Extra click. | None | None. Fits the current specification. |

No mockup. The change is described in words.

**Advice: option A.** It keeps your separate control and removes the dead end.

- **Expected gain:** One click fewer.
- **Access:** Same landmarks on every Project page.
- **Risk:** None found.

<a id="ux-119"></a>
## UX-119 Completing a Task needs a drop-down

| Module | Page | Component | Workflow | Specification | Priority | Type |
|---|---|---|---|---|---|---|
| Tasks | Tasks list | Status control | Complete a Task | Product §16; UX §24 | High | Usability issue |

**Decision:** Owner chose option B. Circle with Undo (22 December 2026)

**Today:** Each row has a Status drop-down. Finishing a Task means opening it and choosing Done. The row then leaves the list.

![Existing application](../18-CURRENT-SCREENSHOTS/probe2-tasks/02-status-dropdown.png)

**Problem:** The most satisfying act in the product takes two clicks and some reading. Affects: Everyone. How often: Several times a day. Principle: Efficiency; familiar pattern.

**References**

1. [Todoist: Complete with Undo](https://www.todoist.com/help/todoist/features/complete-a-task-with-a-recurring-date-dmI6SVqdP). After completing, an Undo message appears at the bottom left for a few seconds. Good: One click to complete and one to recover. Less good: The message is short, so people can miss it. For CWOS: One click on the circle completes, and Undo shows for a moment.
2. [Asana: Undo and restore](https://help.asana.com/s/article/recover-deleted-tasks-projects-and-more?language=en_US). Deleting shows a message with Undo for about 15 seconds. Deleted items can be restored for 30 days. Good: Fast, and nothing is lost by accident. Less good: The message is easy to miss, so the 30-day list matters. For CWOS: A message with Undo is the normal safety net.
3. [Asana: Bulk actions in lists](https://help.asana.com/s/article/save-time-in-asana?language=en_US). Shift selects a range and Ctrl or Cmd adds single tasks. The selection can then be assigned, dated, moved, completed or deleted. Good: One change for many tasks. Less good: A wrong bulk change is larger, so Undo is needed. For CWOS: Several can be completed together.

**Options**

| Option | What happens | Path | Good | Less good | Effort | Specification |
|---|---|---|---|---|---|---|
| A | Keep the drop-down and add Undo. | Status → Done → Undo if needed | Small change. | Still two clicks. | Small | None. Fits the current specification. |
| B (advice) (your choice) | Add a round check at the start of each row. One click completes the Task and shows Undo. The Status drop-down stays for the other states. | Click the circle → “Task done” with Undo | Fast and known by everyone. | Two controls change one value. | Small to medium | Small addition to UX §24. |

Proposed design: [tasks.png](../19-PROPOSED-MOCKUPS/tasks.png)

**Advice: option B.** Every Task product researched has a one-click way to finish.

- **Expected gain:** One click instead of two.
- **Access:** A real checkbox with the Task name.
- **Risk:** Accidental clicks, so Undo is required.

<a id="ux-120"></a>
## UX-120 New Task is a tall form, and ten Tasks need ten forms

| Module | Page | Component | Workflow | Specification | Priority | Type |
|---|---|---|---|---|---|---|
| Tasks | New Task | Creation panel | Create Tasks after a site visit | UX §24 | High | Usability issue |

**Decision:** Owner chose option A. Create and add another (approved earlier, not built). Continues UX-009 of the earlier review

**Today:** The panel is 762 px high. The member list is open in it from the start, so Create Task sits at the bottom edge of a 900 px window and below it on a laptop.

![Existing application](../18-CURRENT-SCREENSHOTS/tasks/03-new-task-panel.png)

**Problem:** The one button that matters is the hardest to reach. Affects: Project leads. How often: Weekly, in bursts. Principle: Progressive disclosure.

**References**

1. [Linear: Create more](https://linear.app/docs/creating-issues). One key opens the composer. A “Create more” switch keeps it open and carries fields such as project and label to the next issue. Good: Many similar items need one form. Less good: Carried fields can go unnoticed. For CWOS: Create more keeps the composer open and carries the project over.
2. [Todoist: Keyboard shortcuts](https://www.todoist.com/help/todoist/features/use-keyboard-shortcuts-in-todoist-Wyovn2). Enter saves the task and opens a new one below it. Q opens Quick Add. Good: Fastest repeated entry. Less good: Works best for one-line tasks. For CWOS: Enter saves and starts the next one.
3. [Nielsen Norman Group: Progressive disclosure](https://www.nngroup.com/articles/progressive-disclosure/). Show the main options first and the rest on request. More than two levels confuses. Good: Calm screens with full power. Less good: The split must be right. For CWOS: Rare fields wait until asked for.

**Options**

| Option | What happens | Path | Good | Less good | Effort | Specification |
|---|---|---|---|---|---|---|
| A (advice) (your choice) | Title, Project, Assignee and Due first. More fields on request. Buttons stay visible: Create, and Create and add another. | Title → Create and add another → next title | Short form. Ten Tasks in one panel. | Description is one click away. | Small to medium | None. Fits the current specification. |
| B | As A, and typed dates such as “Friday” become the due date. | Type “Check stair Friday” → Create | Fastest for lists. | Dates can be misread. | Medium | New behaviour. |

Proposed design: [tasks.png](../19-PROPOSED-MOCKUPS/tasks.png)

**Advice: option A.** You approved create and add another. A short form makes it work on laptops.

- **Expected gain:** About two clicks fewer for each further Task (estimate).
- **Access:** Shorter tab path.
- **Risk:** None found.

<a id="ux-121"></a>
## UX-121 Tasks cannot be selected together

| Module | Page | Component | Workflow | Specification | Priority | Type |
|---|---|---|---|---|---|---|
| Tasks | Tasks list | Selection | Reassign or reschedule many Tasks | UX §24 | Medium | Optional enhancement |

**Decision:** Awaiting owner review

**Today:** Ctrl-click on two Tasks selects nothing and shows no bar.

![Existing application](../18-CURRENT-SCREENSHOTS/tasks/02-tasks-list.png)

**Problem:** When a colleague is ill, each Task must be opened and reassigned. Affects: Project leads. How often: Weekly. Principle: Efficiency.

**References**

1. [Asana: Bulk actions in lists](https://help.asana.com/s/article/save-time-in-asana?language=en_US). Shift selects a range and Ctrl or Cmd adds single tasks. The selection can then be assigned, dated, moved, completed or deleted. Good: One change for many tasks. Less good: A wrong bulk change is larger, so Undo is needed. For CWOS: Select, then assign or date all of them.
2. [ClickUp: Bulk Action Toolbar](https://help.clickup.com/hc/en-us/articles/6309768265495-Manage-tasks-with-the-Bulk-Action-Toolbar). A toolbar appears once tasks are selected. It can also stop notifications for the bulk change. Good: Actions appear only when useful. Less good: A long toolbar is hard to scan. For CWOS: The bar can also hold back notifications.

**Options**

| Option | What happens | Path | Good | Less good | Effort | Specification |
|---|---|---|---|---|---|---|
| A (advice) | Use the same selection bar as files (UX-108): Assign, Due date, Priority, Done, Clear. | Select → Due date → next Monday | One pattern for the product. | Needs clear Undo. | Medium | New command. Needs approval. |
| B | Not now. | One by one | No work. | Slow for leads. | None | None. Fits the current specification. |

No mockup. The change is described in words.

**Advice: option A.** Build it once for files, then reuse it.

- **Expected gain:** Ten changes become one.
- **Access:** The count is announced.
- **Risk:** Each person should get one notification, not ten.

<a id="ux-122"></a>
## UX-122 Deleting a Task offers no Undo

| Module | Page | Component | Workflow | Specification | Priority | Type |
|---|---|---|---|---|---|---|
| Tasks | Task → Delete | Feedback | Recover from a mistake | UX §20C, §24 | High | Inconsistency |

**Decision:** Owner chose option B. No dialog, Undo and Trash (22 December 2026). Continues UX-020 of the earlier review

**Today:** A dialog asks first, then the Task is gone. Trash is found under View. Archive Project already shows Undo.

![Existing application](../18-CURRENT-SCREENSHOTS/tasks/06-task-context-menu.png)

**Problem:** Two similar actions recover in different ways. Affects: Everyone. How often: Rare, but stressful. Principle: Consistency; user control.

**References**

1. [Asana: Undo and restore](https://help.asana.com/s/article/recover-deleted-tasks-projects-and-more?language=en_US). Deleting shows a message with Undo for about 15 seconds. Deleted items can be restored for 30 days. Good: Fast, and nothing is lost by accident. Less good: The message is easy to miss, so the 30-day list matters. For CWOS: Asana shows Undo and keeps the task 30 days.
2. [Linear: Delete and archive issues](https://linear.app/docs/delete-archive-issues). Ctrl or Cmd+Z restores a deleted issue at once. Later it is in Recently deleted for 30 days. Good: Two ways back. Less good: People must know where the list is. For CWOS: Linear restores with Ctrl+Z, or from a 30-day list.
3. [Todoist: Delete a task](https://www.todoist.com/help/todoist/features/introduction-to-tasks-080OAXric). Asks before deleting, because a deleted task cannot be brought back in the app. Good: Honest: it asks only because delete is final. Less good: One more step every time. For CWOS: Todoist asks first, because its delete is final.

**Options**

| Option | What happens | Path | Good | Less good | Effort | Specification |
|---|---|---|---|---|---|---|
| A | Keep the dialog and add “Task moved to Trash” with Undo. | Delete → confirm → Undo | Same as Archive. | Still one dialog. | Small | None. Fits the current specification. |
| B (advice) (your choice) | Drop the dialog. Delete at once and show Undo for ten seconds. | Delete → Undo if needed | Fewest steps. | People can miss the message, though Trash stays for 30 days. | Small | Changes UX §20C wording. |

No mockup. The change is described in words.

**Advice: option B.** You asked for best practice. Tools with a Trash show Undo. Tools where delete is final ask first. CWOS keeps deleted Tasks for 30 days, so it belongs to the first group. General design guidance says the same (U01, U10).

- **Expected gain:** One step fewer.
- **Access:** The message is announced and Trash remains.
- **Risk:** UX §20C asks for confirmation today, so it needs your amendment.

<a id="ux-123"></a>
## UX-123 Request reassignment exists but no page offers it

| Module | Page | Component | Workflow | Specification | Priority | Type |
|---|---|---|---|---|---|---|
| Tasks | Task details | Reassignment and Add to Board | Hand over a Task | Product §16; UX §24; check M-0146 | High | Functional defect |

**Decision:** Owner chose option A. Approved earlier, not built. Continues UX-033 of the earlier review

**Today:** The finished parts for reassignment and adding a Task to a Board are not connected to any page.

![Existing application](../18-CURRENT-SCREENSHOTS/tasks/05-task-detail.png)

**Problem:** People ask in Chat instead, and the Task keeps the wrong name. Affects: Members and leads. How often: Weekly. Principle: Discoverability.

**References**

1. [Linear: Create more](https://linear.app/docs/creating-issues). One key opens the composer. A “Create more” switch keeps it open and carries fields such as project and label to the next issue. Good: Many similar items need one form. Less good: Carried fields can go unnoticed. For CWOS: Assignee is changed in the item itself.
2. [Asana: Inbox](https://help.asana.com/s/article/inbox). A follow-up task can be made from a notification. Good: News becomes work. Less good: Can duplicate tasks. For CWOS: A request should arrive as something to act on.

**Options**

| Option | What happens | Path | Good | Less good | Effort | Specification |
|---|---|---|---|---|---|---|
| A (advice) (your choice) | Add Ask to reassign beside the assignee, and Add to Board in the ⋯ menu. | Task → Ask to reassign → choose → send | Uses finished work. | The server side needs a full check first. | Medium | None. Fits the current specification. |

No mockup. The change is described in words.

**Advice: option A.** You approved this.

- **Expected gain:** A clear hand-over with a record.
- **Access:** Keyboard check needed.
- **Risk:** Test permission rules first.

<a id="ux-124"></a>
## UX-124 An Event cannot be edited

| Module | Page | Component | Workflow | Specification | Priority | Type |
|---|---|---|---|---|---|---|
| Schedule | Schedule → Event details | Details panel | Correct an Event | Product §17; UX §25; check M-0162 | Critical | Functional defect |

**Decision:** Awaiting owner review. Continues UX-003 of the earlier review

**Today:** Details offers Close, Send invitations and Show more. There is no Edit. Dragging changes the time only.

![Existing application](../18-CURRENT-SCREENSHOTS/probe-keys/03-event-details.png)

**Problem:** A typing error means deleting the Event and losing its people and reminders. Affects: Everyone who plans. How often: Weekly. Principle: User control and freedom.

**References**

1. [Apple Calendar: Modify events](https://support.apple.com/guide/calendar/add-modify-or-delete-events-icalwr13-events/mac). Double-click opens an event for editing. Dragging its edge changes the length. Good: Direct change on the calendar. Less good: Dragging needs another way for keyboard users. For CWOS: Double-click opens the event for editing.
2. [Google Calendar: Create an event](https://support.google.com/calendar/answer/72143). Click a time, type a title and save. More options opens the full form. Good: Two speeds in one place. Less good: None that matters here. For CWOS: A short form, with more options one click away.
3. [Fantastical: Add events](https://flexibits.com/fantastical/help/adding-events-and-tasks). A typed sentence becomes an event, with a live preview. Good: Very fast for one line. Less good: Language support is hard to do well. For CWOS: Edit is in the event itself.

**Options**

| Option | What happens | Path | Good | Less good | Effort | Specification |
|---|---|---|---|---|---|---|
| A (advice) | Add Edit, which opens the creation form filled in. | Event → Edit → change → Save | Closes the gap with parts that exist. | A form for a one-word change. | Small to medium | None. Fits the current specification. |
| B | Title and time can be changed in the popover. Edit opens the rest. | Event → click the title → type → Enter | Quick for small changes. | Two places to keep the same. | Medium | None. Fits the current specification. |

No mockup. The change is described in words.

**Advice: option A.** It is missing today. B can follow.

- **Expected gain:** A repeated form disappears.
- **Access:** Keyboard users can move an Event at last.
- **Risk:** Ask before sending updates to participants.

<a id="ux-125"></a>
## UX-125 The Schedule toolbar has two create buttons and five filters

| Module | Page | Component | Workflow | Specification | Priority | Type |
|---|---|---|---|---|---|---|
| Schedule | Schedule toolbar | Buttons and filters | Plan a week | UX §25 | Medium | Usability issue |

**Decision:** Awaiting owner review. Continues UX-021 of the earlier review

**Today:** New Event and New Meeting stand side by side. Reminders are on another tab with its own button. Five filter controls are always open. On a phone this takes five rows.

![Existing application](../18-CURRENT-SCREENSHOTS/schedule/01-schedule-week.png)

More: [responsive-390/06-schedule.png](../18-CURRENT-SCREENSHOTS/responsive-390/06-schedule.png)

**Problem:** The calendar starts low on the page and the choice of button is unclear. Affects: Everyone who plans. How often: Daily. Principle: Minimalist design.

**References**

1. [Google Calendar: Create an event](https://support.google.com/calendar/answer/72143). Click a time, type a title and save. More options opens the full form. Good: Two speeds in one place. Less good: None that matters here. For CWOS: One Create entry leads to every type.
2. [Google Drive: Filter chips](https://support.google.com/drive/answer/2424384?hl=en). Chips above the list filter by type, people, date and location. Good: Active filters are always visible. Less good: Chips use a row of space. For CWOS: Chips show only the filters in use.
3. [Nielsen Norman Group: Progressive disclosure](https://www.nngroup.com/articles/progressive-disclosure/). Show the main options first and the rest on request. More than two levels confuses. Good: Calm screens with full power. Less good: The split must be right. For CWOS: Rare controls wait behind one button.

**Options**

| Option | What happens | Path | Good | Less good | Effort | Specification |
|---|---|---|---|---|---|---|
| A (advice) | One New ▾ with Event, Meeting and Reminder. One Filter button with a count. | New → Event | One more row of calendar. | Filters are one click away. | Small | None. Fits the current specification. |

Proposed design: [schedule.png](../19-PROPOSED-MOCKUPS/schedule.png)

**Advice: option A.** It matches + Add in Work Space and Library.

- **Expected gain:** Two controls instead of seven.
- **Access:** Fewer tab stops.
- **Risk:** None found.

<a id="ux-126"></a>
## UX-126 Items at the same hour stack below each other

| Module | Page | Component | Workflow | Specification | Priority | Type |
|---|---|---|---|---|---|---|
| Schedule | Week view | Overlapping items | See a clash | UX §25.5; check M-0156 | Medium | Usability issue |

**Decision:** Awaiting owner review

**Today:** Two meetings at 11:00 on 23 December are drawn one under the other. The row grows, so the second looks as if it starts later. The word “Conflict” is the only hint. A 90-minute meeting sits in one hour row, so its length cannot be seen.

![Existing application](../18-CURRENT-SCREENSHOTS/schedule/01-schedule-week.png)

**Problem:** A calendar should show time as space. Here it does not. Affects: Everyone who plans. How often: Weekly. Principle: Match the real world.

**References**

1. [Apple Calendar: Modify events](https://support.apple.com/guide/calendar/add-modify-or-delete-events-icalwr13-events/mac). Double-click opens an event for editing. Dragging its edge changes the length. Good: Direct change on the calendar. Less good: Dragging needs another way for keyboard users. For CWOS: Length is shown by height and changed at the edge.
2. [Notion Calendar: Manage events](https://www.notion.com/help/manage-your-calendars-and-events). Shift selects several events, which then move together. Right-click shows the actions. Good: Rescheduling a day is quick. Less good: Hidden unless people know it. For CWOS: Events sit in their time slot and can be moved together.

**Options**

| Option | What happens | Path | Good | Less good | Effort | Specification |
|---|---|---|---|---|---|---|
| A (advice) | Draw items by start and length, side by side when they overlap. Keep a small clash mark. | Look → see the clash | True picture of the day. | Narrow blocks at 1024 px. | Medium | None. Fits the current specification. |

Proposed design: [schedule.png](../19-PROPOSED-MOCKUPS/schedule.png)

**Advice: option A.** There is one established way.

- **Expected gain:** Clashes are seen, not read.
- **Access:** Keep the word Conflict for screen readers.
- **Risk:** Three or more at once need a “+2 more”.

<a id="ux-127"></a>
## UX-127 Two places still show the wrong time zone

| Module | Page | Component | Workflow | Specification | Priority | Type |
|---|---|---|---|---|---|---|
| Schedule | Schedule and Meetings headings; search results | Time text | Know when to be where | Product §17; UX §25; Technical §9 | Critical | Functional defect |

**Decision:** Awaiting owner review. Continues UX-006 of the earlier review

**Today:** The line under Project Schedule says “Next: Client meeting … 2026-12-23 05:30”. The calendar below shows the same meeting at 11:00. Search results also show UTC times.

![Existing application](../18-CURRENT-SCREENSHOTS/probe2-calendar/02-project-schedule-next.png)

**Problem:** One meeting has two times on one page. Someone will miss it. Affects: Everyone outside UTC. How often: Every visit. Principle: Consistency; error prevention.

**References**

1. [Outlook: Time zones](https://support.microsoft.com/office/manage-time-zone-settings-in-outlook-65239869-12e7-4a9d-bca1-76b0ad7ce273). Times are shown in the person’s own zone. Good: One time for one event. Less good: A second zone is needed only by some. For CWOS: Each person sees their own time.

One documented reference was enough here. No weaker ones were added.

**Options**

| Option | What happens | Path | Good | Less good | Effort | Specification |
|---|---|---|---|---|---|---|
| A (advice) | Send the time as data and format it in the app, as the calendar does. | No change in use | One time everywhere. | None found. | Small to medium | None. Fits the current specification. |

No mockup. The change is described in words.

**Advice: option A.** There is one right answer.

- **Expected gain:** No wrong times.
- **Access:** Readable dates.
- **Risk:** None found.

<a id="ux-128"></a>
## UX-128 Seven “New” buttons open five different layouts

| Module | Page | Component | Workflow | Specification | Priority | Type |
|---|---|---|---|---|---|---|
| Interaction | New Task, Event, Meeting, Reminder, Board, Contact | Creation pattern | Create anything | UX §13–14, §24–26 | High | Inconsistency |

**Decision:** Owner chose option B. Same side panel (22 December 2026)

**Today:** New Task opens a side panel, New Event a small box at the right, New Meeting a full page, New Reminder an inline form, and Board, Contact and Project a centred dialog. New Event also ignores Escape.

![Existing application](../18-CURRENT-SCREENSHOTS/schedule/04-schedule-new-menu-or-form.png)

More: [meetings/05-new-meeting.png](../18-CURRENT-SCREENSHOTS/meetings/05-new-meeting.png)

**Problem:** Each module must be learned again. Affects: Everyone, new users most. How often: Daily. Principle: Consistency and standards.

**References**

1. [Google Calendar: Create an event](https://support.google.com/calendar/answer/72143). Click a time, type a title and save. More options opens the full form. Good: Two speeds in one place. Less good: None that matters here. For CWOS: Short form first, full form on request.
2. [Nielsen Norman Group: Modal and nonmodal dialogs](https://www.nngroup.com/articles/modal-nonmodal-dialog/). Modals interrupt and hide context, so keep them for important moments. Good: Helps choose popover, panel or dialog. Less good: None. For CWOS: Choose the layer by how much the person must see behind it.
3. [Linear: Create more](https://linear.app/docs/creating-issues). One key opens the composer. A “Create more” switch keeps it open and carries fields such as project and label to the next issue. Good: Many similar items need one form. Less good: Carried fields can go unnoticed. For CWOS: One composer opened by one key.

**Options**

| Option | What happens | Path | Good | Less good | Effort | Specification |
|---|---|---|---|---|---|---|
| A | One rule by size: up to three fields in a dialog, more in the side panel, long writing on a page. | New → same kind of layer for the same kind of thing | Predictable, uses parts that exist. | New Meeting and New Event must move. | Medium | Amends UX §25–26 layouts. |
| B (advice) (your choice) | One side panel for all shared records: Task, Event, Meeting, Reminder and Contact. Dialogs stay for names only. | New → side panel, always the same place | The list or calendar stays visible while typing. | A larger change. | Medium to large | Amends UX §24–26 and §37. |
| C | Keep each as it is and fix only Escape, focus and labels. | No change in use | Smallest change. | Five layouts remain. | Small | None. Fits the current specification. |

Proposed design: [creation.png](../19-PROPOSED-MOCKUPS/creation.png)

**Advice: option B.** People plan while looking at their list or week. The panel already works in Tasks.

- **Expected gain:** Learn once, use five times.
- **Access:** One tested focus rule.
- **Risk:** On phones the panel becomes a full page.

<a id="ux-129"></a>
## UX-129 Minutes are plain text, and actions are typed twice

| Module | Page | Component | Workflow | Specification | Priority | Type |
|---|---|---|---|---|---|---|
| Meetings | Meeting → Minutes | Minutes editor | Turn minutes into Tasks | Product §18; UX §26; check M-0186 | High | Optional enhancement |

**Decision:** Awaiting owner review

**Today:** Minutes is a plain box. Notes has headings, bold and lists. Follow-ups are typed again under Related Tasks.

![Existing application](../18-CURRENT-SCREENSHOTS/meetings/03-meeting-minutes.png)

**Problem:** Minutes are a studio’s formal record, yet they look the least finished. Actions are written twice or forgotten. Affects: Project leads. How often: After every meeting. Principle: Efficiency.

**References**

1. [Evernote: Tasks in meeting notes](https://evernote.com/user-stories/a-project-manager-creates-tasks-within-meeting-notes). Tasks are written inside a note with a person and a date. Good: No second typing. Less good: Tasks can hide inside notes. For CWOS: Tasks are written in the note with a person and a date.
2. [Fellow: Carry items forward](https://help.fellow.ai/en/articles/3945044-carry-incomplete-items-forward). Unfinished points can move to the next meeting: always, never or ask. Good: Weekly meetings keep their thread. Less good: Old points can pile up. For CWOS: Open points can move to the next meeting.
3. [Fireflies.ai: Notepad](https://guide.fireflies.ai/articles/6653885315-learn-about-the-fireflies-notepad). Summary and action items are reviewed and edited before use. Good: The person stays in control. Less good: One more review step. For CWOS: People review each action before it is used.

**Options**

| Option | What happens | Path | Good | Less good | Effort | Specification |
|---|---|---|---|---|---|---|
| A | Use the Notes editor for Agenda and Minutes. | Write with lists and bold | Same tools as Notes. | Actions still typed twice. | Small to medium | None. Fits the current specification. |
| B (advice) | As A, and Make Task on a selected line. It fills the title and links the Meeting. | Select a line → Make Task → person → Create | No second typing. | A command to discover. | Medium | Small addition to UX §26. |

Proposed design: [meeting.png](../19-PROPOSED-MOCKUPS/meeting.png)

**Advice: option B.** This is the largest time saving after a meeting, without any AI.

- **Expected gain:** One typed line fewer for each action.
- **Access:** Also in the line’s menu, not only by selection.
- **Risk:** Old plain minutes must open unchanged.

<a id="ux-130"></a>
## UX-130 Board cards show buttons instead of the Board

| Module | Page | Component | Workflow | Specification | Priority | Type |
|---|---|---|---|---|---|---|
| Boards | Boards home | Board card | Find and open a Board | Product §5.2; UX §20A; check M-0196 | High | Usability issue |

**Decision:** Awaiting owner review

**Today:** Every card repeats Open, Duplicate and Trash. A visual tool shows no picture. Longer names run into the Private tag.

![Existing application](../18-CURRENT-SCREENSHOTS/boards/01-boards-empty.png)

**Problem:** Eleven black buttons and no image. Boards with similar names look the same. Affects: Designers. How often: Daily. Principle: Recognition over recall.

**References**

1. [Notion: Gallery view](https://www.notion.com/help/galleries). Cards show a preview image in three sizes. Properties can be hidden. Good: People recognise work by picture. Less good: Empty previews look unfinished. For CWOS: A gallery shows a picture and hides the rest.
2. [Pinterest: Reorder Pins and sections](https://help.pinterest.com/en/article/organize-pins-and-sections). Items and sections are dragged into order and saved by themselves. Good: No save step. Less good: Drag needs a second method. For CWOS: Things are arranged by looking at them.
3. [Nielsen Norman Group: Icon usability](https://www.nngroup.com/articles/icon-usability/). Few icons are understood by all, so they need visible labels. Good: Fewer wrong guesses. Less good: Labels take space. For CWOS: Trash as a plain word on each card is a strong signal for a rare act.

**Options**

| Option | What happens | Path | Good | Less good | Effort | Specification |
|---|---|---|---|---|---|---|
| A | Click the card to open it. Duplicate and Trash move to ⋯. The name wraps to two lines. | Click → open | Calm at once. | Still no picture. | Small | None. Fits the current specification. |
| B (advice) | As A, with a small picture of the Board’s content on top. | See → click → open | Boards are recognised at a glance. | The picture must be made and must respect access. | Medium | Small addition to UX §20A. |

Proposed design: [boards.png](../19-PROPOSED-MOCKUPS/boards.png)

**Advice: option B.** It is what makes a visual tool feel finished.

- **Expected gain:** Finding a Board by eye.
- **Access:** The picture is decoration. The name stays the label.
- **Risk:** Never show items the viewer cannot open.

<a id="ux-131"></a>
## UX-131 The Board editor shows about twenty tools at once

| Module | Page | Component | Workflow | Specification | Priority | Type |
|---|---|---|---|---|---|---|
| Boards | Board editor | Tool rail | Collect references | UX §20A; open conflict CONF-05 | High | Usability issue |

**Decision:** Owner chose option A. Canvas, simplified (approved earlier, not built). Continues UX-011 of the earlier review

**Today:** The rail holds about 20 tools and runs off a 900 px window. Dots, Grid and Plain sit at the bottom. The background says double-click adds a sticky note.

![Existing application](../18-CURRENT-SCREENSHOTS/boards/04-board-open.png)

**Problem:** Collecting images means searching among drawing tools. Affects: Designers. How often: Weekly. Principle: Minimalist design.

**References**

1. [Milanote: First project](https://help.milanote.com/en/articles/112349-creating-your-first-project). A short toolbar holds notes, images, links and columns. Boards open by double-click. Good: A small tool set covers most work. Less good: Rare needs go into menus. For CWOS: A short toolbar covers creative work.
2. [PureRef: Navigation](https://www.pureref.com/handbook/navigation/). The canvas fills the window and almost no interface shows. Good: The references come first. Less good: Hidden commands are hard to learn. For CWOS: References first, interface last.
3. [Miro: Toolbars](https://help.miro.com/hc/en-us/articles/360017730553-Toolbars). Tools can be reordered and unpinned per person. Good: Shows that long toolbars need trimming. Less good: Everyone’s toolbar can look different. For CWOS: Long toolbars are trimmed by users themselves.

**Options**

| Option | What happens | Path | Good | Less good | Effort | Specification |
|---|---|---|---|---|---|---|
| A (advice) (your choice) | Six tools: Select, Add record, Image, Note, Section, Text. The rest under More. | Open → drop images | Calm, and nothing is lost. | Rare tools take one more click. | Small to medium | Your amendment to UX §20A. |

Proposed design: [boards.png](../19-PROPOSED-MOCKUPS/boards.png)

**Advice: option A.** You approved this.

- **Expected gain:** The rail fits at 200% zoom.
- **Access:** Fewer stops.
- **Risk:** More must be easy to see.

<a id="ux-132"></a>
## UX-132 Pickers repeat a solid button on every row

| Module | Page | Component | Workflow | Specification | Priority | Type |
|---|---|---|---|---|---|---|
| Boards | Templates and Add record | Picker rows | Start from a template | UX §20A; design system button rule | Low | Inconsistency |

**Decision:** Awaiting owner review

**Today:** Each template has a full-width black Use Template button, and each record a black Add button. The dialog is 480 px wide for 12 templates.

![Existing application](../18-CURRENT-SCREENSHOTS/boards/02-board-templates.png)

**Problem:** When everything is primary, nothing is. Affects: Designers. How often: Weekly. Principle: Visual hierarchy.

**References**

1. [Ant Design: Modal](https://ant.design/components/modal/). A dialog collects input or shows information without leaving the page. Good: Already in use. Less good: Easy to overuse. For CWOS: A dialog should have one main action.
2. [Notion: Gallery view](https://www.notion.com/help/galleries). Cards show a preview image in three sizes. Properties can be hidden. Good: People recognise work by picture. Less good: Empty previews look unfinished. For CWOS: Cards themselves can be the control.

**Options**

| Option | What happens | Path | Good | Less good | Effort | Specification |
|---|---|---|---|---|---|---|
| A (advice) | Make the whole card the button. Show templates in three columns in a wider dialog. In the picker, tick several records and press one Add. | Tick three → Add 3 | Several at once, calmer look. | Slightly larger dialog. | Small | None. Fits the current specification. |

No mockup. The change is described in words.

**Advice: option A.** It follows the design system.

- **Expected gain:** Several records in one go.
- **Access:** Checkboxes with names.
- **Risk:** None found.

<a id="ux-133"></a>
## UX-133 Every member row shows “Remove from Organisation” in red

| Module | Page | Component | Workflow | Specification | Priority | Type |
|---|---|---|---|---|---|---|
| People | People → Manage Members | Row actions | Manage the studio | Product §6; UX §35, §38 | Medium | Usability issue |

**Decision:** Awaiting owner review. Continues UX-019 of the earlier review

**Today:** Manage Members opens a second list. Each row has a role, Promote to Admin and a red Remove button. Team details also shows Archive Team in red at the top.

![Existing application](../18-CURRENT-SCREENSHOTS/people/06-manage-members.png)

**Problem:** The rarest and heaviest action is the loudest thing on the page. Affects: Owners and admins. How often: Monthly. Principle: Error prevention.

**References**

1. [Notion: Members and guests](https://www.notion.com/help/add-members-admins-guests-and-groups). Members are listed in one table. Remove sits in each person’s menu. Access returns if they rejoin within 30 days. Good: Calm table and a safety net. Less good: Settings are two levels deep. For CWOS: Remove sits in each person’s menu.
2. [Google Workspace: Delete a user](https://support.google.com/a/answer/33314?hl=en). Before removal the admin chooses what happens to the person’s files. Good: Work is not lost. Less good: A long flow. For CWOS: Removal starts with what happens to the person’s work.
3. [GitHub: Delete an organisation](https://docs.github.com/en/organizations/managing-organization-settings/deleting-an-organization-account). Dangerous actions sit together at the end and ask for the name. Good: Hard to do by accident. Less good: Too heavy for daily deletes. For CWOS: Dangerous actions are kept apart.

**Options**

| Option | What happens | Path | Good | Less good | Effort | Specification |
|---|---|---|---|---|---|---|
| A (advice) | Move Promote and Remove into ⋯. | Person → ⋯ → Remove → confirm | Calm table. | One more click for a rare act. | Small | None. Fits the current specification. |
| B | As A, and show the role in the People list for admins, so no second list is needed. | People → person → ⋯ | One place for people. | Larger change. | Medium | Amends UX §35. |

No mockup. The change is described in words.

**Advice: option A.** It removes the noise now and keeps B open.

- **Expected gain:** Fewer red buttons, fewer slips.
- **Access:** Fewer stops per row.
- **Risk:** None found.

<a id="ux-134"></a>
## UX-134 Contacts is a long list without phone numbers

| Module | Page | Component | Workflow | Specification | Priority | Type |
|---|---|---|---|---|---|---|
| Contacts | Contacts | List and form | Call a consultant | Product §7; UX §37–38 | Medium | Usability issue |

**Decision:** Awaiting owner review. Continues UX-027 of the earlier review

**Today:** About 90 people make a page 6,564 px high, with no letters to jump to. No phone or email shows. In Add Person the field names are placeholders that vanish on typing.

![Existing application](../18-CURRENT-SCREENSHOTS/contacts/01-contacts-people.png)

More: [contacts/03-add-person-contact.png](../18-CURRENT-SCREENSHOTS/contacts/03-add-person-contact.png)

**Problem:** The one thing people come for is a click further. Affects: Leads, office managers. How often: Daily. Principle: Recognition over recall.

**References**

1. [Nielsen Norman Group: Placeholders in forms](https://www.nngroup.com/articles/form-design-placeholders/). A placeholder used as a label disappears on typing and strains memory. Good: Labels above fields fix it. Less good: Slightly taller forms. For CWOS: Placeholders are not labels.
2. [Baymard Institute: Field label position](https://baymard.com/blog/mobile-form-usability-label-position). Labels work best above the field, most of all on phones. Good: Tested on real forms. Less good: Shop forms, not work tools. For CWOS: Labels go above the field.
3. [Apple Contacts: Merge cards](https://support.apple.com/guide/contacts/merge-contact-cards-adrbk1456/mac). Duplicates are found and merged, keeping all details. Good: Clean lists. Less good: A wrong merge is hard to undo. For CWOS: A contact list also needs a way to clean duplicates.

**Options**

| Option | What happens | Path | Good | Less good | Effort | Specification |
|---|---|---|---|---|---|---|
| A (advice) | Table with Name, Company, Role, Phone and Email. Click to call or copy. Labels above the form fields. | Search → read the number | The answer is in the list. | Fewer columns on phones. | Small to medium | None. Fits the current specification. |
| B | As A, with company groups. | Company → people | Good for consultants’ offices. | People without a company need a group. | Medium | Small addition. |

Proposed design: [contacts.png](../19-PROPOSED-MOCKUPS/contacts.png)

**Advice: option A.** It answers the daily question at once.

- **Expected gain:** One click fewer for each call.
- **Access:** Real labels.
- **Risk:** None found.

<a id="ux-135"></a>
## UX-135 Search results are fifteen look-alike cards

| Module | Page | Component | Workflow | Specification | Priority | Type |
|---|---|---|---|---|---|---|
| Search & AI | Search results | Result list | Find anything | Product §21; UX §42; check M-0295 | High | Usability issue |

**Decision:** Awaiting owner review

**Today:** Results start with words such as “Work Space file:” or “Event:”. There are no icons, groups or filters. The exact Project comes fourth, below two files and a text match.

![Existing application](../18-CURRENT-SCREENSHOTS/probe2-misc/03-search-results.png)

**Problem:** Everything must be read to find one thing. Affects: Everyone. How often: Many times a day. Principle: Visual hierarchy.

**References**

1. [Newforma Konekt: Aggregate search](https://konekt.help.newforma.com/general/aggregate-search-overview/). One box searches a project. Results are grouped by type and the match is highlighted. Good: Fits project work closely. Less good: File search covers names only. For CWOS: Results grouped by type with the match highlighted, in the same industry.
2. [Notion: Search](https://www.notion.com/help/search). Best matches come first, with filters for type and place. Good: Good defaults, detail on demand. Less good: Ranking can feel unclear. For CWOS: Best matches first, then filters.
3. [macOS Spotlight: Keyboard shortcuts](https://support.apple.com/guide/mac-help/spotlight-keyboard-shortcuts-mh26783/mac). Return opens the result, Space previews it and Cmd+R shows it in the Finder. Good: Each result has one main action and a second one. Less good: Shortcuts need to be learned. For CWOS: Show only files, or only apps, with one key.

**Options**

| Option | What happens | Path | Good | Less good | Effort | Specification |
|---|---|---|---|---|---|---|
| A | Add an icon per type and highlight the matched word. | Scan → open | Quick win. | Still one long list. | Small | None. Fits the current specification. |
| B (advice) | Group by type with the best match on top: Projects, Files, Notes, Tasks, Meetings, People. Show three of each with Show all. | Type → see the groups → open | The eye goes straight to the type. | Ranking inside groups needs care. | Medium | None. Fits the current specification. |

Proposed design: [search-results.png](../19-PROPOSED-MOCKUPS/search-results.png)

**Advice: option B.** People know what kind of thing they want.

- **Expected gain:** About six rows to read instead of fifteen (estimate).
- **Access:** Headings to jump between.
- **Risk:** Counts must include only what the reader may open.

<a id="ux-136"></a>
## UX-136 The field invites questions it cannot answer

| Module | Page | Component | Workflow | Specification | Priority | Type |
|---|---|---|---|---|---|---|
| Search & AI | Search | No-match answer | Ask a question | UX §42; checks M-0296, M-0298 | High | Usability issue |

**Decision:** Awaiting owner review. Continues UX-025 of the earlier review

**Today:** The hint says “Ask anything or search your workspace…”. Without an AI service, “What is due today?” finds nothing useful.

![Existing application](../18-CURRENT-SCREENSHOTS/home/01-home-owner.png)

**Problem:** A first question without an answer loses trust. Affects: New users. How often: First days. Principle: Match expectations.

**References**

1. [Microsoft Copilot: Review sources](https://support.microsoft.com/en-us/microsoft-365-copilot/control-review-sources-copilot-chat). Inline sources can be opened, and people choose which data is used. Good: People can check and control. Less good: More controls to understand. For CWOS: Say what an answer is based on.
2. [Glean: Citations](https://docs.glean.com/user-guide/assistant/glean-chat/glean-chat-citations/glean-citations). Sources sit next to each statement and open only for people with access. Good: Trust and permission together. Less good: Missing sources need a clear message. For CWOS: Explain when no source was found.
3. [Notion: Search](https://www.notion.com/help/search). Best matches come first, with filters for type and place. Good: Good defaults, detail on demand. Less good: Ranking can feel unclear. For CWOS: Search first, questions second.

**Options**

| Option | What happens | Path | Good | Less good | Effort | Specification |
|---|---|---|---|---|---|---|
| A (advice) | Without AI the hint says “Search Projects, files, notes and people”. An empty result offers links: Tasks due today, This week’s meetings. | Ask → no match → Tasks due today | Honest and helpful. | Two versions of the hint. | Small | None. Fits the current specification. |

No mockup. The change is described in words.

**Advice: option A.** It keeps the promise the product can keep.

- **Expected gain:** A dead end becomes a step.
- **Access:** Announced result.
- **Risk:** None found.

<a id="ux-137"></a>
## UX-137 The floating AI button covers row actions

| Module | Page | Component | Workflow | Specification | Priority | Type |
|---|---|---|---|---|---|---|
| Search & AI | Every page except Home | Floating AI button | Ask for help | UX §42; Home amendment | High | Usability issue |

**Decision:** Owner chose option A. Keep floating, add space (22 December 2026)

**Today:** On Projects it sits on top of Unpin and the ⋯ menu of the last visible row. On phones it covers list text and values.

![Existing application](../18-CURRENT-SCREENSHOTS/projects/01-projects-active.png)

More: [responsive-390/03-work-space.png](../18-CURRENT-SCREENSHOTS/responsive-390/03-work-space.png)

**Problem:** A click meant for a row opens AI instead. Affects: Everyone. How often: Every scroll to the end. Principle: Error prevention.

**References**

1. [W3C: Focus not obscured (2.4.11)](https://www.w3.org/WAI/WCAG22/Understanding/focus-not-obscured-minimum.html). The focused control must not be fully covered by other content. Good: Applies to floating buttons. Less good: None. For CWOS: Floating items must not cover the focused control.
2. [macOS Spotlight: Keyboard shortcuts](https://support.apple.com/guide/mac-help/spotlight-keyboard-shortcuts-mh26783/mac). Return opens the result, Space previews it and Cmd+R shows it in the Finder. Good: Each result has one main action and a second one. Less good: Shortcuts need to be learned. For CWOS: Search belongs to the system bar, one key away.
3. [Raycast: Action panel](https://manual.raycast.com/action-panel). Enter runs the main action. One key lists the others. Good: Clear default for each type. Less good: A power-user pattern. For CWOS: A key opens it, so no button must float.

**Options**

| Option | What happens | Path | Good | Less good | Effort | Specification |
|---|---|---|---|---|---|---|
| A (your choice) | Keep it and add space at the end of each page. | No change in use | Small change. | Still covers rows while scrolling. | Small | None. Fits the current specification. |
| B (advice) | Move it into the header beside the bell, with the hint Ctrl+K. | Header → AI & Search | Never covers content. Same place everywhere. | Less eye-catching. | Small | Amends the AI entry rule. |
| C | Hide it while scrolling and show it at rest. | Stop → button returns | Keeps the look. | Movement distracts and still covers at rest. | Medium | None. Fits the current specification. |

Proposed design: [navigation.png](../19-PROPOSED-MOCKUPS/navigation.png)

**Advice: option B.** The header is free, and a tool used everywhere belongs there. You chose A, so A is the plan. Then every list needs free space at its end equal to the button’s height, and the button should keep clear of the ⋯ column.

- **Expected gain:** With A, the last row is never covered once scrolled to the end.
- **Access:** With A, check that a focused control is never hidden under the button.
- **Risk:** With A, rows are still covered while scrolling.

<a id="ux-138"></a>
## UX-138 A notification can be opened but not put off

| Module | Page | Component | Workflow | Specification | Priority | Type |
|---|---|---|---|---|---|---|
| Notifications | Notification panel | Notification row | Act on news | Product §20.1; UX §40 | Low | Optional enhancement |

**Decision:** Awaiting owner review. Continues UX-023 of the earlier review

**Today:** A row opens its record. There is no later. The panel has All and Unread.

![Existing application](../18-CURRENT-SCREENSHOTS/home/03-notifications-panel.png)

**Problem:** People leave items unread as a reminder, so the count loses its meaning. Affects: Busy leads. How often: Daily. Principle: Efficiency.

**References**

1. [Linear: Inbox](https://linear.app/docs/inbox). Items can be snoozed and come back at the chosen time. Good: Unread stops being a to-do list. Less good: One more state. For CWOS: Snoozed items come back at the right time.
2. [Slack: Remind me about this](https://slack.com/help/articles/208423427-Set-a-reminder). A message menu offers preset times for a reminder. Good: Two clicks to postpone. Less good: Many reminders can become noise. For CWOS: Preset times in the item’s menu.
3. [Asana: Inbox](https://help.asana.com/s/article/inbox). A follow-up task can be made from a notification. Good: News becomes work. Less good: Can duplicate tasks. For CWOS: Or make a task from it.

**Options**

| Option | What happens | Path | Good | Less good | Effort | Specification |
|---|---|---|---|---|---|---|
| A (advice) | Remind me later in the row menu makes a normal Reminder with a link. | ⋯ → Remind me tomorrow | Uses what exists. | One more action. | Small to medium | Small addition to UX §40. |
| B | Group notifications by Project. | Project → its news | Less to scan on busy days. | Extra level. | Medium | Amends UX §40. |

No mockup. The change is described in words.

**Advice: option A.** It uses Reminders, which people already know.

- **Expected gain:** An honest unread count.
- **Access:** Row menu by keyboard.
- **Risk:** Never copy message text.

<a id="ux-139"></a>
## UX-139 Active sessions cannot be recognised or signed out

| Module | Page | Component | Workflow | Specification | Priority | Type |
|---|---|---|---|---|---|---|
| Account | Profile → Account & Security | Active sessions | Secure an account | Product §3A.7; UX §39; check M-0275 | High | Functional defect |

**Decision:** Awaiting owner review

**Today:** Each session is a line such as “Device 800da440 · Last seen …”. No line has a sign-out button. The test account had 77 lines, because testing signs in often.

![Existing application](../18-CURRENT-SCREENSHOTS/probe2-misc/01-sessions.png)

**Problem:** After losing a laptop, nobody can find it or cut it off. Affects: Everyone. How often: Rare, but urgent. Principle: User control; recognition.

**References**

1. [Linear: Security and access](https://linear.app/docs/security-and-access). Each session shows place and last use. One can be revoked, or all others at once. Good: A lost laptop is handled in one click. Less good: Location can be inexact. For CWOS: Place, last use, revoke one or all others.

One documented reference was enough here. No weaker ones were added.

**Options**

| Option | What happens | Path | Good | Less good | Effort | Specification |
|---|---|---|---|---|---|---|
| A (advice) | Show device and browser names, this device first, the last ten sessions, Sign out on each and Sign out all others. | Security → Sign out all others | Solves the urgent case in one click. | Device names must be recorded at sign in. | Medium | None. Fits the current specification. |

Proposed design: [settings.png](../19-PROPOSED-MOCKUPS/settings.png)

**Advice: option A.** The server already has the command to end a session.

- **Expected gain:** A real security control.
- **Access:** A list with named buttons.
- **Risk:** Ask for a fresh sign in first.

<a id="ux-140"></a>
## UX-140 Preferences hides notifications below 33 shortcut fields

| Module | Page | Component | Workflow | Specification | Priority | Type |
|---|---|---|---|---|---|---|
| Account | Profile → Preferences | Page structure | Change a setting | Product §3A.7; UX §39 | Medium | Usability issue |

**Decision:** Owner chose option B. Three tabs (22 December 2026)

**Today:** The page is 3,101 px high. Notification settings start after 2,028 px. Home Layout offers “01 Current Home”, “02 Split Launcher” and “03 Adaptive Home”. Appearance shows twice on the same page.

![Existing application](../18-CURRENT-SCREENSHOTS/settings/08-account-settings.png)

**Problem:** The setting most people want is the hardest to find, and test names are visible to customers. Affects: Everyone. How often: Monthly. Principle: Information hierarchy.

**References**

1. [Todoist: Manage notifications](https://todoist.com/help/articles/360000269065). One tab for all and one for unread, with one click to mark all read. Good: Simple. Less good: No grouping. For CWOS: Notifications have their own settings page.
2. [Nielsen Norman Group: Progressive disclosure](https://www.nngroup.com/articles/progressive-disclosure/). Show the main options first and the rest on request. More than two levels confuses. Good: Calm screens with full power. Less good: The split must be right. For CWOS: Rare settings go one level down.
3. [Linear: Security and access](https://linear.app/docs/security-and-access). Each session shows place and last use. One can be revoked, or all others at once. Good: A lost laptop is handled in one click. Less good: Location can be inexact. For CWOS: Personal settings are split by subject.

**Options**

| Option | What happens | Path | Good | Less good | Effort | Specification |
|---|---|---|---|---|---|---|
| A | Order: Appearance, Notifications, Guide and tips, Home layout, then Keyboard shortcuts folded. | Settings → Notifications | Quick reorder. | Still one long page. | Small | None. Fits the current specification. |
| B (advice) (your choice) | Three tabs: General, Notifications, Keyboard shortcuts. Home layout gets plain names, or goes away once you choose one. | Settings → Notifications tab | Each page fits one screen. | Two more tabs in Profile. | Small to medium | Small amendment to UX §39. |

Proposed design: [settings.png](../19-PROPOSED-MOCKUPS/settings.png)

**Advice: option B.** Shortcuts are a reference table, not a setting people read.

- **Expected gain:** No scrolling for the common case.
- **Access:** Shorter pages.
- **Risk:** Preferences is itself a tab of Profile. Show General, Notifications and Keyboard shortcuts in the settings menu at the side, so there are no tabs inside tabs.

<a id="ux-141"></a>
## UX-141 Help is one list of 98 topics

| Module | Page | Component | Workflow | Specification | Priority | Type |
|---|---|---|---|---|---|---|
| Help | Help & Guides | Topic list | Get help | Product §4; UX §45; check M-0318 | Medium | Usability issue |

**Decision:** Awaiting owner review

**Today:** All topics are open in one column, 14 screens long. The first topic is “Use the Profile menu”. There are no categories to click. The intro speaks of “MVP workflows”.

![Existing application](../18-CURRENT-SCREENSHOTS/settings/11-account-help-guide.png)

**Problem:** People must know the right word to find help. Affects: New users. How often: First weeks. Principle: Help and documentation.

**References**

1. [Nielsen Norman Group: Progressive disclosure](https://www.nngroup.com/articles/progressive-disclosure/). Show the main options first and the rest on request. More than two levels confuses. Good: Calm screens with full power. Less good: The split must be right. For CWOS: Titles first, text on request.
2. [Todoist: Keyboard shortcuts](https://www.todoist.com/help/todoist/features/use-keyboard-shortcuts-in-todoist-Wyovn2). Enter saves the task and opens a new one below it. Q opens Quick Add. Good: Fastest repeated entry. Less good: Works best for one-line tasks. For CWOS: Shortcuts live in one table, not as many articles.

**Options**

| Option | What happens | Path | Good | Less good | Effort | Specification |
|---|---|---|---|---|---|---|
| A | Categories on the left, titles that open on click, and Start here with five topics. | Help → Files → Move a file | Fits one screen. | One click to read. | Small | None. Fits the current specification. |
| B (advice) | As A, and a ? on each page opens Help for that page. | Work Space → ? → three topics | Help comes to the person. | Topics need page labels. | Medium | Small addition to UX §45. |

No mockup. The change is described in words.

**Advice: option B.** The best help is about the page you are on.

- **Expected gain:** 14 screens become 1.
- **Access:** Headings and folding by keyboard.
- **Risk:** Keep topics true to what ships.

<a id="ux-142"></a>
## UX-142 Billing shows forms that do not save

| Module | Page | Component | Workflow | Specification | Priority | Type |
|---|---|---|---|---|---|---|
| Billing | Organisation Settings → Subscription & Billing | Forms and buttons | Manage the plan | Product §3A.4; UX §10.4 | High | Functional defect |

**Decision:** Awaiting owner review

**Today:** Billing Details can be edited, and Save then says the details are not saved. Manage and Cancel Subscription say payment is not set up. Sections are numbered 1 to 5.

![Existing application](../18-CURRENT-SCREENSHOTS/settings/03-org-settings-subscription-billing.png)

**Problem:** A money page that does not work costs trust at the worst moment. Affects: Owners. How often: At purchase. Principle: Visibility of status.

**References**

1. [Stripe: Customer portal](https://docs.stripe.com/customer-management). Plan, card and invoices are handled on one hosted page. Good: No card data in the product. Less good: People leave the app. For CWOS: Plan, card and invoices on one hosted page.
2. [GitHub: Delete an organisation](https://docs.github.com/en/organizations/managing-organization-settings/deleting-an-organization-account). Dangerous actions sit together at the end and ask for the name. Good: Hard to do by accident. Less good: Too heavy for daily deletes. For CWOS: Serious actions are kept apart and explained.

**Options**

| Option | What happens | Path | Good | Less good | Effort | Specification |
|---|---|---|---|---|---|---|
| A (advice) | Until payment works, show plan, seats, trial end and AI use only, with one line: “Online payment is coming. Contact us to change your plan.” | Billing → read | Honest. | Less to do on the page. | Small | None. Fits the current specification. |
| B | Connect the payment provider’s own page. | Manage billing → provider page | Complete. | Needs provider set-up and prices. | Large | Pricing decisions. |

No mockup. The change is described in words.

**Advice: option A.** Do not ask for data the product throws away. B follows your price decisions.

- **Expected gain:** No false save.
- **Access:** Fewer dead buttons.
- **Risk:** None found.

<a id="ux-143"></a>
## UX-143 The same parts come in different sizes

| Module | Page | Component | Workflow | Specification | Priority | Type |
|---|---|---|---|---|---|---|
| Design system | All pages | Buttons, fields, headings | Every page | UX §44; DESIGN-SYSTEM-RULES.md | High | Inconsistency |

**Decision:** Owner chose option A. 32 px on pages (22 December 2026)

**Today:** Main buttons are 24 px high on most pages and 32 px in Settings. Fields are 30, 32, 35 or 36 px. Page titles are weight 600 or 700, 18 px in Chat, and Library’s title is a second-level heading.

![Existing application](../18-CURRENT-SCREENSHOTS/people/01-people-members.png)

More: [library/01-org-library.png](../18-CURRENT-SCREENSHOTS/library/01-org-library.png)

**Problem:** This is the main reason the product looks assembled rather than designed. A 24 px main button is also the smallest size allowed. Affects: Everyone. How often: Always. Principle: Consistency and standards.

**References**

1. [W3C: Target size (2.5.8)](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html). Targets are at least 24 by 24 CSS pixels, or have enough space around them. Good: Fewer wrong clicks. Less good: A minimum, not a comfortable size. For CWOS: 24 px is the minimum, not the goal.
2. [Ant Design: Feedback](https://ant.design/docs/spec/feedback/). Lists when to use a message, notification, popconfirm or dialog. Good: It is the CWOS design system. Less good: Leaves some choices open. For CWOS: Use the design system’s own rules for the same case.

**Options**

| Option | What happens | Path | Good | Less good | Effort | Specification |
|---|---|---|---|---|---|---|
| A (advice) (your choice) | Three sizes with one rule: 32 px for page actions and fields, 24 px inside rows only, 44 px on touch. One title style: 20 px, weight 600. | No change in use | Calmer and easier to hit. | Toolbars grow by 8 px. | Small to medium | None. Fits the current specification. |
| B | Keep 24 px for density and move the others to it. | No change in use | More rows on screen. | Hard to hit. Looks cramped. | Small | None. Fits the current specification. |

Proposed design: [consistency.png](../19-PROPOSED-MOCKUPS/consistency.png)

**Advice: option A.** 32 px is Ant Design’s own normal size.

- **Expected gain:** The strongest visual gain for the least work.
- **Access:** Comfortable targets.
- **Risk:** Check wrapping at 1024 px.

<a id="ux-144"></a>
## UX-144 Motion uses eleven different lengths

| Module | Page | Component | Workflow | Specification | Priority | Type |
|---|---|---|---|---|---|---|
| Design system | All pages | Motion | Every page | UX §44 | Low | Inconsistency |

**Decision:** Awaiting owner review

**Today:** The style file contains eleven lengths from 120 to 320 ms. On Tasks, rows change colour in 140 ms while controls use 120, 150, 160, 200, 220 and 300 ms.

![Existing application](../18-CURRENT-SCREENSHOTS/tasks/02-tasks-list.png)

**Problem:** Small differences feel restless without anyone knowing why. Affects: Everyone. How often: Always. Principle: Consistency.

**References**

1. [Microsoft: Motion in Windows](https://learn.microsoft.com/en-us/windows/apps/design/signature-experiences/motion). Windows uses a small set of times: 167, 250 and 333 ms. Good: Three times cover everything. Less good: Made for Windows apps. For CWOS: Three times cover a whole operating system.
2. [Microsoft Fluent 2: Motion](https://fluent2.microsoft.design/motion). Motion is short, natural and longer for larger things. Good: Consistent feel. Less good: No exact values for the web. For CWOS: Short, and longer for larger things.
3. [Material Design 3: Easing and duration](https://m3.material.io/styles/motion/easing-and-duration/tokens-specs). Named steps run from 50 ms upwards. Good: Names instead of loose numbers. Less good: More steps than CWOS needs. For CWOS: Named steps instead of loose numbers.

**Options**

| Option | What happens | Path | Good | Less good | Effort | Specification |
|---|---|---|---|---|---|---|
| A (advice) | Three steps: 120 ms for colour, 180 ms for menus and popovers, 240 ms for panels and dialogs. One ease-out curve. None with reduced motion. | No change in use | One rhythm. | None found. | Small | None. Fits the current specification. |

Proposed design: [motion.png](../19-PROPOSED-MOCKUPS/motion.png)

**Advice: option A.** It is close to today’s values, so nothing feels foreign.

- **Expected gain:** A quiet, premium feel.
- **Access:** Reduced motion already works and stays.
- **Risk:** None found.

<a id="ux-145"></a>
## UX-145 Some layers ignore Escape and keep focus outside

| Module | Page | Component | Workflow | Specification | Priority | Type |
|---|---|---|---|---|---|---|
| Interaction | New Event, File Details, Task details | Overlays | Open and close | UX §13–14; repository menu rules | High | Inconsistency |

**Decision:** Awaiting owner review

**Today:** Fifteen of the measured layers move focus inside and close on Escape. New Event, File Details and the Task panel do not close on Escape. New Event and File Details also leave focus on the page. Close is × in dialogs and the word Close in panels.

![Existing application](../18-CURRENT-SCREENSHOTS/probe-overlays/07-new-event.png)

**Problem:** The same key works in one place and not in the next. Affects: Keyboard users. How often: Daily. Principle: Consistency and standards.

**References**

1. [W3C: Authoring Practices 1.2](https://www.w3.org/TR/2021/NOTE-wai-aria-practices-1.2-20211129/). Describes keys and focus for dialogs, menus, trees and grids. Good: One shared behaviour. Less good: Long document. For CWOS: Dialogs take focus, and Escape closes them.
2. [Apple HIG: Popovers](https://developer.apple.com/design/human-interface-guidelines/popovers). Use for a small amount of content, one at a time, and a sheet on small screens. Good: Clear limit. Less good: Apple platforms first. For CWOS: One popover at a time, closed in a known way.

**Options**

| Option | What happens | Path | Good | Less good | Effort | Specification |
|---|---|---|---|---|---|---|
| A (advice) | One rule for every layer: focus goes in, Escape and × close, focus returns. Panels ask first when something is unsaved. | Open → Escape | One habit everywhere. | None found. | Small | None. Fits the current specification. |

No mockup. The change is described in words.

**Advice: option A.** The rule and the shared part already exist.

- **Expected gain:** No surprises.
- **Access:** Large improvement.
- **Risk:** Keep the unsaved warning.

<a id="ux-146"></a>
## UX-146 A technical notice stays on every Notes page

| Module | Page | Component | Workflow | Specification | Priority | Type |
|---|---|---|---|---|---|---|
| Design system | Notes, Documents and others | Messages | Know that work is safe | Product §23; UX §9, §43 | Medium | Usability issue |

**Decision:** Awaiting owner review

**Today:** Under each Notes and Documents page a line explains that a browser may clear offline work. It never goes away. Hide gives no message, while a saved Project does.

![Existing application](../18-CURRENT-SCREENSHOTS/project/14-note-editor.png)

**Problem:** A warning that is always there is not read, and it worries people for no reason. Affects: Everyone. How often: Daily. Principle: Visibility of status.

**References**

1. [Nielsen Norman Group: Indicators, validations, notifications](https://www.nngroup.com/articles/indicators-validations-notifications/). Pick the message type by who caused it and what the person must do. Good: Fewer needless messages. Less good: None. For CWOS: Choose the message by who caused it and what must be done.
2. [Ant Design: Feedback](https://ant.design/docs/spec/feedback/). Lists when to use a message, notification, popconfirm or dialog. Good: It is the CWOS design system. Less good: Leaves some choices open. For CWOS: Avoid reminders that are not needed.
3. [Dropbox: Sync icons](https://help.dropbox.com/sync/sync-icons-windows). Each file shows a small icon for synced, syncing, ignored or failed. Good: State is seen where the file is. Less good: Icons need a legend. For CWOS: Show state at the item, by a small icon.

**Options**

| Option | What happens | Path | Good | Less good | Effort | Specification |
|---|---|---|---|---|---|---|
| A (advice) | Show the notice once, the first time someone works offline in a browser. Keep the text in Preferences. | Go offline → notice | Shown when it matters. | None found. | Small | None. Fits the current specification. |

No mockup. The change is described in words.

**Advice: option A.** It keeps the honesty and drops the noise.

- **Expected gain:** Calmer writing pages.
- **Access:** Announced once.
- **Risk:** Never claim “synced” before the server agrees.

<a id="ux-147"></a>
## UX-147 Some words are for engineers

| Module | Page | Component | Workflow | Specification | Priority | Type |
|---|---|---|---|---|---|---|
| Wording | Everywhere | Labels and messages | Understand | UX §2, §20C; Product §24 | High | Usability issue |

**Decision:** Awaiting owner review. Continues UX-026 of the earlier review

**Today:** “local_fs”, “copy-verify-delete”, “writable destination”, “Entitlement verified through”, “MVP workflows”, “Filter: Stage = Tender”. Trash is also called Recently deleted, and Done is also Complete.

![Existing application](../18-CURRENT-SCREENSHOTS/probe3/02-move-dialog-shows-code.png)

**Problem:** Architects should not need a translator. Affects: Everyone. How often: Daily. Principle: Match the real world.

**References**

1. [Nielsen Norman Group: Confirmation dialogs](https://www.nngroup.com/articles/confirmation-dialog/). Confirm only serious or irreversible actions, name the result and offer undo where possible. Good: Clear rule for every delete. Less good: Needs judgement per action. For CWOS: Name the result on the button.
2. [Nielsen Norman Group: Icon usability](https://www.nngroup.com/articles/icon-usability/). Few icons are understood by all, so they need visible labels. Good: Fewer wrong guesses. Less good: Labels take space. For CWOS: Words beat symbols.
3. [Dropbox: Restore deleted files](https://help.dropbox.com/files-folders/restore-delete/recover-deleted-files-folders). Deleted files can be brought back for a set time. Good: Lower fear of mistakes. Less good: CWOS does not hold the files and cannot promise this. For CWOS: Say plainly what can be brought back.

**Options**

| Option | What happens | Path | Good | Less good | Effort | Specification |
|---|---|---|---|---|---|---|
| A (advice) | Adopt the word list in this package: one word for one meaning. | Read → understand | Cheap and visible. | Help and tests must follow. | Small | Choose one name where UX §20C uses two. |

No mockup. The change is described in words.

**Advice: option A.** The best value for the effort in this list.

- **Expected gain:** Fewer questions.
- **Access:** Clear names.
- **Risk:** None found.

<a id="ux-148"></a>
## UX-148 Trees, rows and tabs need clearer structure

| Module | Page | Component | Workflow | Specification | Priority | Type |
|---|---|---|---|---|---|---|
| Accessibility | Sidebar, lists, tabs | Structure | Use with a screen reader or keyboard | UX §44; WCAG 2.2 AA | Medium | Inconsistency |

**Decision:** Awaiting owner review. Continues UX-028 of the earlier review

**Today:** The sidebar says it is a tree but has no tree items. Rows are read out as one long text. Some tabs are 22 px high. Screen readers themselves were not tested.

![Existing application](../18-CURRENT-SCREENSHOTS/project/01-work-space.png)

**Problem:** Moving by level or by row is not possible. Affects: People using assistive tools. How often: Always. Principle: Accessibility.

**References**

1. [W3C: Authoring Practices 1.2](https://www.w3.org/TR/2021/NOTE-wai-aria-practices-1.2-20211129/). Describes keys and focus for dialogs, menus, trees and grids. Good: One shared behaviour. Less good: Long document. For CWOS: Tree: arrows open, close and move by level.
2. [W3C: Target size (2.5.8)](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html). Targets are at least 24 by 24 CSS pixels, or have enough space around them. Good: Fewer wrong clicks. Less good: A minimum, not a comfortable size. For CWOS: At least 24 by 24 px.

**Options**

| Option | What happens | Path | Good | Less good | Effort | Specification |
|---|---|---|---|---|---|---|
| A (advice) | Real tree items, short row names and 32 px tabs. | Arrow keys move by level | Meets the locked rule. | None found. | Small to medium | None. Fits the current specification. |

No mockup. The change is described in words.

**Advice: option A.** The rule is already approved.

- **Expected gain:** Usable by more people.
- **Access:** This is the point.
- **Risk:** Needs a real screen reader test.

<a id="ux-149"></a>
## UX-149 On phones, pages are small desktops

| Module | Page | Component | Workflow | Specification | Priority | Type |
|---|---|---|---|---|---|---|
| Mobile | Phone width | Tables, menu, toolbars | Check a drawing on site | Product §25; UX §43 | Medium | Usability issue |

**Decision:** Awaiting owner review. Continues UX-022 of the earlier review

**Today:** Work Space cuts the Stage column. The menu button is the word “Menu”. Schedule needs five rows of controls before the first item, and the Add button of the last weekday cannot be reached.

![Existing application](../18-CURRENT-SCREENSHOTS/responsive-390/03-work-space.png)

More: [responsive-390/06-schedule.png](../18-CURRENT-SCREENSHOTS/responsive-390/06-schedule.png)

**Problem:** On site, people need three things fast: the drawing, the Task and the phone number. Affects: People on site. How often: Weekly. Principle: Design for context.

**References**

1. [Apple HIG: Popovers](https://developer.apple.com/design/human-interface-guidelines/popovers). Use for a small amount of content, one at a time, and a sheet on small screens. Good: Clear limit. Less good: Apple platforms first. For CWOS: On small screens a popover becomes a sheet.
2. [OneDrive: Files On-Demand](https://support.microsoft.com/en-us/office/save-disk-space-with-onedrive-files-on-demand-for-windows-0e6860d3-d9f3-4971-b321-7092438fb38e). Icons show if a file is online only or on this device. Good: Answers “can I open this on site?”. Less good: Needs a reliable state from the provider. For CWOS: Show what can be opened here and now.
3. [Baymard Institute: Field label position](https://baymard.com/blog/mobile-form-usability-label-position). Labels work best above the field, most of all on phones. Good: Tested on real forms. Less good: Shop forms, not work tools. For CWOS: Labels above fields matter most on phones.

**Options**

| Option | What happens | Path | Good | Less good | Effort | Specification |
|---|---|---|---|---|---|---|
| A (advice) | Name and Stage only, details on tap. Toolbars fold into New, Filter and ⋯. A menu icon. | Project → drawing → details | Readable at arm’s length. | Other columns take a tap. | Medium | None. Fits the current specification. |
| B | As A, with a bottom bar: Tasks, Projects, New, Chat, Search. | Thumb → anything | One hand is enough. | A second navigation to maintain. | Large | New mobile navigation. |

Proposed design: [mobile.png](../19-PROPOSED-MOCKUPS/mobile.png)

**Advice: option A.** It fixes today’s layout. B should wait for real phone apps.

- **Expected gain:** The first item appears without scrolling.
- **Access:** 44 px targets.
- **Risk:** None found.

<a id="ux-150"></a>
## UX-150 Dates still appear in two formats

| Module | Page | Component | Workflow | Specification | Priority | Type |
|---|---|---|---|---|---|---|
| Design system | Task details, New Event | Dates and small icons | Read a date | UX §44 | Low | Inconsistency |

**Decision:** Awaiting owner review. Continues UX-030 of the earlier review

**Today:** Pickers in Tasks and New Event show 2026-12-19 and 2026-12-22 16:02. New Meeting shows 22 Dec 2026, 16:02. ▾ and arrows are typed characters in some buttons.

![Existing application](../18-CURRENT-SCREENSHOTS/tasks/05-task-detail.png)

More: [schedule/04-schedule-new-menu-or-form.png](../18-CURRENT-SCREENSHOTS/schedule/04-schedule-new-menu-or-form.png)

**Problem:** Two formats in one form make people check twice. Affects: Everyone. How often: Daily. Principle: Consistency.

**References**

1. [Outlook: Time zones](https://support.microsoft.com/office/manage-time-zone-settings-in-outlook-65239869-12e7-4a9d-bca1-76b0ad7ce273). Times are shown in the person’s own zone. Good: One time for one event. Less good: A second zone is needed only by some. For CWOS: One time shown one way.
2. [Ant Design: Feedback](https://ant.design/docs/spec/feedback/). Lists when to use a message, notification, popconfirm or dialog. Good: It is the CWOS design system. Less good: Leaves some choices open. For CWOS: Use the shared part.

**Options**

| Option | What happens | Path | Good | Less good | Effort | Specification |
|---|---|---|---|---|---|---|
| A (advice) | Use 22 Dec 2026, 16:02 everywhere, and shared icons. | No change in use | One look. | None found. | Small | None. Fits the current specification. |

No mockup. The change is described in words.

**Advice: option A.** The shared part exists.

- **Expected gain:** Small, visible polish.
- **Access:** Dates read well aloud.
- **Risk:** None found.

<a id="ux-151"></a>
## UX-151 Empty pages say what is missing, not what to do

| Module | Page | Component | Workflow | Specification | Priority | Type |
|---|---|---|---|---|---|---|
| Design system | Trash, Former Members, lists | Empty states | First use | UX §43; check M-0343 | Low | Optional enhancement |

**Decision:** Awaiting owner review

**Today:** A large grey box picture with a sentence. Some lists show only “No attachments.”

![Existing application](../18-CURRENT-SCREENSHOTS/projects/06-projects-trashed.png)

**Problem:** The first impression of a module is an empty tray. Affects: New users. How often: First weeks. Principle: Help people start.

**References**

1. [Nielsen Norman Group: Progressive disclosure](https://www.nngroup.com/articles/progressive-disclosure/). Show the main options first and the rest on request. More than two levels confuses. Good: Calm screens with full power. Less good: The split must be right. For CWOS: One main action at a time.
2. [Notion: Gallery view](https://www.notion.com/help/galleries). Cards show a preview image in three sizes. Properties can be hidden. Good: People recognise work by picture. Less good: Empty previews look unfinished. For CWOS: Previews and examples make purpose clear.

**Options**

| Option | What happens | Path | Good | Less good | Effort | Specification |
|---|---|---|---|---|---|---|
| A (advice) | One line of purpose, one button, and no picture for small lists. | Empty → press the button | Leads forward. | Text to write for each page. | Small | None. Fits the current specification. |

No mockup. The change is described in words.

**Advice: option A.** Page tips already give the purpose. The empty state should give the action.

- **Expected gain:** A faster first use.
- **Access:** Text instead of picture.
- **Risk:** Do not offer actions the person may not take.

<a id="ux-152"></a>
## UX-152 Red outlined buttons repeat in ordinary lists

| Module | Page | Component | Workflow | Specification | Priority | Type |
|---|---|---|---|---|---|---|
| Design system | Reminders, Teams, Invitations, Sessions | Red buttons | Tidy lists | DESIGN-SYSTEM-RULES.md; UX §20C | Medium | Inconsistency |

**Decision:** Awaiting owner review

**Today:** Each reminder has a red Delete. Invitations have a red Cancel. Team details has a red Archive Team, although archiving can be undone.

![Existing application](../18-CURRENT-SCREENSHOTS/schedule/05-reminders.png)

More: [people/04-team-details.png](../18-CURRENT-SCREENSHOTS/people/04-team-details.png)

**Problem:** Red loses its meaning when it marks everyday actions. Affects: Everyone. How often: Weekly. Principle: Visual hierarchy.

**References**

1. [Nielsen Norman Group: Confirmation dialogs](https://www.nngroup.com/articles/confirmation-dialog/). Confirm only serious or irreversible actions, name the result and offer undo where possible. Good: Clear rule for every delete. Less good: Needs judgement per action. For CWOS: Keep strong signals for serious results.
2. [Notion: Members and guests](https://www.notion.com/help/add-members-admins-guests-and-groups). Members are listed in one table. Remove sits in each person’s menu. Access returns if they rejoin within 30 days. Good: Calm table and a safety net. Less good: Settings are two levels deep. For CWOS: Rare actions live in the row menu.

**Options**

| Option | What happens | Path | Good | Less good | Effort | Specification |
|---|---|---|---|---|---|---|
| A (advice) | Red only for actions that cannot be undone. Others go to ⋯ in normal colour, with Undo. | ⋯ → Delete → Undo | Red means danger again. | One more click for rare acts. | Small | None. Fits the current specification. |

No mockup. The change is described in words.

**Advice: option A.** It is one rule for the product.

- **Expected gain:** Calmer lists.
- **Access:** Meaning never by colour alone.
- **Risk:** None found.
