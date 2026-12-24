# 04 — Complete Page Inventory (66 Screens, Tabs, Dialogs & System States)

- **Full Pages:** 28
- **Subpages:** 6
- **Tabs:** 14
- **Dialogs / Drawers / Popovers / Context Menus:** 15
- **System / Conditional Screens:** 3

| Page ID | Name | Module | Type | Req Status | Impl Status | Platforms | Components | Route / State |
|---|---|---|---|---|---|---|---|---|
| `PAGE-AUTH-001` | [Sign In / Sign Up Entry](05-PAGE-BY-PAGE-SPECIFICATIONS/PAGE-AUTH-001.md) | `MOD-A` | Full Page | `LOCKED` | `COMPLETE` | Win,Web,MobWeb | `PreHomeFlow.tsx` | `/signin | stage=auth` |
| `PAGE-AUTH-002` | [Email Verification](05-PAGE-BY-PAGE-SPECIFICATIONS/PAGE-AUTH-002.md) | `MOD-A` | Full Page | `LOCKED` | `COMPLETE` | Win,Web,MobWeb | `PreHomeFlow.tsx` | `stage=verify_email` |
| `PAGE-AUTH-003` | [Password Recovery (Forgot & Reset)](05-PAGE-BY-PAGE-SPECIFICATIONS/PAGE-AUTH-003.md) | `MOD-A` | Full Page | `LOCKED` | `COMPLETE` | Win,Web,MobWeb | `PreHomeFlow.tsx` | `stage=password_recovery` |
| `PAGE-AUTH-004` | [Create Organisation](05-PAGE-BY-PAGE-SPECIFICATIONS/PAGE-AUTH-004.md) | `MOD-A` | Full Page | `LOCKED` | `COMPLETE` | Win,Web,MobWeb | `PreHomeFlow.tsx` | `stage=create_org` |
| `PAGE-AUTH-005` | [Invitation Acceptance](05-PAGE-BY-PAGE-SPECIFICATIONS/PAGE-AUTH-005.md) | `MOD-A` | Full Page | `LOCKED` | `COMPLETE` | Win,Web,MobWeb | `PreHomeFlow.tsx` | `/invite/:token | stage=invite` |
| `PAGE-HOME-001` | [Home Hub (Adaptive Home)](05-PAGE-BY-PAGE-SPECIFICATIONS/PAGE-HOME-001.md) | `MOD-B` | Full Page | `APPROVED AMENDMENT` | `COMPLETE` | Win,Web,MobWeb | `HomeHub.tsx; AdaptiveHome.tsx` | `view=home` |
| `PAGE-MYWK-001` | [My Projects](05-PAGE-BY-PAGE-SPECIFICATIONS/PAGE-MYWK-001.md) | `MOD-C` | Full Page | `LOCKED` | `COMPLETE` | Win,Web,MobWeb | `NonHomeShell.tsx; ProjectsBrowserView.tsx` | `view=my_work/my_projects` |
| `PAGE-PROJ-001` | [Global Projects Browser](05-PAGE-BY-PAGE-SPECIFICATIONS/PAGE-PROJ-001.md) | `MOD-D` | Full Page | `APPROVED AMENDMENT` | `COMPLETE` | Win,Web,MobWeb | `ProjectsBrowserView.tsx` | `view=projects` |
| `PAGE-DASH-001` | [Project Dashboard](05-PAGE-BY-PAGE-SPECIFICATIONS/PAGE-DASH-001.md) | `MOD-O` | Full Page | `LOCKED` | `PARTIAL` | Win,Web,MobWeb | `ProjectDashboardView.tsx` | `project/:id/dashboard` |
| `PAGE-WS-001` | [Project Work Space](05-PAGE-BY-PAGE-SPECIFICATIONS/PAGE-WS-001.md) | `MOD-F` | Full Page | `APPROVED AMENDMENT` | `COMPLETE` | Win,Web,MobWeb | `WorkSpaceView.tsx; FlexibleWorkspaceTable.tsx` | `project/:id/work_space` |
| `PAGE-OVW-001` | [Project Overview](05-PAGE-BY-PAGE-SPECIFICATIONS/PAGE-OVW-001.md) | `MOD-G` | Full Page | `LOCKED` | `COMPLETE` | Win,Web,MobWeb | `ProjectOverviewView.tsx` | `project/:id/overview` |
| `PAGE-DOCS-001` | [Project Documents Browser](05-PAGE-BY-PAGE-SPECIFICATIONS/PAGE-DOCS-001.md) | `MOD-G` | Subpage | `LOCKED` | `COMPLETE` | Win,Web,MobWeb | `ProjectDocumentsBrowserView.tsx` | `project/:id/overview/documents` |
| `PAGE-TASK-001` | [Global My Work Tasks](05-PAGE-BY-PAGE-SPECIFICATIONS/PAGE-TASK-001.md) | `MOD-H` | Full Page | `LOCKED` | `COMPLETE` | Win,Web,MobWeb | `TasksWorkspace.tsx` | `view=my_work/tasks` |
| `PAGE-TASK-002` | [Project Tasks](05-PAGE-BY-PAGE-SPECIFICATIONS/PAGE-TASK-002.md) | `MOD-H` | Full Page | `LOCKED` | `COMPLETE` | Win,Web,MobWeb | `TasksWorkspace.tsx` | `project/:id/tasks` |
| `PAGE-SCH-001` | [Global Schedule & Calendar](05-PAGE-BY-PAGE-SPECIFICATIONS/PAGE-SCH-001.md) | `MOD-I` | Full Page | `LOCKED` | `COMPLETE` | Win,Web,MobWeb | `ScheduleWorkspace.tsx` | `view=my_work/schedule` |
| `PAGE-SCH-002` | [Project Schedule](05-PAGE-BY-PAGE-SPECIFICATIONS/PAGE-SCH-002.md) | `MOD-I` | Full Page | `LOCKED` | `COMPLETE` | Win,Web,MobWeb | `ScheduleWorkspace.tsx` | `project/:id/schedule` |
| `PAGE-MTG-001` | [Global Meetings](05-PAGE-BY-PAGE-SPECIFICATIONS/PAGE-MTG-001.md) | `MOD-K` | Full Page | `LOCKED` | `COMPLETE` | Win,Web,MobWeb | `MeetingsWorkspace.tsx` | `view=my_work/meetings` |
| `PAGE-MTG-002` | [Project Meetings](05-PAGE-BY-PAGE-SPECIFICATIONS/PAGE-MTG-002.md) | `MOD-K` | Full Page | `LOCKED` | `COMPLETE` | Win,Web,MobWeb | `MeetingsWorkspace.tsx` | `project/:id/meetings` |
| `PAGE-BRD-001` | [Personal Boards Home & Detail](05-PAGE-BY-PAGE-SPECIFICATIONS/PAGE-BRD-001.md) | `MOD-L` | Full Page | `APPROVED AMENDMENT` | `COMPLETE` | Win,Web,MobWeb | `BoardsWorkspace.tsx` | `view=my_work/boards` |
| `PAGE-BRD-002` | [Visual Board Studio (Canvas)](05-PAGE-BY-PAGE-SPECIFICATIONS/PAGE-BRD-002.md) | `MOD-L` | Subpage | `DECISION REQUIRED` | `COMPLETE` | Win,Web | `VisualBoardsHome.tsx; VisualBoardStudio.tsx` | `view=my_work/boards/visual` |
| `PAGE-LIB-001` | [Organisation Library](05-PAGE-BY-PAGE-SPECIFICATIONS/PAGE-LIB-001.md) | `MOD-N` | Full Page | `LOCKED` | `COMPLETE` | Win,Web,MobWeb | `LibraryView.tsx` | `view=library` |
| `PAGE-LIB-002` | [Project Library](05-PAGE-BY-PAGE-SPECIFICATIONS/PAGE-LIB-002.md) | `MOD-N` | Full Page | `LOCKED` | `COMPLETE` | Win,Web,MobWeb | `LibraryView.tsx` | `project/:id/library` |
| `PAGE-PPL-001` | [People & Organisation Teams](05-PAGE-BY-PAGE-SPECIFICATIONS/PAGE-PPL-001.md) | `MOD-P` | Full Page | `LOCKED` | `COMPLETE` | Win,Web,MobWeb | `PeopleWorkspace.tsx` | `view=people` |
| `PAGE-PTM-001` | [Project Team & Access](05-PAGE-BY-PAGE-SPECIFICATIONS/PAGE-PTM-001.md) | `MOD-P` | Subpage | `LOCKED` | `COMPLETE` | Win,Web,MobWeb | `ProjectTeamWorkspace.tsx` | `project/:id/team` |
| `PAGE-CNT-001` | [Organisation Contacts](05-PAGE-BY-PAGE-SPECIFICATIONS/PAGE-CNT-001.md) | `MOD-Q` | Full Page | `LOCKED` | `COMPLETE` | Win,Web,MobWeb | `ContactsWorkspace.tsx` | `view=contacts` |
| `PAGE-CNT-002` | [Project Contacts](05-PAGE-BY-PAGE-SPECIFICATIONS/PAGE-CNT-002.md) | `MOD-Q` | Subpage | `LOCKED` | `COMPLETE` | Win,Web,MobWeb | `ProjectContactsWorkspace.tsx` | `project/:id/contacts` |
| `PAGE-CHAT-001` | [Chat Workspace](05-PAGE-BY-PAGE-SPECIFICATIONS/PAGE-CHAT-001.md) | `MOD-CHAT` | Full Page | `APPROVED AMENDMENT` | `COMPLETE` | Win,Web,MobWeb | `ChatWorkspace.tsx; ChatComposer.tsx` | `view=chat` |
| `PAGE-STOR-001` | [Connections & Storage](05-PAGE-BY-PAGE-SPECIFICATIONS/PAGE-STOR-001.md) | `MOD-W` | Full Page | `APPROVED AMENDMENT` | `PARTIAL` | Win,Web | `ConnectionsStorageWorkspace.tsx` | `view=storage` |
| `PAGE-ORG-001` | [Organisation Settings](05-PAGE-BY-PAGE-SPECIFICATIONS/PAGE-ORG-001.md) | `MOD-S` | Full Page | `LOCKED` | `COMPLETE` | Win,Web,MobWeb | `OrgSettingsPanels.tsx; MvpSettingsAndExportPanels.tsx` | `view=org_settings` |
| `PAGE-PROF-001` | [Profile & Account Settings](05-PAGE-BY-PAGE-SPECIFICATIONS/PAGE-PROF-001.md) | `MOD-T` | Full Page | `LOCKED` | `COMPLETE` | Win,Web,MobWeb | `MvpSettingsAndExportPanels.tsx; App.tsx` | `view=profile` |
| `PAGE-AI-001` | [AI & Search Window](05-PAGE-BY-PAGE-SPECIFICATIONS/PAGE-AI-001.md) | `MOD-U` | Full Page | `APPROVED AMENDMENT` | `PARTIAL` | Win,Web,MobWeb | `AiSearchWindow.tsx` | `view=ask_search` |
| `PAGE-NOTIF-001` | [Notification Centre](05-PAGE-BY-PAGE-SPECIFICATIONS/PAGE-NOTIF-001.md) | `MOD-R` | Subpage | `LOCKED` | `COMPLETE` | Win,Web,MobWeb | `App.tsx` | `view=notifications` |
| `PAGE-HELP-001` | [Help & Guides](05-PAGE-BY-PAGE-SPECIFICATIONS/PAGE-HELP-001.md) | `MOD-V` | Subpage | `LOCKED` | `COMPLETE` | Win,Web,MobWeb | `App.tsx` | `view=help` |
| `PAGE-ADMIN-001` | [CWOS Control Center (21 Modules)](05-PAGE-BY-PAGE-SPECIFICATIONS/PAGE-ADMIN-001.md) | `MOD-Y` | Full Page | `APPROVED AMENDMENT` | `UI ONLY` | Web (Standalone component) | `ControlCenterWorkspace.tsx` | `Unmounted component` |
| `TAB-SCH-001` | [Schedule — Calendar Tab (Month/Week/Agenda)](05-PAGE-BY-PAGE-SPECIFICATIONS/TAB-SCH-001.md) | `MOD-I` | Tab | `LOCKED` | `COMPLETE` | Win,Web,MobWeb | `ScheduleWorkspace.tsx` | `tab=calendar` |
| `TAB-SCH-002` | [Schedule — Reminders Tab](05-PAGE-BY-PAGE-SPECIFICATIONS/TAB-SCH-002.md) | `MOD-J` | Tab | `LOCKED` | `COMPLETE` | Win,Web,MobWeb | `ScheduleWorkspace.tsx` | `tab=reminders` |
| `TAB-PPL-001` | [People — Directory Tab](05-PAGE-BY-PAGE-SPECIFICATIONS/TAB-PPL-001.md) | `MOD-P` | Tab | `LOCKED` | `COMPLETE` | Win,Web,MobWeb | `PeopleWorkspace.tsx` | `tab=directory` |
| `TAB-PPL-002` | [People — Manage Members Tab](05-PAGE-BY-PAGE-SPECIFICATIONS/TAB-PPL-002.md) | `MOD-P` | Tab | `LOCKED` | `COMPLETE` | Win,Web,MobWeb | `PeopleWorkspace.tsx` | `tab=manage` |
| `TAB-PPL-003` | [People — Organisation Teams Tab](05-PAGE-BY-PAGE-SPECIFICATIONS/TAB-PPL-003.md) | `MOD-P` | Tab | `LOCKED` | `COMPLETE` | Win,Web,MobWeb | `PeopleWorkspace.tsx` | `tab=teams` |
| `TAB-ORG-001` | [Org Settings — General Tab](05-PAGE-BY-PAGE-SPECIFICATIONS/TAB-ORG-001.md) | `MOD-S` | Tab | `LOCKED` | `COMPLETE` | Win,Web,MobWeb | `OrgSettingsPanels.tsx` | `tab=general` |
| `TAB-ORG-002` | [Org Settings — Connections Tab](05-PAGE-BY-PAGE-SPECIFICATIONS/TAB-ORG-002.md) | `MOD-S` | Tab | `LOCKED` | `PARTIAL` | Win,Web,MobWeb | `OrgSettingsPanels.tsx` | `tab=connections` |
| `TAB-ORG-003` | [Org Settings — Subscription & Billing Tab](05-PAGE-BY-PAGE-SPECIFICATIONS/TAB-ORG-003.md) | `MOD-S` | Tab | `LOCKED` | `PARTIAL` | Win,Web,MobWeb | `MvpSettingsAndExportPanels.tsx` | `tab=billing` |
| `TAB-ORG-004` | [Org Settings — Organisation Management Tab](05-PAGE-BY-PAGE-SPECIFICATIONS/TAB-ORG-004.md) | `MOD-S` | Tab | `LOCKED` | `COMPLETE` | Win,Web,MobWeb | `MvpSettingsAndExportPanels.tsx` | `tab=management` |
| `TAB-PROF-001` | [Profile — Profile Information Tab](05-PAGE-BY-PAGE-SPECIFICATIONS/TAB-PROF-001.md) | `MOD-T` | Tab | `LOCKED` | `COMPLETE` | Win,Web,MobWeb | `App.tsx` | `tab=profile_info` |
| `TAB-PROF-002` | [Profile — Account & Security Tab](05-PAGE-BY-PAGE-SPECIFICATIONS/TAB-PROF-002.md) | `MOD-T` | Tab | `LOCKED` | `COMPLETE` | Win,Web,MobWeb | `MvpSettingsAndExportPanels.tsx` | `tab=security` |
| `TAB-PROF-003` | [Profile — Notification Preferences Tab](05-PAGE-BY-PAGE-SPECIFICATIONS/TAB-PROF-003.md) | `MOD-T` | Tab | `LOCKED` | `COMPLETE` | Win,Web,MobWeb | `MvpSettingsAndExportPanels.tsx` | `tab=notifications` |
| `TAB-PROJ-001` | [Projects — Active / Archived / Trash Tabs](05-PAGE-BY-PAGE-SPECIFICATIONS/TAB-PROJ-001.md) | `MOD-D` | Tab | `LOCKED` | `COMPLETE` | Win,Web,MobWeb | `ProjectsBrowserView.tsx` | `tab=active|archived|trash` |
| `TAB-OVW-001` | [Overview — About / Notes / Documents Tabs](05-PAGE-BY-PAGE-SPECIFICATIONS/TAB-OVW-001.md) | `MOD-G` | Tab | `LOCKED` | `COMPLETE` | Win,Web,MobWeb | `ProjectOverviewView.tsx` | `section=about|notes|documents` |
| `DLG-PROJ-001` | [New Project Dialog (Storage-First)](05-PAGE-BY-PAGE-SPECIFICATIONS/DLG-PROJ-001.md) | `MOD-D` | Dialog | `APPROVED AMENDMENT` | `COMPLETE` | Win,Web | `App.tsx; ProjectsBrowserView.tsx` | `modal=new_project` |
| `DLG-WS-001` | [Inline Stages Editor Popover](05-PAGE-BY-PAGE-SPECIFICATIONS/DLG-WS-001.md) | `MOD-F` | Popover | `APPROVED AMENDMENT` | `COMPLETE` | Win,Web | `InlineStageEditor.tsx` | `popover=inline_stages` |
| `DLG-WS-002` | [File Delete from Storage Confirmation Dialog](05-PAGE-BY-PAGE-SPECIFICATIONS/DLG-WS-002.md) | `MOD-F` | Dialog | `LOCKED` | `COMPLETE` | Win,Web | `WorkSpaceView.tsx` | `modal=delete_from_storage` |
| `DLG-TASK-001` | [Task Detail Drawer / Panel](05-PAGE-BY-PAGE-SPECIFICATIONS/DLG-TASK-001.md) | `MOD-H` | Drawer | `LOCKED` | `COMPLETE` | Win,Web,MobWeb | `TaskDetailPanel.tsx` | `drawer=task_detail` |
| `DLG-TASK-002` | [Create Task / Quick Capture Panel](05-PAGE-BY-PAGE-SPECIFICATIONS/DLG-TASK-002.md) | `MOD-H` | Dialog | `LOCKED` | `COMPLETE` | Win,Web,MobWeb | `TasksWorkspace.tsx` | `modal=create_task` |
| `DLG-CHAT-001` | [New Conversation Dialog](05-PAGE-BY-PAGE-SPECIFICATIONS/DLG-CHAT-001.md) | `MOD-CHAT` | Dialog | `APPROVED AMENDMENT` | `COMPLETE` | Win,Web,MobWeb | `ChatDialogs.tsx` | `modal=new_chat` |
| `DLG-CHAT-002` | [Chat Record Picker / Forward / Details / Summarise Dialogs](05-PAGE-BY-PAGE-SPECIFICATIONS/DLG-CHAT-002.md) | `MOD-CHAT` | Dialog | `APPROVED AMENDMENT` | `COMPLETE` | Win,Web,MobWeb | `ChatDialogs.tsx` | `modal=chat_actions` |
| `DLG-AI-001` | [Floating AI & Search Panel / Mobile Drawer](05-PAGE-BY-PAGE-SPECIFICATIONS/DLG-AI-001.md) | `MOD-U` | Popover | `APPROVED AMENDMENT` | `COMPLETE` | Win,Web,MobWeb | `FloatingAISearch.tsx` | `overlay=floating_ai` |
| `DLG-AI-002` | [Persistent Adaptive AI Companion](05-PAGE-BY-PAGE-SPECIFICATIONS/DLG-AI-002.md) | `MOD-U` | Drawer | `APPROVED AMENDMENT` | `COMPLETE` | Win,Web | `PersistentAICompanion.tsx` | `drawer=ai_companion` |
| `DLG-EXP-001` | [Data Export Dialog](05-PAGE-BY-PAGE-SPECIFICATIONS/DLG-EXP-001.md) | `MOD-V` | Dialog | `LOCKED` | `COMPLETE` | Win,Web | `MvpSettingsAndExportPanels.tsx` | `modal=data_export` |
| `DLG-BILL-001` | [Owner Trial Expiry Reminder Modal](05-PAGE-BY-PAGE-SPECIFICATIONS/DLG-BILL-001.md) | `MOD-X` | Dialog | `LOCKED` | `COMPLETE` | Win,Web,MobWeb | `OwnerExpiryReminderModal.tsx` | `modal=expiry_reminder` |
| `DLG-SYNC-001` | [Sync Conflict & Quarantine Recovery Dialog](05-PAGE-BY-PAGE-SPECIFICATIONS/DLG-SYNC-001.md) | `MOD-V` | Dialog | `LOCKED` | `COMPLETE` | Win,Web | `App.tsx` | `modal=sync_conflicts` |
| `DLG-HDR-001` | [Profile Trigger Popover Menu](05-PAGE-BY-PAGE-SPECIFICATIONS/DLG-HDR-001.md) | `MOD-B` | Popover | `APPROVED AMENDMENT` | `COMPLETE` | Win,Web,MobWeb | `GlobalHeader.tsx` | `popover=profile_menu` |
| `DLG-HDR-002` | [Notifications Popover Panel](05-PAGE-BY-PAGE-SPECIFICATIONS/DLG-HDR-002.md) | `MOD-R` | Popover | `LOCKED` | `COMPLETE` | Win,Web,MobWeb | `GlobalHeader.tsx; App.tsx` | `popover=notifications` |
| `DLG-CTX-001` | [Shared Context Menu Overlay](05-PAGE-BY-PAGE-SPECIFICATIONS/DLG-CTX-001.md) | `MOD-B` | Context Menu | `LOCKED` | `COMPLETE` | Win,Web | `Overlays.tsx` | `menu=context` |
| `SYS-ERR-001` | [Restricted Mode & Pending Deletion Banner / Gate](05-PAGE-BY-PAGE-SPECIFICATIONS/SYS-ERR-001.md) | `MOD-X` | Conditional Screen | `LOCKED` | `COMPLETE` | Win,Web,MobWeb | `App.tsx; NonHomeShell.tsx` | `state=restricted|pending_deletion` |
| `SYS-ERR-002` | [Offline & Reconnection Status Indicator](05-PAGE-BY-PAGE-SPECIFICATIONS/SYS-ERR-002.md) | `MOD-W` | System Screen | `LOCKED` | `COMPLETE` | Win,Web,MobWeb | `GlobalHeader.tsx; App.tsx` | `state=offline` |
| `SYS-BOOT-001` | [Branded Bootstrap Loader & Error Boundary](05-PAGE-BY-PAGE-SPECIFICATIONS/SYS-BOOT-001.md) | `MOD-B` | System Screen | `LOCKED` | `COMPLETE` | Win,Web,MobWeb | `Loading.tsx; App.tsx` | `state=bootstrap|error` |
