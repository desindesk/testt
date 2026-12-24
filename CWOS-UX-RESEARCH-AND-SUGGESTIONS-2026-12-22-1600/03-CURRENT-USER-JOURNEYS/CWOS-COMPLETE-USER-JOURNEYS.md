# User journeys, today and proposed

22 December 2026. Advice only. Nothing in the application was changed. Clicks marked “measured” were counted by a script in the running product. Page changes, dialogs and fields come from the listed steps. Every saving is an estimate.

<a id="j01"></a>
## J01 First-time studio owner onboarding

**Person:** Studio owner. **Goal:** Start working in a new studio. **Start:** No account.

**Today**

```mermaid
flowchart LR
  s0["Create account and accept terms"]
  s1["Create Organisation"]
  s2["Home with guide"]
  s0 --> s1 --> s2
```

| Clicks | How counted | Page changes | Dialogs | Fields | Decisions | Waiting |
|---|---|---|---|---|---|---|
| 5 | Measured with a script, to Home | 2 | 0 | 3 | Organisation name | Account creation |

- **Confusing:** Storage is asked for only later
- **Possible mistake:** Creating a second studio instead of joining one
- **Way back:** Leave the form
- **References:** [Nielsen Norman Group: Progressive disclosure](https://www.nngroup.com/articles/progressive-disclosure/), [Microsoft 365: Admin center overview](https://learn.microsoft.com/en-us/microsoft-365/admin/admin-overview/admin-center-overview?view=o365-worldwide)

**Proposed**, 5 steps instead of 3

```mermaid
flowchart LR
  s0["Create account and accept terms"]
  s1["Create Organisation"]
  s2["Guide leads to New Project"]
  s3["Choose storage in the dialog"]
  s4["Work Space opens"]
  s0 --> s1 --> s2 --> s3 --> s4
```

- **Saving (estimate):** One page change fewer up to the first Project
- **Other way:** Ask for storage during sign up
- **Price:** Storage at sign up is too early for people without a server
- **Approval:** Yes, through the linked recommendations
- **Recommendations:** [UX-101](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-101), [UX-102](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-102)

<a id="j02"></a>
## J02 New employee joining an Organisation

**Person:** New employee. **Goal:** Reach assigned work. **Start:** Has an invitation email.

**Today**

```mermaid
flowchart LR
  s0["Open invitation"]
  s1["Sign in"]
  s2["Accept"]
  s3["Accept terms"]
  s4["Home"]
  s5["My Work"]
  s6["Tasks"]
  s0 --> s1 --> s2 --> s3 --> s4 --> s5 --> s6
```

| Clicks | How counted | Page changes | Dialogs | Fields | Decisions | Waiting |
|---|---|---|---|---|---|---|
| not measured | Not measured | not measured | not measured | not measured | Which account to use | Email delivery |

- **Confusing:** Which Projects are mine?
- **Possible mistake:** Signing in with another email
- **Way back:** The page says which address was invited
- **References:** [Notion: Members and guests](https://www.notion.com/help/add-members-admins-guests-and-groups), [Microsoft To Do: My Day](https://support.microsoft.com/en-us/ToDo/my-day-and-suggestions)

**Proposed**, 6 steps instead of 7

```mermaid
flowchart LR
  s0["Open invitation"]
  s1["Sign in"]
  s2["Accept"]
  s3["Accept terms"]
  s4["Home with guide"]
  s5["Tasks"]
  s0 --> s1 --> s2 --> s3 --> s4 --> s5
```

- **Saving (estimate):** None claimed
- **Other way:** Open the shared Project directly
- **Price:** Skips the guide
- **Approval:** Yes, through the linked recommendations
- **Recommendations:** [UX-114](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-114), [UX-141](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-141)

<a id="j03"></a>
## J03 Returning employee beginning daily work

**Person:** Architect. **Goal:** See today’s work. **Start:** Signed in, on Home.

**Today**

```mermaid
flowchart LR
  s0["Home"]
  s1["My Work"]
  s2["Tasks"]
  s0 --> s1 --> s2
```

| Clicks | How counted | Page changes | Dialogs | Fields | Decisions | Waiting |
|---|---|---|---|---|---|---|
| 2 | Measured with a script, whole journey | 2 | 0 | 0 | None | None |

- **Confusing:** Low
- **Possible mistake:** None seen
- **Way back:** Not needed
- **References:** [Microsoft To Do: My Day](https://support.microsoft.com/en-us/ToDo/my-day-and-suggestions), [Notion: Keyboard shortcuts](https://www.notion.com/help/keyboard-shortcuts)

**Proposed**, 2 steps instead of 3

```mermaid
flowchart LR
  s0["Open the app"]
  s1["The last page opens through its address"]
  s0 --> s1
```

- **Saving (estimate):** 0 to 2 clicks fewer
- **Other way:** Open on Home as today
- **Price:** Home is calm but adds a step
- **Approval:** Yes, through the linked recommendations
- **Recommendations:** [UX-112](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-112), [UX-117](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-117)

<a id="j04"></a>
## J04 Connecting real storage

**Person:** Studio owner. **Goal:** Make the studio folder available. **Start:** On Home.

**Today**

```mermaid
flowchart LR
  s0["Organisation Settings"]
  s1["Connections"]
  s2["Add connection"]
  s3["Type of storage"]
  s4["Folder"]
  s5["Connect"]
  s0 --> s1 --> s2 --> s3 --> s4 --> s5
```

| Clicks | How counted | Page changes | Dialogs | Fields | Decisions | Waiting |
|---|---|---|---|---|---|---|
| not measured | Not measured | not measured | not measured | not measured | Type of storage | Checking the folder |

- **Confusing:** A second page says nothing is connected
- **Possible mistake:** Connecting the same folder twice
- **Way back:** Remove connection
- **References:** [Autodesk Docs: Folders and permissions](https://www.autodesk.com/learn/ondemand/module/set-folder-structures-and-permissions-in-autodesk-docs), [OneDrive: Files On-Demand](https://support.microsoft.com/en-us/office/save-disk-space-with-onedrive-files-on-demand-for-windows-0e6860d3-d9f3-4971-b321-7092438fb38e)

**Proposed**, 4 steps instead of 6

```mermaid
flowchart LR
  s0["New Project"]
  s1["Choose another folder…"]
  s2["Folder"]
  s3["Connected and used"]
  s0 --> s1 --> s2 --> s3
```

- **Saving (estimate):** One page change fewer
- **Other way:** Keep the settings page only
- **Price:** Two doors to one list need the same wording
- **Approval:** Yes, through the linked recommendations
- **Recommendations:** [UX-101](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-101), [UX-102](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-102)

<a id="j05"></a>
## J05 Creating a Project

**Person:** Project lead. **Goal:** New Project with its folder. **Start:** On Home.

**Today**

```mermaid
flowchart LR
  s0["+ New Project"]
  s1["Type name"]
  s2["Create stays off"]
  s3["Connect Storage"]
  s4["Settings page, name lost"]
  s0 --> s1 --> s2 --> s3 --> s4
```

| Clicks | How counted | Page changes | Dialogs | Fields | Decisions | Waiting |
|---|---|---|---|---|---|---|
| 3 | Measured with a script, until it stops at storage | 1 | 1 | 1 | Section, storage | None |

- **Confusing:** Storage is connected, but the dialog says it is not
- **Possible mistake:** Thinking the button is broken
- **Way back:** Start again
- **References:** [Autodesk Docs: Folders and permissions](https://www.autodesk.com/learn/ondemand/module/set-folder-structures-and-permissions-in-autodesk-docs), [Nielsen Norman Group: Modal and nonmodal dialogs](https://www.nngroup.com/articles/modal-nonmodal-dialog/)

**Proposed**, 5 steps instead of 5

```mermaid
flowchart LR
  s0["+ New Project"]
  s1["Type name"]
  s2["Choose location"]
  s3["Create"]
  s4["Work Space opens"]
  s0 --> s1 --> s2 --> s3 --> s4
```

- **Saving (estimate):** One page change and one repeated field fewer
- **Other way:** Create without storage
- **Price:** Breaks the storage-first rule
- **Approval:** Yes, through the linked recommendations
- **Recommendations:** [UX-101](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-101), [UX-102](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-102)

<a id="j06"></a>
## J06 Opening an existing Project

**Person:** Architect. **Goal:** Reach the Project files. **Start:** On Home.

**Today**

```mermaid
flowchart LR
  s0["Projects"]
  s1["Project name"]
  s2["Work Space"]
  s0 --> s1 --> s2
```

| Clicks | How counted | Page changes | Dialogs | Fields | Decisions | Waiting |
|---|---|---|---|---|---|---|
| 2 | Counted from the steps | 2 | 0 | 0 | Which Project | None |

- **Confusing:** The sidebar shows the same Project again
- **Possible mistake:** None seen
- **Way back:** Back
- **References:** [Linear: Peek](https://linear.app/docs/custom-views)

**Proposed**, 2 steps instead of 3

```mermaid
flowchart LR
  s0["Pin or Projects"]
  s1["Work Space"]
  s0 --> s1
```

- **Saving (estimate):** None claimed
- **Other way:** Recent Projects on Home
- **Price:** Home must stay without widgets
- **Approval:** Yes, through the linked recommendations
- **Recommendations:** [UX-114](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-114)

<a id="j07"></a>
## J07 Finding and opening a drawing

**Person:** Architect. **Goal:** Open drawing A-101. **Start:** Any page.

**Today**

```mermaid
flowchart LR
  s0["Ctrl+K"]
  s1["Type A-101"]
  s2["Enter"]
  s3["Open Project"]
  s4["Look for the row"]
  s5["Double-click"]
  s0 --> s1 --> s2 --> s3 --> s4 --> s5
```

| Clicks | How counted | Page changes | Dialogs | Fields | Decisions | Waiting |
|---|---|---|---|---|---|---|
| 1 | Measured with a script, to the Project, not the file; plus 2 keys | 2 | 0 | 1 | Which result | Search |

- **Confusing:** A file result says “Open Project”
- **Possible mistake:** Opening an old revision
- **Way back:** Browse by hand
- **References:** [macOS Spotlight: Keyboard shortcuts](https://support.apple.com/guide/mac-help/spotlight-keyboard-shortcuts-mh26783/mac), [Newforma Konekt: Aggregate search](https://konekt.help.newforma.com/general/aggregate-search-overview/), [Windows Search: Previews and file location](https://support.microsoft.com/en-us/windows/experience/do-more-with-windows-search)

**Proposed**, 3 steps instead of 6

```mermaid
flowchart LR
  s0["Ctrl+K"]
  s1["Type A-101"]
  s2["Enter opens the drawing"]
  s0 --> s1 --> s2
```

- **Saving (estimate):** One page change and one search by eye fewer
- **Other way:** Show in Project with the row marked
- **Price:** One more double-click
- **Approval:** Yes, through the linked recommendations
- **Recommendations:** [UX-104](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-104), [UX-135](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-135), [UX-111](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-111)

<a id="j08"></a>
## J08 Updating file metadata

**Person:** Project lead. **Goal:** Set Stage “Tender” on a file. **Start:** On Home.

**Today**

```mermaid
flowchart LR
  s0["Projects"]
  s1["Project"]
  s2["Click Stage"]
  s3["Choose"]
  s0 --> s1 --> s2 --> s3
```

| Clicks | How counted | Page changes | Dialogs | Fields | Decisions | Waiting |
|---|---|---|---|---|---|---|
| 3 | Measured with a script, to the open Stage list; choosing adds one | 2 | 0 | 0 | Stage | None |

- **Confusing:** Low for one file, slow for many
- **Possible mistake:** Wrong row
- **Way back:** Choose again
- **References:** [Google Drive: Details and activity](https://support.google.com/drive/answer/2409045?hl=en&co=GENIE.Platform%3DDesktop), [Asana: Bulk actions in lists](https://help.asana.com/s/article/save-time-in-asana?language=en_US)

**Proposed**, 3 steps instead of 4

```mermaid
flowchart LR
  s0["Select files"]
  s1["Set Stage"]
  s2["Choose"]
  s0 --> s1 --> s2
```

- **Saving (estimate):** 40 files: from about 80 clicks to 3
- **Other way:** Copy a Stage downwards
- **Price:** Unusual outside spreadsheets
- **Approval:** Yes, through the linked recommendations
- **Recommendations:** [UX-108](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-108), [UX-105](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-105)

<a id="j09"></a>
## J09 Organising real storage folders

**Person:** Project lead. **Goal:** Move a file to another folder. **Start:** In Work Space.

**Today**

```mermaid
flowchart LR
  s0["⋯"]
  s1["Move to…"]
  s2["A code is shown"]
  s3["Only the top folder can be chosen"]
  s0 --> s1 --> s2 --> s3
```

| Clicks | How counted | Page changes | Dialogs | Fields | Decisions | Waiting |
|---|---|---|---|---|---|---|
| 3 | Counted from the steps | 0 | 1 | 0 | Destination | File operation |

- **Confusing:** A code instead of a name
- **Possible mistake:** Moving to the wrong place
- **Way back:** Move back by hand
- **References:** [Windows File Explorer: Details pane](https://support.microsoft.com/en-us/windows/experience/fileexplorer/file-explorer-in-windows), [Synology Drive: Conflict rules](https://kb.synology.com/en-global/DSM/help/SynologyDriveClient/synologydriveclient?version=7)

**Proposed**, 4 steps instead of 4

```mermaid
flowchart LR
  s0["⋯"]
  s1["Move to…"]
  s2["Choose folder in the tree"]
  s3["Move to 04 Design Development"]
  s0 --> s1 --> s2 --> s3
```

- **Saving (estimate):** Makes the task possible
- **Other way:** Drag to a folder
- **Price:** Not for keyboard or touch
- **Approval:** Yes, through the linked recommendations
- **Recommendations:** [UX-103](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-103), [UX-109](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-109)

<a id="j10"></a>
## J10 Creating a Task

**Person:** Project lead. **Goal:** Write down ten actions. **Start:** On Tasks.

**Today**

```mermaid
flowchart LR
  s0["+ New Task"]
  s1["Title"]
  s2["Assignee"]
  s3["Due date"]
  s4["Create"]
  s0 --> s1 --> s2 --> s3 --> s4
```

| Clicks | How counted | Page changes | Dialogs | Fields | Decisions | Waiting |
|---|---|---|---|---|---|---|
| 5 | Counted from the steps | 0 | 0 | 1 | Person, date | None |

- **Confusing:** Create is at the bottom edge
- **Possible mistake:** Scrolling past Create
- **Way back:** Asks before discarding
- **References:** [Linear: Create more](https://linear.app/docs/creating-issues), [Todoist: Keyboard shortcuts](https://www.todoist.com/help/todoist/features/use-keyboard-shortcuts-in-todoist-Wyovn2)

**Proposed**, 4 steps instead of 5

```mermaid
flowchart LR
  s0["+ New Task"]
  s1["Title"]
  s2["Create and add another"]
  s3["Next title"]
  s0 --> s1 --> s2 --> s3
```

- **Saving (estimate):** About 2 clicks fewer for each further Task
- **Other way:** Typed dates
- **Price:** Dates can be misread
- **Approval:** Yes, through the linked recommendations
- **Recommendations:** [UX-120](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-120)

<a id="j11"></a>
## J11 Assigning a Task

**Person:** Project lead. **Goal:** Hand a Task to a colleague. **Start:** On Tasks.

**Today**

```mermaid
flowchart LR
  s0["Open Task"]
  s1["Assignee"]
  s2["Choose"]
  s0 --> s1 --> s2
```

| Clicks | How counted | Page changes | Dialogs | Fields | Decisions | Waiting |
|---|---|---|---|---|---|---|
| not measured | Not measured | not measured | not measured | not measured | Person | None |

- **Confusing:** A member cannot ask to hand it on
- **Possible mistake:** Wrong person
- **Way back:** Choose again
- **References:** [Linear: Create more](https://linear.app/docs/creating-issues), [Asana: Bulk actions in lists](https://help.asana.com/s/article/save-time-in-asana?language=en_US)

**Proposed**, 3 steps instead of 3

```mermaid
flowchart LR
  s0["Open Task"]
  s1["Assignee, or Ask to reassign"]
  s2["Choose"]
  s0 --> s1 --> s2
```

- **Saving (estimate):** None claimed
- **Other way:** Select several and assign once
- **Price:** Needs a clear Undo
- **Approval:** Yes, through the linked recommendations
- **Recommendations:** [UX-123](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-123), [UX-121](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-121)

<a id="j12"></a>
## J12 Completing a Task

**Person:** Everyone. **Goal:** Mark work as done. **Start:** On Tasks.

**Today**

```mermaid
flowchart LR
  s0["Status"]
  s1["Done"]
  s2["Row leaves the list"]
  s0 --> s1 --> s2
```

| Clicks | How counted | Page changes | Dialogs | Fields | Decisions | Waiting |
|---|---|---|---|---|---|---|
| 2 | Measured with a script, on the Tasks page | 0 | 0 | 0 | State | None |

- **Confusing:** Four states for a simple act
- **Possible mistake:** Choosing Cancelled
- **Way back:** View → Done
- **References:** [Todoist: Complete with Undo](https://www.todoist.com/help/todoist/features/complete-a-task-with-a-recurring-date-dmI6SVqdP), [Asana: Undo and restore](https://help.asana.com/s/article/recover-deleted-tasks-projects-and-more?language=en_US)

**Proposed**, 2 steps instead of 3

```mermaid
flowchart LR
  s0["Click the circle"]
  s1["Undo if needed"]
  s0 --> s1
```

- **Saving (estimate):** One click fewer
- **Other way:** Keep the menu and add Undo
- **Price:** Still two clicks
- **Approval:** Yes, through the linked recommendations
- **Recommendations:** [UX-119](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-119), [UX-122](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-122)

<a id="j13"></a>
## J13 Capturing a Note

**Person:** Architect. **Goal:** Save an idea for a Project. **Start:** On Home.

**Today**

```mermaid
flowchart LR
  s0["Projects"]
  s1["Project"]
  s2["Overview"]
  s3["New Note"]
  s4["Type"]
  s5["Saved by itself"]
  s0 --> s1 --> s2 --> s3 --> s4 --> s5
```

| Clicks | How counted | Page changes | Dialogs | Fields | Decisions | Waiting |
|---|---|---|---|---|---|---|
| 4 | Measured with a script, to the empty Note | 3 | 0 | 2 | Project | Autosave |

- **Confusing:** Notes sit inside Overview
- **Possible mistake:** Leaving too early
- **Way back:** Autosave
- **References:** [Apple Notes: Pin, folders, Recently Deleted](https://support.apple.com/en-ge/118442), [OneNote: Quick Notes](https://support.microsoft.com/en-au/office/create-quick-notes-0f126c7d-1e62-483a-b027-9c31c78dad99)

**Proposed**, 4 steps instead of 6

```mermaid
flowchart LR
  s0["Project"]
  s1["Notes"]
  s2["New Note"]
  s3["Type"]
  s0 --> s1 --> s2 --> s3
```

- **Saving (estimate):** About one click fewer
- **Other way:** Global shortcut that asks for the Project
- **Price:** One more key to learn
- **Approval:** Yes, through the linked recommendations
- **Recommendations:** [UX-116](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-116), [UX-115](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-115)

<a id="j14"></a>
## J14 Adding an attachment

**Person:** Architect. **Goal:** Add a photo to a Note. **Start:** In a Note.

**Today**

```mermaid
flowchart LR
  s0["Attach"]
  s1["Choose file"]
  s2["Upload"]
  s3["Shown below"]
  s0 --> s1 --> s2 --> s3
```

| Clicks | How counted | Page changes | Dialogs | Fields | Decisions | Waiting |
|---|---|---|---|---|---|---|
| not measured | Not measured | not measured | not measured | not measured | File | Upload |

- **Confusing:** Is the file copied or linked?
- **Possible mistake:** File too large
- **Way back:** Message with the limit
- **References:** [Dropbox: Sync icons](https://help.dropbox.com/sync/sync-icons-windows), [ChatGPT: File uploads](https://help.openai.com/en/articles/8555545-file-uploads-faq)

**Proposed**, 3 steps instead of 4

```mermaid
flowchart LR
  s0["Drop the file on the Note"]
  s1["Progress"]
  s2["Shown"]
  s0 --> s1 --> s2
```

- **Saving (estimate):** None claimed
- **Other way:** Link a Work Space file
- **Price:** Keeps one copy
- **Approval:** Yes, through the linked recommendations
- **Recommendations:** [UX-146](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-146)

<a id="j15"></a>
## J15 Creating an Event

**Person:** Project lead. **Goal:** Block time for a site visit. **Start:** On Home.

**Today**

```mermaid
flowchart LR
  s0["My Work"]
  s1["Schedule"]
  s2["New Event, or click the hour"]
  s3["Title"]
  s4["Save"]
  s0 --> s1 --> s2 --> s3 --> s4
```

| Clicks | How counted | Page changes | Dialogs | Fields | Decisions | Waiting |
|---|---|---|---|---|---|---|
| 3 | Measured with a script, to the open form | 2 | 0 | 1 | Time | None |

- **Confusing:** The form ignores Escape
- **Possible mistake:** Typing error cannot be corrected later
- **Way back:** Delete and create again
- **References:** [Google Calendar: Create an event](https://support.google.com/calendar/answer/72143), [Apple Calendar: Modify events](https://support.apple.com/guide/calendar/add-modify-or-delete-events-icalwr13-events/mac)

**Proposed**, 4 steps instead of 5

```mermaid
flowchart LR
  s0["Click the hour"]
  s1["Title in the side panel"]
  s2["Create"]
  s3["Edit later"]
  s0 --> s1 --> s2 --> s3
```

- **Saving (estimate):** No repeated form after a mistake
- **Other way:** Small box as today
- **Price:** Ignores Escape and covers the week
- **Approval:** Yes, through the linked recommendations
- **Recommendations:** [UX-124](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-124), [UX-128](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-128), [UX-125](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-125)

<a id="j16"></a>
## J16 Scheduling a Meeting

**Person:** Project lead. **Goal:** Invite a team to a review. **Start:** On Home.

**Today**

```mermaid
flowchart LR
  s0["My Work"]
  s1["Meetings"]
  s2["New Meeting"]
  s3["Title"]
  s4["When"]
  s5["People"]
  s6["Create"]
  s0 --> s1 --> s2 --> s3 --> s4 --> s5 --> s6
```

| Clicks | How counted | Page changes | Dialogs | Fields | Decisions | Waiting |
|---|---|---|---|---|---|---|
| 3 | Measured with a script, to the open form | 3 | 0 | 2 | People, time | Invitations |

- **Confusing:** A full page hides the week
- **Possible mistake:** Double booking
- **Way back:** Edit the Meeting
- **References:** [Notion Calendar: Manage events](https://www.notion.com/help/manage-your-calendars-and-events), [Google Calendar: Create an event](https://support.google.com/calendar/answer/72143)

**Proposed**, 3 steps instead of 7

```mermaid
flowchart LR
  s0["New"]
  s1["Title, when, people in the panel"]
  s2["Create"]
  s0 --> s1 --> s2
```

- **Saving (estimate):** One page change fewer
- **Other way:** Keep the page
- **Price:** The week is not visible
- **Approval:** Yes, through the linked recommendations
- **Recommendations:** [UX-128](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-128), [UX-126](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-126)

<a id="j17"></a>
## J17 Preparing for a Meeting

**Person:** Project lead. **Goal:** Set the Agenda and papers. **Start:** On Meetings.

**Today**

```mermaid
flowchart LR
  s0["Open Meeting"]
  s1["Agenda"]
  s2["Type"]
  s3["Related items"]
  s0 --> s1 --> s2 --> s3
```

| Clicks | How counted | Page changes | Dialogs | Fields | Decisions | Waiting |
|---|---|---|---|---|---|---|
| not measured | Not measured | not measured | not measured | not measured | Topics | None |

- **Confusing:** Open points of the last meeting are elsewhere
- **Possible mistake:** Forgotten topic
- **Way back:** Edit
- **References:** [Fellow: Carry items forward](https://help.fellow.ai/en/articles/3945044-carry-incomplete-items-forward), [Microsoft Teams: Meeting notes](https://support.microsoft.com/office/take-meeting-notes-in-microsoft-teams-3eadf032-0ef8-4d60-9e21-0691d317d103)

**Proposed**, 3 steps instead of 4

```mermaid
flowchart LR
  s0["Open Meeting"]
  s1["Agenda with open points"]
  s2["Type"]
  s0 --> s1 --> s2
```

- **Saving (estimate):** None claimed
- **Other way:** Copy the last Agenda
- **Price:** Old points can pile up
- **Approval:** Yes, through the linked recommendations
- **Recommendations:** [UX-129](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-129)

<a id="j18"></a>
## J18 Recording Meeting Minutes

**Person:** Project lead. **Goal:** Write the formal record. **Start:** In a Meeting.

**Today**

```mermaid
flowchart LR
  s0["Minutes"]
  s1["Type"]
  s2["Saved by itself"]
  s0 --> s1 --> s2
```

| Clicks | How counted | Page changes | Dialogs | Fields | Decisions | Waiting |
|---|---|---|---|---|---|---|
| 1 | Counted from the steps | 0 | 0 | 1 | None | Autosave |

- **Confusing:** No headings or lists
- **Possible mistake:** Unreadable long text
- **Way back:** Autosave
- **References:** [Microsoft Teams: Meeting notes](https://support.microsoft.com/office/take-meeting-notes-in-microsoft-teams-3eadf032-0ef8-4d60-9e21-0691d317d103), [Evernote: Tasks in meeting notes](https://evernote.com/user-stories/a-project-manager-creates-tasks-within-meeting-notes)

**Proposed**, 2 steps instead of 3

```mermaid
flowchart LR
  s0["Minutes"]
  s1["Type with headings and lists"]
  s0 --> s1
```

- **Saving (estimate):** None claimed
- **Other way:** Write in Notes and link
- **Price:** Two places for one record
- **Approval:** Yes, through the linked recommendations
- **Recommendations:** [UX-129](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-129)

<a id="j19"></a>
## J19 Creating follow-up Tasks

**Person:** Project lead. **Goal:** Turn decisions into Tasks. **Start:** On Home.

**Today**

```mermaid
flowchart LR
  s0["My Work"]
  s1["Meetings"]
  s2["Open Meeting"]
  s3["Minutes"]
  s4["Type"]
  s5["Related Tasks"]
  s6["Type it again"]
  s7["Create Task"]
  s0 --> s1 --> s2 --> s3 --> s4 --> s5 --> s6 --> s7
```

| Clicks | How counted | Page changes | Dialogs | Fields | Decisions | Waiting |
|---|---|---|---|---|---|---|
| 6 | Measured with a script, whole journey, without an assignee | 2 | 0 | 2 | Person, date | None |

- **Confusing:** The same text twice
- **Possible mistake:** Forgetting one
- **Way back:** Compare by eye
- **References:** [Evernote: Tasks in meeting notes](https://evernote.com/user-stories/a-project-manager-creates-tasks-within-meeting-notes), [Fireflies.ai: Notepad](https://guide.fireflies.ai/articles/6653885315-learn-about-the-fireflies-notepad)

**Proposed**, 4 steps instead of 8

```mermaid
flowchart LR
  s0["Select the line"]
  s1["Make Task"]
  s2["Person"]
  s3["Create"]
  s0 --> s1 --> s2 --> s3
```

- **Saving (estimate):** One typed line fewer for each action
- **Other way:** AI finds the actions
- **Price:** Needs review and an AI service
- **Approval:** Yes, through the linked recommendations
- **Recommendations:** [UX-129](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-129), [UX-120](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-120)

<a id="j20"></a>
## J20 Creating a Reminder

**Person:** Everyone. **Goal:** Not forget a call. **Start:** On Home.

**Today**

```mermaid
flowchart LR
  s0["My Work"]
  s1["Schedule"]
  s2["Reminders"]
  s3["New Reminder"]
  s4["Title"]
  s5["Time"]
  s6["Save"]
  s0 --> s1 --> s2 --> s3 --> s4 --> s5 --> s6
```

| Clicks | How counted | Page changes | Dialogs | Fields | Decisions | Waiting |
|---|---|---|---|---|---|---|
| 4 | Measured with a script, to the open form | 2 | 0 | 1 | Time | None |

- **Confusing:** Another tab and another form
- **Possible mistake:** Wrong day
- **Way back:** Edit
- **References:** [Slack: Remind me about this](https://slack.com/help/articles/208423427-Set-a-reminder), [Google Calendar: Create an event](https://support.google.com/calendar/answer/72143)

**Proposed**, 4 steps instead of 7

```mermaid
flowchart LR
  s0["New ▾"]
  s1["Reminder"]
  s2["Title and time"]
  s3["Create"]
  s0 --> s1 --> s2 --> s3
```

- **Saving (estimate):** One page change fewer
- **Other way:** Remind me later on any record
- **Price:** More menu entries
- **Approval:** Yes, through the linked recommendations
- **Recommendations:** [UX-125](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-125), [UX-128](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-128), [UX-138](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-138)

<a id="j21"></a>
## J21 Creating a Board

**Person:** Designer. **Goal:** Start a palette. **Start:** On Boards.

**Today**

```mermaid
flowchart LR
  s0["New Board"]
  s1["Name"]
  s2["Create"]
  s0 --> s1 --> s2
```

| Clicks | How counted | Page changes | Dialogs | Fields | Decisions | Waiting |
|---|---|---|---|---|---|---|
| 3 | Counted from the steps | 1 | 1 | 1 | Template or empty | None |

- **Confusing:** Low
- **Possible mistake:** None seen
- **Way back:** Trash
- **References:** [Milanote: First project](https://help.milanote.com/en/articles/112349-creating-your-first-project), [Notion: Gallery view](https://www.notion.com/help/galleries)

**Proposed**

Unchanged.

- **Saving (estimate):** None. Keep as is.
- **Other way:** No change needed
- **Price:** None
- **Approval:** Yes, through the linked recommendations
- **Recommendations:** [UX-132](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-132)

<a id="j22"></a>
## J22 Collecting creative references

**Person:** Designer. **Goal:** Fill the Board with references. **Start:** On Home.

**Today**

```mermaid
flowchart LR
  s0["My Work"]
  s1["Boards"]
  s2["New Board"]
  s3["Name"]
  s4["Create"]
  s5["Add record"]
  s6["Choose type"]
  s7["Add"]
  s8["Repeat for each"]
  s0 --> s1 --> s2 --> s3 --> s4 --> s5 --> s6 --> s7 --> s8
```

| Clicks | How counted | Page changes | Dialogs | Fields | Decisions | Waiting |
|---|---|---|---|---|---|---|
| 7 | Measured with a script, with one record added | 2 | 2 | 1 | Which records | Images load |

- **Confusing:** About twenty tools
- **Possible mistake:** Drawing a shape by accident
- **Way back:** Undo in the editor
- **References:** [Milanote: First project](https://help.milanote.com/en/articles/112349-creating-your-first-project), [PureRef: Navigation](https://www.pureref.com/handbook/navigation/)

**Proposed**, 2 steps instead of 9

```mermaid
flowchart LR
  s0["Drop images, or tick several records"]
  s1["Add 3"]
  s0 --> s1
```

- **Saving (estimate):** One dialog for several records
- **Other way:** Paste a link
- **Price:** Pictures must be stored somewhere
- **Approval:** Yes, through the linked recommendations
- **Recommendations:** [UX-131](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-131), [UX-132](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-132)

<a id="j23"></a>
## J23 Reorganising Board content

**Person:** Designer. **Goal:** Group by material. **Start:** In a Board.

**Today**

```mermaid
flowchart LR
  s0["Select"]
  s1["Drag"]
  s2["Section"]
  s0 --> s1 --> s2
```

| Clicks | How counted | Page changes | Dialogs | Fields | Decisions | Waiting |
|---|---|---|---|---|---|---|
| not measured | Not measured | not measured | not measured | not measured | Grouping | None |

- **Confusing:** Sections among many tools
- **Possible mistake:** Moving the wrong item
- **Way back:** Undo
- **References:** [Pinterest: Reorder Pins and sections](https://help.pinterest.com/en/article/organize-pins-and-sections), [Pinterest: Move several Pins](https://help.pinterest.com/en/article/move-pins-to-another-board)

**Proposed**

Unchanged.

- **Saving (estimate):** None claimed
- **Other way:** Move to section in the menu
- **Price:** Needed for keyboards
- **Approval:** Yes, through the linked recommendations
- **Recommendations:** [UX-131](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-131)

<a id="j24"></a>
## J24 Pinning frequently used resources

**Person:** Everyone. **Goal:** Keep a Project at hand. **Start:** On Home.

**Today**

```mermaid
flowchart LR
  s0["Projects"]
  s1["Right-click"]
  s2["Pin"]
  s0 --> s1 --> s2
```

| Clicks | How counted | Page changes | Dialogs | Fields | Decisions | Waiting |
|---|---|---|---|---|---|---|
| 2 | Measured with a script, whole journey, plus one right-click | 0 | 0 | 0 | None | None |

- **Confusing:** The AI button covers Unpin
- **Possible mistake:** Opening AI by mistake
- **Way back:** Close AI
- **References:** [Notion: Customize your sidebar](https://www.notion.com/en-gb/help/customize-your-sidebar)

**Proposed**

Unchanged.

- **Saving (estimate):** None claimed
- **Other way:** Drag to the sidebar
- **Price:** Not for keyboard or touch
- **Approval:** Yes, through the linked recommendations
- **Recommendations:** [UX-137](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-137)

<a id="j25"></a>
## J25 Searching for information

**Person:** Everyone. **Goal:** Find what was agreed. **Start:** Any page.

**Today**

```mermaid
flowchart LR
  s0["Ctrl+K"]
  s1["Type"]
  s2["Enter"]
  s3["Read 15 cards"]
  s4["Open Project"]
  s0 --> s1 --> s2 --> s3 --> s4
```

| Clicks | How counted | Page changes | Dialogs | Fields | Decisions | Waiting |
|---|---|---|---|---|---|---|
| 1 | Counted from the steps | 1 | 0 | 1 | Which result | Search |

- **Confusing:** No groups or icons
- **Possible mistake:** Back loses the list
- **Way back:** Search again
- **References:** [Newforma Konekt: Aggregate search](https://konekt.help.newforma.com/general/aggregate-search-overview/), [Notion: Search](https://www.notion.com/help/search)

**Proposed**, 5 steps instead of 5

```mermaid
flowchart LR
  s0["Ctrl+K"]
  s1["Type"]
  s2["Group"]
  s3["Open"]
  s4["Back to the same list"]
  s0 --> s1 --> s2 --> s3 --> s4
```

- **Saving (estimate):** About six rows read instead of fifteen
- **Other way:** Filters above the list
- **Price:** One more row
- **Approval:** Yes, through the linked recommendations
- **Recommendations:** [UX-135](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-135), [UX-117](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-117), [UX-112](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-112)

<a id="j26"></a>
## J26 Asking AI a Project-related question

**Person:** Project lead. **Goal:** Know the state of a Project. **Start:** In a Project.

**Today**

```mermaid
flowchart LR
  s0["AI button"]
  s1["Type"]
  s2["Send"]
  s3["Read"]
  s0 --> s1 --> s2 --> s3
```

| Clicks | How counted | Page changes | Dialogs | Fields | Decisions | Waiting |
|---|---|---|---|---|---|---|
| not measured | Not measured | not measured | not measured | not measured | What to ask | Answer time |

- **Confusing:** Without AI the question finds nothing
- **Possible mistake:** Trusting an empty answer
- **Way back:** Other words
- **References:** [Microsoft Copilot: Review sources](https://support.microsoft.com/en-us/microsoft-365-copilot/control-review-sources-copilot-chat), [Glean: Citations](https://docs.glean.com/user-guide/assistant/glean-chat/glean-chat-citations/glean-citations)

**Proposed**, 3 steps instead of 4

```mermaid
flowchart LR
  s0["AI button"]
  s1["Type"]
  s2["Answer with sources, or useful links"]
  s0 --> s1 --> s2
```

- **Saving (estimate):** None claimed
- **Other way:** Hide questions when AI is off
- **Price:** Less to discover
- **Approval:** Yes, through the linked recommendations
- **Recommendations:** [UX-136](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-136), [UX-137](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-137)

<a id="j27"></a>
## J27 Reviewing AI-generated content

**Person:** Project lead. **Goal:** Check before use. **Start:** AI answer shown.

**Today**

```mermaid
flowchart LR
  s0["Read"]
  s1["Open source"]
  s2["Use or discard"]
  s0 --> s1 --> s2
```

| Clicks | How counted | Page changes | Dialogs | Fields | Decisions | Waiting |
|---|---|---|---|---|---|---|
| not measured | Not measured | not measured | not measured | not measured | Accept or not | None |

- **Confusing:** Not tested, because no live AI key was available
- **Possible mistake:** Using a wrong fact
- **Way back:** Undo
- **References:** [Microsoft Copilot: Review sources](https://support.microsoft.com/en-us/microsoft-365-copilot/control-review-sources-copilot-chat), [Fireflies.ai: Notepad](https://guide.fireflies.ai/articles/6653885315-learn-about-the-fireflies-notepad)

**Proposed**

Unchanged.

- **Saving (estimate):** None claimed
- **Other way:** No change needed
- **Price:** None
- **Approval:** Yes, through the linked recommendations
- **Recommendations:** [UX-136](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-136)

<a id="j28"></a>
## J28 Opening and acting on Notifications

**Person:** Project lead. **Goal:** Deal with news. **Start:** Any page.

**Today**

```mermaid
flowchart LR
  s0["Bell"]
  s1["Open item"]
  s2["Record"]
  s0 --> s1 --> s2
```

| Clicks | How counted | Page changes | Dialogs | Fields | Decisions | Waiting |
|---|---|---|---|---|---|---|
| 2 | Counted from the steps | 1 | 0 | 0 | Now or later | None |

- **Confusing:** No later
- **Possible mistake:** Marked read and forgotten
- **Way back:** All tab
- **References:** [Linear: Inbox](https://linear.app/docs/inbox), [Slack: Remind me about this](https://slack.com/help/articles/208423427-Set-a-reminder)

**Proposed**, 2 steps instead of 3

```mermaid
flowchart LR
  s0["Bell"]
  s1["Open, or Remind me later"]
  s0 --> s1
```

- **Saving (estimate):** None claimed
- **Other way:** Group by Project
- **Price:** One more level
- **Approval:** Yes, through the linked recommendations
- **Recommendations:** [UX-138](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-138), [UX-112](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-112)

<a id="j29"></a>
## J29 Finding and reusing Library resources

**Person:** Architect. **Goal:** Use a studio detail in a Project. **Start:** On Home.

**Today**

```mermaid
flowchart LR
  s0["Library"]
  s1["Right-click the file"]
  s2["Copy to Work Space…"]
  s3["Choose"]
  s4["Copy"]
  s0 --> s1 --> s2 --> s3 --> s4
```

| Clicks | How counted | Page changes | Dialogs | Fields | Decisions | Waiting |
|---|---|---|---|---|---|---|
| 2 | Measured with a script, to the open dialog, plus one right-click | 1 | 1 | 0 | Destination | Copy |

- **Confusing:** The destination shows a code
- **Possible mistake:** Wrong Project
- **Way back:** Delete the copy
- **References:** [Windows File Explorer: Details pane](https://support.microsoft.com/en-us/windows/experience/fileexplorer/file-explorer-in-windows), [Morpholio Board: Product board](https://morpholioapps.com/board/)

**Proposed**, 4 steps instead of 5

```mermaid
flowchart LR
  s0["Find"]
  s1["Copy to…"]
  s2["Project and folder in the tree"]
  s3["Copy to 05 Working Drawings"]
  s0 --> s1 --> s2 --> s3
```

- **Saving (estimate):** Makes the choice clear
- **Other way:** Reference without a copy
- **Price:** Changes in the Library reach the Project
- **Approval:** Yes, through the linked recommendations
- **Recommendations:** [UX-103](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-103), [UX-108](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-108)

<a id="j30"></a>
## J30 Inviting Members

**Person:** Office manager. **Goal:** Add a colleague. **Start:** On People.

**Today**

```mermaid
flowchart LR
  s0["Manage Members"]
  s1["Invite"]
  s2["Email"]
  s3["Send"]
  s0 --> s1 --> s2 --> s3
```

| Clicks | How counted | Page changes | Dialogs | Fields | Decisions | Waiting |
|---|---|---|---|---|---|---|
| 4 | Measured with a script, whole journey | 1 | 1 | 1 | Role | Email |

- **Confusing:** Managing is a second list
- **Possible mistake:** Typing error in the address
- **Way back:** Cancel invitation
- **References:** [Notion: Members and guests](https://www.notion.com/help/add-members-admins-guests-and-groups), [Slack: User groups](https://slack.com/help/articles/212906697)

**Proposed**, 3 steps instead of 4

```mermaid
flowchart LR
  s0["Invite"]
  s1["Email, role"]
  s2["Send"]
  s0 --> s1 --> s2
```

- **Saving (estimate):** One click fewer
- **Other way:** Invite several at once
- **Price:** One wrong address blocks the rest
- **Approval:** Yes, through the linked recommendations
- **Recommendations:** [UX-133](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-133), [UX-113](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-113)

<a id="j31"></a>
## J31 Managing Teams

**Person:** Studio owner. **Goal:** Group people. **Start:** On People.

**Today**

```mermaid
flowchart LR
  s0["Teams"]
  s1["New Team"]
  s2["Name"]
  s3["Members"]
  s4["Save"]
  s0 --> s1 --> s2 --> s3 --> s4
```

| Clicks | How counted | Page changes | Dialogs | Fields | Decisions | Waiting |
|---|---|---|---|---|---|---|
| not measured | Not measured | not measured | not measured | not measured | Members | None |

- **Confusing:** Archive Team is red and first
- **Possible mistake:** Archiving by mistake
- **Way back:** Restore
- **References:** [Slack: User groups](https://slack.com/help/articles/212906697)

**Proposed**, 4 steps instead of 5

```mermaid
flowchart LR
  s0["Teams"]
  s1["New Team"]
  s2["Name and members"]
  s3["Save"]
  s0 --> s1 --> s2 --> s3
```

- **Saving (estimate):** None claimed
- **Other way:** No change needed
- **Price:** None
- **Approval:** Yes, through the linked recommendations
- **Recommendations:** [UX-133](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-133), [UX-152](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-152)

<a id="j32"></a>
## J32 Updating Project access

**Person:** Project lead. **Goal:** Give a Team access. **Start:** In a Project.

**Today**

```mermaid
flowchart LR
  s0["More"]
  s1["Team"]
  s2["Link Team"]
  s3["Choose Team and access"]
  s4["Link"]
  s0 --> s1 --> s2 --> s3 --> s4
```

| Clicks | How counted | Page changes | Dialogs | Fields | Decisions | Waiting |
|---|---|---|---|---|---|---|
| 5 | Measured with a script, to the filled dialog | 1 | 1 | 0 | Access level | None |

- **Confusing:** Expecting Full Access from a Team
- **Possible mistake:** Too much access
- **Way back:** Change it
- **References:** [Autodesk Docs: Folders and permissions](https://www.autodesk.com/learn/ondemand/module/set-folder-structures-and-permissions-in-autodesk-docs), [Slack: User groups](https://slack.com/help/articles/212906697)

**Proposed**, 4 steps instead of 5

```mermaid
flowchart LR
  s0["Team tab, once added"]
  s1["Link Team"]
  s2["Choose"]
  s3["Link"]
  s0 --> s1 --> s2 --> s3
```

- **Saving (estimate):** One click fewer after the tab was added
- **Other way:** Leave Team under More
- **Price:** Nothing gained for frequent use
- **Approval:** Yes, through the linked recommendations
- **Recommendations:** [UX-115](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-115)

<a id="j33"></a>
## J33 Working offline

**Person:** Architect on site. **Goal:** Keep working without a network. **Start:** Project open.

**Today**

```mermaid
flowchart LR
  s0["Connection lost"]
  s1["Work Space stays"]
  s2["New Task"]
  s3["Saved on this device"]
  s0 --> s1 --> s2 --> s3
```

| Clicks | How counted | Page changes | Dialogs | Fields | Decisions | Waiting |
|---|---|---|---|---|---|---|
| 5 | Measured with a script, whole journey with one Task | 0 | 0 | 1 | None | None |

- **Confusing:** Schedule is not available offline
- **Possible mistake:** Clearing browser data
- **Way back:** Warning text
- **References:** [OneDrive: Files On-Demand](https://support.microsoft.com/en-us/office/save-disk-space-with-onedrive-files-on-demand-for-windows-0e6860d3-d9f3-4971-b321-7092438fb38e), [Dropbox: Sync icons](https://help.dropbox.com/sync/sync-icons-windows)

**Proposed**, 1 steps instead of 4

```mermaid
flowchart LR
  s0["Same, with Schedule readable"]
```

- **Saving (estimate):** None claimed
- **Other way:** Notice only once
- **Price:** Less text on each page
- **Approval:** Yes, through the linked recommendations
- **Recommendations:** [UX-146](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-146)

<a id="j34"></a>
## J34 Reconnecting and synchronising

**Person:** Architect on site. **Goal:** Get changes to the studio. **Start:** Back online.

**Today**

```mermaid
flowchart LR
  s0["Connection returns"]
  s1["Saving"]
  s2["Synced"]
  s0 --> s1 --> s2
```

| Clicks | How counted | Page changes | Dialogs | Fields | Decisions | Waiting |
|---|---|---|---|---|---|---|
| 0 | Counted from the steps | 0 | 0 | 0 | None | Sync |

- **Confusing:** Low
- **Possible mistake:** Closing too early
- **Way back:** Continues next time
- **References:** [Dropbox: Sync icons](https://help.dropbox.com/sync/sync-icons-windows)

**Proposed**

Unchanged.

- **Saving (estimate):** None. Keep as is.
- **Other way:** No change needed
- **Price:** None
- **Approval:** Yes, through the linked recommendations
- **Recommendations:** [UX-146](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-146)

<a id="j35"></a>
## J35 Resolving conflicts

**Person:** Architect. **Goal:** Keep both people’s work. **Start:** Two edits to one record.

**Today**

```mermaid
flowchart LR
  s0["Message"]
  s1["Compare"]
  s2["Choose"]
  s0 --> s1 --> s2
```

| Clicks | How counted | Page changes | Dialogs | Fields | Decisions | Waiting |
|---|---|---|---|---|---|---|
| not measured | Not measured | not measured | not measured | not measured | Which version | None |

- **Confusing:** Not walked through by hand in this review
- **Possible mistake:** Losing text
- **Way back:** Draft is kept
- **References:** [Synology Drive: Conflict rules](https://kb.synology.com/en-global/DSM/help/SynologyDriveClient/synologydriveclient?version=7)

**Proposed**, 3 steps instead of 3

```mermaid
flowchart LR
  s0["Message names person and time"]
  s1["Compare side by side"]
  s2["Keep mine, theirs or both"]
  s0 --> s1 --> s2
```

- **Saving (estimate):** None claimed
- **Other way:** Merge by itself
- **Price:** Wrong merges are worse than a question
- **Approval:** Yes, through the linked recommendations
- **Recommendations:** [UX-146](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-146), [UX-147](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-147)

<a id="j36"></a>
## J36 Recovering deleted records

**Person:** Everyone. **Goal:** Undo a mistake. **Start:** On Tasks.

**Today**

```mermaid
flowchart LR
  s0["Delete"]
  s1["Confirm"]
  s2["View"]
  s3["Trash"]
  s4["Restore"]
  s0 --> s1 --> s2 --> s3 --> s4
```

| Clicks | How counted | Page changes | Dialogs | Fields | Decisions | Waiting |
|---|---|---|---|---|---|---|
| 5 | Measured with a script, whole journey | 0 | 1 | 0 | None | None |

- **Confusing:** Trash is inside View
- **Possible mistake:** Not finding Trash
- **Way back:** 30 days in Trash
- **References:** [Asana: Undo and restore](https://help.asana.com/s/article/recover-deleted-tasks-projects-and-more?language=en_US), [Linear: Delete and archive issues](https://linear.app/docs/delete-archive-issues), [Dropbox: Restore deleted files](https://help.dropbox.com/files-folders/restore-delete/recover-deleted-files-folders)

**Proposed**, 2 steps instead of 5

```mermaid
flowchart LR
  s0["Delete"]
  s1["Undo"]
  s0 --> s1
```

- **Saving (estimate):** About 3 clicks fewer right after a mistake
- **Other way:** Confirm and Undo
- **Price:** One more step
- **Approval:** Yes, through the linked recommendations
- **Recommendations:** [UX-122](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-122), [UX-109](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-109)

<a id="j37"></a>
## J37 Reconnecting unavailable storage

**Person:** Office manager. **Goal:** Bring files back. **Start:** Folder not reachable.

**Today**

```mermaid
flowchart LR
  s0["Open Project"]
  s1["State shown"]
  s2["Connections"]
  s3["Reconnect"]
  s0 --> s1 --> s2 --> s3
```

| Clicks | How counted | Page changes | Dialogs | Fields | Decisions | Waiting |
|---|---|---|---|---|---|---|
| not measured | Not measured | not measured | not measured | not measured | Which folder | Check |

- **Confusing:** Not tested with a real server
- **Possible mistake:** Removing instead of reconnecting
- **Way back:** Separate verbs
- **References:** [OneDrive: Files On-Demand](https://support.microsoft.com/en-us/office/save-disk-space-with-onedrive-files-on-demand-for-windows-0e6860d3-d9f3-4971-b321-7092438fb38e), [Dropbox: Sync icons](https://help.dropbox.com/sync/sync-icons-windows)

**Proposed**, 2 steps instead of 4

```mermaid
flowchart LR
  s0["Banner names the folder"]
  s1["Try again, or Change folder"]
  s0 --> s1
```

- **Saving (estimate):** None claimed
- **Other way:** No change needed
- **Price:** None
- **Approval:** Yes, through the linked recommendations
- **Recommendations:** [UX-101](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-101)

<a id="j38"></a>
## J38 Updating account settings

**Person:** Everyone. **Goal:** Turn off email alerts. **Start:** Any page.

**Today**

```mermaid
flowchart LR
  s0["Name"]
  s1["Settings"]
  s2["Scroll two screens"]
  s3["Change"]
  s0 --> s1 --> s2 --> s3
```

| Clicks | How counted | Page changes | Dialogs | Fields | Decisions | Waiting |
|---|---|---|---|---|---|---|
| 2 | Measured with a script, plus a long scroll | 1 | 0 | 0 | Which alerts | None |

- **Confusing:** Shortcuts come first
- **Possible mistake:** Giving up
- **Way back:** Browser search
- **References:** [Todoist: Manage notifications](https://todoist.com/help/articles/360000269065), [Linear: Security and access](https://linear.app/docs/security-and-access)

**Proposed**, 4 steps instead of 4

```mermaid
flowchart LR
  s0["Name"]
  s1["Settings"]
  s2["Notifications"]
  s3["Change"]
  s0 --> s1 --> s2 --> s3
```

- **Saving (estimate):** No scrolling, one click more
- **Other way:** Better order on one page
- **Price:** Still long
- **Approval:** Yes, through the linked recommendations
- **Recommendations:** [UX-140](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-140), [UX-114](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-114)

<a id="j39"></a>
## J39 Managing subscriptions

**Person:** Studio owner. **Goal:** Know plan and cost. **Start:** On Home.

**Today**

```mermaid
flowchart LR
  s0["Organisation Settings"]
  s1["Subscription & Billing"]
  s0 --> s1
```

| Clicks | How counted | Page changes | Dialogs | Fields | Decisions | Waiting |
|---|---|---|---|---|---|---|
| 2 | Measured with a script, whole journey | 2 | 0 | 0 | None now | None |

- **Confusing:** A form that does not save
- **Possible mistake:** Believing details were stored
- **Way back:** None
- **References:** [Stripe: Customer portal](https://docs.stripe.com/customer-management)

**Proposed**, 2 steps instead of 2

```mermaid
flowchart LR
  s0["Organisation Settings"]
  s1["Plan, seats, trial end, AI use"]
  s0 --> s1
```

- **Saving (estimate):** None claimed
- **Other way:** Provider’s own page
- **Price:** Needs prices and set-up
- **Approval:** Yes, through the linked recommendations
- **Recommendations:** [UX-142](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-142)

<a id="j40"></a>
## J40 Using the supported mobile application

**Person:** Architect on site. **Goal:** Check a drawing and a Task. **Start:** Phone browser, 390 px.

**Today**

```mermaid
flowchart LR
  s0["Menu"]
  s1["Tasks"]
  s2["Task"]
  s0 --> s1 --> s2
```

| Clicks | How counted | Page changes | Dialogs | Fields | Decisions | Waiting |
|---|---|---|---|---|---|---|
| 4 | Measured with a script, to the open Task | 2 | 0 | 0 | None | None |

- **Confusing:** Tabs take three rows. No native app was available to test.
- **Possible mistake:** Tapping a small tab
- **Way back:** Back
- **References:** [Apple HIG: Popovers](https://developer.apple.com/design/human-interface-guidelines/popovers), [OneDrive: Files On-Demand](https://support.microsoft.com/en-us/office/save-disk-space-with-onedrive-files-on-demand-for-windows-0e6860d3-d9f3-4971-b321-7092438fb38e)

**Proposed**, 3 steps instead of 3

```mermaid
flowchart LR
  s0["Project"]
  s1["Work Space with Name and Stage"]
  s2["Tap for details"]
  s0 --> s1 --> s2
```

- **Saving (estimate):** The first item shows without scrolling
- **Other way:** Bottom bar
- **Price:** A second navigation
- **Approval:** Yes, through the linked recommendations
- **Recommendations:** [UX-149](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-149), [UX-115](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-115)

<a id="j41"></a>
## J41 Closing a finished Project

**Person:** Studio owner. **Goal:** Archive a Project. **Start:** On Projects.

**Today**

```mermaid
flowchart LR
  s0["⋯"]
  s1["Archive"]
  s2["Confirm"]
  s3["Undo offered"]
  s0 --> s1 --> s2 --> s3
```

| Clicks | How counted | Page changes | Dialogs | Fields | Decisions | Waiting |
|---|---|---|---|---|---|---|
| 3 | Counted from the steps | 0 | 1 | 0 | None | None |

- **Confusing:** Low since it was improved
- **Possible mistake:** Archiving a live Project
- **Way back:** Undo or Archived
- **References:** [Nielsen Norman Group: Confirmation dialogs](https://www.nngroup.com/articles/confirmation-dialog/)

**Proposed**

Unchanged.

- **Saving (estimate):** None. Keep as is.
- **Other way:** No change needed
- **Price:** None
- **Approval:** No
- **Recommendations:** None

<a id="j42"></a>
## J42 Issuing a drawing set

**Person:** Project lead. **Goal:** Mark 40 drawings as Tender. **Start:** In Work Space.

**Today**

```mermaid
flowchart LR
  s0["Click Stage"]
  s1["Choose Tender"]
  s2["Repeat 40 times"]
  s0 --> s1 --> s2
```

| Clicks | How counted | Page changes | Dialogs | Fields | Decisions | Waiting |
|---|---|---|---|---|---|---|
| 80 | Counted from the steps | 0 | 0 | 0 | Which files | None |

- **Confusing:** Selection gives no count
- **Possible mistake:** Missing one file
- **Way back:** Check by eye
- **References:** [Asana: Bulk actions in lists](https://help.asana.com/s/article/save-time-in-asana?language=en_US), [ClickUp: Bulk Action Toolbar](https://help.clickup.com/hc/en-us/articles/6309768265495-Manage-tasks-with-the-Bulk-Action-Toolbar)

**Proposed**, 3 steps instead of 3

```mermaid
flowchart LR
  s0["Shift-click the set"]
  s1["Set Stage"]
  s2["Tender"]
  s0 --> s1 --> s2
```

- **Saving (estimate):** From about 80 clicks to 3
- **Other way:** Set the Stage on a folder
- **Price:** New files would also change
- **Approval:** Yes, through the linked recommendations
- **Recommendations:** [UX-108](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-108), [UX-105](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-105)

<a id="j43"></a>
## J43 Making the Project row your own

**Person:** Architect. **Goal:** Keep Tasks and Schedule in reach. **Start:** In a Project.

**Today**

```mermaid
flowchart LR
  s0["Tasks and Schedule always shown"]
  s1["Team and Contacts under More"]
  s0 --> s1
```

| Clicks | How counted | Page changes | Dialogs | Fields | Decisions | Waiting |
|---|---|---|---|---|---|---|
| 0 | Counted from the steps | 0 | 0 | 0 | None | None |

- **Confusing:** Dragging is possible but not shown
- **Possible mistake:** None
- **Way back:** Reset
- **References:** [Jira: Space navigation](https://support.atlassian.com/jira-software-cloud/docs/manage-and-customize-the-project-navigation/), [Notion: Customize your sidebar](https://www.notion.com/en-gb/help/customize-your-sidebar)

**Proposed**, 3 steps instead of 2

```mermaid
flowchart LR
  s0["More ▾"]
  s1["Tasks → Add to tabs"]
  s2["Drag into place"]
  s0 --> s1 --> s2
```

- **Saving (estimate):** Costs 2 clicks once for each tab, then none
- **Other way:** Show all eight
- **Price:** Too long for phones
- **Approval:** Yes, through the linked recommendations
- **Recommendations:** [UX-115](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-115)
