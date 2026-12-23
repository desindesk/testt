# Current journeys

Clicks, fields and dialogs were counted by a script using the running product. Times are script times. They show waiting in the product, not how long a person needs.

| ID | Journey | Clicks | Fields | Keys | Dialogs | Script time | Result |
|---|---|---|---|---|---|---|---|
| J01 | First-time studio owner | 5 | 3 | 0 | 0 | 5.4 s | Completed to Home |
| J02 | New invited employee | not measured | not measured | not measured | not measured | not measured | Not measured. Covered by the browser test suite. |
| J03 | Returning employee | 2 | 0 | 0 | 0 | 0.6 s | Completed |
| J04 | Create and manage a Project | 3 | 1 | 0 | 1 | 2.5 s | Blocked at storage |
| J05 | Find a drawing by browsing | 3 | 0 | 0 | 0 | 2.7 s | Completed to the file row. Opening a native app was not tested. |
| J05b | Find a drawing by search | 1 | 1 | 2 | 0 | 1.7 s | Reached the Project, not the file |
| J06 | Capture an idea | 5 | 2 | 0 | 0 | 3.8 s | Completed |
| J07 | Assign and complete a Task | 7 | 1 | 0 | 0 | 2.8 s | Completed |
| J08 | Prepare and follow up a Meeting | 6 | 2 | 0 | 0 | 1.7 s | Completed |
| J09 | Organise references | 7 | 1 | 0 | 2 | 5.1 s | Completed |
| J10 | Search and AI help | not measured | 1 | 1 | 0 | not measured | Search tested. AI answers not tested: no live key. |
| J11 | Work offline | 5 | 1 | 0 | 0 | 5.2 s | Completed in the browser. App restart while offline and conflicts were not walked through by hand. |
| J12 | Change team access | 5 | 0 | 0 | 1 | 2.5 s | Reached the dialog. Loss of access is covered by the security tests. |
| J13 | Follow a notification | 1 | 0 | 0 | 0 | 1 s | Panel opened. Return to the earlier page is by the back control. |
| J14 | Recover deleted work | 5 | 0 | 0 | 1 | 2.2 s | Completed |
| J15 | Storage becomes unavailable | not measured | not measured | not measured | not measured | not measured | Not tested with real storage. Reviewed from the code and earlier evidence. |
| J16 | Work on a phone | 4 | 0 | 0 | 0 | 1.2 s | Completed in browser emulation. No native app exists. |
| J17 | Run the Organisation | 4 | 1 | 0 | 1 | 1.4 s | Completed |
| J18 | Subscription and AI usage | 2 | 0 | 0 | 0 | 1.4 s | Subscription shown. AI usage missing. |
| J19 | Move an Event | not measured | not measured | not measured | not measured | not measured | Blocked for title and details, and for keyboard users |
| J20 | Close a finished Project | 2 | 0 | 0 | 0 | not measured | Completed without any message |

## J01 First-time studio owner

- **Person and start:** New Owner. Signed out, no account.
- **Goal:** Start working in a new studio.
- **Steps today:** Create account → Create Organisation → Home
- **Friction:** Home does not say what comes next. The name is not asked.
- **Words that may confuse:** Organisation, Connections
- **Likely mistake:** Searching an empty workspace
- **Recovery:** None needed
- **Recommendations:** [UX-007](../14-RECOMMENDATIONS/RECOMMENDATIONS-WITH-OPTIONS.md#ux-007), [UX-002](../14-RECOMMENDATIONS/RECOMMENDATIONS-WITH-OPTIONS.md#ux-002)

## J02 New invited employee

- **Person and start:** Employee. Has an invitation.
- **Goal:** Reach assigned work.
- **Steps today:** Open invitation → Sign in → Accept → Home → My Work → Tasks
- **Friction:** Nothing on Home says which Projects are shared.
- **Words that may confuse:** Teams, access
- **Likely mistake:** Asking a lead for the Project
- **Recovery:** An expired link says to ask for a new one
- **Recommendations:** [UX-007](../14-RECOMMENDATIONS/RECOMMENDATIONS-WITH-OPTIONS.md#ux-007)

## J03 Returning employee

- **Person and start:** Employee. Signed in, on Home.
- **Goal:** See today’s work.
- **Steps today:** Home → My Work → Tasks
- **Friction:** Low.
- **Words that may confuse:** None
- **Likely mistake:** None seen
- **Recovery:** Not needed
- **Recommendations:** None

## J04 Create and manage a Project

- **Person and start:** Owner. On Projects, no storage connected.
- **Goal:** Create a Project.
- **Steps today:** + New Project → Type name → Create is disabled → Connect Storage → Settings page, name lost
- **Friction:** The flow ends in Settings and the name must be typed again.
- **Words that may confuse:** Connections, storage
- **Likely mistake:** Thinking the button is broken
- **Recovery:** Start again after connecting
- **Recommendations:** [UX-002](../14-RECOMMENDATIONS/RECOMMENDATIONS-WITH-OPTIONS.md#ux-002), [UX-001](../14-RECOMMENDATIONS/RECOMMENDATIONS-WITH-OPTIONS.md#ux-001)

## J05 Find a drawing by browsing

- **Person and start:** Project lead. On Home.
- **Goal:** Open drawing A-101.
- **Steps today:** Projects → Project → Find the row → Double-click
- **Friction:** Low. A browser cannot open the file.
- **Words that may confuse:** Work Space
- **Likely mistake:** Double-click in a browser
- **Recovery:** A message explains the desktop app
- **Recommendations:** [UX-029](../14-RECOMMENDATIONS/RECOMMENDATIONS-WITH-OPTIONS.md#ux-029)

## J05b Find a drawing by search

- **Person and start:** Project lead. Any page.
- **Goal:** Open drawing A-101.
- **Steps today:** Ctrl+K → Type A-101 → Enter → Open Project → Look for the file again
- **Friction:** The result does not lead to the file.
- **Words that may confuse:** “Open Project” on a file
- **Likely mistake:** Opening the wrong revision
- **Recovery:** Browse by hand
- **Recommendations:** [UX-004](../14-RECOMMENDATIONS/RECOMMENDATIONS-WITH-OPTIONS.md#ux-004)

## J06 Capture an idea

- **Person and start:** Project lead. In a Project.
- **Goal:** Save a Note.
- **Steps today:** Overview → Notes → New Note → Title → Text → Saved by itself
- **Friction:** A Note needs a Project, so an idea from another page takes navigation first.
- **Words that may confuse:** Note, Category
- **Likely mistake:** Closing before the save message
- **Recovery:** Autosave
- **Recommendations:** [UX-009](../14-RECOMMENDATIONS/RECOMMENDATIONS-WITH-OPTIONS.md#ux-009)

## J07 Assign and complete a Task

- **Person and start:** Project lead. On Tasks.
- **Goal:** Give a Task to a colleague and finish it.
- **Steps today:** + New Task → Title → Assignee → Due date → Create → Open → Complete
- **Friction:** The panel must be opened for each Task.
- **Words that may confuse:** Done, Complete
- **Likely mistake:** Scrolling past Create
- **Recovery:** Escape asks before discarding
- **Recommendations:** [UX-009](../14-RECOMMENDATIONS/RECOMMENDATIONS-WITH-OPTIONS.md#ux-009), [UX-020](../14-RECOMMENDATIONS/RECOMMENDATIONS-WITH-OPTIONS.md#ux-020)

## J08 Prepare and follow up a Meeting

- **Person and start:** Project lead. On Meetings.
- **Goal:** Record minutes and create a Task.
- **Steps today:** Open Meeting → Minutes → Type → Related Tasks → New Task → Create
- **Friction:** Minutes are typed first and then typed again as a Task.
- **Words that may confuse:** Minutes, Agenda
- **Likely mistake:** Leaving before autosave
- **Recovery:** Autosave
- **Recommendations:** [UX-009](../14-RECOMMENDATIONS/RECOMMENDATIONS-WITH-OPTIONS.md#ux-009)

## J09 Organise references

- **Person and start:** Designer. On Boards.
- **Goal:** Place a Project record on a Board.
- **Steps today:** New Board → Name → Create → Add record → Choose → Add
- **Friction:** About 20 tools compete with “Add record”.
- **Words that may confuse:** CWOS Record, Studio
- **Likely mistake:** Drawing a shape by accident
- **Recovery:** Undo in the editor
- **Recommendations:** [UX-011](../14-RECOMMENDATIONS/RECOMMENDATIONS-WITH-OPTIONS.md#ux-011)

## J10 Search and AI help

- **Person and start:** Any member. On Home.
- **Goal:** Get an answer with its source.
- **Steps today:** Type → Enter → Read result → Open source
- **Friction:** Questions get no match and no explanation.
- **Words that may confuse:** Ask, Search
- **Likely mistake:** Trusting an empty answer
- **Recovery:** Try other words
- **Recommendations:** [UX-004](../14-RECOMMENDATIONS/RECOMMENDATIONS-WITH-OPTIONS.md#ux-004), [UX-006](../14-RECOMMENDATIONS/RECOMMENDATIONS-WITH-OPTIONS.md#ux-006), [UX-025](../14-RECOMMENDATIONS/RECOMMENDATIONS-WITH-OPTIONS.md#ux-025)

## J11 Work offline

- **Person and start:** Project lead. Project open, connection lost.
- **Goal:** Keep working.
- **Steps today:** Work Space stays open → Add a Task → Saved on this device → Back online → Synced
- **Friction:** Low. The message is clear.
- **Words that may confuse:** Sync
- **Likely mistake:** Clearing browser data
- **Recovery:** A message warns that a browser may clear it
- **Recommendations:** None

## J12 Change team access

- **Person and start:** Owner. In a Project.
- **Goal:** Link a Team.
- **Steps today:** More → Team → Link Team → Choose Team and access → Link
- **Friction:** Team is hidden under More.
- **Words that may confuse:** Linked Team, Full Access
- **Likely mistake:** Expecting a Team to grant Full Access
- **Recovery:** The dialog says it never does
- **Recommendations:** [UX-012](../14-RECOMMENDATIONS/RECOMMENDATIONS-WITH-OPTIONS.md#ux-012)

## J13 Follow a notification

- **Person and start:** Project lead. Any page.
- **Goal:** Act on an alert.
- **Steps today:** Bell → Notification → Record
- **Friction:** No way to postpone.
- **Words that may confuse:** None
- **Likely mistake:** Marking read and forgetting
- **Recovery:** Read items stay listed
- **Recommendations:** [UX-023](../14-RECOMMENDATIONS/RECOMMENDATIONS-WITH-OPTIONS.md#ux-023)

## J14 Recover deleted work

- **Person and start:** Project lead. On Tasks.
- **Goal:** Delete and restore a Task.
- **Steps today:** Menu → Delete → Confirm → View → Trash → Restore
- **Friction:** No Undo after the delete.
- **Words that may confuse:** Trash, Recently deleted
- **Likely mistake:** Not finding Trash under View
- **Recovery:** Trash keeps it for 30 days
- **Recommendations:** [UX-020](../14-RECOMMENDATIONS/RECOMMENDATIONS-WITH-OPTIONS.md#ux-020), [UX-026](../14-RECOMMENDATIONS/RECOMMENDATIONS-WITH-OPTIONS.md#ux-026)

## J15 Storage becomes unavailable

- **Person and start:** Project lead. Folder disconnected.
- **Goal:** Know what is affected.
- **Steps today:** Open Project → See state → Reconnect
- **Friction:** Unknown until tested with a real share.
- **Words that may confuse:** Connections
- **Likely mistake:** Removing the source instead of reconnecting
- **Recovery:** Distinct Remove and Delete verbs
- **Recommendations:** [UX-002](../14-RECOMMENDATIONS/RECOMMENDATIONS-WITH-OPTIONS.md#ux-002)

## J16 Work on a phone

- **Person and start:** Project lead. Phone browser, 390 px.
- **Goal:** Check a drawing and a Task.
- **Steps today:** Menu → Tasks → Task
- **Friction:** Work Space headers are hard to read. Tabs take three rows.
- **Words that may confuse:** “Menu”
- **Likely mistake:** Tapping the wrong small tab
- **Recovery:** Back
- **Recommendations:** [UX-022](../14-RECOMMENDATIONS/RECOMMENDATIONS-WITH-OPTIONS.md#ux-022), [UX-012](../14-RECOMMENDATIONS/RECOMMENDATIONS-WITH-OPTIONS.md#ux-012)

## J17 Run the Organisation

- **Person and start:** Owner. On People.
- **Goal:** Invite a member.
- **Steps today:** Manage Members → Invite → Email → Send
- **Friction:** Managing is a separate mode.
- **Words that may confuse:** Manage Members, Former Members
- **Likely mistake:** Red buttons on each row
- **Recovery:** Removal is confirmed
- **Recommendations:** [UX-019](../14-RECOMMENDATIONS/RECOMMENDATIONS-WITH-OPTIONS.md#ux-019)

## J18 Subscription and AI usage

- **Person and start:** Owner. On Home.
- **Goal:** Know plan and AI cost.
- **Steps today:** Organisation Settings → Subscription & Billing
- **Friction:** No AI information. Payment was not tested: no live key.
- **Words that may confuse:** Seats, credits
- **Likely mistake:** Assuming AI is unlimited
- **Recovery:** Contact the Owner
- **Recommendations:** [UX-024](../14-RECOMMENDATIONS/RECOMMENDATIONS-WITH-OPTIONS.md#ux-024)

## J19 Move an Event

- **Person and start:** Project lead. On Schedule.
- **Goal:** Change the time or title.
- **Steps today:** Drag in the calendar → Title cannot change
- **Friction:** Delete and create again.
- **Words that may confuse:** Event, Meeting
- **Likely mistake:** Losing participants
- **Recovery:** None
- **Recommendations:** [UX-003](../14-RECOMMENDATIONS/RECOMMENDATIONS-WITH-OPTIONS.md#ux-003)

## J20 Close a finished Project

- **Person and start:** Owner. On Projects.
- **Goal:** Archive a Project.
- **Steps today:** Menu → Archive → Row vanishes
- **Friction:** No warning, message or Undo.
- **Words that may confuse:** Archive, Trash
- **Likely mistake:** Archiving a live Project
- **Recovery:** Archived filter
- **Recommendations:** [UX-001](../14-RECOMMENDATIONS/RECOMMENDATIONS-WITH-OPTIONS.md#ux-001)
