---
title: "Creative Work OS — Master Technical / Build Specification"
status: "Technical Draft v4 — Electron desktop selected and all desktop decisions reconciled"
date: "2026-11-17"
authority: "technical-draft"
document_hierarchy: "Product Specification → UX Specification → Technical / Build Specification"
version: "Draft v4"
source_product: "Creative-Work-OS-Product-Spec-2026-11-17-v5(2).md"
source_ux: "Creative-Work-OS-UX-Spec-2026-11-17-v5(2).md"
---

# Creative Work OS — Master Technical / Build Specification

**Status:** Draft v4: accepted architecture, reconciled Product/UX rules in §§0–31, engineering schemas/APIs/sync contracts in §§32–39, and selected **Electron** desktop runtime with implementation contract in §40. This document remains subordinate to the authoritative Product/UX Specifications; unresolved Product decisions and untested integrations remain explicit.

**Product thesis:** *A local-first workspace for creative work, synchronized across the studio.*

**Primary launch market:** Architecture, interiors, landscape, urban design/planning, and multidisciplinary built-environment design studios. The technical model must remain useful for other project-based creative practices without embedding an AEC-heavy document-control schema.

> **Draft v4 decision precedence:** §40 finalises **T-DESK-01 as Electron — ACCEPTED** by user decision. §§32–39 preserve the earlier post-v2 accepted policy record; references to a Tauri/Electron comparison or open desktop-framework gate anywhere in §§0–39 are superseded by this selection and have also been reconciled in place. PROD-BILL-50, SEC-OFF-01, FILE-NAS-01, AI-DATA-01, MOBILE-01, AUTH-01 and SYNC-01 retain their accepted statuses and remaining implementation checks. The Product and UX source files are unchanged.

## 0. Authority, scope, and decision labels

1. **Product Specification — Revision 5, 17 November 2026** is authoritative for product behaviour, permissions, release scope, lifecycle, and data boundaries.
2. **UX Specification — Revision 5, 17 November 2026** is authoritative for presentation, interactions, editing and confirmation patterns, and platform state communication.
3. **This Technical/Build Specification** implements those baselines. Any contradiction must be surfaced for a deliberate Product/UX decision, not resolved by silently changing behaviour.
4. The technical architecture review (Parts 1–11) is accepted as a *direction*. Decisions explicitly listed as open, conditional, deferred, or requiring prototypes remain so.

**Labels:**
- **LOCKED PRODUCT/UX:** Explicit behaviour inherited from the authoritative specs; cannot be downgraded by a technical choice.
- **ACCEPTED ARCHITECTURE:** Approved structural direction from the architecture review; may still require engineering detail.
- **PREFERRED / CONDITIONAL:** Favoured vendor, technology, or mechanism requiring specified validation.
- **OPEN GATE:** Decision or policy required before its affected production feature can be accepted.
- **POST-MVP:** Not part of the accepted MVP; must not be silently implemented as a prerequisite.

**No authoritative-file mutation:** This document does not edit, supersede, or reconcile the Product/UX files. Where a technical concern exposes a product question, record it as an explicit issue.

---

## 1. Architecture overview

### 1.1 System boundaries

**ACCEPTED ARCHITECTURE — hybrid local-first with central cloud coordination.**

```text
DESKTOP CLIENT                     WEB CLIENT                    MOBILE CLIENT
React + TypeScript                 React + TypeScript            React + Capacitor candidate
Electron (selected)               Browser IndexedDB candidate   Native SQLite when installed
SQLite + secure local outbox       Browser offline cache         Native cache + sync
Desktop Companion                 Restricted browser file APIs  Mobile OS integration
         \                              |                            /
          \________________ Typed API / Versioned Sync _________________/
                                      |
                        NESTJS / NODE.JS MODULAR MONOLITH
                        Account and Organisation Governance
                        Access Policy | Projects | Native Work
                        File Reference Registry | Sync API
                        Notifications | Billing | Search/AI
                                      |
                             POSTGRESQL CLOUD STORE
                             authoritative shared records
                             access grants, revisions, audit,
                             sync journal, job/outbox states
                                      |
                           CLOUD BACKGROUND WORKERS
                           reminder delivery, notifications,
                           export, indexing orchestration
                                      |
              EXTERNAL AUTHORITIES AND SERVICES
              Auth0 | Google Drive | OneDrive | Dropbox
              Transactional email | Stripe | OpenAI API

CUSTOMER-CONTROLLED PHYSICAL FILES (SEPARATE AUTHORITY)
Local drive | NAS | provider storage
Accessible ONLY through authorised provider/OS pathways.
No automatic hosted master-file binary repository.
```

**ACCEPTED T-DESK-01:** Electron is the selected desktop runtime, using a sandboxed React renderer, constrained preload bridge, TypeScript/Node.js main process, and isolated utility processes for scanning/indexing. Earlier Tauri comparisons are historical and are not required release gates. Do not hard-code Electron APIs into the shared React domain or cloud interface.

### 1.2 Core principles

- The app owns **native work context**: Project records, About, Notes, Tasks, Schedule, Meetings, Reminders, comments, personal Boards, Contacts, People, permissions, and metadata.
- Existing storage owns **physical files and directories**. All file-backed records reference actual customer-controlled sources; derivatives are never substitute authoritative files.
- One authoritative shared record is displayed in multiple relevant contexts: Home/My Work/Project Views are not independent copies.
- Local save and cloud acceptance are separate observable states. Offline support is substantive, with durable native drafts and recoverable conflicts.
- Creative Work OS access and provider/OS permissions are **independent checks**; one cannot grant the other.
- A Project's visibility is independent of whether its underlying physical source is presently accessible.
- Use modular application boundaries, not a network of prematurely isolated microservices.
- All Search and AI answers are based on permitted evidence and explicit content/indexing coverage.

### 1.3 Deployment units

1. Static web application and assets.
2. Backend API process/container (may scale by adding instances).
3. Separate cloud background-worker process/container using the same modular codebase and core domain contracts.
4. Managed PostgreSQL (with protected backups and recovery).
5. Optional managed object storage only for approved non-authoritative derivatives and bounded temporary exports.
6. One signed desktop product, with isolated internal native worker capability; a persistent separate OS service is not selected.
7. Installed mobile package if required to satisfy mobile offline persistence and lifecycle guarantees.

**References:** Product §§1–3, 10–15, 23, 27; UX §§18–22, 29–34, 44.

---

## 2. Proposed technology stack and decision status

| Layer | Preferred choice / alternatives | Status and rationale |
|---|---|---|
| Shared UI | React + TypeScript | **ACCEPTED direction.** Large developer ecosystem and reusable interaction components. |
| Frontend build | Vite | **ACCEPTED direction.** Suitable for a client-oriented application; not the application backend. |
| Desktop shell | **Electron** | **ACCEPTED T-DESK-01.** React renderer; secure preload/IPC; Node.js main coordinator; utility processes; signed updates and native acceptance tests (§40). |
| Desktop local data | SQLite | **ACCEPTED direction.** Device-owned durable data and pending changes; not SQLite on NAS. Encryption/key management needs validation. |
| Browser offline | IndexedDB / service-worker where suitable | **CONDITIONAL.** Browser eviction, quotas, history/cache protection and mobile durability need platform acceptance testing. |
| Installed mobile | React + Capacitor, with native persistence | **PREFERRED / CONDITIONAL.** Responsive web remains supported; installed client required wherever browser delivery cannot meet accepted behaviour. |
| Cloud API | Node.js LTS + TypeScript + NestJS modular backend | **ACCEPTED direction.** Framework-specific request/permission patterns require implementation review. |
| Cloud data | PostgreSQL | **ACCEPTED direction.** Relational integrity, provenance, and transactional boundaries. |
| Data queries/migrations | Explicit SQL/transaction control; Drizzle, Kysely, Prisma or SQL library to evaluate | **OPEN implementation choice.** Permission correctness and migrations outrank ORM convenience. |
| Background jobs | PostgreSQL-backed queue/outbox initially; managed queue as needed | **ACCEPTED direction / conditional queue implementation.** Workers isolated from interactive API; external effects retry safely. |
| Search | PostgreSQL structured/full-text; selective pgvector | **ACCEPTED direction.** Vector quality and permission-filter recall require measured evaluation. |
| Authentication | Auth0 | **PREFERRED / CONDITIONAL.** Must prove deliberate multi-method linking, no silent email-based account merger, session/reauth rules, and economic plan fit. |
| Billing | Stripe | **PREFERRED / CONDITIONAL.** Internal entitlement engine authoritative for CW OS access, webhook integrity and reconciliation. |
| Cloud host | Google Cloud Run + Cloud SQL; Render comparative cost option | **ACCEPTED preferred direction**, subject to full operating-cost, region and backup validation. |
| AI | OpenAI API via a provider-neutral application adapter | **ACCEPTED provider direction**, with model benchmarking and a strict source-content processing boundary unresolved. |
| Storage adapters | Local/NAS native, Google Drive, OneDrive, Dropbox, supported provider extensions | **LOCKED coverage / proposed adapters.** Provider connection and per-user authority stay distinct. |
| Email delivery | Postmark, Amazon SES, Resend, or comparable transactional provider | **OPEN vendor.** Used for invites, service messages and permitted notifications, not inbox capture. |
| Calendar | Standards-based iCalendar/iTIP and secure RSVP fallback | **ACCEPTED direction.** Full two-way calendar sync is post-MVP. |
| Test tooling | Unit/integration tests + Playwright + OS/device/native tests | **ACCEPTED direction**, exact tooling conditional on desktop choice. |

Do not presume precise vendor pricing, regional service availability, model identifiers, or auth-plan inclusions from this document. Verify them at procurement and release cutoffs.

---

## 3. Backend modular monolith and API architecture

### 3.1 Modules and ownership

The backend can deploy as one cohesive service while maintaining distinct code modules. Each module owns public operations and transactional invariants, not a separate physical database or dedicated network service.

| Module | Responsibilities |
|---|---|
| Identity adapter and Accounts | Verify Auth0 tokens, map trusted provider IDs to stable internal accounts, verified canonical Email, controlled method linking, recovery and sessions. |
| Organisations/Governance | Creation, one active membership/account, People, Members, Owner/Admin management, Primary Owner, invitations and offboarding. |
| Policy Engine | Central effective object/project scope, participation rights, Team provenance, current activity/restriction checks, provider boundary. |
| Projects/Structure | Organisation Sections/Subsections, Project creation, identity, access paths, lifecycle, About, Dashboard source data. |
| Personal My Work | Pinned references, account-private Boards, layouts, placements and references; no cross-member Board access. |
| Tasks | Standalone/Project Tasks, assignment, Team recipient logic, statuses, comments/following, special assignee rights. |
| Schedule/Meetings | Event/Meeting single scheduled-item identity, series/instances, invitations, RSVP, Agenda/Minutes and related Tasks. |
| Reminders/Notifications | Independent Reminders, recurrence, time zones, eligibility and notification delivery. |
| People/Contacts | Organisation directory, Person/Company identity, linked Project Contacts and roles, safe merge/lifecycle. |
| Source Registry/Files | Provider connections, verified source identities, source inclusions/context metadata, availability and safe operations. |
| Search/AI | Current-state queries, indexed retrieval, citation and coverage verification, account-private histories, AI action safety. |
| Subscription/Billing | Trial, plan/seat bands, Restricted state, Stripe integration and payment-event reconciliation. |
| Export/Lifecycle | Native Archive/Trash/Restore, secure Project/Org/Personal exports and retention. |
| Sync | Versioned mutation admission, deltas, tombstones, snapshots, idempotent ack and conflict reports. |
| Audit/Jobs | Structured sensitive-action provenance, durable outbox, task/job status and orchestration. |

### 3.2 API and transaction rules

- Use typed request/response contracts and narrow REST/JSON endpoints for ordinary operations; a dedicated incremental sync contract governs offline mutations.
- All write operations have stable operation identifiers, validated inputs and server-side object permissions. Client-side checks exist for UX only.
- Cross-record invariant changes (e.g. Organisation creation + designated Primary Owner; Project creation + creator Full Access; source inclusion + context metadata; invitation status + membership + billing seat) require atomic transactions or documented failure-safe coordination.
- Use optimistic versions for concurrent updates and database constraints to reject impossible relationships.
- Commit source mutation and required outbox event reliably together; never claim third-party delivery occurred simply because a database row was saved.
- Deny access by default, with explicit permission checks for API, jobs, indexes, cached results, exports, AI and deep links.
- Separate interactive request time budgets from long-running indexing/export/delivery jobs. Background work has durable state, checkpoints, monitored attempts, and bounded retries.
- Version API and sync semantics to support desktop/mobile clients that cannot all update instantly.

**References:** Product §§3A, 5–8, 16–25; UX §§35–42.

---

## 4. Identity, Organisation governance and permission engine

### 4.1 Identity model

**LOCKED PRODUCT/UX:** Email/password, Google and Microsoft are independent initial sign-in methods; one canonical verified Email and one stable internal account identity. A matching email alone must not create a second CW OS account or silently link a new credential. An existing trusted sign-in plus explicit account-holder confirmation and fresh authentication precede linking.

- Store mapping between a stable CW OS account ID and each explicitly linked provider subject/credential identity. Treat provider email as an attribute, not a global substitute for subject identity.
- Verify canonical Email and prevent duplicates/conflicting mapping under concurrent registration/link attempts.
- Never grant Organisation membership through authenticating with Google/Microsoft; joining or creating the Organisation is a separate controlled workflow.
- Keep current single active Organisation membership/account. Historical membership and pending invitations can exist without multiple active Organisation switching.
- Protect ownership changes, credential linking, email change, account deletion and session-sensitive transitions with fresh reauthentication and transactionally enforced invariants.
- First Organisation creator becomes Owner and its exactly one designated Primary Owner. Organisation name alone suffices to create.
- Invitation acceptance creates Member only, without Team/Project access or assignment. Pending invites do not consume seats.
- Former Member reactivation grants ordinary Member status only; do not silently resurrect privileges, memberships or previous grants.

### 4.2 Access derivation

Use a shared backend Policy Engine with explicit **grant provenance**. Do not flatten all effective permissions into one permanent user-project row.

Effective Project access order:

1. Active Organisation **Admin/Owner ⇒ inherent Full Access**.
2. Otherwise, **explicit individual Project grant overrides** linked Team-derived grants even if lower.
3. Otherwise, take the **highest** live linked Organisation Team grant (View or Edit).
4. Otherwise, no general Project access, except defined narrow independent participation rights.

Project Team individual entries are not equivalent to all Project access grantees. Project Team linked Teams are live relationships; Project Groups have **no permission effect**. Individual Full Access is allowed; Team Full Access is not. Adding Project Team individual defaults to Edit; linked Team defaults to View, without overwriting pre-existing independent grants.

Project View/Edit/Full controls CW OS records and in-product operations; **provider/OS authority separately controls physical reads/writes/deletes**. Physical Delete from Storage requires Project Full Access and provider delete rights. Admin/Owner inherent CW OS Full Access does not bypass underlying NAS/Drive ACLs.

Special Task assignee and Event/Meeting participant rights must be evaluated narrowly and **not expose unrelated Project context**. Multiple independent access paths to one object remain independently valid.

### 4.3 Access invalidation and offline limitation

Every permission-impacting event must invalidate/re-evaluate affected API results, search/index filters, AI retrieval, cached navigations, notifications, Board/Pinned source disclosures, direct links and exports. When revocation is known to a device, old protected content cannot be revived by browser Back/Forward or restored tabs.

An offline device cannot receive instantaneous remote revocation. A **bounded offline authorisation** policy permits only previously authorised local work until expiry or known revocation; account/profile/permission/ownership changes remain online. **ACCEPTED POLICY SEC-OFF-01:** the offline lease is 14 days after successful online verification and cannot pass last verified entitlement end; key protection and revoked-work recovery controls are detailed in §36, with recovery UX still needing privacy validation.

**References:** Product §§3A.1–3A.6, 5.2, 6, 8.2, 16.2, 17.3, 22–23; UX §§39, 41, 44.

---

## 5. Authoritative data model

### 5.1 Stable identities

Proposed stable keys (representative concepts rather than final SQL schemas):

- `account_id`, `organisation_id`, `membership_id`, `membership_activation_generation`
- `project_id`, `project_section_id`, `project_subsection_id`
- `org_team_id`, `project_team_member_id`, `linked_org_team_id`, `grant_id`, `project_group_id`
- `task_id`, `task_assignment_id`, `comment_id`
- `scheduled_item_id`, `recurrence_series_id`, `occurrence_id`, `invitation_id`, `rsvp_id`, `meeting_content_id`
- `reminder_id`, `reminder_occurrence_id`, `notification_id`
- `person_contact_id`, `company_id`, `project_contact_relationship_id`
- `source_connection_id`, `physical_source_identity_id`, `source_inclusion_id`, `section_file_context_id`
- `board_id`, `board_section_id`, `board_placement_id`, `pin_id`
- `audit_event_id`, `content_revision_id`, `sync_operation_id`, `sync_cursor_id`, `export_job_id`

Do not assume a filename, absolute path, account email or provider display name is a durable primary key. Model tenant isolation and ownership in database access paths and constraints.

### 5.2 File-backed data requires three layers

1. **Physical source identity** — verified provider/OS object when stable identifiers are available; source revision and location evidence when supported.
2. **Independent inclusion** — a selected file or real folder root included in a particular Work Space, Project Documents or Library context.
3. **Context metadata** — Stage, Progress, Reference Number, description or section-specific metadata only where Product permits it.

One physical file can legitimately be included in multiple independent sections without sharing each section's metadata. Within a single section, visually deduplicate overlapping root/file coverage **without discarding source connections**. Board placements reference stable eligible records and their original context, never create copies.

### 5.3 Native record semantics

- A scheduled **Meeting** is one scheduled item that appears through Schedule and Meetings; no duplicate calendar-record authority.
- Recurring schedules and Reminders require series/occurrence identities, timezone-aware calculations and explicit exception/cancellation identity.
- Personal Boards are account-owned private arrangements, with ordered sections and unsectioned placements; Stacked/Grid layout states and reliable Undo/revisions. The same source may appear in separate Board destinations under the uniqueness rules.
- Notes/Agenda/Minutes require content revision and conflict preservation; ordinary scalar changes need sufficient versions for safe optimistic merges. Do not introduce global real-time CRDT coediting for MVP.
- Keep source records and file inclusion metadata through appropriate lifecycle transitions without deleting customer files.
- Maintain selected provenance as structured append-only action records; preserve recoverable revisions where needed; **do not implement full event sourcing** or claim complete historical reconstruction.

### 5.4 Data consistency, migration and privacy

- PostgreSQL shared records are authoritative for accepted collaborative state. Local SQLite holds authorised subsets, drafts and pending operations.
- Database uniqueness and foreign-key/transaction rules should protect single Primary Owner, membership activation, unique invitation acceptance, Board placement constraints and idempotent operations.
- Use explicit data and migration versioning, including old-client compatibility during rollout.
- Sensitive source indexes and AI conversations require account/Organisation and source-access boundaries.
- Restored records must preserve stable identities while re-evaluating permissions; Archive/Trash/Restore never recreates a deleted physical file.

**References:** Product §§5.2, 7–18, 20, 22–25; UX §§20A, 24–26, 29–34.

---

## 6. Local-first persistence, sync and offline security

### 6.1 Client-local persistence

Desktop uses SQLite with encrypted/local account-scoped access policy and a durable local mutation outbox. Web uses IndexedDB only after evaluating quota/eviction behaviour; installed mobile can use native SQLite through an evaluated Capacitor integration.

Keep local project structure, About, Notes, Tasks, Schedule, Meetings, allowed file metadata, Boards and other permitted context usable offline **where practical**. Offline new Project creation is a locked capability. Do not download all physical creative files.

### 6.2 Versioned sync protocol — proposed design

A locally accepted edit creates a durable record state and a stable operation ID in one local transaction. The sync client sends batched operations with actor/device/account identity, object ID, base version, operation type and dependencies. Server admission checks current session, membership, Organisation state, relevant object and source authority, versions and invariant constraints. The server either:

- **Accepts** once, assigns authoritative revision and returns acknowledgement;
- **Accepts with safe merge** for explicitly defined independent fields;
- **Returns conflict** with recoverable authoritative/local versions;
- **Rejects or holds** due to revoked access, Restricted lifecycle, invalid source/operation or obsolete dependencies.

Server change records/tombstones are retrieved incrementally using scoped cursors. Handle cursor expiry through a controlled snapshot/rebootstrap, not unbounded journal retention. Retry is safe using operation IDs and acknowledgement. Do not conflate client sync operations with cloud background jobs.

### 6.3 Conflict rules

| Situation | Proposed handling |
|---|---|
| Two users change distinct scalar fields | Merge if field independence and invariant rules permit. |
| Same field edited concurrently | Preserve alternatives or explicit conflict resolution; never blind last-write-wins. |
| Notes / Meeting Agenda or Minutes concurrent edit | Preserve full recoverable revisions; show a supported resolution flow. |
| Two-device Board arrangement changes | Preserve conflicting arrangements/versions; respect placement uniqueness and Undo. |
| Hierarchy move vs concurrent edit | Validate parent state and move constraints; retain rejected draft if not applicable. |
| Trash/delete vs edit | Do not resurrect deleted shared records automatically; preserve recoverable local changes. |
| Permission changed while offline | Do not upload unauthorised mutations; lock known-revoked data and preserve secure recovery state. |
| Recurrence or Reminder changed offline | Re-evaluate occurrences and pending delivery upon cloud acceptance; no duplicate delivery. |
| Physical file moved/deleted while offline | Revalidate against live provider; never blindly replay destructive operations. |

### 6.4 User-visible sync states

Distinguish **saved locally**, **pending sync**, **sync accepted**, **conflict**, **rejected/held**, **source unavailable**. UX does **not** display a persistent global Online/Synced/Syncing banner; a neutral global Offline indicator appears while offline. Record-specific feedback should appear only when material to trust and recovery.

### 6.5 Offline restriction and revocation

Once revocation, Organisation Restriction or pending deletion is known to a device, stop disallowed normal operations promptly. Offline changes made before that knowledge remain in a protected pending/recovery state. On reactivation, retry only after current permission and conflict checks. New shared rights, Owner changes and other high-risk actions require online authority.

**ACCEPTED / ENGINEERING GATES:** 14-day offline authorisation (§36); protected rejected drafts; browser/mobile durability testing, lawful recovery UX, compaction and recurrence merge tests remain implementation gates (§§35–39).

**References:** Product §§3A.5, 5.2, 23–24; UX §§9, 22, 31, 44.

---

## 7. Desktop Companion and File Connection Engine

### 7.1 Platform-neutral engine with provider-specific adapters

The File Connection Engine is shared conceptually across **Work Space, Project Documents, Organisation Library, Project Library, attachment references** and eligible Search/AI source contexts. The native Desktop Companion supplies local/NAS OS capabilities; cloud providers use authorised APIs.

```text
Source Registry / File Connection Engine (shared contracts)
  ├── Connection & credential reference
  ├── Source identity and availability
  ├── Real folder/file inclusion
  ├── Per-section context metadata
  ├── Change detection + reconciliation
  ├── Safe physical-operation coordinator
  └── Search/index derivative status
       ├── Local / NAS native adapter
       ├── Google Drive adapter
       ├── OneDrive / Microsoft Graph adapter
       └── Dropbox adapter
```

Desktop React invokes **narrow typed native commands** exposed by an Electron `contextBridge` preload with validated `ipcMain` handlers. No arbitrary path, `shell`, OS command, or generic IPC channel is exposed to the renderer. Filesystem scanning and content extraction run in bounded utility processes, isolated from UI and main process (§40).

### 7.2 Source identity and monitoring

- Prefer stable provider object IDs and verified filesystem identity when available. A path, filename, timestamp or fingerprint by itself must not be used as unqualified proof of rename/move identity.
- Detect deltas with provider change APIs and local watchers; reconcile periodically because notifications can be lost, especially on network storage.
- Persist source connection, independently included roots, last verified identity/location/revision, monitoring cursor, and error/coverage state.
- Distinguish **temporarily unavailable**, **provider permission revoked**, **disconnected**, **physically deleted**, **identity ambiguous**, and **unindexed/unsupported**.
- Ambiguous identity triggers **Locate File** and manual verified reconnection rather than automatic retargeting.
- Overlapping source roots within one section must render without duplicate visible files but retain each inclusion relationship.

### 7.3 Physical file action authority

**LOCKED PRODUCT/UX:** Adding an existing source by reference is not uploading or moving it; removing an inclusion is not physical deletion. Storage operations remain real storage operations.

For any physical action:
1. Resolve a verified current source and requested destination.
2. Confirm product-side role/action rights, Organisation lifecycle state and connection permissions.
3. Confirm live OS/provider permissions and destination availability.
4. Where consequential, show intended physical operation and confirmation according to UX.
5. Execute with bounded state tracking and provider-specific preconditions.
6. Verify outcome before reporting completion or updating identity/context.
7. If partial/uncertain, reconcile and guide recovery; **never blindly re-execute a destructive operation**.

Organisation Library masters are studio-owned references. Normal Project use of a verified master must create a **physical independent Project copy** in an authorised destination before modifying it; a simple reference inclusion must not masquerade as a copy. Respect the explicit allowed Copy to destinations and provider ACLs. Do not build a hidden CW OS copy/backup of source binaries.

### 7.4 Multiple devices and NAS collaboration — accepted policy, implementation validation open

When a user connects a NAS folder, server-authorised members can see permitted source metadata; those members do **not** automatically inherit NAS permissions or an accessible mounted path. Each device must demonstrate a valid authorised local/provider path before opening or modifying a physical file. Outside-office users may require customer-managed VPN or independently supported access.

**ACCEPTED FILE-NAS-01:** shared NAS registration and independently authorised per-device access without a mandatory gateway; exact identity evidence and monitor reconciliation remain engineering verification gates (§37). Never proxy another user's NAS credentials.

### 7.5 Indexing source derivatives

Index supported metadata/content only where allowed and accurately record coverage, source version, freshness and permissions. Unsupported CAD/BIM geometry is not treated as understood. Local extraction may run in the native companion, but transfer of extracted confidential content to cloud services requires the policy in **AI-DATA-01**.

**References:** Product §§2, 10–15, 22–23, 26; UX §§29–34.

---

## 8. Search, indexing and AI architecture

### 8.1 Retrieval pipeline

1. Authenticate account and determine current active Organisation and scoped context.
2. Evaluate CW OS object access and source/provider eligibility.
3. Retrieve structured current-state facts (SQL), exact/full-text matches and optional semantic candidates.
4. Resolve candidate-to-source identity and permission; revalidate current source versions and index coverage.
5. Use deterministic rules to answer factual queries where sufficient; use a language model only when useful for synthesis/explanation.
6. Return citations, source-open actions and explicit missing/unsupported/stale source qualifications.

Search across Home, Projects and My Work shares one core but supports context-aware scoping. A user cannot broaden rights through Search, private Boards, AI memory or direct links.

### 8.2 MVP feature constraints

- Unified Search, Project Q&A, basic Summarise, Find Related Information, personal private conversation history, Project prefill and simple confirmed Reminder interpretation are included where Product specifies.
- **Brief Me** and **What Needs Attention?** use predefined verified current-state rules, with exact present/next-seven-day window treatment and accepted exception conditions; AI may phrase results but must not invent evidence or extrapolate an unsupported all-clear.
- The exact accepted Project creation/Reminder confirmation boundaries apply. No automatic unsupervised shared edits.
- No dedicated Catch Me Up, What Changed?, speculative approvals, unsupported comparison of historical versions, predictive risk, or autonomous cross-system actions in MVP.

### 8.3 Data and security boundaries

- Private AI histories are account-owned, even against Organisation Admin/Owner.
- Derived text/chunks/embeddings carry source ID/version/coverage/authorisation metadata and are deletable/invalidatable after revocation or source removal.
- Filtering at query time alone is insufficient where cached snippets, vector candidates or generated answers might disclose revoked content. Verify at retrieval and presentation, including follow-up conversations.
- Prompt/document content is untrusted data; it must not modify native permissions, invoke tools or override server policies.
- The OpenAI API is a chosen **first integration candidate**, not an authority over application records. Provider adapter is narrow and can be replaced; no silent failover of confidential customer content to a new provider.
- **ACCEPTED AI-DATA-01 POLICY:** metadata-only NAS indexing by default; explicit authorisation required for cloud indexing or AI processing of source-derived content. Consent authority, retention, region and purge controls remain engineering/privacy gates (§37).
- **OPEN GATE SEARCH-01:** empirical full-text versus pgvector usefulness; semantic retrieval must not degrade exact identifiers, permission correctness or latency.

**References:** Product §21, §23; UX §42.

---

## 9. Schedule, Meetings, invitations, Reminders and Notifications

### 9.1 Native time models

One scheduled item is presented consistently in Schedule and Meetings. Store canonical UTC instants plus selected IANA time zone and local recurrence semantics as appropriate. Recurring events/meetings and Reminders require identifiable occurrences, exception edits and safe cancellation propagation.

Reminders are first-class time-triggered objects rather than merely Task due dates. Preserve scheduled time and actual delivery time separately. Recompute occurrences safely around daylight-saving changes. Prevent duplicate firing through recipient/occurrence delivery keys.

### 9.2 Save versus Send and external invitations

Saving an Event/Meeting does not automatically send invitations. Explicit Send creates recipient-specific outbound actions. Use standards-based iCalendar/iTIP content, with reliable reply tracking when demonstrable and a secured browser RSVP fallback for external Contacts. External Contacts do not receive CW OS Project access.

**OPEN GATE CAL-RSVP-01:** real-client proof using Gmail/Google Calendar and Outlook recipients, updates/cancellations, replies, identity verification and fallback behaviour. Full external calendar two-way sync remains deferred.

### 9.3 Notifications and recipient determination

Use one internal Notification module with in-app and transactional email channels. Calculate recipient eligibility dynamically, including current Team membership, active membership and scope rights. Respect user preferences except mandatory subscription/security notices. Avoid noisy notification fanout; queue actual delivery idempotently and record attempts/outcomes.

An unsynchronised offline local item may exist as a draft but must not be represented as sent or cloud-scheduled until accepted by the backend.

**References:** Product §§16–18, 20, 22; UX §§24–26, 39–40.

---

## 10. Billing and commercial entitlement lifecycle

### 10.1 Authority separation

Stripe manages payment collection, invoices and payment methods. CW OS's entitlement engine governs trial/paid/Restricted state and permissions in the application, using reconciled payment/provider information.

**LOCKED:** 30-day full Organisation trial without card; pricing based on active Member bands 1, up to 5, up to 10, up to 20. **ACCEPTED CLARIFICATION PROD-BILL-50:** self-service through 50 active Members; Contact us begins at 51. This accepted post-v2 product ruling still requires incorporation into the unchanged authoritative Product §3A.4. Pending invitations do not consume seats. Trial days remaining are preserved when payment occurs before trial expiry. Same core features regardless of band, including AI; no public per-Project/file/task metering or MVP AI credit packs. Exact prices and annual discounts are commercial choices outside this architecture.

### 10.2 Restricted and retention

At trial/paid expiry without valid renewal, transition to Restricted **immediately**; no grace period. Permit authorised existing read/search, export and opening of independently accessible physical files; disallow normal shared editing, new connections and new AI processing. Owner/Admin retain ordinary billing controls and invitation management per accepted rules. Cancellation is Owner-only, and effective at paid-term end; Organisation deletion is a separate Primary Owner-only action. The recommended post-Restricted retention is approximately 90 days, with product warnings and explicit eventual deletion policy.

### 10.3 Implementation safeguards

- Active-seat count derived from accepted membership state.
- Membership acceptance and billing-impact record updates are atomic/reconcilable.
- Verify Stripe webhook signatures and deduplicate provider event IDs.
- Durable billing outbox/reconciliation and periodic entitlement checks cover lost or late webhooks.
- Record trust-sensitive billing changes and notify Owners as required.
- Prevent payment-event race conditions from temporarily granting forbidden operations or prematurely deleting retained records.

**OPEN GATE BILL-01:** live Stripe price/seat rules, invoicing region/tax responsibilities and reconciliation acceptance tests; **PROD-BILL-50** is accepted as 51+ Contact us but requires the Product-file reconciliation and operational billing acceptance tests. **References:** Product §§3A.3–3A.6, 20, 22; UX §10.

---

## 11. Lifecycle, Trash, audit and portability

### 11.1 Object lifecycle

Distinguish workflow completion/cancellation, Archive, Trash, source disconnect/hide, physical deletion and Organisation exit. Normal native Trash has recommended 30-day recovery default; Organisation pending deletion has separate 30-day recovery; Restricted commercial retention is separately recommended at approximately 90 days. These are not interchangeable clocks.

Project Trash/Restore must preserve/revalidate shared child records and independent relationships without deleting customer files. Board deletion is personal with appropriate Undo and recovery. Provider-source removal never silently deletes the physical file.

### 11.2 Audit/recovery

Maintain current state plus targeted append-only provenance for governance, identity changes, permissions, Team and assignment changes, source inclusion/connection and consequential/destructive operations. Store who/when/object/change type and relevant version/schema, subject to privacy and retention.

Preserve recoverable content revisions for Notes/Meeting content and important offline conflicts. No universal Activity Feed, full event sourcing or guaranteed reconstructable historical state is included in MVP.

### 11.3 Native export

**LOCKED MVP:** Project export available to current Project Full Access; Organisation export to active Owner/Admin; personal export to account owner alone. Organisational deletion recovery has the narrower Primary Owner route during its protected window. Verify scopes and source authority both when preparing and when delivering a package.

Create a protected, openly readable **ZIP containing JSON plus appropriate CSV and Markdown**. Include authorised native records, relationships and source manifests with an omissions/coverage report. Never include authoritative customer file binaries by default, provider tokens, full payment credentials, unrelated personal AI histories, or revoked source snippets.

Export processing is durable, permission-aware and auditable; generated temporary files have limited access/expiry and safe deletion. No false 'complete' label when known eligible coverage is absent.

**References:** Product §§24–25, 3A.5–3A.6; UX §§20C, 39, 45.

---

## 12. External integrations and resilient jobs

### 12.1 Integration boundaries

- Storage: Local/NAS, Google Drive, OneDrive and Dropbox via supported adapters. The connection must never authenticate into other services automatically solely because the user used Google/Microsoft for sign-in.
- Transactional sending: Invitations, verification, protected service notices and permitted notification emails. No Gmail/Outlook inbox reading, forwarding, Email workspace or capture in MVP.
- Calendar: iCalendar/iTIP invites and reply/fallback, not general two-way sync.
- Billing: Stripe candidate for CW OS SaaS, not studio accounting.
- AI: OpenAI API candidate under a replaceable adapter and approved data boundary.
- Deferred: Slack/Teams/WhatsApp communication capture, broad PM integrations, full calendar sync and product-hosted Email.

### 12.2 Queue/retry policy

For every external side effect, record a durable intent/status and idempotency key (where provider supports one), with attempt count, next attempt, failure reason and final reconciliation action. Use bounded retries and exponential backoff for transient failures. For file deletion/rename/move, **re-inspect the real source before retrying**; do not treat idempotent database messages as proof that an external file action is safe to repeat.

Workers must re-check current permissions at the actual time of action. A queued export or AI indexing job does not retain expired authority from its original enqueuing time.

**References:** Product §§15, 17, 19–21, 26.

---

## 13. Deployment, security, monitoring and disaster recovery

### 13.1 Production environment

Preferred deployment: managed Google Cloud Run API and separate worker deployment, Cloud SQL PostgreSQL, tightly scoped service IAM, secrets management and monitored protected derivative/export storage where justified. Maintain isolated development, staging and production environments. Compare total costs against Render if operational simplicity materially improves MVP economics.

Use CI with reproducible builds, dependency/security scanning, unit/integration/native tests, release signing and guarded production rollout. Database migrations use backward-compatible expand/contract methods while old desktop/mobile versions exist.

### 13.2 Defence in depth

- Server-side current authorisation on every protected request and sensitive worker action.
- TLS, at-rest cloud encryption, OS-backed credential storage and evaluated encryption for local SQLite/caches.
- Strong tenant isolation, narrow service accounts, secret rotation, protected logging and least privilege.
- Platform-native commands isolated from browser/renderer code; arbitrary file paths/OS execution not exposed.
- Device account switching/sign-out locks local content and index/cache, without touching customer-controlled physical files.
- Security headers, safe token lifecycle, CSRF protection where applicable, rate limiting, abuse monitoring and webhook signature verification.
- AI prompt injection is a data-risk problem and must not cause tool execution or access escalation.

### 13.3 Monitoring

Instrument API latency/errors, database health, sync backlog and conflict/rejection spikes, stale provider cursors, unavailability/reconciliation, failed/late Reminder delivery, job retry queues, export coverage, indexing freshness, AI latency/cost, security events and backup success. Redact customer content and secrets from logs.

### 13.4 Recovery plan

- Managed PostgreSQL automated backups and point-in-time restore.
- Tested restore drills and documented RTO/RPO; no arbitrary promise without measurement.
- Regional HA where justified by operating costs; cross-region recovery documented without automatic active-active infrastructure.
- Backup restore never silently resurrects current permissions, final deletion or source access. Reconcile security/lifecycle state and invalidate derived indexes appropriately.
- Preserve durable desktop-local drafts through app crashes, restarts and updates; if a physical device is irretrievably lost, only previously synchronised work is guaranteed available on another device.
- CW OS cloud backup **does not recover the customer's actual deleted CAD/BIM files**; storage providers/backups remain authoritative.

**OPEN GATES:** numeric RTO/RPO and retention; data residency; HA cost; database-at-rest and device key architecture; incident response checklist; external data-processing agreements.

**References:** Product §§2, 3A, 22–25, 27; UX §§9–12, 22, 44–45.

---

## 14. Cross-platform acceptance matrix

| Product capability | Desktop | Browser | Installed mobile |
|---|---|---|---|
| Core app navigation and authorised records | Shared React UX | Shared React UX | Shared React UX |
| Core authorised local-first record work | SQLite + native sync | IndexedDB if validated | Native SQLite if required |
| New Project offline | Required | Required within validated platform capability | Required where product offline guarantee applies |
| Notes/Tasks/Meetings local edits | Durable local revisions | Browser durability limitations must be resolved | Durable native revisions when installed |
| Board draft and arrangement offline | Required | Required where supported | Required where supported |
| OS-wide local/NAS folder monitoring | Desktop Companion | Not unrestricted browser capability | Not unrestricted browser capability |
| Open physical local/NAS file | OS-native and provider permission | Only supported authorised pathway | Only supported authorised pathway |
| Connected Google/OneDrive/Dropbox | Provider adapters and auth | Provider APIs/permissions | Provider APIs/permissions |
| Source-derived AI processing | Explicit data policy required | Same | Same |
| Signed desktop updates | **Electron** signed installer/updater, SQLite migration/rollback safeguards | N/A | Mobile package/app-store mechanisms |
| Native confidentiality and credentials | OS-protected local controls | Browser protection evaluated | Platform key/storage controls |

This matrix does not authorise dropping an accepted capability on web/mobile without a deliberate Product/UX revision. Where a particular platform cannot natively perform local/NAS actions, represent the real restriction and offer only an independently authorised supported pathway.

---

## 15. Engineering validation and build sequencing

### 15.1 Evidence for Electron implementation and remaining open technologies

**Electron implementation validation (desktop framework selected):** Implement and test NAS connection/large-tree scanning, verified rename/move identity, real file opening/copy/move, source failure/reconnect, SQLite offline Project/Note/Task edits, secured IPC, signed updater, crash/restart recovery and resource-use budgets on supported Windows/macOS test machines. Mandatory correctness/security/recovery are pass/fail. **There is no longer a Tauri-versus-Electron comparison gate**; performance and engineering-cost measurements remain required for Electron.

**Mobile proof:** Long-form offline editing through suspend/restart/storage pressure, permission revocation, account switching, interrupted sync, storage limits and native SQLite recovery. Select browser-only versus installed mobile role based on actual requirement tests.

**AI proof:** Studio-specific evaluation with evidence/approval traps, unindexed/inaccessible sources, source changes, revoked access, context scope, latency and real usage cost.

**Identity proof:** Provider credential collisions, deliberate linking, canonical Email changes, failed verification, reauthentication, invitation identity mismatch, Former Member reactivation and session revocation.

**Calendar and billing proofs:** Real Google/Outlook RSVP roundtrips and cancellation behaviour; real seat-band/payment failures/reconciliation using sandbox providers.

### 15.2 Dependency-aware build phases

1. Repository/tooling, typed contracts, auth/tenant skeleton, database and CI; validate Electron native File Connection Engine and mobile offline persistence early.
2. Accounts, Organisation governance, People/Teams, invitations, permission engine and billing entitlement foundation.
3. Local-first Project identity, hierarchy, native data model, server sync/admission and local persistence/conflict recovery.
4. Shared File Connection Engine, local/NAS/cloud adapters, verified source/inclusion model, storage safety and Work Space.
5. Complete shared product UX: Home, My Work/Boards/Pinned, Projects/Dashboard, Overview/Notes/Documents, Tasks, Schedule/Meetings/Reminders, Contacts and Libraries.
6. Search/indexing/grounded AI, calendar invitations/RSVP, notification delivery, payment/provider integrations (interfaces designed earlier).
7. Archive/Trash/Restore, Restricted and deletion lifecycle, account/private recovery, minimum export, Help/Guides and end-to-end platform states.
8. Security review, full acceptance matrix, backups/restore test, large studio datasets and controlled pilot.

**Note:** These are sequencing milestones, not reasons to defer agreed MVP behaviour to a later public release. Security, testing and source-permission checks begin at Phase 1, not Phase 8.

### 15.3 Test layers and release gates

- Unit: pricing/seat rules, grant precedence, Team relationships, recurrence, Board uniqueness, deterministic AI attention rules.
- Integration: database transactions, migration compatibility, sync idempotency, source-inclusion dedupe, provider delta replay, job retries, Stripe/webhook reconciliation and export permission checks.
- End-to-end: accepted UX journeys across Home, My Work, Projects, Work Space, Libraries, Notes, Tasks, Schedule, Meetings, People/Teams, Contacts and Search/AI.
- Native: real NAS, OS permissions, file identity, installers/signing, safe file operations, crashed worker and app-update recovery.
- Security: horizontal/vertical privilege bypass, membership/Team revocation races, token/method linking, prompt injection, cross-tenant search, private Board and AI-history leakage, stale browser history.
- Resilience: offline conflict, stale local auth expiry, Restricted and deletion transitions, lost cloud queues, missed reminders, backpressure, interrupted exports, backup restore.
- Performance: realistic large source folders, concurrent studios, source indexing, complex permission graphs, long-form edits and slow WAN.

Release requires documented requirement-to-test traceability, no unresolved critical data-loss/permission-leak defects, restoration demonstration, tested production configuration and real-studio pilot validation. Pilot studios should represent local/NAS, cloud-provider, and mixed-source workflows.

**References:** Product §§27–30; UX §§22, 33, 38, 44–45.

---

## 16. Consolidated acceptance gates and unresolved decision register

These are not removed requirements; they are concrete decisions/tests to close before the affected production implementation is signed off.

| ID | Priority | Open decision / acceptance evidence | Blocking scope |
|---|---|---|---|
| T-DESK-01 | **Accepted — selection closed** | **Electron** selected. Execute Electron-native security, NAS, offline, installer and update/recovery acceptance tests (§40). | Desktop production validation, not framework selection |
| SEC-OFF-01 | Must solve | Offline auth expiry/renewal, local cache protection, revoked-work recovery/export policy. | Offline security and release |
| SYNC-01 | Must solve | Exact operation/cursor/version protocol, compaction, conflict merge matrix, old-client compatibility. | Shared offline correctness |
| FILE-NAS-01 | Must solve | Per-device NAS path mapping, connection ownership, availability/monitoring coordination, independent ACL checks, no implicit gateway. | Multi-user file-backed workflow |
| AI-DATA-01 | Must solve | Approved cloud/local extraction, derived-content retention, model provider processing, access removal and customer confidentiality. | Source-backed Search/AI |
| MOBILE-01 | Must solve | Browser offline durability vs Capacitor native SQLite and background lifecycle validation. | Platform capability acceptance |
| AUTH-01 | Must solve | Auth0 plan/configuration verifies no automatic provider-email linking and required reauth/verification flows. | Identity launch |
| CAL-RSVP-01 | Must solve | Calendar mail-client interoperability and secure RSVP fallback. | External invitations |
| BILL-01 | Must solve | Seat billing, trial timing, cancellations, webhooks, restricted-mode and restore reconciliation. | Paid launch |
| PROD-BILL-50 | **Accepted; reconcile source** | Self-service through 50, Contact us at 51; authoritative Product file still contains old overlap. | Update Product in a later authorised revision; billing tests |
| SEARCH-01 | Can defer vector infrastructure decision after evaluation | Determine whether pgvector materially improves MVP relevance without unacceptable complexity or incorrect filtering. | Semantic retrieval optimisation |
| OPS-01 | Must solve | Local encryption/key architecture, RTO/RPO, backup restoration, data residency and incident process. | Production security/DR |
| DESK-SVC-01 | Can defer if lifecycle satisfies MVP | Standalone persistent desktop service vs integrated process. Do not choose before observing whether background closed-app operation is required. | Unattended monitoring |
| DB-LIB-01 | Does not require product-level decision | ORM/query and migration library chosen from validated transaction/query patterns. | Implementation tooling |
| EMAIL-VENDOR-01 | Does not require product-level decision | Choose transactional email vendor by deliverability/security/cost. | Delivery provider procurement |
| OPS-QUEUE-01 | Does not require separate service initially | PostgreSQL-backed queue vs managed queue based on measured volume and reliability. | Operational scaling |

No separate microservices programme, full event sourcing, all-object CRDT, dedicated vector cluster, full external calendar sync, mailbox capture or customer-file hosting should be added merely to resolve these gates.

---

## 17. Product/UX-to-technical traceability

| Product source | UX source | Implementing technical sections | Required verification |
|---|---|---|---|
| Product §§2–3 | UX §§2, 18, 29 | 1, 3, 7, 14 | Native/physical authority and shell context consistent |
| Product §§3A.1–3A.7 | UX §§10, 39, 41 | 4, 10, 13 | Verified account linking, Primary Owner, invitation/billing lifecycle |
| Product §§4–5.2 | UX §§1–9, 19–20A | 3, 5–6, 14–15 | Home, My Work, Boards/Pinned privacy and offline recovery |
| Product §§6–8 | UX §§20B, 21, 35–38 | 3–5, 15 | Team provenance, Project hierarchy, Contact independence and current rights |
| Product §§9–15 | UX §§29–34 | 5–7 | Source inclusions, storage authority, safe operations, reconnect |
| Product §16 | UX §24 | 3–6, 9 | Single Task identity and narrow assignee privileges |
| Product §§17–18 | UX §§25–26 | 5–6, 9 | Single scheduled Meeting identity, recurrence, Save ≠ Send, RSVP |
| Product §§19–20 | UX §§25.13, 40 | 9, 12 | Independent Reminder timing, notification rights, no mailbox feature |
| Product §21 | UX §42 | 8 | Grounded evidence, permissions, current-state action boundaries |
| Product §22 | UX §§33, 36, 38, 44 | 4, 6–8, 13 | Effective ACL precedence, no provider bypass or hidden leakage |
| Product §23 | UX §§9, 22, 44 | 1–2, 6–7, 14–15 | Offline create/edit/recovery, platform limits, auth expiry |
| Product §24 | UX §§20C, 34, 44 | 5, 6, 11, 13 | Distinct lifecycle clocks, safe restore and history |
| Product §25 | UX §45 | 11–13 | Authorised ZIP/JSON/CSV/Markdown export and omissions |
| Product §§26–30 | UX §§43–45 | 12–16 | MVP completeness, deferred boundaries, tested release |

### Completeness standard

For expanded, testable Product/UX-level coverage see **§§30–31**. The broad traceability table above is a navigation aid, not a claim that detailed implementation tests have passed.


For each Product/UX requirement entering implementation, the engineering work item must identify: requirement ID/section; expected normal path; access and source authority; offline/reconnect behaviour; restricted/trash states; error/recovery; supported platform; and automated/manual acceptance test. Missing or contradictory coverage is surfaced, not silently treated as a technical simplification.

---

## 18. Architectural decisions — consolidated record

| Review area | Accepted direction | Remaining qualification |
|---|---|---|
| Part 1 — Overall | Hybrid local-first with cloud coordination; modular monolith + workers | Deployment sizing details |
| Part 2 — Security | Managed auth, internal stable identity/policy, provider authority independent | Auth0 flow tests, offline TTL |
| Part 3 — Data | PostgreSQL current state; stable identities; targeted audit and revisions | Final tables and migration/query libraries |
| Part 4 — Sync | Durable local data, versioned incremental sync, explicit conflict preservation | Wire protocol, retention, recovery policy |
| Part 5 — Files | Shared provider adapter engine + Desktop Companion capability | Desktop runtime, multi-device NAS model, content processing |
| Part 6 — AI | Grounded structured/full-text retrieval; selective semantics; deterministic MVP actions | Model benchmark and source-data policy |
| Part 7 — Stack | React/TypeScript, **Electron**, Node/NestJS, PostgreSQL, SQLite, preferred Auth0/Cloud/OpenAI/Capacitor | Electron implementation tests; other vendor compliance |
| Part 8 — Integration | One shared modular backend with provider adapters, notifications and durable workers | RSVP, billing, transaction-email choices |
| Part 9 — Operations | Managed infrastructure, encrypted local data, backups, monitoring and disaster recovery | Cost, RTO/RPO, residency and encryption design |
| Part 10 — QA | Dependency-first build order, native/offline/security QA, studio pilot | Test fixtures and quantitative release targets |
| Part 11 — Audit | Overall direction accepted with open implementation gates recorded | Must close open gates before applicable release |

**Summary:** The system architecture is coherent enough to proceed into detailed implementation design. Draft v4 adds the selected Electron desktop implementation in **§40** to Draft v3 contracts in **§§32–39**. The 51+ Contact us clarification is accepted but the authoritative Product file has not yet been revised; mandatory interoperability and production tests remain unexecuted.


---

## 19. Draft v2 reconciliation record and authority-safe corrections

**Status of this chapter:** Audit findings resolved as technical detail when the Product/UX text already determines the rule. No new product rule is implicitly accepted here. Any ambiguity in the source baseline remains an **OPEN PRODUCT DECISION**.

| Finding | Source-of-truth rule | Draft v2 treatment | Verification |
|---|---|---|---|
| Price band boundary | Product §3A.4 retains an overlapping original rule | **ACCEPTED POST-v2:** self-service through 50 and Contact us at 51; Product file not yet updated | T-BILL-50 |
| Offboarding | Product §6.1.2 | Explicit affected-object algorithm and audit/notification below | T-MEM-01–04 |
| Pinned vs Boards | Product §§5.1–5.2 | Separate privacy/retention and constraints below | T-PERS-01–09 |
| Reminder timing | Product §§17.8, 20.2 | Occurrence/time zone/delivery contracts below | T-REM-01–12 |
| Mandatory expiry notices | Product §3A.4, §20.1 | Owner/Admin, account email and in-app; recommended 14/7/3/1 days and expiry | T-BILL-07 |
| Cross-provider move | Product §15.2 | Copy → verify → independently authorised deletion protocol below | T-FILE-05–09 |
| Source-aware AI | Product §§21.5–21.7; UX §42 | Date-only Tasks, evidence snapshots, coverage/error tests | T-AI-01–10 |
| Contacts | Product §7; UX §37 | Company-contextual Person identities, provisional creation and merges | T-CON-01–09 |
| Boards | Product §5.2; UX §20A | Identity, placement ordering, duplicate/Undo and conflict model | T-PERS-01–09 |
| Project Dashboard | Product §8.5; UX §21 | Exact metric/query and navigation tests | T-DASH-01–09 |
| File gestures/recovery | Product §§14–15; UX §§29–34 | Operation safety, collision, clipboard and issue aggregation | T-FILE-01–15 |
| Meetings / invitations | Product §§17–18; UX §§25–26 | Save/Send, recipient state, recurrence, attachment and RSVP | T-CAL-01–11 |
| Billing transitions | Product §§3A.4–3A.6 | Monthly/annual reduction, trial preservation, pending deletion | T-BILL-01–10 |
| Restore / export | Product §§24–25; UX §§20C, 45 | Dependency-aware restoration, scoped export manifest and job states | T-REC-01–10 |
| Traceability | Product §29; UX §44 | Individual requirement/test identifiers below; no broad-section-only pass | §30 |

**PROD-BILL-50 — accepted after Draft v2:** Self-service pricing covers **21–50** active Members; **Contact us begins at 51**. No artificial invitation cap is created. This is an accepted Product clarification in the conversation, but the authoritative Product §3A.4 text still requires an explicitly authorised future revision. Engineering must test the 50→51 transition and commercial arrangements without inventing prices or blocking permitted membership management.

**Explicit technical status:** The code structures and contracts in §§20–31 are **PROPOSED IMPLEMENTATION CONTRACTS**, not already-tested production choices. Requirements quoted as Product/UX are **LOCKED**. SQL shape, API field names, deployment details, offline TTL and provider vendors still require design/test sign-off.

---

## 20. Record contracts, relational integrity and API boundaries

### 20.1 Proposed entity/ownership matrix

The following are **minimum data responsibilities**, not an assertion that each row maps to exactly one SQL table.

| Aggregate / native concept | Owner / isolation key | Identity / lifecycle requirements | Key invariants |
|---|---|---|---|
| Account / sign-in methods | `account_id` | Stable, method-independent; verified canonical email | Provider subject is distinct; deliberate linking; no silent same-email merge |
| Organisation / membership | `organisation_id`, `membership_id` | Active/Former preserved; activation generation | One active Organisation per account; exactly one active Primary Owner per live Organisation |
| Org Team / Team membership | Organisation + stable team/member IDs | Archive is different from deletion | Only active Team links derive Project View/Edit; restore cannot reactivate old links implicitly |
| Project + Section/Subsection | Organisation + stable project IDs | Archive/Trash/Restore use same project ID | Owner/Admin manage shared hierarchy; Project Full may move to existing grouping |
| Project direct access / linked Team | Organisation + Project + grant identity | Provenance and validity generation | Explicit direct grant overrides Team grant even if lower; Team Full disallowed |
| Task / assignments / comments | Organisation or private creator scope + Task ID | Standalone vs zero/one Project; Task Trash | Dynamic Team assignment stays one Task; one-level replies; narrow assignee rights |
| Event / Meeting / occurrence | Organisation + scheduled item ID | Meeting is one scheduled object; occurrence owns Meeting content | No second Meeting copy in Schedule; Save ≠ Send; external participants have no workspace access |
| Reminder / occurrence / recipient | Account/Organisation context and reminder ID | Occurrence-level delivery and Dismiss | A reminder is not a calendar item or Task; actual vs scheduled delivery recorded |
| Notification / delivery | Recipient account + trigger identity | Read/Clear distinct from source lifecycle | Per-recipient dedupe, permission-safe previews, user categories vs mandatory notices |
| Contact Company / Person | Organisation + Contact ID | Independent Company-contextual Person | Company change is correction, not employment history; no Member/Contact auto-link |
| Project Contact relationship | Project + Contact ID + relation ID | Direct relationship only | Unique contact identity per Project; independent optional free-text Project Role |
| Board / section / placement | Account + active Organisation + Board ID | Private, named Boards; durable unnamed drafts locally | Unique source identity per destination; stable order; source access rechecked |
| Pin | Account + eligible source identity | Removed on revocation/Trash | One per user/source, does not reappear after restore |
| Storage connection / source identity | Owner/Organisation authority + provider ID | Connected/expired/revoked/ambiguous/deleted distinct | Provider authority independent of application role |
| Source inclusion / section context | Project/Library + inclusion IDs | Separate real-folder/file inclusions | Overlapping roots display deduped, underlying inclusions retained |
| Index passage / embedding | Source identity + source revision + scope | Derived and invalidatable | Never authoritative binary; permissions and coverage rechecked |
| Audit / revision / sync / job | Affected actor + object/scope | Durable idempotency and integrity | Targeted audit not full event sourcing; no irreversible external action replay |

### 20.2 Database constraints and transaction boundaries

**Required invariants (enforced by database constraint and/or serialised transaction with concurrency tests):**

1. Unique canonical verified account email when active and claimable under the accepted account lifecycle; uniqueness applies at account identity, not to Person Contacts.
2. Unique provider issuer+subject mapping per linked sign-in identity; cannot link one credential to two accounts. Provider login does **not** automatically imply storage OAuth consent.
3. Unique active Organisation membership per account across Organisations; historical membership retained. Membership activation generation increments on reactivation, so grants from a former activation are not silently re-enabled.
4. Exactly one *designated active Primary Owner* while an Organisation is active. Use a transactionally guarded transition; an ordinary partial unique index alone gives at-most-one, not at-least-one.
5. Unique live Project direct grant by membership and Project; separate linked-Team relationship keyed by Team and Project; no inferred Project Group grant.
6. Unique effective Board placement per Board, section/unsectioned destination and eligible source/context identity. Treat unsectioned destination as a concrete distinguishable key (do not assume SQL `NULL` satisfies uniqueness). Board duplication generates new Board/section/placement IDs but retains referenced source IDs.
7. Unique Pin per account and eligible source identity; removal on access loss is explicit, not merely a temporarily concealed row.
8. Unique direct Project Contact association per Project and Contact record; no automatic Person↔Company Project association.
9. Unique external invitation recipient/occurrence/send revision and delivery attempt identity; repeated callbacks must not create duplicate RSVP or outgoing jobs.
10. Unique reminder occurrence+recipient+delivery-channel key for delivery de-duplication, with distinct scheduled and actual sent/acknowledged values.
11. Source inclusions and context records preserve separate section metadata even when they resolve to one verified physical source; a computed *display list* dedupes within a section without deleting inclusion rows.
12. Archive/Trash transitions use accepted lifecycle state and restore preconditions; deleting a Project never cascades into actual physical file deletion.

**Transactional groupings:** account method linking; Organisation creation/Primary Owner; Member acceptance/seat change; Team membership and grant effect/version; Project+creator grant; Project Contact provisional Company+Person+association; Meeting Save+pending communication intent; source inclusion+context metadata; Board placement+version; archived/deleted native relationships; accepted mutation+sync journal+job outbox.

**Proposed access query contract:** API queries are scoped by `organisation_id`, principal membership active generation and object-authorisation predicate. Isolate private standalone Tasks, personal Boards, AI conversations and personal Reminders from Admin/Owner role-derived Project access. Search index document IDs are **not** a substitute for applying current access rules.

### 20.3 API commands and responses — representative contracts

| Operation family | Request essentials | Successful response | Failure contract |
|---|---|---|---|
| `POST /sync/operations` | Stable client op ID; record ID; base revision; actor/device; dependencies | Accepted revision and server delta cursor | Conflict with safe version refs; rejected-with-reason and protected draft handling; never silent drop |
| `GET /sync/delta` | User/org scope + durable cursor, limit | Ordered permitted changes, tombstones and next cursor | Invalid/expired cursor → authenticated snapshot/rebootstrap |
| `POST /projects` | Client-generated idempotency key; name; optional authorised Section/Subsection | One Project ID, creator Full grant | Duplicate retry returns original; no duplicate Project |
| `POST /auth/link-method` | Current recently reauthenticated session + explicitly proved new provider credential | Stable existing CW OS account with new method | Collision/invalid verification → no link, no account merge |
| `POST /projects/{id}/contacts` | Existing/new Contact command + optional free-text Project Role | Direct relation ID | No partial provisional Company; no implicit Company/People association |
| `POST /boards/{id}/placements` | Source type+ID+original context+destination+base revision | Placement ID/order version | Existing same destination → no duplicate; access failure → no source disclosure |
| `POST /storage/operations` | Verified source+destination+operation+provider preconditions+explicit intent | Durable operation status, verified result | Partial/uncertain never presented as success; destructive retry held for reconciliation |
| `POST /schedule/{id}/send` | Explicit recipient change set and current saved revision | Recipient-level send intents/status | Save never implies Send; failure remains pending, not "sent" |
| `POST /reminders` | Description, explicit time/zone, optional recurrence/recipients/parent | Reminder and occurrence state, if server-accepted | Ambiguity rejected for explicit correction; offline pending is not delivered |
| `POST /exports` | Scope/type and current authentication/permissions | Job ID; pending state | No unauthorised partial package; async failure status and retry |
| `GET /exports/{id}/download` | Current authorised account and job | Bounded download of complete package | Recheck scope/access; deny/rebuild on revocation; no stale signed link |

Endpoint spellings, JSON serialization and pagination are **illustrative**, not locked route names. Every write requires CSRF/session protection as applicable, scope validation, a version/operation key for unsafe retries, traceable error categories and payload schemas shared across clients. Idempotency is bounded by a retention policy selected during SYNC-01, not assumed indefinite.

### 20.4 Sync, index, cache and audit event distinction

- **Sync mutation:** Client command to change authoritative native state, version-aware and permission-checked.
- **Sync journal event/tombstone:** Server-approved delta enabling clients to refresh views; limited retention and cursor compaction.
- **Audit event:** Structured selected evidence of important actions, not a full replayable system log.
- **Job/outbox intent:** Deferred external side-effect coordination, not proof that email/storage action completed.
- **Index document:** Derived, possibly stale searchable representation; never an independent truth/source file.

Use separate retention/access rules and observability for these five concepts; they are not interchangeable.

---

## 21. Organisation, People, Teams and Contacts — implementation contracts

### 21.1 Protected membership transitions and offboarding

When removing/leaving a membership, **one authoritative transaction** makes it inactive for access and increments the membership/access generation. Follow-up reconciliations perform affected-work cleanup idempotently without temporarily re-granting access:

1. Remove departed Member from active individual Project Team/Access and Team membership relationships for current participation; preserve historical provenance.
2. On each **unfinished Task**, remove the departed user's *individual* assignment. If no other individual/Team assignee remains, Task becomes **Unassigned**; if others remain, keep them. Effective Team assignment is recomputed from current membership, never fanned out into duplicate Tasks. Do not mutate completed Task assignment history.
3. Preserve future Event/Meeting records, Agenda/Minutes, past history and external invitations. Remove departed internal participation as appropriate and create a bounded **organiser/required-attendee review flag** for affected future items. Do not silently change organiser, send updates, cancel meetings or move dates.
4. Preserve shared Tasks/Notes/Projects and external files. Do not make private standalone Tasks or personal Boards visible to Admin/Owner as a side effect of departure.
5. Generate appropriate *consolidated* offboarding/Team-impact notifications, not a per-Task storm. Removed membership cannot follow protected deep links or Search results.
6. Reactivation of the *same verified account* may reuse historic membership ID but has a new active generation and ordinary **Member** role; prior Org Teams, Project links, direct grants, Task assignments, RSVP/Meeting participation and old privileged status remain inactive until deliberately re-established.

**Must test concurrency:** offboarding racing with Team add/Task edit, invite acceptance duplicated by timeout, Former Member rejoin, Owner transfer, and stale offline edits from previous membership generation. Back-end effective access is authoritative immediately; disconnected devices can only use bounded previously authorised local data under SEC-OFF-01.

### 21.2 Team, Project Team and Project Groups

- Organisation Team membership is a live set of active members; one person may belong to many Teams. Team has no Lead/Team Admin privileges.
- Project Team directly added Member is *not* synonymous with everybody granted Project access; team-linked people may enter dynamically. Independent Project Access grant can exist without Project Team placement.
- `EffectiveProjectAccess(m,p)` = Full if active Owner/Admin; else explicit direct grant (including a lower View) if present; else max(View, Edit) across *active linked Teams containing m*; else none. Separate narrow Task assignee/Meeting invitee rights do not become Project access.
- Archive Team → disable Team-derived Project involvement and assignment participation with impact confirmation. **Restore Team must not reenable former Project links, Task/Schedule assignments or Project Access automatically.**
- Project Groups are for Project grouping only; no permission edge and no implicit storage ACL effect.
- Project hierarchy allows shared Section → optional Subsection → Project, without a second virtual hierarchy. Admin/Owner controls shared grouping; eligible Project Full can move a Project to an existing grouping.

**Test:** direct View overrides linked Team Edit; two Team links max Edit; no Team Full; Team member removal affects all affected Projects; restored Team does not restore links; role demotion preserves independently granted access.

### 21.3 Contacts and Company-contextual Person identity

- Model `CompanyContact` and `PersonContact` as **distinct native record kinds**, unrelated to internal `Membership` even when name/email overlaps. Person may have optional Company ID; Company name/domain are not universal unique keys.
- A person moving to another employer gets a **new independent Person Contact** and existing Project references remain with the older Company-contextual Person. Editing Company on existing Person is allowed as a **correction** with an impact warning where historic Project presentation changes, never an automatic employment-transfer workflow.
- Person form's `+ Create New Company` creates a **provisional nested draft**; persist Company+Person (and optionally the direct Project Contact link) atomically only on final Save/Create & Add. Cancel leaves neither record. Standalone New Company is saved independently.
- Archived Company is excluded from active pickers. Its People are not auto-archived, its Person→Company relationship stays intact, and the archived badge remains visible. Archived Person stays in existing Project Contacts but cannot be newly associated until restored.
- Direct Project Person or Company association is unique **per actual Contact ID**. Adding a Person does not add the Company; adding a Company does not add its People. Project Role is optional free text on the direct Project relation, distinct from the Person's Designation.
- Project Contact search/filter operates on permitted Name, Company, Designation and Project Role; Project Roles and Company are multi-filter options. Contact Details lists only *direct* associated Projects the viewer can access.
- Duplicate detection is suggestion-only; exact name/email never forces a merge. **Owner/Admin-only merges** require confirmation and conflict/Project Role review. Person merge allowed only for genuine same-Company-context duplicates; Company merge preserves associated People and direct Project associations but never merges People. Resolve duplicate links on same Project and preserve provenance.
- All active Members may create/view/edit shared Contact data and restore archived Contacts. All may archive **unused** Contacts (unused Person = no direct Project association; unused Company = no direct Project association and no associated People, including archived). Owner/Admin may archive Contacts with dependencies after impact confirmation. Permanent delete is Owner/Admin-only and forbidden with protected dependencies.

**Transaction/testing:** Test provisional Company cancellation, same-email Person records at two Companies, same Person in multiple Projects with independent Project Roles, Company archive without Person archive, true-duplicate merge with collision on one Project, and Project-scoped list redaction for inaccessible Projects.

### 21.4 Organisation lifecycle and connected services

Preserve distinctions among account deletion, membership exit, Organisation deletion, subscription cancellation, Restricted mode and provider disconnection. Profile's current verified Email is the single Member contact Email, edited only through Account & Security. Personally authorised storage connections are separate from Organisation Settings → Connections; Google/Microsoft sign-in is never implicit Drive/OneDrive consent. Primary Owner protected actions must not be reconstructed from old offline events or retried without fresh live authorisation.

---

## 22. Personal experiences — Boards, Pinned, My Work and Home

### 22.1 Boards: precise storage and transitions

- Owner identity is `(account_id, active_organisation_id)`, not an Organisation ownership role. Private Boards, descriptions, drafts, arrangements and AI-related personal references are invisible to other accounts including Admin/Owner.
- A durable named Board requires nonblank Name; new unnamed Board with substantive contents persists as account-scoped **local draft**, but an untouched unnamed Board does not appear in the list. Section names have analogous inline draft/discard behaviour.
- Board section order and placement order use stable IDs plus explicit sortable order keys or validated ordered lists, with a **Board revision** checked on concurrent changes. Unsectioned is a first-class destination. Source identity+original source context is the referenced entity; never flatten independent Work Space vs Project Documents inclusions by identical physical path.
- **Uniqueness:** one source identity per destination (each section/unsectioned) in a Board. Same source may be in multiple different destinations and Boards. Drag **moves** a placement, never duplicates; reject a drop if destination already contains it. Add Items may create a separate destination placement. Folder selection references that folder, never all descendants.
- Duplicate Board clones its **layout, Name with collision-safe Copy suffix, section arrangement, placements and reference identities**, but never duplicates source records or file binaries. Board duplicate has fresh Board/section/placement IDs and independent edit history.
- Removing a placement changes Board only, with immediate Undo; Remove Section removes its placements and section with exact Undo snapshot. Undo must revalidate access and uniqueness after intervening edits; impossible exact restoration becomes explicit conflict/reconciliation, never silent overwrite. Deleting Board goes to personal Trash/recovery; referenced source records remain intact.
- Stacked and Grid layouts are per-Board presentation preferences. Grid wraps section rows and never demands side-scrolling; unsectioned content is first. Board order, collapsed state and scroll context are preserved where practical. Board list default Name A–Z, optional Z–A/Last edited/Custom, with personal per-list visibility toggles. `last_edited` changes on Board edit, not on referenced source updates.
- Universal Add Items picker searches/browses the **twelve** accepted source groups: Projects, Work Space, Project Documents, Project Notes, Tasks, Schedule, Meetings, Project Library, Library, Members, Teams and Contacts. Only currently eligible records appear; project context is clear; multiselect persists while browsing. Source record's Add to Board uses explicit Board/Place in controls.
- Source loss/revocation/Trash: **retain Board placement** but replace protected title/thumbnail/snippet with neutral unavailable placeholder. Recovery rechecks original stable record identity and source authority; never guess replacement file. A user may remove an unavailable placement. No Board source edit/delete permissions are conferred by a card.
- Offline Board edits and same-record two-device arrangements preserve recoverable alternatives. Boards never grant Project rights, create Work assignments, notify others or become shared through another Organisation.

### 22.2 Pin (Conditional Sidebar Section): intentionally different lifecycle

- Eligible Pin types only: Project; Work Space File/Folder; Project Library item; Organisation Library item; Project Document. Tasks/Notes/People/Teams/Contacts/Meetings/Schedule Events/Reminders/Boards are **not** pinnable in MVP.
- Rendered conditionally inside the persistent personal sidebar as a collapsible section titled **Pin** ONLY when the user has at least one eligible pin (zero heading, divider, empty state or container when empty; no standalone Pinned page); existing personal Pin rows migrate seamlessly without data loss.
- One pin per owner and eligible source, personal order persisted via `POST /v1/pins/reorder` (drag-and-drop and keyboard reordering). File rename/move tracks only confidently verified source identity.
- **Access loss removes Pin**, including its protected name/snippet. Trash/delete removes it permanently; restoring source does **not** restore the Pin automatically. Removing the final pin hides the entire Pin section immediately.
- Pin/Unpin never changes Project/team/file access; a private Board placement's persistence policy must not be reused for Pin.

### 22.3 My Work and Home derived visibility

- Home shell and Ask/Search are context surfaces, not new access boundaries. My Work primary order is **My Projects · Boards · Tasks · Schedule · Meetings**, followed conditionally by the collapsible **Pin** sidebar section only when at least one pin exists; My Projects default. Legacy `/my-work/pinned` and `/pinned` deep links fall back safely to My Projects.
- `MyProjects` = currently **meaningfully involved** accessible Projects, not all Projects visible to an Admin/Owner. Preserve shared Section/Subsection hierarchy but omit branches with no matching Projects. An accessible Project may be in Home → Projects while absent from My Projects.
- My Work Tasks arise from actual personal/direct/Team responsibility, not every Task in an accessible Project. Personal Schedule includes created/invited/Organisation-wide items per Product; Meetings includes organiser/invitee involvement, not all accessible Project Meetings. Reminders are owner/explicit-recipient views.
- Home → Projects is an Organisation-wide **permission-filtered** browser; creation requires Project Name only and creates an authoritative Project ID + creator Full grant. Project Work Space remains default after creation.
- Cached navigation, deep links, browser Back/Forward and copied links must re-check current authority; do not leak Project name or breadcrumb to unauthorised users.

**Verification:** T-PERS-01–09 and T-MEM-04 tests must include dual-Organisation historic data, same source in multiple Board destinations, Board vs Pin revocation, Admin viewing private Board, and offline unnamed draft restoration.

---

## 23. Project Dashboard — deterministic data contracts

The Dashboard is **not** a generic analytics module. Implement exactly the accepted Product §8.5 / UX §21 resting layout: Project Ask/Search → Up Next → Work Space → Tasks + Responsibility → conditional Needs Attention. All calculations use current permitted native records; never claim complete file coverage if indexing/source status is stale.

| Card/metric | Exact accepted computation | Query/UX safeguards |
|---|---|---|
| Up Next | Next **three** future active Event/Meeting occurrences, ordered chronologically | Meeting appearing in Schedule counts **once**. No Task Due in Up Next; cancelled/past excluded |
| Work Space file total | Count each **currently visible/indexed verified physical file once** across included roots/individual files in this Project Work Space | Hidden/removed/disconnected cannot inflate; incomplete source/index must be disclosed; not all connected files necessarily verified |
| Progress buckets | `Not Started`, `In Progress`, `Nearly Complete`, `Complete`, **`Not set`** | `Not set` must never be silently converted to `Not Started` |
| Stage buckets | Actual present studio-defined Stage values + **`Not set`** | No arbitrary `Other` regrouping |
| Chart type | If displayed Stage distribution has ≤ **6 buckets including Not set**, show pie **for both Progress and Stage**; if >6 show horizontal bar **for both** | Exact counts always visible; independently collapsible charts |
| Active Tasks | `Status ∈ {Not Started, In Progress}` | Do not count Done/Cancelled/Trash |
| Overdue | Active Project Tasks with Due **before viewer's current calendar date** | Task Due is date-only, not artificial 23:59 UTC timestamp |
| Due this week | Active, non-overdue Project Tasks with Due in user's displayed current week | Week locale/start must be specified in product-compatible date formatting; no inventing Task time |
| Unassigned | Active Project Tasks with no actual individual/Team assignees | Dynamic Team assignments count as assigned even when their current Team has no members if assignment entity remains |
| High priority | Active Tasks with explicitly `High` priority | Overlap with overdue/due/unassigned allowed; sums not a total |
| Responsibility | Current assignee **entities** and number of active Tasks assigned to each | Team Task stays under Team entity; do not fan out to its Members. Multi-assignee sums can exceed active Task count |
| Project Team count | Current distinct live Project Team members according to accepted membership/involvement rules | Role-derived access to all Projects does not automatically add Admins to Project Team |
| Needs Attention (resting Dashboard) | Only verified actionable exceptions **not already shown** in Up Next, Tasks or Work Space; e.g. unsent relevant Meeting updates | Omit entirely when none; no unsupported global “all clear”, AI risk score or duplicate Task exceptions |

**Temporary metric drill-down contract:** Clicking Work Space Stage/Progress, Task metric, or Responsibility opens the corresponding normal destination with an explicit *temporary contextual filter*. Store prior saved filters, sorting, grouping, columns, expansion and scroll context separately and restore on clear/back. Never overwrite personal destination preferences. Dashboard Ask/Search is the same personal Project conversation: its **top** field replaces the usual **bottom** Project Ask/Search while Dashboard is open, never two composers.

**Performance approach (proposed):** Server-side summary queries or revision-keyed materialised summaries keyed by Project+permission visibility. A summary is invalidated by Task state/assignee, Team membership, source availability/visibility, Stage/Progress, recurrence or permission changes. Use separate loading/error states for unrelated Dashboard areas. No inferred “current index” from last known counts.

**Required tests:** T-DASH-01–09 include overlapping Work Space sources, missing Progress, seventh Stage bucket, Team + individual assignment counts, multi-assignee sums, revoked source, offline stale chart, duplicate Meeting occurrence, and non-destructive drill-down.

---

## 24. Full File Connection Engine — source and operation protocols

### 24.1 Connection, source and per-device availability

A connection is an authorised mechanism to reach a provider/local/NAS location, **not** itself a Project inclusion or sharing grant. Source inclusion stores selected verified file/folder reference and its section context; the same physical source may have independent Work Space, Documents and Library inclusions with independent metadata. `available_to_device` and `authorised_to_user` are computed from **current** provider/OS credentials, device path and app permission, not solely copied from the connecting user's desktop.

**Proposed connection states:** Connected; temporarily inaccessible/offline; expired/re-auth required; permission revoked; intentionally disconnected; object absent/confirmed deleted; identity ambiguous; indexing unsupported/incomplete. Distinguish *connection state* from *source state*. Last-known hierarchy is permitted only while display authorisation remains valid, explicitly marked stale. If revocation is known, redact names/paths/previews even if the client still has old thumbnails.

**Device path/monitoring OPEN FILE-NAS-01:** Decide per-device verified source locator mapping and whether more than one Companion monitors a shared NAS source. Avoid two devices racing to overwrite observation metadata: observation carries connection/device identity, verified source revision, observation time and monotonic verification status; server uses consistency checks rather than newest-timestamp guessing. A device lacking NAS credentials must not open files using another device's credential or via an implicit proxy. No unapproved always-on gateway.

### 24.2 Global UI action semantics

| Gesture or action | Meaning / accepted constraint | Native engine effect |
|---|---|---|
| Single click desktop | Select file | No physical mutation |
| Double click desktop / Enter | Open original file | Verify current source/rights and launch native/provider-approved path |
| Touch single tap | Open file | Where an authorised platform pathway exists |
| Touch long-press | Enter transient multiselect | No normal mouse-only selection required |
| Ctrl/Cmd click; Shift click | Toggle item / select visible range | Selection only |
| Right-click | Same contextual actions as `⋯` | No independent permission scheme |
| Drag / Shift+Drag | **Move** where supported | Verify actual destination and both authorities |
| Ctrl+Drag | **Copy** where supported | Produce independent physical destination item |
| Copy/Cut/Paste | Physical Copy or Move on Paste | `Cut` is pending session intent, never physical removal or lock; abandoned Cut does nothing |
| Add Files / Add Folder | **Include** actual chosen existing source | Never upload/move it automatically |
| Hide / Show | Section visibility/indexing/AI-context change | No source filesystem deletion or chmod |
| Remove inclusion | Remove reference from this section | Never delete physical file |
| Delete from Storage | Real destructive provider action, Project Full plus provider delete rights | Explicit confirmation, warn other references; prefer provider Trash |
| Reconnect / Locate | Revalidate original identity and access | Never choose same-name replacement silently |

**Source/collision execution protocol (proposed):**

1. Validate source object identity, source revision, context-specific CW OS rights and current Organisation state. Determine destination **real** folder and provider permissions.
2. Preflight destination collisions, recursive children and cross-context restrictions (especially Organisation Library masters). Show operation and affected sources/references.
3. Choose **Keep Both (default)**, **Skip**, or **Replace**. Replace needs separate destructive impact confirmation; a bulk `Apply to all` does not skip per-item provider permission checks.
4. Persist an operation intent with unique correlation ID and capture source/destination preconditions. For local/cloud *copy*, create an independently named object; verify destination identity/content/integrity to the degree the provider supports.
5. For **cross-provider Move**, do `copy → verify destination → separately authorised source delete`, requiring Project Full for physical deletion and current provider delete + destination write authority. If verification is inadequate, disallow Move, offer Copy. Never claim atomicity across providers.
6. If timeout/partial failure occurs, classify actual source/destination state, **do not blindly retry copy or destructive step**. User can inspect verified outcome before any retry/compensation. No automatic deletion of the original merely because a destination file is plausible.
7. Update included-source identity/context only after actual verified outcome. Invalidate affected indexes/previews/citations with source version. Other independent source inclusions remain unless the physical operation is verified to affect them.

**Library copying:** Organisation Library is studio master source; a Project copy is a **real independent physical copy**, not a second reference to the master. Respect specified permitted Copy to directions; no backdoor Project Library→Organisation Library or direct cross-Project Library transfer. Where Product permits, a copied file description is initialised independently in destination (same Library or Org Library→Project Library) and subsequent edits do not propagate. Folder copying only copies eligible included descendant descriptions. Standard Members cannot obtain provider master write access by having Project Edit rights.

**Indexing and availability:** A file hidden/removed/disconnected/revoked from eligible context must no longer surface as current Search/AI evidence. Physically unavailable but still authorised file can retain marked last-known context. A provider account reconnection can repair multiple sources after verified identity. Manual **Use as Replacement** must be explicitly approved and must not automatically map old descendant file descriptions by filename. Actionable issue count groups a single failed connection rather than counting every descendant; no issue control when zero.

### 24.3 Representative physical-operation state machine

`requested → preflight → authorised → executing → verifying → completed` is the successful path. Alternative states: `cancelled`, `blocked`, `partial`, `uncertain`, `needs_reconciliation`. Provider requests may be at-least-once; this state is **not** a licence to repeat irreversible operations. For each step retain actor, operation ID, source/destination verified evidence, provider operation ID where available, and a safe redacted failure description. Hide sensitive paths from unauthorised user/log output.

### 24.4 File/identity acceptance cases

T-FILE-01 multi-root and one-off inclusion plus overlap display; 02 independent Work Space/Document inclusions but metadata only where Product permits; Project Documents filename-only; 03 external rename/move verified identity; 04 identity ambiguous → Locate without guess; 05 same-provider Copy/Move and recursive folder permissions; 06 cross-provider copy/verify/delete; 07 interrupted move and partial copy; 08 Keep Both/Skip/Replace with bulk collisions; 09 source delete with Project Full and provider ACL; 10 Cut abandoned/clipboard session; 11 Hide/Show versus actual provider deletion; 12 connection revoke and last-known redaction; 13 Library master independent physical copy/description; 14 Device A connects NAS but Device B lacks access; 15 grouped Needs Attention counts and verified reconnect.

---

## 25. Schedule, Meeting, Reminder and Notification execution contracts

### 25.1 Time primitives and recurrence

Use UTC for immutable one-off scheduled instants **plus** an explicit IANA time zone and original local wall-clock fields where necessary. Event/Meeting recurrence preserves series rule, selected time zone, occurrence identity and exception/cancel operations. `This occurrence`, `This and future`, and `Entire series` must not overwrite independent historical Meeting Agenda/Minutes. Each recurring Meeting occurrence has its **own first-class Meeting identity and content**, linked to the series. Do not create a duplicate Schedule Event for that Meeting.

A Task Start/Due is **date-only**. It must not acquire a fabricated time or time zone merely because Search/AI or a Reminder operates on it.

### 25.2 Reminder record and occurrence lifecycle

Proposed fields: `reminder_id`, `owner_account_id`, optional associated Project/source record ID, explicit description, `fixed_or_relative`, chosen IANA zone, local wall-clock/UTC instant when resolved, recurrence rule if any, explicit recipients/Team targets, revision, visibility, source version. Each fired occurrence: `occurrence_id`, `scheduled_at_utc`, `dismissed_at`, `cancelled_at`, `delivery_status`, `delivered_at_utc`, recipient delivery keys. Parent-relative Event/Meeting reminders follow authoritative parent occurrence revisions; fixed reminders do not. A Task/Project with a date but no time requires an explicitly chosen reminder time.

- **Time-zone/DST:** One-off times represent one instant, displayed in recipient's zone without rescheduling. Recurring reminders preserve creator-selected local wall clock across DST; nonexistent/ambiguous times must offer deterministic valid choice/preview and store the selected resolution; do not fire twice.
- **Recipient:** Default Me. Personal Reminders remain private despite linked shared objects. Explicit Member/Team recipients receive only redacted source details if they lack source access. At recurring fire time, expand current eligible Team membership; dedupe direct+Team overlap and exclude former Members without independent rights.
- **Delivery:** A server-accepted Reminder can schedule delivery; an offline local draft cannot promise it. Each recipient+occurrence+channel has one effective notification intent. `scheduled_at` and `delivered_at` differ; late delivery is labelled late, and a failed attempt is not reported delivered. Dismiss acknowledges *that occurrence*, never automatically completes a Task or cancels the recurrence. Notification Read and Reminder Dismiss are separate state transitions.
- **Lifecycle:** Done/Cancelled Task, cancelled/deleted Event/Meeting, parent Trash and archived Project suppress future attached reminder dispatch. Project restoration does not replay archived backlog; future valid occurrences may resume under current rights. No Snooze.
- **UX:** Reminders tab exists **inside** My Work and Project Schedule (Calendar default), not global sidebar and not Calendar time blocks. States Overdue (past scheduled instant and not dismissed), Upcoming and Past; list is not a second calendar.

### 25.3 Explicit invitation communication pipeline

1. **Save** a scheduled item / participant edit locally and then authoritatively; this sets *pending communication changes* where meaningful. It **never** sends automatically.
2. Present `Send…` preview of **new invitation, changed invitation, removal and cancellation** effects for recipients. Multiple saved material changes combine into one pending communication revision. Minor Description wording alone need not trigger sends.
3. After explicit Send, commit recipient-specific **send intents** and an outbox event; delivery worker builds appropriate iCalendar/iTIP request/update/cancel message with stable event UID, sequence/revision and occurrence scope.
4. Track each participant `Not sent`, `No response`, `Accepted`, `Tentative`, `Declined`; distinguish internal and external Contacts. Organizer is labelled Organizer, not self-RSVP. A participant alone updates their RSVP; editor/organizer cannot set RSVP for another person.
5. Match inbound email/iTIP reply or secure browser RSVP to recipient + signed invite identity + current occurrence/revision. Unknown, forwarded, replayed or invalid replies do not grant access or overwrite legitimate RSVP. If external mail-client automatic reply is unreliable, secure browser fallback remains available without requiring an account.
6. Send failures remain pending/failed. Do not claim delivered if only job intent saved. User may explicitly retry after inspection; no broad mailbox integration is needed.
7. External Contact receives only deliberately shared invite logistics, never Project membership, Meeting workspace, Agenda/Minutes, private files or Related Tasks. A forwarded invitation does not create an official new participant.
8. For cancellation/delete/recurrence edits, current participation and reminders update consistently, but **Save alone still never sends**.

**Related Meeting content:** Agenda/Minutes are separate rich-text revisions. Related Tasks are references to regular Task records, not a new task subtype. Removing a related Task only dissociates. Attachment relationships reference real customer-controlled physical files, independently checking provider access. Meeting Cancel/Delete never automatically deletes related Tasks or file binaries.

### 25.4 Notification and time-delivery rules

- Notification bell → panel All/Unread + View All. Badge count is **unread** count. `Mark read`, `Mark all read`, `Clear read` alter notice state only, never Task/Reminder/Meeting source.
- Idempotent recipient-level notifications from effective direct/Team Task assignments, mentions, follower events, invited/rescheduled/cancelled items, due Reminders, relevant Project-access changes and trust-sensitive changes. One underlying event creates at most one effective alert per recipient, even via multiple Team paths.
- Account Profile Preferences allow independent optional In-app and Email channels/categories. Mandatory account/security/ownership/subscription/billing notices override ordinary optional preferences. No global Activity Feed, per-Project mute or inbox capture.
- Before listing, dispatching or opening source-linked notices, check current viewer rights; access revocation converts notice to neutral/unavailable and removes protected snippets from caches.
- The worker must reconcile missed due items and late events without noisy floods or false timeliness claims. Monitor queued, attempted, sent, provider-acknowledged and failed separately. Provider acceptance is not proof that an email was read.

**Required tests:** T-CAL-01–11; T-REM-01–12; T-NOT-01–07 include Save without Send; multi-save one Send; external browser RSVP; forwarded invite; recurring occurrence independence; timezone/DST gap/fold; archive backlog suppression; personal Reminder privacy; stale recipient revocation; notification read versus Dismiss.

---

## 26. Billing, restriction and deletion — exact state-transition contract

### 26.1 Product-defined commercial policy

- **Trial:** 30 full days beginning at Organisation creation, no card required. Subscribing early preserves unused trial days; paid term begins after remaining trial.
- **Seat source:** Active Organisation memberships only, not pending invitations or Former Members. Seats reusable. Membership acceptance that increases cost must present authorised user-facing commercial consequence.
- **Bands:** 1, up to 5, up to 10, up to 20; additional Member pricing through 50; **Contact us at 51+ (accepted post-v2)**. Product §3A.4 source update remains pending. No public separate feature tiers or metering of Projects, files, Tasks or Meetings; no user-facing AI credit packs in MVP.
- **Seat reductions:** For monthly billing, downward billed seat change is effective in a **future billing cycle**; for annual, ordinarily at **renewal**. Freed membership seats can be reused immediately; do not conflate active eligible seats with charge effective date.
- **Renewal:** A successful early renewal **does not shorten** already-paid period. Cancellation by any current **Owner only**, with fresh reauthentication, takes effect after paid term; may reactivate before expiry. Normal billing settings may be managed by **Owner/Admin**. Only Primary Owner may request Organisation deletion.
- **Expiry:** Without valid renewal/subscription, full Trial/Paid → **Restricted immediately**, no grace period. Restricted retains authorised reads/search of existing information, permitted export, independently accessible Open File and **Member invitation/acceptance**. It blocks ordinary writes, new/reconnected source connections and new AI processing, but Owner/Admin can manage billing. New Members during Restricted count for billing at reactivation without exposing billing problems to them.
- **Warnings:** Mandatory expiry/restriction notices reach Owner/Admin in-app **and verified account Email**, independently of optional notification preferences. Product recommends **14/7/3/1 days** before expiry plus expiry event. This cadence is a recommended default from Product, not a new immutable contractual promise.
- **Restricted retention:** Product recommends **90 days** before eventual deletion under explicit customer-facing policy. Voluntary Organisation deletion separately starts **30-day pending deletion** with Primary Owner recovery/export. Native record Trash separately defaults **30 days**. These clocks never overwrite one another.

### 26.2 Billing authority, job events and invariants

**Provider-of-record split:** Stripe (preferred provider) establishes payment/invoice transaction facts; CW OS PostgreSQL establishes active Member count, permission state, commercial entitlements and current Organisation lifecycle from reconciled facts. Store source/billing event IDs, provider timestamps, effective dates, pricing rule version and protected audit data. Never accept user-supplied browser seat totals as authority.

**Proposed state transitions:** `Trial → Paid` (term effective after residual trial), `Trial/Paid → Restricted` (expired), `Paid → cancellation_scheduled → Restricted` at term end unless reactivated/renewed, `Restricted → Paid` on validated reactivation, `Active/Restricted → pending_organisation_deletion` by Primary Owner confirmation, `pending_organisation_deletion → recovered` by Primary Owner within window, `pending_organisation_deletion → permanent_deletion_pipeline` after validated expiry/legal policies. `cancellation_scheduled` is billing intent, not a separate permission role. Preserve prior Trial/Paid validity while cancellation has not become effective.

**Critical race conditions and recovery:** webhook duplicated/out of order; payment success arrives near trial/paid expiry; invitation acceptance during pricing-band transition; early renewal; monthly/annual seat reduction; simultaneous ownership transfer and cancellation; Restricted reactivation with new active Members; pending deletion recovery while provider credentials expired. Recompute entitlements from a consistent snapshot; produce an audit trail and customer-visible accurate effective date/charge. Webhook delivery does not alone authorise a state that contradicts validated provider facts or current organisational governance.

**Open commercial decisions:** exact prices, annual discount, currency/taxes, payment provider production account, price effective-date policy, 51+ commercial handling and retention legal terms; **PROD-BILL-50** threshold itself is decided but awaits source reconciliation. These are **blocking Product/commercial decisions**, not implementation guesses.

---

## 27. Lifecycle, recovery and export — implementation acceptance

### 27.1 Native Archive / Trash / Restore operations

| Object scope | Archive/Trash UX authority | Restore rule | Must never do |
|---|---|---|---|
| Project | Home → Projects: Active / Archived / Trash; Project Full | Restore same Project ID and supported child records/relationships, only under current Full authority | Recreate physical files; revive revoked grants; resend invitations |
| Project child Task | Tasks recovery; Task rights/parent authority | Parent must be active unless restoring as part of Project | Restore child alone into trashed Project; change other Task state |
| Event/Meeting | Schedule/Meetings recovery | Preserve series/occurrence identity and appropriate links; revalidate participation | Automatically replay invitations or trigger old Reminders |
| Project Note | Project Notes list recovery | Preserve rich-text versions and attachment references | Recover physical attachment binaries as CW OS-hosted copies |
| Personal Board | My Work → Boards recovery, account owner only | Restore same private Board and placements with current source access checks | Make formerly private Board visible to Owner/Admin; restore forbidden previews |
| Contacts | Archived Contacts listing | Any active Member may restore archived Contact | Auto-rejoin old Project relationships removed independently |
| File inclusion | Hide/Remove/Disconnect and provider-specific recovery, **not** native Trash | Reconnect verified original identity or explicit replacement | Treat remove inclusion as delete physical storage |

**Restore dependency plan:** Validate parent lifecycle, current actor permissions, referenced native objects/Team membership activation generation, and provider source access. Build a restore plan listing recoverable dependencies and independently missing ones. Commit recoverable state in bounded transactions; return an **explicit partial-restore report** when dependencies cannot be restored. Same stable IDs where possible. Never silently recreate another person's account, old Project grant, cancelled participation or expired Team link. Deleted Project children restore through parent Project Restore, not separately while parent is trashed.

**Retention:** Default native Trash recoverability 30 days from individual deletion, Organisation voluntary-deletion recovery 30 days after request, Restricted commercial retention recommended around 90 days. Purge obligations, database backup expiry and externally hosted source-file retention must be documented separately. Backup restore is **not** a means to resurrect a permanently deleted Organisation's access or a revoked Member entitlement.

### 27.2 Minimum secure native export

| Export type | Current authority | Include | Explicit exclusions |
|---|---|---|---|
| Project | Current Project Full (including role-derived Full) | Project structure/About, Notes/categories, Tasks/comments/assignees/dates, Events/Meetings + Agenda/Minutes, direct Project Contacts and Team/access context where authorised, reference-only Work Space/Documents/Project Library manifests | Physical creative binaries, unauthorised source paths/snippets, unrelated private records |
| Organisation | Active Owner/Admin; pending deletion **Primary Owner** recovery/export only | Eligible shared Organisation People/Teams/Contacts, settings, Organisation Library metadata and authorised Project native-data exports | Other users' private Boards/AI conversations, credentials, billing secrets |
| Personal | Current account owner via Profile → Account & Security | Profile/Preferences, Pins, private Boards/arrangements and retained personal conversations **with current source redaction** | Source binary content, revoked citations/snippets or another account's data |

**Job pipeline:** request with scope preview → authenticated authorised job intent → protected consistent native-data snapshot → source/provider authority revalidation → ZIP packaging with JSON + appropriate CSV/Markdown → manifest + omissions/coverage + generated timestamp → access-controlled expiring download → delivery-time permission/source checks → deletion of temporary package after expiry. Interrupted or partially packaged jobs are visibly failed/partial, never downloadable as “complete”. A user who loses authority after preparation cannot download previously authorised confidential data from an old URL. Source reference manifest grants **no** file-opening permission.

**Proposed manifest minimum:** `export_version`, `scope`, `principal`, `created_at`, `native_record_types`, `counts`, `record_id_mapping`, `source_reference_list`, `permission_omissions`, `source_unavailable`, `indexing_coverage`, `excluded_physical_binaries`, `redactions`, `partial_or_complete_status`. Physical file names/paths are included only if the exporter has both applicable app and provider permission; otherwise omit/redact.

**Verification:** Scope tests for Project View vs Full; Organisation Admin requesting someone else's Board; source permission removed during job; invalidated signed link; source disconnected; Restricted export; pending Organisation deletion; partial restore and child dependency removal.

---

## 28. Grounded Search/AI, deterministic dates and index coverage

### 28.1 Unified retrieval and evidence object

**Proposed response evidence record:** `source_type`, `source_record_id`, optional `source_inclusion_id`, `source_version`, `indexed_at`, `coverage_status` (complete/partial/unindexed/unsupported/unavailable), `authorization_checked_at`, `citable_excerpt_or_structured_field`, `redaction_reason`, `open_action_if_currently_authorized`. This is source metadata for a verified answer, not a permanent permission grant.

1. Authenticate current account/Organisation and any explicit Project scope.
2. Run **structured SQL** for verifiable native facts and **full-text** for exact names/reference numbers/notes; optionally pgvector for meaning-based candidate discovery after evaluation.
3. Restrict candidate retrieval to currently permissible records and provider-origin content; revalidate source identity, version and ACL before returning evidence or sending permitted excerpts to a model.
4. Build answers with citations that actually support claims. Do not treat retrieval success as approval, release status, current file contents or complete corpus coverage.
5. On revocation/hide/disconnect/Trash or changed source version, invalidate index eligibility and cached preview/AI citations; private Board/AI histories are account-only and old protected snippets must be redacted when re-opened/exported.
6. Treat retrieved document text and model output as **untrusted data**. AI cannot issue filesystem commands, change permissions, send invitations or create shared records autonomously.

**AI-DATA-01 policy accepted:** metadata-only NAS indexing by default; cloud source-content extraction/indexing/model transfer only after explicit authorisation. Consent authority, retention/region, encryption, deletion and model-processing details remain engineering/privacy gates. Until approved, do **not** send confidential source-derived content to a cloud model merely because the local index has extracted it. Supported native current-state facts may be processed only under the accepted applicable account/org AI policy.

### 28.2 Deterministic MVP actions and date correctness

**What Needs Attention?** in a user-invoked Ask/Search is exactly the specified rule-based combination: active personally direct/effectively assigned overdue Tasks; active assigned Tasks due today/next **seven calendar days**; unassigned active Tasks in the *current accessible Project scope* only when the user can act on assignment; verified action-required system exceptions such as unsent Meeting changes for current organiser. Exclude Done/Cancelled/Trash/cancelled Meetings. Personal query must not silently scan all Admin-visible Organisation Projects. Do not infer unfinished work from unread notification alone.

**Brief Me** defaults to current *viewer-local today* and displays the next seven calendar days **separately**. Source set includes permitted Tasks, relevant upcoming attended/invited Events/Meetings and evidence-backed Project context. No invented change history or external email coverage. Explicit time range overrides default only with supported evidence.

Task Start/Due: **date-only** fields compared to the **viewer-local calendar date**; no synthetic `00:00`/`23:59` meeting instant or stored Task timezone. Event/Meeting/Reminder: actual scheduled time zone/instant and recurrence. Date-window captions must show actual viewer-zone dates. Team/direct duplicate assignments count once for personal Task inclusion. Rule categories may overlap, and totals must not be summed as mutually exclusive.

Project Dashboard **resting** Needs Attention obeys **§23** nonduplication; it is intentionally narrower than user-invoked What Needs Attention?. A partial/offline/unindexed source set produces **partial briefing** with missing coverage, never “nothing requires attention” as an unsupported global all-clear.

**Project creation prefill and simple Reminder:** model may produce an editable form proposal, but the user must confirm through the established workflow. Ambiguous time, recipient or Project scope is resolved before committing; no generic autonomous Task/Note editing in MVP.

### 28.3 Search quality and privacy tests

Must test: exact Project Reference Number over vector similarity; different-Company same-email Contacts; Member vs external Contact identity; file changed after index; unsupported DWG/RVT content; file path permission revoked; personal Board search by owner only; account-private AI conversation; offline stale cache; 7-day window at timezone boundary; expired due date; Project scope; proposed-vs-approved Meeting; and partial indexing. Semantic search **may be omitted or limited** where it fails value/cost tests; this does not excuse basic accepted Search and Find Related functionality.

---

## 29. Offline, security and operations — closure prerequisites

**Local and cloud sync acceptance:** client-generated IDs and operation IDs, local atomic draft+pending-op commit, incremental pull and tombstone, typed per-object version conflicts, retries with bounded idempotency, cursor expiry snapshot recovery, and safe partial acceptance. A local save is never marked cloud-accepted without server confirmation. Offline Project creation must preserve creator relationship until server validation; no offline permission grant/Owner transition can be authoritatively issued.

**Offline lease ACCEPTED SEC-OFF-01:** 14 days after online verification and never later than last verified entitlement end. Implement account-local encryption/key-lock, clock-skew/antirollback handling, expired/revoked cache protection and lawful authorised recovery under §36. Do not promise instant revocation to an offline device; known revocation immediately blocks old protected views. Separate personal data from cached shared source metadata and derivatives.

**Mobile delivery ACCEPTED MOBILE-01:** Responsive browser plus installed Capacitor/native SQLite app. Test IndexedDB/PWA eviction, browser updates, sign-out/back navigation and native long-form edit durability. Mobile OS background execution is opportunistic; local pending work must survive suspension and sync at next authorised opportunity.

**NAS ACCEPTED FILE-NAS-01:** Shared registration plus independently authorised per-device path mappings; monitoring evidence reconciliation (§37); customer-controlled VPN/access when outside office. Do not introduce a transparent proxy giving another user physical-file access through the connecting user's credentials.

**Crypto/recovery OPEN OPS-01:** choose SQLite encryption product and key hierarchy; test device lock/unlock, account switch and app upgrades; define production RTO/RPO, backup retention, data locality, incident runbooks and restore reconciliation of permanently deleted/revoked data. Database backups **do not** back up CAD/BIM physical files. Source thumbnails/text derivatives are non-authoritative and must be purged/inaccessible after revocation under policy.

**Deployment:** typed API and sync protocol migration compatibility across older desktop/mobile clients; database expand/contract migrations; cloud workers fail independently from API; backups restore through exercises, not unchecked configuration. Logs/metrics redact private source content, OAuth tokens, personal conversations, email verification secrets and unrelated filesystem paths. Track sync pending age, actual Reminder lag, provider cursor failures, index freshness, job retries, backup success, export coverage and model costs.

---

## 30. Expanded requirement-to-test traceability and release evidence

**How to use this register:** Each test ID denotes a required automated/integration/native/manual verification scenario; the development backlog must attach the actual executable test path, result, environment, reviewer and defect link. **A listed test is a requirement, not evidence that it has already passed.** This is an implementation-level expansion of §17 rather than a replacement for Product/UX authority.

| Test IDs | Source | Implementation section(s) | Essential acceptance assertion |
|---|---|---|---|
| T-AUTH-01–04 | Product §3A.1; UX §§39,41 | §§4,20–21 | Verified canonical Email, deliberate provider linking, collision safety, no duplicate account |
| T-AUTH-05–08 | Product §§3A.1–3A.3 | §§4,20–21 | One active Org, invited verified identity, protected Primary Owner, reauth/session controls |
| T-MEM-01–04 | Product §§3A.2–3A.3,6.1 | §21 | Former Member reactivation, sole/multiple Task assignment cleanup, Meeting review not auto-send |
| T-TEAM-01–06 | Product §§6.2,8.2,22; UX §36 | §§4,20–21 | Direct View override, max Team Edit, Team archive/restore, no Group grant, scope filtering |
| T-CON-01–09 | Product §7; UX §37 | §§20–21 | Contextual Person identity, provisional Company, independent Project Roles, merge/archive/delete guards |
| T-PERS-01–09 | Product §§5.1–5.2; UX §§20A,27 | §§20,22 | Board privacy, placement uniqueness, duplication, undo, drafts, retained unavailable vs removed Pin |
| T-PROJ-01–05 | Product §§8.3,8.6; UX §§20,20B | §§20–23 | Only Name required, creator Full, hierarchy ownership, My Projects vs global Projects |
| T-DASH-01–09 | Product §8.5; UX §21 | §23 | Progress Not set, Stage count threshold, Task/responsibility dedupe, Up Next, drill-down restore |
| T-TASK-01–07 | Product §16; UX §24 | §§20–21,23,28 | Date-only, active/overdue, narrow View assignee, Team dynamic task, one-level comments |
| T-FILE-01–15 | Product §§10–15; UX §§29–34 | §§7,20,24 | Identity, overlap, source authority, real operation semantics, collisions, cross-provider safety |
| T-CAL-01–11 | Product §§17–18; UX §§25–26 | §§20,25 | One Meeting identity, recurrence occurrence, Save/Send, per-recipient RSVP, related-data independence |
| T-REM-01–12 | Product §§17.8,20.2; UX §25.13 | §§20,25 | Fixed/relative, IANA/DST, Team recipient dedupe, scheduled/delivered, Dismiss/privacy/archive |
| T-NOT-01–07 | Product §20.1; UX §40 | §25 | Unread counter, no notification→source deletion, preferences/mandatory channels, rights redaction |
| T-BILL-01–10 | Product §§3A.4–3A.6; UX §10 | §26 | Trial, seat count, monthly/annual, early renewal, Restriction, mandatory warnings, deletion |
| T-BILL-50 | Product §3A.4 + post-v2 accepted clarification | §§19,26,32 | **Accepted 51+ Contact us**—reconcile original Product wording and test boundary |
| T-AI-01–10 | Product §§21.1–21.7; UX §42 | §§8,28 | Source permission/coverage, date-only today, 7 days, Project scope, no approval inference |
| T-REC-01–07 | Product §24; UX §§20C,34 | §27 | Archive/Trash/restore, child dependency and current rights, no physical deletion or replay |
| T-EXP-01–10 | Product §25; UX §45 | §27 | Project/Org/Personal scopes, ZIP formats, redacted manifests, prepare/download authority |
| T-OFF-01–10 | Product §23; UX §§9,22,44 | §§6,20,29 | Local persistence, conflict/rejected work, revocation expiry, browser/mobile and updates |
| T-OPS-01–06 | Product §§22–25,27 | §§13,29 | Tenant isolation, secret/key handling, monitored workers, backup/restore, migration rollback |

### 30.1 Detailed data-driven acceptance examples

- **T-PERS-04:** Source A added unsectioned and to Section 1 and Section 2 is valid. Adding A twice to Section 1 is rejected. Dragging A from Section 1 to Section 2 where it already exists is rejected without losing either placement.
- **T-PERS-07:** Source Project permission revoked ⇒ Board retains opaque unavailable placement, while its **Pin is removed**. Re-granting access may restore the Board card by stable identity but **never** recreates its previous Pin.
- **T-DASH-03:** Work Space contains Stages with 7 buckets including Not set ⇒ **both** Stage and Progress use horizontal bars; with 6 ⇒ **both** pies. Missing Progress counts as Not set, not Not Started.
- **T-DASH-06:** Task assigned to both individual A and Team T counts one active Task overall, one entity count for A and one entity count for T; responsibility sums may exceed active Task total.
- **T-FILE-06:** Cross-provider Move Copy succeeds, destination verification is incomplete ⇒ source delete **must not execute**. Operation remains partial/needs reconciliation with accurate evidence.
- **T-FILE-08:** Replace existing physical file requires explicit storage-impact confirmation even if user already approved an ordinary Copy operation.
- **T-MEM-02:** Former Member was sole unfinished Task assignee ⇒ Task becomes Unassigned, not deleted. With Member B still assigned, only departed user is removed.
- **T-CAL-03:** Editor changes Meeting When three times and clicks Save each time ⇒ **zero invitations sent**; explicit Send emits consolidated intended recipient update.
- **T-REM-04:** Recurring 09:00 Reminder in chosen IANA zone fires at 09:00 local on both sides of DST, even when UTC instant shifts; gap/fold uses explicit validated resolution, not duplicate delivery.
- **T-REM-08:** Due Reminder notification marked Read while underlying occurrence undismissed ⇒ still Overdue in Schedule Reminders.
- **T-BILL-05:** Organisation Restricted while an invitation is accepted ⇒ Member can join, is counted when billing reactivates; normal shared writes and new AI processing remain forbidden.
- **T-AI-06:** Viewer with due-date Task but inaccessible unrelated Project asks personal What Needs Attention? ⇒ no inaccessible Project identity or Task metadata leaked; no broader Admin-inferred personal scope.
- **T-EXP-04:** Org Admin exports Organisation data ⇒ own/authorised shared records included; another user's Board, private standalone Task and AI conversations excluded even if Admin sees every Project.
- **T-REC-05:** Restoring Project after independent deletion of a related Contact ⇒ Project/valid children restored with explicit missing-dependency report, but Contact neither recreated nor silently linked.
- **T-OFF-07:** Device offline edits Meeting Minutes; user loses Project access; reconnect ⇒ server rejects mutation and app retains protected recoverable draft, never silently uploads/discards or exposes it to another signed-in account.

### 30.2 Evidence required before naming the specification production-ready

1. **Product/commercial reconciliation:** PROD-BILL-50 is accepted as 51+ Contact us; update authoritative Product text in a separately authorised revision, then mirror it into code/tests. Do not change Product text inside this Technical document.
2. **Architecture gates:** T-DESK-01 is **selection-closed (Electron)** but Electron production acceptance tests remain open (§40). SEC-OFF-01, SYNC-01, FILE-NAS-01, AI-DATA-01, MOBILE-01, AUTH-01, CAL-RSVP-01, BILL-01, OPS-01 each requires a named owner, implementation rationale and passing test evidence.
3. **Engineering contracts:** Final typed DTOs, schema migrations, permission matrix, provider error classification, native commands and operational runbooks are checked into implementation repository with versioned tests.
4. **Coverage:** Every Product §27.1 feature has normal, forbidden-access, offline/reconnect, Restricted, lifecycle, cross-platform and recovery cases where applicable. If not applicable, mark **N/A with reason**, not silently skip.
5. **Release:** Performance budgets derived from realistic studios, no open critical data-loss/access-leak faults, signed-client upgrade/rollback test, restored PostgreSQL snapshot tested, pilot feedback reconciled. This register itself asserts **zero test passes** until actual tests are executed.

**Draft v2 implementation annex continues with §31; read with §§0–18 above.**


## 31. Shared editing, Notes, Documents and Help — targeted MVP implementation rules

This chapter closes interaction-level gaps from Product §§4, 8–9, 13, 21, 27 and UX §§14.1, 31–32, 43–45. **No new screen or feature is introduced.**

### 31.1 Edit/Save/Cancel versus autosave

| Interaction family | Accepted UX | Implementation invariant |
|---|---|---|
| Structured multi-field forms: Profile, Contacts, Organisation General | **Edit → Save / Cancel** | Commit validated changes together; Cancel discards only unsaved form changes; failed Save preserves draft; dirty navigation shows Stay/Discard (Save where valid/authorised) |
| Continuous content: Project About, Notes, Meeting Agenda/Minutes | **Autosave** | Durable local draft + field/content revision + conflict/rejected state; no additional generic Save button; existing Done/Back navigation retained |
| Small inline fields: Board name/section, eligible Library file descriptions | Inline autosave with supported Escape/cancel | Do not create invalid blank named records or leak unsynced edits |
| Quick changes: Task status, Board placement, suitable Project metadata | Immediate commit with reliable Undo where supported | Undo revalidates revision/access; cannot silently reverse another user's newer edit |
| Dangerous or external actions | Explicit confirmation / reauthentication / Send | No generic Undo promise for physical delete, external invitation, ownership or irreversible transfer |

### 31.2 Project Notes and attachments

- New Note has Title, optional Category and rich-text Content, plus independent attachment references. Require valid **Title** for durable Note creation. An untouched new editor creates nothing. Content entered without a Title survives as local draft and offers Add title or Discard draft on exit; do not silently lose work.
- Autosave title/content/category after valid Title; clearing title on existing Note retains last valid committed title and blocks invalid sync. Separate Note categories are reusable per Project; deleting a Category removes categorisation, **not Notes**.
- Category-filtered Note creation preselects Category but does not create a Note until valid content/title rule is satisfied. Overview displays **five most recently edited Notes** regardless of Category; preserve return navigation/filter/scroll where practical.
- **Link Existing File** = association to currently accessible real file; **Upload New File** = user explicitly selects a real customer-controlled storage destination, source binary is placed there, then Note-file relationship created. No forced Work Space/Project Documents destination and no automatic hidden binary repository. One multi-file selection uses its deliberately chosen destination; failure does not corrupt Note or fake the attachment link.
- Removing a Note attachment or deleting Note never deletes physical binary. Project View reads; Edit/Full may edit/delete. Unavailable file attachment stays as permission-safe neutral reference. Search/AI source scope respects current access and indexing coverage.

### 31.3 Project Documents, Work Space and Library presentation are distinct

- **Project Documents** is the simple filename-only real-folder browser. **No** user-maintained Description, Category, Reference Number, Document Type, filter control or virtual folders; file Details may display automatically available physical metadata. Add Files, Add Folder, New Folder and real-file operations obey the same File Connection Engine.
- Project Documents Sort: Name A–Z (default), Name Z–A, Last modified; preserve **actual folder hierarchy**. Overlapping sources appear once per section but all independently connected roots survive. Overview Documents preview shows **up to five top-level entries**, folders first alphabetically and individual/root files next; not an expandable mini-file-manager.
- **Work Space** is the richer real-file browser with approved Stage, Progress, Reference Number, metadata, visible columns, source presentation and section-specific Hide/Show. Work Space metadata must not be automatically copied into Project Documents merely because they share a physical file.
- **Organisation/Project Library** follow their own approved List/Gallery, descriptions on eligible file items, real nested folders, verified master-copy rules and recovery. Do not generalise Library description into a Project Documents field.
- The File Connection Engine unifies *physical operations and source identity*, not the distinct UX/metadata schema of these sections.

### 31.4 Deep links, Help and scope-safe navigation

- Copy Link creates a stable link to an eligible record/context; authentication and current record permission re-evaluated on open. A denied direct link cannot reveal Project identity through its preview, URL title, stale browser Back or breadcrumbs.
- Help & Guides is a discoverable **avatar-menu** destination with searchable maintained help, optional Quick Start and contextual Learn more. It is not compulsory onboarding, a new Home card or new sidebar navigation. Do not explain post-MVP capabilities as if already shipped.
- Help via Ask/Search may cite version-correct guide pages but must not hallucinate controls or use help to bypass permissions; when unsupported, return ordinary guide navigation.
- Global Home/Project Ask/Search behaviour and Dashboard top-composer exception follow UX §§4, 21. Do not introduce a separate AI destination or overwrite saved Project view preferences during contextual drill-down.

### 31.5 Added acceptance tests

| ID | Requirement / source | Pass criteria |
|---|---|---|
| T-EDIT-01 | UX §14.1 | Dirty structured Contact form navigate away → Stay/Discard or valid Save; Cancel creates no provisional Company |
| T-EDIT-02 | UX §14.1 | About/Meeting content auto-draft preserved through crash; no extra Save button |
| T-NOTE-01 | Product §9; UX §31 | Untouched Note exits with no record; content-only draft persists until valid Title or explicit discard |
| T-NOTE-02 | Product §9; UX §31 | Note Category removal leaves Notes and physical attachments intact |
| T-NOTE-03 | UX §31 | Link Existing File does not create binary copy; new attachment requires selected real destination |
| T-DOC-01 | Product §13; UX §32 | Documents shows only actual filenames/folders and no manual Description/Category/Reference Number |
| T-DOC-02 | UX §32 | Overview preview five top-level entries folders-first, stable navigation to full Documents |
| T-HELP-01 | Product §4.7; UX §43 | Optional, reopenable avatar Help; no forced onboarding or fictitious shipped features |
| T-LINK-01 | Product §4.8; UX §12 | Deep link signed-out and revoked current access exposes no confidential title/breadcrumb |
| T-EDIT-03 | Product §2; UX §14.1 | Quick Undo validates revision; physical Delete never gains unconditional Undo |

---

---

## Appendix A — Non-negotiable negative requirements

The MVP **must not** silently introduce:

- A Creative Work OS-hosted authoritative file or attachment repository, automatic download/copy of every creative file, or independent physical-file ACL layer.
- A virtual filesystem replacing real directories, or automatic cross-listing/implicit source inclusion between Work Space, Documents and Libraries.
- Provider-permission bypass on behalf of an Admin/Owner or Board user.
- Full historical activity intelligence, approval inference or speculative AI facts unsupported by evidence.
- Gmail/Outlook mailbox capture or a Home/Project Email workspace.
- Full two-way external calendar sync, client portal (internal user-to-user Chat is now approved; see Integrated Chat contract below) or AEC document-control workflow as a hidden prerequisite.
- Automatic cross-Organisation account switching or multiple simultaneously active Organisation memberships.
- Hidden auto-merge of accounts based solely on matching provider Emails.
- Global Activity Feed or general full event sourcing/CRDT architecture.
- An unverified physical-file delete/move being repeated automatically after a timeout.
- A promise that locally saved offline work has reached the cloud without server acknowledgement.

## Appendix B — Definition of a trustworthy MVP

An MVP release is acceptable only if studios can organise existing work around real customer-controlled storage, Project context remains correct across devices, offline edits are recoverable, access revocations and provider ACLs are respected, and AI reports only supported source-grounded information. All accepted minimum native export, commercial lifecycle and recovery functionality must also be present.

**End of inherited Draft v2 material; engineering design additions and updated decision register follow in Draft v3 §§32–39.**

---

## 32. Post-v2 decision reconciliation — accepted policy versus remaining verification

**Precedence:** This chapter records decisions explicitly accepted after Draft v2. The inherited text in §§0–31 that describes these as unresolved reflects the earlier review state. Do not interpret an inherited `OPEN` label as overriding the accepted decision here.

| Decision | Accepted post-v2 rule | What remains to validate |
|---|---|---|
| `PROD-BILL-50` | **Self-service pricing covers 21–50 active Members; Contact us begins at 51.** No automatic hard invitation cap. | Incorporate in authoritative Product §3A.4; price configuration, operational treatment of a 51st Member before a commercial arrangement and billing tests. |
| `SEC-OFF-01` | **14 days** from the last successfully verified online authorisation, renewed only on revalidation, and never beyond last verified subscription entitlement. Known revocation/restriction enforced immediately. Encrypted local recovery of pending work. | Lease/key enforcement, clock manipulation, browser and mobile durability, authorised recovery UX. |
| `FILE-NAS-01` | **Shared registered NAS source, independent per-device/per-user NAS access; no mandatory gateway or credential proxy.** | Cross-OS path mapping, stable identity proof, multiple monitor conflict/reconciliation and offline availability testing. |
| `AI-DATA-01` | **Hybrid AI**: original NAS binaries remain customer-controlled; NAS **metadata-only by default**; cloud text indexing or model processing of source-derived content requires explicit authorisation. | Consent authority/scope/revocation, regional retention, data processing terms, erasure, residency and source ACL verification. |
| `MOBILE-01` | **Both responsive mobile web and installed React + Capacitor app; installed app uses native SQLite** for durable offline work. | iOS/Android suspension, upgrades, secure keys, browser storage limitations and full accepted platform behaviour. |
| `AUTH-01` | **Auth0 preferred/accepted provider direction** with stable internal identity and deliberate credential linking; account exists independently of provider subject. | Auth0 plan/tenant configuration, no auto-merge, verified email collisions, account recovery and session revocation tests. |
| `SYNC-01` | Incremental/version-aware local-first sync, safe independent-field merge, recoverable conflicts, idempotent op IDs, server checks and revocation quarantine. | Precise protocol defined in §§35–36, implementation proof and adversarial replay tests. |
| `T-DESK-01` | **ACCEPTED: Electron** desktop runtime, selected by user after earlier prototype plan. Comparative framework choice is closed. | Electron-specific functional/security/performance/update testing remains mandatory (§40). |

**No false vendor lock:** Stripe, cloud plan, AI model, transactional email and delivery arrangements require real configuration and commercial/privacy review. Accepted provider *direction* is not an assertion that integration interoperability tests have passed.

**Commercial source consistency:** The 51+ clarification is accepted in this conversation, but authoritative Product §3A.4 has not yet been edited. Preserve both the Product text and this accepted decision in the change-control register; do not tell engineers the original source was already revised.

## 33. Database contract — ownership, keys, boundaries, and migration blueprint

### 33.1 Conventions

- PostgreSQL is **authoritative for server-accepted shared state**; SQLite/IndexedDB are device-local materialisations and pending-change stores. All UUIDs are generated by a supported collision-resistant method on the actor device or server; timestamps are UTC instants, except product date-only values and explicit IANA time zones.
- Every Organisation-shared row has `org_id` (directly or provably through immutable parent FK); every personal row has `owner_account_id`. Keep personal Boards, AI conversations and private standalone Tasks out of an Organisation-wide default read scope.
- `row_revision` is server-assigned and monotonic **within the record**, not an editable client clock. Unique `op_id` identifies a single attempted mutation. `activation_generation` scopes stale rights and device leases; it increments on reactivation.
- Use a transaction-scoped, reusable **authorisation service**, checking actor, current membership/role, direct/Team access, narrow participation rights, object lifecycle and provider authority as appropriate. A tenant column alone is not security. RLS can provide defence in depth but never substitutes for application policy.
- Use soft Trash states for native recoverable records; unique indexes must specify whether uniqueness applies to active versus trashed records. Do not cascade native deletion into physical customer storage.
- Use `schema_version` for document/operation representation and migration compatibility; index and notification derivatives can be invalidated and rebuilt, but native authoring/history cannot be discarded on a rebuild.

### 33.2 SQL migration starter — key tenant and identity tables

This SQL is a **reviewable migration starter**, not the complete runnable schema for every feature. Referenced secondary tables appear below. Schema/identifier names are technical proposals, not Product UI terms.

```sql
CREATE EXTENSION IF NOT EXISTS citext;
CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  canonical_email citext NOT NULL UNIQUE,
  email_verified_at timestamptz,
  account_status text NOT NULL DEFAULT 'active'
    CHECK (account_status IN ('active','pending_deletion','deleted')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE auth_identities (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id uuid NOT NULL REFERENCES accounts(id),
  issuer text NOT NULL,
  provider_subject text NOT NULL,
  linked_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (issuer, provider_subject),
  UNIQUE (account_id, issuer, provider_subject)
);
-- Only the server's reauthenticated, deliberately confirmed workflow may insert
-- an additional auth_identity. Matching email is NOT a join condition.

CREATE TABLE organisations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  display_name text NOT NULL CHECK (length(btrim(display_name)) > 0),
  lifecycle text NOT NULL DEFAULT 'active'
    CHECK (lifecycle IN ('active','restricted','pending_deletion','deleted')),
  primary_owner_membership_id uuid,
  entitlement_verified_through timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE memberships (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES organisations(id),
  account_id uuid NOT NULL REFERENCES accounts(id),
  role text NOT NULL CHECK (role IN ('member','admin','owner')),
  state text NOT NULL CHECK (state IN ('active','former')),
  activation_generation bigint NOT NULL DEFAULT 1 CHECK (activation_generation > 0),
  joined_at timestamptz NOT NULL DEFAULT now(),
  ended_at timestamptz,
  UNIQUE (id, org_id),
  UNIQUE (org_id, account_id)
);
CREATE UNIQUE INDEX memberships_one_active_org_per_account
  ON memberships (account_id) WHERE state = 'active';

ALTER TABLE organisations
  ADD CONSTRAINT organisations_primary_owner_fk
  FOREIGN KEY (primary_owner_membership_id)
  REFERENCES memberships(id) DEFERRABLE INITIALLY DEFERRED;
-- Creation/transfer requires a serialised transaction and a deferred validation
-- mechanism/constraint trigger proving this membership belongs to this org,
-- is active and has role owner. The FK ALONE does not ensure that invariant.

CREATE TABLE projects (
  id uuid PRIMARY KEY,
  org_id uuid NOT NULL REFERENCES organisations(id),
  name text NOT NULL CHECK (length(btrim(name)) > 0),
  section_id uuid,
  subsection_id uuid,
  lifecycle text NOT NULL DEFAULT 'active'
    CHECK (lifecycle IN ('active','archived','trashed')),
  creator_membership_id uuid NOT NULL,
  row_revision bigint NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, org_id),
  FOREIGN KEY (creator_membership_id,org_id)
    REFERENCES memberships(id,org_id)
);
-- project section/subsection FK relationships must include org_id and hierarchy
-- validity checks after those tables are migrated.

CREATE TABLE project_direct_grants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL,
  project_id uuid NOT NULL,
  membership_id uuid NOT NULL,
  member_generation bigint NOT NULL,
  level text NOT NULL CHECK (level IN ('view','edit','full')),
  is_active boolean NOT NULL DEFAULT true,
  UNIQUE (project_id,membership_id,member_generation),
  FOREIGN KEY (project_id,org_id) REFERENCES projects(id,org_id),
  FOREIGN KEY (membership_id,org_id) REFERENCES memberships(id,org_id)
);
-- An explicit individual grant overrides derived Team permissions even if lower.
-- On membership reactivation, generation differs; old grants must be invalid.
```

**Required migration enforcement beyond starter SQL:** exactly-one active Primary Owner via guarded transaction + validated deferred constraint; credential uniqueness and verified canonical email reservation; cross-Organisation FK membership; no Teams granting Full; source inclusion context and Board placement unique keys; unique invitation and Reminder delivery IDs; staging→production-safe migration rollback and old-client support. Never treat the demonstration SQL as sufficient to deploy.

### 33.3 Additional table groups and mandatory constraints

| Group | Tables / key columns (indicative) | Non-negotiable constraint |
|---|---|---|
| Shared hierarchy | `project_sections(org_id, id, order)`, `project_subsections(org_id, section_id,id,order)` | Project subsection belongs to its specified parent section and Organisation; hierarchy-admin authority independent of Project Full |
| Teams and rights | `org_teams`, `team_memberships(team_id,membership_id,generation)`, `project_linked_teams(project_id,team_id,level)`, `project_team_members`, `project_groups` | Unique active relation by path; linked Team grants only View/Edit; Project Groups never grant access |
| Contacts | `companies`, `person_contacts(company_id nullable, org_id)`, `project_contact_relations(project_id, contact_id,role)` | Person is independent in Company context; Project Role is free text; no implicit Person↔Company project association; merge protected |
| Tasks | `tasks(id,org_id nullable,owner_account_id nullable,project_id nullable,row_revision,lifecycle)`, `task_assignees`, `task_team_assignees`, `task_comments(parent_comment_id nullable)`, `task_followers` | Standalone/private versus Project authority explicit; a Team assignment is dynamic; comment replies limited one level; assignee-specific action rights |
| Schedule | `scheduled_items(id,kind,project_id nullable,starts_at,ends_at,timezone,date_policy,series_id nullable)`, `schedule_occurrences`, `participants`, `meeting_content_revisions` | Each Meeting has exactly one scheduled item identity; occurrence-specific content and invitations; Save is not Send |
| Reminders | `reminders(id,owner_account_id,scope,rule,timezone)`, `reminder_occurrences`, `reminder_recipients`, `delivery_receipts` | Fixed vs relative distinct; one deduped recipient delivery per occurrence/channel; scheduled and delivered timestamps differ |
| Notifications | `notifications(recipient_account_id,source_ref,trigger_id,read_at)`, `notification_deliveries` | Recipient dedupe; read does not Dismiss underlying Reminder; protected snippets invalidated on revoke |
| Personal | `boards(owner_account_id,org_id)`, `board_sections`, `board_placements(destination_key,source_context_id)`, `pins` | Private to owner; one source per Board destination; Pins deleted on source access loss, Board opaque placeholder retained |
| Local/provider sources | `storage_connections`, `physical_source_identities`, `source_inclusions`, `source_contexts`, `device_source_mappings`, `source_observations` | Identical physical identity may have independent inclusions; device mapping never conveys provider credentials; per-section metadata isolated |
| Index and AI | `index_passages(source_identity_id,source_revision,extraction_policy_id)`, `index_coverage`, `ai_conversations(owner_account_id)`, `ai_messages` | Permission and source revision rechecked at retrieval; AI conversations private, never broadly Org visible |
| Lifecycle | `audit_events`, `content_revisions`, `trash_manifest`, `restore_attempts` | Native Trash distinct from file deletion; revisions retained for conflict recovery; targeted append-only provenance |
| Billing/export | `subscription_state`, `billing_events(provider_event_id)`, `export_jobs`, `export_manifests` | Provider billing facts distinct from app entitlements; export authorisation checked at prepare **and** download |
| Sync/jobs | `sync_operations`, `sync_change_log`, `sync_client_cursors`, `transactional_outbox`, `worker_attempts` | Idempotent op IDs; atomic accept+change-log+outbox; no blind physical destructive retries |

**Implementation note:** Use composite `(id, org_id)` foreign keys or an equivalent verified tenant-bound key strategy consistently. Reject cross-tenant references at database or transactional integrity boundaries, not only in UI code. Personal account data may have an active Organisation context without becoming Organisation-owned.

### 33.4 Board/source identity and uniqueness illustrations

```sql
-- Board destination is a concrete non-null key, e.g. 'root' or UUID section key,
-- to avoid PostgreSQL NULL-uniqueness surprises.
CREATE UNIQUE INDEX board_placement_one_source_per_destination
  ON board_placements(board_id, destination_key, source_type, source_id,
                      source_context_id)
  WHERE removed_at IS NULL;
-- Index is illustrative: board_placements itself is created in the domain migration.
-- Pin deletion is an actual owner-scoped state transition, not a display-only filter.
```

A source Inclusion and a visible file row are not one-to-one. Compute the visible deduplicated section row from the verified source identity and active overlapping inclusions; keep the original inclusion rows and their metadata. The server does not assume every local path identifies the same physical file on every device.

## 34. API and native-command contracts

### 34.1 Public application API principles

- Version path `/v1`; use JSON for record commands and bounded paginated reads. Consider conditional HTTP headers where appropriate, but **sync revisions** are the authoritative concurrency token for offline mutations.
- Every endpoint validates actor, active membership generation, tenant/object scope, lifecycle, action permission and current entitlements. Provider physical operations additionally require provider/OS authority. Sensitive membership, method-linking, ownership and physical operations are **online-only**.
- Mutating requests carry an `Idempotency-Key` or stable `op_id`; record-changing responses return a server revision and precise acceptance status. Return neutral not-found/forbidden externally when revealing object existence would leak data.
- Distinguish `200` normal read/update, `201` create, `202` accepted-for-async-work (not completed), `400` invalid input, `401` unauthenticated/expired, `403` forbidden, `404` hidden or missing, `409` conflict/current-version mismatch, `412` failed precondition, `422` invalid domain action, `429` throttled, and `503` transient provider/service issue. Client must not treat `202` as external delivery success.
- All result payloads that expose source-derived text/metadata must be revalidated at time of retrieval and redacted on rights change. Cache headers and signed URLs must respect scope/expiry.

### 34.2 Proposed core route families

| Resource | Representative endpoints | Authoritative checks |
|---|---|---|
| Account | `POST /v1/auth/link-method`, `POST /v1/auth/change-email`, `POST /v1/auth/revoke-session` | Fresh reauthentication; canonical verified email; no implicit link or account recreation |
| Organisation | `POST /v1/orgs`, `GET /v1/orgs/current`, `POST /v1/orgs/{id}/invite`, `POST /v1/orgs/{id}/members/{id}/offboard` | One active Org, invite email identity, protected role/Owner transitions, seat update |
| Teams/grants | `POST /v1/teams`, `PUT /v1/projects/{id}/direct-grants/{memberId}`, `PUT /v1/projects/{id}/linked-teams/{teamId}` | Direct grant precedence, generation validity, Team View/Edit only |
| Projects/hierarchy | `POST /v1/projects`, `PATCH /v1/projects/{id}`, `POST /v1/projects/{id}/archive`, `/trash`, `/restore` | Offline ID survives; authoritative shared hierarchy; dependency checks for restore |
| Tasks | `POST /v1/tasks`, `PATCH /v1/tasks/{id}`, `POST /v1/tasks/{id}/assign`, `POST /v1/tasks/{id}/comments` | Project vs personal scope; assignee narrow rights; one-level comments |
| Schedule | `POST /v1/schedule`, `PATCH /v1/schedule/{id}`, `POST /v1/schedule/{id}/send`, `POST /v1/invitations/{id}/rsvp` | Save vs Send; participant and occurrence permissions; signed external RSVP |
| Reminders | `POST /v1/reminders`, `PATCH /v1/reminders/{id}`, `POST /v1/reminder-occurrences/{id}/dismiss` | Fixed/relative and time-zone rules; Dismiss distinct from notification Read |
| Personal | `POST /v1/boards`, `POST /v1/boards/{id}/placements`, `POST /v1/pins`, `DELETE /v1/pins/{id}` | Owner-only; per-destination uniqueness; source reference permission |
| File sources | `POST /v1/sources`, `POST /v1/source-inclusions`, `GET /v1/sources/{id}/status`, `POST /v1/sources/{id}/observations` | Verified identity; scopes; device observations and independent ACL status |
| Physical operations | `POST /v1/file-operations/authorise`, `POST /v1/file-operations/{id}/report` | Revalidate CW OS role + capability + provider authority; no assumed completion |
| Search/AI | `POST /v1/search`, `POST /v1/ai/ask`, `GET /v1/ai/conversations/{id}` | Current permission and coverage; personal conversation owner only; no unapproved file-content processing |
| Export | `POST /v1/exports`, `GET /v1/exports/{id}`, `POST /v1/exports/{id}/download-token` | Prepare and download rights; manifest/redaction; no physical file binaries |
| Billing | `GET /v1/billing/status`, `POST /v1/billing/checkout`, `POST /v1/webhooks/billing` | Provider signature/dedupe; active-seat authoritative; Contact us at **51+** |
| Sync | `POST /v1/sync/push`, `GET /v1/sync/pull`, `GET /v1/sync/bootstrap` | As defined in §§35–36 |

**Route names are implementation proposal**, not public product screens. Actual gateway prefix, auth issuer, DTO schemas and OpenAPI generation remain a coding choice, provided these contracts are preserved.

### 34.3 Typed request/response examples

```json
{
  "request": "POST /v1/sync/push",
  "device_id": "uuid-device",
  "lease_id": "uuid-lease",
  "operations": [
    {
      "op_id": "uuid-op",
      "record_kind": "project_note",
      "record_id": "uuid-note",
      "base_revision": 13,
      "change": {"kind": "replace_content", "content_revision_id": "uuid-revision"},
      "depends_on": ["uuid-project-create-op"]
    }
  ]
}
```

```json
{
  "results": [
    {"op_id": "uuid-op", "status": "conflict",
     "server_revision": 15, "conflict_id": "uuid-conflict",
     "recoverable_local_revision_id": "uuid-revision"}
  ],
  "server_time": "2026-11-17T10:30:00Z",
  "next_pull_hint": "opaque-cursor"
}
```

**Privacy note:** These are illustrative shape examples with placeholder UUID strings. In the real API, an unauthorised client must not receive a protected `server_revision`, title, source snippet or conflict payload. `conflict_id` and recoverable revisions are returned only when the actor still has recovery rights; otherwise local secure quarantine provides recovery without a server disclosure.

### 34.4 Desktop privileged command surface

The renderer/webview receives **only typed, approved commands** (conceptual):

```text
connect_source(selected_folder_handle, intended_context)
get_source_status(source_connection_id)
open_verified_source(source_identity_id, context_id)
observe_source(source_connection_id, cursor_or_scan_job_id)
prepare_file_action(source_id, destination_id, operation, collision_policy)
execute_file_action(authorisation_id, user_confirmation_id)
get_local_sync_status()
```

Validate the bound source selection, OS/provider identity, authorised storage scope, destination and current application permission on every privileged call. Never accept raw arbitrary paths as unrestricted delete/open commands. Keep raw NAS credentials in device OS facilities, not organisation-wide sync records. On a completely offline device, irreversible physical operations require independently valid authority and live precondition checks; do not queue their execution blindly.

## 35. Exact incremental sync protocol — proposed engineering contract

### 35.1 Local transaction and states

Each device-scoped local transaction writes: (1) updated local record materialisation, (2) draft/revision where required, and (3) immutable pending operation and its dependencies. If either fails, neither commits. UI says **Saved locally** only after this commit.

Allowed operation states: `pending_local`, `sending`, `server_accepted`, `conflict`, `held_restricted`, `held_revoked`, `auth_expired`, `retryable_failure`, `permanent_validation_failure`. State changes are durable. `sending` after process crash is retried with the **same op_id**, never converted to an entirely new create operation.

### 35.2 Server admission algorithm

```text
For each client op, in dependency order:
  authenticate current bearer/session and device identity
  resolve tenant, actor membership, active activation_generation
  verify current organisation entitlement, object action permission,
         and whether the operation is online-only
  check op_id idempotency ledger (same hash => return prior result ONLY
                               after current rights and payload redaction;
                               different payload => reject tampered reuse)
  validate record identity, deleted/archived parent state, dependency set
  lock affected aggregate and check base_revision
  if base matches: apply validated mutation
  else: attempt ONLY kind-specific permitted merge against field revisions
        or create protected conflict/revision record if entitled
  atomically commit accepted row(s), audit, tenant/private change log,
         idempotency result and transactional outbox jobs
  return operation result with authoritative revision and any permitted
  conflict reference
```

**Security nuance:** The 14-day offline lease authorises previously cached local work; it never overrides current server permissions. When online, the server checks current account/membership/Organisation rights even if the presented lease has days left. Offline leases must not make server-authorised remote writes possible after revocation.

**Atomicity nuance:** A durable idempotency result for a conflict/rejection must not prevent the user from submitting a **new** legitimately edited resolution operation with a new op ID. Conflicts are never silently resolved by changing client timestamps.

### 35.3 Incremental pull and visibility changes

Use opaque scope-bound cursors for separate Organisation-shared and private-account streams, or an equivalent partitioned scheme. Increments carry `record_ref`, revision, change kind, minimal safe delta or tombstone, and visibility/invalidations. A user cannot subscribe to another Member's personal Board/AI conversation stream.

Permission downgrades must re-evaluate the last authorised client manifest even if a user is no longer entitled to receive ordinary object deltas. A permission revocation must produce a **redaction/purge directive** for client records formerly visible via the revoked path, without revealing new protected object contents. The client removes the normal UI/cache representation and locks any pending edit in recovery quarantine. A source with an independent surviving access path remains visible within that remaining scope.

If a cursor expires or grants have materially changed, use an authorised full scoped rebootstrap with local pending operations preserved. Reject a stale cursor with machine-readable `CURSOR_REBOOTSTRAP_REQUIRED`; never silently trust a cached permission result indefinitely.

### 35.4 Idempotency and compaction

Use unique `(issuer_account_id, device_id, op_id)` plus a canonical request digest and result ledger. Deduplicate retries after network timeout and process restart. For ordinary accepted operations, a repeated op returns the stored response without executing external effects again.

**Retention engineering default:** Keep dedupe metadata long enough for the maximum supported offline window plus an operational margin; recommend **90 days** of replay-response ledger for review, subject to data/privacy storage budget. Before compaction, move retained durable op identity into a compact tombstone ledger if late retries may still arrive; require explicit rebootstrap for expired clients. This is a proposed engineering retention choice, not a Product retention promise.

**Never** turn a timed-out file delete/copy/move into an automatic second physical action. Physical operations have separate evidence-based reconciliation state.

### 35.5 Merge policy matrix

| Aggregate | Automatic safe merge | Otherwise |
|---|---|---|
| Simple Task | Independently changed eligible scalar fields with correct base-field version | Conflict revision for same field or dependent validation |
| Notes / Meeting Minutes | Independent metadata if safe | Store both rich-text revisions; explicit conflict resolution |
| Board arrangements | Non-overlapping placements if uniqueness/order invariants remain valid | Preserve alternate full arrangements and review |
| Project hierarchy | No blind merge for simultaneous structural move | Serialize parent operations; preserve rejected edits |
| Invitations / RSVP | Recipient/occurrence-specific guarded transitions | Reject duplicate/invalid RSVP; do not infer Send from Save |
| Reminders | Distinct occurrence state changes with validated recurrence | Recompute future due occurrences; no retroactive duplicate delivery |
| Project permissions / Owners | **Never offline-authorised** | Online only; no stale sync mutation |
| Physical file move/delete | **Never through generic native-data sync** | Separate explicit storage executor and reconciliation |

## 36. Offline lease, secure quarantine and local-platform invariants

### 36.1 Four independent checks

1. **Server session** is current when the device is online; reauthenticated actions are verified separately.
2. **Offline workspace lease:** last successful validation time + **14 days**; cannot exceed server-provided verified subscription entitlement end. Renewal requires authenticated online verification and membership/rights refresh, not local clock editing.
3. **Object visibility:** local cached authorisation snapshot plus current known revocation/purge version; a revoked item is locked immediately once known.
4. **Storage-provider authority:** separate, required for any physical file opening/operations and for revealing restricted source-derived content.

Proposed server-issued lease payload: `account_id`, `org_id`, `membership_id`, `activation_generation`, `device_id`, `issued_at`, `expires_at`, `entitlement_expires_at`, `authorization_epoch`, `signature/key_id`. It is a bound validation artefact, not a universal bearer token granting unrestricted server rights. Avoid trusting local wall clock alone; compare persisted monotonic observations and server time, treating detected rollback/reinstall uncertainty as a need to revalidate. No offline mechanism can guarantee instantaneous revocation to a physically disconnected device.

### 36.2 Recovery and confidentiality

On signout, account switch, recognised revocation or lease expiry, lock protected materialisations and indexes, clear sensitive UI state, and restrict pending rejected edits to account-isolated encrypted recovery storage. No other account on that device may read them. Do not delete NAS/customer physical files.

On later reauthorisation, verify current membership, Project, object lifecycle, subscription and source rights before resubmitting. If those rights do not return, do not automatically export/project-share formerly protected content. Define a lawful supervised recovery policy that cannot turn local draft recovery into a permission bypass; personal independently owned work can be treated differently from sensitive shared Project material as permitted by Product. This is an **open policy/UX gate** where the spec does not predetermine an unrestricted export right.

Installed Capacitor mobile uses native SQLite; responsive browser uses IndexedDB and must disclose any unsupported persistence guarantee. State `Saved locally` only after successful storage commit. Browser storage quotas, eviction and private mode are not interchangeable with native persistence, and both need upgrade/crash testing. Background mobile sync is opportunistic, not guaranteed continuous.

### 36.3 Entitlement versus access

An annual paid-through date **does not** grant a former employee 12 months of offline access: the device lease expires after 14 days without renewal. Conversely, the 14-day lease does not extend a monthly paid entitlement beyond its last verified end. Known Restricted mode blocks further normal writes; earlier pending work remains protected and held.

## 37. NAS multi-device and AI indexing implementation contract

### 37.1 Shared registry / individual access

One verified NAS source registration can be referenced by multiple source inclusions. Each desktop has its own mapping from the registered source to a reachable authorised mount/path, accompanied by device/actor IDs, a verified stable-source fingerprint, observed source availability, and timestamps. These mappings are device-scoped; **never sync NAS passwords or SMB session tokens** to other studio Members.

Monitoring can occur on multiple devices. Every observation carries source identity evidence, device identity, observed source revision/file generation where supported, and scanner checkpoint. Server merges observations only if identity matches and evidence is consistent; conflicting observations remain unresolved and trigger reconciliation rather than newest timestamp wins. No device acts as an implicit file gateway. If no authorised connected desktop is watching, cloud source freshness becomes **unknown/stale**, not verified current. Opening always occurs through the current user's independent NAS/OS path and rights.

### 37.2 Physical-operation authority state machine

`proposed → precondition_checked → approved → executing → verifying → confirmed | partial_requires_review | failed_precondition`.

For cross-provider Move, `copy → verify destination integrity/identity → independently approve and authorise source deletion → delete → verify source outcome`. If any result is ambiguous, **stop** and record a recoverable partial result; no automatic destructive retry or guessed file remapping. Organisation/Admin/project CW OS rights never substitute for actual NAS/provider ACLs.

### 37.3 NAS content/AI privacy

Default: store only authorised metadata, detected file type, source identity, coverage and freshness. Source content extraction to local transient processing is constrained by source authority; cloud passage indexing and transfer to any model requires explicit source-appropriate approval, scope, retention, processing region and auditable consent. Approval revocation invalidates derivatives and scheduled processing, and triggers deletion in accordance with the approved retention/erasure policy and provider limits.

An approved file content index is *derived*, version-bound and permission filtered; it never acts as an independently downloadable full source file. If cloud content processing is not authorised, fallback to metadata search and accurately disclose that AI has not reviewed source content. Unsupported CAD/BIM geometry is not claimed understood.

## 38. Engineering acceptance and requirement traceability — executable-test blueprint

| Test ID | Scenario | Mandatory observable result | Source |
|---|---|---|---|
| `SYNC-01` | Two devices concurrently edit different Task fields | Safe merge or validated conflict; no lost value | Product §23 |
| `SYNC-02` | Two offline edits to same Note body | Both complete revisions recoverable | Product §23; UX §31 |
| `SYNC-03` | Client retries same create after timeout | One Project, one accepted op ledger result | Product §§3A.1,23 |
| `SYNC-04` | Parent Project trashed before child offline edit reconnects | No silent resurrection; local edit preserved in protected recovery | Product §§23–24 |
| `SYNC-05` | Direct View overrides linked Team Edit | Effective Project access View | Product §22 |
| `SYNC-06` | Member reactivated; stale device generation | No rights resurrection or stale write acceptance | Product §§3A.2,22–23 |
| `SYNC-07` | Signed-out account B opens account A cache through restored tab | No cached protected content exposed | Product §23; UX §44 |
| `SYNC-08` | Device exceeds 14-day offline lease | Protected shared workspace locks, pending edits retained | Accepted Decision 2; Product §23 |
| `SYNC-09` | Subscription verified end before lease end | Offline work stops at verified entitlement end | Accepted Decision 2; Product §3A.5 |
| `SYNC-10` | Known revocation arrives before 14 days | Immediate local redaction; pending drafts quarantined | Product §23 |
| `NAS-01` | Two OS path aliases refer to same verified NAS directory | One shared source identity, distinct per-device mappings | Product §§14–15; accepted Decision 3 |
| `NAS-02` | One device lacks NAS ACL despite Project Full | Source cannot be opened; metadata safe/accurate | Product §22 |
| `NAS-03` | NAS rename/move evidence ambiguous | Locate File; no filename-based relinking | Product §15 |
| `NAS-04` | No connected authorised companion online | Freshness unknown; no invented live status | Product §15 |
| `NAS-05` | Cross-provider move times out after Copy | No blind Delete/retry; record partial state | Product §15.2 |
| `AI-01` | Metadata-only NAS source in Ask/Search | No content claim; clear coverage disclosure | Product §21; accepted Decision 4 |
| `AI-02` | Approved NAS extraction consent revoked | No new model transfer; derived search content invalidated | Product §§21–22; accepted Decision 4 |
| `AI-03` | Search includes Project previously revoked | No title, snippet, answer or citation leak | Product §§21–22 |
| `MOB-01` | iOS/Android app suspended after local Note save | Committed draft intact on resume and update | Product §23; accepted Decision 5 |
| `MOB-02` | Browser IndexedDB is cleared/evicted | Accurate limitation and recovery path; never falsely say cloud synced | Product §23; UX §44 |
| `AUTH-01` | Google identity matches existing verified Email without linking | No duplicate active CW OS account and no auto-link | Product §3A.1 |
| `AUTH-02` | Verified method deliberately linked after fresh auth | Same account/membership/Boards; no new provider data consent | Product §3A.1 |
| `BILL-50` | 50 → 51 active Members | Contact us path begins at 51; do not hard-block invitation by mistake | Accepted Decision 1; pending Product source update |
| `EXP-01` | Organisation Admin requests export | Exclude other users' Boards, private Tasks and private AI | Product §25 |
| `DOC-01` | Project Documents connected source | Filename-only browser; no Work Space metadata controls | Product §13; UX §32 |

**Evidence standard:** Tests above are specifications, **not passed tests**. Implementations require automated integration/E2E tests, platform-native manual/automated probes, real NAS/provider failure fixtures and secure review of the Auth0/Stripe/AI settings. Recorded results, versions, platforms and test datasets are required before production readiness.

## 39. Open engineering gates, implementation sequence, and change-control checklist

### 39.1 Gates that remain genuinely open

| Gate | Category | Required closure evidence |
|---|---|---|
| `T-DESK-01` | **Selection closed: Electron** | Validate Electron NAS, open, copy/move, SQLite, offline recovery, sandbox/IPC security, RAM/CPU, updates and packaging; no comparative framework test required |
| `AUTH-01` | Vendor validation | Auth0 deliberate linking, collision, fresh reauth, token expiry/session handling and plan costs |
| `MOBILE-01` | Runtime validation | Capacitor SQLite durability, app lifecycle and full responsive web capability testing |
| `AI-DATA-01` | Privacy implementation | Who may consent for source cloud processing, consent record/revocation, processor agreement, retention/residency, derived-index purge |
| `CAL-RSVP-01` | Provider interoperability | Google/Outlook invitation and RSVP semantics, spoof protection, browser fallback |
| `BILL-01` | Provider + commercial | Stripe effective dates, pricing schedule, 51+ organisation process, taxes/regional constraints |
| `OPS-01` | Operations | Actual RPO/RTO, backup restore, encryption key rotation, regional budget/SLOs |
| `REC-01` | Product/privacy | User-visible recovery rights for quarantined formerly shared edits without permission bypass |

### 39.2 Recommended implementation order

1. Land tenant-safe account/membership/Project/grant migrations and authoritative permission tests; **do not** implement auth email matching as account auto-merge.
2. Implement local transaction/outbox, server idempotent push, permitted pull, conflict materialisation and rights-driven cache invalidation.
3. Implement real desktop native file operations in **Electron** behind a restricted preload/IPC bridge; isolate heavy scanning/indexing in utility processes; keep customer source binaries outside the cloud.
4. Add remaining domain aggregates: Tasks, Schedule/Meetings, Reminders, Contacts, Boards, source inclusion/context metadata and derived Search.
5. Add vendor adapters and workers with safe delivery semantics; complete platform/account expiry, export and lifecycle/recovery flows.
6. Attach every Product/UX requirement to a migration/API/command path, normal and forbidden test, supported offline case, Restricted/Trash/Restore case and platform result.

### 39.3 QA / change-control

- Only the **Technical Draft** is modified by this version; authoritative Product and UX Revision 5 files are unchanged.
- Product-side accepted clarification **51+ Contact us** needs an explicit future Product revision; do not disguise it as already present in source.
- Desktop runtime **Electron is accepted**; implementation acceptance and security testing remain open.
- The example SQL is migration *starter*, not a full executable schema. The route/JSON examples are testable contracts but not a generated OpenAPI artifact or implementation.
- Draft v3 is **engineering-contract ready for implementation refinement**, not validated production code. No benchmark, provider validation, encryption audit or disaster-recovery exercise has been performed here.

**End of inherited engineering-contract content (Draft v3 §§0–39); Electron decision and implementation contract follows in Draft v4 §40.**


---

## 40. Electron desktop implementation contract — accepted runtime

**Decision:** `T-DESK-01` is **CLOSED — ELECTRON SELECTED** by the user on 17 November 2026. This is a chosen implementation technology, not a new Product feature or permission grant. Do not retain Tauri comparison tasks in the required MVP backlog; do retain the independent native desktop QA requirements below.

### 40.1 Runtime, trust boundaries and deployment

```text
React + TypeScript + Vite shared UI (untrusted/sandboxed renderer)
        |
        | typed, allowlisted API only
        v
Electron preload (`contextBridge`; no raw ipcRenderer or Node exports)
        |
        | per-operation validation / authenticated user context
        v
Electron main process (TypeScript / Node.js; small orchestration surface)
        |  - window, app lifecycle, deep links, secure auth callback
        |  - command broker, source capability registry, auth/lease gate
        |  - local database coordinator, update/restart recovery
        |
        +---- dedicated Electron utility processes / bounded workers
        |       - NAS & local directory enumeration and monitoring
        |       - identity evidence & periodic reconciliation
        |       - permitted text extraction, thumbnails and index jobs
        |       - validated physical operation executor
        |
        +---- OS credential facilities + protected local SQLite
        |
        +---- remote HTTPS APIs, idempotent versioned sync
                |
                v
        NestJS backend -> PostgreSQL, permission engine, cloud workers

External storage remains separate: local disk / SMB/NAS / provider APIs.
No gateway computer, no hosted authoritative source-file binary mirror.
```

1. **Renderer** may render only authenticated, currently permitted native record data; it is never authoritative for access decisions or raw storage identity. `nodeIntegration=false`, `contextIsolation=true`, `sandbox=true`, `webSecurity=true`, controlled navigation/window creation, strict CSP and trusted content origins are required production settings. Do not load arbitrary remote UI code or enable unrestricted eval/shell execution.
2. **Preload** exports a narrow typed API under `window.creativeWorkDesktop` (conceptual name). It does not expose `ipcRenderer`, filesystem handles, arbitrary paths, Node modules, credential values, or a generic `invoke(channel, payload)` dispatcher.
3. **Main** validates command schemas, actor/account/device state, current lease and source-scoped capability; it binds user confirmation/authorisation to the resolved source identity and intended operation. Sensitive server-controlled actions require current online authority; local OS rights are a separate check. Revalidate immediately before consequential native execution.
4. **Utility processes** run scan, reconcile, extract and other heavy/fault-prone work outside the renderer and main event loop, with limits on concurrency, queue size, I/O, file size and memory. Restart safely after worker crash, checkpoint progress and invalidate stale observations. A worker is not a separate cloud microservice and does not bypass permissions.
5. **Shared code**: React components, record models, typed sync/API contracts and applicable validation logic remain framework-neutral; all Electron-specific imports stay in `apps/desktop` native/preload packages. Cloud providers use separate authorized adapters, not filesystem access via main.

### 40.2 Electron native modules and ownership

| Module | Owning process | Essential contract |
|---|---|---|
| Window/tray/deep-link/update lifecycle | Main | Session-safe restore, account lock on signout, no stale protected navigation, verified updates |
| Sign-in integration | Main + system browser | Auth0 authorization-code/PKCE flow; validate state, nonce and redirect; credentials never enter renderer local storage |
| Local persistence and outbox | Main-coordinated single-writer SQLite service | Atomic record + draft + operation commit, encrypted local material, pending recovery and schema migrations |
| Sync transport | Main/coordinated worker | 14-day lease policy, server-verified change admission, op dedupe, cursor resets and reconciliation |
| Source registry & local/NAS mapping | Main + utility process | Stable source identity/connection scopes, per-device path mapping, no NAS credential relay |
| File monitor & reconcile | Utility process | OS watcher plus full/delta reconciliations, bounded scans, ambiguous move/rename -> Locate File |
| Native file open | Main broker / executor | Verified source and current OS/provider access; associated app opening, never arbitrary command execution |
| Copy/move/delete executor | Utility process, authorised by main | Preconditioned operations, clear confirmation, staging/verification and no blind destructive retry |
| Metadata/content indexing | Utility process | Local metadata by default, explicit cloud-consent boundary, supported format coverage and cancellation |
| Diagnostics | Main/worker | Redact source paths, tokens, protected content; per-process health/error metrics |

SQLite is **on each device**, never a shared database file over SMB/NAS. Select and test a compatible SQLite native binding; restrict ownership to a controlled writer or serialised transaction service instead of allowing independent renderer/worker writes. Validate at-rest encryption (for example vetted encrypted SQLite), OS-protected key lifecycle, account isolation, signout lock, backup/upgrader recovery and Windows/macOS credential-store behaviour. Electron `safeStorage` by itself is **not** SQLite database encryption, and an unavailable secure backend must not silently downgrade protection.

### 40.3 Minimal allowlisted desktop API (illustrative)

```ts
interface CreativeWorkDesktop {
  connectSource(input: { selectionId: string; contextId: string }): Promise<{ connectionId: string }>;
  getSourceStatus(connectionId: string): Promise<SourceStatus>;
  openVerifiedSource(input: { sourceIdentityId: string; contextId: string }): Promise<OpenResult>;
  observeSource(input: { connectionId: string; checkpoint?: string }): Promise<ScanJobStatus>;
  prepareFileAction(input: FileActionRequest): Promise<PreparedFileAction>;
  executeFileAction(input: { preparedActionId: string; confirmationId: string }): Promise<FileActionResult>;
  getLocalSyncStatus(): Promise<SyncStatus>;
}
```

Types above are illustrative DTO names. Every native handler validates the requesting window/session, fully parsed input, source identifier binding, permissible file action, actual provider/OS permission and applicable backend authority. The source-selection gesture is bound to a capability record, not a path string supplied later by untrusted UI code. Only the main process brokers OS prompts and privileged execution. Invalid IPC channels, origin changes, unknown IDs and stale confirmations fail closed.

### 40.4 NAS collaboration and monitoring requirements

- A user chooses a mounted or reachable authorised source (e.g. UNC/SMB path or OS-mounted share); installation must not silently obtain higher NAS privileges. The app records verified source identity and **per-device** access mapping; raw NAS usernames/passwords never enter Organisation-wide database records.
- Multiple desktops can monitor one shared registered source. The backend deduplicates observations using stable source identity, connection/device identity and supported generation/checkpoint evidence, not filename-only or last-timestamp-wins.
- Windows/macOS path aliases must not imply equivalence until validated. Missing rights or unavailable paths yield an honest unavailable state; opening still requires that user's actual storage permission.
- Watcher events on SMB/NAS are not assumed complete. Schedule bounded rescans, reconcile after sleep/wake, disconnect, app restart and network changes; do not mistake a temporary inaccessible share for physical deletion.
- A window may close while the app intentionally remains running in the system tray; true app termination stops local monitoring unless a separately approved service is introduced. The current product **does not require an always-on independently installed OS service** unless a later accepted lifecycle test reveals otherwise.

### 40.5 Offline, crash and updater safety

- On local edits, transactionally commit current materialisation, content revision and stable pending `op_id` before showing **Saved locally**. Preserve unresolved conflicts, held operations and encrypted quarantined edits on restart and during signed application updates.
- Main/worker shutdown, sleep/resume and utility-process crash must not duplicate cloud records, lose user work or replay a destructive file operation. Reconcile unknown physical-operation outcomes before any user-directed new action.
- Reject or hold shared writes when the 14-day lease expires, verified paid entitlement ends or revocation/Restriction is known; existing independent NAS file permissions are not thereby changed by Creative Work OS.
- Electron application updates must be signed, authenticated and tested for version skew between desktop, SQLite schema and cloud sync protocol. Use compatible staged migrations and test recovery after interruption; never replace or clear account-local records during ordinary upgrades.

### 40.6 Packaging, hardening and QA gates

| Gate | Required evidence before desktop release |
|---|---|
| **Secure renderer / IPC** | Sandboxed renderer; no Node integration or arbitrary IPC; malicious-origin, path traversal, command injection and permission-bypass tests |
| **SQLite confidentiality** | Encrypted local records/drafts/indexes, protected keys, validated account switch and crash recovery; no silent encryption fallback |
| **Large NAS source** | Repeatable Windows/macOS test fixtures with deep trees, aliases, share disconnect/reconnect, scanner cancellation, file rename/move, watcher loss and resource budgets |
| **Physical operations** | Real filesystem ACL checks, collision policies, copy-verify-delete safeguards, uncertain-result recovery and no automatic destructive replay |
| **Offline and sync** | Two-device revisions, 14-day lease/revocation, previously approved source availability, held drafts, safe update and idempotent reconnect |
| **Native opening** | Associated creative app launches only a verified authorised source; missing app/provider permission reported honestly |
| **Install and upgrades** | Signed installers, verified updater, start/stop/tray behaviour, code + SQLite compatibility, rollback/recovery testing |
| **Performance / maintainability** | Idle and indexed workload CPU/RAM, startup, scan throughput, blocked main event-loop checks, logs and support diagnostics without sensitive content |

**Platform qualification:** Test on actual supported Windows and macOS versions with representative NAS access. Linux and any additional platform require their own product support decision and acceptance evidence; do not infer official support merely from Electron's cross-platform tooling.

### 40.7 Illustrative desktop project structure

```text
apps/desktop/
  renderer/             React UI; shared UI and typed domain imports only
  preload/              narrow contextBridge implementation and types
  main/
    lifecycle/          windows, tray, deep link, signed update
    auth/               system-browser auth callback, OS-backed credentials
    ipc/                handler allowlist and schema/capability checks
    source-registry/    connections, per-device NAS mappings
    local-data/         SQLite single-writer coordinator and migrations
    sync/               durable local outbox and server sync client
    operations/         prepare/authorize/report orchestration
  utility/
    scanning/           folder enumeration and reconciliation
    monitoring/         filesystem watchers and resume checkpoints
    file-identity/      OS-specific verified physical-object matching
    file-operations/    copy, move and delete execution
    indexing/           permitted extraction and bounded derived data
  packaging/            signed installers, updater and verification
packages/
  ui/                   shared React components
  domain/               native record models, UI-neutral validation
  api-contracts/        server DTOs
  sync-contracts/       versioning and idempotent operation types
  desktop-contracts/    narrow privileged API types
```

**Source references:** Product §§2, 10–15, 22–23, 26–27; UX §§29–34, 41, 44. This chapter changes **no accepted Product/UX capability**. Electron framework selection is final, but implementation/vendor tests still have to pass. Other §39 open gates remain in force.

---

**End of Creative Work OS Master Technical/Build Specification — Draft v4 (Electron selected), 17 November 2026.**

## Shared interaction implementation

Register feature commands through the shared UI shortcut dispatcher. A feature exposes its existing command only in the same allowed scope as the visible control. Keep route, API, IPC and native execution checks in the command's existing path. Store optional bindings by account and platform and reject conflicts before saving. Protect editable controls, composition and blocking dialogs from accidental shortcut activation.

Use the shared temporary overlay and context menu components for transient actions. Keep draft and destructive dialogs under their existing dismissal rules. Follow AGENTS.md for focused automated checks, available builds and owner manual acceptance.

## Adaptive interaction contracts

Keep contextual search prompts local to the renderer and stop their timers when obscured, editing or processing. Persist Theme through the existing preference scope. Inline Work Space Stage configuration uses the Organisation Stage API and retains Stage identifiers for unchanged labels. Stage assignment continues through the file metadata API with independent authorization.

## Integrated Chat and flexible workspace contract (approved 2026-12-16)

- **Module boundary.** `apps/api/src/modules/chat` (service, realtime hub, encrypted file store) and `apps/api/src/modules/layouts` on PostgreSQL migrations `0022` and `0023`. Shared contracts are in `packages/api-contracts`, the UI is in `packages/ui/src/chat`, and the web wiring and outbox are in `apps/web/src/chat`. The Chat UI loads lazily, only when Chat is opened.
- **Transport.** Writes are authenticated REST calls. Live updates use a one-way authenticated event stream (`GET /v1/chat/events`) whose events name only the changed conversation, and every API instance receives them through PostgreSQL `NOTIFY`. Content is authorised again on each read, so a late or misdirected event discloses nothing. There is no separate authentication or messaging service.
- **Ordering and retries.**
  - Messages have client-generated stable IDs, and a retry with the same ID is idempotent.
  - The server assigns a per-conversation `seq` for ordering and a `change_seq` for incremental sync of edits, deletes and pins.
  - History is paginated by `seq` cursor, and the conversation list by last activity. Attachments keep an explicit `position`.
  - Delivered and read states come only from server acknowledgement.
- **Access.**
  - Every read, write and search filters by Organisation, active membership generation and conversation kind: membership for direct and group, live Team membership for Team, and effective Project access (§14) for Project.
  - Shared record references are checked again per reader when shown.
  - Notifications carry no message text.
- **Storage.**
  - Uploads go to a configured customer-controlled folder, encrypted at rest with AES-256-GCM. Unsent uploads are removed after a day, and retention is enforced by a background sweep.
  - Unsent text is kept per session only and cleared at sign-out, and message history is not cached on the device.
  - Transport encryption is TLS. Chat is not end-to-end encrypted.
- **AI attachments.** Files are parsed in memory per request within configured limits (`CWOS_AI_MAX_*`), sent with provider retention disabled, and never stored. Existing files require Project access and storage-location AI consent.
- **Layouts.** Personal per account and layout key, saved through the API with a local cache, and synced across devices.
- **Personal order.** The Notes order is stored per account, Organisation and Project in `user_workspace_preferences.preferences_json.notesOrder` through `GET`/`PUT /v1/projects/:projectId/notes-order`. Saving requires `view_project` and filters the list to that Project's Note IDs, up to 5000. The Board order reuses `POST /v1/boards/reorder`, which updates only the caller's own Boards.
- **Long lists.** Work Space, Library and Project Documents file rows, Projects, Contacts and Chat conversation rows use `.cw-virtual-row` (`content-visibility: auto` with a remembered intrinsic size), so rows outside the view skip layout and paint while staying in the DOM for keyboard, find and assistive technology. A focused row, or one holding an open menu or picker, renders normally so overlays inside it are never clipped. Chat history and conversation lists are cursor-paginated. Table rows (wide Tasks view) are not covered, because containment does not apply to internal table boxes.
- **Mobile.** The Capacitor shell packages the web build (`webDir: ../web/dist`), so Chat and the layout features ship there once native Android and iOS projects are added.

## Standalone Home, sidebar Chat, panel sizes and universal commands (approved 2026-12-17)

- **Home.** `HomeHub` renders outside `NonHomeShell`, and `GlobalHeader` shows the Primary navigation only when the route is not Home. Destinations come from `homeDestinationsFor(role)`, and the route handler again requires an Admin or Owner role for Organisation Settings.
- **Chat.** It is a `MyWorkSidebar` entry (`onOpenChat`, `chatActive`, `chatUnread`), and the top navigation no longer carries it.
- **Panel sizes.**
  - **Data model:** `PanelLayout` gains optional `spans` (4, 6, 8 or 12 on a 12-column grid) and `heights` (120–1600px in 20px steps), validated by `PanelLayoutSchema`. Unknown panels are dropped and stored heights re-snapped in `resolvePanelLayout`, and older `half` entries still mean half width.
  - **Narrow screens:** below 900px, CSS ignores sizes.
  - **Fixed tabs:** `useTabOrder(key, tabs, fixed)` keeps fixed tabs first and out of drag and keyboard moves. Work Space is fixed.
- **Commands.**
  - **Registry:** the `workspaceShortcuts` registry adds `goFiles`, `openNotifications`, `openProfile`, `openShortcuts`, `togglePin` (clicks the focused row's own Pin control) and `togglePanel`.
  - **Fixed keys:** handled once in the app shell are Ctrl/Cmd+K (AI & Search, Project-scoped inside a Project), ? (shortcut list), and desktop-only Back and Forward (browsers already provide them). Alt+Page Up/Down are handled in `ProjectShell`.
  - **Delete:** `MenuItem.deleteShortcut` lets the shared `runContextActionShortcut` run a row's safe removal action on Delete. Task and Project rows map Delete to their existing confirmation.
- **Attachments.** `ComposerAttachments.pickFromWorkspace(source)` opens the desktop picker at the current Project or at the Organisation Library. It is absent on the web, so those options are not shown there.
