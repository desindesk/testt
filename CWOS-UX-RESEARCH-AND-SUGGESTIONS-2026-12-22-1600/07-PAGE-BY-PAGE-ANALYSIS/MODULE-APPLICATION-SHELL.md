# Application shell

22 December 2026. Advice only. Nothing in the application was changed.

## Home

![Existing application: Home](../18-CURRENT-SCREENSHOTS/home/01-home-owner.png)

- **For:** Ask, search or go to a module
- **From top to bottom:** Greeting, one field, module tiles, much free space.
- **Right form?** Full page is right. The free space is intended.
- **Keep:** Quiet. No widgets.
- **Change:** Honest hint text when AI is off.
- **Recommendations:** [UX-136](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-136)

## Top bar

![Existing application: Top bar](../18-CURRENT-SCREENSHOTS/projects/01-projects-active.png)

- **For:** Move between main areas
- **From top to bottom:** Name, four items, bell, person.
- **Right form?** Keep. Add More.
- **Keep:** Few items, clear current page.
- **Change:** People and Contacts under More.
- **Recommendations:** [UX-113](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-113)

## My Work sidebar

![Existing application: My Work sidebar](../18-CURRENT-SCREENSHOTS/library/01-org-library.png)

- **For:** Reach personal modules and Pin
- **From top to bottom:** Six items, then Pin.
- **Right form?** Keep on work pages. Remove from Settings and Preferences.
- **Keep:** Approved order. Chat below Meetings.
- **Change:** Easier collapse control with a key.
- **Recommendations:** [UX-114](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-114)

## Profile menu

![Existing application: Profile menu](../18-CURRENT-SCREENSHOTS/home/02-profile-menu-open.png)

- **For:** Account, theme, help
- **From top to bottom:** Name, links, theme, sign out.
- **Right form?** Popover is right.
- **Keep:** Everything. This is the best overlay in CWOS.
- **Change:** Nothing.
- **Recommendations:** None

## Offline and sync signs

![Existing application: Offline and sync signs](../18-CURRENT-SCREENSHOTS/offline/01-work-space-offline.png)

- **For:** Know that work is safe
- **From top to bottom:** A small sign in the header and a line below editors.
- **Right form?** Header sign is right. The permanent line is not.
- **Keep:** Honest words.
- **Change:** Show the notice once.
- **Recommendations:** [UX-146](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-146)

## Suggestions for this module

| ID | Suggestion | Priority | Option | Effort | Decision | References |
|---|---|---|---|---|---|---|
| [UX-136](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-136) | The field invites questions it cannot answer | High | A: Without AI the hint says “Search Projects, files, notes and people”. An empty result offers links: Tasks due today, This week’s meetings. | Small | Awaiting owner review | [Microsoft Copilot: Review sources](https://support.microsoft.com/en-us/microsoft-365-copilot/control-review-sources-copilot-chat), [Glean: Citations](https://docs.glean.com/user-guide/assistant/glean-chat/glean-chat-citations/glean-citations), [Notion: Search](https://www.notion.com/help/search) |
| [UX-113](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-113) | People and Contacts can be reached only through Home | High | B: Add More with People, Contacts and Organisation Settings. More shows the current page name when one is open. | Small | Owner chose option B. Add both under More (22 December 2026) | [Slack: User groups](https://slack.com/help/articles/212906697), [Microsoft 365: Admin center overview](https://learn.microsoft.com/en-us/microsoft-365/admin/admin-overview/admin-center-overview?view=o365-worldwide), [Nielsen Norman Group: Icon usability](https://www.nngroup.com/articles/icon-usability/) |
| [UX-114](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-114) | The My Work sidebar stays open on pages that are not My Work | Medium | A: Follow Notion. The sidebar stays on work pages and collapses with « or Ctrl+\. The choice is remembered. Settings, Preferences, Profile, Organisation Settings and Help show only their own menu. | Small to medium | Owner chose option A. Follow Notion: no work sidebar in Settings and Preferences (22 December 2026) | [Notion: Sidebar](https://www.notion.com/help/navigate-with-the-sidebar), [Notion: Customize your sidebar](https://www.notion.com/en-gb/help/customize-your-sidebar), [Notion: Keyboard shortcuts](https://www.notion.com/help/keyboard-shortcuts) |
| [UX-146](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-146) | A technical notice stays on every Notes page | Medium | A: Show the notice once, the first time someone works offline in a browser. Keep the text in Preferences. | Small | Awaiting owner review | [Nielsen Norman Group: Indicators, validations, notifications](https://www.nngroup.com/articles/indicators-validations-notifications/), [Ant Design: Feedback](https://ant.design/docs/spec/feedback/), [Dropbox: Sync icons](https://help.dropbox.com/sync/sync-icons-windows) |

## Journeys that pass through

[J02 New employee joining an Organisation](../03-CURRENT-USER-JOURNEYS/CWOS-COMPLETE-USER-JOURNEYS.md#j02), [J06 Opening an existing Project](../03-CURRENT-USER-JOURNEYS/CWOS-COMPLETE-USER-JOURNEYS.md#j06), [J14 Adding an attachment](../03-CURRENT-USER-JOURNEYS/CWOS-COMPLETE-USER-JOURNEYS.md#j14), [J26 Asking AI a Project-related question](../03-CURRENT-USER-JOURNEYS/CWOS-COMPLETE-USER-JOURNEYS.md#j26), [J27 Reviewing AI-generated content](../03-CURRENT-USER-JOURNEYS/CWOS-COMPLETE-USER-JOURNEYS.md#j27), [J30 Inviting Members](../03-CURRENT-USER-JOURNEYS/CWOS-COMPLETE-USER-JOURNEYS.md#j30), [J33 Working offline](../03-CURRENT-USER-JOURNEYS/CWOS-COMPLETE-USER-JOURNEYS.md#j33), [J34 Reconnecting and synchronising](../03-CURRENT-USER-JOURNEYS/CWOS-COMPLETE-USER-JOURNEYS.md#j34), [J35 Resolving conflicts](../03-CURRENT-USER-JOURNEYS/CWOS-COMPLETE-USER-JOURNEYS.md#j35), [J38 Updating account settings](../03-CURRENT-USER-JOURNEYS/CWOS-COMPLETE-USER-JOURNEYS.md#j38)
