# Remaining issues

## Needs the owner

1. **Push and review.** The branch is only on this computer in the cloud. It is lost when that computer is removed, unless it is pushed.
2. **Specification text.** Project tabs, Overview, the top bar, and deleting a Task now differ from the written specifications, as chosen in the review. They need dated amendments.
3. **"Equilibrium Enhanced"** in the request conflicts with the design system rule of the repository. The rule was followed.

## Needs a real device

4. Installing and starting on Windows, and opening the app from a browser link.
5. Moving a file between Local Disk and a network drive or cloud folder.
6. A real phone, a real screen reader, Firefox, Safari and macOS.

## Known limits

7. The installers are not signed, so Windows shows a warning. This was so before.
8. The standard installer needs the address of a real server. Use the Local Demo for testing.
9. Messages written by the server were not rewritten one by one.
10. The floating AI button can cover a row at the first position of a full page. Scrolling frees it. This belongs to option A of UX-137.
11. A Task created in My Work for a Project with nobody assigned does not show in My Work. A message now says where it is.
12. Undo exists for Hide, Stage, Progress and Trash. Moving a real file has no Undo. Move it back the same way.
13. Two native tests cannot pass in this container: one needs a system keyring, one needs a user who is not the administrator. One unit test of the AI window failed once while four suites ran together, and passed four times after that.
14. `storage-first-verification.spec.ts` records a video, and the program for that is not in this container. A copy without the video passed.
