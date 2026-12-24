# UX-102 handoff: New Project

Updated 23 December 2026, after UX-101 and the owner's Local Disk amendment. No earlier handoff file was found in the repository.

## Already built with UX-101

- New Project opens on **Local Disk**. No storage has to be connected first, and nothing sends the person to another page.
- The dialog holds everything: name, new or existing folder, storage, folder, Section.
- The typed name stays when the folder dialog is cancelled or a folder is refused.
- The dialog shows the exact folder it will create. The last folder is offered again.
- A read-only, missing or already used folder is explained in the dialog, and nothing is created.
- The folder, its registration and the Project are saved together, or none of them is.

## Left for UX-102

1. **Connect network or cloud storage from inside the dialog.** Today the Storage list shows what is already connected. A network folder can already be picked with Choose folder under Local Disk.
2. **Keep an unfinished form** when the dialog is closed by mistake. Today it starts empty again.
3. **Show the short folder name first** and the full path on demand. Long paths take two lines.

## Rules to keep

- Local Disk needs no Connect and no Disconnect. Never show “No storage connected” in the desktop app.
- Only `ProjectStorage` in the desktop main process makes or registers folders. The page sends a location id, never a path.
- Paths stay on the device. The server learns the folder name only.
- A browser never claims to reach the computer.

## Start here

| Part | File |
|---|---|
| Folder, registration, checks | `apps/desktop/main/storage/project-storage.ts` |
| Dialog fields | `packages/ui/src/storage/ProjectLocationFields.tsx` |
| Dialog and submit | `apps/web/src/App.tsx`, search for `createProjectInFolder` |
| Tests | `tests/native/project-storage.test.ts`, `tests/unit/storage-connections-ui.test.tsx`, `tests/e2e/storage-connections.spec.ts` |
| Real app check | `run-desktop-check.mjs` in this folder |
