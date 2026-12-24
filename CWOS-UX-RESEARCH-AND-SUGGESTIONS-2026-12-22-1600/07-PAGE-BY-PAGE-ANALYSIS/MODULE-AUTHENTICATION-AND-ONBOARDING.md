# Authentication and onboarding

22 December 2026. Advice only. Nothing in the application was changed.

## Sign in

![Existing application: Sign in](../18-CURRENT-SCREENSHOTS/auth/01-entry.png)

- **For:** Enter the studio
- **From top to bottom:** One card: email, password, Google and Microsoft buttons.
- **Right form?** Full page is right.
- **Keep:** One calm card. The error names the problem.
- **Change:** Nothing needed now.
- **Recommendations:** None

## Sign up and terms

![Existing application: Sign up and terms](../18-CURRENT-SCREENSHOTS/auth/02-sign-up.png)

- **For:** Create an account
- **From top to bottom:** Same card, more fields.
- **Right form?** Full page is right.
- **Keep:** Same layout as sign in.
- **Change:** Nothing needed now.
- **Recommendations:** None

## Password recovery

![Existing application: Password recovery](../18-CURRENT-SCREENSHOTS/auth/03-forgot-password.png)

- **For:** Regain access
- **From top to bottom:** One field and one button.
- **Right form?** Could be a step inside the sign-in card. Little gain.
- **Keep:** Short text.
- **Change:** Nothing needed now.
- **Recommendations:** None

## Verification, account linking, invitation

No screenshot.

- **For:** Prove identity, join a studio
- **From top to bottom:** Reviewed in the code and earlier evidence. Real email and live Google or Microsoft sign-in were not tested.
- **Right form?** Full page is right.
- **Keep:** Linking is deliberate and asks for a fresh sign in.
- **Change:** Test with real accounts before launch.
- **Recommendations:** None

## Storage onboarding

![Existing application: Storage onboarding](../18-CURRENT-SCREENSHOTS/probe-storage/02-new-project-asks-for-storage.png)

- **For:** Connect the first folder
- **From top to bottom:** A second page outside Organisation Settings.
- **Right form?** Remove the page. Use the dialog and Organisation Settings → Connections.
- **Keep:** Files stay with the studio.
- **Change:** One list, one page.
- **Recommendations:** [UX-101](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-101), [UX-102](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-102)

## Suggestions for this module

| ID | Suggestion | Priority | Option | Effort | Decision | References |
|---|---|---|---|---|---|---|
| [UX-101](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-101) | Two storage lists contradict each other | Critical | B: Keep Organisation Settings → Connections as the only page. New Project picks from that list and can add a folder in the dialog. | Medium | Owner chose option B. One list, one page (22 December 2026) | [Autodesk Docs: Folders and permissions](https://www.autodesk.com/learn/ondemand/module/set-folder-structures-and-permissions-in-autodesk-docs), [OneDrive: Files On-Demand](https://support.microsoft.com/en-us/office/save-disk-space-with-onedrive-files-on-demand-for-windows-0e6860d3-d9f3-4971-b321-7092438fb38e), [Dropbox: Sync icons](https://help.dropbox.com/sync/sync-icons-windows) |
| [UX-102](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-102) | New Project sends people away to connect storage | Critical | B: Three rows in one dialog: name, location, section. Location lists connected folders and has Choose folder… | Medium | Owner chose option B. Connect inside dialog (approved earlier, not built) | [Nielsen Norman Group: Modal and nonmodal dialogs](https://www.nngroup.com/articles/modal-nonmodal-dialog/), [Autodesk Docs: Folders and permissions](https://www.autodesk.com/learn/ondemand/module/set-folder-structures-and-permissions-in-autodesk-docs), [Windows File Explorer: Details pane](https://support.microsoft.com/en-us/windows/experience/fileexplorer/file-explorer-in-windows) |

## Journeys that pass through

[J01 First-time studio owner onboarding](../03-CURRENT-USER-JOURNEYS/CWOS-COMPLETE-USER-JOURNEYS.md#j01), [J04 Connecting real storage](../03-CURRENT-USER-JOURNEYS/CWOS-COMPLETE-USER-JOURNEYS.md#j04), [J05 Creating a Project](../03-CURRENT-USER-JOURNEYS/CWOS-COMPLETE-USER-JOURNEYS.md#j05), [J37 Reconnecting unavailable storage](../03-CURRENT-USER-JOURNEYS/CWOS-COMPLETE-USER-JOURNEYS.md#j37)
