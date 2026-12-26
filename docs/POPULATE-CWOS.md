# Populate CWOS

One installer with three studios, 30 made-up people and their work, for trying the app with several people at once. It is a demo: nothing in it is real, there is no encryption on the network, and anyone on the same network can open it. Do not put client data in it.

## Start

1. Install `Populate CWOS Setup 0.1.0.exe` on each computer. Windows warns because the installer is not signed: More info, Run anyway.
2. On the first computer choose **Start the studio here**. When Windows asks, allow access on **private networks**. The first start takes about a minute.
3. On the others choose **Connect to** and the name of the first computer. When it is not listed, type its address. It stands in the title of the window on the first computer.
4. Choose a person in **Who are you?**. No password is needed.

Opening the program again on the same computer opens one more window, for one more person. The first computer has to stay on and its window open while the others work.

## What is shared

Everything in the app: Projects, Tasks, Notes, Meetings, Chat, Boards, details of files. The files themselves lie on every computer in Documents, `Populate CWOS`, so they open everywhere. A file changed in Word or Excel changes on that computer only. To share real files as well, put a folder on a network drive and use it in a new Project.

## Start over

Close all windows and delete the folder `Populate CWOS` in `%APPDATA%`.

## For developers

`npm run build && npm run package:populate`. The check with three people: `node audit-output/CWOS-WORKSPACE-PROJECTS-FINAL/tools/populate-journey.cjs`. The network part is `apps/desktop/main/populate`, the data `apps/desktop/demo-server/studio-populate-fill.ts`. No other edition contains it.
