# Access control verification

| Boundary | Status | Detail |
|---|---|---|
| Configure Stages in the UI | PASS | Hidden from a Member with Edit access |
| Configure Stages in the API | PASS | Create and rename return 403. Stage list unchanged |
| Assign Stage, View access | PASS | Control disabled in the UI |
| Assign Stage, API and sync | PASS | Existing integration suite. Server authority check unchanged here |
| Project and AI retrieval | PASS | Existing integration and security suites, 17 of 17 security tests |
| Suggestions leak no records | PASS | Fixed text |
| Desktop IPC | PASS | Native suite 20 of 20. No IPC added |

The menu shows Stage configuration to Admins and Owners because that is the server's rule. The server decides in every case.
