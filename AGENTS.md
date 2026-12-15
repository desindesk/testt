# Creative Work OS — Repository Execution Rules

## Mission

You are the implementation agent, not just an advisor. A request to build, implement, fix, or complete a phase/task means execute the required repository work and verify the result. Briefly analyse, then act. Do not stop after a plan, review, scaffold, or code suggestion. For an explicit review-only request, review without modifying code.

## Authority and scope

- Product Specification Revision 5 defines behaviour, permissions, data ownership, lifecycle and MVP scope.
- UX Specification Revision 5 defines presentation, terminology, interactions and UX states.
- Master Technical/Build Specification Draft v4 (Electron) defines implementation direction, engineering contracts and validation gates. Follow Product → UX → Technical. Within Technical, apply the accepted later decisions in §§32–40 over superseded earlier proposals.
- Locate the original documents in this repository by name/version; read relevant sections and cross-references, not all three documents on every task. Do not invent rules when a source is missing. Surface conflicts, distinguish locked requirements from proposals and open gates, and preserve deferred scope.
- **Official Design System:** **Light Spectrum — Equilibrium Enhanced v1.0** (`equilibrium-enhanced`, **Formal Luminous**) authored canonically in `packages/ui` (`@cwos/ui`, `antd@6.7.2`, `@ant-design/icons@6.3.4`, `@fontsource-variable/inter@5.2.0`). Governing specification: `docs/design-system/DESIGN_SYSTEM_EQUILIBRIUM_ENHANCED.md`. Single source of truth for frozen tokens and theme: `packages/ui/src/design-system/tokens.ts` and `packages/ui/src/design-system/theme.ts`, bridged via `packages/ui/src/tokens/tokens.css`. `OFFICIAL_DESIGN_SYSTEM_VARIANT = 'equilibrium-enhanced'` is locked in production (`allowDevOverrides={false}`); archived variants (`minimal`, `balanced`, `equilibrium`) must NEVER be enabled or mixed in production. Every feature, screen, overlay, portal, and renderer MUST inherit `DesignSystemProvider`, approved tokens (`#182137` Carbon normal primary action, `#FFFFFF`/`#FAFAFC` luminous surfaces, Indigo `#5046C8` selection/focus with clipped 3px Micro Line, Violet `#7650A8` + `SpectralEdge` AI surfaces, Blue information/notifications, Green success, Yellow advisory, Orange warning, Red errors/destructive), `@cwos/ui` centralised icons (`Icons.tsx`), Inter Variable typography, and WCAG 2.2 AA accessibility. Never reintroduce `@desindesk/ui`, `--dd-*` variables, duplicate `@equilibrium/ui` packages, arbitrary hardcoded UI HEX/RGB colours, or unapproved icon libraries. User Light/Dark/System appearance preferences remain supported (`appearance.ts`).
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
