# Storage and permissions

## What is known where

| | On the computer | On the server |
|---|---|---|
| Path of a folder | Yes, encrypted, for one account | Never |
| Name of an added folder or file | Yes | Yes, for its owner. For a Project, for its people |
| Names, sizes and dates of the files inside it, and their place in the folder | Yes | Yes, for the same people |
| Content | Stays in the file | Never |
| Stage, Progress, Description | Yes | Yes. What is written without a connection is sent later, and a change by someone else is shown and not overwritten |

So a browser lists the same folders and files as the desktop app. The desktop app sends changes a moment after it reads the folder. Hidden files stay hidden, and removed files stay out.

## Who may do what

| Action | Needs |
|---|---|
| See Workspace | The account itself. Admins and Owners do not see it |
| Add a file or folder to a Project | Edit in the Project |
| Add from Workspace or another Project | Edit in the Project, and the right to change the file where it comes from |
| Rename, move | Edit, and the rights of the system |
| Delete from Storage | Full access, the rights of the system, and a confirmation |
| Rename a Project, change its cover | Edit in the Project |

The desktop app and the server check each time, and again right before a real change. What the page says about access does not count.

## Rules that are new

1. A file in Workspace that a Project also holds follows the Project. Without Edit there it opens and does not change.
2. One path is registered once in each place, also after two quick clicks.
3. A whole drive or the home folder is refused everywhere.
4. The registered folder itself cannot be renamed, moved or deleted from the app.
5. Another person's own storage connection answers as if it did not exist.
6. Disconnecting storage needs the right to manage every place that shows it.

## Undo

| Action | Way back |
|---|---|
| Hide, Stage, Progress | Undo for ten seconds |
| Add to Projects | Undo for ten seconds, only the new entry goes |
| Disconnect folder | Reconnect, the details come back |
| Remove from Workspace, a Project, Documents or a Library | Undo for ten seconds, with all details |
| Delete from Storage | The Trash of that storage, where there is one |
