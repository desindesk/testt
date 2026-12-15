# 04 — Independent product design and usability review · 2026-12-11

**Scope.** This is a review only; no code was changed. I used the running web app (local harness, 1440×900, plus 390×844 and dark mode) with realistic studio data entered through the app's own API: 5 Projects in 2 Sections, a NAS Work Space with nested drawing, model and visual folders, Stage/Progress/Reference values, 5 Tasks, 3 Notes, 2 Meetings, 1 Event, 3 Contacts, a Board, a Team and a pending invitation. Desktop-only behaviour comes from the packaged-app runs in [02](02-EVIDENCE-AND-COVERAGE.md). Screenshots are in [evidence/design-review/](evidence/design-review/).

**How to read it.** Priority runs from **Critical** (breaks trust or a core workflow) through **High** (daily friction for most users) and **Medium** (noticeable quality gap) to **Low** (polish). Effort: **S** < 1 day, **M** 1–3 days, **L** > 3 days, for one engineer who knows the codebase. **[Spec Δ]** marks a recommendation that departs from the current Product/UX specification and needs your decision.

One caveat: the harness API process predates the Dashboard counting fix (AUD-05), so screenshot 18 shows the old wrong count. The layout and design comments still apply.

---

## 1. Overall assessment

Creative Work OS has a **sound core idea and a calm visual base**. The shell, the Work Space table, Projects and Tasks feel intentional and studio-appropriate. The product does not look like an admin template.

It does **not yet feel like one cohesive premium workspace.** It feels like a well-designed core plus a ring of modules built at different times to different standards. You can see the seams:

- **Three different button systems.** Blue primary ("+ New Task", "+ New Project"), black primary ("+ New Meeting", "+ New Event", "Week", "Calendar"), and native unstyled OS buttons (Meeting workspace, the Schedule preview, Dashboard). The native ones turn bright white in dark mode ([26](evidence/design-review/26-dark-meeting.jpg)).
- **Engineering language shown to users.** "MOBILE-01 validation gate", "Capacitor native SQLite", "IndexedDB supported: true · Persisted grant: false", "guidance for MVP workflows", "(global shell displays Organisation Name alone)". This is the single biggest professional-quality problem.
- **Home and My Work don't tell you anything about your day.** With overdue work and meetings this week, Home is a launcher with empty space ([01](evidence/design-review/01-home.jpg)).
- **Several key records are dead ends.** A Meeting can't be edited or reached from Schedule; Overview Project Documents has no add action.

**Verdict (independent, subjective):**

| Area | Rating | One-line reason |
| --- | --- | --- |
| Visual foundation (type, colour, spacing in the shell) | Good | Calm, restrained, legible |
| Visual consistency across modules | Weak | Three button systems, native controls, mixed toggle styles |
| Information architecture | Fair | Clear top-level structure, but duplicated lists and a sidebar that follows you everywhere |
| Core workflows (Projects → Work Space → Tasks) | Good | Fast, few clicks, honest states |
| Coordination workflows (Schedule, Meetings) | Weak | A calendar without a time grid; Meeting workspace incomplete |
| Copy and terminology | Weak | Accurate, but often specification text |
| Accessibility basics | Fair | Visible focus and named controls; no skip link; native date inputs; mobile tables clip |
| Feature quality overall | Fair → Good | Depth is real; finish is uneven |

**Recommended design direction:** *"Quiet desk, loud signal."* Keep the calm minimal shell, but make every surface answer **"what needs me, in which Project, today?"** before showing structure. Unify on one component system (the existing `@cwos/ui` tokens and `Button`), strip all engineering language, and make the Project the unit of navigation (the header carries Project actions; the sidebar is about *me*, not a second Projects list).

---

## 2. Page-by-page review

### 2.1 Home ([01](evidence/design-review/01-home.jpg))

1. **Works.** No dashboard clutter; the Ask/Search field is prominent; six clear destinations; Organisation name is the identity.
2. **Problems.** About 70% of the screen is empty even when the user has an overdue Task and two Meetings this week. The dock repeats the global nav one click away. Nothing signals overdue work, today's meetings or unread notifications except the bell.
3. **Improve.** Below the dock, add one quiet **"Today"** strip with at most three lines: overdue or due-today Tasks, the next Meeting, unread @mentions. Each line is one link. Show nothing when there is nothing.
4. **Simplify.** Dock labels are fine; drop the duplicate "Organisation Settings" two-line wrap by shortening the label to "Settings".
5. **Remove.** Nothing.
6. **Add.** A "Recent Projects" row (last 4 opened), shown only once the user has opened Projects.
7. **Redesign.** Search → dock → *Today* (≤ 3 rows) → *Recent* (≤ 4 chips). It still fits above the fold, with no widgets and no configuration.
8. **Why.** Studio staff open the app to resume work, not to browse modules. Today Home costs an extra click on every launch.
9. **Benefit.** One-click resume; overdue work is never invisible.
10. **High · M.** [Spec Δ: changes the locked minimal Home layout.]

### 2.2 Global shell and sidebar (all screenshots)

1. **Works.** Org name at left, four-item top nav, bell, avatar menu; the active tab underline is clear; the focus ring is clearly visible.
2. **Problems.**
   - The **My Work sidebar appears on every destination**: Projects, People, Contacts, Settings, Profile, Help ([21](evidence/design-review/21-people.jpg), [23](evidence/design-review/23-org-settings-general.jpg)). On People, the left rail lists Projects and Boards, which is unrelated context.
   - On People, Contacts and Settings, **no top-nav item is highlighted**, so the user loses their place.
   - The sidebar repeats the full Project hierarchy, which is also the main content of My Projects and Projects ([02](evidence/design-review/02-my-projects.jpg), [13](evidence/design-review/13-projects.jpg)).
   - The "Hide My Work sidebar" text button sits inside the content area, above every page title.
   - The floating Ask bar overlaps the bottom of tables, menus and side panels ([04](evidence/design-review/04-task-detail.jpg), [15](evidence/design-review/15-work-space-file-menu.jpg)).
   - There is no skip-to-content link; keyboard users tab through every sidebar Project first.
3. **Improve.** Show the My Work sidebar only under My Work. Replace the text toggle with a collapse chevron at the sidebar's top edge. Reserve bottom padding equal to the Ask bar height, or dock the Ask bar into the top bar on non-Home pages.
4. **Simplify.** Sidebar = My Projects (collapsible, max 7 with "Show all") · Boards · Tasks · Schedule · Meetings · Pinned.
5. **Remove.** The Project tree from the sidebar when the user is already on Projects.
6. **Add.** A skip link; ⌘/Ctrl-K focuses Ask/Search.
7. **Redesign.** The top bar gets a compact search field (⌘K) on non-Home pages, replacing the floating bottom composer. The Dashboard keeps its large field.
8. **Why.** A floating composer that covers content is a recurring cost, and context-free sidebars dilute wayfinding.
9. **Benefit.** No hidden rows, clearer "where am I", fewer keystrokes.
10. **High · M.** [Spec Δ: UX places Ask/Search bottom-anchored on non-Home pages.]

### 2.3 My Work › My Projects ([02](evidence/design-review/02-my-projects.jpg)) and Projects ([13](evidence/design-review/13-projects.jpg))

1. **Works.** Sections group Projects in a studio-like way; rows are compact; the Active/Archived/Trash tabs are clear.
2. **Problems.**
   - The two pages look **almost identical**, and the difference ("involved in" vs "all accessible") is never explained.
   - Rows carry **no information**: a generic icon and a name only. Nothing shows stage, open Tasks, next Meeting or last activity.
   - On Projects, the always-visible "New section…" input and per-Section "+ Subsection ↑ ↓ ⋯" put admin controls in prime space.
   - There is no search or filter. A studio with 60 Projects will scroll.
   - The row menu offers only Move… / Archive / **Delete**; the dialog then says "Move to Trash" ([28](evidence/design-review/28-delete-confirm.jpg)).
3. **Improve.** Each row shows a small project thumbnail (from About or a file) plus up to three quiet facts: *Next: Design review 14 Dec · 3 open Tasks (1 overdue) · edited 2h ago*.
4. **Simplify.** Move Section management into a "Manage sections" mode (one button), with drag-to-reorder instead of ↑ ↓.
5. **Remove.** The persistent "New section…" field.
6. **Add.** Filter-as-you-type above the list; row menu items Rename, Pin, Open Dashboard, Copy link; the menu label "Move to Trash".
7. **Redesign.** Merge the two pages into **Projects** with a segmented filter **Mine · All · Archived · Trash** (default *Mine*). My Work's sidebar keeps "My Projects" as a shortcut into Projects › Mine.
8. **Why.** Two near-identical lists double the learning cost and split Project actions.
9. **Benefit.** One place to find any Project, with enough signal to choose which needs attention.
10. **High · M.** [Spec Δ: My Projects is the locked default My Work destination.]

### 2.4 My Work › Tasks ([03](evidence/design-review/03-my-tasks.jpg)), Task detail ([04](evidence/design-review/04-task-detail.jpg)), New Task ([05](evidence/design-review/05-new-task.jpg))

1. **Works.** A clear table; overdue in red; the side-panel detail keeps list context; Priority colour is restrained; creation needs only a Title.
2. **Problems.**
   - Default grouping by Status ("Not Started 4") is the least useful view for personal work. Due date matters most.
   - The **Assignee column always shows "me"** on My Tasks, which is redundant.
   - The panel uses a native `<select>` for Status and Priority and native date inputs showing "dd-mm-yyyy", while the list shows "9 Dec". "Overdue · 9 Dec" appears twice.
   - The **Project** field is a plain dropdown, so moving a Task to another Project is one mis-click away.
   - The **New Task form shows 8 fields at once** and lists every Team and Member as checkboxes, which won't scale past about 15 people.
   - "Close" is plain text at the panel's top-left.
3. **Improve.** Default My Tasks grouping: **Overdue · Today · This week · Later · No date**. Use the house date picker with relative input ("fri", "next week") and the same date format everywhere.
4. **Simplify.** New Task becomes a single inline row ("Add a task…", Enter to create) with optional chips for Due, Project, Assignee and Priority. The full form only on "More options".
5. **Remove.** The Assignee column on My Tasks (keep it on Project Tasks).
6. **Add.** A checkbox to complete a Task directly from the list (status stays available in the panel); keyboard shortcuts (N new, X complete, ↑/↓ move).
7. **Redesign.** The panel header shows Title, then a one-line chip row (Status · Due · Priority · Project · Assignees), then Description, then Comments. Comments are visible without scrolling under the Ask bar.
8. **Why.** Designers capture tasks mid-conversation; eight fields discourage capture, so tasks stay in sketchbooks.
9. **Benefit.** Faster capture, fewer mistakes, and a list that shows what to do next.
10. **High · M.**

### 2.5 My Work › Schedule ([06](evidence/design-review/06-schedule-week-empty.jpg), [07](evidence/design-review/07-schedule-week.jpg), [08](evidence/design-review/08-schedule-event-preview.jpg))

1. **Works.** Month/Week/Agenda switch; type and Project filters; Calendar/Reminders split; "+" per day.
2. **Problems.**
   - **Week view has no time grid.** Days are boxes, so a 10:00 and a 16:00 meeting look the same and there is no sense of free time.
   - Headers are **raw ISO dates** ("2026-12-14") with no weekday names; **today is not highlighted**.
   - **Event cards don't show the Project**, the key studio dimension.
   - The **toolbar packs about 10 controls into one row** with mixed black filled, outlined and native styles.
   - The preview panel uses native unstyled "Close" / "Show more" buttons and squeezes the grid. "Show more" reveals only Organiser, "Cancel item" and "Delete".
   - There is **no Edit** and **no route into the Meeting workspace**.
3. **Improve.** Week view becomes a real hour grid (08:00–19:00 visible, scrollable) with headers "Mon 14", today tinted. Each card shows title, time range and a Project colour dot plus short name.
4. **Simplify.** Toolbar: `‹ Today ›  Dec 14–20` on the left; `Week ▾` (Month/Week/Agenda) and a single `Filter ▾` (types, Projects, cancelled, declined) on the right; one `+ New ▾` (Event / Meeting).
5. **Remove.** Separate "+ New Event" and "+ New Meeting" buttons; the "Cancel item" wording (use "Cancel event…").
6. **Add.** A preview popover with **Open**, **Edit**, Join link, Location; drag to reschedule.
7. **Redesign.** Click a card for a popover (title, when, Project, participants, Open/Edit). Click "Open" for the Meeting workspace or the Event detail.
8. **Why.** People judge a calendar by "when am I free?". Without a time grid the view can't answer that.
9. **Benefit.** Schedule becomes usable as the primary calendar, not just a list.
10. **Critical** (no path to edit or open a Meeting) **· L** for the time grid, **S** for edit/open links.

### 2.6 My Work › Meetings ([09](evidence/design-review/09-meetings-list.jpg)) and Meeting workspace ([10](evidence/design-review/10-meeting-workspace.jpg), dark [26](evidence/design-review/26-dark-meeting.jpg))

1. **Works.** The list groups Upcoming/Past with Project and participant count; Agenda/Minutes/Related Tasks is the right content model.
2. **Problems.**
   - The workspace is built from **native unstyled buttons** ("← Back to Meetings", "Open in Schedule", "Cancel Meeting", "Delete"), which turn glaring white in dark mode.
   - The **Agenda is a plain monospace textarea** while Notes and About use the rich editor.
   - **Agenda and Minutes are separate tabs**, so you can't see the agenda while minuting.
   - **No way to edit** date, time, location, link or participants, and **no "Send invitation"** action.
   - "Attachments (0)" and "Related (0)" have **no add buttons**.
   - The destructive "Delete" sits beside routine actions.
   - There is no save status.
3. **Improve.** Use the shared RichTextEditor for Agenda and Minutes with autosave status ("Saved · 10:42").
4. **Simplify.** A single document: Agenda section on top, **Minutes** below (pre-filled with Agenda headings when the meeting starts), and Decisions/Actions inline (`/task` creates a Related Task).
5. **Remove.** The Agenda/Minutes tabs; "Open in Schedule" (replace with a date link in the header).
6. **Add.** Header actions **Edit details** · **Send invitations** (state-aware: "Send update" after changes) · ⋯ (Cancel meeting, Delete); add buttons for Attachments and Related.
7. **Redesign.** The header holds the title, when, Project, participants (avatars) and primary actions. The body is one Agenda → Minutes document. The right rail holds Related Tasks, Attachments and Related records.
8. **Why.** Meetings are where studio decisions happen. Tabs and plain text discourage capturing decisions where they're made.
9. **Benefit.** Decisions and actions recorded live, with a traceable link to Tasks.
10. **Critical · M** (edit and invitations are core; visual parity is S).

### 2.7 My Work › Boards ([11](evidence/design-review/11-board-empty.jpg), [12](evidence/design-review/12-board-add-items.jpg)) and Pinned

1. **Works.** The concept is right: private Boards that reference real files without copying. Add Items is a universal picker with search and categories. The empty states are clear.
2. **Problems.**
   - The picker copy says "choose one of the **twelve** Browse categories" while showing **13** chips.
   - The title "ADD ITEMS" is uppercase, unlike other dialogs.
   - The 13 chips give a wall of equal choices.
   - The Stacked/Grid toggle is blue-filled, while the Schedule toggles are black.
   - Pinned was only seen empty in this test (its empty state lists what can be pinned); I did not evaluate it with content.
3. **Improve.** In the picker, lead with Search and **Recent** items. Collapse the categories to 5 (Projects, Files, Notes, Tasks & Meetings, People & Contacts) with sub-filters.
4. **Simplify.** One toggle style across the app.
5. **Remove.** The count from the copy ("choose a category").
6. **Add.** "Add to Board…" in every file, Note and Task ⋯ menu (the Work Space file menu has Pin but no Add to Board, so curation must start from the Board).
7. **Redesign.** Make Boards visual by default: thumbnails for image and PDF files, a Grid layout as default for reference Boards.
8. **Why.** Boards serve precedent and reference gathering, which is visual work.
9. **Benefit.** Faster curation from wherever the user finds the item.
10. **Medium · M.**

### 2.8 Project shell, header and tabs ([14](evidence/design-review/14-work-space.jpg))

1. **Works.** Work Space as default; seven clear destinations; Dashboard as a separate button; More holds Team and Contacts.
2. **Problems.**
   - The header carries only the name and "Project Dashboard". There are **no Project-level actions** (Pin, Copy link, Archive, Settings), and no client, stage or status.
   - On mobile the **tabs wrap onto three rows** ([27](evidence/design-review/27-mobile-work-space.jpg)).
   - Every tab label repeats "Project" (Project Tasks, Project Schedule, Project Meetings, Project Library) inside a Project.
3. **Improve.** Header: name · optional subtitle (client / current stage) · `Dashboard` · `⋯` (Pin, Copy link, Rename, Archive, Export Project Data).
4. **Simplify.** Tab labels inside a Project: Work Space · Overview · Tasks · Schedule · Meetings · Library · Team · Contacts. Context already says "Project". [Spec Δ: UX naming]
5. **Remove.** The "More" menu if Team and Contacts fit as tabs at ≥ 1280 px; keep More only for narrow widths.
6. **Add.** Horizontally scrollable tabs on narrow screens.
7. **Redesign.** As above.
8. **Why.** Repeated prefixes add reading cost, and Project-level actions are currently scattered or missing.
9. **Benefit.** A cleaner header, less hunting.
10. **High · S.**

### 2.9 Work Space ([14](evidence/design-review/14-work-space.jpg), [15](evidence/design-review/15-work-space-file-menu.jpg), dark [25](evidence/design-review/25-dark-work-space.jpg), mobile [27](evidence/design-review/27-mobile-work-space.jpg))

1. **Works.** The product's best screen. The real folder hierarchy, Stage and Progress pills, Reference numbers, detected Application and inline Stage picker with "Clear (Not set)" all fit how studios actually track drawings. Dark mode is solid.
2. **Problems.**
   - **The column header repeats for every folder**, and each header shows permanent "← →" move arrows and "|" resize handles. That is a lot of chrome for little data.
   - **"Add description…" placeholder in every row** creates visual noise.
   - **No file-type icons or thumbnails**, no Modified date and no Size, which studios use constantly ("latest set?").
   - The ⋯ menu has **11 flat items** with near-duplicates (Move to… / Cut, Copy to… / Copy), a slash label ("Show in Folder / Open in storage"), no separators, and it **opens downward behind the Ask bar** near the bottom.
   - **Mobile clips the table** (Progress unreachable).
   - Folder rows use tiny "▾" bullets and weak indentation.
3. **Improve.** **One sticky header** for the whole table; folder rows become group headers spanning the width with an indent guide. Column move and resize appear on hover or in "View ▸ Columns".
4. **Simplify.** Empty description cells show nothing (the edit affordance on hover). Menu groups: *Open · Details* | *Rename · Move… · Copy…* | *Pin · Add to Board · Copy link* | *Show in folder · Hide from Work Space* | *Delete from storage…*. Cut/Copy stay as keyboard shortcuts only.
5. **Remove.** The per-folder repeated headers; the always-visible arrows.
6. **Add.** File icons (DWG, RVT, PDF, PSD, SKP), a **Modified** column (default on), multi-select checkboxes on hover, bulk Stage/Progress edit, and "Filter: Stage / Progress" chips above the table. On mobile, collapse rows to cards (name, Stage, Progress).
7. **Redesign.** A sticky header plus grouped folder rows plus a hover toolbar per row (Open, Details, ⋯). Menus flip upward near the viewport bottom.
8. **Why.** A drawing register is scanned vertically. Repeated headers and permanent controls break the scan, and the missing Modified date is the most common question.
9. **Benefit.** Faster scanning of 100+ drawings, safer bulk updates, a usable phone view on site.
10. **High · M** (sticky header, menu grouping, icons, Modified); **Medium · M** (mobile cards, bulk edit).

### 2.10 Overview: About, Notes, Documents ([16](evidence/design-review/16-overview.jpg), [17](evidence/design-review/17-note-editor.jpg))

1. **Works.** A clean three-section page; About renders rich text; the Notes preview shows the latest five; the Note editor is simple, with Category and Attachments.
2. **Problems.**
   - **Engineering text in the footer of every Overview and Note page:** "Browser IndexedDB is subject to browser quota eviction and private-mode limits (MOBILE-01 validation gate)…"
   - **No autosave indicator** in the Note editor.
   - Note rows show only a date: no author, no first line.
   - "Project Documents: No Project Documents connected yet." with **no add action** (only "View all").
   - The editor toolbar uses text labels ("H2 H3 B I • List 1. List Link").
   - Category is a native select.
3. **Improve.** A save status beside the title ("Saved" / "Saving…" / "Saved on this device · syncing").
4. **Simplify.** The toolbar becomes icons with tooltips, shown on focus.
5. **Remove.** The engineering footer (move it to an internal diagnostics page).
6. **Add.** Author and last editor on Notes; an "+ Add documents" action in the empty Documents section; a "Pin" action on Notes.
7. **Redesign.** Two columns on wide screens: About on the left (the project brief, always visible); Notes and Documents stacked on the right.
8. **Why.** Users must trust autosave before they write. Engineering text erodes confidence in a paid product.
9. **Benefit.** Confidence and clarity at no feature cost.
10. **Critical** (remove engineering text) **· S**; **High** (save status) **· S**.

### 2.11 Project Dashboard ([18](evidence/design-review/18-dashboard.jpg))

1. **Works.** The right sections in the right order (Ask → Up Next → Work Space → Tasks + Responsibility); factual, with no AI noise.
2. **Problems.**
   - **Pie charts are the wrong chart here.** With one bucket they become a single-colour disc that says nothing. The same colour means different things in the two charts (blue = "Not Started" in Progress and "Not set" in Stage).
   - Native unstyled "Ask / Search", "Project Schedule →" and "Open" buttons.
   - "Responsibility · Project Team · 0 members" appears directly above a member row.
   - "1 active Tasks" (plural).
   - The Dashboard replaces the tabs, so you need "← Back to Project".
3. **Improve.** Replace both pies with **one stacked horizontal bar per distribution**, ordered by workflow (Not Started → Complete → Not set). Use one semantic palette: neutral grey for Not set, then a single hue ramp for progress; Stages get a categorical palette that never reuses Progress colours.
4. **Simplify.** Tasks as four number tiles (Overdue, Due this week, Unassigned, High priority) with the total in the heading.
5. **Remove.** The "Hide chart" toggles (a bar is compact enough).
6. **Add.** "Last updated" freshness on Work Space figures; click-through on Task metrics (open defect AUD-21).
7. **Redesign.** Make Dashboard a **tab** ("Dashboard") rather than a mode that hides the tabs. [Spec Δ: UX §21 keeps Dashboard separate from ordinary destinations]
8. **Why.** Stacked bars show proportion and count at a glance and scale to custom Stages. A separate mode adds back-and-forth navigation.
9. **Benefit.** A readable project health picture in about 3 seconds.
10. **High · M.** [Spec Δ: UX §21.7 mandates pie ≤ 6 buckets and collapsible charts.]

### 2.12 Project Team ([19](evidence/design-review/19-project-team.jpg)) and Project Contacts ([20](evidence/design-review/20-project-contacts.jpg))

1. **Works.** Team clearly separates individually added Members from linked Teams. Contacts is flat and well-organised, with search, Role and Company filters, and sort.
2. **Problems.**
   - Team shows **"Members 0"** when Owners and Admins have inherent Full Access, so **"who can see this project?" is never answered**.
   - Four header actions (+ Add Members, + Add Team, + New Group, Manage Project Access) put three access concepts (Members, Teams, Groups) on one screen; Groups grant no access, which users won't guess.
   - In Contacts, "Project Role:" is **blue like a link** but isn't clickable; cards have no email or phone actions.
3. **Improve.** Team gets an **"Everyone with access (N)"** list first: name, access level, source chip (Owner · Admin · Direct · via Team "Residential Studio").
4. **Simplify.** One "+ Add people or Teams" action with a combined picker; move Groups into a separate "Groups" sub-tab labelled "for organising only, no access".
5. **Remove.** "Manage Project Access" as a separate mode (inline level dropdowns instead).
6. **Add.** In Contacts, mailto/tel icon buttons and "Copy email".
7. **Redesign.** As above.
8. **Why.** Access is a trust question. Studios must be able to answer "can the client consultant see this?" in one look.
9. **Benefit.** Fewer access mistakes; faster consultant contact.
10. **High · M.**

### 2.13 Library and Project Library ([31](evidence/design-review/31-library.jpg))

1. **Works.** One shared component for the Organisation and Project Libraries; List and Gallery; search across nested folders.
2. **Problems.**
   - The empty state ("Add real folders or individual files…") doesn't explain **what the Library is for** or how it differs from Work Space and Project Documents.
   - "Project Library" appears both as the tab and as the page title.
   - "+ Add" is blue here but neutral in Work Space.
3. **Improve.** Empty state: "Your studio's reusable resources: standard details, templates, material specs. Files stay where they are; copying into a Project creates an independent copy." Add a short illustration-free example list.
4. **Simplify.** Drop the duplicate page title under the tab.
5. **Remove.** Nothing.
6. **Add.** Gallery as the default for image-heavy folders (remember per folder).
7. **Redesign.** Not needed beyond consistency.
8. **Why.** The three file areas (Work Space, Project Documents, Libraries) are the product's hardest concept; empty states are where it's learned.
9. **Benefit.** Fewer misplaced files; correct mental model.
10. **High · S.**

### 2.14 People ([21](evidence/design-review/21-people.jpg)) and Manage Members ([22](evidence/design-review/22-manage-members.jpg))

1. **Works.** Members and Teams are cleanly separated; the Primary Owner badge; a clear subtitle distinguishing Members from external Contacts.
2. **Problems.**
   - **Two near-identical screens** (People and Manage Members).
   - The People list shows **no role, designation or Teams**.
   - The **pending invitation is invisible** until you enter Manage Members, and even then the Invitations tab shows no count.
3. **Improve.** One People list with columns Name · Role · Designation · Teams · Status. Admins see inline row actions and an **"Invite"** primary button.
4. **Simplify.** Members / Teams / Invitations (n) / Former tabs on one page.
5. **Remove.** The separate Manage Members mode.
6. **Add.** Resend/Cancel inline on invitation rows; "Last active" for admins.
7. **Redesign.** As above.
8. **Why.** Admin tasks are frequent in growing studios; a mode switch hides state.
9. **Benefit.** Pending onboarding is visible, with fewer clicks.
10. **Medium · M.**

### 2.15 Contacts ([29](evidence/design-review/29-contacts.jpg))

1. **Works.** People/Companies split; search; Archived view; the "+ Add Person" primary action.
2. **Problems.** The rows don't show Projects associated, email or phone; the People/Companies control is a blue pill toggle (a fourth toggle style).
3. **Improve.** Rows: Name · Company · Role/Designation · Projects (chips, max 2 + n) · email icon.
4. **Simplify.** Use the standard tab component for People/Companies.
5. **Remove.** Nothing.
6. **Add.** "Add to Project…" from a Contact row.
7. **Redesign.** None beyond the above.
8. **Why.** Contacts get opened to reach someone quickly.
9. **Benefit.** One-click contact.
10. **Medium · S.**

### 2.16 Organisation Settings ([23](evidence/design-review/23-org-settings-general.jpg))

1. **Works.** Four clear tabs; the Stage configuration is valuable for studios; export is available.
2. **Problems.**
   - The Organisation Name sits in its own card, apart from the "General — Basic Organisation Information (Optional)" card.
   - Section titles repeat "General —" under the General tab.
   - Spec text is exposed: "Organisation Logo: None (global shell displays Organisation Name alone)".
   - Each Stage row has four large buttons (↑ ↓ Deactivate Remove).
3. **Improve.** One "Studio profile" card holding Name, Logo, Website, Email, Phone and Address, with a single Edit → Save/Cancel.
4. **Simplify.** Stages become a drag-sortable list with an inline "Active" switch and a ⋯ menu for Remove.
5. **Remove.** The "General —" prefixes and the parenthetical spec notes.
6. **Add.** A preview of where Stages appear ("shown in Work Space Stage column").
7. **Redesign.** General = Studio profile · Work Space Stages · Data export (bottom).
8. **Why.** Settings pages set the impression of product maturity for the buyer (the Owner).
9. **Benefit.** A faster setup, and a more professional first impression for the purchaser.
10. **Medium · S.**

### 2.17 Profile: Account & Security ([32](evidence/design-review/32-profile-account-security.jpg)) and Preferences ([24](evidence/design-review/24-profile-preferences.jpg))

1. **Works.** Clear tabs; an honest "Verified" badge; per-channel notification preferences; the Light/Dark/System choice.
2. **Problems.**
   - **Six numbered cards** ("1. Email Address & Verification … 6. Account Management") read like a form.
   - A Google-signed-in user is offered "Link Google Sign-in" and "Change Password", and is **never shown which methods are linked**.
   - **A debug panel, "Platform Offline Persistence Status"**, shows IndexedDB flags and gate IDs.
   - It's unclear whether notification checkboxes save immediately.
3. **Improve.** Show "Sign-in methods: Google ✓ (primary) · Email & password: not set up [Add]".
4. **Simplify.** Three cards: Sign-in & security · Sessions · Data & account (Export, Leave, Delete).
5. **Remove.** The numbering; the debug panel.
6. **Add.** A brief "Saved" toast for preference changes.
7. **Redesign.** As above.
8. **Why.** Identity screens must be unambiguous, because wrong actions here lock people out.
9. **Benefit.** Fewer support requests, higher trust.
10. **Critical** (debug panel) **· S**; **High** (linked methods) **· S**.

### 2.18 Help & Guides ([30](evidence/design-review/30-help.jpg))

1. **Works.** Searchable; cards link to the right destination.
2. **Problems.** The copy is specification text: "Optional, reopenable guidance for MVP workflows", "Entering a Project opens Work Space first unless a direct deep link targets another view". Every card is labelled "(OPTIONAL)".
3. **Improve.** Rewrite as task-based guides: "Connect your studio drives", "Track drawing progress", "Run a design review meeting", "Share a Project with a consultant".
4. **Simplify.** Remove the "(OPTIONAL)" labels.
5. **Remove.** The internal terms (MVP, deep link).
6. **Add.** Contextual "?" links from empty states into the matching guide.
7. **Redesign.** None.
8. **Why.** Help is read during confusion; jargon compounds it.
9. **Benefit.** Self-serve onboarding.
10. **High · S** (copy only).

### 2.19 Notifications and Search

- **Notifications panel** (opened during the earlier audit; not in this screenshot set): All/Unread plus View All is clean. **Add** a "Mark all read" in the panel header and group by Project. **Medium · S.**
- **Search:** typing a Project name returns "No matching project notes" (open defect AUD-20). It **must** match Projects, Meetings, Members and file names first, show grouped results (Projects · Files · Tasks · Notes · People), and use correct scope copy. **Critical · M.**

### 2.20 Pre-home (sign in and sign up; packaged evidence [00](evidence/packaged-app/flow-00-entry.png))

1. **Works.** Short, honest, with a clear identity-only notice for Google and Microsoft.
2. **Problems.** Provider sign-up implies Terms consent with no notice (AUD-23). Desktop email sign-in runs in the in-window form while Google and Microsoft use the browser (AUD-24).
3. **Improve.** Add one line under the provider buttons in sign-up mode: "By continuing you agree to the Terms and Privacy Policy".
4. **Simplify.** Nothing more.
5. **Remove.** Nothing.
6. **Add.** Nothing.
7. **Redesign.** None.
8. **Why.** Legal clarity.
9. **Benefit.** Compliant consent.
10. **High · S.**

---

## 3. Feature-by-feature summary

| Feature | Biggest gap | Top recommendation | Priority |
| --- | --- | --- | --- |
| Search | Misses Project names, Meetings, Members | Grouped results with Projects first | Critical |
| Meetings | Can't edit or invite; tabs split Agenda/Minutes | One document plus Edit details and Send invitations | Critical |
| Copy and trust | Engineering text in UI | Remove; plain-language pass | Critical |
| Schedule | No time grid, no Project on cards, no open/edit | Hour grid; popover with Open/Edit | High (grid) / Critical (open/edit) |
| Work Space | Repeated headers, no Modified/icons, clipped menus | Sticky header, grouped menu, icons, Modified | High |
| Tasks | Heavy creation; status-first grouping | Inline quick-add; due-date grouping | High |
| Projects | Duplicate lists, information-free rows | Single Projects page with Mine/All; row facts | High |
| Project Team | Access not visible | "Everyone with access" with source chips | High |
| Dashboard | Pies, colour reuse, native buttons | Stacked bars, one palette | High |
| Home | Says nothing about today | ≤ 3-line Today strip plus Recent | High |
| Boards | Picker wall; can't add from items | "Add to Board" everywhere; Recent in picker | Medium |
| People | Two screens, hidden invites | One list with admin inline actions | Medium |
| Settings / Profile | Form-like numbered cards | Fewer, plain cards | Medium |
| Contacts | No reach actions | mailto/tel; Projects column | Medium |

## 4. Buttons, actions and workflows

1. **One primary button style:** blue `Button variant="primary"`, at most one per view. Black filled buttons become `secondary`; native buttons are replaced. (Critical for consistency · M)
2. **One toggle style:** a segmented control for Calendar/Reminders, Month/Week/Agenda, Stacked/Grid, People/Companies. (Medium · S)
3. **Create actions:** label as "+ New X" everywhere; where two kinds exist, use one split "+ New ▾". (Medium · S)
4. **Destructive actions:** always inside ⋯, never beside routine buttons. The label matches the dialog ("Move to Trash…", "Delete from storage…"). Reversible removals (Hide, Remove from Board, Unpin, Move to Trash) use an **Undo toast** instead of a confirmation dialog. [Possible Spec Δ for Project Trash, which currently uses a confirmation; check against the Product editing rules] (High · S)
5. **Menus:** grouped with separators, maximum about 8 items, flip upward near the bottom edge, and consistent ordering (Open → Edit → Organise → Share → Danger). (High · S)
6. **Dates:** one format ("Mon 14 Dec", "14 Dec 2026" outside the current year), one house date picker, ISO never shown. (High · S)
7. **Save feedback:** autosave surfaces show "Saving… / Saved / Saved on this device"; structured forms keep Save/Cancel. (High · S)

## 5. Cross-product consistency

- **Tokens everywhere:** no hard-coded hex or native controls in Meetings, Schedule preview, Dashboard, Profile or Settings. Dark mode then works by construction.
- **Page anatomy:** Title (+ subtitle) · primary action at top-right · filters row · content. Today some pages put filters top-right (Meetings), some under the title (Schedule), some as full-width search (Contacts).
- **Empty states:** a single pattern of one sentence on purpose plus one primary action plus an optional "Learn more". Most already follow it; the Library and Overview Documents don't.
- **Terminology:** drop the "Project" prefix inside a Project; "Cancel item" becomes "Cancel event"; "Delete" becomes "Move to Trash" where reversible.
- **Section headings:** sentence case, no numbering, no "General —" prefixes, no uppercase dialog titles.

## 6. Missing functionality worth considering

Each item is small and fits the philosophy.

1. **Modified date and file-type icons** in Work Space and the Libraries (High).
2. **Bulk Stage/Progress edit** for a drawing set (High). Studios update 20 sheets at once before an issue.
3. **"Add to Board / Pin / Copy link"** from every record's ⋯ menu (Medium).
4. **Today strip on Home** (High) [Spec Δ].
5. **Meeting → Minutes → Tasks in one document**, with `/task` (High).
6. **Keyboard:** ⌘K search, N new, X complete (Medium).
7. **Issue sheet / drawing register export (CSV/PDF)** from Work Space Stage/Progress/Reference (Medium). This is a real studio deliverable built entirely from existing data. [New feature, needs approval]

## 7. Remove or simplify

- Remove: engineering and gate text (Overview, Note editor, Preferences, Help, Settings); the per-folder repeated column headers; the always-visible column move arrows; the persistent "New section…" field; the separate Manage Members and Manage Project Access modes; Agenda/Minutes tabs; Dashboard "Hide chart" toggles; numbered card headings; the "(OPTIONAL)" Help labels.
- Simplify: My Projects + Projects → one page with Mine/All; New Task → inline quick-add; Schedule toolbar → 4 controls; the file ⋯ menu → 5 groups; the Board picker → Search + Recent + 5 categories; Profile → 3 cards.
- **Keep** (questioned but correct): the empty-by-default product; no configurable dashboards; Stage and Progress as two separate dimensions; real-folder hierarchy instead of tags; private Boards; honest offline and permission states.

## 8. Prioritised improvement list

**Critical**
1. Remove all engineering, gate and specification text from the UI (Overview and Note footer, Preferences debug panel, Settings parentheticals, Help copy). S
2. Search matches Projects, Meetings, Members and file names, with grouped results (AUD-20). M
3. Meetings: Edit details, Send invitations, and an open-Meeting path from Schedule and Dashboard. M
4. One button system: replace native and black-filled buttons with `@cwos/ui` (fixes dark mode in Meetings, Schedule and Dashboard). M

**High**
5. Floating Ask bar no longer covers content (bottom padding or move to the top bar). S–M
6. My Work sidebar only under My Work; skip link; active-nav state on People, Contacts and Settings. S
7. Work Space: sticky single header, grouped menu that flips upward, file icons, Modified column. M
8. Tasks: inline quick-add, due-date grouping, house date picker. M
9. Schedule week hour grid with weekday headers, today marker and Project on cards. L
10. Project Team "Everyone with access". M
11. Dashboard stacked bars and one semantic palette. M
12. Autosave status in Notes, About and Meeting docs. S
13. Single Projects page (Mine/All) with informative rows [Spec Δ]. M
14. Home Today strip and Recent [Spec Δ]. M
15. Profile shows linked sign-in methods; provider sign-up consent line. S
16. Project tab labels without the "Project" prefix; scrollable tabs on mobile [Spec Δ]. S

**Medium**
17. People merged with Manage Members; invitation count. M
18. Boards: Add to Board from items; Recent and 5 categories in the picker; fix the "twelve" copy. M
19. Settings Studio profile card; drag-sortable Stages. S
20. Contacts reach actions and Projects column. S
21. Mobile Work Space card rows. M
22. Notifications "Mark all read" and grouping. S
23. Bulk Stage/Progress edit. M

**Low**
24. "1 active Task" pluralisation; uppercase dialog title; "Cancel item" wording. S
25. Note editor icon toolbar. S
26. Gallery default memory per Library folder. S
27. Drawing register export [new feature]. M

## 9. Closing assessment

The **foundation is good**: calm, honest, studio-literate, and correct about the hard things (real folders, permissions, local-first). The weaknesses are **finish and focus**, not concept. Engineering language leaks into the UI, three visual systems coexist, the coordination features (Schedule and Meetings) are half-built, and the entry surfaces (Home, My Projects, Search) don't yet answer "what needs me?". Fixing the four Critical items and the first half of High would, in my judgement, move the product from "capable internal tool" to "credible premium studio workspace" without adding a single heavyweight feature.
