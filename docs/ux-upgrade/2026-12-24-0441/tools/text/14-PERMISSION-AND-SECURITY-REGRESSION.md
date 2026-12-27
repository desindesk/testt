# Permissions and security

| Area | Rule | Checked with |
|---|---|---|
| Several Tasks at once | Each Task is checked by itself with the same rule as a single change. A Viewer changes none. One old version fails alone. | `phase12-tasks-api.test.ts` |
| Notices | One notice for each person. It names no Task that the person may not see. | `phase12-tasks-api.test.ts` |
| Keep at top | Reading needs access to the Project, changing needs Edit. Items of another Project are refused. | `phase12-tasks-api.test.ts` |
| Pictures of Boards | No records, files, names or texts. A colour that is not a colour is dropped. | `visual-boards-api.test.ts` |
| Addresses | Only identifiers. Names, paths and scripts are dropped. The server checks access on every open. | `ux-addresses-and-search.test.ts`, `ux-upgrade.spec.ts` |
| Links into the desktop app | Only `creativeworkos://open/` with letters, digits, dashes and slashes. No query, no command. | `ux-addresses-and-search.test.ts`, desktop journey |
| Electron | Sandbox, context isolation and the list of allowed calls are unchanged. One listener was added that receives a page address. | security suite |
| Delete from Storage | Still needs Full Access and a confirmation. | desktop journey |
| Remind me later | Chat notifications give a neutral text, never the message. | code review, `ux-upgrade.spec.ts` for the normal case |

The whole security suite passes. No permission rule was loosened, and no test was skipped or made weaker.
