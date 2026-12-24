# Loading, empty, error and feedback

22 December 2026. Advice only. Nothing in the application was changed.

## Different situations, different words

Names and numbers are examples.

| Situation | Title | Text | Action |
|---|---|---|---|
| No data yet | No Tasks yet | Tasks you create or receive appear here. | New Task |
| No search result | Nothing found for “louvre” | Search matches words in names, notes and Tasks. Check the spelling or try one word. | Clear search |
| Filter hides everything | No files match Stage: Tender | 12 files are hidden by this filter. | Clear filter |
| No permission | You cannot open this Project | Ask a person with Full Access to add you. | Back to Projects |
| Loading failed | Tasks could not be loaded | The server did not answer. Your Tasks are safe. | Try again |
| Storage not reachable | Office server cannot be reached | Check that this computer is on the studio network. | Try again |
| Offline | You are offline | You can keep working here. Changes are saved on this device and sent later. | None |
| Restricted mode | This studio is read-only | The subscription has ended. You can still read and export everything. | Owner: Open Billing |
| Conflict | Ananya changed this Note at 14:05 | Your text is safe. Choose what to keep. | Compare |
| Trash is empty | Trash is empty | Deleted items stay here for 30 days. | None |

## Loading

| When | Show | Reference |
|---|---|---|
| First load of a list | Rows in place after 300 ms | [Nielsen Norman Group: Skeleton screens](https://www.nngroup.com/articles/skeleton-screens/) |
| Refresh | Keep what is visible, small sign in the header | [Nielsen Norman Group: Progress indicators](https://www.nngroup.com/articles/progress-indicators/) |
| Form | Button shows the work and cannot be pressed twice | [Ant Design: Feedback](https://ant.design/docs/spec/feedback/) |
| Search | Keep old results until new ones arrive | [Notion: Search](https://www.notion.com/help/search) |
| AI answer | Text as it arrives, with Stop | [Glean: Citations](https://docs.glean.com/user-guide/assistant/glean-chat/glean-chat-citations/glean-citations) |
| File operation | Progress with count when longer than 2 seconds, Cancel when safe | [Nielsen Norman Group: Progress indicators](https://www.nngroup.com/articles/progress-indicators/) |
| Connecting storage | Step text: Checking folder, Checking access | [Nielsen Norman Group: Progress indicators](https://www.nngroup.com/articles/progress-indicators/) |
| Export | In the background, then a notification | [Nielsen Norman Group: Response times](https://www.nngroup.com/articles/response-times-3-important-limits/) |

## Feedback

| Event | Today | Proposed | Place | Time | Words | Suggestion |
|---|---|---|---|---|---|---|
| Record created | Appears in the list | No message. Tint the new row once | In the list | 1 second |  | — |
| Edited in place | Value changes | No message | In place |  |  | — |
| Autosave | Saving, Saved | Keep | Beside the title | Stays | Saving… / Saved | — |
| Saved without network | Text under every editor | Small sign in the header, notice once | Header | Stays | Saved on this device | [UX-146](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-146) |
| Synced | Sign disappears | Keep. Say Synced only after the server accepted | Header | 3 seconds | Synced | — |
| Sync failed | Not tested | Banner with the reason and Try again | Top of page | Until solved | Two changes could not be synced. Try again | — |
| Hidden, removed, deleted, archived | Only Archive | Message with Undo | Bottom centre | 10 seconds | Task moved to Trash. Undo | [UX-122](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-122) |
| Pinned | Icon fills | No message | In place |  |  | — |
| Link copied | Not available | Short message | Bottom centre | 3 seconds | Link copied | [UX-112](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-112) |
| File moved or copied | Not tested to the end | Message with the place and Show | Bottom centre | 10 seconds | Moved to 04 Design Development. Show | [UX-103](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-103) |
| Long file work | Not measured | Progress with file count and Cancel | Bottom right | Until done | Copying 12 of 40 files | — |
| Storage not reachable | Not tested with a real server | Banner that names the folder | Top of Work Space | Until solved | Office server cannot be reached. Try again | [UX-101](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-101) |
| Access changed | Not tested by hand | Page that says who can help | Page | Stays | You no longer have access to this Project. Ask Ananya Sharma | — |
| AI is working | State in the panel | Name the real step, with Stop | In the answer | Until done | Reading 3 files | — |
| Export ready | Not tested | Notification | Bell | Stays | Your export is ready | — |
| Field error | Red text | Below the field, when leaving it | Field | Until fixed | Enter a date after today | — |
| Several messages | Not seen | One at a time, the newest. Same message counts up | Bottom centre |  | 3 files hidden. Undo | — |

Messages are announced to screen readers once. Errors stay until closed. Never say Synced before the server has accepted the change.

<a id="ux-151"></a>
## UX-151 Empty pages say what is missing, not what to do

| Module | Page | Component | Workflow | Specification | Priority | Type |
|---|---|---|---|---|---|---|
| Design system | Trash, Former Members, lists | Empty states | First use | UX §43; check M-0343 | Low | Optional enhancement |

**Decision:** Awaiting owner review

**Today:** A large grey box picture with a sentence. Some lists show only “No attachments.”

![Existing application](../18-CURRENT-SCREENSHOTS/projects/06-projects-trashed.png)

**Problem:** The first impression of a module is an empty tray. Affects: New users. How often: First weeks. Principle: Help people start.

**References**

1. [Nielsen Norman Group: Progressive disclosure](https://www.nngroup.com/articles/progressive-disclosure/). Show the main options first and the rest on request. More than two levels confuses. Good: Calm screens with full power. Less good: The split must be right. For CWOS: One main action at a time.
2. [Notion: Gallery view](https://www.notion.com/help/galleries). Cards show a preview image in three sizes. Properties can be hidden. Good: People recognise work by picture. Less good: Empty previews look unfinished. For CWOS: Previews and examples make purpose clear.

**Options**

| Option | What happens | Path | Good | Less good | Effort | Specification |
|---|---|---|---|---|---|---|
| A (advice) | One line of purpose, one button, and no picture for small lists. | Empty → press the button | Leads forward. | Text to write for each page. | Small | None. Fits the current specification. |

No mockup. The change is described in words.

**Advice: option A.** Page tips already give the purpose. The empty state should give the action.

- **Expected gain:** A faster first use.
- **Access:** Text instead of picture.
- **Risk:** Do not offer actions the person may not take.

<a id="ux-146"></a>
## UX-146 A technical notice stays on every Notes page

| Module | Page | Component | Workflow | Specification | Priority | Type |
|---|---|---|---|---|---|---|
| Design system | Notes, Documents and others | Messages | Know that work is safe | Product §23; UX §9, §43 | Medium | Usability issue |

**Decision:** Awaiting owner review

**Today:** Under each Notes and Documents page a line explains that a browser may clear offline work. It never goes away. Hide gives no message, while a saved Project does.

![Existing application](../18-CURRENT-SCREENSHOTS/project/14-note-editor.png)

**Problem:** A warning that is always there is not read, and it worries people for no reason. Affects: Everyone. How often: Daily. Principle: Visibility of status.

**References**

1. [Nielsen Norman Group: Indicators, validations, notifications](https://www.nngroup.com/articles/indicators-validations-notifications/). Pick the message type by who caused it and what the person must do. Good: Fewer needless messages. Less good: None. For CWOS: Choose the message by who caused it and what must be done.
2. [Ant Design: Feedback](https://ant.design/docs/spec/feedback/). Lists when to use a message, notification, popconfirm or dialog. Good: It is the CWOS design system. Less good: Leaves some choices open. For CWOS: Avoid reminders that are not needed.
3. [Dropbox: Sync icons](https://help.dropbox.com/sync/sync-icons-windows). Each file shows a small icon for synced, syncing, ignored or failed. Good: State is seen where the file is. Less good: Icons need a legend. For CWOS: Show state at the item, by a small icon.

**Options**

| Option | What happens | Path | Good | Less good | Effort | Specification |
|---|---|---|---|---|---|---|
| A (advice) | Show the notice once, the first time someone works offline in a browser. Keep the text in Preferences. | Go offline → notice | Shown when it matters. | None found. | Small | None. Fits the current specification. |

No mockup. The change is described in words.

**Advice: option A.** It keeps the honesty and drops the noise.

- **Expected gain:** Calmer writing pages.
- **Access:** Announced once.
- **Risk:** Never claim “synced” before the server agrees.

<a id="ux-109"></a>
## UX-109 Hiding a file gives no message and no Undo

| Module | Page | Component | Workflow | Specification | Priority | Type |
|---|---|---|---|---|---|---|
| Work Space | File menu → Hide from Work Space | Feedback | Tidy a Project | UX §20C; Product §24 | High | Usability issue |

**Decision:** Awaiting owner review

**Today:** The row disappears at once. No message and no Undo were shown in the test. Show hidden items sits in the ⋯ menu.

![Existing application](../18-CURRENT-SCREENSHOTS/probe3/01-after-hide.png)

**Problem:** It looks the same as deleting a real file. Affects: Everyone with Edit access. How often: Weekly. Principle: User control and freedom.

**References**

1. [Nielsen Norman Group: User control and freedom](https://www.nngroup.com/articles/user-control-and-freedom/). People need a visible way out and a visible Undo. Good: Safe exploration. Less good: None. For CWOS: Undo must be visible.
2. [Todoist: Complete with Undo](https://www.todoist.com/help/todoist/features/complete-a-task-with-a-recurring-date-dmI6SVqdP). After completing, an Undo message appears at the bottom left for a few seconds. Good: One click to complete and one to recover. Less good: The message is short, so people can miss it. For CWOS: A short message with Undo.
3. [Ant Design: Feedback](https://ant.design/docs/spec/feedback/). Lists when to use a message, notification, popconfirm or dialog. Good: It is the CWOS design system. Less good: Leaves some choices open. For CWOS: Ant Design message suits this.

**Options**

| Option | What happens | Path | Good | Less good | Effort | Specification |
|---|---|---|---|---|---|---|
| A (advice) | Message: “Material board.psd is hidden. The file stays in your storage.” with Undo. | Hide → message → Undo | Clear and calm. Same as Archive. | None found. | Small | None. Fits the current specification. |

No mockup. The change is described in words.

**Advice: option A.** The same pattern now works for Archive.

- **Expected gain:** No fear of losing files.
- **Access:** Announced as a status message.
- **Risk:** None found.
