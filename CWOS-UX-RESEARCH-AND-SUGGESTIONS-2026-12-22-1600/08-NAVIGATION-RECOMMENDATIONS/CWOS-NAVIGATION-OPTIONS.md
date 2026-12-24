# Navigation options

22 December 2026. Advice only. Nothing in the application was changed.

## Proposed map

```mermaid
flowchart TD
  T["Top bar"] --> H[Home] & W["My Work"] & P[Projects] & L[Library] & M["More ▾"]
  M --> Pe[People] & C[Contacts] & O["Organisation Settings"]
  W --> S["Sidebar: My Projects, Boards, Tasks, Schedule, Meetings, Chat, Pin"]
  P --> PR[Project] --> A["Work Space (fixed), About, Notes"]
  PR --> B["More ▾: Documents, Tasks, Schedule, Meetings, Library, Team, Contacts"]
  B -. "Add to tabs" .-> A
  U["Name menu"] --> X["Settings with its own menu, no sidebar"]
```

## Three ways to order it

| Way | Good | Less good | State |
|---|---|---|---|
| Today: four items, People through Home | Short bar | Detours | Existing |
| Everything in the top bar | One click | Six items, tight on laptops | Not chosen |
| More menu and personal Project tabs | Short and flexible | Two More menus. Colleagues can have different rows | Your choice |

## Global or Project?

Tasks in the sidebar shows your Tasks in all Projects. Tasks in a Project shows everyone’s Tasks there. With the word Project gone, the Project name above the row must stay visible. The page title should then say “Tasks in Courtyard House”.

## Does the page remember?

| What | Today | Proposed |
|---|---|---|
| Scroll | Lost (400 to 0) | Kept |
| Calendar month | Lost (January to December) | Kept |
| Search results | Lost (15 to 0) | Kept |
| Closed folders | Kept | Kept |
| Unsaved New Task | Asks first | Keep |
| Browser Back from a Meeting | My Projects | Meetings, same row |
| Reload | Home | Same page |
| Task grouping | Not measured | Kept |

Pictures: [navigation](../19-PROPOSED-MOCKUPS/navigation.png), [Project tabs](../19-PROPOSED-MOCKUPS/project-tabs.png), [prototype](../20-INTERACTIVE-PROTOTYPES/project-tabs.html).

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
