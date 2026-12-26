# Are the specifications covered? · 25 December 2026

Both specifications were read from the first line to the last and compared with the code of `DOIT`. Built means: it is in the running app and tests of the server, the browser or the desktop app use it. It does not mean that a person tried every sentence of the section by hand.

## Product Specification

31 of 39 parts are built, 8 are built and wait for an account from outside.

| Part | What | State | Note |
| --- | --- | --- | --- |
| 3A.1 | Accounts and signing in | Built, waits for an account | Runs against a stand-in. Needs Auth0 |
| 3A.2 | Making and joining an Organisation | Built |  |
| 3A.3 | Invitations | Built, waits for an account | Needs an email service |
| 3A.4 | Subscription and billing | Built, waits for an account | Needs Stripe |
| 3A.5 | Trial, read-only, retention, deletion | Built |  |
| 3A.6 | Organisation Settings and ownership | Built | Help for a missing Primary Owner added today |
| 3A.7 | Profile and account | Built |  |
| 4 | Home | Built | As the owner changed it on 25 December |
| 4.7 | Help and Guides | Built |  |
| 4.8 | Links | Built |  |
| 5 | Workspace (was My Work) | Built | As the owner changed it on 24 December: a person’s own files in place of My Projects |
| 5.1 | Pin | Built |  |
| 5.2 | Boards | Built | As the owner changed it: a canvas that can be shared |
| 6 | People and Teams | Built | Meetings of someone who left are shown since today |
| 7 | Contacts | Built | Several filters at once since today |
| 8.1 | Overview | Built |  |
| 8.2 | Project Team, Teams, Groups | Built |  |
| 8.3 | Sections of Projects | Built |  |
| 8.4 | Project tabs | Built | Fixed tabs, as the owner decided |
| 8.5 | Dashboard | Built |  |
| 8.6 | Projects page, Archive, Trash | Built |  |
| 9 | Notes | Built |  |
| 10, 11 | Library of the studio | Built | A Member opens a copy for reading since today |
| 12 | Library of a Project | Built | Who described a file since today |
| 13 | Documents | Built | Search by name and inside files since today |
| 14 | Files of a Project | Built | Own order of columns and number of files since today |
| 15 | File engine | Built | Undo of a move and honest large folders since today |
| 16 | Tasks | Built |  |
| 17 | Schedule, invitations, reminders | Built, waits for an account | Guests answer on a web page. An answer pressed in Gmail or Outlook comes back since today, once the email service receives mail |
| 18 | Meetings | Built |  |
| 20 | Notifications and reminders | Built, waits for an account | Emails need an email service |
| 21 | Search and AI | Built, waits for an account | Follow-up questions since today. AI was never tried with the real service |
| 22 | Permissions | Built |  |
| 23 | Offline and desktop | Built |  |
| 24 | Trash, archive, history | Built |  |
| 25 | Export | Built |  |
| 26 | Storage and other services | Built, waits for an account | Google Drive, OneDrive and Dropbox sign-in need a registration. The folder on the computer works without |
| 2026-12-16 | Chat | Built |  |
| 2026-12-24, 14 | Phone app | Built, waits for an account | It shows the web app. Android and iPhone are built in CI. Never tried on a real phone. An iPhone needs an Apple Developer account |

## UX Specification

24 of 27 parts are built, 3 are built and wait for an account from outside.

| Part | What | State | Note |
| --- | --- | --- | --- |
| 1 to 9 | Home and shell | Built | As changed by the owner |
| 10 | Organisation Settings | Built |  |
| 11, 40 | Notifications | Built |  |
| 12 | Links | Built |  |
| 13, 14 | Sizes, keyboard, unsaved text | Built | No screen reader was used |
| 18 to 20 | Shell, Workspace, Projects | Built | As changed by the owner |
| 20A | Boards | Built | As changed by the owner |
| 20B, 20C | Projects, Archive, Trash | Built |  |
| 21 | Project and Dashboard | Built |  |
| 22 | Read-only, offline, phone sizes | Built |  |
| 24 | Tasks | Built |  |
| 25 | Schedule | Built, waits for an account | Answers from Gmail or Outlook, see Product 17 |
| 26 | Meetings | Built |  |
| 27 | Pin | Built |  |
| 29, 30 | Files | Built |  |
| 31 | Notes | Built |  |
| 32 | Documents | Built | Search since today |
| 33 | Sources and recovery | Built |  |
| 34 | Libraries | Built | Read-only opening, see Product 11 |
| 35, 36 | People, Teams, access | Built |  |
| 37 | Contacts | Built |  |
| 39 | Profile | Built |  |
| 41 | Before Home | Built, waits for an account | Needs Auth0 and email |
| 42 | Search and AI | Built, waits for an account | Follow-up questions, see Product 21 |
| 43 | Help | Built |  |
| 45 | Export | Built |  |
| Amendments 1 to 61 | What the owner changed | Built |  |

## Found and built today

- Search inside text, PDF, Word, Excel and PowerPoint files of this computer (Product 13 and 21.1). Nothing of it leaves the computer.
- A search on Documents (UX 32.1). There was none.
- Meetings and Events of someone who left are shown to the people who can take them over (Product 6.1.2). The server knew it, no page said it.
- What to do when the Primary Owner is not there (UX 10.5).
- Several roles and companies at once in Project Contacts (Product 7.3).
- Who described a Library file, and when (UX 34.2).
- A person’s own order of columns, and hiding the number of files in folders (UX 30.4 and 30.5).
- Marking hours in the week for something new (UX 25.3).
- Lines in Needs Attention open what they are about.

## Not built, and why

- **Answers from Gmail or Outlook** (Product 17.4). It needs a mailbox that receives, so it comes with the email service. The web page for answers works today.
- **Follow-up questions to AI** (UX 42.3). It comes with the AI service, which the owner wants last.
- **Opening a Library file read-only** (Product 11). The app cannot promise it. The folder has to be read-only for Members in the storage.
- **Text of files on network and cloud storage** is not read (AI-DATA-01).
- **Phone app:** sign-in with Google or Microsoft inside it, and the iOS build, which needs a Mac.
- **Sort and filter by Application** in Files (UX 30.6): the owner took the type out of the list on 24 December.

Left out on purpose, as the specifications say: Product 19 (Email), 27.2 and 28.
