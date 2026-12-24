# Fixed defects

| ID | Defect | Fix | Checked again |
|---|---|---|---|
| PIN-02 | A file listed only by the desktop app could not be pinned: the server refused it | The Pin says that the file is on the device, and the server keeps it for its owner | PASS |
| PRO-03 | No way to set a cover or rename a Project | PATCH /v1/projects/:id with Edit access, and two dialogs | PASS |
| WSP-03 | The desktop refused to list the folders of Workspace | The section was missing in one message schema | PASS |
| WSP-05 | A whole drive could be added to a Project and the reason was not shown | One check for every folder, and the message is shown | PASS |
| WSP-07 | A browser showed the added folder, not the files inside it | The desktop app sends what is inside the folder | PASS |
| LST-02 | At 1024 px the Progress column went under the menu | The first widths fit, and free space goes to name and description | PASS |
| GAL-01 | The word for Progress was cut off | It stays whole, and a long Stage name gives way | PASS |
| INT-10 | Remove had no Undo, and on the desktop a file removed from inside a folder came back at the next reading | Undo everywhere, and a removed file stays out | PASS |
| SEC-01 | Any Member could change a registration without a Project, and disconnect any storage of the Organisation | One access check for registrations and one for connections | PASS |
| SEC-02 | A second registration would have been a way around View access | The strictest place decides, before and at the moment of the change | PASS |
| SEC | In the desktop app a rename or move did not say from which place a file was used | The place goes with every change and must fit | PASS |
| WSP | Files on a network drive were shown as Local Disk in the desktop app | The kind comes from the connection | PASS |
| WSP | A late answer for one Project could fill the list of the next one | Answers for another place are dropped | PASS |
| PRO | Messages could lie on the buttons of a dialog | They stand at the top while a dialog is open | PASS |
| WSP | A request the desktop app could not read showed raw technical text | A plain sentence, and the detail goes to the log | PASS |
