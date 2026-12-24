# 05 — Feature recommendations and product strategy · 2026-12-11

This report is analysis only. Nothing in the app or the specifications was changed. It builds on the audit ([01](01-FINDINGS-AND-FIXES.md)), the design review ([04](04-DESIGN-REVIEW.md)), the Product, UX and Technical specifications in `doc/`, and hands-on use of the running app.

**Status labels used throughout:**

| Label | Meaning |
| --- | --- |
| **EXISTS** | Implemented and observed working |
| **SPECIFIED – MISSING** | In the MVP specification but absent or incomplete in the app |
| **SPECIFIED – POST-MVP** | Named in the specification as later work |
| **DEFERRED IN SPEC** | The specification explicitly lists it as not MVP; recommending it means revisiting that decision |
| **NEW** | Not in the specification at all |
| **[Spec Δ]** | Conflicts with a current locked rule and needs your decision |

Effort assumes one engineer who knows the codebase: **S** under 1 week, **M** 1–3 weeks, **L** 1–2 months, **XL** more than a quarter.

---

## 1. Independent assessment of current capability

**What the product genuinely offers today (EXISTS):**

- A **Work Space over real folders**, with Stage, Progress, Reference No., description and detected application on files that stay in customer storage. It also supports physical operations (rename, move, copy, delete) under real permissions. *This is the product's most distinctive asset.*
- **Projects with a shared hierarchy**, Overview (About, Notes, Documents), a Dashboard, a Team with precise access rules, and Contacts with Project Roles.
- **Personal work layer:** Tasks with comments and following, Schedule (Events, Meetings, Reminders), private Boards that reference rather than copy, and Pinned.
- **Organisation and Project Libraries**, with copy-to-Project that creates independent physical copies.
- **Local-first engine:** encrypted desktop SQLite, an outbox, sync, offline leases and conflict handling.
- **Permission-filtered Search and grounded Q&A:** the foundation is right, although coverage is incomplete (AUD-20).

**Honest diagnosis.** The product has built the hard, invisible infrastructure (permissions, local-first, storage truth) better than most competitors would. It has under-built the **moments that make a studio feel the product working for them**:

1. **The issue moment.** Studios constantly send sets of drawings to consultants, clients and authorities. The product knows Stage and Progress per file, but nothing happens when a set "goes out".
2. **The decision moment.** Decisions are made in meetings and emails. Today they disappear into Minutes text.
3. **The memory moment.** "What changed? Where did we use that detail before? What did the client agree?" There is no history layer and no studio-memory layer.
4. **The setup moment.** Every new Project starts from zero: folders, Stages, standard Tasks, meeting cadence. "Starts empty" is right for the first project and wrong for the fortieth.
5. **The site moment.** Architects spend real time on site. There is no capture workflow for photos, notes and observations.

**Competitive position (from research; see Sources).**

- **Practice-management tools** (for example Monograph) centre on time, fees, budgets and invoicing for architecture firms. Creative Work OS should **not** compete there; it should link to them.
- **Project-information platforms** (for example Newforma Konekt) gather emails, files and action items and add BIM issue tracking. They are powerful but heavy and document-control oriented, which is exactly the complexity your spec rejects.
- **AI knowledge-search vendors** (Nomic, Knowledge Architecture's Synthesis) index past project files to recover institutional knowledge. This confirms the demand for studio memory. Their approach is a separate search layer; Creative Work OS can do it **inside the live workspace, with permission-true results**.
- **Reference-board tools** (Milanote, Morpholio Board) are canvas-first and copy content in. Creative Work OS Boards reference live files instead, which is a real but under-marketed difference.

**Gap in the market Creative Work OS can own:** *the calm daily workspace that turns a studio's existing folders, meetings and decisions into a living project record, without moving files and without document-control bureaucracy.*

---

## 2. Important gaps in the current feature set

### 2a. Specified but missing or incomplete (fix before adding anything new)

| Gap | Status | Evidence |
| --- | --- | --- |
| Search does not find Projects, Meetings, Members, Task Comments | SPECIFIED – MISSING | AUD-20, Product §21.1 |
| Meeting logistics editing and sending invitations from the Meeting workspace | SPECIFIED – MISSING (in the UI) | Design review §2.6, Product §§17.4, 18 |
| Dashboard Task drill-downs ignore filters; chart state not persisted | SPECIFIED – MISSING | AUD-21/22 |
| History / provenance visible to users | SPECIFIED (Product §24.2); not observed in the UI | — |
| Catch Me Up / What Changed? | SPECIFIED – POST-MVP | Product §21.3 |
| Prepare Me for This Meeting | SPECIFIED – POST-MVP | Product §21.3 |

### 2b. Genuine gaps the specification doesn't cover

- **No concept of an issue or share event** for a set of files (the spec defers drawing registers and Issue Status).
- **No first-class decisions.**
- **No templates** for repeated project setup (spec: deferred, "optional studio templates … later").
- **No site or field capture.**
- **No way to track what external consultants owe** (Tasks assign only to Members and Teams).
- **No cross-Project studio overview** for the Owner or lead, apart from opening each Project.
- **No file-version awareness** ("which is the latest plan?").
- **No "where used" link** between Library resources and Projects.

---

## 3. Top 10 highest-value recommendations

Ranked by user value × frequency × differentiation ÷ effort, filtered for philosophy fit.

| # | Feature | Status | Effort | Release |
| --- | --- | --- | --- | --- |
| 1 | **Complete Search coverage and grouped results** | SPECIFIED – MISSING | M | MVP |
| 2 | **Meetings that finish the job** (edit, invite, minutes → actions, distribute) | Mostly SPECIFIED – MISSING plus NEW distribution | M | MVP |
| 3 | **Issue Sets** (record what was sent, to whom, at which Stage) | NEW · DEFERRED IN SPEC [Spec Δ] | M–L | Release 1.1 |
| 4 | **Decision Log** | NEW | M | Release 1.1 |
| 5 | **Project Templates** (folders, Stages, standard Tasks, meeting cadence) | DEFERRED IN SPEC [Spec Δ] | M | Release 1.1 |
| 6 | **Project History and "What changed since I last looked"** | SPECIFIED – POST-MVP | L | Release 1.2 |
| 7 | **Waiting-on: Tasks owed by external Contacts** | NEW | S–M | Release 1.1 |
| 8 | **Site Visit capture (mobile and desktop, offline)** | NEW | L | Release 1.2 |
| 9 | **Studio Overview** (cross-Project read-only view for leads and Owners) | NEW [Spec Δ for Home] | M | Release 1.1 |
| 10 | **Quick Capture and ⌘K command bar** | NEW | S | MVP polish |

Detailed cards for each of these follow in §4.

## 4. Top 10 in detail

### 4.1 Complete Search coverage and grouped results (SPECIFIED – MISSING)

- **What.** Search matches Project names, Meetings (titles, Agenda, Minutes), Members, Task Comments, file names and Reference Numbers. Results are grouped: Projects · Files · Tasks · Meetings · Notes · People & Contacts. Each result shows why it matched.
- **Problem.** The first thing a user types, a Project name, returns nothing (AUD-20). Search is the product's front door.
- **Use case.** A junior designer types "A-201" and lands on the River Elevation drawing with its Stage and Progress.
- **How and where.** The existing `/v1/search` adds evidence types under the same per-result policy checks. Results show in the Home field, the bottom composer and the Dashboard field.
- **Connects with.** Every module; also the AI grounding (better retrieval means better answers).
- **Flow.** Type → grouped list → Enter opens the top hit; ↑/↓ moves between groups.
- **Value.** Daily; restores trust. **Differentiation:** permission-true search across live files and native records.
- **Feasibility.** High, using existing FTS. **Risks:** permission leakage, mitigated by the existing per-result policy check and negative tests.

### 4.2 Meetings that finish the job (mostly SPECIFIED – MISSING, plus NEW distribution)

- **What.**
  - Edit details (time, location, link, participants) and Send invitations or updates: specified.
  - One Agenda → Minutes document using the shared rich-text editor.
  - Inline `/action` (creates a Related Task with an assignee and due date) and `/decision` (feeds the Decision Log, §4.4).
  - **Carry forward:** a recurring meeting's new occurrence lists the previous occurrence's open actions.
  - **Distribute minutes:** email a PDF or link to participants, including external Contacts, through the existing transactional email channel. NEW.
- **Problem.** Design reviews, client meetings and consultant coordination are where work is decided. Today minutes are plain text in a tab and can't be sent.
- **Use case.** At a fortnightly consultant coordination meeting, the lead opens the series and sees four open actions carried forward. They minute live, type `/action Priya — revised beam sizes — Fri`, and click "Send minutes". The engineer receives a clean PDF.
- **Where.** The Meeting workspace (header actions, single document, right rail for Related Tasks and Attachments).
- **Connects with.** Tasks, Contacts, Schedule, Decision Log, Search and AI summarisation.
- **Value.** High; at least weekly per project. **Differentiation:** minutes linked to live Tasks and decisions, grounded for AI.
- **Feasibility.** High; the editor, Tasks and email infrastructure exist. **Risks:** sending to external recipients needs explicit confirmation and an audit entry (fits the existing rules).
- **Release.** Edit and invitations are MVP; carry-forward, `/action`, distribution and `/decision` are Release 1.1.

### 4.3 Issue Sets (NEW · DEFERRED IN SPEC · [Spec Δ])

- **What.** Select files in Work Space → "Issue…" → choose the purpose (For information, For comment, Planning, Tender, Construction), recipients (Project Contacts, Teams) and date. The product records an **Issue Set**: a snapshot of each file's name, Reference No., Stage, Progress and modified time at the moment of issue. It can produce a **transmittal sheet (PDF/CSV)**. Optionally it copies the files into a dated folder in the *customer's own storage* (for example `/Issued/2026-12-14 Planning/`) through the existing File Connection Engine. **Files never move into Creative Work OS.**
- **Problem.** "What did we send the engineer on the 3rd?" "Which revision did planning get?" Studios answer this with spreadsheets, email search and memory. It is a constant, high-stakes need, and a professional-indemnity risk.
- **Use case.** Before a planning submission, the architect multi-selects twelve drawings → Issue… → Planning → recipient: Planning Consultant. The transmittal PDF is generated and the dated copy is written to the NAS. Each file's Details now shows "Issued: Planning · 14 Dec".
- **Where.** The Work Space multi-select toolbar and file ⋯ menu; a new "Issues" list inside Project › Overview › Project Documents, or as a Dashboard Needs Attention entry if a set is drafted but not sent.
- **Connects with.** Stage/Progress (snapshot), Contacts (recipients), Meetings (attach a set to a meeting), History (§4.6), Search ("issued to Arup"), AI ("what changed between the Planning and Tender issues?").
- **Value.** Very high commercial value in my judgement: transmittals and issue records are a staple of AEC information tools (for example Newforma's contract-administration tracking), which signals real demand. **Differentiation:** registers built from real folders without document-control bureaucracy; no forced Revision or Discipline fields.
- **Feasibility.** Medium–high: snapshot rows plus PDF generation plus an optional copy operation that already exists. **Risks:** scope creep into full document control. Guard it explicitly: no approval workflow, no mandatory revision codes, no RFIs.
- **Why recommend despite the deferral.** Your spec defers "drawing registers / Issue Status" to avoid document-control complexity. An Issue Set is a *record of an event*, not a control system. It delivers most of the value at a fraction of the complexity.

### 4.4 Decision Log (NEW)

- **What.** Decisions become small first-class records: statement, date, who decided, source (Meeting, Note or Task), affected files or areas, and an optional "supersedes" link. Each Project gets a "Decisions" list in Overview. AI answers "what did the client decide about the terrace?" with a citation.
- **Problem.** Decisions are lost in minutes and email. Disputes and rework follow ("we agreed timber cladding in October").
- **Use case.** In the client meeting the lead types `/decision Client approved larch cladding; zinc rejected on cost`. Months later the contractor queries it, and the team finds it in two seconds with the meeting citation.
- **Where.** Created inline from Meeting Minutes, Notes and Task comments (`/decision` or select text → "Record as decision"). Listed in Overview › Decisions and on the Dashboard's Up Next / Needs Attention only if marked "to confirm".
- **Connects with.** Meetings, Notes, Tasks, Search, AI grounding and Issue Sets ("decisions since last issue").
- **Value.** High, especially for client-facing work. **Differentiation:** very few studio tools treat decisions as data; it is also exactly what grounded AI needs.
- **Feasibility.** High: a new small record type reusing the Note permissions. **Risks:** must stay a record, not an approval workflow (Reviews & Approvals is deferred).

### 4.5 Project Templates (DEFERRED IN SPEC · [Spec Δ])

- **What.** "New Project from template" or "Copy structure from an existing Project". A template contains a real folder skeleton to create in the chosen storage, Stage list, About headings, standard Tasks (relative due dates) and a recurring meeting cadence. Templates are optional and never mandatory.
- **Problem.** Setting up the 40th project by hand is repetitive and inconsistent; folder standards drift.
- **Use case.** The studio's "Residential RIBA 0–4" template creates `01 Brief / 02 Drawings / 03 Models / 04 Issued`, the four Stages, eight standard Tasks and a fortnightly design review in one step.
- **Where.** The New Project dialog (an optional "Start from" field) and Organisation Settings › Templates.
- **Connects with.** Work Space (folder creation through the existing engine), Stages, Tasks, Schedule, Library (templates can reference Library resources).
- **Value.** High for onboarding and consistency; strong buyer appeal. **Feasibility:** medium. **Risks:** folder creation on storage needs the same permission revalidation as manual creation.
- **Why recommend despite the deferral.** It keeps "starts empty" for the first project while removing the setup tax for every later one.

### 4.6 Project History and "What changed since I last looked" (SPECIFIED – POST-MVP)

- **What.** A per-Project and per-record activity history: Notes edited, Tasks completed, Stage changes, files added or renamed (from desktop scanning), Issue Sets and Decisions. A "Since your last visit" digest appears at the top of the Dashboard and in Brief Me.
- **Problem.** Leads juggle five to ten projects and can't tell what moved.
- **Use case.** Monday morning, the director opens Riverside House: "Since Thursday: 4 drawings moved to Technical Design, 2 Tasks completed, 1 decision recorded, 3 files added to /Models".
- **Feasibility.** Large. It needs an append-only event journal; the desktop scanner already observes file changes locally, which is a genuine local-first advantage. **Dependency:** reliable history coverage (spec §21.3 rightly requires it before claiming "What changed").
- **Value.** High daily engagement and retention.

### 4.7 Waiting-on: Tasks owed by external Contacts (NEW)

- **What.** Allow a Task's "Waiting on" to be a Project Contact (consultant, client). External people get no login. The Task shows "Waiting on Priya (Arup) since 3 Dec" and appears in a "Waiting on others" filter and on the Dashboard.
- **Problem.** Much of a project's critical path is information owed by consultants and clients, and it is tracked today in heads and email.
- **Use case.** "Structural calcs for terrace", waiting on Arup, due Friday. On Friday the lead's Tasks view shows it as overdue-from-others; one click opens a pre-filled email to Priya.
- **Where.** The Task detail (new "Waiting on" field), My Tasks filter, the Dashboard Tasks section ("3 waiting on consultants") and Project Contacts (per-Contact open items).
- **Feasibility.** High; it is a field plus filters. **Risk:** keep it distinct from assignment, because external Contacts have no access.
- **Value.** High; daily. **Differentiation:** coordination without a client portal.

### 4.8 Site Visit capture (NEW)

- **What.** A focused capture mode (phone or tablet, also desktop) for site visits: photos, voice or text observations, and markup on a photo. It works fully offline, and photos are saved into the Project's connected storage folder (for example `/Site/2026-12-16/`) when back online. It produces a Site Visit Note with observations, each convertible to a Task.
- **Problem.** Site photos end up on personal phones, and observations get retyped later.
- **Use case.** On the Riverside site visit, the architect takes 30 photos, dictates 6 observations and marks 2 as actions. Back in the studio everything is already in the NAS folder and the Project Note.
- **Where.** The mobile app's "Site visit" entry within a Project, and the Schedule event action "Start site visit".
- **Connects with.** Schedule (the site-visit event), Notes, Tasks, Work Space (storage write), local-first sync.
- **Feasibility.** Large; it needs the mobile app (MOBILE-01) and the storage-provider write path. **Risks:** photo upload size on mobile networks; storage permissions.
- **Value.** High for architecture and landscape practices; a strong showcase of local-first.

### 4.9 Studio Overview (NEW · [Spec Δ for Home exclusions])

- **What.** A read-only cross-Project view for leads and Owners: one row per active Project with the current Stage mix, the next Meeting, overdue and waiting-on counts, and the last Issue Set. It lives at Projects › "Overview" view, not on Home (respecting Home exclusions).
- **Problem.** Directors open ten Projects to understand the studio's week.
- **Use case.** Monday studio meeting: the director projects the Studio Overview and walks the team through projects in 15 minutes.
- **Feasibility.** Medium; it is aggregation of data that already exists. **Value:** high buyer and Owner appeal. **Risk:** it must not become a KPI dashboard or people-ranking tool (keep it per-Project, never per-person).

### 4.10 Quick Capture and ⌘K command bar (NEW)

- **What.** ⌘/Ctrl-K opens a command bar to jump to any Project, file or record, or to run an action ("new task in Riverside", "start site visit", "open A-201"). ⌘/Ctrl-Shift-N opens Quick Capture (Task, Note or Reminder), filled in from the current context and working offline.
- **Problem.** Capture friction means work lives in sketchbooks and sticky notes. Navigating deep hierarchies wastes clicks.
- **Feasibility.** High (S). **Value:** daily, for power users. **Differentiation:** low alone, but it makes the product feel fast and premium.

---

## 5. Recommendations by module

Each entry carries a status and a release. Items already covered in §4 are referenced rather than repeated.

### Projects and organisation
- **Project status line** (client, current Stage, next milestone) in the header and list rows. NEW · S · MVP polish.
- **Project templates** (§4.5).
- **Project milestones:** a few dated, named points (Planning submission, Tender) shown in Schedule and on the Dashboard; not a Gantt chart. NEW · S–M · 1.1.
- **Studio Overview** (§4.9).

### Personal productivity
- **Due-date grouping and inline quick-add in Tasks.** NEW UX · S · MVP polish.
- **Quick Capture and ⌘K** (§4.10).
- **Focus list:** pin up to three Tasks as "Today" on My Tasks. NEW · S · 1.1.
- **Brief Me on demand** from My Work (exists in spec as Brief Me; surface it as a button). SPECIFIED · S.

### Studio management
- **Templates** (§4.5); **Studio Overview** (§4.9).
- **Onboarding checklist for new Members** (projects to join, Library tour), shown once and dismissible. NEW · S · 1.1.
- **Leaver handover report:** when offboarding, list the Tasks, Meetings and Projects to reassign (the continuity logic already exists; this surfaces it as a document). NEW · S · 1.1.

### Team collaboration
- **@mentions in Notes and Minutes** with notification (exists for Task comments; extend it). SPECIFIED-adjacent · S.
- **Following a Project or Note** (follow exists for Tasks). NEW · S.
- **Decision Log** (§4.4).

### File and folder management
- **Modified date, file icons and PDF/image thumbnails** (derivative caches are allowed by the spec). NEW · M · MVP polish.
- **Version awareness:** detect file families (`Plan v2`, `Plan v3`, `rev B`, `_superseded`) and show a quiet "Latest" badge, plus "Show older versions". Heuristic and user-correctable; never a mandatory revision field. NEW · [Spec Δ light] · M · 1.1.
- **Copy network path** (UNC or local path) to share a file location with a colleague on the NAS. NEW · S · MVP polish. Studios do this all day.
- **Saved Work Space views** (for example "Planning set" = Stage Technical Design and Ref A-1xx). NEW · S · 1.1.
- **Bulk Stage/Progress edit.** NEW · S · MVP polish.
- **Issue Sets** (§4.3).

### Design development workflows
- **Stage gates:** optional checklist per Stage in a template (for example "Technical Design: fire strategy issued"), shown on the Dashboard. NEW · M · Future.
- **Design option sets:** group alternative files ("Option A / B / C") under one comparison card on a Board or in a Meeting, with a recorded decision. NEW · M · Future.

### Project knowledge management
- **Decision Log** (§4.4).
- **About structured headings from templates** (Client, Site, Budget, Constraints, Planning reference). DEFERRED IN SPEC (templates) · S.
- **Project glossary / key facts:** pinned facts (site area, planning ref, budget) that AI cites first. NEW · S · 1.1.

### Tasks and responsibilities
- **Waiting-on external Contacts** (§4.7).
- **Recurring Tasks** (for example a monthly fee-stage review). NEW · S · 1.1.
- **Task templates inside Project templates** (§4.5).

### Schedule and Meetings
- **Meetings that finish the job** (§4.2).
- **Hour-grid week view** (design review). UX · L.
- **Video link generation** (Teams, Zoom, Meet) when creating a Meeting. NEW · M · Future (needs provider apps).
- **Two-way calendar sync.** SPECIFIED as a future direction · L · Future.

### Client and consultant coordination
- **Waiting-on** (§4.7); **Issue Sets with transmittals** (§4.3); **minutes distribution** (§4.2).
- **Contact timeline:** per Contact, the Meetings attended, items issued to them, and what they owe. NEW · M · 1.2.
- *Not* a client portal (deferred, and correctly so for now).

### Communication and information sharing
- **Share a read-only link to a Note or Minutes PDF** for external recipients (expiring link, no account). NEW · M · Future. **Risk:** data exposure; needs explicit confirmation, expiry and revocation.
- **Saving `.eml`/`.msg` files into Project Documents** is already possible through the file workflow. Add searchable sender, subject and date metadata for those files. NEW · M · Future. This fits the spec's "email only via deliberate file workflow" rule.

### Studio resource management (Library)
- **"Where used":** each Library item shows the Projects it was copied into, and Projects show the Library sources they came from. NEW · S–M · 1.1.
- **Library curation:** Owner-maintained "Recommended" folders (standard details, templates) at the top of the Library. NEW · S · 1.1.
- **Precedent search across past Projects** (see AI-3). Future.

### Search and discovery
- **Complete coverage** (§4.1); **filters by type, Project and date**; **search inside PDFs** (supported formats, as the spec allows). SPECIFIED/NEW · M.

### Offline and local-first
- **Offline indicator with a queue view** ("3 changes waiting to sync") and "Make Project available offline" for selected Projects on desktop and mobile. NEW · M · 1.1.
- **Site Visit capture** (§4.8).

### Desktop and mobile
- **Desktop:** tray quick capture, OS notifications for reminders, drag files from Explorer or Finder into a Work Space folder (writes to real storage), and "Open with" the native application. NEW · M · 1.1.
- **Mobile:** read-mostly companion (My Tasks, Schedule, Project Notes, Site Visit); no Work Space editing on phones. Future, depends on MOBILE-01.

### Cross-feature connections (the cheapest value)
- **"Add to Board", "Pin" and "Copy link"** on every record. S.
- **Meeting ↔ Issue Set ↔ Decision** links (a meeting reviews an issue and produces decisions). M.
- **Task ↔ file links:** attach Work Space files to Tasks, shown in file Details as "Open Tasks (2)". S–M.
- **Stage change → suggested Tasks** from the template (user confirms). M.

---

## 6. AI and automation opportunities

All of these follow the existing AI safety rules: grounded, cited, permission-filtered, and user-confirmed before any shared change.

| # | Capability | Status | What it does | Effort | Release |
| --- | --- | --- | --- | --- | --- |
| AI-1 | **Drawing sheet extraction from PDFs** | NEW | Reads title blocks in PDF drawings (sheet number, title, revision letter, date) and *suggests* Reference No. and Stage. The user accepts in bulk. No CAD/BIM parsing (deferred in spec). | M | 1.2 |
| AI-2 | **Minutes assistant** | NEW (uses the Summarise basis) | Turns rough live notes into structured minutes plus proposed actions and decisions; each is confirmed individually. | M | 1.1 |
| AI-3 | **Precedent and detail finder** | SPECIFIED direction (SEARCH-01) | "Show me where we detailed a timber-to-masonry junction": semantic search across the Library and permitted past Projects, with citations. | L | 1.2 (after the SEARCH-01 benchmark) |
| AI-4 | **Prepare me for this meeting** | SPECIFIED – POST-MVP | One page: open actions from the last occurrence, decisions to confirm, files changed since then, overdue items for the attendees' Projects. | M | 1.2 |
| AI-5 | **Onboard me to this Project** | NEW | For someone newly added: About, key decisions, current Stage mix, open Tasks, last issue, with citations. | S–M | 1.1 |
| AI-6 | **Condition and requirement extraction** | NEW | From a planning decision notice or client brief PDF, lists each condition or requirement; the user picks which become Tasks (with due triggers). A real pain for architecture practices. | M | 1.2 |
| AI-7 | **Light automation rules** | NEW | At most about five built-in, toggleable recipes. Examples: "When a file lands in /Issued, notify the Project Team". "When Stage becomes Construction, suggest template Tasks". "Remind me if a waiting-on item is 3 days overdue". **No** visual rule builder. | M | 1.2 |

**Not recommended for AI:** autonomous edits, risk scores, people-performance insights, generated design imagery inside the workspace, and summarising email the product can't see. All conflict with the trust model.

---

## 7. Integrations

| Integration | Recommendation | Rationale |
| --- | --- | --- |
| Calendar (Google, Outlook) two-way | Future (spec direction) | High value; complexity is in conflict handling |
| Video meeting links (Teams, Zoom, Meet) | Future | Removes a copy-paste step when creating Meetings |
| Practice management (Monograph, BQE, Deltek Ajera, Harvest, Xero) | **Link-only**, future | Studios already use these for time and fees; let Projects map to their project code and deep-link. Do **not** rebuild time or fees |
| Authoring tools (Revit, Archicad, Rhino, AutoCAD) | Long-term: a small add-in showing the current Project's Tasks, Notes and Decisions in the authoring tool, and "Open in Creative Work OS" | Meets designers where they work; no geometry parsing needed |
| Speckle / model data | Long-term exploration | Open AEC data platform with Revit and Rhino connectors and versioning. A possible future bridge for model metadata without proprietary parsing |
| Bluebeam / PDF markup | Long-term: open PDFs in the user's markup tool through "Open with"; index returned markup PDFs as files | Respect existing tools |
| Slack / Teams notifications | Future, outbound only | Send selected notifications (Issue Set sent, decision recorded) to a channel; no chat capture |

---

## 8. Classification summary

**Essential missing (finish the MVP):** Search coverage · Meeting editing and invitations · Dashboard drill-downs · visible History (spec §24.2).

**High-value new:** Issue Sets [Spec Δ] · Decision Log · Project Templates [Spec Δ] · Waiting-on · Studio Overview [Spec Δ] · Project History / What changed (spec post-MVP) · Site Visit capture.

**Small productivity enhancements (quick wins):** ⌘K and Quick Capture · Copy network path · bulk Stage/Progress · Modified date, icons and thumbnails · "Add to Board / Pin / Copy link" everywhere · saved Work Space views · recurring Tasks · Focus list · @mentions in Notes and Minutes · "Where used" for the Library · Project key facts.

**AI and automation:** Minutes assistant · Onboard me · Drawing sheet extraction · Condition extraction · Prepare me · Precedent finder · five automation recipes.

**Creative and innovative differentiators:** see §9.

**Long-term expansion:** authoring-tool add-ins · model-data bridge (Speckle-class) · read-only external share links · Contact timelines · a stage-gate library · multi-studio collaboration (shared Projects between two Organisations, for example architect plus interior designer) · a template marketplace between studios.

**Avoid:** see §11.

## 9. Top 5 innovative differentiators

1. **A living register from real folders.** Stage, Progress, Reference and Issue Sets on files that never leave the studio's storage. *None of the tools reviewed here offers document-register value without either document control or file migration (a judgement from limited desk research, not an exhaustive survey).*
2. **Decisions as data, cited by AI.** Every answer about "what was agreed" links to the meeting where it happened.
3. **Permission-true project memory.** AI and Search that only ever see what you can see, and say plainly when evidence is missing. Position it as a trust feature, not a limitation.
4. **Local-first in the field.** Site Visit capture that works without signal and lands in the studio NAS folder: offline as a workflow, not a fallback.
5. **Studio memory without migration.** "Where used" plus precedent search across the Library and past Projects turns years of folders into reusable knowledge, which is the problem AI knowledge-search vendors sell separately.

## 10. Commercial value

Features that most affect willingness to pay and win deals, especially with the Owner or Director as buyer:

- **Issue Sets and transmittals:** professional-indemnity protection plus daily time saved. Strongest single upsell candidate.
- **Project Templates:** faster onboarding and studio consistency; a strong demo moment.
- **Studio Overview:** the buyer's own daily view.
- **Decision Log:** risk reduction on client disputes.
- **AI project memory (Onboard me, Prepare me, Precedent finder):** a premium-tier candidate, gated by AI-DATA-01 consent.
- **Practice-management links:** removes a migration objection ("we already use X").

## 11. Features that should not be introduced

| Avoid | Why |
| --- | --- |
| Gantt charts, resource scheduling, utilisation | Practice-management territory; heavy admin; already served by dedicated tools |
| Timesheets, fees, invoicing, accounting | Excluded by the spec (ERP); integrate instead |
| Native chat, channels or DMs | Spec exclusion; fragments communication; Slack and Teams exist |
| Client portal or logins (for now) | Spec deferral; large security surface. Use Issue Sets, minutes distribution and expiring links first |
| Full email client or inbox capture | Spec deferral; huge privacy and preservation burden |
| BIM coordination, clash detection, RFIs and submittals | Contractor and document-control territory; spec exclusion |
| Infinite canvas or whiteboards | Spec deferral; dilutes Boards' "reference live files" strength |
| Configurable dashboards, widgets, KPI walls | Conflicts with the calm product and the spec's Dashboard rules |
| Per-person productivity analytics or leaderboards | Damages studio culture; the spec explicitly forbids ranking people |
| Gamification (streaks, badges) | Wrong tone for professional studios |
| Autonomous AI agents that change shared records | Violates the AI safety model |
| A mandatory revision, discipline or sheet-size schema | Exactly the document-control rigidity the product exists to avoid |

## 12. Prioritised roadmap

**Now (0–3 months): finish the core and add quick wins.**
Search coverage · Meeting editing, invitations and single-document minutes · Dashboard drill-downs · the four Critical design fixes ([04](04-DESIGN-REVIEW.md) §8) · ⌘K and Quick Capture · Copy network path · bulk Stage/Progress · Modified date and icons · Add to Board / Pin / Copy link everywhere · Waiting-on.

**Next (3–9 months): the record of the project.**
Decision Log · Issue Sets and transmittals [Spec Δ] · Project Templates [Spec Δ] · minutes carry-forward and distribution · Minutes assistant (AI-2) · Onboard me (AI-5) · "Where used" Library · Studio Overview [Spec Δ] · milestones · desktop drag-in and tray capture.

**Later (9–18 months): memory and the field.**
Project History and What changed · Prepare me (AI-4) · Drawing sheet extraction (AI-1) · Condition extraction (AI-6) · automation recipes (AI-7) · Site Visit capture (needs MOBILE-01) · two-way calendar · practice-management links · version awareness.

**Horizon (18 months +): the studio platform.**
Authoring-tool add-ins · model-data bridge · cross-Organisation shared Projects · external read-only shares · template exchange.

## 13. Vision

Creative Work OS should become **the studio's project record that writes itself from the way the studio already works**. Files stay where they are. Meetings produce decisions and actions. Sending drawings produces a register. Site visits produce observations. Every question about the project — what's the latest, what did we send, what did we agree, what's waiting on whom — has a cited answer that respects who is asking.

It should never become a project-management bureaucracy, a file host or a chat app. Its edge is being **the calm layer of meaning over the studio's existing folders, calendars and conversations**: local-first so it works in the studio, on site and offline, and trustworthy enough that a director would rely on it in a dispute.

---

### Sources (competitive research, December 2026)

- Monograph listings and reviews: [Capterra](https://capterra.com/p/178124/Monograph/), [GetApp](https://www.getapp.com/project-management-planning-software/a/monograph/), [The Digital Project Manager review](https://thedigitalprojectmanager.com/cs/tools/recenze-monograph-vysvetleni-vyhod-nevyhod-funkci-a-cen/)
- Newforma Konekt: [Newforma product page](https://www.newforma.com/newforma-konekt/), [Architosh on Konekt PIM/BIM](https://architosh.com/2024/08/newforma-konekt-cloud-solution-merges-pim-and-bim-worlds/), [Geo Week News on the Egnyte connector](https://www.geoweeknews.com/articles/newforma-connects-egnyte-stored-project-files-to-the-complete-project-record/), [G2 reviews](https://www.g2.com/products/newforma-konekt/reviews)
- AI knowledge search for AEC (vendor sources): [Nomic: AI knowledge bases from past projects](https://www.nomic.ai/blog/architecture-firms-ai-knowledge-base-past-projects), [Knowledge Architecture: Advanced Project Search](https://www.knowledge-architecture.com/blog/introducing-advanced-project-search), [Autodesk University: one search across project systems](https://www.autodesk.com/autodesk-university/class/Find-Answers-Not-Artifacts-One-Search-Across-All-Your-Project-Systems-2026), [Snaptrude blog](https://snaptrude.com/blog/your-firm-already-has-the-answers-now-you-can-use-them)
- Reference boards: [Milanote for architecture](https://www.milanote.com/inspiration/architecture), [Storyflow comparison of board tools for architects](https://storyflow.so/blog/best-mood-board-tools-architects-2026) (a competitor-authored source)
- Speckle: [Speckle connectors](https://speckle.systems/features/connectors/), [AEC Magazine on Speckle](https://aecmag.com/features/speckle-the-open-source-cloud-data-platform/)

Most competitive sources are vendor or comparison-site material. Competitor feature statements above are limited to what those sources state. No customer interviews were available, so user-value ratings are reasoned judgements, not validated demand.
