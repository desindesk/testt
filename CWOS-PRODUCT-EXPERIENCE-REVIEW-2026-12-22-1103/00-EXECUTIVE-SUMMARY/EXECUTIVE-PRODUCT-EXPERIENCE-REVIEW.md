# Creative Work OS: product experience review

22 December 2026. Expert review of the running product with a sample studio. No customers took part, so nothing here is measured satisfaction.

## Result

Creative Work OS is clear and calm for daily work. It is not yet easy to start with, and Boards feel like a separate product. 28 faults were corrected, including one that stopped every Project from opening its files on a new Windows device. You decided all 12 open choices. Seven are built, one already worked, and four are approved but not built yet: [UX-002](../14-RECOMMENDATIONS/RECOMMENDATIONS-WITH-OPTIONS.md#ux-002), [UX-009](../14-RECOMMENDATIONS/RECOMMENDATIONS-WITH-OPTIONS.md#ux-009), [UX-011](../14-RECOMMENDATIONS/RECOMMENDATIONS-WITH-OPTIONS.md#ux-011), [UX-033](../14-RECOMMENDATIONS/RECOMMENDATIONS-WITH-OPTIONS.md#ux-033).

## Fix first

- **New Project stops at storage and loses the typed name** ([UX-002](../14-RECOMMENDATIONS/RECOMMENDATIONS-WITH-OPTIONS.md#ux-002)). The first real task of a new studio ends on a settings page with nothing to continue from. Journey J04 could not be completed in the test.
- **An Event cannot be edited after it is created** ([UX-003](../14-RECOMMENDATIONS/RECOMMENDATIONS-WITH-OPTIONS.md#ux-003)). People must delete and recreate an Event to fix a typo, which loses participants and reminders. Dragging is not possible from the keyboard.
- **Opening a file result does not show the file** ([UX-004](../14-RECOMMENDATIONS/RECOMMENDATIONS-WITH-OPTIONS.md#ux-004)). Search saves two clicks and then asks the person to look for the file again. In a Project with hundreds of drawings the search has not answered the question.
- **The Board editor is heavier than the rest of the product** ([UX-011](../14-RECOMMENDATIONS/RECOMMENDATIONS-WITH-OPTIONS.md#ux-011)). Collecting references means choosing among drawing tools first. It feels like a different product.

## What was done

- 35 owner questions answered below.
- 20 destinations reviewed, 21 journeys mapped, 34 recommendations written.
- 30 competitor patterns read from official pages. None were tested hands-on.
- 1051 controls listed from the source code.
- Test results: [FINAL-VERIFICATION-RESULTS.md](../20-TEST-EVIDENCE/FINAL-VERIFICATION-RESULTS.md).

## What was not tested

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

## Assessment

Ratings are expert judgement on four steps: Strong, Good, Mixed, Weak.

| Area | Rating | Works | Holds it back | Evidence |
|---|---|---|---|---|
| Learnability | Good | Most pages follow one pattern: title, tabs, toolbar, list. | A new owner has no next step. Boards must be learned separately. | J01, J04, J09 |
| Discoverability | Mixed | Main modules are always visible. Shortcuts have a help list. | Contacts and Team are under More. Trash is under View. | J12, J14 |
| Efficiency | Good | Daily routes take 1 to 3 clicks. | Search does not reach the file. Tasks are made one panel at a time. | J03, J05, J05b, J07 |
| Consistency | Good | Shared menus, dates, buttons and icons after the corrections. | Boards, and forms with placeholder labels. | 17-IMPLEMENTED-CORRECTIONS |
| Navigation | Good | One global row and one sidebar, both as locked. | Project tabs wrap on phones. | responsive-390 |
| Information architecture | Good | One record is shown in many places without copies. | Appearance can be changed in three places. | 10-NAVIGATION-AUDIT |
| Visual hierarchy | Good | One dark main action per page. | Repeated Remove buttons. Two New buttons in Schedule. | people/06, schedule/01 |
| Accessibility | Mixed | Keyboard focus, names and contrast of tags, tabs and navigation meet the target in Light and Dark. | Tree structure, small tabs and white on Blue in Dark. | 12-ACCESSIBILITY |
| Error prevention | Mixed | File deletion and access changes explain the effect. | Few other gaps after Archive Project was corrected (UX-001). | J20 |
| Error recovery | Mixed | Trash and Restore exist for native records. Offline work is kept. | No Undo after deleting a Task. Events cannot be corrected. | J14, J19 |
| User trust | Good | Honest saving text and clear privacy text. | Two different times for one Event in search. | UX-006 |
| Cross-platform experience | Mixed | Browser, phone width and Windows package share one interface. The Windows app opened, signed in and showed Work Space after UX-034. | No native phone apps. macOS was not tested. | responsive-* |
| Creative workflow suitability | Good | Real folders, Stage and Progress fit studio work. | Boards need focus. Opening a drawing depends on the desktop app. | J05, J09 |

## Your 35 questions

1. **Is the application genuinely easy to use?** Mostly, once a studio is set up. Finding Tasks, files and meetings takes 1 to 3 clicks. Starting a new studio is not easy yet: the first Project stops at storage ([UX-002](../14-RECOMMENDATIONS/RECOMMENDATIONS-WITH-OPTIONS.md#ux-002)).
2. **Does it feel like one unified product?** Yes, except Boards. After the corrections, menus, dates, icons and buttons behave alike in the other modules.
3. **Which modules feel disconnected from the rest?** Boards most of all ([UX-011](../14-RECOMMENDATIONS/RECOMMENDATIONS-WITH-OPTIONS.md#ux-011)). Schedule a little, because Events cannot be edited like other records ([UX-003](../14-RECOMMENDATIONS/RECOMMENDATIONS-WITH-OPTIONS.md#ux-003)).
4. **Which pages are unnecessarily complicated?** The Board editor, Manage Members and the Schedule toolbar.
5. **Which interactions are confusing?** “Open Project” on a file result does not show the file. Archive made a Project vanish, which is corrected.
6. **Which journeys require too many steps?** Creating the first Project, creating many Tasks, changing an Event, and finding a file by search.
7. **Which repeated actions could be simplified?** Creating Tasks in a row ([UX-009](../14-RECOMMENDATIONS/RECOMMENDATIONS-WITH-OPTIONS.md#ux-009)), opening a drawing from search ([UX-004](../14-RECOMMENDATIONS/RECOMMENDATIONS-WITH-OPTIONS.md#ux-004)), recovering a deleted Task ([UX-020](../14-RECOMMENDATIONS/RECOMMENDATIONS-WITH-OPTIONS.md#ux-020)).
8. **Which controls are difficult to discover?** Project Contacts and Team under More, Trash under View, and column controls in Work Space.
9. **Which features require unnecessary user input?** New Project after connecting storage, where the name is typed twice. Follow-up Tasks retyped from Minutes.
10. **Which important actions are missing?** Edit Event, Undo after deleting a Task, and task reassignment, which is built but not connected ([UX-033](../14-RECOMMENDATIONS/RECOMMENDATIONS-WITH-OPTIONS.md#ux-033)).
11. **Which navigation patterns should change?** Only small ones: one row of Project tabs on phones. Keep the main navigation.
12. **Which components should be standardised?** Field labels, the member picker, side panels, tabs, empty states and the Undo message. See the standardisation plan.
13. **Which design-system rules are being violated?** Emoji used as icons in some Boards, placeholder labels, and white on Blue in Dark. The coloured edge, the fixed colour value and the Violet and Red contrast are corrected.
14. **Which pages feel visually unfinished?** The Board editor and phone Work Space.
15. **Which modules use inconsistent terminology?** Tasks (Done and Complete), recovery (Trash and Recently deleted) and Preferences (Home Layout 01).
16. **Which competitor patterns genuinely improve CWOS?** A two-step Event form (Google Calendar), a clear main action per result (Raycast), a short tool list (PureRef) and AI usage under Billing (Linear).
17. **Which competitor patterns should CWOS avoid?** Timesheets and budgets (Monograph), tags beside Categories (Bear), a second daily list (To Do) and remarks on plans (ArchiSnapper).
18. **What can be removed without losing meaningful functionality?** The second New button in Schedule and the unused screens in the code. The AI button on Home is already removed.
19. **What should be made more prominent?** The first step for a new owner, Project Contacts, and Undo.
20. **What should be moved into secondary actions?** Remove from Organisation, rare Board tools and Schedule filters.
21. **What should be automated safely?** Keeping the Project and date for the next Task, returning to an unfinished Project after connecting storage, and highlighting a found file.
22. **What should always require explicit user confirmation?** Delete from Storage, Archive Project, removing a member, changing access, sending invitations, deleting the Organisation, and anything AI proposes to change.
23. **What would confuse a first-time studio employee?** Which Projects are theirs, the difference between Stage, Progress and Status, and why a file will not open in a browser.
24. **What would frustrate an experienced professional?** Making Tasks one at a time, search that stops at the Project, and Events that cannot be edited.
25. **What should be optimised for daily repeated use?** Finding a drawing, recording a Task, and checking today’s Tasks and meetings.
26. **What are the biggest accessibility problems?** Events moved only by dragging, incomplete tree structure, 22 px tabs and white on Blue in Dark. No screen reader was used.
27. **What decisions require product-owner approval?** You decided all twelve on 22 December 2026. The register shows each choice and whether it is built. Two older conflicts, CONF-08 and CONF-10, are still open.
28. **Which consistency corrections were implemented?** Twenty-eight, five of them after you approved them. They are listed in IMPLEMENTED-CORRECTIONS.md.
29. **Which changes were actually retested?** See FINAL-VERIFICATION-RESULTS.md for each command and result, and the before and after screenshots.
30. **What are the ten highest-value UX improvements?** [UX-002](../14-RECOMMENDATIONS/RECOMMENDATIONS-WITH-OPTIONS.md#ux-002), [UX-003](../14-RECOMMENDATIONS/RECOMMENDATIONS-WITH-OPTIONS.md#ux-003), [UX-004](../14-RECOMMENDATIONS/RECOMMENDATIONS-WITH-OPTIONS.md#ux-004), [UX-009](../14-RECOMMENDATIONS/RECOMMENDATIONS-WITH-OPTIONS.md#ux-009), [UX-011](../14-RECOMMENDATIONS/RECOMMENDATIONS-WITH-OPTIONS.md#ux-011), [UX-007](../14-RECOMMENDATIONS/RECOMMENDATIONS-WITH-OPTIONS.md#ux-007), [UX-020](../14-RECOMMENDATIONS/RECOMMENDATIONS-WITH-OPTIONS.md#ux-020), [UX-033](../14-RECOMMENDATIONS/RECOMMENDATIONS-WITH-OPTIONS.md#ux-033), [UX-025](../14-RECOMMENDATIONS/RECOMMENDATIONS-WITH-OPTIONS.md#ux-025), [UX-006](../14-RECOMMENDATIONS/RECOMMENDATIONS-WITH-OPTIONS.md#ux-006).
31. **What are the ten easiest high-impact improvements?** Already built: [UX-008](../14-RECOMMENDATIONS/RECOMMENDATIONS-WITH-OPTIONS.md#ux-008), [UX-001](../14-RECOMMENDATIONS/RECOMMENDATIONS-WITH-OPTIONS.md#ux-001), [UX-018](../14-RECOMMENDATIONS/RECOMMENDATIONS-WITH-OPTIONS.md#ux-018), [UX-017](../14-RECOMMENDATIONS/RECOMMENDATIONS-WITH-OPTIONS.md#ux-017), [UX-024](../14-RECOMMENDATIONS/RECOMMENDATIONS-WITH-OPTIONS.md#ux-024), [UX-007](../14-RECOMMENDATIONS/RECOMMENDATIONS-WITH-OPTIONS.md#ux-007), [UX-031](../14-RECOMMENDATIONS/RECOMMENDATIONS-WITH-OPTIONS.md#ux-031). Still open: [UX-020](../14-RECOMMENDATIONS/RECOMMENDATIONS-WITH-OPTIONS.md#ux-020), [UX-021](../14-RECOMMENDATIONS/RECOMMENDATIONS-WITH-OPTIONS.md#ux-021), [UX-025](../14-RECOMMENDATIONS/RECOMMENDATIONS-WITH-OPTIONS.md#ux-025), [UX-019](../14-RECOMMENDATIONS/RECOMMENDATIONS-WITH-OPTIONS.md#ux-019), [UX-009](../14-RECOMMENDATIONS/RECOMMENDATIONS-WITH-OPTIONS.md#ux-009).
32. **What are the ten most significant unresolved issues?** [UX-002](../14-RECOMMENDATIONS/RECOMMENDATIONS-WITH-OPTIONS.md#ux-002), [UX-003](../14-RECOMMENDATIONS/RECOMMENDATIONS-WITH-OPTIONS.md#ux-003), [UX-004](../14-RECOMMENDATIONS/RECOMMENDATIONS-WITH-OPTIONS.md#ux-004), [UX-033](../14-RECOMMENDATIONS/RECOMMENDATIONS-WITH-OPTIONS.md#ux-033), [UX-011](../14-RECOMMENDATIONS/RECOMMENDATIONS-WITH-OPTIONS.md#ux-011), [UX-006](../14-RECOMMENDATIONS/RECOMMENDATIONS-WITH-OPTIONS.md#ux-006), [UX-009](../14-RECOMMENDATIONS/RECOMMENDATIONS-WITH-OPTIONS.md#ux-009), [UX-020](../14-RECOMMENDATIONS/RECOMMENDATIONS-WITH-OPTIONS.md#ux-020), [UX-021](../14-RECOMMENDATIONS/RECOMMENDATIONS-WITH-OPTIONS.md#ux-021), [UX-025](../14-RECOMMENDATIONS/RECOMMENDATIONS-WITH-OPTIONS.md#ux-025).
33. **Which existing design decisions should be preserved?** Quiet Home, Work Space first, real folder structure, minimal Project rows, private Boards, the three file verbs, honest saving text and the main navigation.
34. **What makes CWOS different from other products?** It works on the studio’s own folders. It adds Stage, Progress, Tasks and meetings around real files, and never takes the files.
35. **What would make CWOS a genuinely excellent product?** From any page, reach the right drawing in two actions, and record what must happen next in one. Most P0 and P1 items serve that.
