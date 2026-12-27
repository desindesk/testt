# Storage and database

## Files

- Real files stay in the storage of the studio. Nothing uploads them.
- Local Disk is built into the desktop app. Organisation Settings, Connections is the only storage page.
- Move, Copy, Rename, New Folder and Delete from Storage go through the same desktop broker as before. It checks access again just before each action. The new dialogs give it the exact folder.
- Between two kinds of storage the broker copies, checks and then deletes. The dialog says so, and the button that names the folder is the approval.
- In a browser these actions are not offered.

## Database

One new migration: `0026_project_kept_items.sql`. It adds one table for the Notes and Documents kept at the top of a Project. It changes no existing row and needs no conversion. Rows go away with their Project.

Personal Project tabs use the existing layout preferences under a new key, `project_row`. Earlier layouts are left as they are.

## Going back

An older version of the app ignores the new table and the new key. No data has to be changed to go back.
