# How things should behave

22 December 2026. Advice only. Nothing in the application was changed.

## The standard

| Act | Object | Desktop | Keyboard | Touch | You see | Cancel | Focus | Reference | Today | Suggestion |
|---|---|---|---|---|---|---|---|---|---|---|
| Single click | File row | Selects | Arrow keys select | Tap opens Details | Blue tint | Click empty space | Row | [Windows File Explorer: Details pane](https://support.microsoft.com/en-us/windows/experience/fileexplorer/file-explorer-in-windows) | Works, but the middle of a row opens a tag menu | [UX-110](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-110) |
| Single click | Task, Note, Meeting, Contact, Project | Opens | Enter | Tap opens | Page or panel | Back | First heading | [Linear: Create more](https://linear.app/docs/creating-issues) | Works | Keep |
| Double click | File | Opens in its program | Enter | Open in the menu | “Opening…” | None | Stays on the row | [Windows Search: Previews and file location](https://support.microsoft.com/en-us/windows/experience/do-more-with-windows-search) | Works in the desktop app | [UX-111](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-111) |
| Right click | Any object | Menu of the object | Menu key, Shift+F10 | Long press | Menu at the pointer | Escape | First entry | [Windows Search: Previews and file location](https://support.microsoft.com/en-us/windows/experience/do-more-with-windows-search) | Works | Keep |
| Hover | Rows, icons | Light tint, tooltip | Focus shows the same | None. Nothing may depend on hover | Tint | Leave | No change | [Nielsen Norman Group: Icon usability](https://www.nngroup.com/articles/icon-usability/) | Works | Keep |
| Drag and drop | Files, cards, tabs, Events | Move | Menu command does the same | Long press, then drag | Drop place is marked | Escape | Moved item | [Jira: Space navigation](https://support.atlassian.com/jira-software-cloud/docs/manage-and-customize-the-project-navigation/) | Works. An Event cannot be moved by keyboard | [UX-124](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-124) |
| Select several | Files, Tasks | Ctrl+click adds | Ctrl+Space | Long press, then tap | Count in a bar | Escape clears | Last row | [Asana: Bulk actions in lists](https://help.asana.com/s/article/save-time-in-asana?language=en_US) | Files only, without a count | [UX-108](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-108) |
| Select a range | Files, Tasks | Shift+click | Shift+arrow | None | Count in a bar | Escape clears | Last row | [Asana: Bulk actions in lists](https://help.asana.com/s/article/save-time-in-asana?language=en_US) | Files only | [UX-108](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-108) |
| Enter | Row, form | Opens or saves | Same | Same | Result | Escape | Opened object | [macOS Spotlight: Keyboard shortcuts](https://support.apple.com/guide/mac-help/spotlight-keyboard-shortcuts-mh26783/mac) | Works | Keep |
| Escape | Any layer | Closes the top layer | Same | Swipe down or × | Layer closes | Asks when text is unsaved | Back to the trigger | [W3C: Authoring Practices 1.2](https://www.w3.org/TR/2021/NOTE-wai-aria-practices-1.2-20211129/) | Three layers ignore it | [UX-145](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-145) |
| Tab | Page | Next area | One stop for each list | None | Focus ring | Shift+Tab | Visible | [W3C: Authoring Practices 1.2](https://www.w3.org/TR/2021/NOTE-wai-aria-practices-1.2-20211129/) | Every control of every row is a stop | [UX-110](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-110) |
| Arrow keys | Lists, trees, menus, tabs | Move | Same | Scroll | Selected row moves | None | Selected row | [W3C: Authoring Practices 1.2](https://www.w3.org/TR/2021/NOTE-wai-aria-practices-1.2-20211129/) | Menus work, lists do not | [UX-110](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-110) |
| Space | File | Shows Details | Space | Tap | Popover | Space or Escape | Popover | [macOS Finder: Quick Look](https://support.apple.com/guide/mac-help/preview-a-file-mh14119/mac) | Does nothing | [UX-107](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-107) |
| Delete key | Selected object | Native record: Trash with Undo. File: Remove or Hide, never erase | Same | Menu | Message with Undo | Undo | Next row | [Linear: Delete and archive issues](https://linear.app/docs/delete-archive-issues) | Menu only | [UX-122](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-122) |
| Rename | File, folder, Board | F2 or menu | F2 | Menu | Field with the name marked | Escape | Field | [Windows File Explorer: Details pane](https://support.microsoft.com/en-us/windows/experience/fileexplorer/file-explorer-in-windows) | F2 opens a dialog | Keep |
| Copy, paste | Text, images, links | System keys | Ctrl+C, Ctrl+V | System menu | “Link copied” | None | No change | [Notion: Keyboard shortcuts](https://www.notion.com/help/keyboard-shortcuts) | Text works. Page links are missing | [UX-112](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-112) |
| Undo | Last reversible act | Undo in the message | Ctrl+Z | Undo in the message | Record returns | None | Returned record | [Linear: Delete and archive issues](https://linear.app/docs/delete-archive-issues) | Archive has it. Task and Hide do not | [UX-122](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-122) |
| Scroll | Page, list | Page scrolls, header stays | Page Up, Page Down | Swipe | None | None | No change | [Windows File Explorer: Details pane](https://support.microsoft.com/en-us/windows/experience/fileexplorer/file-explorer-in-windows) | Position is lost on return | [UX-117](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-117) |
| Resize | Columns, panels | Drag the edge | Menu: Wider, Narrower | None | Line | Escape | Handle | [Apple Calendar: Modify events](https://support.apple.com/guide/calendar/add-modify-or-delete-events-icalwr13-events/mac) | Columns work | Keep |
| Click outside | Menu, popover | Closes | Escape | Tap outside | Layer closes | Text is kept | Trigger | [Apple HIG: Popovers](https://developer.apple.com/design/human-interface-guidelines/popovers) | Works for menus | [UX-145](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-145) |
| Back | Page | Previous page in the same state | Alt+Left | System back | Same row | Forward | Last row | [Notion: Keyboard shortcuts](https://www.notion.com/help/keyboard-shortcuts) | Goes to the wrong page | [UX-112](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-112) |
| Long press | Row | None | None | Opens the menu | Menu | Tap outside | First entry | [Apple HIG: Popovers](https://developer.apple.com/design/human-interface-guidelines/popovers) | Not tested on a real phone | [UX-149](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-149) |

Files are real objects of the studio. One click selects them, and nothing erases them without a dialog. Tasks, Notes and Meetings are records of CWOS. One click opens them, and Trash keeps them.

## Which form for which job?

| Form | Right for | In CWOS | Not for |
|---|---|---|---|
| Inline | One value | Stage, Progress, name, Task done | Several fields that belong together |
| Popover | A short look, under about 300 px | File Details, Event details, notifications, profile | Typing long text |
| Dropdown | Choosing one action or value | + Add, New ▾, View | Forms |
| Context menu | Everything about one object | Files, Tasks, cards | The only way to do something |
| Side panel | A record beside its list | Task, Event, Meeting form, Reminder, Contact | Long writing |
| Dialog | A decision, or a name | Archive, Delete from Storage, New Board, Move to… | Things that can be undone |
| Folding section | Rarely needed detail | More fields, help topics | What most people need |
| Floating | Actions on a selection | Selection bar, AI button | Everything else |
| Page | Long work, or a list one returns to | Work Space, Meeting, Note, Board | Three fields |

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
