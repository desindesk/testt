# Recommendations with options

| ID | Title | Module | Priority | Classification | State |
|---|---|---|---|---|---|
| [UX-001](#ux-001) | Archiving a Project gives no warning, message or Undo | Projects | P0 | Product-owner decision required | Owner chose: B. Built and tested. |
| [UX-002](#ux-002) | New Project stops at storage and loses the typed name | Projects | P0 | Product-owner decision required | Owner chose: B. Approved, not built yet. |
| [UX-003](#ux-003) | An Event cannot be edited after it is created | Schedule | P0 | Existing specification compliance fix | Proposed |
| [UX-004](#ux-004) | Opening a file result does not show the file | Search & AI | P1 | Existing specification compliance fix | Proposed |
| [UX-005](#ux-005) | Times appeared in UTC and Events sat in the wrong hour | Schedule | P0 | Existing specification compliance fix | Implemented |
| [UX-006](#ux-006) | Event times inside search answers are still UTC | Search & AI | P1 | Existing specification compliance fix | Proposed |
| [UX-007](#ux-007) | A new owner lands on Home with no next step | Home | P1 | Product-owner decision required | Owner chose: B, joined with the first sign in guide you asked for later. Built and tested. |
| [UX-008](#ux-008) | Home has two entrances to the same AI & Search | Search & AI | P2 | Product-owner decision required | Owner chose: A. Built and tested. |
| [UX-009](#ux-009) | Creating a Task always opens an eight-field panel | Tasks | P2 | Product-owner decision required | Owner chose: A. Approved, not built yet. |
| [UX-010](#ux-010) | My Profile and Settings lead to one page with two names | Settings | P2 | Product-owner decision required | Owner chose: A. Already worked this way, so nothing was changed. |
| [UX-011](#ux-011) | The Board editor is heavier than the rest of the product | Boards | P1 | Product-owner decision required | Owner chose: B. Approved, not built yet. |
| [UX-012](#ux-012) | Contacts and Team are hidden under More | Navigation | P2 | Optional enhancement | Proposed |
| [UX-013](#ux-013) | Header, menus and labels were cut off | Shell | P0 | Safe consistency correction | Implemented |
| [UX-014](#ux-014) | The AI button covered Create Task and Send | Shell | P0 | Safe consistency correction | Implemented |
| [UX-015](#ux-015) | Menus opened, closed and aligned in different ways | Shell | P1 | Safe consistency correction | Implemented |
| [UX-016](#ux-016) | Small coloured text was below the contrast minimum | Shell | P1 | Safe consistency correction | Implemented |
| [UX-017](#ux-017) | White text on accent fills is still below the minimum | Design system | P1 | Product-owner decision required | Owner chose: A. Built and tested in Light. |
| [UX-018](#ux-018) | Project rows say nothing about the Project | Projects | P3 | Product-owner decision required | Owner chose: Changed by you: no Section button or field on the page. Add Section is in the page menu. Built and tested. |
| [UX-019](#ux-019) | Managing members is a separate mode with a red button on every row | People | P2 | Optional enhancement | Proposed |
| [UX-020](#ux-020) | A deleted Task has no Undo message | Tasks | P1 | Existing specification compliance fix | Proposed |
| [UX-021](#ux-021) | Two “New” buttons and crowded filters | Schedule | P2 | Safe consistency correction | Proposed |
| [UX-022](#ux-022) | Phone layouts work, but tables and menus feel like a small desktop | Mobile | P2 | Optional enhancement | Proposed |
| [UX-023](#ux-023) | Notifications cannot be acted on in place | Notifications | P3 | Deferred recommendation | Proposed |
| [UX-024](#ux-024) | AI usage is not shown where people look for it | Billing | P2 | Product-owner decision required | Owner chose: Changed by you to B. Real use and the renewal date are built and tested. You chose to decide the allowance later. The unit and what happens at the limit are still open. |
| [UX-025](#ux-025) | Answers do not say that they match words, not questions | Search & AI | P1 | Safe consistency correction | Proposed |
| [UX-026](#ux-026) | Delete, Remove, Archive, Trash and Close need one meaning each | Terminology | P2 | Safe consistency correction | Proposed |
| [UX-027](#ux-027) | Contacts hide the phone number and use placeholders as labels | Contacts | P2 | Safe consistency correction | Proposed |
| [UX-028](#ux-028) | Rows and trees need clearer structure for screen readers | Accessibility | P2 | Safe consistency correction | Proposed |
| [UX-029](#ux-029) | Opening a file in the browser ends in a message | Recovery | P2 | Optional enhancement | Proposed |
| [UX-030](#ux-030) | Finish the move to shared parts | Components | P3 | Safe consistency correction | Proposed |
| [UX-031](#ux-031) | Provider sign up does not record acceptance of the terms | Identity | P1 | Product-owner decision required | Owner chose: B. Built and tested. The published Terms and Privacy Policy still have to be supplied. |
| [UX-032](#ux-032) | Overview asks for owner-only data for every member | Overview | P3 | Safe consistency correction | Proposed |
| [UX-033](#ux-033) | Five finished parts are not reachable from any page | Tasks | P1 | Product-owner decision required | Owner chose: B for the Task parts and the unused copies: approved, not built yet. Control Center: you want it reachable for the founder only. Waiting for how the founder account is recognised. |
| [UX-034](#ux-034) | On a newly signed-in Windows device no Project opened its files | Work Space | P0 | Existing specification compliance fix | Implemented |

<a id="ux-001"></a>

## UX-001 Archiving a Project gives no warning, message or Undo

- **Module and page:** Projects. Projects → row menu → Archive Project
- **Severity and priority:** High, P0
- **Classification:** Product-owner decision required
- **State:** Owner chose: B. Built and tested.

**Today.** Before the change: Choosing Archive Project removes the row at once. There is no confirmation, no message and no Undo. The Project is found again only by opening the Archived filter.

**Problem.** A slip in a menu makes a live Project vanish for the whole studio. The person cannot tell whether it was archived, deleted or lost.

**Evidence.** [projects/02-project-context-menu.png](../19-LIVE-SCREENSHOTS/projects/02-project-context-menu.png), [projects/05-projects-archived.png](../19-LIVE-SCREENSHOTS/projects/05-projects-archived.png). Source: packages/ui/src/projects/ProjectsBrowserView.tsx; UX Spec §20C.

**Similar products.** Dropbox: Deleted files can be restored for a set period, and versions are kept. ([source](https://help.dropbox.com/files-folders/restore-delete/recover-deleted-files-folders)) Apple Notes: Pinned notes, Smart Folders and Recently Deleted. ([source](https://support.apple.com/en-ge/118442))

### Option A

Archive at once, then show “Courtyard House archived” with Undo and a link to Archived.

- Benefit: Recovers a slip in one click. No extra step on purposeful use.
- Trade-off: Other members still see the Project disappear for a few seconds.
- Effort: Small
- Specification: Fits the rule “reversible quick actions use Undo where reliable”.

### Option B (recommended)

Ask once (“Archive Courtyard House? It becomes read-only for everyone and moves to Archived.”), then show the same message with Undo.

- Benefit: Explains the effect on other people before it happens and still offers recovery.
- Trade-off: One extra click on an action used a few times a year.
- Effort: Small
- Specification: Fits “consequential actions require confirmation”. Adds wording not present in §20C.

**Recommended: Option B.** The effect reaches every member, so the person should read what will happen first.

**Impact.** Usability: High. Consistency: High. Productivity: Neutral. Accessibility: Status message is announced. Technical: Reuses ConfirmDialog and ToastUndoBanner. Data: Prevents accidental archive. Security: Permission check unchanged. Compatibility: No breaking change.

**Build.** ProjectsBrowserView.tsx, ConfirmDialog and ToastUndoBanner (Overlays/StructureAndForms), existing restore endpoint.

**Accept when**

- Archive shows the Project name and the effect on others
- Cancel leaves the Project active
- Undo returns it to the same section
- A View-only member never sees the action

<a id="ux-002"></a>

## UX-002 New Project stops at storage and loses the typed name

- **Module and page:** Projects. New Project dialog
- **Severity and priority:** Critical, P0
- **Classification:** Product-owner decision required
- **State:** Owner chose: B. Approved, not built yet.

**Today.** Create Project stays disabled until storage is connected. “Connect Storage” leaves the dialog for Organisation Settings → Connections, and the typed Project name is lost.

**Problem.** The first real task of a new studio ends on a settings page with nothing to continue from. Journey J04 could not be completed in the test.

**Evidence.** [projects/03-new-project.png](../19-LIVE-SCREENSHOTS/projects/03-new-project.png), [projects/04-new-project-filled.png](../19-LIVE-SCREENSHOTS/projects/04-new-project-filled.png), [20-TEST-EVIDENCE/journey-measurements-J01_J03_J04.json](../20-TEST-EVIDENCE/journey-measurements-J01_J03_J04.json). Source: CHG-03 (storage-first) conflicts with UX Spec §20B.2 and §30.2.

**Similar products.** Autodesk Docs: Project templates bring folders and permissions. Columns can be chosen and reset. ([source](https://www.autodesk.com/learn/ondemand/module/set-folder-structures-and-permissions-in-autodesk-docs)) OneDrive: Icons show whether a file is online only, on this device or always kept. ([source](https://support.microsoft.com/en-us/office/save-disk-space-with-onedrive-files-on-demand-for-windows-0e6860d3-d9f3-4971-b321-7092438fb38e))

### Option A

Keep storage-first. Keep the typed name, return to the dialog after connecting, and say why storage is needed.

- Benefit: Removes the lost work and the dead end.
- Trade-off: Still a settings detour the first time.
- Effort: Small to medium
- Specification: Keeps the storage-first amendment.

### Option B (recommended)

Keep storage-first, but connect storage inside the dialog: name → choose folder → create. Only a folder on this computer or an existing connection is offered there.

- Benefit: One continuous flow. The studio sees its own folder become the Project.
- Trade-off: The dialog must handle provider sign-in and errors.
- Effort: Medium
- Specification: Keeps the amendment and restores the single flow of §20B.2.

### Option C

Name-first: create the Project now and connect storage later from Work Space.

- Benefit: Fastest start, and works for early enquiries that have no folder yet.
- Trade-off: Projects can exist without files, which the amendment set out to stop.
- Effort: Medium
- Specification: Reverses the storage-first amendment.

**Recommended: Option B.** It keeps the approved storage-first rule and removes the detour, not the requirement.

**Impact.** Usability: High. Consistency: Medium. Productivity: High. Accessibility: Focus stays in one dialog. Technical: Reuses the folder picker IPC and connection API. Data: No duplicate Projects on retry. Security: Storage authority still checked by the server. Compatibility: No breaking change.

**Build.** App.tsx new-project dialog, ConnectionsStorageWorkspace.tsx, SELECT_SOURCE_FOLDER IPC.

**Accept when**

- A new owner creates a first Project without leaving the dialog
- A failed or cancelled connection keeps the name
- Submitting twice creates one Project

<a id="ux-003"></a>

## UX-003 An Event cannot be edited after it is created

- **Module and page:** Schedule. Schedule → Event details
- **Severity and priority:** High, P0
- **Classification:** Existing specification compliance fix
- **State:** Proposed

**Today.** The details panel shows an Event but has no Edit action. Only dragging in the calendar changes its time. Title, details and Project cannot be changed.

**Problem.** People must delete and recreate an Event to fix a typo, which loses participants and reminders. Dragging is not possible from the keyboard.

**Evidence.** [schedule/01-schedule-week.png](../19-LIVE-SCREENSHOTS/schedule/01-schedule-week.png), [schedule/03-schedule-agenda.png](../19-LIVE-SCREENSHOTS/schedule/03-schedule-agenda.png). Source: ScheduleWorkspace.tsx (onUpdateItem is used only by drag); UX Spec §25; brief rule for structured forms.

**Similar products.** Google Calendar: Click a time, type a title, Save. More options opens the full form. ([source](https://support.google.com/calendar/answer/72143)) Outlook: Times are stored in UTC and shown in the person’s own zone. ([source](https://support.microsoft.com/office/manage-time-zone-settings-in-outlook-65239869-12e7-4a9d-bca1-76b0ad7ce273))

### Option A (recommended)

Add Edit in the details panel, which reopens the creation form filled in.

- Benefit: Complete with parts that exist.
- Trade-off: Opens a form for a one-word change.
- Effort: Small to medium
- Specification: Compatible with §25.

### Option B

Edit in the details panel, plus title and time editable in the compact popover with Save and Cancel.

- Benefit: Quick changes stay in place. Full changes use the form.
- Trade-off: Two places to keep consistent.
- Effort: Medium
- Specification: Compatible with §25 (compact popover).

**Recommended: Option A.** It closes the gap now. The popover can follow once editing exists.

**Impact.** Usability: High. Consistency: High. Productivity: High. Accessibility: Gives keyboard users a way to move an Event. Technical: API command already exists. Data: Version check on save. Security: Uses the existing edit permission. Compatibility: No breaking change.

**Build.** ScheduleWorkspace.tsx details panel and creation form; existing update endpoint.

**Accept when**

- Title, time, Project and details can be changed by keyboard
- A changed Meeting asks before sending updates
- View-only members see no Edit

<a id="ux-004"></a>

## UX-004 Opening a file result does not show the file

- **Module and page:** Search & AI. Search results → file
- **Severity and priority:** High, P1
- **Classification:** Existing specification compliance fix
- **State:** Proposed

**Today.** Every file result has the button “Open Project”. It opens Work Space at the top, without selecting or scrolling to the file.

**Problem.** Search saves two clicks and then asks the person to look for the file again. In a Project with hundreds of drawings the search has not answered the question.

**Evidence.** [probe-1/09-search-A-101.png](../19-LIVE-SCREENSHOTS/probe-1/09-search-A-101.png), [20-TEST-EVIDENCE/journey-measurements-J05_J05b_J06.json](../20-TEST-EVIDENCE/journey-measurements-J05_J05b_J06.json). Source: App.tsx result actions; UX Spec §42.

**Similar products.** Raycast: Enter runs the main action. One key shows the other actions. ([source](https://manual.raycast.com/action-panel)) Notion: Best matches first, with filters. AI answers show their sources. ([source](https://www.notion.com/help/search))

### Option A

Rename the action to “Show in Project”, open the containing folder and highlight the row.

- Benefit: The result leads to the file.
- Trade-off: One more double-click to open the drawing.
- Effort: Small to medium
- Specification: Compatible.

### Option B (recommended)

As A, and make the result title the link. Add Open for people on the desktop app.

- Benefit: Direct access to a drawing in two steps.
- Trade-off: Open depends on the desktop app and on storage being reachable.
- Effort: Medium
- Specification: Compatible with file opening rules (§30) if Open uses the existing command.

**Recommended: Option B.** Finding and opening a drawing is the most repeated act in a studio.

**Impact.** Usability: High. Consistency: High. Productivity: High. Accessibility: Highlighted row receives focus. Technical: Needs a file id in the route state. Data: None. Security: Access rechecked when the Project opens. Compatibility: No breaking change.

**Build.** WorkspaceConversation.tsx, App.tsx, WorkSpaceView.tsx focus-on-open.

**Accept when**

- The row is visible, focused and highlighted
- A file the person can no longer read shows a neutral message

<a id="ux-005"></a>

## UX-005 Times appeared in UTC and Events sat in the wrong hour

- **Module and page:** Schedule. All calendar and meeting surfaces
- **Severity and priority:** Critical, P0
- **Classification:** Existing specification compliance fix
- **State:** Implemented

**Today.** Before: a 09:00 Event was drawn at 03:30 and the label said “UTC”. Events outside working hours were pushed to the edge of the grid.

**Problem.** People would miss meetings.

**Evidence.** [schedule/01-schedule-week.png](../19-LIVE-SCREENSHOTS/schedule/01-schedule-week.png). Source: Product Spec lines 1391 and 1493; UX Spec lines 1286 and 1413.

**Similar products.** Outlook: Times are stored in UTC and shown in the person’s own zone. ([source](https://support.microsoft.com/office/manage-time-zone-settings-in-outlook-65239869-12e7-4a9d-bca1-76b0ad7ce273))

### Option A (recommended)

Show every time in the viewer’s own time zone from one shared date helper.

- Benefit: Times are right everywhere, in one format.
- Trade-off: None found.
- Effort: Done
- Specification: Required by the specification.

**Recommended: Option A.** Defect with one correct answer.

**Impact.** Usability: High. Consistency: High. Productivity: High. Accessibility: Readable dates. Technical: New shared helper dateTime.ts. Data: Stored values unchanged. Security: None. Compatibility: No breaking change.

**Build.** components/dateTime.ts, ScheduleWorkspace.tsx, MeetingsWorkspace.tsx, ProjectDashboardView.tsx, Notifications.tsx.

**Accept when**

- date-time unit tests pass
- Week view matches the Meeting page

<a id="ux-006"></a>

## UX-006 Event times inside search answers are still UTC

- **Module and page:** Search & AI. Search results → Events
- **Severity and priority:** Medium, P1
- **Classification:** Existing specification compliance fix
- **State:** Proposed

**Today.** The search service writes the time into the answer text, so a 09:00 Event reads “2026-12-22 03:30”.

**Problem.** The same Event has two different times in the product.

**Evidence.** [probe-1/10-search-What-is-due-today-.png](../19-LIVE-SCREENSHOTS/probe-1/10-search-What-is-due-today-.png). Source: apps/api/src/modules/search-ai/search-ai.module.ts.

**Similar products.** Outlook: Times are stored in UTC and shown in the person’s own zone. ([source](https://support.microsoft.com/office/manage-time-zone-settings-in-outlook-65239869-12e7-4a9d-bca1-76b0ad7ce273))

### Option A (recommended)

Return the time as data and format it in the app with the shared helper.

- Benefit: One time everywhere.
- Trade-off: Small API contract change.
- Effort: Small to medium
- Specification: Required by the time zone rules.

**Recommended: Option A.** The server cannot know the viewer’s zone reliably. The app does.

**Impact.** Usability: High. Consistency: High. Productivity: Medium. Accessibility: None. Technical: API field added. Data: None. Security: None. Compatibility: No breaking change.

**Build.** search-ai.module.ts, api-contracts, App.tsx result rows.

**Accept when**

- The same Event shows the same time in Schedule and in search

<a id="ux-007"></a>

## UX-007 A new owner lands on Home with no next step

- **Module and page:** Home. Home
- **Severity and priority:** High, P1
- **Classification:** Product-owner decision required
- **State:** Owner chose: B, joined with the first sign in guide you asked for later. Built and tested.

**Today.** After creating an Organisation the owner sees the normal Home: greeting, search and six tiles. Search has nothing to find. The name is never asked, so the greeting is “Good morning.” and the header shows an email address.

**Problem.** The first useful act (connect storage, create a Project) is not mentioned.

**Evidence.** [home/01-home-owner.png](../19-LIVE-SCREENSHOTS/home/01-home-owner.png), [20-TEST-EVIDENCE/journey-measurements-J01_J03_J04.json](../20-TEST-EVIDENCE/journey-measurements-J01_J03_J04.json). Source: Product Spec §2 and §4.2: no onboarding checklists or tours; Home is standalone (approved 2026-12-17).

**Similar products.** Autodesk Docs: Project templates bring folders and permissions. Columns can be chosen and reset. ([source](https://www.autodesk.com/learn/ondemand/module/set-folder-structures-and-permissions-in-autodesk-docs))

### Option A

Leave Home as it is. Improve the empty states of Projects and Work Space so the next step is stated there.

- Benefit: No change to approved Home.
- Trade-off: The owner must still guess which tile to open.
- Effort: Small
- Specification: Fully compatible.

### Option B (recommended)

While the Organisation has no Project, show one quiet line under search: “Create your first Project”. It disappears for good after the first Project. Ask for the person’s name at sign up.

- Benefit: One clear next step without a checklist or tour.
- Trade-off: Adds one temporary element to approved Home and one field to sign up.
- Effort: Small
- Specification: Needs an amendment to the Home rule.

**Recommended: Option B.** It is one line, shown once in the life of a studio.

**Impact.** Usability: High. Consistency: Neutral. Productivity: Medium. Accessibility: Plain button. Technical: Small. Data: None. Security: None. Compatibility: No breaking change.

**Build.** AdaptiveHome.tsx, PreHomeFlow.tsx.

**Accept when**

- Shown only when there is no Project and the person may create one
- Never shown to an invited member

<a id="ux-008"></a>

## UX-008 Home has two entrances to the same AI & Search

- **Module and page:** Search & AI. Home
- **Severity and priority:** Medium, P2
- **Classification:** Product-owner decision required
- **State:** Owner chose: A. Built and tested.

**Today.** Before the change: Home has the large search field and, at the lower right, the floating “Open AI and Search” button.

**Problem.** Two controls for one thing on the quietest page, and the button adds a second place where conversations live.

**Evidence.** [home/01-home-owner.png](../19-LIVE-SCREENSHOTS/home/01-home-owner.png), [home/04-home-ai-companion-open.png](../19-LIVE-SCREENSHOTS/home/04-home-ai-companion-open.png). Source: Home rule approved 2026-12-17: greeting, AI & Search, module row.

**Similar products.** Raycast: Enter runs the main action. One key shows the other actions. ([source](https://manual.raycast.com/action-panel))

### Option A (recommended)

Hide the floating button on Home only.

- Benefit: Home matches its approved definition.
- Trade-off: A person used to the button must use the field on Home.
- Effort: Very small
- Specification: Matches the Home rule more exactly.

### Option B

Keep both.

- Benefit: The same button is in the same place on every page.
- Trade-off: Duplicate control stays.
- Effort: None
- Specification: The rule does not list the button.

**Recommended: Option A.** The field is already the largest thing on the page.

**Impact.** Usability: Medium. Consistency: High. Productivity: Neutral. Accessibility: One fewer tab stop. Technical: Very small. Data: None. Security: None. Compatibility: No breaking change.

**Build.** App.tsx launcher condition.

**Accept when**

- No launcher on Home
- Launcher present on every other page
- Ctrl+K still focuses the field

<a id="ux-009"></a>

## UX-009 Creating a Task always opens an eight-field panel

- **Module and page:** Tasks. Tasks → New Task
- **Severity and priority:** Medium, P2
- **Classification:** Product-owner decision required
- **State:** Owner chose: A. Approved, not built yet.

**Today.** Each Task needs the full panel. The whole member list is open in it from the start. The specification rules out a permanent quick-add row.

**Problem.** After a site visit a lead may add ten Tasks. Each one is a panel, a title and a scroll to Create.

**Evidence.** [tasks/03-new-task-panel.png](../19-LIVE-SCREENSHOTS/tasks/03-new-task-panel.png), [20-TEST-EVIDENCE/journey-measurements-J07_J08_J12.json](../20-TEST-EVIDENCE/journey-measurements-J07_J08_J12.json). Source: UX Spec §24.

**Similar products.** Todoist: Quick Add opens with one key. A typed phrase sets the date. ([source](https://www.todoist.com/help/articles/use-task-quick-add-in-todoist-va4Lhpzz)) Things 3: Quick Entry works from any app with a system shortcut. ([source](https://culturedcode.com/things/support/articles/2249437/)) Microsoft To Do: My Day starts empty and suggests items for today. ([source](https://support.microsoft.com/en-us/ToDo/my-day-and-suggestions))

### Option A (recommended)

Keep the panel. Focus the title, collapse Assignees to a picker, and add “Create and add another”.

- Benefit: Ten Tasks need one panel, not ten.
- Trade-off: Still a panel for a one-line Task.
- Effort: Small
- Specification: Fully compatible with §24.

### Option B

As A, and let Enter in the title create the Task with the visible defaults.

- Benefit: One line and Enter for simple Tasks.
- Trade-off: Enter may surprise a person who wanted to fill in more.
- Effort: Small
- Specification: Compatible, new keyboard behaviour.

### Option C

Add a quick-add line at the top of each group.

- Benefit: Fastest for lists.
- Trade-off: Always-visible input adds noise.
- Effort: Medium
- Specification: Conflicts with §24.

**Recommended: Option A.** It removes the repetition and keeps the locked rule.

**Impact.** Usability: High. Consistency: Medium. Productivity: High. Accessibility: Shorter tab path. Technical: Reuses pickers. Data: None. Security: None. Compatibility: No breaking change.

**Build.** TasksWorkspace.tsx creation panel, TaskParts.tsx.

**Accept when**

- Three Tasks can be created without closing the panel
- Project and due date stay as chosen
- Escape asks before discarding text

<a id="ux-010"></a>

## UX-010 My Profile and Settings lead to one page with two names

- **Module and page:** Settings. Account menu
- **Severity and priority:** Medium, P2
- **Classification:** Product-owner decision required
- **State:** Owner chose: A. Already worked this way, so nothing was changed.

**Today.** My Profile opens the Profile Information tab and Settings opens the Preferences tab of the same page. An earlier version of this report said both opened the same tab. A live check showed that was wrong. Appearance can be changed in the menu, on the page and in Preferences.

**Problem.** Two names for one place make people check both.

**Evidence.** [settings/05-account-my-profile.png](../19-LIVE-SCREENSHOTS/settings/05-account-my-profile.png), [settings/08-account-settings.png](../19-LIVE-SCREENSHOTS/settings/08-account-settings.png), [home/02-profile-menu-open.png](../19-LIVE-SCREENSHOTS/home/02-profile-menu-open.png). Source: Approved profile menu: My Profile, Settings, Theme, Help & Guide, Sign Out.

**Similar products.** GitHub: Dangerous actions sit together at the end, and deletion asks for the name. ([source](https://docs.github.com/en/organizations/managing-organization-settings/deleting-an-organization-account))

### Option A (recommended)

Keep both items. My Profile opens Profile Information. Settings opens Preferences.

- Benefit: Each item leads where its name says. Approved menu unchanged.
- Trade-off: Still one page behind two names.
- Effort: Very small
- Specification: Fully compatible.

### Option B

Remove Settings from the menu.

- Benefit: One name, one place.
- Trade-off: Changes the approved menu.
- Effort: Very small
- Specification: Changes an approved design.

**Recommended: Option A.** It fixes the confusion without touching an approved design.

**Impact.** Usability: Medium. Consistency: High. Productivity: Small. Accessibility: None. Technical: Very small. Data: None. Security: None. Compatibility: No breaking change.

**Build.** GlobalHeader.tsx, App.tsx.

**Accept when**

- Settings lands on Preferences
- My Profile lands on Profile Information

<a id="ux-011"></a>

## UX-011 The Board editor is heavier than the rest of the product

- **Module and page:** Boards. Board editor
- **Severity and priority:** High, P1
- **Classification:** Product-owner decision required
- **State:** Owner chose: B. Approved, not built yet.

**Today.** A Board opens a studio canvas with a rail of about 20 tools that runs off the screen, a cut-off title, 12 templates and text buttons. The locked specification describes sections and cards with a picker of exactly twelve categories.

**Problem.** Collecting references means choosing among drawing tools first. It feels like a different product.

**Evidence.** [boards/04-board-open.png](../19-LIVE-SCREENSHOTS/boards/04-board-open.png), [boards/02-board-templates.png](../19-LIVE-SCREENSHOTS/boards/02-board-templates.png), [boards/05-board-item-picker.png](../19-LIVE-SCREENSHOTS/boards/05-board-item-picker.png). Source: CONF-05 Visual Board Studio: decision required; UX Spec §20A.

**Similar products.** Milanote: Images are dragged in. New items wait in an Unsorted tray. ([source](https://help.milanote.com/en/articles/359381-images)) PureRef: Almost no interface. The canvas fills the window. ([source](https://www.pureref.com/handbook/navigation/)) Miro: Tools in the creation bar can be pinned and unpinned. ([source](https://help.miro.com/hc/articles/360017730553))

### Option A

Keep the studio. Show six main tools (Select, Add record, Image, Note, Section, Text) and move the rest under More.

- Benefit: Calm by default, nothing lost.
- Trade-off: Rare tools take one more click.
- Effort: Small to medium
- Specification: Works with either answer to CONF-05.

### Option B (recommended)

Approve the studio as the Board, with A as its default, and write it into the specification.

- Benefit: One clear definition of a Board and an end to the conflict.
- Trade-off: Accepts a wider scope than §20A.
- Effort: Medium
- Specification: Needs a specification amendment.

### Option C

Return Boards to sections and cards. Keep the studio code unused.

- Benefit: Closest to the locked text.
- Trade-off: Loses free placement, which creative work benefits from.
- Effort: Large
- Specification: Matches §20A.

**Recommended: Option B.** Free placement of references suits design work. The tool count is the problem, not the canvas.

**Impact.** Usability: High. Consistency: High. Productivity: Medium. Accessibility: Rail fits at 200% zoom. Technical: Layout change only. Data: None. Security: None. Compatibility: No breaking change.

**Build.** VisualBoardStudio.tsx, VisualBoardsHome.tsx.

**Accept when**

- All visible tools fit at 768 px height
- Every current tool is still reachable
- Board title is never cut without a tooltip

<a id="ux-012"></a>

## UX-012 Contacts and Team are hidden under More

- **Module and page:** Navigation. Project header
- **Severity and priority:** Medium, P2
- **Classification:** Optional enhancement
- **State:** Proposed

**Today.** Seven Project tabs are shown and Contacts and Team sit under More. On a phone the tabs wrap to three rows.

**Problem.** “Who is on this Project?” and “what is the consultant’s number?” are daily questions.

**Evidence.** [probe-1/05-project-more-menu.png](../19-LIVE-SCREENSHOTS/probe-1/05-project-more-menu.png), [responsive-390/03-work-space.png](../19-LIVE-SCREENSHOTS/responsive-390/03-work-space.png). Source: NonHomeShell.tsx / Project tabs.

**Similar products.** Autodesk Docs: Project templates bring folders and permissions. Columns can be chosen and reset. ([source](https://www.autodesk.com/learn/ondemand/module/set-folder-structures-and-permissions-in-autodesk-docs))

### Option A

Drop the word “Project” from Tasks, Schedule, Meetings and Library inside a Project, which frees room for Contacts and Team.

- Benefit: Shorter labels, two more destinations visible.
- Trade-off: Changes approved tab wording.
- Effort: Small
- Specification: Needs approval of wording.

### Option B (recommended)

On narrow screens keep one row that shows the first tabs and moves the rest under More.

- Benefit: No three-row tab block on phones.
- Trade-off: Fewer tabs visible on phones.
- Effort: Small
- Specification: Compatible with the adaptive rules.

**Recommended: Option B.** It fixes the phone problem and changes no approved wording. A can be added later.

**Impact.** Usability: Medium. Consistency: Medium. Productivity: Medium. Accessibility: Fewer rows to pass. Technical: Uses antd Tabs overflow. Data: None. Security: None. Compatibility: No breaking change.

**Build.** Project tab bar, tokens.css.

**Accept when**

- One tab row at 390 px
- Work Space stays first

<a id="ux-013"></a>

## UX-013 Header, menus and labels were cut off

- **Module and page:** Shell. Every page with a header
- **Severity and priority:** High, P0
- **Classification:** Safe consistency correction
- **State:** Implemented

**Today.** Before: a long Organisation name pushed Home out of the header, the Task menu showed “…”, and Work Space column labels were covered by resize controls.

**Problem.** Basic controls could not be read or reached.

**Evidence.** [tasks/06-task-context-menu.png](../19-LIVE-SCREENSHOTS/tasks/06-task-context-menu.png), [project/01-work-space.png](../19-LIVE-SCREENSHOTS/project/01-work-space.png). Source: tokens.css, WorkSpaceView.tsx, Overlays.tsx.

**Similar products.** Not needed for this fix.

### Option A (recommended)

Shrink the name with an ellipsis, let menu labels take their full width, and show column controls on hover or focus.

- Benefit: All labels readable.
- Trade-off: None found.
- Effort: Done
- Specification: Compatible.

**Recommended: Option A.** Defect.

**Impact.** Usability: High. Consistency: High. Productivity: Medium. Accessibility: Labels readable. Technical: Shared CSS only. Data: None. Security: None. Compatibility: No breaking change.

**Build.** tokens.css, WorkSpaceView.tsx.

**Accept when**

- No “…” in menus
- Home visible with a 60-character Organisation name

<a id="ux-014"></a>

## UX-014 The AI button covered Create Task and Send

- **Module and page:** Shell. Tasks, Chat, side panels
- **Severity and priority:** High, P0
- **Classification:** Safe consistency correction
- **State:** Implemented

**Today.** Before: the floating AI button sat on top of Create Task and the Chat Send button.

**Problem.** A click meant for Create opened AI.

**Evidence.** [tasks/03-new-task-panel.png](../19-LIVE-SCREENSHOTS/tasks/03-new-task-panel.png), [chat/02-chat-conversation.png](../19-LIVE-SCREENSHOTS/chat/02-chat-conversation.png). Source: tokens.css.

**Similar products.** Not needed for this fix.

### Option A (recommended)

Reserve space for the button in panels, the composer and page ends.

- Benefit: No action is covered.
- Trade-off: It can still sit over a row’s ⋯ until the list is scrolled.
- Effort: Done
- Specification: Compatible.

**Recommended: Option A.** Defect.

**Impact.** Usability: High. Consistency: High. Productivity: Medium. Accessibility: Targets not covered (WCAG 2.5.8). Technical: Shared CSS only. Data: None. Security: None. Compatibility: No breaking change.

**Build.** tokens.css.

**Accept when**

- Create, Send and the last row are clear of the button at 1280 px and 390 px

<a id="ux-015"></a>

## UX-015 Menus opened, closed and aligned in different ways

- **Module and page:** Shell. Everywhere
- **Severity and priority:** Medium, P1
- **Classification:** Safe consistency correction
- **State:** Implemented

**Today.** Before: Library, Documents and Notes menus did not close on Escape or an outside click, and opened on the wrong side.

**Problem.** The same gesture had different results.

**Evidence.** [library/03-library-add-menu.png](../19-LIVE-SCREENSHOTS/library/03-library-add-menu.png), [library/02-library-view-menu.png](../19-LIVE-SCREENSHOTS/library/02-library-view-menu.png). Source: Overlays.tsx, useTemporaryOverlay.ts.

**Similar products.** Not needed for this fix.

### Option A (recommended)

One shared menu for Add and one shared dismissal hook for the rest.

- Benefit: Same behaviour everywhere.
- Trade-off: None found.
- Effort: Done
- Specification: Required by the repository menu rules.

**Recommended: Option A.** Rule already exists.

**Impact.** Usability: Medium. Consistency: High. Productivity: Small. Accessibility: Escape returns focus. Technical: Less code. Data: None. Security: None. Compatibility: No breaking change.

**Build.** Overlays.tsx, LibraryView.tsx, ProjectDocumentsBrowserView.tsx, ProjectOverviewView.tsx.

**Accept when**

- Escape and outside click close every menu

<a id="ux-016"></a>

## UX-016 Small coloured text was below the contrast minimum

- **Module and page:** Shell. Tags, tabs, header
- **Severity and priority:** High, P1
- **Classification:** Safe consistency correction
- **State:** Implemented

**Today.** Before: status tags, selected tabs and the current page name used the accent shade for text (ratios 2.7 to 3.4).

**Problem.** Status and location are hard to read in a bright studio.

**Evidence.** [project/01-work-space.png](../19-LIVE-SCREENSHOTS/project/01-work-space.png), [tasks/02-tasks-list.png](../19-LIVE-SCREENSHOTS/tasks/02-tasks-list.png). Source: colorFoundation.ts already defines a text shade for each colour.

**Similar products.** Not needed for this fix.

### Option A (recommended)

Use the approved text shade of the same colour.

- Benefit: Meets 4.5:1 with the approved palette.
- Trade-off: Slightly darker labels.
- Effort: Done
- Specification: Uses only Color Foundation values.

**Recommended: Option A.** The palette already had the right value.

**Impact.** Usability: Medium. Consistency: High. Productivity: None. Accessibility: Meets WCAG 1.4.3. Technical: Three shared places. Data: None. Security: None. Compatibility: No breaking change.

**Build.** DesignSystemPrimitives.tsx, DesignSystemProvider.tsx, tokens.css.

**Accept when**

- Contrast probe reports no tag, tab, navigation or red label text under 4.5:1 in Light, and no tag, tab or navigation text under 4.5:1 in Dark

<a id="ux-017"></a>

## UX-017 White text on accent fills is still below the minimum

- **Module and page:** Design system. Avatars, count badges, red buttons
- **Severity and priority:** Medium, P1
- **Classification:** Product-owner decision required
- **State:** Owner chose: A. Built and tested in Light.

**Today.** Before the change: Avatar initials are white on Violet (3.0:1). Count badges and solid red buttons are white on Red (3.9:1). The minimum is 4.5:1.

**Problem.** Initials and counts are 12 px and hard to read.

**Evidence.** [home/01-home-owner.png](../19-LIVE-SCREENSHOTS/home/01-home-owner.png), [people/01-people-members.png](../19-LIVE-SCREENSHOTS/people/01-people-members.png). Source: colorFoundation.ts, antdTokenBridge.ts.

**Similar products.** Not needed for this fix.

### Option A (recommended)

Use the darker approved shade behind white text: Violet and Red “functional”.

- Benefit: Meets the minimum using approved values.
- Trade-off: Avatars and red buttons look darker.
- Effort: Very small
- Specification: Changes the look of the approved Color Foundation.

### Option B

Keep the fills and use dark text on them.

- Benefit: Keeps the lighter look.
- Trade-off: Dark text on red looks unusual.
- Effort: Very small
- Specification: Changes the look as well.

**Recommended: Option A.** White on a deeper fill is the familiar pattern and uses the palette you approved.

**Impact.** Usability: Medium. Consistency: High. Productivity: None. Accessibility: Meets WCAG 1.4.3. Technical: Two tokens. Data: None. Security: None. Compatibility: No breaking change.

**Build.** antdTokenBridge.ts, DesignSystemProvider.tsx.

**Accept when**

- Ratios at or above 4.5:1 in Light and Dark

<a id="ux-018"></a>

## UX-018 Project rows say nothing about the Project

- **Module and page:** Projects. Projects list
- **Severity and priority:** Low, P3
- **Classification:** Product-owner decision required
- **State:** Owner chose: Changed by you: no Section button or field on the page. Add Section is in the page menu. Built and tested.

**Today.** Before the change: A row shows thumbnail, name and ⋯. The section input “New section…” is always visible with a disabled button.

**Problem.** With 30 Projects, similar names cannot be told apart.

**Evidence.** [projects/01-projects-active.png](../19-LIVE-SCREENSHOTS/projects/01-projects-active.png). Source: UX Spec §20B: name, thumbnail and ⋯ only.

**Similar products.** Autodesk Docs: Project templates bring folders and permissions. Columns can be chosen and reset. ([source](https://www.autodesk.com/learn/ondemand/module/set-folder-structures-and-permissions-in-autodesk-docs))

### Option A (recommended)

Keep the rows. Replace the permanent section input with an “Add section” button.

- Benefit: Quieter page. Locked row design kept.
- Trade-off: Similar names stay similar.
- Effort: Very small
- Specification: Compatible.

### Option B

As A, and add one muted line with the client or Project number.

- Benefit: Rows can be told apart.
- Trade-off: Slightly taller rows.
- Effort: Small
- Specification: Changes §20B.

**Recommended: Option A.** The list was locked as minimal on purpose. Try the small change first.

**Impact.** Usability: Medium. Consistency: Medium. Productivity: Small. Accessibility: Removes a disabled control. Technical: Very small. Data: None. Security: None. Compatibility: No breaking change.

**Build.** ProjectsBrowserView.tsx.

**Accept when**

- Section input appears only after Add section
- Escape cancels it

<a id="ux-019"></a>

## UX-019 Managing members is a separate mode with a red button on every row

- **Module and page:** People. People → Manage Members
- **Severity and priority:** Medium, P2
- **Classification:** Optional enhancement
- **State:** Proposed

**Today.** Manage Members swaps the directory for another table. Each row carries “Remove from Organisation”. The buttons are now outlined instead of solid red.

**Problem.** The strongest action on the page is the rarest one, repeated for everyone.

**Evidence.** [people/06-manage-members.png](../19-LIVE-SCREENSHOTS/people/06-manage-members.png). Source: PeopleWorkspace.tsx.

**Similar products.** Slack: User groups are managed apart from channels. ([source](https://slack.com/help/articles/212906697)) Google Contacts: Merge and fix finds duplicates. ([source](https://support.google.com/contacts/answer/7078226))

### Option A (recommended)

Move Remove into each row’s ⋯ menu, with the existing confirmation.

- Benefit: Calm table. Removal is still two clicks away.
- Trade-off: One more click.
- Effort: Small
- Specification: Compatible.

### Option B

Merge the two tables: role, seat and ⋯ appear in the directory for people who may manage members.

- Benefit: One place for people.
- Trade-off: Larger change to an approved page.
- Effort: Medium
- Specification: Needs approval.

**Recommended: Option A.** It removes the noise now and does not rule out B.

**Impact.** Usability: Medium. Consistency: High. Productivity: Small. Accessibility: Fewer tab stops. Technical: Reuses OverflowMenu. Data: None. Security: Same server checks. Compatibility: No breaking change.

**Build.** PeopleWorkspace.tsx.

**Accept when**

- No red button at rest
- Removal still names the person and the effect

<a id="ux-020"></a>

## UX-020 A deleted Task has no Undo message

- **Module and page:** Tasks. Task → Delete
- **Severity and priority:** Medium, P1
- **Classification:** Existing specification compliance fix
- **State:** Proposed

**Today.** Delete asks for confirmation and explains recovery well, then the row is gone. Recovery is under View → Trash.

**Problem.** People look for Undo right after a mistake.

**Evidence.** [20-TEST-EVIDENCE/journey-measurements-J12_J13_J14.json](../20-TEST-EVIDENCE/journey-measurements-J12_J13_J14.json). Source: Brief rule: reversible quick actions use Undo where reliable; UX Spec §20C.

**Similar products.** Dropbox: Deleted files can be restored for a set period, and versions are kept. ([source](https://help.dropbox.com/files-folders/restore-delete/recover-deleted-files-folders))

### Option A (recommended)

Show “Task deleted” with Undo, which calls the existing restore.

- Benefit: One click to recover.
- Trade-off: None found.
- Effort: Small
- Specification: Compatible.

**Recommended: Option A.** Restore already exists.

**Impact.** Usability: Medium. Consistency: High. Productivity: Medium. Accessibility: Announced as status. Technical: Reuses ToastUndoBanner. Data: Same record restored. Security: None. Compatibility: No breaking change.

**Build.** TasksWorkspace.tsx.

**Accept when**

- Undo restores the same Task with its comments

<a id="ux-021"></a>

## UX-021 Two “New” buttons and crowded filters

- **Module and page:** Schedule. Schedule toolbar
- **Severity and priority:** Medium, P2
- **Classification:** Safe consistency correction
- **State:** Proposed

**Today.** The toolbar has New and + New Event side by side, then five filters.

**Problem.** It is unclear which button to use.

**Evidence.** [schedule/01-schedule-week.png](../19-LIVE-SCREENSHOTS/schedule/01-schedule-week.png). Source: ScheduleWorkspace.tsx.

**Similar products.** Google Calendar: Click a time, type a title, Save. More options opens the full form. ([source](https://support.google.com/calendar/answer/72143))

### Option A (recommended)

One “New ▾” with Event, Meeting and Reminder. Put the filters behind one Filter button that shows how many are active.

- Benefit: One place to create. Calendar gains a row.
- Trade-off: Filters take one more click.
- Effort: Small
- Specification: Compatible with §25.

**Recommended: Option A.** It matches the + Add menu in Work Space and Library.

**Impact.** Usability: Medium. Consistency: High. Productivity: Small. Accessibility: Fewer tab stops. Technical: Reuses PopoverMenu. Data: None. Security: None. Compatibility: No breaking change.

**Build.** ScheduleWorkspace.tsx.

**Accept when**

- One create button
- Active filters are visible as a count

<a id="ux-022"></a>

## UX-022 Phone layouts work, but tables and menus feel like a small desktop

- **Module and page:** Mobile. Phone layouts
- **Severity and priority:** Medium, P2
- **Classification:** Optional enhancement
- **State:** Proposed

**Today.** In the Schedule week view on a phone, the Add button of the last day cannot be reached. Nothing overflows the page. Work Space headers are hard to read at 390 px, the menu button says “Menu”, and tabs take three rows.

**Problem.** On site, people need the drawing, the Task and the phone number quickly.

**Evidence.** [responsive-390/03-work-space.png](../19-LIVE-SCREENSHOTS/responsive-390/03-work-space.png), [responsive-390/05-tasks.png](../19-LIVE-SCREENSHOTS/responsive-390/05-tasks.png), [responsive-390/14-nav-drawer.png](../19-LIVE-SCREENSHOTS/responsive-390/14-nav-drawer.png). Source: AGENTS.md adaptive layout; no native apps are built.

**Similar products.** OneDrive: Icons show whether a file is online only, on this device or always kept. ([source](https://support.microsoft.com/en-us/office/save-disk-space-with-onedrive-files-on-demand-for-windows-0e6860d3-d9f3-4971-b321-7092438fb38e))

### Option A (recommended)

On phones show Name and Stage only in Work Space, with the rest in the row’s details. Use the menu icon.

- Benefit: Readable file list on site.
- Trade-off: Other columns take a tap.
- Effort: Small to medium
- Specification: Compatible.

**Recommended: Option A.** Name and Stage answer “is this the right drawing?”.

**Impact.** Usability: High. Consistency: Medium. Productivity: Medium. Accessibility: Larger targets. Technical: CSS and one component. Data: None. Security: None. Compatibility: No breaking change.

**Build.** WorkSpaceView.tsx, NonHomeShell.tsx.

**Accept when**

- No sideways scroll for Name and Stage at 390 px

<a id="ux-023"></a>

## UX-023 Notifications cannot be acted on in place

- **Module and page:** Notifications. Notification panel
- **Severity and priority:** Low, P3
- **Classification:** Deferred recommendation
- **State:** Proposed

**Today.** Clicking a notification opens its record. There is no way to put one off until later.

**Problem.** People leave items unread as a reminder, which makes the count meaningless.

**Evidence.** [home/03-notifications-panel.png](../19-LIVE-SCREENSHOTS/home/03-notifications-panel.png). Source: Notifications.tsx; UX Spec §40.

**Similar products.** Linear: Inbox with a snooze key. A snoozed item returns at the chosen time. ([source](https://linear.app/docs/inbox)) Asana: A follow-up Task can be made from a notification. ([source](https://help.asana.com/s/article/inbox))

### Option A (recommended)

Add “Remind me later” that creates a normal Reminder.

- Benefit: Uses an existing record type.
- Trade-off: One more action per row.
- Effort: Small to medium
- Specification: New behaviour, needs approval.

**Recommended: Option A.** Worth doing after the daily flows above.

**Impact.** Usability: Medium. Consistency: Neutral. Productivity: Medium. Accessibility: Row menu. Technical: Reuses Reminders. Data: None. Security: None. Compatibility: No breaking change.

**Build.** Notifications.tsx, reminders API.

**Accept when**

- The Reminder links to the record
- No message text is copied

<a id="ux-024"></a>

## UX-024 AI usage is not shown where people look for it

- **Module and page:** Billing. Organisation Settings → Subscription & Billing
- **Severity and priority:** Medium, P2
- **Classification:** Product-owner decision required
- **State:** Owner chose: Changed by you to B. Real use and the renewal date are built and tested. You chose to decide the allowance later. The unit and what happens at the limit are still open.

**Today.** Before the change: The billing tab shows the subscription and seats. It says nothing about AI allowance or usage.

**Problem.** An Owner cannot tell what AI will cost or when it will stop.

**Evidence.** [settings/03-org-settings-subscription-billing.png](../19-LIVE-SCREENSHOTS/settings/03-org-settings-subscription-billing.png). Source: CHG-05 AI credits; usage is not metered yet.

**Similar products.** Stripe customer portal: Invoices, card and plan are handled on one hosted page. ([source](https://docs.stripe.com/customer-management)) Linear: AI usage is listed under Billing. ([source](https://linear.app/docs/ai-credits))

### Option A (recommended)

Say plainly what is true today: whether AI is included and that usage is not yet limited.

- Benefit: Honest and immediate.
- Trade-off: No numbers.
- Effort: Very small
- Specification: Compatible.

### Option B

Show allowance, use this month and renewal date once metering exists.

- Benefit: Owners can plan.
- Trade-off: Needs metering and a commercial policy.
- Effort: Medium to large
- Specification: Needs a credit policy decision.

**Recommended: Option A.** B needs a policy first. A avoids a promise the product cannot keep.

**Impact.** Usability: Medium. Consistency: Neutral. Productivity: Small. Accessibility: None. Technical: Very small. Data: None. Security: None. Compatibility: No breaking change.

**Build.** MvpSettingsAndExportPanels.tsx.

**Accept when**

- No number is shown that is not measured

<a id="ux-025"></a>

## UX-025 Answers do not say that they match words, not questions

- **Module and page:** Search & AI. Home conversation
- **Severity and priority:** Medium, P1
- **Classification:** Safe consistency correction
- **State:** Proposed

**Today.** “What is due today?” returns nothing useful. A new result is added below the old one, so it can be off screen.

**Problem.** The field invites a question that the service cannot answer.

**Evidence.** [probe-1/10-search-What-is-due-today-.png](../19-LIVE-SCREENSHOTS/probe-1/10-search-What-is-due-today-.png). Source: AGENTS.md: advertise only lookups the service can answer.

**Similar products.** Notion: Best matches first, with filters. AI answers show their sources. ([source](https://www.notion.com/help/search))

### Option A (recommended)

When nothing matches, say “Search matches words in names and notes” and offer direct links such as Tasks due today. Scroll the newest result into view.

- Benefit: The person learns how it works and still gets there.
- Trade-off: None found.
- Effort: Small
- Specification: Compatible.

**Recommended: Option A.** It sets the right expectation at the moment it matters.

**Impact.** Usability: High. Consistency: Medium. Productivity: Medium. Accessibility: New result announced. Technical: Small. Data: None. Security: None. Compatibility: No breaking change.

**Build.** WorkspaceConversation.tsx, App.tsx.

**Accept when**

- The empty answer names one next step
- The newest result is in view

<a id="ux-026"></a>

## UX-026 Delete, Remove, Archive, Trash and Close need one meaning each

- **Module and page:** Terminology. Everywhere
- **Severity and priority:** Medium, P2
- **Classification:** Safe consistency correction
- **State:** Proposed

**Today.** The verbs are mostly careful, but “Trash / Recently deleted” and “Done / Complete” are used for the same thing.

**Problem.** People hesitate at destructive words they cannot tell apart.

**Evidence.** [11-TERMINOLOGY-AUDIT/PRODUCT-TERMINOLOGY-REGISTER.csv](../11-TERMINOLOGY-AUDIT/PRODUCT-TERMINOLOGY-REGISTER.csv). Source: UX Spec §20C.

**Similar products.** Dropbox: Deleted files can be restored for a set period, and versions are kept. ([source](https://help.dropbox.com/files-folders/restore-delete/recover-deleted-files-folders)) Apple Notes: Pinned notes, Smart Folders and Recently Deleted. ([source](https://support.apple.com/en-ge/118442))

### Option A (recommended)

Adopt the terminology register: one word per meaning. Use Complete for Tasks and Trash for recovery everywhere.

- Benefit: Predictable words.
- Trade-off: §20C uses both names for recovery, so one must be chosen.
- Effort: Small
- Specification: Wording only.

**Recommended: Option A.** Low cost and it applies everywhere.

**Impact.** Usability: Medium. Consistency: High. Productivity: Small. Accessibility: Clear names. Technical: Text and tests. Data: None. Security: None. Compatibility: No breaking change.

**Build.** Labels across packages/ui.

**Accept when**

- The register has no duplicate meaning

<a id="ux-027"></a>

## UX-027 Contacts hide the phone number and use placeholders as labels

- **Module and page:** Contacts. Contacts list and form
- **Severity and priority:** Medium, P2
- **Classification:** Safe consistency correction
- **State:** Proposed

**Today.** The list shows names and companies without a phone number or email. Contact and Event forms name fields only by placeholder text, which disappears on typing.

**Problem.** Finding a number takes an extra click. A half-filled form cannot be checked.

**Evidence.** [contacts/01-contacts-people.png](../19-LIVE-SCREENSHOTS/contacts/01-contacts-people.png), [contacts/04-add-person-contact.png](../19-LIVE-SCREENSHOTS/contacts/04-add-person-contact.png). Source: ContactsWorkspace.tsx, ScheduleWorkspace.tsx.

**Similar products.** Google Contacts: Merge and fix finds duplicates. ([source](https://support.google.com/contacts/answer/7078226))

### Option A (recommended)

Use the shared Field label, as New Meeting now does. Show phone and email in the list when they exist.

- Benefit: Readable forms. Numbers in one look.
- Trade-off: Denser rows.
- Effort: Small
- Specification: Compatible.

**Recommended: Option A.** The shared part already exists.

**Impact.** Usability: Medium. Consistency: High. Productivity: Medium. Accessibility: Meets WCAG 3.3.2. Technical: Reuses Field. Data: None. Security: None. Compatibility: No breaking change.

**Build.** ContactsWorkspace.tsx, ScheduleWorkspace.tsx.

**Accept when**

- Every field has a visible label

<a id="ux-028"></a>

## UX-028 Rows and trees need clearer structure for screen readers

- **Module and page:** Accessibility. Sidebar, lists
- **Severity and priority:** Medium, P2
- **Classification:** Safe consistency correction
- **State:** Proposed

**Today.** The sidebar uses a tree role without tree items. Chat and list rows take their name from all their text. Text tabs are 22 px high, under the 24 px target size.

**Problem.** Screen reader users hear long, unstructured names and cannot move by level.

**Evidence.** [12-ACCESSIBILITY/ACCESSIBILITY-REVIEW.md](../12-ACCESSIBILITY/ACCESSIBILITY-REVIEW.md). Source: StructureAndForms.tsx HierarchyTree, ChatWorkspace.tsx.

**Similar products.** Not needed for this fix.

### Option A (recommended)

Use tree items with level and expanded state, give rows a short name, and raise tab height to 24 px or more.

- Benefit: Predictable reading and movement.
- Trade-off: Tabs grow by a few pixels.
- Effort: Small to medium
- Specification: Required by the WCAG 2.2 AA rule.

**Recommended: Option A.** The rule is already locked.

**Impact.** Usability: Medium. Consistency: Medium. Productivity: Small. Accessibility: WCAG 1.3.1, 2.5.8, 4.1.2. Technical: Shared components. Data: None. Security: None. Compatibility: No breaking change.

**Build.** StructureAndForms.tsx, Tabs, ChatWorkspace.tsx.

**Accept when**

- Arrow keys move in the tree
- No target under 24 px without spacing

<a id="ux-029"></a>

## UX-029 Opening a file in the browser ends in a message

- **Module and page:** Recovery. Browser → file double-click
- **Severity and priority:** Medium, P2
- **Classification:** Optional enhancement
- **State:** Proposed

**Today.** In a browser, double-clicking a drawing says the desktop app is needed.

**Problem.** True for a local folder, but the message gives no next step.

**Evidence.** [probe-1/07-file-double-click.png](../19-LIVE-SCREENSHOTS/probe-1/07-file-double-click.png). Source: WorkSpaceView.tsx.

**Similar products.** OneDrive: Icons show whether a file is online only, on this device or always kept. ([source](https://support.microsoft.com/en-us/office/save-disk-space-with-onedrive-files-on-demand-for-windows-0e6860d3-d9f3-4971-b321-7092438fb38e))

### Option A (recommended)

Say where the file is and offer “Open in the desktop app” and “Copy path”.

- Benefit: A useful end to the action.
- Trade-off: Needs the app link to be registered.
- Effort: Small to medium
- Specification: Compatible. Opening rules unchanged.

**Recommended: Option A.** It turns a dead end into a next step.

**Impact.** Usability: Medium. Consistency: Medium. Productivity: Medium. Accessibility: Focusable actions. Technical: Uses existing desktop link. Data: None. Security: Path shown only to people with access. Compatibility: No breaking change.

**Build.** WorkSpaceView.tsx.

**Accept when**

- The message has at least one working action

<a id="ux-030"></a>

## UX-030 Finish the move to shared parts

- **Module and page:** Components. Task comments, details, search
- **Severity and priority:** Low, P3
- **Classification:** Safe consistency correction
- **State:** Proposed

**Today.** Task comments still show “Dec 22, 11:05 AM”. Some Board cards use emoji as icons, and a few ▾ characters stand in for icons.

**Problem.** Small differences make modules feel separate.

**Evidence.** [tasks/05-task-detail.png](../19-LIVE-SCREENSHOTS/tasks/05-task-detail.png), [boards/04-board-open.png](../19-LIVE-SCREENSHOTS/boards/04-board-open.png). Source: TaskDetailPanel.tsx, VisualBoardCardRenderer.tsx.

**Similar products.** Not needed for this fix.

### Option A (recommended)

Follow the standardisation plan: shared dates, icons, menu button and field.

- Benefit: One look.
- Trade-off: None found.
- Effort: Small
- Specification: Required by the design system.

**Recommended: Option A.** The shared parts exist.

**Impact.** Usability: Small. Consistency: High. Productivity: None. Accessibility: Icons hidden from screen readers. Technical: Less code. Data: None. Security: None. Compatibility: No breaking change.

**Build.** 08-COMPONENT-AUDIT/COMPONENT-STANDARDISATION-PLAN.md

**Accept when**

- No emoji or ▾ characters used as icons
- All dates use dateTime.ts

<a id="ux-031"></a>

## UX-031 Provider sign up does not record acceptance of the terms

- **Module and page:** Identity. Sign up with a provider
- **Severity and priority:** Medium, P1
- **Classification:** Product-owner decision required
- **State:** Owner chose: B. Built and tested. The published Terms and Privacy Policy still have to be supplied.

**Today.** Email sign up and provider sign up handle consent differently (open conflict CONF-09).

**Problem.** Some accounts may have no record of accepting the terms.

**Evidence.** [auth/02-sign-up.png](../19-LIVE-SCREENSHOTS/auth/02-sign-up.png). Source: docs/cwos-product-inventory/35-SPECIFICATION-CONFLICTS.md CONF-09.

**Similar products.** Not needed for this fix.

### Option A

Show the same terms line next to the provider button and record acceptance when it is pressed.

- Benefit: No extra step.
- Trade-off: Relies on the line being read.
- Effort: Small
- Specification: Needs a legal view.

### Option B (recommended)

Ask once after the first provider sign in.

- Benefit: Clear record.
- Trade-off: One extra step.
- Effort: Small
- Specification: Needs a legal view.

**Recommended: Option B.** It gives the clearest record. Please confirm with your legal adviser.

**Impact.** Usability: Small. Consistency: High. Productivity: None. Accessibility: Labelled checkbox. Technical: Small. Data: Consent stored. Security: None. Compatibility: No breaking change.

**Build.** PreHomeFlow.tsx, identity module.

**Accept when**

- Every new account has a consent time and version

<a id="ux-032"></a>

## UX-032 Overview asks for owner-only data for every member

- **Module and page:** Overview. Project Overview for members
- **Severity and priority:** Low, P3
- **Classification:** Safe consistency correction
- **State:** Proposed

**Today.** Opening Overview as a member requests the Organisation’s storage connections and is refused (403).

**Problem.** Nothing is shown wrongly, but each visit logs a refused request.

**Evidence.** [20-TEST-EVIDENCE/FINAL-VERIFICATION-RESULTS.md](../20-TEST-EVIDENCE/FINAL-VERIFICATION-RESULTS.md). Source: GET /v1/sources/connections?scope=organisation.

**Similar products.** Not needed for this fix.

### Option A (recommended)

Ask only when the person may manage connections.

- Benefit: Cleaner logs, one fewer request.
- Trade-off: None found.
- Effort: Very small
- Specification: Compatible.

**Recommended: Option A.** Simple guard.

**Impact.** Usability: None. Consistency: Small. Productivity: None. Accessibility: None. Technical: Very small. Data: None. Security: Server refusal stays. Compatibility: No breaking change.

**Build.** App.tsx.

**Accept when**

- No 403 when a member opens Overview

<a id="ux-033"></a>

## UX-033 Five finished parts are not reachable from any page

- **Module and page:** Tasks. Task details and four other places
- **Severity and priority:** High, P1
- **Classification:** Product-owner decision required
- **State:** Owner chose: B for the Task parts and the unused copies: approved, not built yet. Control Center: you want it reachable for the founder only. Waiting for how the founder account is recognised.

**Today.** Task reassignment requests, the Task-to-Board reference panel, the AI & Search window, the flexible file table and the Control Center exist with passing tests. No page opens them.

**Problem.** Reports and tests suggest these features are available, but nobody can use them. A lead cannot ask a colleague to hand over a Task.

**Evidence.** [08-COMPONENT-AUDIT/COMPLETE-COMPONENT-REGISTER.csv](../08-COMPONENT-AUDIT/COMPLETE-COMPONENT-REGISTER.csv), [tasks/05-task-detail.png](../19-LIVE-SCREENSHOTS/tasks/05-task-detail.png). Source: TaskReassignmentAndBoardControls.tsx, AiSearchWindow.tsx, FlexibleWorkspaceTable.tsx, ControlCenterWorkspace.tsx: found only in their own file, the export list and tests.

**Similar products.** Not needed for this fix.

### Option A

Decide each one: connect it, or remove it and its tests.

- Benefit: Tests and reports describe the real product.
- Trade-off: Removing finished work needs your approval.
- Effort: Small per part
- Specification: No conflict until a choice is made.

### Option B (recommended)

Connect the two Task parts to Task details now. Remove the unused AI window and table. Leave the Control Center until its services exist.

- Benefit: Adds a useful Task feature and removes duplicates.
- Trade-off: Reassignment needs a full check of its server side first.
- Effort: Medium
- Specification: Task reassignment has its own approved workflow document in the repository.

**Recommended: Option B.** The Task parts solve a daily need. The other two duplicate parts that are already in use.

**Impact.** Usability: High. Consistency: High. Productivity: Medium. Accessibility: Needs a keyboard check when connected. Technical: Less unused code. Data: None. Security: None. Compatibility: No breaking change.

**Build.** TaskDetailPanel.tsx, TasksDestination.tsx.

**Accept when**

- Each exported screen component is used by a page or removed
- A Member can request a reassignment and a lead can accept it

<a id="ux-034"></a>

## UX-034 On a newly signed-in Windows device no Project opened its files

- **Module and page:** Work Space. Windows app → any Project → Work Space
- **Severity and priority:** Critical, P0
- **Classification:** Existing specification compliance fix
- **State:** Implemented

**Today.** Before: after the first sign-in on a Windows device, Work Space showed “Error invoking remote method…” and “Work Space starts empty” for every Project, until somebody’s access in the Organisation changed.

**Problem.** The main page of the product did not work on a new computer, the text was unreadable, and a failed load looked like an empty Project.

**Evidence.** [desktop-windows/04-work-space.png](../19-LIVE-SCREENSHOTS/desktop-windows/04-work-space.png), [after-desktop-windows/05-work-space.png](../19-LIVE-SCREENSHOTS/after-desktop-windows/05-work-space.png). Source: sync.module.ts (pullDeltas) sent Projects without the reader’s access level. sqlite-store.ts then refused, correctly, because it had no record of access..

**Similar products.** Not needed for this fix.

### Option A (recommended)

Send each person’s current access with every Project in the change feed. Show only the reason in an error. Never show the empty state after a failed load.

- Benefit: Work Space opens on a new device and for Projects that colleagues create later.
- Trade-off: None found.
- Effort: Done
- Specification: Restores the specified behaviour. The server still decides access. Nobody gains access.

**Recommended: Option A.** It fixes the cause on the server and keeps the refusal rule on the device.

**Impact.** Usability: High. Consistency: Medium. Productivity: High. Accessibility: Readable error text. Technical: One server read path, preload error text, one view condition. Data: None. Security: Access is still resolved by the server for each reader. A member without access still gets none (tested).. Compatibility: No breaking change.

**Build.** sync.module.ts, preload/index.ts, WorkSpaceView.tsx, studio-populate-seed.ts.

**Accept when**

- A new device reads the access the person holds after its first sync
- A Project created later by a colleague opens after the next sync
- A member without access still gets none
