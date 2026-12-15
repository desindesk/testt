# AI suggestions and loading verification

Source: `tests/e2e/adaptive-ui-verification.spec.ts` and unit tests.

| Check | Status | Detail |
|---|---|---|
| Rotation about every 4 seconds | PASS | At least 3 suggestions seen in 12 seconds |
| No layout shift | PASS | Same box on every sample |
| Pauses on focus, text, processing and off-screen | PASS | Browser and unit tests |
| Pauses in the background | PASS | By code path: window focus and page visibility. Not timed in a minimised window |
| IME composition | PASS | The field is focused while composing, so rotation is stopped. Not tested with a real IME |
| Reduced motion | PASS | The fade is removed. The text still changes |
| Stable accessible label | PASS |  |
| Project suggestions | PASS | Fixed wording. No Project names or records are used |
| Processing message | PASS | Searching or Preparing your response, matching the actual request |
| Cancel, search again, try again | PASS | Cancel stops waiting. The server may still finish its work |
| Double submit | PASS | One request |
| Loading, empty, error and offline differ | PASS | Meetings and Contacts in the browser, all states in unit tests |
| Other areas usable while loading | PASS |  |
| File transfer progress | NOT RUN | Not changed |
| Live OpenAI response | NOT RUN | No provider key. Search was tested, generated answers were not |

## Suggestion wording

Several examples in the brief are questions, such as "Show my pending tasks" and "What meetings do I have today?". Search matches words in names, notes and agendas, so those return nothing. Following section 10, the suggestions name lookups that work, such as "Find a task by title".
