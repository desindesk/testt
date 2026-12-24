# AI Companion — State Architecture

## Hierarchy
`Authenticated Application Shell (App.tsx)`
- Authoritative conversation state (`conversationThreads`, `activeThreadIdByScope`, `isSearchLoading`, `submitQuery`) owned at shell level — never unmounted on route change.
- Presentation state (`companionMode: 'hidden' | 'docked' | 'expanded' | 'minimized' | 'closed'`, `lastCompanionWidthRef: 'docked' | 'expanded'`).
- Route handoff:
  - `Home (Adaptive Home active)` → `Non-Home route`: sets `companionMode = lastCompanionWidthRef.current`, `askOpen = false`.
  - `Non-Home route (docked/expanded)` → `Home`: sets `askOpen = true` (restores Layout 18).
  - `Non-Home route (minimized/closed)` → `Home`: keeps `askOpen = false` (restores Resting Adaptive Home).
  - `Organisation switch`: resets `companionMode = 'hidden'`.
