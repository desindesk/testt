---
title: "Creative Work OS — UX Specification"
status: "Reconciled 17 November 2026 (revision 5): global Projects browser, contextual Archive/Trash/Restore, MVP export, reminder timing, deterministic AI and authentication identity; revision 4 and earlier locked baselines preserved"
date: "2026-11-17"
authority: "ux"
document_hierarchy: "Product Spec → UX Spec → Technical / Build Spec"
canonical_format: "Markdown"
source_of_truth: true
---

# Creative Work OS — UX Specification

**Authoritative interaction and presentation baseline**

**Status:** Reconciled through final MVP journey completion: global Projects browsing, Archive/Trash/Restore, export, deterministic current-state AI, reminder timing and authentication method linking; Revision 4 navigation and all earlier locked interactions preserved · 17 November 2026, revision 5

**Product thesis:** “A local-first workspace for creative work, synchronized across the studio.”

**Core product philosophy:** “The software adapts to the creative professional's way of working - not the other way around.”

## Everyday interaction principles

Make frequent actions direct and let users work by pointer, keyboard or touch using familiar conventions for the platform. Offer contextual actions for the current record and its effective permissions. Keep an accessible way to discover an action when removing redundant controls. Show essential options first and keep advanced options available on demand.

Dismiss temporary menus on an outside pointer interaction or Escape when safe. Keep drafts and working context according to each feature's saving rules. Use concise, non-blocking feedback for routine actions and retain confirmation where the consequences warrant it. Reuse the official design system and shared interaction components, and keep Help & Guides aligned with the actions available in the application.

# Document Authority

This Markdown file is the canonical development copy of the UX Specification. This UX Specification is authoritative for how accepted Creative Work OS product behaviour is presented and interacted with. It does not redefine product rules. The Product Specification remains authoritative for product behaviour, permissions, lifecycle and scope. A future Technical / Build Specification will define implementation.

This document establishes the locked Home UX baseline, the locked non-Home shell, My Work / My Projects and personal Boards UX, the locked Tasks, Schedule, Meetings and Pinned UX, the revised locked full-Project shell and Project Dashboard UX, the locked global file architecture, and the locked multi-source Work Space and Project Documents architecture (individually included files plus multiple independently connected real folders), direct real-storage operations and source safety rules. The earlier Project primary-tab + Quick Links shell and the single-scroll Project-canvas alternative are superseded by the accepted Project architecture in Section 21. Overview is now the Project knowledge-base destination containing About, Project Notes and Project Documents; the detailed internal interaction of some lower-frequency Project destinations may continue to be refined without reopening the shell. Detailed UX for People, Organisation Teams, Project Team/Access and Home/Project Contacts is locked in Sections 35–38; Organisation Settings is locked in Section 10 (16 November 2026, revision 2). Complete Search & AI UX and phase-specific availability are now in Section 42, Pre-Home entry UX in Section 41 and optional Help & Guides in Section 43; the new Schedule Reminders tab follows Section 25.13 and does not reopen the accepted calendar Event/Meeting interaction.

## Document hierarchy

Product Spec → UX Spec → Technical / Build Spec

## Decision state

- Home UX: Locked.

- Home edge-case audit: Complete; all Home-level Must-solve items resolved.

- Non-Home shell: Locked.

- My Work / My Projects UX: Locked; edge-case audit complete.

- **Boards UX (29 October 2026): Locked for MVP.** Personal reference-only Boards under My Work; cross-Project/Organisation records, optional sections, Stacked/Grid and Undo; no Project Boards, Board linking, List mode or separate content creation.

- Full-Project shell + Project Dashboard UX: Locked; Dashboard placement, destination structure, Dashboard resting hierarchy, drill-down rules and Dashboard Ask/Search treatment are accepted.

- Tasks UX: Locked; edge-case audit complete.

- **Schedule UX (17 November 2026, revision 4): Locked with Calendar / Reminders tabs;** Calendar preserves the earlier Event/Meeting Month/Week/Agenda design, and Reminders provides an overdue/upcoming/past list of relevant reminders. No Reminders sidebar destination, extra calendar blocks or second calendar.

- Meetings UX: Locked; edge-case audit complete.

- Pinned UX: Locked; edge-case audit complete.

- Global file architecture UX foundation: Locked; file-backed objects always reference real customer-controlled files and Creative Work OS never presents file attachment/upload as hidden product-hosted storage.

- File access/protection UX boundary: Locked; Creative Work OS exposes its own record/workflow permissions while the storage provider remains the physical-file permission authority. No duplicate protection-status layer is shown to ordinary users.

- Work Space interaction: Locked multi-source storage, real-folder section browsing, file tables, source controls and **Details** popover.

- Project architecture question: Resolved. The old Project tab/Quick Links model and single-scroll Project-canvas alternative are no longer open options.

- Overview: Locked vertically flowing About + Project Notes + Project Documents, expandable About, five-item Notes/Documents previews and focused View all workspaces.

- Project Notes: Locked categories, titled autosaved full-page editing, personal column visibility, sorting and independently stored real-file attachments.

- Project Documents: Locked independent multi-source real-folder/file browser, no Categories/metadata/column header/Filter, and alphabetical folder-first Overview preview.

- **Shared View/Undo (29 October 2026):** Use one consistent View label only where multiple existing controls warrant grouping. Universal Undo applies to genuinely reversible actions; provider deletion and consequential operations retain safeguards.

- Shared source management and deletion: Locked Add Files / Add Folder / Remove / Hide / Disconnect, verified reconnection and Full Access-only explicitly confirmed actual-file deletion.

- Library and Project Library UX: Locked on 30 October 2026 (real storage, expandable List/Gallery, descriptions, permissions, file operations and recovery).

- **People / Organisation Teams / Project Team & Access / Home & Project Contacts UX: Locked on 16 November 2026.** Section-by-section edge cases and cross-section permissions, history and local-first checks completed. Details in Sections 35–38.

- **Organisation Settings UX: Locked on 16 November 2026, revision 2.** Section 10 contains General, Connections, Subscription & Billing and Owner-only Organisation Management, including the Primary Owner model, reauthentication and the 30-day deletion recovery period. The personal Profile and Notifications experiences are completed in revision 3.

- **Profile & Account Settings UX (16 November 2026, revision 3): Locked for MVP.** Three areas: Profile Information, Account & Security (with Connected Services) and Preferences. A single verified, changeable Email replaces the separate Member Contact Email/Sign-in Email design. Account/profile editing and security/lifecycle edge cases are covered in Section 39.

- **Notifications UX and editing consistency (16 November 2026, revision 3): Locked for MVP.** Global bell panel + View All, All/Unread, meaningful alerts, permissions/offline protection, independent in-app/email preferences and protected mandatory messages; structured-form Save/Cancel versus established autosaved content. Details in Sections 40 and 14.1.

- **Search & AI UX (17 November 2026, revision 4): Locked for MVP interaction and phased capabilities.** The same unified Ask / Search, conversation, sources and permission protections apply everywhere. Current-state Brief Me and rule-based What Needs Attention? are MVP; dedicated Catch Me Up/What Changed? and advanced meeting/risk/action analysis are post-MVP. Section 42.

- **Pre-Home / navigation / learning (17 November 2026, revision 4):** Entry and invitation error/recovery flows, permission-checked Copy Link/deep links and optional Help & Guides are accepted without creating a mandatory onboarding wizard, public-sharing mechanism, new Home destination or additional top navigation. Sections 41 and 43.

- **Final MVP journey completion (17 November 2026, revision 5):** Global Projects browser and creation, scoped Archive/Trash/Restore entry points, minimum viable authorised Project/Organisation/personal export, reliable reminder time-zone/delay states, deterministic AI briefing/attention windows and explicit verified sign-in method linking are covered without new global navigation.
- **Email scope (28 October 2026):** No Home Email, Project Email or capture UI in MVP. Existing inboxes remain in Gmail/Outlook. If demand supports later inclusion, Project Email only is the preferred future direction for re-evaluation. Prior decisions are recorded separately and are not current interaction requirements.

- Visual/brand asset style for Home destination visuals: intentionally not locked at UX-spec level.

## Specification additions in this revision

- Section 34: Organisation Library and Project Library UX (List/Gallery, real storage, multi-source folders, file descriptions, interaction, Needs Attention and recovery).
- Sections 20A, 29–33: Cross-product consistency corrections for file opening, copying, naming and source permissions; prior native record UX remains unchanged.
- **16 November 2026:** Sections 35–38 document audited People, Organisation Teams, Project Team/Access and Home/Project Contacts UX, including permissions, membership changes, historical records, duplicate handling, archival and Search/AI/offline consequences. Previously accepted domains are preserved.
- **16 November 2026, revision 2:** Section 10 reconciles the Organisation Settings navigation, six-field profile, Organisation-managed Connections, full billing permissions and Primary Owner/deletion protection. Superseded Roles & Permissions and equal-Owner voting concepts are removed.
- **16 November 2026, revision 3:** Sections 39–40 complete personal Profile & Account Settings and Notifications UX; Sections 2, 11, 14 and 35 reconcile the global bell, single verified account Email, Member Details, Connected Services and consistent structured-form vs autosave/Undo interactions. No unfinished Profile placeholder, duplicate Contact Email or new mailbox/product email destination remains.
- **17 November 2026, revision 4:** Section 25 expands Schedule with in-destination Calendar / Reminders; Section 41 formalises Pre-Home entry and recovery; Section 42 completes unified Search & AI and honest MVP/post-MVP scope; Section 43 adds optional Help & Guides; Section 44 records cross-section acceptance and technical handoff boundaries. The locked product navigation, Calendar Event/Meeting semantics, separate Notification Centre, file permissions and non-hosting rule stay intact.

- **17 November 2026, revision 5:** Section 20B defines Home → Projects; Section 20C locates contextual Archive/Trash/Restore. Section 25.13 clarifies time-zone/delivery UX; Section 41 resolves authentication identity conflicts; Section 42.4 fixes Brief Me/What Needs Attention? scope; Section 45 defines MVP export. Product scope and existing work destinations remain unchanged.

# 1. Home Purpose and UX Principles

Home is the landing context for the current Organisation and the current user within it. Being shown on Home does not make an object Organisation-owned, Organisation-visible or shared.

- Home is a navigation/launch surface, not a dashboard.

- Home stays calm and scale-independent as the Organisation grows.

- One Home architecture is used for Member, Admin and Owner; permissions change what is available, not the whole layout.

- Home does not repeat the persistent primary navigation used on non-Home pages.

- No visible Home heading or Home navigation item appears on Home itself.

- AI/Search is prominent, but Home is not covered with prompt chips, suggestions, activity or generated summaries at rest.

- The same underlying objects retain their own ownership, privacy and permission model wherever they are surfaced.

# 2. Global Product Shell

Persistent shell: Organisation identity · conditional Offline · Notifications · current-user identity

## 2.1 Organisation identity

- Show optional Organisation logo/mark plus Organisation name.

- If no logo exists, show the name alone; do not show a placeholder or Add logo prompt on Home.

- Organisation identity is persistent across Home and non-Home product pages and is the primary product-shell identity. Creative Work OS branding must not replace the current Organisation logo/name in this position.

- Organisation logo/name are identity only in MVP: no click-to-Home behaviour, no Organisation menu, no switcher chevron.

- If Organisation identity changes, update to the latest known name/logo once synchronised; no re-login required.

## 2.2 Current-user identity

- Show current user name prominently with avatar on desktop.

- If no usable display name exists, use provider/authentication identity; then fall back to verified email with a neutral avatar/initial treatment.

- Do not show Owner/Admin/Member role persistently beside the name. Role may be available inside the account/profile menu.

- Avatar/menu provides **Profile**, **Help & Guides**, and **Sign out**; Profile holds **Profile Information · Account & Security · Preferences**. A direct shortcut to a Profile subarea is allowed where useful but must not create independent or duplicate settings.

- On smaller screens, the name may collapse while the avatar remains; the opened menu still exposes full identity.

## 2.3 Notifications

- Notifications are a separate control from the avatar. Do not place Notification counts on the avatar.

- Place Notifications immediately before the user name/avatar in the right-side shell.

- Use a numeric unread badge, not only a dot. The badge means unread Notifications, not unfinished work. Cap visually as needed (for example 99+).

- The bell remains available globally. It opens a compact notification panel with **All / Unread** and a **View All** destination for longer history; detailed actions and delivery rules are in Section 40.

## 2.4 Offline

- Show Offline in the global shell only while the device is offline.

- Do not show Online, Synced or routine Syncing states.

- Offline is a supported state, not necessarily an error; style it clearly but without a large warning takeover.

- Actual conflicts, connection failures and sync problems are explained contextually at the affected item/location and may also generate a meaningful Notification.

# 3. Home Desktop Layout

The exact visual styling is left to later UI/brand design; the structural hierarchy below is locked.

[Organisation logo] Organisation Name Offline* Notifications User Name [Avatar]

[ Ask anything or search your workspace... ]

[visual] [visual] [visual] [visual] [visual] [visual]*

My Work Projects Library People Contacts Organisation Settings*

* Offline appears only when offline.

* Organisation Settings appears only for Admin/Owner.

## 3.1 Navigation dock

- One horizontal row on normal desktop widths.

- Destination order: My Work · Projects · Library · People · Contacts · Organisation Settings (authorised Admin/Owner only).

- Each destination uses a medium-scale visual/icon/image above its text label. Exact dimensions are a later UI decision; the visual should read as a clear Home destination marker rather than a tiny utility icon or oversized tile. The asset format and style are intentionally unrestricted at UX-spec stage: line icon, filled icon, coloured icon, PNG/image asset, small illustration or other suitable treatment may be used later.

- Do not use cards/boxes as the default MVP Home treatment.

- No divider, extra gap or lower visual emphasis is required before Organisation Settings. When present, it uses the same navigation treatment as the other destinations.

- No descriptions, counts, previews, status text or recent items under the destination labels.

- The entire visual+label region must have a generous invisible clickable/focusable target. The label is the accessible name; visuals are decorative where appropriate.

## 3.2 Fixed hierarchy

- Users cannot reorder, hide or customise Home destinations in MVP.

- The layout remains intentionally stable across small and large studios.

- A future personal Standard/Card display-style preference is Deferred. If added later, it must preserve the same destination order, hierarchy, permissions and information architecture.

# 4. Home Ask / Search

One combined entry: Search finds; AI understands.

- Home gives Ask / Search the strongest visual prominence and breathing room.

- Do not require a Search vs AI mode selection before the user types.

- The resting Home does not permanently show Catch Me Up / What Changed? / What Needs Attention? prompt chips. Contextual suggestions may appear only after the control is engaged **and only for shipped capabilities**: Brief Me and rule-based What Needs Attention? are MVP; dedicated Catch Me Up and What Changed? are post-MVP. Do not present deferred actions as working controls.

- Home scope is the accessible Creative Work OS workspace and indexed customer-controlled file context the user is legitimately allowed to access. It does not include external Gmail/Outlook mailboxes or uncaptured correspondence.

- Ask / Search is personal to the current user by default; queries and AI answers do not become Organisation-visible content.

- Permission enforcement applies to suggestions, autocomplete, previews, snippets, results and AI sources/citations.

- In a new/empty Organisation, provide honest No results / insufficient workspace information states; do not fabricate a summary. If a question asks about an approval or instruction that may exist only in Gmail/Outlook, do not imply that Ask / Search has read it. Answer only from accessible Notes, Meetings, Tasks, Documents and other supported Project evidence, or state that the information is not available.

- A Project-creation request may lead to Projects → New Project with fields prefilled, but Home Ask / Search does not directly create the Project in MVP.

- Submitting from the resting Home transforms the Home main workspace into a full conversational Ask / Search session rather than opening a modal, dropdown, floating assistant or separate top-level AI destination. Search results and AI answers may coexist in that session.

- The resting Home Ask / Search control becomes the session composer; do not introduce a second composer. The Home destination row leaves the active conversation workspace while the global shell remains.

- Provide ← Home / ← Back to Home as the clear exit to the resting Home. Returning Home does not delete the conversation. Provide New conversation as a secondary action for starting fresh context while retaining prior sessions/history according to product rules.

## 4.1 Ask / Search outside Home

- Ask / Search remains prominent elsewhere; do not reduce it to a hidden utility or floating assistant.

- On normal non-Home destinations, use a compact context-aware Ask / Search composer anchored at the bottom of the main workspace. It is not placed in the left sidebar and is not part of the global top shell. **Project Dashboard is the deliberate exception:** it uses the same underlying Project Ask/Search system in a prominent top-of-Dashboard field and does not also show the bottom composer.

- The composer belongs to the main workspace only and may stretch across the available main-workspace width while remaining visually compact.

- Reserve sufficient bottom content padding so the composer never obscures list rows or page content.

- Outside Home it starts from the current context (for example My Projects, My Tasks or an opened Project) and can broaden to the wider accessible workspace. Do not permanently show a scope dropdown beside the field.

- On normal non-Home destinations, submitting replaces the current main-page content with a conversational Ask / Search workspace. The persistent left sidebar remains. The conversation supports follow-up questions in one bottom composer, first-class/openable sources, New conversation, and ← Back to [origin]. **Project Dashboard is the exception:** its results/answers expand inline beneath the top Dashboard field and leave the Dashboard as the surrounding surface.

- Do not duplicate two Ask / Search controls on the same page. The capability is one underlying system with context-appropriate presentation.

# 5. Home Role Variants

## 5.1 Member

Member Home shows the five core destinations: My Work, Projects, Library, People and Contacts. Organisation Settings is absent.

## 5.2 Admin

Admin Home uses the same architecture and additionally shows Organisation Settings. Admin has inherent Full Access to every Project under the Product Specification.

## 5.3 Owner

Owner Home uses the same architecture and shows Organisation Settings. Owner-only controls are exposed inside Organisation Settings where authorised; they are not separately represented on Home.

## 5.4 Role changes

- When a known role changes, Home updates without requiring sign-out/in.

- Stale privileged Home/Settings controls must not remain visible once the new role is known.

- Do not create separate Owner Home, Admin Home or Member Home layouts.

# 6. Home Destination Behaviour

- All five core destinations remain visible even when empty or when the user has no current involvement there. Permissions affect what is available inside the destination, not whether the destination exists.

- My Work shows meaningful involvement, not everything the user can access. Admin/Owner automatic Project Full Access does not fill My Work with every Project.

- Projects is the place to create Projects. Path: Home → Projects → New Project. There is no direct + New Project action on Home.

- No Email destination, provider connection call-to-action, unused placeholder or mailbox setup empty state is shown on Home in MVP.

- Organisation Settings is configuration/administration, not duplicate People management. Members/Invitations/Former Members remain under People → Manage Members; Teams remain under People; Project access remains inside Projects.

# 7. Empty and First-Entry States

- Brand-new Organisations use the normal Home. Do not introduce a special first-entry dashboard, checklist or wizard.

- Newly joined Members use the normal Home. Do not show a special welcome Home or blocking product tour.

- Home itself does not change because destinations are empty. Empty states live inside the destination.

- Destination empty states explain purpose and offer the simplest valid next action only when the current user has permission to perform it.

- My Work may simply explain that work the user becomes involved in will appear there; do not invent a creation action solely to avoid an empty screen.

- No greeting such as Good morning or Welcome back is required on normal Home. Current-user name is already prominent in the global shell.

# 8. Restricted / Read-Only Home

Message for everyone: "This organisation is read-only. You can still view and search existing work."

- Member sees the base message only.

- Admin/Owner sees the same message plus Review subscription →.

- Review subscription opens Organisation Settings → Subscription & Billing directly.

- Keep all Home destinations visible and usable for permitted read-only activity. Do not place lock icons on each destination.

- Keep Ask / Search visible and enabled. Search continues over existing permitted information; AI actions requiring new processing explain the restriction only when invoked.

- Do not show the underlying billing/subscription problem to normal Members.

- During the 14-day pre-expiry warning period, do not show a Home banner while the Organisation remains fully active. Owner/Admin receive Notification/service email and Subscription & Billing shows the state.

# 9. Offline Home and Sync UX

- When offline, Home stays structurally identical. Show Offline in the global shell.

- Do not grey out Home destinations merely because connectivity is unavailable.

- Locally available/cached information remains usable according to offline rules.

- Do not show a permanent sync status system. Normal background syncing is invisible.

- When connectivity returns, synchronisation may happen silently; an optional brief transient Back online / Changes synced confirmation may be used if helpful, but it is not a persistent shell element.

- Meaningful conflicts or failures are surfaced at the affected item/location; a Notification may also be generated when useful.

- If Offline and Restricted are both known, show both independently: Offline in the global shell and the read-only Home message in Home content.

# 10. Organisation Settings UX — Locked 16 November 2026, Revision 2

Organisation Settings is an additional Home destination for **Admin/Owner only**. It receives the normal Home destination treatment and does not duplicate the People, Project Access or file-source experiences. The accepted top-level list has **General · Connections · Subscription & Billing · Organisation Management** (the final section appears only for Owners). A single **Primary Owner** exists as a special designation within Owner; it does not create a fourth ordinary Organisation role.

## 10.1 Landing page, visibility and navigation

```text
ORGANISATION SETTINGS

General
Connections
Subscription & Billing
Organisation Management       [Owners only]
```

- **Do not add a Roles & Permissions destination.** People → Manage Members handles Member/Admin roles, Invitations and Former Members; People → Teams handles Organisation Teams; each Project handles its own access. Owner governance belongs under Organisation Management.
- Admins see General, Connections and Subscription & Billing. Owners also see Organisation Management. Owner-only screens/actions are **hidden**, not shown disabled, for Admins. Within Organisation Management, actions exclusive to the Primary Owner are not offered to other Owners.
- The Organisation Name may appear as contextual identity in the Settings shell, but its authoritative editing control is on General; don't create two competing Organisation Name editors.

## 10.2 General

The Organisation Name is placed **first**, with its current value prominent. Beneath that, display **General — Basic Organisation information**, with the optional profile fields. This honours the accepted reading order: `Organisation Name → value → General → Basic Organisation information`.

```text
ORGANISATION NAME                      Edit
Studio North Architects

GENERAL
Basic Organisation information

Organisation Logo                     [optional]
Website                               [optional]
Contact Email                         [optional]
Phone Number                          [optional]
Address                               [optional]
```

- **Organisation Name** is the **only required field** and may be edited by Owner/Admin through a small Save/Cancel form. Trim surrounding whitespace, reject a blank name and preserve the previous value on failure; an ordinary rename needs no high-risk reauthentication or a separate confirmation. Nonunique names are permitted. Updated identity appears consistently across Home and the global shell without changing Organisation identity, permissions, file locations or membership.
- **Organisation Logo, Website, Contact Email, Phone Number and Address are all optional** and editable by Owner/Admin. Blank fields do not block use, and logo/image upload errors do not discard unrelated changes. When no logo exists, show the Organisation Name without a compulsory logo placeholder in the product shell.
- There is **no Default Time Zone field** in General. Individual users and scheduled Events/Meetings follow existing Schedule/time-zone behaviour. Legal billing identity, tax information, payment methods and invoices belong in Subscription & Billing; avoid industry/discipline, HR, legal-registration or other filler fields.
- General writes respect Restricted mode, stale permission checks and offline draft/conflict rules; changes that require authoritative validation must not silently succeed offline.

- **Export Organisation Data:** Owner/Admin may access a quiet **Export Organisation Data** action within General. It is not a fifth Organisation Settings destination. Show the scope/sensitive-contents review and require current online identity/authority verification; the active or Restricted Organisation may export permitted shared native records without exporting Members' private Boards or AI conversations. During pending Organisation deletion, the Primary Owner uses the narrow recovery/export route instead. See Section 45.

## 10.3 Connections

Connections is a **lightweight central page for Organisation-managed provider authorisations**; it is not a second file/folder browser.

```text
CONNECTIONS
Organisation-managed services

[Provider]   [Connected account]     Connected / Needs reauthorisation
[Provider]   [Connected account]     Connected / Needs reauthorisation
                                     Connect service…
```

- For each applicable provider/account, show a recognisable provider name, limited authorised account identity, connection health and **Reconnect / Disconnect / Manage** actions where allowed to Owner/Admin. Empty state explains that accounts can also be authorised as part of file/source inclusion workflows; no mandatory setup wizard.
- **Personal account authorisations** remain separate from Organisation-managed accounts and are managed through **Profile → Account & Security → Connected Services**, while initial Connect may occur where a user adds files/folders. This page does not duplicate personal account controls.
- **Work Space, Organisation Library, Project Library and Project Documents** continue to own Add Files/Add Folder, source selection, inclusion, hide/remove, disconnection and reconnection of their actual files/folders. A connected account never auto-imports files or grants Project/product/provider access. Do not show a global provider file tree or duplicate Manage Sources here.
- Before disconnecting, show a concise but meaningful **affected Projects/Libraries/source dependencies** summary and explain that access may become unavailable while customer-controlled physical files remain untouched. Do not pretend app-level disconnect changes provider-side sharing rights. Confirmation triggers only the authorised connection operation, not physical deletion; retained identities allow verified reconnection. Reauthentication may be necessary after token expiry, permissions changes or departure of the original authoriser. Never guess file identity or display inaccessible protected paths.
- Only supported storage providers and real connections appear; do not display deferred Gmail/Outlook mailbox integrations as placeholders in MVP. Local/NAS Desktop Companion access continues under device/provider permissions and is not treated as a shareable global cloud connection.

## 10.4 Subscription & Billing

A straightforward single page with sections **Subscription · Members & Seats · Billing Details · Payment & Invoices**. Show current trial/paid/restricted status, meaningful dates (trial end/renewal), monthly or annual billing, and a clear path to act on payment failures.

- **Members & Seats** shows active Member count separately from pending invitations, explaining that only active Members count towards pricing. Optional `Manage Members` link opens People → Manage Members without duplicating membership controls. Changes to seat counts and pricing bands follow the Product Specification; do not fabricate a plan-upgrade step for a normal band crossing.
- Owner/Admin can view/download invoices, maintain billing name/address/tax details and optional invoice email, manage payment method, resolve payment issues, change subscription plan and switch monthly/annual billing. A billing email sent to an outside accountant grants **no Creative Work OS account, membership, Project or billing permissions**.
- Before price-affecting plan or billing-cycle changes, show **new amount, effective date and immediate/future charge** and require explicit confirmation. Owner notifications and administrative provenance apply to Admin-initiated financial changes. Never expose complete payment-card credentials in UI/history.
- **Cancel Subscription** is displayed to **Owners only**, including non-primary Owners, requires fresh reauthentication and a consequential-action confirmation. Explain that this does not delete the Organisation and that existing paid access continues through the paid period; show the applicable effective date and reactivation option.
- During trial, no payment card is compulsory. A subscription entered during trial preserves remaining trial time. When expiry causes Restricted mode, Subscription & Billing stays actionable for Owner/Admin and reveals the commercial reason only to them. Other Members see the existing neutral read-only state. Preserve existing warning cadence, payment-failure, billing and 90-day Restricted-mode retention rules.

## 10.5 Organisation Management — Owners only

Keep this page narrow: **Organisation Ownership** and **Delete Organisation**. It is not a duplicate Member-management screen.

```text
ORGANISATION MANAGEMENT

Organisation Ownership
  [Name]                      Primary Owner
  [Name]                      Owner
  [Name]                      Owner
  + Add Owner

Delete Organisation
  [Destructive action: Primary Owner only]
```

- The Organisation creator is the first **Primary Owner**. Exactly one active Owner is designated Primary Owner; other Owners have broad administration but not exclusive Primary Owner authority. This is not a fourth general-role level or legal-ownership claim.
- **Add Owner:** any Owner can initiate for an active Member; show a meaningful confirmation and require fresh reauthentication. The recipient must explicitly accept before the new Owner authority takes effect. Any role change granting Owner automatically confers normal Owner access once accepted; do not pre-grant Owner before acceptance.
- **Transfer Primary Ownership:** only the current Primary Owner can initiate. Choose an active Member/Owner, review consequences and reauthenticate; the intended successor explicitly accepts. The current Primary Owner remains Primary until acceptance and completion. After transfer, the former Primary Owner is an ordinary Owner unless separately changed. Do not allow an intermediate zero- or two-Primary-Owner state.
- **Voluntary step-down:** an ordinary Owner may step down after confirmation and reauthentication while the Primary Owner remains. A Primary Owner must first complete the accepted transfer before stepping down, leaving the Organisation or deleting their personal account.
- **Remove/demote another Owner:** visible to **Primary Owner only**. Require confirmation explaining access changes and fresh reauthentication. Demoting an Owner retains their Organisation membership as Member by default; a distinct **Remove from Organisation** action must explicitly confirm the resulting offboarding and access loss. Notify all current Owners; the affected Owner does **not** need to approve this privileged action. Another ordinary Owner cannot remove the Primary Owner or another Owner; do not add majority/unanimous Owner-removal voting controls.
- **Unavailable Primary Owner:** show a verified organisational recovery/support path instead of allowing an Admin or other Owner to bypass authority. Such recovery requires independent verification; it is not an ordinary majority vote, self-serve takeover or promise of instant resolution.
- Record ownership actions as trust-sensitive audit events; notify Owners of requested/accepted/completed changes. A new Owner's acceptance and every high-risk action requires online verification. Password-based users re-enter their password; Google/Microsoft users reauthenticate through their provider; MFA applies when available/required. Never demand a nonexistent password from federated users.

## 10.6 Delete Organisation — Primary Owner only

`Delete Organisation` appears in a clearly separated destructive area for the Primary Owner, not as a routine billing control or action for other Owners.

1. Explain consequences: Organisation access and Creative Work OS data, historical records, billing implications, export and the distinction from customer-controlled physical files. Provide an opportunity for authorised Organisation export before deletion.
2. Require fresh reauthentication, typing the exact Organisation Name and an explicit final confirmation. Notify **all Owners**; **no majority or unanimous voting** is required in the accepted Primary Owner model.
3. On confirmation, mark the Organisation **Pending deletion — 30-day recovery period**. Suspend normal workspace writes/participation while allowing a narrowly authorised Primary Owner **Cancel deletion / Recover Organisation** action and permitted export. Explain the recovery deadline clearly. Keep product data recoverable during this window, without deleting original physical storage files.
4. If the Primary Owner cancels during the window, restore the Organisation under current verified membership, security and commercial rules; revalidate external connections rather than silently assuming credentials are still valid. If the period expires, apply the applicable permanent-deletion/retention process; affected accounts transition out of the deleted Organisation to the no-active-Organisation flow with neutral messaging.

The **30-day manual-deletion recovery period** is different from the **90-day recommended retention** after commercial Restricted mode. Cancel Subscription does not delete Organisation and personal Delete Account never deletes Organisation. Exceptional unavailability of the Primary Owner follows the verified recovery path, not a bypass of the Primary Owner requirement.

## 10.7 Errors, restricted mode and consistency

- Only Owner/Admin see Organisation Settings; only Owners see Organisation Management; only the Primary Owner sees Primary Owner-exclusive actions. Controls are not exposed as disabled teasers to less-authorised users. Revalidate authority at submit time even if the screen was opened earlier.
- Restricted mode keeps Subscription & Billing actionable and normal protected operations read-only. Offline mode permits safe viewing but **online authority is required** for provider connection changes, payment transactions, Owner changes and deletion/recovery actions. Rejected, expired or conflicting operations should explain what happened without silently granting rights or losing an authorised draft.
- Global navigation, identity and Home architecture remain unchanged. Files/source inclusion stays in the working destinations; Member/Admin role controls remain in People; Project access stays with Projects; Member Profile information stays separate from account/security identity. Do not introduce an Organisation time zone, Billing Administrator role, general Primary Owner role, Owner voting system, hosted-file deletion, Gmail/Outlook inbox capture or locked Profile four-area architecture.

# 11. Notifications and Access Changes

- Notification bell uses unread-number badge; no Notification badge on avatar. Click opens a small panel, not an Activity Feed or Home destination; detailed Notification Centre behaviour lives in Section 40.

- When Project/Organisation access is lost, Home and all linked surfaces must stop exposing protected content once the change is known. Old Notification content must not leak protected titles/snippets.

- If the user loses Organisation access while signed in, route out of the workspace once known. Do not rely on returning to Home first.

- During the authorised 30-day pending Organisation-deletion window, normal Organisation work is suspended and the Primary Owner has a narrow recovery/export path. After **final** Organisation deletion becomes known, show a neutral unavailable state and return the account to the no-active-Organisation flow.

- Back/Forward/restored screen history must not redisplay protected content after sign-out/access loss once the product knows access is no longer valid.

# 12. Deep Links

- Creative Work OS supports product deep links in MVP.

- Normal sign-in → Home. Sign-in triggered by a valid product deep link → intended destination after authentication and current permission checks.

- A deep link never grants access.

- Signed-out screens do not reveal confidential destination metadata.

- Invalid/inaccessible destinations show a neutral unavailable/no-access state and a route to Home.

- Offer consistent **Copy Link** through context menus/secondary actions on stable eligible records and destinations, including Projects, Tasks, Meetings and Notes. A copied link resolves the specific OS record, not just a generic Project landing page, and copying does not post it, invite others, expand access or connect storage.

- Do not offer generic public share-by-link, guest Project access or an automatic permission-request/grant flow in MVP. OS links to connected files open only authorised product context; actual Open File still requires independent provider/file-system access. Private Boards/AI conversations are not exposed through publicly shareable links.

- After sign-in, revalidate the exact target; inaccessible, trashed or stale targets show neutral states. Back/Forward and restored tabs never bypass the same checks. Copy Link labels and focus states must work for keyboard/touch users.

# 13. Responsive Behaviour

The Home architecture stays the same across breakpoints; only layout reflows.

| **Breakpoint intent** | **Behaviour**                                                                                                                                                                   |
|-----------------------|---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| Desktop               | Single horizontal destination row where space permits; Organisation Settings joins the row for Admin/Owner.                                                                     |
| Tablet                | Reflow into a balanced multi-row grid; preserve destination order and generous targets.                                                                                         |
| Mobile                | Reflow into a compact grid/list appropriate to the viewport; do not force horizontal scrolling or shrink labels/icons excessively. User name may collapse while avatar remains. |

- Responsive reflow preserves semantic/tab order: My Work → Projects → Library → People → Contacts → Organisation Settings when present.

- Do not create role-specific or breakpoint-specific information architectures.

# 14. Accessibility and Interaction Requirements

- Each visual+label Home destination is one navigation control with a generous target; do not make only the icon or only the text clickable.

- Keyboard focus order follows the semantic destination order.

- Provide clear keyboard focus, hover and pressed states.

- Keep text labels visible; never rely on visual icons/images alone to convey destination meaning.

- Treat decorative visuals appropriately for assistive technology so the text label remains the control name.

- Touch targets remain adequate after responsive reflow.

- Ask / Search and Notifications must be fully keyboard accessible. A future keyboard shortcut may supplement but never replace the visible Ask / Search control.

## 14.1 Shared Editing & Confirmation Standard (MVP)

- **Structured multi-field forms** (including Profile Information, Contacts and Organisation General) use **Edit → Save / Cancel**. Validate before commit; Save applies the intended changes together, while Cancel discards the uncommitted form. A failed save preserves edits for correction/retry. Don't autosave every keystroke in such forms. If the user navigates away with dirty unsaved fields, show an unobtrusive **Stay / Discard changes** choice (and **Save** where currently valid and authorised); never silently discard their work.
- **Continuous writing** (Project About, Project Notes, Meeting Agenda/Minutes) uses their already-locked **autosave** and local/sync/conflict protection. Preserve a visible exit action (such as About's **Done**) where that workflow already specifies one; do not introduce competing Save buttons.
- **Small inline fields** (such as Board section names and Library file descriptions) follow their accepted inline autosave and Escape/cancel behaviour. **Quick actions** that commit immediately (such as suitable Task status and Board placement changes) provide Undo where genuinely reliable. Destructive, security, external-communication and permission-sensitive actions keep their explicit confirmation/reverification gates.
- Apply this convention consistently across desktop, keyboard and touch, without overriding a previously locked object-specific interaction. Never claim an offline local save has synchronised or silently overwrite concurrent incompatible edits.

# 15. Home Content Explicitly Excluded

- No visible Home title/heading.

- No persistent Home · My Work · Projects · Library navigation on Home.

- No Needs Attention section.

- No dashboard cards by default.

- No destination counts or KPI indicators.

- No recent Projects/files, recently viewed content, activity feed or status feed.

- No personal Tasks/Schedule/Meetings summaries on Home.

- No organisation metadata such as address, website, Member count, plan or trial countdown in the normal Home header.

- No profile-completion prompts, onboarding checklist or setup progress.

- No greeting/date/time/lifestyle widgets.

- No direct New Project action on Home.

- No permanent AI suggestion chips on resting Home.

- No Home layout customisation in MVP.

# 16. Deferred / Later UX Possibilities

- **Email workspace/capture is excluded from MVP:** no Home Email or Project Email, add-on/onboarding panel, message import or personal archive. The preferred later direction, subject to renewed validation, is Project Email only. Existing personal email providers remain the place for correspondence and follow-ups. Prior design details are archived in Creative-Work-OS-Email-Design-Archive-2026-10-28.md.

- Personal Home display-style preference (for example Standard vs Cards), provided the fixed information architecture and permissions do not change.

- Exact visual/brand language for Home destination visuals: colour, line/filled treatment, PNG/image asset, illustration style, animation and detailed art direction.

- Exact offline-authorisation expiry duration and recovery implementation details.

- Special confidential Project UX that could exclude normal Admin role-derived access, only if later evidence justifies the additional model.

# 17. Locked Home UX Summary

- Global shell shows Organisation identity; conditional Offline; Notification bell with numeric unread badge; prominent current-user name/avatar.

- Home has no visible Home heading and no duplicated persistent primary navigation.

- Prominent combined Ask / Search sits above the Home destinations.

- Home destinations: My Work · Projects · Library · People · Contacts; Organisation Settings for Admin/Owner.

- Desktop uses one horizontal icon/image+label row where space permits; smaller screens reflow.

- Destination visual style is intentionally unrestricted at UX-spec stage.

- Home is fixed, calm and scale-independent: no dashboard content, Needs Attention, recent items, counts, cards by default, greeting or setup checklist.

- One Home architecture across roles; permissions change available destinations/actions.

- Restricted Home uses one neutral read-only message for all users plus Review subscription for Admin/Owner.

- Offline is global while offline; syncing is otherwise invisible unless a real exception needs contextual handling.

- Persistent navigation outside Home remains exactly: Home · My Work · Projects · Library.

# 18. Non-Home Application Shell

All non-Home primary screens use one stable application shell. Home remains its own deliberately cleaner landing layout.

Desktop structure:

[Organisation logo + name]   Home · My Work · Projects · Library   [Offline*] [Notifications] [User]

[Personal sidebar] [Main workspace]

- Persistent primary navigation outside Home is exactly Home · My Work · Projects · Library. Render these four destinations as text labels without destination icons; use typography and the active-state treatment to communicate navigation state.

- The current Organisation logo/name sits at the far left of the global shell and remains the primary shell identity. Do not substitute Creative Work OS as the prominent organisation identity. If a logo exists, show it directly with the Organisation name; if no logo exists, show the name alone.

- The fixed personal-work sidebar contains, in order: **My Projects · Boards · Tasks · Schedule · Meetings**. Only when the current user has at least one eligible pinned item, a divider and collapsible section titled **Pin** appear below Meetings (when zero pins exist, nothing appears below Meetings—no heading, divider, empty state, or reserved space).

- The sidebar is open by default on desktop, uses a fixed width and may fully collapse/hide. Do not convert it into a permanent icon-only rail. Provide a small clear control to restore it and remember the user's sidebar preference where practical.

- On mobile/small screens, the sidebar becomes a temporary drawer/overlay rather than consuming permanent width.

- My Projects is expandable because it exposes hierarchy. **Boards, Tasks, Schedule and Meetings** are direct destinations and are not expandable in MVP. The conditional **Pin** section below Meetings appears only when pinned items exist and toggles collapse/expand without navigating to a separate page. Keep the established destination icons beside My Projects, Boards, Tasks, Schedule and Meetings in the personal sidebar and appropriate object icons beside pinned rows; the no-icon rule applies only to the global top navigation and to Section/Subsection/Project entries inside the My Projects hierarchy.

- The sidebar remains present when global Projects or Library is active; it is a stable personal-work rail rather than a contextual sub-navigation for the current top-level page.

- When global Projects is active, do not falsely mark a personal-sidebar destination as selected merely because the same Project object could also appear in My Projects.

## 18.1 Non-Home visual direction

Use a calm object-based workspace with stable navigation: Linear-like structural clarity, Notion-like visual calm/whitespace, and Finder/VS Code-like expandable hierarchy for My Projects.

- Bright white/light neutral surfaces, subtle cool-gray dividers, dark charcoal/near-black type, restrained blue active accents, soft borders/shadows and a modern neutral sans-serif direction are appropriate.

- These references guide information density and hierarchy only; do not copy another product's information architecture or controls.

- In the global top navigation, keep Home, My Work, Projects and Library visually quiet and text-only; do not add house/folder/grid/library icons beside those labels. The active destination may use the restrained blue underline/accent treatment.

# 19. My Work Navigation

- My Work defaults to My Projects.

- Sidebar order is **My Projects · Boards · Tasks · Schedule · Meetings**, followed conditionally by the collapsible **Pin** section only when at least one item is pinned. No standalone Pinned page exists; legacy Pinned routes fall back safely to My Projects.

- Clicking top-level My Work opens My Projects unless a more specific My Work deep link/destination was requested.

- Opening a Project from My Work → My Projects keeps My Work active and preserves My Projects as the originating context.

- Opening the same Project from global Projects keeps Projects active.

- Opening a Project from a direct/deep link without a known originating workspace defaults to Projects as the canonical top-level context.

- Opening an object does not automatically switch the top-level workspace when the originating workspace remains meaningful.

# 20. My Projects

My Projects is a personal filtered view of the shared Organisation Projects hierarchy, not a separate Project system and not a personal folder structure.

## 20.1 Hierarchy

- Display the shared hierarchy as Section → optional Subsection → Project, hiding branches that contain no Projects in the current user's My Projects set.

- The left sidebar tree shows names only: Section/Subsection labels and Project names. Use chevrons to indicate expandable Section/Subsection hierarchy. Do not show folder/file icons, thumbnails, metadata, descriptions, counts or secondary columns in the tree.

- Expanded/collapsed branch state should remain stable during ordinary navigation where practical.

## 20.2 Main My Projects list

The centre/main workspace mirrors the shared Section → optional Subsection → Project hierarchy rather than flattening Projects.

- Display Section and Subsection headings/indentation with expandable chevrons, no folder/file icons. Show Project counts where they improve scanning.

- Each Project row contains **representative thumbnail · Project name · quiet `⋯`** for permitted secondary Project actions. No description/preview line and no other default row metadata (stage, status, location, client, updated time, team size). If no representative image exists use a restrained neutral placeholder.

- The former one-line Project Description in My Projects has been deliberately removed. The Project narrative is the single rich-text **About** body inside Overview; My Projects must not generate a competing excerpt or separate editable description.

- The row is primarily for opening the Project; no preview panel, right-arrow affordance or duplication of the open action in `⋯`. New Project remains in global Projects, not My Projects. The main experience stays list/hierarchy rather than a grid toggle.

## 20.3 Project-row interaction

My Projects is a browse-and-enter surface; there is no Project preview panel.

- Click Project thumbnail → open the Project directly.

- Click Project name → open the Project directly.

- Clicking the normal Project row area may open the Project directly, provided the overflow control remains independently operable.

- With a Project row selected/focused, Enter → open the Project directly.

- Click the three-dot overflow control → open a menu of secondary actions permitted for that user/Project. The exact action set follows Project permissions and lifecycle rules.

- Provide visible hover/focus/selected states so the primary open action and overflow menu remain understandable to mouse, touch and keyboard users.

## 20.4 My Projects lifecycle and access edge behaviour

- If there are no My Projects, show a calm empty state explaining that Projects the user becomes meaningfully involved in will appear here. A route to Projects may be offered; do not add a New Project button here.

- When meaningful involvement ends but access remains, remove the Project from My Projects while leaving it accessible from global Projects as permitted.

- When Project access is lost, remove it from the tree, main list and any My Projects-derived Search/AI exposure as soon as the change is known. Stale routes must show a neutral unavailable state rather than protected content.

- Archived or trashed Projects leave normal My Projects. On restore, the Project returns to its prior shared hierarchy location if it still exists; otherwise use the nearest surviving parent or Ungrouped according to Product rules.

- Moving a Project in the shared hierarchy updates My Projects to the inherited new location and never creates a duplicate Project entry.

- If a filtered Section/Subsection becomes empty in My Projects, hide that branch without changing the shared hierarchy itself.

- Admin/Owner inherent Full Access alone does not populate My Projects with every Project.

## 20.5 My Projects navigation restoration

When returning from a Project to My Projects, restore the prior browse context where practical: scroll position, expanded Sections/Subsections and focused/selected row, subject to current access/availability.

# 20A. Boards — Personal My Work UX (MVP)

Boards are private, personal reference organisers within My Work, not shared Project Boards and not another content-authoring tool. They may contain **any accessible stable Creative Work OS record except another Board**, across Projects and Organisation contexts. The original record remains authoritative, including its permissions and physical-file access. All Board actions manipulate placements, sections or Board metadata—not original files/Tasks/Meetings/Contacts/Teams.

## 20A.1 Entry, list and View

```text
MY WORK → BOARDS

Boards                                      + New Board
                                             View ▾
Design Development                               ⋯
Meeting Preparation                              ⋯
Pending Reviews                                  ⋯
This Week's Focus                                ⋯
```

- `Boards` is both sidebar label and collection heading, **never `My Boards` / `Work Boards`**. My Projects remains the default My Work destination, with Boards immediately after it in the sidebar. No separate Home destination or Project navigation tab for Boards; no Board thumbnails or automatic starter Boards.
- Default alphabetical order **Name A–Z**; `View ▾` offers Name A–Z, Name Z–A, Last edited newest first and Custom order. Dragging Board rows changes their order and automatically activates persisted Custom order. The List stays a simple list, not a gallery.
- `View ▾ → Show details` independently toggles **Description** (default hidden) and **Last edited** (default visible). Name is always visible. The optional description displays in a restrained line or two when enabled; Last edited is quiet, preferably aligned consistently. Sorting works even when the field is hidden. Each user's list options persist personally.
- Last edited updates for direct name/description/section/reference/arrangement/layout changes to that Board, **not** when an original linked record updates. No Created by/Owner/Status/Priority/Category fields in the Boards list.
- Board-row `⋯`: **Rename · Duplicate · Delete**. `Duplicate` acts immediately, preserving original Board sections, order, layout and linked placements as another independent Board. Use `Board Name (Copy)` or a collision-safe next name. No duplication dialog, structure-only mode, original source-record duplication or templates. `Delete` deletes the Board organisation only, with immediate Undo and recoverability through personal Trash; it never deletes referenced objects.

## 20A.2 New Board, identity and inline editing

- Clicking **+ New Board** navigates directly to a new Board page and focuses its inline **Board name** field; optional plain-text Description is editable below it. **No creation dialog and no Create/Save button.** The Board exists permanently only with a nonblank valid name. Valid Boards may have no sections and no items. If the user leaves an untouched untitled Board, do not add it to the list.
- Autosave valid name, description, sections, positions and layout; distinguish locally saved, syncing and failure where needed without a permanent status badge. Preserve a substantive untitled draft if the user adds content before naming, without publishing it to the list or losing it when navigating away. Avoid committing a nonempty nameless Board as a permanent unnamed entry. Rename later by editing the inline name, not through a mandatory dialog.
- Board names need not be unique. The automatic duplicate name must nevertheless be distinguishable; never overwrite an existing Board.

## 20A.3 Board header and layouts

```text
THIS WEEK'S FOCUS                 + Add Items   + Add Section

[Working Drawings]   [Design Team]   [Client Meeting]

DESIGN DEVELOPMENT                                     ⋯
[3D Model]   [Floor Plan]   [Material Reference]        + Add Items

MEETINGS & FOLLOW-UPS                                  ⋯
[Meeting]    [Task]       [Client Contact]              + Add Items
```

- **Unsectioned items appear first, directly on the Board, without a `Main Board area` heading, pseudo-section or enclosing container.** Board-level `+ Add Items` targets this area. An empty Board shows a quiet starting state and the two visible actions **+ Add Items** (primary) and **+ Add Section** (secondary)—not a single Add dropdown or an inline-only Section command.
- `+ Add Section` inserts an inline editable section name and focuses it immediately. The section is saved with a valid name, otherwise the untouched/blank section is discarded. No modal or Save button. Sections are optional; mix unsectioned cards and sectioned cards freely.
- Two view layouts, selected for each Board and remembered: **Stacked (default)** = full-width section containers vertically arranged, with responsive wrapping cards within them; **Grid** = side-by-side section containers that **wrap automatically into additional rows** based on width, read/order left-to-right then top-to-bottom. Do not use the superseded `Columns` label or horizontal-only Kanban scrolling. The unsectioned area remains at the top of both. Neither layout imposes a fixed section limit, and section heights adapt to their content. On narrow displays, Grid may show fewer section columns. Switching layouts never changes section membership, ordering or saved placements. Sections may collapse/expand in both layouts; restore their previous expanded states when returning.
- Section header: name, collapse chevron and quiet `⋯` with **Rename · Remove Section**. Section order is manually rearrangeable; dragging sections crosses Grid rows as needed. Adding, renaming and reordering does not create underlying records. Inside each section, provide a discoverable but restrained **+ Add Items** targeting that section directly.

## 20A.4 Cards, drag/drop and duplication

- Cards choose their own content presentation automatically: source thumbnail when useful (visual files/Library resources); otherwise compact icon, title and minimal type-specific context (Task status; Event/Meeting date and time; folder/Team/Member/Contact identity). Do **not** offer Show Preview/Compact, Quick Preview, manual card sizes, a List layout, hover preview, or a separate Board preview viewer. For non-file source records, a click opens the original record in its existing context. For a card whose target is an openable **file**, desktop double-click opens that file (touch single tap), consistent with the universal file rule; one click only selects the card without opening it. Returning restores scroll position and collapsed sections where practical; standard Open in new tab may be used when supported.
- A desktop user can initiate drag **from anywhere on a card** with a suitable movement threshold so click/double-click opening behaviour is not triggered accidentally. Drag reorders or **moves** that one placement to another section or the unsectioned area, without moving/copying source data. Highlight valid drop targets and the intended position. Keyboard and touch must have workable equivalents, including a card `⋯ → Move to` action.
- Within one Board, a given **source-record identity may appear once in each section and once in the unsectioned area**. A record may appear in multiple *different* sections, in the unsectioned area as well, and in other Boards. In a source picker, indicate `Already added` and prevent choosing it again for the current destination. If dragged into a section that already contains it, reject the move with **“This section already contains this item.”**; if dragged to the unsectioned area that already contains it, **“This board area already contains this item.”** Keep both preexisting placements unchanged. Adding an item already present elsewhere in the Board is allowed into a new destination through **+ Add Items**, not via duplicate-making drag.
- Card `⋯` is limited to **Move to** (select another section or unsectioned area) and **Remove from Board**, consistent with the exact placement rule. The removal has immediate Undo and removes *only this placement*. Avoid independent Edit/Delete/Share/Duplicate actions on original records from Board cards. Removing or rearranging Board items cannot update source Task status, file location or other original data.

## 20A.5 Add Items picker

```text
ADD ITEMS                              ×
Search Creative Work OS...

Browse
Projects                 Work Space
Project Documents        Project Notes
Tasks                    Schedule
Meetings                 Project Library
Library                  Members
Teams                    Contacts

[selection count]                  Cancel   Add Items
```

- This is a **search-first and browse-by-type universal picker**, **not Project-first**. No Recently Accessed list, unbounded all-record listing, mandatory Project selection or arbitrary page bookmarking. Results always identify record type and contextual Project/Organisation; private and provider-inaccessible information is not surfaced.
- The exactly twelve user-facing Browse labels are **Projects, Work Space, Project Documents, Project Notes, Tasks, Schedule, Meetings, Project Library, Library, Members, Teams, Contacts**. Use **Library**, not Organisation Library, for the Home-level Library. Do not merge Members with Teams or Contacts, or merge Project Library with Library.
- The user's active Search covers all eligible accessible records. Selecting a category provides a relevant scoped search/browse experience. **Preserve the original organisation of each section where applicable**, adapting it for record *selection*, not replicating full editors, filters and management UI. Work Space and Project Documents preserve real connected folder/file hierarchy across accessible Projects; several Projects and folders may be expanded at once, while Search can find items across them. Project Notes retains Category organisation; Tasks and Meetings use their appropriate existing grouping, Schedule uses a lightweight chronological/event organisation, and Project Library/Library use their now-locked real-folder expandable source structure. No newly invented folder scheme.
- Each selectable row uses a checkbox or equivalent explicit selection control distinct from opening/navigating. Folder name/chevron expands or enters; **folder checkbox selects only that folder, never its descendants**, and a user may select both a folder and files within it. Selection persists across Projects, sections, category switches and Search/Browse, with one final **Add Items** confirmation. The picker works identically when launched from the whole Board or a section, with that original destination retained. Items already in the target location cannot be re-added; being on another section alone never blocks selection.
- Use the verified stable **Creative Work OS record identity** for duplicate checking. The same physical file intentionally represented separately as Work Space and Project Documents inclusions should not be conflated merely by filename or underlying path. The same Meeting reached through Schedule and Meetings is one underlying Meeting identity.

## 20A.6 Add to Board from an existing source record

- Eligible record secondary actions include **`⋯ → Add to Board`** (or equivalent existing overflow position) wherever the user can access that record and edit their personal Boards. This avoids returning to the Board and hunting for a currently open item; it does not copy or share the record.
- Keep **two fields**, not a combined destination tree: **Board** (choose one, no arbitrary preselection) and **Place in** (defaults to unsectioned area, or choose an existing named section). Confirmation **Add to Board**; no multiple-Board selection. If the user has no Boards, offer **New Board** through the direct Board creation page and return safely to the originating context when possible.
- Duplicate-in-destination attempts are prevented with a contextual, nonintrusive message. The selected source record stays open; successful add does not navigate to the Board unless the user chooses to do so separately.

## 20A.7 Section deletion, Board deletion, Undo and recovery

- `Section ⋯ → Remove Section` executes directly: remove the named section **and its placements** from that Board, without a keep-vs-remove dialog. Users who want to retain certain placements can drag/Move to another location before removal. Show **Section removed · Undo**, restoring the exact prior section position, contained placements, and collapse state. No actual source record is deleted and other placements remain intact.
- Board `⋯ → Duplicate` immediately clones the complete Board arrangement and references. No name/checkbox/confirmation dialog; rename afterward if desired. Board `⋯ → Delete` removes only the Board (and its arrangements) with **Undo and later personal Trash recovery**, consistent with the product-wide lifecycle principle. Do not silently destroy unsynced arrangements or source content.
- For an Undo after intervening changes, reconcile without breaking one-placement-per-location or source access rules; if exact restoration cannot be performed reliably, explain and retain recoverable state rather than misreporting success. Keyboard Undo may be supported consistently if practical, but an explicit transient Undo affordance is required for qualifying removals.

## 20A.8 Permissions, unavailable, offline and responsive states

- Board creation, Name, Description, layouts, sections and item placements are private to the current user. Organisation Admin/Owner and Project roles do not grant access to another person's Boards. Boards may reference Projects unrelated to My Projects and Organisation records (including Members, Teams and Contacts) **only while the user remains authorised to access them**. Adding a Team does not share the Board with that Team; adding a Project does not add it to My Projects.
- Record changes update every linked card's visible context according to source permissions. If source is trashed/deleted, provider temporarily offline/disconnected or access removed, retain the card position and show an unavailable state as appropriate. When access itself is revoked, **hide protected identity, titles, previews and cached derivatives**, including from personal Search/AI, not merely the open action. Only reattach when the same verified source becomes accessible again. User may remove the unavailable placement.
- Board arrangement updates autosave locally and sync when possible. Across devices, never silently overwrite concurrent changes; preserve recoverable drafts or provide explicit resolution. If a user's Organisation access or subscription write rights change while offline, follow the shared local-first invalidation and unsynced-edit recovery rules; do not upload unauthorised Board changes.
- On smaller screens, Board structure remains usable with fewer Grid columns, vertical scrolling, accessible section disclosure controls and Move to alternatives. Do not require horizontal drag/scrolling to reach a distant section. Remember layout and scroll state per Board when navigating away and back. There are no Board-sharing, assignment, comment, reaction, notification, public-link or Board-to-Board actions in MVP.

# 20B. Organisation Projects Browser & New Project UX — MVP (revision 5)

## 20B.1 Entry and browse

- **Home → Projects** and the top navigation **Projects** open the same Organisation-wide Projects browser. It is **not** My Work → My Projects; it contains every currently accessible Organisation Project whether or not the viewer is meaningfully involved. Normal Members never see inaccessible Project names, counts or placeholder branches; Admin/Owner may see all through inherent Full Access.
- Main content follows the shared **Section → optional Subsection → Project** hierarchy with compact, expandable group headings and a restrained Project row (**representative thumbnail, Project name, quiet `⋯`**). No Project Description excerpt, status metrics dashboard, virtual folders, card/grid toggle or competing local search box. Keep the user's expanded groups and scroll context on return where practical. Ungrouped Projects remain accessible. Empty branches may be managed/seen by Owner/Admin where relevant without presenting phantom Projects to Members.
- Project row/name/thumbnail opens the real Project at **Work Space** (or an explicitly targeted deep-link destination); Enter and touch equivalents open it. `⋯` contains permitted secondary actions, not a duplicate Open. A neutral empty state can offer **New Project** to an active Member with create rights; normal Home keeps its existing fixed destinations and no direct create button.

## 20B.2 New Project and hierarchy controls

- Place **+ New Project** on the global Projects browser. The simple creation sheet/page asks **Project Name** (only required field) and an optional placement in an **existing** Section/Subsection or Ungrouped. Do not require About, representative image, member invites, role selection, storage source, billing details or a setup wizard. On success, route to that Project's normal Work Space; show its honest empty-source options, without mandatory connection.
- Any active Organisation Member may create a Project while normal writes are allowed. The creator automatically receives Full Access; do not add an optional access picker to this creation flow. Validate nonblank names, preserve the draft on failure, avoid duplicate creations on network ambiguity or repeated submission, and distinguish an offline-created local Project awaiting sync from an authoritative shared Project without false success claims.
- Owner/Admin may manage **shared Sections/Subsections** through restrained contextual `⋯` and `+ Section` / `+ Subsection` where structurally appropriate. Rename/reorder/remove affect the one shared hierarchy. Warn that removing a Section moves its Projects to Ungrouped and removing a Subsection moves Projects to its parent; neither operation deletes Projects or changes access. Only Project Full Access can move that Project to an existing location using a clear **Move Project…** action; Group administration never grants Project permissions.
- The browser may show personally retained view settings, but it must not create a second personal grouping system. Keep the global Projects path and personal My Projects view conceptually distinct.

# 20C. Contextual Archive, Trash and Restore UX — MVP (revision 5)

- **No global Trash app:** Recovery is found in the work destination the user already knows. All entry points are deliberate and permission-filtered. Normal active lists and global Ask/Search exclude Trash unless the user explicitly requests an authorised historical/recovery scope. Archive is a separate historical status from Trash. Recovery browsing is temporary: leaving it restores the user's prior normal View/Sort/Filter state rather than making Trash the default.
- **Projects:** In **Home → Projects**, a compact **Active / Archived / Trash** state selector/filter changes the scoped Project listing. Active is default; Archived Projects remain accessible read-only/managed according to existing permissions. `⋯ → Archive Project` and `⋯ → Delete Project` are available only to Project Full Access. Confirm Delete, describing native Project/child record removal and *no physical storage deletion*. Archived and Trash Project rows expose appropriate **Restore** / recover actions to currently authorised Full Access users, with preservation of the previous hierarchy position where possible and clear retention/expiry dates. These are not mirrored as permanent Home or My Projects options.
- **Tasks:** In My Work → Tasks and Project Tasks, put **Trash / Recently deleted** in the existing **View ▾** controls as an explicit recovery mode, not a new permanent Status group. Show only deleted Tasks the current viewer may lawfully manage; edit-authorised users can **Restore Task** subject to current Project/object authority. Completed/Cancelled Tasks remain in Show completed, never Trash. A Project-trashed parent blocks independent child restoration until Project Restore.
- **Events and Meetings:** Provide a contextual **Recently deleted** recovery list from existing **Calendar Filter** and **Meetings Filter**, scoped to current user/Project authority as appropriate. A Meeting appears as one underlying Meeting identity in either entry point—not separate Event plus Meeting copies. Cancelled Events/Meetings remain historical items under Show cancelled and are not treated as deleted. Restore must not send invitations/updates, automatically reinstate a cancelled series, or create duplicate occurrences.
- **Project Notes:** On the full **Overview → Project Notes** listing, use the existing header `⋯ → Recently deleted` for Note recovery rather than adding a new Category or permanent note tab. `Restore Note` retains the Note's stable identity and surviving valid links but does not recreate or modify physical attachment files. Project View cannot restore/delete. If the Project itself is deleted, recover it first.
- **Personal Boards:** From My Work → Boards list overflow, provide **Recently deleted Boards** for the current account owner only. Recovered Board sections/placements keep their recoverable arrangement, but every referenced title/preview is rechecked and redacted if access was lost. Section/card placement removal still relies on its established immediate Undo and is not a separate Trash record.
- **Other data is not forced into this model:** Contacts already have Archived Contacts and safe-permanent-delete rules; team archive retains separate rights; file Hide/Remove/Disconnect/actual **Delete from Storage** rely on their existing provider/source recovery semantics. There is no invented Creative Work OS Trash for customer file binaries.
- **Common recovery interaction:** Confirm high-impact restore when relationships could reappear; provide a truthful status/result summary for unavailable relationships, expired 30-day retention, revoked permissions, Restricted or offline writes. No recovery action resurrects provider files, secret permissions, Team-derived rights, external invitations or cancelled reminders. Revalidate current access again when opening and committing, and use neutral no-access states instead of exposing old titles. Restoration and purging follow Product §24.4.

# 21. Full Project Shell & Project Dashboard

The full Project is the working context entered from My Projects or global Projects; My Projects itself remains a lightweight browse-and-enter surface.

## 21.1 Project header and Dashboard control

The Project header presents the Project name/identity and a prominent **Dashboard** control beside the Project name.

- Dashboard is visually prominent but is **not** another normal Project destination/tab.

- Normal Project opening still enters Work Space unless a valid deep link targets another Project destination/object.

- Clicking Dashboard opens a separate Project-level Dashboard surface in the main workspace.

- While Dashboard is open, do **not** render the normal Project destination row inside the Dashboard. The Dashboard is one conceptual level above those destinations.

- Provide a clear close/back action on Dashboard. Closing returns to the exact Project destination and working state the user came from where practical. If Dashboard was opened directly with no prior Project destination state, close falls back to Work Space.

## 21.2 Normal Project destinations

Outside Dashboard, the normal Project working destinations are, in order:

**Work Space · Overview · Project Tasks · Project Schedule · Project Meetings · Project Library · More ▾**

- Work Space is first and remains the normal default Project destination.

- A valid deep link targets its destination/object directly rather than forcing Work Space first.

- Project Tasks, Project Schedule and Project Meetings open the same underlying Tasks/Schedule/Meetings systems strictly scoped to the current Project. They are normal Project destinations now, not a separate Quick Links row.

- No Project Email destination or captured correspondence picker appears in MVP. Users manage correspondence and follow-ups in Gmail/Outlook. Project decisions may be deliberately noted in the existing Notes, Meetings or Tasks UX; manually saved supporting files use existing real-storage Project Documents workflows.

- Project Library opens the Project-specific reference/resource area.

- More ▾ contains lower-frequency Project destinations. Baseline entries: **Team · Contacts**. Do not use More to hide high-frequency core working destinations merely to shorten the row.

- The previous primary tabs `Work Space · Overview · Notes · Team · Contacts · Documents` and the separate persistent `Project Tasks · Project Schedule · Project Meetings` Quick Links row are superseded and must not coexist with this shell.

## 21.3 Overview

Overview is a **single vertically flowing Project knowledge page**, separate from the Project Dashboard. In order: **About · Project Notes · Project Documents**. Team and Contacts are under More, not Overview. View all opens focused Notes/Documents experiences within Overview; no additional primary Notes/Documents Project tabs.

- **About:** One unstructured rich-text body, no structured custom fields or separate Project Description. When empty, show a helpful low-key placeholder. Users with Project Edit/Full Access enter **Edit** here, change text with autosave, and choose **Done** to exit editing; never expose a competing Save/Cancel form. Short About is shown in full; long About is initially shortened and offers **Show more / Show less** for reading, while Edit always shows full text. Rich text remains simple: headings, bold/italic, bullets/numbered lists and links. Preserve local drafts and sync/conflict errors without silent loss.

- **Project Notes preview:** show up to five most recently edited Notes regardless of Category, with Title and a subdued Last edited date (personally hideable). No Category column on this preview. **+ New Note** opens the full Note editor; **View all** opens Notes full list within Overview. Open/Back restores originating view/scroll/filter where practical. Section 31 defines full Notes UX.

- **Project Documents preview:** display up to five top-level real entries, **folders A–Z first, then individual/root files A–Z**, regardless of last-modified date or the full-browser current sort. Do not expand folders inside the preview. Selecting a folder opens the full Documents browser focused on that real folder; desktop double-click (touch single tap) on a filename opens its source; View all opens the complete browser within Overview. Section 32 defines full Documents UX.

- Empty sections show a calm empty state and permission-appropriate creation/connection actions. Project View is read-only. Each area's file access respects provider permissions; a Note attachment and a Project Document remain different kinds of objects.

## 21.4 Project Dashboard resting layout

Dashboard is the Project intelligence/orientation surface. It should feel like one coherent page, not a configurable grid of unrelated widgets. Automatic resting Dashboard content is factual/structured system state; do not inject AI-written summaries, inferred risks, inferred decisions or “what changed” claims into the resting page. AI interpretation appears only after the user explicitly asks through Project Ask/Search.

Resting order:

1. **Ask or search this Project…**
2. **Up Next**
3. **Work Space**
4. **Tasks + Responsibility**
5. **Needs Attention** only when qualifying non-duplicated exceptions exist

Use a predominantly single-column vertical flow. On wide screens, Progress + Stage may sit side by side inside Work Space, and Tasks + Responsibility may sit side by side. On narrow screens these pairs stack in the same semantic order.

Do not add user-reorderable/resizable Dashboard widgets, hide/show-widget systems, arbitrary metrics, Recent Project Activity, Latest Correspondence, Key Dates, generic destination counts, Documents/Library/Contacts cards or a Project-health score. The only accepted personal Dashboard presentation preferences in this baseline are the independent chart-expanded/collapsed states inside Work Space.

## 21.5 Dashboard Ask / Search

Place one prominent full-width Project Ask/Search field at the top of Dashboard with the fixed placeholder:

**Ask or search this Project…**

- This is the same underlying Project Ask/Search system, scope rules and personal/account-scoped history used elsewhere; Dashboard does not create a second AI system/history.

- Dashboard is the explicit exception to the normal bottom-anchored non-Home composer. Do not show a second bottom Ask/Search composer while Dashboard is open.

- Keep the placeholder fixed. Do not rotate example prompts inside it.

- Resting Dashboard shows no permanent AI prompt chips/buttons such as Catch Me Up / What needs my attention? / What is unresolved?. The field itself communicates open-ended capability.

- Typing may surface restrained permission-aware matching suggestions/results where useful, but do not turn focus into a menu of canned AI prompts.

- A retrieval-style query may show matching Project results directly; an understanding/synthesis query may show a source-grounded AI response. There is no Search/AI mode switch.

- Results/answers expand inline directly beneath the field, pushing the resting Dashboard sections down rather than opening a modal, side panel or separate AI destination.

- Follow-up questions stay in the same expanded Project intelligence session. Closing the expanded answer/results returns to the unchanged resting Dashboard; the personal conversation/history itself is not deleted merely because the surface is closed.

- Source links are first-class/openable underlying objects. If the user opens a source and returns, preserve the active answer/session where practical.

- Verified structured facts may be stated directly. Inference must be worded as inference (for example, “may still need resolution” / “I could not find a later confirmation”), and insufficient evidence must be stated plainly. Do not expose confidence percentages as a substitute for evidence.

- Permission filtering applies before suggestions, snippets, sources and final answers. Do not reveal even the existence of inaccessible private material.

- AI-proposed writes/actions remain proposals until the user confirms the concrete shared change. Private-to-shared consequences follow the Product disclosure rule.

## 21.6 Up Next

Up Next owns Dashboard-level time orientation.

- Show the next three future Project Schedule/Meeting items in chronological order.

- Display enough information to identify the item, When, and whether it is a Meeting where that distinction matters.

- A Meeting is one scheduled object appearing in both Schedule and Meetings; do not render it twice in Up Next.

- Exclude cancelled and past items. For recurring items, show the next relevant occurrence.

- Do not include Task due dates here. Task due/overdue signals belong to Tasks.

- Provide a concise route to the full Project Schedule; Meeting items themselves may deep-link to the Meeting workspace.

## 21.7 Work Space Dashboard section

Section heading: **Work Space**. Do not call it Work Space Progress.

- Show a deduplicated total of currently visible/indexed Work Space files across all connected roots **and individually added files**. Files hidden, removed or disconnected from Work Space are excluded; when one source is unavailable, do not pretend the count is complete.

- Present two parallel distributions: **Progress** and **Stage**.

- Progress count vocabulary: **Not Started · In Progress · Nearly Complete · Complete · Not set**.

- Stage shows each Stage currently represented by visible files plus **Not set** for files without Stage.

- Missing Progress is **Not set**, never silently Not Started. Missing Stage is **Not set**.

- Exact numeric counts remain visible at all times.

- Progress and Stage use the **same chart type at the same time**. If Stage has six or fewer displayed buckets including Not set, show both as pie charts. If Stage exceeds six buckets, switch both to horizontal bar charts. Do not merge custom Stage values into an artificial Other category.

- Progress and Stage visualizations are independently collapsible. Collapsing hides only that chart, not its numeric breakdown. Persist chart-expanded/collapsed state personally so one user never changes another user's Dashboard.

- Chart slices/bars and corresponding numeric counts are actionable. Activating one opens Work Space with a temporary contextual Stage/Progress filter.

- Dashboard-driven Work Space filters are temporary. They must not overwrite the user's saved Work Space folder expansion/collapse state, normal filters, sort, column order/widths, folder-count preference or other personal layout state. Clear/back restores the user's normal Work Space state.

- With zero files, show an honest empty Work Space state and do not draw empty charts.

- With no Work Space sources connected/added, show permission-aware **Add Files** / **Add Folder** / **New Folder** actions and do not classify the optional absence of storage as Needs Attention.

- If one or more Work Space sources are unavailable/current file state cannot be trusted, mark aggregates incomplete or unavailable with the last successfully indexed time and per-source Reconnect where permitted; do not imply all sources are unavailable when others still work. Do not silently present stale charts as current. Do not duplicate the same Work Space failure again under Needs Attention.

- Dashboard sections load independently; a slow Work Space refresh must not block already-available Up Next/Tasks/Responsibility data.

## 21.8 Tasks Dashboard section

Tasks owns Dashboard-level Task health/action signals.

Resting pattern:

- **N active Tasks**
- **N overdue**
- **N due this week**
- **N unassigned**
- **N high priority**

Rules:

- Active = Not Started + In Progress.

- Overdue = active Task with Due in the past.

- Due this week = active, non-overdue Task due in the current week.

- Unassigned = active Task with no assignee.

- High priority = active Task explicitly set to High.

- These signals may overlap and do not need to sum to active Tasks.

- Do not replace this Dashboard health view with a Not Started/In Progress/Done/Cancelled status-distribution block; detailed status grouping already belongs inside Project Tasks.

- Clicking a metric opens Project Tasks with a temporary contextual filter. Dashboard drill-down must not overwrite the user's saved Project Tasks grouping/sort/filter/view preferences; clearing/back restores them.

## 21.9 Responsibility Dashboard section

Responsibility gives the Dashboard one useful Team/ownership view without turning it into people analytics.

- Show a quiet context line: **Project Team · N members**.

- List actual assignee entities with their active Project Task counts. An assignee may be an individual Member or a Team.

- Team-assigned Tasks remain under the Team. Do not distribute them among Team members.

- Because a Task may have multiple assignees, Responsibility row counts may add up to more than total active Tasks. Do not use percentages, stacked shares or other visuals that imply a mutually exclusive distribution.

- Do not rank people, infer contribution/performance or call someone inactive merely because they currently have no Tasks.

- On large Projects, show a bounded number of assignee rows and summarise the remainder as **+ N other assignees with active Tasks**.

- `View responsibilities →` may open Project Tasks in a temporary assignee-focused view under the same non-destructive drill-down rule.

- Unassigned Task count belongs to Tasks, not Responsibility; do not repeat it here.

## 21.10 Needs Attention

Needs Attention is the final Dashboard section and is conditional.

- Show only verified actionable Project exceptions that do not already have a clearer Dashboard home.

- Task health signals stay in Tasks. Work Space unavailability/recovery stays in Work Space. Normal upcoming commitments stay in Up Next.

- Suitable residual examples include a Meeting/Event invitation or update that is prepared but has not been sent, or another concrete intervention-required system state not already represented above.

- Do not use this section as a second Task summary, recent-activity feed, AI risk assessment or duplicate warning list.

- If there are no qualifying exceptions, omit Needs Attention. Do not show `Nothing currently requires attention`, because other Dashboard sections may legitimately still contain overdue/unassigned/high-priority work.

## 21.11 Dashboard drill-down/restoration rule

Dashboard links may open a destination in a temporary contextual state, but they never silently rewrite the user's saved working configuration.

- Work Space examples: Stage/Progress temporary filters.

- Project Tasks examples: overdue, due-this-week, unassigned, high-priority or assignee-focused temporary filters.

- Make the contextual filter/view visible and easy to clear.

- Clear/back restores the user's previous saved destination state.

- The same principle should apply to future Dashboard drill-downs added later.

## 21.12 Dashboard permissions, empty/loading and responsive states

- Project View may inspect Dashboard state and use permitted Ask/Search; editing/recovery actions appear only when the user's Project + underlying storage permissions allow them.

- Restricted mode preserves permitted Dashboard viewing/searching; writes/actions that are disallowed become unavailable or explain the restriction when invoked.

- Offline behavior follows the existing local-first rules. Any cached/stale Dashboard data that could be mistaken for current state must be labelled honestly.

- Empty/new Projects show truthful section-level empty states rather than fabricated metrics. A Project with no Schedule items, no Tasks or no active assignments may show quiet empty copy for those sections.

- On narrow screens, stack the Work Space Progress and Stage distributions vertically, and stack Tasks above Responsibility; do not remove semantic content merely to fit the viewport.

- Charts remain accessible: colour is supplementary, labels/counts are authoritative, and chart interactions require keyboard/touch equivalents.

# 22. Restricted, Offline and Responsive Behaviour for Locked Non-Home Areas

## 22.1 Restricted / read-only

Use the existing neutral Organisation read-only treatment across non-Home pages:

"This organisation is read-only. You can still view and search existing work."

- Member sees the neutral message only.

- Admin/Owner sees the same message plus Review subscription →, which opens Organisation Settings → Subscription & Billing.

- My Projects remains structurally browsable: users may expand/collapse hierarchy and open permitted existing Projects.

- Disable/hide normal write affordances for creating/editing Projects, moving Projects, editing About, changing permissions or modifying shared Sections/Subsections. Do not invite the user into a write flow that is guaranteed to fail.

- Ask / Search remains available for permitted existing information. AI actions requiring new processing explain the read-only limitation when invoked.

- Restricted and Offline are independent and may coexist.

## 22.2 Offline

- Keep the non-Home shell and locally available My Projects hierarchy usable where product offline rules permit.

- Do not silently discard or upload stale offline edits after the device learns that the Organisation became Restricted or access was revoked; preserve pending/recovery state according to Product rules.

- Concurrent hierarchy changes must never produce duplicate or lost Projects. Exact conflict-resolution mechanics belong to the Technical / Build Specification.

## 22.3 Responsive My Projects

- Desktop uses the personal sidebar + main My Projects list; there is no My Projects preview column.

- On narrower widths, preserve readable hierarchy, **thumbnail + Project name + overflow action** without a description/preview line or horizontal crowding.

- Mobile uses the personal sidebar as a drawer/overlay.

- Preserve semantic hierarchy and keyboard/touch accessibility across breakpoints.

# 23. Locked My Projects / Project Shell Summary

- My Work defaults to My Projects; sidebar order is **My Projects · Boards · Tasks · Schedule · Meetings · Pinned**.

- My Projects mirrors the shared Section → optional Subsection → Project hierarchy and hides empty filtered branches.

- Left tree = names only, with chevrons for expandable Section/Subsection hierarchy and no folder/file icons. Main list = hierarchy + Section/Subsection counts + thumbnail + Project name + three-dot secondary-action menu; no Project Description preview.

- Project row/name/thumbnail/Enter opens the Project directly. There is no My Projects preview panel or right-arrow preview interaction.

- Normal non-Home Ask / Search is anchored at the bottom of the main workspace. Project Dashboard is the deliberate exception: it uses the same underlying Project Ask/Search system at the top of Dashboard and shows no duplicate bottom composer.

- Project header includes a prominent Dashboard control beside the Project name. Dashboard is a separate Project-level surface, not a normal destination. Closing returns to the previous Project destination/state, or Work Space when opened directly.

- Normal Project destinations are Work Space · Overview · Project Tasks · Project Schedule · Project Meetings · Project Library · More, with Work Space default for normal opens. More includes Team and Contacts in the locked baseline.

- Overview is the Project knowledge base containing About · Project Notes · Project Documents. The old primary Notes/Team/Contacts/Documents tabs and Project Quick Links row are superseded.

- Organisation identity remains the primary shell identity across all these states.

# 24. Tasks UX

- Where Tasks presents sorting/filtering/field-visibility as multiple view preferences, use the common **View ▾** convention; keep the existing Task status grouping and permitted filters unchanged. Do not invent fields or move Task search into View.

Tasks is one underlying system shown in personal and Project scopes.

## 24.1 Scope & Default View

- My Work → Tasks shows Tasks involving the current user through direct assignment, dynamic Team assignment or standalone ownership/participation.

- Project Tasks opens the same Task system strictly scoped to the current Project; it is not a duplicate Project-only task type.

- At the top of Project Tasks, beneath the destination title, show one restrained factual orientation line with no card/section heading (for example `12 active · 3 overdue · 2 due today`). It is local orientation for Project Tasks, not a Dashboard substitute.

- Default presentation is a calm list grouped by Status, not a Kanban board.

- Default active group order: In Progress, then Not Started. Done and Cancelled are hidden from the normal working list until Show completed is enabled.

- Default sort inside groups: Due date ascending; Tasks without Due follow dated Tasks.

- View options → Group by: Status · Project · Assignee · Priority · None. Project is unavailable in Project Tasks. One grouping level only; grouping preference is remembered per user.

- Sort options: Due date · Priority · Recently updated · Title. Sorting operates independently inside the selected grouping.

- Filters: Assignee · Project · Priority · Due/Overdue · Status. Project filter is omitted in Project Tasks.

- No permanent local search field; the bottom Ask / Search remains the discovery/search entry.

## 24.2 Task List Rows

Default fixed column order:

Task title · Status · Project · Assignee · Due · Priority · ⋯

- Task title is always first and overflow is always last. Project is omitted in Project Tasks.

- Column order is fixed in MVP. Users may show/hide optional columns through View options, but there is no drag-to-reorder, manual column-width resizing or draggable list/detail split.

- Status is an explicit labeled compact control, not an ambiguous checkbox/circle. Available values follow Product permissions: Not Started · In Progress · Done · Cancelled.

- Use restrained semantic colour only: labeled Status treatment, progressive Priority emphasis and an overdue treatment on the Due value itself (for example `Overdue · 18 Oct`). Never rely on colour alone and never tint an entire row heavily.

- Click row/title or press Enter on a focused row → open the Task detail. `⋯` remains for secondary permission-sensitive actions.

## 24.3 Task Detail

- Desktop: open the actual editable Task in a right-side panel while preserving the list. This is the Task, not a preview.

- Narrow screens: Task detail takes over the main workspace.

- One scrollable panel, no tabs. Structure: Title + Status; Assignee · Project · Start · Due · Priority; optional Description; Comments; secondary actions in `⋯`.

- Description is lightweight execution context/instructions, not a notes/checklist/discussion system.

- If the current user may access the Task but not its Project, omit the Project relationship rather than showing a restricted placeholder.

## 24.4 Task Creation

- `+ New Task` opens one creation panel immediately; do not use a persistent quick-add row or title-only first step.

- Fields: Title* · Status · Priority · Assignee · Project · Start · Due · Description. Only Title is required.

- Defaults: Status = Not Started · Priority = No Priority · no Assignee · no Project in My Work · no Start/Due/Description.

- In Project Tasks, Project is prefilled/fixed to the current Project for this creation flow.

- Comments are not shown until the Task exists. After Create, the panel may become the normal Task detail panel.

## 24.5 Comments & Following

- Comments are chronological oldest → newest with the composer at the bottom.

- Replies appear directly beneath the parent and are limited to one level. Replying to a reply remains under the original parent rather than creating deeper nesting.

- `@` opens a permission-aware Member/Team mention picker. Mentioning communicates; it never assigns the Task.

- Keep Follow/Unfollow quiet (for example beside Comments or in `⋯`). Following means receiving meaningful Task-activity notifications only; it does not affect assignment or permissions.

- Creator/current assignees follow automatically; commenting begins following. Unfollow stops general activity notifications but not direct @mentions or assignment-related notifications.

- Comment `⋯` may provide edit/delete for permitted own comments. Preserve thread integrity when a parent comment is removed rather than unpredictably collapsing replies.

## 24.6 Reminders

- Reminder is not a permanent list column. In Task detail near dates, show the current reminder summary or `+ Add reminder`.

- Support fixed or relative reminders according to Product rules; relative reminders follow Task-date changes. Done/Cancelled/Trash stop future attached reminders. No Snooze; Dismiss only.

## 24.7 Lifecycle

- Changing to Done removes the Task from the normal active list immediately and may show `Task completed · Undo`.

- Cancelled also leaves the active list and remains visually distinct when Show completed is enabled.

- Show completed reveals Done and Cancelled groups below active work.

- Done may reopen to In Progress. Cancelled is chosen explicitly through Status, not treated as completion.

- Delete lives in `⋯`, uses confirmation and moves the Task to Trash. **View ▾ → Recently deleted** opens the scoped recovery list specified in Section 20C. Restore returns valid relationships/status according to Product rules; it never restores revoked access.

## 24.8 Permissions, Empty/Responsive/State Behaviour

- Edit/Full Access: directly edit core fields and lifecycle actions permitted by Product rules.

- Assigned View: progress Status among Not Started/In Progress/Done, reopen to In Progress, comment, follow/unfollow and Request reassignment; cannot change core fields, reassign others, Cancel/Delete.

- Unassigned View: read-only.

- Restricted: all Task editing/creation/comments become read-only while permitted existing content remains viewable/searchable.

- Empty My Work → Tasks should explain that assigned/standalone Tasks will appear here and offer `+ New Task` where creation is allowed. Empty Project Tasks may offer `+ New Task` only with sufficient Project permission.

- Preserve Task/list context when closing detail where practical. Offline edits/conflicts follow Product local-first rules and must never silently overwrite/discard incompatible user input.

# 25. Schedule UX

Schedule is one destination with two in-page tabs in both personal and Project scopes: **Calendar** and **Reminders**. Calendar contains Events and Meetings only; Reminders is a separate list for relevant standalone and attached reminders. Tasks do not become Calendar entries in MVP, and reminder occurrences never occupy Calendar availability. This preserves the earlier Calendar interaction instead of introducing a second calendar or a new sidebar destination.

## 25.1 Scope & Views

- My Work → Schedule shows the current user's standalone scheduled items, invited Events/Meetings and applicable Organisation-wide Events. Project access alone does not populate the personal Schedule.

- Project Schedule opens the same Schedule strictly scoped to the current Project.

- When **Calendar** is active in Project Schedule, beneath the destination title show one restrained factual orientation line with no card/section heading (for example `Next: Client Review tomorrow 11:00 · 5 items this week`); its counts describe calendar Events/Meetings and do not silently blend reminder occurrences. The **Reminders** tab uses its own Overdue/Upcoming/Past presentation instead. This remains local orientation, not a Dashboard substitute.

- Across the top of Schedule, show **Calendar | Reminders** as two clear, accessible tabs; **Calendar** is default for first entry. Switching tabs changes only this destination's content, not its sidebar placement, Project access or shared data.

- **Calendar tab** retains Week as the default calendar view, with **Month · Week · Agenda**. Remember the last calendar view per scope where practical. Calendar toolbar: Today · previous/next period · current date/range · Month/Week/Agenda · Filter · `+ New`.

- Calendar filters remain Project (My Work only) · Participant · Type (All / Events / Meetings) · Show cancelled · Hide declined. There is no Calendar "Show Reminders" switch, separate Task overlay or dedicated local search field in MVP. Reminders has its own lightweight list options, not the Calendar's Month/Week/Agenda controls.

## 25.2 Calendar Blocks

Week/Month calendar blocks remain deliberately compact:

- Title always.

- Time where the view does not already make it obvious.

- Small quiet `Meeting` badge when the item is a Meeting.

- Conflict and recurring indicators when relevant.

Do not show Location, Project, Participants, Description, attachments, RSVP state or Cancelled treatment inside normal blocks. Cancelled items are hidden by default.

## 25.3 Creation & Popovers

- Schedule uses a traditional calendar-native popover, not a mandatory right-side editor.

- In the **Calendar tab**, `+ New` offers Event or Meeting. In the **Reminders tab**, use its own visible `+ New Reminder` action; do not force Reminders into the calendar Event/Meeting creation popover.

- Clicking/dragging an empty time slot opens a compact New popover, defaulting to Event, with an Event/Meeting type choice. Clicking a Month date prefills that date.

- Compact New popover exposes Title · When · Participants · Location; Participants/Location are optional. `More options` expands the same popover into the full creation editor; it does not navigate to another page.

- Clicking an existing Event/Meeting opens a compact information popover. Existing items use `Show more` / `Show less`, not `More options`.

- Existing compact popover always shows Title + When, then populated useful logistics such as Participants/Location/Project, plus a short Description preview / attachment count / Link only when present for Events. Do not force full content into the compact view.

- Expanded Event editor exposes Event fields including When/Repeat, Participants, Project, Location, Link, Description, Attachment and Reminder.

- Event `Attachment` always means a reference to a real file in customer-controlled storage. Do not present an `Upload to Creative Work OS` mental model. Adding a new file either selects an existing real file or saves/copies it into a user-chosen real storage location first.

- Expanded Meeting popover remains schedule/logistics-focused. It identifies the item as a Meeting and provides `Open in Meetings`; Agenda, Minutes, Related Tasks, Attachments/Related management are not edited from Schedule.

- On small screens, an expanded popover may become a near-full-screen sheet while remaining the same interaction, not a separate page.

## 25.4 When

- Default item is timed with Start + End; user may toggle All day. Support multi-day ranges.

- If Start changes, preserve duration unless End is explicitly changed. End may not precede Start.

- Timezone stays hidden by default and appears when relevant/explicitly requested.

- Repeat lives inside When: Never · Daily · Weekly · Monthly · Yearly · Custom.

- All-day/multi-day items occupy the all-day area in Week and span dates naturally in Month.

## 25.5 Participants, RSVP & Conflicts

- Participant picker searches Members · Teams · External Contacts. New participants default to Required; organizer may switch to Optional.

- RSVP states: No response · Accepted · Tentative · Declined. RSVP belongs to individuals, including people invited through Teams. Invited Organisation Members can Accept/Tentative/Decline directly from the Event/Meeting popover. Organizer is shown as Organizer rather than having a self-RSVP. A user can change only their own RSVP; organizers/editors cannot set another participant's RSVP.

- A Declined item may remain on that participant's personal Schedule but is visually quieter; `Hide declined` removes declined items from that personal view without changing the RSVP.

- Team membership changes dynamically affect future recurring occurrences; individual + Team overlap is deduplicated.

- Conflict warnings are person-specific, subtle and non-blocking. In Week view the current user's overlapping items naturally sit side-by-side; creation/editing may show `Conflict` beside affected participants and summarize multiple conflicts.

- Never imply External Contact availability if Creative Work OS does not actually know it.

## 25.6 Deliberate Invitations

- Save never sends invitations/updates.

- Participant rows may show recipient state such as Not sent · No response · Accepted · Tentative · Declined.

- Use one deliberate `Send…` action. It opens a short review of New invitations · Updates · Removed/cancellation recipients before final Send.

- The Event/Meeting may show a quiet organizer-only summary such as invitations/updates pending; do not create a heavy Draft/Published state system.

- Adding a participant does not give participant-derived access or place the item in that person's Schedule until Send occurs. Independent Project access may still let them see a Project item without making them an invited participant.

- After relevant logistics change, Save may accumulate pending communication; `Send…` communicates when the organizer chooses. Minor Description wording changes do not by themselves create a pending Send state.

- Do not notify the organizer for every ordinary Accept response. Tentative/Declined responses may receive stronger attention because they are more decision-relevant.

## 25.7 External Contacts

- External Contacts participate through product-managed standards-based calendar/email invitations and do not need Creative Work OS software/account or a connected personal Gmail/Outlook mailbox.

- Provider RSVP should sync back automatically when valid responses are received. Provide a secure no-sign-up browser RSVP fallback when needed.

- Sent updates/cancellations use the same standards-based calendar invitation path where supported.

- No in-product Forward invitation action. Forwarding an email does not make the forwarded person an official participant or grant access; the organizer adds them and deliberately Sends.

## 25.8 Attached Event / Meeting Reminders

- Attached reminders **do not appear as separate Calendar blocks**. In the expanded Event/Meeting popover show the configured reminder summary or `+ Add reminder`; optionally use a small bell indicator in the source detail. They also appear as the same underlying reminder entries in the relevant user's **Reminders tab**, never as duplicated scheduled Events/Meetings.

- Default is no reminder. Suggested choices: 10 minutes · 30 minutes · 1 hour · 1 day · Custom. Support multiple reminders and fixed or relative timing; the trigger time is computed from the current parent When where relative.

- Default recipient is Me. An authorised organizer/editor may deliberately select eligible Organisation Members/Teams; don't silently notify participants or grant source access. A personal reminder on a shared Event/Meeting remains private, including in Project Schedule.

- Relative reminders follow When changes; fixed reminders do not. Cancel/delete stops future attached reminders under existing rules. A Notification delivers each due occurrence; no Snooze; Dismiss acknowledges an occurrence and does not silently cancel a recurring series.

## 25.9 Project / Standalone / Organisation Context

- Event/Meeting supports zero or one Project only in MVP.

- Standalone: organizer + invited participants once invitations are sent.

- Project item: everyone with Project access can see it; invitation/RSVP remains separate from Project visibility. Invited participants without Project access can access the item but the Project relationship is omitted from their UI.

- Creating inside Project Schedule prefills/fixes the current Project for creation.

- Removing Project makes the item standalone and should confirm if Project-derived viewers will lose access.

- Owner/Admin may create Organisation-wide Events. These appear in everyone's My Work Schedule but Organisation visibility is not the same as participation.

## 25.10 Agenda View

- Agenda is a chronological schedule list, not a sortable table/database.

- Group by date; within date sort by start time. All-day items appear first.

- Row may show Time · Title · Project · Location · Participants summary where useful; Project is omitted in Project Schedule. Meeting is explicitly labeled; ordinary Events need no Event label.

- Recurring/conflict indicators remain compact. Click row → same compact popover.

## 25.11 Recurrence, Dragging & Lifecycle

- Recurring edits/cancel/delete prompt scope where relevant: This event/meeting · This and future · Entire series.

- Drag item to reschedule and drag duration edge to resize for users with permission; all-day items may move between dates. Mobile must not depend on drag.

- Event → `Convert to meeting` is available as a secondary action. Preserve logistics/attachments; if the Event has Description text, place it into the new Meeting Agenda so it is not lost. Show a brief `Converted to meeting · Undo`; after the undo window/Meeting content exists, no normal convert-back action.

- Cancelled items are hidden from normal Schedule by default; Show cancelled reveals them muted and labeled. Delete → Trash removes from normal Schedule/Search.

- Project archive preserves history, hides future Project items from the normal active Project Schedule and pauses relevant Project reminders without backlog on restore.

## 25.12 External Calendar Boundary

- MVP does not attempt a full two-way Google/Outlook calendar replacement/sync. Creative Work OS items remain authoritative while standards-based invitations support external participants.

- Future external-calendar awareness/overlays must avoid blindly importing every external event or creating duplicates.

## 25.13 Reminders Tab — Focused Time-Triggered Attention (MVP revision 4)

**Structure and entry**

- `Schedule → Calendar | Reminders` appears in both My Work and Project Schedule. Calendar is the first-entry default. **Reminders** displays a single chronological management list, *not* a second calendar, a Notification inbox or a Task database; it introduces no seventh My Work sidebar destination.
- Reminders tab heading and scope stay clear. Show **Overdue · Upcoming · Past** as compact states/views; group active entries by date where helpful. Overdue = scheduled trigger time has elapsed without dismissal for this user, regardless of whether notification delivery is verified; Upcoming = future active occurrences, nearest first; Past = dismissed/resolved occurrences or otherwise historical reminders where still legitimately retained. Delivery confirmation is shown only when verified. An empty tab explains that scheduled reminders will appear here and offers `+ New Reminder` where permitted. Retain sensible scroll/view state on return.
- In the personal view, list current-user reminders across authorised Projects, standalone contexts and deliberately addressed Organisation Member/Team reminders. In the Project view, include only reminders associated with the current Project and applicable to the current user. **Never show a colleague's private reminder simply because its parent Task/Meeting/Project is shared.** Project association controls relevant filtering, *not* general visibility or access grants.

**List items and opening**

- Each row has a concise description or permitted source title, scheduled trigger date/time, an unobtrusive type/source link (Standalone · Task · Event · Meeting · Project), repeat marker where applicable, and a small overflow menu for legitimate actions. Show creator/recipient context only where necessary to avoid confusing a shared addressed reminder with one's own.
- Selecting a reminder opens a compact detail/editor showing its schedule and safe source link; selecting `Open source` navigates to the original permitted Task, Event, Meeting or Project. Never navigate to an inaccessible source or reveal a file name, title, snippet, thumbnail or person the current user lacks rights to see. A neutral redacted reminder may be displayed when the recipient legitimately received it but cannot access its parent; such a reminder cannot be used as an access route.
- View/edit/reschedule/dismiss/remove actions obey creator/recipient ownership and parent permissions. A recipient may dismiss *their own fired occurrence*, not modify the creator's series or other recipients' schedules unless they have separate authority. If parent is cancelled/trashed or Project archived, apply the established pause/stop policy and show an honest state rather than stale upcoming items.

**Creation and editing**

- `+ New Reminder` opens a small form/sheet: **Description · Date · Time** required; optional **Repeat**, **Recipients** (Me default), and optional one **Project association** when context supports it. No Event duration, RSVP, Location or Task Status/assignee fields. Project Schedule prefills the current Project without making the reminder Organisation-wide or broadly Project-visible. Accept clear time presets; a `Custom` choice exposes date/time selection. Ambiguous phrases or missing times require explicit user resolution before scheduling.
- For existing Tasks, Events, Meetings and Projects, **Remind Me / Add reminder** acts on the existing source and schedules its reminder with the relevant relative/fixed-date rules. Its entry also appears in Reminders for each authorised recipient. Never silently create an independent duplicate from an attached reminder.
- An uncomplicated reminder may be created via the unified Ask / Search by parsing a clear reminder request into an editable confirmation, then using the normal Reminder creation path on explicit approval. This is a narrowly defined MVP helper, not an autonomous action agent; no guessed recipients/date/time and no write without confirmation.
- Editing own standalone reminders supports change of description, timing, recurrence and permitted recipients; for attached reminders, edits/links refer to the original parent/reminder identity. Removing a reminder never deletes the parent Task/Event/Meeting/Project. Recurrence changes affecting multiple occurrences should explicitly indicate whether they apply to one occurrence or future/series as relevant.

**Notifications, privacy and states**

- Delivery occurs through the existing Notification Centre. Marking a notification as read does not dismiss, delete or reschedule the reminder itself. Dismiss acknowledges an occurrence; recurring future instances continue unless the authorised creator cancels/edits the series. The normal bell All/Unread filters stay as Notification filters rather than managing forthcoming reminders.
- Offline: show **Saved locally** versus **Syncing / Couldn't sync** contextually when relevant, without a permanent sync toolbar. A reminder created/edited offline cannot promise delivery to other recipients until the authoritative write succeeds; failed/stale-right writes remain recoverable and are not silently replayed. Restricted mode presents permitted reminder history read-only and blocks new normal writes.
- Team overlap, recurrence and reconnect must not generate multiple effective notifications to the same recipient for one occurrence. For future occurrences addressed to an Organisation Team, use current eligible membership and remove departed Team recipients unless another valid path remains. Confirm access/eligibility at delivery and opening. Permission/access changes invalidate stale names and previews in the list. Keyboard, touch and assistive technologies can use all tab, row and action controls without drag gestures.

**Scheduling timezone, DST and delayed delivery**

- In the Reminder editor show the scheduled time in its selected local time zone (default the creator's current zone) and make the zone inspectable/changeable through a restrained When detail when needed. For recipients elsewhere, show their local equivalent without changing the underlying instant. Keep recurring reminders anchored to the selected zone's wall-clock time; a one-off fixed reminder is a single instant. A Task or Project date without a time needs an explicit reminder clock time, not a hidden assumed 9 AM.
- When a selected/repeated local clock time is nonexistent or ambiguous at a daylight-saving transition, give a deterministic resolved/valid-time preview where relevant, or request the user's choice rather than scheduling an unannounced duplicate. The exact time-zone rules and retry/delivery guarantees belong to technical design, but **what the user sees must match the authoritative scheduled occurrence**.
- Delayed/missed delivery shows **Scheduled for [time]** and, where verified, **Delivered late [time]**; do not claim success or an on-time alert when the service cannot verify delivery. Group repeated missed occurrences where appropriate to avoid one notification per missed recurrence after reconnect; retain recoverable overdue context. Project archive deliberately pauses reminders without a backlog on restore.

# 26. Meetings UX

Meetings is the full working surface for Meeting content. Schedule remains the quick calendar/logistics surface for the same underlying Meeting.

## 26.1 Meetings List

- My Work → Meetings shows Meetings where the current user is Organizer or an invited participant individually or through a Team, across Upcoming and Past. Project access alone does not put every Project Meeting in My Work; a Project-visible nonparticipant Meeting remains available through Project Meetings instead. If participation later ends, the Meeting may leave My Work while remaining visible through Project access.

- At the top of Project Meetings, beneath the destination title, show one restrained factual orientation line with no card/section heading (for example `2 upcoming · Next: Client Review tomorrow 11:00`). It is local orientation for Project Meetings, not a Dashboard substitute.

- Default structure: Upcoming first, Past below.

- Upcoming sort is fixed nearest-first. Past sort is fixed most-recent-first. No Sort control in MVP.

- Each row shows only Title · When · Project · Participants summary, plus a subtle recurring indicator where relevant.

- Do not show Notes/Minutes preview, attachment count or Related Tasks count in the list.

- Controls: Filter · `+ New Meeting`. Filters: Project · Participant · Upcoming/Past · Show cancelled. No separate local search field.

- Cancelled Meetings are hidden by default.

## 26.2 Opening & Creation

- Clicking a Meeting in Meetings opens the full Meeting workspace in the main content area, not a popover/right-side preview. Personal/Project navigation context remains active according to origin.

- `← Back to Meetings` restores the prior list/scroll context where practical. Deep links may open the Meeting directly.

- `+ New Meeting` opens the full Meeting workspace in create mode. Title and When are required; Project, Participants, Location and Link are optional; Repeat lives inside When. In Project Meetings, the current Project is prefilled/fixed for creation; in My Work, Project is optional.

- Every Meeting has When and therefore automatically appears in Schedule. Saving never sends invitations; use the deliberate `Send…` flow.

## 26.3 Meeting Workspace Structure

Header/context: Title · When · Project · Participants, with compact Location/Link beneath. Keep the top visually lighter than the working content.

Primary content tabs:

Agenda · Minutes · Related Tasks

- Before the Meeting starts, default to Agenda. At/after start time and for Past Meetings, default to Minutes. Related Tasks is never the automatic default. Direct/deep links to a tab honor that tab.

- Agenda and Minutes are flexible rich-text documents rather than rigid forms.

- Exact empty placeholders are:
  - Agenda: `Add topics, questions, or decisions to discuss…`
  - Minutes: `Record key discussion and decisions…`

- Do not automatically insert fixed Discussion/Decisions/Actions subsections or copy a previous Agenda. Users may add their own headings/structure.

- Agenda remains editable after the Meeting. Minutes becomes the natural default after start; do not lock Agenda or auto-copy it into Minutes.

## 26.4 Related Tasks

Related Tasks is a dedicated tab because live Tasks have a different lifecycle from historical Minutes.

- Primary actions: `+ Create Task` and secondary `Add existing Task`.

- `+ Create Task` is also available as a quiet action from both Agenda and Minutes. It opens the normal Task creation flow, prefilling the Meeting's Project where applicable and automatically relating the created Task back to the Meeting.

- The Task is a normal Task everywhere; there is no Meeting-only copy. It appears in Related Tasks and in the main Tasks system wherever normal scope rules place it.

- Related Tasks rows show Task · Assignee · Due · Status · Priority. Active Tasks first; Done/Cancelled may live under a collapsed Completed area.

- Do not show a permanent `Related Tasks (n)` count/link inside Minutes.

- Row overflow includes `Remove from Related Tasks`. This removes only the Meeting relationship; Task remains unchanged in Tasks. Show `Removed from Related Tasks · Undo`.

## 26.5 Attachments & Related

- Attachments and Related are Meeting-level supporting sections outside the Agenda/Minutes/Related Tasks tabs so they are available before, during and after the Meeting.

- `Add attachment` never uploads/hosts the authoritative file inside Creative Work OS. It either selects an existing real file or asks the user to choose/confirm a real customer-controlled storage destination before a new file is saved/copied and referenced.

- For a Project Meeting, any accessible customer-controlled storage location may be chosen as an attachment destination; a Work Space connection is never required. Standalone Meetings likewise use real selected storage and never hidden product-hosted storage.

- The Meeting stores the attachment relationship/metadata. Preview/index derivatives may be shown where permitted, but the UI must continue to make the real file the authoritative source.

- Meeting access does not silently grant storage permission. If the Meeting is visible but the file is not accessible to that viewer, show a restrained unavailable/inaccessible state rather than leaking file content.

- Related picker may reference accessible Work Space Files · Project Library items · Organisation Library items · Project Documents · Schedule Events.

- Do not include Tasks in generic Related (use Related Tasks), Projects (Meeting already has one optional Project), People/Contacts (use Participants), or other Meetings in MVP.

- Adding Related creates a reference, never a copy or permission change. If access later disappears, do not leak the unavailable item's details.

## 26.6 Header Actions

- Keep the workspace header lean: `Send…` only when unsent participant communication exists; `Open in Schedule`; `⋯` for secondary actions such as Cancel Meeting, Delete, Copy link.

- Agenda, Minutes, Attachments, Related and Related Tasks use autosave; no permanent Save button in the normal Meeting workspace.

## 26.7 Permissions & Mentions

- Project Edit/Full Access may edit Meeting content. Project View is read-only except the viewer's own RSVP when invited.

- Standalone Meeting is organizer-controlled by default; invited Organisation Members may read and RSVP but do not automatically become editors.

- `@mention` inside Agenda/Minutes is limited to Organisation Members who already have legitimate Meeting access. Mention sends attention/notification only; it does not invite, grant access or assign work.

- An invited Organisation Member without Project access may read the Meeting but cannot navigate into the Project; omit the inaccessible Project relationship and any inaccessible Related/Task material.

- External Contacts may RSVP through the scheduling invitation but do not enter the Meeting workspace in MVP.

## 26.8 Recurrence & Lifecycle

- Every recurring occurrence is presented as an individual Meeting with its own Agenda, Minutes, Related Tasks, Attachments and Related/history. Recurrence linkage remains behind the scenes for This meeting · This and future meetings · Entire series operations.

- No Meeting Status/Complete/Closed field. Upcoming/Past comes from When.

- Cancel Meeting preserves history and stops future attached reminders; cancelled Meetings are hidden by default with Show cancelled available.

- Delete Meeting → Trash; remove from normal Meetings/Schedule/Search. Related Tasks are never auto-completed/cancelled/deleted because of Meeting lifecycle.

- No Comments surface for Meetings; Agenda/Minutes + mentions handle internal record/attention, and Related Tasks handle tracked work.

## 26.9 Responsive / Restricted / Offline

- Desktop uses the full main workspace for Meeting content; do not compress Agenda/Minutes into the Schedule popover model.

- Mobile/narrow layouts stack header/context and tabs/content naturally while keeping the same information architecture.

- Restricted mode renders permitted Meeting content read-only and suppresses write/Send actions that cannot succeed.

- Offline Agenda/Minutes edits follow the local-first conflict rules; incompatible same-field/document changes must not silently discard input.

# 27. Conditional Sidebar Pin UX

The conditional **Pin** section replaces both the standalone Pinned destination and any permanent Quick Access container with a lightweight section directly inside the persistent personal-work sidebar for durable workspace objects.

## 27.1 Allowed Objects

MVP pinnable objects:

Project · Work Space File · Work Space Folder · Project Library item · Organisation Library item · Project Document

Do not pin Tasks, Notes, Meetings, Schedule Events, Reminders, Members, Teams, Contacts or Boards in MVP.

## 27.2 Conditional Visibility & Sidebar Presentation

- Integrated into the persistent personal sidebar below **My Projects · Boards · Tasks · Schedule · Meetings** across all non-Home workspaces (never on the resting Home screen).
- **Mandatory conditional visibility**: When the user has zero pinned items, do NOT render a Pin heading, divider, empty-state message, placeholder, Add Pin button, collapse control, empty container or reserved vertical space—the sidebar ends normally after Meetings.
- When the first item is pinned, immediately render the divider and collapsible section titled exactly **Pin** (never "Quick Access", "Pinned", "Favourites" or "Bookmarks"). When the final item is unpinned or removed, immediately remove the entire Pin section.
- One flat personal list, not grouped by type/Project. Never display sample, suggested or automatically generated pins.
- Each row is a compact single-line entry showing **appropriate object icon + original object name** (ellipsis truncation with full-name tooltip), plus a quiet hover/focus contextual action affordance (`⋯` / right-click).
- No context/subtitle line, description, status, modified date, metadata columns, preview thumbnails, counts, cards or large tiles.
- Newly pinned items go to the top. Users may drag-and-drop or use an accessible keyboard alternative to reorder directly within Pin; personal order persists across navigation, reload and restart.
- No Sort, Filter, folders/groups or duplicate pins in MVP.

## 27.3 Pin / Unpin Behaviour & Direct Opening

- On a pinnable object's secondary menu use `Pin`; once pinned use `Unpin`. Pinning updates the sidebar immediately without refresh, restart, confirmation dialog, or destination picker.
- Inside the sidebar Pin section, right-click or overflow menu includes `Unpin` and `Copy Link` (where eligible). Never expose destructive source operations inside Pin.
- Clicking a pinned row opens the original destination directly: Projects open in Work Space, Folders open in their exact Work Space / Project Documents / Library context, and Files execute the authorised file-opening pathway (native on desktop, supported provider or honest limitation on web/mobile).
- Pinning never changes object permissions or location; opening revalidates current authority.
- Rename/move of the underlying object updates the pin automatically when the object remains confidently identifiable. For connected Work Space files/folders, never retarget a pin to a guessed storage object.
- Access loss removes the pin immediately. Trash/delete removes the pin permanently. Restoring the object does not restore the previous pin; the user may pin it again manually. If removal leaves zero pins, hide the entire Pin section immediately.
- The same underlying object may appear only once in the user's Pin list.

## 27.4 Restricted & Responsive

- Restricted mode preserves opening of permitted existing pins but disables Pin, Unpin and reordering writes when normal editing is unavailable.
- On mobile and smaller screens, the conditional Pin section appears inside the existing sidebar drawer with the exact same zero-pin hiding rule rather than as a separate mobile Pin page.

# 28. Locked My Work Core UX Summary

- Tasks: list-first, Status-grouped operational workspace with an editable Task detail panel; one Task system across My Work and Project scopes.

- Schedule: one destination with **Calendar / Reminders** tabs. Calendar stays Month/Week/Agenda for Events + Meetings (Week default), compact popovers, deliberate `Send…`, external invitations and zero-or-one Project context; Reminders is a distinct overdue/upcoming/past list for relevant standalone and attached reminders without calendar duplication. Reminder time zones and delayed delivery follow Section 25.13.

- Meetings: Upcoming/Past list leading to a full Meeting workspace with Agenda · Minutes · Related Tasks plus Meeting-level Attachments and Related.

- Pin: conditional collapsible personal flat icon+name shortcut section titled **Pin** integrated directly in the persistent sidebar only when at least one durable workspace object is pinned (no standalone Pinned page, no empty state).

- Boards: private, named personal reference-only Boards for any authorised record except another Board. Two layouts Stacked/Grid; optional sections, unsectioned cards, no standalone content creation, no source-record copying or Project-level Boards. See Section 20A.

- Tasks do not appear as Calendar entries in MVP; attached Task reminders can appear in Schedule → Reminders. Meeting and Schedule → Calendar are two views of the same underlying Meeting, not duplicate linked records.

- Work Space storage + interaction baseline is locked. The revised Project shell and Project Dashboard are also locked: Overview is About + Project Notes + Project Documents; Project Tasks/Schedule/Meetings/Library are normal destinations; Team/Contacts sit under More; the previous Quick Links and single-scroll Project-canvas options are superseded. Overview/Notes/Documents and Library/Project Library were previously reviewed; **People, Teams, Project Team/Access and Home/Project Contacts UX are now locked in Sections 35–38**. The accepted core UX is completed in Sections 41–43; remaining technical implementation details belong to the future Technical / Build Specification.

# 29. Global File-Backed Content UX Foundation

This section applies everywhere Creative Work OS surfaces a real file: Work Space, Project Documents, Organisation/Project Library, Schedule/Meeting attachments and future file-backed features.

## 29.1 Core rule

> **Creative Work OS stores the work's context; customer-controlled storage stores the file.**

- Never present a real-file action as though the authoritative file is being uploaded into hidden Creative Work OS storage.

- A file-backed object is a Creative Work OS record/reference around one real file in customer-controlled storage. Native Creative Work OS content such as Project Notes, Meeting Agenda/Minutes, Tasks, Schedule data, comments and metadata remains normal Creative Work OS data and does not need a physical file.

- Permitted thumbnails, previews, extracted/indexed text and local caches are derivatives only. They must not become a user-visible parallel source-file repository.

- Record access and physical-file access are separate. If a user can see the record but cannot access the underlying storage file, show an honest unavailable/inaccessible source state; never imply that Creative Work OS can bypass storage security.

- Do not represent a restricted Creative Work OS record as proof that the physical source file is protected. The real storage/provider permission remains the source of truth for physical-file write protection.

## 29.2 Project Documents and Libraries

- **Project Documents** stays a simple independent real-file/folder browser without description, formal-register columns or virtual folders. **Work Space** is the richer production-file browser. Both use actual connected storage, may include multiple real roots and individual files, and never cross-list sources automatically.
- **Organisation Library and Project Library** now use the **same actual physical-folder and file-inclusion engine**. They do not have native web-link resources, virtual record folders, collections or custom folder descriptions. `+ Add → Add Files / Add Folder` includes existing physical sources where they live; `+ New Folder` creates actual storage. Real hierarchy is always visible. File-only descriptions are Creative Work OS metadata, independent within each context; folder titles are actual folder names.
- The Organisation Library is a reusable **studio master** source. For ordinary Members, opening the source requests read-only access; provider read-only configuration is authoritative. **Copy to… Project Library** and **Copy to… Work Space** create real independent project-owned files in explicit physical destinations, with no modification to the source. Project Edit or Full Access, source read permission and destination write permission are required. No forced intermediate Project Library copy before Work Space.
- No direct Project Library → Organisation Library or Project Library → other Project Library transfer workflow in MVP; Copy to…, Move to…, Paste and drag destination choices honour the same restriction. Admin/Owner can separately add approved storage material to the shared Library under its normal management and provider rules. A user with Project Edit cannot edit Organisation Library masters just by having Project access. A Project Library `Add Files`/`Add Folder` attempt that would include a verified studio Library master by reference must instead guide the user to make an independent **physical Project copy**; an indistinguishable filename is not sufficient proof of master identity.
- Confident provider identity preserves file associations across rename/move. Unknown identity shows unavailable/recovery; filename-only matches never retarget records or descriptions. `Needs Attention (n)` and recovery are detailed in Section 34.

## 29.3 Attachment interaction

- **Project Notes → + Add Attachment** offers two clear choices: **Link Existing File** (reference an accessible customer-controlled file where it already exists, no copy) and **Upload New File** (select a new/local file and save a copy to explicit customer-controlled storage before linking). The Project may remember a default Notes attachment storage destination as a convenience; users can choose another destination per upload. Multiple providers/folders may be represented in one Note. A multi-file upload uses its selected destination. No location is silently created or mandatory.

- The Note must have a valid Title before an upload creates a permanent file/association, preventing orphaned source files. The attachment area is below Note content in the main full editor and supports multiple files. Remove attachment removes only its relationship, **not** the source file. Note attachments never automatically join Work Space or Project Documents.

- Meeting/Event attachments follow the established existing-file or confirmed-real-storage-upload rule without mandatory Work Space storage. Standalone Meetings receive no special hosted attachment storage.

- Attaching does not grant physical-file permissions. Warn when a location may not be readable by intended Project participants, and show an honest unavailable/no-access state without leaking content. Files users manually save from correspondence can be linked or included through ordinary existing customer-controlled storage workflows; there is no special Email-attachment promotion flow in MVP.

## 29.4 Access and source protection

- Keep the established access model visible and conceptually separate: Organisation roles are Member · Admin · Owner; Project access is View · Edit · Full Access; underlying storage/provider permission separately controls the physical file.

- Do not invent a second Creative Work OS file-protection or ACL UI. Creative Work OS controls record/workflow actions; the storage provider controls whether the physical file can actually be read or written.

- Organisation Library should normally be connected to a dedicated customer-controlled source location configured so normal Members are read-only and authorised Admin/Owner or corresponding storage administrators have write access. Creative Work OS may help verify that setup where the provider supports it.

- If Organisation Library storage permissions become unexpectedly broad, surface an actionable warning to Admin/Owner in the relevant management/settings context. Do not place permanent `Protected`, `Protection not verified`, lock badges or ACL diagnostics throughout normal Member browsing.

- Project Library and Project Documents follow the same dual-authority principle: Project access controls inclusion/workflows and storage permission controls the referenced real file. Full Access never bypasses provider file permission; Documents do not have a separate formal-record-protection layer.

- If the record is visible but the physical file cannot be accessed, ordinary users see a simple source state such as **File unavailable** / **No access to file** rather than implementation/security diagnostics they cannot act on.

- Where version history, recycle bin or recovery is available from the storage provider, rely on that provider capability rather than recreating hidden Creative Work OS source-file version/protection storage.

# 30. Work Space UX Architecture Foundation

This section locks the Work Space mental model and storage boundary before detailed interaction design continues.

## 30.1 Core mental model

> **Storage tells you where the file is. Creative Work OS tells you what the file means in the work.**

- Work Space is the Creative Work OS interface to the Project's real working storage, not another place where files live.

- The folder structure shown in Work Space comes from real connected customer-controlled storage. Do not introduce Creative Work OS Categories, virtual folders, or any parallel hierarchy that could be mistaken for storage.

- If a folder is shown as part of the Work Space hierarchy, it represents a real storage folder/location.

- Structural actions performed in Work Space operate on that real storage when permitted; there is no Creative Work OS-only structural version of the file/folder tree.

- Creative Work OS may add metadata, relationships, search, AI context, filters and future Saved Views/Collections, but those constructs must never become alternate file locations.

## 30.2 New Project / empty Work Space source setup

- Project creation may require only Project Name. No file/folder connection is mandatory during Project creation; the normal Project landing remains Work Space.

- Work Space can include multiple **real folder roots from independent providers/locations** plus individually added files. When empty, offer permission-aware **Add Files** and **Add Folder**, plus **New Folder** to create a real folder at a confirmed user-chosen provider/path; a quiet **Do this later** remains available. There is no fixed single Project Folder or forced shared root.

- A compact **+ Add** menu contains **Add Files** and **Add Folder**. Add Files references selected existing real files without copying/moving; Add Folder includes that real root and recursively discovers actual nested files. Additional roots/files may be added later independently, with normal `⋯ → Manage Sources` to inspect and disconnect/reconnect shared connections.

- Individually added files with no included connected parent are shown as top-level files with the Work Space columns; they never receive fabricated folder parents. Overlapping connections and files already inside connected roots must be deduplicated in display, without losing independent source connections.

- **Hide from Work Space** and **Show in Work Space** are reversible presentation/indexing/AI-context controls and do not touch storage. Safe reversible hiding of obvious temp/system/cache items remains possible. Future folder templates must create real folders at a confirmed physical destination.

## 30.3 File discovery and native-file creation

- Connected folders discover and index their actual files/subfolders automatically, including nested storage content, where the provider permits. External creates, moves, renames and deletes flow back when reliable identities/observation support it.

- **Add Files** is a valid independent source-inclusion action even if no parent folder is connected. Files may reside in external customer-controlled storage and remain there unchanged. Connecting a parent later reconciles any duplicate visible entry, preserving its metadata/identity.

- CAD/BIM/design files are still created/saved in their native applications. No generic Create New File command for those formats.

## 30.4 Work Space presentation and folder hierarchy

- Do **not** add a permanent Work Space storage-tree pane beside file content. All connected **real storage roots** and nested hierarchies unfold in the main Work Space as vertically stacked collapsible folder/subfolder sections, with individually included files outside roots shown directly at top level. Never create a virtual parent folder.

- Folders never appear as file-list rows. A folder heading is the structural boundary for the direct files and immediate subfolders inside that real folder.

- Folder/subfolder headings indent according to hierarchy depth. The repeated file-column headers and all file rows remain aligned to one common left/grid position regardless of folder depth. Do not indent file rows beneath deeper subfolders.

- Expanding a folder reveals its direct files and immediate subfolders. Collapsing it hides all descendants from the current view. Preserve ordinary expand/collapse state per user where practical.

- Every expanded folder/subfolder repeats its own compact column header immediately above its direct files. Do not replace these repeated headers with one global sticky file header.

- Empty real folders remain visible. A folder with subfolders but no direct files still shows its subfolders; an empty leaf folder shows a quiet **Empty folder** state.

- Show folder counts by default. A count always means direct files plus immediate subfolders, never a recursive total. Example: `03 Design Development · 6 files · 3 subfolders`. The main Work Space overflow may provide a personal **Show folder counts** toggle; hiding counts never changes shared Project data.

- Work Space is **list-only** in the current baseline. Do not expose a Grid/Thumbnail view toggle. Visual browsing remains more appropriate to Project Library; file preview may be provided separately where useful.

- Folder/subfolder ordering follows the real storage hierarchy and normal Name A–Z ordering. Do not invent a Creative Work OS-only manual folder order.

- Keep folder headings structural and quiet: folder name, optional direct counts, expand/collapse affordance and `⋯`. Do not add Description, Stage, Progress or Reference No. fields to folders.

- If hidden items are temporarily shown, keep them in their actual storage position and visually mute/label them **Hidden from Work Space**. Do not move them into a separate hidden-items container.

## 30.5 File tables and inline metadata

Every expanded folder uses the same visible columns in this default order:

**Name · Description · Stage · Progress · Reference No. · Application**

- Name remains fixed first. Description, Stage, Progress, Reference No. and Application remain visible in the baseline; there is no separate Display/column-visibility menu.

- The non-Name columns may be reordered and resized directly. Persist the user's preferred order/widths personally so one user does not change another user's view.

- Keep file rows single-line by default. Description truncates when needed rather than forcing variable multi-line row heights.

- Project Edit/Full Access users may edit **Description, Stage, Progress and Reference No. inline**. Project View is read-only. Application is detected/inferred where possible and is not normally an inline free-form field.

- Display Stage and Progress as restrained labelled pills in resting state; clicking opens the appropriate dropdown for permitted editors. Use calm colour only as a secondary cue. Text always carries the meaning.

- Stage is studio-defined and may be empty. Progress values are exactly **Not Started · In Progress · Nearly Complete · Complete**, and Progress may also be unset. In Dashboard/summary contexts, missing Stage or Progress is shown as **Not set**; never silently treat missing Progress as Not Started. Never show percentage progress for Work Space files.

## 30.6 Work Space toolbar, sorting, filtering and folder creation

Keep the Work Space toolbar restrained: **+ Add · + New Folder · View ▾ · ⋯**. `View ▾` contains the existing **Sort** and **Filter** options; this is grouping of controls, not new metadata or a new column-visibility system.

- **+ Add** offers **Add Files** and **Add Folder**. The main `⋯` includes quiet **Manage Sources** for reviewing/reconnecting/disconnecting the current section's real file/folder connections; personal **Show folder counts** may also live there. No blanket Display/column-visibility menu for Work Space's baseline columns.

- **+ New Folder** creates an actual storage folder. If multiple roots exist or no parent is determined, require explicit provider/path selection; do not silently use a default root. When the new folder sits outside current connections, deliberately include it as a Work Space root. Folder heading `⋯ → New Folder` creates a real child of that existing folder, requiring no second parent selection.

- No generic **New File**. Native files are created in their source applications and discovered automatically or added deliberately.

- A single file-sort choice applies consistently within all expanded real folders. Default **Name A–Z**; criteria **Name · Stage · Progress · Application**. This does not reorder folders or storage. Filter options **Stage · Progress · Application** affect visibility only, not physical hierarchy.

## 30.7 File selection, Details and secondary actions

- Single-click a Work Space file row to select. Double-click row/name, or press Enter on a focused file, to **Open File**. Inline metadata cell editing must not accidentally open the file.

- File row `⋯` offers permission/storage-aware secondary actions, including **Open File · Details · Rename · Move to… · Copy to… · Hide from Work Space / Remove from Work Space (as appropriate) · Pin/Unpin · Show in Folder / Open in storage · Delete from Storage…**. **Details**, not File Details/Properties, is the consistent short label in Work Space and Project Documents.

- **Details** opens an on-demand compact popover, never a permanent side panel. Work Space baseline: **Name · Description · Stage · Progress · Reference No. · Application · Storage location · Last modified · Open File**. Keep Show in Folder/Open in storage secondary to file overflow rather than prominent popover action. Do not add gratuitous file-manager fields to Work Space solely because providers expose them.

## 30.8 Real-storage operations and clarity

- Project **Edit and Full Access** users can add/remove file references, add, disconnect and reconnect folders, hide/show sources, create real folders, rename/move/copy files/folders, and edit allowed Work Space metadata, all subject to provider permissions for physical changes. Project View can only read accessible resources.

- Source-management controls are **+ Add**, **Manage Sources** and folder/file `⋯` actions. Disconnecting a **shared folder** requires confirmation explicitly explaining that shared Project visibility/Search/AI context changes but physical files remain untouched; preserve source identities and metadata for reliable reconnection. Permanent discard of preserved metadata is Full Access-only. Individually added file removal is non-destructive. Hidden items can be revealed and restored.

- **Delete from Storage…** requires Project **Full Access**, actual provider delete permission, and explicit confirmation for **all physical files, including one-off added external files**, and folders. Explain deletion of folder descendants and cross-section/reference consequences where known; provider Trash/recycle is preferred. Removing, Hiding and Disconnecting never delete the real source.

- When moving/copying across providers, disclose the physical transfer, pick real destinations and handle interrupted/partial operations safely; never imply a cheap metadata-only move. Same-provider structural operations always reflect in the real storage. Source availability/permission changes must invalidate cached access to unavailable files.

- Confident file identity follows provider moves/renames; uncertain identity triggers **Locate File**, not a filename-based best guess. Distinguish unavailable vs disconnected; partial outages do not block unrelated sources. Record who/when for trust-sensitive source disconnection and destructive changes.

## 30.9 Pinned consequence

Work Space Files (including individually added ones) and real Work Space Folders (including any connected root or nested real folder) may be pinned under the existing Pinned rules. Pinning is personal quick access; it does not create a storage folder or change a source connection, permissions or file identity. Disconnecting/unavailability leaves pins unavailable rather than silently retargeting them.

## 30.10 Project-shell integration

- The Project architecture question is resolved by Section 21. Work Space is a normal Project working destination and remains the default normal Project landing destination; it is not embedded into a single-scroll Project canvas.

- The Project Dashboard may drill into Work Space with temporary Stage/Progress filters. Those Dashboard contexts never alter the user's saved Work Space layout/preferences and must restore the normal Work Space state when cleared/closed.

- Do not reintroduce the old primary-tab + Project Quick Links shell or the abandoned single-scroll Project-canvas concept as parallel navigation modes.

# 31. Project Notes UX (within Overview)

## 31.1 Full Notes list and Categories

```text
Project Notes                           + New Note
Categories ▾                          View ▾        ⋯

Name                      Category        Last edited
Site Observations         Site            26 Oct 2026
Facade Design Ideas       Design          24 Oct 2026
Client Preferences                        12 Oct 2026
```

- **All Notes** is the default when entering the full Notes view, sorted by **Last edited newest first**; the user may filter through the single **Categories** menu to Uncategorised or a named Category. Category collection is Project-specific, flat and optional (one Category or none per Note), unrelated to Project Documents.

- Categories menu: All Notes, Uncategorised, existing Categories (each with `⋯ → Rename/Delete`), and **+ New Category**. Create from the menu even before Notes exist or via the Note's own Category selector. Creating from the Notes list does not force a filter change. Deleting a Category confirms impacts, preserves Notes and returns the list to All Notes if its active Category is deleted.

- Default columns: **Name · Category · Last edited**. Name cannot be hidden. Category and Last edited can each be hidden through **View ▾ → Show details**, persisted personally and applied to both full list and relevant preview; the Overview preview itself omits Category. Blank Category cells stay blank. Last edited dates are subdued and absolute where space allows.

- **View ▾ → Sort:** Last edited newest first (default), Name A–Z, Category A–Z. Within each alphabetic Category, most recently edited Notes first; uncategorised Notes at the bottom. Hiding a column does not remove its sorting/filtering capability.

## 31.2 New Note and full editor

- **+ New Note** opens the full main Note editor immediately; no small creation dialog or side panel. A new Title field shows placeholder **Untitled Note** (not actual saved text). Only a nonblank Title creates a shared Note; duplicate valid Titles are allowed. Category, Content and Attachments are all optional.

- In a Category-filtered list, the new Note's Category is preselected; preselection alone creates no Note. Clicking Category in an existing Note opens the same Project Categories collection with a + New Category option. Category: None is the unassigned state.

- The editor has Title, Category, rich-text Content and a separate **Attachments** section underneath. Content supports basic headings, emphasis, lists and links. Autosave Title/Content/Category after valid Title entry, with saved locally / syncing / sync failure made understandable. **Back to Notes** restores the originating Overview/list, selected filter, sorting and scroll position where practical.

- If the editor is untouched and exited, do not create an empty Note. If Content was entered without a Title, preserve a local draft and on leaving prompt **Add a title to save this Note** with Add title / Discard draft; recover drafts after interruption where technically feasible. A new file must not be uploaded/committed as an attachment until the Title is valid. If an existing Note's Title is cleared, preserve its last valid saved Title and prevent invalid sync rather than deleting the record.

- Note `⋯ → Delete Note` requires confirmation and follows Notes Trash recovery; source attachments are never physically deleted by deleting the Note. Project View reads; Edit/Full may edit, create and delete Notes.

## 31.3 Attachment chooser and storage

```text
Attachments
  Site Sketch.jpg                      ⋯
  Survey.pdf                           ⋯
+ Add Attachment ▾
  Link Existing File
  Upload New File
```

- **Link Existing File** links an accessible file from any supported customer-controlled location, no relocation/copy. **Upload New File** copies selected local/new file(s) to an explicitly selected actual storage destination before linking; offer remembered optional Project Notes attachment destination, always overridable. One multi-file upload goes to its chosen destination; subsequent uploads may go elsewhere. Do not automatically create storage roots or add attachments to Work Space or Project Documents.

- Removing attachment deletes the Note-file relationship only. If a linked source is inaccessible, preserve the reference and show restricted/unavailable state. Preview/search/AI never bypass provider permissions. Encourage a destination accessible to intended Project users without silently changing permissions. If upload destination fails, keep Note intact and allow reselection without orphaning binaries or falsely claiming success.

## 31.4 Notes edge cases and Overview relationship

- Five-note Overview preview ordered by Last edited regardless of Category, with Name and personally hideable Last edited only. Clicking Note opens full editor; Back preserves origin. Offline/concurrent edits preserve all conflicting work for recovery, never silently choose a winner. Category deletion preserves Notes, Note deletion preserves real attachments; permission changes mid-edit halt shared writes and preserve local unsynced work safely.

# 32. Project Documents UX (within Overview)

## 32.1 Main real-file browser

```text
Project Documents
+ Add ▾          + New Folder           Sort ▾     ⋯
  Add Files
  Add Folder

▾ Contracts
    Client Agreement.pdf                             ⋯
    Consultant Agreement.pdf                         ⋯
▾ Approvals
    Building Permit.pdf                              ⋯
  Project Brief.pdf                                  ⋯
```

- **No Name column/header, Description, Categories, Reference Number, Document Type, Filter or virtual folders.** Display actual filenames and real storage folders only. Folder headings expand/collapse to show their nested actual hierarchy, unlimited supported depth; filenames open real files through available application/preview. File `⋯ → Details` shows automatically available relevant information (for example name, location, file type/size/modified time), not user-maintained metadata.

- **+ Add → Add Files** brings in existing accessible individual real files from different storage locations without moving them. **Add Folder** connects one of multiple independent real roots and auto-discovers nested files/subfolders. Overlapping sources and files already included via a connected parent appear only once per section; an independently connected child remains visible if a parent is disconnected. Each connected root remains its actual real folder, never a virtual grouping. Individually added files with no connected parent appear directly at top level.

- **+ New Folder** creates a real folder: inside a chosen folder, make a physical child; from the top toolbar when multiple/no sources, require explicit provider/path choice and include a newly created standalone folder as a visible source. Do not impose a common Documents root or require connecting Work Space. Folder count display may reuse Work Space's direct-files-and-immediate-subfolders convention if shown, but no counts are necessary for the simple baseline.

- **Sort** offers Name A–Z (default), Name Z–A and Last modified (newest first), applying within real folders; never changes folder hierarchy or physical file order. No Filter in MVP. Search accessible filenames and supported file contents. Empty state offers Add Files / Add Folder and optional New Folder, no compulsory setup. Huge hierarchies may load progressively without creating artificial parent folders.

## 32.2 File actions and sources

- File `⋯` offers Open File, **Details**, Rename, Move to…, Copy to…, section-appropriate Remove/Hide, and Delete from Storage where permitted. A file displayed in both Work Space and Documents is one physical source but remains intentionally present in each independently; physical edits affect both, not metadata/inclusion.

- Project Edit/Full may Add Files, Add Folder, Manage Sources, Disconnect shared roots with confirmation, Remove individually added references, Hide/Show discovered items and perform provider-permitted real structural operations. Full Access + provider delete permission + explicit confirmation is required for physical deletion, **even for separately added external files**; communicate cross-section effects and prefer Trash. Disconnecting/removing/hiding never deletes originals.

- `⋯ → Manage Sources` offers clear per-source connection status, reconnection and disconnection. Disconnection suppresses only the disconnected source's section presence and Search/AI exposure, retaining metadata/identity for verified reconnection. Unavailable sources retain connection and may recover automatically. Overlapping independent sources remain visible through the surviving connection. Do not leak provider-inaccessible contents.

## 32.3 Overview preview and edge states

- Project Overview → Documents shows **up to five top-level entries, folders alphabetically first, then individual/root files alphabetically**; no expandable structure in Overview, no latest-file feed, and no dependency on full-browser Sort. Selecting a folder enters its focused actual location in full Documents; double-clicking a file on desktop opens it (single tap on touch). View all opens complete Documents within Overview.

- If no folder is connected, individually added files still display; physical files need not be inside a folder. Duplicate names must be distinguishable via source detail. Connections from multiple providers may coexist independently of Work Space. Offline, disconnected, hidden and unavailable states must not be conflated; other reachable sources remain usable. Changes to permissions must immediately restrict file previews, Search and AI.

# 33. Cross-section Source, Permissions and Recovery UX Audit

- **Common `View ▾` UX (29 October 2026):** Where a screen combines multiple view settings, prefer one appropriately scoped `View ▾` for existing Sort, Filter and Show/Hide fields. Never force all three into a screen that needs fewer, and do not add new fields/filters as a side effect. Keep Project Documents’ intentionally simple `Sort`, Schedule’s visible Month/Week/Agenda and existing Filter, Meetings’ simple Filter and Pinned’s no-View stance. Notes retain separate Categories. Work Space’s fixed baseline columns remain fixed even though its existing Sort/Filter may sit under View. Search stays outside View. User preferences are personal and independent of the underlying shared records.

- **Reliable platform-wide Undo (29 October 2026):** Provide unobtrusive immediate Undo for safely reversible actions (e.g. Board section/card removal, Board deletion, Board reordering, reversible section/source reference management). Undo restores prior ordering, associations and metadata when feasible. It must not pretend to reverse physical storage deletion or sent invitations, and it must not replace mandatory confirmation for irreversible/provider or high-impact shared operations. An Undo failure is communicated and recoverable state retained; normal Trash/history rules still govern longer-term recovery where applicable.

- **Provider privacy:** connecting a shared Creative Work OS source is not a provider file-sharing operation. Teammates may lack provider access, especially to local/private paths; do not reveal inaccessible filenames, paths, file content, thumbnails or AI derivatives. Show neutral no-access states instead.

- **One physical identity, many deliberate inclusions:** same actual file may appear in Work Space and Project Documents, each intentionally and independently. Never auto-add between them, and deduplicate overlapping connections inside each. Physical rename, move or delete updates all verified references; section metadata stays in its own section.

- **Source state:** connected / temporarily unavailable / intentionally disconnected / hidden / individually removed are distinct. A disconnected folder does not reappear automatically; one reconnected with confirmed identity restores preserved data, not through filename-only matching. Multiple sources must not force all-or-nothing loading or completeness assertions.

- **Non-destructive actions:** Remove from [section] for one-off inclusions; Hide from [section] for auto-discovered entries; Show restores hide; Disconnect for shared roots with confirmation and who/when provenance. None deletes real files. An item still auto-included through another connected path can be hidden rather than falsely considered removed. Full Access alone may permanently discard preserved disconnected-source metadata.

- **Destructive action:** **Delete from Storage…** is available to Project Full Access where provider permissions allow, including individually added external files. Require confirmation explaining actual physical deletion and known impacts on cross-section references and folder descendants; use provider Trash/recycle when possible. Failed/partial operations must never be represented as successful.

- **Search/AI/Pinned/Dashboard:** hide/remove/disconnect/access-revocation removes file from current section indexing/AI availability (unless independently accessible through another authorised inclusion). Stale derivatives cannot leak revoked file content. Dashboard counts unique available Work Space files across all roots and independently included files, showing incomplete-state warnings for untrusted sources. Pinned links preserve identity and may show unavailable rather than auto-reassign.

- **Review requirement:** for each future major section, audit creation/editing, duplicates, lifecycle, permissions, physical storage effects, offline/recovery, conflicts, Search/AI, cross-section links, empty states and scalability. Resolve small cases from accepted principles; ask user only when a consequential product choice or contradiction cannot responsibly be assumed.


# 34. Organisation Library & Project Library UX — Locked 30 October 2026

## 34.1 Purpose, identity and shared physical-storage model

- Organisation Library is the studio-wide source of reusable **master** files, managed inside Creative Work OS by Admin/Owner. Project Library contains Project-specific references. Both show customer-controlled real files and folders from **multiple authorised provider/source locations**. This is not a Windows Explorer clone, not virtual collections and not a website bookmark manager. The value is contextual **file descriptions**, permission-aware studio reuse, search and integration with Project workflows.
- `+ Add ▾` offers **Add Files** and **Add Folder**, without moving or copying a selected physical item. `+ New Folder` creates a real folder. The Library root is the aggregation of independently included folders/files, **not** an actual storage destination. Where no parent folder is selected, real-file creation/copy/paste requires the user to choose an exact provider/path. A folder from another provider cannot appear as though nested beneath an unrelated root.
- Individually added files outside included folder roots appear directly in the root list. Added folders display their actual nested contents, automatically reflecting provider-observed additions/changes. Identical names across providers are separate verified objects; overlapping included roots are deduplicated inside the same section. No artificial `Connected Folders`, `Individual Files` or `Web References` sections.
- The Organisation Library normally uses an organisation-managed, permission-appropriate shared storage location, **recommended but not mandatory**. Creative Work OS does not change or confer provider permissions merely by including a source. Warn Admin/Owner when storage configuration is known to be problematic; do not add per-file sharing controls or permanent read-only assurance badges.

## 34.2 Navigation and List/Gallery presentation

```text
Project Library
Search Library…                      Needs Attention (3) [only if issues]
+ Add ▾     + New Folder             View ▾     ⋯

Name / Thumbnail                 Description
▾ Materials
    ▾ Wood
        [img] Oak Veneer.jpg      Warm oak for reception wall panelling
        [img] Walnut.jpg         Dark furniture finish
        ▸ Veneers
    ▸ Stone
▸ Furniture References
[PDF] Lighting Catalogue.pdf     Supplier lighting reference
```

- **List is the default** in both Libraries, with small (approximately 40–48 px) image/file thumbnails immediately beside filenames and readable **file descriptions**. List descriptions show up to about two lines at normal density; clicking the Description cell edits inline with autosave; Esc cancels unsaved editing. Folders have **no description**. A full file description and Last edited by/at are in `⋯ → Details`.
- **Gallery** is the only other view, using one predictable larger thumbnail size, file names and short descriptions (full details remain available). Remove the older Small/Medium/Large options; do not introduce separate Gallery sizing controls. `View ▾` contains List/Gallery, Sort and a file-description visibility control. Descriptions are shown by default in both views. User view preferences persist **independently** for Organisation Library and Project Library.
- Both views use **Option A:** one vertically scrollable page with actual folders expanding/collapsing inline, including nested physical subfolders. Several branches can stay expanded; expansion and scroll position are preserved when returning from a file or after clearing search. No separate folder-tree panel, forced breadcrumb drill-down, cross-folder visual discovery mode or fabricated grouping.
- Clicking a folder chevron toggles its contents. On desktop, double-clicking the folder heading may toggle it; normal single-click selects the folder. Content and file actions never create imaginary parent folders. Indentation communicates depth without shrinking thumbnails or file columns to unusable widths.
- **Folder-first within each real parent:** sort by Name A–Z (default), Name Z–A, Date Modified or File Type. Sort is a display preference; no physical reordering. When search is used, match filenames and descriptions across the **entire accessible current Library**, including files under collapsed folders; display matching files, their descriptions/thumbnails and their actual source paths. Search results are temporary, not a new gallery or folder. Clearing restores the prior hierarchy, expanded states and scroll position. AI-assisted search stays in the established separate AI layer.

## 34.3 Opening, selection and contextual actions — global file standard

- **All openable files anywhere in Creative Work OS:** desktop **single left-click selects**, **double left-click opens** in the original application/provider and permission mode. Enter on a selected/focused file is an accessible equivalent. On touch, **tap opens**, long-press begins multi-selection; subsequent taps add/remove selection. Do not turn a normal single click into an open action on attachment cards, Search file results, Pinned file entries, Project Documents, Project Overview file entries or Board cards linking openable files merely because the surrounding record is navigable. Non-file Board cards and records retain their normal single-click navigation pattern.
- Desktop Ctrl/Cmd + left-click toggles items, Shift + left-click selects a visible contiguous range, Esc clears the selection. **No permanent checkboxes, no special mouse long-press, no separate Select mode.** Touch temporary selection indicators appear only during long-press-initiated selection. On small touchscreens show file Description beneath Name instead of compressing a narrow second column.
- Right-click opens relevant contextual actions throughout the product, exactly mirroring the item's `⋯` menu and permission checks. File menu actions as applicable: Open Original, Details, Rename, Cut, Copy, Copy to…, Move to…, Remove from [section], Delete from Storage. The label **Delete from Storage** is used product-wide, with explicit physical-location confirmation. Ordinary text-input native right-click behaviour is preserved. Paste appears for real writable destination folders when the internal clipboard has applicable content. Other record menus show only actions supported for those records, never generic file commands.
- Desktop **drag = Move**, **Ctrl + drag = Copy**, **Shift + drag = Move**. Show `Move to [folder]` or `Copy to [folder]` during drag, never silently switch default behaviour by source/provider. Drop only into actual writable folders. Within an expandable hierarchy, nested destination folders may expand on hover. Touch uses `Move to…` / `Copy to…` destination pickers, not precision drag to move on small screens. These operations require actual authority/availability. Cross-provider Move follows the verified copy-then-approved-delete protocol and may be disabled if it cannot be implemented safely.
- **Cut** creates only pending clipboard intent; if never pasted, the original remains unchanged. Escape/cancel or ending the active session clears it. Copy/Paste creates an independent physical object; Cut/Paste moves it if authorised. Source and destination permissions are checked again at execution. File/folder duplicates at the destination offer Keep Both (default), Skip and explicitly confirmed Replace. Bulk actions can apply an option to all conflicts but must still check object-level safety.

## 34.4 Source permissions, copying and managing real folders

- Ordinary Organisation Members: browse/search/open protected masters in **read-only** mode, subject to real storage read access. No source Rename, Cut, Move, Delete from Storage or drag-to-move on masters. A provider's read-only configuration is essential; Creative Work OS cannot promise to prevent a write performed separately with provider-granted authority. Organisation Admin/Owner manage Library sources/descriptions and permitted real changes, with actual storage authority still required.
- A Member with destination Project **Edit or Full Access**, source read permission and destination storage write permission can use **Copy to…** to create a **physical independent copy** from the Organisation Library into that Project's Library or directly into its Work Space. Project edit occurs only on the Project copy. Studio Library file descriptions copy initially into Project Library as independently editable Creative Work OS metadata; a direct Work Space copy does not invent Project Library membership. No Admin approval is needed for permitted reuse.
- **Project Library → Organisation Library** direct copying/moving is not provided, nor **Project Library → another Project Library**. Exclude these destinations from Copy to…, Move to…, Paste and drag operations; don't imply such an exclusion controls provider-level actions performed externally. Source record stays unchanged. A separately authorised Admin/Owner may include an appropriate storage file through the shared Library's normal Add operations.
- `Copy Files Here` on a physical folder creates new physical files in that folder, not virtual inclusions. `New Folder` physically creates in the folder or asks for an explicit real destination at root. `Remove from Library` / `Remove from Project Library` removes a deliberately included individual file or root folder without deleting physical content. Automatically discovered child files cannot be individually removed to falsify a connected real folder's contents. Removing one root doesn't remove a separately included overlapping child. `Delete from Storage` is a separate permission-gated, explicitly confirmed destructive operation; provider Trash/recycle is preferred.
- `⋯ → Manage Sources` lists deliberately added real folder roots with provider and source status. It does not create a separate file location or show a per-file register for each discovered child. Source removal affects inclusion only (and other independently included paths remain); it never disconnects the provider account or deletes physical files. Reconnection with verified identity restores permitted metadata. Library Admin/Owner, Project Edit/Full Access and provider authority govern available management actions in their respective sections.

## 34.5 Needs Attention filter, last-known hierarchy and recovery

```text
Project Library                        Needs Attention (3)

▾ Furniture References     ⚠ OneDrive unavailable · Last-known contents
    [img] Lounge Chair.jpg  —  Selection of guest lounge seating
    [PDF] Catalogue.pdf     —  Furniture manufacturer catalogue
```

- **Needs Attention (n)** is a toggle/filter on the *same* Library page; it shows affected records, last-known physical paths where authorised, specific issue states and relevant actions. The count is actionable problems (one disconnected OneDrive connection is one problem), not every descendant. Clear the filter to restore the ordinary expandable Library and browsing position. Hide the control when there are zero issues.
- For temporary provider interruption, show permitted **last-known** real folder hierarchy in the normal view with visually clear unavailable/stale indicators. It must never be mistaken for verified current storage. Show saved **file** descriptions for permitted unavailable content, but not folder descriptions. If permission is revoked or cannot safely be established, hide sensitive names, previews and metadata; present an appropriate neutral warning instead. Confirmed deleted folders/files must not masquerade as currently present.
- **Reconnect Storage** begins with provider account reauthentication where necessary, then checks stable identities and restores any affected original roots/files. **Locate File / Locate Folder** are offered when automatic location cannot be verified. A filename match is insufficient. If the user selects a different object, `Use as Replacement` requires informed confirmation and must not redirect other unrelated source references or attach past descriptions by filename. Different original sources continue to recover independently.
- Restoring verified access retains file descriptions, personal expansion/scroll state and actual hierarchy; Needs Attention updates automatically. Provider errors, physical collisions, retry/cleanup, and partial file-copy/move states must be reported honestly. Never silently recreate an original source or repeat a real copy after only its Creative Work OS metadata sync failed.

## 34.6 Offline, conflicts, Search/AI, Boards and responsive behaviour

- File descriptions are local-first metadata; permitted offline edits can be saved locally, distinguishing local persistence from sync completion. Concurrent incompatible same-field edits preserve both versions for explicit resolution, not last-write-wins without notice. Actual file transfers/renames/deletions requiring unavailable provider access are not silently scheduled for later; revalidate authority and source/destination at the time of execution.
- A file may appear independently in Work Space, Project Documents and/or a Library, subject to each section's independent inclusion. Physical identity changes propagate when certain. Board cards and Pinned references continue to target **their original records**, never auto-switch to physical Project copies. Search and AI see only currently authorised section/context data; hidden, disconnected and access-revoked contents don't leak through caches or derived thumbnails. Returning from source opening retains browse/selection state where safe.
- All controls remain touch-usable and keyboard accessible. Touch tap opens file, long-press initiates temporary multi-selection, and `⋯` provides the same actions where supported; normal desktop double-click remains mandatory to open files. A touch-only device must not rely on hover, Ctrl/Shift or precise dragging. The organisation Library source is never automatically shared merely because its record is listed in Creative Work OS.

# 35. People UX — Members, Membership and Organisation Teams (Locked 16 November 2026)

This section is the detailed UX for Home → **People**. It is separate from Home → **Contacts**. Follow the product rules in Product Sections 3A, 6 and 22; do not make a second permission model for these pages.

## 35.1 People navigation and Members list

- People opens on **Members** by default; the second tab is **Teams**. Do not intermix external Contacts, invitations or Former Members with the normal active Members list.
- Members list is alphabetical, searchable, and minimal: **avatar/initials, Name, optional Designation**, plus a quiet action and an optional familiar `View` control for list preferences where useful. Show people with identical display names separately by their underlying membership identity; never visually multiply one Member because they belong to multiple Teams.
- Clicking a row opens **Member Details**, with **Name · Email · Designation · Phone · Extension · Employee ID**, hiding empty optional fields or showing a restrained editable placeholder where appropriate. Current Organisation **Teams** appear when any. **Email** is the account's required verified address, visible to active Organisation Members; it is not a separately editable Contact Email/Work Email field. Team membership here is contextual, not an ordinary free-text profile field.
- The current Member can edit their own normal Name, Designation, Phone and photo; Owner/Admin may edit professional fields and Organisation-managed **Extension/Employee ID** and control Teams via People → Teams. Employee ID is viewable to all active Organisation Members. **Only the account holder can change their Email**, through Profile → Account & Security with fresh reauthentication and new-address verification; Admins cannot edit it from Member Details. Member Details and personal Profile Information show the **same record**, not two editable copies. Use structured **Edit → Save / Cancel** for normal profile fields. Display-name/Designation/email changes update current surfaces without rewriting historical identity or Project permissions.
- Ordinary Members see current Member information and relevant Teams but not Organisation-wide management of invitations, Former Members, ownership or roles.

## 35.2 Manage Members: invitations, roles and Former Members

- Owner/Admin action **Manage Members** is inside People, not Organisation Settings. Its tabs/sections are **Members · Invitations · Former Members**, searchable where useful. **Invite Member** asks for email only and creates a **Member** invitation; no pre-invitation role, Team or Project assignment controls. Pending invitations can be Resent/Cancelled by Owner/Admin; expired/cancelled invitations are never treated as active access. A previously invited or active email shows the relevant existing state instead of making a duplicate.
- Pending invitees appear in **Invitations only** until verified acceptance. Do not show them in Members, Team multi-select, Project Team/Access, Task or Schedule pickers. If their account belongs to another active Organisation, accepting the invitation explains the single-Organisation restriction; do not silently move them.
- After acceptance the Member appears in normal People browsing, has no Teams/Projects by default and can be subsequently added where authorised. Inactive Former Members are available in the admin historical list and in historical record attribution, but absent from active work pickers and ordinary Members browsing.
- For Former Members, show a **Reinvite** action that uses the same invitation/acceptance mechanism; accepting with the same account resumes the historical membership as **Member** without automatically restoring former permissions, Teams, Project Team entries, unfinished Tasks or future Meetings. A different verified account is treated independently, never auto-linked by matching name or email similarity.
- Owner/Admin manage Member ⇄ Admin changes in People. Ownership is handled in **Organisation Settings → Organisation Management**: any Owner may initiate Add Owner with acceptance; only the designated Primary Owner can transfer Primary Ownership or remove/demote another Owner, with reauthentication and recovery safeguards. Multiple Owners may exist but exactly one is Primary Owner. Admin must not see Owner-management power.

## 35.3 Leave, remove and responsibility review

- **Leave [Organisation Name]** is the active Member's self-action; **Remove from Organisation** is Owner/Admin's offboarding action (subject to Owner restrictions). Both clearly distinguish losing this Organisation's access from deleting the user's personal Creative Work OS account. Warn of access loss, preserve shared records, and require deliberate confirmation.
- When relevant, show a compact impact summary: affected Project participation, unfinished sole-assignee Tasks becoming **Unassigned**, and future Meetings/Schedule involvement requiring an authorised review. With multiple assignees, retain the rest; Task/Meeting historic attribution remains. Do not force reassignment, silently cancel Meetings, alter external calendar invitations or cascade-delete shared work. Alert Owner/Admin once appropriately; avoid activity spam.
- Member offboarding removes active Organisation and Project access, active Team memberships and Project Team entries. Historical comments, creator names, Meeting contributions, Tasks, Board-source records and Project work remain governed by their respective retention and privacy policies. Private Boards never become visible to Owner/Admin. Inaccessible data and stale deep links must not leak protected metadata.
- Rejoining does not reinsert the person into old Project Team, Groups, Teams or active Task/Meeting assignments. A preserved Employee ID can be reviewed by Owner/Admin. Changes to Name or verified account Email never create a second membership merely to update the same account's profile.

## 35.4 Organisation Teams list and detail

- **Teams** tab uses a searchable, straightforward list of Team name and a meaningful active Member count. `+ New Team` requires Name only; zero-Member Teams are valid. Only Owner/Admin can create, rename, edit Members, archive or restore a Team. Do not introduce Team Leads, Team roles, permanent Team-manager access, or bulk arbitrary Team operations.
- Team Details shows Name and current Members; Owner/Admin use **+ Add Members** with searchable multi-select and remove actions. One Member can appear in several Teams without duplicate Member identities. A rename leaves existing linked Projects, Team Tasks and history attached to the same Team identity.
- Team membership changes that impact linked Projects show **one consolidated impact summary**, including Project Team/access effects and notable Task or future Schedule participation. Where appropriate allow authorised preservation of a departing Member as an individually added Project Team Member; don't introduce Team-specific per-Project exclusions, per-Project confirmation prompts or sync toggles.
- **Archive Team** shows an impact-aware confirmation and preserves existing history, while turning off active Team-derived Project access/participation. An archived Team is discoverable through an explicit archived view. **Restore** makes the Organisation Team available again but must **not** silently reactivate its previous Project links, Project access, Task or Schedule assignments. A zero-member linked active Team remains valid and can populate later.

# 36. Project Team and Access UX (Locked 16 November 2026)

## 36.1 Project Team page and sections

Open from **Project → More → Team**; do not add another permanent primary Project tab. Keep the page intentionally concise:

```text
PROJECT → MORE → TEAM

Members                                   + Add Members
  [Avatar] Ravi Kumar     Architecture · Edit
  [Avatar] Meera Shah     Interiors · Full Access

Teams                                     + Add Team
  ▸ Architecture Team      5 Members · View
  ▸ Interiors Team         3 Members · Edit

Groups                                    + New Group
  [only shown after a Group exists]
```

- **Members** shows only individually added Project Team Members. Current Organisation Team affiliations are secondary context; do not list all linked-Team-only people here. An individual who is also part of a linked Organisation Team can legitimately appear once in Members and inside its expanded Team.
- **Teams** shows live-linked Organisation Teams with expand/collapse, their current active Members and counts. One person appearing through multiple Teams is one effective Project participant, not multiple identities. Team name/count changes update with Organisation Team changes. No manual Project-specific Team exclusions or sync switches.
- **Groups** appears only after the first Project Group is created; `+ New Group` is its lightweight entry point. Groups are manually curated collections of already involved Project Team Members. A Member may be in multiple Groups. Groups never have permissions, Team Lead roles or their own grant paths.
- View Project Team and effective access information according to current Project permissions. Project Edit can organise Groups; only **Project Full Access** may add/remove Members/linked Teams or change Project access. Owner/Admin have inherent Project Full Access. No special Team-manager authority is invented.

## 36.2 Add Members / Add Team / Access settings

- `+ Add Members` opens an active Organisation Member picker, supports search/multi-select, and includes Project access **View · Edit · Full Access**, **Edit selected by default**. Confirmation adds the Member to Project Team and grants the chosen access in that action. Existing independently granted explicit Project access must be shown and preserved, never silently overwritten by the default; if a user deliberately changes existing access, make that change clear.
- `+ Add Team` selects an active Organisation Team and exposes **View · Edit** only, **View by default**. Selecting a Team creates a **live link**, not a one-time copy of its members. Allow an empty active Team to be linked. Future Organisation Team changes use that link's current access setting.
- Show assigned/effective access beside individual entries, with an editable dropdown only for Full Access users. Where effective access derives from another Team, direct grant or Admin/Owner role, clarify the source so it never looks like a single inherited permission is the whole story.
- **Manage Project Access** remains a distinct Full Access administrative control for granting access to people who are not Project Team participants. Such recipients do **not** automatically appear in Project Team or Project Groups. Individual explicit access overrides Team-derived access even if lower; highest of multiple Team-derived View/Edit grants applies; Owner/Admin inherent Full Access takes precedence.
- When removing an individual Project Team relationship, linked Team membership or a linked Team itself, revoke **only the access path granted by that relationship**. Preserve separate independent individual grants and other linked Team paths. Removal may make a person cease to be a Project Team participant while retaining Project access independently; remove that person from Project Groups if they no longer participate through any Team path.

## 36.3 Live changes, Groups and access edge cases

- Adding/removing a Member in an Organisation Team updates its linked Project Team participants and their Team-derived permissions live. If the Member belongs to two linked Teams, removing one retains the other; if the Member also has direct Project Team membership, retain it. No implicit promotion to Full Access.
- Changes to Organisation Team membership or archive show the consolidated Organisation-level impact summary described in Section 35.4. If an individual must remain involved in a Project after leaving a linked Team, deliberately add/retain that person individually with Project Full Access approval. Do not silently convert Team-derived access into a permanent individual grant.
- New Groups can contain only currently involved Project Team Members, whether individually added or inherited through a linked Team. Group member changes never change actual Project Team involvement, Project Access, Task assignment or Schedule participation. Removing a Group removes just the arrangement, not its members or their rights. Member departure from all Project Team paths removes that person's Group placements without deleting historical work.
- Project Team changes never grant physical provider permissions. Project View users can inspect permitted information, but not use add/remove/access controls. Owner/Admin Full Access is role-derived and not editable downward on an individual Project. Project creator has an explicit Full Access provenance route subject to normal departure/reactivation rules.

# 37. Contacts UX — Home Directory and Project Contacts (Locked 16 November 2026)

## 37.1 Phone-like Organisation directory

- **Home → Contacts** defaults to **People** tab and also offers **Companies** tab. Alphabetical, searchable lists; contextual **+ Add Person** or **+ Add Company**. No CRM pipeline, Company-wide Client/Contractor categories, global Project Role column, employment-history view or identity-linking controls.
- People rows show **Name**, secondary professional **Designation · Company** where available, and **Archived** status in deliberate archived views. Company rows show Company Name; Company Details holds Description/Address and other optional contact information. Same-name People are allowed and distinguished by Company; the same email can be suggested as a possible duplicate but never forces combining records.
- **Person Details**: Name, optional Designation, associated Company (clearly flagged **Archived** if applicable), email(s), phone(s), and **Projects Associated**. **Company Details**: Company Name, optional Description, Address, general email, phone, website/domain, **People** linked to this Company with Designations, and **Projects Associated**. The associated-Projects list is permission-filtered and contains only that particular Person's or Company's **direct** Project associations (Project name + Project Role); opening a Project association goes to its Project Contacts. Empty sections remain calm rather than showing invented metadata.
- **All active Members** can create, edit and view normal shared Contact details, including archived ones, with a brief acknowledgement that edits are Organisation-wide. Edit on an archived Contact does not auto-restore it. Accessing a Person from the Company Details list opens the Person's own independent record.

## 37.2 Person creation and Company selection

- **+ Add Person** requires Name only. Company is an optional **searchable autocomplete picker of shared Company records**, not an unstructured text value; typing a new Company name by itself must not create a record.
- If no suitable active Company exists, show **+ Create New Company**, opening a compact Company form with the entered name prefilled. Company Name is required, other Company details optional. Return to the Person form with all prior fields preserved and the provisional Company selected. On **Create Person**, create both the Person and provisional Company together; **Cancel** discards the unsaved Person and provisional Company. Starting from Company Details → **+ Add Person** preselects that Company.
- When a Company search matches an archived Company, distinguish it from active results. Allow the user to open it and **Restore** (all Members may restore); only then select it for a newly created Person. Archived Company affiliations on existing Person records remain linked and show their Archived badge.
- A person genuinely joining a different Company is entered with **the normal + Add Person action** as a separate independent Contact. The previous Contact stays attached to its former Company and historical Projects; no `Create Contact at Another Company`, convert/move identity, employer timeline, Contact-to-Member link, automatic archive or copying of prior Project Roles. Existing Person Company field changes are for corrections, not career moves; warn about potential existing Project display impact before deliberate correction.
- If duplicate signals appear while entering Person or Company, offer a **possible existing Contact** with clear contextual Company/Designation information and **Use Existing Contact**; creation is still allowed (including same name/email), never automatic merge or hidden validation failure.

## 37.3 Project Contacts layout and operations

- **Project → More → Contacts** uses two flat sections: **People first**, **Companies second**. No nested Company→People tree in the Project listing; adding a Person does not add their Company as a separate Project Contact, and adding a Company never auto-adds its People.

```text
PROJECT → MORE → CONTACTS

People                                  + Add Person
  Anita Mehta
  Project Role: Structural Consultant
  Senior Engineer · XYZ Consultants

Companies                               + Add Company
  XYZ Consultants
  Project Role: Engineering Consultant
```

- Person rows place **Project Role** prominently beneath Name, then secondary Designation and Company; Company rows also display prominent Project Role. The role is **optional free text**, specific to this Project rather than a Person's professional Designation or global Company classification. `⋯ → Edit Project Role` is an in-context action; prior Role suggestions may assist typing without a compulsory catalogue.
- Search within the Project Contacts page by **Person/Company Name, Company, Designation and Project Role**. Filters: multi-select **Project Role** and **Company**; sorting: **Name (default)** or **Project Role**. Filters apply consistently to People and Companies, empty sections disappear when filtered, and previous search/filter/scroll position is restored where practical on return.
- `+ Add Person / + Add Company` offers choose-existing from the shared Directory or inline **Create New Contact**. The new shared record disclosure reads **“This Contact will be saved to your Organisation's shared Contacts directory and added to this Project.”** Confirm with **Create & Add**. New Company created from within inline Person creation remains provisional until the final Person/Create & Add confirmation; cancelling creates nothing. Do not offer Project-private Contacts or direct broad sharing controls.
- **Project View:** read-only associations and Roles. **Project Edit/Full Access:** add/remove associations and edit a Project Role. Removing from Project leaves the Organisation Contact and its other Project links intact; show reversible **Undo** where reliable. Shared Contact information itself follows the general all-Member directory-editing permission, not Project Edit permission.

## 37.4 Archiving, restoring, merge and deletion

- **All Members** may **archive unused Contacts**, **restore any archived Contact** and **edit active/archived Contact details**. For an unused Person, no direct Project associations; for an unused Company, no direct Project associations and no People linked, including archived People. **Owner/Admin** can archive a Contact that has existing relationships, after explaining that existing Project and Person links remain.
- Archived Contacts are hidden from ordinary active directory results and normal new-association pickers, but remain discoverable in **Archived Contacts** browsing and visible with **Archived** indicator wherever already associated with accessible Projects. Opening an archived Contact shows its full permitted Details and allows Edit/Restore for any Member. Editing does not silently restore it; restoring does not add the Contact to new Projects.
- Archiving a Company never archives its People; archiving a Person never archives its Company. The Person Details Company field retains the archived Company link and status. Existing Project role/history is not deleted. Archived Contact Project Roles remain editable by Project Edit/Full Access, independent of archival status.
- **Owner/Admin alone merge** bona fide duplicates after previewing conflicting details and Project Roles. Merge Person Contacts only within the **same Company context**, never across employers merely because name/email matches. Company merge preserves independently linked People and Project relationships and does not merge the People. All Members can flag a suspected duplicate. No automatic merge.
- **Permanent Delete** is Owner/Admin-only, restricted to safe unused records: Person cannot have direct Project links; Company cannot have direct Project links or associated People. Prefer Archive otherwise. A removed shared Contact may leave a personal Board placement unavailable but never deletes the Board. Show explicit confirmation for a qualified permanent deletion; keep provenance.
- Ordinary Cancel does not create a Person, Company or Project association. Undo works for genuinely reversible operations; don't present Undo as if a merge/permanent deletion were a trivial reversible edit.

## 37.5 Contextual search, privacy, offline and accessibility

- Contacts are shared Organisation records; **Projects Associated** lists are **only those accessible to the viewer**. Do not leak inaccessible Project names/roles through shared Contacts, global Search, AI, snippets, filters or cached metadata. A Project Role is never a globally defined Person/Company attribute.
- Search/AI distinguishes internal Members from external Person Contacts and distinguishes Company-contextual same-name Person Contacts. It must not invent identity links or automatically conflate separate Contacts, even on matching names or emails. Archive discovery is deliberate rather than mixed casually into active results.
- Organisation membership and Project-specific Contacts are access-revalidated on navigation and after membership changes. Offline Contact edits may be locally preserved/synced as ordinary shared data, subject to same-field conflict handling; higher-risk merges, deletion, membership and permission changes need authoritative online checks. Offline-created provisional Person/Company pairs must not leave orphan Company records on cancellation or sync failure.
- On narrow screens, use normal responsive single-column Contact rows and full-width accessible forms; Company/Project Role context must remain legible. Use keyboard-accessible picker suggestions, archived labels, multi-select and confirmation controls without forcing drag gestures or hover-only actions.

# 38. People–Teams–Project Access–Contacts Cross-Section QA (16 November 2026)

The following checks are locked acceptance expectations; they do not create new workflow destinations:

1. **Same name, different record identities:** internal Member vs external Person Contact, and former/current-Company Person Contacts, never auto-link or share account/Project privileges.
2. **Effective Project access:** compute independently from Organisation Admin/Owner role, explicit individual grants and live Team grants; removing a Team path may not revoke another. Individual explicit permission overrides Team-derived rights, including lower explicit levels.
3. **Live Team impact:** a new Member of an already linked active Organisation Team inherits its View/Edit grant; removing Member, unlinking Team or archiving Team recomputes involvement and access without erasing historic work. Restoring an archived Team must not silently bring back old links/rights.
4. **Team/Group distinction:** Organisation Teams can grant Project access when linked, Project Groups never do; membership/access-only users do not appear in the individual Members subsection unless explicitly added.
5. **Offboarding:** no inactive/pending users in active selectors; former Member historical attribution remains; unfinished Task sole assignments become Unassigned and future Meeting organisers are reviewed rather than silently replaced.
6. **Contact context:** Project Role is per direct Project association; Person's Company does not automatically gain a Project relationship. Company Detail's Projects Associated is direct-only, and inaccessible Projects are excluded.
7. **Archived/different-company Contacts:** new employer creates new Person record; old Project relations survive. Archive is independent across Company/People; archived Contacts remain in existing Projects but not active add pickers until restored.
8. **Delete/merge safety:** only genuine same-context Person duplicates merge, Company merge preserves People, Owner/Admin-only permanent deletion respects association dependencies, and editable shared directory data never bypasses those higher-risk safeguards.
9. **Search/AI/Boards:** infer no identity merges; preserve source permissions and context; private Boards reference records without making them visible to other Members, and loss of access does not expose cached protected metadata.
10. **Offline/restricted:** local drafts and conflicts are recoverable; invalidated rights never re-grant access via delayed sync; restricted read-only behaviour and underlying provider file authority are unchanged.

No new CRM, external Contact login, mass Member assignment, automatic Company/Member identity conversion, Team Full Access, per-Project Team exclusion, Project-private Contact or external-Company sharing system is introduced by this revision. The agreed 30 October file/Library architecture and earlier completed UX areas remain unchanged.

# 39. Profile & Account Settings UX — Locked 16 November 2026, Revision 3

This is a **personal** destination reached from the global user avatar. It has three areas: **Profile Information · Account & Security · Preferences**. Do not duplicate Organisation Settings, People → Manage Members, the Member Profile data, or file-source browsers. Complete account profiles are never a condition of onboarding or access to Home.

## 39.1 Profile Information

- A straightforward read view with current avatar/photo, **Name**, optional **Designation**, required verified **Email**, optional **Phone**, and a clearly separated read-only **Organisation Information** area with **Extension**, **Employee ID** and **Teams** when present. Hide empty optional fields or provide a quiet empty state. **No separate Work Email or Contact Email** field or linking checkbox.
- The Member edits their own ordinary **Name / Designation / Phone / Photo** through **Edit → Save / Cancel**, without auto-committing each field. The same underlying values immediately inform **Home → People → Members → Member Details** and other permitted views after commit. The Member's current account **Email** is visible here but is changed only in Account & Security, with verification; it is shown in Member Details as read-only to other Members. Owner/Admin may edit the established Organisation-managed fields in Member management, but not another account's Email. Team membership stays under People → Teams. Editing never changes underlying account/Member identity or Project access.
- A failed or cancelled profile edit retains the previously committed state; preserve entered values for retry on errors. Failed photo upload does not discard other data. Show local-not-synced and same-field conflict recovery where relevant; avoid claiming an offline change is authoritative. Blank optional fields never block use.

## 39.2 Account & Security

- **Email:** Display the one canonical **Email Address** plus verification status and **Change Email**. This address is used for sign-in, recovery, Organisation contact, invitations and permitted notifications, and is visible to active Organisation Members only within their authorised directory. Explain this visibility without implying public exposure. The email may be changed by its account holder; it is not immutable.
- **Change Email flow:** Request fresh account reauthentication, enter new address, verify the new address before completing the change, and send a security notice to the previous address. Detect addresses already associated with another account; never silently merge accounts. On success, retain the same account, membership, Teams, Projects, permissions, Task assignments and historical attribution. A cancelled/failed/expired verification retains the old verified Email. Admin/Owner cannot change another user's Email through Manage Members.
- **Password & Sign-in:** Offer **Change Password** only for password-based accounts, secure recovery when needed, and correct Google/Microsoft provider reauthentication for federated users. A **Link sign-in method** control may add a supported Google/Microsoft/email login only after explicit account-holder consent, fresh verification/reauthentication and canonical Email uniqueness checks; never silently merge independent accounts. Avoid showing password-only actions for accounts without passwords or implying provider login connects Gmail/Drive/Outlook/OneDrive data.
- **Active Sessions:** Show recognisable signed-in devices/sessions with **Sign out session** or equivalent revocation. Validate the acting account, invalidate revoked tokens appropriately and handle the current device with a clear confirmation. A session revoked elsewhere must not continue to display protected current data after revocation becomes known.
- **Connected Services:** Within Account & Security, not a fourth Profile section. List only supported personally authorised storage accounts and relevant status, with **Connect · Reconnect · Disconnect** as applicable. Users normally connect in Work Space/Library/Project Documents context; this central list is for reviewing and revoking personal authorisations. Before disconnecting shared-dependent sources, disclose effects; never delete provider files or quietly convert a personal connection to Organisation ownership. Organisation-managed accounts remain under Organisation Settings → Connections. Provider connections require online authorisation.
- **Export My Data:** Provide a personal-account **Export My Data** action for the account holder with appropriate verification; it exports private Boards/Pins/profile/preferences and retained personal AI history where lawful, without copying shared records or physical files through references. Section 45 defines format and failure states.
- **Account Management:** Separate **Leave [Organisation Name]** from **Delete Account**; neither is Organisation deletion or Cancel Subscription. Only the account holder may delete their personal account, following reauthentication and explicit confirmation. Primary Owner must complete a primary-ownership transfer before either leaving or deleting their account. Organisation-owned data/history and customer-controlled files are preserved per the existing lifecycle policy.

## 39.3 Preferences

- **Appearance:** Light · Dark · System Default; default to System Default unless the user chooses otherwise. System Default follows the current device appearance. Save as a personal preference; maintain readability and accessibility in every mode.
- **Notifications:** Two independent groups for optional **In-app** and **Email** categories. Disabling an optional delivery category changes only that channel. Account-security, ownership, billing/trial and other mandatory service notices remain deliverable to appropriate recipients despite ordinary preferences; do not provide a global disable that hides the Notification Centre altogether. Link to the relevant notification centre when helpful. Detailed event rules are in Section 40.
- Preferences follow the individual's account and synchronise when supported; a device may apply its System Default appearance locally. Do not add manual time zone, language, date/time-format, arbitrary automatic work-view defaults or other unused settings in MVP. Existing per-screen sort/filter/layout controls stay in their respective workspaces.

## 39.4 Cross-section, errors and accessibility

- Personal Profile and People → Members show the same authoritative professional values; External Contacts remain separate identities even if their names or Email addresses match.
- Ordinary profile writes follow the global structured-form standard, with recoverable offline drafts and conflict handling; email/security/provider changes, active session revocation, account deletion and ownership changes require authoritative online checks.
- On account departure, session revocation, access loss or subscription restriction, revalidate Organisation/Project information rather than exposing stale cached content. Preserve personal-vs-Organisation data boundaries and relevant historical attribution.
- Forms, verification prompts, provider auth and dialog controls work with keyboard and touch and provide useful error/empty states without unnecessary onboarding friction.

# 40. Notifications UX — Locked 16 November 2026, Revision 3

The global Notification Centre is a **personal attention list**, not an Organisation-wide activity history, home dashboard, email inbox, or social feed. Preserve the Task/Schedule/Meeting/Reminder triggers and permissions already defined elsewhere.

## 40.1 Bell, panel and full list

```text
[Global bell · 3 unread]

NOTIFICATIONS                   ⋯
All      Unread

Today
  Meera mentioned you in a Task comment      · 10 min ago
  New Task assignment · Residential Villa   · 1 hr ago
  Meeting reminder · tomorrow               · 2 hrs ago

View All Notifications
```

- Clicking the persistent bell (before the user avatar/name) opens a compact **panel**, not a separate primary navigation destination. Show **All / Unread**, a numeric unread count and a recent list. **View All Notifications** opens a focused full history/list without changing notification ownership or underlying source permissions.
- Each item shows readable action/context and a relative timestamp; make exact time/date accessible as needed. Opening a permitted item navigates to its original Task, Meeting, Project or other destination and marks it as read. Preserve return/navigation context where useful.
- Offer **Mark as read**, **Mark all as read**, and **Clear read**. Marking or clearing an alert never modifies or deletes the underlying record. `Clear read` removes read alerts from the personal list, not source data; unread alerts remain. Badge count counts unread items only, not outstanding Tasks.
- A deleted, archived or newly inaccessible target must not lead to a broken destination or expose protected names/previews. Show a neutral unavailable/expired state or remove the item safely. Respect permission changes before rendering panel or full-list previews.

## 40.2 Meaningful triggers and noise control

- Notify for direct/effective Task assignment/unassignment; direct mentions and replies; important followed-Task changes under existing follow rules; explicitly sent Meeting invitations and material reschedules/cancellations; due Reminders; and new/lost Project access. Relevant Member/Owner, billing, security and account notices go to their proper authorised recipients.
- **Do not** notify on routine file browsing, every Note edit, minor Meeting changes, normal Member-profile edits, personal Board organisation, insignificant Task field edits or an actor's own normal Task action. Preserve already-defined assignee/follower/participant-specific notification rules.
- Deduplicate notifications when individual and Team paths overlap. Group related updates where useful, especially Team membership changes affecting many Projects/Tasks; avoid one alert per object when one summary communicates the impact. No automatic Organisation-wide Activity Feed and no one-size-fits-all 'notify everybody' rule.

## 40.3 Delivery and personal preferences

- The in-app centre is the primary record of notifications. **Email** means outgoing system notification mail to the account's verified Email, *not* connected Gmail/Outlook inboxes. Optional In-app and Email categories are independent in **Profile → Preferences → Notifications**. Optional category muting must not eliminate mandatory account/security, billing, ownership or service messages for their relevant recipients.
- Protect source privacy in subject lines, body text, previews and forwarded links; emails do not grant Project access. Account/security and trial/payment/restriction communications remain mandatory as defined in the Product Spec. No Project Mute, per-Project delivery schedule, complex notification rule engine or automated daily digests in MVP.

## 40.4 Permissions, offline and recovery

- Check access when a notification is created, delivered, listed, previewed and opened. If access has ended, don't display old protected titles or snippets; a revoked Project's Notification cannot revive membership or serve as an access-granting deep link.
- Offline reconnection and dynamic Team changes must not replay duplicate stale events or accidentally reveal cached protected information. Show neutral unavailable states for lost records and retain legitimate unrelated notifications.
- Relevant bell/notification actions must work with keyboard/touch and screen readers; read/unread state isn't communicated by colour alone. Restriction and departed-Organisation states follow existing account/Project access rules.

# 41. Pre-Home Entry, Organisation Creation and Invitation UX — Reviewed 17 November 2026

This section presents existing Product Specification §3A rules as an end-to-end UX. Pre-Home is distinct from Home; it cannot change the account/Organisation/Project permission model.

## 41.1 Entry, identity and returning users

- Provide a calm **Sign in / Sign up** entry with supported **Google · Microsoft · Email** routes. Sign-in is identity verification only: it never implicitly connects Gmail, Outlook, Google Drive, OneDrive, Calendars or other providers. Never suggest that the user's mailbox has been imported by signing in with an identity provider.
- **MVP Email route = email + password** with identity verification, accessible Forgot password/recovery and secure reset; do not introduce a second mandatory email magic-link mode. For Google/Microsoft use only properly verified provider identity and the provider's own reauthentication. Signing in does not authorise Gmail/Outlook/Drive/OneDrive or calendar data. Terms/Privacy acknowledgement belongs in the concise sign-up flow; marketing preferences are optional and separate. No required company domain, photo, phone, professional profile, discipline, role, plan, storage integration or onboarding checklist.
- **Sign-in method identity conflict:** A Google/Microsoft attempt reporting a canonical Email already held by an account with a different login method must not silently link credentials or create a duplicate. Explain how to use an already trusted sign-in route and, after reauthentication, offer a deliberate **Link sign-in method** action in Profile → Account & Security. If the provider has no verified usable Email, request a valid verified address through the standard account path instead of inventing an identity. Password reset affects only password credentials; provider-only accounts use provider recovery. Public error messages must resist revealing which addresses are registered.
- Returning active Members go directly to their Organisation's normal **Home**, with no special welcome Home. A valid deep link can instead return them to the exact authorised destination after authentication/permission checks. A no-active-Organisation account sees legitimate pending invitation choice(s) and **Create Organisation**, not a fabricated Organisation switcher. One active Organisation membership per account applies.
- Don't reveal the name, confidential content, task or file target of a protected deep link before identity and access checks. If a target is invalid, archived beyond access, deleted or unavailable to this identity, show a neutral message and a safe Home/no-active-Organisation route, as appropriate.

## 41.2 Create Organisation — minimum viable form

- A single **Create Organisation** screen asks only for **Organisation name** (required, ordinary display label; duplicates allowed). Help text may say studio, practice, company or team. Display the **30-day full trial / no payment card required** accurately and without an intrusive sales journey.
- Submit with **Create Organisation**; validate a nonblank name. On success the creator becomes the first Owner and **Primary Owner**, then reaches the standard Home. Do not require Teams, Project creation, storage authorisation, subscription selection, payment or a first-Project tour before Home.
- If the network response fails/timeout, preserve the name, check whether the Organisation already succeeded and offer a safe retry; do not create two Organisations from repeated submission or claim failure when creation succeeded. If the account gains an active membership concurrently, recheck status and route appropriately rather than giving conflicting actions.

## 41.3 Invitations and identity matching

- An invitation arrival can start with the secure link or an authenticated no-active-Organisation pending-invitations choice. Show the invited **Organisation** and the **verified target Email** only to the right identity and to the extent authorised; give a clear **Accept Invitation** action and route to normal Home when membership completes.
- If signed out, offer Sign in or Sign up for the invited identity while preserving the intended invitation. If a different account is signed in, explain the mismatch and offer **Switch account / Sign out**; never silently link different accounts or accept for the wrong verified email.
- A new invitee joins as **Member**, with no preassigned Team, Project access, Project Team membership or Task assignment. Acceptance does not implicitly invite anyone else. Pending invitations do not appear in active Member or work pickers; Owner/Admin manage invitations under People → Manage Members.
- Distinguish clearly: already Member (open current Home); Former Member (accept reinvitation to reactivate as ordinary Member without old rights); already active in another Organisation (cannot accept while membership remains); expired/cancelled/used invitations (no access; recommend authorised resend). Do not reveal confidential billing reasons or restricted Organisation details on invitation acceptance.
- If invitation acceptance would change active seats or commercial pricing, the authorised billing/management side receives the appropriate existing notification/visibility; the invitee does not need a billing approval screen. Restricted Organisations may accept invitations, after which the neutral read-only Home state applies.

## 41.4 Failures, session and lifecycle recovery

- Email verification link expired → offer fresh verification. Identity-provider cancellation → safe return to auth method choices. Bad credentials/account recovery → neutral, accessible explanation and the appropriate recovery route; do not expose whether a confidential target exists. Loss of connectivity blocks account/membership changes, not all later authorised offline workspace activity.
- Recheck identity, invitations and active Organisation after retries or duplicate clicks; never fabricate a newly created membership. Preserve local form input while safe. Show non-destructive retry states for network problems and avoid creating duplicate accounts or Organisations.
- When an existing signed-in Member loses Organisation membership, exit the protected workspace once known. Restricted mode retains Home and permitted read-only work while Owner/Admin see subscription repair. Pending Organisation deletion instead uses the narrowly authorised Primary Owner recovery/export path; final deletion returns to the no-active-Organisation flow.
- Account Email changes belong exclusively to Profile → Account & Security and require fresh verification; they do not merge accounts or retroactively reassign an unrelated invitation. No auto-created Home tour, setup-progress block or compulsory profile questionnaire follows any entry path.

# 42. Unified Search & AI UX — MVP Scope and Evidence Standard (17 November 2026)

Search finds. AI understands. One **Ask / Search** system, with contextual presentation; no separate AI destination or mode selector. Product Specification §21 establishes the authority and §27 the release schedule.

## 42.1 Entry, typing and source discovery

- The resting Home uses its prominent Ask / Search. Submitting replaces Home's main content with a full conversation while retaining the global shell, the same composer and a clear **Back to Home**; returning Home preserves account-scoped history. On standard non-Home destinations, the bottom-anchored composer enters a main-area conversation while retaining the fixed personal sidebar; **Back to [origin]** restores the originating workspace. Project Dashboard alone has the prominent top Project Ask/Search field and displays responses inline, without a second bottom composer.
- Typing may show lightweight, permission-filtered suggested matches to Project names, file descriptions, optional Reference Numbers, Task Comments, Note text and supported indexed document content. Do not display unavailable sources, stale snippets, permission-revoked titles or Gmail/Outlook mailbox messages. Suggestions can show a meaningful source type and match explanation; no compulsory AI/Search toggle.
- After submission, search results and AI synthesis may appear in the same conversation. Results are openable native records/files (subject to provider access) with meaningful identity, source context and why they matched. An AI answer points to those actual records; source citations must not be decorative or inaccessible promises.
- Default scope follows the current context: Home = current user's authorised workspace; My Work = legitimate personal/work context; Project = that Project's authorised records; opened object = object context. Widening beyond a Project is a deliberate user request, never implicit because a result was merely selected or previewed. Project Dashboard visibly starts Project-scoped. Remember context across follow-ups until explicitly changed.

## 42.2 Responses, evidence and trust

- Use deterministic source retrieval/logic for status, dates, assignees, event timing, counts, task exceptions and file metadata. AI's role is to explain or summarise **verified available information**, not manufacture facts. Distinguish **discussion / proposal / assignment / recorded decision / confirmed approval** and **file modified / issued / approved** in every consequential answer.
- Show direct citations/links to supporting permitted Tasks, Notes, Meeting passages, structured schedule data or accessible indexed files. For multi-claim responses, make important claims traceable individually; citation visibility must pass a current access check and respect physical file provider access independently.
- Search and answers disclose incomplete source coverage (offline caches, disconnected/partly indexed storage, unsupported CAD/BIM content, unindexed binary types, lack of historical change log, private mailbox content not present). If information conflicts or a source is old, flag this and avoid false completeness or authoritative "latest approved" claims.
- Empty or new Organisation → helpful **No matching information** / **Not enough workspace information** rather than an invented summary. An unavailable AI processor → explain what search/local information remains usable. If a precise answer cannot be verified, state that limitation and offer grounded sources; do not guess client approvals, external correspondence, an unseen file change, risk forecasts or past conversations.
- Don't conflate **current record state** with **history**. A historical answer retained in the user's conversation is a snapshot, not continuous live truth. If the user wants the current state, refresh source retrieval and re-check permissions instead of recycling a stale answer.

## 42.3 Personal conversations, follow-ups and actions

- Conversation sessions belong to the signed-in account and are private from ordinary Organisation members and from Organisation Admin/Owners. Provide clear **New conversation**, **Resume**, **Rename**, **Delete** and a way to find previous conversations within the existing conversation workspace; no independent AI top-level navigation destination.
- Follow-ups inherit the deliberate scope and supported sources while refreshing current permission/security as necessary. Clear links back to native objects and a return to originating context preserve workflow continuity; deleting one personal conversation removes that personal history entry without deleting any shared source records.
- Replies may read and explain authorised material directly. **General AI-proposed Task and Note edits are post-MVP**; if/when offered, display an **editable proposal**, identify its destination/private-to-shared disclosure risks, and require explicit confirmation through the existing object creation/edit UI with fresh permission checks. The narrowly scoped MVP Project prefill and explicitly confirmed Reminder flow are not a general shared-edit agent. Never silently write shared records, upload/rename/move/delete physical files, send participant invitations or grant access.
- **Simple natural-language Reminders:** for a clear "Remind me to ... [date/time]" request, show a short editable interpretation with description/time/Me as default and **Confirm** to the existing Schedule Reminder creation mechanism. Missing/ambiguous time or extra recipients require clarification/editing. The user must explicitly commit; no autonomous background Reminder agent.

## 42.4 Named actions — exact MVP versus post-MVP contract

| **Action** | **Release** | **Permitted behaviour** |
|---|---|---|
| Summarise | MVP | Source-grounded summary of supported readable Notes, Meetings, indexed files and permitted Project data; clearly show evidence limits |
| Find Related Information | MVP (basic) | Find accessible related/source-linked records; never infer unrecorded relationships |
| Brief Me | MVP (constrained) | Briefing of actual current Tasks, relevant Projects, upcoming Meetings/Events and reliable actionable context; no historical catch-up claim |
| What Needs Attention? | MVP (rule-based) | Retrieve verified overdue/unassigned Tasks, approaching deadlines and known exceptions; avoid inferred priorities, predictive risk and false completeness |
| Catch Me Up | Post-MVP | Dedicated cross-time changes and updates since a period or visit, only when historical event coverage has been built and tested |
| What Changed? | Post-MVP | Verified record-by-record/time-range change comparisons with reliable provenance and meaningful scope |
| Prepare Me for This Meeting | Post-MVP (advanced) | Cross-source meeting preparation and interpretation beyond simple meeting summarisation |
| Autonomous multi-step edits / risk prediction | Post-MVP | Not implied or simulated by the MVP chat UI |

- **MVP rule inputs:** What Needs Attention? defaults to overdue active Tasks effectively assigned to the current user, Tasks due today or within the next **seven calendar days**, unassigned active Tasks *only when scoped to a Project and the user can act on assignment*, and verified native exceptions requiring the user's intervention. Exclude Done/Cancelled/deleted Tasks and ordinary informational Notifications. For a Project-specific question, apply current Project access; for My Work, consider meaningful involvement and own/Team assignment, **not every Project automatically accessible to an Admin/Owner**. Categories may overlap and must not be added as if exclusive.
- **Brief Me:** Default focus is **today** in the viewing user's local zone, with the next **seven calendar days** of genuinely relevant upcoming Tasks/Events/Meetings identified as a separate horizon; use current native records, not reconstruction of past changes. Show the actual time window and provenance of reported counts/dates. Do not use Meeting attendance that was never invited/sent, or turn an unassigned Task into a personal obligation.
- With partial indexing, revoked/unknown permission, disconnection, conflict or stale local data, label the result a **partial briefing** and name the unsupported scope without leaking protected source names. AI never invents a global all-clear, priority/risk ranking or inferred approval. The resting Project Dashboard's existing conditional Needs Attention remains independent from this user-initiated action and still avoids duplicating Task metrics.
- Do not show deferred named actions as active quick-actions or permanent resting prompt chips. A user may ask any question in prose, but unavailable historical/advanced functionality is explained without inventing an answer. Basic current-state results may be offered instead where legitimately helpful.
- Project Dashboard continues to be factual at rest, with its independently defined **Needs Attention** section; it is *not* an automatically generated AI executive summary. A user-initiated What Needs Attention? answer can organise verified exceptions without claiming it has analysed unavailable data. Home remains free of automatic AI cards, greeting prompts and persistent action chips.

## 42.5 Offline, Restricted, permissions and accessibility

- All autocomplete, source cards, generated text, cited links, cached conversations, direct openings and tool actions revalidate user and record permissions. Private Boards and their placement do not become Organisation-visible evidence. A user may legitimately search personal information, but AI may not publish it to a shared destination without disclosure and confirmation.
- Offline: permitted local/indexed search can work; remote AI may be unavailable, and any stale snapshot is disclosed rather than impersonated as current. Restricted Organisations retain accessible existing Search, but new AI processing requiring Organisation writes/processing may be blocked as defined in the Product Spec. UI remains one combined Ask / Search with clear contextual limitations.
- Search result navigation and conversation controls are keyboard and touch operable; use accessible labels, focus order and source indications that do not rely only on colour. Error, loading, insufficient-evidence and access-revoked states preserve the user's question without dumping protected cached text.

# 43. Help & Guides UX — Optional, Reopenable, MVP (17 November 2026)

- **Placement:** An always-available **Help & Guides** item in the current-user/avatar menu, alongside Profile and Sign out. It opens a focused guide panel/page without becoming a sixth Home navigation item, a new left sidebar option, or a first-run takeover. Public account-recovery/getting-started help may be linked from signed-out screens.
- **Getting Started:** A compact **Quick Start** entry supports new studio Owners (create Organisation, create Project, connect authorised storage, invite Members, explain access) and new Members (My Work, finding accessible Projects, Tasks/Schedule/Reminders, Search & AI, storage access). Both use the same normal Home; guide completion is never compulsory and never blocks entry or changes permissions.
- **Browse:** searchable, concise topics grouped by Projects/Work Space, Tasks/Schedule/Reminders, People/Teams/Permissions, Files/Libraries/Storage and Search/AI. Use explicit steps, supported screenshots/examples where maintained and links into an authorised relevant screen when possible. Do not advertise post-MVP AI or external mailbox integration as existing functionality.
- **Contextual help:** Small `Learn more` or question-mark entry near complex concepts (Project access, file sources, external-provider no-access states, invitation/billing/recovery, AI evidence limitations) opens the exact relevant guide without duplicating product controls. Avoid tooltips/tours on every routine action or a help card on resting Home.
- **AI product help:** a basic question asked through Ask / Search may retrieve from maintained, version-correct guide content and cite the relevant help page. If confidence is low or AI unavailable, offer an ordinary guide link. Never hallucinate steps, claim buttons that do not exist or use help links to bypass access.
- **Privacy and maintenance:** Help must not leak Organisation names, private files, billing specifics, Team membership or account-recovery secrets. Documentation versioning/content upkeep belongs to operations/implementation; the MVP UX requires honest shipped-feature coverage and accessible navigation.

# 44. Final Cross-Product UX Consistency — 17 November 2026

- **Navigation:** Home is calm; non-Home top navigation, personal My Work sidebar and full Project shell stay fixed. Schedule's Calendar/Reminders tabs are **inside** Schedule. Help & Guides sits in the avatar menu. AI remains unified Ask / Search and not a separate destination. Deep links and contextual Copy Link never change access.
- **Editing:** Multi-field forms use Edit → Save/Cancel, with a dirty-form leaving warning; native long-form writing autosaves with recoverable local drafts, safe sync indicators and explicit conflict handling. Quick reversible actions use reliable Undo; storage deletion, sending invitations and sensitive authority changes require their existing protections.
- **Permissions and privacy:** Org/Admin role, Project Access, Team membership, private Boards, personal AI history and actual storage-provider rights remain distinct. Re-check at display, source retrieval, action confirmation, cached return, notification delivery and direct link opening. Record visibility does not automatically grant physical file access or expose private personal reminders.
- **Lifecycle:** Removing an item from a Project section does not delete a physical file; Trash/Archive/Restricted/Offline have independent semantics. Leaving, removing, account deletion, subscription cancellation and Organisation deletion are different actions. The Primary Owner completes accepted ownership transfer before exiting. Revocation must not leak old preview or content through caches.
- **Truth and recovery:** Incomplete source indexing, offline edits, conflicting Notes/Boards, provider disconnects, partial file operations and AI answers all display honest completeness/sync states. Known permission revocation locks protected records; rejected pending offline work is preserved for recovery without silent upload. No claims of unsupported historical change coverage or unseen client approvals.
- **Final recovery/export (revision 5):** Browse all currently authorised Projects from Projects, not My Projects; discover Archive/Trash/Restore inside affected work areas. Distinguish normal native-record Trash (30-day default) from provider physical-file Trash and pending Organisation deletion. Project, Organisation and personal exports have distinct current permissions and do not copy physical files or other Members' private histories. Reminder times and AI attention periods must be explicit and verified.
- **Technical handoff (not new UX features):** exact security token expiry, storage-provider file identity/fingerprint strategies, merge algorithms, indexed format support, performance and account/session persistence need implementation-level definition and testing. Product choices and screen behaviour above are accepted; do not add UI modules or silently invent missing product permissions to solve these technical details.

# 45. Minimum Viable Data Export UX — MVP (revision 5)

- **Project export:** The Project header's contextual `⋯ → Export Project Data` (and its authorised Projects-row equivalent) appears only to users with current **Project Full Access**. Show a compact review of Project identity, native content types, included source-reference manifests, omissions and the fact that original storage binaries are **not included**. Confirmation prepares an export without modifying records or source files.
- **Organisation export:** **Organisation Settings → General → Export Organisation Data** is available to current **Owner/Admin**. It summarises shared Organisation People/Teams/Contacts, Libraries and permitted Projects without including other Members' personal Boards or AI conversations. During pending Organisation deletion, the **Primary Owner** uses the established restricted recovery/export surface; it is not a full Organisation Settings reopening. In Restricted mode, permitted export remains possible, subject to connectivity and authentication.
- **Personal export:** **Profile → Account & Security → Export My Data** is the account holder's route to their own account data, personal Pins/Boards (including arrangements/metadata/source references), and retained private AI conversations. It must never fetch or include shared source content merely because a Board/Pin references it. An Org Owner/Admin does not gain access to another person's personal export.
- **Review and packaging:** Display that the package is **ZIP with JSON plus readable CSV/Markdown where appropriate**. Show data scope, timestamp, file-manifest/reference-only boundary, excluded provider binaries, and any unavailable/disconnected/unindexed source omissions. Include a clear **Prepare Export** action and a protected **Download** affordance when genuinely ready; interrupted/preparation failures retain an honest retry path and must not present a truncated file as complete. The exact internal export-job mechanics/download expiry are technical details.
- **Permission and privacy:** Verify the requesting user and current object/provider rights both when preparing and when downloading. Do not include inaccessible filenames/paths/previews, OAuth credentials, payment secrets, personal email inbox content, forbidden Trash records or confidential content from an unrelated account. Personal conversation exports must redact protected source text/snippets and cited details if the user has lost their underlying access since the conversation was generated. Provide an export coverage/omissions note rather than promising completeness across inaccessible sources. Exports preserve stable record references where valid but confer no renewed membership, source access or download of customer-controlled physical files.
- **Responsive and accessible:** All export actions, source scope and failure messages are operable by keyboard, touch and assistive technology. If there is no qualifying content, say so instead of generating empty-but-claimed-complete exports. Export does not appear as a new top-level app destination or widget on Home.


END OF UX SPECIFICATION — RECONCILED 17 NOVEMBER 2026, REVISION 5; REVISION 4 AND PREVIOUSLY LOCKED BASELINES PRESERVED


---

# Approved Amendment (2026-12-14) — Native Polish, Responsive Home, Neutral Composer, Startup Experience & Personalisation

Explicitly approved product-owner UX revisions superseding earlier presentation constraints in UX §§1–4, §10.2, §18, §39, and §42:

1. **Desktop Native Chrome**: Windows/Linux Electron builds remove the default `File · Edit · View · Window` application menu bar via main-process menu configuration (`Menu.setApplicationMenu(null)` + `removeMenu()`) while preserving OS window controls, standard clipboard/editing shortcuts, macOS platform menu norms, and Electron security flags.
2. **Prominent Organisation Identity**: The global header displays the Organisation logo (~38–44 px contained, aspect-ratio preserved, omitted when unset) beside a bolder, larger Organisation Name (~20–22 px desktop, responsive down on narrow viewports). Right-side controls remain strictly ordered `Offline (conditional) → Notifications → User Identity`, with the user name label collapsing gracefully on narrow mobile while keeping the bell and avatar visible.
3. **Centred Home & Personalised Time-of-Day Greeting**: Resting Home centres one cohesive vertical group below the header — (1) deterministic local-time greeting (`Good morning / Good afternoon / Good evening, <DisplayName>.` using device-local hours 05:00–11:59 / 12:00–16:59 / 17:00–04:59, omitting name cleanly when absent or email-only, never substituting Organisation Name), (2) unified Ask/Search composer, (3) centred destination dock (`My Work · Projects · Library · People · Contacts` + `Organisation Settings` for Admin/Owner only, with no empty sixth slot for Members).
4. **Neutral Ask/Search Composer & Send Action**: All rainbow/multicolour gradient perimeters and duplicate focus outlines are removed across Home, Non-Home bottom, Active Conversation, and Project Dashboard composers in favour of a single calm neutral border + single accessible accent focus ring. The visible `Ask / Search` text button is replaced by a compact single-colour upward-arrow `Send` icon button (`aria-label="Send"`). Empty, unfocused composers rotate supported capability placeholders (~4 s interval, paused on focus/typing, disabled under `prefers-reduced-motion`, permanent accessible input name).
5. **Startup & Shared Loading**: Windows Desktop displays a secure, frameless branded startup splash `BrowserWindow` driven by truthful startup stages and closing immediately on main window `ready-to-show` (zero artificial delay, error recovery dialog on failure). Web shows a matching lightweight branded bootstrap loader during initial session check.
6. **Direct Profile Appearance Switcher**: Profile exposes an immediate segmented `Light · Dark · System Default` control with sun/moon/monitor icons, persisted account-scoped and reacting live to OS theme changes when `System Default` is selected.
7. **Owner-Only Subscription Expiry Reminder Popup**: Owners (including Primary Owner) receive an additional compact in-app expiry reminder popup at the accepted 14/7/3/1/0-day milestones with `Manage Subscription` and persisted `Dismiss` actions; Admins and ordinary Members never see this popup, and existing mandatory Owner/Admin notifications remain unchanged.
8. **Organisation Logo & Profile Photo File Picker**: Organisation Settings → General → Organisation Logo uses a real local image file picker (`PNG / JPEG / WebP`, <=2 MB, decoded-image validation, aspect-preserved preview, save/cancel/remove) persisted via `PATCH /v1/orgs/:orgId/settings/general` and reflected immediately in the global header; Profile Photo reuses the same validated picker as a separate asset.

## Adaptive Profile and Work Space interaction

Use the complete Profile control as the hover and expanded surface. Keep the label neutral, place Light, Dark and System in one inline Theme row and preserve natural dismissal. In Work Space, put Organisation Stage controls alongside the picker for users authorised to configure them. Show supported Home and Project search examples while the composer is empty and idle and show processing feedback within the conversation.

# Approved Amendment (2026-12-16) — Chat, Flexible Workspace, Drag & Drop, Shortcuts, Spacing and AI Attachments

1. **Chat navigation and layout.** Chat sits in primary navigation after Projects, with a compact unread badge. Nothing is added to Home.
   - **Wide screens.** A conversation list on the left, with search, All, Direct, Groups and Projects filters, Archived, New, unread counts, last-message preview and time. The open conversation is on the right.
   - **Narrow screens.** The list and the conversation are separate screens, with Back to conversations.
   - **Messages.** Subtle message backgrounds and neutral borders, with no accent edges. Messages have date separators and attachment chips.
2. **Message actions.** Right-click, Shift+F10 or a touch long-press opens one compact menu, with quick reactions above it: Reply, Forward…, Edit, Pin message, Copy text, Copy message link, Link to Project…, Create Task…, Select for AI…, Mark as read and Delete…. Each action appears only when it is allowed.
   - Enter sends a message, Shift+Enter adds a line, and the Up arrow in an empty box edits your last message.
   - Messages written offline show as waiting, and show as sent only after the server accepts them. A message that can't be accepted shows Not sent.
3. **Customise layout.** Project, Dashboard and Overview have a Customise layout action. While editing, panels show a move handle (drag, or use the arrow keys), Half width / Full width, Collapse and Show/Hide. Done ends editing, and Restore default layout appears once the layout has been changed.
4. **Personal order.** The Notes list's View menu offers My order, which shows a move handle on each row. Notes not yet arranged appear first. Boards shows a move handle on each Board you own. Both work by drag or with the arrow keys on the handle, and a failed save restores the previous order with an inline message.
5. **Drag feedback.** A drag shows a preview with a count, a neutral indicator on valid targets and a not-allowed state on invalid ones. Lists scroll near their edges, and Escape cancels the drag.
6. **Spacing.** The shared spacing tokens are about 10% larger on wide screens, and the earlier values are kept on small screens. File explorers, tables and Boards keep their density.
7. **AI & Search attachments.** A paperclip button and its menu offer Upload a file and From a Project or the Library. Attachments appear as removable chips above the input. Unsupported or oversized files are listed with the reason, and a one-line notice names the AI provider before sending.
8. **Help & Guide.** Help & Guide adds Chat, Drag and Drop, layout, sidebar and AI attachment topics, and lists the fixed keyboard keys alongside the customisable shortcuts.

# Approved Amendment (2026-12-17) — Standalone Home, Sidebar Chat, Resizable Panels, Shortcut List and Attachment Menu

1. **Home (authoritative).** Below the header, Home centres a greeting, the AI & Search composer and one destination row. Each destination is an icon tile in its semantic colour (My Work Indigo, Projects Blue, Library Green, People Yellow, Contacts Orange, Organisation Settings neutral) above its label.
   - **Responsive:** the row shows six across on wide screens, three per row on tablets and two on phones.
   - **No:** sidebar, workspace tabs, date line or logo, rainbow borders or spectral effects.
   - **Header:** the header shows the Organisation logo (contained, at most 44×38px, omitted when unset or when it fails to load) beside the Organisation name, as in the 2026-12-14 amendment. From the workspace that identity goes Home, and the top navigation appears only off Home.
2. **Sidebar.** My Projects, Boards, Tasks, Schedule, Meetings, Chat (MessageOutlined with a compact count), then the conditional Pinned section. Selection keeps the subtle Indigo fill with no vertical indicator. On phones the sidebar opens from Menu and closes after a choice.
3. **Customise layout.**
   - **Panel controls:** while customising, each panel shows a move handle, a width handle on its right edge and a height handle on its bottom edge. Each handle works by drag (snapping to the allowed widths and to 20px heights, with a live outline and Escape to cancel) or by arrow keys; Home fits the content again.
   - **Reset:** Reset layout restores the default.
   - **Clutter:** handles exist only in customise mode.
   - **Project tabs:** the Work Space tab cannot be dragged, and other tabs cannot be placed before it.
4. **Shortcut list.** My Profile → Preferences lists every shortcut with its scope, a search field, a key picker that names the command already using a key, Disabled, Reset to defaults, and the fixed keys. The ? key and Alt+Shift+G open it with the search focused.
   - **Hints:** navigation items, Home destinations and Notifications show their shortcut in their tooltip, and context menus show F2, Ctrl/Cmd+C/X/V and Delete beside the matching action.
5. **Attachment menu.**
   - **Options:** Attach File, Attach Image, Select from Project Files and Select from Library, showing only the options the platform and the AI service support.
   - **Chips:** each attachment chip shows file type, size and status (Ready, then Sending…), with a remove button.

# Amendment (2026-12-24) — Plain words, folders, previews, notes files, subscription and offline

Recorded from the product owner's instructions of December 2026. It supersedes conflicting text above.

1. **Words.** Every message says what happened and what to do next, in words someone without technical knowledge understands at first sight. No codes, identifiers, provider terms or internal names. A refusal names the access that is needed. A failure says that nothing was changed, or what was.
2. **Files on another computer.** A file or folder that a colleague added on their computer is listed with the label On another computer. Opening it explains this and offers Find it on this one.
3. **Move to… and Copy to….** Files and folders use the same dialog. The button names the chosen folder. It cannot be used for the folder a file is in already, or for a folder inside itself.
4. **Attachments of a Note.** One button, Add Attachment, opens File of this Project…, File on this computer… and Save a copy in the Project…. A browser offers the first one and says that the others are in the desktop app. Each attached file shows its name, its folder, Open and Remove. Remove never deletes the file.
5. **Previews.** File Details shows pictures, text, the first page of a PDF, and the stored picture or first text of Word, Excel and PowerPoint files. A DWG shows the picture that was saved in it. Everything is read on the device and sent nowhere. When there is no preview, the card says so.
6. **Subscription.** During the trial the page offers Subscribe Monthly and Subscribe Yearly and says that nothing is paid before the trial ends. With a subscription it shows how it is billed, Manage Plan and Payment, and Keep Subscription after a cancellation. A read-only Organisation shows the day of its deletion. Inviting someone says what it means for the plan size.
7. **Reminders.** Who is reminded is shown only when someone else can be. Lists say For and the name, or Set by and the name.
8. **Offline.** The word Offline in the header explains itself when pointed at: people see what the device loaded last. A page this device never saw says that it needs a connection. It never looks empty.
9. **Record menus.** Notes, Meetings, Tasks and files offer Find related. Notes and Meetings offer Summarise with AI… only where an AI service is set up. Notes and Events offer Copy Link.
10. **Links to websites.** The desktop app asks before it opens one: Open and the name of the site. People can tick Do not ask again for this address, which holds until the app closes.
11. **Unsaved text.** Leaving a page, a panel or a dialog with typed text that is not saved asks first: Keep editing or Discard. This holds for menus, links, shortcuts, Back and closing a browser tab.
12. **What a search did not read.** Results and answers say when files were found by name only, or when storage could not be reached.
13. **Dashboard.** It keeps the Project tabs (UX-118), names storage that cannot be reached with the time of the last reading, and leads to the files and to responsibilities.
14. **Sign up.** There is no box to tick for the terms. The sign-up page says "By continuing, you accept the Terms and Conditions and acknowledge the Privacy Policy" beside the ways to sign up, for email, Google and Microsoft, and the account keeps the version and the time. Someone new who uses Sign in sees the same sentence once with Continue and Sign out, and so does everyone for a new version. Product news stays a separate box that is off.
15. **First page.** It says in one sentence what the app is for. Every mistake shows beside its field, all at once, and the password rule is visible before typing. The studio question tells people who work alone, and people whose studio is here already, what to do.
16. **Home.** The greeting uses the first name. Under the search stands one quiet line about the day: Tasks due today, overdue Tasks and the next Event or Meeting of the coming week. Each part opens its place. There is no line when there is nothing to say, when it cannot be read or without a connection. It is no widget, and nothing else is added. Without an AI service the search shows a search icon and no attachments. Someone without a Project sees Create your first Project as the main button. Pointing at a destination says what it is for. The menu says Help & Guides, as the page does.
17. **Workspace files.** Under the title stands "Your own files. Only you see them here." The menu of a file starts with Open, File Details, Add to Projects, Pin, Copy Link, Rename and Remove. The rest is behind More…, and every key keeps working. There is no Hide: Remove has Undo, and what was hidden before can still be restored. Stage and Progress are off until someone turns them on or sets one. A browser shows Add files in the desktop app instead of a menu where nothing works, with Get the desktop app when the installation names an address. The list ends above the floating AI button.
18. **Projects page.** The menu of a Project starts with Open, Pin, Copy Link, Rename, Move to Section and Move to Trash, and the rest is behind More…. Above a list of more than eight Projects stand up to four that this person opened last. Without any Section, people who may make one are told once what Sections are for. A browser answers New Project with the way to the desktop app, not with a form that cannot be sent. Archived and Trash have no New Project. An open menu always lies above the floating AI button.
19. **Files of a Project.** The tabs of a Project are Files, Overview, Tasks, Meetings, Library, Schedule and More. The word Project is not repeated, because the person is in one. The menu of a file starts with Open, File Details, Pin, Copy Link, Rename, Set Stage, Set Progress and Remove, and the rest is behind More…. Hide is called Hide for everyone. Stage and Progress can be changed in File Details too. Availability shows only when something is wrong. A browser offers Add from Workspace and Add files in the desktop app, and nothing that does not work there.
20. **Project Dashboard.** The order is Up Next beside Tasks, then Who is doing what, then Files, then Needs Attention when there is any. An arrangement that somebody made stays theirs. Who is doing what was Responsibility, and it no longer counts the Project Team. Up Next says Today, Tomorrow or the day of the week, and the whole row opens the Meeting or Event. Stages stand in the order the studio gave them, with Not set last, and each keeps its colour on every visit. One button hides or shows both charts, and the numbers always stay. A Project with nothing in it offers Add files, Add a Task and Plan a Meeting to people who may do that, in place of zeros. On a computer the sidebar stays in view while a page scrolls.
21. **Overview.** Kept at top shows only when something was kept, and then before everything else. A Project without a description offers Write a description, and Edit appears once there is one. Documents say what they are: final papers such as contracts, permits and approvals, while working drawings stay in Files. They can be added from Overview, and in a browser + Add leads to the desktop app. The list of Notes shows the first line of each. An open Note has one way back, to the Notes. The writing tools say Heading and Small heading.
22. **Tasks.** Workspace, Tasks says whose Tasks it lists: those for the person and their Teams. They stand by day: Overdue, Today, This week, Later and No date. A Project keeps the order by Status, and a view that somebody chose stays theirs. Dates say Today and Tomorrow. A new Task made there is assigned to the person who makes it until they choose somebody else. A button under the list shows and hides the done Tasks. The menu of a Task has Mark as done after Open.
23. **Schedule.** A line in today's column shows the time now while that hour is in view. New says what an Event, a Meeting and a Reminder are. With a mouse, + shows only on the day under it. The corner names the place whose time is shown. Agenda says Today and Tomorrow and the day of the week. An empty week or month says so, and how to add something. Task dates stay out of the calendar, as before.
24. **Meetings.** Saving still tells nobody, so a Meeting says under its title how many people have not been invited yet, and the list marks it. The command is called Send invitations, or Send changes when everybody was invited before. After the Meeting it is in the menu. The list says who is in it, Today and Tomorrow, and for a past Meeting No minutes yet. There is one Make Task, for the line with the cursor or an empty one. An open Meeting has one way back, to the Meetings.
25. **New Project (2026-12-25).** The kind of folder comes first: Project folder, or Use existing folder. A new folder needs a Project name. An existing folder needs none and gives the Project its own name. Both ask for the Storage and the Project folder destination.
26. **Folders of a section (2026-12-25).** The menu says Manage Sources. Each folder shows its state, its place on this computer and when it was connected last. Disconnect keeps everything that was written about its files. Reconnect goes back to the same folder without asking for it, and asks only when it is no longer there. Adding a disconnected folder again brings the same one back. Delete its details removes the folder from the list, with what the app knew about it and what pointed to it, on every device. The real files stay. A folder added after that starts afresh.
27. **New Folder and Rename.** Both happen in the list, as in a file manager: the name can be written at once, Enter or a click elsewhere keeps it, Escape does not. A name that is taken or empty is refused in place. The menu of a folder has Open, New Folder, Rename and Delete from Storage. What a person deletes from storage here leaves the list. What disappears by itself stays and says File not found.
28. **Before the workspace (2026-12-25, over items 15 and the first page above).** Signing in and signing up are two states of one dark card, in every appearance: background #101010, card #151515 with a #383838 line and 7px corners, 390px wide, and bright blue #1677FF for the main button, links and the active tab. These colours belong to this card alone. Google, Microsoft and Apple stand under the form. Creating the account is the agreement, and the sentence above the button says so. The other steps before the workspace use the same card. It is built with Ant Design like everything else.
29. **Home (2026-12-25, over items 1 to 28 and the Home sections above).** Home shows the name of the Organisation, a greeting, the field for questions and searches, the chosen shortcuts, and a pencil at the bottom right. It has no header, sidebar, floating button, day line, guide offer, widgets, cards or lists. The account menu, Notifications and Help are on every other page and can be put on Home as shortcuts. The guide is offered in Workspace and Projects. Offline and read-only are still said on Home.
30. **Customize Home.** Six shortcuts stand there at first: Workspace, Projects, Library, People, Contacts and Organisation Settings (a Member does not have the last). The pencil opens a list of every place the person may open. They choose, order, reset, save or cancel. It is kept per account and Organisation. A shortcut never gives access. Chat stays in the sidebar.
31. **The field.** One field everywhere, 480 by 46 px on Home, with a plus on the left and an arrow on the right. It grows with its text. Enter sends, Shift and Enter begin a new line. The hint is "Ask or search your workspace..." and does not change (this replaces the rotating examples). While typing it offers Ask AI (Search, where no AI service is set up) and up to six records with their kind and Project. A choice opens the record. Suggestions never hold up typing and are left out when they fail.
32. **The AI & Search window.** There is one, and no page of its own. Over Home it floats, with Home dimmed and blurred behind it. On every other page it stands at the right and the page stays usable. Maximize fills the app and Restore goes back. On a phone it fills the screen, and going to a page minimizes it. Going from page to page changes neither the conversation nor an answer that is being written, nor what is typed or attached. Minimize keeps all of that and shows Resume conversation under the field on Home. Close ends an unfinished answer and lets go of the conversation: there is no Resume, attachments go, and the next question is a new conversation. The earlier one stays in the list with its unsent words.
33. **In the window.** The header has the name, Search conversations, the list button, To Home, To Workspace, Minimize, Maximize or Restore, and Close. The list has New chat, Pinned (only when there is one) and the other conversations, each with Rename, Pin and Delete. Search reads names and what was said. Pinning a conversation is separate from the Pin of the sidebar. While an answer is written it says Thinking with the seconds, and the arrow becomes Stop. Under an answer are three icons: Copy response, Pin chat and Retry response. No time, model name, microphone or voice. A question asked in a Project is about that Project, and the window says so.
34. **Attaching.** The plus has Add files and photos, and Attach from Workspace, a list with search, kinds and several choices. What the app cannot read is attached by name and details only, and says so.
35. **Header (2026-12-25, over UX-113).** The header has Home, Workspace, Projects and Library. There is no More. People, Contacts and Organisation Settings are reached from Home, by their shortcuts and by search. Their addresses stay the same.
36. **The pill (over the round button).** Every page but Home shows a small pill at the bottom right: a sparkle, "Ask or search" and "Ctrl K" (⌘ K on a Mac, nothing on a phone). It opens the AI & Search window, or brings back a minimized one, and gives way only while that window is open. Ctrl+K does the same, except while someone types in a field. It keeps clear of safe areas, open record details and the Send button of Chat. Home has the field itself, so it has no pill.
37. **An open Board (2026-12-25, over UX-130 to 132 where they differ).** It fills the page. One row above it has the way back, the name, Undo, Redo, Share and a menu with Find, Comments, Set aside (was Unsorted), full screen, a copy or print, a template and the background. Zoom is at the bottom left. The other tools are sorted under Write, Files, links and Boards, and Draw. A browser offers no File or Folder tool, because it cannot choose one. A new item goes to a free place in view, never onto another. What can be done with a chosen item shows beside it on the Board, so nothing moves, and a chosen item has a plain border without a glow. On a phone the tools are one row at the bottom and a finger moves the Board.
38. **The list of Boards.** Each card says how many items it has, Private or Shared, and when it was changed. Its picture has a box for every item. A record, file, folder or Board is a plain box without its kind or name, because not everyone may open it.
39. **Pins stay visible.** The Pin section of the sidebar cannot be folded away. It shows without a connection as well, from what the device saw last.
40. **Chat, the list (2026-12-25, over the 2026-12-16 text where they differ).** One row at the top has the way back, the name, New and a menu with Archived chats. There is no path and no tip above it. All chats are in one list, the newest first, with the filters All, People, Groups, Projects and Teams. Each filter shows how much is unread. Pinned chats stand on top under their own title with every filter. Archived chats count as unread nowhere until something new brings them back. With no chats there is one button, Message a person.
41. **Chat, starting and writing.** In New, one click on a person, Project or Team opens the chat. Only a group has a name and Start. Pointing at a message shows a thumbs up, Reply and the menu beside it, and nothing moves. A chat with one person shows no name on each message. For someone who may do it, the attachment menu leads to where uploads are turned on. Others read whom to ask.
42. **Chat on a narrow screen.** The message box is the last row. Ask or search stands beside it as its sign only.
43. **Library works like Files (approved by the owner on 2026-12-25, over 34.2 where they differ).** A folder opens with a double click, a tap on a phone, Enter or Open. It has an address, and the path, Back and Up follow. In the list a folder can also unfold in place. The gallery shows one folder at a time. The one folder of a Library is open from the start and named in the path. The same holds for the Library of a Project, which says that it is only for that Project.
44. **Tools and menu of Library.** The name, search, + Add, View and the three dots stand in one row. New Folder is in + Add. In a browser + Add leads to the desktop app and is never grey without a reason. The menu of a file has Open, Use in a Project, Details, Pin, Rename and Remove or Show again, where they apply, and the rest waits behind More. Use in a Project asks for the Project, then Files or Library, then a folder, and makes a copy. What a browser cannot do says so before it is chosen.
45. **Search, descriptions and photos in Library.** Search reads names, descriptions and the names of the folders around a file, through the whole Library, and says where each found item is. An empty description is quiet until someone points at the row, and it can be written in the details as well. In the desktop app the gallery shows photos themselves, read on this device when they come into view. A browser shows the sign of the type.
46. **People (2026-12-25, over 35 where they differ).** The name, Members and Teams, search and the buttons stand in one row, with Invite Member on the page itself. Several addresses can be invited at once; one that is refused stays in the field with the reason beside it. A row shows a photo or initials, the name, the designation, and who is an Owner or Admin. The card of a person has one name and one way to close it, with email and phone to choose, Teams to open and Message. Manage Members has an address of its own. A changed role can be undone. Text about removing people and archiving Teams says in words who loses what.
47. **Contacts (over 37 where they differ).** The list has one row of tools. An open Contact has the page to itself, with its name in the path. Only what is known shows. The word is Role everywhere. A website opens in the browser. Edit is a button, and Archive or Restore, Report duplicate, Merge duplicate and Delete Permanently are under the three dots. A save that fails says so and keeps what was typed. Archive can be undone.
48. **Settings.** The studio can be renamed in Studio details (Product, Organisation Name). The cards have plain titles and one width: Contact details, Stages, Download your studio's data, About you, Set by your studio. What is missing says Not set. Save Stages works only after a change.
49. **Help & Guides.** It shows one subject at a time, starting with Start here. Search looks through every subject. When nothing is found, one button asks AI & Search the same words. The guide button shows only while it works.
50. **First day (a full round as a new user).** Signing up asks for the person's name, so colleagues never see an email address in its place. The page after it has one next step: open the link in the email. Sending it again stands below, and a code or the whole link can be pasted when it does not open. A person who was invited sees that invitation alone; making a studio of their own is a separate button. The offer of the guide and a page tip never show together, and the guide points at Invite Member.
51. **Words.** Search calls a folder a folder. Texts say what the app does and what colleagues can open, without internal names.
52. **Emails.** Every email has one design and plain words: what happened, one button, how long it works, and what to do if it was not you. An invitation names the studio and the person. No email shows an internal name.
53. **Moving files.** After real files were moved by the dialog, by dragging or by Cut and Paste, the message has Undo, also with Ctrl+Z. It moves them back and replaces nothing. A move between two storages, or one that replaced a file, has no Undo.
54. **Very large folders.** When a folder holds more than the app reads (10,000 items on a disk, 2,000 in a cloud folder), the page says so and what to do. A file that was not reached is never called deleted.
55. **App icon.** A white C with a blue dot on Carbon, until the owner gives another (`apps/desktop/packaging/resources/icon.svg`).
56. **Inside files (completing Product 13 and 21.1).** In the desktop app AI & Search also finds words that stand inside text, PDF, Word, Excel and PowerPoint files on this computer. The other results come first, and Inside files follows with the words around each hit, how many files were read and how many were not. The text stays in the memory of the window. It is never saved or sent, also not with the conversation. Files on network and cloud storage are found by name only (AI-DATA-01).
57. **Documents has a search.** It finds files by name through all folders, and in the desktop app by what is written in them.
58. **A person's own list.** The columns after the name can be put in another order by dragging a label or with Alt and an arrow key. The number of files in folders can be turned off. Both are personal.
59. **Smaller completions.** Project Contacts can be filtered by several roles and companies at once. Library details say who described a file and when. Marking several hours in the week makes something new of that length. Project Team and Manage Members lead to Help.
60. **When someone left (completing 35.3 and 26.8).** A future Meeting or Event of a person or Team that is gone says so to the people who can do something about it: on the item, in Needs Attention of the Project and in What Needs Attention. If the organiser left, the button is Become organiser. If somebody else left, it is It is fine as it is. Nothing is changed or cancelled by itself. Lines in Needs Attention open what they are about.
61. **A Primary Owner who is not there (completing 10.5).** Organisation Management tells the other Owners that nobody inside the app can take over, and leads to a Help topic with what to do.
62. **Going on with a conversation (completing 42).** A question may refer to what was asked before: "When is it due?", "And the other one?". There is no switch for it. A question with a file attached is answered from that file alone.
63. **Library for reading (completing 34).** For someone who does not manage the Library, a file opens as a copy that cannot be written, and a short message says so and names Use in a Project. Owners and Admins open the file itself.
64. **A reminder for a Team (completing 25).** Whom a reminder is for lists people and Teams together. Choosing a Team picks the people in it now who can open the item, so each name can still be taken out.
65. **An answer from Gmail or Outlook (completing 25).** Accept, Maybe or Decline pressed in the mail program shows on the item like an answer given on the web page, where the installation has a mailbox that receives.
66. **First pages (approved by the owner on 2026-12-25, over 28 and 41.2 where they differ).** Google, Microsoft and Apple each have their sign. In a low window the card is tighter, and the three ways to sign up stand side by side, so nothing has to be scrolled. The button that makes the Organisation says Create studio. Below the buttons stands "Signing in only tells us who you are. It does not let us into your email, files or calendar." Where no email service is set up, as in the Local Demo, the verify page says that no email was sent and has one button, Continue. While the browser is open for signing in, only that is shown.
67. **Home tells of the rest (approved by the owner on 2026-12-25, over the text on Home above where they differ).** The person's photo stands alone at the top right and opens the same menu as in the header: My Profile, Settings, Theme, Help & Guides, Sign Out. The Workspace shortcut shows how many notifications are unread, up to 99+. Someone who put Notifications on Home sees the number there instead. Nothing unread shows no number. There is still no header on Home.
68. **Workspace page (approved by the owner on 2026-12-25).** The sidebar starts with My Files, the person's own files outside Projects (not Files, which is the first tab of a Project), followed by Boards, Tasks, Schedule, Meetings and Chat. The page no longer shows the path of the folder on the computer; Folder Details has it, and Copy Folder Path stays in the menu. Search stands in one row with Add, New Folder and View.
69. **Projects page (approved by the owner on 2026-12-25).** The bars of Sections are lighter than the Projects in them. Each Project says when something in it last changed: Changed today, Changed yesterday, or the date. A file, a Task, a Note, a Meeting, an Event and the Project itself count. Stage, Progress and Owner stay out. In the gallery it stands under the name. It is left out in Trash, without a connection and on a phone.
70. **The name of the Organisation in the header** takes two lines when it is long, and is shortened only after that.
71. **Files of a Project (approved by the owner on 2026-12-25).** Search stands at the end of the row with Add, New Folder and View, as in Workspace, and is no longer in the three dots. The list fills the window and is the only thing that scrolls, unless the window is very low. The Stage of a chosen row keeps its own ground, so it stays readable.

### Amendment by the owner, 2026-12-26: the shell, My Work and the AI panel (over 1 to 71 and the sections above where they differ)

72. **Sidebar.** Every page but Home has one sidebar with the name or logo of the Organisation at the top, which leads to Home. Below it stand Home, My Work, Library, Boards, Tasks, Schedule, Meetings and Chat with its unread number, and Pin when something is pinned. The tabs in the header are gone. Made small, it shows icons with their names on hover, the first letter or logo of the Organisation, and the photo of the person. Settings, Profile and Help show their own menu in the same place.
73. **Header.** From the left: the button that makes the sidebar small, Back, Forward, and one search field. At the right: Offline when there is no connection, Help and the bell. No page shows a path. Inside a folder one row has Up and the name of the folder. Only Others shows every folder above it. Chat has no header, so it fills the screen; on a phone the header stays, because it leads to the sidebar.
74. **Search.** The field in the header filters the open list on Projects, My Work and the Files of a Project, and these pages have no field of their own. On other pages it looks everything up and shows the results in AI & Search. It does not ask the AI service.
75. **Account.** Photo, name and role stand at the foot of the sidebar. The menu opens upwards: the person, which opens the profile; Profile, Settings, Organisation Settings for Admins and Owners, Theme; Help and Log out. On Home the photo at the top right opens the same menu.
76. **My Work** is the new name of Workspace. One switch leads to its three views. Projects is the Projects page. Others holds the person's own files and folders. All shows the Projects opened last as cards, up to eight with a way to all of them, and the own files below. Active, Archived and Trash carry a number only when there is something in them. Restore Hidden Items is under View. A browser has no button for adding files; the three dots lead to the desktop app. The Projects shortcut on Home is gone.
77. **Convert to Project** is in the menu of a file or folder in My Work, for several chosen ones, and in the details. It asks for a name and, if there are any, a Section. It says that nothing is moved or copied and who will see the names. What could not be added is listed, and trying again adds only that.
78. **AI & Search.** The button is 44 px high and is the one place with a glow, in the colour of AI. The panel beside a page is narrower and reaches the top. Over Home it is 640 by 480. The name at its top left opens the conversations. Hide keeps the conversation, and there is no Close. An empty conversation asks "How can I help you today?" and offers four ways to begin that follow the page. The field has two rows, with the plus at the left and the round send button at the right.
79. **Library (completing 74).** The search of Library and of the Library of a Project is the field in the header as well.
80. **Overview.** Documents lists a folder once, with the number of files inside it, and not the files beside it. The folder opens in Documents, unfolded. Each Note says who changed it last and when, as in "Priya Nair · Changed today". Customise layout is in the three dots beside the name of the Project, on Overview and on the Dashboard, and has no row of its own on the page. While arranging, Done and Reset layout stand above the panels.
81. **One layout for every page (the owner, 2026-12-26).** Every page with a list has the same head. Its name and one line about it stand at the left. Its tools stand at the right in one order: the main button, other buttons, View or Filter, and the three dots at the end. Tabs and switches stand in a row below. What narrows the list, such as Active and Archived, stands at the right end of that row. In a Project the same head stands below the tabs. On a phone the tools go below the name.
82. **One search (completing 74 and 79).** Tasks, Meetings, Boards, People, Teams, Contacts, the Contacts of a Project, Notes, Documents, Keyboard shortcuts and Help are searched with the field in the header as well. No page has a second search field. Schedule, Project Team, Overview and Dashboard search everything. Chat has no header on a computer and keeps its own field.
83. **One kind of list.** Rows stand in one frame with thin lines between them, with a quiet heading row where there are columns. Tasks, Notes, Contacts, Meetings, Reminders, Agenda, People and the Team of a Project all look like this.
84. **Tasks.** Red is for what is overdue. A Priority is written in the colour of the text, and High is bold. The reader's own name is "You" and comes first.

### Owner's decisions of 2026-12-27

85. **Projects page (over 76).** No tabs for Active, Archived and Trash. The page shows the active Projects. Add Section is a button beside New Project. Archived Projects are under View, with their number. Trash is an icon at the end of the tools. Archived Projects and Trash have their own name, say what they hold, and lead back with one button.
86. **Trash is the same icon on every page that has one:** Projects, Tasks, Schedule, Meetings, Boards and Notes. It is the last of the tools. It is no longer in View or under three dots there.
87. **Schedule (completing 82).** The field in the header finds Events and Meetings on any day, and Reminders on their tab. What is still to come stands first. Choosing one goes to its day. A block in Week shows whole lines of the name and its time, and an hour is 54 px high.
88. **Dashboard (over 21.5).** It has no field of its own to ask or search in. The Ask or search button is on this page as on every other, and a question asked there is about the open Project. The rows of a card stand in the card with thin lines between them, without a frame each.
89. **Tips.** A page has a tip only for what the line under its name does not say. Library, Schedule and Meetings have none.
90. **What a page or tab is for (over 81).** With a mouse, the description of a page is no longer a line below its name. It opens in a card, with an icon, the name, the keyboard shortcut if there is one and one or two short sentences, when the pointer rests on the name, on the small i beside it, on an entry of the sidebar, on a shortcut of Home or on a tab. The keyboard opens it too, Escape closes it, and a click closes it until the pointer has been elsewhere. Where there is no mouse the line stands below the name and no card opens. Counts, warnings and what Trash holds stay in view everywhere.
91. **Icons on tabs.** The tabs of a Project, the Dashboard button, the switch of My Work and the tabs of Schedule, People, Contacts and an open Meeting have an icon before the name.
92. **Meetings.** What is to come stands by day, and each day is named once with its number of Meetings. A row then says the time. The Project is named in a row only when the title does not name it. Past Meetings keep their date.
93. **Chat (over the empty right side).** On a computer the last chat that was written in stands open beside the list. A chat with something unread is never opened by itself, so nothing counts as read before the person chooses it. Back leaves Chat in one step. On a phone the list comes first, as before. A person is a circle with initials, a Project is its folder, and a group and a Team have an icon each, also where a chat is chosen and in the list of Teams. All, People, Groups, Projects and Teams have an icon and say on hover who reads there.
94. **Boards.** A card says who may see the Board, with an icon: a lock and Private, or two people and Shared by you, or Shared by with the name of the person whose Board it is. Below stand the number of items and when it last changed. The handle for moving a Board lies on its picture and shows with the pointer or the keyboard, and always where there is no mouse, so every name starts at the same line.
95. **Contacts.** A person has a circle with initials and a Company a building, in Contacts and in the Contacts of a Project. The email has the widest column, so an address of usual length is there to its end, and the whole address shows on hover. The copy button lies over the end of the cell. Active and Archived stay a switch at the right.
96. **People.** The list of Members shows the email and the phone number beside each person, to write, call or copy as in Contacts. An icon at the end of the row opens the chat with that person. It shows with the pointer or the keyboard, and always where there is no mouse. It is not there for the reader's own row, offline or in a read-only Organisation. Search also finds a phone number. On a phone the list has the name, the role and the icon.
97. **Notifications (over the boxes).** Notices stand in one list like every other list. An unread one has a small blue dot and a bold title. The whole row opens it. A time is said in words and in the reader's own time zone. An email to a guest names the day in words and keeps the time zone of the Meeting.
98. **Settings.** Organisation Management (10.5) is called Ownership in the menu, on the page and in Help. Its address and its rules are the same. Keyboard shortcuts has one table, on a phone too. General speaks of offline work in a browser only in a browser. Active sessions names the desktop app. The card Account management has a red border only for people who find a way to leave or delete there.
99. **Inside a Project.** Documents looks like Files and the Library, with the number of files in a folder. In Project Team, who may change the access of a Team sees it once, in the field. Manage Project Access says Edit, and not Direct: Edit. On a phone the name of a Project, Dashboard and its menu stay on one line, and folders step in less, so more of a file name shows.
100. **For somebody new.** After an invitation the People page says how many wait for an answer and leads to them. When no email service is set up, the app says that no email was sent. A Project with an empty folder says how files get into it. Meetings shows Past only when there is something past or a filter asks for it.
101. **Plain refusals.** Every refusal and failure that a person can see says what happened in everyday words, and what to do when there is something to do. No word names how the app works inside.
102. **Names of the tabs of a Project (over the short names of 2026-12-24).** Project Files, Overview, Project Tasks, Project Meetings, Project Library, Project Schedule and More. The page of a tab has the same name. The sidebar keeps Tasks, Meetings, Library and Schedule, so the two are told apart.
103. **Stage and Progress in a list of files.** Each is a list to choose from, on the row itself, and shows it with an arrow at rest. A file without one says Set Stage or Set Progress. Who may only look sees the value without an arrow. A folder has no Stage.
104. **Pin.** The pointer over a Project, folder or file shows no pin. Pin is in the right-click menu, in the three dots and on Shift+F10. Something pinned keeps its small blue pin, and one click on it takes the Pin away.
105. **Who can open this folder.** "Who can open this…" is in the menu of a folder in Project Files, Documents and Project Library, for people with Full Access. The dialog has two choices, Everyone in this Project and Only people I choose, then the Teams and people with what they may do, and says who always opens it. A limited folder has a small lock beside its name, for the people who see it. To the others nothing says that something is missing.
106. **A copy for reading.** When somebody with View opens a file, a read-only copy opens and one line says so.
107. **Same access in Windows.** One switch for each folder under Manage Sources, in the desktop app on Windows. Under it stands in words what it does, whose Windows account is not known yet, and what went wrong. The Windows account of a person is set in People, Manage Members.
108. **A list of files follows changes by itself, and the name comes first.** When a folder is limited or its place on this computer is found, the open list changes without a reload. In a narrow list a mark such as "On another computer" is shortened before the name of the file is.
