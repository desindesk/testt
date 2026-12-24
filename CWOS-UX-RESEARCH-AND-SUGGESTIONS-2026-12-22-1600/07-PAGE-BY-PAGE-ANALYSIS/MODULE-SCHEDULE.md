# Schedule

22 December 2026. Advice only. Nothing in the application was changed.

## Schedule

![Existing application: Schedule](../18-CURRENT-SCREENSHOTS/schedule/01-schedule-week.png)

- **For:** Week and month
- **From top to bottom:** Title, tabs, five filters, two buttons, grid.
- **Right form?** Full page is right.
- **Keep:** A click on an hour starts an Event.
- **Change:** One New, one Filter, blocks by length.
- **Recommendations:** [UX-125](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-125), [UX-126](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-126)

## New Event

![Existing application: New Event](../18-CURRENT-SCREENSHOTS/probe-overlays/07-new-event.png)

- **For:** Block time
- **From top to bottom:** Box 330 px, placeholders as labels.
- **Right form?** Side panel, as you chose.
- **Keep:** Few fields.
- **Change:** Labels, Escape, side panel.
- **Recommendations:** [UX-128](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-128), [UX-145](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-145)

## Event details

![Existing application: Event details](../18-CURRENT-SCREENSHOTS/probe-keys/03-event-details.png)

- **For:** See and correct
- **From top to bottom:** Popover without Edit.
- **Right form?** Popover is right for reading. Edit opens the panel.
- **Keep:** Short.
- **Change:** Edit.
- **Recommendations:** [UX-124](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-124)

## Reminders

![Existing application: Reminders](../18-CURRENT-SCREENSHOTS/schedule/05-reminders.png)

- **For:** Not forget
- **From top to bottom:** Tab in Schedule with an inline form.
- **Right form?** Tab is right. Form moves to the side panel.
- **Keep:** Simple list.
- **Change:** No red button on each row.
- **Recommendations:** [UX-125](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-125), [UX-152](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-152)

## Suggestions for this module

| ID | Suggestion | Priority | Option | Effort | Decision | References |
|---|---|---|---|---|---|---|
| [UX-125](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-125) | The Schedule toolbar has two create buttons and five filters | Medium | A: One New ▾ with Event, Meeting and Reminder. One Filter button with a count. | Small | Awaiting owner review | [Google Calendar: Create an event](https://support.google.com/calendar/answer/72143), [Google Drive: Filter chips](https://support.google.com/drive/answer/2424384?hl=en), [Nielsen Norman Group: Progressive disclosure](https://www.nngroup.com/articles/progressive-disclosure/) |
| [UX-126](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-126) | Items at the same hour stack below each other | Medium | A: Draw items by start and length, side by side when they overlap. Keep a small clash mark. | Medium | Awaiting owner review | [Apple Calendar: Modify events](https://support.apple.com/guide/calendar/add-modify-or-delete-events-icalwr13-events/mac), [Notion Calendar: Manage events](https://www.notion.com/help/manage-your-calendars-and-events) |
| [UX-128](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-128) | Seven “New” buttons open five different layouts | High | B: One side panel for all shared records: Task, Event, Meeting, Reminder and Contact. Dialogs stay for names only. | Medium to large | Owner chose option B. Same side panel (22 December 2026) | [Google Calendar: Create an event](https://support.google.com/calendar/answer/72143), [Nielsen Norman Group: Modal and nonmodal dialogs](https://www.nngroup.com/articles/modal-nonmodal-dialog/), [Linear: Create more](https://linear.app/docs/creating-issues) |
| [UX-145](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-145) | Some layers ignore Escape and keep focus outside | High | A: One rule for every layer: focus goes in, Escape and × close, focus returns. Panels ask first when something is unsaved. | Small | Awaiting owner review | [W3C: Authoring Practices 1.2](https://www.w3.org/TR/2021/NOTE-wai-aria-practices-1.2-20211129/), [Apple HIG: Popovers](https://developer.apple.com/design/human-interface-guidelines/popovers) |
| [UX-124](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-124) | An Event cannot be edited | Critical | A: Add Edit, which opens the creation form filled in. | Small to medium | Awaiting owner review | [Apple Calendar: Modify events](https://support.apple.com/guide/calendar/add-modify-or-delete-events-icalwr13-events/mac), [Google Calendar: Create an event](https://support.google.com/calendar/answer/72143), [Fantastical: Add events](https://flexibits.com/fantastical/help/adding-events-and-tasks) |
| [UX-152](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-152) | Red outlined buttons repeat in ordinary lists | Medium | A: Red only for actions that cannot be undone. Others go to ⋯ in normal colour, with Undo. | Small | Awaiting owner review | [Nielsen Norman Group: Confirmation dialogs](https://www.nngroup.com/articles/confirmation-dialog/), [Notion: Members and guests](https://www.notion.com/help/add-members-admins-guests-and-groups) |

## Journeys that pass through

[J15 Creating an Event](../03-CURRENT-USER-JOURNEYS/CWOS-COMPLETE-USER-JOURNEYS.md#j15), [J16 Scheduling a Meeting](../03-CURRENT-USER-JOURNEYS/CWOS-COMPLETE-USER-JOURNEYS.md#j16), [J20 Creating a Reminder](../03-CURRENT-USER-JOURNEYS/CWOS-COMPLETE-USER-JOURNEYS.md#j20), [J31 Managing Teams](../03-CURRENT-USER-JOURNEYS/CWOS-COMPLETE-USER-JOURNEYS.md#j31)
