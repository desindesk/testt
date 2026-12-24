# A more refined look with the same design

22 December 2026. Advice only. Nothing in the application was changed. No new colours, fonts or design system.

| Topic | Today | Standard | Suggestion |
|---|---|---|---|
| Typography | Titles 18 or 20 px, weight 600 or 700 | Page 20/600, section 16/600, text 14/400, quiet text 12/400 | [UX-143](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-143) |
| Heights | 22, 24, 30, 32, 35, 36 px | 32 px, 24 px in rows, 44 px on touch | [UX-143](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-143) |
| Corners | 2, 4, 6, 8, 10 px | 4 px small parts, 6 px buttons and fields, 8 px cards and layers | [UX-143](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-143) |
| Spacing | Mostly 8 px steps | 4, 8, 12, 16, 24 px only | [UX-143](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-143) |
| Containers | Cards around Guide and tips, templates and Overview sections | A card only for a thing that can be opened or moved. Sections use a title and space | [UX-140](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-140) |
| Tables | Rows about 47 px, repeated headers | Rows 40 px as an option, one header | [UX-106](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-106) |
| Borders and shadows | 1 px borders, few shadows | Keep. Shadow only for layers | Keep |
| Colour | Neutral with blue selection | Keep. Red only for final danger | [UX-152](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-152) |
| Dark mode | Follows the light layout | Keep. Correct two contrast values | Keep |
| Page width | Full width | Keep for files and calendars. 720 px for reading and settings | [UX-140](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-140) |
| Motion | 11 lengths | 120, 180, 240 ms | [UX-144](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-144) |

## What works against a premium look

- **Inconsistent:** two button sizes, six field heights.
- **Unfinished:** numbered names, forms that do not save.
- **Technical:** codes and engineering words.
- **Crowded:** 161 controls in Work Space, three buttons on every Board card.
- **Empty:** Home, on purpose. Leave it.
- **Hard to scan:** repeated headers, equal search cards.

<a id="ux-143"></a>
## UX-143 The same parts come in different sizes

| Module | Page | Component | Workflow | Specification | Priority | Type |
|---|---|---|---|---|---|---|
| Design system | All pages | Buttons, fields, headings | Every page | UX §44; DESIGN-SYSTEM-RULES.md | High | Inconsistency |

**Decision:** Owner chose option A. 32 px on pages (22 December 2026)

**Today:** Main buttons are 24 px high on most pages and 32 px in Settings. Fields are 30, 32, 35 or 36 px. Page titles are weight 600 or 700, 18 px in Chat, and Library’s title is a second-level heading.

![Existing application](../18-CURRENT-SCREENSHOTS/people/01-people-members.png)

More: [library/01-org-library.png](../18-CURRENT-SCREENSHOTS/library/01-org-library.png)

**Problem:** This is the main reason the product looks assembled rather than designed. A 24 px main button is also the smallest size allowed. Affects: Everyone. How often: Always. Principle: Consistency and standards.

**References**

1. [W3C: Target size (2.5.8)](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html). Targets are at least 24 by 24 CSS pixels, or have enough space around them. Good: Fewer wrong clicks. Less good: A minimum, not a comfortable size. For CWOS: 24 px is the minimum, not the goal.
2. [Ant Design: Feedback](https://ant.design/docs/spec/feedback/). Lists when to use a message, notification, popconfirm or dialog. Good: It is the CWOS design system. Less good: Leaves some choices open. For CWOS: Use the design system’s own rules for the same case.

**Options**

| Option | What happens | Path | Good | Less good | Effort | Specification |
|---|---|---|---|---|---|---|
| A (advice) (your choice) | Three sizes with one rule: 32 px for page actions and fields, 24 px inside rows only, 44 px on touch. One title style: 20 px, weight 600. | No change in use | Calmer and easier to hit. | Toolbars grow by 8 px. | Small to medium | None. Fits the current specification. |
| B | Keep 24 px for density and move the others to it. | No change in use | More rows on screen. | Hard to hit. Looks cramped. | Small | None. Fits the current specification. |

Proposed design: [consistency.png](../19-PROPOSED-MOCKUPS/consistency.png)

**Advice: option A.** 32 px is Ant Design’s own normal size.

- **Expected gain:** The strongest visual gain for the least work.
- **Access:** Comfortable targets.
- **Risk:** Check wrapping at 1024 px.

<a id="ux-152"></a>
## UX-152 Red outlined buttons repeat in ordinary lists

| Module | Page | Component | Workflow | Specification | Priority | Type |
|---|---|---|---|---|---|---|
| Design system | Reminders, Teams, Invitations, Sessions | Red buttons | Tidy lists | DESIGN-SYSTEM-RULES.md; UX §20C | Medium | Inconsistency |

**Decision:** Awaiting owner review

**Today:** Each reminder has a red Delete. Invitations have a red Cancel. Team details has a red Archive Team, although archiving can be undone.

![Existing application](../18-CURRENT-SCREENSHOTS/schedule/05-reminders.png)

More: [people/04-team-details.png](../18-CURRENT-SCREENSHOTS/people/04-team-details.png)

**Problem:** Red loses its meaning when it marks everyday actions. Affects: Everyone. How often: Weekly. Principle: Visual hierarchy.

**References**

1. [Nielsen Norman Group: Confirmation dialogs](https://www.nngroup.com/articles/confirmation-dialog/). Confirm only serious or irreversible actions, name the result and offer undo where possible. Good: Clear rule for every delete. Less good: Needs judgement per action. For CWOS: Keep strong signals for serious results.
2. [Notion: Members and guests](https://www.notion.com/help/add-members-admins-guests-and-groups). Members are listed in one table. Remove sits in each person’s menu. Access returns if they rejoin within 30 days. Good: Calm table and a safety net. Less good: Settings are two levels deep. For CWOS: Rare actions live in the row menu.

**Options**

| Option | What happens | Path | Good | Less good | Effort | Specification |
|---|---|---|---|---|---|---|
| A (advice) | Red only for actions that cannot be undone. Others go to ⋯ in normal colour, with Undo. | ⋯ → Delete → Undo | Red means danger again. | One more click for rare acts. | Small | None. Fits the current specification. |

No mockup. The change is described in words.

**Advice: option A.** It is one rule for the product.

- **Expected gain:** Calmer lists.
- **Access:** Meaning never by colour alone.
- **Risk:** None found.

<a id="ux-150"></a>
## UX-150 Dates still appear in two formats

| Module | Page | Component | Workflow | Specification | Priority | Type |
|---|---|---|---|---|---|---|
| Design system | Task details, New Event | Dates and small icons | Read a date | UX §44 | Low | Inconsistency |

**Decision:** Awaiting owner review. Continues UX-030 of the earlier review

**Today:** Pickers in Tasks and New Event show 2026-12-19 and 2026-12-22 16:02. New Meeting shows 22 Dec 2026, 16:02. ▾ and arrows are typed characters in some buttons.

![Existing application](../18-CURRENT-SCREENSHOTS/tasks/05-task-detail.png)

More: [schedule/04-schedule-new-menu-or-form.png](../18-CURRENT-SCREENSHOTS/schedule/04-schedule-new-menu-or-form.png)

**Problem:** Two formats in one form make people check twice. Affects: Everyone. How often: Daily. Principle: Consistency.

**References**

1. [Outlook: Time zones](https://support.microsoft.com/office/manage-time-zone-settings-in-outlook-65239869-12e7-4a9d-bca1-76b0ad7ce273). Times are shown in the person’s own zone. Good: One time for one event. Less good: A second zone is needed only by some. For CWOS: One time shown one way.
2. [Ant Design: Feedback](https://ant.design/docs/spec/feedback/). Lists when to use a message, notification, popconfirm or dialog. Good: It is the CWOS design system. Less good: Leaves some choices open. For CWOS: Use the shared part.

**Options**

| Option | What happens | Path | Good | Less good | Effort | Specification |
|---|---|---|---|---|---|---|
| A (advice) | Use 22 Dec 2026, 16:02 everywhere, and shared icons. | No change in use | One look. | None found. | Small | None. Fits the current specification. |

No mockup. The change is described in words.

**Advice: option A.** The shared part exists.

- **Expected gain:** Small, visible polish.
- **Access:** Dates read well aloud.
- **Risk:** None found.

<a id="ux-132"></a>
## UX-132 Pickers repeat a solid button on every row

| Module | Page | Component | Workflow | Specification | Priority | Type |
|---|---|---|---|---|---|---|
| Boards | Templates and Add record | Picker rows | Start from a template | UX §20A; design system button rule | Low | Inconsistency |

**Decision:** Awaiting owner review

**Today:** Each template has a full-width black Use Template button, and each record a black Add button. The dialog is 480 px wide for 12 templates.

![Existing application](../18-CURRENT-SCREENSHOTS/boards/02-board-templates.png)

**Problem:** When everything is primary, nothing is. Affects: Designers. How often: Weekly. Principle: Visual hierarchy.

**References**

1. [Ant Design: Modal](https://ant.design/components/modal/). A dialog collects input or shows information without leaving the page. Good: Already in use. Less good: Easy to overuse. For CWOS: A dialog should have one main action.
2. [Notion: Gallery view](https://www.notion.com/help/galleries). Cards show a preview image in three sizes. Properties can be hidden. Good: People recognise work by picture. Less good: Empty previews look unfinished. For CWOS: Cards themselves can be the control.

**Options**

| Option | What happens | Path | Good | Less good | Effort | Specification |
|---|---|---|---|---|---|---|
| A (advice) | Make the whole card the button. Show templates in three columns in a wider dialog. In the picker, tick several records and press one Add. | Tick three → Add 3 | Several at once, calmer look. | Slightly larger dialog. | Small | None. Fits the current specification. |

No mockup. The change is described in words.

**Advice: option A.** It follows the design system.

- **Expected gain:** Several records in one go.
- **Access:** Checkboxes with names.
- **Risk:** None found.
