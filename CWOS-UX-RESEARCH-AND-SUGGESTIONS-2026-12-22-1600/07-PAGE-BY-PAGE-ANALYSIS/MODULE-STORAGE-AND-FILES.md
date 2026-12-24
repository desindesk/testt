# Storage and files

22 December 2026. Advice only. Nothing in the application was changed.

## Connections (Organisation Settings)

![Existing application: Connections (Organisation Settings)](../18-CURRENT-SCREENSHOTS/probe-storage/01-org-settings-connections.png)

- **For:** Connected folders
- **From top to bottom:** List with state.
- **Right form?** Keep as the only page.
- **Keep:** Clear states.
- **Change:** Remove the second page.
- **Recommendations:** [UX-101](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-101)

## Work Space

![Existing application: Work Space](../18-CURRENT-SCREENSHOTS/project/01-work-space.png)

- **For:** Files by folder
- **From top to bottom:** Tabs, toolbar, folders as tables. 161 controls for 13 files.
- **Right form?** Full page is right.
- **Keep:** Stage and Progress in the row. Personal columns.
- **Change:** One header, chips, selection bar, arrow keys.
- **Recommendations:** [UX-105](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-105), [UX-106](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-106), [UX-108](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-108), [UX-110](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-110)

## File Details

![Existing application: File Details](../18-CURRENT-SCREENSHOTS/probe-overlays/06-file-details.png)

- **For:** Path, size, dates
- **From top to bottom:** Box of 432 px far from the row.
- **Right form?** Popover is right, attached to the row.
- **Keep:** Short content.
- **Change:** Escape, focus, arrow keys.
- **Recommendations:** [UX-107](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-107), [UX-145](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-145)

## Move, Copy, Rename

![Existing application: Move, Copy, Rename](../18-CURRENT-SCREENSHOTS/probe3/02-move-dialog-shows-code.png)

- **For:** Organise real files
- **From top to bottom:** Dialog with a select and a tick box.
- **Right form?** Dialog is right for Move and Copy. Rename could be inline, as in Explorer.
- **Keep:** Never overwrites silently.
- **Change:** Folder tree and plain words.
- **Recommendations:** [UX-103](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-103), [UX-147](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-147)

## Hide, Remove, Delete from Storage

![Existing application: Hide, Remove, Delete from Storage](../18-CURRENT-SCREENSHOTS/probe3/01-after-hide.png)

- **For:** Tidy or erase
- **From top to bottom:** Hide acts at once. Delete asks and names the file.
- **Right form?** Hide: at once with Undo. Delete: dialog.
- **Keep:** Three clear verbs.
- **Change:** Message and Undo after Hide.
- **Recommendations:** [UX-109](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-109)

## Opening files

![Existing application: Opening files](../18-CURRENT-SCREENSHOTS/project/04-work-space-file-context-menu.png)

- **For:** Open in the native program
- **From top to bottom:** Double-click or menu.
- **Right form?** No page needed.
- **Keep:** Desktop opens the real program.
- **Change:** In a browser, give a next step.
- **Recommendations:** [UX-111](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-111)

## Suggestions for this module

| ID | Suggestion | Priority | Option | Effort | Decision | References |
|---|---|---|---|---|---|---|
| [UX-101](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-101) | Two storage lists contradict each other | Critical | B: Keep Organisation Settings → Connections as the only page. New Project picks from that list and can add a folder in the dialog. | Medium | Owner chose option B. One list, one page (22 December 2026) | [Autodesk Docs: Folders and permissions](https://www.autodesk.com/learn/ondemand/module/set-folder-structures-and-permissions-in-autodesk-docs), [OneDrive: Files On-Demand](https://support.microsoft.com/en-us/office/save-disk-space-with-onedrive-files-on-demand-for-windows-0e6860d3-d9f3-4971-b321-7092438fb38e), [Dropbox: Sync icons](https://help.dropbox.com/sync/sync-icons-windows) |
| [UX-105](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-105) | The View menu is one long list of technical lines | High | B: Use the panel from Tasks: Sort, Stage, Progress and Show. Active filters appear as removable chips above the files. | Medium | Awaiting owner review | [Google Drive: Filter chips](https://support.google.com/drive/answer/2424384?hl=en), [Autodesk Docs: Search and filter files](https://help.autodesk.com/cloudhelp/ENU/Docs-Files/files/Search_Files.html), [Nielsen Norman Group: Progressive disclosure](https://www.nngroup.com/articles/progressive-disclosure/) |
| [UX-106](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-106) | The column header repeats for every folder and group | Medium | A: One header that stays at the top while scrolling. Folders become light section rows. | Medium | Awaiting owner review | [Windows File Explorer: Details pane](https://support.microsoft.com/en-us/windows/experience/fileexplorer/file-explorer-in-windows), [Things 3: Selecting and moving items](https://culturedcode.com/things/support/articles/9651894/) |
| [UX-108](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-108) | Selecting several items gives no count and no actions | High | B: A bar at the bottom of the list: count, Set Stage, Set progress, Move, Copy, More, Clear. Only actions allowed for every selected item are active. | Medium | Awaiting owner review | [Asana: Bulk actions in lists](https://help.asana.com/s/article/save-time-in-asana?language=en_US), [ClickUp: Bulk Action Toolbar](https://help.clickup.com/hc/en-us/articles/6309768265495-Manage-tasks-with-the-Bulk-Action-Toolbar), [Notion Calendar: Manage events](https://www.notion.com/help/manage-your-calendars-and-events) |
| [UX-110](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-110) | Arrow keys do not move through lists | High | A: Up and Down move the row, Enter opens and Space opens Details. Tab leaves the list. | Medium | Awaiting owner review | [W3C: Authoring Practices 1.2](https://www.w3.org/TR/2021/NOTE-wai-aria-practices-1.2-20211129/), [macOS Finder: Quick Look](https://support.apple.com/guide/mac-help/preview-a-file-mh14119/mac), [Linear: Peek](https://linear.app/docs/custom-views) |
| [UX-107](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-107) | File Details opens far from the file and ignores Escape | Medium | B: As A, and arrow keys move to the next file while it is open. | Small to medium | Awaiting owner review | [macOS Finder: Quick Look](https://support.apple.com/guide/mac-help/preview-a-file-mh14119/mac), [Windows File Explorer: Details pane](https://support.microsoft.com/en-us/windows/experience/fileexplorer/file-explorer-in-windows), [Apple HIG: Popovers](https://developer.apple.com/design/human-interface-guidelines/popovers) |
| [UX-145](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-145) | Some layers ignore Escape and keep focus outside | High | A: One rule for every layer: focus goes in, Escape and × close, focus returns. Panels ask first when something is unsaved. | Small | Awaiting owner review | [W3C: Authoring Practices 1.2](https://www.w3.org/TR/2021/NOTE-wai-aria-practices-1.2-20211129/), [Apple HIG: Popovers](https://developer.apple.com/design/human-interface-guidelines/popovers) |
| [UX-103](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-103) | Move and Copy show a code instead of a folder | Critical | B: Show the folder tree in the dialog with the current folder open, a search field and New Folder. The button reads “Move to 04 Design Development”. | Medium | Awaiting owner review | [Windows File Explorer: Details pane](https://support.microsoft.com/en-us/windows/experience/fileexplorer/file-explorer-in-windows), [Autodesk Docs: Search and filter files](https://help.autodesk.com/cloudhelp/ENU/Docs-Files/files/Search_Files.html), [Synology Drive: Conflict rules](https://kb.synology.com/en-global/DSM/help/SynologyDriveClient/synologydriveclient?version=7) |
| [UX-147](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-147) | Some words are for engineers | High | A: Adopt the word list in this package: one word for one meaning. | Small | Awaiting owner review | [Nielsen Norman Group: Confirmation dialogs](https://www.nngroup.com/articles/confirmation-dialog/), [Nielsen Norman Group: Icon usability](https://www.nngroup.com/articles/icon-usability/), [Dropbox: Restore deleted files](https://help.dropbox.com/files-folders/restore-delete/recover-deleted-files-folders) |
| [UX-109](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-109) | Hiding a file gives no message and no Undo | High | A: Message: “Material board.psd is hidden. The file stays in your storage.” with Undo. | Small | Awaiting owner review | [Nielsen Norman Group: User control and freedom](https://www.nngroup.com/articles/user-control-and-freedom/), [Todoist: Complete with Undo](https://www.todoist.com/help/todoist/features/complete-a-task-with-a-recurring-date-dmI6SVqdP), [Ant Design: Feedback](https://ant.design/docs/spec/feedback/) |
| [UX-111](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-111) | Opening a file in the browser is a dead end | Medium | A: Say where the file is, with Open in the desktop app and Copy path. | Small to medium | Awaiting owner review | [Autodesk Docs: File viewer](https://help.autodesk.com/cloudhelp/ENU/Docs-Files/files/View_Files.html), [Windows Search: Previews and file location](https://support.microsoft.com/en-us/windows/experience/do-more-with-windows-search) |

## Journeys that pass through

[J01 First-time studio owner onboarding](../03-CURRENT-USER-JOURNEYS/CWOS-COMPLETE-USER-JOURNEYS.md#j01), [J04 Connecting real storage](../03-CURRENT-USER-JOURNEYS/CWOS-COMPLETE-USER-JOURNEYS.md#j04), [J05 Creating a Project](../03-CURRENT-USER-JOURNEYS/CWOS-COMPLETE-USER-JOURNEYS.md#j05), [J07 Finding and opening a drawing](../03-CURRENT-USER-JOURNEYS/CWOS-COMPLETE-USER-JOURNEYS.md#j07), [J08 Updating file metadata](../03-CURRENT-USER-JOURNEYS/CWOS-COMPLETE-USER-JOURNEYS.md#j08), [J09 Organising real storage folders](../03-CURRENT-USER-JOURNEYS/CWOS-COMPLETE-USER-JOURNEYS.md#j09), [J29 Finding and reusing Library resources](../03-CURRENT-USER-JOURNEYS/CWOS-COMPLETE-USER-JOURNEYS.md#j29), [J35 Resolving conflicts](../03-CURRENT-USER-JOURNEYS/CWOS-COMPLETE-USER-JOURNEYS.md#j35), [J36 Recovering deleted records](../03-CURRENT-USER-JOURNEYS/CWOS-COMPLETE-USER-JOURNEYS.md#j36), [J37 Reconnecting unavailable storage](../03-CURRENT-USER-JOURNEYS/CWOS-COMPLETE-USER-JOURNEYS.md#j37), [J42 Issuing a drawing set](../03-CURRENT-USER-JOURNEYS/CWOS-COMPLETE-USER-JOURNEYS.md#j42)
