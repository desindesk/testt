---
title: "Creative Work OS — Product Specification & MVP Baseline"
status: "Reconciled 17 November 2026 (revision 5): completed global Projects, scoped Trash/Restore, MVP export, reminder time, deterministic AI attention and authentication identity UX; revision 4 accepted baselines preserved"
date: "2026-11-17"
authority: "product"
document_hierarchy: "Product Spec → UX Spec → Technical / Build Spec"
canonical_format: "Markdown"
source_of_truth: true
---

# Creative Work OS — Product Specification & MVP Baseline

**Authoritative product architecture, rules and accepted behavioural baseline**

**Status:** Reconciled through final MVP UX completeness review: global Projects, contextual Archive/Trash/Restore, defined data export, deterministic AI attention, reminder timing and authentication identity; all Revision 4 and earlier accepted architecture preserved · 17 November 2026, revision 5

**Product thesis:** “A local-first workspace for creative work, synchronized across the studio.”

**Core product philosophy:** “The software adapts to the creative professional's way of working - not the other way around.”

# Document Authority

This Markdown file is the canonical development copy of the Product Specification. This Product Specification is the authoritative source for what Creative Work OS is, what must be true, and how core product behaviour works. The UX Specification is authoritative for presentation and interaction. A future Technical / Build Specification will define implementation. If UX or implementation exposes a product-rule problem, this Product Specification must be deliberately revised rather than silently contradicted.

This document supersedes Creative Work OS | Master Product Specification | Pre-Home Complete | 5 October 2026 wherever the two conflict. Home UX, My Work / My Projects, personal Boards, Tasks, Schedule, Meetings and Pinned have been designed, edge-case audited and locked at MVP product/UX level. The full-Project shell has now also been deliberately revised and locked: a prominent Project Dashboard control sits beside the Project name as a separate Project-level intelligence surface, while the normal Project working destinations are Work Space · Overview · Project Tasks · Project Schedule · Project Meetings · Project Library · More. Overview is the Project knowledge base containing About, Project Notes and Project Documents; Team and Contacts remain distinct Project concepts reached through More. Work Space remains the normal default Project destination. The earlier Project-tab + Quick Links model and the alternative single-scroll Project-canvas question are superseded by this architecture. The global file architecture remains locked: Creative Work OS stores native product data and metadata but does not host customer files or attachments; every file-backed object points to a real file in customer-controlled storage. The file architecture now supports multiple independently connected real folders and individually added files from accessible storage across providers in both Work Space and Project Documents, without file copies or automatic cross-listing. Real customer-controlled storage remains the only physical hierarchy. Work Space retains its collapsible real-folder sections and file tables; Project Documents uses a simpler filename-only file/folder browser. Neither section hosts source files. People, Organisation Teams, Project Team/Access, Home/Project Contacts and Organisation Settings now have audited and locked UX in the 16 November 2026 revisions; Search & AI interaction UX, scoped MVP intelligence and optional Help & Guides have also been reviewed; those additions do not reopen previously locked navigation or file-authority rules. The document architecture is Product Spec → UX Spec → Technical / Build Spec.

## Decision state

- Pre-Home foundation: Locked.

- Home UX: Locked.

- My Work / My Projects product model and UX baseline: Locked.

- **Boards (29 October 2026): Locked for MVP.** Personal, private, multi-Board reference organisers under My Work. They link existing accessible Creative Work OS records except Boards themselves; Project Boards, freeform canvas and List layout are deferred. Full rules are in Section 5.2.

- Full-Project shell + Project Dashboard baseline: Locked; the Dashboard is a separate Project-level surface and the normal destination architecture is accepted.

- Tasks, **Schedule with Calendar / Reminders tabs**, Meetings and Pinned: Locked at MVP product/UX level; Reminders is a focused view within Schedule rather than a new global or sidebar destination. Earlier Event/Meeting editing and invitations remain unchanged.

- Global file architecture: Locked; Creative Work OS does not host customer files/attachments and every file-backed object points to real customer-controlled storage.

- File access/protection boundary: Locked; Creative Work OS controls its records/workflows, while the storage provider controls physical-file access and write protection. There is no second Creative Work OS file-ACL/protection layer.

- Work Space architecture and interaction: Locked as multi-source (individually added files + independently connected real folders), collapsible real-folder sections, file tables and source management.

- Project architecture question: Resolved. The earlier Project-tab + Quick Links model and the single-scroll Project-canvas alternative are no longer open architecture options.

- Overview, About and Project Notes: Main interaction and critical edge-case decisions locked; Overview is a vertically flowing About · Project Notes · Project Documents knowledge page.

- Project Documents: Locked as an independent multi-source real-file/folder browser, not a formal record manager; filename-only list, no manually maintained metadata, virtual folders or Categories.

- File-source management: Edit and Full Access can Add Files/Add Folder, remove inclusions, reconnect and manage permitted real-source operations; actual Delete from Storage is Full Access only and expressly confirmed. Notes attachment storage decisions remain locked.

- Library and Project Library physical-storage architecture, browsing, file descriptions, source-management, recovery and permission UX: Locked through 30 October 2026.

- **People, Organisation Teams, Project Team and Access, Home Contacts and Project Contacts (16 November 2026): Locked for MVP following edge-case and cross-section audits.** The new rules supersede earlier static Project Team membership, Team Full Access grants, Contact-to-Member identity linkage and moving a Person Contact between employers.

- **Organisation Settings (16 November 2026, revision 2): Locked for MVP following permission, lifecycle and cross-section review.** General, Connections, Subscription & Billing and Owner-only Organisation Management; one designated Primary Owner; cancellation vs Organisation deletion remain separate. The earlier equal-Owner approval/voting proposals are superseded. Profile/Account UX is completed in revision 3.

- **Profile & Account Settings and Notifications (16 November 2026, revision 3): Locked for MVP after section and cross-section edge-case reviews.** One verified, changeable account Email; shared Member/Profile information, Account & Security with Connected Services, minimal Preferences, meaningful Notification Centre and channel preferences. The earlier separate Member Contact Email/Sign-in Email model is superseded.

- **Global editing consistency (16 November 2026, revision 3): Locked at interaction-principle level.** Structured multi-field forms explicitly Save/Cancel; long-form composition and lightweight inline edits autosave where already established; immediate quick actions use Undo where reliable; high-risk changes require explicit confirmation. Existing object-specific locked patterns take precedence.

- **Search & AI release scope (17 November 2026, revision 4):** Unified Ask/Search and source-grounded current-state Project Q&A, basic summaries, Find Related, personal conversations, a constrained **Brief Me**, and rule-based **What Needs Attention?** are MVP. Dedicated **Catch Me Up**, **What Changed?**, advanced meeting preparation, speculative analytics and autonomous actions are post-MVP. No AI action may invent approvals, changes or risk conclusions.

- **Entry, direct navigation and guidance (17 November 2026, revision 4):** Pre-Home entry error/recovery journeys reviewed; permission-checked deep links retained, standard **Copy Link** added to suitable stable records; optional **Help & Guides** accessible from the avatar menu with a Quick Start and context help, not a blocking tour or new Home destination.

- **Final MVP journey completion (17 November 2026, revision 5):** Global Projects browse/create and shared hierarchy, context-scoped Archive/Trash/Restore, minimum viable Project/Organisation/personal exports, deterministic attention windows, reminder timezone/delayed delivery and deliberate sign-in-method linking are specified without new primary navigation, public access, hosted customer files or automatic AI conclusions.
- **Shared View/Undo (29 October 2026):** Consistent View grouping where relevant, Undo for safe reversible actions across sections; do not remove existing protection or add unneeded filters/fields.

- **Email scope (28 October 2026; unchanged):** Removed from MVP throughout Home, Projects, Search/AI, permissions, storage/capture flows, history, export and build sequence. Gmail/Outlook remain the correspondence and follow-up systems. Preferred future direction, if warranted: Project Email only. Historical decisions are archived separately; this is not an active future build commitment.

# Contents

- 1. Executive Summary

- 2. Product Principles

- 3. Information Architecture

- 3A. Pre-Home: Accounts, Organisation Membership & Subscription (including 3A.7 Profile & Account Settings)

- 4. Home (including deep links and optional Help & Guides)

- 5. My Work (including 5.2 Boards)

- 6. People & Teams

- 7. Contacts & Project Contacts

- 8. Projects & Project Context

- 9. Project Notes

- 10. Resource Architecture

- 11. Organisation Library

- 12. Project Library

- 13. Project Documents

- 14. Work Space

- 15. File Connection Engine

- 16. Tasks

- 17. Schedule (Calendar / Reminders tabs)

- 18. Meetings

- 19. Email — Deferred / Not MVP

- 20. Notifications & Reminders (including Notification Centre and delivery preferences)

- 21. Search & AI (source grounding, conversations and phased MVP actions)

- 22. Permissions

- 23. Local-First, Offline & Desktop Companion

- 24. Lifecycle, Trash, History & Recovery

- 25. Data Portability

- 26. Integrations

- 27. MVP Build Sequencing

- 28. Deferred / Not MVP

- 29. Edge-Case Completion Standard

- 30. Final Product Rules

## Specification additions in this revision

- Sections 10–12: Physical-folder Library architecture replaces the former virtual record-folder/link model; protected studio masters are copied physically before Project reuse.
- Sections 15.2–15.3: Global file gestures, context menus, transfer safeguards and recovery; existing local-first and provider-authority principles preserved.
- Cross-references: Project Documents, Work Space, Search/AI, permissions, Boards, export and edge-case status reconciled.
- **16 November 2026:** Sections 6–7 and 8.2 rewritten for agreed People, Teams, Project Team/Access and Contacts models; invitation, permission, offboarding, lifecycle, Search/AI and historical-context dependencies reconciled. Earlier 30 October file architecture and all other locked domains retained.
- **16 November 2026, revision 2:** Organisation Settings, billing controls and designated Primary Owner governance incorporated.
- **16 November 2026, revision 3:** Profile and personal account settings are locked, with a single verified, changeable Email replacing the separate Contact Email/Sign-in Email arrangement; Notification Centre, delivery preferences and global edit/Save/Undo rules reconciled across authentication, Members, Schedule/Tasks, Search/AI, access and local-first rules.
- **17 November 2026, revision 4:** Consolidates the accepted **Schedule → Calendar / Reminders** design; contextual/standalone reminders; detailed permission-aware Search & AI conversations and evidence standards; MVP Brief Me + rule-based What Needs Attention? with Catch Me Up/What Changed? deferred; reviewed Pre-Home edge journeys; permission-checked Copy Link; optional Help & Guides; and correction of Primary Owner exit wording. Earlier locked scope and user-controlled file authority remain intact.

- **17 November 2026, revision 5:** Section 8.6 defines global Projects browsing; Sections 20.2/21.7 specify reminder timing and verified AI attention; Section 24.4 defines native record recovery surfaces; Section 25 specifies minimum MVP data export; Section 3A.1 clarifies auth methods and identity linking. No previous product boundaries or Project/Organisation sharing rules change.

# 1. Executive Summary

Creative Work OS is a local-first project and studio workspace for design studios. The primary launch cohort is spatial and built-environment design practices - architecture, interiors, landscape, urban design/planning, and multidisciplinary studios - while the underlying product model remains broad enough to expand into adjacent design disciplines later.

Positioning: design studios are the broader category. The product is built first around spatial and built-environment practices: architecture, interiors, landscape, urban design/planning, and multidisciplinary design studios.

Built for design studios. Shaped first around spatial and built-environment practices. Adjacent expansion may include product/industrial design, graphic design, branding, exhibition/experience design, and other project-based design studios without hard-coding any one profession's workflow into the platform.

The product owns project intelligence, context and relationships. The user's existing storage and creative applications continue to own the actual working files.

The product is intentionally not a generic task manager, file-storage replacement, chat platform (internal Organisation and Project Chat is an approved addition; see Approved Amendment 2026-12-16), CRM, ERP, accounting suite or conventional project-management dashboard. Its role is to organise the information that surrounds creative work while preserving existing file systems, applications and studio practices.

| **Product layer** | **Primary responsibility**                                                                                                                                                                  |
|-------------------|---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| Home              | Landing context for the current Organisation and current user within it; direct workspace entry points and prominent Ask / Search. Home is a context, not an ownership or sharing boundary. |
| My Work           | The current user's responsibilities, involvement, personal Boards and quick access.                                                                                                                 |
| Projects          | Project context, project knowledge, creative work, responsibility, time and meetings.                                                                               |
| Library           | Managed organisation-wide reusable-resource records whose file-backed sources remain in customer-controlled storage.                                                                         |
| AI                | A pervasive intelligence layer over accessible workspace and project memory, not a separate destination.                                                                                    |

# 2. Product Principles

- Files stay in customer-controlled storage. Real customer-controlled storage is always the sole physical file/folder hierarchy; Creative Work OS must never create a parallel virtual storage structure.

- Creative Work OS stores native product content and metadata — for example Project Notes, Meeting Agenda/Minutes, Tasks, Schedule data, comments, relationships and file metadata — but does **not** store customer files or attachment binaries as authoritative product-hosted blobs.

- Any object that represents a real file — including Work Space Files, Project Documents, file-backed Organisation/Project Library items, Event/Meeting attachments — references a real physical file in customer-controlled storage.

- Creative Work OS may retain permission-aware derivative previews, thumbnails, extracted/indexed text, fingerprints and local/offline caches where allowed, but those derivatives are never the authoritative source file and must not become a hidden alternative download/storage copy.

- Creative Work OS permission never bypasses underlying storage/provider permission. A user may have legitimate access to a Creative Work OS record while the referenced physical file is unavailable or inaccessible; the product must represent that state without leaking file content.

- Creative Work OS does not implement a second physical-file protection/ACL system on top of customer storage. Creative Work OS permissions govern the product record, workflow and available in-product actions; the storage provider/file system remains authoritative for whether the physical file can be opened, edited, replaced, moved or deleted.

- Where Creative Work OS describes a Library resource record as protected, that means its **in-product record/source-management workflow is restricted**; Project Documents have no special protected-record layer. Physical source-file protection exists only through underlying storage permissions.

- Start empty. Become structured through use.

- Personal Boards organise **references**, never copies or alternative ownership of source records. Their scope is the user’s accessible Creative Work OS records (excluding Boards), irrespective of assignment or Project involvement.

- Use consistent contextual **View** controls for sorting, filtering and optional-field visibility where multiple options genuinely belong together; preserve simpler existing controls when they are more direct. Search remains distinct.

- Prefer direct, reversible actions with reliable **Undo** across the product where safe; real external-storage deletion, external communications and other consequential/non-reversible operations retain their own safeguards.

- **Global editing convention:** Structured, multi-field forms use **Edit → Save / Cancel** and commit the intended changes together; cancellation discards that form's uncommitted input. Continuous/long-form writing uses reliable **autosave** with local/sync/conflict protection; lightweight inline edits may autosave when their locked interaction calls for it. Single quick changes commit immediately with Undo where genuinely reversible. Sensitive/destructive changes use an explicit confirmation or reauthentication as appropriate. Do not retrofit Save buttons onto previously locked autosaved Notes/About/Meeting workspaces or remove existing safety gates. Never silently lose drafts or claim offline changes are synced.

- No forced file naming, physical folder structure, taxonomy or project setup form.

- Studio-aware, not studio-restrictive: defaults, examples and integrations should fit design studios while core structures remain flexible.

- Built for design studios. Shaped first around spatial and built-environment practices.

- Organisation Library and Project Library are managed reference/resource records around reusable or project-specific material; Work Space is editable production work sourced from connected real folders and individually included files.

- Project Documents is an independent simple browser for actual files/folders. Its physical files remain governed by the underlying storage permissions; no formal record-management layer is imposed.

- Projects organise shared project context. Personal correspondence and follow-ups remain in users’ existing Gmail/Outlook accounts; there is no Creative Work OS Email archive in MVP.

- Permissions follow the underlying object, not the screen where it is displayed.

- **Evidence before fluency:** AI must prefer an explicitly incomplete answer to an unsupported claim. A source's last modification is not proof of an approval, issue/release status, or meaningful design revision; source status, age, access and coverage must be stated whenever material.

- **Reminder ≠ Task ≠ Event:** Reminders bring information back to attention without reserving time or creating assigned work. The Schedule Reminders view lists them separately from the Calendar's Events and Meetings.

- Home is a context and navigation surface; appearing on Home never changes an object's ownership, privacy or permissions.

- Reference Number is optional Work Space file metadata only, independent of the physical filename; Project Documents has no user-maintained Reference Number.

- Certain file identity reconnects automatically; uncertain identity requires Locate File.

- Removing a file relationship is never the same as deleting the physical file.

- AI can read and suggest within permissions; changes to shared data require explicit confirmation. Private-to-shared AI actions require explicit disclosure when private information would become shared.

- Customer project intelligence must remain exportable.

# 3. Information Architecture

The top-level navigation is deliberately compact. Organisation-related People and Contacts are reached from Home rather than occupying separate persistent primary-navigation slots.

Persistent navigation outside Home: Home · My Work · Projects · Library.

Home itself is the full navigation hub and does not duplicate that persistent primary navigation. The word Home is not shown as a visible page heading or navigation item on Home itself.

Home destinations: My Work · Projects · Library · People · Contacts. Organisation Settings is additionally available to authorised Admin/Owner users.

Global shell: current Organisation identity · conditional Offline state · Notifications · current-user identity. Organisation identity and user identity persist across the product.

Ask / Search is a pervasive capability. It is prominent on Home and remains prominently available across other product areas; outside Home it starts from the current context and can broaden to the wider accessible workspace.

Home = current Organisation context and current user within it. My Work = personal context, including personally curated Boards. Projects = project context. Home is not an ownership boundary.

# 3A. Pre-Home: Accounts, Organisation Membership & Subscription

Pre-Home covers identity, Organisation creation/joining and the SaaS commercial state required before or around entry to Home. It is distinct from the studio-facing project workflows described elsewhere in this specification.

Account identity != Organisation membership != Organisation role != Project access. Organisation Admins and Owners inherently have Full Access to every Project.

## 3A.1 Authentication & Accounts

- Entry actions are Sign in and Sign up.

- MVP authentication may use Google, Microsoft or email. Authentication proves identity only; it never implicitly connects Gmail, Outlook, Google Drive, OneDrive, Calendar or any other provider data.

- Email-based signup requires identity verification before the user creates or joins an Organisation. A company-owned email domain is not required.

- **MVP sign-in method:** The Email route uses email + password with verification and secure password-reset/recovery; Google/Microsoft are separate supported sign-in methods, and their provider-authenticated email must be verified before it can be used as the canonical account Email. A passwordless magic-link sign-in mode is not an additional MVP requirement. The account's stable identity is independent of sign-in method; signing in with a provider never authorises that provider's mail, calendar or storage data.

- **One canonical identity; deliberate method linking:** An already registered verified Email cannot silently create a second account or have another Google/Microsoft/email credential attached merely because addresses match. If a new provider method presents an address already belonging to an account, explain that the user must sign in by an existing trusted method and deliberately link the additional sign-in method through a reauthenticated Account & Security flow; do not auto-merge previously distinct accounts. Do not expose account-existence details through public error messages. Linking a method changes neither Organisation membership nor Project/Team rights, and must be explicitly confirmed online.

- MVP supports one active Organisation membership per account at a time. Historical/former memberships and pending invitations may remain, but simultaneous active membership in multiple Organisations and Organisation switching are Deferred.

- Account creation, verification, Organisation joining and other membership/security changes require connectivity. Offline access applies only after a workspace has already been established on the device, subject to Section 23.

- Each account has **one canonical verified Email address** for sign-in/account recovery, Organisation invitations, account/security communications, permitted notification email and Organisation Member contact. This single Email appears in Member Details to other active Organisation Members; it is never public to nonmembers merely by virtue of membership. There is **no separate Member Contact Email, Work Email, secondary email alias or automatic synchronisation toggle in MVP**. Explain Organisation visibility as part of account/profile information.

- Different verified email addresses initially belong to separate Creative Work OS accounts by default. Accounts never automatically link, merge or infer that they belong to the same person. **Changing the existing account Email** is an explicit online Account & Security action initiated by the account holder: fresh reauthentication, verification of the new email before activation, a notification to the old address and a uniqueness/conflict check. This changes the Email on the *same* account and corresponding Member record, not its stable account/membership identity; it does not recreate invitations, restore lost access, transfer Team/Project rights or merge with any existing account. Owner/Admin cannot change another user's account Email.

- Profile completion is never part of onboarding and is never required to enter Home. The global avatar menu provides Profile; users may complete or edit profile information whenever they choose. Missing optional profile information never blocks product use. Authentication-provided identity may be reused where available; otherwise a provider name, verified email/initials or another neutral fallback may be shown.

- **Profile** is the user-facing destination in the global avatar menu. Its MVP areas are **Profile Information · Account & Security · Preferences**. Personally authorised **Connected Services** sits within Account & Security rather than being a fourth Profile area; Organisation-managed provider Connections remain under Organisation Settings.

- Sign up does not require a separate legal onboarding screen. The sign-up flow may include concise acceptance of the Terms of Service and acknowledgement of the Privacy Policy; any marketing consent must be separate and optional.

- Normal post-sign-in routing: an account with an active Organisation goes to that Organisation Home; an account with no active Organisation may accept a pending invitation or create an Organisation. A valid Creative Work OS deep link preserves the intended destination through authentication and returns there after sign-in only after current membership and object permissions are rechecked. Inaccessible deep links show a neutral unavailable state and route back to Home. No confidential destination metadata is revealed before authentication.

- An account cannot accept an invitation into another Organisation while it already has an active Organisation membership.

- Interrupted sign-up, verification or Organisation creation must offer safe retry and preserve valid user input where feasible. A timed-out response must not cause creation of duplicate Organisations, accounts or memberships on retry; recheck the authoritative result. Expired verification links should offer a fresh verification attempt. Never treat an unverified identity as an active Organisation Member.

## 3A.2 Organisation Creation & Membership

- A new Organisation can be created with Name only. Name is required but is a human-facing label rather than a legal identifier; it may be a studio, practice, company, team or personal name and may be changed later by an authorised Owner/Admin. Organisation names do not need to be unique. The creator becomes the first **Owner and designated Primary Owner**.

- Do not require a setup wizard, Team configuration, storage connection, discipline selection, plan selection or payment card before first entry to Home.

- Organisation roles remain **Member · Admin · Owner**. There is **exactly one Primary Owner designation among active Owners** at all times, not a fourth general role. Multiple other Owners are allowed. The Primary Owner has the narrowly reserved authority over removing/demoting other Owners, transferring Primary Ownership and deleting the Organisation.

- Owner/Admin can invite and manage Members and promote Member → Admin or demote Admin → Member. Existing Owners can initiate adding an Owner, subject to the recipient’s explicit acceptance. The **Primary Owner alone** may involuntarily remove/demote another Owner or initiate a transfer of the Primary Owner designation. Owner changes are higher-risk, reauthenticated actions.

- When a Member leaves or is removed from the Organisation, the membership becomes inactive for access purposes while historical identity and attribution remain. The user-facing historical state is Former Member rather than an active account state.

- Leave [Organisation Name], Remove from Organisation and Delete Account are different actions. The **Primary Owner must complete an accepted transfer of Primary Ownership before leaving or deleting their account**. A departing non-primary Owner may voluntarily step down after reauthentication while a Primary Owner remains; no action may leave the Organisation without exactly one active Primary Owner.

- Organisation membership alone does not grant Project access, Project Team membership, Team membership or storage permissions; Admin/Owner role-derived Project Full Access is the explicit exception.

- Owner/Admin may use Remove from Organisation to offboard a Member or Admin. They cannot delete another person's Creative Work OS account. Admins and non-primary Owners cannot remove/demote the Primary Owner; only the Primary Owner can remove/demote another Owner through the protected workflow. A person may request another Owner to step down voluntarily without acquiring power to force it.

- A Member/Admin may use Leave [Organisation Name] to end their own active Organisation membership while keeping their Creative Work OS account. Once the membership is inactive, that account may join or create another Organisation.

- Only the account holder may use Delete Account. Account deletion ends that Creative Work OS account and removes personal account data where applicable, but it does not erase Organisation-owned/shared records or historical attribution needed to keep Organisation history understandable.

- Reactivating a Former Member returns them as a normal Member. Previous Admin status, Team memberships and Project access are not silently restored; they must be deliberately granted again.

- Becoming an Admin or Owner immediately grants inherent Full Access to every Project. If the person later ceases to be an Admin/Owner, only the role-derived Project access disappears; any separately granted individual or Team-derived Project access remains.

## 3A.3 Invitations

- Only Owner/Admin can invite people into the Organisation.

- Invitation requires an Email address only. Every newly invited user joins as Member first; no role selector is shown during invitation.

- The invitation is tied to the invited verified email identity. If another account is signed in, the user must switch to the invited identity before accepting. Pending invitees do not appear in active Member, Team, Project Team, Project Access, Task or Schedule selectors before acceptance.

- Invitation establishes Organisation membership only. No Team or Project Team membership, Project permission or advance assignment is created before acceptance. After joining, the Member can be added through Project Team (which grants access in the same action), independently through Manage Project Access, or through an actively linked Organisation Team; Admin/Owner role-derived access applies only after a later role change.

- A pending invitation does not consume a paid seat. The person consumes a seat only after accepting and becoming an active Member.

- Do not create duplicate pending invitations or duplicate memberships. An already-active Member is not re-invited; an inactive former Member is deliberately reactivated rather than recreated.

- Pending invitations can be resent or cancelled by Owner/Admin. A cancelled/revoked or expired invitation grants no access; Owner/Admin may issue/resend a valid invitation.

- Invitation state belongs to the Organisation, not to the individual sender. If the sender later loses Admin/Owner authority, another authorised user can still manage the pending invitation.

- Invitation acceptance requires connectivity. Expired, revoked, already-accepted or mismatched-identity links must explain the outcome without revealing restricted Organisation details; when safe, offer sign-in as the invited verified identity or request a new invitation. Reject concurrent/duplicate acceptance idempotently.

- An account may hold pending invitations while it has no active Organisation, but it can accept only one active Organisation membership in MVP. Pending invitations to other Organisations do not create multi-Organisation access.

- There is no hard invitation cap tied to a pricing band. Owner/Admin may send invitations as needed; pending invitations do not count toward billing, and an accepted invitation counts only when the person becomes an active Member.

## 3A.4 Subscription & Billing

Creative Work OS subscription/billing is the SaaS commercial layer for using this product. It is separate from customer-facing accounting, invoicing or ERP functionality, which remains outside the product scope.

- A new Organisation starts a 30-day full trial with no payment card required. The trial begins when the Organisation is created and belongs to the Organisation, not to individual Members.

- A Member joining an existing Organisation inherits that Organisation's current trial/subscription state and does not start a new personal trial.

- If an Organisation subscribes before the trial ends, the paid term begins after the remaining trial period rather than forfeiting it.

- The accepted commercial model is Organisation-size pricing based on active Members, with the same core Creative Work OS product at every size. Actual currency price points and the exact annual discount remain commercial values to validate separately.

- Seats belong to the Organisation and are reusable. Active Members consume seats; pending invitations and inactive/departed Members do not.

- When a Member leaves or is deactivated, the freed seat may be used by another Member. Monthly seat reductions take effect for a future billing cycle; annual seat reductions normally take effect at renewal while seats remain freely reassignable during the paid term.

- Public MVP pricing uses four primary size bands: 1 Member; up to 5 Members; up to 10 Members; up to 20 Members.

- For 21-50 active Members, the Organisation continues with additional-Member pricing above the 20-Member band. For 50+ active Members, the public pricing path is Contact us for commercial/onboarding arrangements.

- Pricing bands do not create different feature editions. Core Projects, My Work (including Boards), Work Space, Libraries, Tasks, Schedule, Meetings, Notifications, Reminders, Search, AI, Desktop Companion, file connections, permissions, offline/local-first capabilities and export remain part of the same product experience.

- The Organisation moves automatically between pricing bands as its active Member count changes; there is no upgrade workflow merely to cross 1/5/10/20 Member thresholds. The 50+ Contact us path is commercial, not a different core product.

- Do not meter normal adoption-driving usage such as number of Projects, connected files/folders, Tasks, Meetings or Library items. AI is included in the core product rather than presented through user-facing credit packs at MVP; reasonable fair-use/commercial safeguards may exist behind the scenes.

- Owner/Admin can manage **all ordinary Subscription & Billing actions**: view subscription/trial, active seats and pending invitations; view/download invoices; edit billing identity/address/tax details and optional invoice/billing email; change payment method, resolve failed payments, change plan and switch monthly/annual billing. **Only an Owner (including the Primary Owner) may cancel the subscription. Only the Primary Owner may request Organisation deletion.** No Billing Administrator role is introduced. An external billing email recipient gets invoice/payment communications but no product access.

- Before plan or billing-cycle changes, show the amount, effective date, and immediate/future charges. Notify all Owners of an Admin-initiated billing change; retain trust-sensitive provenance. Payment and billing details must not expose full sensitive card credentials. Member counts and price bands retain the established automatic active-seat rules.

- Where accepting an invitation changes the paid seat count/cost, the commercial consequence must be made clear to an authorised user; do not introduce hidden billing changes.

- Subscription/trial expiry warnings begin 14 days before expiry and are sent to Owner/Admin as mandatory transactional service communications in-app and by account email, independent of ordinary notification preferences. Recommended cadence: 14 days, 7 days, 3 days and 1 day before expiry, plus the expiry/restriction event if unresolved.

- Renewal/payment resolution should begin before the current paid term expires. A successful early renewal does not shorten the current term; the next paid term starts after the existing term ends.

## 3A.5 Commercial Account Lifecycle

Commercial lifecycle: Full trial → Paid → Restricted → Retention → Deletion. There is no post-expiry grace period.

- Cancellation is **Owner-only** (the Owner need not be the Primary Owner), requires fresh reauthentication and consequential-action confirmation. A cancelled subscription remains fully active until the end of the already-paid period and may be reactivated before expiry. Cancellation alone never requests Organisation deletion.

- If a trial or paid subscription reaches expiry without a valid renewal/subscription, the Organisation enters Restricted mode immediately rather than entering a grace period or being deleted.

- Restricted mode is read-only: permitted users may sign in, view existing project intelligence, search existing indexed information where available, inspect storage/file metadata and export permitted customer data.

- Open File remains available in Restricted mode when the underlying customer-controlled file/storage is itself accessible. Creative Work OS must not hold the customer's physical creative files hostage.

- Restricted mode stops normal editing, new Project creation, new/reconnected Work Space storage connections, Work Space metadata edits, Work Space storage-changing operations, permission changes, normal write/sync operations and AI actions that require new processing. It does not disable the Organisation's membership invitation flow.

- Owner/Admin retain access to Subscription & Billing; Owner retains the ability to export Organisation/Project intelligence according to the export rules.

- Owner/Admin may continue to send invitations while the Organisation is Restricted, and invitees may accept them normally. Newly joined Members receive the same Restricted-mode capabilities as existing Members.

- The invitation/joining experience must not reveal the Organisation's billing or subscription problem. All users see the neutral read-only state; only Owner/Admin see the underlying commercial reason and reactivation controls.

- When a Restricted Organisation is reactivated, billing is based on the current active Member count, including Members who joined during Restricted mode.

- Recommended MVP retention after entering Restricted mode: 90 days, with clear warnings before eventual Organisation deletion. Retention duration may later become policy/configuration rather than a fixed product constant.

- Reactivation restores the Organisation and its Creative Work OS relationships/context without requiring setup again. External storage credentials or files may still need reconnection if the external system has independently changed.

- Offline edits created before a device learns that the Organisation has become Restricted are preserved locally and remain pending rather than being discarded; they do not upload while the Organisation is read-only and may synchronise after reactivation, subject to normal conflict handling.

- Subscription cancellation, Organisation deletion and personal account deletion are separate actions and must never be conflated.

## 3A.6 Organisation Settings, Connections and Primary Ownership

**Organisation Settings** is accessed from Home by Admins and Owners. The accepted sections are **General · Connections · Subscription & Billing · Organisation Management** in that order; Organisation Management is visible only to Owners. Do not add a separate Roles & Permissions page: Member/Admin roles and membership live in **People → Manage Members**, Organisation Teams in **People → Teams**, and Project access in each Project.

**General and Organisation identity**

- Organisation Name is the only required Organisation-profile field. Present its label and current value first; the **General** area beneath it contains optional **Organisation Logo, Website, Contact Email, Phone Number and Address**. All fields are Owner/Admin editable. A General section is retained even when some optional fields are blank. No Organisation Default Time Zone setting is included; existing personal/event scheduling-time-zone rules apply instead.
- The Organisation Name is not a legal entity identifier and need not be unique. An ordinary rename is saved with field validation and no security reauthentication; its display updates across Creative Work OS without creating a new Organisation or altering memberships, Projects, physical files, connected-provider permissions or history. Optional logo upload/edits fail safely without discarding the remaining form. Legal entity name, tax details and payment information belong in Subscription & Billing rather than General.

**Connections (authorisation, not content management)**

- Organisation Settings → Connections is a **lightweight Organisation-managed provider account and authorisation-health page** for Owner/Admin. It shows connected service/account identity, service status and when attention or reauthorisation is required. It does not duplicate individual connected-file/folder pickers, real-storage operations or Project/Library source browsers.
- Individually authorised personal provider accounts remain distinct from Organisation-managed accounts and may be controlled through personal provider/account authorisation surfaces where supported. **Work Space, Organisation Library, Project Library and Project Documents** remain responsible for selecting and managing actual included files/folders/source relationships. An authorised provider account does not itself include content in a Project or grant Creative Work OS or underlying provider-file access to other Members.
- Expired tokens, provider permission changes and the departure of the authorising Member require an appropriate reauthorisation/recovery flow. Before disconnecting an Organisation connection, identify affected Projects/Libraries/sources, warn about temporarily unavailable content and require deliberate confirmation. Disconnect never deletes customer-controlled physical files; existing source identities and recoverable metadata are retained as established by the File Connection Engine. Reconnect only against verified identities, never guessed replacements. No Gmail/Outlook mailbox capture connections are introduced in MVP.

**Ownership governance**

- One designated **Primary Owner** exists at all times, with potentially several other Owners. The Primary Owner is an Owner designation, not a fourth Organisation role, not a new Project access level and not a claim about legal ownership of the studio. Existing Organisation Admins and Owners retain inherent Project Full Access.
- Any current Owner may initiate **Add Owner** for an active Member; the invited recipient must explicitly accept. Only the current Primary Owner may initiate **Transfer Primary Ownership**. The receiving active Member/Owner must accept, and the transfer completes atomically so exactly one Primary Owner remains. The former Primary Owner remains an ordinary Owner unless a separate authorised action changes that role.
- An Owner may voluntarily step down, with fresh reauthentication, provided the Primary Owner remains in place. A Primary Owner wishing to step down, leave or delete their personal account must first complete an accepted Primary Ownership transfer. **Only the Primary Owner may remove/demote another Owner** through an explicitly confirmed, freshly reauthenticated flow; the affected Owner's consent is not required for that privileged action. Removing Owner authority means a deliberate demotion to Member unless the Primary Owner explicitly selects the distinct Remove from Organisation action with its full offboarding consequences; never silently delete the personal account. Other Owners cannot involuntarily remove one another or the Primary Owner. Admins never control Owner status. If the Primary Owner becomes unavailable, use independently verified organisational recovery rather than allowing another Owner to assume that authority through a simple majority vote.
- Fresh **reauthentication** is required for ownership grants/changes, Primary transfer, Owner removal/demotion, voluntary Owner step-down, subscription cancellation and Organisation deletion. Verify through a password for password-based login, the applicable Google/Microsoft reauthentication flow for federated login, and an additional factor where enabled/required. Never assume every account has a password. Notify all current Owners when ownership is requested/changed and retain secure administrative audit history.

**Organisation deletion**

- **Only the Primary Owner** may request Organisation deletion; no majority or unanimous Owner voting workflow is required in this Primary Owner model. The request requires fresh reauthentication, typed Organisation Name, a clear impact/export explanation and explicit final confirmation. Notify all Owners. It is distinct from cancelling a subscription, leaving the Organisation or deleting a personal account.
- The agreed **30-day recovery period** begins when Organisation deletion is confirmed. During pending deletion, normal Organisation workspace writes and participation are suspended; provide the Primary Owner with a clear recover/cancel-deletion action and authorised data-export opportunity. Organisation content must not be prematurely purged during this window. On recovery, restore the Organisation and legitimate memberships/context, subject to fresh authentication/connection validation and the independent subscription state. No restoration may silently grant new permissions.
- After 30 days, Organisation-owned Creative Work OS data follows permanent-deletion and legally required retention policies; authorised accounts no longer enter the deleted Organisation. **Customer-controlled physical storage files/folders are never automatically deleted by deleting the Organisation.** Existing provider permissions continue to be governed by the provider. Explicitly distinguish this 30-day voluntary-deletion recovery period from the existing **90-day recommended Restricted-mode retention** after commercial expiry; one does not replace the other. If the Primary Owner is unavailable, exceptional verified recovery/closure is a separate process, never an Admin or ordinary-Owner workaround.

**Runtime and scope boundaries**

- Subscription & Billing remains actionable in Restricted mode so Owner/Admin can restore commercial service; other Organisation Settings writes observe read-only restrictions. Connection/ownership/security/billing/deletion actions require an online authoritative check. Pending-deletion recovery is a narrowly authorised exception to the write suspension. Offline or concurrent edits must not bypass role changes, reauthentication or deletion checks.
- General, Connections, Billing and Owner-only Organisation Management are the **complete Organisation Settings scope in MVP**. The personal Profile/Account experience is defined separately in Section 3A.7 with three areas; Organisation Settings does not duplicate it or create a Billing Admin, new general-purpose Primary Owner role, central file-management page or Organisation-wide Default Time Zone.

## 3A.7 Personal Profile & Account Settings (MVP; locked 16 November 2026, revision 3)

The global avatar leads to **Profile** with three areas: **Profile Information**, **Account & Security**, and **Preferences**. This is an individual account surface, not a substitute for Home → People or Organisation Settings. Profile completion is optional. The Member's own Profile Information and the Organisation's Member Details represent **the same current Member/profile information**, not two independent records.

- **Profile Information:** Optional profile photo, Name, professional Designation, Phone, and read-only Organisation-managed Extension, Employee ID and current Teams (where present). The sole verified **Email** is displayed as account contact information but changed **only** through Account & Security. Members edit their own ordinary fields; Owner/Admin manage professional/Organisation-maintained details according to Section 6. Profile photo/upload errors preserve the prior photo and other draft fields. Ordinary structured profile editing follows **Edit → Save / Cancel**, not autosave-per-field.
- **Account & Security:** Show the single verified **Email**, its verification state and **Change Email**; applicable password/provider sign-in management, secure recovery, and **Active Sessions** with session revocation; **Connected Services**; and the separate **Leave Organisation** / **Delete Account** actions. Password changes are offered only when the account has password-based credentials; Google/Microsoft users reauthenticate with their actual supported sign-in method. Email/security/session changes require online verification and appropriate recent reauthentication. Session revocation invalidates affected sessions, including on other devices, without disturbing shared records. Do not request a password from a provider-only account that has none.
- **Connected Services:** A lightweight list of accounts personally authorised for supported storage services, with status and Connect/Reconnect/Disconnect. Authorise accounts in context when adding accessible files/folders; reviewing/revoking personal authorisations occurs here. Sign-in with Google/Microsoft is **not** automatic Drive/OneDrive authorisation. Personal authorisations are independent from Organisation Settings → Connections. Disconnecting may require an impact warning for dependent shared sources; it never deletes physical files or silently converts the personal provider account into an Organisation account. A departed Member's loss of Organisation access must not delete surviving shared records.
- **Preferences:** **Appearance** offers Light · Dark · System Default; System Default follows the device's appearance. **Notifications** provides independent optional **In-app** and **Email** delivery/category preferences, subject to mandatory security, Organisation/ownership and transactional billing notices. User preferences are account-scoped and can synchronise across devices; work-surface View/layout preferences remain where they are used. Do not introduce separate Profile Time Zone, language, date/time-format or default-Project-view controls in MVP.
- **Account lifecycle:** **Leave Organisation** ends only active membership; **Delete Account** is available only to the holder with fresh identity verification and explicit confirmation. The Primary Owner must first complete Primary Ownership transfer. Neither action deletes Organisation-owned Projects/Notes/Tasks/Meetings or customer-controlled physical files; preserve necessary historical attribution and private-data boundaries. Account Email changes, departure and account deletion are never conflated with Contact records or Organisation deletion.
- **Security, restricted and offline:** Show neutral, safe failure states; do not grant rights based on an unsynced profile or stale cached session. Ordinary profile edits preserve recoverable local drafts and resolve concurrent same-field changes explicitly. Security-sensitive actions require connectivity. In Restricted mode, respect account-level recovery and authentication needs while keeping prohibited Organisation writes disabled. Account/profile settings do not grant new Project or provider-file access.

# 4. Home

Home is the landing context for the current Organisation and the current user within it. Home is not an ownership, sharing or permission boundary.

Home is deliberately calm. It is not a dashboard, activity feed, recent-items feed, setup checklist or customisable widget surface. The same underlying objects may appear contextually across Home, My Work, Projects, Search and Notifications without becoming duplicate copies.

## 4.1 Global shell

- Organisation identity is persistent across the product: optional Organisation logo/mark plus Organisation name. If no logo exists, show the name alone. Do not show a placeholder or setup prompt. Organisation identity is not an Organisation switcher and is non-interactive in MVP.

- Current-user identity is persistent and prominent: user name plus avatar. The avatar/menu provides **Profile** (with Profile Information, Account & Security and Preferences), optional **Help & Guides**, and **Sign out**; direct deep links or menu shortcuts to a subarea may be offered without duplicating the underlying settings. If no usable display name exists, fall back to authentication/provider identity and then verified Email with a neutral avatar/initial treatment.

- Notifications are a separate global control immediately before the user identity. The badge shows the unread Notification count, capped visually as appropriate (for example 99+). The avatar itself does not carry Notification counts.

- Offline is shown globally only when the device is offline. Do not show Online, Synced or routine Syncing states. Genuine conflicts or failures are surfaced contextually and may generate a meaningful Notification.

## 4.2 Home navigation and structure

- Home itself is the full navigation hub and does not display the persistent Home · My Work · Projects · Library navigation used on non-Home pages.

- Do not show the word Home as a visible page heading or Home navigation item on the Home page.

- Core Home destinations are always visible for every active Member/Admin/Owner: My Work · Projects · Library · People · Contacts.

- Organisation Settings appears as an additional Home destination for Admin/Owner only. It uses the same Home-navigation treatment as the other destinations; Members do not see it.

- The Home destination hierarchy/order is fixed in MVP. Users cannot hide, reorder or customise the information architecture. A future personal display-style choice (for example Standard vs Cards) may be added later without changing the underlying hierarchy.

- Home navigation is scale-independent: no destination counts, recent items, project thumbnails, favourites, status summaries, KPI data or dynamic content are added as an Organisation grows.

- New Organisations and newly joined Members use the same normal Home. Do not create a special onboarding Home, tour, setup checklist or role-specific Home layout.

- All five core destinations remain visible even when empty. Purpose, optionality and next actions are explained inside each destination through permission-aware empty states.

## 4.3 Ask / Search on Home

- Home provides a prominent combined Ask / Search entry. Search finds; AI understands. The user does not choose a mode before entering a query.

- Home Ask / Search searches and reasons over accessible Creative Work OS records and authorised connected-file context. It does not read, capture or search the user’s Gmail/Outlook mailbox or infer decisions from correspondence that exists only there. Appearing in Home Ask / Search never changes ownership or visibility.

- Ask / Search interactions and history are personal to the current user by default. Asking a question or receiving an answer does not create Organisation-visible content.

- Permission enforcement applies to the entire Ask / Search experience: suggestions, autocomplete, snippets, previews, AI sources/citations and final results must not leak currently inaccessible information.

- AI may use private and shared information together for a private answer. If an AI-proposed action would move information from a private source into shared workspace data, the confirmation must explicitly disclose that the resulting content will become shared.

- Persistent AI prompt chips/actions are not shown on resting Home. Suggestions may appear after Ask / Search is engaged.

- Ask / Search may understand a Project-creation request and navigate/prefill Projects → New Project, but does not directly create a Project from Home in MVP.

- In an empty workspace, Ask / Search must be transparent about the lack of source material and must not invent history or implied content.

## 4.4 Home role and state behaviour

- One Home architecture is used for Member, Admin and Owner. Role affects authorised destinations/actions, not the overall Home layout.

- Home always reflects the current known Organisation role. When a role change becomes known, stale controls disappear or appear without requiring sign-out/sign-in. Permission-sensitive cached UI must not briefly restore known-stale privileged controls.

- Restricted mode keeps the same Home structure. Display: "This organisation is read-only. You can still view and search existing work." Owner/Admin additionally receive Review subscription →, linking directly to Organisation Settings → Subscription & Billing.

- In Restricted mode, Search remains available. AI actions requiring new processing explain the limitation when invoked rather than disabling the combined Ask / Search entry.

- Offline and Restricted are independent states and may appear simultaneously: Offline remains the global connectivity state; the read-only message remains the Organisation state.

- Disconnected storage integrations do not hide, disable or badge Home destinations. Problems are explained in the affected destination/object and may generate a Notification when meaningful.

## 4.5 Organisation Settings boundary

- Organisation Settings is Organisation configuration/administration with **General · Connections · Subscription & Billing · Organisation Management**; Organisation Management is Owner-only, and Primary Owner-specific actions are shown only to the Primary Owner.

- Members, Invitations and Former Members remain under People → Manage Members. Teams remain under People. Project access remains inside the relevant Project.

- Admin and Owner use one Settings architecture but see only sections/actions they are authorised to use. Owner-only actions/sections are hidden from Admin rather than displayed disabled.

- Organisation Settings remains reachable in Restricted mode and while offline. Individual actions enforce their own requirements: Subscription & Billing remains actionable in Restricted mode; connectivity is required for security/commercial/external-provider actions such as billing transactions, ownership transfer, Organisation deletion, invitations/removal, permission changes and connection/reconnection. Locally safe settings may be viewed and, where appropriate, queued for later sync.

## 4.6 Home exclusions

- No Needs Attention section. Meaningful changes/alerts belong to Notifications; unresolved conditions remain authoritative in their affected destination.

- No greeting, welcome message, date/time widget or profile-completion prompt.

- No counts on Home destinations. Notification unread count is the deliberate exception because it belongs to the global Notification control.

- No recent projects/files, activity feed, KPI charts, personal task/schedule/meeting summaries, lifestyle widgets or arbitrary cards/widgets.

- No direct + New Project action on Home. Project creation path is Home → Projects → New Project.

## 4.7 Optional Help & Guides (MVP)

- **Help & Guides** is a consistent, non-blocking entry in the current-user/avatar menu, not a Home destination, Organisation setting, first-run splash, mandatory checklist or global navigation tab.
- The help experience provides a short **Getting Started / Quick Start**, searchable feature guidance and context-linked **Learn more** from more complex work surfaces. Show role-relevant guidance: Organisation creators need Projects/storage/invitations/permissions; invited Members need My Work, Projects, Tasks/Schedule and safe Search & AI use. Help content cannot unlock permissions or require completed steps before entry to Home.
- Sign-in, verification and recovery screens may link to relevant public, non-confidential help. The help content must describe the shipped capability level accurately (including the MVP limitations of AI, storage-provider access, offline operations and external calendar connections). A user may reopen help at any time.
- A basic Ask / Search product-help response may use maintained, version-appropriate help content and link to the relevant guide. Do not invent instructions, product features, or controls; ordinary deterministic navigation/help remains accessible when AI processing is unavailable.

## 4.8 Permission-checked Deep Links and Copy Link (MVP)

- Direct links remain available for stable, authorised Creative Work OS destinations/records (for example Projects and their destinations, Tasks, Meetings and Project Notes). Use consistent contextual **Copy Link** actions where a stable destination exists; neither copying nor sending an OS link changes Project membership, record sharing or external file-provider access.
- A signed-out recipient authenticates before destination metadata is exposed, then reaches the requested item only after current Organisation and object permissions are revalidated. A recipient with no legitimate access receives a neutral unavailable/no-access state and safe navigation; no publicly readable share-by-link, guest Project access or automatic request/grant-access workflow is added to MVP.
- A Creative Work OS link to a file reference opens its authorised product context. Opening the actual physical file still requires independently valid provider/file-system access. Revocation, Trash, account sign-out, navigation history and stale cache states must not revive old protected content.
- Private personal Boards and AI conversations do not gain sharing capabilities from this generic Copy Link convention; no user-visible shared Board/conversation links are introduced in MVP.

# 5. My Work

My Work is the personal workspace. Its automatic views represent records that require or meaningfully involve the current user; **Boards are an additional user-curated personal view** of any accessible eligible Creative Work OS record, whether or not the user is assigned to it or the record appears in My Projects.

Primary sections, in order: **My Projects · Boards · Tasks · Schedule · Meetings**, followed conditionally below a divider by the collapsible **Pin** sidebar section only when the user has at least one eligible pinned item. My Projects remains the default My Work destination.

- My Projects shows Projects where the user is meaningfully involved, not merely everything they are allowed to view. Admin/Owner role-derived Full Access to every Project does not, by itself, make every Project appear in My Work.

- My Projects is a filtered personal view of the shared Projects hierarchy defined in Section 8.3. It shows only branches containing at least one Project that currently belongs in the user's My Projects view; empty branches are hidden. It does not create a separate personal hierarchy.

- Tasks include direct assignments, dynamic Team assignments and standalone Tasks involving the current user. Project access alone does not place every Project Task in My Work.

- **My Work → Schedule → Calendar** includes standalone Events/Meetings created by the current user, invited Events/Meetings and applicable Organisation-wide Events; Project access alone does not place every Project Event/Meeting in the personal Calendar. **My Work → Schedule → Reminders** independently includes reminders owned by or deliberately addressed to the current user, filtered by current privacy/permission rules.

- Meetings includes upcoming and historical Meetings where the user is Organizer or an invited participant individually or through a Team. Project access alone does not place every Project Meeting in My Work.

- **Boards** are multiple private, personally arranged reference spaces with optional sections and cross-Project/Organisation content; see Section 5.2. Adding a Project or Task to a Board does not add it to the automatic My Projects/Tasks lists or make it assigned.

- **Pin** is a conditional collapsible sidebar section integrated directly into the persistent personal-work sidebar for deliberately pinned durable workspace objects (rendered only when at least one pin exists; no standalone Pinned page and no empty-state placeholder).

- Meaningful involvement ending removes a Project from My Projects even if the user still has legitimate access to it through Projects. Access loss removes it from My Projects and every other protected surface according to Section 22.

- Archived or trashed Projects do not appear in normal My Projects. A restored Project may reappear when it is accessible and the user is meaningfully involved.

- Project creation belongs to Projects, not My Projects. The normal creation path remains Home → Projects → New Project.

The **automatic** My Work views show involvement, not everything the user is allowed to see. Personal Boards are deliberately curated exceptions and do not change automatic inclusion or permissions.

## 5.1 Pin (Conditional Sidebar Section)

The **Pin** section (backed by personal Pin records) is integrated directly into the persistent personal-work sidebar below Meetings—there is no standalone Pinned workspace page, dashboard or ownership boundary, and no "Quick Access" heading. When the user has zero pins, no Pin heading, divider, empty state, placeholder or reserved space is rendered.

- Pinnable MVP objects: Project · Work Space File · Work Space Folder · Project Library item · Organisation Library item · Project Document.

- Do not pin Tasks, Notes, Meetings, Schedule Events, Reminders, People, Teams, Contacts or Boards in MVP. These are operational, time-sensitive or already have stronger dedicated navigation/discovery paths.

- Action: "Pin". Once pinned, the corresponding contextual action becomes "Unpin"; inside the sidebar Pin contextual menu, include "Unpin" and "Copy Link" where eligible.

- Pins are personal, never change object permissions/location, and the same underlying object may be pinned only once per user. Pinning the first item immediately reveals the divider and Pin section; unpinning or losing access to the final item immediately removes the entire Pin section.

- Pin ordering is personal (newly pinned items appear at the top; drag-and-drop and keyboard reordering persist across navigation, reload and restart). Rename/move of the underlying object updates the existing pin when the object remains confidently identifiable. For connected Work Space files/folders, the pin must follow the same no-guessing identity rules as the File Connection Engine and must never retarget to a guessed storage object.

- Access loss removes the pin immediately. Trash/delete removes the pin permanently; restoring the object does not restore the old pin.

- No standalone Pinned page, empty-state placeholder, folders, groups, Sort/Filter controls, metadata subtitles, thumbnails, widget engine, resizing system or arbitrary dashboard layout is required.

## 5.2 Boards — Personal Reference Organisation (MVP)

**Purpose and boundary.** `My Work → Boards` contains multiple **private, personal Boards**. A Board is a user-arranged view of **existing accessible Creative Work OS records**, not a Project-owned object, file-storage system, Task system, whiteboard, shared collaboration space or alternate source of truth. **Boards may not reference other Boards.** Project Boards and Board sharing are not in MVP. A Board may include records from multiple accessible Projects and Organisation-level content, including Projects, Work Space files/folders, Project Documents files/folders, Project Notes, Tasks, Schedule Events, Meetings, Project Library resources, Library resources, Members, Teams and Contacts. New stable record types can join the common reference mechanism without a new Board-specific permission model. Temporary UI pages, arbitrary destinations, saved views and commands are not linkable items. An underlying Meeting shown in both Meetings and Schedule remains a single identity, not two Board record types.

**Record and placement identity.** Each Board owns its Name, optional plain-text Description, layout preference, ordered section definitions, ordered unsectioned placements, and ordered placements within each section. Each placement points to a stable **source-record identity and its original context**; it does not copy its content, file bytes, contact information or access rights. A physical file intentionally included as *different Work Space and Project Documents records* can be separately referenced by those identities; never merge those section records based only on matching path/name. The same source-record identity is permitted **once in each section and once unsectioned** within one Board, and in any number of different sections or Boards. A duplicate Add in the same destination is not created. Dragging **moves** one placement (never copies); a drop on a destination already holding the same identity is rejected without changing either placement. Copying the placement to another section is achieved by Add Items, not ordinary drag.

**Create and maintain.** `+ New Board` opens the Board page directly with focused inline Name and optional Description. A nonblank Name is required before the Board becomes a durable named entry; no forced setup dialog, Save button or mandatory initial section. Preserve substantive untitled content/arrangement as an account-scoped local draft until the user names or explicitly discards it; an untouched unnamed Board must not clutter the Boards listing. Names and descriptions can be edited inline and autosave. Empty valid Boards are allowed. `+ Add Section` creates an inline-named section, autofocus and autosave on valid Name; an untouched/empty-name section is discarded. Sections are optional; unsectioned placements are always permitted and display without a visible heading. Sections can be renamed, collapsed/expanded and reordered; individual cards can be reordered and moved between sections and the unsectioned area.

**Board actions and Undo.** Board list/context menu: Rename, Duplicate, Delete. Duplicate is immediate and makes an independently editable Board containing the same layout, section structure, placements and references; **never duplicate source records or file bytes**. Use a distinguishable default name, e.g. `Name (Copy)` with collision-safe incrementing. Remove card removes only that placement, with Undo. `Remove Section` immediately removes the section **and all placements in it**, with Undo; moving desired items elsewhere first is the user's choice. No removal-choice dialog. Undo restores exact section order, collapse state and placements; restoring must not silently create illegal same-destination duplicates if intervening edits occurred. Deleting a Board removes only the Board organisation, not linked records; support immediate Undo and appropriate personal Trash/recovery. Reordering and other safe Board edits should be undoable where reliable. Direct Edit/Delete/Duplicate of *source* records is not a Board card operation.

**Layouts and cards.** Each Board supports **Stacked (default)** and **Grid** layouts, saved per Board. Stacked = full-width sections arranged vertically; cards wrap responsively within each. Grid = sections side by side that **wrap into additional rows** as width runs out (no required horizontal pagination/scrolling). Section order is preserved left-to-right then top-to-bottom in Grid. Unsectioned cards appear first without heading in either mode. Changing layout never changes placements or order. Sections are collapsible. There is **no List layout in MVP**, infinite canvas, manual card sizing, card presentation toggle, Quick Preview, sketching, arbitrary positioning or visual-design editor. Compact metadata versus visual thumbnail presentation is chosen automatically according to available source previews. Clicking a card navigates to its original record, and returning restores Board scroll, layout and section-collapse context where practical. Desktop cards drag from their surfaces with click/drag disambiguation; touch and keyboard alternatives are required.

**Adding records.** Board-level `+ Add Items` targets the unsectioned Board; each section has its own discoverable `+ Add Items` targeting that section. Both use a **universal permission-aware Search + Browse picker** with multiselect, persistent selection across browsing, contextual source/Project identification and no Recently Accessed feed or default all-record dump. Search spans eligible accessible records; browsing uses these twelve named sources: **Projects · Work Space · Project Documents · Project Notes · Tasks · Schedule · Meetings · Project Library · Library · Members · Teams · Contacts**. Browsing preserves the respective original section organisation wherever practical, adapted for selection only. In Work Space/Project Documents, preserve Project/connected-root/real-folder structures, allowing multiple Projects/folders expanded at once; search can still span accessible Projects. Selecting a folder selects **the folder itself**, never its descendants; navigating/expanding is separate from checkbox selection. Access/availability and already-present-in-target state are shown before confirmation. From any eligible source record, `⋯ → Add to Board` uses **Board** (required selection) and **Place in** (default unsectioned) fields; it does not open the universal picker. If no Boards exist, offer New Board through its direct-creation flow. The source record remains unchanged.

**Board listing.** Show simple list of Board names with `+ New Board` and `View ▾`; no Board thumbnail tiles or automatic starter Boards. Default sort **Name A–Z**; alternatives **Name Z–A, Last edited (newest first), Custom order**. Dragging Boards in the listing switches to Custom order, which is saved personally. `View ▾` combines sort and optional detail visibility: **Description hidden by default**, **Last edited visible by default**; Name is always visible. Preferences persist per user and are independent of sorting. `Last edited` changes on direct Board organisational/metadata changes, **not** when a linked source record changes. A description can be hidden in the list while remaining intact on the Board.

**Privacy, permissions, states.** Boards are private to the current user and scoped to that user’s current active Organisation, even for Admin/Owner; referencing a Team or shared Project does not share the Board, change membership, grant file access or alter the source's permissions. Every card, picker result, thumbnail, deep link and Search/AI use must recheck **both** Board ownership and source-record/provider permissions. If a source is deleted/trashed, temporarily disconnected or becomes inaccessible, **retain its placement** for restoration but expose only an appropriately neutral unavailable placeholder when identity itself is restricted. Reconnection/restoration only uses the same verified record identity; never guess a replacement file. Users may remove unavailable placements. Offline changes/drafts must be preserved and synced safely; concurrent edits must not silently overwrite one another. Boards do not appear in another Organisation on exit/switch; account-deletion, export and stale-access rules apply. Boards contain no independent notifications, comments, shared collaboration, assignments or source-record lifecycle actions.

**Pinned boundary.** Pinned stays a flat, narrow quick-access list of previously specified durable records, with its existing removal-on-access-loss behaviour. Boards are a richer private arrangement of *any* eligible record, retain unavailable placements and can reference the same record as a Pin. No automatic synchronisation of Board membership with Pinned.

# 6. People & Teams

People is the Organisation's **internal** human structure, reached from Home. It has **Members** (default) and **Teams** tabs. It must not be combined with Home **Contacts**, which is the shared external-contact directory. The same name/email may independently exist as an internal Member and external Person Contact: no identity link, conversion, profile sync or automatic merge is created.

## 6.1 Members

- Active Members have stable membership identities independent of displayed names, their one verified account Email, external Contact records and sign-in credentials. Organisation roles are **Member · Admin · Owner**; a person may have no Teams or belong to multiple Teams.
- Normal Members browsing is alphabetical and searchable. Each row has name/avatar and optional professional **Designation**; optional `View` controls may be used without cluttering the basic list. Members are never duplicated because they belong to several Teams.
- Member Details contains **Name**, **Email** (the account's single verified address), **Designation** (optional), **Phone** (optional), **Extension** (optional), **Employee ID** (optional), and current **Teams** when any. The same authoritative profile data appears in the Member's own Profile Information; do not maintain a second duplicate profile. The Email is visible to active Organisation Members, but **only its account holder can change it**, in Profile → Account & Security after verification; it is not an ordinary Member Details editable field. Members can edit their own ordinary Name/Designation/Phone and profile photo. Owner/Admin may edit ordinary Member professional information and Organisation-maintained Extension/Employee ID and manage Team membership in People → Teams; Employee ID is visible to all active Organisation Members. Changes to displayed information cannot alter identity, attribution, permissions or participation.
- Duplicate display names are allowed. The account holder's verified **Email** change follows Section 3A.1 without silently changing the underlying membership, Teams or Project access or merging different accounts.
- **One Primary Owner, multiple optional other Owners.** Any Owner may initiate Add Owner, with acceptance by the active recipient. Only the Primary Owner may Transfer Primary Ownership (recipient acceptance required) or remove/demote another Owner with reauthentication; other Owners can voluntarily step down with reauthentication. The Primary Owner must transfer their designation before leaving/stepping down, and verified recovery is needed if unavailable. Owner/Admin may promote Member to Admin and demote Admin to Member. Ordinary Member/Admin management remains under People; Owner governance lives under Owner-only Organisation Management.

## 6.1.1 Membership Administration and invitations

- Owner/Admin alone see **People → Manage Members**, with **Members · Invitations · Former Members**. Ordinary Members cannot browse the Organisation-wide Former Members directory; historic attribution remains visible inside records they are otherwise authorised to view.
- Invite by email only; new invitees and returning Former Members join as **Member**, without role selection or automatic restoration of former Team/Project permissions. Invitations are tied to the verified invited account email, need connectivity and have Resend/Cancel controls. Duplicate pending invitations, invitation of an already-active Member and duplicate historical memberships must be prevented. A pending invitation uses no paid seat; accepted active membership does. The invitee must leave any other active Organisation before accepting (MVP one active Organisation per account).
- **Pending invitees are not active Members.** Until acceptance they appear only in Manage Members → Invitations, not Member browsing, Team membership, Project Team/Access, Task or Schedule participant/assignment pickers. Invitation does not preassign Teams/Projects.
- **Former Members** retain their historical membership identity and contributions. When the *same account* accepts a returning-member invitation, reactivate the existing historical membership as Member; do not invent a new identity. Different verified accounts are independent by default, with no automatic identity linking or history transfer. Rejoining never silently restores earlier Admin/Owner status, Team memberships, Project Team membership, Project Access, old Task assignments or future Meeting participation. The Employee ID may be retained until an Admin/Owner deliberately changes it.
- Owner/Admin use **Remove from Organisation** for Members/Admins; active users may **Leave [Organisation Name]** themselves. These actions revoke active Organisation/Project access and Team/Project participation, preserve shared work and historical attribution, and do not delete the account. Owner/Admin receive a single appropriate offboarding notice, without broad notification noise; the Primary Owner transfer safeguard applies where relevant. Former Members are absent from ordinary active person selectors.

## 6.1.2 Offboarding and work continuity

- Individually added Project Team participation and Team-derived involvement end on removal/leave. Task history, Meeting history, shared Notes, Projects, actual provider files and creator attribution remain; no silent deletion, reassignment or cancellation.
- On unfinished Tasks, remove the departed person's individual assignment: if they were sole assignee, leave **Unassigned**; with multiple assignees, preserve the rest. Dynamic Team-derived Task responsibility recalculates from current active Team membership; completed Task provenance remains.
- Preserve future Meetings/Schedule records and Agendas. Remove the departed person from active internal participation where appropriate, flag future items needing organiser/required-attendee review, and offer links for deliberate handling. Do not silently reschedule, cancel, change organiser, reassign responsibilities or send/cancel external calendar invitations. Offboarding confirmation can summarise affected work and access without becoming a multi-step reassignment wizard.
- Personal Boards do not become Organisation-owned or Admin-visible on departure. Revoked permissions propagate to My Work, Projects, Search/AI, Notifications, deep links and cached representations as defined elsewhere. Offline drafts follow the existing access-invalidated recovery rules.

## 6.2 Organisation Teams

- Teams are reusable Organisation-wide collections of active Members, such as Architecture or Interiors. **Name is the only required field; zero Members is valid**. There is no Team Lead, Team role hierarchy or Team-based administrative authority. A Member may belong to any number of Teams or none.
- **Owner/Admin** create, rename, add/remove Members, archive and restore Organisation Teams. Team member selection is searchable and multi-select; Teams themselves are discoverable on People → Teams. Team changes are not permission management for unrelated Projects.
- An Organisation Team may be **linked live** to multiple Projects through Project → More → Team. New and departing Organisation Team Members automatically gain/lose that Team's Project Team involvement and corresponding Team-derived **View/Edit** Project access (not Full Access). A Member already present through another linked Team or an independent individual path stays involved through those other paths. The Team may be linked while empty; later additions inherit the link's chosen access.
- A single Organisation Team membership change can affect several Projects and Team-assigned Tasks/future Schedule items. Show a consolidated **impact summary** identifying important Project-access and responsibility changes. Where helpful, offer to retain an individual departing Team Member separately on affected Project Teams, with deliberate Project Full Access authorisation; do not prompt Project by Project or silently preserve inherited rights.
- Archiving a Team preserves historical relationships but disables its active membership-derived participation and access; use an impact-aware confirmation. **Restoring a Team does not silently reactivate its former Project links, Project Access, Task or Schedule assignments**: deliberate reconnection/assignment is required. Team name changes do not break stable relationships. Deleting a Project Group does not delete an Organisation Team, and an Organisation Team is not a folder or file permission.

# 7. Contacts & Project Contacts

Home → Contacts is an Organisation-wide **external professional directory**, designed to feel as straightforward as phone Contacts, not a CRM or identity graph. It has two tabs: **People** (default) and **Companies**. All active Organisation Members can view, create and edit normal shared Contacts, including archived ones; the directory is not Project-private. Internal Home → People → Members is a distinct system; same-name or same-email records in Members and Contacts remain completely independent, without automatic linking, conversion, merging or contact-field synchronisation.

## 7.1 Person and Company data

- A **Person Contact** requires **Name**; optional **Designation** (professional job title), **Company** reference, email address(es) and phone number(s). A Person can exist without a Company. A **Company Contact** requires **Company Name**; optional **Description**, website/domain, general email, phone and address. Do not globally classify Companies as Client/Consultant/Contractor; those are Project-specific Roles.
- **Person Contacts represent Company-contextual professional records, not lifetime identities that travel between employers.** If a person changes Companies, create a **new independent Person Contact** with the new Company; leave the old record, its former Company and its Project history intact. Do not link old/new Person records, transfer Project associations, copy Company-specific details, auto-archive the old record or introduce a special `Create Contact at Another Company` action. Identical names/emails can legitimately coexist across Company contexts. Changing the Company on an existing Person Contact is for correction of an erroneous entry, **not** an employment change; any correction affecting existing Project displays requires an explicit impact indication and must not silently rewrite historical Project context.
- Person and Company are separate, independently archived Contact records, connected by an **optional explicit Company association**. A Company Details page displays People currently associated with that Company, their Designations and the Company's own directly associated Projects. Archiving a Company never automatically archives its People or removes their Company association. A Person whose associated Company is archived shows that Company's name and **Archived** indicator, with a link to Company Details. If the Person has a different current Company-contextual record, the old association stays with the old Person record.
- Person's Company picker uses searchable autocomplete of existing Company Contacts. A nonmatch offers explicit **`+ Create New Company`** (Company Name prefilled; other Company fields optional); merely typing does not create/link a Company. Creating a Person through Company Details → `+ Add Person` preselects that Company. A newly entered Company created *inside* Person creation is **provisional** until the parent Person is saved: cancel discards both unfinished records, and confirmation saves both together. A standalone `+ Add Company` saves independently. The creation flow discloses that these are shared Organisation Contacts. Archived Companies do not appear in normal new-association results; a matching archived Company may be identified with Archived status and **Restore** action, but must be restored before being selected for a new Person.
- No bulk Company → Add People action, `Save & Add Another`, Company-level industry CRM profile, employment-history graph or automatic Contact-to-Member association in MVP.

## 7.2 Duplicate detection and merge

- During creation, show **possible existing Contacts** unobtrusively before saving. Exact Person email is a strong suggestion signal, but name or email alone never authorises merging or blocking creation: shared/reassigned email and different Company contexts are possible. Company name/domain can suggest an existing Company; never auto-merge. `Use Existing Contact` reuses that Contact, including when the flow was launched from a Project.
- **Owner/Admin alone merge genuine duplicates**, with preview, conflicting-field and Project Role review, explicit confirmation, preserved independent Project associations/provenance and no silent loss. A Person can be merged only with a genuine duplicate **in the same Company context**; never merge different-Company Person Contacts merely because they share a name/email. A genuine duplicate Company merge preserves all its People references and direct Project associations; it never automatically merges individual People. If both duplicate Contacts occur on the same Project, reconcile duplicate relationships and conflicting Project Roles explicitly.
- All Members may flag suspected duplicates for Owner/Admin review. No globally enforced unique name/email rule, automatic member-contact identity match or broad CRM deduplication workflow.

## 7.3 Project Contacts and Project Roles

- **Project → More → Contacts** contains a flat **People** section first (`+ Add Person`) and a separate **Companies** section second (`+ Add Company`); People do not nest under Companies. A Project Contact is an **explicit direct association** between this Project and a shared Person or Company Contact. Adding a Person never automatically adds their Company; adding a Company never automatically adds its People. Each Contact is shown at most once per Project per record identity; separate same-name/different-Company Person records may both be added.
- Each direct Project-Contact association may have an optional **Project Role**: free text, independent per Project and distinct from a Person's professional **Designation** and their Company association. Show Project Role prominently in Project Contacts, with Name, Person's Designation and Company secondary. `⋯ → Edit Project Role` changes only that Project's association. Suggestions from previously entered Roles are permitted but no mandatory role catalogue.
- Search Project Contacts by names, Company, Designation and Project Role; filter by multiple **Project Roles** and by **Company**; sort by **Name (default)** or **Project Role**. Filters apply to both People and Companies, suppress empty sections and preserve browse position/filters when returning where practical. A Project View user sees read-only Contacts; **Project Edit/Full Access** can add/remove direct Project Contact associations and edit their Project Roles. Removal dissociates only this Project, never deletes/archives the shared Contact, with immediate Undo where safe.
- Add Person/Company chooses an existing shared Organisation Contact or offers inline Create New Contact. Creating from a Project must say **“This Contact will be saved to your Organisation's shared Contacts directory and added to this Project.”** Finish with **Create & Add**, not a Project-private or Project-only record. Duplicate suggestions may reuse an existing Contact. Contact creation/editing as shared-directory data follows Organisation Member rights, while the Project association follows Project Edit/Full Access rights.
- **Projects Associated** on a Person or Company Contact Details page shows **only that record's direct Project associations**, each Project name and Project Role, and **only Projects the viewer currently has permission to access**. A Person does not inherit Company Projects, nor vice versa. Opening a listed Project goes to that Project's Contacts. Project archive/deletion does not erase shared Contacts independently linked elsewhere.
- Project Contact identity and Project Role history must remain intact even when a Contact is archived; an archived Contact stays visible in existing Project Contacts with **Archived** status. Eligible Project editors may continue editing its Project Role/removing the Project association; no new Project associations until the Contact is restored. Existing Company-contextual Person records are never automatically reassigned to a new Company on career changes. External Contacts never receive Creative Work OS access merely from being a Project Contact or Calendar invitee.

## 7.4 Directory lifecycle and permissions

- All active Organisation Members may **create, view and edit** ordinary details of both active and archived Person/Company Contacts, and **restore any archived Contact**. Edits to archived Contact details do not automatically restore it. Shared edits affect the shared record; a brief inline notice can clarify Organisation-wide visibility without a disruptive confirmation for ordinary edits.
- **All Members can archive an unused Contact.** Unused Person = no direct Project associations. Unused Company = no direct Project associations **and no associated People**, including archived People. **Owner/Admin can archive any Contact**, including one with dependencies, with impact-aware confirmation that associated People/Projects remain. Archiving a Company does not archive its People; archiving a Person does not archive its Company. Archived Contacts remain viewable where already associated, but leave normal active pickers and ordinary active directory results; archived records can be found through deliberate archived browsing/search. Restore makes a Contact eligible for new associations; never automatically reinstates a removed association.
- **Only Owner/Admin can permanently delete**, and only where safe: a Person with any direct Project association cannot be permanently deleted; a Company with any direct Project association or associated Person Contact cannot be deleted. Prefer Archive where history or dependencies exist. Deleting an otherwise unused Contact makes any personal Board reference unavailable but never deletes a Board or another shared record. Contact merges and permanent deletion retain trust-sensitive provenance.
- A cancelled new-Contact form creates nothing. If a provisional Company was entered inside Person creation, cancellation discards it with the Person draft. Provide reliable Undo for immediate qualifying reversible creation/removal operations without deleting Contact/Company records already relied upon elsewhere. Creator identity is not an extra permission restriction on ordinary unused-Contact archiving.

# 8. Projects & Project Context

A Project can begin with Project Name only. Everything else is optional and may emerge through use.

- Any active Organisation Member, Admin or Owner may create a Project in MVP.

- Storage connection is not required inside the New Project form. After creation, the normal Project landing destination remains Work Space. If no sources exist yet, the user may Add Files, Add Folder, create a real folder at a chosen storage location, or continue without connecting storage.

- Normal Project creation path: Home → Projects → New Project. Do not expose a direct New Project action on Home.

- Project creator receives Full Access automatically. Every Admin and Owner also has inherent Full Access through Organisation role.

- A Project belongs to the Organisation, not to its creator. Creator identity is provenance, not permanent ownership. If the creator leaves or is removed, the Project remains; existing access paths remain; no Project-ownership transfer workflow is required.

- If a former creator later rejoins, old creator-derived Full Access is not silently restored; normal reactivation/access rules apply.

- A Project may have an optional representative image for recognition in Project browsing. There is no separate Project Description field: editable project narrative/brief lives only in Overview → About. My Projects rows show a thumbnail, Project name and contextual overflow action, not an About excerpt or description line.

## 8.1 Overview knowledge base

Overview is one vertically flowing Project knowledge page, distinct from the separate Project Dashboard. Its sections are **About · Project Notes · Project Documents**, in that order. Notes and Documents have focused **View all** experiences within Overview; they are not separate primary Project destinations. Team and Contacts are under Project → More.

- **About** replaces the former structured **Project Information** fields and the separate Project Description. It is one optional, unstructured rich-text body for the Project brief/context. Basic headings, bold/italic, bullets/numbered lists and links are supported; no fixed/custom fields, form builder, or duplicate description. About is edited only at Project → Overview → About. Enter Edit, modify content, autosave safely, and use **Done** to exit. Show local/sync state and preserve unsynced or conflicting edits rather than silently dropping them. An empty About shows a quiet instructional placeholder. Short About displays in full; longer About is collapsed with **Show more / Show less** while reading; editing always exposes all content.

- **Project Notes preview:** up to five Notes ordered by last edited, newest first, displaying Title and an optional, personally hideable Last edited date. All Categories, including uncategorised Notes, participate. **View all** opens the full Notes list within Overview.

- **Project Documents preview:** up to five visible top-level entries from the independently connected Project Documents sources: actual folders first A–Z, then individual/root files A–Z. This is not a recent-files list, and it does not expose an expandable tree in the Overview preview. Choosing a folder opens the focused Documents browser at that real folder; choosing a file opens it where authorised. **View all** opens the full Documents browser within Overview. Identically named items from different storage sources remain distinguishable without inventing virtual folders.

- Empty Notes/Documents sections provide restrained guidance and creation/connection actions only to authorised editors; Project View access remains read-only. About/Notes/Documents navigation preserves context when returning where practical. No Overview element silently bypasses provider file access. Refer to Sections 9 and 13 for each area's distinct model.

## 8.2 Project Team, Organisation Teams and Project Groups

Project → **More → Team** has separate sections, in this order: **Members** (`+ Add Members`; **only people individually added to Project Team**) and **Teams** (`+ Add Team`; live-linked Organisation Teams, expandable to show current members/counts). A **Groups** section (`+ New Group`) is hidden until the first Project Group is created. Members shown under linked Teams need not also appear under the individual Members section; an individually added person may appear in both sections because the paths are distinct. Individual Member rows may show their current Organisation Team affiliations as secondary context.

- **Adding an individual Member to Project Team grants Project access in the same flow:** choose View, Edit or Full Access; **Edit is the default**. **Adding an Organisation Team** links it **live** and grants its current/future Members **View or Edit only; View is the default**. A Team is never granted Full Access. An empty Organisation Team can be linked and begins conferring access as active Members join.
- **Only users with Project Full Access** can add/remove an individual or linked Team or grant/change Project access. An individual's separately granted explicit Project permission **overrides** Team-derived View/Edit even if it is lower. If several linked Teams contribute permission, highest Team-derived level wins. Admin/Owner inherent Full Access supersedes all. Project file provider permissions remain independent.
- Organisation Team additions/departures propagate across every Project to which that Team remains actively linked; losing one Team path must **not** remove an individual who remains via another Team, an individual Project Team addition or another legitimate access path. No per-Project Team-member exclusions or optional synchronisation toggles. Show effective access and access source clearly enough to avoid making an inherited View appear as an individual grant.
- **Project Team membership, Project Access and Project Groups are related but distinct.** A person may have independent access through **Manage Project Access** without appearing in Project Team. Adding someone to Project Team must not overwrite a prior independent explicit permission with its default; removing a Project Team relationship must not silently revoke a separate independent access grant. Removing a linked Team eliminates that Team's contribution only. An individual that remains only as an independent access recipient is not displayed as a Project Team Member.
- **Project Groups** are manually maintained sets of Members already involved in that Project Team. They may overlap, are not Organisation Teams, have no Group Lead/role or permissions and do not grant access. Edit/Full Access may organise Groups; adding someone to a Group never adds them to Project Team. If a Member ceases to be involved in Project Team through every path, remove them from its Groups without destroying old Task/Meeting history. Removing a Group does not remove people or revoke access.
- Organisation Team archive disables that Team's active linked Project involvement/access; its restored Organisation Team must be deliberately relinked rather than silently reinstating old Project rights. Team membership and archive impact summaries must warn of important Project access and Task/Schedule consequences. Team-linked access is distinct from special Task assignee / Schedule participation rights and from provider file authority.

## 8.3 Shared Project Hierarchy

Projects may be organised in one shared Organisation-wide hierarchy with at most two optional grouping levels:

Section → optional Subsection → Project

- A Project may sit directly inside a Section or remain Ungrouped.

- A Project has one organisational location at a time. The shared hierarchy does not duplicate the same Project into multiple Sections/Subsections.

- Owner/Admin may create, rename, reorder and remove shared Sections/Subsections.

- A user with Full Access to a Project may move that Project into an existing Section/Subsection or to Ungrouped. Reorganising a Project does not change Project access, Project Team membership, ownership or permissions.

- Removing a Subsection does not delete its Projects; its Projects move to the parent Section.

- Removing a Section does not delete its Projects; its Projects become Ungrouped.

- My Projects inherits this shared hierarchy and filters it to the current user's meaningful-involvement Projects. My Projects does not maintain separate personal Sections/Subsections.

- On Project restore, return the Project to its previous hierarchy location when that location still exists. If not, use the nearest surviving parent; otherwise place it in Ungrouped.

## 8.4 Full-Project working context

The Project header presents the Project identity and a prominent **Project Dashboard** control beside the Project name. Project Dashboard is a separate Project-level intelligence surface, not another normal destination/tab.

The normal Project working destinations are, in order:

**Work Space · Overview · Project Tasks · Project Schedule · Project Meetings · Project Library · More**

- **Work Space** remains first and is the normal default when a Project is opened without a more specific destination.

- A valid deep link to a specific Project destination/object is respected and does not force the user through Work Space first.

- **Project Tasks, Project Schedule and Project Meetings** are Project-scoped views into the same underlying Task, Schedule Event and Meeting systems defined elsewhere in this specification. They are not duplicate Project-only object systems.

- **Email is not a Project destination in MVP.** Users manage correspondence and follow-ups in Gmail/Outlook. They may manually record confirmed decisions in Notes/Meetings/Tasks or explicitly save supporting files in Project Documents, without turning any of those sections into an email archive.

- **Project Library** remains the Project-specific reference/resource area defined in Section 12.

- **More** exposes lower-frequency Project destinations. The locked baseline includes **Team** and **Contacts**. Additional lower-frequency Project administration may be added later only if it has a distinct role and does not recreate a second competing navigation model.

- The earlier primary-tab + persistent Quick Links shell is superseded. Do not recreate Project Tasks/Schedule/Meetings as a secondary Quick Links row.

## 8.5 Project Dashboard

Project Dashboard is the Project's cross-system intelligence and orientation surface. It is designed to help a user understand the Project without becoming a configurable reporting dashboard or duplicating every Project destination.

### 8.5.1 Placement and navigation

- The Dashboard is opened from the prominent Project Dashboard control beside the Project name.

- Dashboard is not placed in the normal Project destination row.

- While Dashboard is open, do **not** show the normal Project destination row inside the Dashboard surface. Dashboard is conceptually one level above those working destinations.

- Closing Dashboard returns the user to the exact Project destination and working state they came from where practical. If Dashboard was opened directly with no prior Project destination state, closing falls back to Work Space.

- Opening Dashboard never changes the normal Project default; normal Project entry still lands in Work Space unless a valid deep link targets something else.

### 8.5.2 Resting structure

The resting Dashboard uses a deliberate, non-configurable information hierarchy. Automatic resting content must come from verified structured Project/system state; do not silently display AI-written status narratives, inferred risks, inferred decisions or “what changed” claims as if they were canonical facts. AI interpretation/synthesis appears only after the user explicitly asks.

1. Project Ask / Search
2. Up Next
3. Work Space
4. Tasks + Responsibility
5. Needs Attention, only when additional non-duplicated exceptions exist

Do not add a Recent Activity feed, Latest Correspondence feed, Key Dates widget, Documents/Library/Contacts count cards, generic Project-health score, arbitrary KPI/chart library or user-reorderable/resizable Dashboard widgets in MVP. Documents, Library, Notes, Team and Contacts remain important AI/search context without each demanding a permanent Dashboard card.

### 8.5.3 Project Ask / Search on Dashboard

- Dashboard gives Project Ask / Search the fixed visible placeholder **Ask or search this Project…** at the top of the surface.

- This is the same underlying Project Ask / Search system and personal history used elsewhere, not a separate Dashboard AI/chat product.

- Dashboard is a deliberate presentation exception to the normal non-Home Ask / Search placement: while Dashboard is open, the top Dashboard field replaces the normal bottom Project Ask / Search composer; never show both on the same surface.

- Do not use rotating/dynamic placeholder copy or permanent canned-prompt chips/buttons on the resting Dashboard.

- A retrieval-style query may return Project search results without forcing an AI essay. A synthesis/question query may return a source-grounded AI answer. The user does not choose a Search/AI mode first.

- The answer/results surface expands inline beneath the Dashboard field. It may support follow-up questions within the same personal Project conversation. Closing the answer returns to the unchanged resting Dashboard.

- AI synthesis must link to supporting underlying Project sources, distinguish verified structured facts from inference, and state uncertainty when the available Project evidence is insufficient. Inaccessible information must not be mentioned or leaked.

- AI may reason across accessible Work Space context, About, Project Notes, Project Documents, Tasks, Schedule, Meetings, Project Library, Team and Contacts. AI-generated actions that create/change shared Project data require deliberate confirmation under Section 21.4.

### 8.5.4 Up Next

- Up Next owns Dashboard-level time orientation. Do not duplicate separate Project Schedule and Project Meetings summary cards on the Dashboard.

- Show a small chronological set of the next future Project Schedule/Meeting items (baseline: the next three), with item type made clear where useful.

- Meeting and Schedule remain two views of the same underlying Meeting; do not double-count a Meeting as both a Meeting and a separate Schedule Event.

- Cancelled/past items are excluded. Recurring items contribute their next relevant occurrence.

- Task due dates do not appear in Up Next; Task time/health signals belong to the Tasks section.

### 8.5.5 Work Space

- The Work Space Dashboard counts each currently visible/indexed physical Work Space file **once across all connected folders and individually added files**. Hidden, removed and disconnected files do not inflate totals or distributions; sources unavailable/unverified must not be silently represented as complete current data.

- Show file distributions by **Progress** and **Stage**, including an explicit **Not set** bucket for files with no value.

- A Work Space file may have no Progress value. Missing Progress is represented as **Not set** and must never be silently interpreted as **Not Started**.

- Progress uses the fixed values Not Started · In Progress · Nearly Complete · Complete plus Not set. Stage uses the studio-defined Stage values currently represented by visible files plus Not set.

- Progress and Stage always use the same Dashboard chart type. When the displayed Stage distribution has six or fewer buckets including Not set, both use pie charts. When Stage exceeds that threshold, both switch to horizontal bar charts. Do not merge user-defined Stage values into an artificial Other bucket merely to preserve a pie chart.

- Exact counts remain visible regardless of chart type. Progress and Stage charts may be collapsed independently as a personal Dashboard preference; collapsing the chart never hides the numeric counts.

- Clicking a chart segment/bar or its corresponding count opens Work Space in a temporary contextual filter for that Stage/Progress value. The temporary context never overwrites the user's saved Work Space layout, normal filters, sorting, folder expansion state, column order/widths or other personal preferences; clearing/leaving the contextual view restores the user's normal state.

- If there are no files, do not render meaningless empty charts.

- If no Work Space files or connected folder sources exist, the Work Space Dashboard offers Add Files / Add Folder / New Folder as permission permits, without treating optional missing storage as a Project exception.

- If any connected source is unavailable or the current index cannot be trusted, the Work Space Dashboard owns an incomplete/unavailable state and may show last successful index time and per-source reconnection. Do not simultaneously repeat the same issue in Needs Attention. Loading/refresh of Work Space data must not block independent Dashboard sections that are already available.

### 8.5.6 Tasks

- Dashboard Tasks shows **active Task count** plus high-value work signals rather than a Not Started/In Progress/Done/Cancelled status breakdown.

- Active Tasks = Not Started + In Progress.

- Baseline Dashboard signals: **Overdue · Due this week · Unassigned · High priority**.

- Overdue means an active Task whose Due has passed. Due this week means an active, non-overdue Task whose Due falls in the current week. Unassigned means an active Task with no assignee. High priority means an active Task explicitly set to High.

- These metrics may overlap and are not intended to sum to the active Task total.

- Clicking a Task metric opens Project Tasks with a temporary contextual filter. The temporary view never overwrites the user's saved Project Tasks grouping/sort/filter/view preferences; clearing/leaving it restores the normal state.

### 8.5.7 Responsibility

- Responsibility is the Dashboard's Team/responsibility view, not an employee-performance or productivity scorecard.

- Show a quiet contextual line **Project Team · N members**.

- Show actual current assignee entities with their active Project Task counts. A Team-assigned Task remains assigned to the Team; do not distribute it across individual Team members merely for the Dashboard.

- Because Tasks may have multiple assignees, Responsibility counts may legitimately sum to more than the number of active Tasks. Do not use percentages, stacked-share visuals or wording that implies the rows form a mutually exclusive 100% distribution.

- Do not rank people, infer contribution, label people inactive, or imply that more assigned Tasks means greater performance.

- Keep the resting list bounded on large Projects and summarise the remainder as **+ N other assignees with active Tasks**. A View responsibilities action may open Project Tasks in a temporary assignee-focused context under the same non-destructive drill-down rule.

### 8.5.8 Needs Attention

- Needs Attention is the final, conditional Dashboard section.

- It contains only actionable Project exceptions that are **not already represented by another Dashboard section**. Task health belongs to Tasks; Work Space availability/recovery belongs to Work Space when shown there; time orientation belongs to Up Next.

- Suitable examples include a prepared Meeting/Event invitation/update that has not been sent, or another verified system exception that requires intervention and has no clearer Dashboard home.

- Do not use Needs Attention as a second Task-status area, general activity feed, AI risk score or catch-all repetition layer.

- If there are no qualifying exceptions, omit the section rather than showing a contradictory global “nothing requires attention” message while other sections may still contain overdue/unassigned work.

## 8.6 Organisation Projects Browser and Project Lifecycle Entry (MVP revision 5)

- **Home → Projects** is the Organisation-wide Project browser, distinct from **My Work → My Projects**. It shows the shared Section → optional Subsection → Project structure, filtered by the current user's *actual* Project access. Admin/Owner can see all Projects through their inherent Full Access; a normal Member sees all Projects they may access, including ones that are not in My Projects because they have no current meaningful involvement. Hidden Project identities and counts never leak across access restrictions.
- The default view is **Active**. Use the established shared order/hierarchy; no second personal hierarchy, virtual folders, duplicate Project records or new global search box. Only Owner/Admin manage shared Sections/Subsections, including adding, naming, reordering or removing them; moving a Project into an existing location is available to its Full Access users. Removing a grouping moves Projects according to Section 8.3, never deletes them.
- **New Project** is present here for any active Organisation Member with current write rights. The creation form requires **Project name** only, with optional placement in an existing Section/Subsection; do not require About, team composition, file connections, image, subscription choice or an advance permission setup. On successful creation the creator receives Project Full Access and enters that Project's normal **Work Space**. Handle double-submit/network uncertainty without creating two Projects.
- A Project's authorised row/header secondary actions may include **Move**, **Archive**, **Delete**, **Restore** and **Export Project Data**, following their separate authorities; never show a destructive control to someone without the necessary Project Full Access. Archive and Trash are discovered through explicit **Archived** and **Trash** browser states, not placed on Home or My Projects by default. Recovery rules and who may restore are in Section 24.4.
# 9. Project Notes

Project Notes provide lightweight, durable, collaborative rich-text project knowledge that is distinct from Tasks, Meetings and physical Document files. Each Project may contain multiple titled Notes.

- **Only Title is required.** Category, Content and Attachments are optional; duplicate Titles are permitted. The new editor opens directly on **+ New Note** without a creation dialog, showing *Untitled Note* as a placeholder (not an assigned saved Title). The Note becomes a durable shared record only after the user enters a nonblank valid Title; avoid prematurely exposing a partially typed Title. Local unsaved writing is preserved as a draft while completing the Title. If the user attempts to leave with substantive content but no Title, prompt **Add title** or **Discard draft**; never silently lose work. Existing Note Titles cannot be cleared to an invalid saved state.

- Basic rich-text formatting includes headings, bold/italic, lists and links. Title, Content and Category changes autosave, with locally saved vs synchronised/error states distinguished. Notes have a separate **Attachments** area below the rich-text body, not embedded content or extra tabs. Multiple attachments are allowed.

- **Optional Project-specific flat Categories**, distinct from Document/Library organisation: each Note has zero or one Category, no nested Categories, folders or tags. Categories may be created before Notes, or from a Note's Category dropdown. The full list's single **Categories** menu offers All Notes (default), Uncategorised, category-specific filters, a per-category overflow for Rename/Delete and **+ New Category**. Empty Categories persist. Deleting a Category leaves its Notes intact and uncategorised. Creating a Note while filtering to a Category preselects it; preselection by itself does not create a Note. Only Project Edit/Full Access manages Categories.

- The full Notes list includes **Name (always visible) · Category · Last edited**. Its view presentation options use `View ▾` for Sort and optional-column visibility, while the existing Categories control remains separate. Category and Last edited are visible by default but each can be hidden independently as a personal display preference; an absent Category is shown as a blank list cell (not repeated “Uncategorised”). The Note editor shows Category: None when none is assigned. Notes list sorts by **Last edited (newest first; default) · Name (A–Z) · Category (A–Z)**. Category sort uses alphabetical Categories, last-edited-newest within each, and uncategorised last. Column hiding never disables sorting/filtering. The five-Note Overview preview remains Name + optionally Last edited, with no Category column.

- Clicking a Note opens its full main workspace within Overview; **Back to Notes** returns to the originating Overview preview or full list with filter, position and scroll context preserved where practical. No popover or side-panel Note editor. Project View can read; Edit/Full Access can create/edit/delete. Note deletion is confirmed and follows product Trash/recovery rules, never deleting source attachment files.

- **+ Add Attachment** offers **Link Existing File** (create a reference to an accessible file in any customer-controlled storage without copying/moving it) and **Upload New File** (select local/new files and explicitly save a real copy to customer-controlled storage before creating the reference). For new-file uploads a user chooses/changes a destination; a Project-level default Notes attachment location may be remembered as a convenience, never mandated or silently created. Multiple attachment destinations/folders/providers are allowed within one Note; one multi-file upload uses its chosen destination. Adding attachments never automatically enrols files in Work Space or Project Documents. Files requiring a new physical upload must not become orphaned by an untitled draft; request/establish a valid Title before committing the upload/association.

- Removing a Note attachment removes the relationship, **not** the actual file. Storage-provider permissions always control opening and physical operations; shared Note access does not grant file access. Warn usefully if a chosen storage location is unlikely to be accessible to intended Project collaborators. If a destination is unavailable, allow another without losing the Note. Keep attachment references and state when temporarily offline; never expose inaccessible source contents in Search/AI.

- Search/AI include authorised Note Titles, Content, Categories and accessible attachments, respecting disconnections/hiding/source permissions. Concurrent/offline edits preserve divergent versions for recovery/explicit resolution rather than silently overwriting. Category renaming alone does not revise Note Last edited. A Note remains Project knowledge, not a Task/Meeting/Document record.

# 10. Resource Architecture

Creative Work OS owns native records, relationships and contextual metadata; **customer-controlled storage owns physical files, paths, folder hierarchy and provider-level read/write permissions**. The same File Connection Engine serves Work Space, Project Documents, Organisation Library and Project Library. Their purposes and metadata differ, but physical storage rules do not.

- **Work Space:** Production working files; richer per-file Description, Stage, Progress, Reference Number and Application metadata. **Project Documents:** Simple independent browser for formal files without custom per-file description or taxonomy. **Organisation Library:** Studio-managed reusable **source/master** files, normally read-only to ordinary Members at the provider. **Project Library:** Project-specific reference files and independent project copies, with per-file descriptions. Project Notes alone retain flat optional Categories.
- All four file-backed sections can include **multiple added real folder roots with true nested contents** and **individually added files from different supported providers and locations**. `+ Add → Add Files / Add Folder` includes existing content without moving or copying it; `+ New Folder` creates a real folder at an identified customer-controlled destination. The section's displayed folder hierarchy is never virtual. Files added individually outside an included folder appear at the root without a fabricated parent. Overlapping roots and independently added children do not duplicate a verified source inside the same section.
- Each section's inclusion is independent: adding a file to one does not silently add it to another. A single verified underlying file may be intentionally included in Work Space and Project Documents or in independent Libraries, but permissions and section-specific metadata remain separate. When a **copy** is requested, it always creates a **new physical storage object**, not another inclusion referencing the same object.
- The universal meanings are **Add** = include existing content at its current physical location; **Copy** = create a distinct physical file/folder; **Move** = change physical location; **Remove from [section]** = stop section inclusion without deleting the original; **Delete from Storage** = perform an actual storage deletion with permission and explicit confirmation; **Connect Storage** = authorise a provider/account when required. `Add Folder` means including an existing real folder; it does not create that folder, move it or alter its provider permissions.
- Library descriptions are **file-only** Creative Work OS metadata. They never modify the file, are independent by Library/Project context, and are never assigned to folders. Library has no native web-link records, website clipping or shortcut-creation workflow in MVP; existing physical shortcut files may appear through ordinary file browsing without receiving special web-reference functionality.
- Verified physical rename/move retains source identity and corresponding section metadata. Uncertain identity retains recoverable information and offers Locate File/Folder without guessing from a name. A move outside an added parent folder updates actual placement, never leaves the file falsely under the former folder; a separately added file may remain included at its verified new location.
- All actual file operations are gated twice: product access to initiate the action **and** the physical provider/filesystem's current permission. Creative Work OS must not implement a parallel physical-file ACL/protection mechanism or host authoritative customer binaries. Permission-aware thumbnails, caches and indexes are derivatives, not new authoritative copies.

# 11. Organisation Library

The Home navigation label is **Library**. It is an Organisation-wide, Admin/Owner-managed source of reusable studio resources such as reference imagery, standard details, brand assets, standard specifications, templates and catalogues. It is **not** another file host, a bookmark manager or a collection of virtual folders.

- Sources are **real folders** and individual real files from independently authorised customer-controlled local, NAS and cloud locations; support multiple roots and automatic discovery of nested content when a folder is added. No mandatory single storage root. Prefer an organisation-managed, dedicated shared source location as an operational default, without imposing a new technical single-root constraint.
- Ordinary Members may browse/search and **open source files for reading only** wherever their storage permissions permit. On desktop, a double-click requests the read-only/original-view experience (single tap on touch); never present an editable master inside Creative Work OS for an ordinary Member. Actual protection must come from provider/file-system read-only permissions. Where provider read-only launch cannot be guaranteed, do not falsely claim technical enforcement. Member Project Edit access does not authorise modifying or moving Organisation Library masters.
- Organisation Admins/Owners manage source inclusions, per-file Library descriptions and authorised physical source changes. They need actual storage permissions for physical actions. The product may check source read/write configuration where supported and warn responsible Admins/Owners if ordinary Members appear to have write access. Do not impose per-item Creative Work OS Library audience permissions, all-member preflight verification, or permanent protection-status badges.
- **Library → Project Library:** A user with source read/copy access, destination Project **Edit or Full Access**, and destination storage write access can **Copy to…** a confirmed Project Library physical folder. The source file/folder stays completely unchanged; the destination is an independent real copy. A copied folder retains its actual nested physical structure. Studio Library file descriptions are copied initially as independent Project Library metadata. This is **use of** the Library, not management of its masters; no Organisation Admin approval is required for an ordinary authorised Project Editor.
- **Library → Project Work Space:** The same copy-first rule: create and verify a new physical working copy in an explicit accessible Project storage destination and deliberately include it in Work Space. Do **not** require a redundant intermediate copy via Project Library. Project work and editing occur on the Project copy, never on the source master.
- **No direct Project Library → Organisation Library transfer** in MVP, whether through `Copy to…`, `Move to…`, Cut/Paste or drag-and-drop. The organisation Library is not a destination in these Project-Library-originating workflows. Normal independently authorised `Add Files`/`Add Folder` from storage to Organisation Library remains available under Admin/Owner authority and provider permissions; this restriction is **not** a claim to prevent actions performed outside Creative Work OS or a second data-loss-prevention ACL.
- Members cannot Cut, Move to…, rename, delete or drag an Organisation Library source to alter its physical location. Admin/Owner source-management actions remain permission-gated and never turn project reuse into modification of the master.
- The normal Library is **List default** (small preview thumbnail next to filename, editable visible file Description) with an optional single **Gallery** view (larger thumbnails, name and description). Both use one continuous vertically scrolling **expandable real-folder hierarchy**, not an open-folder browser, cross-folder discovery gallery or separate left tree. Description is not attached to folders. List/Gallery preferences persist independently of Project Library.
- Folder-first sort at each physical hierarchy level: Name A–Z (default), Name Z–A, Date Modified and File Type. Sorting never changes the real hierarchy. Search filename and description throughout the current accessible Library, including collapsed folders, returning paths, thumbnails and descriptions without creating synthetic folders. Clear search to restore expansion and scroll position. AI-assisted content analysis remains permission-scoped and outside the ordinary filename/description search control.
- **Manage Sources** supports independently included folder roots, statuses and authorised remove/reconnect operations without affecting the actual provider account or other references to the same source. Source inclusions are Organisation-scoped, not personal bookmarks: an employee leaving does not itself remove a Library inclusion, but departure may require source reauthentication or an administrator-managed connection. Adding does not grant storage access to coworkers. Admin/Owner warning where access is misconfigured is useful, but permission checks are not an absolute cross-provider guarantee.

# 12. Project Library

Project Library contains **Project-specific reference files**: reference images, textures, materials, catalogues, site photos and other existing real files. It is distinct from Work Space's production files and from the Organisation Library's protected reusable masters.

- Use the **same real-folder, multiple-source file engine and navigation** as Organisation Library: `+ Add → Add Files / Add Folder`, `+ New Folder`, independently located files, nested real folders, overlap deduplication, `⋯ → Manage Sources`, and no native Web Links, virtual folders, tags or categorisation. All folder changes operate against actual storage.
- **List view default**, small inline thumbnails and **file-only Description** visible by default, editable inline with autosave by Project Edit/Full Access, and available in `⋯ → Details` with last editor/time. Optionally **Gallery**; both preserve the same expandable folder hierarchy. Folders have **no description**. One-line description is not a hard limit in List; allow two lines with full text in edit/Details. Gallery uses reasonable truncation with full description in Details. View preference independent of Organisation Library.
- One continuous scrollable folder hierarchy with real nested levels; several folders may remain expanded. Remember expand/collapse and scroll state. Folder headers convey hierarchy while preserving usable row/thumbnail width. A clicked folder chevron expands/collapses; double-clicking folder heading may do the same. Files open on **double left-click on desktop** and **single tap on touch**, in original application/provider as appropriate; no compulsory in-product preview-first workflow.
- List sort options are Name A–Z (default), Name Z–A, Date Modified and File Type, with folders ahead of files within each parent. `View ▾` contains List/Gallery, sort and relevant description show/hide; default descriptions visible, and view choice personal. Library search covers accessible names/descriptions throughout collapsed folder descendants and restores browse state on clear. It is not a general cross-folder browsing gallery.
- Project **View** may browse/open only what the product and provider permit. **Edit** may add files/folders, manage inclusion and edit file descriptions, create real folders, rename/move/copy physical files with provider permission; **Full Access** additionally permits physical deletion with provider permission and explicit confirmation. No standalone description-editor permission. Actual file edits obey provider authority.
- Files copied from Organisation Library are independent physical Project copies. Initially copy the Studio Library file description into independent Project Library metadata. Work Space copies can be made directly from either Library into actual chosen Project working storage; no changes are pushed back to the source. **No direct copy/move from one Project Library to another Project Library, or from Project Library into Organisation Library, in MVP**; destination pickers, Paste and drag operations must not bypass these product transfer restrictions. Generic physical file operations **within the current authorised Project context** remain supported.
- **Copy to…** always means new actual storage file/folder; **Move to…** means actual relocation. Copy into an opened physical folder may use **Copy Files Here**, and copying folders is likewise a physical recursive operation. Never imply that simply placing an external file beneath a folder heading moves/copies it there. At the Library root, require a real destination folder for New Folder, Copy or Paste; there is no virtual root destination.
- Add Files/Add Folder ordinarily includes real existing storage without copying. **Exception for known protected Organisation Library masters:** If a selected Project inclusion is the verified same physical file as a studio Library master, or an added folder would directly include verified studio master objects, do **not** include those masters in Project Library by reference. Offer **Copy to…** an authorised Project physical folder instead. Unknown external sources must never be labelled as protected masters by filename/path guesses. Provider-level access outside Creative Work OS remains independent; this is a Project workflow rule, not a parallel file ACL.
- **Removing:** `Remove from Project Library` for individually included file or added root folder only; never remove an auto-discovered child alone in a way that falsifies a connected real folder. An independently included child remains included when its parent root is removed. A separate `Delete from Storage` deletes the actual object only with Full Access, provider permission and confirmation. Folder deletion explains effects on descendants and other references. Undo applies to reliably reversible inclusion actions, not promised for irreversible physical deletion.
- **Needs Attention (n)** is a clickable filter in the current Library, not a separate storage folder. The ordinary hierarchy retains the **last-known folder/file structure**, marked unavailable/stale if a source is temporarily disconnected or offline and cached information is still authorised; show permitted saved file descriptions. Do not show inaccessible data after confirmed permission revocation. Count actionable issues, not every descendant of one broken account. The filtered list shows affected files/folders, last-known path, reason and Reconnect Storage / Locate File / Locate Folder / View Issue. Clearing issues returns to normal. No issues → hide the filter.
- Reconnect Storage first when source credentials/account are broken; after secure provider reauthentication, verify source identity and restore all accessible affected folder roots automatically. If identity is unverified use Locate File/Folder, never same-name retargeting. Deliberately **Use as Replacement** only with explicit informed user confirmation; do not silently redirect other references or attach old descriptions to same-named children in a different folder. Keep recoverable metadata subject to permissions; confirmed deleted sources do not masquerade as live folder content.
- Availability, conflicts and transfer failures are handled according to Sections 15, 23 and 24; source loss or permission changes propagate correctly through Search, AI, Boards, Pinned and other authorised inclusions.

# 13. Project Documents

Project Documents is an independent, deliberately simple **real-file-and-folder browser** for contracts, agreements, approvals, permits, certificates and other formal Project files. It is not a formal-record register. It does not depend on Work Space and never requires Documents to be copied to or registered in Work Space.

- **No Categories, virtual record folders, custom Document Name, Description, Reference Number, manual Document Type, formal-record registration/replacement workflow or user-maintained metadata** in MVP. Files are shown under their actual filenames; folders are actual nested storage folders. The main view has no table, Name header or metadata columns. **Details** in the file `⋯` menu shows automatically available file information, including actual location, subject to permissions.

- **+ Add → Add Files / Add Folder** supports individually selected real files from independent accessible locations and multiple independently connected folder roots. Adding a folder discovers its real nested hierarchy automatically, of any supported depth. Files may live at a storage root without subfolders. Neither copying into a common directory nor choosing a mandatory Project Documents root is required. **+ New Folder** operates on actual chosen storage; it requires an explicit destination if a parent is not determined. A newly created standalone root is deliberately included in Project Documents, never created invisibly. No generic native-file creator.

- Display connected folder sections and their real nested subfolders as expandable/collapsible headings, with individually added files shown at top level when no connected parent represents them. No artificial shared parent, no virtual folders, no invented categorisation; files with identical names from different locations remain distinct. Avoid duplicate display for overlapping connected sources and individually added files inside them. Same physical files may also be deliberately present in Work Space, without automatic cross-listing.

- The normal toolbar includes **+ Add · + New Folder · Sort · ⋯** and **no Filter** in MVP; a combined `View` control is not required for this intentionally single-purpose Sort screen. Sort: **Name A–Z (default), Name Z–A, Last modified (newest first)**; folder-first real hierarchy remains intact and sort never moves actual files. Search accessible filenames and supported file content. Double-click the filename on desktop (single tap on touch) to open the original file in an available application/provider; `⋯` offers **Details**, Rename, Move to…, Copy to…, Hide/Remove, and Delete from Storage where authorised. Actual rename/move/copy/delete modifies real storage.

- Project Edit/Full Access may add files, add and disconnect folders, create folders, remove individual inclusions, hide discovered files/folders and undertake normal permitted rename/move/copy operations; Project View reads only. **Delete from Storage** requires Project Full Access, provider permission and a clear physical-deletion confirmation, including for individually added external files. Use provider Trash/recovery where available. Removing an individual reference, hiding a discovered item and disadding a folder never deletes physical content. Disconnecting shared folders requires confirmation and preserves source identifiers/history for reliable reconnection. Permanently discarding preserved metadata is Full Access-only.

- Disconnected sources leave normal browse/Search/AI context until deliberately reconnected. Files independently included via another authorised connection can remain visible. A temporarily unavailable source is not disconnected and may resume automatically. Keep other sources working and flag stale/incomplete aggregates. Overlapping folder roots and multiple paths to the same source do not duplicate the same file in this section. Identity is never inferred solely from name; loss of storage permissions must immediately suppress protected contents/derivatives.

- **Project Overview preview:** up to five top-level entries, sorted actual folders A–Z before individual/root files A–Z; it is independent of full-browser Sort, not a Last modified feed, and is not expandable. A folder opens the full Documents experience focused on that real folder; a file opens on desktop double-click (touch single tap). **View all** opens the full browser within Overview.

# 14. Work Space

Work Space is the Creative Work OS interface to a Project's real working storage. It reflects and, where authorised, operates on real customer-controlled files/folders; it is not a second storage system.

## 14.1 Permanent storage boundary

- Real customer-controlled storage is the sole source of truth for physical folders, filenames and file locations.

- Creative Work OS must not create a virtual folder/category hierarchy in parallel with real storage, in MVP or later.

- A folder shown in Work Space is a real connected storage folder. A file shown in Work Space is a real connected file.

- Creative Work OS owns project context, metadata, relationships, search, AI context and workspace intelligence around those files; storage continues to own where the files physically live.

- Structural actions in Work Space that create, rename, move, copy or delete files/folders are real storage operations, subject to both Creative Work OS permissions and the underlying storage/provider permissions.

- Creative Work OS metadata changes must never silently move, rename or delete physical files/folders. Conversely, storage changes must not be reinterpreted as Creative Work OS taxonomy changes.

- Future Saved Views, Collections or similar organisational aids may filter/group Work Space content, but they must remain unmistakably views rather than alternate places where files live.

## 14.2 Multiple added storage sources

- Creating a Project never requires any storage setup. Work Space supports **multiple independently connected real folder roots**, across supported local, network and cloud locations, **plus individually added files** from arbitrary accessible customer-controlled locations. There is no longer a required single Project Folder, no automatic copying into one root and no hidden creation of common storage.

- Normal actions: **+ Add → Add Files / Add Folder**; optionally create a new real folder using **+ New Folder**, choosing/confiming its physical destination when context does not identify a parent. Connected folders recursively show real existing nested files/subfolders; newly observed contents appear automatically. Individually added files appear at top level when not under a connected folder, without inventing a virtual parent.

- Connections are Project-shared and permission-gated. Connecting never moves/copies originals or changes storage permissions. A shared Project inclusion is not a file-sharing grant: a user's local/private path may be inaccessible to teammates; don't disclose inaccessible filenames or contents. A source may be connected, unavailable, hidden or deliberately disconnected; these states are separate. Unavailable sources may return automatically; disconnected ones require intentional reconnection. **Manage Sources** provides review/reconnect/disconnect; any disconnection affecting a shared folder requires confirmation and is attributed in history. Preserved source metadata is recoverable when verified identity is established.

- **Hide from Work Space** suppresses a file/folder in the relevant section's browse, indexing and AI context while leaving its physical storage untouched. Users can review and **Show in Work Space** again. Automatic hiding of obvious temporary/cache artefacts is allowed only when reversible and safe. Future storage-folder templates, if supported, must create real physical folders in an explicitly chosen destination.

## 14.3 Discovery and native-file creation

- Files inside each visible connected real folder are indexed/discovered automatically where supported. The user may also add a specific existing file from anywhere accessible without moving or copying it; do not require connecting its parent folder.

- Real storage changes (create, rename, move, copy, delete), including actions performed outside Creative Work OS, update the corresponding section where observed and identity can be verified. Overlapping connected folders and individually added files that become included under a parent are deduplicated within each section without deleting independent source connections. A parent disconnect never removes the visible child of a separately retained connection.

- Native production files continue to be created in their native applications; Creative Work OS does not offer a generic Create New File for CAD/BIM/design formats.

## 14.4 Real storage operations

- Project Edit and Full Access users may create real folders, rename, move and copy real files/folders where the storage provider permits. A file/folder action modifies the real underlying storage, never a parallel Creative Work OS-only hierarchy.

- Project Edit and Full Access may also Add Files, Add Folder, Remove individually added file references, Hide/Show files/folders, and Disconnect/Reconnect shared source folders. **Disconnect Folder** requires explicit confirmation because it changes shared Project visibility; it never deletes the physical folder or its children. Metadata/identities are preserved for later reconnection; permanent discard of preserved metadata is Full Access-only. Recording who/when is required for trust-sensitive source changes.

- Delete from Storage, including individually added external files and physical folders, requires Project **Full Access**, actual storage-provider delete authority and explicit confirmation describing the physical consequences. For connected/folder deletion warn about affected contents. If the same source also appears in Project Documents or other authorised references, warn that the physical source will become unavailable there too. Prefer provider/OS Trash/recovery where supported. **Remove**, **Hide**, **Disconnect** and **Delete from Storage** are distinct actions with clear wording.

- **+ New Folder** in a specific folder creates a real child there; when several root sources exist or no parent is known, the user chooses/confirms the actual provider/path before creation. A newly created standalone root outside existing connections becomes an explicitly included source. Cross-provider moves/copies are explicit and must not be silently treated as simple same-provider moves; partial failure, provenance and reindex/recovery must be handled carefully.

- If storage connection is lost, retain permitted last-known real folder hierarchy and file descriptions, clearly marked unavailable/stale; do not leak metadata, thumbnails or content when access is revoked or unknown. **Reconnect** matches only verified source identities, presenting uncertain cases for Locate File. Never silently delete the old source or invent a replacement connection.

## 14.5 Work Space presentation and real-folder sections

- Work Space presents the connected **real storage hierarchies across all roots** directly in the main Project workspace as vertically flowing, collapsible folder and subfolder sections. Individually added files outside connected roots appear as root-level standalone file rows with the same file columns, without fabricated parent folders. There is no permanent separate storage-folder pane and folders are not file rows.

- Folder/subfolder headings indent to communicate real hierarchy depth. The file-column headers and file rows beneath every folder stay on one common horizontal grid regardless of folder depth; file rows never inherit the folder heading indentation.

- Expanding a folder shows that folder's direct files and its immediate subfolders. Collapsing the folder hides everything beneath it. Empty real folders remain visible; an empty leaf folder shows a quiet Empty folder state rather than disappearing.

- Every expanded folder/subfolder repeats its own compact file-column header above its direct files. Work Space is list-only in the current model; there is no Grid/Thumbnail view.

- Folder counts are shown by default as **direct file count + immediate subfolder count only**. Counts are never recursive totals. A personal Work Space preference may hide folder counts without changing the Project for anyone else.

- Folder/subfolder order follows the real storage hierarchy and normal name ordering. Creative Work OS does not maintain a separate manual folder ordering that can diverge from storage.

- Work Space folders are structural storage objects rather than Project-intelligence records. Their normal section heading contains the folder name, optional direct counts and permission-aware overflow actions; do not add Description, Stage, Progress or Reference Number metadata to folders in this baseline.

- When hidden files/folders are deliberately revealed, they remain in their normal real-storage position and are visually muted/labelled as **Hidden from Work Space**. They are not moved to a synthetic hidden-items area.

## 14.6 File list, metadata and interaction

Primary visible file columns, in default order: **Name · Description · Stage · Progress · Reference Number · Application**.

- Name is always first. The remaining columns may be reordered and resized as a personal preference; the product does not require a separate column-visibility/display system for this baseline.

- Description, Stage, Progress and Reference Number are Creative Work OS metadata and may be edited inline by Project Edit/Full Access users. View remains read-only. Application is detected/inferred where possible and is not normally a manual free-form field.

- Reference Number is independent of filename. It is not required to be unique in MVP.

- Application awareness should prioritise common design-studio formats and tools (for example DWG, RVT, SKP, Rhino, Adobe files, GIS files, PDF, renders and Office files) while remaining extensible to other design disciplines.

- Work Space uses `View ▾` for its previously agreed Sort and Filter controls (no new fields or column visibility options). Work Space uses one current file-sort choice consistently within every expanded folder. Default sort is Name A–Z. Supported baseline sort criteria are Name, Stage, Progress and Application. Baseline filters are Stage, Progress and Application. Sorting/filtering never changes the physical folder hierarchy.

- Single-click selects a file. Double-clicking the file row/name, or pressing Enter on a focused file, opens it. Secondary file actions remain in a quiet overflow menu.

- **Details** in the file `⋯` menu opens an on-demand compact popover (not a permanent details panel) showing Name, Description, Stage, Progress, Reference Number, Application, Storage location, Last modified and Open File. The label is **Details**, not File Details, in both Work Space and Project Documents. **Show in Folder / Open in storage** remains a secondary file overflow action rather than a prominent popover control.

- Description, Stage, Progress, Reference Number, Application metadata and other Creative Work OS context do not alter the physical file or storage hierarchy.

- No Comments, Notes, Related, Due Date, generic Status or visible Versions/Revisions on Work Space files.

## 14.7 Folder creation, Stage & Progress

- Toolbar **+ New Folder** creates a real folder at a user-chosen and confirmed destination whenever no parent is established or there are multiple connected roots. A particular folder's `⋯ → New Folder` creates a child in that actual folder with no extra destination picker. No automatic default to an unrelated first root.

- Creative Work OS does not offer generic New File for native production work; files are created in their native tools, or separately selected via Add Files.

- Stage is optional studio-defined metadata; in summary contexts its absence is **Not set**. Progress values: **Not Started · In Progress · Nearly Complete · Complete** plus unset represented as **Not set**. Unset is never silently treated as Not Started. No percent-complete model or compulsory Project-wide Stage/Status. Calm, text-labelled Stage/Progress treatments are appropriate; colour is never the only meaning.

# 15. File Connection Engine

Actual storage owns physical files/folders and their locations. Creative Work OS owns the project relationship, metadata and contextual index around them.

- Identity may use filesystem/provider identity plus supporting size, timestamps, fingerprints, path and name. Whole-file hash is not permanent identity. Certain identity → follow/reconnect automatically. Anything else → Locate File.

- Never expose a "Possible Match" state and never guess solely from filename.

- Real storage move/rename events should update the Work Space representation rather than create duplicate logical file records when identity is sufficiently certain.

- If identity becomes uncertain, preserve Creative Work OS metadata and ask the user to Locate File rather than silently attaching it to a guessed replacement.

- Use specific availability states: offline, storage unavailable, drive unavailable, connection required, file not found.

- The Desktop Companion and provider integrations may index connected locations and observe file changes, but they must not become an alternate storage authority.

## 15.1 Storage actions vs Creative Work OS actions

- **Add Files** registers references to specific existing real files in the current section; **Add Folder** discovers and includes files/subfolders from a real chosen root. Neither moves or copies originals. Each Work Space/Project Documents section has independent inclusion and visibility. Connecting overlapping roots does not multiply entries. When a physical file appears in both areas, physical changes affect both, but metadata/visibility remain distinct.

- **Manage Sources** permits authorised Edit/Full Access users to review source connections and deliberately disconnect/reconnect individually added files or connected folders. Shared folder disconnection requires confirmation; it preserves recoverable Creative Work OS metadata/identity and removes only inclusion in that section, never the real contents. A source that remains accessible through another independent connection continues to appear. Permanent metadata discard is Full Access-only.

- **Hide from Work Space / Hide from Project Documents**, and their **Show** counterparts, change current-section visibility/indexing/AI context only, never physical storage. A disconnected source does not reappear spontaneously; a temporarily unavailable connection may become available again. Search/AI must invalidate visibility when a source is hidden, removed, disconnected or its access is revoked.

- **Rename, move, copy or delete from storage** are real provider/OS operations, gated by appropriate Project and actual provider permissions. **Delete from Storage** requires Full Access and explicit physical-deletion confirmation for any included file, even one-off externally located files; warn about other references and use provider Trash where possible. No automatic double-delete or silent cross-provider transfer.

- **Reconnect / Locate File** works per source with certain identity checks; uncertain identity never retargets metadata, pins or references to a filename-only guess. Changes made externally flow into visible included sources when provider observation supports it.


## 15.2 Universal file interactions and physical operations (30 October 2026)

- **All openable files across the product:** Desktop single left-click selects; **double left-click** opens original source/application/provider in its permitted mode. Keyboard Enter on a focused file is an accessible open command. On touchscreen, single tap opens a file, and long-press starts multi-selection (subsequent taps select more). Ordinary non-file records (Projects, Tasks, Notes, Meetings) retain their own normal navigation rules. A double-click on a Library folder header expands/collapses; the chevron is an explicit alternative.
- Desktop multiselect: Ctrl/Cmd + left-click toggles individual items; Shift + left-click selects a visible range; no permanent selection checkboxes or dedicated Select mode. Right-click exposes the same context-sensitive actions as the `⋯` menu across relevant product sections, without a separate right-click permission/action system. Touch uses transient selection indicators, `⋯` menu and destination pickers rather than forcing mouse-based dragging.
- **Drag = Move**, **Ctrl + Drag = Copy**, **Shift + Drag = Move** on desktop, wherever product/provider permissions and a real destination allow it. Show the operation and target while dragging. Do not use different defaults for same-provider vs cross-provider destinations. Folder hover may reveal a real nested destination. Never treat a nonphysical Library root as a valid drop destination; no unrequested additional drag gesture modes.
- **Copy / Cut / Paste** and **Copy to… / Move to…** share the same underlying real-file rules. Cut changes only pending application clipboard/selection, never removes or locks the physical original; an unpasted Cut leaves storage untouched and is cancelled when the application session ends. Paste rechecks current source, destination, access and collisions. Copy creates an independent file/folder; Move changes its storage location; provider differences do not change those meanings. Real folder copies include descendant files/folders and honour recursive permission/collision checks.
- Cross-provider Move may require **copy → verify destination → expressly authorise and perform source deletion**. Project Full Access is required wherever this is a physical source deletion under the established Project authority; source provider delete and destination write permissions also apply. If safe completion/verification cannot be supported, disable Move and offer Copy as a genuinely different action. On partial failure, preserve source whenever possible, accurately report whether a destination copy exists, and never repeat the copy blindly.
- Filename collisions: offer **Keep Both** (default with distinct real filename), **Skip**, or **Replace** with explicit destructive/storage-impact confirmation. For bulk copies, an Apply to all option can be used; always verify individual permissions and real destination. An overwritten item may affect references and version history; never silently overwrite.
- Offline metadata (e.g. Library descriptions) may edit/sync under local-first permissions, with conflict preservation. Do not silently queue destructive/physical Move, Delete, Rename or Copy requiring unavailable storage and execute them later without renewed validation. Preserve partial outcomes and metadata recovery without inventing synced physical sources. Undo is for demonstrably reversible inclusion/metadata operations, not a guarantee of restoring a deleted physical source.
- Library copying metadata: within the same Library or Organisation Library → Project Library, copy the source file description as an **independent** destination description by default. Project-context-to-broader or cross-Project direct transfer is not a supported Library workflow in MVP; no mandatory description prompt, checkbox or indirect bypass path is required. If the transfer is of a physical folder, copy descriptions only for eligible included descendant files and keep each context independent.
- All file actions require both context/product authority and storage-provider authority; permissions are checked again at execution. A source owner with unrelated provider write access outside the product does not gain Creative Work OS Library source-management rights. Temporary unavailability can preserve permitted last-known folder structure and descriptions clearly marked **Last-known**; confirmed revocation never leaks former names, thumbnails or metadata.

## 15.3 Recovery and Needs Attention shared rules (30 October 2026)

- Physically unavailable is not automatically deleted. Differentiate temporary offline, expired provider connection, location unverified, confirmed deletion, intentional removal/disconnection and revoked access. Preserve last-known added real-folder hierarchy and associated file-only descriptions only while their display remains authorised; visibly mark stale and inaccessible entries rather than claiming verified current storage. Do not fabricate folders, keep confirmed-deleted content in an active hierarchy, or show formerly authorised protected metadata after revocation.
- **Needs Attention (n)** in Organisation Library and Project Library filters the current list to actionable affected folders/files, shows the reason and prior physical location if permitted, and provides Reconnect Storage, Locate File, Locate Folder or View Issue. One disconnected account causing many inaccessible descendants is one actionable reconnection issue; don't inflate the count by child file count. When no issues remain, omit the control. Normal browse remains expandable and retains labelled unavailable entries during temporary failure.
- Reconnect Storage first for provider-account problems, using secure provider authentication and restoring multiple affected sources upon verified original identity. If the source cannot be verified, prompt user to locate the original. Same name/content similarity alone is not reliable identity. Selecting a different object is **Use as Replacement** requiring explicit informed approval and never silently reattaches unrelated metadata or redirects references to the wrong object. The replacement folder displays its actual descendants; don't auto-assign old file descriptions to same-named files.
- Storage identity reconciliation revalidates permissions; independent source inclusions in Work Space, Project Documents, Libraries, Boards and Pinned are updated only when truly referring to the verified physical object. Provider version history/Trash is preferred for recoverability; no hidden authoritative binary store.

# 16. Tasks

Task = something someone needs to do. Files describe work; Tasks describe responsibility around work.

Core fields: Title · Assigned to (optional) · Project (optional; zero or one) · Start date (optional) · Due date (optional) · Priority · Status · Description (optional) · Comments

Priority: No Priority · Low · Medium · High

Status: Not Started · In Progress · Done · Cancelled

- Any active Organisation Member/Admin/Owner may create a standalone Task from My Work → Tasks. Only Title is required; default Status is Not Started and default Priority is No Priority.

- Assignees may be one/multiple Members, Teams, combinations or nobody. Team assignment is one shared Task, not duplicates. Team responsibility is dynamic and individual + Team overlap is deduplicated.

- A standalone Task is private to its creator by default. Assigning Members/Teams shares that Task only with the effective assignees under the participation rights below. Organisation Admin/Owner role does not automatically expose private standalone Tasks.

- A Project Task uses the same Task object/system. Attaching a Task to a Project, removing its Project relationship, or moving it to another Project requires Edit or Full Access to the affected Project(s). A Project Task follows Project access plus the special assignee participation rights below.

- Assignment does not grant Project access. An assignee who can legitimately access a Task but not its Project may work with the Task itself; the inaccessible Project relationship is omitted from that user's Task UI rather than exposed as a restricted placeholder.

- Overdue is a calculated condition, not a Status. Start may exist without Due and vice versa; if both exist Start ≤ Due.

- No Notes, Attachments, generic Related, Groups, subtasks, checklists, percentage, acceptance state or Blocked Status. If something needs its own owner/date/status/tracking, create another Task.

## 16.1 Comments & Following

- Task Comments support one-level replies, @mentions and follow/unfollow. Replies never nest beyond one level.

- No reactions, attachments, resolve state or Convert to Task.

- @mention is communication, not assignment, and requires legitimate access.

- Following controls general meaningful Task-activity notifications only; it does not change assignment, ownership or permissions. Meaningful follower updates include comments/replies, Status changes, Due changes, Assignee changes, cancellation and reopening; avoid notifications for trivial field edits.

- Creator and current assignees follow automatically. Commenting starts following. Other users with legitimate access may follow/unfollow manually.

- Unfollowing stops general Task-activity notifications but does not suppress direct @mentions or assignment/unassignment notifications that directly involve the user.

## 16.2 Participation Rights

- Edit/Full Access users may edit Title, Status, Priority, Assignee, Project, Start, Due and Description and may cancel/delete subject to normal permission/lifecycle rules.

- An assigned View user can view/comment, move progress among Not Started/In Progress/Done, reopen to In Progress, follow/unfollow and request reassignment.

- Assigned View users cannot cancel a shared Task, change core fields, reassign others or delete the Task. Assignees report progress; Editors control the Task.

- An unassigned View user is effectively read-only on the Task unless another permission path grants editing rights.

## 16.3 Notifications & Team Changes

- New direct assignment and effective unassignment are meaningful notifications. Individual + Team overlap never creates duplicate notifications.

- Joining/leaving a Team may dynamically add/remove responsibility across many Tasks; avoid one-notification-per-Task floods and use consolidated communication where appropriate.

- Do not notify a person about their own Task action. Avoid trivial edit notifications; use the universal meaningful-event Notification rules in Section 20.

## 16.4 Lifecycle & Continuity

- Done = completed. Cancelled = intentionally no longer required. Delete = should not exist.

- Done/Cancelled leave the normal active working list. Done may reopen to In Progress. Delete → Trash → Restore. Trashed Tasks leave normal My Work, reminders, overdue calculations and normal Search.

- If a standalone Task creator leaves the Organisation, a shared Task does not disappear for existing legitimate assignees. A private standalone Task does not become visible to Admin/Owner merely because its creator leaves; retention/recovery follows account/offboarding policy.

# 17. Schedule

Schedule represents scheduled time/logistics and a place to manage time-triggered attention. It has two in-destination tabs: **Calendar** (the existing first-class scheduled item types Events and Meetings, default tab) and **Reminders** (a separate chronological list of standalone and attached reminders relevant to the user). Reminders are not a third Event/Meeting type, do not reserve calendar time and do not create duplicate Calendar entries. Schedule is not intended to replace a full external calendar.

## 17.1 Event Model

Event required fields: Title · When

Event optional fields: Description · Location · Participants · Project (zero or one) · Link · Attachment

- When contains start/end date/time, all-day/date-range, timezone when relevant and Repeat.

- Repeat: Never · Daily · Weekly · Monthly · Yearly · Custom; supports end date/count/no end and occurrence/future/series editing.

- Participants may be Members, Teams and External Contacts where appropriate; Required/Optional and RSVP states are supported. RSVP states: No response · Accepted · Tentative · Declined.

- Team participation is dynamic for future recurring occurrences; individual + Team overlap is deduplicated. RSVP belongs to each individual person, not to a Team. Leaving a Team removes future Team-derived participation unless another valid individual/Team path remains; preserve the person's RSVP where another valid participation path still exists. Bulk Team-membership changes should not create one-notification-per-item floods.

- Conflicts are person-specific warnings; the product does not auto-move/cancel/reschedule.

- Event Attachments are references to real files in customer-controlled storage. Creative Work OS never stores an Event attachment binary. Adding a new file requires selecting an existing real file or saving/copying it into customer-controlled storage first; the Event then stores only the relationship/metadata. Attachment access never grants underlying storage permission.

- Event has no Comments, Notes, Priority or generic Related.

- Cancel Event means it was real but is no longer happening. Delete → Trash → Restore means it should not exist.

## 17.2 Event / Meeting Relationship

- A Meeting is a first-class scheduled item, not a separate Meeting record linked to a second Schedule Event. Schedule and Meetings are two views of the same underlying Meeting.

- Every Meeting has When and therefore has a Schedule presence. A Meeting created from Schedule appears in Meetings; a Meeting created in Meetings appears in Schedule.

- Schedule exposes Meeting logistics; Meeting-specific content is worked with in the Meetings workspace defined in Section 18.

- A normal Event may be converted to a Meeting without duplication. Preserve its scheduling/logistics and attachments. If the Event has Description text, place that text into the new Meeting Agenda so no context is lost. Provide a brief immediate Undo; after the conversion is established or Meeting-specific content exists, do not offer a normal Meeting → Event downgrade in MVP.

## 17.3 Project Context & Access

- An Event/Meeting has zero or one Project in MVP. Multi-Project Events/Meetings are not supported.

- Project controls contextual access; invitation controls participation.

- Standalone Event/Meeting: organizer + participants whose invitations have actually been sent. Before Send, a newly selected participant is not yet granted participant-derived access.

- Project Event/Meeting: everyone with access to that Project can see it; invited participants may additionally access the scheduled item even without Project access. Inviting someone never grants Project access.

- If a participant can access the item but not the Project, omit the inaccessible Project relationship entirely from that participant's UI.

- Project Edit/Full Access may create/edit Project Events/Meetings. Project View may view them and, if invited, manage only the viewer's own RSVP. Organizer identifies invitation responsibility; it is not a separate Project permission level.

- There is no separate Visibility/Sharing setting for Events/Meetings in MVP. Project relationship determines contextual visibility; invitation determines participation.

- If an Organizer leaves or can no longer perform the organizer role, do not auto-select a replacement. For a Project Event/Meeting, an eligible Project editor may explicitly take over/set the Organizer. For a shared standalone Event/Meeting, an eligible remaining Organisation participant may explicitly take over where continuity is required.

- Removing the Project relationship turns the item into a standalone item. Organizer and already-invited participants retain legitimate access; people who could see it only through Project access lose access. Confirm when this change would remove Project-derived access for others.

## 17.4 Invitations, External Contacts & RSVP

- Saving and communicating are separate. Save updates Creative Work OS but never sends an invitation/update automatically.

- `Send…` is the single deliberate communication action. It previews new invitations, updates and removals/cancellations before anything is sent.

- Invitation state is recipient-level. A participant may be Not sent · No response · Accepted · Tentative · Declined. The organizer may see a quiet summary of pending unsent communication. Each participant controls their own RSVP; an Organizer is shown as Organizer rather than self-RSVPing, and an organizer/editor cannot set another person's RSVP.

- Relevant changes such as When, Location, Link, Participants, recurrence or cancellation may create pending participant communication. Several saved edits may be consolidated into one later Send action. Minor Description wording edits do not by themselves create pending participant communication. Do not generate organizer-notification noise for every ordinary Accept response; Tentative/Declined responses may be surfaced more prominently because they are more decision-relevant.

- Creative Work OS provides no invitation-forwarding feature. Forwarding an email outside the product does not make the forwarded person an official participant, grant RSVP rights or expand Creative Work OS/Project access; the organizer must add the person and deliberately Send.

- External Contacts do not need Creative Work OS software/account. Use product-managed, standards-based calendar/email invitations where practical so Accept/Tentative/Decline responses can sync automatically back to Creative Work OS without connecting a user’s personal mailbox. Provide a secure browser fallback for RSVP without sign-up when provider RSVP cannot be relied on. Never guess a response if no valid RSVP is received. Updates and cancellations are sent through the same standards-based invitation mechanism when the organizer deliberately Sends them.

- External Contacts receive only deliberately shared scheduling/invitation information and never gain Project or Meeting-workspace access merely through invitation.

## 17.5 Organisation-wide Events

- Owner/Admin may create an Event shared with the entire Organisation. Normal Members cannot broadcast an item organisation-wide in MVP.

- Organisation-wide visibility is separate from participation; appearing in everyone's Schedule does not make everyone a participant.

## 17.6 Recurrence, Calendar Editing & Lifecycle

- Recurring Events/Meetings support occurrence/future/series operations. User-facing scope choices use This event/meeting · This and future · Entire series where relevant.

- Each recurring Meeting occurrence is an individual first-class Meeting with its own Meeting content/history while retaining an internal recurrence relationship for series operations.

- Calendar drag/reschedule/resize may change When directly for users with editing rights. Conflicts warn but do not block.

- Cancelled items remain historical records but are hidden from normal active Schedule by default. Delete moves the item to Trash and removes it from normal Schedule/Search.

- Project archive preserves its Events/Meetings and history, removes them from normal active Project Schedule, and pauses Project reminders without backlog firing on restore.

- Task records and Task due dates do not appear in **Schedule → Calendar** in MVP. A reminder attached to a Task may appear in **Schedule → Reminders** as a reminder link, never as the Task itself. A separate Task calendar/Task-on-Schedule overlay is Deferred unless usage evidence supports it.

## 17.7 Calendar Integration Boundary

- Creative Work OS is authoritative for Events/Meetings created in Creative Work OS. Standards-based external invitations are supported as above.

- Full two-way Google/Outlook calendar synchronization is not required for MVP. Future integrations may add busy/availability awareness or external-calendar overlays without automatically converting every external event into a Creative Work OS object.

## 17.8 Schedule Reminders Tab (MVP revision 4)

- The two tabs are **Calendar · Reminders**, within both My Work → Schedule and Project → Project Schedule; the existing My Work sidebar and Project navigation are unchanged. Calendar opens by default and retains **Month · Week · Agenda** and all Event/Meeting behaviour. No separate Reminders section, extra sidebar item, Calendar-reminders overlay or Reminder calendar block is added.
- The **Reminders** tab is a focused chronological list, not a second calendar, with an understandable **Overdue · Upcoming · Past** distinction and **New Reminder**. It includes standalone reminders and applicable reminders attached to Tasks, Events, Meetings or Projects; users may create and manage their own reminders here while source-specific reminder settings remain within their parent records.
- My Work Reminders lists the current user's own and deliberately addressed reminders across accessible work. Project Schedule Reminders is constrained to reminders genuinely associated with that Project and relevant to the current user; a personal reminder remains private even when linked to a shared Project object. Project access alone does not show every other user's personal reminder. Organisation Member/Team recipients do not acquire access to a parent Project/Task/file merely by receiving a reminder.
- Standalone reminders require a description and time, allow optional recurrence and explicit eligible recipients, and can optionally be associated with one Project without becoming Project-wide broadcasts. Attached reminders retain the parent link and relative/fixed-date behaviour; they are not independent editable copies of their source objects.
- A due reminder triggers a Notification, while its scheduled/reminder record can still be managed in Reminders. Marking a Notification read does not delete or automatically reschedule the underlying reminder. Dismiss acknowledges an occurrence; for recurring reminders it must not silently cancel future occurrences. Overdue means the scheduled trigger time has elapsed and the occurrence remains undismissed, whether or not notification delivery was verified; Past contains resolved/dismissed occurrences as appropriate. Delivery is a separate verifiable state, never assumed. No Snooze or invented Task completion semantics.
- Creation, changes, recurrence, dismissal, recipient expansion and deletion follow the same permissions, Restricted, offline/sync and honest-delivery rules as the existing Reminder model. Never promise a notification to another person until the new/changed reminder has synchronised and passed current recipient/permission checks.

# 18. Meetings

Meetings represent preparation, the permanent meeting record and related follow-up work. Every Meeting is also a scheduled item as defined in Section 17.

Required: Title · When

Optional: Project (zero or one) · Participants · Location · Link · Agenda · Minutes · Attachments · Related Tasks · Related

- Repeat belongs inside When rather than being a separate Meeting-content field.

- Meeting has no separate Description field in MVP; pre-meeting purpose/context belongs in Agenda. No Comments, Status, Priority, Meeting Type, Outcome database field or standalone Decisions database.

## 18.1 Agenda & Minutes

- Agenda and Minutes are separate flexible rich-text documents within the same Meeting.

- Agenda is the pre-meeting planning/preparation area. Minutes is the during/post-meeting permanent record.

- Agenda remains editable after the Meeting; do not auto-lock it or automatically copy it into Minutes. Minutes does not need a manual Complete/Close state.

- Agenda/Minutes do not impose rigid Discussion/Decisions/Actions database fields. Users may structure the documents with headings/bullets as useful.

- Users with edit rights may @mention Organisation Members who already have legitimate Meeting access. Mention is communication only: it does not invite, grant access or assign work. External Contacts are not mentionable in MVP.

## 18.2 Related Tasks

- Related Tasks contains normal Tasks related to this Meeting; there is no embedded Meeting-only task type.

- Users may create a new Task from Agenda or Minutes or add an existing Task to Related Tasks. A newly created Task automatically relates back to the Meeting and, for a Project Meeting, prefills that Project where permitted.

- The same underlying Task appears in the normal Tasks system and in Related Tasks; editing anywhere updates the same Task.

- Removing a Task from Related Tasks removes only the Meeting relationship. Meeting cancellation/deletion never automatically completes, cancels or deletes related Tasks.

## 18.3 Attachments & Related

- Attachments and Related are Meeting-level supporting material shared across Agenda, Minutes and Related Tasks and may be added before, during or after the Meeting.

- A Meeting Attachment never means “upload the file into Creative Work OS.” It references a real file in customer-controlled storage.

- Adding an Attachment may select an existing accessible file or save/copy a new file into an explicitly chosen customer-controlled storage location first, then create the Meeting-to-file relationship. A Work Space connection is never a required destination. Standalone Meetings likewise require real user-controlled storage for attached files.

- Creative Work OS stores only the attachment relationship/metadata plus permitted derivatives such as preview/index data; it does not retain the authoritative attachment binary.

- Attaching a file never changes the underlying provider's permissions. Meeting access does not automatically grant file access. If a participant can view the Meeting but cannot access the referenced file, show an unavailable/inaccessible attachment state without leaking file content.

- Related may reference Work Space Files, Project Library items, Organisation Library items, Project Documents, Schedule Events where indexed/permitted.

- Tasks are excluded from generic Related because they have the dedicated Related Tasks area. Projects are excluded because Meeting already has its own optional Project relationship. People/Contacts are handled through Participants. Other Meetings are not a generic Related type in MVP.

- Adding a Related item creates a reference only; it does not copy the item or change its permissions. Inaccessible related material must not leak through the Meeting.

## 18.4 Access & External Participants

- Project Meeting visibility/editing follows Section 17.3. Project Edit/Full Access may edit Agenda, Minutes, Attachments, Related and Related Tasks; Project View is read-only apart from the viewer's own RSVP if invited.

- A standalone Meeting is organizer-controlled by default. Invited Organisation Members may read the Meeting and RSVP once invitation is sent but do not automatically gain editing rights.

- An invited Organisation Member without Project access may access the Meeting itself but not the surrounding Project. The Project relationship is omitted; inaccessible Related/Task content is not exposed.

- External Contacts may receive/RSVP to the scheduling invitation but do not get access to the Creative Work OS Meeting workspace, Agenda, Minutes, Related Tasks, Attachments or Related in MVP. Sharing/export to external people is deliberate and separate from invitation.

## 18.5 Recurring Meetings & Lifecycle

- Each recurring occurrence is an individual first-class Meeting with its own Agenda, Minutes, Related Tasks, Attachments, Related and searchable/history identity. Recurrence relationships remain internal enough to support This meeting · This and future meetings · Entire series operations.

- Upcoming/Past is determined from When; no separate Meeting Status or manual completion state exists.

- Cancel Meeting means it was planned but will not happen; preserve the record/history and stop future attached reminders. Delete Meeting means the record should not exist: move it to Trash and remove it from normal Meetings/Schedule/Search.

- Meeting lifecycle never controls Task lifecycle. If a Meeting is trashed and later restored, its Task relationships may return with the Meeting; permanent Meeting deletion never deletes the Tasks themselves.

# 19. Email — Deferred / Not MVP

**MVP decision (28 October 2026):** Creative Work OS has **no Email feature** in its initial release. This section is an explicit exclusion boundary, not a feature specification.

- No Home → Email or Project Email destination, captured-message collection, read/unread state, personal Labels, correspondence sharing, message import or Gmail/Outlook add-on in MVP.
- No mailbox connection is needed for onboarding or routine product use. Google/Microsoft authentication and connected storage are distinct from mailbox authorisation.
- Gmail and Outlook remain the user's place to receive, manage, follow up on and search personal correspondence. Creative Work OS does **not** automatically ingest Project emails, their attachments or their approvals.
- An email-based approval, instruction or follow-up is known to Creative Work OS only if a user **deliberately records the information** in an existing supported object or saves an underlying file to customer-controlled storage and includes it through an existing file workflow. Such records must not pretend to be authoritative copies of original correspondence.
- Search/AI do not access external mailboxes, summarise unseen messages, infer missing approvals or provide correspondence reminders. They may only use available authorised Notes, Meeting Minutes, Tasks, Documents, file content and other supported MVP data; insufficient evidence must be stated clearly.
- Calendar invitations, RSVP correspondence, Organisation invitations, identity verification, transactional subscription notices and optional outgoing notification emails **remain in scope**, without a user mailbox capture connection or Email workspace.
- If evidence later justifies Email capture, **Project Email only** is the preferred direction for reconsideration. No decision has been made to build provider add-ons or forwarding import; preservation of originals, attachment accessibility, security, permissions and user friction require a separate design/implementation decision.
- Earlier detailed Home + Project Email requirements (including the post-27 October decisions) and the later Project-only alternative are retained in **Creative-Work-OS-Email-Design-Archive-2026-10-28.md** as historical reference; they are not MVP build requirements.

# 20. Notifications & Reminders

## 20.1 Notifications (MVP Notification Centre and delivery rules)

Notification = something changed that matters. **No global Organisation Activity Feed** is introduced, and Notification is not a log of every edit.

- **Entry and presentation:** One global bell in the product shell immediately before current-user identity, with a numeric **unread count** (not a work count or only a dot). Opening it displays a compact **Notification Centre panel** with **All / Unread**, recent items and **View All** for the full history/list. Do not create a Home destination. The centre's notifications remain accessible even when optional notification categories are disabled.
- **Reading and clearing:** A notification has meaningful source context and timestamp (relative display with exact time accessible as useful). Clicking an accessible item opens its actual record and marks that notice as read. Provide **Mark as read**, **Mark all as read** and **Clear read**. Clearing a notification removes only the alert, never its source Task/Meeting/Project; the bell badge counts currently unread items. Deleted or permission-revoked targets become neutral/unavailable, without leaking protected identity or leaving a working access route. Collate related messages where it reduces noise; avoid unbounded one-alert-per-Project/Task cascades after Team changes.
- **Meaningful triggers:** Direct/effective Task assignments and unassignments, direct @mentions/replies, substantive changes to Tasks followed by the user, sent Meeting invitations, relevant reschedules/cancellations, scheduled Reminders, new/lost Project access, and trust-sensitive membership, security, ownership or billing events for appropriate recipients. Follow the existing Task following/participant and Schedule invitation rules, including direct mention/assignment overrides. Routine file browsing, profile changes, trivial edits/reordering, and personal Board organisation are **not** automatic Organisation-wide notifications. Do not notify the actor of their own ordinary Task edits. A single event yields at most one effective alert per recipient even if several individual/Team paths apply.
- **Channels and preferences:** In-app is the primary channel; email is an optional supplementary **outgoing Creative Work OS alert**, not mailbox capture and not a Gmail/Outlook integration. Profile → Preferences → Notifications offers independent controls for optional In-app and Email categories; disabling email must not disable in-app and vice versa. **Mandatory security, account, ownership, subscription expiry/payment and billing-service notices** remain deliverable to the appropriate recipients even if normal alert categories are disabled. Subscription/trial expiry and restriction notifications remain mandatory in-app and by verified account Email for Owner/Admin as already locked. Never expose private provider email content or unnecessary Project details in message bodies. There is **no Project Mute, custom notification automation, complex delivery timetable or per-Project channel configuration** in MVP.
- **Permission/offline consistency:** Revalidate Organisation/Project/record access before listing, previewing, opening, sending or deriving notification content. Revoked access hides private Project names and snippets, including in caches, deep links and old notifications. Deduplicate arrivals after offline reconnection and Team membership churn, do not replay stale alerts as new, and follow existing local-first conflict/recovery rules. Notification history from a departed Organisation cannot grant access to it.

## 20.2 Reminders

Reminder = bring something back to attention at a chosen time. It is **not** a Task, a calendar Event, a Meeting or a replacement for those workflows.

- **Presentation:** My Work → Schedule and Project → Project Schedule each contain **Calendar / Reminders** tabs; the Calendar remains Events/Meetings only. The Reminders tab is the focused, permission-filtered chronological list for relevant standalone and attached reminders, with **Overdue · Upcoming · Past**. Details are in Section 17.8. The Notification bell delivers due alerts; it is not the normal creation/management surface.
- **Creation:** A standalone reminder has a description and trigger date/time; recurrence and recipients are optional. It can be created in the Reminders tab or through an explicitly user-confirmed, simple Ask / Search request. Task/Event/Meeting/Project reminders continue to be created and maintained in their respective source context via a contextual **Remind Me / Add reminder** action. A parent-attached reminder retains its original source identity; the list is another view of the same reminder, not a duplicate.
- **Timing:** Reminders may use fixed or parent-relative timing as applicable. Relative reminders follow parent date changes, fixed reminders do not. Multiple reminders are allowed where the parent supports them. Reminder occurrences do **not** occupy calendar availability or trigger Event/Meeting conflict rules.
- **Time-zone contract:** Every time-specific reminder stores and displays an explicit scheduling time zone (default the creator's current device/account-local zone at creation; no Organisation-wide default time zone). A one-off reminder represents one scheduled instant; the recipient sees it converted to their local time, not silently rescheduled to the recipient's clock. A recurring reminder keeps its selected wall-clock time in the creator-selected zone, including across daylight-saving changes. A parent-relative Event/Meeting reminder follows the authoritative parent occurrence's time/zone. When a Task/Project date lacks a clock time, obtain a deliberate reminder time rather than invent one. Nonexistent/ambiguous local DST times must be resolved deterministically, with an explicit valid choice/preview where needed; do not create duplicate firings or imply a different clock time without informing the creator. Exact time-zone library/notification mechanisms belong to the Technical Specification.
- **Missed/delayed delivery:** Keep the originally scheduled trigger timestamp distinct from the actual delivered timestamp. If a notification is delayed by connection/service interruption, identify it as late/overdue rather than claiming timely delivery; avoid replay storms, duplicate firings or a backlog of skipped Project-archive occurrences. The Reminders list does not claim that an alert was delivered if delivery status is unverified. Marking a notification read is separate from dismissing an occurrence.
- **Recipients/privacy:** Default **Me**. An authorised creator may explicitly address eligible Organisation Members/Teams without silently selecting participants or granting underlying Project, record or physical-file access. For recurring Team-addressed reminders, resolve current eligible Team membership when each future occurrence is due, deduplicating individual + Team overlap; do not retain former Team recipients without an independent valid path. Personal reminders remain private to their owner even when tied to a shared record; Project association alone does not publish them. Source titles/preview/links must be redacted where recipients lack source access; a neutral reminder may still be delivered if legitimately addressed without revealing the source.
- **Delivery and lifecycle:** A due reminder triggers a Notification. **Dismiss** acknowledges a fired occurrence; it is not a Task-completion action, does not cancel an entire recurrence series and is distinct from marking the Notification read. No Snooze in MVP. Task Done/Cancelled, Event/Meeting cancellation/deletion, parent Trash and Project archive pause/stop future attached reminders under established rules without backlog firing on restore. Standalone reminders can be edited, rescheduled or cancelled/deleted under ordinary owner/recipient rules.
- **Trust/offline:** A locally drafted reminder may be visible as locally saved/pending sync but cannot promise delivery to another Member before authoritative sync. Avoid duplicate notifications on reconnect, recurrence or Team overlap; respect Restriction and current access on every display/open/delivery path.

# 21. Search & AI

- A user may find **their own Board names and descriptions** through appropriate personal Search; Board existence, arrangements, membership and descriptive text are not Organisation-visible Search or AI sources. AI may follow accessible Board references in the current user’s authorised personal context, but may not treat Board placement as a Task assignment, an approval or an independent content record; source access must be checked afresh and denied sources must not leak through thumbnails/snippets or cached answers. Board content is not silently copied into Project/Organisation knowledge.

Search finds. AI understands.

## 21.1 Search

- Global Search and Project Search respect current permissions. Library-local Search matches accessible filenames and **file descriptions** across added real roots, including collapsed nested folders; results display source location and do not fabricate a cross-folder gallery.

- Search spans relevant names, descriptions, Reference Numbers, metadata, Notes, Task Comments, Meeting Agenda/Minutes, Project Documents and accessible connected-file content where indexed and permitted.

- Search should explain why a result matched where useful. Member results and external Person Contact results are distinct record types; distinguish same-name Contacts by Company and Designation. AI must not infer that different-Company Person Contacts or an internal Member and an external Contact are the same individual because of matching names/emails. Archived Contact records surface in deliberate archived/history searches and existing accessible Project contexts, not indiscriminately in active Contact pickers.

- Permission checks apply before displaying suggestions, autocomplete, previews/snippets, result metadata and historical items; inaccessible information must not leak through the search experience.

- Normal search should not casually mix Trash into active results. Archive/Trash discovery is deliberate and context-aware.

## 21.2 AI as a First-Class Operating Layer

AI is pervasive and context-aware across the product. It is not a separate top-level navigation destination.

- Prominent Ask / Search is always available. Home gives it the strongest visual treatment; normal non-Home destinations keep the context-aware composer without turning it into a floating assistant or separate destination. Project Dashboard is a deliberate presentation exception: it places the same underlying Project Ask / Search system prominently at the top and does not also show the normal bottom composer.

- Home context: ask/search the accessible workspace, including personal/private information the current user is legitimately allowed to access.

- My Work context: focus, overdue work, upcoming meetings, personal catch-up.

- Project context: cross-system Project understanding across accessible Work Space context, About, Notes, Documents, Tasks, Schedule, Meetings, Project Library, Team and Contacts. Studio-oriented examples include "What did the client approve?", "What changed in the brief?", "Find the latest structural information", "What is waiting on the consultant?" and "What is still unresolved?"

- Object context: Meeting summary/decision extraction, Task context, Note organisation, supported Document Q&A.

- Outside Home, Ask / Search starts from the current context and can broaden to the wider accessible workspace without a permanently visible scope selector. Project Dashboard remains explicitly Project-scoped in its visible entry treatment.

- On normal non-Home destinations, submitting Ask / Search may transition the current main workspace into a conversational session that combines search results, AI answers and first-class source links. On Project Dashboard, results/answers expand inline beneath the top Dashboard Ask/Search field so the Dashboard remains the surrounding Project-intelligence surface. Follow-up questions continue in the same underlying personal session; closing/returning to the originating destination does not delete the conversation.

- Selecting or previewing an object alone does not silently change the AI scope to that object. Opening the object establishes its normal object/Project context.

- Ask / Search interactions and any visible history are personal/account-scoped by default and do not become Organisation-visible content merely because they occur in an Organisation context.

## 21.3 Named AI Actions and Release Availability

Named AI actions are contextual capabilities/entry points, **not permanent Home or Project Dashboard prompt chips**. The resting Project Dashboard shows only the fixed **Ask or search this Project…** field. An action must not be advertised as available when the underlying MVP evidence or processing is insufficient.

**MVP, user-initiated:**

- **What Needs Attention? — rule-based:** surface verified overdue/unassigned Tasks, upcoming dates and explicitly represented exceptions from authoritative records. Deterministic product logic selects factual items; AI may explain them but may not generate unverified risk scores, speculate about bottlenecks or claim broad completeness.
- **Brief Me (My Work) — current-state briefing:** concise overview of the user's actual upcoming Meetings/Events, assigned Tasks, relevant Projects and verified attention items. Do not claim to know what happened since a previous visit without supported history.
- **Summarise — supported sources only:** summarise readable Notes, Meeting Agenda/Minutes, supported indexed documents and permitted Project information with source citations and coverage boundaries.
- **Find Related Information — basic:** permission-aware retrieval of associated accessible records and supported indexed sources; indicate association rather than inventing causal relationships.

**Post-MVP dedicated capabilities:**

- **Catch Me Up** and **What Changed?** as reliable, user-facing cross-time change-history analysis; they require verified historical change coverage and cannot be reconstructed from only current record values or file modified timestamps.
- **Prepare Me for This Meeting** as advanced cross-system meeting preparation, predictive/risk analysis, advanced prioritisation and AI-suggested multi-step shared-work changes.

A user may still type any question into unified Ask / Search in MVP. The product must answer only within its actually supported and verified capabilities, clearly state when historical comparisons or other advanced actions are unavailable, and offer grounded current-state retrieval when relevant. Labels in this list are not promises of unsupported launch features.

## 21.4 AI Action Safety

- AI may read and reason over accessible structured context and indexed content. AI may not edit Organisation Library masters, bypass direct Project-Library transfer restrictions, treat a cached unavailable source as currently accessible, or silently copy/move/delete physical files. Any proposed file operation uses the same explicit permission and storage-destination checks as the ordinary UI.

- AI should link back to supporting sources and distinguish discussion from confirmed decisions.

- AI must not invent history or claim understanding of unsupported file content. It must not claim to know client approvals/instructions from messages existing only in Gmail/Outlook; where the answer depends on such correspondence and accessible Project evidence is insufficient, say so.

- **General AI-proposed Task creation and Note/record updates are post-MVP**, not a promised launch feature. Whenever such actions are later supported, changing shared Project data requires an editable proposal, explicit user confirmation and current permission checks; the MVP only offers the separately scoped Project prefill/normal creation navigation and confirmed simple Reminder creation described elsewhere.

- When a proposed shared action contains information derived from a private source, the confirmation must explicitly disclose that the resulting content will become shared.

- AI does not bypass established creation flows for significant shared objects in MVP. For example, a Home request to create a Project may navigate/prefill Projects → New Project, but Project creation is confirmed in the proper creation flow.

- In Restricted mode, Search remains available over existing permitted information; AI actions requiring new processing explain that AI is unavailable while the Organisation is read-only.

The workspace remembers the work. AI helps you understand it.

## 21.5 Source-Grounded Answers, Scope and Missing Evidence (MVP)

- All substantive factual statements about workspace state, people, deadlines, decisions, files and approvals must be supported by accessible authoritative records or verifiable provider metadata, with directly openable citations/source links where permitted. Structured dates, counts, statuses and assignments must be calculated/retrieved by deterministic systems rather than guessed from narrative model output.
- An AI-generated answer must distinguish **discussed / suggested / assigned / confirmed / approved**, and **last modified / issued / delivered / approved**. A file modification is not proof of its content revision; an edited Note is not proof of an accepted decision; absent email inbox access means external correspondence cannot be treated as evidence.
- Answers must expose relevant scope, period, source freshness, unsupported file formats, indexing limits, incomplete/unavailable providers, conflicting records and unavailable historical coverage. Do not assert "all", "nothing outstanding", "latest approved" or other completeness/authority claims when the evidence set is partial.
- Ask / Search respects current user and object permissions at retrieval, generation, citation display and opening; caches and personal conversation history cannot revive revoked data or allow protected previews. Distinguish a past answer as historical from refreshed current state.
- The acceptable fallback is **"I cannot verify that from the available information"** and links to the limited known facts. No inferred client approval, autonomous conclusion or fictitious design issue is acceptable merely to provide a fluent response. Generative AI is not guaranteed error-free, so scope, tests and abstention must be engineered and evaluated.

## 21.6 Conversation UX and Safe Action Boundaries (MVP)

- One unified Ask / Search accepts both find-and-open intent and natural-language questions without a user-facing mode switch. Search results and cited AI synthesis can coexist. Show useful match explanations and available source boundaries, not fabricated search hits.
- The user owns personal, account-scoped conversation history with **resume · rename · delete · new conversation** and follow-ups. A follow-up inherits its current authorised scope, including a Project where relevant, until the user deliberately changes/broadens it; opening a search result alone does not silently transfer the conversation to another Project. Keep historical answers identifiable as snapshots; never represent old output as a newly verified current answer.
- AI may answer/read immediately when verified. **General AI-proposed shared Task/Note edits are post-MVP**; whenever they are supported, they remain editable proposals requiring explicit confirmation in the normal workflow, fresh permission checks and clear private-to-shared disclosure. MVP permits only explicitly scoped lightweight assistance (for example Project-creation prefill and the confirmed simple Reminder flow). No autonomous multi-step write agents, direct provider-file mutations or provider-access bypasses.
- A simple time-specific standalone Reminder request may yield a fully specified, user-editable reminder confirmation in its established Schedule workflow; the AI system must not silently create or address reminders or guess ambiguous time/recipients. Other missing advanced action capability is explained, not simulated.
- Restricted/Offline states preserve local permitted Search where available while new processing may be unavailable; the combined Ask / Search control stays discoverable and gives honest, contextual limitations instead of silently inventing cached answers.

## 21.7 Deterministic Brief Me and What Needs Attention? (MVP revision 5)

- **What Needs Attention?** uses a defined, current-state rule query rather than AI-discovered risks. Supported default categories are (a) active Tasks assigned directly or effectively to the current user that are overdue, (b) those due today or within the next **seven calendar days**, (c) unassigned active Tasks in the *current accessible Project scope* when the viewer can act on assignment, and (d) verified action-required exceptions already represented by a native system (for example unsent meeting updates requiring the current organiser's action). Exclude Done/Cancelled/trashed Tasks and cancelled Meetings. Do not claim an unread Notification is itself proof of unfinished work. A Project-scoped request may show relevant Project-wide Task exceptions allowed by the viewer's access; a personal My Work request must not silently scan every Organisation Project because the viewer is an Admin/Owner.
- **Brief Me** defaults to current local today, with upcoming dated commitments within the next **seven calendar days** stated separately. It may report current permitted Tasks, upcoming attended/invited Events/Meetings, source-verified Project context and the same qualifying rule-based attention items. It is not a change-history or client-approval inference; it does not claim knowledge of external emails or non-indexed files. An explicitly requested time window overrides these defaults only where the accessible records support it.
- Task Start/Due fields are date-only: compare their calendar dates to the viewing user's current local date without inventing a Task time or stored Task timezone. Events, Meetings and Reminders use their actual scheduled time zones. Relative terms (today, this week, next seven days) must be labelled with their actual date range and viewing time zone. Counts must deduplicate overlapping Task/Team paths and should not be added across categories as if mutually exclusive. Show source-record links and relevant evidence freshness. If source coverage is partial/offline or permission state uncertain, provide a **partial briefing** with the limitation stated—not an all-clear, automatic priority ranking, risk prediction or fabricated completeness.
- **Do not conflate the action with the Project Dashboard section:** the resting Dashboard's conditional Needs Attention section continues to exclude Tasks already covered by its Task metrics. A user-initiated What Needs Attention? answer may combine verified rule categories because it is a different explicitly requested view; it must not create a second Dashboard Task summary or permanently visible AI prompt chips. Reliability must be tested with expired dates, changed Team assignments, revoked Projects, incomplete sources and conflicting date/time-zone information before release.
# 22. Permissions

- **Boards:** Owner is always the current individual user, not Project Owner or Organisation Admin/Owner. Their private Board layout, Name, Description and references remain private; Organisation role-derived Project privileges never grant access to another member’s Boards. Each linked record continues to enforce its normal Creative Work OS and underlying-provider permission independently. Restricted Organisation mode does not authorise new Board edits simply because the Board is personal; preserve access to permitted existing Board content under the normal restricted/read-only rules.

Organisation Role != Project Access != Project Team membership != underlying storage permission, except that Organisation Admins and Owners inherently have Full Access to every Project.

The accepted access model remains unchanged: Organisation roles are **Member · Admin · Owner**; Project access levels are **View · Edit · Full Access**. Do not rename Project Full Access to `Admin`, and do not create a separate Library Manager role in the current model. Admin/Owner remain Organisation roles and manage the Organisation Library. Storage/provider permissions remain a separate physical-file authority.

## 22.1 Organisation Roles

| **Capability**                                   | **Member** | **Admin** | **Owner** |
|--------------------------------------------------|------------|-----------|-----------|
| Normal workspace use                             | Yes        | Yes       | Yes       |
| View relevant People/Teams                       | Yes        | Yes       | Yes       |
| Invite/manage Members                            | No         | Yes       | Yes       |
| Promote Member to Admin / demote Admin to Member | No         | Yes       | Yes       |
| Manage Teams                                     | No         | Yes       | Yes       |
| Edit shared Contacts / restore archived Contacts | Yes        | Yes       | Yes       |
| Archive unused Contacts                           | Yes        | Yes       | Yes       |
| Archive dependent Contacts / merge / safe permanent deletion | No | Yes | Yes |
| Manage Organisation Library                      | No         | Yes       | Yes       |
| Manage General / Organisation Connections       | No         | Yes       | Yes       |
| Manage Subscription & Billing except cancellation | No       | Yes       | Yes       |
| Automatic Full Access to every Project           | No         | Yes       | Yes       |
| Add Owner (recipient accepts)                    | No         | No        | Yes       |
| Remove/demote another Owner / transfer Primary Ownership | No | No | Primary Owner only |
| Cancel subscription                              | No         | No        | Yes       |
| Delete Organisation                              | No         | No        | Primary Owner only |

## 22.2 Project Access

| **Capability**                                      | **View** | **Edit** | **Full Access** |
|-----------------------------------------------------|----------|----------|-----------------|
| View/search Project                                 | Yes      | Yes      | Yes             |
| Edit About / Notes                    | No       | Yes      | Yes             |
| Add files, add, disconnect and reconnect folders, hide/remove included items, manage Work Space metadata and create/rename/move/copy real files/folders in Work Space or Project Documents (subject to provider permissions) | No | Yes | Yes |
| Add/remove Project Library sources, edit file-only descriptions and organise real folders, subject to provider permissions | No | Yes | Yes |
| Add/manage Project Documents files, folders and source connections | No | Yes | Yes |
| Create/edit Tasks, Schedule, Meetings               | No       | Yes      | Yes             |
| Manage Project access                               | No       | No       | Yes             |
| Add/remove Project Team Members or linked Teams      | No       | No       | Yes             |
| Maintain Project Groups (no access grants)           | No       | Yes      | Yes             |
| Manage Project Contacts and Project Roles            | No       | Yes      | Yes             |
| Approve higher-risk Project Library recovery/replacement where required | No | Yes, verified/confirmed operations | Yes |
| Permanently discard preserved disconnected-source metadata | No | No | Yes |
| Delete file or folder from storage | No | No | Yes |
| Archive/Delete Project                              | No       | No       | Yes             |

- Any active Organisation Member, Admin or Owner may create a Project. The Project creator receives Full Access automatically.

- Every Organisation Admin and Owner inherently has Full Access to every Project. Role-derived Full Access cannot be removed at Project level; the person must cease being an Admin/Owner first.

- When Admin/Owner status ends, the role-derived Full Access ends automatically; any separately granted individual permission or Team-derived Project access continues according to the normal Project-access rules.

- Any user with Project Full Access may grant **View, Edit or Full Access to an individual active Organisation Member**; **Organisation Teams may receive only View or Edit**, never Full Access. Project Team addition carries the corresponding access grant; Manage Project Access may separately authorise people who are not Project Team Members. A new Project Team individual defaults to Edit, a new linked Team defaults to View. Existing independent individual permissions are not overwritten by an add-flow default.

- External Contacts cannot receive Project access in MVP because they do not have product access; client/external login remains outside the launch scope.

- If multiple active linked Teams grant access, the highest Team-derived permission applies (View or Edit only); an explicit individual Project permission overrides Team-derived access, even if lower. Organisation Admin/Owner inherent Full Access overrides both. Removing one linked Team or Project Team membership removes only that path, not an independent Project access grant. Group membership has no access effect.

- Full Access does not bypass underlying storage permissions.

- This dual-permission rule applies product-wide to file-backed objects: Creative Work OS access governs the record/context, while opening, previewing where source-derived, replacing, copying or deleting the physical file remains subject to the underlying storage/provider's availability and permissions.

- Creative Work OS must not claim that a source file is immutable or `protected` merely because the in-product record is restricted. If the storage provider grants a person independent write authority, that person may still modify the file outside Creative Work OS.

- Normal users should primarily see the capabilities they have, not storage-protection diagnostics. Permission/setup warnings belong to responsible Admin/Owner or Project Full Access management surfaces when they can act on them.

- Shared Project hierarchy administration is separate from Project content access: Owner/Admin manage Sections/Subsections; Full Access to a Project permits moving that Project into an existing shared Section/Subsection but does not grant authority to create, rename, reorder or remove the Organisation-wide hierarchy.

- Special participation rights remain for Task assignees and Schedule participants even when their Project access is View.

- Admin/Owner role-derived Full Access does not automatically make every Project part of My Work; My Work uses meaningful involvement.

- When Project access is lost, the loss propagates across Projects, My Work, Search, AI, Notifications, direct/deep links, personal pins and Project-derived access to shared objects. Another independent legitimate access path to the same underlying object remains valid. Team membership changes and Project Team removals must recompute access by path, rather than treating the Member as one permanent flat permission entry.

- Permissions follow the object, not where it is displayed. My Work, Search, Notifications, AI, Home and deep links never grant additional access.

- Owner/Admin may manage Member/Admin membership, but neither can delete another user's personal Creative Work OS account. Existing Owners may add an Owner with acceptance; **only the Primary Owner** may remove/demote another Owner or transfer the Primary Owner designation, subject to reauthentication and recovery safeguards. An Admin cannot remove/demote/deactivate any Owner, and no action may leave the Organisation without a Primary Owner.

# 23. Local-First, Offline & Desktop Companion

The local-first claim must be substantive, not merely caching.

- Core project intelligence should remain usable offline where practical: Project structure, About, Notes, Document/Library metadata, Work Space file metadata, Tasks, Schedule, Meetings and other locally indexed permitted context.

- Do not auto-download every customer file. Opening the authoritative source depends on actual storage availability. Permission-aware local caches/derivatives may support search, previews or offline context where appropriate, but they are not authoritative source-file storage.

- Different-field offline edits may merge safely. Incompatible same-field edits require a conflict flow; never silently discard user input. Ordinary Contact edits may be locally drafted/synced when authorised; security-sensitive membership, Team-to-Project access grants/revocations, owner changes and Contact merges/deletion require current authoritative permission checks and may not be committed as unverified offline rights changes.

- Long-form Meeting/Project Notes should preserve both changes if safe merge is impossible.

- Offline is a supported state and is shown globally only while offline. Normal Online/Synced/Syncing states are not persistently displayed.

- Previously authorised users may create Projects offline. Offline-created work becomes locally available immediately and synchronises when connectivity returns.

- If Organisation/Project access was revoked before an offline device learns about it, the device may temporarily operate under its last known authorisation until revocation becomes known or offline authorisation expires. Once known, access is locked immediately. The exact offline-authorisation duration is a later security/implementation policy.

- If unsynchronised work exists when authorisation is found to be invalid, the product must not silently upload it into an Organisation the user no longer has access to and must not silently discard it; preserve it for recovery/export according to implementation policy.

- If an Organisation becomes Restricted while a device is offline, edits made before the device learns the new state are preserved locally and remain pending; further normal editing stops once the state is known.

- Personal Board names, descriptions, sections, placements, draft states and ordering are locally usable where authorised. Autosave distinguishes local persistence from completed sync; concurrent Board arrangement edits must not silently discard either user/device's changes. When conflicts cannot be merged safely, retain recoverable versions or explicitly reconcile. Source access is revalidated before displaying cached Board details once updated permissions become known.

- Local Creative Work OS data is account-scoped. Signing out locks that account's local workspace context/index/cache so another account on the same device cannot access it. This does not delete or lock customer-controlled physical creative files.

- Current authentication/permissions are authoritative for Back/Forward navigation, restored tabs, cached screens and stale direct links once changes are known; previously rendered protected content must not remain accessible merely through navigation history.

## 23.1 Desktop Companion

- Local/NAS filesystem access.

- Native application launching.

- File identity move/rename tracking.

- Connected-folder/file indexing, native application launching, explicit storage-connection workflows and authorised real-storage operations initiated from Work Space.

- Local cache and offline synchronisation support.

# 24. Lifecycle, Trash, History & Recovery

Archive = real/history but no longer active. Trash = should not be here / was deleted.

- Recommended MVP Trash retention: 30 days by default, with configurable policies later.

- Projects: Archive is normal end-of-life; Delete → Trash; restore restores Project relationships and child records. Home remains lifecycle-neutral: archive/trash states live inside Projects and appropriate recovery surfaces, not as Home destinations.

- Tasks: Done/Cancelled are workflow states; Delete → Trash.

- Schedule: Cancel is lifecycle; Delete → Trash.

- Meetings and Project Notes: Delete → Trash; deleting Notes removes attachment references, never actual attached files.

- **Personal Boards:** Delete → personal Trash/recovery, with immediate Undo where reliable; Board deletion and section/card removal never delete referenced records. Restoring a Board must revalidate source access before exposing old names, thumbnails or other protected details. Section/card removal uses reliable immediate Undo without requiring Trash entries for each placement.

- Contacts/Companies: all active Members may edit (including archived records), restore, and archive unused Contacts; Owner/Admin may archive Contacts with existing relationships, merge genuine duplicates and permanently delete only records without the protected direct Project/People associations defined in Section 7.4. Existing archived Project Contacts remain visible in their Projects, and archiving Company/Person never cascades to the other. Prefer Archive when history exists.

- Members: use Remove from Organisation / Leave [Organisation Name] to end active membership while preserving historical membership context. Former Members are retained where history matters; offboarding clears sole unfinished Task assignments without deleting work and flags future Meeting responsibility for review. Organisation Teams similarly prefer Archive, but restore never silently reinstates former Team-derived Project access/Task/Schedule participation.

- Libraries and Project Documents use source inclusion/hide/disconnect instead of archive of a separate formal Document record. Archiving/deleting a Library record never silently deletes its physical file; real-file deletion is a separate explicit and permission-gated operation.

## 24.1 Shared Objects During Project Deletion

- Deleting a Project affects Project-owned child objects and source-inclusion records, but **never automatically deletes customer-controlled physical files or folders** from Work Space, Project Documents or Note attachments. It also never deletes shared organisation-wide objects such as Contacts independently linked elsewhere.


## 24.2 History / Provenance

- No global Activity Feed in MVP. Personal Board edits do not create routine Organisation-visible activity or notifications; recoverable personal history/Undo must not be exposed to other members.

- Internally retain who/when for membership, Team/Project-access changes, account Email/security/session changes, sensitive provider-connection changes, Library/source-connection changes, destructive actions, Work Space/Project Documents source add/connect/disconnect/reconnect, hide/remove and destructive storage operations, Task assignment/status changes, Contact merges/deletion and similar trust-sensitive events.

- Expose lightweight provenance where useful, e.g. Added by, Last edited by, Captured by.

- Collaborative Notes may retain internal revisions for recovery/conflict protection without exposing a formal Versions UI.

- MVP provenance must be sufficient for its established security/recovery/record functions, but **does not promise complete historical event coverage for Catch Me Up or What Changed?** These dedicated comparisons are post-MVP; future history/event schemas should be planned without prematurely claiming old data can be reconstructed or introducing a visible Activity Feed.

- Project creator is retained as historical provenance even if the creator leaves the Organisation. Creator provenance does not create permanent Project ownership.

## 24.3 Membership, Account & Organisation Exit

- Remove from Organisation is an Owner/Admin action that ends a Member/Admin's active Organisation access, frees the active Member seat and preserves historical attribution. It does not delete that person's Creative Work OS account.

- Leave [Organisation Name] is the individual's equivalent action: it ends their active membership but keeps their account available to join or create another Organisation. The Primary Owner must first complete an accepted Primary Ownership transfer before leaving or deleting their account; non-primary Owners follow the separate voluntary exit rules in Section 3A.2.

- Delete Account is available only to the account holder. It ends the personal Creative Work OS account and removes personal account data where applicable, while Organisation-owned/shared records and necessary historical attribution may remain.

- Delete Organisation is a separate **Primary Owner-only** action governed by the explicit 30-day recovery and final-deletion rules in Section 3A.6. Removing a Member, leaving an Organisation, cancelling a subscription, deleting an account and deleting an Organisation must never silently trigger one another.

- When a **pending Organisation deletion** becomes known to a device, normal shared-work editing and participation stop, with only authorised recovery/export controls available during the 30-day window. When **final Organisation deletion** becomes known, workspace access ends and the account returns to the no-active-Organisation flow. A neutral "This organisation is no longer available" state may be shown. Customer-controlled physical files remain untouched.

- A Project does not require ownership transfer when its creator leaves. The Project remains Organisation-owned; Admin/Owner retain inherent Full Access and other existing Project access paths continue.

## 24.4 MVP Archive, Trash and Restore Access Paths (revision 5)

- **Discoverability without a new global destination:** Access archived Projects and Project Trash through **Home → Projects** in deliberate **Archived** and **Trash** states. Use source-specific recovery entry points for other native records: Tasks in the Tasks view, Events/Meetings in their Schedule/Meetings contexts, Project Notes inside the Project Notes list, and private Boards within My Work → Boards. Contacts retain their separate Archived Contacts browsing; file inclusion Hide/Remove/Disconnect and actual provider Trash are never presented as Creative Work OS record Trash. Do not add Archive/Trash destinations to Home, the global top navigation or the personal sidebar.
- **Authority:** Project Archive/Delete/Restore requires current Project **Full Access**, including Admin/Owner role-derived Full Access. Restoring or managing trashed Project child records requires the same **current** object/Project authority that permits ordinary create/delete/edit for that type (with the existing Task participant restrictions); a stale pre-deletion grant does not override later revocation. Personal Board recovery is account-owner only. A user without valid access sees neither protected Trash contents nor an old protected record through history, links or Search.
- **Lifecycle:** A deleted Project's children and native contextual relationships are restored together through Project Restore; do not offer standalone child restore into a still-trashed Project. An independently deleted child may be restored if its parent is active and the user's authority remains valid. Restore returns the same stable record identity and permitted relationships where they still exist; do not recreate deleted users/Projects, auto-grant former rights, resend invitations, replay reminders, revive cancelled participation or copy customer-controlled physical files. If restoration is partial because dependencies were independently removed, show an explicit impact/result summary.
- **Retention/status:** MVP normal native record Trash retains recoverable entries for **30 days from deletion** by default, displaying the scheduled removal date where possible; final purge after retention is not Undo or provider recycle-bin recovery. Preserve the established separate **30-day pending Organisation deletion** process and its Primary Owner recovery path. Archive is not Trash, and archived Projects are historical/readable by permitted viewers without automatically participating in current My Work. All recovery actions require authoritative online confirmation; while offline or Restricted, browsing locally permitted historical states may continue but prohibited writes cannot be committed. Failed restore must not claim success.
# 25. Data Portability

Customer project intelligence is exportable; the product must not make customer data hostage to the product. **A minimum usable native-record export is required in MVP**; optional copying of customer-controlled physical files is post-MVP.

## 25.1 MVP export permissions and entry points

- **Project:** A current Project **Full Access** user may choose **Export Project Data** from the Project's contextual header/actions or authorised row menu in **Home → Projects**. Product and provider/source authorities are revalidated at export creation and delivery. Project View/Edit alone do not authorise an entire Project export; the ordinary user's access to records remains available through normal product features.
- **Organisation:** An active **Owner or Admin** may use **Organisation Settings → General → Export Organisation Data** for permitted Organisation-native shared records. During the 30-day pending Organisation-deletion period, only the **Primary Owner** uses the restricted authorised recovery/export surface; no one resumes normal workspace work. Restricted mode does not remove permitted export access, although it may require connectivity and current security reauthentication.
- **Personal:** Each signed-in account may use **Profile → Account & Security → Export My Data** for their own personal Profile/Preferences data, Pins, private Boards and saved personal AI conversation history where lawfully retained; do not silently export Project-owned records by following private reference cards. Organisation Admins/Owners may **never** export another Member's private Boards or conversations merely because of their role. After account deletion, normal sign-in export is not a substitute for the applicable account-data process.

## 25.2 Minimum export payload and format

- MVP export is an openly readable **ZIP package** of structured **JSON**, with **CSV tables** and **Markdown text** for relevant human-readable lists/narratives. At minimum, Project export contains available authorised Project identity/hierarchy, About, Note content/category, Tasks and permitted Comments/assignees/status/dates, Schedule Events, Meetings with permitted agenda/minutes and participants, Project Contacts context and Project Team/access context appropriate to the exporter, plus **reference-only manifests** of Work Space/Project Documents/Project Library source inclusions, available descriptions/metadata and source availability. Native records retain stable identifiers and relationships so the export is interpretable; do not promise full commercial interchange compatibility.
- Organisation export contains the accessible shared Organisation configuration and People/Teams/Contacts, Organisation Library metadata/source manifests and the collection of authorised Project exports, respecting current access and protected/secret fields. Personal export includes the individual's account profile/preferences, Pins, private Board names/descriptions/sections/order/source-reference manifests, and retained personal conversations **only for that user**. A reference manifest conveys no current/future file access or Organisation membership. Before packaging saved personal conversations or Board/Pin reference detail, revalidate current source permissions and redact no-longer-authorised source quotations, citations, names, thumbnails and AI derivatives; the personal export is not a route around revoked Project/provider access.
- **No physical creative-file binaries** are copied into the MVP package by default: the files remain in customer-controlled storage. Provider paths, names, previews, caches and per-file descriptions are included only when the exporter is currently authorised to see them under both relevant Creative Work OS and source/provider rules. Never export provider credentials, OAuth tokens, payment-card secrets, signed access URLs, confidential account recovery materials, deleted/trashed material outside the chosen authorised export scope, or personal Gmail/Outlook correspondence.

## 25.3 Trust, error and future expansion

- Offer an explicit **scope/content preview** and warnings about private/sensitive shared data before confirming; indicate export time, permitted scope and whether unavailable/disconnected/unindexed sources or revoked items were omitted. Provide a machine-readable omissions/coverage manifest where feasible. **Never label an export complete if known eligible source coverage is missing**, and do not invent missing file content. A rejected, interrupted or failed export remains failed/partial rather than a successful downloadable file. The export download must have secure access and a limited lifetime; exact packaging, background processing and expiration are implementation details.
- Export is read-only, never shares underlying source files or creates new product/providership permissions. **Future expansion** may include richer interoperable formats and optionally copying individually authorised physical source files directly from their actual storage at export time; this does not change Creative Work OS's non-hosting architecture.

# 26. Integrations

Capability first, provider second. External systems own their data; Creative Work OS owns context and relationships.

- **Storage in MVP:** Local/NAS · Google Drive · OneDrive · Dropbox · other supported providers, subject to the existing storage-connection rules.
- **Calendar direction:** Google Calendar · Outlook Calendar · others where practical; no full two-way calendar sync in MVP. Standards-based meeting/event invitations and optional transactional notification emails remain in scope independently of mailbox capture.
- **Email capture:** **Not in MVP.** No Gmail/Outlook mailbox connection, capture add-on, message forwarding/import, Home Email or Project Email. Existing personal mailboxes remain the place to manage correspondence and follow-ups.
- **Future communication direction:** If evidence supports Email later, evaluate Project Email only, not a personal Home Email archive; revalidate technical approach, consent, preservation and Project permissions before implementation. Microsoft Teams, Slack and other communications capture are likewise deferred; no automatic dependency on first shipping Email.
- **Future PM integrations:** Asana · ClickUp · Monday · Trello, if useful.

- Non-storage integrations should initially favour reading, context, linking and opening rather than destructive two-way control. Work Space storage is the deliberate exception: authorised file/folder structural operations may write directly to the connected real storage under the explicit rules in Sections 14–15.

- Disconnected integrations retain captured/project context where possible even if the live source becomes unavailable.

# 27. MVP Build Sequencing

Product architecture is broader than the first validation build. Build sequencing should protect the core hypothesis while keeping the launch product internally coherent.

## 27.1 Core Validation MVP

Primary launch focus: architecture, interiors, landscape, urban design/planning, and multidisciplinary built-environment studios. Product defaults and examples should serve these spatial and built-environment practices first without hard-coding the platform to discipline-specific workflows.

- Organisation / roles / People / Teams

- Authentication / accounts / Organisation creation / invitations

- Trial / subscription / billing lifecycle foundations

- Home

- My Work including **Boards and Pinned**

- Tasks including Task Comments

- Schedule

- Meetings

- Notifications

- Reminders (Schedule → Calendar / Reminders tab model)

- Contacts / Project Contacts

- Projects / Overview knowledge base / Project Dashboard / Project Notes / Project Documents

- Organisation Library

- Project Library

- Work Space / connected storage / real storage operations / indexing & Hide/Show

- File Connection Engine

- Desktop Companion essentials

- Stage / Progress

- Permissions

- Unified Search / source-grounded current-state Project Q&A / personal conversations / basic Summarise and Find Related / rule-based What Needs Attention? / current-state Brief Me / basic documented product help

- Optional **Help & Guides** (available to all, not compulsory to complete), contextual Learn more, protected deep links and consistent eligible-record Copy Link

- Fundamental local-first/offline behaviour

- Contextual Archive/Trash/Restore and minimum Project/Organisation/personal native-record export (Section 25)

- Deterministic rule-based Brief Me / What Needs Attention? evidence and QA, explicit reminder scheduling time-zone behaviour


Primary validation question: Can a spatial or built-environment design studio organise project intelligence around existing files and existing storage without being forced into a new file system?

## 27.2 Post-MVP Capability Expansion

- Dedicated **Catch Me Up** and **What Changed?** based on validated cross-time change histories; sophisticated meeting preparation, predictive risk/prioritisation and advanced proposed multi-step changes. MVP **already includes** source-grounded current-state Q&A, basic Summarise, Find Related, Brief Me and rule-based What Needs Attention? as set out in Section 21; avoid describing all summaries as post-MVP.

- Other capabilities explicitly listed as Deferred / Not MVP in Section 28, only when evidence supports them.

# 28. Deferred / Not MVP

- **Project-shared Boards, Board-to-Board links, Board sharing, freeform/infinite canvas, standalone Board content, Board List layout, manual card sizing/presentation controls, Quick Preview, templates and advanced Board visual customisation** are not in MVP. Personal Boards with Stacked and wrapping Grid are MVP; Organisation and Project Library browsing/source structure is now locked in Sections 11–12.

- **All Email capture and Email workspace functionality:** No Home Email, Project Email, captured correspondence, provider add-ons, direct/Team sharing, captured attachments or Gmail/Outlook mailbox search in MVP. If later justified, assess **Project Email only**; see Section 19 and the deferred Email design archive.

**Permanent architecture rule, not merely deferred:** Creative Work OS is not a customer-file or attachment hosting service. It may store native product data/metadata and permitted derivatives/caches, but authoritative customer files remain in customer-controlled storage unless this Product Specification is deliberately revised at architecture level.

- Optional studio templates for About fields, real Project Documents folders, Project Library folders and Stage values (later; never mandatory).

- AEC-heavy document-control complexity is not part of the launch product: do not hard-code Discipline, Drawing Type, Revision, Issue Status, Sheet Size, RFIs, submittals, drawing registers or BIM coordination workflows unless later evidence supports them.

- CAD/BIM geometry parsing, proprietary viewers and geometry comparison


- Full CRM pipeline / sales automation

- ERP, customer billing/invoicing, accounting, payroll and HR (Creative Work OS's own SaaS subscription/billing is required product infrastructure, not a deferred studio-facing module)

- Native full chat / channels / DMs — *superseded for internal direct, group, Project and Team Chat by Approved Amendment (2026-12-16). Public channels, external messaging services and voice/video calling remain deferred.*

- Client portal/login

- Dedicated Reviews & Approvals workflow (use Tasks + Project Notes + Meetings + Project Documents for now, with external Gmail/Outlook correspondence remaining outside the product)

- Time tracking / timesheets / billing rates

- Resource/staff capacity planning

- Template marketplace and advanced automation


- Universal relationship graph

- Visible File Versions/Revisions system

- Global Activity Feed

- Reactions, subtasks, checklists and milestones

- Meeting Type system, Outcome database field and standalone Decisions database

- Project Notification Mute and Reminder Snooze

- Task Calendar view / Tasks-on-Schedule overlay (consider later only if evidence supports spatial Task planning)

- Full two-way external calendar synchronization/import as a general calendar replacement

- Slack/Teams/WhatsApp communication capture in MVP

- Multiple simultaneous active Organisation memberships, Organisation switching and multi-Organisation account UX (MVP supports one active Organisation membership per account).

- Home display-style personalisation such as Standard vs Cards. The architecture may accommodate it later, but MVP ships one fixed Home information hierarchy.

- A special confidential/restricted Project capability that can exclude normal Admin role-derived Project access. Do not add it unless customer evidence demonstrates a real need.

# 29. Edge-Case Completion Standard

- This audit now includes **personal Boards**: ownership and Organisation scope, source identity, repeated placements, optional sections, exact Undo, source permissions, provider access loss, navigation state restoration, offline draft and concurrent edits, privacy-aware Search/AI and export/recovery. Record identity and content stay governed by their original section.

No feature is considered complete merely because its happy path is designed. Before leaving a section, review the following dimensions and explicitly classify unresolved items.

**1.** Creation

**2.** Editing

**3.** Deletion / archive / cancel / Trash

**4.** Ownership / assignment

**5.** Permissions

**6.** Empty states

**7.** Optional information

**8.** Relationships

**9.** Duplication

**10.** Moving / reorganisation

**11.** Conflicts

**12.** Completion / lifecycle

**13.** People changes

**14.** Offline / sync

**15.** Search / discovery

**16.** History / context

**17.** AI implications

Resolution classes: Must solve in MVP · Should solve later · Do not need to solve

Home, My Work / My Projects, personal Boards, Tasks, **Schedule including its Reminders tab**, Meetings, Pinned, Overview, Project Notes, Project Documents, Organisation Library, Project Library, People, Organisation Teams, Project Team/Access and Home/Project Contacts have undergone the agreed MVP edge-case review. The 17 November cross-product UX pass additionally covered **Pre-Home entry, Deep Links, Help & Guides, Search & AI evidence/phase boundaries, editing consistency, offline and recovery**, with implementation mechanics left to the Technical / Build Specification. The multi-source file-connection architecture has also been reviewed for source overlap, offline/unavailable states, identity, visibility, permissions, reconnection and actual deletion. Routine security/accessibility/state behaviour follows the accepted product principles; new major features still require their own review.

# 30. Final Product Rules

- My Work contains **My Projects · Boards · Tasks · Schedule · Meetings · Pinned**; My Projects remains default. Boards are private personal reference arrangers for any authorised stable Creative Work OS record **except Boards**; they are not shared Project Boards or a content ownership layer. Multiple Boards, optional sections, one placement per record per location, Stacked/Grid wrapping layouts, autosave and reliable Undo are MVP.

- Keep **View** as the shared label for combined sort/filter/show-hide controls where applicable without imposing unnecessary controls or new fields on deliberately simple sections. Consistent **Undo** applies only when reversal is genuinely safe; consequential storage/provider actions retain explicit authorisation and recovery rules.

- Creative Work OS serves design studios broadly, shaped first around architecture, interiors, landscape, urban design/planning, and multidisciplinary built-environment practices.

- Studio-aware, not studio-restrictive: use studio-relevant defaults without forcing discipline-specific process or metadata.

- Home represents the current Organisation context and current user within it; My Work represents the individual; Projects represent project context. Home is a context, not an ownership or permission boundary.

- Persistent navigation outside Home is Home · My Work · Projects · Library. Home does not duplicate that navigation and does not show the word Home as a page heading/navigation item.

- Global shell: Organisation identity · conditional Offline · Notifications with unread-number badge · current user name/avatar.

- Project shell: a prominent Project Dashboard control sits beside the Project name. Dashboard is a separate Project-level intelligence surface, not a normal destination. Normal Project destinations are Work Space · Overview · Project Tasks · Project Schedule · Project Meetings · Project Library · More; Work Space remains the normal default. More includes Team and Contacts in the locked baseline.

- Project Dashboard is deliberately non-configurable in MVP and surfaces only cross-system information that earns a Project-level view: top Project Ask/Search, Up Next, Work Space file state, Task health, Responsibility and conditional non-duplicated Needs Attention. It does not include Recent Activity, Latest Correspondence, Key Dates, generic destination-count widgets or a health score.

- Home is structured and calm: prominent Ask / Search plus My Work, Projects, Library, People and Contacts. Organisation Settings appears for Admin/Owner. No dashboard, activity feed, recent-items feed, Needs Attention section, counts on destinations, setup checklist or configurable widgets.

- People = internal Members + Teams. Contacts = external Person and Company records in a shared phone-like directory. Person Contacts are independent Company-contextual records (a new employer means a new Contact); internal Members are independent of external Person Contacts with no identity link. Project Contacts reference shared directory records directly, with independent Project Roles and permission-filtered associated-Project views.

- Overview is the Project knowledge base containing **About**, multiple lightweight collaborative Project Notes and the independent real-file/folder **Project Documents** area. Notes are native text records; Project Documents shows real storage sources, not formal document-record objects.

- Organisation Library and Project Library are independent **real-file-and-folder reference browsers**, with per-file descriptions and protected studio-master reuse by physical copy. Project Documents is an independent minimal real-file-and-folder area. Work Space is editable production work. Physical-file protection is always determined by the real storage/provider permissions, not by a second Creative Work OS ACL layer.

- Creative Work OS stores native product data and metadata, not authoritative customer files or attachment binaries. Every file-backed object points to a real file in customer-controlled storage; permitted previews/indexes/caches are derivatives only.

- Creative Work OS record access never bypasses underlying storage permission or availability.

- Tasks represent responsibility. Schedule represents scheduled time/logistics for Events and Meetings. Meetings are first-class scheduled items whose dedicated workspace adds Agenda, Minutes, Related Tasks and supporting material.

- Email capture, Home Email and Project Email are **not MVP features**. Gmail/Outlook remain users’ correspondence and follow-up tools. If demand justifies Email later, the preferred direction to re-evaluate is **Project Email only**, not Home Email; historical design is preserved separately.

- Search finds; AI understands. Ask / Search is pervasive, permission-aware, source-grounded and private to the current user by default. Shared-data changes require explicit confirmation; private-to-shared writes require explicit disclosure.

- Certain file identity reconnects automatically; uncertain identity requires Locate File.

- Removing a file association is never the same as deleting the physical file.

- Archive preserves history; Trash represents deletion and is recoverable.

- No global Activity Feed, but trust-sensitive provenance is retained internally.

- Customer project intelligence is exportable.

- Account identity, Organisation membership, Organisation role and Project access are distinct concepts. MVP permits one active Organisation membership per account; multi-Organisation switching is Deferred.

- Only Owner/Admin can invite Organisation Members; every invitee joins as Member first. Owner/Admin may later promote Member to Admin or demote Admin to Member. One **Primary Owner** designation exists among any number of Owners; Owner addition requires acceptance, and Primary Owner-only actions control Owner removal and Organisation deletion.

- Different verified email addresses are separate accounts by default; Creative Work OS does not automatically merge or infer identity across different email addresses.

- Profile completion is optional and never part of onboarding or Home setup. Users access a three-area Profile (Profile Information, Account & Security with Connected Services, Preferences) through the avatar; Member Details and Profile use the same record. Only the account holder can change the single verified Email in Account & Security; it is visible to active Organisation Members and preserves identity/access when changed.

- Structured multi-field forms use Save/Cancel; continuous composition and locked inline editors autosave; quick reversible actions support Undo, with explicit confirmation for consequential actions. Notification Centre uses the global bell, All/Unread, meaningful-event triggers, source permissions and independent optional in-app/email preferences with mandatory safety and billing notices.

- Any active Member/Admin/Owner may create a Project. The creator receives Full Access. Organisation Admins and Owners inherently have Full Access to every Project; role-derived access cannot be removed at Project level.

- Projects belong to the Organisation; creator is provenance, not permanent ownership.

- Admin/Owner role-derived access does not make every Project part of My Work; My Work reflects meaningful involvement.

- Creative Work OS subscription expiry moves the Organisation directly to read-only Restricted mode if no valid renewal exists; there is no post-expiry grace period. Owner/Admin receive mandatory in-app and email warnings beginning 14 days before expiry.

- Restricted Organisations may continue to send and accept invitations; billing/subscription problems are disclosed only to Owner/Admin, while all users receive the neutral read-only state.

- MVP pricing uses the same core product across four public size bands: 1 Member, up to 5, up to 10 and up to 20; 21-50 uses additional-Member pricing and 50+ uses a Contact us path. Actual currency prices remain to be validated.

- Subscription cancellation, Organisation deletion and personal account deletion are separate lifecycle actions. Billing operations (including plan/billing-cycle changes) are Owner/Admin-managed except cancellation, which requires an Owner. Organisation deletion requires the **Primary Owner** and a separate 30-day recovery window; no multi-Owner voting is used.

- Owner/Admin use Remove from Organisation to offboard Members/Admins; individuals use Leave [Organisation Name] to end their own membership; only the account holder can Delete Account. Historical Organisation context is preserved where required. Rejoining uses the same account/historical membership where possible, never silently reassigns work or restores prior Team/Project permissions.

- Project Team can contain individually added Members and **live** linked Organisation Teams; Project Full Access controls inclusion and permissions. Individual additions default Edit and may receive View/Edit/Full; linked Teams default View and may receive View/Edit only. Project Groups confer no access; independent Project access does not imply Project Team membership.

- Shared Contacts are collaboratively editable by all active Members; all may archive unused and restore/edit archived Contacts. Owner/Admin alone archive Contacts with dependencies, merge same-context Person or true Company duplicates, and permanently delete safe unused Contacts. Person/Company archiving does not cascade; archived Contacts remain in existing Project relationships.

- My Work, Tasks, Schedule, Meetings, Pinned, Notifications, Reminders and Task Comments are Core MVP capabilities. **Schedule contains Calendar / Reminders tabs:** Calendar remains Events + Meetings only; Reminders provides a separate date-ordered management list for the user's relevant standalone and attached reminders. Tasks and Reminder occurrences do not occupy Calendar time in MVP; Pinned remains limited to durable workspace objects rather than operational Tasks/Meetings/Events.

- My Work defaults to My Projects; My Projects inherits the shared Section → optional Subsection → Project hierarchy while showing only meaningful-involvement Projects and hiding empty branches.

- The normal full-Project landing destination is Work Space. Project Tasks, Project Schedule and Project Meetings are persistent Project-scoped entry points into the same underlying operational object systems. Organisation/Project Libraries now use real storage folders and the locked List/Gallery browsing model; master reuse requires physical copying.

- **MVP AI reliability:** Brief Me and rule-based What Needs Attention? operate on verified current information. Dedicated Catch Me Up/What Changed? are deferred; Ask / Search must not invent historical coverage or client approvals. Supported answers cite sources and disclose uncertainty.

- **MVP learning and navigation:** Permission-checked deep links and consistent Copy Link on stable eligible records; optional, searchable Help & Guides via avatar plus contextual Learn more, with no forced onboarding or added Home destination.

- **MVP recovery and portability (revision 5):** Home → Projects owns accessible Organisation-wide browsing/creation and Project Archive/Trash recovery; native-record Trash remains at its corresponding work destination. Project Full Access, Organisation Owner/Admin and individual account holders have distinct current-authority export paths; packages export authorised native data/manifests, not customer-file binaries.

- **MVP operational accuracy (revision 5):** Reminder time zones and late delivery must be honest; Brief Me and What Needs Attention? use explicit seven-day windows, authoritative structured facts and disclosed coverage limits. No automatic cross-account sign-in linking.
- The software adapts to the creative professional's way of working - not the other way around.

END OF PRODUCT SPECIFICATION — RECONCILED 17 NOVEMBER 2026, REVISION 5; REVISION 4 AND EARLIER LOCKED BASELINES PRESERVED


---

# Approved Amendment (2026-12-14) — Home Personalisation, Owner Expiry Popup & Organisation Logo Management

1. **Resting Home Greeting (Amending §4)**: Resting Home displays a single-line device-local time-of-day greeting using the signed-in account's personal display name (never the Organisation name; omits name cleanly when unset). No dashboard KPIs, activity feeds, or widgets are added.
2. **Owner-Only Subscription Expiry Popup (Augmenting §3A.4 & §20.1)**: In addition to the mandatory Owner/Admin in-app and email expiry notifications at 14, 7, 3, 1, and 0 days before expiry, Organisation Owners (including Primary Owner) receive a compact dismissible in-app reminder popup with direct navigation to `Organisation Settings → Subscription & Billing`. Admins and ordinary Members never receive this popup.
3. **Organisation Logo Upload & Persistence (Clarifying §3A.6)**: Owners and Admins may choose, preview, replace, and remove the Organisation Logo from local PNG/JPEG/WebP files in `Organisation Settings → General`, updating the persisted `organisations.logo_url` and immediately refreshing the Global Header without sign-out.

# Approved Amendment (2026-12-16) — Integrated Chat, Flexible Workspace, Drag & Drop, Shortcuts and AI Attachments

Approved by the product owner. This supersedes the earlier exclusion of internal chat in §1 and §28.

1. **Integrated Chat (new module).** Chat is a primary navigation destination for active Organisation members. It supports one-to-one messages, groups (up to 250 people), Project conversations and Team conversations.
   - **Access.** Direct and group conversations are visible only to their current members. Organisation Admin or Owner status gives no access to them. A Project conversation follows effective Project access (§14), and a Team conversation follows live Team membership. Being in a conversation never grants Project access, and losing access stops further reading and sending.
   - **Messaging.** Replies, forwarding to conversations the sender can post in, emoji reactions, mentions, typing, sent and delivered states, read receipts, and unread counts. Each person can turn off sharing their own read receipts.
   - **Message changes.** People can edit their own messages for 24 hours, and can delete their own messages. A group's owner may also delete messages in that group.
   - **Organising.** Pinned messages, plus pinned, muted and archived conversations per person.
   - **Search and notifications.** Conversation and message search covers only conversations the person can read. Notifications follow each person's mode (All, Mentions, None) and never contain message text.
   - **Records.** Sharing a Project, Task, Meeting, Note or file creates a reference that is checked again for each reader whenever it is shown. A reader without access sees only that the item is unavailable. Create Task from Message opens the normal Task form for review, so nothing is created without confirmation. Link Message to Project and Copy Message Link are available. Summarising or extracting Tasks with AI uses only messages the person explicitly selects.
   - **Uploads.** File uploads are off until an Organisation Admin or Owner turns them on, and the server needs a configured customer-controlled storage folder. Message retention is set per Organisation (keep forever, or 90 days, 1, 2 or 5 years).
   - **Out of scope.** Chat is not end-to-end encrypted. Stories, public channels, feeds, stickers, games, voice and video calling, and personal WhatsApp integration remain out of scope.
2. **Flexible Project workspace.** Each person can rearrange, resize (half or full width), collapse and hide optional Project Dashboard and Overview panels, and reorder Project tabs. Module and section names stay fixed. Layouts are personal, follow the account to other devices, never change anyone else's layout, and can be restored to the default.
3. **Drag and drop.** Projects, Tasks, Schedule items, panels, tabs, Stages, Quick Access pins, files, your own Boards and Project Notes support drag and drop, with multi-select where items can be selected together, and every drag respects the same permissions as the matching command. Notes gain a personal **My order** sort per Project. It needs only View access, because it changes nothing shared. Moving a file to another folder requires confirmation, and copying uses a modifier key. Files dropped from the computer are accepted only by Chat and AI & Search.
4. **Keyboard shortcuts.** The shared shortcut registry covers creation, navigation, Chat, attachments, the sidebar and layout. Each person can change or turn off optional bindings, and Help & Guide lists the active ones.
5. **AI & Search attachments.** People may attach explicitly selected files: from their computer, pasted images, or authorised Project and Library files. Files are read in memory for that request only and never stored, and limits are configurable. Existing files keep their Project access and their storage location's AI consent (§24). Before sending, the composer names the provider that will receive the content. Attached content is treated as untrusted data.

# Approved Amendment (2026-12-17) — Standalone Home, Flexible Project Workspace, Chat in the Sidebar, Universal Shortcuts

Approved by the product owner. It supersedes conflicting parts of the 2026-12-16 amendment, and this Home is the authoritative Home layout.

1. **Standalone Home.** Home is an independent landing page and the default destination after sign-in and Organisation selection.
   - **Layout:** the header (the Organisation logo, when set, beside the Organisation name; Notifications; Profile), a centred personalised greeting, the AI & Search composer, and one row of module destinations.
   - **Destinations:** My Work, Projects, Library, People and Contacts, plus Organisation Settings for Admins and Owners only.
   - **Not on Home:** the workspace sidebar, workspace tabs, widgets, cards, statistics, feeds and Chat.
   - **Returning to Home:** from any workspace through the Home navigation item, the Organisation identity in the header, or its shortcut.
2. **Chat placement.** Chat is reached from the workspace sidebar, below Meetings and above Pinned, with a compact unread count. It is not duplicated in the top navigation or on Home.
3. **Flexible Project workspace.**
   - **Fixed Files area:** Work Space, the Project's Files area, is fixed. It is always the first Project section, and layout customisation can never move or hide it. Normal authorised file and folder operations are unchanged.
   - **Other panels:** Dashboard and Overview panels can each be reordered, moved into side-by-side columns, resized in width (a third, half, two thirds or full) and height, collapsed, hidden when optional, and reset.
   - **Storage:** layouts are personal per account, sync across devices, and never change another person's layout or any Project record. Narrow screens stack panels at full width.
4. **Universal shortcuts.** One shared command registry covers creation and navigation commands from any authorised screen, using the current Project as context where relevant. People can view, search, change and turn off shortcuts and restore the defaults, and conflicts are prevented before saving. Item operations (Rename, copy/cut/paste, Delete, context menu, Pin) run the same authorised action as the item's menu.
   - **Delete:** the Delete key removes a Work Space reference, or asks for confirmation before deleting a Task or a Project. It never deletes a file from storage.
5. **AI & Search attachments.**
   - **Menu:** the attachment menu offers Attach File, Attach Image (only when the AI service accepts images), and, where the platform can read customer storage (the Desktop app), Select from Project Files and Select from Library.
   - **Unchanged:** the 2026-12-16 attachment security rules still apply.

# Amendment (2026-12-24) — Names, Workspace files, Boards, Notes, billing, retention and the phone app

Recorded from the product owner's instructions of December 2026. It supersedes conflicting text above. The owner confirmed points 3, 8 and 13 as they are built on 2026-12-24.

1. **Names (amending §4, §5, §12).** People read Workspace (was My Work), Project Work Space (was Work Space inside a Project), List and Gallery (were Details and Tiles) and Pin. Project tabs are the same for everyone: Files (was Project Work Space), Overview, Tasks, Meetings, Library, Schedule and More. Notes and Documents are parts of Overview.
2. **Files outside Projects (new).** Workspace holds a person's own registered files and folders. They belong to that account, and no role opens them. Add to Projects registers the same physical file once more under the Project's rights. It copies, moves and shares nothing else.
3. **Boards (superseding §5.2 where it differs).** A Board is a free canvas as well as a list of placed records. It has templates, comments and connecting lines. A Board is private until its owner shares it with named Members, to view or to edit. Sharing a Board never gives access to a record on it, and each reader sees a record only with their own access. A Board card of a file shows its Progress and a card of a Task its Status. Changing it there changes the record itself, with the record's own rules.
4. **Notes and their files (amending §10).** A Note attaches a file of the Project or the Library, a file of this computer, or a copy that is saved in a real Project folder first. The app says a file is attached only after storage confirmed the copy and the server has the reference. A browser attaches files that are registered already.
5. **Moving and copying (amending §12.4).** Whole folders can be moved and copied with everything in them. A folder is never replaced by another one: with the same name both are kept. A file that is skipped is not reported as done.
6. **Meetings and reminders (amending §17, §18).** People who may edit a Meeting can name others in the Agenda and Minutes with @. A reminder on a Task, Event or Meeting can be set for other people by someone who may edit the record. Both reach only people who can open the record already, and open nothing for anyone.
7. **AI (amending §21).** A Note or a Meeting can be summarised after the person agreed to send its text. Find related shows linked records first, then records that share words, and says which is which. Questions about using the app are answered with the text of Help, not by AI.
8. **Subscribing (amending §3A.4).** A first subscription starts when the trial ends, so no day is paid twice. The provider's page shows the price before anyone pays. The number of active Members sets the quantity: more people are billed at once for the rest of the period, fewer people lower the next bill. All Owners are told about every change an Admin makes and about every change of the subscription.
9. **Read-only for 90 days (completing §3A.5).** An Organisation that stays read-only goes to the existing 30 days of recovery after 90 days. Owners and Admins are told 30, 14, 7, 3 and 1 day before. Recovering gives back what there was and does not extend an ended trial or paid period. An Organisation that was read-only on the day of this change starts to count on that day.
10. **Projects in Trash (completing §24).** After 30 days a Project is deleted with its Tasks, Meetings, Notes, conversation and access. It cannot be restored from then on, whether or not the deletion has run yet. Files in customer storage and people's own Boards stay.
11. **Without a connection (completing §23).** Schedule, Meetings, Contacts, the Library and the Boards list are read ahead on each device. A Project, a Board or a Meeting is there once it was opened on that device. The desktop app keeps them encrypted for the 14 days of the offline lease, also when the session at the server ran out. After a change of access, pages of closed Projects are dropped.
12. **Cloud storage (completing §13).** A person can use the folder that Google Drive, OneDrive or Dropbox keeps on the computer, or sign in to the account. Sign-in is offered only where this installation is registered at the provider. A named folder is connected, never the whole account, and its files open on the provider's page.
13. **Links out of the desktop app.** A link to a website or an email address opens in the system browser after the app named the address and the person agreed. Links people copy use the published web address, or an app link where there is none.
14. **Phone app (completing §22).** The Android and iOS apps show the published web address of the installation. Sign-in with Google or Microsoft inside them, offline work in the native store, store signing and icons are still open.
15. **Project Dashboard (amending §8.5).** The order is Up Next, Tasks, Who is doing what (was Responsibility), Files, and Needs Attention when there is any. The Project Team is not counted there. One choice hides or shows both charts, and the numbers always stay. A Stage keeps its place and colour, and a renamed Stage counts as one. An empty Project shows how to begin in place of zeros.
16. **Tasks (amending §16).** A new Task made in Workspace is assigned to its maker unless they choose otherwise. It can still be given to nobody. The list there groups by day at first.
17. **Sources (completing §13).** Disconnecting keeps a source with its place and all metadata. Reconnecting restores the same source and never makes a second one. Deleting its details removes the source, its contents and its metadata from the app for good, needs Full access in every place that shows it, and never touches the customer's files. A source added later gets its own identity and fresh metadata.
18. **Signing in (amending §3).** Apple is offered beside Google and Microsoft. It works once the installation's identity service has it set up.
19. **AI & Search (completing §21 and §22).** Where an AI service is set up, a question goes to AI and is answered from records the person may open. What is typed is offered as a plain search while typing. Where there is none, the same field searches. Records attached to a question are named by the app and read by the server with the person's current access at that moment, or refused. Conversations, their pins, unsent text and attachments belong to one account in one Organisation. A person's own Reminders can be found by that person.
20. **Earlier questions (completing §21).** The server reads the last three answered questions of the person's own conversation itself. An answer that used a record the person may not open any more is left out as a whole. Earlier text only explains what the question refers to and is no evidence. Records the last answer cited are read again with the access of now.
21. **Library masters (completing §11).** The desktop app opens a Library file for a Member as a copy without write permission, unless the storage already refuses writing. The copies are removed when the app starts again. Drawings that point to files beside them have to be used through Use in a Project.
22. **Replies from mail programs (completing §17).** Each guest gets a reply address of their own that cannot be guessed. An answer counts only when the sender, the person in the calendar file and the guest are the same address, and the invitation is still current. Nothing else of such an email is kept.
23. **Signing in on a phone (completing 2026-12-24, 14).** Google, Microsoft and Apple open in the browser of the phone and come back to the app at one fixed address. The proof stays in the app.
24. **Convert to Project (by the owner, 2026-12-26, over the rule that every Project starts with a folder of its own).** A person who may create Projects can make one from files and folders of their own. It is created on the server, so a browser can do it too. The files are added with the rules of Add to Projects: the person needs the right to change them at the source, nothing is copied or moved, and their own description, Stage and Progress stay private. The entries stay in their own files.
25. **Dashboard without a field of its own (the owner, 2026-12-27, over 8.5.3).** A question about a Project is asked with the Ask or search button, on the Dashboard as on every other page. Its scope is the open Project, as before.
26. **Access to one folder, and the same access in Windows (the owner, 2026-12-27, over "There is no second Creative Work OS file-ACL/protection layer").** A person with Full Access can limit a folder of a Project to chosen people and Teams. For everybody else in the Project the folder and what is in it are not there: not in a list, Search, AI, a Note, a Meeting, a Board, a Pin or Chat, and not in another Project that holds the same registered folder. It only takes away; what a chosen person may do is still what the Project gives them. Admins, Owners and people with Full Access always open it. There is no access for a single file. Files that a person may only view open as a read-only copy in the desktop app. A person with Full Access can turn on "Same access in Windows" for a folder on a Windows disk or share. The desktop app then sets the permissions there from the access in the app, keeps what was there before, and puts it back when it is turned off. Whole drives, personal folders and folders that a cloud service keeps in step are refused. Windows does not tell changing and deleting apart, so Edit there includes deleting.
