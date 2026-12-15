# Remaining blockers and limits

| Item | Status | What is needed |
|---|---|---|
| Android and iOS | BLOCKED | Native projects do not exist in the repository |
| macOS | BLOCKED | A Mac |
| Generated AI answers | NOT RUN | A provider key |
| Windows display scaling, Firefox, Safari, real touch device, real on-screen keyboard | NOT RUN | Manual check |
| `final-home-verification.spec.ts`, second test | FAIL | Inherited. It expects an unassigned Project Task in My Work, which My Work excludes. The test needs a decision, not the app |
| Lint | FAIL | Two unused imports in `visual-boards.service.ts`, pre-existing |
| Commit `bfea6c7` | FAIL | Does not compile: `SpectralEdge` was never committed. Committing this work fixes it |
| Simultaneous Stage edits | Known limit | Last save wins. Stages are deactivated, never deleted |
