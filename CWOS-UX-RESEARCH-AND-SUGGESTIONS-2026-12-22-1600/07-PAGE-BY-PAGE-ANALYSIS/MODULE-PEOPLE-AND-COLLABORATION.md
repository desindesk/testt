# People and collaboration

22 December 2026. Advice only. Nothing in the application was changed.

## People

![Existing application: People](../18-CURRENT-SCREENSHOTS/people/01-people-members.png)

- **For:** Members and Teams
- **From top to bottom:** Title, tabs, list. Manage Members opens a second list.
- **Right form?** Full page is right. One list would be enough.
- **Keep:** Teams are explained.
- **Change:** Remove and Promote in ⋯.
- **Recommendations:** [UX-133](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-133), [UX-113](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-113)

## Member details

![Existing application: Member details](../18-CURRENT-SCREENSHOTS/people/02-member-details.png)

- **For:** Who is this
- **From top to bottom:** Side panel.
- **Right form?** Side panel is right.
- **Keep:** List stays visible.
- **Change:** Same panel shell as Tasks.
- **Recommendations:** [UX-145](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-145)

## Invitations and Former Members

![Existing application: Invitations and Former Members](../18-CURRENT-SCREENSHOTS/people/08-invitations.png)

- **For:** Open invitations, past people
- **From top to bottom:** Tabs in Manage Members.
- **Right form?** Could be one filter on the People list.
- **Keep:** History is kept.
- **Change:** Quieter Cancel.
- **Recommendations:** [UX-133](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-133), [UX-152](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-152)

## Contacts

![Existing application: Contacts](../18-CURRENT-SCREENSHOTS/contacts/01-contacts-people.png)

- **For:** People outside the studio
- **From top to bottom:** Search and about 90 rows, 6,564 px high.
- **Right form?** Full page is right.
- **Keep:** Companies as a second view.
- **Change:** Phone and email in the list, letters to jump to.
- **Recommendations:** [UX-134](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-134)

## Chat

![Existing application: Chat](../18-CURRENT-SCREENSHOTS/chat/02-chat-conversation.png)

- **For:** Talk about work
- **From top to bottom:** List, conversation.
- **Right form?** Full page is right.
- **Keep:** Shared records check access for each reader.
- **Change:** Same title size as other pages.
- **Recommendations:** [UX-143](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-143)

## Suggestions for this module

| ID | Suggestion | Priority | Option | Effort | Decision | References |
|---|---|---|---|---|---|---|
| [UX-133](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-133) | Every member row shows “Remove from Organisation” in red | Medium | A: Move Promote and Remove into ⋯. | Small | Awaiting owner review | [Notion: Members and guests](https://www.notion.com/help/add-members-admins-guests-and-groups), [Google Workspace: Delete a user](https://support.google.com/a/answer/33314?hl=en), [GitHub: Delete an organisation](https://docs.github.com/en/organizations/managing-organization-settings/deleting-an-organization-account) |
| [UX-113](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-113) | People and Contacts can be reached only through Home | High | B: Add More with People, Contacts and Organisation Settings. More shows the current page name when one is open. | Small | Owner chose option B. Add both under More (22 December 2026) | [Slack: User groups](https://slack.com/help/articles/212906697), [Microsoft 365: Admin center overview](https://learn.microsoft.com/en-us/microsoft-365/admin/admin-overview/admin-center-overview?view=o365-worldwide), [Nielsen Norman Group: Icon usability](https://www.nngroup.com/articles/icon-usability/) |
| [UX-145](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-145) | Some layers ignore Escape and keep focus outside | High | A: One rule for every layer: focus goes in, Escape and × close, focus returns. Panels ask first when something is unsaved. | Small | Awaiting owner review | [W3C: Authoring Practices 1.2](https://www.w3.org/TR/2021/NOTE-wai-aria-practices-1.2-20211129/), [Apple HIG: Popovers](https://developer.apple.com/design/human-interface-guidelines/popovers) |
| [UX-152](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-152) | Red outlined buttons repeat in ordinary lists | Medium | A: Red only for actions that cannot be undone. Others go to ⋯ in normal colour, with Undo. | Small | Awaiting owner review | [Nielsen Norman Group: Confirmation dialogs](https://www.nngroup.com/articles/confirmation-dialog/), [Notion: Members and guests](https://www.notion.com/help/add-members-admins-guests-and-groups) |
| [UX-134](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-134) | Contacts is a long list without phone numbers | Medium | A: Table with Name, Company, Role, Phone and Email. Click to call or copy. Labels above the form fields. | Small to medium | Awaiting owner review | [Nielsen Norman Group: Placeholders in forms](https://www.nngroup.com/articles/form-design-placeholders/), [Baymard Institute: Field label position](https://baymard.com/blog/mobile-form-usability-label-position), [Apple Contacts: Merge cards](https://support.apple.com/guide/contacts/merge-contact-cards-adrbk1456/mac) |
| [UX-143](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-143) | The same parts come in different sizes | High | A: Three sizes with one rule: 32 px for page actions and fields, 24 px inside rows only, 44 px on touch. One title style: 20 px, weight 600. | Small to medium | Owner chose option A. 32 px on pages (22 December 2026) | [W3C: Target size (2.5.8)](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html), [Ant Design: Feedback](https://ant.design/docs/spec/feedback/) |

## Journeys that pass through

[J30 Inviting Members](../03-CURRENT-USER-JOURNEYS/CWOS-COMPLETE-USER-JOURNEYS.md#j30), [J31 Managing Teams](../03-CURRENT-USER-JOURNEYS/CWOS-COMPLETE-USER-JOURNEYS.md#j31)
