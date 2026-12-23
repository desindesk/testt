# Supporting experiences

22 December 2026. Advice only. Nothing in the application was changed.

## Notifications

![Existing application: Notifications](../18-CURRENT-SCREENSHOTS/home/03-notifications-panel.png)

- **For:** News
- **From top to bottom:** Popover with All and Unread.
- **Right form?** Popover is right.
- **Keep:** No message text of Chat.
- **Change:** Remind me later.
- **Recommendations:** [UX-138](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-138)

## Trash and recovery

![Existing application: Trash and recovery](../18-CURRENT-SCREENSHOTS/projects/06-projects-trashed.png)

- **For:** Undo mistakes
- **From top to bottom:** Under View in Tasks, filter in Projects.
- **Right form?** Filter is right. Undo should come first.
- **Keep:** 30 days.
- **Change:** One word: Trash.
- **Recommendations:** [UX-122](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-122), [UX-147](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-147)

## Help & Guides

![Existing application: Help & Guides](../18-CURRENT-SCREENSHOTS/settings/11-account-help-guide.png)

- **For:** Learn
- **From top to bottom:** 98 topics, 14 screens.
- **Right form?** Page is right. Topics fold. ? opens help for the page.
- **Keep:** Topics match what ships.
- **Change:** Categories and Start here.
- **Recommendations:** [UX-141](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-141)

## Loading, empty and error states

![Existing application: Loading, empty and error states](../18-CURRENT-SCREENSHOTS/offline/04-schedule-offline.png)

- **For:** Honest state
- **From top to bottom:** Lists say loading, offline or failed.
- **Right form?** In place is right.
- **Keep:** Loading never looks empty.
- **Change:** Actions in empty states.
- **Recommendations:** [UX-151](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-151)

## Export, updates, restricted mode

No screenshot.

- **For:** Safety and care
- **From top to bottom:** Export and restricted mode reviewed in code and tests. App updates were not tested.
- **Right form?** Settings section is right.
- **Keep:** Export stays possible in restricted mode.
- **Change:** Test on a real installation.
- **Recommendations:** None

## Phone and small screens

![Existing application: Phone and small screens](../18-CURRENT-SCREENSHOTS/responsive-390/03-work-space.png)

- **For:** Work away from the desk
- **From top to bottom:** Same pages, narrower.
- **Right form?** Same pages, fewer columns.
- **Keep:** No sideways page scrolling.
- **Change:** Name and Stage first, one tab row.
- **Recommendations:** [UX-149](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-149), [UX-115](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-115)

## Suggestions for this module

| ID | Suggestion | Priority | Option | Effort | Decision | References |
|---|---|---|---|---|---|---|
| [UX-138](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-138) | A notification can be opened but not put off | Low | A: Remind me later in the row menu makes a normal Reminder with a link. | Small to medium | Awaiting owner review | [Linear: Inbox](https://linear.app/docs/inbox), [Slack: Remind me about this](https://slack.com/help/articles/208423427-Set-a-reminder), [Asana: Inbox](https://help.asana.com/s/article/inbox) |
| [UX-122](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-122) | Deleting a Task offers no Undo | High | B: Drop the dialog. Delete at once and show Undo for ten seconds. | Small | Owner chose option B. No dialog, Undo and Trash (22 December 2026) | [Asana: Undo and restore](https://help.asana.com/s/article/recover-deleted-tasks-projects-and-more?language=en_US), [Linear: Delete and archive issues](https://linear.app/docs/delete-archive-issues), [Todoist: Delete a task](https://www.todoist.com/help/todoist/features/introduction-to-tasks-080OAXric) |
| [UX-147](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-147) | Some words are for engineers | High | A: Adopt the word list in this package: one word for one meaning. | Small | Awaiting owner review | [Nielsen Norman Group: Confirmation dialogs](https://www.nngroup.com/articles/confirmation-dialog/), [Nielsen Norman Group: Icon usability](https://www.nngroup.com/articles/icon-usability/), [Dropbox: Restore deleted files](https://help.dropbox.com/files-folders/restore-delete/recover-deleted-files-folders) |
| [UX-141](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-141) | Help is one list of 98 topics | Medium | B: As A, and a ? on each page opens Help for that page. | Medium | Awaiting owner review | [Nielsen Norman Group: Progressive disclosure](https://www.nngroup.com/articles/progressive-disclosure/), [Todoist: Keyboard shortcuts](https://www.todoist.com/help/todoist/features/use-keyboard-shortcuts-in-todoist-Wyovn2) |
| [UX-151](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-151) | Empty pages say what is missing, not what to do | Low | A: One line of purpose, one button, and no picture for small lists. | Small | Awaiting owner review | [Nielsen Norman Group: Progressive disclosure](https://www.nngroup.com/articles/progressive-disclosure/), [Notion: Gallery view](https://www.notion.com/help/galleries) |
| [UX-149](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-149) | On phones, pages are small desktops | Medium | A: Name and Stage only, details on tap. Toolbars fold into New, Filter and ⋯. A menu icon. | Medium | Awaiting owner review | [Apple HIG: Popovers](https://developer.apple.com/design/human-interface-guidelines/popovers), [OneDrive: Files On-Demand](https://support.microsoft.com/en-us/office/save-disk-space-with-onedrive-files-on-demand-for-windows-0e6860d3-d9f3-4971-b321-7092438fb38e), [Baymard Institute: Field label position](https://baymard.com/blog/mobile-form-usability-label-position) |
| [UX-115](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-115) | Project tabs should be few, short and personal | High | B: Three tabs at first: Work Space, About and Notes. More ▾ lists Documents, Tasks, Schedule, Meetings, Library, Team and Contacts. Each has Add to tabs. Each tab except Work Space has Move left, Move right and Move to More, and can be dragged. Work Space is always first. | Medium | Owner chose option B. Work Space, About and Notes by default; everything else under More; each person can change the row; Work Space fixed (22 December 2026) | [Jira: Space navigation](https://support.atlassian.com/jira-software-cloud/docs/manage-and-customize-the-project-navigation/), [Asana: Project tabs](https://help.asana.com/s/article/project-customization-and-views?language=en_US), [Notion: Customize your sidebar](https://www.notion.com/en-gb/help/customize-your-sidebar) |

## Journeys that pass through

[J02 New employee joining an Organisation](../03-CURRENT-USER-JOURNEYS/CWOS-COMPLETE-USER-JOURNEYS.md#j02), [J12 Completing a Task](../03-CURRENT-USER-JOURNEYS/CWOS-COMPLETE-USER-JOURNEYS.md#j12), [J13 Capturing a Note](../03-CURRENT-USER-JOURNEYS/CWOS-COMPLETE-USER-JOURNEYS.md#j13), [J20 Creating a Reminder](../03-CURRENT-USER-JOURNEYS/CWOS-COMPLETE-USER-JOURNEYS.md#j20), [J28 Opening and acting on Notifications](../03-CURRENT-USER-JOURNEYS/CWOS-COMPLETE-USER-JOURNEYS.md#j28), [J32 Updating Project access](../03-CURRENT-USER-JOURNEYS/CWOS-COMPLETE-USER-JOURNEYS.md#j32), [J35 Resolving conflicts](../03-CURRENT-USER-JOURNEYS/CWOS-COMPLETE-USER-JOURNEYS.md#j35), [J36 Recovering deleted records](../03-CURRENT-USER-JOURNEYS/CWOS-COMPLETE-USER-JOURNEYS.md#j36), [J40 Using the supported mobile application](../03-CURRENT-USER-JOURNEYS/CWOS-COMPLETE-USER-JOURNEYS.md#j40), [J43 Making the Project row your own](../03-CURRENT-USER-JOURNEYS/CWOS-COMPLETE-USER-JOURNEYS.md#j43)
