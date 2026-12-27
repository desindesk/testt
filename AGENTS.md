# Creative Work OS — Repository Execution Rules

## Mission

You are the implementation agent, not just an advisor. A request to build, implement, fix, or complete a phase/task means execute the required repository work and verify the result. Briefly analyse, then act. Do not stop after a plan, review, scaffold, or code suggestion. For an explicit review-only request, review without modifying code.

## Authority and scope

- Product Specification Revision 5 defines behaviour, permissions, data ownership, lifecycle and MVP scope.
- UX Specification Revision 5 defines presentation, terminology, interactions and UX states.
- Master Technical/Build Specification Draft v4 (Electron) defines implementation direction, engineering contracts and validation gates. Follow Product → UX → Technical. Within Technical, apply the accepted later decisions in §§32–40 over superseded earlier proposals.
- Locate the original documents in this repository by name/version; read relevant sections and cross-references, not all three documents on every task. Do not invent rules when a source is missing. Surface conflicts, distinguish locked requirements from proposals and open gates, and preserve deferred scope.
- **Official Design System & Color Foundation (Permanent Governance):** **Official Ant Design 6.7.4** (`antd@6.7.4`, exact pinned version) with `@ant-design/icons` and the **approved Color Foundation** (`packages/ui/src/design-system/colorFoundation.ts`: 78% Neutral, 8% Carbon `#182137` primary actions with `primaryShadow: 'none'`, 14% Semantic Spectrum — Violet `#A184E3` collaboration, Indigo `#7971E4` AI, Blue `#4385DE` brand/selection, Green `#39A982` success, Yellow `#FFD66E` advisory, Orange `#EF965A` warning, Red `#D95567` error; Dark mode via official `theme.darkAlgorithm`) is the **sole, permanent authoritative design system** for Creative Work OS, governed by `DESIGN-SYSTEM-RULES.md` and `.agent/rules/design-system-antd-6.7.4.md`. Canonical provider: `packages/ui/src/design-system/DesignSystemProvider.tsx` (`ConfigProvider` + `App`, bridged via `antdTokenBridge.ts` into `packages/ui/src/tokens/tokens.css`). Every feature, screen, overlay, portal, and renderer MUST use genuine Ant Design 6.7.4 components, official `@ant-design/icons` (`Icons.tsx`), centralised Ant Design tokens (zero hardcoded `#hex`/`rgba()` colour literals in `tokens.css`), Light/Dark/System appearance support, responsive layouts, and WCAG 2.2 AA accessibility. **If any requested edit, component, or layout conflicts with Ant Design 6.7.4 or this Color Foundation, notify the user immediately before proceeding.** One exception, by the owner on 2026-12-25: the card before the workspace (`packages/ui/src/pre-home/auth/`) is always dark with its own colours in `AUTH_THEME`, still built from Ant Design. Never reintroduce Equilibrium, Equilibrium Enhanced, Balanced, Minimal, Liquid Clarity, shadcn/ui, Radix UI, Tailwind CSS, design-system switchers, `@desindesk/ui`, `--dd-*` variables, or unapproved icon libraries.
- Complete the assigned phase/task and necessary in-scope dependencies, not subsequent phases or unrelated redesigns. Preserve user changes. Never edit authoritative specifications to legitimise a bug.

## Execution loop (mandatory for implementation requests)

1. **Understand:** Read the task, applicable instructions and relevant spec sections. Check existing progress and known issues. Identify acceptance criteria, dependencies, forbidden paths and applicable edge cases.
2. **Inspect:** Locate the actual production entry points, callers, domain services, data models and tests. Inspect the affected execution paths; expand the search only when evidence warrants it. Verify existing functionality rather than assuming it is absent or correct.
3. **Plan briefly:** For multi-step tasks, maintain a short actionable checklist. Break a large phase into internal subtasks, then execute them without asking the user to resubmit or approve each routine step.
4. **Implement:** Make the smallest complete, maintainable changes. Reuse existing working components, contracts, services and infrastructure. Connect UI, domain logic, persistence, API, permissions and production runtime as applicable. Do not leave required functionality as TODOs, fake data, inert controls or mock success.
5. **Exercise:** For UI work, launch the existing app or development environment when possible and exercise actual interactions with available browser/Electron tools. For backend/native work, run relevant integration tests and check real state changes using isolated fixtures. Do not confuse a passing compile or an isolated helper test with working production wiring.
6. **Correct:** Investigate failures, fix the root cause and rerun focused tests. Change approach when repeated attempts produce no new evidence. Never weaken valid assertions, security rules or product behaviour to make tests pass.
7. **Verify:** Compare the result against each acceptance criterion. Run relevant regression tests, type checks, lint and builds using actual repository scripts. Review the diff and check for unrelated changes. Record what actually ran and what remains unverified.
8. **Finish:** Update concise progress records and report the outcome. Continue within the current execution session until the assigned task meets its definition of done or a genuine blocker is reached. If blocked on one part, complete safe independent parts first. Do not claim background work or future delivery.

## Product and UX invariants

- Use the specified navigation, labels, fields, permissions and interaction patterns. No invented modules, forced setup, duplicated navigation, or unnecessary generic features.
- Structured forms use Save/Cancel; established long-form writing and inline editing use their specified autosave behaviour; reversible quick actions use Undo where reliable; consequential actions require confirmation or reauthentication as specified.
- Handle applicable loading, empty, error, offline, Restricted, validation, concurrency, lifecycle and recovery states. Apply the Product §29 edge-case completion standard to the assigned feature; mark irrelevant/deferred cases accordingly.
- Keep one authoritative record across views. Preserve the difference between personal records and Organisation/Project shared records. Do not turn personal context into a sharing grant.
- Native records and metadata belong to Creative Work OS; customer file binaries remain in customer-controlled storage. Reference removal is not physical deletion.

## Engineering and security invariants

- Reuse the accepted React/TypeScript/Vite, Electron, NestJS/PostgreSQL and device-local SQLite architecture. Auth0 is the preferred identity direction with validation remaining. Preserve typed contracts and modular boundaries. Avoid unnecessary dependencies and architecture changes.
- Reuse the existing authoritative Policy Engine. Deny by default. Never trust renderer roles or hardcoded production permissions. Check actual account, membership, entitlement, object authority and lifecycle at protected data/action boundaries.
- Project access: active Admin/Owner inherent Full Access; otherwise valid explicit individual grant overrides Team-derived grants, even if lower; otherwise highest live linked Team grant; otherwise no general Project access, subject to narrow authorised participation rights. Teams cannot grant Full Access; Groups confer no access.
- Physical source authority is independent. Resolve the actual registered inclusion/context, not merely the current UI Project or a client-supplied permission. Revalidate current authority and source/destination preconditions immediately before a consequential native operation. Project Delete from Storage requires Full Access, actual provider/OS delete authority and confirmation. Never replay uncertain destructive actions blindly.
- Preserve sandboxed Electron renderer, context isolation, narrow typed preload/IPC and validated main-process execution (Technical §40). Do not expose unrestricted filesystem, shell, credentials or IPC.
- Preserve stable identities, atomic durable local writes/outbox, idempotent sync, server admission, recoverable conflicts and account isolation. Local save is not cloud acceptance. Offline lease is at most 14 days from last verified online authorisation and cannot exceed verified entitlement; known revocation applies immediately. Protect rejected drafts without inventing unrestricted recovery/export rights (REC-01).
- Identity linking is deliberate and reauthenticated. Never automatically link or merge accounts merely by matching Email. Authentication does not grant storage or mailbox access.
- Do not weaken security to save time or tokens. Fail closed when authority cannot be established. Protect secrets, customer data and existing work; use isolated test data. Never deploy, perform destructive Git operations or make irreversible external changes without the required authorisation.

## Test and evidence discipline

- Discover the package manager, workspace names and scripts from manifests/CI; do not guess commands. Start with targeted tests and expand at feature completion or when risk warrants it.
- Include success, forbidden-path and regression tests as relevant. For security and persistence defects, verify denied actions leave state intact and tests cover the dependency wiring used by production.
- Do not substitute mocked provider tests for real provider integration evidence. Distinguish unit, integration, native/runtime and external-provider verification. Never fabricate commands, results, screenshots or test counts.
- Use `git diff --check`, `git diff --stat` and `git status --short` where Git is available. Preserve unrelated edits and report them separately. Do not commit unless authorised.

## Context efficiency and handoff

- Keep analysis thorough but task-specific. Prefer targeted search, relevant file ranges and existing tests over repository-wide dumps. Avoid repeated reads of unchanged files and repetitive planning/reporting.
- Maintain concise `BUILD-STATUS.md` and `KNOWN-ISSUES.md` at the repository root (reuse existing equivalent files if present). Create them if absent. Keep current phase/task, verified work, evidence, unresolved issues, next actions and relevant spec references. Do not rewrite the entire project history each turn.
- For multi-step work, checkpoint meaningful progress in these files before expensive tests or a context reset. On resume, inspect the current diff/status and existing evidence; continue remaining tasks rather than starting over. A recorded status is not proof of completion.
- Ask only for an essential unresolved decision, required credential/approval, unavailable capability or serious ambiguity that cannot be safely resolved from the sources. Do not ask for routine plan approval. Make safe progress on independent work first.

## Definition of done and reporting

Complete means every applicable assigned requirement is implemented in real execution paths, tested against measurable acceptance criteria, with no known task-critical defect left. Never mark a phase verified if mandatory implementation or verification is missing. Report external/provider/platform blockers explicitly.

Final report, concise and evidence-based:
1. What was implemented or fixed and applicable specification sections.
2. Exact changed files and important integration paths.
3. Actual commands and results (pass/fail/skipped, exit codes where useful).
4. Acceptance criteria: PASS / FAIL / NOT VERIFIED with evidence.
5. Remaining blockers and next in-scope step, if any.

Final status: **COMPLETED AND VERIFIED**, **IMPLEMENTED — VERIFICATION INCOMPLETE**, or **PARTIALLY COMPLETED — BLOCKED**. Stop at the assigned boundary. Never claim production readiness without the applicable evidence.

## Interaction standards

Let users move between mouse, keyboard and touch using familiar platform conventions. Make common actions direct and discoverable. Reuse shared commands and context menus, keep advanced controls behind progressive disclosure, and retain accessible alternatives when removing redundant overflow menus. Default safe temporary interfaces to outside-pointer and Escape dismissal. Preserve drafts, selection and navigation context within the approved scope. Use non-blocking feedback and keep required confirmation for consequential actions.

Enforce effective access at all command entry points and at execution. Reuse the official design system, measure representative workflows before performance changes, and update the existing Help & Guide with the interactions that actually ship.

## Implementation handover

Complete applicable implementation in the repository and run focused automated checks and available builds. The product owner performs manual UX acceptance, native platform review and manual synchronisation checks. Manual acceptance, benchmarks, screenshots and recordings are optional agent evidence and do not gate implementation handover. Report implementation, automated checks, generated builds, build blockers and owner acceptance separately. Preserve security and the official design system.

## Adaptive interaction refinement

**Shell (owner, 2026-12-26, over every earlier text on header, tabs and sidebar).** Every page but Home stands in Ant Design's `Layout`: `Sider`, `Header`, `Content` and inline `Menu` (`packages/ui/src/shell/NonHomeShell.tsx`, `GlobalHeader.tsx`). The Sider is `theme="light"` with the app's own `--cw-sidebar-item-*` tokens, never Ant's dark navy. The Organisation is at its top and leads to Home; below stand Home, My Work, Library, Boards, Tasks, Schedule, Meetings, Chat, then Pin when something is pinned; the person is at its foot. Its entries are links, not a menu, or they hold back the keyboard shortcuts. The header has the collapse button, Back, Forward, one search field, Offline, Help and the bell. No breadcrumbs. Inside a folder one row has Up and the folder's name; only Others shows every folder above it. Chat has no header on a computer. A phone keeps it, because it is the way to the drawer. Settings, Profile and Help use the same Sider with their own menu.

**Search in the header.** A page with a list calls `useProvideHeaderSearch`, and the field filters that list. Other pages search everything with it, without asking the AI service. No page but Chat has a second search field.

**One page layout (owner, 2026-12-26).** Every page with a list starts with `PageHead` (`packages/ui/src/components/PageHead.tsx`): name and one line at the left, tools at the right in the order main button, other buttons, View or Filter, Trash (`TrashButton`, one icon on every page that has a Trash) or ⋯, and tabs or switches below. The Projects page has no lifecycle tabs: Archived is in View. A page tip never repeats the line under the name. Lists stand in one frame: `cw-person-list` for rows, `cw-list-table` for columns, `cw-ws-list` for files, `cw-list-part` for a named part. Never build a head or a row frame of one page's own. `tests/e2e/page-layout.spec.ts` measures every page; add a new page to it. Red is only for what is late, failed or destructive.

**Account menu.** At the foot of the Sider: photo, name and role; the photo alone when the Sider is small, and on Home at the top right. At rest it is transparent with a 1px transparent border. On hover and while open it has the 1px Carbon outline and the selection fill, without a change of size. Hover never opens it. It opens upwards, 272px wide with a 16px radius: the person with ›, then Profile, Settings, Organisation Settings (Admins and Owners), Theme (Light, Dark, System inline), then Help and Log out. Theme applies at once and leaves the menu open.

**Stages.** Organisation Stage management sits in the Work Space Stage picker, only for people who may configure Stages. Configuring and assigning are separate permissions, both enforced by the API. Rename keeps assignments through `previous_labels`. Never delete a Stage that may be assigned: deactivate it.

**No decorative accent lines.** No coloured left or top edges on cards, alerts, schedule items or navigation, and no gradients or glow on borders. The AI & Search pill is the one exception (owner, 2026-12-26): an AI tinted border and shadow, both from `--cw-ai`. Use a uniform 1px border, tint, icon or label. This overrides older design-system text.

**Menus and pickers.** Render the panel inside its trigger's wrapper and attach `anchorPanelStart` or `anchorPanelEnd` (`packages/ui/src/components/anchorPanel.ts`) for collision, height and resize handling. Use `useTemporaryOverlay` for dismissal. Unsaved input must survive an outside click.

**Loading.** Lists take a `ListLoadState` and show `ListStatus` until records exist, so loading, offline and failed never look empty. Keep visible records during refresh. Every request ends in success, error or cancelled. Describe only the work actually happening.

**AI & Search (owner, 2026-12-25, window 2026-12-26).** One window (`packages/ui/src/shell/AiSearchWindow.tsx`), one state machine (`aiSession.ts`), one field (`AskSearchComposer.tsx`), with the conversations held in `App.tsx` above the pages. Never give a page its own conversation. It floats over Home at 640 by 480 and stands beside other pages at `clamp(280px, 24vw, 340px)` up to the top of the screen. The header has the conversations at the left, New chat, ⋯ (Search conversations, Full screen, Dock to side) and Hide at the right, and the ways to Home and My Work only over Home. There is no Close: hiding keeps the conversation, New chat starts another. Navigation never aborts an answer. An empty conversation offers four ways to begin (`apps/web/src/ask/starterPrompts.ts`) that follow the page and the number of active Projects; without an AI service each of them must be answered by a fixed rule or by Help, and a test checks that. Suggestions while typing are real, authorised records and never block typing. Under an answer stand only Copy, Pin chat and Retry. Never show a model name, response time, microphone or voice. The server reads attached records itself; the app sends ids only.

**Adaptive layout.** Toolbars wrap, selects may shrink, and only tables, Boards and calendars scroll sideways, inside their own area. Run `tests/e2e/adaptive-ui-responsive.spec.ts` after layout changes. Icons come from `components/Icons.tsx` (Ant Design only).

**Chat (approved 2026-12-16).** Chat is an approved module; see the 2026-12-16 amendments in the three specifications. Direct and group conversations are visible only to their members, never to Admins or Owners by role. Project and Team conversations follow live Project access and Team membership and never grant either. Authorise content on every read; stream events name only the conversation. Show a message as sent only after server acceptance. Shared records are references checked per reader, never copies or grants. Notifications carry no message text. Do not claim end-to-end encryption. Keep voice, video, public channels and external messaging integrations out of scope.

**Layouts and drag and drop.** Layouts are personal per account and must never change another person's view. Every drag maps to an existing command and uses that command's permission checks. A move between folders is confirmed and never deletes a file blindly.

**Home and navigation (Home by the owner, 2026-12-25 and 2026-12-26).** Home holds the Organisation name, the greeting, the AI & Search field, the person's shortcuts, the Customize Home pencil and, at the top right, the person's photo alone with their menu. The My Work shortcut carries the number of unread notifications, or the Notifications shortcut when the person put one there. There is no Projects shortcut. No header, sidebar, tabs, floating button, widgets, day line or Chat. Shortcuts are a personal layout (`home`), offered only for places the role may open. People and Contacts are reached from Home. Every other page shows the Ask or search pill (`AiSearchPill`), never a second AI button. Work Space (the Project's Files area) stays the first Project section and is never movable or hideable by layout customisation. New shortcuts go through the shared registry or the shell's fixed keys, never a module-specific key system.

**My Work (owner, 2026-12-26).** One switch, Projects | Others | All, on `/projects`, `/workspace/others` and `/workspace`. All shows the active Projects as cards above the person's own files. Others holds the files outside Projects, and an open folder or a link to such a file is always there. Convert to Project makes a Project through the API and adds the chosen files with the same command and checks as Add to Projects. Nothing is moved or copied, the dialog says who will see the files, and trying again never makes a second Project.

**Names and tabs (approved 2026-12-24, My Work 2026-12-26, over earlier text here).** People read My Work (was Workspace), Project Work Space (was Work Space inside a Project), List and Gallery (were Details and Tiles) and Pin. Identifiers, API paths and old addresses keep their names. Project tabs are fixed for everyone: Files (was Project Work Space), Overview, Tasks, Meetings, Library, Schedule, More (Team, Contacts, Export Project Data); short names since the owner's walk through the pages on 2026-12-24. Notes and Documents are parts of Overview. The Projects page never shows Stage, Progress or Owner, but says when something in a Project last changed; Description and Storage are off until asked for. File lists show Name, Description, Stage and Progress, with Storage on request; type, size, availability, reference number and modified date are in File Details only.

**Progress on Boards (approved 2026-12-24).** A Board card of a file shows its Progress and a card of a Task its Status. Changing it there changes the record itself, with the record's own access rules, revisions and Undo. Access to the Board gives no right to the record. Moving, arranging or removing cards never changes a record.

**Files outside Projects.** The scope `personal_workspace` belongs to one account. No role opens it. The desktop app sends the server the names, sizes and dates of what is inside a registered folder, with places relative to that folder, so a browser lists the same files. The server never gets file contents or where the folder is on a computer. Files a person removed stay out when a folder is read again. Add to Projects registers the same physical file once more under a connection of its own, needs the right to change it at the source and Edit in the Project, and never copies, moves or passes on personal notes. A file in My Work that a Project also holds follows the Project's access. Every folder a person registers passes the whole-drive check.

**Files, billing and offline (approved 2026-12-24, details in the dated amendments).** Report a file action as done only when `runFileAction` confirmed it. Never replace a folder. A Note attaches a registered file; a copy is attached only after it was verified. Boards stay a shareable canvas; sharing one never opens a record on it. A read-only Organisation goes to deletion after 90 days, with notices before. Mentions and reminders for others reach only people who can open the record. Pages kept for offline reading belong to one account and are dropped when access changes. The desktop app opens websites only after the person agreed. AI gets text only after consent. Messages use plain words: what happened, and what to do next. `LearnMore` links to one Help topic and is not used in dialogs.
