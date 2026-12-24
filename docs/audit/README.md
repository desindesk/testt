# Creative Work OS — Independent Product Audit · 2026-12-11

Baseline: `main` at `8621ee4` with 76 pre-existing uncommitted changes (Phases 13–27 work in progress), preserved. Authority: Product v5 → UX v5 → Technical Draft v4 (Electron), from `doc/`.

The audit is consolidated into four documents instead of the twenty proposed file names:

| Document | Contents |
| --- | --- |
| [01-FINDINGS-AND-FIXES.md](01-FINDINGS-AND-FIXES.md) | Defect register: what was found, root cause, fix, regression test, retest |
| [02-EVIDENCE-AND-COVERAGE.md](02-EVIDENCE-AND-COVERAGE.md) | Commands and results, screen and interaction coverage, Windows EXE build and packaged-app tests, gate register |
| [03-PRODUCT-UX-UI-REVIEW.md](03-PRODUCT-UX-UI-REVIEW.md) | UX, UI, accessibility, architecture and product critique; scorecard; recommendations; roadmap |
| [04-DESIGN-REVIEW.md](04-DESIGN-REVIEW.md) | Independent page-by-page product design and usability review with screenshots (review only) |
| [05-FEATURE-RECOMMENDATIONS.md](05-FEATURE-RECOMMENDATIONS.md) | Feature opportunities, top 10, differentiators, roadmap and product vision (analysis only) |
| [../LOCAL-DEMO-EDITION.md](../LOCAL-DEMO-EDITION.md) | All-in-one Local Demo EXE: install, data location, limits, how it's built ([evidence](evidence/local-demo/)) |
| [evidence/packaged-app/](evidence/packaged-app/) | Screenshots and JSON results from the installed and unpacked Windows build |

## Executive summary

Creative Work OS is a large, mostly well-structured implementation. The domain, policy, sync and native file-permission layers are substantial and well tested, and the shell and navigation follow the locked UX architecture. The web build mostly worked. The **desktop app did not**: before this audit, a new user could not sign up in the Windows app at all, a newly created Project vanished with "Destination unavailable", and Pinned and Subscription & Billing returned 404. None of the existing tests launched the packaged app, so none of this was visible. All four defects are fixed and verified in the installed EXE.

The Project Dashboard (Phase 17) also broke its own specification. It always showed every Work Space file as "Not set", ignored files inside connected folders, drew no charts, and showed invented zero metrics when loading failed. That is fixed too.

**This is still not a production release.** Signing, a product icon, a production API endpoint, live Auth0, Stripe, email and calendar providers, real NAS and cloud storage, and a clean-VM install all remain unverified. Search does not find Projects by name.

## Release decision

| Item | Status |
| --- | --- |
| Development application | **PASS** for the tested scope (lint, typecheck, build, 232/232 Vitest; Playwright 7/8 in the final full run, with the one failure a timing flake that passes 3/3 in isolation; see 02) |
| Windows EXE build | **PASS**: unsigned local QA build, x64 NSIS installer |
| Packaged Windows runtime | **PASS** for the tested journey (sign-up → Organisation → Project → Task → Dashboard → Billing → relaunch) |
| Clean installation | **NOT VERIFIED**: installed, launched and uninstalled on the development machine, not a clean VM |
| Functional MVP | **PARTIAL**: open P1/P2 gaps in 01 (Search scope, Dashboard Task drill-down) and many flows not exercised end-to-end |
| Specification compliance | **INCOMPLETE** |
| Security | **VERIFIED FOR TESTED SCOPE**: Electron flags, IPC, file-permission resolver and PKCE checked; live Auth0 (AUTH-01) not verified |
| Internal testing readiness | **GO**, using the local QA build against a test API |
| Controlled studio pilot | **NO-GO** until Stage 1 of the roadmap is done (signing, endpoint config, live Auth0, Search scope, real storage) |
| Production release | **NO-GO** |

## Answers for the product owner

1. **Current quality.** Strong engineering foundations. Before this audit the desktop product was not usable by a new user, and the Dashboard misreported data. Both are fixed. Many workflows are still only unit or integration tested.
2. **What works well.** The locked navigation and shell, Projects, Work Space, Tasks, honest empty states, the permission engine, native file-permission enforcement, Electron hardening, and local-first storage with sync.
3. **What was broken (now fixed).** Desktop sign-up, desktop Project creation, desktop Pinned and Billing, the PKCE callback hang, Dashboard counts and charts, dialog keyboard focus, and the Windows packaging itself.
4. **Missing accepted MVP behaviour.** Search does not cover Project names, Meeting Agenda/Minutes, Members or Task Comments (Product §21.1). Dashboard Task metrics do not open filtered Tasks (UX §21.8). Chart collapse state is not persisted personally (UX §21.7).
5. **Tested pages.** 27 screens by hand in the browser, 8 Playwright specs, and 9 packaged-app journey steps. The denominators are in 02.
6. **Untested pages.** Archive, Trash and Restore UI; Meeting workspace; Reminders; Board detail; Contacts CRUD; Library file operations against real files; Export download; Help; Invitations by hand; dark theme visually; full keyboard sweep. Most have domain or API tests but no UI evidence from this audit.
7. **Is the UX understandable to a new studio user?** Mostly. The first-run path is short. Copy is honest but often reads like specification text (numbered Profile sections, developer phrasing).
8. **Does the UI feel polished?** It is calm and coherent in the shell. Newer modules (Dashboard, Profile, Settings) fall back to native unstyled buttons and hard-coded colours.
9. **Biggest visual weaknesses.** An inconsistent button system in newer views, numbered form-like section headings, and a large empty canvas under Home.
10. **Biggest usability weaknesses.** Search misses obvious records, the URL never changes (no shareable or refresh-safe location on web), and Profile offers "Link Google" to someone already signed in with Google.
11. **Simplify.** Profile Account & Security (six numbered cards), and Organisation Settings copy.
12. **Improve.** Search coverage, Dashboard drill-downs, desktop sign-in consistency, design-system adoption.
13. **New features with real value.** These need decisions; see 03 §7. Leading candidate: a "What changed in my Projects" digest built from verified records.
14. **Do not add.** Generic PM boards, Gantt charts, a CRM pipeline, Dashboard widget customisation, or chat. See 03 §7F.
15. **Strongest differentiation.** Project intelligence anchored to the studio's real files, with permissions enforced against actual storage.
16. **Most serious product risk.** Trust. Search that misses obvious records, and dashboards that miscount, erode it quickly.
17. **Most serious technical risk.** The desktop path had no packaged-app test coverage. Add the packaged journey (`docs/audit/evidence/scripts/packaged-flow.cjs`) to CI.
18. **Is the EXE built?** Yes: an unsigned QA build.
19. **Was the installed app launched?** Yes, on this development machine, through Playwright's Electron automation; the installer itself ran silently.
20. **What to run.** `apps\desktop\release\Creative Work OS Setup 0.1.0.exe` (SHA-256 `6aff6502…35d0bf`). It needs a reachable API: set `CWOS_API_BASE_URL` (default `http://127.0.0.1:3001`). See 02 §5.
21. **Ready for internal testing?** Yes, with a test API.
22. **Ready for a controlled studio pilot?** No.
23. **Ready for production customers?** No.
24. **Next, in priority order.** See [03 §8](03-PRODUCT-UX-UI-REVIEW.md#8-prioritised-roadmap), Stage 1.
