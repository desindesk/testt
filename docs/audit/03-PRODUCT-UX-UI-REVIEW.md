# 03 — Product, UX, UI and architecture review

Observations come from the running app (browser and packaged EXE) and from the code. Hypotheses are labelled as such. No customer research was available, so nothing here claims validated demand.

## 1. UX: first-time studio user

- **Onboarding is short and honest.** Sign-up, verify, name the Organisation, and you are on Home. "30-day full trial, no payment card" is clear. Empty states explain what will appear and offer the next action (Work Space: "Add Files · Add Folder · New Folder · Do this later"). This matches the "starts empty, becomes structured through use" principle well.
- **Navigation follows the locked architecture.** Home dock: My Work · Projects · Library · People · Contacts · Organisation Settings. Global nav: Home · My Work · Projects · Library. Sidebar: My Projects · Boards · Tasks · Schedule · Meetings · Pinned. The Project shell opens on Work Space, Dashboard is separate, and More holds Team and Contacts. No duplication was observed.
- **Search breaks trust early (AUD-20).** The first thing a new user types is a Project name, and it returns "No matching project notes". The answer copy also names the wrong scope ("project notes").
- **The location is invisible on web.** The URL stays `/` everywhere. Back works through history state, but a refresh or a shared address cannot return someone to a Project. This is a valid existing decision (deep links are entry-only), but it costs daily efficiency. Recommendation R-B3.
- **Copy often reads like specification text.** Examples: "1. Email Address & Verification … 6. Account Management"; "Organisation-managed storage provider accounts and health status"; "Local OS/NAS folder picking requires the Creative Work OS Desktop Companion; synced metadata remains viewable and editable here". Accurate, but dense for a junior designer.
- **Profile identity is confusing (AUD-29).** A Google-signed-in user is offered "Link Google Sign-in" and "Change Password", and is never told which methods are linked.
- **Desktop file work is the core value, and the browser can't show it.** On web the Work Space explains that the Desktop Companion is needed. That is correct, but there is no install or download path from that message. Recommendation R-B4.

## 2. UI and visual design

- **Shell:** calm, consistent, intentional. The neutral surface hierarchy, single blue accent, and 13–15 px type scale suit a studio tool. It does not look like an admin template.
- **Newer modules drift from the design system.** In Project Dashboard, Profile panels and Org Settings panels: native unstyled `<button>`s (Dashboard "Ask / Search", "Project Schedule →"), hard-coded hex colours (Dashboard fixed in AUD-07; others remain), and numbered `h2` cards. `packages/ui` already has `Button`, tokens and `ContextualState`; adopting them is low-risk polish (R-C1).
- **Home** leaves about 60% of the canvas empty below the dock at 1440×900. That is intentional per spec (no widgets), but a quiet "Continue where you left off" row of recent Projects (R-D2) would need a product decision.
- **Dashboard** after the fix: real pie or bar distributions, counts always visible, drill-down works. Remaining issues: "1 active Tasks" plural, native buttons, and "Responsibility · Project Team · 0 members" while the Owner has inherent Full Access (correct by data model, but reads as empty).
- **Accessibility (sampled, not a WCAG certification).** The modal focus contract is fixed (AUD-08). Dashboard buckets have explicit names. The sidebar and dock expose text names. Not done: full keyboard sweep, contrast measurement, screen-reader pass, and the 200% zoom check.

## 3. Architecture and code quality

- **Strengths.** A clear workspace split (domain, contracts, ui, api, desktop, web); one policy engine; one Task authority (`TaskCoreService`); fail-closed desktop permission resolution with pre-execution revalidation; zod validation at API and IPC; a hardened Electron window.
- **Weaknesses.**
  - `apps/web/src/App.tsx` is a single component of about 6,000 lines holding routing, data loading, sync orchestration and many dialogs. Every defect in AUD-03 and AUD-06 lived here, and it is hard to test.
  - The desktop renderer API proxy is a hand-maintained regex allowlist. It silently drifted (AUD-04); it is now guarded by a test.
  - Type assertions hid a contract mismatch (`'Not set'` vs `'__UNSET__'`, AUD-07) and server-response casts (`res as unknown as ProjectDashboardPayload`).
  - Silent `.catch(() => undefined)` is used widely in App data loaders. Some hide real failures (AUD-06).
  - There was no packaged-app test before this audit; the desktop path broke in four places unnoticed.

## 4. Security and privacy (tested scope)

Verified: Electron flags at runtime; navigation blocked; preload surface narrow; IPC origin, channel and path-traversal tests; fail-closed file permissions with real files; PKCE state, replay and expiry checks; main-process-only session tokens; packaged builds ignore dev overrides (AUD-09). Not verified: live Auth0 linking and collision, real OS ACLs on NAS, prompt-injection behaviour with a real model, and export download authorisation end-to-end.

## 5. Performance (measured, this machine)

Packaged first paint 2.9–3.3 s; installer 122 MB; installed 360 MB; `app.asar` 1 MB; renderer JS 895 kB (213 kB gzip); silent install 14 s. No budgets are approved yet. Proposed for review: cold start under 3 s, warm under 1.5 s, renderer chunk under 400 kB gzip per route.

## 6. Scorecard (evidence-limited)

| Category | Score | Reason |
| --- | --- | --- |
| Specification compliance | 6/10 | Locked navigation and most behaviours match; Search scope, Dashboard drill-downs and several gates are open |
| Functional completeness | 6/10 | Broad, but many flows only domain or API tested |
| Navigation reliability | 7/10 | Locked IA respected; web URL not location-aware |
| Workflow usability | 6/10 | Short onboarding; Search and Profile friction |
| Visual design | 7/10 | Calm shell; drift in newer modules |
| Design-system consistency | 5/10 | Native buttons and hex colours outside the shell |
| Accessibility | NOT EVALUATED (sampled only) | — |
| Responsive | NOT EVALUATED here (phase04 and phase03 E2E cover viewports) | — |
| Security | 7/10 for the tested scope | Strong Electron and permission design; live Auth0 unverified |
| Local-first reliability | 6/10 | Worked after AUD-03; no multi-device or PostgreSQL concurrency evidence |
| Data integrity | 7/10 | No data loss found; Dashboard misreporting fixed |
| Native desktop quality | 5/10 | Works now; was broken for new users; unsigned, no icon |
| External integrations | NOT EVALUATED | No providers available |
| Maintainability | 5/10 | Strong packages; `App.tsx` monolith |
| Production readiness | 2/10 | Gates open; unsigned; no production config |

## 7. Recommendations

**A. Missing accepted MVP requirements:** AUD-20 Search scope (P1), AUD-21 Dashboard Task drill-down (P2), AUD-22 persisted chart state (P3).

**B. UX improvements within scope.**
- R-B1: plain-language copy pass on Profile, Settings and Work Space empty states (P2, small).
- R-B2: Profile shows linked sign-in methods and hides irrelevant actions (P2, small).
- R-B3: location-aware URLs for Project, destination and record (refresh and share), reusing the existing deep-link sanitiser. Needs a UX decision (P2, medium).
- R-B4: "Get the Desktop app" action in the web Work Space empty state (P2, small; needs a download host).

**C. UI and design system.**
- R-C1: replace native buttons and hex colours in Dashboard, Profile and Settings panels with `@cwos/ui` `Button` and tokens (P2, small–medium).
- R-C2: remove the numbered card headings (P3).
- R-C3: an app icon and installer branding (P1 for release).

**D. Product proposals (owner approval required).**
- R-D1: a "What changed in my Projects since I was last here" digest built only from verified record changes, extending the deterministic Brief Me (P2). Hypothesis: high daily value for leads juggling several Projects.
- R-D2: "Continue where you left off" (recent Projects) on Home (P3). It conflicts with the minimal-Home intent, so it needs a decision.
- R-D3: Desktop sign-in through the system browser for email too (AUD-24).

**E. Post-MVP.** Semantic search after SEARCH-01; NAS multi-device mapping UI after FILE-NAS-01; read-only CAD/BIM metadata extraction (title blocks, sheet numbers), clearly scoped.

**F. Avoid.** Gantt or resource scheduling, CRM pipelines, configurable Dashboard widgets, in-app chat, and a cloud-drive replacement. Each conflicts with the "organise around existing files" thesis.

**Simplify.** Collapse Profile → Account & Security from six cards to three (Identity & sign-in, Sessions, Data & account). Drop the redundant "Hide My Work sidebar" text button in favour of an icon toggle; a decision is needed because it is visible on every page.

## 8. Prioritised roadmap

**Stage 1: before any real studio.**

| # | Scope | Effort (assumes one engineer familiar with the repo) | Acceptance |
| --- | --- | --- | --- |
| 1 | AUD-20 Search covers Project names, Meetings, Members and Task Comments | 2–3 days | Integration tests per type, including the permission-filtered negative case |
| 2 | Release config: build-time API endpoint, update feed, icon, Authenticode signing (AUD-25) | 2 days plus certificate lead time | Signed installer; app reaches the configured API without env vars |
| 3 | Packaged-app journey (`docs/audit/evidence/scripts/packaged-flow.cjs`) in Windows CI | 1–2 days | CI job installs, runs the journey and uninstalls |
| 4 | Live Auth0 tenant verification (AUTH-01) and AUD-23/24 decisions | 2–4 days | Collision, linking and reauth cases on a real tenant |
| 5 | Clean-VM install and upgrade with a pending offline edit (T-DESK-01) | 2 days | Pending op survives the upgrade and syncs |

**Stage 2: quality.** AUD-21/22, R-C1/C2, R-B1/B2, the dialog component everywhere, an App.tsx split by destination (loaders into hooks), route code-splitting (AUD-31), a WCAG keyboard and contrast pass, and PostgreSQL 17 concurrency tests (SYNC-01).

**Stage 3: evolution.** R-B3 location-aware URLs, R-D1 digest, NAS mapping (FILE-NAS-01), Stripe live (BILL-01), calendar RSVP (CAL-RSVP-01), semantic search (SEARCH-01).
