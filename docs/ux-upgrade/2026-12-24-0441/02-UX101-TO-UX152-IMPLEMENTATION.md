# What was done for each recommendation

## UX-101: Two storage lists contradict each other

Option B. **IMPLEMENTED, PASS**

One list of storage, in Organisation Settings, Connections. Local Disk is built in. The second list was removed.

- Files: apps/web/src/App.tsx, packages/ui/src/storage/StorageConnectionsPanel.tsx
- Checked with: desktop-journey; tests/e2e/storage-connections.spec.ts
- Note: The base was in place before this branch (ea80ebd). Checked again here.
- Before: evidence/before/UX-101-connections-before.png
- After: evidence/after/UX-101-connections-after.png, evidence/desktop/09-connections.png

## UX-102: New Project sends people away to connect storage

Option B. **IMPLEMENTED, PASS**

New Project has the name, the folder and the Section in one dialog and makes the real folder. A browser says that it cannot make folders.

- Files: packages/ui/src/storage/ProjectLocationFields.tsx, apps/web/src/App.tsx
- Checked with: desktop-journey; storage-connections.spec.ts
- Note: The base was in place before this branch. Checked again here with a real folder.
- Before: evidence/before/UX-102-new-project-before.png
- After: evidence/after/UX-102-new-project-after.png, evidence/desktop/02-new-project.png

## UX-103: Move and Copy show a code instead of a folder

Option B. **IMPLEMENTED, PASS**

Move to and Copy to show the real folder tree with search and New Folder. The button names the folder. Storage differences are explained in plain words.

- Files: packages/ui/src/projects/FileParts.tsx, WorkSpaceView.tsx, LibraryView.tsx, ProjectDocumentsBrowserView.tsx
- Checked with: desktop-journey (real files); tests/unit/ux-shared-components.test.tsx
- Note: A move between two real kinds of storage was checked with a unit test only.
- Before: evidence/before/UX-103-move-before.png
- After: evidence/desktop/05-move-to-folder.png, evidence/desktop/06-moved.png

## UX-104: A file result opens the Project, not the file

Option B. **IMPLEMENTED, PASS**

The title of a result opens the item. Show in Project opens its folder with the row marked. The path is below the title.

- Files: apps/web/src/WorkspaceConversation.tsx, App.tsx, apps/api/src/modules/search-ai
- Checked with: search-and-notifications.spec.ts; picture
- After: evidence/after/UX-135-search-after.png

## UX-105: The View menu is one long list of technical lines

Option B. **IMPLEMENTED, PASS**

View is one panel for Sort, Filter and Show in Work Space, Documents, Library and Tasks. Each filter that is on has a label with its own cross.

- Files: packages/ui/src/components/ViewPanel.tsx and the four lists
- Checked with: tests/e2e/ux-upgrade.spec.ts
- Note: A list inside the panel used to close the panel. Found by the test and fixed.
- Before: evidence/before/UX-105-view-menu-before.png
- After: evidence/after/UX-105-view-panel-after.png

## UX-106: The column header repeats for every folder and group

Option A. **IMPLEMENTED, PASS**

One heading that stays in view, light folder rows with the number of files at the right. The same for Tasks.

- Files: packages/ui/src/projects/WorkSpaceView.tsx, tasks/TasksWorkspace.tsx, tokens.css
- Checked with: tests/e2e/ux-upgrade.spec.ts; phase07-work-space.spec.ts
- After: evidence/after/UX-106-work-space-after.png

## UX-107: File Details opens far from the file and ignores Escape

Option B. **IMPLEMENTED, PASS**

Details open beside the row, take the focus, go on with the arrow keys and close with Space or Escape. Modified date shows only there.

- Files: packages/ui/src/projects/FileParts.tsx
- Checked with: tests/e2e/ux-upgrade.spec.ts
- Before: evidence/before/UX-107-file-details-before.png
- After: evidence/after/UX-107-file-details-after.png

## UX-108: Selecting several items gives no count and no actions

Option B. **IMPLEMENTED, PASS**

A bar shows how many files are chosen, with Stage, Progress, Move, Copy, More and Clear. It offers only what every chosen file allows. Files that fail are listed by name. Undo returns each file to what it had.

- Files: packages/ui/src/components/SelectionBar.tsx, projects/WorkSpaceView.tsx
- Checked with: tests/e2e/ux-upgrade.spec.ts; desktop-journey
- Note: DWG files could not be moved or dragged at all. Found on the desktop and fixed.
- Before: evidence/before/UX-108-multi-select-before.png
- After: evidence/after/UX-108-selection-bar-after.png, evidence/desktop/04-selection-bar.png

## UX-109: Hiding a file gives no message and no Undo

Option A. **IMPLEMENTED, PASS**

Hide says that the file stays in your storage and offers Undo.

- Files: packages/ui/src/projects/WorkSpaceView.tsx, LibraryView.tsx, ProjectDocumentsBrowserView.tsx
- Checked with: tests/e2e/ux-upgrade.spec.ts; desktop-journey
- Before: evidence/before/UX-109-hide-before.png
- After: evidence/after/UX-109-hide-with-undo-after.png, evidence/desktop/07-hidden-with-undo.png

## UX-110: Arrow keys do not move through lists

Option A. **IMPLEMENTED, PASS**

A list is one tab stop. Up, Down, Home and End move by row, Shift adds, Enter opens, Space shows details, Right reaches the controls.

- Files: packages/ui/src/components/useRowKeys.ts
- Checked with: ux-shared-components.test.tsx; tests/e2e/ux-upgrade.spec.ts

## UX-111: Opening a file in the browser is a dead end

Option A. **IMPLEMENTED, PARTIAL**

In a browser a file shows where it is, with Copy path and Open in the desktop app. The desktop app takes the link and only moves to that page.

- Files: apps/desktop/main/app-link.ts, index.ts, preload/index.ts, packages/ui/src/projects/FileParts.tsx
- Checked with: desktop-journey; ux-addresses-and-search.test.ts
- Note: The app side is checked. That Windows starts the app from a browser link needs a check on Windows.
- Before: evidence/before/UX-111-open-in-browser-before.png
- After: evidence/after/UX-111-open-in-browser-after.png

## UX-112: Pages have no address, so reload and Back lose the place

Option B. **IMPLEMENTED, PASS**

Every page, tab, record and conversation has an address. Reload, Back and Forward keep the place. Old links still work.

- Files: apps/web/src/routes.ts, App.tsx, vite.config.ts
- Checked with: tests/e2e/ux-upgrade.spec.ts; ux-addresses-and-search.test.ts; desktop-journey
- Note: A reload on a deep address was a blank page in the built app. Found on the desktop and fixed.
- Before: evidence/before/UX-112-reload-returns-home-before.png
- After: evidence/after/UX-112-reload-keeps-the-page-after.png

## UX-113: People and Contacts can be reached only through Home

Option B. **IMPLEMENTED, PASS**

More in the top bar holds People, Contacts and Organisation Settings, and names the open one.

- Files: packages/ui/src/shell/GlobalHeader.tsx
- Checked with: tests/e2e/ux-upgrade.spec.ts
- Before: evidence/before/UX-113-top-bar-people-before.png
- After: evidence/after/UX-113-top-bar-people-after.png

## UX-114: The My Work sidebar stays open on pages that are not My Work

Option A. **IMPLEMENTED, PASS**

Settings, Profile and Help have their own menu with Back to work. Ctrl+\ hides the My Work sidebar.

- Files: packages/ui/src/shell/NonHomeShell.tsx, apps/web/src/App.tsx
- Checked with: tests/e2e/ux-upgrade.spec.ts
- After: evidence/after/UX-140-general-after.png

## UX-115: Project tabs should be few, short and personal

Option B. **IMPLEMENTED, PASS**

A Project starts with Work Space, About, Notes and More. Each person adds, moves and removes tabs. Work Space is fixed.

- Files: packages/ui/src/shell/ProjectShell.tsx, packages/domain/src/layout/layout.ts
- Checked with: flexible-workspace.spec.ts
- Before: evidence/before/UX-115-project-tabs-before.png
- After: evidence/after/UX-115-more-panel-after.png

## UX-116: Overview becomes three tabs: About, Notes and Documents

Option B. **IMPLEMENTED, PASS**

Overview is now About, Notes and Documents. Keep at top heads the list for everyone in the Project and is linked from About.

- Files: packages/ui/src/projects/ProjectOverviewView.tsx, apps/api/src/modules/projects/kept-items.module.ts, database/migrations/0026_project_kept_items.sql
- Checked with: tests/e2e/ux-upgrade.spec.ts; phase12-tasks-api.test.ts (permissions)
- Note: Two people changing one Note got no message in the new Notes page. Found by a test and fixed.
- Before: evidence/before/UX-116-overview-before.png
- After: evidence/after/UX-116-about-after.png, evidence/after/UX-116-documents-after.png, evidence/after/UX-116-notes-after.png

## UX-117: Scroll position, month and search results are forgotten

Option A. **IMPLEMENTED, PASS**

Scroll position, month, view, filters and search results are still there after Back.

- Files: apps/web/src/App.tsx, packages/ui/src/components/useRemembered.ts
- Checked with: tests/e2e/ux-upgrade.spec.ts
- Note: Kept for the visit, not on the device.
- After: evidence/after/UX-112-reload-keeps-the-page-after.png

## UX-118: The Dashboard hides the Project tabs

Option A. **IMPLEMENTED, PASS**

The Dashboard keeps the Project tabs. Its button shows that it is open.

- Files: packages/ui/src/shell/ProjectShell.tsx
- Checked with: web-shell.spec.ts; phase04-home-and-shell.test.ts
- Before: evidence/before/UX-118-dashboard-before.png
- After: evidence/after/UX-118-dashboard-after.png

## UX-119: Completing a Task needs a drop-down

Option B. **IMPLEMENTED, PASS**

A circle at the start of a row finishes a Task, with Undo.

- Files: packages/ui/src/tasks/TasksWorkspace.tsx
- Checked with: tests/e2e/ux-upgrade.spec.ts
- Before: evidence/before/UX-119-tasks-before.png
- After: evidence/after/UX-119-tasks-after.png

## UX-120: New Task is a tall form, and ten Tasks need ten forms

Option A. **IMPLEMENTED, PASS**

New Task is a panel beside the list with four fields first. Create and add another keeps the Project, people and date.

- Files: packages/ui/src/tasks/TasksWorkspace.tsx, components/SidePanel.tsx
- Checked with: tests/e2e/ux-upgrade.spec.ts (ten Tasks in a row)
- Before: evidence/before/UX-120-new-task-before.png
- After: evidence/after/UX-120-new-task-after.png

## UX-121: Tasks cannot be selected together

Option A. **IMPLEMENTED, PASS**

Several Tasks can be assigned, dated, given a Priority or finished together. Each person gets one notice.

- Files: packages/ui/src/tasks/TasksWorkspace.tsx, apps/api/src/modules/tasks
- Checked with: tests/e2e/ux-upgrade.spec.ts; phase12-tasks-api.test.ts
- After: evidence/after/UX-121-many-tasks-after.png

## UX-122: Deleting a Task offers no Undo

Option B. **IMPLEMENTED, PASS**

Deleting a Task asks nothing. It has Undo for ten seconds and Trash for 30 days.

- Files: packages/ui/src/tasks/TasksWorkspace.tsx, components/Toast.tsx
- Checked with: phase12-tasks.spec.ts; universal-shortcuts.spec.ts
- After: evidence/after/UX-121-many-tasks-after.png

## UX-123: Request reassignment exists but no page offers it

Option A. **IMPLEMENTED, PASS**

Someone who cannot change the Assignee can ask to reassign, suggest a person and add a note.

- Files: packages/ui/src/tasks/TaskDetailPanel.tsx
- Checked with: tests/e2e/ux-upgrade.spec.ts
- Before: evidence/before/UX-123-task-detail-before.png
- After: evidence/after/UX-123-task-detail-after.png

## UX-124: An Event cannot be edited

Option A. **IMPLEMENTED, PASS**

Events and Meetings can be edited in the side panel, for one date or the series.

- Files: packages/ui/src/schedule/ScheduleEditor.tsx
- Checked with: schedule-and-account.spec.ts
- Note: The base was in place before this branch.
- After: evidence/after/UX-124-new-menu-after.png, evidence/after/UX-128-new-event-after.png

## UX-125: The Schedule toolbar has two create buttons and five filters

Option A. **IMPLEMENTED, PASS**

One New button with Event, Meeting and Reminder, and one Filter with a count.

- Files: packages/ui/src/schedule/ScheduleWorkspace.tsx
- Checked with: tests/e2e/ux-upgrade.spec.ts; schedule-and-account.spec.ts
- Before: evidence/before/UX-125-month-calendar-before.png
- After: evidence/after/UX-125-month-calendar-after.png

## UX-126: Items at the same hour stack below each other

Option A. **IMPLEMENTED, PASS**

Items at the same hour stand side by side. More than two show as +1, +2.

- Files: packages/ui/src/schedule/ScheduleWorkspace.tsx
- Checked with: tests/e2e/ux-upgrade.spec.ts
- Before: evidence/before/UX-126-week-overlap-before.png
- After: evidence/after/UX-126-week-overlap-after.png

## UX-127: Two places still show the wrong time zone

Option A. **IMPLEMENTED, PASS**

Times are shown in the zone of the device, also in the Next line and on the Dashboard.

- Files: packages/ui/src/components/dateTime.ts, packages/domain/src/schedule
- Checked with: date-time.test.ts
- Note: Automated checks ran in UTC. One look in another time zone is on the owner checklist.
- After: evidence/after/UX-126-week-overlap-after.png

## UX-128: Seven “New” buttons open five different layouts

Option B. **IMPLEMENTED, PASS**

Task, Event, Meeting, Reminder and Contact open in the same 400 px panel with the same buttons.

- Files: packages/ui/src/components/SidePanel.tsx
- Checked with: tests/e2e/ux-upgrade.spec.ts; ux-shared-components.test.tsx
- Before: evidence/before/UX-128-new-event-before.png, evidence/before/UX-128-new-meeting-before.png
- After: evidence/after/UX-128-new-event-after.png, evidence/after/UX-128-new-meeting-after.png

## UX-129: Minutes are plain text, and actions are typed twice

Option B. **IMPLEMENTED, PASS**

Make Task turns a line of the Minutes into a Task linked to the Meeting, and warns when it was done before.

- Files: packages/ui/src/meetings/MeetingsWorkspace.tsx, projects/RichTextEditor.tsx
- Checked with: tests/e2e/ux-upgrade.spec.ts
- Before: evidence/before/UX-129-minutes-before.png
- After: evidence/after/UX-129-minutes-after.png

## UX-130: Board cards show buttons instead of the Board

Option B. **IMPLEMENTED, PASS**

A Board card shows a small picture of the layout and opens as a whole. Duplicate and Trash are under the three dots.

- Files: packages/ui/src/boards/VisualBoardsHome.tsx, BoardPicture.tsx, apps/api/src/modules/boards-pins
- Checked with: tests/e2e/ux-upgrade.spec.ts; visual-boards-api.test.ts (privacy)
- Note: The picture shows shapes and colours. Records, files and texts are left out, because not everyone may open them.
- Before: evidence/before/UX-130-boards-before.png
- After: evidence/after/UX-130-boards-after.png

## UX-131: The Board editor shows about twenty tools at once

Option A. **IMPLEMENTED, PASS**

Select, Add record, Image, Note, Section and Text are always visible. Fourteen more are under More.

- Files: packages/ui/src/boards/VisualBoardStudio.tsx
- Checked with: tests/e2e/ux-upgrade.spec.ts (every tool)
- Before: evidence/before/UX-131-board-editor-before.png
- After: evidence/after/UX-131-board-editor-after.png, evidence/after/UX-131-more-tools-after.png

## UX-132: Pickers repeat a solid button on every row

Option A. **IMPLEMENTED, PASS**

Templates are whole-card buttons with a picture. Records are ticked and added together.

- Files: packages/ui/src/boards/RecordPicker.tsx, VisualBoardsHome.tsx
- Checked with: tests/e2e/ux-upgrade.spec.ts
- Before: evidence/before/UX-132-templates-before.png
- After: evidence/after/UX-132-record-picker-after.png, evidence/after/UX-132-templates-after.png

## UX-133: Every member row shows “Remove from Organisation” in red

Option A. **IMPLEMENTED, PASS**

Rare actions on a person are in a menu. Nothing red repeats in the list.

- Files: packages/ui/src/people/PeopleWorkspace.tsx
- Checked with: phase02-people.spec.ts
- Before: evidence/before/UX-133-members-before.png
- After: evidence/after/UX-133-members-after.png

## UX-134: Contacts is a long list without phone numbers

Option A. **IMPLEMENTED, PASS**

Contacts is a table with phone and email to call, write or copy. The same in Project Contacts.

- Files: packages/ui/src/contacts/ContactsWorkspace.tsx, ProjectContactsWorkspace.tsx, apps/api/src/modules/contacts
- Checked with: picture; records-and-contacts.spec.ts
- Before: evidence/before/UX-134-add-person-before.png, evidence/before/UX-134-contacts-before.png
- After: evidence/after/UX-134-add-person-after.png, evidence/after/UX-134-contacts-after.png

## UX-135: Search results are fifteen look-alike cards

Option B. **IMPLEMENTED, PASS**

Results start with the best match, then groups with three each and Show all.

- Files: apps/web/src/ask/searchResults.ts, WorkspaceConversation.tsx
- Checked with: ux-addresses-and-search.test.ts; search-and-notifications.spec.ts
- Before: evidence/before/UX-135-search-before.png
- After: evidence/after/UX-135-search-after.png

## UX-136: The field invites questions it cannot answer

Option A. **IMPLEMENTED, PASS**

Without an AI service the field only offers search, and the ask button is left out. An empty result offers two useful lists.

- Files: packages/ui/src/shell/AskSearchComposer.tsx, apps/web/src/WorkspaceConversation.tsx
- Checked with: adaptive-composer.test.tsx; picture
- Before: evidence/before/UX-136-home-hint-before.png
- After: evidence/after/UX-136-home-hint-after.png, evidence/after/UX-136-nothing-found-after.png

## UX-137: The floating AI button covers row actions

Option A. **IMPLEMENTED, PASS**

Option A, as the owner chose: the button still floats, and every page ends with free space of its height.

- Files: packages/ui/src/tokens/tokens.css
- Checked with: pictures; adaptive-ui-responsive.spec.ts
- Note: At the first position of a full page the button can still cover a row. Scrolling frees it.
- Before: evidence/before/UX-137-projects-before.png
- After: evidence/after/UX-137-projects-after.png

## UX-138: A notification can be opened but not put off

Option A. **IMPLEMENTED, PASS**

Remind me today, tomorrow or next Monday makes a normal Reminder with a link. Message text is never copied.

- Files: apps/web/src/Notifications.tsx, App.tsx
- Checked with: tests/e2e/ux-upgrade.spec.ts; ux-addresses-and-search.test.ts
- Before: evidence/before/UX-138-notifications-before.png
- After: evidence/after/UX-138-notifications-after.png

## UX-139: Active sessions cannot be recognised or signed out

Option A. **IMPLEMENTED, PASS**

Sessions name the browser and device, this one first, ten at once, each with Sign Out, and Sign Out All Other Devices.

- Files: apps/web/src/account/AccountSecurity.tsx
- Checked with: account-security-and-export.test.ts; schedule-and-account.spec.ts
- Note: The base was in place before this branch.
- Before: evidence/before/UX-139-sessions-before.png
- After: evidence/after/UX-139-sessions-after.png

## UX-140: Preferences hides notifications below 33 shortcut fields

Option B. **IMPLEMENTED, PASS**

General, Notifications and Keyboard shortcuts are pages in the settings menu. Appearance is there once.

- Files: apps/web/src/App.tsx
- Checked with: tests/e2e/ux-upgrade.spec.ts; phase04-home-and-shell.spec.ts
- Before: evidence/before/UX-140-preferences-before.png
- After: evidence/after/UX-140-general-after.png, evidence/after/UX-140-notifications-after.png, evidence/after/UX-140-shortcuts-after.png

## UX-141: Help is one list of 98 topics

Option B. **IMPLEMENTED, PASS**

Help has nine subjects, starts with Start here and folds its topics. The ? button opens Help for the page.

- Files: apps/web/src/help
- Checked with: tests/e2e/ux-upgrade.spec.ts; ux-addresses-and-search.test.ts
- Before: evidence/before/UX-141-help-before.png
- After: evidence/after/UX-141-help-after.png, evidence/after/UX-141-help-for-this-page-after.png

## UX-142: Billing shows forms that do not save

Option A. **IMPLEMENTED, PASS**

Billing shows the plan, seats, trial end and AI use, and one line about payment. Forms appear only when payment works.

- Files: packages/ui/src/projects/MvpSettingsAndExportPanels.tsx
- Checked with: tests/e2e/ux-upgrade.spec.ts
- Before: evidence/before/UX-142-billing-before.png
- After: evidence/after/UX-142-billing-after.png

## UX-143: The same parts come in different sizes

Option A. **IMPLEMENTED, PASS**

Controls are 32 px, 24 px inside a row and 44 px for fingers. One title size.

- Files: packages/ui/src/components/Button.tsx, design-system, tokens.css
- Checked with: design-system.test.tsx; accessibility check
- After: evidence/after/UX-119-tasks-after.png

## UX-144: Motion uses eleven different lengths

Option A. **IMPLEMENTED, PASS**

Three lengths of motion: 0.12, 0.18 and 0.24 s. None when the device asks for less motion.

- Files: packages/ui/src/design-system/DesignSystemProvider.tsx, tokens.css
- Checked with: design-system.test.tsx

## UX-145: Some layers ignore Escape and keep focus outside

Option A. **IMPLEMENTED, PASS**

Every layer closes with Escape, keeps the focus inside and gives it back.

- Files: packages/ui/src/components/useTemporaryOverlay.ts, SidePanel.tsx
- Checked with: ux-shared-components.test.tsx; tests/e2e/ux-upgrade.spec.ts
- After: evidence/after/UX-107-file-details-after.png

## UX-146: A technical notice stays on every Notes page

Option A. **IMPLEMENTED, PASS**

The offline note is said once, on the first time offline. The full text is in Settings, General.

- Files: apps/web/src/App.tsx
- Checked with: phase03-local-first-sync.spec.ts
- After: evidence/after/UX-116-notes-after.png

## UX-147: Some words are for engineers

Option A. **IMPLEMENTED, PARTIAL**

Plain words on the pages, in messages and in Help. One word for each thing, such as Trash.

- Files: all pages
- Checked with: text search in the code; Help test
- Note: Messages that come from the server were not rewritten one by one.
- After: evidence/after/UX-109-hide-with-undo-after.png

## UX-148: Trees, rows and tabs need clearer structure

Option A. **IMPLEMENTED, PARTIAL**

Real trees, tables and rows with short names for screen readers.

- Files: packages/ui/src/shell/NonHomeShell.tsx and the lists
- Checked with: phase04-home-and-shell.test.ts; accessibility check
- Note: Not listened to with a real screen reader.
- After: evidence/after/UX-106-work-space-after.png

## UX-149: On phones, pages are small desktops

Option A. **IMPLEMENTED, PARTIAL**

On a phone: name and Stage in Work Space, details with a tap, one row of tabs, 44 px targets, panels as full pages.

- Files: packages/ui/src/components/useNarrow.ts, tokens.css
- Checked with: adaptive-ui-responsive.spec.ts; pictures; accessibility check
- Note: Checked in a browser that acts as a phone, not on a real one.
- Before: evidence/before/UX-149-phone-schedule-before.png, evidence/before/UX-149-phone-work-space-before.png
- After: evidence/mobile/work-space-phone.png, evidence/mobile/tasks-phone.png, evidence/mobile/settings-phone.png

## UX-150: Dates still appear in two formats

Option A. **IMPLEMENTED, PASS**

One format, 22 Dec 2026, 16:02. Arrows and crosses are icons.

- Files: packages/ui/src/components/dateTime.ts and the pages
- Checked with: ux-addresses-and-search.test.ts; date-time.test.ts
- After: evidence/after/UX-126-week-overlap-after.png

## UX-151: Empty pages say what is missing, not what to do

Option A. **IMPLEMENTED, PASS**

An empty page says what it is for and offers the one next step the person may take.

- Files: packages/ui/src/components/DesignSystemPrimitives.tsx and the pages
- Checked with: pictures; phase07-work-space.spec.ts
- After: evidence/after/UX-151-library-empty-after.png

## UX-152: Red outlined buttons repeat in ordinary lists

Option A. **IMPLEMENTED, PASS**

Red only for what cannot be undone.

- Files: the menus of all lists
- Checked with: final-home-verification.spec.ts; desktop-journey
- Before: evidence/before/UX-152-reminders-before.png
- After: evidence/after/UX-152-reminders-after.png, evidence/desktop/08-delete-asks.png
