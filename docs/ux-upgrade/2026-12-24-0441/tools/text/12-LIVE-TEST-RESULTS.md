# Live tests

## Desktop app with real folders

`tools/desktop-journey.cjs` runs the files of the Local Demo in the real Electron, with its own server and database, on Linux. It creates a studio and works on real folders, and checks the result on the disk after each step.

1. Sign up, verify, make an Organisation
2. New Project makes a real folder
3. Files already in the folder show in Work Space
4. Move two drawings with the folder tree. The files are in the new folder with the same content, and gone from the old one
5. Copy, New Folder inside the dialog, Rename
6. Hide leaves the file on the disk, and Undo shows it again
7. Delete from Storage asks, and Cancel changes nothing
8. A link moves the open app to its page
9. Connections shows Local Disk as built in
10. No errors on the page

All ten pass. The pictures are in `evidence/desktop/`. Only the system keyring was replaced, because this container has none. **This is not a test on Windows.**

## In the browser

`tests/e2e/ux-upgrade.spec.ts` works in the running application with a real database and server:

- Addresses, Back, reload, menus, Help for a page
- Files: keys, Details, three files at once with Undo, filters, Hide with Undo, opening from a browser
- Ten Tasks in a row, then several at once
- Month calendar: four, five and six weeks, the leap day of 2028, the end of the year, creating from a day
- Three Events at one hour, and a line of the Minutes that becomes a Task
- Every Board tool, and three records added together
- Keep at top, Remind me later, Billing
- Scroll position after Back, and asking to reassign as a second person

## Pictures

`tools/before.tour.ts` and `tools/after.tour.ts` use the same invented studio. There are pictures before and after, in the dark theme, as a phone and from the desktop app. The list is in `17-SCREENSHOT-MANIFEST.csv`.
