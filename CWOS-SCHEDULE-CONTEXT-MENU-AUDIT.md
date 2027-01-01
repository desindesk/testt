# CWOS — Schedule Context-Aware Right-Click System Audit Report

## 1. Existing Schedule Architecture Reused
- **File:** `packages/ui/src/schedule/ScheduleWorkspace.tsx` + `packages/ui/src/schedule/ScheduleDialogs.tsx`
- **Handlers Reused:** `openNewPopover(kind, date, hour)`, `openNewReminder()`, `select(item.id)`, `setEditing(true)`, `onOpenInMeetings(id)`, `onAddToBoard(item)`, `onCopyLink(id)`, `setPendingAction({ kind: 'delete', item })`, `setCursor(new Date())`, `savePrefs({ view })`, `setDeletedOpen(true)` (full-page `RecentlyDeletedPage`), and `triggerUniversalRefresh()`.

## 2. Implemented Context Menus
| Context | Trigger | Menu Header / Actions |
|---|---|---|
| **Week Time Slot** | Right-click empty hour slot (`dayIso`, `hour`) | Contextual header (`<Date> · <Hour> AM/PM`), temporary light-blue slot highlight (`var(--cw-selection-bg)`), `New Event`, `New Meeting`, `New Reminder`, `Refresh (F5)` — automatically prefilling targeted date & hour. |
| **Month Date Cell** | Right-click empty date cell (`cell.dateIso`) | Contextual header (`<Date>`), temporary light-blue cell highlight, `New Event`, `New Meeting`, `New Reminder`, `Refresh (F5)` — automatically prefilling targeted date. |
| **Existing Event / Meeting** | Right-click any scheduled item chip | `Open Details` / `Open Meeting`, `Open in Meetings` (for meetings), `Edit` (permission-gated), `Add to Board`, `Copy Link`, `Delete Event` / `Delete Meeting` (red destructive, permission-gated with confirmation dialog). |
| **General Calendar Workspace** | Right-click empty space on Calendar tab | `New Event`, `New Meeting`, `New Reminder`, `Go to Today`, `Month View` / `Week View` / `Agenda View` (with active indicator), `Trash` (full-page), `Refresh (F5)`. |
| **Reminders Tab Workspace** | Right-click empty space on Reminders tab | `New Reminder`, `Trash` (full-page), `Refresh (F5)`. |

## 3. Verification
- `npx tsc -b packages/ui && npm run build --workspace=apps/web` — **PASS** (0 errors).
- **Remaining Limitations:** Dedicated per-slot right-click on the All-day row header and individual Reminder row right-click can be extended further in a follow-up pass; Week slots, Month cells, Event/Meeting chips, Calendar workspace, and Reminders workspace are all wired and live at `http://127.0.0.1:4199/my-work/schedule`.
