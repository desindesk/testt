# Product decision register

You answered these questions on 22 December 2026. To change a choice, mark it in the [review dashboard](../22-INTERACTIVE-REVIEW-DASHBOARD/index.html) and export it, or reply with the ID. The choices that change a locked rule still need an amendment in the specifications. They are listed under Amendments below.

| ID | Question | Options | Recommended | Changes an approved rule? | Effect on current users | Your decision |
|---|---|---|---|---|---|---|
| [UX-001](../14-RECOMMENDATIONS/RECOMMENDATIONS-WITH-OPTIONS.md#ux-001) | Archiving a Project gives no warning, message or Undo | A: Archive at once, then show “Courtyard House archived” with Undo and a link to Archived. B: Ask once (“Archive Courtyard House? It becomes read-only for everyone and moves to Archived.”), then show the same message with Undo. | B | Fits “consequential actions require confirmation”. Adds wording not present in §20C. | One extra click on an action used a few times a year. | B. Built and tested. |
| [UX-002](../14-RECOMMENDATIONS/RECOMMENDATIONS-WITH-OPTIONS.md#ux-002) | New Project stops at storage and loses the typed name | A: Keep storage-first. Keep the typed name, return to the dialog after connecting, and say why storage is needed. B: Keep storage-first, but connect storage inside the dialog: name → choose folder → create. Only a folder on this computer or an existing connection is offered there. C: Name-first: create the Project now and connect storage later from Work Space. | B | Keeps the amendment and restores the single flow of §20B.2. | The dialog must handle provider sign-in and errors. | B. Approved, not built yet. |
| [UX-007](../14-RECOMMENDATIONS/RECOMMENDATIONS-WITH-OPTIONS.md#ux-007) | A new owner lands on Home with no next step | A: Leave Home as it is. Improve the empty states of Projects and Work Space so the next step is stated there. B: While the Organisation has no Project, show one quiet line under search: “Create your first Project”. It disappears for good after the first Project. Ask for the person’s name at sign up. | B | Needs an amendment to the Home rule. | Adds one temporary element to approved Home and one field to sign up. | B, joined with the first sign in guide you asked for later. Built and tested. |
| [UX-008](../14-RECOMMENDATIONS/RECOMMENDATIONS-WITH-OPTIONS.md#ux-008) | Home has two entrances to the same AI & Search | A: Hide the floating button on Home only. B: Keep both. | A | Matches the Home rule more exactly. | A person used to the button must use the field on Home. | A. Built and tested. |
| [UX-009](../14-RECOMMENDATIONS/RECOMMENDATIONS-WITH-OPTIONS.md#ux-009) | Creating a Task always opens an eight-field panel | A: Keep the panel. Focus the title, collapse Assignees to a picker, and add “Create and add another”. B: As A, and let Enter in the title create the Task with the visible defaults. C: Add a quick-add line at the top of each group. | A | Fully compatible with §24. | Still a panel for a one-line Task. | A. Approved, not built yet. |
| [UX-010](../14-RECOMMENDATIONS/RECOMMENDATIONS-WITH-OPTIONS.md#ux-010) | My Profile and Settings lead to one page with two names | A: Keep both items. My Profile opens Profile Information. Settings opens Preferences. B: Remove Settings from the menu. | A | Fully compatible. | Still one page behind two names. | A. Already worked this way, so nothing was changed. |
| [UX-011](../14-RECOMMENDATIONS/RECOMMENDATIONS-WITH-OPTIONS.md#ux-011) | The Board editor is heavier than the rest of the product | A: Keep the studio. Show six main tools (Select, Add record, Image, Note, Section, Text) and move the rest under More. B: Approve the studio as the Board, with A as its default, and write it into the specification. C: Return Boards to sections and cards. Keep the studio code unused. | B | Needs a specification amendment. | Accepts a wider scope than §20A. | B. Approved, not built yet. |
| [UX-017](../14-RECOMMENDATIONS/RECOMMENDATIONS-WITH-OPTIONS.md#ux-017) | White text on accent fills is still below the minimum | A: Use the darker approved shade behind white text: Violet and Red “functional”. B: Keep the fills and use dark text on them. | A | Changes the look of the approved Color Foundation. | Avatars and red buttons look darker. | A. Built and tested in Light. |
| [UX-018](../14-RECOMMENDATIONS/RECOMMENDATIONS-WITH-OPTIONS.md#ux-018) | Project rows say nothing about the Project | A: Keep the rows. Replace the permanent section input with an “Add section” button. B: As A, and add one muted line with the client or Project number. | A | Compatible. | Similar names stay similar. | Changed by you: no Section button or field on the page. Add Section is in the page menu. Built and tested. |
| [UX-024](../14-RECOMMENDATIONS/RECOMMENDATIONS-WITH-OPTIONS.md#ux-024) | AI usage is not shown where people look for it | A: Say plainly what is true today: whether AI is included and that usage is not yet limited. B: Show allowance, use this month and renewal date once metering exists. | A | Compatible. | No numbers. | Changed by you to B. Real use and the renewal date are built and tested. You chose to decide the allowance later. The unit and what happens at the limit are still open. |
| [UX-031](../14-RECOMMENDATIONS/RECOMMENDATIONS-WITH-OPTIONS.md#ux-031) | Provider sign up does not record acceptance of the terms | A: Show the same terms line next to the provider button and record acceptance when it is pressed. B: Ask once after the first provider sign in. | B | Needs a legal view. | One extra step. | B. Built and tested. The published Terms and Privacy Policy still have to be supplied. |
| [UX-033](../14-RECOMMENDATIONS/RECOMMENDATIONS-WITH-OPTIONS.md#ux-033) | Five finished parts are not reachable from any page | A: Decide each one: connect it, or remove it and its tests. B: Connect the two Task parts to Task details now. Remove the unused AI window and table. Leave the Control Center until its services exist. | B | Task reassignment has its own approved workflow document in the repository. | Reassignment needs a full check of its server side first. | B for the Task parts and the unused copies: approved, not built yet. Control Center: you want it reachable for the founder only. Waiting for how the founder account is recognised. |

## Amendments you need to make

The locked specifications were not edited.

| Where | What to change | Because of |
|---|---|---|
| Product §2, §3A and §4.2 | Allow a short optional guide and page tips after the first sign in. The text now says no onboarding checklists or tours. | Guide, UX-007 |
| Product §3A (Sign up) | Add the terms step after the first Google or Microsoft sign in. The text now says no separate legal screen. | UX-031 |
| Home rule of 17 December 2026 (UX and AGENTS.md) | Allow one line under search: the guide offer, or “Create your first Project”. | UX-007 |
| UX, Projects page | Add Section is in the page menu. | UX-018 |
| Product §20, Billing | AI use per Organisation, the renewal date and, later, the allowance, its unit and the limit. | UX-024 |
| Product and Technical | A Control Center for the platform founder, outside every studio. | UX-033 |
| UX §20C | Archive asks first and offers Undo. | UX-001 |
| UX §20A | Boards keep the canvas with six main tools. | UX-011 |
| Color Foundation | Darker Violet and Red behind white text in Light. | UX-017 |

## Control Center modules

| Module | Real data on the server | Plan |
|---|---|---|
| Overview | Accounts, Organisations, Members, AI questions | Connect |
| Organisations | Name, state, size, start date | Connect |
| Users and Accounts | Accounts and their state | Connect |
| Subscriptions | Subscription records | Connect |
| Billing and Payments | Payment events received from Stripe | Connect |
| AI Credits | Recorded AI use, since this change | Connect, named AI use |
| Infrastructure | Service health and the email queue | Connect |
| Audit Logs | Audit events, without customer content | Connect |
| Platform Settings | The production readiness check | Connect, read only |
| Devices, AI Models, Product Releases, Remote Configuration, Feature Management, Product Analytics, Security, Customer Support, Incidents, Announcements, Backup and Recovery, Internal Staff | None | Hide |

## Conflicts from earlier work that are still open

| ID | Question | Options |
|---|---|---|
| CONF-08 | Desktop email sign-in uses a form in the app. The technical specification describes sign-in through the system browser. | Accept the form, or move to the system browser. Recommended: system browser, because the app never handles the password. |
| CONF-10 | It is open whether a person may export shared drafts after losing access. | Allow text export of own drafts, or keep only retry and discard. Recommended: keep retry and discard until you set a policy. |

## Decided earlier and kept

Pin label, Chat, storage-first Projects, live Progress on Board cards, profile menu, Home as a standalone page, Work Space first.
