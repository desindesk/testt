# Stages configuration verification

Source: `tests/e2e/adaptive-ui-verification.spec.ts`, with the real API and database.

| Check | Status | Detail |
|---|---|---|
| Select a Stage | PASS | Indigo text on lavender for the current Stage |
| Add inline | PASS | Enter adds, list updates at once |
| Empty and duplicate names | PASS | Duplicates ignore case and spaces |
| Escape and outside click | PASS | Escape cancels. An outside click does not discard typed text |
| Double submit | PASS | One request |
| Rename | PASS | Assigned files show the new name |
| Reorder | PASS | Keyboard and drag |
| Deactivate | PASS | Files keep the Stage, and it is no longer offered |
| Permanent removal | NOT APPLICABLE | Replaced by deactivation so assignments are never lost. No replacement Stage is needed |
| Persistence | PASS | After reload |
| Member with Edit | PASS | Can assign. No Add or Configure. API returns 403 and data is unchanged |
| Member with View | PASS | Stage control disabled |
| Sync between two signed-in browsers | PASS | After reload. There is no live push |
| Windows EXE | PASS | Add, assign and rename on a real local file |
| Native mobile | BLOCKED | No native project in the repository |

Scope is unchanged: Stages belong to the Organisation.

Limit: saving the list is last-write-wins. If two Admins edit together, a Stage missing from the later save is deactivated, not deleted.
