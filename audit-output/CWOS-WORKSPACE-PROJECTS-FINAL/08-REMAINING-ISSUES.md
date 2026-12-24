# What is left

| ID | Page | Result | What is left |
|---|---|---|---|
| NAV-02 | All | PARTIAL | File Details does not open again after Back |
| NAV-06 | All | PARTIAL | Dialogs do not ask on the browser button |
| PRO-01 | Projects | BLOCKED | Reference A is missing |
| WSP-04 | Workspace | PARTIAL | No network or cloud storage here |
| WSP-07 | Workspace | PASS | A browser shows the added folder, not the files inside it |
| ADD-09 | Workspace | PARTIAL | Folders can be added, not copied |
| TAB-05 | Project | BLOCKED | Reference B is missing |
| TLB-02 | Project Work Space | PASS | Chrome keeps Ctrl+Shift+N for itself |
| GAL-02 | Workspace, Project Work Space | NOT VERIFIED | Compare on Windows |
| INT-10 | Project Work Space | PARTIAL | No Undo for Remove |
| INT-13 | Workspace, Project Work Space | PARTIAL | No preview for PDF, DWG and Office |
| INT-14 | Phone | NOT VERIFIED | Try on a phone |
| OFF-01 | Project Work Space | PASS | The browser keeps the list for the visit only |
| QUA-04 | Desktop app | NOT VERIFIED | Install and try on Windows |
| REF-01 | All | BLOCKED | Reference C is missing |

## Also good to know

- **Add Files inside a Project** on the desktop lists the files on that computer only, as before. Add to Projects and Add from Workspace also tell the server the name, so colleagues see it.
- **A folder added from Workspace** shows colleagues its name in a browser, not the files inside it. Their own desktop app needs the folder too.
- **A real network drive, a real cloud folder, a Mac, a phone and Windows** were not tried.
- **Two people at the same time on PostgreSQL 17** were not tried here. The tests use an in-memory database.
- **The specifications** still describe My Work, Work Space and the older tabs. The owner decides when to change them.
- **Choosing a row among 10,000 files** takes about one second in the browser, as before.
