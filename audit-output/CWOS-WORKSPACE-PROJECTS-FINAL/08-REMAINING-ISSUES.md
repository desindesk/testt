# What is left

| ID | Page | Result | What is left |
|---|---|---|---|
| NAV-02 | All | PARTIAL | File Details does not open again after Back |
| NAV-06 | All | PARTIAL | Dialogs do not ask on the browser button |
| PRO-01 | Projects | BLOCKED | Reference A is missing |
| WSP-04 | Workspace | PARTIAL | No network or cloud storage here |
| ADD-09 | Workspace | PARTIAL | Folders can be added, not copied |
| TAB-05 | Project | BLOCKED | Reference B is missing |
| TLB-02 | Project Work Space | PASS | Chrome keeps Ctrl+Shift+N for itself |
| GAL-02 | Workspace, Project Work Space | NOT VERIFIED | Compare on Windows |
| INT-13 | Workspace, Project Work Space | PARTIAL | No preview for PDF, DWG and Office |
| INT-14 | Phone | NOT VERIFIED | Try on a phone |
| OFF-01 | Project Work Space | PASS | The browser keeps the list for the visit only |
| QUA-04 | Desktop app | NOT VERIFIED | Install and try on Windows |
| REF-01 | All | BLOCKED | Reference C is missing |

## Also good to know

- **What a person removes or disconnects in a browser** stays listed in the desktop app that registered it. The other way round works.
- **Two people who register the same shared folder** in one Project both send it, so a browser lists it twice.
- **Folders added inside a Project before this change** in the desktop app must be added once more to show in a browser. Folders in Workspace and folders made with New Project follow by themselves.
- **A real network drive, a real cloud folder, a Mac, a phone and Windows** were not tried.
- **Two people at the same time on PostgreSQL 17** were not tried here. The tests use an in-memory database.
- **The specifications** still describe My Work, Work Space and the older tabs. The owner decides when to change them.
- **Choosing a row among 10,000 files** takes about one second in the browser, as before.
