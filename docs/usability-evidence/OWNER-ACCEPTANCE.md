# Owner usability acceptance

Use an isolated test Organisation with an Owner, a Project editor and a participant who cannot delete Tasks. Keep customer storage and records outside the fixture.

## Interaction checks

1. Open a Task directly. Right-click the row, then open its menu with Shift+F10. Test Escape and focus return, outside click, adjacent controls, menu positioning at the viewport edge and long-press on touch. Confirm the restricted participant sees no Task delete menu. Test cancel, confirmed deletion and recovery with the Owner.
2. In Library, Project Documents and Work Space, confirm click selection, multi-selection, folder expansion and file opening retain their existing meanings. Check the contextual actions, F2 Rename where authorised, a denied edit with a read-only source, and outside dismissal of read-only Details. Verify a destructive action beneath an open temporary menu needs a fresh click.
3. Open Profile, Notifications and a view filter in succession. Check outside click, Escape, stacking and focus. Enter a draft before trying menu or navigation shortcuts. Check that editing, IME composition and repeat do not trigger unrelated commands.
4. Use the creation shortcuts listed in Help & Guides for Task, Meeting, Event, Reminder, Note, Project and Board. Create a Task and Event in a Project and confirm the destination before saving. Repeat in the personal workspace where supported. Test creation with unavailable permissions.
5. From Home and Help & Guides, try the navigation bindings. On Home, try the AI & Search focus binding. In Profile Preferences, disable and remap a shortcut, check that occupied keys are unavailable, reset defaults, and switch accounts. Confirm the current binding in Help & Guides and tooltips.
6. Pin and unpin records, remove the last Pin and confirm the original record remains. Navigate between Projects and confirm filters, selection and drafts follow the feature's existing rules. Create or edit a supported record offline, reconnect and verify the result from another platform.

## Runtime and performance review

Run the same applicable workflows in the Windows executable and Web build. Repeat with keyboard on macOS and touch on Android and iOS when those builds are available. Verify cross-device synchronisation using the actual native or browser runtime. Compare startup, opening and dismissing menus, creating a record, returning to a Project and scrolling a large list on representative devices. Observe idle CPU and memory over repeated navigation.

Product-wide acceptance remains the owner's decision. The remaining implementation scope includes deepening context-aware capture from additional work surfaces, expanding shared overlay coverage to remaining feature-specific overlays, and reviewing direct-open, context and performance behavior across all modules.

## Default bindings

Use Alt+Shift on Windows and Web, or Option+Shift on macOS, with the key below. Profile → Preferences shows the current assignment and supports reset and disable.

| Keys | Actions |
| --- | --- |
| T, M, E, R | Task, Meeting, Schedule Event, Reminder |
| N, P, B | Project Note, Project, Board |
| 1, 2, 3, 4 | Home, My Work and My Projects, Tasks, Boards |
| 5, 6, 7, 8 | Schedule, Meetings, Library, Help & Guides |
| 9 | Focus AI & Search on Home |

From Home or Help & Guides, creation shortcuts open the destination and its existing form when available. Project Notes open only within Project Overview or Project Notes. Navigation bindings are limited to Home and Help & Guides so shortcuts cannot navigate away from an inline editor. F2 uses the eligible storage Rename action. Copy, Cut and Paste bindings use only the existing contextual clipboard actions where explicitly available, and preserve text selection and native editing.
