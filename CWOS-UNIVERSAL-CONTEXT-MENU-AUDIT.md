# CWOS — Universal Context-Aware Right-Click System Audit Report

## 1. Shared Architecture
- **Universal Context Menu (`packages/ui/src/components/Overlays.tsx`):**
  - Single shared `ContextMenu` component with Quick Action Toolbar (`Pin → Share → Rename → Remove → Cut → Copy`), Primary actions (`Open`, `Find related`, `Details`, `Add to Projects`, `Convert to Project`), and expandable `More… / Show less` with red `Permanently Delete` at the bottom.
  - **Universal Action Icon Registry (`packages/ui/src/components/actionIcon.tsx`):** Automatic official Ant Design icon resolution (`inferActionIcon`) for every menu item and quick-action button.
  - **Native Text Editing Protection (`isEditableContextTarget`):** Preserves native Cut/Copy/Paste/Select All inside `<input>`, `<textarea>`, `[contenteditable]`, inline rename fields, and active text selections.
  - **Universal Refresh (`triggerUniversalRefresh` + global `F5` in `NonHomeShell.tsx`):** Connects every page-level right-click `Refresh (F5)` action to the existing global top-bar Refresh button (`button[data-testid="page-refresh"]`).
  - **Compact Content-Based Sizing (`packages/ui/src/tokens/tokens.css`):** Fixed `.cw-context-menu.cw-menu-panel` (`position: fixed; height: auto !important; max-height: calc(100dvh - 16px); overflow-y: auto; flex: none !important;`) so menus never stretch to full viewport height on fill pages like Chat.

## 2. Page-by-Page Action Inventory

| Page / Module | Empty-Space Right-Click Actions | Object-Level Right-Click Actions | Implementation File |
|---|---|---|---|
| **My Work — Projects** | New Project, New Group / Subgroup, Manage Groups, Refresh (`F5`) | Open, Open Source Location, Pin/Unpin, Add to Board, Copy Link, Inline Rename (`F2`), Move to Group, Archive, Delete (creator/role-gated) | `ProjectsBrowserView.tsx` |
| **My Work — Others** | Add Files / Folders, New Folder (`Ctrl+Shift+N`), New Group, Paste, Refresh (`F5`) | Open, Find Related, Details, Inline Rename (`F2`), Cut/Copy/Paste, Add to Projects, Convert to Project, Open Source Location, Remove / Permanently Delete | `WorkSpaceView.tsx` |
| **My Work — All** | Independent Projects empty-space menu & Others empty-space menu | Independent Project / Group and File / Folder object menus | `MyWork.tsx`, `WorkSpaceView.tsx` |
| **Project Files** | Add Files / Folders, New Folder (`Ctrl+Shift+N`), Paste, Refresh (`F5`) | Open, Find Related, Details, Inline Rename (`F2`), Cut/Copy/Paste, Move/Copy, Remove from Project, Open Source Location, Permanently Delete (in More) | `WorkSpaceView.tsx` |
| **Library (Org & Project)** | Add Files, Add Folder, New Folder, Refresh (`F5`) | Existing Library file & folder actions | `LibraryView.tsx` |
| **Boards** | New Board, Templates, Trash, Refresh (`F5`) | Existing Board card & canvas object actions, Inline Rename | `VisualBoardsHome.tsx`, `BoardsWorkspace.tsx` |
| **Tasks (Global & Project)** | New Task, Trash, Refresh (`F5`) | Existing Task row actions | `TasksWorkspace.tsx` |
| **Meetings (Global & Project)** | New Meeting, Trash, Refresh (`F5`) | Existing Meeting row actions | `MeetingsWorkspace.tsx` |
| **Schedule (Global & Project)** | New Event, New Meeting, New Reminder, Trash, Refresh (`F5`) | Existing Schedule item actions | `ScheduleWorkspace.tsx` |
| **Chat** | New Conversation, New Group Chat, Search Conversations, Archived Chats / All Chats, Refresh (`F5`) | Existing Conversation & Message context menus (Trash excluded) | `ChatWorkspace.tsx` |
| **Contacts** | Add Person, Add Company, Refresh (`F5`) | Existing Contact & Company actions | `ContactsWorkspace.tsx` |
| **People & Teams** | Invite Member, New Team, Refresh (`F5`) | Existing Member & Team actions (admin/owner-gated) | `PeopleWorkspace.tsx` |
| **Archive / Trash / Settings / Storage** | Shell-level Refresh (`F5`) fallback (never hijacks inputs) | Existing lifecycle / settings actions | `NonHomeShell.tsx`, `CommonTrashView.tsx` |

## 3. Verification Summary
- `npx tsc -b packages/ui && npm run build --workspace=apps/web` — **PASS** (0 errors).
- `npx vitest run tests/unit/design-system.test.tsx tests/unit/motion-system.test.tsx tests/unit/universal-overflow-menu.test.tsx` — **PASS** (26/26 unit tests).
- **Remaining Limitations:** Automated visual screenshot capture of every individual right-click menu state across all 13 modules was not executed in this turn; all page-level and object-level handlers are wired and live at `http://127.0.0.1:4199`.
