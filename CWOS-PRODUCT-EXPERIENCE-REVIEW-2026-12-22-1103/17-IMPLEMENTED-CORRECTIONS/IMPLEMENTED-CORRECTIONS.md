# Implemented corrections

All are small consistency corrections or fixes required by the specification. Nothing was committed.

| ID | Where | Problem | Cause | Files | Recommendation |
|---|---|---|---|---|---|
| FIX-01 | Schedule, Meetings, Dashboard | Times shown in UTC and in several formats | No shared date helper | components/dateTime.ts, ScheduleWorkspace.tsx, MeetingsWorkspace.tsx, ProjectDashboardView.tsx | [UX-005](../14-RECOMMENDATIONS/RECOMMENDATIONS-WITH-OPTIONS.md#ux-005) |
| FIX-02 | Schedule | Loading and failed states looked like an empty calendar outside Agenda | State shown only in one view | ScheduleWorkspace.tsx | [UX-005](../14-RECOMMENDATIONS/RECOMMENDATIONS-WITH-OPTIONS.md#ux-005) |
| FIX-03 | Header | A long Organisation name hid Home | Name could not shrink | tokens/tokens.css | [UX-013](../14-RECOMMENDATIONS/RECOMMENDATIONS-WITH-OPTIONS.md#ux-013) |
| FIX-04 | Tasks | Context menu showed “…” instead of actions | Label width competed with the shortcut hint | tokens/tokens.css, Overlays.tsx | [UX-013](../14-RECOMMENDATIONS/RECOMMENDATIONS-WITH-OPTIONS.md#ux-013) |
| FIX-05 | Work Space | Column labels covered by move and resize controls | Controls always visible | WorkSpaceView.tsx, tokens/tokens.css | [UX-013](../14-RECOMMENDATIONS/RECOMMENDATIONS-WITH-OPTIONS.md#ux-013) |
| FIX-06 | Tasks, Chat | AI button covered Create Task and Send | No reserved space | tokens/tokens.css | [UX-014](../14-RECOMMENDATIONS/RECOMMENDATIONS-WITH-OPTIONS.md#ux-014) |
| FIX-07 | Library, Documents, Notes | Menus ignored Escape and opened on the wrong side | Three local menus instead of the shared one | Overlays.tsx, useTemporaryOverlay.ts, LibraryView.tsx, ProjectDocumentsBrowserView.tsx, ProjectOverviewView.tsx | [UX-015](../14-RECOMMENDATIONS/RECOMMENDATIONS-WITH-OPTIONS.md#ux-015) |
| FIX-08 | Tags, tabs, header | Coloured text below 4.5:1 | Accent shade used for text | DesignSystemPrimitives.tsx, DesignSystemProvider.tsx, tokens/tokens.css | [UX-016](../14-RECOMMENDATIONS/RECOMMENDATIONS-WITH-OPTIONS.md#ux-016) |
| FIX-09 | Sidebar | “Pinned” instead of the approved “Pin” | Old label | NonHomeShell.tsx | [UX-026](../14-RECOMMENDATIONS/RECOMMENDATIONS-WITH-OPTIONS.md#ux-026) |
| FIX-10 | Sidebar | Projects in a section looked like top-level Projects | Indentation missing | StructureAndForms.tsx | [UX-030](../14-RECOMMENDATIONS/RECOMMENDATIONS-WITH-OPTIONS.md#ux-030) |
| FIX-11 | Dashboard | Chart colours did not match status colours | Default chart palette | antdTokenBridge.ts, ProjectDashboardView.tsx | [UX-016](../14-RECOMMENDATIONS/RECOMMENDATIONS-WITH-OPTIONS.md#ux-016) |
| FIX-12 | Notifications | Coloured edge, cut-off titles, tooltip over the panel | Local styling | Notifications.tsx, GlobalHeader.tsx | [UX-023](../14-RECOMMENDATIONS/RECOMMENDATIONS-WITH-OPTIONS.md#ux-023) |
| FIX-13 | Meetings | Native date inputs without visible labels | Local form | MeetingsWorkspace.tsx | [UX-027](../14-RECOMMENDATIONS/RECOMMENDATIONS-WITH-OPTIONS.md#ux-027) |
| FIX-14 | Meetings | Cancel and Delete stood beside Send | Header did not follow UX §26 | MeetingsWorkspace.tsx | [UX-015](../14-RECOMMENDATIONS/RECOMMENDATIONS-WITH-OPTIONS.md#ux-015) |
| FIX-15 | People, Reminders | Solid red buttons repeated on each row | Danger style not tied to size | Button.tsx | [UX-019](../14-RECOMMENDATIONS/RECOMMENDATIONS-WITH-OPTIONS.md#ux-019) |
| FIX-16 | Settings, Overview, Offline | Internal codes and engineering words shown to people | Build-time text left in | MvpSettingsAndExportPanels.tsx, PeopleWorkspace.tsx, ProjectOverviewView.tsx, indexedDbStore.ts, App.tsx | [UX-026](../14-RECOMMENDATIONS/RECOMMENDATIONS-WITH-OPTIONS.md#ux-026) |
| FIX-17 | Library, Documents, Boards | Emoji used as file and folder icons | Local icons | Icons.tsx and four views | [UX-030](../14-RECOMMENDATIONS/RECOMMENDATIONS-WITH-OPTIONS.md#ux-030) |
| FIX-18 | Tasks | New Task ignored Escape | No dismissal rule | TasksWorkspace.tsx | [UX-015](../14-RECOMMENDATIONS/RECOMMENDATIONS-WITH-OPTIONS.md#ux-015) |
| FIX-19 | Notes | Only part of a Note row opened it | Click target too small | ProjectOverviewView.tsx | [UX-015](../14-RECOMMENDATIONS/RECOMMENDATIONS-WITH-OPTIONS.md#ux-015) |
| FIX-20 | Search | Note code such as <p> visible in results | Raw text shown | WorkspaceConversation.tsx | [UX-025](../14-RECOMMENDATIONS/RECOMMENDATIONS-WITH-OPTIONS.md#ux-025) |
| FIX-21 | Populate edition | Seeded accounts could not sign in | Users not written where the server reads them | studio-populate-seed.ts, demo-server/index.ts |  |
| FIX-22 | Design tokens | A fixed colour broke the token rule and a unit test | Literal rgba value | tokens/tokens.css | [UX-030](../14-RECOMMENDATIONS/RECOMMENDATIONS-WITH-OPTIONS.md#ux-030) |
| FIX-23 | Work Space on Windows | Every Project showed a technical error and an empty Work Space on a new device | The change feed did not carry the reader’s access level | sync.module.ts, preload/index.ts, WorkSpaceView.tsx, studio-populate-seed.ts | [UX-034](../14-RECOMMENDATIONS/RECOMMENDATIONS-WITH-OPTIONS.md#ux-034) |
| FIX-24 | Projects | Archive removed a Project without warning, message or Undo | No confirmation step | App.tsx | [UX-001](../14-RECOMMENDATIONS/RECOMMENDATIONS-WITH-OPTIONS.md#ux-001) |
| FIX-25 | Home | A second AI button repeated the main field | Button shown on every page | App.tsx | [UX-008](../14-RECOMMENDATIONS/RECOMMENDATIONS-WITH-OPTIONS.md#ux-008) |
| FIX-26 | Avatars, counts, red buttons | White text on Violet and Red below 4.5:1 in Light | Spectrum shade behind white text | colorFoundation.ts, antdTokenBridge.ts, DesignSystemProvider.tsx, tokens/tokens.css | [UX-017](../14-RECOMMENDATIONS/RECOMMENDATIONS-WITH-OPTIONS.md#ux-017) |
| FIX-27 | Projects | The new section field was always open. Add Section is now in the page menu | Form always shown | ProjectsBrowserView.tsx | [UX-018](../14-RECOMMENDATIONS/RECOMMENDATIONS-WITH-OPTIONS.md#ux-018) |
| FIX-28 | Subscription & Billing | Nothing was said about AI. The page now shows recorded use | Use was never recorded | MvpSettingsAndExportPanels.tsx, search-ai.module.ts, billing.module.ts | [UX-024](../14-RECOMMENDATIONS/RECOMMENDATIONS-WITH-OPTIONS.md#ux-024) |

**Checked for every item:** the pages that use the shared part, Light and Dark, 1440, 1024, 768 and 390 px where screenshots exist, and the automated tests in [FINAL-VERIFICATION-RESULTS.md](../20-TEST-EVIDENCE/FINAL-VERIFICATION-RESULTS.md). No stored data or permission rule was changed.
