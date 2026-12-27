# Requirements and files

| ID | Page | Function | Files | Checked with | Result |
|---|---|---|---|---|---|
| NAV-01 | Sidebar | My Projects removed | packages/ui/src/shell/NonHomeShell.tsx, apps/web/src/routes.ts | tests/e2e/explorer.spec.ts, phase04-home-and-shell | PASS |
| NAV-02 | Sidebar | Hidden when empty | packages/ui/src/shell/NonHomeShell.tsx | tests/e2e/explorer.spec.ts | PASS |
| NAV-03 | Sidebar | Shows at once and goes with the last | packages/ui/src/shell/NonHomeShell.tsx, apps/web/src/App.tsx | tests/e2e/explorer.spec.ts | PASS |
| NAV-04 | Sidebar | Opens the exact place | apps/web/src/App.tsx | phase07-work-space, tests/e2e/explorer.spec.ts | PASS |
| NAV-05 | Sidebar | Icons with names on hover | packages/ui/src/shell/NonHomeShell.tsx, packages/ui/src/tokens/tokens.css | web-shell, phase04-home-and-shell | PASS |
| NAV-06 | Every page | Same place on every page | packages/ui/src/shell/PageNav.tsx, apps/web/src/App.tsx | tests/e2e/explorer.spec.ts | PASS |
| NAV-07 | Every page | Returns to what was open | apps/web/src/App.tsx, packages/ui/src/components/useRemembered.ts | tests/e2e/explorer.spec.ts | PARTIAL |
| NAV-08 | Every page | Nothing before this page | apps/web/src/App.tsx | tests/e2e/explorer.spec.ts | PASS |
| NAV-09 | Every page | Unsaved text | packages/ui/src/components/SidePanel.tsx, apps/web/src/App.tsx | tests/e2e/explorer.spec.ts | PARTIAL |
| NAV-10 | Every page | Work | apps/web/src/App.tsx | tests/e2e/explorer.spec.ts | PASS |
| NAV-11 | Desktop app | Work | apps/web/src/App.tsx | desktop journey | PASS |
| NAV-12 | Phone | Goes back | apps/web/src/App.tsx | not tried on a real phone | NOT VERIFIED |
| NAV-13 | Folders | A name opens that place | packages/ui/src/shell/PageNav.tsx, apps/web/src/App.tsx | tests/e2e/explorer.spec.ts | PASS |
| NAV-14 | Folders | Folder above | packages/ui/src/shell/PageNav.tsx, apps/web/src/App.tsx | tests/e2e/explorer.spec.ts | PASS |
| NAV-15 | Folders | Reload keeps the folder | apps/web/src/routes.ts | tests/unit/explorer.test.tsx, tests/e2e/explorer.spec.ts | PASS |
| PRO-01 | Projects | Real order of Sections | packages/ui/src/projects/ProjectsBrowserView.tsx | tests/e2e/explorer.spec.ts | PASS |
| PRO-02 | Projects | Fold and unfold | packages/ui/src/projects/ProjectsBrowserView.tsx | tests/e2e/explorer.spec.ts | PASS |
| PRO-03 | Projects | Counts | packages/ui/src/projects/ProjectsBrowserView.tsx | tests/e2e/explorer.spec.ts | PASS |
| PRO-04 | Projects | Columns | packages/ui/src/projects/ProjectsBrowserView.tsx, apps/api/src/modules/projects/projects.module.ts | tests/e2e/explorer.spec.ts, tests/integration/phase07-workspace-api-sync.test.ts | PASS |
| PRO-05 | Projects | One place at a time | packages/ui/src/projects/ProjectsBrowserView.tsx | tests/e2e/explorer.spec.ts | PASS |
| PRO-06 | Projects | Description, Stage, Progress | packages/ui/src/projects/ProjectsBrowserView.tsx, packages/ui/src/explorer/Explorer.tsx | tests/e2e/explorer.spec.ts | PASS |
| PRO-07 | Projects | One click chooses, two open | packages/ui/src/projects/ProjectsBrowserView.tsx | tests/e2e/explorer.spec.ts | PASS |
| PRO-08 | Projects | Works | not changed | desktop journey | PASS |
| PRO-09 | Projects | Work | packages/ui/src/projects/ProjectsBrowserView.tsx | phase05-projects-team-access | PASS |
| PRO-10 | Projects | Pin or move together | packages/ui/src/projects/ProjectsBrowserView.tsx | picture, code review | PARTIAL |
| PRO-11 | Projects | Own Projects | packages/ui/src/projects/ProjectsBrowserView.tsx | phase05-projects-team-access | PASS |
| WS-01 | Work Space | Real folders of the storage | packages/ui/src/projects/WorkSpaceView.tsx, apps/web/src/App.tsx | desktop journey, tests/unit/explorer.test.tsx | PASS |
| WS-02 | Work Space | First view for a new person | packages/ui/src/projects/WorkSpaceView.tsx, packages/api-contracts/src/schemas.ts | tests/integration/phase07-workspace-api-sync.test.ts | PASS |
| WS-03 | Work Space | One heading, columns in line | packages/ui/src/projects/WorkSpaceView.tsx, packages/ui/src/explorer/Explorer.tsx | tests/e2e/explorer.spec.ts | PASS |
| WS-04 | Work Space | Columns | packages/ui/src/projects/WorkSpaceView.tsx | tests/e2e/explorer.spec.ts | PARTIAL |
| WS-05 | Work Space | Sort, width, show, order | packages/ui/src/explorer/Explorer.tsx | tests/e2e/explorer.spec.ts | PASS |
| WS-06 | Work Space | Like Windows | packages/ui/src/projects/WorkSpaceView.tsx | tests/e2e/explorer.spec.ts, desktop journey | PASS |
| WS-07 | Work Space | Description, Stage, Progress | packages/ui/src/projects/WorkSpaceView.tsx, packages/ui/src/explorer/Explorer.tsx | tests/e2e/explorer.spec.ts, tests/unit/explorer.test.tsx | PASS |
| WS-08 | Work Space | Pictures of files | packages/ui/src/explorer/Explorer.tsx | code review | NOT APPLICABLE |
| WS-09 | Work Space | Keeps the place | packages/ui/src/projects/WorkSpaceView.tsx | tests/e2e/explorer.spec.ts | PASS |
| WS-10 | Work Space | Only in File Details | packages/ui/src/projects/WorkSpaceView.tsx | tests/e2e/explorer.spec.ts, tests/unit/explorer.test.tsx | PASS |
| WS-11 | Work Space | No invented percentage | packages/ui/src/explorer/Explorer.tsx | tests/e2e/explorer.spec.ts | PASS |
| WS-12 | Work Space | Colours by Stage | packages/ui/src/explorer/Explorer.tsx | code review | PARTIAL |
| WS-13 | Work Space | Work | packages/ui/src/projects/WorkSpaceView.tsx | tests/e2e/explorer.spec.ts, ux-upgrade | PASS |
| WS-14 | Work Space | Projects and Work Space apart | apps/web/src/App.tsx, packages/api-contracts/src/schemas.ts | tests/integration/phase07-workspace-api-sync.test.ts, tests/e2e/explorer.spec.ts | PASS |
| WS-15 | Work Space | Says so | packages/ui/src/projects/WorkSpaceView.tsx | tests/e2e/explorer.spec.ts | PASS |
| WS-16 | Work Space | Known files stay | apps/web/src/App.tsx, packages/ui/src/projects/WorkSpaceView.tsx | tests/e2e/explorer.spec.ts | PASS |
| WS-17 | Work Space | Named, list stays | packages/ui/src/projects/WorkSpaceView.tsx | desktop journey, tests/unit/explorer.test.tsx | PASS |
| INT-01 | Lists | One, several, a range, all | packages/ui/src/projects/WorkSpaceView.tsx | tests/e2e/explorer.spec.ts | PASS |
| INT-02 | Lists | Only what all allow, with the reason | packages/ui/src/projects/WorkSpaceView.tsx, packages/ui/src/components/SelectionBar.tsx | tests/e2e/explorer.spec.ts, ux-upgrade | PASS |
| INT-03 | Lists | Arrows, Enter, Space, F2, Delete, Escape | packages/ui/src/components/useRowKeys.ts, packages/ui/src/projects/WorkSpaceView.tsx | tests/e2e/explorer.spec.ts, tests/unit/explorer.test.tsx, desktop journey | PASS |
| INT-04 | Lists | Real files | packages/ui/src/projects/WorkSpaceView.tsx | desktop journey, tests/unit/explorer.test.tsx | PASS |
| INT-05 | Lists | Last thing that can be undone | packages/ui/src/components/Toast.tsx | tests/e2e/explorer.spec.ts | PASS |
| INT-06 | Lists | By right click, button and Shift+F10 | packages/ui/src/projects/WorkSpaceView.tsx | tests/e2e/explorer.spec.ts | PASS |
| INT-07 | Lists | Beside the list, all real facts | packages/ui/src/projects/WorkSpaceView.tsx | tests/e2e/explorer.spec.ts | PARTIAL |
| INT-08 | Lists | Shows the content | None |  | NOT APPLICABLE |
| INT-09 | Lists | Folder tree, checked again before each step | not changed | desktop journey | PASS |
| INT-10 | Lists | Undo | packages/ui/src/projects/WorkSpaceView.tsx | tests/e2e/explorer.spec.ts, desktop journey | PASS |
| SEC-01 | Work Space | Opens, changes nothing | packages/ui/src/projects/WorkSpaceView.tsx | tests/e2e/explorer.spec.ts | PASS |
| SEC-02 | Work Space | Allowed changes | packages/ui/src/projects/WorkSpaceView.tsx | tests/e2e/explorer.spec.ts | PASS |
| SEC-03 | Work Space | Ends at once | apps/web/src/App.tsx | tests/e2e/explorer.spec.ts | PASS |
| SEC-04 | Projects | No names or counts without access | apps/api/src/modules/projects/projects.module.ts | tests/integration/phase07-workspace-api-sync.test.ts, tests/e2e/explorer.spec.ts | PASS |
| SEC-05 | Desktop app | Unchanged | apps/desktop/main/source-registry/capability-registry.ts | security and native tests | PASS |
| QUA-01 | Projects, Work Space | No page wider than the screen | packages/ui/src/tokens/tokens.css | picture tour, adaptive-ui-responsive | PASS |
| QUA-02 | Projects, Work Space | Readable | packages/ui/src/tokens/tokens.css | pictures | PASS |
| QUA-03 | Large folders | Usable with 10,000 files | packages/ui/src/explorer/useWindowRows.ts | tests/unit/explorer.test.tsx, speed tour, desktop journey | PASS |
| QUA-04 | Large folders | Folder by folder | apps/web/src/App.tsx | code review | PARTIAL |
| QUA-05 | Accessibility | Rows, levels, counts | packages/ui/src/projects/WorkSpaceView.tsx, packages/ui/src/projects/ProjectsBrowserView.tsx | tests/unit/explorer.test.tsx | NOT VERIFIED |
| PLA-01 | Windows | Build | None | package:desktop | NOT VERIFIED |
| PLA-02 | Network drive, cloud | Works the same | None |  | NOT VERIFIED |
| REF-01 | CWOS-Explorer.html | Matches the prototype | None |  | BLOCKED |

## Earlier recommendations

| ID | What this work did |
|---|---|
| UX-101 | Not changed, checked again in the desktop journey |
| UX-102 | Not changed, checked again |
| UX-103 | Not changed, checked again |
| UX-105 | Replaced: Search, Sort, Filter, the view and More stand above the list |
| UX-106 | Kept, columns can now sort and resize |
| UX-107 | Kept, with type, size, storage and access |
| UX-108 | Kept, also in Tiles and with folders |
| UX-109 | Kept |
| UX-110 | Kept, with folders and tiles |
| UX-111 | Kept |
| UX-112 | Kept, the open folder is part of the address |
| UX-114 | Changed: closed, the sidebar is a row of icons |
| UX-115 | Not changed |
| UX-116 | Not changed |
| UX-117 | Kept, also choice, search and place inside a list |
| UX-118 | Not changed |
| UX-137 | Not changed (A) |
| UX-143 | Kept |
| UX-144 | Kept |
| UX-145 | Kept, and Back asks before typed text is lost |
| UX-147 | Kept |
| UX-148 | Kept: rows, levels and counts |
| UX-149 | Kept, both views on a phone |
| UX-150 | Kept |
| UX-151 | Kept: empty folder, nothing found, offline, storage away |
| UX-152 | Kept |
