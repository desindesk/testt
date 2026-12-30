# 08 — Real-Time Sync Report

`apps/web/src/App.tsx` now polls `listConsolidatedNotifications()` every 3 seconds and on `window.focus`, automatically invoking `syncWorkspaceState()` whenever new notifications arrive so Tasks, Boards, Meetings, and Schedule refresh without manual reload.
