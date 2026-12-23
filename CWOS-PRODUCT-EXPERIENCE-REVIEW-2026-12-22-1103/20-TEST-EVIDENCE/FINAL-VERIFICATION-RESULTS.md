# Final verification results

| Check | Command | Result | Detail |
|---|---|---|---|
| Type check | npm run typecheck | PASS | Exit 0 on the final code |
| Lint | npm run lint | PASS | Exit 0 on the final code |
| Unit and security | vitest --project unit --project security | PASS | 236 of 236 tests. Before the review 1 unit test failed; it is corrected. |
| Integration and native | vitest --project integration --project native | PASS | 126 of 126 tests, including UX-034, denied access before the terms, declined terms, a new terms version, guide on, off and restart, and AI use counting |
| Production build | npm run build | PASS | Exit 0 |
| Windows package | npm run package:populate | PASS | Installer and app built. The build is not code-signed. |
| Windows app | desktop.mjs | PASS | The packaged app started with an empty data folder, a sample account signed in, and Work Space and Tasks opened without an error. The page has no access to Node. |
| Browser suite | playwright test (4 shards) | FAIL | 13 of 25 tests fail, 11 pass, 1 is skipped. Before the review 16 of 24 failed. No test fails that passed before. After this run the Chat height changed; the terms, Chat and layout tests were repeated with the same results. See the note below. |
| Affected browser tests after the last fix | playwright test phase03 phase04 phase05 phase07 web-shell | FAIL | The five tests stop at the same places as before the Windows fix: four at UX-002, one on the older navigation. |
| Approved changes tried live | approved.mjs | PASS | Archive question, Cancel, Archive, Undo, Add Section, Home without the second AI button, profile menu tabs and AI text. Light and Dark. |
| Terms, guide, page menu and AI use tried live | owner-changes.mjs, desktop.mjs, terms-guide.spec.ts | PASS | Light, Dark, 1280, 390 px, keyboard and reduced motion, on data from the earlier version and in the packaged Windows app. Screen readers were not used. |
| Page capture | sweep.mjs | PASS | Light, Dark, 1440, 1024, 768 and 390 px. No unexpected console errors. |
| Contrast probe | contrast.mjs | PARTIAL | See the contrast section |

The unchanged code was tested the same way for comparison. Four of the remaining failures stop because Project creation now needs connected storage (UX-002), and the tests create a Project without it. The others expect earlier designs: a seven-item top navigation, a removed theme, older texts, the workspace menu on Home and an earlier Status list. The layout test reports Contacts, People and Organisation Settings because it looks for them in the top navigation, where the approved design no longer places them. It also reports one real fault that was there before the review: on phones the Add button of the last day in the Schedule week view cannot be reached (UX-022). Three failures were corrected by using the approved Color Foundation in the test colours. No check was removed or loosened. Two tests gained one step each for the approved Add Section button and Archive question; both stop earlier, at UX-002, so those steps were checked live instead.

## Acceptance

| Criterion | State | Evidence |
|---|---|---|
| Every main page reviewed with evidence | PASS | 20 page reports with pictures. The Control Center was reviewed from source only. |
| Current and proposed journeys | PASS | 21 journeys |
| Research with sources and dates | PASS | 30 patterns. No product was used by hand. |
| Recommendations in the required format | PASS | 34 items |
| Safe corrections with before and after | PASS | 26 of 28 have picture pairs. Sample sign-in and the token rule have test evidence. |
| No approved design was replaced | PASS | Navigation, the profile menu and the design system are unchanged. Home lost the second AI button and gained the guide offer or first Project line, both approved. |
| All automated tests pass | FAIL | Everything passes except the browser suite |
| Live providers, payments and cloud storage | NOT VERIFIED | No credentials were used |
| macOS and native phone apps | NOT VERIFIED | Not available here |
| Product owner acceptance | NOT VERIFIED | Yours to give in the dashboard |

## Not tested

- Sign in through Auth0, Google or Microsoft
- Payments through Stripe
- Cloud or NAS storage, and losing the connection to it
- Live AI answers, because no key was set
- Sending email and accepting an invitation by hand
- Opening files in AutoCAD, Revit and similar apps
- Restarting the app while offline, and resolving a conflict by hand
- macOS and native phone apps
- Screen readers
- Real users. All ratings are expert judgement.
- Hands-on use of competitor products
- The Founder Control Center, which no page opens
