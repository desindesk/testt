# Projects and Work Space redesign, 24 December 2026

## What was wrong

- The same Projects stood in the sidebar, in My Projects and in Projects.
- Rows of Projects showed only a name.
- A folder could only be folded, not opened, and there was no Back or Up.
- Work Space had one view. The list was wider or narrower from row to row when names were long.
- Folding one folder changed which folders were open in every other Project.
- **The desktop app showed only the first 200 files of a Project.** It also needed 13 seconds to read 9,000 files.

## What it is now

- **Sidebar:** Boards, Tasks, Schedule, Meetings, Chat, and Pin when something is pinned. Closed, it stays as a row of icons.
- **Every page** starts with Back and the path. Inside a folder there is also Up.
- **Projects** and **Work Space** have the same toolbar, list, keys and menus, from shared parts.
- **Details** is a list with folders that unfold, one heading, and columns that sort, resize, move and hide.
- **Tiles** works like Windows, as the owner asked in the message: the open folder only, without a tree. This replaces section 8.4 of the request.
- **Modified date** shows only in File Details.

## Where the values of a Project come from

A Project has no Stage, Progress or lead of its own. The page shows the Stage that most of its files have, how many files are Complete, the person who created it, and the first words of About. Nothing is invented. A dash means that nothing is known.

## Decisions to confirm

1. `CWOS-Explorer.html` did not arrive with the message, so the look follows the text of the request. Attach it to compare.
2. "Equilibrium Enhanced" was named again. The rules of the repository forbid it, so Ant Design and the approved colours stay.
3. All Stages have one quiet blue, because each approved colour already has a meaning.
4. My Work now opens Tasks. "Projects I work on" is a filter on the Projects page.
5. The specification text still describes My Projects in the sidebar. It needs a dated amendment by the owner.

## Ready?

**IMPLEMENTED — VERIFICATION INCOMPLETE.** It works in the browser and in the desktop app on Linux with real folders. Windows, macOS, network and cloud storage, real phones and screen readers were not tried.
