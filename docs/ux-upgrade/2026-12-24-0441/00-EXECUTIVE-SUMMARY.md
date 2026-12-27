# Creative Work OS: UX upgrade, 24 December 2026

All 52 recommendations (UX-101 to UX-152) are in the real application, on the local branch `suggestions`. Nothing was pushed, published or released.

- **48 are checked and pass.** 4 are built and only partly checked, because they need something this computer does not have: UX-111, UX-147, UX-148, UX-149.
- **Automated checks: 255 unit, 121 integration, 17 security and 43 browser tests pass. Of 40 native tests 37 pass, 1 is skipped and 2 cannot pass in this container.**
- **Two Windows installers were built.** They were not started on Windows. The same desktop files ran here in the real Electron on Linux, with real folders, and all ten steps passed.
- Compared with the version before, there are 136 changed or new files outside the documents, with 6,267 lines added and 6,920 removed.

## Problems that testing found and that are fixed

1. Blank page in the desktop app after a reload on a deep address
2. DWG and similar files could not be moved or dragged
3. No message in Notes when two people changed the same Note
4. Choosing a filter closed the View panel and did nothing
5. A choice in the menu of a row also opened the row
6. Details of a file did not take the focus

The full list is in `13-DEFECTS-AND-FIXES.xlsx`.

## What the owner should do next

1. Install the Local Demo on Windows and go through `21-OWNER-MANUAL-RETEST-CHECKLIST.xlsx`.
2. Decide whether the branch may be pushed for review.
3. Read the open points in `20-REMAINING-ISSUES.md`.
