# Populate CWOS

One installer with three studios, 30 made-up people and their work, for trying the app with several people at once. It is a demo: nothing in it is real, there is no encryption on the network, and anyone on the same network can open it. Do not put client data in it.

## Start

1. Install `Populate CWOS Setup 0.1.0.exe` on each computer. Windows warns because the installer is not signed: More info, Run anyway.
2. On the first computer choose **Start the studio here**. When Windows asks, allow access on **private networks**. The first start takes about a minute.
3. On the others choose **Connect to** and the name of the first computer. When it is not listed, type its address. It stands in the title of the window on the first computer.
4. Choose a person in **Who are you?**. No password is needed. With an email and a password it works too: everybody's password is `StudioQA!2026`.

Opening the program again on the same computer opens one more window, for one more person. The first computer has to stay on and its window open while the others work.

## What is shared

Everything in the app: Projects, Tasks, Notes, Meetings, Chat, Boards, details of files. Without the shared folder described below, the files themselves lie on every computer in Documents, `Populate CWOS`, so they open everywhere. A file changed in Word or Excel changes on that computer only. With the shared folder everybody changes the same file.

## Five people for trying out access

All in Meridian Architecture Studio, password `StudioQA!2026`. Open the Project **Courtyard House**, Project Files.

| Person | Email | What they get |
| --- | --- | --- |
| Aarav Menon | owner@meridian-arch.test | Owner. Opens and changes everything, and decides who opens `05 Fees` |
| Ananya Sharma | architect2@meridian-arch.test | Edit, and one of the chosen people for `05 Fees` |
| Vikram Desai | architect3@meridian-arch.test | Edit. `05 Fees` is not there |
| Kavya Reddy | viewer2@meridian-arch.test | View. A file opens as a copy for reading. `05 Fees` is not there |
| Deepak Malhotra | noaccess@meridian-arch.test | No Project at all |

### The same in Windows Explorer

This needs Windows on the main computer, and an administrator for one question.

1. On the main computer choose **Shared folder and sign-ins** at the top of the window, then **Set up the shared folder**. Windows asks for permission. This makes the folder `C:\Populate CWOS`, shares it, and makes five Windows accounts that can only be used for it.
2. Sign in as Aarav Menon on the main computer and leave the window open. The permissions are set in a minute or two.
3. On another computer sign in as one of the others. The app connects to the shared folder with that person's Windows account, so everybody works on the same files.
4. To look in Explorer, type `\\address of the main computer\Populate CWOS`. It is open there with the rights of the person who signed in to the app last.

**Take it all away** in the same window removes the share, the firewall rule and the five Windows accounts. The folder with the sample files stays, and can be deleted by hand.

Two windows on one computer cannot be two people in Explorer: Windows keeps one account for each other computer.

## Start over

Close all windows and delete the folder `Populate CWOS` in `%APPDATA%`.

## For developers

`npm run build && npm run package:populate`. The check with three people: `node audit-output/CWOS-WORKSPACE-PROJECTS-FINAL/tools/populate-journey.cjs`. The network part is `apps/desktop/main/populate`, the data `apps/desktop/demo-server/studio-populate-fill.ts`. No other edition contains it.
