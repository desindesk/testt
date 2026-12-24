# Account and administration

22 December 2026. Advice only. Nothing in the application was changed.

## Profile and Security

![Existing application: Profile and Security](../18-CURRENT-SCREENSHOTS/probe2-misc/01-sessions.png)

- **For:** Name, password, sessions
- **From top to bottom:** Tabs and a list of sessions with codes.
- **Right form?** Page with its own menu, without the My Work sidebar.
- **Keep:** Fresh sign in before serious changes.
- **Change:** Named sessions, Sign out.
- **Recommendations:** [UX-139](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-139), [UX-114](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-114)

## Preferences

![Existing application: Preferences](../18-CURRENT-SCREENSHOTS/settings/08-account-settings.png)

- **For:** Look, alerts, keys
- **From top to bottom:** 3,101 px in one column.
- **Right form?** Three tabs, as you chose.
- **Keep:** Live preview of appearance.
- **Change:** Notifications no longer below shortcuts.
- **Recommendations:** [UX-140](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-140)

## Organisation Settings

![Existing application: Organisation Settings](../18-CURRENT-SCREENSHOTS/probe-storage/01-org-settings-connections.png)

- **For:** Studio details, storage, plan
- **From top to bottom:** Side list and forms.
- **Right form?** Page with its own menu.
- **Keep:** Clear groups.
- **Change:** No numbers in headings.
- **Recommendations:** [UX-114](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-114), [UX-147](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-147)

## Subscription & Billing

![Existing application: Subscription & Billing](../18-CURRENT-SCREENSHOTS/settings/03-org-settings-subscription-billing.png)

- **For:** Plan and cost
- **From top to bottom:** Five numbered sections and dead buttons.
- **Right form?** One short section until payment works.
- **Keep:** Real AI use is shown.
- **Change:** Hide forms that do not save.
- **Recommendations:** [UX-142](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-142)

## Ownership, account and Organisation deletion

No screenshot.

- **For:** Serious changes
- **From top to bottom:** Reviewed in code and tests, not carried out by hand.
- **Right form?** Dialog with typed name and fresh sign in is right.
- **Keep:** Strong checks.
- **Change:** Nothing. Do not shorten.
- **Recommendations:** None

## Founder Control Center

No screenshot.

- **For:** Run the service
- **From top to bottom:** Screens exist, but access is not connected.
- **Right form?** Separate area is right.
- **Keep:** Hidden from customers.
- **Change:** Needs your decision on how the founder is recognised.
- **Recommendations:** None

## Suggestions for this module

| ID | Suggestion | Priority | Option | Effort | Decision | References |
|---|---|---|---|---|---|---|
| [UX-139](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-139) | Active sessions cannot be recognised or signed out | High | A: Show device and browser names, this device first, the last ten sessions, Sign out on each and Sign out all others. | Medium | Awaiting owner review | [Linear: Security and access](https://linear.app/docs/security-and-access) |
| [UX-114](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-114) | The My Work sidebar stays open on pages that are not My Work | Medium | A: Follow Notion. The sidebar stays on work pages and collapses with « or Ctrl+\. The choice is remembered. Settings, Preferences, Profile, Organisation Settings and Help show only their own menu. | Small to medium | Owner chose option A. Follow Notion: no work sidebar in Settings and Preferences (22 December 2026) | [Notion: Sidebar](https://www.notion.com/help/navigate-with-the-sidebar), [Notion: Customize your sidebar](https://www.notion.com/en-gb/help/customize-your-sidebar), [Notion: Keyboard shortcuts](https://www.notion.com/help/keyboard-shortcuts) |
| [UX-140](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-140) | Preferences hides notifications below 33 shortcut fields | Medium | B: Three tabs: General, Notifications, Keyboard shortcuts. Home layout gets plain names, or goes away once you choose one. | Small to medium | Owner chose option B. Three tabs (22 December 2026) | [Todoist: Manage notifications](https://todoist.com/help/articles/360000269065), [Nielsen Norman Group: Progressive disclosure](https://www.nngroup.com/articles/progressive-disclosure/), [Linear: Security and access](https://linear.app/docs/security-and-access) |
| [UX-147](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-147) | Some words are for engineers | High | A: Adopt the word list in this package: one word for one meaning. | Small | Awaiting owner review | [Nielsen Norman Group: Confirmation dialogs](https://www.nngroup.com/articles/confirmation-dialog/), [Nielsen Norman Group: Icon usability](https://www.nngroup.com/articles/icon-usability/), [Dropbox: Restore deleted files](https://help.dropbox.com/files-folders/restore-delete/recover-deleted-files-folders) |
| [UX-142](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-142) | Billing shows forms that do not save | High | A: Until payment works, show plan, seats, trial end and AI use only, with one line: “Online payment is coming. Contact us to change your plan.” | Small | Awaiting owner review | [Stripe: Customer portal](https://docs.stripe.com/customer-management), [GitHub: Delete an organisation](https://docs.github.com/en/organizations/managing-organization-settings/deleting-an-organization-account) |

## Journeys that pass through

[J02 New employee joining an Organisation](../03-CURRENT-USER-JOURNEYS/CWOS-COMPLETE-USER-JOURNEYS.md#j02), [J06 Opening an existing Project](../03-CURRENT-USER-JOURNEYS/CWOS-COMPLETE-USER-JOURNEYS.md#j06), [J35 Resolving conflicts](../03-CURRENT-USER-JOURNEYS/CWOS-COMPLETE-USER-JOURNEYS.md#j35), [J38 Updating account settings](../03-CURRENT-USER-JOURNEYS/CWOS-COMPLETE-USER-JOURNEYS.md#j38), [J39 Managing subscriptions](../03-CURRENT-USER-JOURNEYS/CWOS-COMPLETE-USER-JOURNEYS.md#j39)
