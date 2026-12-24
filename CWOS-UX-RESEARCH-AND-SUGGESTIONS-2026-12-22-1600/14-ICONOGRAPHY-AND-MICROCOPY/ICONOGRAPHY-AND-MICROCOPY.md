# Words and icons

22 December 2026. Advice only. Nothing in the application was changed.

## Words

| Now | Proposed | Where | Why |
|---|---|---|---|
| 587fc789-6fc6-… | Courtyard House / 03 Concept | Move, Copy | Codes mean nothing to people |
| Courtyard House (local_fs) | Courtyard House · D:/Studio | Move, Copy | Technical |
| Approve copy-verify-delete if moving across storage providers | These folders are on different storage. CWOS copies the file, checks it, then deletes the original. | Move | Says what happens |
| Move file or folder | Move “Massing studies.skp” | Move | Names the object |
| writable storage destination | a folder where CWOS may save | New Project | Plain |
| real Project directory | Project folder | New Project | Plain |
| Filter: Stage = Tender | Stage: Tender | View | Reads like a form, not code |
| Entitlement verified through | Plan active until | Billing | Plain |
| 1. Subscription | Subscription | Settings | Numbers say nothing |
| MVP workflows | Remove | Help | Internal word |
| 01 Current Home, 02 Split Launcher, 03 Adaptive Home | Simple, Split, With suggestions | Preferences | Internal numbers |
| Device 800da440 | Chrome on Windows | Sessions | Recognisable |
| Recently deleted | Trash | Notes, Tasks | One word |
| Open Project (on a file result) | Open, Show in Project | Search | Says what happens |
| Ask anything or search your workspace… | Search Projects, files, notes and people | Home without AI | Honest |
| Project Tasks, Project Schedule… | Tasks, Schedule… | Project tabs | Your decision |
| Overview | About, Notes, Documents | Project tabs | Your decision |
| Close (in panels) | × with the name Close | Side panels | Same as dialogs |
| Send invitations / updates… | Send updates to 4 people | Event | Says who gets mail |

## One word, one meaning

| Use | For | Not |
|---|---|---|
| Pin | Personal shortcut in the sidebar | Quick Access. “Keep at top” is the word inside a list |
| Done | A finished Task | Complete |
| Complete | A finished file | Done |
| Trash | Deleted records, 30 days | Recently deleted |
| Delete | Move to Trash | Remove |
| Remove | Take a reference or person out | Delete |
| Hide | Not shown here | Remove |
| Delete from Storage | Erase the real file | Delete |
| Archive | Finished and read-only | Close |
| Work Space | Files of a Project | Workspace |
| Member | A person in the studio | User |
| Contact | A person outside the studio | Member |

“Done” for Tasks and “Complete” for files is today’s wording. One word for both would be simpler. That is your decision.

## Icons

| Thing | Today | Proposed | Note |
|---|---|---|---|
| AI & Search | Robot face in the button, spark in some places | One spark icon everywhere | Two pictures for one thing |
| File types | No icon in Work Space, words in search | Type icon before the name | Missing |
| Search result type | Words only | Icon and group title | Missing |
| Open and close | ▾ and ▴ typed | Shared chevron | Typed characters |
| Column tools | ← → ↔ typed, shown on focus | Menu on the column title | Hard to understand |
| Back | ← typed | Shared arrow with the page name | Same look everywhere |
| More | ⋯ and “More ▾” | ⋯ for one object, More ▾ for navigation | Clear difference |
| Hide sidebar | Panel icon | « with tooltip and key | Hard to notice |
| Pin | Pin icon | Keep | Good |
| Phone menu | The word Menu | Menu icon with a name | Unusual |
| Finish a Task | None | Circle | Missing |
| Delete | Word, sometimes red | Word in the menu, icon only beside the word | An icon alone is not enough |
| Remind me later | None | Clock with words | New |
| Private, shared Board | Word Private | Keep the word | Good |

Icons come only from the approved Ant Design set, 16 px in rows and 18 px in headers. An icon without words needs a tooltip and a name. Reference: [Nielsen Norman Group: Icon usability](https://www.nngroup.com/articles/icon-usability/).

<a id="ux-147"></a>
## UX-147 Some words are for engineers

| Module | Page | Component | Workflow | Specification | Priority | Type |
|---|---|---|---|---|---|---|
| Wording | Everywhere | Labels and messages | Understand | UX §2, §20C; Product §24 | High | Usability issue |

**Decision:** Awaiting owner review. Continues UX-026 of the earlier review

**Today:** “local_fs”, “copy-verify-delete”, “writable destination”, “Entitlement verified through”, “MVP workflows”, “Filter: Stage = Tender”. Trash is also called Recently deleted, and Done is also Complete.

![Existing application](../18-CURRENT-SCREENSHOTS/probe3/02-move-dialog-shows-code.png)

**Problem:** Architects should not need a translator. Affects: Everyone. How often: Daily. Principle: Match the real world.

**References**

1. [Nielsen Norman Group: Confirmation dialogs](https://www.nngroup.com/articles/confirmation-dialog/). Confirm only serious or irreversible actions, name the result and offer undo where possible. Good: Clear rule for every delete. Less good: Needs judgement per action. For CWOS: Name the result on the button.
2. [Nielsen Norman Group: Icon usability](https://www.nngroup.com/articles/icon-usability/). Few icons are understood by all, so they need visible labels. Good: Fewer wrong guesses. Less good: Labels take space. For CWOS: Words beat symbols.
3. [Dropbox: Restore deleted files](https://help.dropbox.com/files-folders/restore-delete/recover-deleted-files-folders). Deleted files can be brought back for a set time. Good: Lower fear of mistakes. Less good: CWOS does not hold the files and cannot promise this. For CWOS: Say plainly what can be brought back.

**Options**

| Option | What happens | Path | Good | Less good | Effort | Specification |
|---|---|---|---|---|---|---|
| A (advice) | Adopt the word list in this package: one word for one meaning. | Read → understand | Cheap and visible. | Help and tests must follow. | Small | Choose one name where UX §20C uses two. |

No mockup. The change is described in words.

**Advice: option A.** The best value for the effort in this list.

- **Expected gain:** Fewer questions.
- **Access:** Clear names.
- **Risk:** None found.
