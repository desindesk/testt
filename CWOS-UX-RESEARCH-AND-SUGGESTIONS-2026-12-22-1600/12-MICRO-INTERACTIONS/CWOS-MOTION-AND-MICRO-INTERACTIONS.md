# Motion and small reactions

22 December 2026. Advice only. Nothing in the application was changed. The three token names are proposals. No token was changed.

| What | Why | When | Kind | ms | Easing | Token | You see | Reference | Reduced motion | Care |
|---|---|---|---|---|---|---|---|---|---|---|
| Button and icon hover | Shows it can be pressed | Pointer | Colour | 120 | ease-out (0.22, 1, 0.36, 1) | --motion-fast (proposed) | Tint | [Microsoft: Motion in Windows](https://learn.microsoft.com/en-us/windows/apps/design/signature-experiences/motion) | Same, no movement | Colour only |
| Button press | Confirms the press | Press | Colour | 120 | ease-out (0.22, 1, 0.36, 1) | --motion-fast (proposed) | Darker tint | [Ant Design: Feedback](https://ant.design/docs/spec/feedback/) | Same | No shrinking |
| Selected row | Shows what is chosen | Click | Colour | 120 | ease-out (0.22, 1, 0.36, 1) | --motion-fast (proposed) | Blue tint | [Ant Design: Feedback](https://ant.design/docs/spec/feedback/) | Same | No delay before the tint |
| Focus ring | Shows the place | Keyboard | None | 0 | none | none | Ring | [W3C: Authoring Practices 1.2](https://www.w3.org/TR/2021/NOTE-wai-aria-practices-1.2-20211129/) | Same | Must be instant |
| Dropdown, popover, tooltip | Shows where it comes from | Click | Fade and 4 px | 180 | ease-out (0.22, 1, 0.36, 1) | --motion-base (proposed) | Opens at its trigger | [Material Design 3: Easing and duration](https://m3.material.io/styles/motion/easing-and-duration/tokens-specs) | Appears at once | transform and opacity only |
| Dialog | Marks a change of task | Command | Fade and small scale | 240 | ease-out (0.22, 1, 0.36, 1) | --motion-slow (proposed) | Closes in 180 ms | [Ant Design: Modal](https://ant.design/components/modal/) | Fade only | Closing is shorter |
| Side panel | Shows it belongs to the list | Open record | Slide 16 px and fade | 240 | ease-out (0.22, 1, 0.36, 1) | --motion-slow (proposed) | List stays still | [Microsoft Fluent 2: Motion](https://fluent2.microsoft.design/motion) | Appears at once | Do not animate width |
| Sidebar | Explains where it went | « or Ctrl+\ | Width | 240 | ease-out (0.22, 1, 0.36, 1) | --motion-slow (proposed) | Page widens once at the end | [Notion: Sidebar](https://www.notion.com/help/navigate-with-the-sidebar) | At once | Avoid layout work on each frame |
| Tab change | None needed | Click | None | 0 | none | none | Underline moves | [Material Design 3: Easing and duration](https://m3.material.io/styles/motion/easing-and-duration/tokens-specs) | Same | Content must not slide |
| Folder and section opening | Shows what belongs inside | Click | Fade of the rows | 180 | ease-out (0.22, 1, 0.36, 1) | --motion-base (proposed) | Arrow turns | [Material Design 3: Easing and duration](https://m3.material.io/styles/motion/easing-and-duration/tokens-specs) | At once | No height animation for more than 50 rows |
| Task done | Small reward, time to undo | Click circle | Check appears, row fades after 1 second | 180 | ease-out (0.22, 1, 0.36, 1) | --motion-base (proposed) | Undo message | [Todoist: Complete with Undo](https://www.todoist.com/help/todoist/features/complete-a-task-with-a-recurring-date-dmI6SVqdP) | Check only | The only place for a little joy |
| Pin, Unpin | Links row and sidebar | Click | Icon fills | 120 | ease-out (0.22, 1, 0.36, 1) | --motion-fast (proposed) | Name appears in Pin | [Notion: Customize your sidebar](https://www.notion.com/en-gb/help/customize-your-sidebar) | Same | No flying objects |
| Board card, drag preview | Shows what moves | Drag | Follows the pointer | 0 | none | none | Slight shadow, drop line | [Pinterest: Reorder Pins and sections](https://help.pinterest.com/en/article/organize-pins-and-sections) | Same | 60 frames with 200 cards is the goal, not a measured result |
| Insert and remove a row | Explains the change | Create, delete | Fade | 180 | ease-out (0.22, 1, 0.36, 1) | --motion-base (proposed) | New row tinted once | [Microsoft Fluent 2: Motion](https://fluent2.microsoft.design/motion) | At once | None |
| Reorder | Shows the new place | Drop | Slide into place | 180 | ease-out (0.22, 1, 0.36, 1) | --motion-base (proposed) | Others make room | [Asana: Project tabs](https://help.asana.com/s/article/project-customization-and-views?language=en_US) | At once | transform only |
| Calendar next and previous | None needed | Click | None | 0 | none | none | Week changes at once | [Google Calendar: Create an event](https://support.google.com/calendar/answer/72143) | Same | Sliding weeks delay planning |
| Message with Undo | Noticeable, not loud | After an act | Fade and 8 px | 180 | ease-out (0.22, 1, 0.36, 1) | --motion-base (proposed) | Stays 10 seconds | [Asana: Undo and restore](https://help.asana.com/s/article/recover-deleted-tasks-projects-and-more?language=en_US) | Fade only | Waits while the pointer is on it |
| Saving | Calm trust | Autosave | Text change | 0 | none | none | Saving, Saved | [Nielsen Norman Group: Indicators, validations, notifications](https://www.nngroup.com/articles/indicators-validations-notifications/) | Same | No spinner for less than 1 second |
| Loading rows | Shows the coming layout | Load after 300 ms | Soft pulse | 1200 | ease-in-out | none | Rows in place | [Nielsen Norman Group: Skeleton screens](https://www.nngroup.com/articles/skeleton-screens/) | Still rows | Only after 300 ms |
| AI answer | Shows work in progress | Send | Text appears as it arrives | 0 | none | none | Stop button | [Glean: Citations](https://docs.glean.com/user-guide/assistant/glean-chat/glean-chat-citations/glean-citations) | Same | Never fake a typing effect |

## Use motion for

Where something came from, where it went, and that an act worked.

## Avoid it for

Tabs, weeks, loading that takes less than 300 ms, decoration, and anything that makes a person wait.

<a id="ux-144"></a>
## UX-144 Motion uses eleven different lengths

| Module | Page | Component | Workflow | Specification | Priority | Type |
|---|---|---|---|---|---|---|
| Design system | All pages | Motion | Every page | UX §44 | Low | Inconsistency |

**Decision:** Awaiting owner review

**Today:** The style file contains eleven lengths from 120 to 320 ms. On Tasks, rows change colour in 140 ms while controls use 120, 150, 160, 200, 220 and 300 ms.

![Existing application](../18-CURRENT-SCREENSHOTS/tasks/02-tasks-list.png)

**Problem:** Small differences feel restless without anyone knowing why. Affects: Everyone. How often: Always. Principle: Consistency.

**References**

1. [Microsoft: Motion in Windows](https://learn.microsoft.com/en-us/windows/apps/design/signature-experiences/motion). Windows uses a small set of times: 167, 250 and 333 ms. Good: Three times cover everything. Less good: Made for Windows apps. For CWOS: Three times cover a whole operating system.
2. [Microsoft Fluent 2: Motion](https://fluent2.microsoft.design/motion). Motion is short, natural and longer for larger things. Good: Consistent feel. Less good: No exact values for the web. For CWOS: Short, and longer for larger things.
3. [Material Design 3: Easing and duration](https://m3.material.io/styles/motion/easing-and-duration/tokens-specs). Named steps run from 50 ms upwards. Good: Names instead of loose numbers. Less good: More steps than CWOS needs. For CWOS: Named steps instead of loose numbers.

**Options**

| Option | What happens | Path | Good | Less good | Effort | Specification |
|---|---|---|---|---|---|---|
| A (advice) | Three steps: 120 ms for colour, 180 ms for menus and popovers, 240 ms for panels and dialogs. One ease-out curve. None with reduced motion. | No change in use | One rhythm. | None found. | Small | None. Fits the current specification. |

Proposed design: [motion.png](../19-PROPOSED-MOCKUPS/motion.png)

**Advice: option A.** It is close to today’s values, so nothing feels foreign.

- **Expected gain:** A quiet, premium feel.
- **Access:** Reduced motion already works and stays.
- **Risk:** None found.
