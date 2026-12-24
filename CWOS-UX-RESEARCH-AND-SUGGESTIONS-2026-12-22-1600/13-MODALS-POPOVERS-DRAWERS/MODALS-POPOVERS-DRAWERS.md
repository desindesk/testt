# Every layer

22 December 2026. Advice only. Nothing in the application was changed.

| Layer | Today | Size | Needed? | Right type? | Advice | Suggestion |
|---|---|---|---|---|---|---|
| New Project | Dialog | 480 × 416 | Yes | Yes | Location inside it | [UX-102](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-102) |
| Add Section | Dialog | 480 × 172 | Yes | Could be inline | Keep. It is short and works. | Keep |
| Move Project | Dialog | 480 × 279 | Yes | Yes | Keep | Keep |
| Archive Project | Dialog | 480 × 164 | Yes, it affects others | Yes | Keep. Model for others. | Keep |
| Delete Project | Dialog | 480 × 186 | Yes | Yes | Keep | Keep |
| File Details | Popover | 432 × 259 | Yes | Yes | Attach to the row, Escape, focus | [UX-107](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-107) |
| Move, Copy a file | Dialog | Seen, size not measured | Yes | Yes | Folder tree | [UX-103](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-103) |
| Rename a file | Dialog | Seen, size not measured | No | Inline is more familiar | Field in the row, as in Explorer | Keep |
| Delete from Storage | Dialog | 480 × 186 | Yes, it erases a real file | Yes | Never shorten | Keep |
| New Task | Side panel | 762 high | Yes | Yes | Shorter form | [UX-120](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-120) |
| Task details | Side panel | Not measured | Yes | Yes | Escape, × | [UX-145](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-145) |
| Delete Task | Dialog | Not measured | No, Trash keeps it | Message with Undo | Remove the dialog, as you chose | [UX-122](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-122) |
| New Event | Small box | 330 × 250 | Yes | No | Side panel, as you chose | [UX-128](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-128) |
| Event details | Popover | Not measured | Yes | Yes | Add Edit | [UX-124](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-124) |
| New Meeting | Page | Full page | Yes | No | Side panel, as you chose | [UX-128](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-128) |
| New Reminder | Inline form | Inline | Yes | No | Side panel, as you chose | [UX-128](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-128) |
| New Board | Dialog | 480 × 202 | Yes | Yes | Keep | Keep |
| Board templates | Dialog | 480 × 576, scrolls | Yes | Too narrow | 720 px, three columns | [UX-132](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-132) |
| Add record to a Board | Dialog | Not measured | Yes | Too narrow | Tick several, one Add | [UX-132](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-132) |
| Invite Member | Dialog | 480 × 232 | Yes | Yes | Keep | Keep |
| Remove from Organisation | Dialog | 480 × 254 | Yes, it removes access | Yes | Keep. Move the button into ⋯. | [UX-133](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-133) |
| Add Person | Dialog | 480 × 347 | Yes | Side panel, by your rule | Labels above the fields | [UX-134](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-134) |
| Notifications | Popover | 360 × 168 | Yes | Yes | Keep | [UX-138](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-138) |
| Profile menu | Popover | 264 × 243 | Yes | Yes | Keep. Best overlay in CWOS. | Keep |

## One rule for all

1. Focus goes to the first field, or to Cancel in a dangerous dialog. 2. Escape and × close the top layer. 3. A click outside closes menus and popovers. 4. Unsaved text asks first. 5. Focus returns to the trigger. 6. Never two dialogs on top of each other. 7. On phones a side panel is a full page and a popover is a sheet. 8. Buttons sit at the bottom right: Cancel, then the main action. 9. The content scrolls, the title and buttons do not.

## Actions with consequences

| Act | Effect | Today | Proposed | Title | Text | Button | Way back | Suggestion |
|---|---|---|---|---|---|---|---|---|
| Remove reference | The record stays elsewhere | At once | At once with Undo |  | “Removed from this Board. The original is unchanged.” | Undo | Undo, or add again | [UX-109](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-109) |
| Hide a file | Only the view changes | At once, no message | At once with Undo |  | “Material board.psd is hidden. The file stays in your storage.” | Undo | View → Show hidden items | [UX-109](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-109) |
| Delete a Task, Note, Event, Board | Moves to Trash for 30 days | Dialog, then nothing | Tasks: at once with Undo, as you chose. Others: same rule after your approval |  | “Task moved to Trash.” | Undo | Trash, 30 days | [UX-122](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-122) |
| Archive a Project | Read-only for everyone | Dialog, then Undo | Keep | Archive Courtyard House? | “It becomes read-only for everyone. Files in your storage do not change.” | Archive | Undo or Restore | Keep |
| Disconnect storage | Projects lose their files until reconnected | Not carried out | Dialog that lists the Projects | Disconnect Studio projects? | “4 Projects use this folder. Nothing is deleted.” | Disconnect | Connect again | [UX-101](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-101) |
| Remove a member | Access ends at once | Dialog | Dialog. Offer to hand over open Tasks | Remove Ananya Sharma? | “Access ends now. 6 open Tasks need a new person.” | Remove from Organisation | Invite again | [UX-133](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-133) |
| Delete from Storage | Erases the real file | Dialog that names the file | Keep | Delete Massing studies.skp from storage? | “This deletes the real file for everyone. CWOS cannot restore it.” | Delete from Storage | Only from the studio’s own backup | Keep |
| Empty Trash, delete for good | No way back | Dialog | Dialog, red button | Delete 3 Tasks for good? | “This cannot be undone.” | Delete for good | None | Keep |
| Delete account | Ends personal access | Typed text and fresh sign in (read in the code) | Keep | Delete your account? | Say what stays with the studio | Delete account | As the specification says | Keep |
| Delete Organisation | Ends the studio in CWOS | Typed name and fresh sign in (read in the code) | Keep | Delete Meridian Architecture Studio? | Say that files in storage stay | Delete Organisation | As the specification says | Keep |
| Transfer ownership | Another person gets full control | Dialog and fresh sign in (read in the code) | Keep | Make Ananya Sharma the Owner? | “You become an Admin.” | Transfer ownership | The new Owner can transfer back | Keep |

People, numbers and names in the texts are examples. Security checks stay as they are.

References: [Nielsen Norman Group: Confirmation dialogs](https://www.nngroup.com/articles/confirmation-dialog/), [Nielsen Norman Group: Modal and nonmodal dialogs](https://www.nngroup.com/articles/modal-nonmodal-dialog/), [Apple HIG: Popovers](https://developer.apple.com/design/human-interface-guidelines/popovers), [Apple HIG: Alerts](https://developer.apple.com/design/human-interface-guidelines/alerts), [Ant Design: Modal](https://ant.design/components/modal/), [GitHub: Delete an organisation](https://docs.github.com/en/organizations/managing-organization-settings/deleting-an-organization-account), [Asana: Undo and restore](https://help.asana.com/s/article/recover-deleted-tasks-projects-and-more?language=en_US), [Todoist: Delete a task](https://www.todoist.com/help/todoist/features/introduction-to-tasks-080OAXric).

<a id="ux-145"></a>
## UX-145 Some layers ignore Escape and keep focus outside

| Module | Page | Component | Workflow | Specification | Priority | Type |
|---|---|---|---|---|---|---|
| Interaction | New Event, File Details, Task details | Overlays | Open and close | UX §13–14; repository menu rules | High | Inconsistency |

**Decision:** Awaiting owner review

**Today:** Fifteen of the measured layers move focus inside and close on Escape. New Event, File Details and the Task panel do not close on Escape. New Event and File Details also leave focus on the page. Close is × in dialogs and the word Close in panels.

![Existing application](../18-CURRENT-SCREENSHOTS/probe-overlays/07-new-event.png)

**Problem:** The same key works in one place and not in the next. Affects: Keyboard users. How often: Daily. Principle: Consistency and standards.

**References**

1. [W3C: Authoring Practices 1.2](https://www.w3.org/TR/2021/NOTE-wai-aria-practices-1.2-20211129/). Describes keys and focus for dialogs, menus, trees and grids. Good: One shared behaviour. Less good: Long document. For CWOS: Dialogs take focus, and Escape closes them.
2. [Apple HIG: Popovers](https://developer.apple.com/design/human-interface-guidelines/popovers). Use for a small amount of content, one at a time, and a sheet on small screens. Good: Clear limit. Less good: Apple platforms first. For CWOS: One popover at a time, closed in a known way.

**Options**

| Option | What happens | Path | Good | Less good | Effort | Specification |
|---|---|---|---|---|---|---|
| A (advice) | One rule for every layer: focus goes in, Escape and × close, focus returns. Panels ask first when something is unsaved. | Open → Escape | One habit everywhere. | None found. | Small | None. Fits the current specification. |

No mockup. The change is described in words.

**Advice: option A.** The rule and the shared part already exist.

- **Expected gain:** No surprises.
- **Access:** Large improvement.
- **Risk:** Keep the unsaved warning.
