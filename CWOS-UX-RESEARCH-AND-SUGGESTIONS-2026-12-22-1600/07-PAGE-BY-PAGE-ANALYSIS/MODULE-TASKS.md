# Tasks

22 December 2026. Advice only. Nothing in the application was changed.

## Tasks

![Existing application: Tasks](../18-CURRENT-SCREENSHOTS/tasks/02-tasks-list.png)

- **For:** What to do
- **From top to bottom:** Title, View, New Task, groups with repeated headers.
- **Right form?** Full page is right.
- **Keep:** Grouping and good filters.
- **Change:** Circle, Undo, one header, selection.
- **Recommendations:** [UX-119](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-119), [UX-121](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-121), [UX-122](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-122), [UX-106](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-106)

## New Task

![Existing application: New Task](../18-CURRENT-SCREENSHOTS/tasks/03-new-task-panel.png)

- **For:** Write a Task
- **From top to bottom:** Side panel 762 px high.
- **Right form?** Side panel is right.
- **Keep:** List stays visible.
- **Change:** Four fields first, buttons always visible.
- **Recommendations:** [UX-120](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-120)

## Task details

![Existing application: Task details](../18-CURRENT-SCREENSHOTS/tasks/05-task-detail.png)

- **For:** Read and change a Task
- **From top to bottom:** Side panel with fields, comments and files.
- **Right form?** Side panel is right.
- **Keep:** Comments beside the work.
- **Change:** Escape closes. Ask to reassign.
- **Recommendations:** [UX-123](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-123), [UX-145](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-145), [UX-150](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-150)

## Suggestions for this module

| ID | Suggestion | Priority | Option | Effort | Decision | References |
|---|---|---|---|---|---|---|
| [UX-119](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-119) | Completing a Task needs a drop-down | High | B: Add a round check at the start of each row. One click completes the Task and shows Undo. The Status drop-down stays for the other states. | Small to medium | Owner chose option B. Circle with Undo (22 December 2026) | [Todoist: Complete with Undo](https://www.todoist.com/help/todoist/features/complete-a-task-with-a-recurring-date-dmI6SVqdP), [Asana: Undo and restore](https://help.asana.com/s/article/recover-deleted-tasks-projects-and-more?language=en_US), [Asana: Bulk actions in lists](https://help.asana.com/s/article/save-time-in-asana?language=en_US) |
| [UX-121](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-121) | Tasks cannot be selected together | Medium | A: Use the same selection bar as files (UX-108): Assign, Due date, Priority, Done, Clear. | Medium | Awaiting owner review | [Asana: Bulk actions in lists](https://help.asana.com/s/article/save-time-in-asana?language=en_US), [ClickUp: Bulk Action Toolbar](https://help.clickup.com/hc/en-us/articles/6309768265495-Manage-tasks-with-the-Bulk-Action-Toolbar) |
| [UX-122](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-122) | Deleting a Task offers no Undo | High | B: Drop the dialog. Delete at once and show Undo for ten seconds. | Small | Owner chose option B. No dialog, Undo and Trash (22 December 2026) | [Asana: Undo and restore](https://help.asana.com/s/article/recover-deleted-tasks-projects-and-more?language=en_US), [Linear: Delete and archive issues](https://linear.app/docs/delete-archive-issues), [Todoist: Delete a task](https://www.todoist.com/help/todoist/features/introduction-to-tasks-080OAXric) |
| [UX-106](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-106) | The column header repeats for every folder and group | Medium | A: One header that stays at the top while scrolling. Folders become light section rows. | Medium | Awaiting owner review | [Windows File Explorer: Details pane](https://support.microsoft.com/en-us/windows/experience/fileexplorer/file-explorer-in-windows), [Things 3: Selecting and moving items](https://culturedcode.com/things/support/articles/9651894/) |
| [UX-120](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-120) | New Task is a tall form, and ten Tasks need ten forms | High | A: Title, Project, Assignee and Due first. More fields on request. Buttons stay visible: Create, and Create and add another. | Small to medium | Owner chose option A. Create and add another (approved earlier, not built) | [Linear: Create more](https://linear.app/docs/creating-issues), [Todoist: Keyboard shortcuts](https://www.todoist.com/help/todoist/features/use-keyboard-shortcuts-in-todoist-Wyovn2), [Nielsen Norman Group: Progressive disclosure](https://www.nngroup.com/articles/progressive-disclosure/) |
| [UX-123](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-123) | Request reassignment exists but no page offers it | High | A: Add Ask to reassign beside the assignee, and Add to Board in the ⋯ menu. | Medium | Owner chose option A. Approved earlier, not built | [Linear: Create more](https://linear.app/docs/creating-issues), [Asana: Inbox](https://help.asana.com/s/article/inbox) |
| [UX-145](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-145) | Some layers ignore Escape and keep focus outside | High | A: One rule for every layer: focus goes in, Escape and × close, focus returns. Panels ask first when something is unsaved. | Small | Awaiting owner review | [W3C: Authoring Practices 1.2](https://www.w3.org/TR/2021/NOTE-wai-aria-practices-1.2-20211129/), [Apple HIG: Popovers](https://developer.apple.com/design/human-interface-guidelines/popovers) |
| [UX-150](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-150) | Dates still appear in two formats | Low | A: Use 22 Dec 2026, 16:02 everywhere, and shared icons. | Small | Awaiting owner review | [Outlook: Time zones](https://support.microsoft.com/office/manage-time-zone-settings-in-outlook-65239869-12e7-4a9d-bca1-76b0ad7ce273), [Ant Design: Feedback](https://ant.design/docs/spec/feedback/) |

## Journeys that pass through

[J10 Creating a Task](../03-CURRENT-USER-JOURNEYS/CWOS-COMPLETE-USER-JOURNEYS.md#j10), [J11 Assigning a Task](../03-CURRENT-USER-JOURNEYS/CWOS-COMPLETE-USER-JOURNEYS.md#j11), [J12 Completing a Task](../03-CURRENT-USER-JOURNEYS/CWOS-COMPLETE-USER-JOURNEYS.md#j12), [J19 Creating follow-up Tasks](../03-CURRENT-USER-JOURNEYS/CWOS-COMPLETE-USER-JOURNEYS.md#j19), [J36 Recovering deleted records](../03-CURRENT-USER-JOURNEYS/CWOS-COMPLETE-USER-JOURNEYS.md#j36)
