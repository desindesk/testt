# Layout options

22 December 2026. Advice only. Nothing in the application was changed.

## One page order

Title and one main button. Then tabs. Then one toolbar row: search, View, Filter, chips. Then the content. Nothing else above the content.

## Card or no card?

A card is right for a thing that can be opened, moved or compared: a Board, a Dashboard panel, a template. A group of settings or a list needs only a title and space.

## Page by page

| Page | Seen from top to bottom | Better |
|---|---|---|
| Sign in | One card: email, password, Google and Microsoft buttons. | Nothing needed now. |
| Sign up and terms | Same card, more fields. | Nothing needed now. |
| Password recovery | One field and one button. | Nothing needed now. |
| Storage onboarding | A second page outside Organisation Settings. | One list, one page. |
| Home | Greeting, one field, module tiles, much free space. | Honest hint text when AI is off. |
| Top bar | Name, four items, bell, person. | People and Contacts under More. |
| My Work sidebar | Six items, then Pin. | Easier collapse control with a key. |
| Profile menu | Name, links, theme, sign out. | Nothing. |
| Offline and sync signs | A small sign in the header and a line below editors. | Show the notice once. |
| Projects | Title, tabs, sections with rows. 61 controls. | AI button must not cover row actions. |
| New Project | Dialog 480 px: name, section, storage. | Choose the location inside it. |
| Project Dashboard | Cards that can be arranged. Tabs disappear. | Do not hide the tabs. |
| Project header and tabs | Name, Dashboard button, six tabs, More. | Three default tabs, the rest under More, Add to tabs. |
| Overview | About, Notes and Documents as sections, each with View all. | Keep at top for brief and tender papers. Links in About. |
| Project Team | Linked Teams and people with access. | Nothing beyond the tab change. |
| Project Contacts | A list of linked contacts. | Show phone and email. |
| Project lifecycle | Filters beside Active. | Empty states with an action. |
| Connections (Organisation Settings) | List with state. | Remove the second page. |
| Work Space | Tabs, toolbar, folders as tables. 161 controls for 13 files. | One header, chips, selection bar, arrow keys. |
| File Details | Box of 432 px far from the row. | Escape, focus, arrow keys. |
| Move, Copy, Rename | Dialog with a select and a tick box. | Folder tree and plain words. |
| Hide, Remove, Delete from Storage | Hide acts at once. Delete asks and names the file. | Message and Undo after Hide. |
| Opening files | Double-click or menu. | In a browser, give a next step. |
| Project Notes | List with categories inside Overview. | Keep at top, New Note on the page. |
| Note editor | Title, toolbar, text, attachments, permanent notice. | Remove the permanent notice. |
| Project Documents | Browser inside Overview. | Keep at top for tender papers. |
| Organisation Library | Second-level heading, toolbar, folders. | Same View panel and title as elsewhere. |
| Project Library | As the Organisation Library. | Nothing separate. |
| Tasks | Title, View, New Task, groups with repeated headers. | Circle, Undo, one header, selection. |
| New Task | Side panel 762 px high. | Four fields first, buttons always visible. |
| Task details | Side panel with fields, comments and files. | Escape closes. Ask to reassign. |
| Schedule | Title, tabs, five filters, two buttons, grid. | One New, one Filter, blocks by length. |
| New Event | Box 330 px, placeholders as labels. | Labels, Escape, side panel. |
| Event details | Popover without Edit. | Edit. |
| Reminders | Tab in Schedule with an inline form. | No red button on each row. |
| Meetings | Title, New Meeting, list. | New Meeting in the side panel. |
| Meeting page | Title, facts, tabs. | Notes editor and Make Task. |
| Boards | Cards with three buttons each. | Pictures, one click to open, ⋯. |
| Board editor | Rail of about 20 tools, canvas. | Six tools and More. |
| Templates and Add record | Dialog 480 px with one card per row. | Cards as buttons, tick several. |
| Pin | List in the sidebar. | Nothing. |
| People | Title, tabs, list. Manage Members opens a second list. | Remove and Promote in ⋯. |
| Member details | Side panel. | Same panel shell as Tasks. |
| Invitations and Former Members | Tabs in Manage Members. | Quieter Cancel. |
| Contacts | Search and about 90 rows, 6,564 px high. | Phone and email in the list, letters to jump to. |
| Chat | List, conversation. | Same title size as other pages. |
| Search results | Fifteen equal cards. | Groups, icons, direct open. |
| AI companion | Panel from the floating button. | No covered row actions. |
| Profile and Security | Tabs and a list of sessions with codes. | Named sessions, Sign out. |
| Preferences | 3,101 px in one column. | Notifications no longer below shortcuts. |
| Organisation Settings | Side list and forms. | No numbers in headings. |
| Subscription & Billing | Five numbered sections and dead buttons. | Hide forms that do not save. |
| Notifications | Popover with All and Unread. | Remind me later. |
| Trash and recovery | Under View in Tasks, filter in Projects. | One word: Trash. |
| Help & Guides | 98 topics, 14 screens. | Categories and Start here. |
| Loading, empty and error states | Lists say loading, offline or failed. | Actions in empty states. |
| Phone and small screens | Same pages, narrower. | Name and Stage first, one tab row. |

## Layout suggestions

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
